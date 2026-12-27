// Vistage — everything runs in the browser. No photo ever leaves the device.

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const MAX_SIDE = 4096; // bigger photos are scaled down to this. Exports can't be sharper than this, so a
// normal 12 MP phone photo (4032 x 3024) has to fit. 4096 x 4096 is also the most an iPhone can draw.
const JSZIP_URL = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm';
const UPNG_URL = 'https://cdn.jsdelivr.net/npm/upng-js@2.1.0/+esm';

const COLOR_PRESETS = ['#ffffff', '#000000', '#f1f1f1', '#cfd4dc', '#e53935', '#fb8c00',
  '#fdd835', '#43a047', '#1e88e5', '#3949ab', '#8e24aa', '#ec407a'];
const GRADIENT_PRESETS = [['#a1c4fd', '#c2e9fb'], ['#ff9a9e', '#fecfef'], ['#f6d365', '#fda085'],
  ['#84fab0', '#8fd3f4'], ['#667eea', '#764ba2'], ['#434343', '#000000'],
  ['#ffffff', '#d7dbe3'], ['#fbc2eb', '#a6c1ee'], ['#43e97b', '#38f9d7'],
  ['#fa709a', '#fee140'], ['#30cfd0', '#330867'], ['#e0c3fc', '#8ec5fc']];
const STUDIO_PRESETS = ['#3a3f4b', '#1c1c1e', '#6b7280', '#d9d4cc', '#f2efe9', '#2f4858',
  '#4a6fa5', '#6d4c41', '#7a3e48', '#3e5e4d', '#c8a27a', '#9aa5b1'];
const PATTERN_PRESETS = [['#f4f1ea', '#d98f7a'], ['#ffffff', '#1e88e5'], ['#ffffff', '#000000'],
  ['#fdf3c7', '#f4a261'], ['#e8f5e9', '#66bb6a'], ['#fce4ec', '#ec407a'],
  ['#1c1c1e', '#fdd835'], ['#eceff1', '#90a4ae'], ['#ede7f6', '#7e57c2'],
  ['#e0f7fa', '#26a69a'], ['#263238', '#ff7043'], ['#fff8e1', '#8d6e63']];
const CROPS = { original: null, square: 1, portrait: 4 / 5, story: 9 / 16, landscape: 16 / 9, passport: 35 / 45, circle: 1 };
const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

const defaultTransform = () => ({ x: 0.5, y: 0.5, s: 1, r: 0, f: false });
const defaultAdjust = () => ({ brightness: 0, contrast: 0, saturation: 0, harmonize: 0,
  exposure: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, fade: 0,
  vibrance: 0, warmth: 0, tint: 0, sharpness: 0, structure: 0, grain: 0,
  brilliance: 0, blackPoint: 0, pushPull: 0, density: 0, skin: 0,
  // film look: color grading (tint the shadows / the highlights), soft highlights, glows
  gradeSh: 0, gradeShHue: 180, gradeHi: 0, gradeHiHue: 40, rolloff: 0, halation: 0, bloom: 0,
  // grain style: 0 film, 1 color film, 2 soft clumps, 3 digital noise; size 0–100 (fine to coarse)
  grainType: 0, grainSize: 25,
  // shadow crush: darks sink to black fast, light parts stay; color harmony: pull every color toward one hue
  crush: 0, harmony: 0, harmonyHue: 30,
  // Relight (light falloff): parts far from the light fade into darkness, like a lamp in a dark room.
  // lightX / lightY: where the light is, as a share of the photo's width / height. lightSize: how far it reaches.
  relight: 0, lightSize: 40, lightX: 0.5, lightY: 0.3,
  // Black & white: on/off, how bright each color turns in gray (-100 darker … 100 lighter), and a tone (sepia etc.)
  bw: false, bwRed: 0, bwOrange: 0, bwYellow: 0, bwGreen: 0, bwAqua: 0, bwBlue: 0, bwPurple: 0, bwMagenta: 0,
  bwTone: 0, bwToneHue: 35 });
// "Color" panel: change one picked color (brightness, vibrance, hue) or replace it.
const defaultColorEdit = () => ({ on: false, color: '#d94040', range: 30, bright: 0, vib: 0, hue: 0, replace: false, to: '#3a7bd5' });
const defaultSettings = () => ({
  bg: { type: 'none', color: '#ffffff', g1: '#a1c4fd', g2: '#c2e9fb', gType: 'linear', gAngle: 135, imageId: null, blur: 12,
    studio: '#3a3f4b', studioLight: 60, pType: 'dots', p1: '#f4f1ea', p2: '#d98f7a', pSize: 6, monoBlur: 0 },
  feather: 0,
  t: defaultTransform(),
  shadow: { on: false, blur: 30, dist: 15, opacity: 0.35 },
  adj: defaultAdjust(),
  adjBg: defaultAdjust(), // the Adjust sliders for the background
  adjTarget: 'both', // what the Adjust sliders change: 'subject', 'bg' or 'both' (shown as "All")
  cc: defaultColorEdit(),
  crop: 'original',
  cropSize: null, // free crop: the page's width and height, as a share of the photo's
  cropRound: false, // cropped with the Round shape: the page is cut to a circle
  cropOrigin: null, // free crop: the page shape before cropping, and where the box sat on it (pixels)
  texts: [], // Text tool: { text, x, y (share of the page), size (% of page height), color, font, bold, italic, outline, shadow }
  out: { format: 'png', quality: 0.92, size: 0, small: false, cw: 0 },
});

const state = {
  doc: null,
  s: defaultSettings(),
  tool: 'view', // 'view' = neutral: drag pans and pinch zooms the view; the photo only moves once Move is picked
  peek: false, // true while the "hold to see the original" button is held
  // size = the brush in use; sizes = what each brush tool last used (Erase, Restore, Fill in)
  brush: { size: 40, sizes: { erase: 40, restore: 40, heal: 40 }, soft: 50, smart: false, tolerance: 30 },
  // Reshape tool: 'refine' = small, sharp pushes; 'reshape' = big, smooth pushes; 'shift' = push
  // sideways; 'shrink' / 'grow' / 'twirl' work while held; 'smooth' / 'restore' fix earlier pushes
  warp: { mode: 'refine',
    size: { refine: 40, reshape: 40, shift: 40, shrink: 80, grow: 80, twirl: 80, smooth: 80, restore: 80 },
    strength: { refine: 40, reshape: 40, shift: 40, shrink: 40, grow: 40, twirl: 40, smooth: 50, restore: 50 } },
  // Stretch tool: dir 'v' = length, 'h' = width; lines = the section, in photo pixels
  // hair / clone: picked with Alt-click or the Pick button. hair = color and strand direction,
  // src = the spot to copy from, off = distance from where you paint to src (kept between strokes)
  retouch: { mode: 'smooth',
    size: { smooth: 40, blemish: 40, circles: 40, brighten: 40, darken: 40, matte: 40, redness: 60, eyes: 30, hair: 40, clone: 40 },
    strength: { smooth: 40, blemish: 40, circles: 40, brighten: 40, darken: 40, matte: 40, redness: 60, eyes: 50, hair: 50, clone: 100 },
    picking: false, hair: null, src: null, off: null },
  stretch: { dir: 'v', amount: 0, smooth: true, lines: { v: null, h: null }, base: null, raf: 0 },
  panel: null, // which left panel is open: 'bg', 'adjust', 'shape' or null
  sel: null, // click-to-select: { points: [{x, y, add}], mask: Uint8Array|null, overlay: canvas|null }
  selMode: 'add',
  pick: 'brush', // erase / restore / correct: 'brush' to paint, 'select' to click on a thing
  // What Erase and Restore paint: 'cutout' = what is see-through; 'subject' = the subject outline only
  // (the background stays; Relight and text behind the person use it). Picked for you with each tool.
  outline: 'cutout',
  bgImages: new Map(),
  aiQuality: localStorage.getItem('aiQuality') || 'auto',
  waitingForAI: false,
  cropBox: null, // free crop box on the page while the Shape panel is open: { x, y, w, h, pw, ph, changed }
  cropShape: 'free', // the shape picked in the Shape panel; Free each time the panel opens
  textSel: -1, // the picked text (index in s.texts)
  textStyle: null, // the look new text gets (the last one you picked)
};

// ---------------------------------------------------------------- remembered brush sizes & strengths
// Every tool keeps its last size and strength, also after you close the page.
const TOOL_PREFS_KEY = 'toolPrefs';
function loadToolPrefs() {
  let p;
  try { p = JSON.parse(localStorage.getItem(TOOL_PREFS_KEY)); } catch { return; }
  if (!p) return;
  const fill = (to, from) => {
    if (!from) return;
    for (const k of Object.keys(to)) if (Number.isFinite(from[k])) to[k] = from[k];
  };
  fill(state.brush.sizes, p.brush);
  fill(state.warp.size, p.warpSize);
  fill(state.warp.strength, p.warpStrength);
  fill(state.retouch.size, p.rtSize);
  fill(state.retouch.strength, p.rtStrength);
  if (typeof p.stretchSmooth === 'boolean') state.stretch.smooth = p.stretchSmooth;
}
let toolPrefsTimer = 0;
function saveToolPrefs() {
  if (['erase', 'restore', 'heal'].includes(state.tool)) state.brush.sizes[state.tool] = state.brush.size;
  clearTimeout(toolPrefsTimer);
  toolPrefsTimer = setTimeout(() => {
    try {
      localStorage.setItem(TOOL_PREFS_KEY, JSON.stringify({
        brush: state.brush.sizes, warpSize: state.warp.size, warpStrength: state.warp.strength,
        rtSize: state.retouch.size, rtStrength: state.retouch.strength,
        stretchSmooth: state.stretch.smooth,
      }));
    } catch { /* storage full or blocked: sizes just won't be remembered */ }
  }, 300);
}
loadToolPrefs();

// ---------------------------------------------------------------- small helpers
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
function setPath(o, p, v) {
  const ks = p.split('.');
  const last = ks.pop();
  ks.reduce((a, k) => a[k], o)[last] = v;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const clone = (o) => JSON.parse(JSON.stringify(o));
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const baseName = (n) => (n || 'photo').replace(/\.[^.]+$/, '') || 'photo';
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

let toastTimer = 0;
function toast(msg, isError = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('err', isError);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), isError ? 6000 : 3500);
}
// first = this step downloads something the first time: shows a small "1st time" badge instead of words.
function showBusy(text, pct = null, first = false) {
  $('#busy').hidden = false;
  $('#busyText').textContent = text;
  $('#busyFirst').hidden = !first;
  $('#busyBar').parentElement.hidden = pct == null;
  if (pct != null) $('#busyBar').style.width = `${Math.round(pct * 100)}%`;
  $('#busyCancel').hidden = !busyCancel;
}
// A job that can be stopped sets this; the busy card then shows a Cancel button.
let busyCancel = null;
const hideBusy = () => { $('#busy').hidden = true; busyCancel = null; $('#busyCancel').hidden = true; };
$('#busyCancel').addEventListener('click', () => busyCancel?.());

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---------------------------------------------------------------- AI (runs in worker.js)
const modelFiles = {};
function setAiStatus(text, cls = '') {
  const el = $('#aiStatus'); // the status chip was removed from the top bar
  if (!el) return;
  el.textContent = text;
  el.className = 'pill ' + cls;
}
function onModelProgress(p) {
  if (p.status !== 'progress' || !p.file || !p.total) return;
  modelFiles[p.file] = { loaded: p.loaded, total: p.total };
  let loaded = 0, total = 0;
  for (const f of Object.values(modelFiles)) { loaded += f.loaded; total += f.total; }
  const pct = total ? loaded / total : 0;
  setAiStatus(`Model: downloading ${Math.round(pct * 100)}%`);
  if (state.waitingForAI) {
    const mb = (n) => (n / 1048576).toFixed(0);
    showBusy(`Downloading background remover · ${mb(loaded)}/${mb(total)} MB`, pct, true);
  }
}

const ai = {
  worker: null,
  ready: null,
  pending: new Map(),
  nextId: 1,
  wasmOnly: false, // set after the AI went silent once: the restart skips the graphics card
  beat: 0,          // when the worker last said anything
  watch: 0,
  start(quality) {
    if (this.worker) this.worker.terminate();
    clearInterval(this.watch);
    for (const p of this.pending.values()) p.reject(new Error('The model was restarted.'));
    this.pending.clear();
    for (const k of Object.keys(modelFiles)) delete modelFiles[k];
    setAiStatus('Model: loading…');
    this.worker = new Worker('worker.js?v=68', { type: 'module' }); // ?v: never an old cached worker with a new page
    let loaded = false;
    this.beat = Date.now();
    this.ready = new Promise((resolve, reject) => {
      // Watchdog: a download sends news every moment, so a long silence while loading or working
      // means the AI hung (seen on phones). Then stop it, so nothing loads endlessly.
      const worker = this.worker;
      this.watch = setInterval(() => {
        if (this.worker !== worker) return clearInterval(this.watch);
        if (loaded && !this.pending.size) return;
        if (Date.now() - this.beat < AI_STALL) return;
        clearInterval(this.watch);
        worker.terminate();
        this.worker = null;
        setAiStatus('Model: failed', 'err');
        const err = new Error('The background AI stopped answering. Try again; if it keeps happening, reopen the app.');
        err.stalled = true;
        for (const p of this.pending.values()) p.reject(err);
        this.pending.clear();
        reject(err);
        if (!this.wasmOnly) { this.wasmOnly = true; if (!loaded) this.start(quality); } // retry the safe way
      }, 2000);
      this.worker.onmessage = (e) => {
        this.beat = Date.now();
        const m = e.data;
        if (m.type === 'progress') onModelProgress(m);
        else if (m.type === 'ready') {
          loaded = true;
          setAiStatus('Model: ready', 'ok');
          $('#aiInfo').textContent = 'Model: ' + m.info;
          resolve();
        } else if (m.type === 'load-error') {
          setAiStatus('Model: failed', 'err');
          // start fresh next time (a failed load used to stay failed until the app was reopened)
          if (this.worker) this.worker.terminate();
          this.worker = null;
          reject(new Error(m.message));
        } else if (m.type === 'result' || m.type === 'error') {
          const p = this.pending.get(m.id);
          this.pending.delete(m.id);
          if (!p) return;
          if (m.type === 'result') p.resolve(new Uint8Array(m.mask));
          else p.reject(new Error(m.message));
        }
      };
      this.worker.onerror = (e) => {
        setAiStatus('Model: failed', 'err');
        if (this.worker) this.worker.terminate();
        this.worker = null;
        const err = new Error('The background tool could not start: ' + (e.message || 'check your internet connection.'));
        for (const p of this.pending.values()) p.reject(err);
        this.pending.clear();
        reject(err);
      };
    });
    this.ready.catch(() => {});
    this.worker.postMessage({ type: 'load', quality, wasmOnly: this.wasmOnly });
  },
  // Close the AI to give its memory back (phones can't hold two AIs at once). Next use reopens it.
  stop() {
    if (!this.worker || this.pending.size) return;
    clearInterval(this.watch);
    this.worker.terminate();
    this.worker = null;
    this.ready = null;
    setAiStatus('Model: closed to save memory');
  },
  // img: { data (RGBA bytes), width, height }. Only read, never changed, so no copy is needed.
  // If the AI hangs the first time, it is restarted the safe way and asked once more.
  async run(img) {
    try {
      return await this.runOnce(img);
    } catch (err) {
      if (!err.stalled || this.retried) throw err;
      this.retried = true;
      return this.runOnce(img);
    }
  },
  async runOnce(img) {
    if (!this.worker) this.start(state.aiQuality);
    await this.ready;
    const id = this.nextId++;
    // The model only ever sees 1024 x 1024, so send it a small copy. A full phone photo
    // (12 MP = 48 MB per copy) made phones run out of memory and reload the page.
    const small = shrinkForAI(img.data, img.width, img.height, AI_SIZE);
    const buffer = small.data.buffer;
    return new Promise((resolve, reject) => {
      const want = img.width * img.height;
      this.pending.set(id, { reject, resolve: (mask) => mask.length === want ? resolve(mask)
        : reject(new Error('The app was half updated. Close it and open it again.')) });
      this.beat = Date.now();
      this.worker.postMessage({ type: 'run', id, width: small.width, height: small.height,
        outW: img.width, outH: img.height, buffer }, [buffer]);
    });
  },
};
const AI_SIZE = 1024; // the background model's input size
const AI_STALL = 60000; // no word from the AI this long = it hung
// Shrink RGBA pixels to at most max x max by averaging (each side on its own, as the model stretches
// to a square anyway). Returns a new small copy; the source is only read.
function shrinkForAI(src, W, H, max) {
  const w = Math.min(W, max), h = Math.min(H, max);
  const out = new Uint8ClampedArray(w * h * 4);
  if (w === W && h === H) { out.set(src.subarray ? src.subarray(0, W * H * 4) : src); return { data: out, width: w, height: h }; }
  const sx = W / w, sy = H / h;
  const acc = new Float64Array(w * 4);
  for (let y = 0; y < h; y++) {
    acc.fill(0);
    const ya = Math.floor(y * sy), yb = Math.max(ya + 1, Math.floor((y + 1) * sy));
    for (let yy = ya; yy < yb; yy++) {
      const row = yy * W;
      for (let x = 0; x < w; x++) {
        const xa = Math.floor(x * sx), xb = Math.max(xa + 1, Math.floor((x + 1) * sx));
        let r = 0, g = 0, b = 0, a = 0;
        for (let xx = xa, i = (row + xa) * 4; xx < xb; xx++, i += 4) { r += src[i]; g += src[i + 1]; b += src[i + 2]; a += src[i + 3]; }
        const n = xb - xa, o = x * 4;
        acc[o] += r / n; acc[o + 1] += g / n; acc[o + 2] += b / n; acc[o + 3] += a / n;
      }
    }
    const n = yb - ya, o = y * w * 4;
    for (let i = 0; i < w * 4; i++) out[o + i] = acc[i] / n;
  }
  return { data: out, width: w, height: h };
}

// ---------------------------------------------------------------- image math
// Fast blur (3 box-blur passes ≈ Gaussian). Works on one channel of floats.
function boxH(s, d, w, h, r) {
  const inv = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let acc = 0;
    for (let k = -r - 1; k < r; k++) acc += s[o + clamp(k, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      acc += s[o + Math.min(x + r, w - 1)] - s[o + Math.max(x - r - 1, 0)];
      d[o + x] = acc * inv;
    }
  }
}
function boxV(s, d, w, h, r) {
  const inv = 1 / (2 * r + 1);
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let k = -r - 1; k < r; k++) acc += s[clamp(k, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      acc += s[Math.min(y + r, h - 1) * w + x] - s[Math.max(y - r - 1, 0) * w + x];
      d[y * w + x] = acc * inv;
    }
  }
}
function blurFloat(a, w, h, r) {
  const b = new Float32Array(a.length);
  for (let i = 0; i < 3; i++) { boxH(a, b, w, h, r); boxV(b, a, w, h, r); }
  return a;
}

// Softens the mask edge, only inside the given rectangle (plus a margin) for speed.
function featherMask(src, dst, W, H, r, x0, y0, x1, y1) {
  if (r <= 0) {
    for (let y = y0; y < y1; y++) dst.set(src.subarray(y * W + x0, y * W + x1), y * W + x0);
    return;
  }
  const m = r * 3 + 2;
  const ex0 = Math.max(0, x0 - m), ey0 = Math.max(0, y0 - m);
  const ex1 = Math.min(W, x1 + m), ey1 = Math.min(H, y1 + m);
  const w = ex1 - ex0, h = ey1 - ey0;
  const a = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const so = (y + ey0) * W + ex0;
    for (let x = 0; x < w; x++) a[y * w + x] = src[so + x];
  }
  blurFloat(a, w, h, r);
  for (let y = y0; y < y1; y++) {
    const ro = (y - ey0) * w - ex0;
    const wo = y * W;
    for (let x = x0; x < x1; x++) dst[wo + x] = a[ro + x];
  }
}

function meanColor(data, weights = null) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0, p = 0; p < data.length; i += 7, p = i * 4) {
    const w = weights ? weights[i] / 255 : 1;
    r += data[p] * w; g += data[p + 1] * w; b += data[p + 2] * w; n += w;
  }
  return n > 0 ? [r / n, g / n, b / n] : [128, 128, 128];
}

function bgReferenceColor(doc, s) {
  const b = s.bg;
  if (b.type === 'color') return hexToRgb(b.color);
  if (b.type === 'gradient') {
    const c1 = hexToRgb(b.g1), c2 = hexToRgb(b.g2);
    return c1.map((v, i) => (v + c2[i]) / 2);
  }
  if (b.type === 'image') return state.bgImages.get(b.imageId)?.mean || null;
  if (b.type === 'studio') return hexToRgb(b.studio);
  if (b.type === 'pattern') {
    const c1 = hexToRgb(b.p1), c2 = hexToRgb(b.p2);
    return c1.map((v, i) => v * 0.7 + c2[i] * 0.3);
  }
  if (b.type === 'mono' && doc.origMean) {
    const [r, g, bl] = doc.origMean, y = 0.299 * r + 0.587 * g + 0.114 * bl;
    return [y, y, y];
  }
  if (b.type === 'blur' || b.type === 'original') return doc.origMean;
  return null;
}

// "Match background colors": tint the subject toward the background's average color,
// without changing its brightness.
function harmonizeGains(doc, s) {
  const k = s.adj.harmonize / 100;
  const ref = k ? bgReferenceColor(doc, s) : null;
  if (!ref) return [1, 1, 1];
  const sm = doc.subjMean;
  const g = [0, 1, 2].map((c) => (ref[c] + 8) / (sm[c] + 8));
  const L = 0.299 * g[0] + 0.587 * g[1] + 0.114 * g[2];
  return g.map((v) => 1 + (clamp(v / L, 0.6, 1.6) - 1) * k);
}

// ---- one-color change helpers
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function rgbToHsl(r, g, b, o) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d > 1e-6) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  o[0] = h; o[1] = Math.min(1, s); o[2] = l;
  return o;
}
function hslToRgb(h, s, l, o) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  let r, g, b;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  o[0] = (r + m) * 255; o[1] = (g + m) * 255; o[2] = (b + m) * 255;
  return o;
}
const cl01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// Returns a function that changes one pixel in place ([r,g,b] floats), or null when nothing to do.
function makeColorEdit(cc) {
  if (!cc || !cc.on || !(cc.bright || cc.vib || cc.hue || cc.replace)) return null;
  const [h0, s0, l0] = rgbToHsl(...hexRgb(cc.color), [0, 0, 0]);
  const [ht, st, lt] = rgbToHsl(...hexRgb(cc.to), [0, 0, 0]);
  const tol = (cc.range / 100) * 0.5;
  const vib = cc.vib / 100, br = cc.bright / 100;
  const hsl = [0, 0, 0], rgb = [0, 0, 0];
  const edit = makeColorEditRaw();
  // Photos repeat colors a lot: work out the change once per (slightly rounded) color and reuse it.
  const shift = new Float32Array(64 * 64 * 64 * 3), known = new Uint8Array(64 * 64 * 64), q = [0, 0, 0];
  return (px) => {
    const ri = (px[0] | 0) >> 2, gi = (px[1] | 0) >> 2, bi = (px[2] | 0) >> 2;
    const k = (ri << 12) | (gi << 6) | bi, o = k * 3;
    if (!known[k]) {
      q[0] = ri * 4 + 2; q[1] = gi * 4 + 2; q[2] = bi * 4 + 2;
      edit(q);
      shift[o] = q[0] - (ri * 4 + 2); shift[o + 1] = q[1] - (gi * 4 + 2); shift[o + 2] = q[2] - (bi * 4 + 2);
      known[k] = 1;
    }
    px[0] += shift[o]; px[1] += shift[o + 1]; px[2] += shift[o + 2];
  };
  function makeColorEditRaw() { return (px) => {
    const [h, s, l] = rgbToHsl(px[0], px[1], px[2], hsl);
    // how close this pixel is to the picked color (hue matters only for colorful pixels)
    let hd = Math.abs(h - h0); if (hd > 180) hd = 360 - hd;
    const hueTerm = (hd / 180) * Math.min(1, Math.min(s, s0) * 3);
    const ds = (s - s0) * 0.5, dl = (l - l0) * 0.4;
    const d = Math.sqrt(hueTerm * hueTerm + ds * ds + dl * dl);
    if (d >= tol) return;
    const t = d / tol;
    const w = t < 0.5 ? 1 : 1 - ((t - 0.5) * 2) ** 2 * (3 - 4 * (t - 0.5));
    let nh = h, ns = s, nl = l;
    if (cc.replace) {
      nh = h + (ht - h0);
      ns = s0 < 0.05 ? st : cl01((s * st) / s0);
      nl = cl01(l + (lt - l0));
    }
    nh += cc.hue;
    ns = vib > 0 ? ns + (1 - ns) * vib : ns * (1 + vib);
    nl = br > 0 ? nl + (1 - nl) * br * 0.8 : nl * (1 + br * 0.8);
    hslToRgb(nh, cl01(ns), cl01(nl), rgb);
    px[0] += (rgb[0] - px[0]) * w; px[1] += (rgb[1] - px[1]) * w; px[2] += (rgb[2] - px[2]) * w;
  }; }
}

// What the picked color itself turns into (the same math as above, at full strength).
function ccResultHsl(cc) {
  const [h0, s0, l0] = rgbToHsl(...hexRgb(cc.color), [0, 0, 0]);
  let nh = h0, ns = s0, nl = l0;
  if (cc.replace) [nh, ns, nl] = rgbToHsl(...hexRgb(cc.to), [0, 0, 0]);
  const vib = cc.vib / 100, br = cc.bright / 100;
  nh += cc.hue;
  ns = vib > 0 ? ns + (1 - ns) * vib : ns * (1 + vib);
  nl = br > 0 ? nl + (1 - nl) * br * 0.8 : nl * (1 + br * 0.8);
  return [nh, cl01(ns), cl01(nl)];
}
const cssHsl = (h, s, l) => `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
// Color panel: before/after swatches, colored slider tracks, and the Reset button.
function updateCcLook() {
  const cc = state.s && state.s.cc;
  if (!cc || !$('#ccPreview')) return;
  const [h0, s0, l0] = rgbToHsl(...hexRgb(cc.color), [0, 0, 0]);
  $('#ccBefore').style.background = cc.color;
  $('#ccAfter').style.background = cssHsl(...ccResultHsl(cc));
  $('#ccPreview').classList.toggle('off', !cc.on);
  // tracks start from the picked color, so you see what each slider does to it
  const s = Math.max(s0, 0.15);
  $('#ccBrightBar').style.setProperty('--track', `linear-gradient(90deg, ${cssHsl(h0, s, 0.08)}, ${cssHsl(h0, s0, l0)}, ${cssHsl(h0, s, 0.94)})`);
  $('#ccVibBar').style.setProperty('--track', `linear-gradient(90deg, ${cssHsl(h0, 0, l0)}, ${cssHsl(h0, s0, l0)}, ${cssHsl(h0, 1, Math.min(0.6, Math.max(0.4, l0)))})`);
  const hs = Math.max(s0, 0.6), hl = Math.min(0.62, Math.max(0.42, l0));
  const stops = [-180, -120, -60, 0, 60, 120, 180].map((d) => cssHsl(h0 + d, hs, hl));
  $('#ccHueBar').style.setProperty('--track', `linear-gradient(90deg, ${stops.join(', ')})`);
  $('#ccReset').hidden = JSON.stringify(cc) === JSON.stringify(defaultColorEdit());
}

// Blurred brightness of the original photo, used by Sharpness (small radius) and Structure (large).
function detailBlur(doc, r, glow = false) {
  if (!doc.detailCache || doc.detailCache.src !== doc.origData) doc.detailCache = { src: doc.origData };
  const key = (glow ? 'g' : '') + r;
  if (doc.detailCache[key]) return doc.detailCache[key];
  return (doc.detailCache[key] = lumBlur(doc.origData, doc.W, doc.H, r, glow));
}
// Only the bright parts of a photo (for glows): 0 below light gray, up to 255 for pure white.
const brightPass = (L) => (L > 160 ? (L - 160) * 2.684 : 0);

// ---------------------------------------------------------------- filters (your saved Adjust looks)
// Kept in this browser. Using a filter sets every Adjust slider to it, on whatever "Change" is set to.
const FILTERS_KEY = 'adjFilters';
let filters = (() => {
  try {
    const f = JSON.parse(localStorage.getItem(FILTERS_KEY));
    return Array.isArray(f) ? f.filter((x) => x && typeof x.name === 'string' && x.adj) : [];
  } catch { return []; }
})();
function storeFilters() {
  try { localStorage.setItem(FILTERS_KEY, JSON.stringify(filters)); } catch { /* storage full or blocked */ }
}
function saveFilterFromSliders() {
  const src = state.s.adjTarget === 'bg' ? state.s.adjBg : state.s.adj;
  const adj = {};
  for (const k of Object.keys(defaultAdjust())) if (k !== 'harmonize') adj[k] = src[k] ?? defaultAdjust()[k];
  const input = $('#filterName');
  const name = input.value.trim().slice(0, 30) || `Preset ${filters.length + 1}`;
  const old = filters.findIndex((f) => f.name.toLowerCase() === name.toLowerCase());
  if (old >= 0) filters[old] = { name, adj }; // same name: update it
  else filters.push({ name, adj });
  storeFilters();
  input.value = '';
  renderFilters();
}
function applyFilter(f) {
  changeSetting(() => {
    const look = { ...defaultAdjust(), ...f.adj };
    const t = state.s.adjTarget;
    if (t !== 'bg') state.s.adj = { ...look, harmonize: state.s.adj.harmonize };
    if (t !== 'subject') state.s.adjBg = { ...look, harmonize: 0 };
  }, state.s.adjTarget === 'bg' ? 'adjBg' : 'adj');
}
function renderFilters() {
  const list = $('#filterList');
  list.textContent = '';
  for (const f of filters) {
    const chip = document.createElement('span');
    chip.className = 'filterChip';
    const use = document.createElement('button');
    use.className = 'filterUse';
    use.textContent = f.name;
    use.title = `Use "${f.name}"`;
    use.addEventListener('click', () => { applyFilter(f); $('#presetsDlg').close(); });
    const del = document.createElement('button');
    del.className = 'filterDel';
    del.textContent = '×';
    del.title = `Delete "${f.name}"`;
    del.addEventListener('click', () => {
      if (!confirm(`Delete the preset "${f.name}"? This can't be undone.`)) return;
      filters = filters.filter((x) => x !== f);
      storeFilters();
      renderFilters();
    });
    chip.append(use, del);
    list.append(chip);
  }
  $('#filterEmpty').hidden = filters.length > 0;
}

// Is every Adjust slider at 0? ("Match background" is left out: it only works on the subject.)
const ADJ_KEYS = Object.keys(defaultAdjust()).filter((k) => !['harmonize', 'gradeShHue', 'gradeHiHue', 'grainType', 'grainSize', 'harmonyHue', 'lightSize', 'lightX', 'lightY', 'bwToneHue'].includes(k));
// the B&W color sliders and tone do nothing while B&W is off
const adjustIsPlain = (a) => !a || ADJ_KEYS.every((k) => !a[k] || (k.startsWith('bw') && k !== 'bw' && !a.bw));

// The Adjust sliders, applied to pixels. Used for the subject and for the background.
// src/out: RGBA bytes, W×H. alpha: mask for out's alpha, or null to keep src's alpha.
// gains: extra per-channel multipliers. blurOf(r): blurred brightness of src (for Sharpness/Structure).
const LIGHT_STRENGTH = 0.5;
function adjustPixels(src, out, alpha, W, H, x0, y0, x1, y1, adj, gains, colorEdit, blurOf) {
  const a = { ...defaultAdjust(), ...adj };
  // The Light sliders work at half strength, so each step is gentler (the far end does half as much).
  for (const k of ['exposure', 'brightness', 'contrast', 'brilliance', 'highlights', 'shadows', 'whites', 'blacks',
    'blackPoint', 'crush', 'pushPull', 'rolloff', 'fade']) a[k] *= LIGHT_STRENGTH;
  gains = gains.slice();
  // warmth: more red, less blue; tint: less green = more magenta
  const wm = a.warmth / 100, tn = a.tint / 100;
  gains[0] *= 1 + wm * 0.12; gains[2] *= 1 - wm * 0.12; gains[1] *= 1 - tn * 0.08;
  const bright = 1 + a.brightness / 100;
  // Push/pull (film developing): push = brighter, more contrast, a bit more color; pull = darker, flatter, softer
  const pp = a.pushPull / 100;
  const cf = (1 + a.contrast / 100) * (1 + pp * 0.4);
  const sat = (1 + a.saturation / 100) * (1 + pp * 0.12);
  const expo = 2 ** (a.exposure / 50 + pp / 3); // Exposure ±2 stops; push/pull is mostly contrast, only ±⅓ stop
  // Brilliance: brighten dark parts, pull in bright parts, then add local contrast (below) to bring back detail
  const bril = a.brilliance / 100;
  // Black point: right = more of the darkest tones turn pure black; left = black lifts to dark gray
  const bp = a.blackPoint / 100;
  const bpCut = bp > 0 ? bp * 0.2 : 0, bpLift = bp < 0 ? -bp * 0.12 : 0;
  const crush = a.crush / 100;
  const hi = a.highlights / 100, sh = a.shadows / 100, wh = a.whites / 100, bl = a.blacks / 100, fade = a.fade / 100;
  // tone curve for one channel value (0–255 in, 0–255 out)
  // Soft highlights (film "shoulder"): bright parts ease into white instead of clipping.
  // From 60% up, a smooth curve that reaches white only at 125% (what would have clipped is kept).
  const ro = a.rolloff / 100;
  const shoulder = (t) => {
    if (t <= 0.6) return t;
    if (t >= 1.25) return 1;
    const q = (t - 0.6) / 0.65, q2 = q * q, q3 = q2 * q;
    return (2 * q3 - 3 * q2 + 1) * 0.6 + (q3 - 2 * q2 + q) * 0.65 + (-2 * q3 + 3 * q2);
  };
  const tone = (v) => {
    let t = (((v * expo * bright) - 128) * cf + 128) / 255;
    t = ro && t > 0.6 ? Math.min(1, t) + ro * (shoulder(t) - Math.min(1, t)) : cl01(t);
    const u = 1 - t;
    t += sh * 0.3 * 6.75 * t * u * u;   // lifts / darkens the darker middle
    t += hi * 0.3 * 6.75 * t * t * u;   // brightens / darkens the lighter middle
    t += bl * 0.15 * u * u * u;         // the very darkest parts
    t += wh * 0.15 * t * t * t;         // the very brightest parts
    if (bril) t += bril * 6.75 * (0.22 * t * u * u - 0.16 * t * t * u); // lift shadows, pull in highlights
    t = cl01(t);
    if (bpCut) t = cl01((t - bpCut) / (1 - bpCut));
    else if (bpLift) t = bpLift + t * (1 - bpLift);
    if (fade) t = fade * 0.12 + t * (1 - fade * 0.2); // matte film look: no pure black
    return t * 255;
  };
  const [lr, lg, lb] = gains.map((gain) => {
    const l = new Float32Array(256);
    for (let v = 0; v < 256; v++) l[v] = tone(v) * gain;
    return l;
  });
  const vib = a.vibrance / 100;
  // Color density: right = richer, deeper colors (more color, darker colored parts, like film);
  // left = thinner, lighter colors. Grays don't change.
  const dens = a.density / 100;
  // Skin color: warms or cools only skin tones; right = warmer, left = cooler
  const skin = a.skin / 100;
  const harm = a.harmony / 100, harmCos = Math.cos((a.harmonyHue * Math.PI) / 180), harmSin = Math.sin((a.harmonyHue * Math.PI) / 180);
  // Color grading: a tint for the dark parts and one for the bright parts (brightness stays the same)
  const hueTint = (deg, amt) => {
    const f = (n) => { const k = (n + deg / 30) % 12; return 0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    const c = [f(0), f(8), f(4)], L = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    return c.map((v) => (v - L) * amt * 90);
  };
  // Black & white mixer: each color has its own slider (hue centers in degrees), blended between neighbors
  const bwOn = !!a.bw;
  const BW_HUES = [0, 30, 60, 120, 180, 240, 270, 300, 360];
  const bwW = ['bwRed', 'bwOrange', 'bwYellow', 'bwGreen', 'bwAqua', 'bwBlue', 'bwPurple', 'bwMagenta', 'bwRed'].map((k) => a[k] / 100);
  const bwMix = (hue) => {
    let j = 0; while (hue > BW_HUES[j + 1]) j++;
    const t = (hue - BW_HUES[j]) / (BW_HUES[j + 1] - BW_HUES[j]);
    return bwW[j] + (bwW[j + 1] - bwW[j]) * t;
  };
  const bwMixUsed = bwW.some((w) => w);
  const tBw = bwOn && a.bwTone ? hueTint(a.bwToneHue, (a.bwTone / 100) * 0.6) : null;
  const tSh = a.gradeSh ? hueTint(a.gradeShHue, a.gradeSh / 100) : null;
  const tHi = a.gradeHi ? hueTint(a.gradeHiHue, a.gradeHi / 100) : null;
  // Halation: red-orange glow just around bright parts (film does this). Bloom: bright parts spread a soft warm haze.
  const hal = a.halation / 100, bloom = a.bloom / 100;
  const big = Math.max(W, H);
  const glowH = hal ? blurOf(Math.max(2, Math.round(big / 70)), true) : null;
  const glowB = bloom ? blurOf(Math.max(3, Math.round(big / 35)), true) : null;
  const sharp = a.sharpness / 100, struct = a.structure / 100, grain = a.grain / 100;
  const blurS = sharp ? blurOf(1) : null;
  const blurL = struct || bril ? blurOf(Math.max(2, Math.round(Math.max(W, H) / 150))) : null;
  // Grain: size grows with the photo, so it looks the same on the small preview and the full picture
  const gType = a.grainType | 0;
  const gScale = (Math.max(W, H) / 1600) * (0.5 + (a.grainSize / 100) * 3.5) * (gType === 2 ? 2.2 : 1);
  // Relight: brightness falls off with distance from the light, about like a real lamp (1 / (1 + d²)).
  // Right next to the light it gets a little brighter; far away it goes almost black.
  const rl = a.relight / 100;
  const lx = a.lightX * W, ly = a.lightY * H;
  const lR = (0.08 + (a.lightSize / 100) * 0.9) * Math.max(W, H), lR2 = 1 / (lR * lR);
  const px = [0, 0, 0];
  const c255 =(v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * W + x, p = i * 4;
      if (alpha && !alpha[i]) { out[p + 3] = 0; continue; } // see-through: color never shows
      let r, g, b;
      if (colorEdit && (!alpha || alpha[i])) {
        px[0] = src[p]; px[1] = src[p + 1]; px[2] = src[p + 2];
        colorEdit(px);
        r = lr[c255(px[0])]; g = lg[c255(px[1])]; b = lb[c255(px[2])];
      } else { r = lr[src[p]]; g = lg[src[p + 1]]; b = lb[src[p + 2]]; }
      if (sat !== 1) {
        const L = 0.299 * r + 0.587 * g + 0.114 * b;
        r = L + (r - L) * sat; g = L + (g - L) * sat; b = L + (b - L) * sat;
      }
      if (vib) {
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const cs = mx > 0 ? (mx - mn) / mx : 0; // how colorful it already is
        const k = 1 + vib * (1 - cs) * 1.2;
        const L = 0.299 * r + 0.587 * g + 0.114 * b;
        r = L + (r - L) * k; g = L + (g - L) * k; b = L + (b - L) * k;
      }
      if (dens) {
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const cs = mx > 0 ? (mx - mn) / mx : 0;
        const L = 0.299 * r + 0.587 * g + 0.114 * b;
        const k = 1 + dens * 0.5;                     // more / less color
        const dk = 1 - dens * 0.22 * cs;             // colored parts get deeper (right) or lighter (left)
        r = (L + (r - L) * k) * dk; g = (L + (g - L) * k) * dk; b = (L + (b - L) * k) * dk;
      }
      if (crush) {
        // Shadow crush: the darker a pixel, the harder it is pushed to black; bright parts barely move.
        // Done on brightness, so colors keep their look.
        const L = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (L > 0) {
          const t = Math.min(1, L), k = t ** (crush * 2.2 * (1 - t) * (1 - t)); // new brightness ÷ old
          r *= k; g *= k; b *= k;
        }
      }
      if (harm) {
        // Color harmony: turn each color's hue part of the way toward the chosen one (brightness kept).
        // Nearly gray parts also pick up a little of that color, so the whole photo shares one color family.
        const L = 0.299 * r + 0.587 * g + 0.114 * b;
        const cr = r - L, cg = g - L, cb = b - L;
        const hx = cr - 0.5 * (cg + cb), hy = 0.8660254 * (cg - cb);
        // blend toward the same amount of the chosen color: far-off colors fade through gray, not the rainbow
        const m = Math.hypot(hx, hy);
        const mt = m + 22 * Math.max(0, 1 - m / 70) * Math.min(1, L / 40); // grays pick up some color too (not pure black)
        const nx = hx + (mt * harmCos - hx) * harm, ny = hy + (mt * harmSin - hy) * harm;
        let nr = (2 / 3) * nx, ng = -nx / 3 + ny / 1.7320508, nb = -nx / 3 - ny / 1.7320508;
        const dl = 0.299 * nr + 0.587 * ng + 0.114 * nb; // keep the brightness the same
        r = L + nr - dl; g = L + ng - dl; b = L + nb - dl;
      }
      if (skin) {
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
        if (c > 0 && mx === r && mx > 40) {
          const hue = (60 * (g - b)) / c;            // red–orange–yellow side: skin lives near 25°
          const cs = c / mx;
          const w = Math.max(0, 1 - Math.abs(hue - 25) / 32) * Math.min(1, cs / 0.1) * Math.max(0, Math.min(1, (0.85 - cs) / 0.2));
          if (w > 0) {
            // warm (right) = more red/gold, less blue; cool (left) = less red, more blue. Brightness stays the same.
            const k = skin * w;
            const L0 = 0.299 * r + 0.587 * g + 0.114 * b;
            r *= 1 + k * 0.14; g *= 1 + k * 0.03; b *= 1 - k * 0.18;
            const d = L0 - (0.299 * r + 0.587 * g + 0.114 * b);
            r += d; g += d; b += d;
          }
        }
      }
      if (bwOn) {
        // gray from brightness, then each color's slider makes its parts lighter or darker
        let L = 0.299 * r + 0.587 * g + 0.114 * b;
        if (bwMixUsed) {
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
          if (c > 0 && mx > 0) {
            let hue = mx === r ? (60 * (g - b)) / c : mx === g ? 60 * ((b - r) / c + 2) : 60 * ((r - g) / c + 4);
            if (hue < 0) hue += 360;
            const w = bwMix(hue) * Math.min(1, (c / mx) * 1.4); // stronger colors move more; grays not at all
            const Lc = L < 0 ? 0 : L > 255 ? 255 : L;
            L = Lc + (w > 0 ? (255 - Lc) * w * 0.7 : Lc * w * 0.7);
          }
        }
        r = g = b = L;
        if (tBw) {
          // tone (sepia, cool…): strongest in the middle tones, so black stays black and white stays white
          const t = Math.max(0, Math.min(1, L / 255)), k = 4 * t * (1 - t);
          r += tBw[0] * k; g += tBw[1] * k; b += tBw[2] * k;
        }
      }
      if (tSh || tHi) {
        const L = Math.max(0, Math.min(1, (0.299 * r + 0.587 * g + 0.114 * b) / 255));
        const ws = tSh ? (1 - L) * (1 - L) : 0, wh = tHi ? L * L : 0;
        if (tSh) { r += tSh[0] * ws; g += tSh[1] * ws; b += tSh[2] * ws; }
        if (tHi) { r += tHi[0] * wh; g += tHi[1] * wh; b += tHi[2] * wh; }
      }
      if (glowH || glowB) {
        const here = brightPass(0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2]);
        if (glowH) {
          const h = Math.max(0, glowH[i] - here * 0.6) / 255 * hal; // mostly next to the bright part, not on it
          r += h * 150; g += h * 45; b += h * 8;
        }
        if (glowB) {
          const k = Math.min(1, (glowB[i] / 255) * bloom * 1.3);
          r += (255 - r) * k; g += (245 - g) * k; b += (225 - b) * k * 0.9;
        }
      }
      if (blurS || blurL) {
        const L0 = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
        let d = 0;
        if (blurS) d += (L0 - blurS[i]) * sharp * 2.5;
        if (blurL) {
          const dl = L0 - blurL[i];
          if (struct) d += struct > 0 ? dl * struct * 0.9 * (1 - Math.abs(L0 - 128) / 160) : dl * struct * 0.7;
          if (bril) d += dl * bril * 0.5 * (1 - Math.abs(L0 - 128) / 180); // Brilliance: hidden detail
        }
        r += d; g += d; b += d;
      }
      if (rl) {
        const fall = 1 / (1 + ((x - lx) * (x - lx) + (y - ly) * (y - ly)) * lR2);
        const f = 1 - rl * 0.95 * (1 - fall) + rl * 0.15 * fall;
        r *= f; g *= f; b *= f;
      }
      if (grain) {
        const Lg = Math.max(0, Math.min(1, (0.299 * r + 0.587 * g + 0.114 * b) / 255));
        const mid = 0.25 + 3 * Lg * (1 - Lg); // film grain: strongest in the middle tones
        const amt = grain * 30;
        if (gType === 1) { // color film: each color has its own grain
          const k = amt * mid * 0.9;
          r += grainNoise(x, y, gScale, 1) * k; g += grainNoise(x, y, gScale, 2) * k; b += grainNoise(x, y, gScale, 3) * k;
        } else if (gType === 3) { // digital: sharp, even everywhere, a little color speckle
          const s = Math.max(1, gScale * 0.6);
          const n = grainHash((x / s) | 0, (y / s) | 0, 0) * amt * 0.8;
          r += n + grainHash((x / s) | 0, (y / s) | 0, 1) * amt * 0.25; g += n; b += n + grainHash((x / s) | 0, (y / s) | 0, 2) * amt * 0.25;
        } else { // film (fine, two layers) or soft clumps (bigger, smoother)
          const n = (gType === 2 ? grainNoise(x, y, gScale, 0) * 1.2
            : grainNoise(x, y, gScale, 0) * 0.75 + grainNoise(x, y, gScale * 0.5, 4) * 0.4) * amt * mid;
          r += n; g += n; b += n;
        }
      }
      out[p] = r; out[p + 1] = g; out[p + 2] = b; out[p + 3] = alpha ? alpha[i] : src[p + 3];
    }
  }
}

// Grain noise: a repeatable random value (-1…1) per spot, and a smooth version that can be bigger than a pixel.
function grainHash(x, y, seed) {
  let h = Math.imul(x + 1 + seed * 7919, 374761393) ^ Math.imul(y + 1 + seed * 104729, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h & 1023) / 511.5 - 1;
}
function grainNoise(x, y, scale, seed) {
  if (scale <= 1) return grainHash(x, y, seed);
  const fx = x / scale, fy = y / scale, ix = Math.floor(fx), iy = Math.floor(fy);
  let tx = fx - ix, ty = fy - iy;
  tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
  const a = grainHash(ix, iy, seed), b = grainHash(ix + 1, iy, seed);
  const c = grainHash(ix, iy + 1, seed), d = grainHash(ix + 1, iy + 1, seed);
  return (a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty) * 1.5; // smoothing lowers it; bring it back up
}

// Blurred brightness of any RGBA pixels (for Sharpness / Structure on the background).
function lumBlur(src, W, H, r, glow = false) {
  const a = new Float32Array(W * H);
  for (let i = 0, p = 0; i < a.length; i++, p += 4) {
    const L = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
    a[i] = glow ? brightPass(L) : L;
  }
  return blurFloat(a, W, H, r);
}

// A copy of a background picture with the background's Adjust sliders applied. Cached, so
// moving the subject or redrawing doesn't redo the work. `tag` names the cache slot.
function adjustedBg(doc, s, img, tag) {
  if (adjustIsPlain(s.adjBg)) return img;
  // while a slider is dragged, work on a smaller copy so it keeps up; full size on release
  const quick = state.sliding && img.width * img.height > PREVIEW_PX;
  if (quick) tag += ':quick';
  doc.bgAdjCache ||= new Map();
  const key = JSON.stringify(s.adjBg);
  const hit = doc.bgAdjCache.get(tag);
  if (hit && hit.img === img && hit.key === key && hit.src === doc.origData && hit.iw === img.width && hit.ih === img.height) return hit.out;
  const k = quick ? Math.sqrt(PREVIEW_PX / (img.width * img.height)) : 1;
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const blurs = {};
  const src = data.data.slice();
  adjustPixels(src, data.data, null, w, h, 0, 0, w, h, s.adjBg, [1, 1, 1], null,
    (r, glow) => (blurs[(glow ? 'g' : '') + r] ||= lumBlur(src, w, h, r, glow)));
  ctx.putImageData(data, 0, 0);
  // the full-size photo background keeps its pixels and blurs, so a brush stroke or a Face / Body
  // slider can redo just the part that changed (see photoEdited)
  const keep = tag === 'orig' && k === 1 ? { full: data, blurs } : {};
  doc.bgAdjCache.set(tag, { img, key, src: doc.origData, iw: img.width, ih: img.height, out: c, ...keep });
  return c;
}

// Brightness blur of the photo, redone only inside rect (the blur reaches 3r past it, so it
// works on rect plus that margin). Same result there as blurring the whole photo, much faster.
function blurInRect(out, src, W, H, r, glow, [x0, y0, x1, y1]) {
  const m = 3 * r + 2;
  const ex0 = Math.max(0, x0 - m), ey0 = Math.max(0, y0 - m), ex1 = Math.min(W, x1 + m), ey1 = Math.min(H, y1 + m);
  const w = ex1 - ex0, h = ey1 - ey0;
  const a = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0, p = ((y + ey0) * W + ex0) * 4, o = y * w; x < w; x++, p += 4) {
      const L = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
      a[o + x] = glow ? brightPass(L) : L;
    }
  }
  blurFloat(a, w, h, r);
  for (let y = y0; y < y1; y++) {
    const ro = (y - ey0) * w - ex0, wo = y * W;
    for (let x = x0; x < x1; x++) out[wo + x] = a[ro + x];
  }
}

// The smallest box around the pixels that differ between two photos of the same size; null if none.
function changedRect(a, b, W, H) {
  if (!a || !b || a.length !== b.length) return [0, 0, W, H];
  const A = new Uint32Array(a.buffer, a.byteOffset, W * H), B = new Uint32Array(b.buffer, b.byteOffset, W * H);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) {
    const o = y * W;
    let l = 0;
    while (l < W && A[o + l] === B[o + l]) l++;
    if (l === W) continue;
    let r = W - 1;
    while (A[o + r] === B[o + r]) r--;
    if (l < x0) x0 = l;
    if (r + 1 > x1) x1 = r + 1;
    if (y < y0) y0 = y;
    y1 = y + 1;
  }
  return x1 > x0 ? [x0, y0, x1, y1] : null;
}

// A brush stroke starts on a fresh copy of the photo (the old one stays in the undo history).
// Nothing has changed yet, so the caches made for the old copy still fit the new one.
function photoCopied(doc, old) {
  if (doc.detailCache && doc.detailCache.src === old) doc.detailCache.src = doc.origData;
  if (doc.bgAdjCache) for (const e of doc.bgAdjCache.values()) if (e.src === old) e.src = doc.origData;
}

// The photo changed, but only inside rect (null = nothing changed; old = the photo the caches were
// made for). The brightness blurs (Sharpness, Structure, glows) and the adjusted background are
// redone just there. Throwing them away instead meant redoing them for the whole photo on the next
// redraw: about a second on a big photo, each time a brush was pressed or let go, or a slider moved.
function photoEdited(doc, old, rect) {
  const W = doc.W, H = doc.H, n = W * H, src = doc.origData;
  doc.blurCache = null; doc.monoCache = null; // small (480 px), quick to redo
  const fits = (b) => b && b.length === n;
  const redo = (blurs) => {
    for (const k of Object.keys(blurs)) {
      if (k === 'src') continue;
      if (!fits(blurs[k])) return false;
      blurInRect(blurs[k], src, W, H, +k.replace('g', ''), k[0] === 'g', rect);
    }
    return true;
  };
  const dc = doc.detailCache;
  if (dc && dc.src === old && src.length === n * 4 && (!rect || redo(dc))) dc.src = src;
  else doc.detailCache = null;
  if (!doc.bgAdjCache) return;
  for (const [tag, e] of doc.bgAdjCache) {
    if (e.src !== old) { doc.bgAdjCache.delete(tag); continue; }
    if (tag === 'image') { e.src = src; continue; } // a picture of your own: not made from the photo
    if (tag !== 'orig' || !e.full || e.full.width !== W || e.full.height !== H || src.length !== n * 4) { doc.bgAdjCache.delete(tag); continue; }
    if (rect) {
      if (!redo(e.blurs)) { doc.bgAdjCache.delete(tag); continue; }
      const [x0, y0, x1, y1] = rect;
      adjustPixels(src, e.full.data, null, W, H, x0, y0, x1, y1, JSON.parse(e.key), [1, 1, 1], null,
        (r, glow) => (e.blurs[(glow ? 'g' : '') + r] ||= lumBlur(src, W, H, r, glow)));
      e.out.getContext('2d').putImageData(e.full, 0, 0, x0, y0, x1 - x0, y1 - y0);
    }
    e.src = src;
  }
}

// While an Adjust slider is dragged, the subject is redone on a small copy (about this many
// pixels) so the slider keeps up. Letting go makes the full-size one.
const PREVIEW_PX = 600000;
function buildPreview(doc, s) {
  const { W, H } = doc;
  const k = Math.min(1, Math.sqrt(PREVIEW_PX / (W * H)));
  if (!doc.prev) {
    const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    const c = makeCanvas(w, h);
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(doc.orig, 0, 0, w, h);
    const src = cx.getImageData(0, 0, w, h).data;
    const alpha = new Uint8ClampedArray(w * h), fx = W / w, fy = H / h;
    for (let y = 0; y < h; y++) {
      const row = Math.min(H - 1, Math.floor((y + 0.5) * fy)) * W;
      for (let x = 0; x < w; x++) alpha[y * w + x] = doc.feathered[row + Math.min(W - 1, Math.floor((x + 0.5) * fx))];
    }
    doc.prev = { w, h, src, alpha, img: cx.createImageData(w, h), canvas: c, blurs: {}, ready: false };
  }
  const p = doc.prev;
  adjustPixels(p.src, p.img.data, p.alpha, p.w, p.h, 0, 0, p.w, p.h, s.adj,
    harmonizeGains(doc, s), makeColorEdit(s.cc), (r, glow) => (p.blurs[(glow ? 'g' : '') + r] ||= lumBlur(p.src, p.w, p.h, r, glow)));
  p.canvas.getContext('2d').putImageData(p.img, 0, 0);
  p.ready = true;
}

// Builds the cut-out subject (colors adjusted, mask applied) into doc.subject.
function buildSubject(doc, s, rect = null, reblur = true) {
  const { W, H } = doc;
  const [x0, y0, x1, y1] = rect || [0, 0, W, H];
  if (x1 <= x0 || y1 <= y0) return;
  // Edge softness grows with the photo, so it looks the same on big and small photos
  // (20 = about 2.5% of the long side; it used to be 20 photo pixels, too small to see on big photos).
  if (reblur) featherMask(doc.mask, doc.feathered, W, H, Math.round(s.feather * Math.max(W, H) / 800), x0, y0, x1, y1);
  if (!rect) doc.subjMean = meanColor(doc.origData, doc.mask);

  adjustPixels(doc.origData, doc.subjImg.data, doc.feathered, W, H, x0, y0, x1, y1, s.adj,
    harmonizeGains(doc, s), makeColorEdit(s.cc), (r, glow) => detailBlur(doc, r, glow));
  doc.subject.getContext('2d').putImageData(doc.subjImg, 0, 0, x0, y0, x1 - x0, y1 - y0);
}

// Blurred copy of the original photo, used for the "Blur" background.
function getBlurred(doc, amount) {
  if (doc.blurCache && doc.blurCache.amount === amount) return doc.blurCache.canvas;
  const k = Math.min(1, 480 / Math.max(doc.W, doc.H));
  const c = makeCanvas(doc.W * k, doc.H * k);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(doc.orig, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const n = c.width * c.height;
  const r = Math.max(1, Math.round(amount * 0.6));
  for (let ch = 0; ch < 3; ch++) {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = img.data[i * 4 + ch];
    blurFloat(a, c.width, c.height, r);
    for (let i = 0; i < n; i++) img.data[i * 4 + ch] = a[i];
  }
  ctx.putImageData(img, 0, 0);
  doc.blurCache = { amount, canvas: c };
  return c;
}

// Black & white copy of the original photo (optionally blurred), for the "B&W" background.
function getMono(doc, amount) {
  if (doc.monoCache && doc.monoCache.amount === amount) return doc.monoCache.canvas;
  const src = amount > 0 ? getBlurred(doc, amount) : doc.orig;
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = d[i + 1] = d[i + 2] = y;
  }
  ctx.putImageData(img, 0, 0);
  doc.monoCache = { amount, canvas: c };
  return c;
}

// Repeating shapes in two colors, for the "Pattern" background.
function drawPattern(ctx, b, ow, oh) {
  ctx.fillStyle = b.p1;
  ctx.fillRect(0, 0, ow, oh);
  const cell = Math.max(4, Math.round(Math.min(ow, oh) * b.pSize / 100));
  ctx.save();
  ctx.fillStyle = b.p2;
  if (b.pType === 'stripes') {
    const D = Math.hypot(ow, oh);
    ctx.translate(ow / 2, oh / 2);
    ctx.rotate(Math.PI / 4);
    for (let x = -D; x < D; x += cell) ctx.fillRect(x, -D, cell / 2, 2 * D);
  } else if (b.pType === 'checks') {
    for (let y = 0, r = 0; y < oh; y += cell, r++)
      for (let x = (r % 2) * cell; x < ow; x += cell * 2) ctx.fillRect(x, y, cell, cell);
  } else if (b.pType === 'grid') {
    const w = Math.max(1, Math.round(cell * 0.06));
    for (let x = cell / 2; x < ow; x += cell) ctx.fillRect(x - w / 2, 0, w, oh);
    for (let y = cell / 2; y < oh; y += cell) ctx.fillRect(0, y - w / 2, ow, w);
  } else {
    const rad = cell * 0.22;
    ctx.beginPath();
    for (let y = cell / 2, r = 0; y < oh + cell; y += cell, r++)
      for (let x = (r % 2) * cell / 2; x < ow + cell; x += cell) {
        ctx.moveTo(x + rad, y);
        ctx.arc(x, y, rad, 0, Math.PI * 2);
      }
    ctx.fill();
  }
  ctx.restore();
}

// Plain backdrop with a soft light in the middle and darker edges, for the "Studio" background.
function drawStudio(ctx, b, ow, oh) {
  ctx.fillStyle = b.studio;
  ctx.fillRect(0, 0, ow, oh);
  const k = b.studioLight / 100, cx = ow / 2, cy = oh * 0.42;
  const R = Math.hypot(ow, oh) * 0.6;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, `rgba(255,255,255,${0.45 * k})`);
  g.addColorStop(0.4, `rgba(255,255,255,${0.12 * k})`);
  g.addColorStop(0.7, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${0.5 * k})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ow, oh);
}

// ---------------------------------------------------------------- drawing
function outSize(doc, s) {
  if (s.crop === 'free' && s.cropSize) return [Math.max(1, Math.round(doc.W * s.cropSize[0])), Math.max(1, Math.round(doc.H * s.cropSize[1]))];
  const ratio = CROPS[s.crop];
  if (!ratio) return [doc.W, doc.H];
  const base = Math.max(doc.W, doc.H);
  return ratio >= 1 ? [base, Math.round(base / ratio)] : [Math.round(base * ratio), base];
}
const fitScale = (doc, ow, oh, s) => Math.min(ow / doc.W, oh / doc.H) * s.t.s;

function drawCover(ctx, img, ow, oh) {
  const k = Math.max(ow / img.width, oh / img.height);
  const w = img.width * k, h = img.height * k;
  ctx.drawImage(img, (ow - w) / 2, (oh - h) / 2, w, h);
}

const SYNTH_BG = ['color', 'gradient', 'studio', 'pattern'];
function drawBackground(ctx, doc, s, ow, oh) {
  const b = s.bg;
  if (SYNTH_BG.includes(b.type) && !adjustIsPlain(s.adjBg)) {
    // draw it once to its own canvas so the background sliders can work on its pixels
    const key = JSON.stringify([b, ow, oh]);
    if (!doc.bgRaw || doc.bgRaw.key !== key) {
      const c = makeCanvas(ow, oh);
      drawPlainBg(c.getContext('2d'), b, ow, oh);
      doc.bgRaw = { key, c };
    }
    ctx.drawImage(adjustedBg(doc, s, doc.bgRaw.c, 'synth'), 0, 0, ow, oh);
  } else if (SYNTH_BG.includes(b.type)) {
    drawPlainBg(ctx, b, ow, oh);
  } else if (b.type === 'image') {
    const im = state.bgImages.get(b.imageId);
    if (im) drawCover(ctx, adjustedBg(doc, s, im.canvas, 'image'), ow, oh);
  } else if (b.type === 'blur') {
    drawCover(ctx, adjustedBg(doc, s, getBlurred(doc, b.blur), 'blur'), ow, oh);
  } else if (b.type === 'mono') {
    // the photo's own background in black & white, lined up with the subject
    ctx.save();
    applySubjectTransform(ctx, doc, s, ow, oh);
    ctx.drawImage(adjustedBg(doc, s, getMono(doc, b.monoBlur), 'mono'), -doc.W / 2, -doc.H / 2, doc.W, doc.H);
    ctx.restore();
  } else if (b.type === 'original') {
    // the photo's own background, lined up with the subject
    ctx.save();
    applySubjectTransform(ctx, doc, s, ow, oh);
    ctx.drawImage(adjustedBg(doc, s, doc.orig, 'orig'), -doc.W / 2, -doc.H / 2, doc.W, doc.H);
    ctx.restore();
  }
}

// Backgrounds made from settings alone (no photo): color, gradient, studio, pattern.
function drawPlainBg(ctx, b, ow, oh) {
  if (b.type === 'color') {
    ctx.fillStyle = b.color;
    ctx.fillRect(0, 0, ow, oh);
  } else if (b.type === 'gradient') {
    let g;
    if (b.gType === 'radial') {
      g = ctx.createRadialGradient(ow / 2, oh / 2, 0, ow / 2, oh / 2, Math.hypot(ow, oh) / 2);
    } else {
      const a = (b.gAngle * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
      const half = (Math.abs(ow * dx) + Math.abs(oh * dy)) / 2;
      g = ctx.createLinearGradient(ow / 2 - dx * half, oh / 2 - dy * half, ow / 2 + dx * half, oh / 2 + dy * half);
    }
    g.addColorStop(0, b.g1);
    g.addColorStop(1, b.g2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ow, oh);
  } else if (b.type === 'studio') {
    drawStudio(ctx, b, ow, oh);
  } else if (b.type === 'pattern') {
    drawPattern(ctx, b, ow, oh);
  }
}

// Place the cut-out person (or the whole photo, if nothing is cut out) in the middle of the page.
// how: 'fit' = as big as fits, with a small margin; 'fill' = covers the page edge to edge;
// 'center' = size stays. Rotation and flip stay as they are.
function fitSubjectToPage(doc, s, how = 'fit') {
  const W = doc.W, H = doc.H, m = doc.mask;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      if (m[row + x] < 128) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; } // nothing visible: use the whole photo
  const [ow, oh] = outSize(doc, s);
  const a = (s.t.r * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const rw = bw * Math.abs(cos) + bh * Math.abs(sin), rh = bw * Math.abs(sin) + bh * Math.abs(cos);
  const MARGIN = 0.92; // leave 4% free on each side
  const base = Math.min(ow / W, oh / H); // what size 100% means
  const sc = how === 'center' ? s.t.s
    : clamp((how === 'fill' ? Math.max(ow / rw, oh / rh) : Math.min((ow * MARGIN) / rw, (oh * MARGIN) / rh)) / base, 0.1, 4);
  const fs = base * sc;
  // put the middle of the person in the middle of the page
  const cx = ((x0 + x1 + 1) / 2 - W / 2) * (s.t.f ? -1 : 1), cy = (y0 + y1 + 1) / 2 - H / 2;
  s.t = { ...s.t, s: sc, x: 0.5 - ((cx * cos - cy * sin) * fs) / ow, y: 0.5 - ((cx * sin + cy * cos) * fs) / oh };
}

function applySubjectTransform(ctx, doc, s, ow, oh) {
  const t = s.t, fs = fitScale(doc, ow, oh, s);
  ctx.translate(t.x * ow, t.y * oh);
  ctx.rotate((t.r * Math.PI) / 180);
  ctx.scale(t.f ? -fs : fs, fs); // f = flipped left to right
}

// Draws the final picture. pxScale is used when exporting at a smaller size.
function render(ctx, doc, s, ow, oh, opts = {}) {
  ctx.save();
  ctx.clearRect(0, 0, ow, oh);
  drawBackground(ctx, doc, s, ow, oh);
  const unit = (Math.max(ow, oh) / 1000) * (opts.pxScale || 1);
  const texts = (s.texts || []).filter((t) => t.text && t.text.trim());
  const cutNow = hasCutout(doc);
  const behind = texts.filter((t) => t.behind), cut = behind.length > 0 && cutNow;
  let front = texts.filter((t) => !t.behind);
  // Background kept, but the subject and background have their own sliders (Relight or Adjust set
  // to Subject / Background): the photo gets the background's sliders, then the subject outline
  // is drawn on top with the subject's own.
  const split = !cutNow && JSON.stringify(s.adj) !== JSON.stringify(s.adjBg || s.adj) ? subjectCanvas(doc) : null;
  if (cut) drawTextList(ctx, behind, ow, oh);

  ctx.save();
  applySubjectTransform(ctx, doc, s, ow, oh);
  if (opts.ghost) {
    ctx.globalAlpha = 0.3;
    ctx.drawImage(doc.orig, -doc.W / 2, -doc.H / 2);
    ctx.globalAlpha = 1;
  }
  if (s.shadow.on) {
    ctx.shadowColor = `rgba(0,0,0,${s.shadow.opacity})`;
    ctx.shadowBlur = s.shadow.blur * unit;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = s.shadow.dist * unit;
  }
  const quick = state.sliding && doc.prev && doc.prev.ready && !opts.final;
  const img = quick ? doc.prev.canvas : doc.subject;
  ctx.drawImage(split ? adjustedBg(doc, s, doc.orig, 'orig') : img, -doc.W / 2, -doc.H / 2, doc.W, doc.H);
  ctx.restore();

  // Text: "behind the person" text goes under the person, the rest on top.
  // With a cutout, the person is drawn apart already; otherwise the subject outline says where they are.
  if (split || (behind.length && !cut)) {
    const m = split || subjectCanvas(doc);
    if (m) { drawTextList(ctx, behind, ow, oh); drawOccluder(ctx, doc, s, ow, oh, img, m); }
    else front = texts; // still looking for the person: show it on top for now
  }
  drawTextList(ctx, front, ow, oh);

  if (s.crop === 'circle' || s.cropRound) {
    ctx.globalCompositeOperation = 'destination-in';
    ctx.beginPath();
    ctx.arc(ow / 2, oh / 2, Math.min(ow, oh) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

// The photo as it was opened, drawn over the canvas from the left edge up to x.
function drawBefore(ctx, doc, s, ow, oh, x) {
  const img = doc.first || doc.orig;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, x, oh);
  ctx.clip();
  ctx.clearRect(0, 0, x, oh);
  applySubjectTransform(ctx, doc, s, ow, oh);
  ctx.drawImage(img, -img.width / 2, -img.height / 2); // stretch may have changed doc.W/H
  ctx.restore();
}

// "Hold to see the original": the whole canvas shows the photo as it was opened.
function drawPeek(ctx, doc, s, ow, oh) {
  drawBefore(ctx, doc, s, ow, oh, ow);
  const unit = Math.max(ow, oh) / 1000;
  ctx.save();
  ctx.font = `600 ${16 * unit}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.textBaseline = 'middle';
  const pad = 14 * unit;
  ctx.fillText('Before', pad, pad * 1.5);
  ctx.restore();
}

// ---------------------------------------------------------------- screen rendering
const view = $('#view');
const vctx = view.getContext('2d');
let frameQueued = false;
let pendingRect = null, pendingFull = false, pendingReblur = false, pendingPreview = false;
function requestPreview() {
  pendingPreview = true;
  requestRender();
}

function requestRender() {
  if (frameQueued) return;
  frameQueued = true;
  requestAnimationFrame(drawFrame);
}
function requestSubject(rect = null, reblur = true) {
  if (!rect) pendingFull = true;
  else if (!pendingRect) pendingRect = rect.slice();
  else {
    pendingRect[0] = Math.min(pendingRect[0], rect[0]);
    pendingRect[1] = Math.min(pendingRect[1], rect[1]);
    pendingRect[2] = Math.max(pendingRect[2], rect[2]);
    pendingRect[3] = Math.max(pendingRect[3], rect[3]);
  }
  pendingReblur = pendingReblur || reblur;
  requestRender();
}
function flushSubject() {
  const doc = state.doc;
  if (doc && pendingPreview && state.sliding && !pendingFull && !pendingRect) {
    pendingPreview = false;
    buildPreview(doc, state.s);
    return;
  }
  pendingPreview = false;
  if (!doc || (!pendingFull && !pendingRect)) return;
  buildSubject(doc, state.s, pendingFull ? null : pendingRect, pendingReblur || pendingFull);
  pendingFull = false;
  pendingRect = null;
  pendingReblur = false;
}
function drawFrame() {
  frameQueued = false;
  const doc = state.doc;
  if (!doc) return;
  if (state.stretch.drag) { drawStretchDrag(vctx, view.width, view.height); return; } // dragging the Stretch amount
  flushSubject();
  const [ow, oh] = outSize(doc, state.s);
  if (view.width !== ow || view.height !== oh) {
    view.width = ow;
    view.height = oh;
  }
  render(vctx, doc, state.s, ow, oh, { ghost: state.tool !== 'move' && state.tool !== 'text' && state.panel !== 'shape' });
  if (isSelecting() && state.sel) drawSelection(vctx, doc, state.s, ow, oh);
  if (state.tool === 'stretch') drawStretchLines(vctx, doc, state.s, ow, oh);
  if (outlineMode() && !state.peek) drawOutlineTint(vctx, doc, state.s, ow, oh);
  if (state.lightPlacing) drawLightMark(vctx, doc, state.s, ow, oh);
  if (healCanvas) {
    vctx.save();
    applySubjectTransform(vctx, doc, state.s, ow, oh);
    vctx.globalAlpha = 0.45;
    vctx.drawImage(healCanvas, -doc.W / 2, -doc.H / 2);
    vctx.restore();
  }
  if (!state.peek) {
    if (cropActive()) drawCropBox(vctx, ow, oh);
    else if (state.tool === 'text') drawTextSel(vctx, ow, oh);
  }
  positionTextEdit();
  if (state.peek) drawPeek(vctx, doc, state.s, ow, oh);
  updateExportInfo();
  if (sculpt.coverOff) { sculpt.coverOff = false; sculptPrevEnd(); }
}

// ---------------------------------------------------------------- crop (Shape panel)
// While the Shape panel is open a box sits on the page. "Free" lets it take any shape; every
// other shape keeps the box at its ratio. Cropping makes the page the box. The picture is not
// resampled: the subject, the text and the photo's own background stay where they were.
const SHAPE_RATIOS = { square: 1, portrait: 4 / 5, story: 9 / 16, landscape: 16 / 9, passport: 35 / 45, circle: 1 };
const cropActive = () => state.panel === 'shape' && !!state.doc && !state.peek && ensureCropBox();
const shapeRatio = (shape) => (shape === 'original' ? state.doc.W / state.doc.H : SHAPE_RATIOS[shape] || 0);
// The biggest box of the picked shape that fits on the page, in the middle (Free: the whole page).
function shapeBox(shape, pw, ph) {
  const r = shapeRatio(shape);
  let w = pw, h = ph;
  if (r) { w = Math.min(pw, ph * r); h = w / r; }
  return { x: (pw - w) / 2, y: (ph - h) / 2, w, h, pw, ph, changed: w < pw - 1 || h < ph - 1 };
}
// While the Shape panel is open there is always a box.
function ensureCropBox() {
  const [ow, oh] = outSize(state.doc, state.s), b = state.cropBox;
  if (!b || b.pw !== ow || b.ph !== oh) state.cropBox = shapeBox(state.cropShape, ow, oh);
  return true;
}
function pickCropShape(shape) {
  state.cropShape = shape;
  if (state.doc) {
    const [ow, oh] = outSize(state.doc, state.s);
    state.cropBox = shapeBox(shape, ow, oh);
  }
  syncUI();
  requestRender();
}

// Move everything on the page so that a point at (ox, oy) on the old page (fw × fh) becomes
// the top-left corner of the new page (tw × th). Pixels keep their size.
function reframe(doc, s, fw, fh, tw, th, ox, oy) {
  const t = s.t;
  t.x = (t.x * fw - ox) / tw;
  t.y = (t.y * fh - oy) / th;
  t.s *= Math.min(fw / doc.W, fh / doc.H) / Math.min(tw / doc.W, th / doc.H);
  for (const tx of s.texts || []) {
    tx.x = (tx.x * fw - ox) / tw;
    tx.y = (tx.y * fh - oy) / th;
    tx.size *= fh / th;
  }
}
function applyCropBox() {
  const doc = state.doc, b = state.cropBox, round = state.cropShape === 'circle';
  state.cropBox = null;
  if (!doc || !b) return;
  const [ow, oh] = outSize(doc, state.s);
  const x = Math.round(b.x), y = Math.round(b.y), w = Math.max(1, Math.round(b.w)), h = Math.max(1, Math.round(b.h));
  const whole = w >= ow - 1 && h >= oh - 1;
  if (whole && round === !!state.s.cropRound) { syncUI(); requestRender(); return; } // nothing to cut
  changeSetting(() => {
    const s = state.s;
    s.cropRound = round;
    if (whole) return;
    if (s.crop !== 'free' || !s.cropOrigin) s.cropOrigin = { crop: s.crop, cropSize: s.cropSize, x: 0, y: 0 };
    reframe(doc, s, ow, oh, w, h, x, y);
    s.cropOrigin.x += x;
    s.cropOrigin.y += y;
    s.crop = 'free';
    s.cropSize = [w / doc.W, h / doc.H];
  }, 'crop');
}
// A crop → the page it was cut from, with everything back in its place.
function uncrop(doc, s) {
  if (!doc || s.crop !== 'free' || !s.cropOrigin) return;
  const o = s.cropOrigin;
  const [cw, ch] = outSize(doc, s), [w0, h0] = outSize(doc, { crop: o.crop, cropSize: o.cropSize });
  reframe(doc, s, cw, ch, w0, h0, -o.x, -o.y);
  s.crop = o.crop;
  s.cropSize = o.cropSize;
  s.cropOrigin = null;
}
// "Reset": the whole photo again, in its own shape.
function resetCrop() {
  if (!state.doc) return;
  state.cropBox = null;
  const s = state.s;
  if (s.crop === 'original' && !s.cropRound) { requestRender(); return; }
  changeSetting(() => {
    uncrop(state.doc, s);
    s.crop = 'original';
    s.cropSize = null;
    s.cropRound = false;
  }, 'crop');
}
function resetCropBox() {
  state.cropBox = null; // drawn again for the picked shape
  requestRender();
}
// Which part of the crop box is under the pointer: a corner, an edge, inside ('move') or outside ('new').
function cropHit(p) {
  const b = state.cropBox, tol = 16 * p.k;
  const nearL = Math.abs(p.x - b.x) < tol, nearR = Math.abs(p.x - (b.x + b.w)) < tol;
  const nearT = Math.abs(p.y - b.y) < tol, nearB = Math.abs(p.y - (b.y + b.h)) < tol;
  const inX = p.x > b.x - tol && p.x < b.x + b.w + tol, inY = p.y > b.y - tol && p.y < b.y + b.h + tol;
  if (inX && inY) {
    const v = nearT ? 'n' : nearB ? 's' : '', hz = nearL ? 'w' : nearR ? 'e' : '';
    if (v || hz) return v + hz;
    return 'move';
  }
  return 'new';
}
const CROP_CURSORS = { n: 'ns-resize', s: 'ns-resize', w: 'ew-resize', e: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize',
  ne: 'nesw-resize', sw: 'nesw-resize', move: 'move', new: 'crosshair' };
function hoverCursor(p) {
  if (cropActive()) view.style.cursor = CROP_CURSORS[cropHit(p)];
  else if (state.tool === 'text' && !state.lightPlacing) {
    const hd = textHandleHit(p);
    view.style.cursor = hd >= 0 ? (hd % 2 ? 'nesw-resize' : 'nwse-resize') : textHit(p) >= 0 ? 'move' : 'text';
  }
  else if (view.style.cursor && !state.lightPlacing) view.style.cursor = '';
}
// A box of ratio r grown from a fixed corner (ax, ay) toward the pointer, kept on the page.
function lockedFromCorner(ax, ay, px, py, r, pw, ph, min) {
  const dx = px >= ax ? 1 : -1, dy = py >= ay ? 1 : -1;
  const maxW = Math.min(dx > 0 ? pw - ax : ax, (dy > 0 ? ph - ay : ay) * r);
  const w = clamp(Math.max(Math.abs(px - ax), Math.abs(py - ay) * r), Math.min(min, maxW), maxW), h = w / r;
  return { x: dx > 0 ? ax : ax - w, y: dy > 0 ? ay : ay - h, w, h };
}
function cropDrag(p) {
  const g = gesture, b0 = g.box0, b = state.cropBox;
  const pw = b.pw, ph = b.ph, min = Math.min(24 * p.k, pw, ph);
  const r = shapeRatio(state.cropShape);
  const dx = p.x - g.p0.x, dy = p.y - g.p0.y;
  let x0 = b0.x, y0 = b0.y, x1 = b0.x + b0.w, y1 = b0.y + b0.h;
  if (g.mode === 'move') {
    x0 = clamp(b0.x + dx, 0, pw - b0.w); y0 = clamp(b0.y + dy, 0, ph - b0.h);
    x1 = x0 + b0.w; y1 = y0 + b0.h;
  } else if (r && (g.mode === 'new' || g.mode.length === 2)) {
    // locked shape, corner or new box: the opposite corner stays put
    const ax = g.mode === 'new' ? clamp(g.p0.x, 0, pw) : g.mode.includes('w') ? x1 : x0;
    const ay = g.mode === 'new' ? clamp(g.p0.y, 0, ph) : g.mode.includes('n') ? y1 : y0;
    const nb = lockedFromCorner(ax, ay, p.x, p.y, r, pw, ph, min);
    if (g.mode === 'new' && nb.w < min) return;
    x0 = nb.x; y0 = nb.y; x1 = nb.x + nb.w; y1 = nb.y + nb.h;
  } else if (r) {
    // locked shape, an edge: the opposite edge stays put, the box grows evenly the other way
    const horiz = g.mode === 'e' || g.mode === 'w';
    let w, h;
    if (horiz) {
      const maxW = Math.min(g.mode === 'e' ? pw - x0 : x1, ph * r);
      w = clamp(g.mode === 'e' ? b0.w + dx : b0.w - dx, Math.min(min, maxW), maxW); h = w / r;
      if (g.mode === 'w') x0 = x1 - w;
      y0 = clamp(b0.y + b0.h / 2 - h / 2, 0, ph - h);
    } else {
      const maxH = Math.min(g.mode === 's' ? ph - y0 : y1, pw / r);
      h = clamp(g.mode === 's' ? b0.h + dy : b0.h - dy, Math.min(min, maxH), maxH); w = h * r;
      if (g.mode === 'n') y0 = y1 - h;
      x0 = clamp(b0.x + b0.w / 2 - w / 2, 0, pw - w);
    }
    x1 = x0 + w; y1 = y0 + h;
  } else if (g.mode === 'new') {
    x0 = clamp(Math.min(g.p0.x, p.x), 0, pw); x1 = clamp(Math.max(g.p0.x, p.x), 0, pw);
    y0 = clamp(Math.min(g.p0.y, p.y), 0, ph); y1 = clamp(Math.max(g.p0.y, p.y), 0, ph);
    if (x1 - x0 < min || y1 - y0 < min) return; // a click, not a drag: keep the box
  } else {
    if (g.mode.includes('w')) x0 = clamp(b0.x + dx, 0, x1 - min);
    if (g.mode.includes('e')) x1 = clamp(x1 + dx, x0 + min, pw);
    if (g.mode.includes('n')) y0 = clamp(b0.y + dy, 0, y1 - min);
    if (g.mode.includes('s')) y1 = clamp(y1 + dy, y0 + min, ph);
  }
  Object.assign(b, { x: x0, y: y0, w: x1 - x0, h: y1 - y0, changed: true });
  requestRender();
}
// Darkens what will be cut away, with a thirds grid and corner handles.
function drawCropBox(ctx, ow, oh) {
  const b = state.cropBox, r = view.getBoundingClientRect(), k = r.width ? ow / r.width : 1;
  const round = state.cropShape === 'circle';
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.58)';
  ctx.beginPath();
  ctx.rect(0, 0, ow, oh);
  if (round) ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
  else ctx.rect(b.x, b.y, b.w, b.h);
  ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(255,255,255,.4)';
  ctx.lineWidth = k;
  ctx.beginPath();
  for (const f of [1 / 3, 2 / 3]) {
    ctx.moveTo(b.x + b.w * f, b.y); ctx.lineTo(b.x + b.w * f, b.y + b.h);
    ctx.moveTo(b.x, b.y + b.h * f); ctx.lineTo(b.x + b.w, b.y + b.h * f);
  }
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5 * k;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
  const L = Math.min(22 * k, b.w / 3, b.h / 3), x1 = b.x + b.w, y1 = b.y + b.h, mx = b.x + b.w / 2, my = b.y + b.h / 2;
  ctx.lineWidth = 4 * k;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(b.x, b.y + L); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x + L, b.y);
  ctx.moveTo(x1 - L, b.y); ctx.lineTo(x1, b.y); ctx.lineTo(x1, b.y + L);
  ctx.moveTo(x1, y1 - L); ctx.lineTo(x1, y1); ctx.lineTo(x1 - L, y1);
  ctx.moveTo(b.x + L, y1); ctx.lineTo(b.x, y1); ctx.lineTo(b.x, y1 - L);
  ctx.moveTo(mx - L / 2, b.y); ctx.lineTo(mx + L / 2, b.y);
  ctx.moveTo(mx - L / 2, y1); ctx.lineTo(mx + L / 2, y1);
  ctx.moveTo(b.x, my - L / 2); ctx.lineTo(b.x, my + L / 2);
  ctx.moveTo(x1, my - L / 2); ctx.lineTo(x1, my + L / 2);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- Text tool
// Web fonts come from the font CDN when first used (sw.js keeps a copy for offline use).
// pkg: the font's package there; w: the weights it has; it: the weights that also come in italic.
const FONT_CDN = 'https://cdn.jsdelivr.net/npm/@fontsource/';
const FONT_GROUPS = [['clean', 'Clean'], ['cinematic', 'Cinematic'], ['artistic', 'Artistic'], ['retro', 'Retro & fun'], ['system', 'Basic']];
const TEXT_FONTS = {};
for (const [group, list] of Object.entries({
  clean: [
    ['inter', 'Inter', [300, 400, 700, 900], [400, 700]],
    ['montserrat', 'Montserrat', [300, 400, 700, 900], [400, 700]],
    ['poppins', 'Poppins', [300, 400, 700, 900], [400, 700]],
    ['outfit', 'Outfit', [300, 400, 700, 900]],
    ['raleway', 'Raleway', [200, 400, 700, 900], [400]],
    ['space-grotesk', 'Space Grotesk', [300, 400, 700]],
    ['quicksand', 'Quicksand', [300, 400, 700]],
    ['dm-sans', 'DM Sans', [300, 400, 700, 900], [400]],
  ],
  cinematic: [
    ['bebas-neue', 'Bebas Neue', [400]],
    ['cinzel', 'Cinzel', [400, 700, 900]],
    ['playfair-display', 'Playfair Display', [400, 700, 900], [400, 700]],
    ['cormorant-garamond', 'Cormorant Garamond', [300, 400, 700], [300, 400]],
    ['oswald', 'Oswald', [300, 400, 700]],
    ['anton', 'Anton', [400]],
    ['teko', 'Teko', [300, 400, 700]],
    ['big-shoulders-display', 'Big Shoulders Display', [300, 400, 700, 900]],
    ['dm-serif-display', 'DM Serif Display', [400], [400]],
    ['italiana', 'Italiana', [400]],
  ],
  artistic: [
    ['great-vibes', 'Great Vibes', [400]],
    ['dancing-script', 'Dancing Script', [400, 700]],
    ['pacifico', 'Pacifico', [400]],
    ['lobster', 'Lobster', [400]],
    ['sacramento', 'Sacramento', [400]],
    ['satisfy', 'Satisfy', [400]],
    ['yellowtail', 'Yellowtail', [400]],
    ['caveat', 'Caveat', [400, 700]],
    ['permanent-marker', 'Permanent Marker', [400]],
    ['rock-salt', 'Rock Salt', [400]],
    ['amatic-sc', 'Amatic SC', [400, 700]],
    ['abril-fatface', 'Abril Fatface', [400]],
    ['shrikhand', 'Shrikhand', [400]],
    ['unifrakturmaguntia', 'UnifrakturMaguntia', [400]],
  ],
  retro: [
    ['bangers', 'Bangers', [400]],
    ['monoton', 'Monoton', [400]],
    ['righteous', 'Righteous', [400]],
    ['bungee', 'Bungee', [400]],
    ['audiowide', 'Audiowide', [400]],
    ['orbitron', 'Orbitron', [400, 700, 900]],
    ['press-start-2p', 'Press Start 2P', [400]],
    ['vt323', 'VT323', [400]],
    ['special-elite', 'Special Elite', [400]],
    ['black-ops-one', 'Black Ops One', [400]],
    ['rubik-glitch', 'Rubik Glitch', [400]],
    ['creepster', 'Creepster', [400]],
  ],
})) for (const [id, name, w, it = []] of list) TEXT_FONTS[id] = { name, group, pkg: id, w, it, stack: `"${name}", system-ui, sans-serif` };
Object.assign(TEXT_FONTS, { // built into the computer: nothing to download
  sans: { name: 'System', group: 'system', stack: 'system-ui, "Segoe UI", Roboto, Arial, sans-serif' },
  serif: { name: 'Georgia', group: 'system', stack: 'Georgia, "Times New Roman", serif' },
  impact: { name: 'Impact', group: 'system', stack: 'Impact, "Arial Black", "Haettenschweiler", sans-serif' },
  script: { name: 'Script', group: 'system', stack: '"Segoe Script", "Brush Script MT", "Comic Sans MS", cursive' },
  mono: { name: 'Courier', group: 'system', stack: '"Courier New", Courier, monospace' },
});

const fontFiles = new Set(); // font files already asked for, like 'bangers/400'
const nearest = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
function ensureFont(id, weight = 400, italic = false) {
  const f = TEXT_FONTS[id];
  if (!f || !f.pkg) return;
  const it = italic && f.it.length > 0;
  const w = nearest(it ? f.it : f.w, weight), file = `${w}${it ? '-italic' : ''}`, key = `${f.pkg}/${file}`;
  if (fontFiles.has(key)) return;
  fontFiles.add(key);
  const done = () => fontsChanged();
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `${FONT_CDN}${f.pkg}@5/${file}.css`;
  link.onload = () => document.fonts.load(`${it ? 'italic ' : ''}${w} 40px "${f.name}"`, 'Aa').then(done, done);
  link.onerror = done;
  document.head.append(link);
}
let fontsTimer = 0;
function fontsChanged() {
  clearTimeout(fontsTimer);
  fontsTimer = setTimeout(() => { requestRender(); drawLookTiles(); }, 80);
}
document.fonts?.addEventListener?.('loadingdone', fontsChanged);

const defaultTextStyle = () => ({
  font: 'montserrat', size: 8, weight: 700, italic: false, caps: false, align: 'center',
  spacing: 0, lineH: 1.15, rotate: 0, curve: 0, opacity: 100, blend: 'source-over',
  fill: 'solid', color: '#ffffff', color2: '#f0c674', gAngle: 90,
  outline: false, outlineColor: '#000000', outlineW: 6,
  shadow: true, shadowColor: '#000000', shadowOp: 45, shadowBlur: 25, shadowDist: 4, shadowAngle: 90,
  glow: false, glowColor: '#ff2bd6', glowSize: 35,
  extrude: false, extrudeColor: '#5a1e14', extrudeDepth: 8, extrudeAngle: 60,
  box: false, boxColor: '#000000', boxOpacity: 60, boxPad: 35, boxRound: 20,
  glitchOn: false, glitch: 4,
  behind: false,
});
state.textStyle = defaultTextStyle();
state.fontGroup = 'clean';
const selText = () => (state.s.texts || [])[state.textSel] || null;
const isLightColor = (hex) => { const [r, g, b] = hexToRgb(hex); return r * 0.299 + g * 0.587 + b * 0.114 > 150; };
const rgbaOf = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };
// Texts saved before the bigger Text panel had fewer settings: fill in the rest.
function normText(t) {
  const n = { ...defaultTextStyle(), ...t };
  if (t.weight == null) { n.weight = t.bold === false ? 400 : 700; if (t.shadow == null) n.shadow = false; }
  if (t.outline && t.outlineColor == null) { n.outlineColor = isLightColor(n.color) ? '#000000' : '#ffffff'; n.outlineW = 5; }
  return n;
}

// Where every piece of the text goes, around its middle point (before turning it).
function textLayout(ctx, raw, ow, oh) {
  const t = normText(raw), f = TEXT_FONTS[t.font] || TEXT_FONTS.sans;
  ensureFont(t.font, t.weight, t.italic);
  const px = Math.max(1, (t.size / 100) * oh);
  ctx.font = `${t.italic ? 'italic ' : ''}${t.weight} ${px}px ${f.stack}`;
  const sp = (t.spacing / 100) * px, curved = Math.abs(t.curve) >= 1;
  if ('letterSpacing' in ctx) ctx.letterSpacing = curved ? '0px' : `${sp}px`;
  const lines = String(t.text || '').split('\n').map((l) => (t.caps ? l.toUpperCase() : l));
  const lh = px * t.lineH, n = lines.length;
  const widths = lines.map((l) => ctx.measureText(l).width);
  const w = Math.max(px * 0.4, ...widths);
  const runs = [];
  let box = { x0: -w / 2, y0: -(n * lh) / 2, x1: w / 2, y1: (n * lh) / 2 };
  if (!curved) {
    // canvas adds the letter spacing after the last letter too: shift it back
    const ax = t.align === 'left' ? -w / 2 : t.align === 'right' ? w / 2 + sp : sp / 2;
    lines.forEach((l, i) => runs.push({ s: l, x: ax, y: (i - (n - 1) / 2) * lh, r: 0, a: t.align }));
  } else {
    // letters one by one on circles; + bends up like an arch, − like a smile
    const sg = Math.sign(t.curve), R = w / ((Math.abs(t.curve) / 100) * Math.PI * 1.9);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    lines.forEach((l, i) => {
      const oy = (i - (n - 1) / 2) * lh, Ri = Math.max(px * 0.5, R - sg * oy);
      const chars = [...l], cw = chars.map((c) => ctx.measureText(c).width);
      const total = cw.reduce((a, b) => a + b, 0) + sp * Math.max(0, chars.length - 1);
      let pos = -total / 2;
      chars.forEach((c, k) => {
        const phi = (pos + cw[k] / 2) / Ri;
        pos += cw[k] + sp;
        const x = Ri * Math.sin(phi), y = sg * (R - Ri * Math.cos(phi));
        runs.push({ s: c, x, y, r: sg * phi, a: 'center' });
        x0 = Math.min(x0, x - px * 0.6); x1 = Math.max(x1, x + px * 0.6);
        y0 = Math.min(y0, y - px * 0.6); y1 = Math.max(y1, y + px * 0.6);
      });
    });
    if (runs.length) box = { x0, y0, x1, y1 };
  }
  return { t, px, runs, box, w: box.x1 - box.x0, h: box.y1 - box.y0, cx: t.x * ow, cy: t.y * oh };
}
function paintRuns(ctx, L, stroke, dx = 0, dy = 0) {
  for (const r of L.runs) {
    ctx.textAlign = r.a;
    if (r.r) {
      ctx.save();
      ctx.translate(r.x + dx, r.y + dy);
      ctx.rotate(r.r);
      if (stroke) ctx.strokeText(r.s, 0, 0); else ctx.fillText(r.s, 0, 0);
      ctx.restore();
    } else if (stroke) ctx.strokeText(r.s, r.x + dx, r.y + dy);
    else ctx.fillText(r.s, r.x + dx, r.y + dy);
  }
}
function textFillStyle(ctx, t, L) {
  if (t.fill !== 'gradient' && t.fill !== 'metal') return t.color;
  const b = L.box, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, a = (t.gAngle * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a), hw = Math.abs(c) * (L.w / 2) + Math.abs(s) * (L.h / 2);
  const g = ctx.createLinearGradient(cx - c * hw, cy - s * hw, cx + c * hw, cy + s * hw);
  if (t.fill === 'metal') { // shiny: light, the color, a dark line in the middle, the color, light
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.42, t.color);
    g.addColorStop(0.5, t.color2);
    g.addColorStop(0.6, t.color);
    g.addColorStop(1, '#fffaf0');
  } else {
    g.addColorStop(0, t.color);
    g.addColorStop(1, t.color2);
  }
  return g;
}
// Draws one text with all its effects, straight onto ctx.
function drawOneText(ctx, raw, ow, oh) {
  ctx.save();
  const L = textLayout(ctx, raw, ow, oh), t = L.t, px = L.px, b = L.box, rot = (t.rotate * Math.PI) / 180;
  ctx.translate(L.cx, L.cy);
  ctx.rotate(rot);
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  const hollow = t.fill === 'none', lw = (t.outlineW / 100) * px, outlined = (t.outline && lw > 0) || hollow;
  const strokeW = hollow ? Math.max(lw, px * 0.02) : lw * 2; // half the line hides under the letters
  // the letters' whole shape (outline and inside) at an offset
  const shape = (dx, dy, fill, stroke) => {
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    if (outlined) { ctx.lineWidth = strokeW; paintRuns(ctx, L, true, dx, dy); }
    if (!hollow) paintRuns(ctx, L, false, dx, dy);
  };
  const mainFill = textFillStyle(ctx, t, L), lineCol = t.outline ? t.outlineColor : t.color;

  if (t.box) {
    const pad = (t.boxPad / 100) * px, x = b.x0 - pad, y = b.y0 - pad * 0.5, w = L.w + pad * 2, h = L.h + pad;
    ctx.globalAlpha = t.boxOpacity / 100;
    ctx.fillStyle = t.boxColor;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(h / 2, w / 2, (t.boxRound / 100) * px));
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (t.shadow) {
    // shadows fall the same way on the page, however the text is turned
    const a = (t.shadowAngle * Math.PI) / 180, d = (t.shadowDist / 100) * px;
    ctx.save();
    ctx.shadowColor = rgbaOf(t.shadowColor, t.shadowOp / 100);
    ctx.shadowBlur = (t.shadowBlur / 100) * px;
    ctx.shadowOffsetX = Math.cos(a) * d;
    ctx.shadowOffsetY = Math.sin(a) * d;
    shape(0, 0, mainFill, lineCol);
    ctx.restore();
  }
  if (t.extrude && t.extrudeDepth > 0) {
    const a = (t.extrudeAngle * Math.PI) / 180 - rot, d = (t.extrudeDepth / 100) * px;
    const steps = Math.min(90, Math.max(2, Math.ceil(d / Math.max(0.6, px / 200))));
    for (let i = steps; i >= 1; i--) shape((Math.cos(a) * d * i) / steps, (Math.sin(a) * d * i) / steps, t.extrudeColor, t.extrudeColor);
  }
  if (t.glow && t.glowSize > 0) {
    ctx.save();
    ctx.shadowColor = t.glowColor;
    for (const k of [1, 0.45]) {
      ctx.shadowBlur = (t.glowSize / 100) * px * k;
      shape(0, 0, mainFill, lineCol);
    }
    ctx.restore();
  }
  if (t.glitchOn && t.glitch > 0) {
    const g = (t.glitch / 100) * px;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    shape(-g, 0, '#ff1744', '#ff1744');
    shape(g, g * 0.25, '#00e5ff', '#00e5ff');
    ctx.restore();
  }
  shape(0, 0, mainFill, lineCol);
  ctx.restore();
}
// One text, with its opacity and blend: drawn on its own layer first when needed.
let txLayer = null;
function drawTextLayer(ctx, raw, ow, oh) {
  const t = normText(raw);
  if (t.opacity >= 100 && t.blend === 'source-over' && !(t.glitchOn && t.glitch > 0)) return drawOneText(ctx, raw, ow, oh);
  txLayer ||= document.createElement('canvas');
  if (txLayer.width !== ow || txLayer.height !== oh) { txLayer.width = ow; txLayer.height = oh; }
  const lc = txLayer.getContext('2d');
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.clearRect(0, 0, ow, oh);
  drawOneText(lc, raw, ow, oh);
  ctx.save();
  ctx.globalAlpha = t.opacity / 100;
  ctx.globalCompositeOperation = t.blend;
  ctx.drawImage(txLayer, 0, 0);
  ctx.restore();
}
function drawTextList(ctx, list, ow, oh) {
  for (const t of list) drawTextLayer(ctx, t, ow, oh);
}

// ---- Text behind the person
// Is part of the photo already cut out? Then the background is drawn apart from the person.
function hasCutout(doc) {
  const m = doc.mask, step = Math.max(1, Math.floor(m.length / 150000));
  let n = 0, all = 0;
  for (let i = 0; i < m.length; i += step) { all++; if (m[i] < 128) n++; }
  return n > all * 0.003;
}
// ---- The subject outline: where the person is, while the background stays (nothing cut out).
// doc.subj (one byte per pixel, 255 = subject) is found by the AI the first time it is needed.
// Erase and Restore set to "Subject" paint it by hand (doc.subjEdited); then the AI leaves it alone.
// doc.subjAI is what the AI found, for "Reset outline". Text behind the person and Relight use it.
let personJob = false, personTimer = 0;
function subjectNeedsAI(doc) {
  if (!doc.subj || doc.subj.length !== doc.W * doc.H) return true; // none yet, or Stretch changed the size
  return !doc.subjEdited && doc.subjFor !== doc.origData; // the photo changed and nothing was painted by hand
}
// The outline as a picture (see-through outside the subject), or null while the AI is still looking.
function subjectCanvas(doc) {
  if (subjectNeedsAI(doc)) findPerson(doc);
  if (!doc.subj || doc.subj.length !== doc.W * doc.H) return null;
  const sc = doc.subjCv;
  if (sc && sc.arr === doc.subj && sc.canvas.width === doc.W && sc.canvas.height === doc.H) return sc.canvas;
  const c = makeCanvas(doc.W, doc.H), cx = c.getContext('2d'), im = cx.createImageData(doc.W, doc.H);
  doc.subjCv = { arr: doc.subj, canvas: c, img: im };
  updateSubjectCanvas(doc, [0, 0, doc.W, doc.H]);
  return c;
}
// After painting: copy just the painted part of the outline into its picture.
function updateSubjectCanvas(doc, rect) {
  const sc = doc.subjCv;
  if (!sc || sc.arr !== doc.subj) return;
  const [x0, y0, x1, y1] = rect, W = doc.W, d = sc.img.data, m = doc.subj;
  for (let y = y0; y < y1; y++) for (let x = x0, i = y * W + x0; x < x1; x++, i++) d[i * 4 + 3] = m[i];
  sc.canvas.getContext('2d').putImageData(sc.img, 0, 0, x0, y0, x1 - x0, y1 - y0);
}
function findPerson(doc) {
  clearTimeout(personTimer);
  personTimer = setTimeout(async () => {
    if (personJob || doc !== state.doc || !subjectNeedsAI(doc)) return;
    const src = doc.origData, first = !doc.subj;
    personJob = true;
    // Say so the whole time it works (the first time can take a while on a phone), not just a short toast.
    const ownBusy = first && $('#busy').hidden;
    if (ownBusy) showBusy('Finding the person…', null, true);
    try {
      const m = await ai.run({ data: src, width: doc.W, height: doc.H });
      if (m.length !== doc.W * doc.H) return; // the photo changed size meanwhile: the next draw asks again
      doc.subj = m; doc.subjAI = m; doc.subjFor = src; doc.subjEdited = false;
      // undo steps from before the AI finished get this outline, so undoing never loses it
      for (const h of history.stack) if (!h.subj && h.W === doc.W && h.H === doc.H) h.subj = m;
      requestRender();
    } catch (err) {
      toast(err.message, true);
    } finally {
      personJob = false;
      if (ownBusy) hideBusy();
    }
  }, doc.subj ? 600 : 0);
}
// One outline for the subject. While the background is still there, Erase / Restore paint the
// subject outline (gold, nothing cut out yet; "Remove background" then cuts along it). Once the
// background is cut out, the cutout IS the subject outline, so they paint the cutout.
// Restore never paints the outline: it always brings parts back to the snapshot (or the opened photo).
const outlineMode = () => state.tool === 'erase' && !!state.doc && !hasCutout(state.doc);
// Remove background, first click done: picking the subject (gold), not cut yet.
const bgSelecting = () => state.tool === 'erase' && outlineMode();
// Leaving the Background panel before cutting: drop the gold subject (back to the neutral tool).
function leaveBgPicking() {
  if (!bgSelecting()) return;
  state.tool = 'view';
  state.addBack = false;
  state.sel = null;
  $('#brushCursor').hidden = true;
}
// Erase with "Add back" on paints the other way: back into the subject instead of out of it.
const eraseValue = () => (state.tool === 'erase' && !state.addBack ? 0 : 255);
// The subject outline in a see-through gold, shown while it is being painted.
let tintLayer = null;
function drawOutlineTint(ctx, doc, s, ow, oh) {
  const m = subjectCanvas(doc);
  if (!m) return;
  tintLayer ||= document.createElement('canvas');
  if (tintLayer.width !== doc.W || tintLayer.height !== doc.H) { tintLayer.width = doc.W; tintLayer.height = doc.H; }
  const c = tintLayer.getContext('2d');
  c.globalCompositeOperation = 'copy';
  c.drawImage(m, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#f0b44c';
  c.fillRect(0, 0, doc.W, doc.H);
  c.globalCompositeOperation = 'source-over';
  ctx.save();
  applySubjectTransform(ctx, doc, s, ow, oh);
  ctx.globalAlpha = 0.4;
  ctx.drawImage(tintLayer, -doc.W / 2, -doc.H / 2, doc.W, doc.H);
  ctx.restore();
}
// Draws the person again over text that should be behind them.
let occLayer = null;
function drawOccluder(ctx, doc, s, ow, oh, img, mask) {
  occLayer ||= document.createElement('canvas');
  if (occLayer.width !== doc.W || occLayer.height !== doc.H) { occLayer.width = doc.W; occLayer.height = doc.H; }
  const c = occLayer.getContext('2d');
  c.globalCompositeOperation = 'copy';
  c.drawImage(img, 0, 0, doc.W, doc.H);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(mask, 0, 0, doc.W, doc.H);
  c.globalCompositeOperation = 'source-over';
  ctx.save();
  applySubjectTransform(ctx, doc, s, ow, oh);
  ctx.drawImage(occLayer, -doc.W / 2, -doc.H / 2, doc.W, doc.H);
  ctx.restore();
}

// The topmost text under a point of the canvas, or -1.
function textHit(p) {
  const texts = state.s.texts || [], pad = 8 * (p.k || 1);
  for (let i = texts.length - 1; i >= 0; i--) {
    vctx.save();
    const L = textLayout(vctx, texts[i], view.width, view.height);
    vctx.restore();
    const a = (-L.t.rotate * Math.PI) / 180, dx = p.x - L.cx, dy = p.y - L.cy;
    const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (lx >= L.box.x0 - pad && lx <= L.box.x1 + pad && ly >= L.box.y0 - pad && ly <= L.box.y1 + pad) return i;
  }
  return -1;
}
// Dashed box around the picked text, and a faint one around the others.
function drawTextSel(ctx, ow, oh) {
  const texts = state.s.texts || [];
  if (!texts.length) return;
  const r = view.getBoundingClientRect(), k = r.width ? ow / r.width : 1, pad = 6 * k;
  ctx.save();
  ctx.setLineDash([6 * k, 4 * k]);
  texts.forEach((t, i) => {
    ctx.save();
    const L = textLayout(ctx, t, ow, oh), b = L.box;
    ctx.translate(L.cx, L.cy);
    ctx.rotate((L.t.rotate * Math.PI) / 180);
    ctx.lineWidth = (i === state.textSel ? 1.6 : 1) * k;
    ctx.strokeStyle = i === state.textSel ? '#f0c674' : 'rgba(255,255,255,.35)';
    ctx.strokeRect(b.x0 - pad, b.y0 - pad, L.w + pad * 2, L.h + pad * 2);
    if (i === state.textSel && !(textEdit && textEdit.i === i)) {
      // corner handles: drag one to make the text bigger or smaller
      const hs = 9 * k;
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#c9a04f';
      ctx.lineWidth = 1.5 * k;
      for (const [x, y] of [[b.x0 - pad, b.y0 - pad], [b.x1 + pad, b.y0 - pad], [b.x1 + pad, b.y1 + pad], [b.x0 - pad, b.y1 + pad]]) {
        ctx.fillRect(x - hs / 2, y - hs / 2, hs, hs);
        ctx.strokeRect(x - hs / 2, y - hs / 2, hs, hs);
      }
      ctx.setLineDash([6 * k, 4 * k]);
    }
    ctx.restore();
  });
  ctx.restore();
}
// The picked text's corner under a point of the canvas: 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left, or -1.
function textHandleHit(p) {
  const t = selText();
  if (!t || (textEdit && textEdit.i === state.textSel)) return -1;
  const k = p.k || 1, pad = 6 * k, tol = 11 * k;
  vctx.save();
  const L = textLayout(vctx, t, view.width, view.height), b = L.box;
  vctx.restore();
  const a = (L.t.rotate * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
  const corners = [[b.x0 - pad, b.y0 - pad], [b.x1 + pad, b.y0 - pad], [b.x1 + pad, b.y1 + pad], [b.x0 - pad, b.y1 + pad]];
  for (let j = 0; j < 4; j++) {
    const [x, y] = corners[j], cx = L.cx + x * c - y * sn, cy = L.cy + x * sn + y * c;
    if (Math.abs(p.x - cx) <= tol && Math.abs(p.y - cy) <= tol) return j;
  }
  return -1;
}

// ---- Double-click a text to type in it right on the photo.
// A see-through text box sits exactly over the letters: you see the real text and a cursor.
let textEdit = null; // { i, el, before }
function startTextEdit(i) {
  stopTextEdit();
  const t = (state.s.texts || [])[i];
  if (!t) return;
  state.textSel = i;
  const el = document.createElement('textarea');
  el.className = 'txtInline';
  el.value = t.text;
  el.spellcheck = false;
  el.setAttribute('aria-label', 'Edit text');
  document.body.append(el);
  textEdit = { i, el, before: t.text };
  el.addEventListener('input', () => {
    const tx = state.s.texts[textEdit.i];
    if (!tx) return;
    tx.text = el.value;
    syncUI();
    requestRender();
  });
  el.addEventListener('keydown', (e) => {
    e.stopPropagation(); // typing here is not a shortcut
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); el.blur(); }
  });
  el.addEventListener('blur', stopTextEdit);
  syncUI();
  requestRender();
  positionTextEdit();
  el.focus();
  el.select();
}
function stopTextEdit() {
  if (!textEdit) return;
  const { el, before, i } = textEdit;
  textEdit = null;
  el.remove();
  const t = (state.s.texts || [])[i];
  if (t && t.text !== before) pushHistory();
  syncUI();
  requestRender();
}
// Keep the edit box on top of its text (after typing, zooming, or moving).
function positionTextEdit() {
  if (!textEdit) return;
  const t = (state.s.texts || [])[textEdit.i];
  if (!t || state.tool !== 'text' || !state.doc) { stopTextEdit(); return; }
  const r = view.getBoundingClientRect(), k = r.width / view.width;
  vctx.save();
  const L = textLayout(vctx, t, view.width, view.height);
  vctx.restore();
  const n = L.t, f = TEXT_FONTS[n.font] || TEXT_FONTS.sans, el = textEdit.el, st = el.style;
  const lines = String(n.text || '').split('\n').length;
  const curved = Math.abs(n.curve) >= 1;
  const w = Math.max(L.w, L.px * 0.6) * k + 6, h = lines * L.px * n.lineH * k;
  st.font = `${n.italic ? 'italic ' : ''}${n.weight} ${L.px * k}px ${f.stack}`;
  st.lineHeight = `${L.px * n.lineH * k}px`;
  st.letterSpacing = `${(n.spacing / 100) * L.px * k}px`;
  st.textAlign = n.align;
  st.textTransform = n.caps ? 'uppercase' : 'none';
  st.width = `${w}px`;
  st.height = `${h}px`;
  st.left = `${r.left + L.cx * k - w / 2}px`;
  st.top = `${r.top + L.cy * k - h / 2}px`;
  st.transform = `rotate(${curved ? 0 : n.rotate}deg)`;
  // curved text can't be matched by a flat box: show the letters in the box instead
  el.classList.toggle('show', curved);
  st.caretColor = isLightColor(n.fill === 'none' ? n.outlineColor : n.color) ? '#ffffff' : '#111111';
}
function addText(x, y, text = 'Your text') {
  if (!state.doc) return;
  state.s.texts ||= [];
  state.s.texts.push({ text, x, y, ...clone(state.textStyle) });
  state.textSel = state.s.texts.length - 1;
  syncUI();
  requestRender();
  pushHistory();
  const box = $('#txtInput');
  box.focus();
  box.select();
}
function deleteText() {
  if (!selText()) return;
  state.s.texts.splice(state.textSel, 1);
  state.textSel = -1;
  syncUI();
  requestRender();
  pushHistory();
}
function duplicateText() {
  const t = selText();
  if (!t) return;
  const c = clone(t);
  c.x = clamp(c.x + 0.03, 0, 1);
  c.y = clamp(c.y + 0.03, 0, 1);
  state.s.texts.splice(state.textSel + 1, 0, c);
  state.textSel++;
  syncUI();
  requestRender();
  pushHistory();
}
// Change the look of the picked text (and of new text).
function setTextStyle(key, v, save = true) {
  state.textStyle[key] = v;
  const t = selText();
  if (t) t[key] = v;
  syncUI();
  requestRender();
  if (save && t) pushHistory();
}
// A whole look at once. With no text picked, it starts a new text in that look.
function applyTextLook(style) {
  const t = selText(), cur = t ? normText(t) : state.textStyle;
  const next = { ...defaultTextStyle(), size: cur.size, behind: cur.behind, ...style };
  Object.assign(state.textStyle, next);
  state.textFoldSel = null; // open the sections the look turned on
  if (!t) { addText(0.5, 0.5); return; }
  Object.assign(t, next);
  delete t.bold;
  syncUI();
  requestRender();
  pushHistory();
}

const TEXT_LOOKS = [
  { name: 'Clean', s: {} },
  { name: 'Minimal', s: { font: 'inter', weight: 300, caps: true, spacing: 35, shadow: false } },
  { name: 'Subtitle', s: { font: 'inter', weight: 400, size: 4, shadow: false, box: true, boxOpacity: 60, boxPad: 40, boxRound: 15 } },
  { name: 'Blockbuster', s: { font: 'bebas-neue', weight: 400, caps: true, spacing: 10, fill: 'gradient', color: '#fff6dc', color2: '#c08a3e', shadowOp: 70, shadowBlur: 30, shadowDist: 3 } },
  { name: 'Epic', s: { font: 'cinzel', weight: 700, caps: true, spacing: 18, fill: 'metal', color: '#e9c46a', color2: '#6b4718', shadow: false, glow: true, glowColor: '#ffb84d', glowSize: 25 } },
  { name: 'Trailer', s: { font: 'anton', weight: 400, caps: true, spacing: 4, shadowOp: 80, shadowBlur: 40, shadowDist: 0 } },
  { name: 'Noir', s: { font: 'playfair-display', weight: 400, italic: true, color: '#f2efe9', shadowOp: 85, shadowBlur: 50, shadowDist: 10 } },
  { name: 'Magazine', s: { font: 'playfair-display', weight: 900, caps: true, size: 16, spacing: -2, shadow: false, behind: true } },
  { name: 'Frost', s: { font: 'raleway', weight: 200, caps: true, spacing: 25, fill: 'gradient', color: '#ffffff', color2: '#8fd3ff', shadow: false, glow: true, glowColor: '#7fd8ff', glowSize: 25 } },
  { name: 'Neon', s: { font: 'yellowtail', weight: 400, color: '#fff0fd', shadow: false, glow: true, glowColor: '#ff2bd6', glowSize: 45, outline: true, outlineColor: '#ff7ae6', outlineW: 3 } },
  { name: 'Signature', s: { font: 'great-vibes', weight: 400, size: 12, shadowOp: 50, shadowBlur: 20 } },
  { name: 'Graffiti', s: { font: 'permanent-marker', weight: 400, fill: 'gradient', color: '#ff4fd8', color2: '#ffd23f', gAngle: 0, shadow: false, outline: true, outlineColor: '#111111', outlineW: 8, extrude: true, extrudeColor: '#111111', extrudeDepth: 8, rotate: -6 } },
  { name: 'Comic', s: { font: 'bangers', weight: 400, spacing: 4, color: '#ffd400', shadow: false, outline: true, outlineColor: '#111111', outlineW: 9, extrude: true, extrudeColor: '#d62828', extrudeDepth: 10, rotate: -4 } },
  { name: 'Synthwave', s: { font: 'orbitron', weight: 900, caps: true, fill: 'gradient', color: '#00e5ff', color2: '#ff2bd6', shadow: false, glow: true, glowColor: '#ff2bd6', glowSize: 30, extrude: true, extrudeColor: '#2b0a3d', extrudeDepth: 8, extrudeAngle: 90 } },
  { name: 'Vintage', s: { font: 'abril-fatface', weight: 400, color: '#f3e3c3', shadow: false, extrude: true, extrudeColor: '#8a3b1f', extrudeDepth: 7, extrudeAngle: 45, curve: 30 } },
  { name: 'Gothic', s: { font: 'unifrakturmaguntia', weight: 400, color: '#ece4d4', shadowOp: 80, shadowDist: 5 } },
  { name: 'Horror', s: { font: 'creepster', weight: 400, spacing: 4, color: '#d90429', shadow: false, glow: true, glowColor: '#5c0010', glowSize: 40 } },
  { name: 'Fire', s: { font: 'shrikhand', weight: 400, fill: 'gradient', color: '#ffe14d', color2: '#ff3d00', shadow: false, glow: true, glowColor: '#ff6a00', glowSize: 35 } },
  { name: 'Hollow', s: { font: 'montserrat', weight: 900, caps: true, spacing: 6, fill: 'none', shadow: false, outline: true, outlineColor: '#ffffff', outlineW: 3 } },
  { name: 'Glitch', s: { font: 'space-grotesk', weight: 700, caps: true, spacing: 6, shadow: false, glitchOn: true, glitch: 4 } },
  { name: 'Pixel', s: { font: 'press-start-2p', weight: 400, size: 5, color: '#7cfc00', shadow: false, extrude: true, extrudeColor: '#0b3d0b', extrudeDepth: 12, extrudeAngle: 45 } },
  { name: 'Typewriter', s: { font: 'special-elite', weight: 400, size: 5, color: '#1b1b1b', shadow: false, box: true, boxColor: '#f4ecd8', boxOpacity: 92, boxPad: 45, boxRound: 5 } },
  { name: 'Ghost', s: { font: 'montserrat', weight: 900, caps: true, size: 20, shadow: false, blend: 'overlay', opacity: 90 } },
  { name: 'Retro', s: { font: 'pacifico', weight: 400, outline: true, outlineColor: '#e63946', outlineW: 6, shadowColor: '#1d3557', shadowOp: 100, shadowBlur: 0, shadowDist: 10, shadowAngle: 45, curve: -25 } },
];
const hslHex = (h, s, l) => {
  s /= 100; l /= 100;
  const f = (n) => { const k = (n + h / 30) % 12, c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
};
// A random new look: a font with character, colors that go together, and a few effects.
function surpriseLook() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)], yes = (p) => Math.random() < p;
  const font = pick(Object.keys(TEXT_FONTS).filter((id) => ['cinematic', 'artistic', 'retro'].includes(TEXT_FONTS[id].group)));
  const f = TEXT_FONTS[font], h = Math.random() * 360;
  const c1 = hslHex(h, 85, 62), c2 = hslHex((h + 40 + Math.random() * 100) % 360, 90, 55), dark = hslHex(h, 55, 14);
  const effect = pick(['glow', 'extrude', 'outline', 'shadow', 'box', 'glitch']);
  applyTextLook({
    font, weight: pick(f.w), italic: f.it.length > 0 && yes(0.2), caps: yes(0.4), spacing: pick([0, 0, 4, 12, 25]),
    fill: pick(['solid', 'gradient', 'gradient', 'metal']), color: c1, color2: c2, gAngle: pick([90, 90, 45, 0, 135]),
    shadow: effect === 'shadow' || yes(0.3), shadowColor: dark, shadowOp: 70,
    glow: effect === 'glow', glowColor: c2, glowSize: pick([25, 35, 50]),
    extrude: effect === 'extrude', extrudeColor: dark, extrudeDepth: pick([5, 8, 12]), extrudeAngle: pick([45, 60, 90, 135]),
    outline: effect === 'outline' || yes(0.25), outlineColor: pick(['#ffffff', dark, '#111111']), outlineW: pick([4, 6, 9]),
    box: effect === 'box', boxColor: dark, boxOpacity: 80,
    glitchOn: effect === 'glitch', glitch: 3,
    curve: yes(0.25) ? pick([-35, -20, 20, 35]) : 0, rotate: yes(0.3) ? pick([-8, -4, 4, 8]) : 0,
  });
}

// Little pictures of each look, drawn with the real text drawing code.
function drawLookTiles() {
  if (state.panel !== 'text') return;
  for (const cv of $$('#txtLooks canvas')) {
    const look = TEXT_LOOKS[cv.dataset.i], W = cv.width, H = cv.height, c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#5a5068');
    g.addColorStop(1, '#17131c');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    const t = { ...defaultTextStyle(), ...look.s, text: look.name, x: 0.5, y: 0.5, size: 30, behind: false };
    c.save();
    const L = textLayout(c, t, W, H);
    c.restore();
    t.size *= Math.min(1, (W * 0.8) / L.w, (H * 0.62) / L.h);
    drawTextLayer(c, t, W, H);
  }
}
function showFontGroup(g) {
  state.fontGroup = g;
  const box = $('#txtFonts');
  box.textContent = '';
  for (const [id, f] of Object.entries(TEXT_FONTS)) {
    if (f.group !== g) continue;
    ensureFont(id, 400);
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.font = id;
    b.textContent = f.name;
    b.title = f.name;
    b.style.fontFamily = f.stack;
    b.addEventListener('click', () => setTextStyle('font', id));
    box.append(b);
  }
  syncTextUI();
}
// Opening the Text panel picks the text tool, so clicks on the photo add and move text.
function openTextPanel() {
  state.panel = 'text';
  textPanelOpened();
  setTool('text');
  requestAnimationFrame(applyViewZoom);
}
function textPanelOpened() {
  if (!$('#txtFonts').childElementCount) showFontGroup(state.fontGroup);
  requestAnimationFrame(drawLookTiles);
}

function syncTextUI() {
  if (!selText()) state.textSel = -1;
  const t = selText(), st = t ? normText(t) : state.textStyle, box = $('#txtInput');
  if (!box) return;
  const want = t ? t.text : '';
  if (box.value !== want && document.activeElement !== box) box.value = want;
  for (const el of $$('[data-tx]')) {
    const v = st[el.dataset.tx];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (String(el.value) !== String(v)) el.value = v;
    if (el.type === 'range') updateOutput(el);
  }
  for (const seg of $$('[data-txset]')) for (const b of $$('button', seg)) b.classList.toggle('active', String(st[seg.dataset.txset]) === b.dataset.v);
  for (const b of $$('[data-txtoggle]')) b.classList.toggle('active', !!st[b.dataset.txtoggle]);
  for (const el of $$('[data-txshow]')) {
    const [k, vals] = el.dataset.txshow.split('=');
    el.hidden = !vals.split('|').includes(String(st[k]));
  }
  for (const b of $$('#txtFonts button')) b.classList.toggle('active', b.dataset.font === st.font);
  for (const b of $$('#txtSwatches button')) b.classList.toggle('active', b.dataset.c === String(st.color).toLowerCase());
  // picking another text: open the effect sections it uses, and show its font's group
  if (state.textFoldSel !== state.textSel) {
    state.textFoldSel = state.textSel;
    for (const g of $$('.txtPane .group.fold')) {
      const sw = g.querySelector('.groupHead input[type=checkbox]');
      if (sw) g.classList.toggle('open', sw.checked);
    }
    const fg = (TEXT_FONTS[st.font] || TEXT_FONTS.sans).group;
    if (t && fg !== state.fontGroup && $('#txtFonts').childElementCount) { showFontGroup(fg); return; }
  }
  for (const b of $$('#txtFontTabs button')) b.classList.toggle('active', b.dataset.g === state.fontGroup);
  // the list of texts on the photo
  const texts = state.s.texts || [], sig = texts.map((x) => x.text).join('\u0001') + '|' + state.textSel;
  const list = $('#txtLayers');
  if (list.dataset.sig !== sig) {
    list.dataset.sig = sig;
    list.textContent = '';
    texts.forEach((x, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = String(x.text || '').trim().split('\n')[0].slice(0, 24) || '(empty)';
      b.classList.toggle('active', i === state.textSel);
      b.addEventListener('click', () => { state.textSel = i; syncUI(); requestRender(); });
      list.append(b);
    });
    list.hidden = !texts.length;
  }
  $('#txtDel').disabled = $('#txtDup').disabled = !t;
}
function setupTextAndCrop() {
  const box = $('#txtInput');
  box.addEventListener('input', () => {
    if (!state.doc) return;
    if (!selText()) { // typing with nothing picked starts a new text in the middle
      state.s.texts ||= [];
      state.s.texts.push({ text: '', x: 0.5, y: 0.5, ...clone(state.textStyle) });
      state.textSel = state.s.texts.length - 1;
    }
    selText().text = box.value;
    syncUI();
    requestRender();
  });
  box.addEventListener('change', () => pushHistory());
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') box.blur(); });
  $('#txtAdd').addEventListener('click', () => addText(0.5, 0.5));
  $('#txtDel').addEventListener('click', deleteText);
  $('#txtDup').addEventListener('click', duplicateText);
  $('#txtSurprise').addEventListener('click', surpriseLook);
  // every setting in the panel: data-tx="the setting's name"
  for (const el of $$('[data-tx]')) {
    const key = el.dataset.tx;
    if (el.type === 'checkbox') el.addEventListener('change', () => setTextStyle(key, el.checked));
    else if (el.tagName === 'SELECT') el.addEventListener('change', () => setTextStyle(key, el.value));
    else {
      const read = () => (el.type === 'range' ? parseFloat(el.value) : el.value);
      el.addEventListener('input', () => setTextStyle(key, read(), false));
      el.addEventListener('change', () => { if (selText()) pushHistory(); });
    }
  }
  for (const seg of $$('[data-txset]')) {
    for (const b of $$('button', seg)) {
      b.addEventListener('click', () => {
        const v = b.dataset.v;
        setTextStyle(seg.dataset.txset, /^\d+$/.test(v) ? Number(v) : v);
      });
    }
  }
  for (const b of $$('[data-txtoggle]')) b.addEventListener('click', () => setTextStyle(b.dataset.txtoggle, !(selText() ? normText(selText()) : state.textStyle)[b.dataset.txtoggle]));
  // font groups
  for (const [g, label] of FONT_GROUPS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.g = g;
    b.textContent = label;
    b.addEventListener('click', () => showFontGroup(g));
    $('#txtFontTabs').append(b);
  }
  // quick colors
  for (const c of ['#ffffff', '#111111', '#f0c674', '#e63946', '#ff4fd8', '#8b5cf6', '#00e5ff', '#2ec4b6', '#7cfc00', '#ffd400', '#ff7b00', '#f3e3c3']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.c = c;
    b.style.background = c;
    b.title = c;
    b.addEventListener('click', () => setTextStyle('color', c));
    $('#txtSwatches').append(b);
  }
  // looks
  TEXT_LOOKS.forEach((look, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = look.name;
    const cv = document.createElement('canvas');
    cv.width = 200;
    cv.height = 120;
    cv.dataset.i = i;
    b.append(cv);
    b.addEventListener('click', () => applyTextLook(clone(look.s)));
    $('#txtLooks').append(b);
  });
  $('#cropApply').addEventListener('click', applyCropBox);
  $('#cropReset').addEventListener('click', resetCrop);
  for (const b of $$('[data-shape]')) b.addEventListener('click', () => pickCropShape(b.dataset.shape));
}

// ---------------------------------------------------------------- undo / redo
const history = { stack: [], index: -1 };
const snapshot = () => ({
  s: clone(state.s),
  mask: state.doc ? state.doc.mask : null,
  photo: state.doc ? state.doc.origData : null, // the photo's pixels (changed by Erase & fill)
  aiMask: state.doc ? state.doc.aiMask : null,
  subj: state.doc ? state.doc.subj || null : null, // the subject outline (Erase / Restore set to Subject)
  W: state.doc ? state.doc.W : 0, // the photo's size (changed by Stretch)
  H: state.doc ? state.doc.H : 0,
});

// Replace the photo's pixels (used by Erase & fill and by undo/redo).
function setPhoto(doc, data) {
  if (doc.origData === data) return;
  doc.origData = data;
  doc.orig.getContext('2d').putImageData(new ImageData(data, doc.W, doc.H), 0, 0);
  doc.origMean = meanColor(data);
  doc.blurCache = null; doc.monoCache = null; doc.detailCache = null; doc.bgAdjCache = null;
}

const PHONE = matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) <= 4;
const HISTORY_BUDGET = (PHONE ? 200 : 800) * 1024 * 1024;
// The memory the undo steps' pixel copies take (a copy shared by several steps counts once).
function historyBytes() {
  const seen = new Set();
  let n = 0;
  for (const h of history.stack) {
    for (const a of [h.photo, h.mask, h.aiMask, h.subj]) {
      if (!a || !a.byteLength || seen.has(a)) continue;
      seen.add(a);
      n += a.byteLength;
    }
  }
  return n;
}
function pushHistory() {
  if (!state.doc) return;
  const snap = snapshot();
  const top = history.stack[history.index];
  if (top && top.mask === snap.mask && top.photo === snap.photo && top.subj === snap.subj && JSON.stringify(top.s) === JSON.stringify(snap.s)) return;
  history.stack = history.stack.slice(0, history.index + 1);
  history.stack.push(snap);
  if (history.stack.length > 40) history.stack.shift();
  // Each step that changed pixels keeps its own copy of the photo (~30 MB for a big one). A phone
  // runs out of memory long before 40 of those (the app slows down, then closes), so the oldest
  // steps go once the copies add up to more than the budget. At least the last 2 steps stay.
  while (history.stack.length > 2 && historyBytes() > HISTORY_BUDGET) history.stack.shift();
  history.index = history.stack.length - 1;
  updateHistoryButtons();
}
function restoreSnapshot(snap) {
  const old = state.s;
  state.s = clone(snap.s);
  const maskChanged = state.doc.mask !== snap.mask;
  const dimsChanged = state.doc.W !== snap.W || state.doc.H !== snap.H;
  const photoChanged = state.doc.origData !== snap.photo;
  if (dimsChanged) resizeDoc(state.doc, snap.W, snap.H, snap.photo, snap.mask, snap.aiMask);
  state.doc.mask = snap.mask;
  if (snap.subj) { state.doc.subj = snap.subj; state.doc.subjEdited = snap.subj !== state.doc.subjAI; }
  if (photoChanged && !dimsChanged) { setPhoto(state.doc, snap.photo); state.sel = null; }
  stretchReset(dimsChanged);
  const needSubject = maskChanged || photoChanged || old.feather !== state.s.feather ||
    JSON.stringify(old.adj) !== JSON.stringify(state.s.adj) ||
    JSON.stringify(old.cc) !== JSON.stringify(state.s.cc) ||
    (state.s.adj.harmonize > 0 && JSON.stringify(old.bg) !== JSON.stringify(state.s.bg));
  if (needSubject) requestSubject(null, true);
  syncUI();
  sculptRefresh();
  requestRender();
}
// While you are clicking to select, Undo / Redo take back or bring back your clicks first.
const selCanUndo = () => !!(isSelecting() && state.sel && state.sel.points.length);
const selCanRedo = () => !!(isSelecting() && state.sel && state.sel.redo && state.sel.redo.length);

function undo() {
  if (selCanUndo()) {
    const sel = state.sel;
    sel.redo = sel.redo || [];
    sel.redo.push(sel.points.pop());
    selectionChanged();
    return;
  }
  if (history.index <= 0) return unrasterize();
  history.index--;
  restoreSnapshot(history.stack[history.index]);
  updateHistoryButtons();
}
function redo() {
  if (selCanRedo()) {
    state.sel.points.push(state.sel.redo.pop());
    selectionChanged();
    return;
  }
  if (history.index >= history.stack.length - 1) return;
  history.index++;
  restoreSnapshot(history.stack[history.index]);
  updateHistoryButtons();
}
function updateHistoryButtons() {
  $('#undoBtn').disabled = history.index <= 0 && !selCanUndo() && !state.rasterUndo;
  $('#redoBtn').disabled = history.index >= history.stack.length - 1 && !selCanRedo();
  $('#toolRevert').disabled = !toolRevertTarget() && !(state.tool === 'stretch' && state.stretch.amount);
}

// ---------------------------------------------------------------- loading photos
async function decodeImage(file, maxSide = MAX_SIDE) {
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error(`"${file.name || 'This file'}" can't be opened. Try a JPG, PNG or WebP photo.`);
  }
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = makeCanvas(bmp.width * k, bmp.height * k);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c;
}

// removeBg: run the background AI now (batch does), or keep the whole photo until you ask.
async function makeDoc(file, removeBg = true) {
  const orig = await decodeImage(file);
  const W = orig.width, H = orig.height;
  const imageData = orig.getContext('2d').getImageData(0, 0, W, H);
  const aiMask = removeBg ? await ai.run(imageData) : new Uint8Array(W * H).fill(255);
  // A photo that already has see-through parts (like a PNG cut-out) keeps them:
  // its own see-through parts become part of the mask, instead of turning black.
  const px = imageData.data;
  for (let i = 0; i < aiMask.length; i++) if (px[i * 4 + 3] < aiMask[i]) aiMask[i] = px[i * 4 + 3];
  const subject = makeCanvas(W, H);
  // an untouched copy for "Before / after": orig itself is changed by Erase & fill,
  // warp, retouch, the face and body sliders and stretch
  const first = makeCanvas(W, H);
  first.getContext('2d').drawImage(orig, 0, 0);
  return {
    name: baseName(file.name),
    W, H, orig, first,
    origData: imageData.data,
    origMean: meanColor(imageData.data),
    id: `${Date.now()}-${Math.random()}`,
    aiMask,
    mask: aiMask,
    firstMask: aiMask.slice(), // the cutout as the photo was opened (Restore paints back to it)
    feathered: new Uint8ClampedArray(W * H),
    subject,
    subjImg: new ImageData(W, H),
    subjMean: [128, 128, 128],
    blurCache: null, monoCache: null, detailCache: null,
  };
}

async function openFile(file) {
  if (!file) return;
  if (file.type && !file.type.startsWith('image/')) return toast('That is not an image file.', true);
  try {
    showBusy('Opening photo…');
    await nextFrame();
    const doc = await makeDoc(file, false);
    state.rasterUndo = null; // a new photo: Undo can't go back to the one before // the background stays until you press "Remove background"
    state.doc = doc;
    state.tool = 'view'; // a new photo opens in the neutral view, not with Move picked
    state.outline = hasCutout(doc) ? 'cutout' : 'subject'; // Erase / Restore: the outline while the background is there
    state.s.t = defaultTransform();
    Object.assign(state.retouch, { picking: false, hair: null, src: null, off: null }); // picks belong to the old photo
    // every new photo starts with the color sliders at 0 (Adjust panel, for subject and
    // background, and the Color panel); background, edges, shadow and export choices stay
    state.s.adj = defaultAdjust();
    state.s.adjBg = defaultAdjust();
    state.s.cc = defaultColorEdit();
    // text and a free crop belong to the old photo; a page shape (square, story…) stays
    state.s.texts = [];
    state.textSel = -1;
    if (state.s.crop === 'free') {
      state.s.crop = state.s.cropOrigin ? state.s.cropOrigin.crop : 'original';
      state.s.cropSize = state.s.cropOrigin ? state.s.cropOrigin.cropSize : null;
    }
    state.s.cropOrigin = null;
    state.s.cropRound = false;
    state.cropBox = null;
    state.picking = false;
    state.sel = null;
    stretchReset(true);
    resetViewZoom();
    buildSubject(doc, state.s, null, true);
    history.stack = [];
    history.index = -1;
    pushHistory();
    $('#empty').hidden = true;
    $('#canvasWrap').hidden = false;
    $('#optionsbar').hidden = false;
    $('#viewbar').hidden = false;
    $('#zoombar').hidden = false;
    $('#closePhotoBtn').hidden = false;
    $('#photoSliders').hidden = false;
    $('#downloadBtn2').disabled = false;
    $('#rasterizeBtn').disabled = false;
    $('#peekBtn').disabled = false;
    $('#downloadBtn').disabled = false;
    syncUI();
    requestRender();
    sculptRefresh();
  } catch (err) {
    console.error(err);
    toast(err.message || 'Something went wrong.', true);
  } finally {
    state.waitingForAI = false;
    hideBusy();
  }
}

// Close the photo and go back to the "Open a photo" screen. Asks first if you edited it.
// Rasterize: every edit (background, text, crop, shadow, sliders…) is set into the pixels,
// and that becomes the photo, with all settings back at the start. Undo brings back the old photo.
async function rasterize() {
  const old = state.doc;
  if (!old || state.rasterizing) return;
  state.rasterizing = true;
  try {
    showBusy('Merging edits…');
    await nextFrame();
    flushSubject();
    const [ow, oh] = outSize(old, state.s);
    const c = makeCanvas(ow, oh);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    render(ctx, old, state.s, ow, oh, { final: true });
    const blob = await toBlobAsync(c, 'image/png');
    if (!blob) throw new Error('Could not rasterize the photo.');
    const doc = await makeDoc(new File([blob], `${old.name}.png`, { type: 'image/png' }), false);
    doc.name = old.name;
    state.rasterUndo = { doc: old, s: clone(state.s), stack: history.stack, index: history.index, outline: state.outline };
    const out = state.s.out;
    state.s = defaultSettings();
    state.s.out = out;
    state.doc = doc;
    state.outline = hasCutout(doc) ? 'cutout' : 'subject';
    Object.assign(state.retouch, { picking: false, hair: null, src: null, off: null });
    state.textSel = -1;
    state.cropBox = null;
    state.picking = false;
    state.sel = null;
    stretchReset(true);
    resetViewZoom();
    buildSubject(doc, state.s, null, true);
    history.stack = [];
    history.index = -1;
    pushHistory();
    syncUI();
    requestRender();
    sculptRefresh();
    toast('Rasterized: all edits are now part of the photo. Undo brings them back.');
  } catch (err) {
    console.error(err);
    toast(err.message || 'Something went wrong.', true);
  } finally {
    state.rasterizing = false;
    hideBusy();
  }
}
// Undo right after Rasterize: the photo and all its edits come back as they were.
function unrasterize() {
  const r = state.rasterUndo;
  if (!r) return;
    state.rasterUndo = null;
  state.doc = r.doc;
  state.s = r.s;
  state.outline = r.outline;
  history.stack = r.stack;
  history.index = r.index;
  state.textSel = -1;
  state.cropBox = null;
  state.sel = null;
  stretchReset(true);
  resetViewZoom();
  buildSubject(r.doc, state.s, null, true);
  updateHistoryButtons();
  syncUI();
  requestRender();
  sculptRefresh();
}

function closePhoto() {
  if (!state.doc) return;
  if (history.index > 0 && !confirm('Close this photo? Edits you have not downloaded will be lost.')) return;
  stretchReset(true);
  state.doc = null;
  state.sel = null;
  history.stack = [];
  history.index = -1;
  $('#canvasWrap').hidden = true;
  $('#optionsbar').hidden = true;
  $('#viewbar').hidden = true;
  $('#zoombar').hidden = true;
  $('#closePhotoBtn').hidden = true;
  $('#photoSliders').hidden = true;
  $('#downloadBtn2').disabled = true;
  $('#rasterizeBtn').disabled = true;
  state.rasterUndo = null;
  $('#peekBtn').disabled = true;
  state.peek = false;
  $('#downloadBtn').disabled = true;
  $('#empty').hidden = false;
  syncUI();
}

async function addBackgroundImage(file) {
  try {
    const canvas = await decodeImage(file);
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const id = 'bg' + Date.now();
    state.bgImages.set(id, { canvas, mean: meanColor(data) });
    const thumb = makeCanvas(96, 96);
    drawCover(thumb.getContext('2d'), canvas, 96, 96);
    thumb.dataset.id = id;
    thumb.title = file.name;
    thumb.addEventListener('click', () => changeSetting(() => { state.s.bg.type = 'image'; state.s.bg.imageId = id; }, 'bg'));
    $('#bgThumbs').appendChild(thumb);
    changeSetting(() => { state.s.bg.type = 'image'; state.s.bg.imageId = id; }, 'bg');
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------------------------------------------------------------- settings & panel UI
// Called after any setting changes. Decides what needs to be redrawn.
function onSettingChanged(key) {
  // Relight turned on for the first time on this photo: start the light on the face, and let it be dragged
  if (key === 'adj.relight' && state.doc && !state.doc.lightPlaced && getPath(state.s, adjPath(key)) > 0) {
    state.lightPlacing = true;
    lightOnFace(state.doc, true);
  }
  if (key === 'feather') requestSubject(null, true);
  else if (key === 'adjTarget') { /* only the sliders' shown values change */ }
  else if (key.startsWith('adj') && state.s.adjTarget === 'bg' && key !== 'adj.harmonize') { /* background only */ }
  else if ((key.startsWith('adj') || key.startsWith('cc')) && state.sliding && state.doc) requestPreview();
  else if (key.startsWith('adj') || key.startsWith('cc')) requestSubject(null, false);
  else if (key.startsWith('bg') && state.s.adj.harmonize > 0) requestSubject(null, false);
  // While a slider is dragged, the whole panel only needs catching up a few times a second
  // (the dragged slider shows its own number at once); letting go syncs everything.
  if (state.sliding) syncUISoon(); else syncUI();
  requestRender();
}
let syncUITimer = 0;
function syncUISoon() {
  if (!syncUITimer) syncUITimer = setTimeout(() => { syncUITimer = 0; syncUI(); }, 150);
}
// Run fn at most every `ms` while something keeps asking (the last ask always runs).
function throttled(fn, ms = 150) {
  let timer = 0;
  return () => { if (!timer) timer = setTimeout(() => { timer = 0; fn(); }, ms); };
}
function changeSetting(fn, key) {
  fn();
  onSettingChanged(key);
  pushHistory();
}

// The Adjust sliders are linked to "adj.*". When they are set to change the background,
// they show and change "adjBg.*" instead. ("Match background" is for the subject only.)
const adjPath = (key) =>
  key.startsWith('adj.') && key !== 'adj.harmonize' && state.s.adjTarget === 'bg' ? 'adjBg.' + key.slice(4) : key;

function syncUI() {
  keepResetCheck();
  const s = state.s;
  // Leaving the Shape panel with a moved crop box crops the photo.
  if (state.cropBox && (state.panel !== 'shape' || !state.doc)) {
    const b = state.cropBox;
    if (b.changed && state.doc) return applyCropBox();
    state.cropBox = null;
  }
  syncTextUI();
  for (const b of $$('[data-shape]')) b.classList.toggle('active', b.dataset.shape === state.cropShape);
  s.adjBg ||= defaultAdjust();
  for (const el of $$('[data-key]')) {
    const v = getPath(s, adjPath(el.dataset.key));
    const sc = Number(el.dataset.scale) || 1;
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = typeof v === 'number' ? Math.round(v * sc * 100) / 100 : v;
    updateOutput(el);
  }
  for (const seg of $$('[data-set]')) {
    const v = String(getPath(s, seg.dataset.set));
    for (const b of $$('button', seg)) b.classList.toggle('active', b.dataset.val === v);
  }
  if (state.panel !== 'relight' || !state.doc) state.lightPlacing = false;
  $('#lightMove').classList.toggle('active', !!state.lightPlacing);
  view.style.cursor = state.lightPlacing ? 'crosshair' : '';
  for (const el of $$('[data-show]')) {
    const m = el.dataset.show.match(/^([\w.]+)(!?=)(.*)$/);
    const equal = String(getPath(s, adjPath(m[1]))) === m[3];
    el.hidden = m[2] === '=' ? !equal : equal;
  }
  // "Fill in" lives inside the Erase tool, so Erase stays lit for both.
  const railTool = state.tool === 'heal' ? 'retouch' : state.tool; // Spot fix lives inside Retouch
  for (const b of $$('[data-tool]')) b.classList.toggle('active', b.dataset.tool === railTool);
  for (const b of $$('[data-erasemode]')) b.classList.toggle('active', b.dataset.erasemode === state.tool);
  for (const b of $$('[data-tool]')) b.disabled = !state.doc;
  trackToolSession();
  // show only the options of the tool you picked
  for (const el of $$('[data-tools]')) {
    el.hidden = !el.dataset.tools.split(' ').includes(state.tool) || (!!el.dataset.pick && el.dataset.pick !== state.pick);
  }
  for (const b of $$('button[data-pick]')) b.classList.toggle('active', b.dataset.pick === state.pick);
  $('#smartTolWrap').hidden = !state.brush.smart;
  // Restore: Snapshot on = paint back to the snapshot; off = to the photo as it was opened
  const snap = state.doc && state.doc.snap;
  if (!snap) state.snapOn = false; // a new photo has no snapshot yet
  $('#snapOn').classList.toggle('active', !!state.snapOn);
  $('#snapTake').textContent = snap ? 'Retake snapshot' : 'Take snapshot';
  const hhmm = snap ? snap.time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  $('#restoreTip').textContent = state.snapOn ? `Back to: snapshot (${hhmm})` : 'Back to: the opened photo';
  $('#smartBtn').classList.toggle('active', state.brush.smart);
  // Cutout | Subject: the subject outline has its own tips and reset, and no snapshot
  const om = outlineMode();
  for (const b of $$('[data-outline]')) b.classList.toggle('active', b.dataset.outline === state.outline);
  for (const el of $$('[data-outline-only]')) el.hidden ||= el.dataset.outlineOnly !== (om ? 'subject' : 'cutout');
  $('#resetMask').lastChild.textContent = om ? 'Reset outline' : 'Reset cutout';
  const picking = bgSelecting(), cutDone = !!state.doc && !om && hasCutout(state.doc);
  $('#removeBgBtn').textContent = picking ? 'Cut out background' : cutDone ? 'Clean up cutout' : 'Remove background';
  $('#removeBgHint').textContent = picking ? 'Fix the gold subject with Erase (Add back reverses it), then click above to cut the background away.'
    : cutDone ? 'Background removed. Click to paint away anything left over. Pick a new background below.'
    : 'Shows the subject in gold first. Fix it with Erase, then cut the background away.';
  $('#addBackBtn').classList.toggle('active', !!state.addBack);
  $('#resetMask').title = om ? 'Undo all painting and go back to the outline the AI found' : 'Undo all painting and go back to the automatic cutout';
  for (const el of $$('[data-subject-label]')) el.textContent = om ? el.dataset.subjectLabel : el.dataset.label;
  for (const b of $$('[data-selmode]')) b.classList.toggle('active', b.dataset.selmode === state.selMode);
  const hasSel = !!(state.sel && state.sel.mask);
  $('#selRemove').disabled = $('#selKeep').disabled = $('#selFill').disabled = !hasSel;
  $('#selClear').disabled = !(state.sel && state.sel.points.length);
  $('#smartTol').value = state.brush.tolerance;
  updateOutput($('#smartTol'));
  // no photo yet: the panels have nothing to work on, so grey their buttons out and keep the side closed
  const sideOpen = !!state.panel && !!state.doc;
  if (sideOpen !== state.sideWasOpen) { state.sideWasOpen = sideOpen; requestAnimationFrame(applyViewZoom); }
  for (const b of $$('[data-panel]')) {
    b.disabled = !state.doc;
    b.classList.toggle('active', sideOpen && b.dataset.panel === state.panel);
  }
  $('.workspace').classList.toggle('noside', !sideOpen);
  // phones: Adjust, Face and Body put the tools row away, so the photo gets that space
  $('.topbar').classList.toggle('toolsAway', sideOpen && ['adjust', 'face', 'body'].includes(state.panel));
  $('#railBack').disabled = !sideOpen;
  syncSections(sideOpen);
  for (const p of $$('[data-pane]')) p.hidden = p.dataset.pane !== state.panel;
  if (state.panel) $('#panelTitle').textContent = PANEL_TITLES[state.panel];
  for (const b of $$('[data-warp]')) b.classList.toggle('active', b.dataset.warp === state.warp.mode);
  for (const t of $$('[data-warp-tip]')) t.hidden = t.dataset.warpTip !== state.warp.mode;
  $('#warpSize').value = state.warp.size[state.warp.mode];
  updateOutput($('#warpSize'));
  $('#warpStrength').value = state.warp.strength[state.warp.mode];
  updateOutput($('#warpStrength'));
  for (const b of $$('[data-rt]')) b.classList.toggle('active', state.tool === 'retouch' && b.dataset.rt === state.retouch.mode);
  for (const t of $$('[data-rt-tip]')) t.hidden = t.dataset.rtTip !== state.retouch.mode;
  $('#rtPick').hidden = !RT_NEEDS_PICK.has(state.retouch.mode);
  $('#rtPick').classList.toggle('active', !!state.retouch.picking);
  $('#rtPick').lastChild.textContent = state.retouch.mode === 'hair' ? 'Pick hair' : 'Pick spot';
  $('#rtSize').value = state.retouch.size[state.retouch.mode];
  updateOutput($('#rtSize'));
  $('#rtStrength').value = state.retouch.strength[state.retouch.mode];
  updateOutput($('#rtStrength'));
  view.classList.toggle('brush', (isBrushTool() || state.tool === 'warp' || state.tool === 'retouch'));
  view.classList.toggle('selecting', isSelecting());
  view.classList.toggle('picking', !!state.picking);
  $('#ccPick').classList.toggle('active', !!state.picking);
  $('#ccPick').textContent = state.picking ? 'Now click the photo…' : 'Pick from photo';
  updateCcLook();
  view.classList.toggle('stretchV', state.tool === 'stretch' && state.stretch.dir === 'v');
  view.classList.toggle('stretchH', state.tool === 'stretch' && state.stretch.dir === 'h');
  for (const b of $$('[data-sdir]')) b.classList.toggle('active', b.dataset.sdir === state.stretch.dir);
  for (const t of $$('[data-sdir-tip]')) t.hidden = t.dataset.sdirTip !== state.stretch.dir;
  $('#stretchAmt').value = state.stretch.amount;
  $('#stretchSmooth').checked = state.stretch.smooth;
  updateOutput($('#stretchAmt'));
  $('#stretchReset').disabled = !state.stretch.base || !state.stretch.amount;
  for (const b of $$('#swatches button')) b.classList.toggle('active', s.bg.type === 'color' && b.dataset.color === s.bg.color);
  for (const b of $$('#gradSwatches button')) b.classList.toggle('active', s.bg.type === 'gradient' && b.dataset.g1 === s.bg.g1 && b.dataset.g2 === s.bg.g2);
  for (const b of $$('#studioSwatches button')) b.classList.toggle('active', s.bg.type === 'studio' && b.dataset.color === s.bg.studio);
  for (const b of $$('#patSwatches button')) b.classList.toggle('active', s.bg.type === 'pattern' && b.dataset.g1 === s.bg.p1 && b.dataset.g2 === s.bg.p2);
  for (const c of $$('#bgThumbs canvas')) c.classList.toggle('active', c.dataset.id === s.bg.imageId);
  $('#brushSize').value = state.brush.size;
  updateOutput($('#brushSize'));
  $('#brushSoft').value = state.brush.soft;
  updateOutput($('#brushSoft'));
  updateExportInfo();
  updateHistoryButtons();
  updateFoldNotes();
  markTargets();
}
function updateOutput(el) {
  // brush size: the number sits in a round button, and the slider lives in a pop-up above it
  const pick = el.closest('.sizePick');
  if (pick) {
    const unit = el.dataset.unit || '';
    pick.querySelector('output').textContent = el.value + unit;
    pick.querySelector('.sizePopVal').textContent = el.value + (unit || ' px');
    pick.querySelector('.sizeBtn').style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100).toFixed(1) + '%');
  } else {
    const out = el.parentElement.querySelector('output');
    if (out) out.textContent = el.value + (el.dataset.unit || '');
  }
  if (el.closest('details.sub')) markSubGroups();
}
// ---- Relight: one light for the subject and the background (photo pixels in, stored as shares of the photo)
function setLight(ix, iy) {
  const doc = state.doc;
  if (!doc) return;
  const x = clamp(ix / doc.W, -0.5, 1.5), y = clamp(iy / doc.H, -0.5, 1.5);
  state.s.adjBg ||= defaultAdjust();
  for (const a of [state.s.adj, state.s.adjBg]) { a.lightX = x; a.lightY = y; }
  if (state.sliding) requestPreview(); else requestSubject(null, false);
  requestRender();
}
// Where the head is, from the cutout: the middle of the top part of the cut-out shape. Null if nothing is cut out.
function headFromMask(doc, mask = doc.mask) {
  const { W, H } = doc;
  if (!mask || mask.length !== W * H) return null;
  const step = Math.max(1, Math.round(Math.max(W, H) / 400));
  let top = -1, bottom = -1;
  for (let y = 0; y < H && top < 0; y += step) for (let x = 0; x < W; x += step) if (mask[y * W + x] > 127) { top = y; break; }
  for (let y = H - 1; y >= 0 && bottom < 0; y -= step) for (let x = 0; x < W; x += step) if (mask[y * W + x] > 127) { bottom = y; break; }
  if (top < 0 || bottom - top < 8) return null;
  let full = true;
  for (let i = 0; i < mask.length && full; i += 97) if (mask[i] < 128) full = false;
  if (full) return null; // nothing cut out: the mask is the whole photo
  const y1 = top + (bottom - top) * 0.12;
  let sx = 0, n = 0;
  for (let y = top; y <= y1; y += step) for (let x = 0; x < W; x += step) if (mask[y * W + x] > 127) { sx += x; n++; }
  return n ? { x: sx / n, y: top + (bottom - top) * 0.08 } : null;
}
// Put the light on the face: right away a guess from the cutout, then the face finder makes it exact.
async function lightOnFace(doc, quiet = false) {
  doc.lightPlaced = true;
  const guess = headFromMask(doc) || headFromMask(doc, doc.subj); // no cutout: the subject outline
  setLight(guess ? guess.x : doc.W / 2, guess ? guess.y : doc.H * 0.3);
  try {
    const P = await findFacePoints(doc);
    if (state.doc !== doc) return;
    if (!P) { if (!quiet) toast('No face found. Drag on the photo to place the light.'); return; }
    // the middle of the face: between the cheeks, at nose height
    setLight((P[234].x + P[454].x + P[1].x) / 3, (P[234].y + P[454].y + P[1].y) / 3);
    if (!state.sliding) pushHistory();
  } catch (err) {
    console.warn('Face finder not available; the light stays where it was put.', err);
  }
}
// While "Move the light" is on: a sun mark where the light is and a ring where it has faded by half.
function drawLightMark(ctx, doc, s, ow, oh) {
  const a = s.adjTarget === 'bg' ? s.adjBg : s.adj;
  ctx.save();
  applySubjectTransform(ctx, doc, s, ow, oh);
  const k = 1 / fitScale(doc, ow, oh, s); // photo pixels per canvas pixel
  const x = a.lightX * doc.W - doc.W / 2, y = a.lightY * doc.H - doc.H / 2;
  const R = (0.08 + (a.lightSize / 100) * 0.9) * Math.max(doc.W, doc.H);
  ctx.lineWidth = 2 * k;
  ctx.setLineDash([6 * k, 6 * k]);
  ctx.strokeStyle = 'rgba(255, 214, 120, 0.7)';
  ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd678';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.beginPath(); ctx.arc(x, y, 9 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#ffd678';
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(t) * 13 * k, y + Math.sin(t) * 13 * k);
    ctx.lineTo(x + Math.cos(t) * 19 * k, y + Math.sin(t) * 19 * k);
    ctx.stroke();
  }
  ctx.restore();
}
// A gold dot on a folded sub-group shows that one of its sliders is moved.
function markSubGroups() {
  for (const d of $$('details.sub')) {
    const moved = [...d.querySelectorAll('input[type=range]:not(.hueBar)')].some(i => Number(i.value) !== 0);
    d.classList.toggle('changed', moved);
  }
}
// Foldable sections (Adjust panel): they start closed; clicking a title opens or closes it.
document.addEventListener('click', (e) => {
  const h = e.target.closest('.group.fold h3, .group.fold .foldNote');
  if (h) h.closest('.group.fold').classList.toggle('open');
});
// The All | Subject Background switch: the one being edited gets a gold outline (.active).
// Bright = has changes of its own: All while subject and background match, otherwise
// Subject and/or Background (whichever has its own changes). A gold dot marks each with changes.
function markTargets() {
  const s = state.s, d = defaultAdjust();
  const A = s.adj, B = s.adjBg || d;
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  let allEd = false, subEd = false, bgEd = false;
  for (const k of Object.keys(d)) {
    if (k === 'harmonize') continue; // subject only
    const a = A[k], b = B[k], z = d[k];
    if (same(a, b)) { if (!same(a, z)) allEd = true; }
    else { if (!same(a, z)) subEd = true; if (!same(b, z)) bgEd = true; }
  }
  const own = subEd || bgEd;
  const lit = { both: !own, subject: subEd, bg: bgEd };
  const dot = { both: allEd, subject: subEd, bg: bgEd };
  for (const seg of $$('.targetSeg')) {
    for (const b of $$('button', seg)) {
      const v = b.dataset.val;
      b.classList.toggle('lit', lit[v] || (v === s.adjTarget && !own));
      b.classList.toggle('edited', dot[v]);
    }
  }
}
// The line under each foldable title: lists the sliders you moved (gold), or else what's inside (grey).
function defaultFor(key) {
  const [first, ...rest] = key.split('.');
  let v = first === 'adj' ? defaultAdjust() : defaultSettings()[first];
  for (const k of rest) v = v?.[k];
  return v;
}
function updateFoldNotes() {
  for (const g of $$('.group.fold')) {
    const note = g.querySelector('.foldNote');
    if (!note) continue;
    const parts = [];
    const sw = g.querySelector('.groupHead input[type=checkbox][data-key]');
    if (!sw || sw.checked) {
      if (sw) parts.push('On');
      for (const el of g.querySelectorAll('[data-key]:not(.hueBar):not([type=checkbox])')) {
        if (el.closest('[hidden]')) continue;
        const def = defaultFor(el.dataset.key);
        if (def === undefined) continue;
        const scale = Number(el.dataset.scale) || 1;
        const name = el.closest('label')?.firstChild?.textContent.trim();
        if (el.tagName === 'SELECT') {
          if (String(el.value) !== String(def)) parts.push(el.selectedOptions[0]?.textContent);
        } else if (Math.round(Number(el.value)) !== Math.round(def * scale)) {
          const v = Number(el.value);
          if (sw) continue; // shadow: "On" is enough
          parts.push(`${name} ${Number(el.min) < 0 && v > 0 ? '+' : ''}${v}${el.dataset.unit || ''}`);
        }
      }
    }
    note.classList.toggle('changed', parts.length > 0);
    note.textContent = parts.length ? parts.join(' · ') : note.dataset.hint;
    // a small Reset button in the title, shown only when something in this section is moved
    let btn = g.querySelector(':scope > h3 .foldReset, :scope > .groupHead h3 .foldReset');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'foldReset';
      btn.textContent = 'Reset';
      btn.title = 'Put every slider in this section back to its start';
      g.querySelector('h3')?.append(btn);
    }
    btn.hidden = parts.length === 0;
  }
}
// Reset one foldable section: every setting in it goes back to its default, as one undo step.
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.foldReset');
  if (!btn) return;
  const g = btn.closest('.group.fold');
  if (!g) return; // a Reset outside a foldable section (e.g. the Color panel's) has its own handler
  e.stopPropagation(); // don't fold/unfold the section
  const keys = [...g.querySelectorAll('[data-key]')].map(el => el.dataset.key)
    .filter(k => defaultFor(k) !== undefined);
  if (!keys.length) return;
  changeSetting(() => {
    for (const k of keys) {
      const def = structuredClone(defaultFor(k));
      setPath(state.s, adjPath(k), def);
      if (state.s.adjTarget === 'both' && k.startsWith('adj.') && k !== 'adj.harmonize') {
        state.s.adjBg ||= defaultAdjust();
        setPath(state.s, 'adjBg.' + k.slice(4), def);
      }
    }
  }, keys[0]);
}, true);
const foldNotesSoon = throttled(() => updateFoldNotes());
const ccLookSoon = throttled(() => updateCcLook(), 50);
document.addEventListener('input', (e) => { if (e.target.closest('.group.fold')) foldNotesSoon(); });
document.addEventListener('input', (e) => { if (e.target.closest('[data-pane="color"]')) ccLookSoon(); });
// A switch in a foldable section's title: on opens the section, off folds it back up.
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.type === 'checkbox' && el.closest('.group.fold .groupHead')) el.closest('.group.fold').classList.toggle('open', el.checked);
});
document.addEventListener('change', (e) => { if (e.target.closest('.group.fold')) updateFoldNotes(); });
function updateExportInfo() {
  const doc = state.doc;
  if (!doc) return;
  const { w, h } = exportDims(doc, state.s);
  const fmt = state.s.out.format.toUpperCase();
  let note = '';
  if (state.s.out.format === 'jpg' && (state.s.bg.type === 'none' || state.s.crop === 'circle' || state.s.cropRound)) {
    note = ' JPG can\'t be see-through, so empty areas become white.';
  }
  // keep the custom width/height boxes filled in (don't touch the one being typed in)
  if (document.activeElement !== $('#outW')) $('#outW').value = w;
  if (document.activeElement !== $('#outH')) $('#outH').value = h;
  const base = `${w} × ${h} px, ${fmt}.`;
  $('#exportInfo').dataset.base = base + note;
  if (!$('#exportDlg').open) { $('#exportInfo').textContent = base + note; return; }
  const key = exportKey();
  if (exportCache && exportCache.key === key) { showExportSize(exportCache.blob); return; }
  $('#exportInfo').textContent = `${base} File size: working it out…${note}`;
  clearTimeout(updateExportInfo.timer);
  updateExportInfo.timer = setTimeout(async () => {
    try {
      const out = await exportDoc(doc, state.s);
      if (exportKey() !== key) return; // settings changed meanwhile
      exportCache = { key, ...out };
      showExportSize(out.blob);
    } catch { /* the Download button will show the error */ }
  }, 350);
}
let exportCache = null; // the last file made in the Export window, reused by Download
const exportKey = () => (state.doc ? state.doc.name : '') + JSON.stringify(state.s);
function showExportSize(blob) {
  const kb = blob.size / 1024;
  const size = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
  $('#exportInfo').textContent = $('#exportInfo').dataset.base.replace(/\.(?=\s|$)/, `. File size: ${size}.`);
}

// Sliders that go both ways (below and above 0): snap to 0 when you get close,
// double-click to put back to 0, and show a small mark where 0 is.
const isTwoWay = (el) => el && el.type === 'range' && Number(el.min) < 0 && Number(el.max) > 0;
function markTwoWay(el) {
  if (el?.type === 'range') paintTwoWay(el);   // every slider shows its fill
  if (!isTwoWay(el) || el.classList.contains('twoWay')) return;
  el.classList.add('twoWay');
  el.style.setProperty('--zero', String(-Number(el.min) / (Number(el.max) - Number(el.min))));
  el.title ||= 'Double-click to set back to 0';
  paintTwoWay(el);
}
// where the knob is, from 0 (left end) to 1 (right end): the CSS fills from 0 to here
function paintTwoWay(el) {
  const min = Number(el.min), max = Number(el.max);
  el.style.setProperty('--pos', String((Number(el.value) - min) / (max - min)));
}
// Code sets slider values in many places (reset, undo, loading a photo), without an
// 'input' event, so repaint the fill whenever any slider's value is set.
{
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  Object.defineProperty(HTMLInputElement.prototype, 'value', {
    ...desc,
    set(v) {
      desc.set.call(this, v);
      if (this.type === 'range') paintTwoWay(this);
    },
  });
  for (const k of ['valueAsNumber']) {
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, k);
    Object.defineProperty(HTMLInputElement.prototype, k, {
      ...d,
      set(v) { d.set.call(this, v); if (this.type === 'range') paintTwoWay(this); },
    });
  }
}
// A finger drag sends its own exact values (slideFrom holds at 0 by itself), so the snap below must
// leave them alone: it would keep the slider stuck at 0 and then jump to 7, with 1 to 6 out of reach.
let fingerSliding = false;
function sendFingerInput(el) {
  fingerSliding = true;
  try { el.dispatchEvent(new Event('input', { bubbles: true })); } finally { fingerSliding = false; }
}
function setupSnapToZero() {
  // capture phase: runs before the slider's own handlers, so they already see the 0
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el?.type === 'range') paintTwoWay(el);
    if (!isTwoWay(el) || fingerSliding) return;
    const snap = (Number(el.max) - Number(el.min)) * 0.03;
    if (el.value != 0 && Math.abs(Number(el.value)) <= snap) el.value = 0;
    paintTwoWay(el);
  }, true);
  document.addEventListener('dblclick', (e) => {
    // on phones the row gets the tap, not the slider in it
    const el = e.target instanceof Element && e.target.closest('label.slider')?.querySelector('input[type="range"]') || e.target;
    if (!isTwoWay(el) || el.value == 0) return;
    el.value = 0;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  for (const el of $$('input[type="range"]')) markTwoWay(el);
  // sliders made later (Face, Body) get the mark too
  new MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      markTwoWay(n);
      for (const el of n.querySelectorAll?.('input[type="range"]') || []) markTwoWay(el);
    }
  }).observe(document.body, { childList: true, subtree: true });
}

// How long a slider's moving ruler is on screen, in px (phones only). 0 = a normal slider with a knob.
const rulerLen = (el) => parseFloat(getComputedStyle(el).getPropertyValue('--len')) || 0;
// Drag from where the value already is: returns x -> new value. A ruler follows the finger, so
// pulling it left brings up higher numbers; a knob goes the same way as the finger.
function slideFrom(el, x0) {
  const min = +el.min || 0, max = el.max === '' ? 100 : +el.max, step = +el.step || 1;
  const ruler = rulerLen(el);
  const perPx = (max - min) / (ruler ? -ruler : Math.max(1, el.getBoundingClientRect().width - 12));
  let v0 = +el.value;
  // passing 0 from the other side: rest there for the next few px, then go on from 0, skipping nothing
  const zeroStop = isTwoWay(el) ? 8 : 0;
  let restX = null, last = v0;
  return (x) => {
    if (restX !== null) {
      if (Math.abs(x - restX) < zeroStop) return 0;
      x0 = restX + Math.sign(x - restX) * zeroStop; v0 = 0; restX = null; last = 0;
    }
    const raw = v0 + (x - x0) * perPx, v = clamp(raw, min, max);
    if (raw !== v) { v0 = v; x0 = x; } // past the end: turning back works at once
    if (zeroStop && last * v < 0) { restX = x; return 0; }
    last = v;
    return clamp(+(min + Math.round((v - min) / step) * step).toFixed(4), min, max);
  };
}

// Phones and tablets, sliders in the panels: a sideways drag anywhere on the row changes the value,
// so nobody has to hit the small knob. An up or down drag is left to the browser: it scrolls the panel.
function setupRowSliders() {
  let d = null; // { el, row, id, x, y, slide } - slide is set once the drag is clearly sideways
  document.addEventListener('pointerdown', (e) => {
    if (d || !e.isPrimary || e.button || !(e.target instanceof Element)) return;
    const row = e.target.closest('label.slider'), el = row?.querySelector('input[type="range"]');
    if (!el || el.disabled || getComputedStyle(el).pointerEvents !== 'none') return; // computer: the browser's own drag
    d = { el, row, id: e.pointerId, x: e.clientX, y: e.clientY, slide: null };
  });
  document.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    if (!d.slide) {
      const dx = Math.abs(e.clientX - d.x), dy = Math.abs(e.clientY - d.y);
      // Up or down so far: keep waiting. If the browser scrolls the panel it sends pointercancel, which
      // ends this; if not, a finger that slipped a little before going sideways still gets its drag.
      if (dx < 5 || dx <= dy) return;
      d.slide = slideFrom(d.el, e.clientX);
      try { d.row.setPointerCapture(d.id); } catch { /* pointer already gone */ }
      return;
    }
    const v = d.slide(e.clientX);
    if (+d.el.value === v) return;
    d.el.value = v;
    sendFingerInput(d.el);
  });
  const end = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const { el, slide } = d;
    d = null;
    if (slide) el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  document.addEventListener('pointerup', end, true);
  document.addEventListener('pointercancel', end, true);
  // once it is a slider drag, the panel must not start scrolling
  document.addEventListener('touchmove', (e) => { if (d?.slide && e.cancelable) e.preventDefault(); }, { passive: false });
}

// Sliders by finger: the bar itself is thin and phones often miss it or drop the drag, so a
// touch anywhere on the slider's pill (or its pop-up box) moves the knob, and the app moves it.
// The brush size sliders also show the brush circle, at its real size, where you pressed.
function setupTouchSliders() {
  const sizeIds = new Set(['brushSize', 'warpSize', 'rtSize']);
  const holder = (t) => t instanceof Element && t.closest('.photoSlider, .sizePop2');
  const rangeOf = (t) => {
    // only the tool sliders: the ones in the panels are in setupRowSliders, so panels still scroll
    return holder(t)?.querySelector('input[type="range"]') || null;
  };
  const valueAt = (el, x, rect) => {
    const r = rect || el.getBoundingClientRect(), min = +el.min || 0, max = el.max === '' ? 100 : +el.max;
    const step = el.step === 'any' ? 0 : +el.step || 1;
    const t = clamp((x - r.left - 6) / Math.max(1, r.width - 12), 0, 1); // knob middle is 6px in
    let v = min + t * (max - min);
    if (step) v = min + Math.round((v - min) / step) * step;
    return clamp(+v.toFixed(4), min, max);
  };
  let drag = null; // { el, id, ring }
  const ringAt = (d) => {
    if (!d.ring || !state.doc || !hasBrushSize()) return;
    // above the slider (a finger would hide it), straight up from where you pressed
    d.ring.py = d.ring.top - curBrushSize() / 2 - 12;
    showSizePop(d.ring, `Brush size ${curBrushSize()} px`);
  };
  const setVal = (d, x) => {
    const v = d.slide ? d.slide(x) : valueAt(d.el, x, d.rect);
    if (+d.el.value === v) return;
    d.el.value = v;
    sendFingerInput(d.el);
    ringAt(d);
  };
  const ringFor = (el, e) => {
    if (!sizeIds.has(el.id)) return null;
    const wr = $('#canvasWrap').getBoundingClientRect();
    $('#brushCursor').hidden = true;
    const top = (holder(e.target) || el).getBoundingClientRect().top;
    return { px: clamp(e.clientX, wr.left + 8, wr.right - 8) - wr.left, top: top - wr.top };
  };
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.own) d.el.dispatchEvent(new Event('change', { bubbles: true }));
    if (d.ring) $('#sizePop').hidden = true;
  };
  document.addEventListener('pointerdown', (e) => {
    const el = rangeOf(e.target);
    if (!el || el.disabled || drag) return;
    // a mouse on the bar itself: the browser drags it; we only show the circle
    const own = e.pointerType !== 'mouse' || e.target !== el;
    if (!own && !sizeIds.has(el.id)) return;
    drag = { el, id: e.pointerId, own, ring: ringFor(el, e), rect: el.getBoundingClientRect() };
    if (rulerLen(el)) drag.slide = slideFrom(el, e.clientX); // phones: pull the ruler from where it is
    if (own) {
      e.preventDefault();
      try { (holder(e.target) || el).setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      setVal(drag, e.clientX);
    }
    ringAt(drag);
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.own) { e.preventDefault(); setVal(drag, e.clientX); }
  }, true);
  document.addEventListener('input', (e) => { if (drag && e.target === drag.el && !drag.own) ringAt(drag); });
  document.addEventListener('pointerup', end, true);
  document.addEventListener('pointercancel', end, true);
  // stop the browser's own touch handling on sliders (scrolling, its own knob drag that phones drop)
  document.addEventListener('touchstart', (e) => { if (e.cancelable && rangeOf(e.target)) e.preventDefault(); }, { passive: false });
}

function setupPanel() {
  setupSnapToZero();
  $('#toolRevert').addEventListener('click', revertTool);
  // a slider let go without a "change" (value ended where it started): still leave quick mode
  const endSliding = () => setTimeout(() => {
    if (!state.sliding) return;
    state.sliding = false;
    requestSubject(null, false);
  }, 0);
  document.addEventListener('pointerup', endSliding);
  document.addEventListener('pointercancel', endSliding);
  setupTouchSliders();
  setupRowSliders();
  // left panels: click a button to open its panel, click it again to close it
  for (const b of $$('[data-panel]')) {
    b.addEventListener('click', () => {
      const was = state.panel;
      state.panel = state.panel === b.dataset.panel ? null : b.dataset.panel;
      if (state.panel === 'text') { openTextPanel(); return; }
      if (was === 'bg' && state.panel !== 'bg') leaveBgPicking();
      putToolAway(); // the picked tool's slider and options must not stay on top of the panel
      // Relight: dragging on the photo moves the light while its panel is open
      if (state.panel === 'relight') state.lightPlacing = true;
      if (state.panel === 'shape') { state.cropShape = 'free'; state.cropBox = null; }
      syncUI();
      requestRender();
      requestAnimationFrame(applyViewZoom);
    });
  }
  $('#panelClose').addEventListener('click', () => { if (state.panel === 'text' && state.tool === 'text') state.tool = 'view'; if (state.panel === 'bg') leaveBgPicking(); state.panel = null; syncUI(); requestRender(); });
  $('#railBack').addEventListener('click', () => $('#panelClose').click()); // phones: the arrow in the bottom bar
  // Relight
  $('#lightMove').addEventListener('click', () => { state.lightPlacing = !state.lightPlacing; syncUI(); requestRender(); });
  $('#lightFace').addEventListener('click', () => {
    if (!state.doc) return;
    state.lightPlacing = true;
    lightOnFace(state.doc).then(() => { syncUI(); pushHistory(); });
    syncUI();
  });
  // inputs linked to settings
  for (const el of $$('[data-key]')) {
    const read = () => {
      const key = el.dataset.key;
      const cur = getPath(state.s, adjPath(key));
      const sc = Number(el.dataset.scale) || 1;
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (typeof cur === 'number') v = parseFloat(el.value) / sc;
      else v = el.value;
      setPath(state.s, adjPath(key), v);
      // "Both": the same slider value goes to the subject and the background
      if (state.s.adjTarget === 'both' && key.startsWith('adj.') && key !== 'adj.harmonize') {
        state.s.adjBg ||= defaultAdjust();
        setPath(state.s, 'adjBg.' + key.slice(4), v);
      }
      onSettingChanged(key);
    };
    el.addEventListener('input', () => {
      // dragging a slider or picking in a color box: quick previews until it is let go / closed
      if ((el.type === 'range' || el.type === 'color') && !state.sliding) {
        state.sliding = true;
        if (state.doc) state.doc.prev = null; // fresh small copy (the photo or cutout may have changed)
      }
      if (el.type === 'range') updateOutput(el);
      read();
    });
    el.addEventListener('change', () => { state.sliding = false; read(); pushHistory(); });
  }
  // segmented buttons
  for (const seg of $$('[data-set]')) {
    for (const b of $$('button', seg)) {
      b.addEventListener('click', () => {
        const key = seg.dataset.set;
        changeSetting(() => setPath(state.s, key, b.dataset.val), key);
        if (key === 'bg.type' && b.dataset.val === 'image' && !state.s.bg.imageId) $('#bgFile').click();
      });
    }
  }
  // color presets
  for (const c of COLOR_PRESETS) {
    const b = document.createElement('button');
    b.style.background = c;
    b.dataset.color = c;
    b.title = c;
    b.addEventListener('click', () => changeSetting(() => { state.s.bg.type = 'color'; state.s.bg.color = c; }, 'bg'));
    $('#swatches').appendChild(b);
  }
  for (const [g1, g2] of GRADIENT_PRESETS) {
    const b = document.createElement('button');
    b.style.background = `linear-gradient(135deg, ${g1}, ${g2})`;
    b.dataset.g1 = g1;
    b.dataset.g2 = g2;
    b.addEventListener('click', () => changeSetting(() => { Object.assign(state.s.bg, { type: 'gradient', g1, g2 }); }, 'bg'));
    $('#gradSwatches').appendChild(b);
  }
  for (const c of STUDIO_PRESETS) {
    const b = document.createElement('button');
    b.style.background = `radial-gradient(circle at 50% 40%, color-mix(in srgb, ${c}, #fff 35%), ${c} 70%)`;
    b.dataset.color = c;
    b.title = c;
    b.addEventListener('click', () => changeSetting(() => { Object.assign(state.s.bg, { type: 'studio', studio: c }); }, 'bg'));
    $('#studioSwatches').appendChild(b);
  }
  for (const [p1, p2] of PATTERN_PRESETS) {
    const b = document.createElement('button');
    b.style.background = `radial-gradient(${p2} 30%, transparent 34%) 0 0 / 8px 8px, ${p1}`;
    b.dataset.g1 = p1;
    b.dataset.g2 = p2;
    b.addEventListener('click', () => changeSetting(() => { Object.assign(state.s.bg, { type: 'pattern', p1, p2 }); }, 'bg'));
    $('#patSwatches').appendChild(b);
  }
  $('#bgFile').addEventListener('change', (e) => {
    if (e.target.files[0]) addBackgroundImage(e.target.files[0]);
    e.target.value = '';
  });
  // brush
  $('#brushSize').addEventListener('input', (e) => { state.brush.size = +e.target.value; updateOutput(e.target); saveToolPrefs(); });
  $('#brushSoft').addEventListener('input', (e) => { state.brush.soft = +e.target.value; updateOutput(e.target); });
  // buttons
  $('#resetPos').addEventListener('click', () => changeSetting(() => (state.s.t = defaultTransform()), 't'));
  for (const [id, how] of [['#fitPos', 'fit'], ['#fillPos', 'fill'], ['#centerPos', 'center']]) {
    $(id).addEventListener('click', () => { if (state.doc) changeSetting(() => fitSubjectToPage(state.doc, state.s, how), 't'); });
  }
  $('#flipPos').addEventListener('click', () => {
    if (!state.doc) return;
    // mirror around the person's middle, so they stay in the same place on the page
    changeSetting(() => {
      const before = { ...state.s.t };
      fitSubjectToPage(state.doc, state.s, 'center');
      // how far centring moved the photo
      const dx = state.s.t.x - before.x, dy = state.s.t.y - before.y;
      state.s.t = { ...before, f: !before.f };
      fitSubjectToPage(state.doc, state.s, 'center');
      state.s.t.x -= dx; state.s.t.y -= dy;
    }, 't');
  });
  $('#resetAdj').addEventListener('click', () => changeSetting(() => {
    const t = state.s.adjTarget;
    if (t !== 'bg') state.s.adj = defaultAdjust();
    if (t !== 'subject') state.s.adjBg = defaultAdjust();
  }, state.s.adjTarget === 'bg' ? 'adjBg' : 'adj'));
  // Presets (toolbar window): save the Adjust sliders as your own look, use it again on any photo
  $('#filterSaveBtn').addEventListener('click', saveFilterFromSliders);
  $('#filterName').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveFilterFromSliders(); });
  renderFilters();
  $('#presetsBtn').addEventListener('click', () => {
    const t = state.s.adjTarget;
    $('#presetsTarget').textContent = t === 'bg' ? 'the background' : t === 'both' ? 'the subject and the background' : 'the subject';
    $('#presetsDlg').showModal();
  });
  $('#presetsClose').addEventListener('click', () => $('#presetsDlg').close());
  $('#ccReset').addEventListener('click', () => { state.picking = false; changeSetting(() => (state.s.cc = defaultColorEdit()), 'cc'); });
  // Restore: Snapshot toggle (turning it on with no snapshot yet takes one) and Take / Retake
  $('#snapOn').addEventListener('click', () => {
    if (!state.doc) return;
    state.snapOn = !state.snapOn;
    if (state.snapOn && !state.doc.snap) { takeSnapshot(); toast('Snapshot saved. Keep editing, then paint with Restore to bring parts back to it.'); }
    syncUI();
  });
  $('#snapTake').addEventListener('click', () => {
    if (!state.doc) return;
    const had = !!state.doc.snap;
    takeSnapshot();
    state.snapOn = true;
    toast(had ? 'Snapshot replaced with how the photo looks now.' : 'Snapshot saved.');
    syncUI();
  });
  $('#ccPick').addEventListener('click', () => { state.picking = !state.picking && !!state.doc; syncUI(); });
  $('#resetMask').addEventListener('click', () => {
    if (!state.doc) return;
    if (outlineMode()) {
      if (!state.doc.subjAI) return;
      state.doc.subj = state.doc.subjAI;
      state.doc.subjEdited = false;
      requestRender();
      pushHistory();
      return;
    }
    state.doc.mask = state.doc.aiMask;
    requestSubject(null, true);
    pushHistory();
  });
  $('#rerunAI').addEventListener('click', () => rerunAI());
  // Remove background works in two clicks. First: Erase comes on and the subject shows in gold
  // (nothing is cut yet), so you can fix it. That outline already works for Relight and text behind
  // the person. Second click ("Cut out background"): cut along the gold outline.
  // Once the background is cut, the button just picks Erase to clean up the cutout.
  $('#addBackBtn').addEventListener('click', () => { state.addBack = !state.addBack; state.sel = null; syncUI(); });
  $('#removeBgBtn').addEventListener('click', async () => {
    const doc = state.doc;
    if (!doc) return toast('Open a photo first.', true);
    if (hasCutout(doc)) return setTool('erase');
    if (!bgSelecting()) {
      state.pick = 'brush';
      setTool('erase');
      subjectCanvas(doc); // start finding the subject now
      requestRender();
      return toast('The gold shows the subject. Erase or Add back to fix it, then click Cut out background.');
    }
    await rerunAI(true);
  });
  // Download opens the Export window; its Download button saves the file
  $('#downloadBtn').addEventListener('click', () => { exportCache = null; $('#exportDlg').showModal(); updateExportInfo(); });
  // custom size: type a width or a height, the other one follows the picture's shape
  const setCustom = (el, isW) => {
    if (!state.doc) return;
    const v = parseFloat(el.value);
    if (!(v >= 1)) return;
    const [ow, oh] = outSize(state.doc, state.s);
    state.s.out.cw = Math.round(isW ? v : (v * ow) / oh);
    onSettingChanged('out.cw');
  };
  $('#outW').addEventListener('input', () => setCustom($('#outW'), true));
  $('#outH').addEventListener('input', () => setCustom($('#outH'), false));
  for (const el of [$('#outW'), $('#outH')]) el.addEventListener('change', () => { pushHistory(); updateExportInfo(); });
  $('#downloadBtn2').addEventListener('click', async () => { await downloadCurrent(); $('#exportDlg').close(); });
  $('#exportClose').addEventListener('click', () => $('#exportDlg').close());
  $('#settingsBtn').addEventListener('click', () => $('#settingsDlg').showModal());
  $('#settingsClose').addEventListener('click', () => $('#settingsDlg').close());
  // Theme picker: colors live in style.css (:root[data-theme=...]); the choice is saved on this device.
  const THEMES = [
    { id: '', name: 'Night Royal', bar: '#1a1520', dots: ['#1d1f30', '#d9b26a', '#7e2f22'] },
    { id: 'violet', name: 'Midnight Violet', bar: '#0f0d17', dots: ['#17142a', '#a78bfa', '#f472b6'] },
    { id: 'frost', name: 'Nordic Frost', bar: '#1c2230', dots: ['#232a3a', '#88c0d0', '#5e81ac'] },
    { id: 'noir', name: 'Mono Noir', bar: '#000000', dots: ['#0d0d0d', '#ffffff', '#ff3b30'] },
    { id: 'sand', name: 'Sand & Pine', bar: '#e4dccd', dots: ['#f3eee4', '#2f5d50', '#1d2621'] },
  ];
  const applyTheme = (id) => {
    const t = THEMES.find((x) => x.id === id) || THEMES[0];
    if (t.id) document.documentElement.dataset.theme = t.id; else document.documentElement.removeAttribute('data-theme');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bar);
    for (const b of document.querySelectorAll('#themePick button')) b.classList.toggle('active', b.dataset.theme === t.id);
    try { if (t.id) localStorage.setItem('theme', t.id); else localStorage.removeItem('theme'); } catch { /* storage blocked */ }
  };
  $('#themePick').innerHTML = THEMES.map((t) => `<button type="button" data-theme="${t.id}"><span class="tDots">${t.dots.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${t.name}</button>`).join('');
  for (const b of document.querySelectorAll('#themePick button')) b.addEventListener('click', () => applyTheme(b.dataset.theme));
  applyTheme(document.documentElement.dataset.theme || '');
  $('#aiQuality').value = state.aiQuality;
  // Phones always use the small people model (MODNet), so the size choice is only for computers.
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) $('#aiQuality').hidden = true;
  $('#aiQuality').addEventListener('change', (e) => {
    state.aiQuality = e.target.value;
    localStorage.setItem('aiQuality', state.aiQuality);
    $('#aiInfo').textContent = '';
    ai.start(state.aiQuality);
    if (state.doc) toast('Model changed. Use "Run the tool again" in Settings to redo this photo.');
  });
  // tools
  // click a tool to pick it, click it again to put it away (Spot fix counts as Retouch)
  for (const b of $$('[data-tool]')) b.addEventListener('click', () => {
    const on = b.dataset.tool === (state.tool === 'heal' ? 'retouch' : state.tool);
    setTool(on ? 'view' : b.dataset.tool);
  });
  for (const b of $$('[data-erasemode]')) b.addEventListener('click', () => setTool(b.dataset.erasemode));
  // "Fix outline" (Relight, Text behind the person): straight to Restore, painting the subject outline
  for (const b of $$('[data-fix-outline]')) b.addEventListener('click', () => {
    if (!state.doc) return;
    state.lightPlacing = false; // dragging paints now, instead of moving the light
    state.pick = 'brush';
    setTool('erase');
    state.outline = 'subject';
    subjectCanvas(state.doc);
    syncUI();
    requestRender();
    toast('Erase takes away from the subject, Add back adds to it. The gold shows the subject.');
  });
  // brush size circles: click to open the size slider just above, click outside or press Esc to close
  const closeSizePops = (except) => { for (const p of $$('.sizePop2')) if (p !== except) p.hidden = true; };
  for (const pick of $$('.sizePick')) {
    const btn = pick.querySelector('.sizeBtn'), pop = pick.querySelector('.sizePop2');
    btn.addEventListener('click', () => {
      closeSizePops(pop);
      pop.hidden = !pop.hidden;
      if (pop.hidden) return;
      // fixed position, so the scrolling bar can't clip it
      const r = btn.getBoundingClientRect(), w = pop.offsetWidth;
      pop.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px';
      pop.style.top = (r.top - pop.offsetHeight - 10) + 'px';
      pop.querySelector('input').focus();
    });
  }
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.sizePick')) closeSizePops(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSizePops(); }, true);
  // reshape tool
  for (const b of $$('[data-warp]')) b.addEventListener('click', () => { state.warp.mode = b.dataset.warp; syncUI(); });
  $('#warpSize').addEventListener('input', (e) => { state.warp.size[state.warp.mode] = +e.target.value; updateOutput(e.target); saveToolPrefs(); });
  $('#warpStrength').addEventListener('input', (e) => { state.warp.strength[state.warp.mode] = +e.target.value; updateOutput(e.target); saveToolPrefs(); });
  for (const b of $$('[data-rt]')) b.addEventListener('click', () => {
    state.retouch.mode = b.dataset.rt; state.retouch.picking = false;
    if (state.tool !== 'retouch') setTool('retouch'); // coming from Spot fix
    syncUI();
  });
  $('#rtPick').addEventListener('click', () => { state.retouch.picking = !state.retouch.picking; syncUI(); });
  $('#rtSize').addEventListener('input', (e) => { state.retouch.size[state.retouch.mode] = +e.target.value; updateOutput(e.target); saveToolPrefs(); });
  $('#rtStrength').addEventListener('input', (e) => { state.retouch.strength[state.retouch.mode] = +e.target.value; updateOutput(e.target); saveToolPrefs(); });
  // stretch tool
  for (const b of $$('[data-sdir]')) b.addEventListener('click', () => {
    if (state.stretch.dir === b.dataset.sdir) return;
    stretchCommit();
    state.stretch.dir = b.dataset.sdir;
    syncUI();
    requestRender();
  });
  $('#stretchAmt').addEventListener('input', (e) => { stretchDragMove(+e.target.value); updateOutput(e.target); });
  $('#stretchAmt').addEventListener('change', () => {
    if (!stretchDragEnd() && state.stretch.raf) { cancelAnimationFrame(state.stretch.raf); stretchApply(); }
    pushHistory();
    syncUI();
  });
  $('#stretchSmooth').addEventListener('change', (e) => {
    state.stretch.smooth = e.target.checked;
    saveToolPrefs();
    if (state.stretch.base && state.stretch.amount) { stretchApply(); pushHistory(); } // redo the current stretch the new way
    syncUI();
    requestRender();
  });
  $('#stretchReset').addEventListener('click', () => {
    if (state.stretch.raf) cancelAnimationFrame(state.stretch.raf);
    state.stretch.amount = 0;
    if (state.stretch.base) stretchApply();
    pushHistory();
    syncUI();
  });
  // smart brush
  $('#smartBtn').addEventListener('click', () => { state.brush.smart = !state.brush.smart; syncUI(); });
  $('#smartTol').addEventListener('input', (e) => { state.brush.tolerance = +e.target.value; updateOutput(e.target); });
  // click to select
  for (const b of $$('button[data-pick]')) b.addEventListener('click', () => setPick(b.dataset.pick));
  for (const b of $$('[data-selmode]')) b.addEventListener('click', () => { state.selMode = b.dataset.selmode; syncUI(); });
  $('#selRemove').addEventListener('click', () => applySelection(false));
  $('#selKeep').addEventListener('click', () => applySelection(true));
  $('#selClear').addEventListener('click', clearSelection);
  $('#selFill').addEventListener('click', () => { if (state.sel?.mask) eraseAndFill(state.sel.mask); });
}

// ---- "Revert all": take back everything the current tool did since you picked it.
// What each tool changes: the cutout (mask), the photo's pixels and size, or the position.
const TOOL_PARTS = {
  move: ['t'], erase: ['mask'], restore: ['mask'],
  heal: ['photo', 'mask'], warp: ['photo', 'mask'], retouch: ['photo', 'mask'], stretch: ['photo', 'mask', 'size'], text: ['texts'],
};
const TOOL_DONE = { move: 'moving', erase: 'erasing', restore: 'restoring', heal: 'corrections',
  warp: 'reshaping', retouch: 'retouching', stretch: 'stretching', text: 'text changes' };
// Called by syncUI: a new tool or a new photo starts a new session.
function trackToolSession() {
  const t = state.toolStart;
  if (!state.doc) { state.toolStart = null; return; }
  if (!t || t.tool !== state.tool || t.doc !== state.doc) state.toolStart = { tool: state.tool, doc: state.doc, snap: snapshot() };
}
function toolRevertTarget() {
  const t = state.toolStart, parts = TOOL_PARTS[state.tool];
  if (!t || !parts || t.doc !== state.doc) return null;
  const cur = snapshot(), from = t.snap, next = { ...cur, s: clone(cur.s) };
  let changed = false;
  if (parts.includes('t') && JSON.stringify(cur.s.t) !== JSON.stringify(from.s.t)) { next.s.t = clone(from.s.t); changed = true; }
  if (parts.includes('texts') && JSON.stringify(cur.s.texts || []) !== JSON.stringify(from.s.texts || [])) { next.s.texts = clone(from.s.texts || []); changed = true; }
  if (parts.includes('mask') && cur.mask !== from.mask) { next.mask = from.mask; next.aiMask = from.aiMask; changed = true; }
  if (parts.includes('mask') && from.subj && cur.subj !== from.subj) { next.subj = from.subj; changed = true; }
  if (parts.includes('photo') && cur.photo !== from.photo) { next.photo = from.photo; changed = true; }
  if (parts.includes('size') && (cur.W !== from.W || cur.H !== from.H)) {
    Object.assign(next, { W: from.W, H: from.H, photo: from.photo, mask: from.mask, aiMask: from.aiMask });
    changed = true;
  }
  return changed ? next : null;
}
function revertTool() {
  if (state.tool === 'stretch') stretchCommit(); // a stretch still being slid counts too
  const next = toolRevertTarget();
  if (!next) return;
  state.sel = null;
  restoreSnapshot(next);
  pushHistory();
  // the reverted state is now this tool's starting point again
  state.toolStart = { tool: state.tool, doc: state.doc, snap: snapshot() };
  syncUI();
  toast(`Took back all your ${TOOL_DONE[state.tool]} since you picked this tool. Undo brings it back.`);
}

// Back to the neutral view: hides the picked tool's slider, options bar and brush circle.
function putToolAway() {
  if (state.tool === 'view') return;
  state.tool = 'view';
  state.addBack = false;
  state.sel = null;
  state.retouch.picking = false;
  $('#brushCursor').hidden = true;
}

function setTool(tool) {
  // Erase / Restore start on the subject outline while the background is still there, else on the cutout
  if ((tool === 'erase' || tool === 'restore') && tool !== state.tool && state.doc) {
    state.outline = hasCutout(state.doc) ? 'cutout' : 'subject';
  }
  if (tool !== state.tool) state.addBack = false; // each time Erase is picked it starts by erasing
  state.tool = tool;
  if (tool !== 'text' && state.panel === 'text') state.panel = null; // picking another tool closes the Text panel
  if (state.brush.sizes[tool] != null) state.brush.size = state.brush.sizes[tool]; // each brush tool has its own size
  if (!isBrushTool()) $('#brushCursor').hidden = true;
  syncUI();
  requestRender();
}

// Erase, Correct and Restore each work two ways: paint with a brush, or click on a thing to select it.
function setPick(pick) {
  state.pick = pick;
  setTool(PICK_TOOLS.includes(state.tool) ? state.tool : 'erase');
}

// What the selection does in the tool you are using.
function applySelectionForTool() {
  if (!state.sel?.mask) return;
  if (state.tool === 'erase') applySelection(!!state.addBack);
  else if (state.tool === 'restore') restoreSelection();
  else if (state.tool === 'heal') eraseAndFill(state.sel.mask);
}

// useOutline: "Remove background" cuts along the subject outline you painted (Erase / Restore set
// to Subject), instead of asking the AI again. "Run the tool again" always asks the AI.
async function rerunAI(useOutline = false) {
  const doc = state.doc;
  if (!doc) return;
  const own = useOutline && doc.subj && doc.subj.length === doc.W * doc.H; // cut along the gold outline you saw
  try {
    state.waitingForAI = true;
    showBusy('Removing background…');
    const data = { data: doc.origData, width: doc.W, height: doc.H }; // read only, no copy
    const found = own ? doc.subj.slice() : await ai.run(data);
    const px = doc.origData; // parts that were see-through in the file stay see-through
    let kept = 0;
    for (let i = 0; i < found.length; i++) {
      if (px[i * 4 + 3] < found[i]) found[i] = px[i * 4 + 3];
      if (found[i] >= 128) kept++;
    }
    // Nothing kept would leave an empty, see-through screen: keep the photo as it is and say why.
    if (kept < found.length * 0.002) {
      return toast(own ? 'The gold outline is empty, so nothing was cut. Use Add back to paint the person, then try again.'
        : 'The AI did not find a person here, so nothing was cut.', true);
    }
    doc.aiMask = found;
    doc.mask = doc.aiMask;
    state.outline = 'cutout'; // the background is gone: Erase / Restore now change what is cut out
    requestSubject(null, true);
    pushHistory();
    syncUI();
    sculptRefresh(); // the cutout changed: face and body sliders start again from here
    toast('Background removed. Paint away anything left over, or pick a new background below.');
  } catch (err) {
    toast(err.message, true);
  } finally {
    state.waitingForAI = false;
    hideBusy();
  }
}

const PANEL_TITLES = { bg: 'Background', adjust: 'Adjust', relight: 'Relight',color: 'Change one color', face: 'Face', body: 'Body', shape: 'Shape', text: 'Text' };

// Brush size on screen for the tool in use, and a way to change it ([ ] keys, Alt+wheel).
const curBrushSize = () => (state.tool === 'warp' ? state.warp.size[state.warp.mode]
  : state.tool === 'retouch' ? state.retouch.size[state.retouch.mode] : state.brush.size);
function setBrushSize(v) {
  if (state.tool === 'retouch') {
    state.retouch.size[state.retouch.mode] = clamp(Math.round(v), 4, 400);
    $('#rtSize').value = state.retouch.size[state.retouch.mode];
    updateOutput($('#rtSize'));
  } else if (state.tool === 'warp') {
    state.warp.size[state.warp.mode] = clamp(Math.round(v), 4, 400);
    $('#warpSize').value = state.warp.size[state.warp.mode];
    updateOutput($('#warpSize'));
  } else {
    state.brush.size = clamp(Math.round(v), 4, 200);
    $('#brushSize').value = state.brush.size;
    updateOutput($('#brushSize'));
  }
  saveToolPrefs();
}

// ---------------------------------------------------------------- click to select (SlimSAM, in sam-worker.js)
const PICK_TOOLS = ['erase', 'restore', 'heal'];
const isSelecting = () => PICK_TOOLS.includes(state.tool) && state.pick === 'select';
const isMaskBrush = () => (state.tool === 'erase' || state.tool === 'restore') && state.pick === 'brush';
const isBrushTool = () => PICK_TOOLS.includes(state.tool) && state.pick === 'brush';

// A short name for each version of the photo, so the Select AI knows when to look again.
const photoKeys = new WeakMap();
let photoKeyCount = 0;
function photoKey(data) {
  if (!photoKeys.has(data)) photoKeys.set(data, `photo-${++photoKeyCount}`);
  return photoKeys.get(data);
}

const sam = {
  worker: null,
  pending: new Map(),
  nextId: 1,
  files: {},
  encodedPhoto: null,
  start() {
    if (this.worker) return;
    this.worker = new Worker('sam-worker.js', { type: 'module' });
    this.worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'progress') {
        if (m.status !== 'progress' || !m.file || !m.total) return;
        this.files[m.file] = { loaded: m.loaded, total: m.total };
        let loaded = 0, total = 0;
        for (const f of Object.values(this.files)) { loaded += f.loaded; total += f.total; }
        const mb = (n) => (n / 1048576).toFixed(0);
        if (!$('#busy').hidden) showBusy(`Downloading Click to select · ${mb(loaded)}/${mb(total)} MB`, total ? loaded / total : 0, true);
        return;
      }
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      if (m.type === 'error') p.reject(new Error(m.message));
      else p.resolve(m);
    };
    this.worker.onerror = (e) => {
      const err = new Error('The selection tool could not start: ' + (e.message || 'check your internet connection.'));
      for (const p of this.pending.values()) p.reject(err);
      this.pending.clear();
      this.worker = null;
    };
  },
  call(msg, transfer = []) {
    this.start();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...msg, id }, transfer);
    });
  },
  async ensureEncoded(doc) {
    if (this.encodedPhoto === doc.origData) return;
    const photo = doc.origData;
    const buffer = doc.origData.buffer.slice(0);
    await this.call({ type: 'encode', docId: photoKey(photo), width: doc.W, height: doc.H, buffer }, [buffer]);
    this.encodedPhoto = photo;
  },
};

let selBusy = false;
let selQueued = false;

async function addSelectPoint(ip, add) {
  const doc = state.doc;
  if (!doc || ip.x < 0 || ip.y < 0 || ip.x >= doc.W || ip.y >= doc.H) return;
  if (!state.sel) state.sel = { points: [], mask: null, overlay: null };
  state.sel.points.push({ x: ip.x / doc.W, y: ip.y / doc.H, add });
  state.sel.redo = []; // a new click replaces anything you could redo
  selectionChanged();
}

// The clicks changed: work out the selection again.
function selectionChanged() {
  const sel = state.sel;
  if (sel && !sel.points.some((p) => p.add)) { sel.mask = null; sel.overlay = null; }
  syncUI();
  requestRender();
  if (sel && sel.points.length) runSegment();
}

async function runSegment() {
  if (selBusy) { selQueued = true; return; }
  const doc = state.doc;
  selBusy = true;
  try {
    if (sam.encodedPhoto !== doc.origData) {
      showBusy('Loading Click to select…');
      await sam.ensureEncoded(doc);
      hideBusy();
    }
    do {
      selQueued = false;
      const sel = state.sel;
      if (!sel || !sel.points.length || state.doc !== doc) break;
      if (!sel.points.some((p) => p.add)) { sel.mask = null; sel.overlay = null; break; }
      const mask = await segmentEachClick(doc, sel.points);
      if (state.sel !== sel || state.doc !== doc) break;
      sel.mask = mask;
      sel.overlay = makeSelectionOverlay(doc, sel.mask);
    } while (selQueued);
  } catch (err) {
    console.error(err);
    hideBusy();
    toast(err.message || 'Selection failed.', true);
  } finally {
    selBusy = false;
    syncUI();
    requestRender();
  }
}

// Every left-click selects its own thing, and the selection is all of them together.
// (Asking the AI about all clicks at once makes it look for one thing that holds every dot,
// which picks the whole background instead of the thin strip you clicked.)
// Right-clicks (take away) are passed along with every left-click.
async function segmentEachClick(doc, points) {
  const N = doc.W * doc.H;
  const out = new Uint8Array(N);
  const subs = points.filter((p) => !p.add);
  for (const p of points) {
    if (!p.add) continue;
    const res = await sam.call({ type: 'segment', points: [p, ...subs] });
    const masks = res.masks.map((b) => new Uint8Array(b));
    const at = Math.min(doc.H - 1, Math.round(p.y * doc.H)) * doc.W + Math.min(doc.W - 1, Math.round(p.x * doc.W));
    // Only guesses that cover the spot you clicked, best score first.
    let options = masks.map((m, k) => ({ m, score: res.scores[k], area: countOn(m) }))
      .filter((o) => o.m[at] && o.area > 0)
      .sort((a, b) => b.score - a.score);
    if (!options.length) {
      // Too small for the AI to see (like a thin strip of background along hair):
      // select the nearby pixels that look like the spot you clicked.
      colorFill(doc, at, out);
      continue;
    }
    // If the best guess is mostly already selected, this click is asking for something smaller:
    // take the guess that adds the most new pixels, or the smallest one.
    let pick = options[0];
    if (newShare(pick, out) < 0.3) {
      const fresh = options.filter((o) => newShare(o, out) >= 0.3);
      pick = fresh.length ? fresh[0] : options.reduce((a, b) => (b.area < a.area ? b : a));
    }
    for (let i = 0; i < N; i++) if (pick.m[i]) out[i] = 255;
  }
  return countOn(out) ? out : null;
}

// Magic wand: from the clicked pixel, spread to touching pixels of a similar color,
// staying close to the click so it does not run off into the rest of the photo.
function colorFill(doc, start, out) {
  const { W, H } = doc, src = doc.origData;
  const sx = start % W, sy = (start / W) | 0;
  const c = sampleColor(doc, sx, sy, 1);
  const thr = 38;
  const reach = Math.max(20, Math.round(Math.max(W, H) * 0.06));
  const seen = new Uint8Array(W * H);
  const stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const i = stack.pop();
    const x = i % W, y = (i / W) | 0;
    const p = i * 4;
    const d = Math.sqrt((src[p] - c[0]) ** 2 + (src[p + 1] - c[1]) ** 2 + (src[p + 2] - c[2]) ** 2);
    if (d > thr && i !== start) continue;
    out[i] = 255;
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (Math.abs(nx - sx) > reach || Math.abs(ny - sy) > reach) continue;
      const j = ny * W + nx;
      if (!seen[j]) { seen[j] = 1; stack.push(j); }
    }
  }
}

function countOn(m) {
  let n = 0;
  for (let i = 0; i < m.length; i++) if (m[i]) n++;
  return n;
}

// How much of this guess is not selected yet (0 to 1).
function newShare(o, selected) {
  let n = 0;
  for (let i = 0; i < o.m.length; i++) if (o.m[i] && !selected[i]) n++;
  return n / o.area;
}

// Gold see-through layer showing what is selected.
function makeSelectionOverlay(doc, mask) {
  const c = makeCanvas(doc.W, doc.H);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(doc.W, doc.H);
  const d = img.data, W = doc.W, H = doc.H;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const x = i % W, y = (i / W) | 0;
    const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1 ||
      !mask[i - 1] || !mask[i + 1] || !mask[i - W] || !mask[i + W];
    const p = i * 4;
    if (edge) { d[p] = 255; d[p + 1] = 255; d[p + 2] = 255; d[p + 3] = 255; }
    else { d[p] = 217; d[p + 1] = 178; d[p + 2] = 106; d[p + 3] = 120; }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function drawSelection(ctx, doc, s, ow, oh) {
  const sel = state.sel;
  ctx.save();
  applySubjectTransform(ctx, doc, s, ow, oh);
  if (sel.overlay) ctx.drawImage(sel.overlay, -doc.W / 2, -doc.H / 2);
  const fs = fitScale(doc, ow, oh, s);
  const rect = view.getBoundingClientRect();
  const screenPx = rect.width ? view.width / rect.width : 1; // keep dots the same size on screen
  const r = (7 * screenPx) / fs;
  for (const p of sel.points) {
    const x = p.x * doc.W - doc.W / 2, y = p.y * doc.H - doc.H / 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = p.add ? '#22c55e' : '#ef4444';
    ctx.fill();
    ctx.lineWidth = r * 0.3;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - r * 0.5, y - r * 0.12, r, r * 0.24);
    if (p.add) ctx.fillRect(x - r * 0.12, y - r * 0.5, r * 0.24, r);
  }
  ctx.restore();
}

function clearSelection() {
  state.sel = null;
  syncUI();
  requestRender();
}

// keep = true: bring the selected thing back. keep = false: remove it.
function applySelection(keep) {
  const doc = state.doc, sel = state.sel;
  if (!doc || !sel || !sel.mask) return;
  if (outlineMode()) {
    // Subject: the selected thing joins or leaves the subject outline; nothing is cut out
    if (!subjectCanvas(doc)) return toast('Still finding the person. Try again in a moment.');
    const o = doc.subj.slice();
    for (let i = 0; i < o.length; i++) if (sel.mask[i]) o[i] = keep ? 255 : 0;
    doc.subj = o; doc.subjEdited = true;
    state.sel = null;
    pushHistory();
    syncUI();
    requestRender();
    return toast(keep ? 'Added to the subject.' : 'Taken out of the subject.');
  }
  const m = doc.mask.slice();
  for (let i = 0; i < m.length; i++) {
    if (sel.mask[i]) m[i] = keep ? 255 : 0;
  }
  doc.mask = m;
  state.sel = null;
  requestSubject(null, true);
  pushHistory();
  syncUI();
  toast(keep ? 'Kept the selected part.' : 'Removed the selected part.');
}

// Restore with Select: the selected part goes back to the snapshot (or the opened photo).
function restoreSelection() {
  const doc = state.doc, sel = state.sel;
  if (!doc || !sel || !sel.mask) return;
  const src = restoreSource(doc);
  if (!src) return applySelection(true); // the photo changed size (Stretch): only the cutout comes back
  const m = doc.mask.slice(), ph = doc.origData.slice(), sm = src.mask, sp = src.photo;
  for (let i = 0; i < m.length; i++) {
    if (!sel.mask[i]) continue;
    m[i] = sm[i];
    for (let k = 0, p = i * 4; k < 4; k++) ph[p + k] = sp[p + k];
  }
  doc.mask = m; doc.origData = ph;
  state.sel = null;
  requestSubject(null, true);
  pushHistory();
  syncUI();
  requestRender();
  toast(state.snapOn && doc.snap ? 'The selected part is back to the snapshot.' : 'The selected part is back to the opened photo.');
}

// ---------------------------------------------------------------- Correct, erase & fill (MI-GAN, in inpaint-worker.js)
const fillAI = {
  worker: null,
  pending: new Map(),
  nextId: 1,
  // Close the fill AI to give its memory back. Next use reopens it.
  stop() {
    if (!this.worker || this.pending.size) return;
    this.worker.terminate();
    this.worker = null;
  },
  // Out of memory? Close the worker (its memory can only be freed that way), free the
  // other AI too, and try once more in a fresh one.
  async call(msg, transfer = []) {
    const copy = transfer.length ? { ...msg } : msg;
    const keep = transfer.map((b) => b.slice(0)); // the first try takes the buffers
    try {
      return await this.callOnce(msg, transfer);
    } catch (err) {
      if (!/memory|backend/i.test(err.message || '')) throw err;
      console.warn('Fill AI ran out of memory; retrying in a fresh worker.', err);
      this.stop();
      ai.stop();
      mp.stop();
      await new Promise((r) => setTimeout(r, 300)); // let the freed memory go back first
      for (const [k, v] of Object.entries(copy)) { const i = transfer.indexOf(v); if (i >= 0) copy[k] = keep[i]; }
      return this.callOnce(copy, keep);
    }
  },
  callOnce(msg, transfer = []) {
    if (!this.worker) {
      this.worker = new Worker('inpaint-worker.js', { type: 'module' });
      this.worker.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'progress') {
          const mb = (n) => (n / 1048576).toFixed(0);
          if (!$('#busy').hidden && m.total) showBusy(`Downloading Spot fix · ${mb(m.loaded)}/${mb(m.total)} MB`, m.loaded / m.total, true);
          return;
        }
        const p = this.pending.get(m.id);
        if (!p) return;
        this.pending.delete(m.id);
        if (m.type === 'error') p.reject(new Error(m.message));
        else p.resolve(m);
      };
      this.worker.onerror = (e) => {
        const err = new Error('The fill tool could not start: ' + (e.message || 'check your internet connection.'));
        for (const p of this.pending.values()) p.reject(err);
        this.pending.clear();
        this.worker = null;
      };
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...msg, id }, transfer);
    });
  },
};

let filling = false;

// hole: one value per pixel, anything above 0 gets removed and filled in.
async function eraseAndFill(hole) {
  const doc = state.doc;
  if (!doc || filling) return;
  const { W, H } = doc;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) {
      if (!hole[o + x]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return;

  // Work on a crop around the object (faster, and the AI sees the nearby details better).
  const grow = Math.max(3, Math.round(Math.max(W, H) * 0.006)); // objects have soft edges and shadows
  const margin = Math.round(Math.max(x1 - x0 + 1, y1 - y0 + 1) * 0.6 + grow * 4 + 24);
  const cx0 = Math.max(0, x0 - margin), cy0 = Math.max(0, y0 - margin);
  const cx1 = Math.min(W, x1 + 1 + margin), cy1 = Math.min(H, y1 + 1 + margin);
  const cw = cx1 - cx0, ch = cy1 - cy0;

  // Grow the hole a little, with a soft edge for blending.
  const soft = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) soft[y * cw + x] = hole[(y + cy0) * W + x + cx0] ? 255 : 0;
  }
  blurFloat(soft, cw, ch, Math.max(1, Math.round(grow / 2)));
  const holeBin = new Uint8Array(cw * ch);
  const alpha = new Float32Array(cw * ch);
  for (let i = 0; i < soft.length; i++) {
    holeBin[i] = soft[i] > 4 ? 255 : 0;
    alpha[i] = holeBin[i] ? Math.min(1, soft[i] / 80) : 0;
  }
  const rgba = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    rgba.set(doc.origData.subarray(((y + cy0) * W + cx0) * 4, ((y + cy0) * W + cx1) * 4), y * cw * 4);
  }

  filling = true;
  showBusy('Filling in…');
  try {
    const res = await fillAI.call({ type: 'inpaint', width: cw, height: ch, rgba: rgba.buffer, hole: holeBin.buffer }, [rgba.buffer, holeBin.buffer]);
    if (state.doc !== doc) return;
    const out = new Uint8ClampedArray(res.result);
    const data = doc.origData.slice(); // keep the old pixels for undo
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const i = y * cw + x, a = alpha[i];
        if (!a) continue;
        const p = ((y + cy0) * W + x + cx0) * 4, q = i * 4;
        data[p] = out[q] * a + data[p] * (1 - a);
        data[p + 1] = out[q + 1] * a + data[p + 1] * (1 - a);
        data[p + 2] = out[q + 2] * a + data[p + 2] * (1 - a);
      }
    }
    setPhoto(doc, data);
    state.sel = null;
    requestSubject(null, true);
    pushHistory();
    syncUI();
    toast('Done. Press Undo if you don\'t like the result.');
  } catch (err) {
    console.error(err);
    toast(err.message || 'Spot fix failed.', true);
  } finally {
    filling = false;
    hideBusy();
  }
}

// The Correct brush: paint over an object, let go, and it disappears.
let healCanvas = null;
function healStart(ip, radius) {
  const doc = state.doc;
  healCanvas = makeCanvas(doc.W, doc.H);
  const c = healCanvas.getContext('2d');
  c.fillStyle = c.strokeStyle = '#ff3b30';
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = radius * 2;
  c.beginPath();
  c.arc(ip.x, ip.y, radius, 0, Math.PI * 2);
  c.fill();
  gesture = { type: 'heal', last: ip, radius };
  requestRender();
}
function healMove(ip) {
  const c = healCanvas.getContext('2d');
  c.beginPath();
  c.moveTo(gesture.last.x, gesture.last.y);
  c.lineTo(ip.x, ip.y);
  c.stroke();
  gesture.last = ip;
  requestRender();
}
function healEnd() {
  const doc = state.doc;
  const d = healCanvas.getContext('2d').getImageData(0, 0, doc.W, doc.H).data;
  const hole = new Uint8Array(doc.W * doc.H);
  for (let i = 0; i < hole.length; i++) hole[i] = d[i * 4 + 3] > 0 ? 255 : 0;
  eraseAndFill(hole).finally(() => { healCanvas = null; requestRender(); });
}

// ---------------------------------------------------------------- retouch (skin brush)
// Like Reshape: at the start of a stroke we keep the photo as it was (base). Each mode has an
// "effect" version of the photo, worked out in tiles only where you paint (so it stays fast).
// The stroke paints an amount map (0..1); each pixel becomes base + (effect − base) × amount.
const RT_TILE = 128;
const sstep = (a, b, v) => { const t = cl01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

// Box blur along rows / columns, any number of channels. Edges repeat the last pixel.
function rtBoxH(s, d, w, h, ch, r) {
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let c = 0; c < ch; c++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += s[(row + clamp(k, 0, w - 1)) * ch + c];
      for (let x = 0; x < w; x++) {
        d[(row + x) * ch + c] = sum / n;
        sum += s[(row + Math.min(w - 1, x + r + 1)) * ch + c] - s[(row + Math.max(0, x - r)) * ch + c];
      }
    }
  }
}
function rtBoxV(s, d, w, h, ch, r) {
  const n = 2 * r + 1;
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < ch; c++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += s[(clamp(k, 0, h - 1) * w + x) * ch + c];
      for (let y = 0; y < h; y++) {
        d[(y * w + x) * ch + c] = sum / n;
        sum += s[(Math.min(h - 1, y + r + 1) * w + x) * ch + c] - s[(Math.max(0, y - r) * w + x) * ch + c];
      }
    }
  }
}
// Two box blurs in a row: close to a soft Gaussian blur.
function rtBlur(a, w, h, ch, r) {
  let x = a;
  for (let pass = 0; pass < 2; pass++) {
    const t = new Float32Array(a.length), u = new Float32Array(a.length);
    rtBoxH(x, t, w, h, ch, r);
    rtBoxV(t, u, w, h, ch, r);
    x = u;
  }
  return x;
}

// Work out the effect for a block of tiles of the photo and store it in g.eff.
function rtTiles(g, tx0, ty0, tx1, ty1) {
  const doc = state.doc, W = doc.W, H = doc.H, base = g.base, P = g.pad;
  const x0 = tx0 * RT_TILE, y0 = ty0 * RT_TILE;
  const x1 = Math.min(W, (tx1 + 1) * RT_TILE), y1 = Math.min(H, (ty1 + 1) * RT_TILE);
  const px0 = Math.max(0, x0 - P), py0 = Math.max(0, y0 - P);
  const w = Math.min(W, x1 + P) - px0, h = Math.min(H, y1 + P) - py0, n = w * h;
  const rgb = new Float32Array(n * 3), L = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = ((py0 + y) * W + px0 + x) * 4, i = y * w + x;
      rgb[i * 3] = base[j]; rgb[i * 3 + 1] = base[j + 1]; rgb[i * 3 + 2] = base[j + 2];
      L[i] = luma(base[j], base[j + 1], base[j + 2]);
    }
  }
  const out = new Float32Array(n * 3);
  const mode = g.mode;

  if (mode === 'smooth') {
    // blur the skin, add back a little fine grain so it doesn't look plastic,
    // and leave strong edges (eyes, lips, hair) alone
    const low = rtBlur(rgb, w, h, 3, g.rs), fine = rtBlur(rgb, w, h, 3, 1);
    for (let i = 0; i < n; i++) {
      const lowL = luma(low[i * 3], low[i * 3 + 1], low[i * 3 + 2]);
      const keep = sstep(14, 36, Math.abs(L[i] - lowL));
      for (let c = 0; c < 3; c++) {
        const k = i * 3 + c, v = low[k] + (rgb[k] - fine[k]) * 0.35;
        out[k] = v + (rgb[k] - v) * keep;
      }
    }
  } else if (mode === 'blemish' || mode === 'matte') {
    // the "clean skin" color nearby: an average that skips spots (blemish) or shine (matte)
    const low = rtBlur(rgb, w, h, 3, g.R);
    const wt = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const r = rgb[i * 3], gg = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
      const lr = low[i * 3], lg = low[i * 3 + 1], lb = low[i * 3 + 2], lL = luma(lr, lg, lb);
      let odd;
      if (mode === 'blemish') {
        const red = r - (gg + b) / 2, lred = lr - (lg + lb) / 2;
        odd = L[i] < lL - 5 || red > lred + 6 || L[i] > lL + 14;
      } else odd = L[i] > lL + 3;
      const q = odd ? 0.03 : 1;
      wt[i * 4] = r * q; wt[i * 4 + 1] = gg * q; wt[i * 4 + 2] = b * q; wt[i * 4 + 3] = q;
    }
    const ref = rtBlur(wt, w, h, 4, g.R), fine = rtBlur(rgb, w, h, 3, 1);
    for (let i = 0; i < n; i++) {
      const q = Math.max(1e-3, ref[i * 4 + 3]);
      const rr = ref[i * 4] / q, rg = ref[i * 4 + 1] / q, rb = ref[i * 4 + 2] / q, rL = luma(rr, rg, rb);
      let m;
      if (mode === 'blemish') {
        const r = rgb[i * 3], gg = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
        const d = Math.max(0, rL - L[i]) + 0.7 * Math.max(0, r - (gg + b) / 2 - (rr - (rg + rb) / 2)) + 0.5 * Math.max(0, L[i] - rL);
        m = 0.3 + 0.7 * sstep(3, 16, d);
      } else m = sstep(2, 22, L[i] - rL);
      const grain = mode === 'blemish' ? 0.5 : 0.6;
      const t = [rr, rg, rb];
      for (let c = 0; c < 3; c++) {
        const k = i * 3 + c, v = t[c] + (rgb[k] - fine[k]) * grain;
        out[k] = rgb[k] + (v - rgb[k]) * m;
      }
    }
  } else if (mode === 'redness') {
    // take away the extra red (red nose, cheeks, razor burn) but keep how light or dark it is
    for (let i = 0; i < n; i++) {
      const k = i * 3, r = rgb[k], gg = rgb[k + 1], b = rgb[k + 2];
      const extra = Math.max(0, r - (gg + b) / 2 - 18); // normal skin is a bit red already
      let nr = r - extra * 0.55, ng = gg + extra * 0.08, nb = b + extra * 0.04;
      const d = L[i] - luma(nr, ng, nb);
      out[k] = nr + d; out[k + 1] = ng + d; out[k + 2] = nb + d;
    }
  } else if (mode === 'eyes') {
    // clearer eyes: crisper detail, a bit brighter and a bit more color
    const soft = rtBlur(rgb, w, h, 3, 2);
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      let mL = 0;
      for (let c = 0; c < 3; c++) {
        const t = cl01((rgb[k + c] + (rgb[k + c] - soft[k + c]) * 1.3) / 255);
        out[k + c] = 255 * (1 - Math.pow(1 - t, 1.3));
        mL += out[k + c] / 3;
      }
      for (let c = 0; c < 3; c++) out[k + c] = mL + (out[k + c] - mL) * 1.15;
    }
  } else if (mode === 'hair') {
    // hair-colored strands that run the same way as the hair you picked
    const hp = g.hair;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, k = i * 3;
        const tex = 0.62 + 0.75 * hairNoise(px0 + x, py0 + y, hp);
        for (let c = 0; c < 3; c++) out[k + c] = hp.rgb[c] * tex * 0.9 + rgb[k + c] * 0.1;
      }
    }
  } else if (mode === 'clone') {
    // a straight copy of the photo from the spot you picked
    const [ox, oy] = g.off;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = clamp(Math.round(px0 + x + ox), 0, W - 1), sy = clamp(Math.round(py0 + y + oy), 0, H - 1);
        const j = (sy * W + sx) * 4, k = (y * w + x) * 3;
        out[k] = base[j]; out[k + 1] = base[j + 1]; out[k + 2] = base[j + 2];
      }
    }
  } else {
    // one pixel at a time: curves that lift or deepen the tones but keep the texture
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) {
        const k = i * 3 + c, t = rgb[k] / 255;
        out[k] = 255 * (mode === 'darken' ? Math.pow(t, 1.5) : 1 - Math.pow(1 - t, mode === 'circles' ? 1.7 : 1.5));
      }
      if (mode === 'circles') { // dark circles are a bit blue/purple: warm them toward skin
        const k = i * 3;
        out[k + 2] -= 0.3 * Math.max(0, out[k + 2] - out[k + 1]);
        out[k] += 0.04 * (255 - out[k]);
      }
    }
  }

  const eff = g.eff;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y - py0) * w + (x - px0), j = (y * W + x) * 4;
      eff[j] = out[i * 3]; eff[j + 1] = out[i * 3 + 1]; eff[j + 2] = out[i * 3 + 2]; eff[j + 3] = base[j + 3];
    }
  }
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) g.done[ty * g.tw + tx] = 1;
}

function rtStart(ip, radius) {
  const doc = state.doc, W = doc.W, H = doc.H, mode = state.retouch.mode;
  const rs = clamp(Math.round(Math.sqrt(W * H) / 250), 2, 10);
  const R = mode === 'matte' ? clamp(Math.round(radius * 1.5), 6, 48) : clamp(Math.round(radius * 1.2), 4, 40);
  const pad = mode === 'smooth' ? 2 * rs + 4 : mode === 'blemish' || mode === 'matte' ? 4 * R + 4 : mode === 'eyes' ? 8 : 0;
  const tw = Math.ceil(W / RT_TILE);
  const rt = state.retouch;
  let off = null;
  if (mode === 'clone') {
    // the first stroke after picking sets the distance; later strokes keep it (so they line up)
    rt.off ||= [rt.src.x - ip.x, rt.src.y - ip.y];
    off = rt.off;
  }
  const g = {
    type: 'retouch', mode, radius, last: ip, rs, R, pad, tw, off, hair: mode === 'hair' ? rt.hair : null,
    strength: state.retouch.strength[mode] / 100,
    base: doc.origData,
    amt: new Float32Array(W * H),
    eff: new Uint8ClampedArray(W * H * 4),
    done: new Uint8Array(tw * Math.ceil(H / RT_TILE)),
  };
  doc.origData = doc.origData.slice(); // the old photo stays in the undo history
  photoCopied(doc, g.base);
  g.img = new ImageData(doc.origData, W, H);
  gesture = g;
  rtDab(g, ip.x, ip.y);
}

// Hair fill and Clone need a spot picked first (Alt-click, or the Pick button then a click).
const RT_NEEDS_PICK = new Set(['hair', 'clone']);
const rtHasPick = (mode) => (mode === 'hair' ? !!state.retouch.hair : !!state.retouch.src);

function rtPick(ip) {
  const doc = state.doc, rt = state.retouch, W = doc.W, H = doc.H;
  rt.picking = false;
  if (rt.mode === 'clone') {
    rt.src = { x: ip.x, y: ip.y };
    rt.off = null; // the next stroke decides the distance
    toast('Spot picked. Now paint where you want it copied.');
  } else {
    // hair color: average of a small patch; strand direction: the way the hair lines run there
    const rad = Math.max(2, Math.round(Math.min(W, H) / 300));
    const rgb = sampleColor(doc, ip.x, ip.y, rad);
    const d = doc.origData, R = Math.max(6, rad * 4);
    let jxx = 0, jyy = 0, jxy = 0;
    for (let y = Math.max(1, Math.round(ip.y - R)); y <= Math.min(H - 2, Math.round(ip.y + R)); y++) {
      for (let x = Math.max(1, Math.round(ip.x - R)); x <= Math.min(W - 2, Math.round(ip.x + R)); x++) {
        const L = (j) => luma(d[j], d[j + 1], d[j + 2]);
        const j = (y * W + x) * 4;
        const gx = L(j + 4) - L(j - 4), gy = L(j + W * 4) - L(j - W * 4);
        jxx += gx * gx; jyy += gy * gy; jxy += gx * gy;
      }
    }
    // strands run across the strongest change of brightness
    const ang = 0.5 * Math.atan2(2 * jxy, jxx - jyy) + Math.PI / 2;
    const across = Math.max(1.2, Math.min(W, H) / 600);
    rt.hair = { rgb, cos: Math.cos(ang), sin: Math.sin(ang), across, along: across * 14, seed: Math.random() * 1000 };
    toast('Hair picked. Now paint over thin spots.');
  }
  syncUI();
}

// Strand pattern 0..1: smooth noise stretched far along the hair's direction, thin across it.
function hairNoise(x, y, hp) {
  const u = (x * hp.cos + y * hp.sin) / hp.along, v = (-x * hp.sin + y * hp.cos) / hp.across;
  const n = 0.65 * valueNoise(u, v, hp.seed) + 0.35 * valueNoise(u * 2.1, v * 2.3, hp.seed + 17);
  return n * n * (3 - 2 * n); // more contrast: clear strands and gaps
}
function valueNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const hsh = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7 + seed) * 43758.5453; return s - Math.floor(s); };
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hsh(xi, yi), b = hsh(xi + 1, yi), c = hsh(xi, yi + 1), d = hsh(xi + 1, yi + 1);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function rtMove(ip) {
  const g = gesture;
  const dx = ip.x - g.last.x, dy = ip.y - g.last.y, dist = Math.hypot(dx, dy);
  if (dist < 0.5) return;
  const steps = Math.max(1, Math.ceil(dist / Math.max(1, g.radius * 0.25)));
  for (let i = 1; i <= steps; i++) rtDab(g, g.last.x + (dx * i) / steps, g.last.y + (dy * i) / steps);
  g.last = ip;
}

function rtDab(g, cx, cy) {
  const doc = state.doc, W = doc.W, H = doc.H, r = g.radius;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
  if (x1 < x0 || y1 < y0) return;
  // the tiles under the brush that aren't worked out yet: do them together (shared edges)
  let a = Infinity, b = Infinity, c = -1, d = -1;
  for (let ty = Math.floor(y0 / RT_TILE); ty <= Math.floor(y1 / RT_TILE); ty++) {
    for (let tx = Math.floor(x0 / RT_TILE); tx <= Math.floor(x1 / RT_TILE); tx++) {
      if (!g.done[ty * g.tw + tx]) { a = Math.min(a, tx); b = Math.min(b, ty); c = Math.max(c, tx); d = Math.max(d, ty); }
    }
  }
  if (c >= 0) rtTiles(g, a, b, c, d);
  const amt = g.amt, base = g.base, eff = g.eff, out = doc.origData;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const t = Math.hypot(x - cx, y - cy) / r;
      if (t >= 1) continue;
      const u = t < 0.5 ? 0 : (t - 0.5) / 0.5; // full in the middle, soft rim
      const a = (1 - u * u * (3 - 2 * u)) * g.strength;
      const i = y * W + x;
      if (a <= amt[i]) continue; // going over the same spot in one stroke doesn't pile up
      amt[i] = a;
      const j = i * 4;
      for (let k = 0; k < 3; k++) out[j + k] = base[j + k] + (eff[j + k] - base[j + k]) * a;
    }
  }
  doc.orig.getContext('2d').putImageData(g.img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  requestSubject([x0, y0, x1 + 1, y1 + 1], true);
}

function rtEnd(g) {
  const doc = state.doc;
  doc.origMean = meanColor(doc.origData);
  photoEdited(doc, doc.origData, changedRect(g.base, doc.origData, doc.W, doc.H));
  state.sel = null;
}

function rtCancel(g) {
  setPhoto(state.doc, g.base);
  requestSubject(null, true);
}

// ---------------------------------------------------------------- refine & reshape (push pixels around)
// During one stroke we keep the photo and cutout as they were at the start (base), plus a
// "where does each pixel come from" map (D). Every push updates D, then the touched area is
// redrawn from base. So the photo is only resampled once per stroke and does not get blurry.
// Brushes that work while you hold still (they keep working over time, not only when you drag).
const WARP_HOLD = new Set(['shrink', 'grow', 'twirl', 'smooth', 'restore']);
// Brushes that never use "Keep background still" (they only fix earlier reshaping).
const WARP_FIX = new Set(['smooth', 'restore']);

// Strokes in a row share one map (doc.liq), counted from the photo as it was before the first
// of them. That is what lets Restore and Smooth undo or even out earlier pushes. Any other edit
// (or undo) changes the photo, so the next stroke starts a new map from the photo as it is then.
function warpStart(ip, radius, alt = false) {
  const doc = state.doc, W = doc.W, H = doc.H;
  const mode = state.warp.mode;
  const keep = keepBg.on && !WARP_FIX.has(mode) ? keepFor(doc) : null; // only the person moves
  let liq = doc.liq;
  if (keep || !liq || liq.curPhoto !== doc.origData || liq.curMask !== doc.mask) {
    liq = { basePhoto: doc.origData, baseMask: doc.mask, D: new Float32Array(W * H * 2) };
  }
  const g = {
    type: 'warp', mode, radius, last: ip, held: ip, alt,
    strength: state.warp.strength[mode] / 200, // halved: full slider = half the old push
    startPhoto: doc.origData, startMask: doc.mask, // for Esc: back to how it was before this stroke
    basePhoto: liq.basePhoto, baseMask: liq.baseMask, D: liq.D, liq,
    keep, t: performance.now(),
  };
  if (g.keep) g.person = g.keep.person.slice();
  doc.liq = null; // set again when the stroke ends
  doc.origData = doc.origData.slice(); // the old photo and cutout stay in the undo history
  doc.mask = doc.mask.slice();
  photoCopied(doc, g.startPhoto);
  g.img = new ImageData(doc.origData, W, H);
  gesture = g;
  if (WARP_HOLD.has(mode)) {
    warpHoldDab(g, ip.x, ip.y, 1 / 60);
    const tick = (now) => {
      if (gesture !== g) return; // the stroke ended
      const dt = Math.min(0.05, (now - g.t) / 1000);
      g.t = now;
      warpHoldTo(g, g.held, dt);
      g.raf = requestAnimationFrame(tick);
    };
    g.raf = requestAnimationFrame(tick);
  }
}

// Hold brushes: work along the way from the last spot to the brush, so a fast drag leaves no gaps.
function warpHoldTo(g, ip, dt) {
  const dx = ip.x - g.last.x, dy = ip.y - g.last.y;
  const steps = Math.min(12, Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(1, g.radius * 0.25))));
  for (let i = 1; i <= steps; i++) {
    warpHoldDab(g, g.last.x + (dx * i) / steps, g.last.y + (dy * i) / steps, dt / steps);
  }
  g.last = ip;
}

// One step of a hold brush. `dt` is seconds: holding for a second at full strength does a lot.
function warpHoldDab(g, cx, cy, dt) {
  const k = g.strength * 2 * dt; // 0..1 per second at full strength
  const mode = g.mode;
  if (mode === 'shrink' || mode === 'grow') {
    // pixels slide toward the middle (shrink) or away from it (grow)
    const a = (mode === 'shrink' ? 1 : -1) * k * 1.2;
    warpField(g, cx, cy, (ox, oy, w) => [ox * a * w, oy * a * w]);
  } else if (mode === 'twirl') {
    const th = (g.alt ? -1 : 1) * k * 2.5; // radians per second at the middle
    warpField(g, cx, cy, (ox, oy, w) => {
      const c = Math.cos(th * w), s = Math.sin(th * w);
      return [ox * c + oy * s - ox, -ox * s + oy * c - oy];
    });
  } else if (mode === 'restore' || mode === 'smooth') {
    warpFix(g, cx, cy, Math.min(1, k * (mode === 'restore' ? 5 : 3)));
  }
}

// Move pixels by a field: `f(ox, oy, w)` gives where a pixel at offset (ox, oy) from the middle
// now takes its colour from, relative to itself; w = how strongly the brush touches it.
function warpField(g, cx, cy, f) {
  const doc = state.doc, W = doc.W, H = doc.H, D = g.D, r = g.radius;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
  if (x1 < x0 || y1 < y0) return;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const nd = new Float32Array(bw * bh * 2);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const o = ((y - y0) * bw + (x - x0)) * 2, i = (y * W + x) * 2;
      const w = warpFalloff('reshape', Math.hypot(x - cx, y - cy), r);
      if (w <= 0) { nd[o] = D[i]; nd[o + 1] = D[i + 1]; continue; }
      const [sx, sy] = f(x - cx, y - cy, w);
      warpSampleD(D, W, H, x + sx, y + sy, nd, o);
      nd[o] += sx; nd[o + 1] += sy;
    }
  }
  warpCommit(g, nd, x0, y0, x1, y1);
}

// Restore: the map fades back to "no move". Smooth: the map evens out with its neighbours.
function warpFix(g, cx, cy, k) {
  const doc = state.doc, W = doc.W, H = doc.H, D = g.D, r = g.radius;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
  if (x1 < x0 || y1 < y0) return;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const nd = new Float32Array(bw * bh * 2);
  const s = Math.max(1, Math.round(r / 6)); // how far Smooth looks for neighbours
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const o = ((y - y0) * bw + (x - x0)) * 2, i = (y * W + x) * 2;
      const w = warpFalloff('reshape', Math.hypot(x - cx, y - cy), r) * k;
      let tx = 0, ty = 0; // what the map moves toward
      if (g.mode === 'smooth') {
        const xa = (y * W + Math.max(0, x - s)) * 2, xb = (y * W + Math.min(W - 1, x + s)) * 2;
        const ya = (Math.max(0, y - s) * W + x) * 2, yb = (Math.min(H - 1, y + s) * W + x) * 2;
        tx = (D[i] * 2 + D[xa] + D[xb] + D[ya] + D[yb]) / 6;
        ty = (D[i + 1] * 2 + D[xa + 1] + D[xb + 1] + D[ya + 1] + D[yb + 1]) / 6;
      }
      nd[o] = D[i] + (tx - D[i]) * w;
      nd[o + 1] = D[i + 1] + (ty - D[i + 1]) * w;
    }
  }
  warpCommit(g, nd, x0, y0, x1, y1);
}

function warpSampleD(D, W, H, x, y, out, o) { // bilinear read of the map
  x = clamp(x, 0, W - 1); y = clamp(y, 0, H - 1);
  const xi = Math.min(W - 2, Math.floor(x)), yi = Math.min(H - 2, Math.floor(y));
  const fx = x - xi, fy = y - yi;
  const a = (yi * W + xi) * 2, b = a + 2, c = a + W * 2, d = c + 2;
  for (let k = 0; k < 2; k++) {
    out[o + k] = (D[a + k] * (1 - fx) + D[b + k] * fx) * (1 - fy) + (D[c + k] * (1 - fx) + D[d + k] * fx) * fy;
  }
}

// Copy a new piece of map into the map and redraw that piece.
function warpCommit(g, nd, x0, y0, x1, y1) {
  const W = state.doc.W, bw = x1 - x0 + 1;
  for (let y = y0; y <= y1; y++) {
    const row = (y - y0) * bw * 2;
    g.D.set(nd.subarray(row, row + bw * 2), (y * W + x0) * 2);
  }
  warpPaint(g, x0, y0, x1 + 1, y1 + 1);
}

// How much a pixel at distance d from the brush centre moves (0..1).
function warpFalloff(mode, d, r) {
  const t = d / r;
  if (t >= 1) return 0;
  if (mode === 'refine') {
    // sharp: the middle moves as one piece, a thin rim blends it in
    if (t < 0.55) return 1;
    const u = (t - 0.55) / 0.45;
    return 1 - u * u * (3 - 2 * u);
  }
  const q = 1 - t * t; // smooth, wide falloff
  return q * q;
}

function warpMove(ip) {
  const g = gesture;
  if (WARP_HOLD.has(g.mode)) { g.held = ip; return; } // the timer does the work
  const dx = ip.x - g.last.x, dy = ip.y - g.last.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.3) return;
  // Shift: pixels move to the left of the drag (drag up = move left); Alt = to the right
  const sgn = g.alt ? -1 : 1;
  const [mx, my] = g.mode === 'shift' ? [dy * sgn, -dx * sgn] : [dx, dy];
  const steps = Math.max(1, Math.ceil(dist / Math.max(1, g.radius * 0.2)));
  for (let i = 1; i <= steps; i++) {
    const cx = g.last.x + (dx * i) / steps, cy = g.last.y + (dy * i) / steps;
    warpDab(g, cx, cy, (mx / steps) * g.strength, (my / steps) * g.strength);
  }
  g.last = ip;
}

function warpDab(g, cx, cy, vx, vy) {
  const doc = state.doc, W = doc.W, H = doc.H, D = g.D, r = g.radius;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
  if (x1 < x0 || y1 < y0) return;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const nd = new Float32Array(bw * bh * 2);
  // new map: a pixel now shows what was `push` behind it
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const o = ((y - y0) * bw + (x - x0)) * 2;
      const w = warpFalloff(g.mode, Math.hypot(x - cx, y - cy), r);
      const i = (y * W + x) * 2;
      if (w <= 0) { nd[o] = D[i]; nd[o + 1] = D[i + 1]; continue; }
      const px = vx * w, py = vy * w;
      warpSampleD(D, W, H, x - px, y - py, nd, o);
      nd[o] -= px; nd[o + 1] -= py;
    }
  }
  warpCommit(g, nd, x0, y0, x1, y1);
}

// Redraw a rectangle of the photo and cutout from the start-of-stroke copies and the map.
function warpPaint(g, x0, y0, x1, y1) {
  const doc = state.doc, W = doc.W, H = doc.H, D = g.D;
  const src = g.basePhoto, srcM = g.baseMask, out = doc.origData, outM = doc.mask;
  const sharp = g.mode === 'refine';
  const kp = g.keep ? g.keep.person : null, kplate = g.keep ? g.keep.plate : null;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * W + x;
      const sx = clamp(x + D[i * 2], 0, W - 1), sy = clamp(y + D[i * 2 + 1], 0, H - 1);
      if (kp) { // keep the background still: blend the moved person over the still background
        const xi = Math.min(W - 2, Math.floor(sx)), yi = Math.min(H - 2, Math.floor(sy));
        const fx = sharp ? Math.round(sx - xi) : sx - xi, fy = sharp ? Math.round(sy - yi) : sy - yi;
        const a = yi * W + xi, b = a + 1, c = a + W, d = c + 1;
        const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
        const pv = kp[a] * wa + kp[b] * wb + kp[c] * wc + kp[d] * wd, al = pv / 255;
        const pp = Math.min(1, kp[i] / 64);
        for (let k = 0; k < 4; k++) {
          const moved = src[a * 4 + k] * wa + src[b * 4 + k] * wb + src[c * 4 + k] * wc + src[d * 4 + k] * wd;
          const still = kplate[i * 4 + k] * pp + src[i * 4 + k] * (1 - pp);
          out[i * 4 + k] = moved * al + still * (1 - al);
        }
        outM[i] = (srcM[a] * wa + srcM[b] * wb + srcM[c] * wc + srcM[d] * wd) * al + srcM[i] * (1 - al);
        g.person[i] = pv;
        continue;
      }
      if (sharp) { // nearest pixel: no softening, edges stay crisp
        const j = Math.round(sy) * W + Math.round(sx);
        out[i * 4] = src[j * 4]; out[i * 4 + 1] = src[j * 4 + 1]; out[i * 4 + 2] = src[j * 4 + 2]; out[i * 4 + 3] = src[j * 4 + 3];
        outM[i] = srcM[j];
      } else { // smooth blend of the 4 nearest pixels
        const xi = Math.min(W - 2, Math.floor(sx)), yi = Math.min(H - 2, Math.floor(sy));
        const fx = sx - xi, fy = sy - yi;
        const a = yi * W + xi, b = a + 1, c = a + W, d = c + 1;
        const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
        for (let k = 0; k < 4; k++) out[i * 4 + k] = src[a * 4 + k] * wa + src[b * 4 + k] * wb + src[c * 4 + k] * wc + src[d * 4 + k] * wd;
        outM[i] = srcM[a] * wa + srcM[b] * wb + srcM[c] * wc + srcM[d] * wd;
      }
    }
  }
  doc.orig.getContext('2d').putImageData(g.img, 0, 0, x0, y0, x1 - x0, y1 - y0);
  requestSubject([x0, y0, x1, y1], true);
}

function warpEnd() {
  const doc = state.doc, g = gesture;
  if (g?.raf) cancelAnimationFrame(g.raf);
  if (g?.keep) keepRemember(doc, doc.origData, g.person);
  // the next stroke carries on from this map (not after "Keep background still", which blends
  // in the still background, so the photo is no longer just the map applied to the start)
  else if (g) doc.liq = { ...g.liq, curPhoto: doc.origData, curMask: doc.mask };
  doc.origMean = meanColor(doc.origData);
  photoEdited(doc, doc.origData, g ? changedRect(g.startPhoto, doc.origData, doc.W, doc.H) : [0, 0, doc.W, doc.H]);
  state.sel = null; // the photo changed, so an old selection no longer fits
}

function warpCancel(g) {
  const doc = state.doc;
  if (g.raf) cancelAnimationFrame(g.raf);
  doc.liq = null; // the map was changed by the cancelled stroke
  doc.mask = g.startMask;
  setPhoto(doc, g.startPhoto);
  requestSubject(null, true);
}

// ---------------------------------------------------------------- stretch (make a part longer or wider)
// Two lines mark a section of the photo. The slider stretches or squeezes only that section,
// so the whole picture gets taller (Length) or wider (Width). While you move the slider, the
// result is always made again from the photo as it was when you started (base), so it stays sharp.
const STRETCH_MIN_GAP = 6;
const stretchAxisLen = (doc, dir = state.stretch.dir) => (dir === 'v' ? doc.H : doc.W);

function stretchLines() {
  const st = state.stretch, doc = state.doc;
  const L = stretchAxisLen(doc);
  let l = st.lines[st.dir];
  if (!l) l = st.lines[st.dir] = [Math.round(L * 0.45), Math.round(L * 0.75)];
  l[0] = clamp(l[0], 0, L - STRETCH_MIN_GAP);
  l[1] = clamp(l[1], l[0] + STRETCH_MIN_GAP, L);
  return l;
}

// Forget the slider's starting point: the current photo becomes the new start.
function stretchCommit() {
  const st = state.stretch;
  st.base = null;
  st.amount = 0;
  st.drag = null;
  if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
}

// Called after undo/redo or a new photo: the lines may no longer fit.
function stretchReset(dimsChanged) {
  stretchCommit();
  if (dimsChanged) state.stretch.lines = { v: null, h: null };
}

// For each output row (or column): which source rows to mix, and how much of the second one.
function stretchMap(L0, A, B, nb) {
  const band = B - A, L = L0 - band + nb;
  const i0 = new Int32Array(L), i1 = new Int32Array(L), f = new Float32Array(L);
  for (let o = 0; o < L; o++) {
    let s;
    if (o < A) s = o;
    else if (o < A + nb) s = A + ((o - A + 0.5) * band) / nb - 0.5;
    else s = o - nb + band;
    s = clamp(s, 0, L0 - 1);
    const a = Math.floor(s);
    i0[o] = a;
    i1[o] = Math.min(L0 - 1, a + 1);
    f[o] = s - a;
  }
  return { L, i0, i1, f };
}

// Smooth edges: same idea, but the stretch fades in and out around each line instead of
// starting sharply, so there is no visible bend at the lines. Returns where the lines end up too.
function stretchMapSmooth(L0, A, B, nb) {
  const band = B - A, k = nb / band;
  const h = Math.max(2, Math.min(band / 2, band * 0.3)); // half-width of each fade
  const ss = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const w = (s) => Math.min(ss((s - (A - h)) / (2 * h)), 1 - ss((s - (B - h)) / (2 * h)));
  // O[i] = output position of source edge i
  const O = new Float64Array(L0 + 1);
  for (let i = 0; i < L0; i++) O[i + 1] = O[i] + 1 + (k - 1) * w(i + 0.5);
  const T = O[L0], L = Math.max(1, Math.round(T)), sc = T / L;
  const i0 = new Int32Array(L), i1 = new Int32Array(L), f = new Float32Array(L);
  let i = 0;
  for (let o = 0; o < L; o++) {
    const c = (o + 0.5) * sc;
    while (i < L0 - 1 && O[i + 1] <= c) i++;
    const s = clamp(i + (c - O[i]) / (O[i + 1] - O[i] || 1) - 0.5, 0, L0 - 1);
    const a = Math.floor(s);
    i0[o] = a;
    i1[o] = Math.min(L0 - 1, a + 1);
    f[o] = s - a;
  }
  return { L, i0, i1, f, A2: Math.round(O[A] / sc), B2: Math.round(O[B] / sc) };
}

// Resample photo (4 values per pixel) or mask (1 value) along one axis.
function stretchArray(src, W, H, ch, dir, m) {
  const oW = dir === 'v' ? W : m.L, oH = dir === 'v' ? m.L : H;
  const out = new src.constructor(oW * oH * ch);
  if (dir === 'v') {
    const row = W * ch;
    for (let y = 0; y < oH; y++) {
      const a = m.i0[y] * row, b = m.i1[y] * row, f = m.f[y], o = y * row;
      if (f < 0.002 || a === b) { out.set(src.subarray(a, a + row), o); continue; }
      const g = 1 - f;
      for (let k = 0; k < row; k++) out[o + k] = src[a + k] * g + src[b + k] * f;
    }
  } else {
    for (let y = 0; y < oH; y++) {
      const r = y * W * ch, o0 = y * oW * ch;
      for (let x = 0; x < oW; x++) {
        const a = r + m.i0[x] * ch, b = r + m.i1[x] * ch, f = m.f[x], g = 1 - f, o = o0 + x * ch;
        for (let k = 0; k < ch; k++) out[o + k] = src[a + k] * g + src[b + k] * f;
      }
    }
  }
  return { data: out, W: oW, H: oH };
}

// Give the document new pixels, possibly with a new size.
function resizeDoc(doc, W, H, photo, mask, aiMask) {
  if (W !== doc.W || H !== doc.H) {
    doc.W = W;
    doc.H = H;
    doc.orig = makeCanvas(W, H);
    doc.orig.getContext('2d', { willReadFrequently: true });
    doc.feathered = new Uint8ClampedArray(W * H);
    doc.subject = makeCanvas(W, H);
    doc.subjImg = new ImageData(W, H);
    doc.origData = null; // makes setPhoto redraw
  }
  doc.mask = mask;
  doc.aiMask = aiMask;
  setPhoto(doc, photo);
  state.sel = null; // an old selection no longer fits the photo
  requestSubject(null, true);
}

function stretchApply() {
  const st = state.stretch, doc = state.doc;
  st.raf = 0;
  if (!doc) return;
  if (!st.base) {
    const [A, B] = stretchLines();
    st.base = { W: doc.W, H: doc.H, photo: doc.origData, mask: doc.mask, aiMask: doc.aiMask, A, B, dir: st.dir };
  }
  const b = st.base;
  const band = b.B - b.A;
  const nb = Math.max(1, Math.round(band * (1 + st.amount / 100)));
  const L0 = b.dir === 'v' ? b.H : b.W;
  const L = L0 - band + nb;
  const area = L * (b.dir === 'v' ? b.W : b.H);
  // phones can't draw a picture with more than 4096 x 4096 pixels in it
  if (L > MAX_PX || (PHONE && area > 4096 * 4096)) return toast('The photo would get too big. Try a smaller amount.', true);
  const m = st.smooth ? stretchMapSmooth(L0, b.A, b.B, nb) : stretchMap(L0, b.A, b.B, nb);
  const p = stretchArray(b.photo, b.W, b.H, 4, b.dir, m);
  const mk = stretchArray(b.mask, b.W, b.H, 1, b.dir, m);
  const ai = b.aiMask === b.mask ? mk : b.aiMask ? stretchArray(b.aiMask, b.W, b.H, 1, b.dir, m) : null;
  resizeDoc(doc, p.W, p.H, new Uint8ClampedArray(p.data.buffer), mk.data, ai ? ai.data : null);
  st.lines[b.dir] = st.smooth ? [m.A2, Math.max(m.A2 + STRETCH_MIN_GAP, m.B2)] : [b.A, b.A + nb];
}

// While the Amount slider is dragged, the real stretch (the whole photo, every layer) is too slow
// to redo on every move. So the picture on screen is copied once and drawn stretched (cheap);
// letting go of the slider does the real, full-quality stretch once (stretchDragEnd).
function stretchDragMove(v) {
  const st = state.stretch, doc = state.doc;
  if (!doc) return;
  st.amount = v;
  if (!st.drag) {
    const [a, b] = stretchLines(); // the section as it is on screen now
    const snap = makeCanvas(view.width, view.height);
    snap.getContext('2d').drawImage(view, 0, 0);
    const t = makeCanvas(1, 1).getContext('2d');
    applySubjectTransform(t, doc, state.s, view.width, view.height);
    t.translate(-doc.W / 2, -doc.H / 2);
    const M = t.getTransform();
    const at = (u) => (st.dir === 'v' ? M.transformPoint(new DOMPoint(doc.W / 2, u)).y : M.transformPoint(new DOMPoint(u, doc.H / 2)).x);
    const p0 = at(a), p1 = at(b);
    st.drag = { snap, p0: Math.min(p0, p1), p1: Math.max(p0, p1), cur: b - a };
  }
  if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
  requestRender();
}
function stretchDragEnd() {
  const st = state.stretch;
  if (!st.drag) return false;
  st.drag = null;
  stretchApply();
  return true;
}
// Draws the copied screen (lines included) with the section stretched by the new amount, scaled to fit.
function drawStretchDrag(ctx, ow, oh) {
  const st = state.stretch, d = st.drag;
  const band0 = st.base ? st.base.B - st.base.A : d.cur;
  const k = Math.max(1, Math.round(band0 * (1 + st.amount / 100))) / Math.max(1, d.cur);
  const v = st.dir === 'v', len = v ? oh : ow, other = v ? ow : oh;
  const p0 = clamp(d.p0, 0, len), p1 = clamp(d.p1, p0, len);
  const nb = (p1 - p0) * k, total = len - (p1 - p0) + nb;
  const sc = Math.min(1, len / total);
  const off = (len - total * sc) / 2, offO = (other - other * sc) / 2;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ow, oh);
  ctx.imageSmoothingQuality = 'low';
  // [source start, source length, target start, target length] along the stretch direction
  const parts = [[0, p0, 0, p0], [p0, p1 - p0, p0, nb], [p1, len - p1, p0 + nb, len - p1]];
  for (const [s0, sl, t0, tl] of parts) {
    if (sl <= 0 || tl <= 0) continue;
    if (v) ctx.drawImage(d.snap, 0, s0, ow, sl, offO, off + t0 * sc, ow * sc, tl * sc);
    else ctx.drawImage(d.snap, s0, 0, sl, oh, off + t0 * sc, offO, tl * sc, oh * sc);
  }
  ctx.restore();
}

// The two lines, the shaded section and the round handles, drawn over the picture.
function drawStretchLines(ctx, doc, s, ow, oh) {
  const dir = state.stretch.dir;
  const [a, b] = stretchLines();
  const fs = fitScale(doc, ow, oh, s);
  const r = view.getBoundingClientRect();
  const px = (r.width ? view.width / r.width : 1) / fs; // one screen pixel, in photo pixels
  const W = doc.W, H = doc.H;
  ctx.save();
  applySubjectTransform(ctx, doc, s, ow, oh);
  ctx.translate(-W / 2, -H / 2);
  ctx.fillStyle = 'rgba(255, 214, 120, 0.18)';
  if (dir === 'v') ctx.fillRect(0, a, W, b - a); else ctx.fillRect(a, 0, b - a, H);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2 * px;
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 4 * px;
  for (const v of [a, b]) {
    ctx.beginPath();
    if (dir === 'v') { ctx.moveTo(0, v); ctx.lineTo(W, v); } else { ctx.moveTo(v, 0); ctx.lineTo(v, H); }
    ctx.stroke();
  }
  const R = 13 * px;
  [a, b].forEach((v, i) => {
    const cx = dir === 'v' ? W / 2 : v, cy = dir === 'v' ? v : H / 2;
    ctx.shadowBlur = 6 * px;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // a small arrow pointing away from the section
    const out = i === 0 ? -1 : 1, q = 4.5 * px;
    ctx.strokeStyle = '#2a2a2a';
    ctx.lineWidth = 2 * px;
    ctx.beginPath();
    if (dir === 'v') { ctx.moveTo(cx - q, cy - (out * q) / 2); ctx.lineTo(cx, cy + (out * q) / 2); ctx.lineTo(cx + q, cy - (out * q) / 2); }
    else { ctx.moveTo(cx - (out * q) / 2, cy - q); ctx.lineTo(cx + (out * q) / 2, cy); ctx.lineTo(cx - (out * q) / 2, cy + q); }
    ctx.stroke();
    ctx.strokeStyle = '#fff';
  });
  ctx.restore();
}

function stretchLineStart(ip) {
  stretchCommit(); // moving a line starts a new stretch from the photo as it is now
  syncUI();
  const v = state.stretch.dir === 'v' ? ip.y : ip.x;
  const [a, b] = stretchLines();
  // Pressing inside the yellow section (not on a line) moves the whole section.
  const r = view.getBoundingClientRect();
  const px = (r.width ? view.width / r.width : 1) / fitScale(state.doc, view.width, view.height, state.s);
  const grab = 16 * px; // how close (in screen pixels) counts as "on the line"
  if (v > a + grab && v < b - grab) {
    gesture = { type: 'stretchLine', which: 'both', from: v, start: [a, b] };
    return;
  }
  gesture = { type: 'stretchLine', which: Math.abs(v - a) <= Math.abs(v - b) ? 0 : 1 };
  stretchLineMove(ip);
}

function stretchLineMove(ip) {
  const st = state.stretch, l = stretchLines();
  const L = stretchAxisLen(state.doc);
  const v = Math.round(clamp(st.dir === 'v' ? ip.y : ip.x, 0, L));
  if (gesture.which === 'both') {
    const [a, b] = gesture.start, gap = b - a;
    l[0] = Math.round(clamp(a + (st.dir === 'v' ? ip.y : ip.x) - gesture.from, 0, L - gap));
    l[1] = l[0] + gap;
  } else if (gesture.which === 0) l[0] = clamp(v, 0, l[1] - STRETCH_MIN_GAP);
  else l[1] = clamp(v, l[0] + STRETCH_MIN_GAP, L);
  requestRender();
}

// ---------------------------------------------------------------- export
const MAX_PX = 8192; // browsers can't make pictures much bigger than this
// The saved picture's size in pixels. k = how much to shrink (<1) or grow (>1).
function exportDims(doc, s) {
  const [ow, oh] = outSize(doc, s);
  const big = Math.max(ow, oh);
  let k = 1;
  if (s.out.size === -1) k = (s.out.cw || ow) / ow; // custom: width you typed, height follows
  else if (s.out.size && big > s.out.size) k = s.out.size / big;
  k = Math.min(k, MAX_PX / big);
  return { ow, oh, k, w: Math.max(1, Math.round(ow * k)), h: Math.max(1, Math.round(oh * k)) };
}

const toBlobAsync = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));
let upngPromise = null;
const loadUPNG = () => (upngPromise ||= import(UPNG_URL).then((m) => m.default || m));

// Reads a saved file back into pixels, to see how much it changed.
async function pixelsOf(blob) {
  const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const c = makeCanvas(bmp.width, bmp.height);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0);
  bmp.close && bmp.close();
  return x.getImageData(0, 0, c.width, c.height).data;
}
// How close two pictures are (PSNR, in dB). Higher = closer.
// Around 42+ the eye can't tell them apart. Fully see-through pixels are skipped.
function closeness(a, b) {
  let sum = 0, n = 0;
  for (let i = 0; i < a.length; i += 4) {
    const da = a[i + 3] - b[i + 3];
    const vis = Math.max(a[i + 3], b[i + 3]) / 255;
    if (vis === 0) continue;
    const dr = a[i] - b[i], dg = a[i + 1] - b[i + 1], db = a[i + 2] - b[i + 2];
    sum += (dr * dr + dg * dg + db * db) * vis + da * da;
    n += 4;
  }
  if (!n || !sum) return 99;
  return 10 * Math.log10((255 * 255 * n) / sum);
}
const LOOKS_SAME = 42; // JPG/WebP must be at least this close
const PALETTE_SAME = 40; // PNG with 256 colors must be at least this close

// JPG/WebP: find the lowest quality that still looks the same as the original.
async function smallLossy(c, type) {
  const ref = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let lo = 0.4, hi = 0.96, best = null;
  for (let i = 0; i < 6; i++) {
    const q = (lo + hi) / 2;
    const b = await toBlobAsync(c, type, q);
    if (!b || b.type !== type) return b; // this browser can't make that file type
    if (closeness(ref, await pixelsOf(b)) >= LOOKS_SAME) { best = b; hi = q; } else lo = q;
  }
  return best || toBlobAsync(c, type, 0.96);
}

// PNG: pack it tighter, and use 256 colors if nobody could tell.
async function smallPng(c, normal) {
  let UPNG;
  try { UPNG = await loadUPNG(); } catch { return normal; } // offline: keep the normal file
  const { width: w, height: h } = c;
  const ref = c.getContext('2d').getImageData(0, 0, w, h).data;
  const px = new Uint8Array(ref);
  for (let i = 3; i < px.length; i += 4) if (px[i] === 0) px[i - 3] = px[i - 2] = px[i - 1] = 0; // hidden colors
  const enc = (colors) => new Blob([UPNG.encode([px.buffer], w, h, colors)], { type: 'image/png' });
  let best = normal;
  const exact = enc(0);
  if (exact.size < best.size) best = exact;
  const pal = enc(256);
  if (pal.size < best.size && closeness(ref, await pixelsOf(pal)) >= PALETTE_SAME) best = pal;
  return best;
}

async function exportDoc(doc, s) {
  const { ow, oh, k, w, h } = exportDims(doc, s);
  let c = makeCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(c.width / ow, c.height / oh);
  render(ctx, doc, s, ow, oh, { pxScale: k });
  if (s.out.format === 'jpg') {
    const c2 = makeCanvas(c.width, c.height);
    const x = c2.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, c2.width, c2.height);
    x.drawImage(c, 0, 0);
    c = c2;
  }
  const type = MIME[s.out.format];
  let blob;
  if (s.out.small && type === 'image/png') blob = await smallPng(c, await toBlobAsync(c, type));
  else if (s.out.small) blob = await smallLossy(c, type);
  else blob = await toBlobAsync(c, type, s.out.quality);
  if (!blob) throw new Error('Could not create the image file.');
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[blob.type] || 'png';
  return { blob, ext };
}

async function downloadCurrent() {
  if (!state.doc) return;
  try {
    flushSubject();
    const key = exportKey();
    const { blob, ext } = exportCache && exportCache.key === key ? exportCache : await exportDoc(state.doc, state.s);
    if (ext !== state.s.out.format) toast(`This browser can't make ${state.s.out.format.toUpperCase()} files, so it was saved as ${ext.toUpperCase()}.`);
    downloadBlob(blob, `${state.doc.name}-cutout.${ext}`);
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------------------------------------------------------------- batch mode
let batchRunning = false;
let batchFiles = [];
let batchUrls = [];

// The edits you can copy onto every photo. on() = is it set right now (so it starts ticked);
// apply(s, d) copies the default back into s when the box is NOT ticked.
const BATCH_FEATURES = [
  { id: 'cut', label: 'Remove background', note: () => 'Cut out the person or object',
    on: () => true, apply: () => {} },
  { id: 'bg', label: 'Background', note: (s) => s.bg.type === 'none' ? 'Not set (see-through)' : `Your ${s.bg.type} background`,
    on: (s) => s.bg.type !== 'none', apply: (s, d) => { s.bg = d.bg; } },
  { id: 'adjust', label: 'Adjust & Color', note: () => 'Light, color and the picked-color edit',
    on: (s, d) => JSON.stringify([s.adj, s.adjBg, s.cc.on]) !== JSON.stringify([d.adj, d.adjBg, false]),
    apply: (s, d) => { s.adj = d.adj; s.adjBg = d.adjBg; s.adjTarget = d.adjTarget; s.cc = d.cc; } },
  { id: 'shadow', label: 'Shadow', note: (s) => s.shadow.on ? 'Drop shadow under the cutout' : 'Not set',
    on: (s) => s.shadow.on, apply: (s, d) => { s.shadow = d.shadow; } },
  { id: 'feather', label: 'Soft edges', note: (s) => s.feather ? `Edge softness ${s.feather}` : 'Not set',
    on: (s) => s.feather > 0, apply: (s, d) => { s.feather = d.feather; } },
  { id: 'crop', label: 'Crop shape', note: (s) => s.crop === 'original' ? 'Not set (original shape)' : s.crop === 'free' ? 'Cropped (same shape)' : `Crop to ${s.crop}`,
    on: (s) => s.crop !== 'original' || !!s.cropRound, apply: (s, d) => { s.crop = d.crop; s.cropSize = d.cropSize; s.cropOrigin = d.cropOrigin; s.cropRound = d.cropRound; } },
  { id: 'text', label: 'Text', note: (s) => (s.texts || []).length ? `${s.texts.length} line${s.texts.length > 1 ? 's' : ''} of text` : 'No text',
    on: (s) => (s.texts || []).length > 0, apply: (s, d) => { s.texts = d.texts; } },
  { id: 'out', label: 'Export settings', note: (s) => `${s.out.format.toUpperCase()}${s.out.size ? `, ${s.out.size}px` : ''}`,
    on: () => true, apply: (s, d) => { s.out = d.out; } },
];

function batchReset() {
  batchUrls.forEach((u) => URL.revokeObjectURL(u));
  batchUrls = [];
  batchFiles = [];
  $('#batchThumbs').innerHTML = '';
  $('#batchSetup').hidden = true;
  $('#batchStart').hidden = true;
  $('#batchPick').hidden = false;
  $('#batchIntro').hidden = false;
  $('#batchStatus').textContent = '';
  $('#batchBar').style.width = '0%';
}

// Step 1: show the chosen photos and ask which edits to copy onto them.
function showBatchSetup(files) {
  files = files.filter((f) => !f.type || f.type.startsWith('image/'));
  if (!files.length || batchRunning) return;
  batchReset();
  batchFiles = files;
  const thumbs = $('#batchThumbs');
  for (const f of files) {
    const url = URL.createObjectURL(f);
    batchUrls.push(url);
    const img = document.createElement('img');
    img.src = url;
    img.alt = img.title = f.name;
    img.loading = 'lazy';
    thumbs.append(img);
  }
  $('#batchCount').textContent = `${files.length} photo${files.length > 1 ? 's' : ''} chosen.`;
  const s = state.s, d = defaultSettings();
  $('#batchFeatures').innerHTML = BATCH_FEATURES.map((f) => `
    <label class="batchFeat"><input type="checkbox" value="${f.id}" ${f.on(s, d) ? 'checked' : ''}>
      <span><b>${f.label}</b><small>${f.note(s)}</small></span></label>`).join('');
  $('#batchIntro').hidden = true;
  $('#batchPick').hidden = true;
  $('#batchSetup').hidden = false;
  $('#batchStart').hidden = false;
  if (!$('#batchDlg').open) $('#batchDlg').showModal();
}

// Step 2: run the ticked edits on every photo.
async function runBatch(files = batchFiles, picked = null) {
  files = files.filter((f) => !f.type || f.type.startsWith('image/'));
  if (!files.length || batchRunning) return;
  picked ??= new Set($$('#batchFeatures input:checked').map((i) => i.value));
  batchRunning = true;
  const status = $('#batchStatus'), bar = $('#batchBar');
  $('#batchClose').disabled = true;
  $('#batchStart').hidden = true;
  $('#batchSetup').hidden = true;
  const failed = [];
  try {
    status.textContent = 'Getting ready…';
    bar.style.width = '0%';
    const JSZip = (await import(JSZIP_URL)).default;
    const zip = new JSZip();
    const s = clone(state.s);
    s.t = defaultTransform();
    const d = defaultSettings();
    for (const f of BATCH_FEATURES) if (!picked.has(f.id)) f.apply(s, d);
    const used = new Set();
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      status.textContent = `Photo ${i + 1} of ${files.length}: ${f.name}`;
      try {
        const doc = await makeDoc(f, picked.has('cut'));
        buildSubject(doc, s, null, true);
        const { blob, ext } = await exportDoc(doc, s);
        let name = `${doc.name}-cutout.${ext}`;
        for (let n = 2; used.has(name); n++) name = `${doc.name}-cutout-${n}.${ext}`;
        used.add(name);
        zip.file(name, blob);
      } catch (err) {
        console.error(err);
        failed.push(f.name);
      }
      bar.style.width = `${((i + 1) / files.length) * 100}%`;
    }
    const done = files.length - failed.length;
    if (done) {
      status.textContent = 'Making the ZIP file…';
      const zblob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zblob, 'cutouts.zip');
    }
    status.textContent = `Done: ${done} of ${files.length} photos saved in cutouts.zip.` +
      (failed.length ? ` Could not process: ${failed.join(', ')}.` : '');
  } catch (err) {
    status.textContent = 'Batch failed: ' + err.message;
  } finally {
    batchRunning = false;
    $('#batchClose').disabled = false;
  }
}

// ---------------------------------------------------------------- mouse, touch & pen on the photo
const pointers = new Map();
let gesture = null;

// ---- quick size change: right-click (mouse) or press and hold (touch), then slide left/right
const hasBrushSize = () => !!state.doc && (isBrushTool() || state.tool === 'warp' || state.tool === 'retouch');
function showSizePop(g, text) {
  const pop = $('#sizePop'), size = curBrushSize();
  pop.hidden = false;
  pop.style.left = `${g.px}px`;
  pop.style.top = `${g.py}px`;
  const ring = pop.firstElementChild, label = pop.lastElementChild;
  ring.style.width = ring.style.height = `${size}px`;
  label.textContent = text || `Size ${size}   ◂ slide ▸`;
  // label above the circle, or below it when there is no room at the top
  label.style.top = g.py - size / 2 - 44 < 0 ? `${size / 2 + 10}px` : `${-size / 2 - 40}px`;
}
function startSizeGesture(x, y, lift = false) {
  const wr = $('#canvasWrap').getBoundingClientRect();
  $('#brushCursor').hidden = true;
  // on a phone the finger would hide the circle, so it sits just above the finger
  gesture = { type: 'size', x0: x, size0: curBrushSize(), px: x - wr.left, fy: y - wr.top, lift };
  placeSizeGesture(gesture);
  showSizePop(gesture);
}
function placeSizeGesture(g) {
  const half = curBrushSize() / 2;
  if (!g.lift) g.py = g.fy;
  else g.py = g.fy - half - 50 - half >= 0 ? g.fy - half - 50 : g.fy + half + 50; // no room above: below
}
// Stop a stroke that just started and put the photo back (used when a press turns into a pinch or a size change).
function cancelPaint() {
  if (!gesture) return;
  if (gesture.type === 'stroke' && gesture.outline) {
    state.doc.subj = gesture.subjBefore;
    state.doc.subjEdited = gesture.subjBefore !== state.doc.subjAI;
    requestRender();
  } else if (gesture.type === 'stroke') {
    state.doc.mask = gesture.maskBefore;
    if (gesture.photoBefore) setPhoto(state.doc, gesture.photoBefore);
    requestSubject(null, true);
  }
  if (gesture.type === 'heal') healCanvas = null;
  if (gesture.type === 'warp') warpCancel(gesture);
  if (gesture.type === 'retouch') rtCancel(gesture);
  gesture = null;
  requestRender();
}
let longPress = null;
function armLongPress(e) {
  const lp = { id: e.pointerId, x: e.clientX, y: e.clientY };
  lp.t = setTimeout(() => {
    if (longPress !== lp) return;
    longPress = null;
    if (pointers.size !== 1 || !pointers.has(lp.id)) return;
    cancelPaint();
    startSizeGesture(lp.x, lp.y, true);
    if (navigator.vibrate) navigator.vibrate(15);
  }, 450);
  longPress = lp;
}
function clearLongPress() {
  if (longPress) clearTimeout(longPress.t);
  longPress = null;
}
let wheelTimer = 0;

function toCanvasPoint(e) {
  const r = view.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * view.width) / r.width, y: ((e.clientY - r.top) * view.height) / r.height, k: view.width / r.width };
}
function toImagePoint(p) {
  const doc = state.doc, t = state.s.t;
  const fs = fitScale(doc, view.width, view.height, state.s);
  const dx = p.x - t.x * view.width, dy = p.y - t.y * view.height;
  const a = (-t.r * Math.PI) / 180;
  const rx = dx * Math.cos(a) - dy * Math.sin(a);
  const ry = dx * Math.sin(a) + dy * Math.cos(a);
  return { x: (t.f ? -rx : rx) / fs + doc.W / 2, y: ry / fs + doc.H / 2 };
}

// Average color of a small square around a point of the original photo.
function sampleColor(doc, x, y, rad = 2) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let yy = Math.round(y) - rad; yy <= Math.round(y) + rad; yy++) {
    for (let xx = Math.round(x) - rad; xx <= Math.round(x) + rad; xx++) {
      if (xx < 0 || yy < 0 || xx >= doc.W || yy >= doc.H) continue;
      const p = (yy * doc.W + xx) * 4;
      r += doc.origData[p]; g += doc.origData[p + 1]; b += doc.origData[p + 2]; n++;
    }
  }
  return n ? [r / n, g / n, b / n] : [0, 0, 0];
}

// Paints one soft round dab into the mask. value 0 = erase, 255 = restore.
// smart = { color, thr, src }: only paint pixels whose color is close to `color`.
function dab(mask, W, H, cx, cy, r, hardness, value, smart = null) {
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
  const rh = r * hardness, r2 = r * r, span = Math.max(1e-3, r - rh);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 > r2) continue;
      const d = Math.sqrt(d2);
      let st = d <= rh ? 1 : 1 - (d - rh) / span;
      const i = y * W + x, old = mask[i];
      if (smart) {
        const p = i * 4, c = smart.color, s = smart.src;
        const cd = Math.sqrt((s[p] - c[0]) ** 2 + (s[p + 1] - c[1]) ** 2 + (s[p + 2] - c[2]) ** 2);
        const full = smart.thr * 0.6; // fully affected below this, untouched above thr
        if (cd >= smart.thr) continue;
        if (cd > full) st *= 1 - (cd - full) / (smart.thr - full);
      }
      mask[i] = value ? Math.round(old + (255 - old) * st) : Math.round(old * (1 - st));
    }
  }
  return [x0, y0, x1 + 1, y1 + 1];
}
// Restore paints back from here: the snapshot (when Snapshot is on), or else the photo as it was opened.
// null when that is a different size than the photo now (Stretch was used): then only the cutout comes back.
function restoreSource(doc) {
  if (state.snapOn && doc.snap) return doc.snap.W === doc.W && doc.snap.H === doc.H ? doc.snap : null;
  if (!doc.first || !doc.firstMask || doc.first.width !== doc.W || doc.first.height !== doc.H) return null;
  doc.firstData ||= doc.first.getContext('2d').getImageData(0, 0, doc.W, doc.H).data;
  return { photo: doc.firstData, mask: doc.firstMask };
}
function takeSnapshot() {
  const doc = state.doc;
  if (!doc) return;
  doc.snap = { photo: doc.origData.slice(), mask: doc.mask.slice(), W: doc.W, H: doc.H, time: new Date() };
}
// Restore with a source: one soft round dab that moves the photo and the cutout back toward it.
function dabFrom(doc, src, cx, cy, r, hardness, smart) {
  const W = doc.W, H = doc.H, mask = doc.mask, ph = doc.origData, sm = src.mask, sp = src.photo;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
  const rh = r * hardness, r2 = r * r, span = Math.max(1e-3, r - rh);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 > r2) continue;
      const d = Math.sqrt(d2);
      let st = d <= rh ? 1 : 1 - (d - rh) / span;
      const i = y * W + x, p = i * 4;
      if (smart) {
        const c = smart.color, s = smart.src;
        const cd = Math.sqrt((s[p] - c[0]) ** 2 + (s[p + 1] - c[1]) ** 2 + (s[p + 2] - c[2]) ** 2);
        const full = smart.thr * 0.6;
        if (cd >= smart.thr) continue;
        if (cd > full) st *= 1 - (cd - full) / (smart.thr - full);
      }
      mask[i] = Math.round(mask[i] + (sm[i] - mask[i]) * st);
      for (let k = 0; k < 4; k++) ph[p + k] = ph[p + k] + (sp[p + k] - ph[p + k]) * st;
    }
  }
  return [x0, y0, x1 + 1, y1 + 1];
}
function strokeTo(p) {
  const doc = state.doc, g = gesture;
  const a = g.last, dist = Math.hypot(p.x - a.x, p.y - a.y);
  const n = Math.max(1, Math.ceil(dist / Math.max(1, g.radius * 0.25)));
  const hardness = 1 - state.brush.soft / 100;
  let rect = null;
  for (let i = g.first ? 0 : 1; i <= n; i++) {
    const cx = a.x + ((p.x - a.x) * i) / n, cy = a.y + ((p.y - a.y) * i) / n;
    const r = g.src
      ? dabFrom(doc, g.src, cx, cy, g.radius, hardness, g.smart)
      : dab(g.outline ? doc.subj : doc.mask, doc.W, doc.H, cx, cy, g.radius, hardness, g.value, g.smart);
    rect = rect ? [Math.min(rect[0], r[0]), Math.min(rect[1], r[1]), Math.max(rect[2], r[2]), Math.max(rect[3], r[3])] : r;
  }
  g.first = false;
  g.last = p;
  if (!(rect[2] > rect[0] && rect[3] > rect[1])) return;
  if (g.outline) { updateSubjectCanvas(doc, rect); requestRender(); return; }
  if (g.src) {
    // the photo's pixels changed too: redraw that part of it
    doc.orig.getContext('2d').putImageData(new ImageData(doc.origData, doc.W, doc.H), 0, 0, rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]);
    photoEdited(doc, doc.origData, rect);
  }
  requestSubject(rect, true);
}

function pinchInfo() {
  const [a, b] = [...pointers.values()];
  return { d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
}

function updateBrushCursor(e) {
  const cur = $('#brushCursor');
  const show = state.doc && (isBrushTool() || state.tool === 'warp' || state.tool === 'retouch') && e && e.pointerType !== 'touch';
  cur.hidden = !show;
  if (!show) return;
  const wr = $('#canvasWrap').getBoundingClientRect();
  cur.style.left = `${e.clientX - wr.left}px`;
  cur.style.top = `${e.clientY - wr.top}px`;
  cur.style.width = cur.style.height = `${curBrushSize()}px`;
}

// ---------------------------------------------------------------- screen zoom & pan
// This only changes how big the photo looks on screen, not the saved picture.
const vz = { z: 1, tx: 0, ty: 0 };
let spaceHeld = false;

function applyViewZoom() {
  // keep the photo from being dragged completely out of sight
  const baseW = view.offsetWidth, baseH = view.offsetHeight; // size before zoom
  const mx = (baseW * (vz.z - 1)) / 2 + baseW * 0.25 * (vz.z > 1 ? 1 : 0);
  const my = (baseH * (vz.z - 1)) / 2 + baseH * 0.25 * (vz.z > 1 ? 1 : 0);
  vz.tx = clamp(vz.tx, -mx, mx);
  vz.ty = clamp(vz.ty, -my, my);
  view.style.transform = vz.z === 1 && !vz.tx && !vz.ty ? '' : `translate(${vz.tx}px, ${vz.ty}px) scale(${vz.z})`;
}
// Zoom so the point under (clientX, clientY) stays in place.
function zoomAt(clientX, clientY, newZ) {
  newZ = clamp(newZ, 1, 16);
  const r = view.getBoundingClientRect();
  const cx = r.left + r.width / 2 - vz.tx;   // centre of the photo before any zoom
  const cy = r.top + r.height / 2 - vz.ty;
  const qx = (clientX - cx - vz.tx) / vz.z;
  const qy = (clientY - cy - vz.ty) / vz.z;
  vz.tx = clientX - cx - newZ * qx;
  vz.ty = clientY - cy - newZ * qy;
  vz.z = newZ;
  if (newZ === 1) vz.tx = vz.ty = 0;
  applyViewZoom();
}
// Two-finger zoom, once per screen frame. Fingers held still still jitter by a pixel or two,
// and at high zoom that tiny jitter moved the photo a lot. So small changes are ignored, bigger
// ones are followed smoothly (fast moves almost at once), and the photo sits on whole pixels.
function viewPinchFrame(g) {
  g.raf = requestAnimationFrame(() => {
    g.raf = 0;
    if (gesture !== g || pointers.size !== 2) return;
    const raw = pinchInfo(), st = g.start;
    const sm = (g.sm ||= { d: st.d, cx: st.cx, cy: st.cy });
    let moving = false;
    for (const [k, dead] of [['d', 3], ['cx', 2], ['cy', 2]]) {
      const delta = raw[k] - sm[k], a = Math.abs(delta);
      if (a <= dead) continue;
      sm[k] += delta * clamp((a - dead) / 10, 0.3, 1);
      moving = true;
    }
    if (!moving) return;
    // the photo point that was under the fingers' middle at the start stays under it
    const qx = (st.cx - g.bx - g.tx0) / g.z0, qy = (st.cy - g.by - g.ty0) / g.z0;
    const z = Math.round(clamp((g.z0 * sm.d) / Math.max(1, st.d), 1, 16) * 1000) / 1000;
    vz.z = z;
    vz.tx = Math.round(sm.cx - g.bx - z * qx);
    vz.ty = Math.round(sm.cy - g.by - z * qy);
    applyViewZoom();
    viewPinchFrame(g); // keep easing toward the fingers until they are reached
  });
}
function zoomBy(factor) {
  const r = $('#canvasWrap').getBoundingClientRect();
  zoomAt(r.left + r.width / 2, r.top + r.height / 2, vz.z * factor);
}
function resetViewZoom() {
  vz.z = 1;
  vz.tx = vz.ty = 0;
  applyViewZoom();
}

function setupPointer() {
  $('#zoomIn').addEventListener('click', () => zoomBy(1.5));
  $('#zoomOut').addEventListener('click', () => zoomBy(1 / 1.5));

  // Hold Space and drag to move around while zoomed in.
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !(e.target instanceof Element && e.target.matches('input, textarea, select, button')) && state.doc) {
      e.preventDefault();
      spaceHeld = true;
      view.classList.add('panning');
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') { spaceHeld = false; view.classList.remove('panning'); }
  });

  // Touch on the editor never drags the page: only the editor's own gestures act.
  // (Lists and panels with their own scrollbars still scroll normally.)
  // Sliders are left alone: blocking their touchmove stops the knob from moving on phones.
  const isSlider = (t) => t instanceof Element && t.matches('input[type="range"]');
  $('.stage').addEventListener('touchmove', (e) => { if (e.cancelable && !isSlider(e.target)) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (!e.cancelable || isSlider(e.target)) return;
    for (let el = e.target; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if ((/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight) ||
          (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth)) return;
    }
    e.preventDefault();
  }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // iOS page pinch-zoom

  // Moving around also works on the grey area around the photo.
  $('#canvasWrap').addEventListener('pointerdown', (e) => {
    if (e.target !== $('#canvasWrap') || vz.z === 1) return;
    try { $('#canvasWrap').setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    gesture = { type: 'pan', lastX: e.clientX, lastY: e.clientY, wrap: true };
  });
  $('#canvasWrap').addEventListener('pointermove', (e) => {
    if (!gesture || !gesture.wrap) return;
    vz.tx += e.clientX - gesture.lastX;
    vz.ty += e.clientY - gesture.lastY;
    gesture.lastX = e.clientX;
    gesture.lastY = e.clientY;
    applyViewZoom();
  });
  $('#canvasWrap').addEventListener('pointerup', () => { if (gesture?.wrap) gesture = null; });
  $('#canvasWrap').addEventListener('wheel', (e) => {
    if (e.target === view || !state.doc) return;
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, vz.z * Math.exp(-e.deltaY * 0.002));
  }, { passive: false });

  view.addEventListener('pointerdown', (e) => {
    if (!state.doc) return;
    e.preventDefault();
    try { view.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearLongPress();
    const p = toCanvasPoint(e);
    if (pointers.size === 2 && state.tool === 'move') {
      gesture = { type: 'pinch', start: pinchInfo(), t0: { ...state.s.t } };
      return;
    }
    if (pointers.size === 2) {
      // Two fingers while erasing/restoring: zoom and move the view instead of painting.
      if (gesture && gesture.type === 'size') $('#sizePop').hidden = true;
      cancelPaint(); // cancel the dab the first finger made
      // Measure the photo once, at the start: its centre before any zoom. Measuring again while
      // the fingers move reads the already-moved photo and makes the zoom drift and wobble.
      const r = view.getBoundingClientRect();
      gesture = { type: 'viewpinch', start: pinchInfo(), z0: vz.z, tx0: vz.tx, ty0: vz.ty,
        bx: r.left + r.width / 2 - vz.tx, by: r.top + r.height / 2 - vz.ty, raf: 0 };
      return;
    }
    if (pointers.size > 1) return;
    if (e.button === 2 && hasBrushSize()) { // right-click: change the brush size
      startSizeGesture(e.clientX, e.clientY);
      return;
    }
    if (e.pointerType === 'touch' && hasBrushSize()) armLongPress(e); // press and hold: change the size
    if (spaceHeld || e.button === 1) {
      gesture = { type: 'pan', lastX: e.clientX, lastY: e.clientY };
      return;
    }
    if (sculpt.picking && state.panel === 'body') {
      sculptPickAt(toImagePoint(p));
      return;
    }
    if (state.picking) {
      // Color panel: grab the photo's color under the click.
      const ip = toImagePoint(p);
      state.picking = false;
      if (ip.x >= 0 && ip.y >= 0 && ip.x < state.doc.W && ip.y < state.doc.H) {
        const hex = '#' + sampleColor(state.doc, ip.x, ip.y).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
        changeSetting(() => { state.s.cc.color = hex; state.s.cc.on = true; }, 'cc');
      } else syncUI();
      return;
    }
    if (state.lightPlacing) {
      // Relight: drag to set where the light comes from
      gesture = { type: 'light' };
      state.sliding = true;
      state.doc.prev = null;
      state.doc.lightPlaced = true;
      const ip = toImagePoint(p);
      setLight(ip.x, ip.y);
      return;
    }
    if (cropActive()) {
      gesture = { type: 'crop', mode: cropHit(p), box0: { ...state.cropBox }, p0: p };
      return;
    }
    if (state.tool === 'text') {
      if (textEdit) { stopTextEdit(); return; } // a click outside the edit box just ends typing
      const hd = textHandleHit(p);
      if (hd >= 0) {
        const L = textLayout(vctx, selText(), view.width, view.height);
        gesture = { type: 'textSize', cx: L.cx, cy: L.cy, d0: Math.max(1, Math.hypot(p.x - L.cx, p.y - L.cy)), s0: L.t.size };
        return;
      }
      const i = textHit(p);
      if (i >= 0) {
        state.textSel = i;
        gesture = { type: 'text', last: p };
        syncUI();
        requestRender();
      } else addText(clamp(p.x / view.width, 0, 1), clamp(p.y / view.height, 0, 1));
      return;
    }
    if (state.tool === 'view') {
      gesture = { type: 'pan', lastX: e.clientX, lastY: e.clientY };
    } else if (state.tool === 'move') {
      gesture = { type: 'move', last: p };
    } else if (isSelecting()) {
      // A click adds a point when the finger/mouse is lifted (so a pinch doesn't add one).
      const add = state.selMode === 'add' && e.button !== 2 && !e.shiftKey && !e.altKey;
      gesture = { type: 'select', x0: e.clientX, y0: e.clientY, ip: toImagePoint(p), add };
    } else if (state.tool === 'stretch') {
      stretchLineStart(toImagePoint(p));
    } else if (state.tool === 'warp') {
      if (keepBg.on && !WARP_FIX.has(state.warp.mode) && !keepFor(state.doc)) { // find the person first; the next stroke works
        if (!keepBg.busy) toast('Getting ready to keep the background still. That stroke was skipped: draw again when it says Ready.');
        keepPrepare();
        return;
      }
      const fs = fitScale(state.doc, view.width, view.height, state.s);
      warpStart(toImagePoint(p), ((curBrushSize() / 2) * p.k) / fs, e.altKey);
    } else if (state.tool === 'retouch') {
      const rt = state.retouch;
      if (RT_NEEDS_PICK.has(rt.mode) && (e.altKey || rt.picking)) { rtPick(toImagePoint(p)); return; }
      if (RT_NEEDS_PICK.has(rt.mode) && !rtHasPick(rt.mode)) {
        rt.picking = true;
        toast(rt.mode === 'hair' ? 'First click on some hair to pick its color and direction.' : 'First click on the spot to copy from.');
        syncUI();
        return;
      }
      const fs = fitScale(state.doc, view.width, view.height, state.s);
      rtStart(toImagePoint(p), ((curBrushSize() / 2) * p.k) / fs);
    } else if (state.tool === 'heal') {
      if (filling) return;
      const fs = fitScale(state.doc, view.width, view.height, state.s);
      healStart(toImagePoint(p), ((state.brush.size / 2) * p.k) / fs);
    } else if (outlineMode()) {
      // Subject: paint the subject outline; the background stays as it is
      const doc = state.doc;
      if (!subjectCanvas(doc)) { toast('Still finding the person. Try again in a moment.'); return; }
      const fs = fitScale(doc, view.width, view.height, state.s);
      const ip = toImagePoint(p);
      const smart = state.brush.smart
        ? { color: sampleColor(doc, ip.x, ip.y), thr: (state.brush.tolerance / 100) * 200, src: doc.origData }
        : null;
      const subjBefore = doc.subj;
      doc.subj = doc.subj.slice(); // keep the old outline for undo
      doc.subjCv.arr = doc.subj; // same pixels: its picture stays good
      doc.subjEdited = true;
      gesture = { type: 'stroke', outline: true, value: eraseValue(), radius: ((state.brush.size / 2) * p.k) / fs, last: ip, first: true, subjBefore, smart, src: null };
      strokeTo(ip);
    } else {
      const doc = state.doc;
      const maskBefore = doc.mask;
      doc.mask = doc.mask.slice(); // keep the old mask for undo
      const fs = fitScale(doc, view.width, view.height, state.s);
      const ip = toImagePoint(p);
      // Smart brush: remember the color where the stroke starts, and only paint similar colors.
      const smart = state.brush.smart
        ? { color: sampleColor(doc, ip.x, ip.y), thr: (state.brush.tolerance / 100) * 200, src: doc.origData }
        : null;
      // Restore brings back the photo's pixels as well as the cutout (from the snapshot or the opened photo)
      const src = state.tool === 'restore' ? restoreSource(doc) : null;
      if (state.tool === 'restore' && !src) toast('The photo changed size (Stretch), so only the cutout comes back here.');
      const photoBefore = src ? doc.origData : null;
      if (src) { doc.origData = doc.origData.slice(); photoCopied(doc, photoBefore); } // keep the old photo for undo
      gesture = { type: 'stroke', value: eraseValue(), radius: ((state.brush.size / 2) * p.k) / fs, last: ip, first: true, maskBefore, smart, src, photoBefore };
      strokeTo(ip);
    }
  });

  view.addEventListener('pointermove', (e) => {
    if (gesture?.type !== 'size') updateBrushCursor(e);
    if (!gesture && state.doc) hoverCursor(toCanvasPoint(e));
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (longPress && longPress.id === e.pointerId && Math.hypot(e.clientX - longPress.x, e.clientY - longPress.y) > 10) clearLongPress();
    if (!gesture) return;
    if (gesture.type === 'size') {
      setBrushSize(gesture.size0 + (e.clientX - gesture.x0));
      placeSizeGesture(gesture);
      showSizePop(gesture);
      return;
    }
    if (gesture.type === 'pan') {
      vz.tx += e.clientX - gesture.lastX;
      vz.ty += e.clientY - gesture.lastY;
      gesture.lastX = e.clientX;
      gesture.lastY = e.clientY;
      applyViewZoom();
      return;
    }
    if (gesture.type === 'viewpinch') {
      if (pointers.size !== 2 || gesture.raf) return;
      // Both fingers send moves: draw once per screen frame, with the latest finger spots.
      viewPinchFrame(gesture);
      return;
    }
    const p = toCanvasPoint(e);
    const t = state.s.t;
    if (gesture.type === 'crop') {
      cropDrag(p);
      return;
    }
    if (gesture.type === 'textSize') {
      const tx = selText();
      if (tx) {
        tx.size = Math.round(clamp((gesture.s0 * Math.hypot(p.x - gesture.cx, p.y - gesture.cy)) / gesture.d0, 1, 100) * 10) / 10;
        state.textStyle.size = tx.size;
      }
    } else if (gesture.type === 'text') {
      const tx = selText();
      if (tx) {
        tx.x = clamp(tx.x + (p.x - gesture.last.x) / view.width, 0, 1);
        tx.y = clamp(tx.y + (p.y - gesture.last.y) / view.height, 0, 1);
      }
      gesture.last = p;
    } else if (gesture.type === 'move') {
      t.x += (p.x - gesture.last.x) / view.width;
      t.y += (p.y - gesture.last.y) / view.height;
      gesture.last = p;
    } else if (gesture.type === 'pinch' && pointers.size === 2) {
      const cur = pinchInfo(), st = gesture.start, t0 = gesture.t0;
      t.s = clamp((t0.s * cur.d) / Math.max(1, st.d), 0.1, Math.max(4, t0.s));
      let r = t0.r + ((cur.ang - st.ang) * 180) / Math.PI;
      r = ((r + 540) % 360) - 180;
      t.r = Math.round(r);
      t.x = t0.x + ((cur.cx - st.cx) * p.k) / view.width;
      t.y = t0.y + ((cur.cy - st.cy) * p.k) / view.height;
    } else if (gesture.type === 'stroke') {
      strokeTo(toImagePoint(p));
      return;
    } else if (gesture.type === 'heal') {
      healMove(toImagePoint(p));
      return;
    } else if (gesture.type === 'warp') {
      warpMove(toImagePoint(p));
      return;
    } else if (gesture.type === 'retouch') {
      rtMove(toImagePoint(p));
      return;
    } else if (gesture.type === 'stretchLine') {
      stretchLineMove(toImagePoint(p));
      return;
    } else if (gesture.type === 'light') {
      const ip = toImagePoint(p);
      setLight(ip.x, ip.y);
      return;
    }
    syncUI();
    requestRender();
  });

  const end = (e) => {
    pointers.delete(e.pointerId);
    if (longPress && longPress.id === e.pointerId) clearLongPress();
    if (gesture && gesture.type === 'size') {
      if (pointers.size === 0) {
        $('#sizePop').hidden = true;
        gesture = null;
      }
      return;
    }
    if (gesture && gesture.type === 'heal' && pointers.size === 0) {
      gesture = null;
      healEnd();
    } else if (gesture && gesture.type === 'select' && pointers.size === 0) {
      const moved = Math.hypot(e.clientX - gesture.x0, e.clientY - gesture.y0);
      if (moved < 8) addSelectPoint(gesture.ip, gesture.add);
      gesture = null;
    } else if (gesture && pointers.size === 0) {
      if (gesture.type === 'warp') warpEnd();
      if (gesture.type === 'retouch') rtEnd(gesture);
      if (gesture.type === 'stroke' && gesture.src) state.doc.origMean = meanColor(state.doc.origData);
      if (!['pan', 'viewpinch', 'stretchLine', 'crop'].includes(gesture.type)) pushHistory();
      gesture = null;
    } else if (gesture && gesture.type === 'viewpinch' && pointers.size < 2) {
      gesture = null; // lifting one finger ends the zoom; it does not start painting
    } else if (gesture && gesture.type === 'pinch' && pointers.size < 2) {
      pushHistory();
      gesture = null;
    }
  };
  view.addEventListener('pointerup', end);
  view.addEventListener('dblclick', (e) => {
    if (!state.doc || state.peek) return;
    const i = textHit(toCanvasPoint(e));
    if (i < 0) return;
    if (state.tool !== 'text') openTextPanel();
    startTextEdit(i);
  });
  view.addEventListener('pointercancel', end);
  view.addEventListener('pointerleave', () => ($('#brushCursor').hidden = true));
  view.addEventListener('contextmenu', (e) => { if (isSelecting() || hasBrushSize()) e.preventDefault(); });

  view.addEventListener('wheel', (e) => {
    if (!state.doc) return;
    e.preventDefault();
    if (e.altKey && state.tool !== 'move' && state.tool !== 'view') {
      setBrushSize(curBrushSize() * Math.exp(-e.deltaY * 0.002));
      updateBrushCursor(e);
    } else if (state.tool !== 'move' || e.ctrlKey) {
      // Erase/Restore: the wheel zooms the view. Ctrl+wheel (and trackpad pinch) zooms in any tool.
      zoomAt(e.clientX, e.clientY, vz.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)));
    } else {
      state.s.t.s = clamp(state.s.t.s * Math.exp(-e.deltaY * 0.0015), 0.1, 4);
      syncUI();
      requestRender();
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(pushHistory, 400);
    }
  }, { passive: false });
}

// ---------------------------------------------------------------- open: buttons, drag & drop, paste
function setupOpen() {
  for (const id of ['#fileInput', '#fileInput2']) {
    $(id).addEventListener('change', (e) => {
      openFile(e.target.files[0]);
      e.target.value = '';
    });
  }
  const stage = $('#stage');
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; stage.classList.add('drag'); });
  window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; stage.classList.remove('drag'); } });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    stage.classList.remove('drag');
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
    if (files.length === 1) openFile(files[0]);
    else if (files.length > 1) showBatchSetup(files);
  });
  window.addEventListener('paste', (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (item) openFile(item.getAsFile());
  });

  // batch dialog
  $('#batchBtn').addEventListener('click', () => {
    batchReset();
    $('#batchDlg').showModal();
  });
  $('#batchClose').addEventListener('click', () => $('#batchDlg').close());
  $('#batchDlg').addEventListener('close', batchReset);
  $('#batchDlg').addEventListener('cancel', (e) => { if (batchRunning) e.preventDefault(); });
  $('#batchStart').addEventListener('click', () => runBatch());
  $('#batchFiles').addEventListener('change', (e) => {
    showBatchSetup([...e.target.files]);
    e.target.value = '';
  });
}

// ---------------------------------------------------------------- keyboard
function setupKeys() {
  window.addEventListener('keydown', (e) => {
    const typing = e.target instanceof Element && e.target.matches('input[type="text"], textarea, select');
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
    else if (!mod && !typing && state.doc) {
      const k = e.key.toLowerCase();
      if (cropActive() && k === 'enter') { e.preventDefault(); applyCropBox(); }
      else if (cropActive() && k === 'escape') resetCropBox();
      else if (state.tool === 'text' && (k === 'delete' || k === 'backspace') && selText()) { e.preventDefault(); deleteText(); }
      else if (k === 'x') openTextPanel();
      else if (k === 'v') setTool('move');
      else if (k === 'e') setTool('erase');
      else if (k === 'r') setTool('restore');
      else if (k === 's') setPick(isSelecting() ? 'brush' : 'select');
      else if (k === 'c' || k === 'h') setTool('heal');
      else if (k === 'w') setTool('warp');
      else if (k === 'u') setTool('retouch');
      else if (k === 't') setTool('stretch');
      else if (k === 'escape') clearSelection();
      else if ((k === 'enter' || k === 'delete' || k === 'backspace') && isSelecting()) applySelectionForTool();
      else if (k === '+' || k === '=') zoomBy(1.5);
      else if (k === '-') zoomBy(1 / 1.5);
      else if (k === '0') resetViewZoom();
      else if (k === '[' || k === ']') {
        setBrushSize(curBrushSize() + (k === ']' ? 6 : -6));
      }
      else if (k.startsWith('arrow') && state.tool === 'move' && !(e.target instanceof Element && e.target.matches('input[type="range"]'))) {
        // nudge the person 1 pixel of the final picture (Shift: 10)
        e.preventDefault();
        const [ow, oh] = outSize(state.doc, state.s), n = e.shiftKey ? 10 : 1, t = state.s.t;
        if (k === 'arrowleft') t.x -= n / ow;
        else if (k === 'arrowright') t.x += n / ow;
        else if (k === 'arrowup') t.y -= n / oh;
        else if (k === 'arrowdown') t.y += n / oh;
        onSettingChanged('t');
        nudging = true;
      }
    }
  });
  // one undo step for a run of nudges, saved when the arrow key is let go
  let nudging = false;
  window.addEventListener('keyup', (e) => {
    if (nudging && e.key.startsWith('Arrow')) { nudging = false; pushHistory(); }
  });
}

// ---------------------------------------------------------------- face & body sliders
// MediaPipe (Apache 2.0) finds 478 points on a face and 33 on a body. Each slider moves a few
// soft "handles" placed on those points. The photo and cutout are always redrawn from the copy
// made when you started, so a slider can go back and forth without the photo getting blurry.
const MP_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
const MP_MODELS = {
  face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  body: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  // sorts each pixel into background, hair, body skin, face skin, clothes or other
  hair: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
};
const mp = {
  base: null,
  ready: {},
  get(kind) {
    if (!this.ready[kind]) {
      this.ready[kind] = (async () => {
        if (!this.base) {
          this.base = (async () => {
            const lib = await import(`${MP_URL}/vision_bundle.mjs`);
            return { lib, files: await lib.FilesetResolver.forVisionTasks(`${MP_URL}/wasm`) };
          })().catch((err) => { this.base = null; throw err; });
        }
        const { lib, files } = await this.base;
        const baseOptions = { modelAssetPath: MP_MODELS[kind], delegate: 'CPU' };
        if (kind === 'hair') {
          return lib.ImageSegmenter.createFromOptions(files, { baseOptions, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false });
        }
        return kind === 'face'
          ? lib.FaceLandmarker.createFromOptions(files, { baseOptions, runningMode: 'IMAGE', numFaces: 4 })
          : lib.PoseLandmarker.createFromOptions(files, { baseOptions, runningMode: 'IMAGE', numPoses: 3 });
      })().catch((err) => { this.ready[kind] = null; throw err; });
    }
    return this.ready[kind];
  },
  // Close the Face / Body / hair finders to give their memory back (found points are kept).
  // Next use reopens them.
  stop() {
    for (const kind of Object.keys(this.ready)) {
      const p = this.ready[kind];
      this.ready[kind] = null;
      if (p) p.then((t) => t.close && t.close()).catch(() => {});
    }
  },
};

// [section title, [[key, label, limb?]]]. A slider with a limb works on one side or both.
const SCULPT_SLIDERS = {
  face: [
    ['Hair', [['hairVol', 'Hair volume'], ['hairTop', 'Hair height']]],
    ['Forehead', [['forehead', 'Forehead height'], ['foreheadW', 'Forehead width']]],
    ['Eyebrows', [['brow', 'Eyebrow height'], ['browThick', 'Eyebrow thickness'], ['browTilt', 'Eyebrow tilt'], ['browDist', 'Gap between eyebrows']]],
    ['Eyes', [['eyeSize', 'Eye size'], ['eyeDist', 'Eye distance']]],
    ['Nose', [['noseW', 'Nose width'], ['noseL', 'Nose length']]],
    ['Mouth', [['mouthW', 'Mouth width'], ['lips', 'Lip fullness'], ['smile', 'Smile']]],
    ['Face shape', [['faceW', 'Cheek width'], ['jaw', 'Jaw width'], ['chin', 'Chin length'], ['dblChin', 'Double chin reduction'], ['earMatch', 'Ear match: left ear ← → right ear']]],
  ],
  body: [
    ['Neck and chest', [['neckLen', 'Neck length'], ['neckW', 'Neck thickness'], ['chest', 'Chest width']]],
    ['Shoulders and arms', [['shoulders', 'Shoulder width'], ['arm', 'Whole arm thickness', 'arm'], ['upperArm', 'Upper arm', 'arm'], ['forearm', 'Forearm', 'arm']]],
    ['Waist and hips', [['waist', 'Waist width'], ['hips', 'Hip width'], ['butt', 'Buttocks size'], ['buttLift', 'Buttocks lift']]],
    ['Legs', [['leg', 'Whole leg thickness', 'leg'], ['thigh', 'Thigh', 'leg'], ['calf', 'Calf', 'leg']]],
  ],
};
function sculptFill(kind, val) {
  const o = {};
  for (const [, items] of SCULPT_SLIDERS[kind]) {
    for (const [key, , limb] of items) {
      if (limb) o[key + 'L'] = o[key + 'R'] = val;
      else o[key] = val;
    }
  }
  return o;
}

const sculpt = {
  values: { face: sculptFill('face', 0), body: sculptFill('body', 0) },
  side: { arm: 'both', leg: 'both' }, // which arm / leg the slider changes: 'both', 'L' or 'R' (sides of the photo)
  sess: { face: null, body: null }, // the photo and points a slider session started from
  marks: { face: null, body: null }, // found points: { doc, photo, pts }
  detecting: { face: false, body: false },
  error: { face: '', body: '' },
  dragging: false,
  picking: false,
  raf: 0,
  prevRaf: 0, // the drag preview's next frame
  coverOff: false,
  rafKind: null,
};

// small 2D helpers
const v2 = (x, y) => ({ x, y });
const vsub = (a, b) => v2(a.x - b.x, a.y - b.y);
const vadd = (a, b) => v2(a.x + b.x, a.y + b.y);
const vmul = (a, k) => v2(a.x * k, a.y * k);
const vlen = (a) => Math.hypot(a.x, a.y);
const vdot = (a, b) => a.x * b.x + a.y * b.y;
const vnorm = (a) => { const l = vlen(a) || 1; return v2(a.x / l, a.y / l); };
const vlerp = (a, b, t) => v2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
const vmean = (P, idx) => { let x = 0, y = 0; for (const i of idx) { x += P[i].x; y += P[i].y; } return v2(x / idx.length, y / idx.length); };

// Handles. 's' scales around a centre, 'm' moves an area, 'l' makes a limb thicker or thinner.
// Amounts are kept small enough that the picture never folds over itself.
const hScale = (c, ax, rx, ry, sx, sy) => ({ t: 's', c, ax, ay: v2(-ax.y, ax.x), rx, ry, sx: clamp(sx, -0.45, 0.45), sy: clamp(sy, -0.45, 0.45) });
// flat (0..1): the middle part moves as one piece, so a whole head can move without changing shape
const hMove = (c, ax, rx, ry, d, flat = 0) => ({ t: 'm', c, ax, ay: v2(-ax.y, ax.x), rx, ry, d, flat });
const hLimb = (a, b, R, k) => ({ t: 'l', a, b, R, k: clamp(k, -0.45, 0.45) });
const LIMB_FADE = 0.15; // limb handles fade in and out around the joints, so neighbours blend

// Add (source - pixel) for one handle at (x, y) to o.
function handleOffset(h, x, y, o) {
  if (h.t === 'l') {
    const dx = h.b.x - h.a.x, dy = h.b.y - h.a.y, L2 = dx * dx + dy * dy || 1;
    const t = ((x - h.a.x) * dx + (y - h.a.y) * dy) / L2;
    const f = LIMB_FADE;
    const wa = t < -f || t > 1 + f ? 0 : t < f ? sstep(-f, f, t) : t > 1 - f ? 1 - sstep(1 - f, 1 + f, t) : 1;
    if (wa <= 0) return;
    const tc = clamp(t, 0, 1);
    const nx = x - (h.a.x + tc * dx), ny = y - (h.a.y + tc * dy);
    const Rr = h.R * 2.2, s2 = (nx * nx + ny * ny) / (Rr * Rr);
    if (s2 >= 1) return;
    const w = (1 - s2) * (1 - s2) * wa * h.k;
    o[0] -= nx * w;
    o[1] -= ny * w;
    return;
  }
  const px = x - h.c.x, py = y - h.c.y;
  const u = px * h.ax.x + py * h.ax.y, v = px * h.ay.x + py * h.ay.y;
  const s2 = (u / h.rx) ** 2 + (v / h.ry) ** 2;
  if (s2 >= 1) return;
  const w = (1 - s2) * (1 - s2);
  if (h.t === 's') {
    const su = -u * h.sx * w, sv = -v * h.sy * w;
    o[0] += su * h.ax.x + sv * h.ay.x;
    o[1] += su * h.ax.y + sv * h.ay.y;
  } else {
    const wm = h.flat ? 1 - sstep(h.flat, 1, Math.sqrt(s2)) : w;
    o[0] -= h.d.x * wm;
    o[1] -= h.d.y * wm;
  }
}
// Offsets for every point of a grid (gw x gh, point (gx, gy) at photo spot pos(gx, gy)) into F.
// Each handle only visits the grid points inside its own box, so many sliders stay fast.
// box(h) gives that box in grid steps: [gx0, gy0, gx1, gy1].
function gridOffsets(handles, gw, gh, pos, box, free, F) {
  F.fill(0);
  let Fg = null;
  const o = [0, 0], X = [0, 0];
  for (const h of handles) {
    const [a0, b0, a1, b1] = box(h);
    const gx0 = Math.max(0, a0), gy0 = Math.max(0, b0), gx1 = Math.min(gw - 1, a1), gy1 = Math.min(gh - 1, b1);
    if (gx1 < gx0 || gy1 < gy0) continue;
    const T = h.gate ? (Fg ||= new Float32Array(F.length)) : F;
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        pos(gx, gy, X);
        o[0] = o[1] = 0;
        handleOffset(h, X[0], X[1], o);
        if (!o[0] && !o[1]) continue;
        const i = (gy * gw + gx) * 2;
        T[i] += o[0];
        T[i + 1] += o[1];
      }
    }
  }
  if (Fg) { // hair-only handles: scaled down where things must not move
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const i = (gy * gw + gx) * 2;
        if (!Fg[i] && !Fg[i + 1]) continue;
        pos(gx, gy, X);
        const f = free ? freeAt(free, X[0], X[1]) : 1;
        F[i] += Fg[i] * f;
        F[i + 1] += Fg[i + 1] * f;
      }
    }
  }
}
function handleBox(h) {
  if (h.t === 'l') {
    const L = vlen(vsub(h.b, h.a)), pad = h.R * 2.2 + L * LIMB_FADE;
    return [Math.min(h.a.x, h.b.x) - pad, Math.min(h.a.y, h.b.y) - pad, Math.max(h.a.x, h.b.x) + pad, Math.max(h.a.y, h.b.y) + pad];
  }
  const r = Math.max(h.rx, h.ry);
  return [h.c.x - r, h.c.y - r, h.c.x + r, h.c.y + r];
}

// ---- face: MediaPipe face mesh point numbers
const EYE_A = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const EYE_B = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];
const BROW_A = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const BROW_B = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];

function faceHandles(P, val) {
  const k = (n) => clamp(val[n] / 100, -1, 1);
  const out = [];
  const ax = vnorm(vsub(P[263], P[33])), ay = v2(-ax.y, ax.x); // across the face, and down it
  const mid = vlerp(P[234], P[454], 0.5);
  const fw = vlen(vsub(P[454], P[234])), fh = vlen(vsub(P[152], P[10]));
  const sideOf = (c) => (vdot(vsub(c, mid), ax) < 0 ? -1 : 1);
  // eyes and eyebrows
  for (const [eye, brow, outer, inner] of [[EYE_A, BROW_A, 33, 133], [EYE_B, BROW_B, 263, 362]]) {
    const c = vmean(P, eye), ew = vlen(vsub(P[outer], P[inner])), side = sideOf(c);
    if (k('eyeSize')) out.push(hScale(c, ax, ew * 0.95, ew * 0.7, k('eyeSize') * 0.3, k('eyeSize') * 0.3));
    if (k('eyeDist')) out.push(hMove(c, ax, ew * 1.05, ew * 0.9, vmul(ax, side * k('eyeDist') * ew * 0.22)));
    const bc = vmean(P, brow), bw = vlen(vsub(P[brow[0]], P[brow[4]]));
    if (k('brow')) out.push(hMove(bc, ax, bw * 0.75, bw * 0.5, vmul(ay, -k('brow') * bw * 0.18)));
    if (k('browThick')) out.push(hScale(bc, ax, bw * 0.7, bw * 0.35, 0, k('browThick') * 0.4));
    // tilt: the outer end goes up (or down); gap: the inner ends move apart (or closer)
    if (k('browTilt')) out.push(hMove(P[brow[0]], ax, bw * 0.45, bw * 0.4, vmul(ay, -k('browTilt') * bw * 0.12)));
    if (k('browDist')) out.push(hMove(P[brow[4]], ax, bw * 0.4, bw * 0.4, vmul(ax, side * k('browDist') * bw * 0.12)));
  }
  // nose
  const nw = vlen(vsub(P[358], P[129])), nl = vlen(vsub(P[2], P[168]));
  if (k('noseW')) out.push(hScale(vmean(P, [98, 327, 4]), ax, nw * 0.95, nl * 0.45, k('noseW') * 0.35, 0));
  if (k('noseL')) out.push(hMove(vmean(P, [1, 2, 98, 327]), ax, nw * 0.9, nl * 0.4, vmul(ay, k('noseL') * nl * 0.15)));
  // mouth
  const mc = vmean(P, [61, 291, 0, 17]), mw = vlen(vsub(P[291], P[61])), mh = vlen(vsub(P[17], P[0]));
  if (k('mouthW')) out.push(hScale(mc, ax, mw * 0.85, mh * 1.1, k('mouthW') * 0.3, 0));
  if (k('lips')) out.push(hScale(mc, ax, mw * 0.75, mh * 1.1, 0, k('lips') * 0.35));
  if (k('smile')) {
    for (const i of [61, 291]) {
      const d = vadd(vmul(ay, -k('smile') * mh * 0.22), vmul(ax, sideOf(P[i]) * k('smile') * mw * 0.04));
      out.push(hMove(P[i], ax, mw * 0.3, mw * 0.3, d));
    }
  }
  // face shape
  for (const idx of [[234, 93, 132], [454, 323, 361]]) {
    const c = vlerp(vmean(P, idx), mid, 0.1);
    if (k('faceW')) out.push(hMove(c, ax, fw * 0.28, fh * 0.35, vmul(ax, sideOf(c) * k('faceW') * fw * 0.05)));
  }
  for (const idx of [[172, 136, 150], [397, 365, 379]]) {
    const c = vmean(P, idx);
    if (k('jaw')) out.push(hMove(c, ax, fw * 0.25, fw * 0.25, vmul(ax, sideOf(c) * k('jaw') * fw * 0.06)));
  }
  if (k('chin')) out.push(hMove(vmean(P, [152, 148, 377]), ax, fw * 0.3, fh * 0.2, vmul(ay, k('chin') * fh * 0.08)));
  // double chin: the soft area under the chin tucks up and in; the chin edge itself stays put
  if (k('dblChin')) {
    const c = vadd(P[152], vmul(ay, fh * 0.13));
    out.push(hMove(c, ax, fw * 0.34, fh * 0.12, vmul(ay, -k('dblChin') * fh * 0.05)));
    out.push(hScale(c, ax, fw * 0.36, fh * 0.13, -k('dblChin') * 0.15, -k('dblChin') * 0.2));
  }
  // ears: one grows while the other shrinks, so different-sized ears can be made to match.
  // Left of centre = the ear on the left side of the photo; the slider grows the side it points to.
  if (k('earMatch')) {
    for (const idx of [[127, 234, 93], [356, 454, 323]]) {
      const e = vmean(P, idx), side = sideOf(e);
      const c = vadd(e, vmul(ax, side * fw * 0.07));
      const amt = side * k('earMatch') * 0.2;
      out.push(hScale(c, ax, fw * 0.14, fh * 0.24, amt, amt));
    }
  }
  if (k('forehead')) out.push(hMove(P[10], ax, fw * 0.5, fh * 0.25, vmul(ay, -k('forehead') * fh * 0.07)));
  // temples: the sides of the forehead move out (or in)
  for (const i of [54, 284]) {
    if (k('foreheadW')) out.push(hMove(P[i], ax, fw * 0.25, fh * 0.25, vmul(ax, sideOf(P[i]) * k('foreheadW') * fw * 0.05)));
  }
  // hair: these are "hair only" handles (gate): the face, ears and neck stay where they are
  const up = vmul(ay, -1), top = vadd(P[10], vmul(up, fh * 0.2));
  const hair = (h) => { h.gate = true; return h; };
  if (k('hairTop')) out.push(hair(hMove(top, ax, fw * 0.7, fh * 0.45, vmul(up, k('hairTop') * fh * 0.1))));
  if (k('hairVol')) {
    out.push(hair(hMove(top, ax, fw * 0.7, fh * 0.45, vmul(up, k('hairVol') * fh * 0.05))));
    for (const i of [127, 356]) {
      const c = vadd(P[i], vmul(up, fh * 0.1));
      out.push(hair(hMove(c, ax, fw * 0.35, fh * 0.6, vmul(ax, sideOf(c) * k('hairVol') * fw * 0.06))));
    }
  }
  return out;
}

// ---- body: MediaPipe pose point numbers (11/12 shoulders, 13/14 elbows, 15/16 wrists,
// 23/24 hips, 25/26 knees, 27/28 ankles). "Left" and "Right" here mean sides of the photo.
const CHAINS = { arm: [[11, 13, 15], [12, 14, 16]], leg: [[23, 25, 27], [24, 26, 28]] };

// How wide a limb is, measured on the cutout: walk sideways from the bone until the cutout ends.
function limbRadius(mask, W, H, a, b) {
  const d = vsub(b, a), L = vlen(d);
  const n = v2(-d.y / (L || 1), d.x / (L || 1));
  const at = (p) => {
    const x = Math.round(p.x), y = Math.round(p.y);
    return x < 0 || y < 0 || x >= W || y >= H ? 0 : mask[y * W + x];
  };
  const rs = [];
  const max = L * 0.6;
  for (const t of [0.35, 0.5, 0.65]) {
    const m = vlerp(a, b, t);
    if (at(m) < 128) continue;
    let r1 = 0, r2 = 0;
    while (r1 < max && at(vadd(m, vmul(n, r1 + 1))) >= 128) r1++;
    while (r2 < max && at(vsub(m, vmul(n, r2 + 1))) >= 128) r2++;
    // a limb resting on the body: only the outer edge can be trusted
    rs.push(r1 < max && r2 < max ? (r1 + r2) / 2 : Math.min(r1, r2));
  }
  rs.sort((p, q) => p - q);
  const r = rs.length ? rs[rs.length >> 1] : L * 0.2;
  return clamp(r, L * 0.08, L * 0.4);
}

function bodyRig(P, mask, W, H) {
  const seen = (i) => P[i] && P[i].v > 0.3;
  const chains = [];
  for (const limb of ['arm', 'leg']) {
    const [c0, c1] = CHAINS[limb];
    const pair = P[c0[0]].x < P[c1[0]].x ? { L: c0, R: c1 } : { L: c1, R: c0 };
    for (const side of ['L', 'R']) {
      const ids = pair[side];
      if (!ids.every(seen)) continue;
      const segs = [];
      for (let i = 0; i + 1 < ids.length; i++) {
        const a = P[ids[i]], b = P[ids[i + 1]];
        segs.push({ a, b, R: limbRadius(mask, W, H, a, b) });
      }
      chains.push({ limb, side, ids, segs });
    }
  }
  return { chains, hasTorso: [11, 12, 23, 24].every(seen), hasHead: [0, 7, 8, 9, 10, 11, 12].every(seen) };
}

const LIMB_PARTS = { arm: ['upperArm', 'forearm'], leg: ['thigh', 'calf'] };

function bodyHandles(s, val) {
  const P = s.pts, out = [];
  const k = (n) => clamp(val[n] / 100, -1, 1);
  const [ls, rs] = P[11].x < P[12].x ? [P[11], P[12]] : [P[12], P[11]];
  const sdir = vnorm(vsub(rs, ls)), sw = vlen(vsub(rs, ls)), smid = vlerp(ls, rs, 0.5);
  if (k('shoulders')) {
    for (const [p, side] of [[ls, -1], [rs, 1]]) out.push(hMove(p, sdir, sw * 0.38, sw * 0.38, vmul(sdir, side * k('shoulders') * sw * 0.1)));
  }
  if (s.rig.hasHead) {
    // neck: between the chin (a bit below the mouth) and the middle of the shoulders
    const headW = vlen(vsub(P[7], P[8])), up = vnorm(vsub(P[0], smid));
    const chin = vlerp(vlerp(P[9], P[10], 0.5), smid, 0.25), reach = vlen(vsub(P[0], smid));
    // longer neck: the whole head moves up as one piece, only the neck stretches
    if (k('neckLen')) out.push(hMove(P[0], sdir, headW * 1.3, reach * 0.95, vmul(up, k('neckLen') * reach * 0.12), 0.6));
    if (k('neckW')) out.push(hScale(vlerp(chin, smid, 0.5), sdir, headW * 0.8, vlen(vsub(chin, smid)) * 0.75, k('neckW') * 0.3, 0));
  }
  if (s.rig.hasTorso) {
    const hmid = vlerp(P[23], P[24], 0.5), hipW = vlen(vsub(P[23], P[24])), torso = vlen(vsub(hmid, smid));
    if (k('chest')) out.push(hScale(vlerp(smid, hmid, 0.3), sdir, sw * 0.55, torso * 0.25, k('chest') * 0.2, 0));
    if (k('waist')) out.push(hScale(vlerp(smid, hmid, 0.7), sdir, Math.max(hipW * 1.5, sw * 0.75), torso * 0.3, k('waist') * 0.25, 0));
    if (k('hips')) out.push(hScale(vlerp(smid, hmid, 1.05), sdir, hipW * 1.6, torso * 0.3, k('hips') * 0.25, 0));
    // buttocks: a soft round swell just below the hips (works best from the back or the side)
    const up = vnorm(vsub(smid, hmid));
    if (k('butt')) out.push(hScale(vlerp(smid, hmid, 1.15), sdir, hipW * 1.3, torso * 0.32, k('butt') * 0.22, k('butt') * 0.22));
    if (k('buttLift')) out.push(hMove(vlerp(smid, hmid, 1.2), sdir, hipW * 1.3, torso * 0.35, vmul(up, k('buttLift') * torso * 0.06)));
  }
  for (const ch of s.rig.chains) {
    // the whole-limb slider plus the slider for each part (upper arm / forearm, thigh / calf)
    const parts = LIMB_PARTS[ch.limb];
    ch.segs.forEach((g, i) => {
      const amt = clamp(k(ch.limb + ch.side) + k(parts[i] + ch.side), -1, 1);
      if (amt) out.push(hLimb(g.a, g.b, g.R, amt * 0.4));
    });
  }
  return out;
}

const sculptHandles = (s, val) => (s.kind === 'face' ? faceHandles(s.pts, val) : bodyHandles(s, val));

// The part of the photo any slider can touch (worked out once per session).
function sculptRegion(s) {
  const W = s.W, H = s.H;
  let b = null;
  for (const h of sculptHandles(s, sculptFill(s.kind, 100))) {
    const r = handleBox(h);
    b = b ? [Math.min(b[0], r[0]), Math.min(b[1], r[1]), Math.max(b[2], r[2]), Math.max(b[3], r[3])] : r;
  }
  if (!b) return null;
  const x0 = clamp(Math.floor(b[0]) - 2, 0, W), y0 = clamp(Math.floor(b[1]) - 2, 0, H);
  const x1 = clamp(Math.ceil(b[2]) + 2, 0, W), y1 = clamp(Math.ceil(b[3]) + 2, 0, H);
  return x1 - x0 < 2 || y1 - y0 < 2 ? null : [x0, y0, x1, y1];
}

// ---- finding the points
function pickFace(faces, ox, oy, sw, sh) {
  let best = null, bw = 0;
  for (const f of faces || []) {
    const P = f.map((l) => v2(ox + l.x * sw, oy + l.y * sh));
    const w = vlen(vsub(P[454], P[234]));
    if (w > bw) { bw = w; best = P; }
  }
  return best;
}

async function detectBody(doc) {
  const m = sculpt.marks.body;
  if (m && m.doc === doc && m.photo === doc.origData) return m.pts;
  const pl = await mp.get('body');
  const res = pl.detect(doc.orig);
  let best = null, bw = 0;
  for (const pose of res.landmarks || []) {
    const P = pose.map((l) => ({ x: l.x * doc.W, y: l.y * doc.H, v: l.visibility ?? 1 }));
    const w = vlen(vsub(P[11], P[12]));
    if (w > bw) { bw = w; best = P; }
  }
  return best;
}

async function detectFace(doc) {
  const P = await findFacePoints(doc);
  if (P) {
    try {
      P.hair = await findHair(doc, P);
    } catch (err) {
      console.warn('Hair finder not available; hair sliders will move the whole top of the head.', err);
      P.hair = null;
    }
  }
  return P;
}

// What each spot around the head is, in a square around it:
// { x0, y0, S (size in photo pixels), n, cat } with cat 0 background, 1 hair, 2 body skin,
// 3 face skin, 4 clothes, 5 other. Works on the photo itself, so no cutout is needed.
async function findHair(doc, P) {
  const fw = vlen(vsub(P[454], P[234])), fh = vlen(vsub(P[152], P[10]));
  const c = vlerp(P[10], P[152], 0.25), S = Math.max(fw, fh) * 2.4;
  const x0 = c.x - S / 2, y0 = c.y - S / 2;
  const cv = makeCanvas(512, 512);
  cv.getContext('2d').drawImage(doc.orig, x0, y0, S, S, 0, 0, 512, 512);
  const seg = await mp.get('hair');
  let out = null;
  seg.segment(cv, (res) => {
    const m = res.categoryMask;
    if (m && m.width === m.height) out = { x0, y0, S, n: m.width, cat: m.getAsUint8Array().slice() };
  });
  return out;
}

// For the hair sliders: how much each spot may move, 0..1. Skin, clothes and other things stay
// put (0). Hair and background may move, more the farther they are from the skin, so hair
// stretches out from the hairline instead of dragging the forehead along.
function makeHairFree(hair, ramp) {
  const { x0, y0, S, n, cat } = hair;
  const N = n * n, d = new Float32Array(N);
  for (let i = 0; i < N; i++) d[i] = cat[i] >= 2 ? 0 : 1e9;
  // distance to the nearest skin / clothes cell (two sweeps)
  const D2 = Math.SQRT2;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i;
      let v = d[a];
      if (i > 0) v = Math.min(v, d[a - 1] + 1);
      if (j > 0) {
        v = Math.min(v, d[a - n] + 1);
        if (i > 0) v = Math.min(v, d[a - n - 1] + D2);
        if (i < n - 1) v = Math.min(v, d[a - n + 1] + D2);
      }
      d[a] = v;
    }
  }
  for (let j = n - 1; j >= 0; j--) {
    for (let i = n - 1; i >= 0; i--) {
      const a = j * n + i;
      let v = d[a];
      if (i < n - 1) v = Math.min(v, d[a + 1] + 1);
      if (j < n - 1) {
        v = Math.min(v, d[a + n] + 1);
        if (i < n - 1) v = Math.min(v, d[a + n + 1] + D2);
        if (i > 0) v = Math.min(v, d[a + n - 1] + D2);
      }
      d[a] = v;
    }
  }
  const rc = Math.max(2, (ramp / S) * n); // the ramp, in cells
  const f = new Float32Array(N);
  for (let i = 0; i < N; i++) f[i] = sstep(0, rc, d[i]);
  blurFloat(f, n, n, Math.max(1, Math.round(rc * 0.15)));
  return { x0, y0, S, n, f };
}
function freeAt(h, x, y) {
  const n = h.n;
  const gx = clamp(((x - h.x0) / h.S) * n - 0.5, 0, n - 1.001), gy = clamp(((y - h.y0) / h.S) * n - 0.5, 0, n - 1.001);
  const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, a = j * n + i;
  return (h.f[a] * (1 - fx) + h.f[a + 1] * fx) * (1 - fy) + (h.f[a + n] * (1 - fx) + h.f[a + n + 1] * fx) * fy;
}

async function findFacePoints(doc) {
  const fl = await mp.get('face');
  const found = pickFace(fl.detect(doc.orig).faceLandmarks, 0, 0, doc.W, doc.H);
  if (found) return found;
  // A small face (like in a full-body photo): find the head with the body finder, then look closer.
  const body = await detectBody(doc);
  if (!body || body[0].v < 0.3) return null;
  const S = Math.max(vlen(vsub(body[7], body[8])) * 3.2, vlen(vsub(body[11], body[12])) * 1.3, 64);
  const x0 = body[0].x - S / 2, y0 = body[0].y - S / 2;
  const c = makeCanvas(512, 512);
  c.getContext('2d').drawImage(doc.orig, x0, y0, S, S, 0, 0, 512, 512);
  return pickFace(fl.detect(c).faceLandmarks, x0, y0, S, S);
}

// ---- "Keep background still" (Reshape, Face, Body)
// The person mask is your cutout if you made one; if not, the background AI finds the person
// without cutting the photo out. It is only used to move the person while the background stays. Where the person gets smaller, the
// fill AI's "background without the person" (the plate) shows through.
// Always starts off; it turns itself off again on a new panel, tool or photo (keepResetCheck).
const keepBg = { on: false, busy: null, cancel: null, where: null };
// Called from syncUI: if the panel, tool or photo changed, switch "Keep background still" off
// (and stop its setup), so it never runs alongside the Face / Body finder.
function keepResetCheck() {
  const where = `${state.panel}|${state.tool}`;
  if (keepBg.where === where && keepBg.doc === state.doc) return;
  keepBg.where = where;
  keepBg.doc = state.doc;
  if (keepBg.busy && keepBg.cancel) keepBg.cancel();
  else if (keepBg.on) setKeepBg(false);
}

// The person mask for the photo as it is now, and the plate; null if not made yet.
function keepFor(doc) {
  const person = doc.keepMap && doc.keepMap.get(doc.origData);
  if (!person || !doc.keepPlate || doc.keepPlateW !== doc.W || doc.keepPlateH !== doc.H) return null;
  return { person, plate: doc.keepPlate };
}
// After a change that moved only the person, remember its moved mask for the new photo
// (also makes undo / redo work without running the AI again).
function keepRemember(doc, photo, person) {
  (doc.keepMap ||= new WeakMap()).set(photo, person);
}

// The fill AI at most `lim` pixels on the long side: a full-size crop (a whole person on a big photo)
// takes more memory than a phone has and closes the app. Shrinks, fills, and scales the result back up.
async function fillScaled(cw, ch, rgba, hole, lim) {
  const k = Math.min(1, lim / Math.max(cw, ch));
  if (k >= 1) {
    const res = await fillAI.call({ type: 'inpaint', width: cw, height: ch, rgba: rgba.buffer, hole: hole.buffer }, [rgba.buffer, hole.buffer]);
    return new Uint8ClampedArray(res.result);
  }
  const w = Math.max(1, Math.round(cw * k)), h = Math.max(1, Math.round(ch * k));
  const shrink = (data) => {
    const big = makeCanvas(cw, ch);
    big.getContext('2d').putImageData(new ImageData(data, cw, ch), 0, 0);
    const c = makeCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(big, 0, 0, w, h);
    big.width = big.height = 1; // free it now
    return x.getImageData(0, 0, w, h).data;
  };
  const small = shrink(rgba);
  const hm = new Uint8ClampedArray(cw * ch * 4);
  for (let i = 0; i < cw * ch; i++) hm[i * 4 + 3] = hole[i];
  const hs = shrink(hm), sh = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) sh[i] = hs[i * 4 + 3] > 0 ? 255 : 0; // any part of a hole stays a hole
  const res = await fillAI.call({ type: 'inpaint', width: w, height: h, rgba: small.buffer, hole: sh.buffer }, [small.buffer, sh.buffer]);
  const sc = makeCanvas(w, h);
  sc.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(res.result), w, h), 0, 0);
  const big = makeCanvas(cw, ch), bx = big.getContext('2d', { willReadFrequently: true });
  bx.imageSmoothingQuality = 'high';
  bx.drawImage(sc, 0, 0, cw, ch);
  const out = bx.getImageData(0, 0, cw, ch).data;
  big.width = big.height = 1;
  return out;
}

// The photo with the person removed and the gap filled in by the fill AI.
async function makeBgPlate(W, H, photo, person) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (person[y * W + x] <= 8) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  const plate = photo.slice();
  if (x1 < 0) return plate;
  const grow = Math.max(3, Math.round(Math.max(W, H) * 0.006)); // soft edges and hair
  const margin = Math.round(Math.max(x1 - x0 + 1, y1 - y0 + 1) * 0.25 + grow * 4 + 24);
  const cx0 = Math.max(0, x0 - margin), cy0 = Math.max(0, y0 - margin);
  const cx1 = Math.min(W, x1 + 1 + margin), cy1 = Math.min(H, y1 + 1 + margin);
  const cw = cx1 - cx0, ch = cy1 - cy0;
  const soft = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) soft[y * cw + x] = person[(y + cy0) * W + x + cx0] > 8 ? 255 : 0;
  }
  blurFloat(soft, cw, ch, grow);
  const hole = new Uint8Array(cw * ch);
  for (let i = 0; i < soft.length; i++) hole[i] = soft[i] > 4 ? 255 : 0;
  const rgba = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) rgba.set(photo.subarray(((y + cy0) * W + cx0) * 4, ((y + cy0) * W + cx1) * 4), y * cw * 4);
  const out = await fillScaled(cw, ch, rgba, hole, PHONE ? 512 : 1024); // phones: less memory
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = y * cw + x;
      if (!soft[i]) continue;
      const p = ((y + cy0) * W + x + cx0) * 4, q = i * 4;
      plate[p] = out[q]; plate[p + 1] = out[q + 1]; plate[p + 2] = out[q + 2];
    }
  }
  return plate;
}

// Find the person and make the plate for the photo as it is now (a few seconds, once).
// It never hangs: Cancel stops it, and after KEEP_TIMEOUT it gives up and turns the switch off.
const KEEP_TIMEOUT = 120000; // first time on a phone includes the AI download
function keepPrepare() {
  const doc = state.doc;
  if (!doc || keepFor(doc)) return Promise.resolve();
  if (keepBg.busy) return keepBg.busy;
  const job = {};
  keepBg.job = job;
  let timer = 0, stop;
  // Cancel or the time limit end the wait now; a late answer from the AI is then ignored.
  const stopped = new Promise((resolve) => (stop = resolve));
  const giveUp = (msg) => {
    if (keepBg.job !== job) return;
    keepBg.job = null;
    stop();
    if (msg) toast(msg, true);
    setKeepBg(false);
  };
  busyCancel = () => giveUp('Stopped. "Keep background still" is off; Reshape moves the whole photo.');
  keepBg.cancel = () => giveUp(null); // quiet stop: a new panel, tool or photo
  const work = (async () => {
    // The Face / Body finder first: two AIs at once is too much for a phone.
    while (sculpt.detecting.face || sculpt.detecting.body) {
      await new Promise((r) => setTimeout(r, 150));
      if (keepBg.job !== job) return;
    }
    const photo = doc.origData, W = doc.W, H = doc.H;
    // Already cut out (Remove background, Erase, Restore)? Then the cutout is the person mask.
    // Otherwise the background AI finds the person, without cutting anything out.
    const hasCutout = doc.mask.some((v) => v < 128);
    if (keepBg.job !== job) return;
    showBusy(hasCutout ? 'Locking background…' : 'Finding the person…');
    await nextFrame();
    let person = hasCutout ? doc.mask : null;
    if (PHONE) { mp.stop(); fillAI.stop(); } // phones: only one AI open at a time
    if (!person) {
      try {
        person = await ai.run({ data: photo, width: W, height: H });
      } catch (err) {
        // The background AI couldn't load (on phones, often after the Face / Body finders took the
        // memory). The hair and skin finder can also find the person, a little less exactly.
        console.warn('Background AI failed; finding the person with the hair finder instead.', err);
        if (keepBg.job !== job) return;
        person = await personFromSegmenter(doc);
      }
    }
    if (keepBg.job !== job) return;
    showBusy('Filling behind the person…', null, true);
    if (PHONE) { ai.stop(); mp.stop(); } // phones can't hold several AIs at once
    const plate = await makeBgPlate(W, H, photo, person);
    if (PHONE) fillAI.stop();
    if (keepBg.job !== job) return;
    if (state.doc === doc && doc.origData === photo) {
      keepRemember(doc, photo, person);
      doc.keepPlate = plate;
      doc.keepPlateW = W;
      doc.keepPlateH = H;
      toast('Ready. Only the person moves now; the background stays still.');
    }
  })();
  timer = setTimeout(() => giveUp('Getting ready took too long, so "Keep background still" is off. Reshape moves the whole photo.'), KEEP_TIMEOUT);
  keepBg.busy = (async () => {
    try {
      await Promise.race([work, stopped]);
    } catch (err) {
      console.error(err);
      giveUp(err.message || "Couldn't get ready to keep the background still.");
    } finally {
      clearTimeout(timer);
      if (keepBg.job === job) keepBg.job = null;
      keepBg.busy = null;
      hideBusy();
    }
    sculptRefresh();
    requestRender();
  })();
  work.catch(() => {}); // a late failure after Cancel / time limit is not an error any more
  return keepBg.busy;
}

// The person (everything that isn't background), from the hair / skin / clothes finder: 0..255, W x H.
async function personFromSegmenter(doc) {
  const W = doc.W, H = doc.H, k = Math.min(1, 1024 / Math.max(W, H));
  const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  const cv = makeCanvas(w, h);
  cv.getContext('2d').drawImage(doc.orig, 0, 0, w, h);
  const seg = await mp.get('hair');
  let small = null;
  seg.segment(cv, (res) => {
    const m = res.categoryMask;
    if (!m) return;
    const cat = m.getAsUint8Array(), mw = m.width, mh = m.height;
    small = new ImageData(mw, mh);
    for (let i = 0; i < mw * mh; i++) small.data[i * 4 + 3] = cat[i] ? 255 : 0; // 0 = background
  });
  if (!small) throw new Error("Couldn't find the person in this photo.");
  // smooth it up to the photo's size
  const sc = makeCanvas(small.width, small.height);
  sc.getContext('2d').putImageData(small, 0, 0);
  const big = makeCanvas(W, H), bctx = big.getContext('2d');
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(sc, 0, 0, W, H);
  const px = bctx.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) out[i] = px[i * 4 + 3];
  return out;
}

function setKeepBg(on) {
  keepBg.on = on;
  // face and body sliders start again from the photo as it is now
  sculpt.sess.face = sculpt.sess.body = null;
  keepSyncUI();
  if (on) keepPrepare();
  else sculptRefresh();
}
function keepSyncUI() {
  for (const el of $$('[data-keep-bg]')) {
    if (el.type === 'checkbox') el.checked = keepBg.on;
    else el.classList.toggle('active', keepBg.on);
  }
}

// ---- sessions
// Returns the session to change, or null if the points for this photo are not found yet.
function sculptSession(kind) {
  const doc = state.doc;
  if (!doc) return null;
  let s = sculpt.sess[kind];
  if (s && s.doc === doc && s.W === doc.W && s.H === doc.H) {
    if (doc.origData === s.curPhoto && doc.mask === s.curMask) return s;
    const known = s.known.get(doc.origData); // undo / redo back to a step of this session
    if (known && known.mask === doc.mask) {
      sculpt.values[kind] = clone(known.values);
      s.curPhoto = doc.origData;
      s.curMask = doc.mask;
      s.out = null;
      return s;
    }
  }
  // Start again from the photo as it is now.
  if (s && sculpt.rafKind === kind) { // a drag preview of the old session must not stay on screen
    sculpt.dragging = false;
    sculptPrevEnd();
  }
  sculpt.sess[kind] = null;
  sculpt.values[kind] = sculptFill(kind, 0);
  const m = sculpt.marks[kind];
  if (!m || m.doc !== doc || m.photo !== doc.origData || !m.pts) return null;
  const keep = keepBg.on ? keepFor(doc) : null;
  if (keepBg.on && !keep) { keepPrepare(); return null; } // finds the person first, then comes back here
  s = {
    kind, doc, W: doc.W, H: doc.H, pts: m.pts, keep,
    base: { photo: doc.origData, mask: doc.mask, ai: doc.aiMask },
    curPhoto: doc.origData, curMask: doc.mask, out: null,
    known: new WeakMap(),
  };
  if (keep) s.cut = doc.mask.some((v) => v < 128); // the photo was cut out (Remove background etc.)
  if (kind === 'body') s.rig = bodyRig(m.pts, doc.mask, doc.W, doc.H);
  if (kind === 'face' && m.pts.hair) s.free = makeHairFree(m.pts.hair, vlen(vsub(m.pts[152], m.pts[10])) * 0.25);
  s.region = sculptRegion(s);
  if (!s.region) return null;
  s.known.set(doc.origData, { mask: doc.mask, values: sculptFill(kind, 0) });
  sculpt.sess[kind] = s;
  return s;
}

// Find the points for the photo as it is now (downloads the finder the first time).
async function sculptPrepare(kind) {
  const doc = state.doc;
  sculpt.error[kind] = '';
  if (!doc || sculptSession(kind)) return sculptSyncUI();
  const m = sculpt.marks[kind];
  if ((m && m.doc === doc && m.photo === doc.origData) || sculpt.detecting[kind]) return sculptSyncUI();
  sculpt.detecting[kind] = true;
  sculptSyncUI();
  const photo = doc.origData;
  let again = false;
  try {
    await nextFrame();
    await new Promise((r) => setTimeout(r, 0)); // after the frame is painted: the spinner shows first
    const pts = kind === 'face' ? await detectFace(doc) : await detectBody(doc);
    if (state.doc !== doc || doc.origData !== photo) again = true; // the photo changed meanwhile
    else {
      sculpt.marks[kind] = { doc, photo, pts };
      sculptSession(kind);
    }
  } catch (err) {
    console.error(err);
    sculpt.error[kind] = `Couldn't load the ${kind} finder. Check your internet connection, then open this panel again.`;
  } finally {
    sculpt.detecting[kind] = false;
    if (PHONE) mp.stop(); // points are kept; free the finder's memory for the other AIs
  }
  if (again && state.panel === kind) return sculptPrepare(kind);
  sculptSyncUI();
  requestRender();
}

// Redraw the changed part of the photo and cutout from the session's start copy.
function sculptApply() {
  sculpt.raf = 0;
  const kind = sculpt.rafKind, doc = state.doc;
  const s = kind && sculpt.sess[kind];
  if (!s || !doc || s.doc !== doc) return;
  const W = s.W;
  const B = s.base;
  const sepAi = B.ai && B.ai !== B.mask;
  if (!s.out) s.out = { photo: B.photo.slice(), mask: B.mask.slice(), ai: sepAi ? B.ai.slice() : null };
  const O = s.out;
  const [x0, y0, x1, y1] = s.region;
  const handles = sculptHandles(s, sculpt.values[kind]);
  // offsets on a coarse grid, smoothly filled in between
  const G = 4, gw = Math.ceil((x1 - x0) / G) + 2, gh = Math.ceil((y1 - y0) / G) + 2;
  const F = new Float32Array(gw * gh * 2);
  if (handles.length) {
    gridOffsets(handles, gw, gh, (gx, gy, X) => { X[0] = x0 + gx * G; X[1] = y0 + gy * G; }, (h) => {
      const b = handleBox(h);
      return [Math.floor((b[0] - x0) / G), Math.floor((b[1] - y0) / G), Math.ceil((b[2] - x0) / G), Math.ceil((b[3] - y0) / G)];
    }, s.free, F);
  }
  const sp = B.photo, sm = B.mask, sa = sepAi ? B.ai : null;
  const op = O.photo, om = O.mask, oa = O.ai;
  const kp = s.keep ? s.keep.person : null, kplate = s.keep ? s.keep.plate : null;
  if (kp && !O.person) O.person = kp.slice();
  const Wm = W - 1, Hm = s.H - 1;
  // While a slider is being dragged (and the background isn't kept still), each pixel takes the
  // nearest source pixel in one copy: several times faster, so the slider keeps up. Letting go
  // redraws with the smooth (blended) version.
  if (sculpt.dragging && !kp) {
    const sp32 = new Uint32Array(sp.buffer, sp.byteOffset, sp.length >> 2);
    const op32 = new Uint32Array(op.buffer, op.byteOffset, op.length >> 2);
    for (let y = y0; y < y1; y++) {
      const gyf = (y - y0) / G, gyi = Math.floor(gyf), fy = gyf - gyi;
      for (let x = x0; x < x1; x++) {
        const gxf = (x - x0) / G, gxi = Math.floor(gxf), fx = gxf - gxi;
        const a = (gyi * gw + gxi) * 2, b = a + 2, c = a + gw * 2, d = c + 2;
        const dx = (F[a] * (1 - fx) + F[b] * fx) * (1 - fy) + (F[c] * (1 - fx) + F[d] * fx) * fy;
        const dy = (F[a + 1] * (1 - fx) + F[b + 1] * fx) * (1 - fy) + (F[c + 1] * (1 - fx) + F[d + 1] * fx) * fy;
        const i = y * W + x;
        const sx = x + dx + 0.5, sy = y + dy + 0.5;
        const j = (sx < 0 ? 0 : sx > Wm ? Wm : sx | 0) + (sy < 0 ? 0 : sy > Hm ? Hm : sy | 0) * W;
        op32[i] = sp32[j];
        om[i] = sm[j];
        if (sa) oa[i] = sa[j];
      }
    }
    s.rough = true; // the smooth version is drawn on letting go
  } else {
  s.rough = false;
  for (let y = y0; y < y1; y++) {
    const gyf = (y - y0) / G, gyi = Math.floor(gyf), fy = gyf - gyi;
    for (let x = x0; x < x1; x++) {
      const gxf = (x - x0) / G, gxi = Math.floor(gxf), fx = gxf - gxi;
      const a = (gyi * gw + gxi) * 2, b = a + 2, c = a + gw * 2, d = c + 2;
      const dx = (F[a] * (1 - fx) + F[b] * fx) * (1 - fy) + (F[c] * (1 - fx) + F[d] * fx) * fy;
      const dy = (F[a + 1] * (1 - fx) + F[b + 1] * fx) * (1 - fy) + (F[c + 1] * (1 - fx) + F[d + 1] * fx) * fy;
      const i = y * W + x;
      if (dx > -0.01 && dx < 0.01 && dy > -0.01 && dy < 0.01) {
        const i4 = i * 4;
        op[i4] = sp[i4]; op[i4 + 1] = sp[i4 + 1]; op[i4 + 2] = sp[i4 + 2]; op[i4 + 3] = sp[i4 + 3];
        om[i] = sm[i];
        if (sa) oa[i] = sa[i];
        if (kp) O.person[i] = kp[i];
        continue;
      }
      const sx = clamp(x + dx, 0, Wm), sy = clamp(y + dy, 0, Hm);
      const xi = Math.min(Wm - 1, Math.floor(sx)), yi = Math.min(Hm - 1, Math.floor(sy));
      const ex = sx - xi, ey = sy - yi;
      const p = yi * W + xi, q = p + 1, r = p + W, t = r + 1;
      const wp = (1 - ex) * (1 - ey), wq = ex * (1 - ey), wr = (1 - ex) * ey, wt = ex * ey;
      const i4 = i * 4, p4 = p * 4, q4 = q * 4, r4 = r * 4, t4 = t * 4;
      if (kp) { // keep the background still: only the person moves, over the still background
        const pv = kp[p] * wp + kp[q] * wq + kp[r] * wr + kp[t] * wt, al = pv / 255;
        // Behind: the filled-in background (the same as the photo away from the person), so no
        // faint outline of where the person was stays behind.
        for (let k = 0; k < 4; k++) {
          const moved = sp[p4 + k] * wp + sp[q4 + k] * wq + sp[r4 + k] * wr + sp[t4 + k] * wt;
          op[i4 + k] = moved * al + kplate[i4 + k] * (1 - al);
        }
        // Cut out already? Then where the person was is see-through, not the old background.
        const pp = s.cut && kp[i] > 8 ? 1 : 0;
        om[i] = (sm[p] * wp + sm[q] * wq + sm[r] * wr + sm[t] * wt) * al + sm[i] * (1 - pp) * (1 - al);
        if (sa) oa[i] = (sa[p] * wp + sa[q] * wq + sa[r] * wr + sa[t] * wt) * al + sa[i] * (1 - pp) * (1 - al);
        O.person[i] = pv;
        continue;
      }
      for (let k = 0; k < 4; k++) op[i4 + k] = sp[p4 + k] * wp + sp[q4 + k] * wq + sp[r4 + k] * wr + sp[t4 + k] * wt;
      om[i] = sm[p] * wp + sm[q] * wq + sm[r] * wr + sm[t] * wt;
      if (sa) oa[i] = sa[p] * wp + sa[q] * wq + sa[r] * wr + sa[t] * wt;
    }
  }
  }
  const oldPhoto = doc.origData;
  doc.origData = O.photo;
  doc.mask = O.mask;
  doc.aiMask = sepAi ? O.ai : B.ai === B.mask ? O.mask : B.ai;
  s.curPhoto = O.photo;
  s.curMask = O.mask;
  doc.orig.getContext('2d').putImageData(new ImageData(O.photo, W, s.H), 0, 0, x0, y0, x1 - x0, y1 - y0);
  photoEdited(doc, oldPhoto, [x0, y0, x1, y1]); // only the slider's area changed
  requestSubject([x0, y0, x1, y1], !sculpt.dragging); // the background blur catches up on letting go
}

// ---- drag preview (Face / Body)
// Warping the full-size photo on every slider move is far too slow on a phone. While a slider is
// dragged, a screen-sized copy of the picture is warped instead and shown on a canvas laid over
// the photo; letting go does the real warp once and removes the cover.
let sculptCover = null;
function sculptPrevStart(s) {
  const r = view.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  const L = Math.max(r.left, 0), T = Math.max(r.top, 0), R = Math.min(r.right, vw), Bt = Math.min(r.bottom, vh);
  if (R - L < 4 || Bt - T < 4 || !r.width || !r.height) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.round((R - L) * dpr), ch = Math.round((Bt - T) * dpr);
  // view pixel -> cover pixel
  const kx = view.width / r.width, ky = view.height / r.height;
  const sx0 = (L - r.left) * kx, sy0 = (T - r.top) * ky, sw = (R - L) * kx, sh = (Bt - T) * ky;
  const snap = makeCanvas(cw, ch), sctx = snap.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(view, sx0, sy0, sw, sh, 0, 0, cw, ch);
  const src = sctx.getImageData(0, 0, cw, ch);
  // photo pixel -> cover pixel
  const t = makeCanvas(1, 1).getContext('2d');
  t.scale(cw / sw, ch / sh);
  t.translate(-sx0, -sy0);
  applySubjectTransform(t, s.doc, state.s, view.width, view.height);
  t.translate(-s.W / 2, -s.H / 2);
  const M = t.getTransform(), Mi = M.inverse();
  // the changed part, on the cover
  const [x0, y0, x1, y1] = s.region;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    const p = M.transformPoint(new DOMPoint(x, y));
    bx0 = Math.min(bx0, p.x); by0 = Math.min(by0, p.y); bx1 = Math.max(bx1, p.x); by1 = Math.max(by1, p.y);
  }
  bx0 = clamp(Math.floor(bx0), 0, cw); by0 = clamp(Math.floor(by0), 0, ch);
  bx1 = clamp(Math.ceil(bx1), 0, cw); by1 = clamp(Math.ceil(by1), 0, ch);
  if (bx1 - bx0 < 2 || by1 - by0 < 2) return null;
  // "Keep background still": the person mask and the filled-in background, sampled straight onto
  // the cover (no full-size copies: on a phone those take too much memory)
  let person = null, plate = null;
  if (s.keep) {
    const W = s.W, H = s.H, kp = s.keep.person, pl32 = new Uint32Array(s.keep.plate.buffer, s.keep.plate.byteOffset, W * H);
    person = new Uint8Array(cw * ch);
    plate = new Uint32Array(cw * ch);
    // only in the changed part (moved pixels come from inside it too)
    for (let y = by0; y < by1; y++) {
      for (let x = bx0; x < bx1; x++) {
        const X = (Mi.a * x + Mi.c * y + Mi.e) | 0, Y = (Mi.b * x + Mi.d * y + Mi.f) | 0;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const i = y * cw + x, j = Y * W + X;
        person[i] = kp[j];
        plate[i] = pl32[j];
      }
    }
  }
  let el = sculptCover;
  if (!el) {
    el = sculptCover = document.createElement('canvas');
    el.style.cssText = 'position:fixed;pointer-events:none;z-index:5;';
    document.body.append(el);
  }
  el.width = cw; el.height = ch;
  Object.assign(el.style, { left: L + 'px', top: T + 'px', width: R - L + 'px', height: Bt - T + 'px' });
  const ctx = el.getContext('2d');
  ctx.putImageData(src, 0, 0);
  el.hidden = false;
  const out = new ImageData(bx1 - bx0, by1 - by0);
  return { ctx, src: new Uint32Array(src.data.buffer), out, out32: new Uint32Array(out.data.buffer), cw, ch, M, Mi, box: [bx0, by0, bx1, by1], person, plate };
}

function sculptPrevDraw() {
  sculpt.prevRaf = 0;
  const kind = sculpt.rafKind, s = kind && sculpt.sess[kind];
  if (!s || s.doc !== state.doc) return;
  const P = s.prev || (s.prev = sculptPrevStart(s));
  s.dirty = true; // letting go draws the real change
  if (!P) { s.prev = null; return; } // photo not on screen: nothing to show until then
  const handles = sculptHandles(s, sculpt.values[kind]);
  const [bx0, by0, bx1, by1] = P.box, bw = bx1 - bx0, bh = by1 - by0;
  const { M, Mi, src, out32, cw, person, plate } = P;
  // for points on a coarse grid: where on the cover its colour comes from
  const G = 4, gw = Math.ceil(bw / G) + 2, gh = Math.ceil(bh / G) + 2;
  const Q = new Float32Array(gw * gh * 2);
  const pos = (gx, gy, X) => {
    const cx = bx0 + gx * G, cy = by0 + gy * G;
    X[0] = Mi.a * cx + Mi.c * cy + Mi.e;
    X[1] = Mi.b * cx + Mi.d * cy + Mi.f;
  };
  gridOffsets(handles, gw, gh, pos, (h) => { // the handle's box, on the cover, in grid steps
    const [a, b, c, d] = handleBox(h);
    let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
    for (const [x, y] of [[a, b], [c, b], [a, d], [c, d]]) {
      const u = M.a * x + M.c * y + M.e, v = M.b * x + M.d * y + M.f;
      u0 = Math.min(u0, u); v0 = Math.min(v0, v); u1 = Math.max(u1, u); v1 = Math.max(v1, v);
    }
    return [Math.floor((u0 - bx0) / G), Math.floor((v0 - by0) / G), Math.ceil((u1 - bx0) / G), Math.ceil((v1 - by0) / G)];
  }, s.free, Q);
  const X = [0, 0];
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      pos(gx, gy, X);
      const i = (gy * gw + gx) * 2, sx = X[0] + Q[i], sy = X[1] + Q[i + 1];
      Q[i] = M.a * sx + M.c * sy + M.e;
      Q[i + 1] = M.b * sx + M.d * sy + M.f;
    }
  }
  const Wm = cw - 1, Hm = P.ch - 1;
  for (let y = 0; y < bh; y++) {
    const gyf = y / G, gyi = gyf | 0, fy = gyf - gyi;
    for (let x = 0; x < bw; x++) {
      const gxf = x / G, gxi = gxf | 0, fx = gxf - gxi;
      const a = (gyi * gw + gxi) * 2, b = a + 2, c = a + gw * 2, d = c + 2;
      let qx = (Q[a] * (1 - fx) + Q[b] * fx) * (1 - fy) + (Q[c] * (1 - fx) + Q[d] * fx) * fy;
      let qy = (Q[a + 1] * (1 - fx) + Q[b + 1] * fx) * (1 - fy) + (Q[c + 1] * (1 - fx) + Q[d + 1] * fx) * fy;
      qx = qx < 0 ? 0 : qx > Wm - 1 ? Wm - 1 : qx;
      qy = qy < 0 ? 0 : qy > Hm - 1 ? Hm - 1 : qy;
      const xi = qx | 0, yi = qy | 0, ex = qx - xi, ey = qy - yi;
      const j = xi + yi * cw;
      // blend the 4 nearest pixels (smooth edges, no shimmer while dragging)
      const p0 = src[j], p1 = src[j + 1], p2 = src[j + cw], p3 = src[j + cw + 1];
      const w0 = (1 - ex) * (1 - ey), w1 = ex * (1 - ey), w2 = (1 - ex) * ey, w3 = ex * ey;
      const mix = ((((p0 & 255) * w0 + (p1 & 255) * w1 + (p2 & 255) * w2 + (p3 & 255) * w3) + 0.5) | 0)
        | ((((p0 >>> 8 & 255) * w0 + (p1 >>> 8 & 255) * w1 + (p2 >>> 8 & 255) * w2 + (p3 >>> 8 & 255) * w3) + 0.5) | 0) << 8
        | ((((p0 >>> 16 & 255) * w0 + (p1 >>> 16 & 255) * w1 + (p2 >>> 16 & 255) * w2 + (p3 >>> 16 & 255) * w3) + 0.5) | 0) << 16
        | ((((p0 >>> 24) * w0 + (p1 >>> 24) * w1 + (p2 >>> 24) * w2 + (p3 >>> 24) * w3) + 0.5) | 0) << 24;
      const i = (y + by0) * cw + x + bx0;
      if (!person) { out32[y * bw + x] = mix; continue; }
      // only the person moves; where it was, the filled-in background shows
      const al = person[j], pp = person[i];
      const still = pp > 8 ? plate[i] : src[i]; // same edge as the fill, so no outline
      out32[y * bw + x] = al > 127 ? mix : still;
    }
  }
  P.ctx.putImageData(P.out, bx0, by0);
}

function sculptPrevSchedule(kind) {
  sculpt.rafKind = kind;
  if (!sculpt.prevRaf) sculpt.prevRaf = requestAnimationFrame(sculptPrevDraw);
}
// The real picture is drawn: take the cover away.
function sculptPrevEnd() {
  if (sculptCover) sculptCover.hidden = true;
}

function sculptSchedule(kind) {
  sculpt.rafKind = kind;
  if (!sculpt.raf) sculpt.raf = requestAnimationFrame(sculptApply);
}

// A slider was let go: this becomes one undo step.
function sculptCommit(kind) {
  if (sculpt.raf) cancelAnimationFrame(sculpt.raf);
  if (sculpt.prevRaf) cancelAnimationFrame(sculpt.prevRaf);
  sculpt.dragging = false;
  const s0 = sculpt.sess[kind];
  const moved = sculpt.prevRaf || (s0 && s0.dirty);
  sculpt.prevRaf = 0;
  if (s0) { s0.prev = null; s0.dirty = false; }
  if (moved || sculpt.raf || (s0 && s0.rough) || (s0 && s0.out)) { sculpt.rafKind = kind; sculptApply(); } // final, smooth version
  sculpt.coverOff = true; // the cover goes once the real picture is drawn
  requestRender();
  const s = sculpt.sess[kind], doc = state.doc;
  if (!s || !doc) return;
  doc.origMean = meanColor(doc.origData);
  state.sel = null; // the photo changed, so an old selection no longer fits
  s.known.set(doc.origData, { mask: doc.mask, values: clone(sculpt.values[kind]) });
  if (s.keep && s.out?.person) keepRemember(doc, doc.origData, s.out.person);
  s.out = null; // the next change writes to fresh copies; this step stays in the undo history
  pushHistory();
  requestRender();
}

// ---- panel
function sculptSyncUI() {
  for (const kind of ['face', 'body']) {
    const v = sculpt.values[kind];
    for (const el of $$(`[data-sculpt^="${kind}."]`)) {
      const key = el.dataset.sculpt.split('.')[1], limb = el.dataset.limb;
      el.value = limb ? v[key + (sculpt.side[limb] === 'R' ? 'R' : 'L')] : v[key];
      updateOutput(el);
    }
    const ready = !!sculpt.sess[kind] && sculpt.sess[kind].doc === state.doc;
    $(`[data-sculpt-sliders="${kind}"]`).classList.toggle('off', !ready);
    $(`[data-sculpt-reset="${kind}"]`).disabled = !ready;
    const st = $(`[data-sculpt-status="${kind}"]`);
    const m = sculpt.marks[kind];
    let text, bad = false;
    if (!state.doc) text = 'Open a photo first.';
    else if (sculpt.error[kind]) { text = sculpt.error[kind]; bad = true; }
    else if (sculpt.detecting[kind]) text = `Finding the ${kind}…`;
    else if (ready) {
      text = kind === 'face' ? 'Face found. Move a slider: 0 means unchanged. Double-click a slider to reset it.'
        : 'Body found. Pick which arm or leg to change, or tap one on the photo. Left and Right mean sides of the photo.';
    } else if (m && m.doc === state.doc && !m.pts) {
      bad = true;
      text = kind === 'face' ? 'No face found. Try a photo where the face is clear and turned toward the camera.'
        : 'No body found. Try a photo where the shoulders and hips can be seen.';
    } else text = `Looking for the ${kind}…`;
    st.textContent = text;
    st.classList.toggle('err', bad);
    // Not ready yet (and nothing went wrong): grey out the whole panel and show a spinner on top.
    const notFound = m && m.doc === state.doc && !m.pts;
    const loading = !!state.doc && !ready && !sculpt.error[kind] && !notFound;
    const loader = $(`[data-sculpt-loader="${kind}"]`);
    loader.hidden = !loading;
    loader.closest('.pane').classList.toggle('sculptLoading', loading);
    if (loading) {
      loader.querySelector('p').textContent = sculpt.detecting[kind] ? `Finding the ${kind}…`
        : keepBg.busy ? 'Finding the person…'
        : `Loading ${kind} sliders…`;
      loader.querySelector('.firstBadge').hidden = !(sculpt.detecting[kind] && !sculpt.marks[kind]);
    }
  }
  const s = sculpt.sess.body;
  for (const b of $$('[data-limb][data-side]')) {
    b.classList.toggle('active', sculpt.side[b.dataset.limb] === b.dataset.side);
    // a side that wasn't found (hidden or cut off) can't be picked
    b.disabled = b.dataset.side !== 'both' && !!s && !s.rig.chains.some((c) => c.limb === b.dataset.limb && c.side === b.dataset.side);
  }
  const pick = $('#limbPick');
  if (pick) { pick.classList.toggle('active', sculpt.picking); pick.disabled = !s; }
}

function buildSculptUI() {
  for (const kind of ['face', 'body']) {
    const host = $(`[data-sculpt-sliders="${kind}"]`);
    if (kind === 'body') {
      const top = document.createElement('section');
      top.className = 'group';
      top.innerHTML = '<button class="obtn toggle" id="limbPick" title="Then tap an arm or leg on the photo">Tap an arm or leg on the photo</button>';
      host.before(top);
    }
    for (const [title, items] of SCULPT_SLIDERS[kind]) {
      const sec = document.createElement('section');
      sec.className = 'group';
      let html = `<h3>${title}</h3>`;
      const sideRow = new Set(); // one Both / Left / Right row per limb
      for (const [key, label, limb] of items) {
        if (limb && !sideRow.has(limb)) {
          sideRow.add(limb);
          html += `<div class="limbRow"><div class="seg">${[['both', 'Both'], ['L', 'Left'], ['R', 'Right']].map(([sd, t]) =>
            `<button data-limb="${limb}" data-side="${sd}" title="${sd === 'both' ? `Change both ${limb}s` : `Only the ${limb} on the ${t.toLowerCase()} side of the photo`}">${t}</button>`).join('')}</div></div>`;
        }
        html += `<label class="slider">${label} <output></output><input type="range" min="-100" max="100" value="0" data-sculpt="${kind}.${key}"${limb ? ` data-limb="${limb}"` : ''}></label>`;
      }
      sec.innerHTML = html;
      host.append(sec);
    }
  }
}

// Phones: with Adjust, Face or Body open, the bottom bar shows that panel's own sections (Light,
// Color, Film...) instead of the panel buttons, and the panel shows only the picked section.
// The style sheet does the swapping, so on computers nothing changes.
const SECT_ICONS = {
  adjust: ['sun', 'drop', 'film', 'detail', 'adjust'],
  face: ['s-hair', 's-forehead', 's-brows', 'eye', 's-nose', 's-mouth', 'face'],
  body: ['s-neck', 's-arm', 's-waist', 's-legs'],
};
const sections = {}; // panel -> { secs, btns, at }
let railX = 0; // how far the panel buttons were scrolled, to put them back
function setupSections() {
  for (const panel of Object.keys(SECT_ICONS)) {
    const pane = $(`[data-pane="${panel}"]`);
    const secs = $$(panel === 'adjust' ? '.group.fold' : '.sculptSliders > .group', pane);
    const set = sections[panel] = { secs, btns: [], at: 0 };
    secs.forEach((sec, i) => {
      sec.classList.add('sect');
      // the title's own words, without the Reset button inside it
      const name = [...sec.querySelector('h3').childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
      const b = document.createElement('button');
      b.className = 'sectBtn';
      b.innerHTML = `<svg class="ico"><use href="#i-${SECT_ICONS[panel][i]}"/></svg><span></span>`;
      b.lastChild.textContent = name.replace(' and ', ' & ');
      b.addEventListener('click', () => {
        set.at = i;
        syncSections(true);
        $('.panel').scrollTop = 0;
        b.scrollIntoView({ block: 'nearest', inline: 'center' });
      });
      $('.rail').append(b);
      set.btns.push(b);
    });
  }
}
function syncSections(open) {
  const rail = $('.rail'), now = open && sections[state.panel] ? state.panel : '';
  for (const [panel, set] of Object.entries(sections)) {
    set.btns.forEach((b, i) => {
      b.classList.toggle('on', panel === now);
      b.classList.toggle('active', i === set.at);
    });
    set.secs.forEach((sec, i) => sec.classList.toggle('picked', i === set.at));
  }
  // "Tap an arm or leg" only helps in the sections that have arm or leg sliders
  const body = sections.body;
  if (body) $('#limbPick').parentElement.classList.toggle('offSect', !body.secs[body.at].querySelector('[data-limb]'));
  const was = rail.dataset.sect || '';
  if (was === now) return;
  if (!was) railX = rail.scrollLeft;
  rail.dataset.sect = now;
  rail.scrollLeft = now ? 0 : railX;
}

function setupSculpt() {
  buildSculptUI();
  setupSections();
  for (const el of $$('[data-sculpt]')) {
    const [kind, key] = el.dataset.sculpt.split('.');
    el.addEventListener('input', () => {
      const s = sculptSession(kind);
      if (!s) { sculpt.dragging = false; sculptPrevEnd(); sculptPrepare(kind); return sculptSyncUI(); }
      const v = +el.value, limb = el.dataset.limb;
      if (limb) {
        if (sculpt.side[limb] !== 'R') sculpt.values[kind][key + 'L'] = v;
        if (sculpt.side[limb] !== 'L') sculpt.values[kind][key + 'R'] = v;
      } else sculpt.values[kind][key] = v;
      updateOutput(el);
      sculpt.dragging = true;
      sculptPrevSchedule(kind);
    });
    el.addEventListener('change', () => { if (sculpt.sess[kind]) sculptCommit(kind); sculptSyncUI(); });
    // Phones often drop a slider drag (the panel scrolls instead) and then send no "change":
    // the drag preview would stay over the photo and the edit would never be made. Finish it here.
    el.addEventListener('pointerdown', () => { sculpt.held = el; });
    el.addEventListener('dblclick', () => { el.value = 0; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); });
  }
  const dropped = () => setTimeout(() => { // after the slider's own "change", if any
    const el = sculpt.held;
    sculpt.held = null;
    if (!el || !sculpt.dragging) return;
    const kind = el.dataset.sculpt.split('.')[0];
    if (sculpt.sess[kind]) sculptCommit(kind);
    else { sculpt.dragging = false; sculptPrevEnd(); }
    sculptSyncUI();
  }, 0);
  for (const ev of ['pointerup', 'pointercancel', 'touchend', 'touchcancel']) document.addEventListener(ev, dropped, true);
  for (const b of $$('[data-limb][data-side]')) {
    b.addEventListener('click', () => { sculpt.side[b.dataset.limb] = b.dataset.side; sculpt.picking = false; sculptSyncUI(); requestRender(); });
  }
  $('#limbPick').addEventListener('click', () => {
    sculpt.picking = !sculpt.picking;
    if (sculpt.picking) toast('Now tap an arm or leg on the photo.');
    sculptSyncUI();
  });
  for (const b of $$('[data-sculpt-reset]')) {
    b.addEventListener('click', () => {
      const kind = b.dataset.sculptReset;
      if (!sculptSession(kind)) return;
      sculpt.values[kind] = sculptFill(kind, 0);
      sculptSchedule(kind);
      sculptCommit(kind);
      sculptSyncUI();
    });
  }
  // "Keep background still": a switch in Face and Body, a button in Reshape (all the same setting)
  for (const el of $$('[data-keep-bg]')) {
    el.addEventListener(el.type === 'checkbox' ? 'change' : 'click', () => {
      if (!state.doc) { keepSyncUI(); return toast('Open a photo first.', true); }
      setKeepBg(el.type === 'checkbox' ? el.checked : !keepBg.on);
    });
  }
  keepSyncUI();
  // opening the Face or Body panel finds the points
  for (const b of $$('[data-panel]')) {
    b.addEventListener('click', () => {
      sculpt.picking = false;
      if (state.panel === 'face' || state.panel === 'body') sculptPrepare(state.panel);
      requestRender();
    });
  }
  $('#panelClose').addEventListener('click', () => { sculpt.picking = false; requestRender(); });
  sculptSyncUI();
}

// After undo / redo, a new photo, or another tool changed the photo.
function sculptRefresh() {
  for (const kind of ['face', 'body']) if (sculpt.sess[kind]) sculptSession(kind);
  if (state.panel === 'face' || state.panel === 'body') sculptPrepare(state.panel);
  else sculptSyncUI();
}

// Tap on the photo to choose which arm or leg the sliders change.
function sculptPickAt(ip) {
  sculpt.picking = false;
  const s = sculptSession('body');
  if (!s) return sculptSyncUI();
  let best = null, bd = Infinity;
  for (const ch of s.rig.chains) {
    for (const g of ch.segs) {
      const d = vsub(g.b, g.a), L2 = vdot(d, d) || 1;
      const t = clamp(vdot(vsub(ip, g.a), d) / L2, 0, 1);
      const dist = vlen(vsub(ip, vlerp(g.a, g.b, t))) / g.R;
      if (dist < bd) { bd = dist; best = ch; }
    }
  }
  if (!best || bd > 4) toast('Tap closer to an arm or leg.', true);
  else {
    sculpt.side[best.limb] = best.side;
    toast(`Now changing only the ${best.side === 'L' ? 'left' : 'right'} ${best.limb}.`);
  }
  sculptSyncUI();
  requestRender();
}

// ---------------------------------------------------------------- start
$('#undoBtn').addEventListener('click', undo);
$('#redoBtn').addEventListener('click', redo);
$('#closePhotoBtn').addEventListener('click', closePhoto);
$('#rasterizeBtn').addEventListener('click', rasterize);
// Hold to see the whole original photo; let go to see the result again.
{
  const btn = $('#peekBtn');
  const setPeek = (on) => {
    if (state.peek === on) return;
    state.peek = on;
    btn.classList.toggle('active', on);
    requestRender();
  };
  btn.addEventListener('pointerdown', (e) => {
    if (btn.disabled || !state.doc) return;
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    setPeek(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, () => setPeek(false));
  btn.addEventListener('contextmenu', (e) => e.preventDefault()); // long press on phones
  btn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setPeek(true); } });
  btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') setPeek(false); });
  btn.addEventListener('blur', () => setPeek(false));
}

setupPanel();
setupSculpt();
setupPointer();
setupOpen();
setupKeys();
setupTextAndCrop();
syncUI();
ai.start(state.aiQuality); // start downloading the AI model right away

// Offline support: keeps the app working without internet after the first visit.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// For testing in the browser console.
window.vistage = { state, openFile, runBatch, sculpt };
