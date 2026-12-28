// Background helper: does the Adjust sliders' photo math away from the page, so a finger on a slider
// or a scrolling panel never has to wait for it. app.js starts a few: some share the small preview while a
// slider moves, one does the full-size photo afterwards (sent in strips).
import { adjustPixels, makeColorEdit, lumBlur } from './adjust-core.js?v=85';

const slots = new Map(); // small photos kept here between slider steps
let ccKey = null, ccEdit = null; // the color change remembers its results, so keep it while it stays the same
function colorEdit(cc) {
  const key = JSON.stringify(cc);
  if (key !== ccKey) { ccKey = key; ccEdit = makeColorEdit(cc); }
  return ccEdit;
}

// Every 2 x 2 pixels become one (their average).
function halved({ src, alpha, w, h }) {
  const W = Math.ceil(w / 2), H = Math.ceil(h / 2), s = new Uint8ClampedArray(W * H * 4), a = alpha && new Uint8ClampedArray(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r0 = y * 2 * w, r1 = Math.min(h - 1, y * 2 + 1) * w, c0 = x * 2, c1 = Math.min(w - 1, c0 + 1), o = y * W + x;
    const i = [r0 + c0, r0 + c1, r1 + c0, r1 + c1];
    for (let k = 0; k < 4; k++) s[o * 4 + k] = (src[i[0] * 4 + k] + src[i[1] * 4 + k] + src[i[2] * 4 + k] + src[i[3] * 4 + k]) / 4;
    if (a) a[o] = (alpha[i[0]] + alpha[i[1]] + alpha[i[2]] + alpha[i[3]]) / 4;
  }
  return { src: s, alpha: a, w: W, h: H, blurs: {} };
}

self.onmessage = ({ data: m }) => {
  if (m.t === 'src') { slots.set(m.slot, { ...m, blurs: {} }); return; }
  if (m.t === 'drop') { slots.delete(m.slot); return; }
  if (m.t === 'quick') {
    // only rows y0 to y1: the other helpers do the rest. d = 2: a copy half as wide and high
    let p = slots.get(m.slot);
    if (m.d > 1) p = p.half ||= halved(p);
    const all = new Uint8ClampedArray(p.src.length);
    adjustPixels(p.src, all, p.alpha, p.w, p.h, 0, m.y0, p.w, m.y1, m.adj, m.gains, colorEdit(m.cc),
      (r, glow) => (p.blurs[(glow ? 'g' : '') + r] ||= lumBlur(p.src, p.w, p.h, r, glow)));
    const out = all.slice(m.y0 * p.w * 4, m.y1 * p.w * 4);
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
