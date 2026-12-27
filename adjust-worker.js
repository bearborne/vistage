// Background helper: does the Adjust sliders' photo math away from the page, so a finger on a slider
// or a scrolling panel never has to wait for it. app.js starts two: one for the small preview while a
// slider moves, one for the full-size photo afterwards (sent in strips).
import { adjustPixels, makeColorEdit, lumBlur } from './adjust-core.js?v=84';

const slots = new Map(); // small photos kept here between slider steps
let ccKey = null, ccEdit = null; // the color change remembers its results, so keep it while it stays the same
function colorEdit(cc) {
  const key = JSON.stringify(cc);
  if (key !== ccKey) { ccKey = key; ccEdit = makeColorEdit(cc); }
  return ccEdit;
}

self.onmessage = ({ data: m }) => {
  if (m.t === 'src') { slots.set(m.slot, { ...m, blurs: {} }); return; }
  if (m.t === 'drop') { slots.delete(m.slot); return; }
  if (m.t === 'quick') {
    const p = slots.get(m.slot), out = new Uint8ClampedArray(p.src.length);
    adjustPixels(p.src, out, p.alpha, p.w, p.h, 0, 0, p.w, p.h, m.adj, m.gains, colorEdit(m.cc),
      (r, glow) => (p.blurs[(glow ? 'g' : '') + r] ||= lumBlur(p.src, p.w, p.h, r, glow)));
    self.postMessage({ id: m.id, out }, [out.buffer]);
  }
  if (m.t === 'strip') {
    // src has extra rows above and below (for the blurs); only rows y0 to y1 are wanted
    const { src, alpha, W, h, y0, y1, oy, FH } = m, all = new Uint8ClampedArray(src.length);
    adjustPixels(src, all, alpha, W, h, 0, y0, W, y1, m.adj, m.gains, colorEdit(m.cc),
      (r, glow) => lumBlur(src, W, h, r, glow), { ox: 0, oy, FW: W, FH });
    const out = all.slice(y0 * W * 4, y1 * W * 4);
    self.postMessage({ id: m.id, out }, [out.buffer]);
  }
};
