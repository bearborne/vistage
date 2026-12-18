// AI worker: runs the background-removal model off the main thread,
// so the page never freezes while the AI is thinking.
import { AutoModel, AutoProcessor, RawImage, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1';

env.allowLocalModels = false; // always load the model from Hugging Face (then it is cached by the browser)

const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(self.navigator.userAgent);
// Phones: MODNet (Apache 2.0), made for people photos: 26 MB and far less memory than RMBG,
// which on a phone added up with the other AIs and closed the app.
// Computers: BRIA RMBG-1.4 (free for non-commercial use only), sharper on odd edges.
const MODEL_ID = isMobile ? 'Xenova/modnet' : 'briaai/RMBG-1.4';
const MODEL_NAME = isMobile ? 'MODNet' : 'RMBG-1.4';

let model = null;
let processor = null;
let options = [];   // list of [device, dtype] to try, best first
let optionIndex = 0;

async function getWebGPUAdapter() {
  try {
    if (!self.navigator.gpu) return null;
    return await self.navigator.gpu.requestAdapter();
  } catch {
    return null;
  }
}

// Decide which version of the model to use.
// fp32 = full quality (~176 MB), fp16 = same quality on GPU (~88 MB), q8 = smaller (~44 MB).
async function buildOptions(quality, wasmOnly) {
  const adapter = isMobile || wasmOnly ? null : await getWebGPUAdapter();
  const list = [];
  // MODNet is small, so always the full-quality version (q8 blurs a small model's edges).
  // Phones: processor only. Phone graphics cards could hang the AI forever (no answer, no error),
  // which left Remove background and Keep background still loading endlessly.
  if (isMobile) return [['wasm', 'fp32']];
  if (wasmOnly) { list.push(['wasm', 'q8']); return list; }
  if (adapter && quality !== 'fast') {
    list.push(['webgpu', adapter.features.has('shader-f16') ? 'fp16' : 'fp32']);
  }
  if (quality === 'best' || (quality === 'auto' && !isMobile)) list.push(['wasm', 'fp32']);
  list.push(['wasm', 'q8']);
  return list;
}

async function loadOption() {
  let lastErr = null;
  while (optionIndex < options.length) {
    const [device, dtype] = options[optionIndex];
    // Free the model that failed first: two models at once is too much memory for a phone.
    if (model) { try { await model.dispose(); } catch {} model = null; }
    try {
      model = await AutoModel.from_pretrained(MODEL_ID, {
        ...(isMobile ? {} : { config: { model_type: 'custom' } }),
        device,
        dtype,
        progress_callback: (p) => self.postMessage({ type: 'progress', ...p }),
      });
      return `${MODEL_NAME} on the ${device === 'webgpu' ? 'graphics card (WebGPU)' : 'processor (WASM)'}, ${dtype}`;
    } catch (err) {
      console.warn(`Could not load model on ${device}/${dtype}:`, err);
      lastErr = err;
      optionIndex++;
    }
  }
  const why = lastErr && (lastErr.message || String(lastErr));
  throw new Error('The background model could not be loaded in this browser.' + (why ? ` (${why.slice(0, 140)})` : ''));
}

async function load(quality, wasmOnly) {
  options = await buildOptions(quality, wasmOnly);
  optionIndex = 0;
  // MODNet brings its own settings (shortest side 512, keeps the photo's shape).
  processor = isMobile ? await AutoProcessor.from_pretrained(MODEL_ID) : await AutoProcessor.from_pretrained(MODEL_ID, {
    config: {
      do_normalize: true,
      do_pad: false,
      do_rescale: true,
      do_resize: true,
      image_mean: [0.5, 0.5, 0.5],
      feature_extractor_type: 'ImageFeatureExtractor',
      image_std: [1, 1, 1],
      resample: 2,
      rescale_factor: 0.00392156862745098,
      size: { width: 1024, height: 1024 },
    },
  });
  return loadOption();
}

// Smoothly resize the model's mask (1024x1024, or about 512 on the short side for MODNet) to the photo's size.
function resizeMask(src, sw, sh, dw, dh) {
  const out = new Uint8Array(dw * dh);
  const sx = sw / dw, sy = sh / dh;
  for (let y = 0; y < dh; y++) {
    let fy = (y + 0.5) * sy - 0.5;
    if (fy < 0) fy = 0;
    const y0 = Math.min(Math.floor(fy), sh - 1);
    const y1 = Math.min(y0 + 1, sh - 1);
    const wy = fy - y0;
    for (let x = 0; x < dw; x++) {
      let fx = (x + 0.5) * sx - 0.5;
      if (fx < 0) fx = 0;
      const x0 = Math.min(Math.floor(fx), sw - 1);
      const x1 = Math.min(x0 + 1, sw - 1);
      const wx = fx - x0;
      const top = src[y0 * sw + x0] * (1 - wx) + src[y0 * sw + x1] * wx;
      const bot = src[y1 * sw + x0] * (1 - wx) + src[y1 * sw + x1] * wx;
      const v = (top * (1 - wy) + bot * wy) * 255;
      out[y * dw + x] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
    }
  }
  return out;
}

// width x height: the small copy the page sent; outW x outH: the photo's real size (the mask's size).
async function predict(width, height, buffer, outW = width, outH = height) {
  const image = new RawImage(new Uint8ClampedArray(buffer), width, height, 4).rgb();
  const { pixel_values } = await processor(image);
  const { output } = await model({ input: pixel_values });
  let t = output;
  if (t.type !== 'float32') t = t.to('float32');
  const [, , mh, mw] = t.dims;
  // Some phone graphics cards give broken numbers (NaN) or an all-empty answer; that would make
  // the whole photo see-through. Then this throws, so the caller tries the next option instead.
  const d = t.data;
  let max = 0;
  for (let i = 0; i < d.length; i++) {
    const v = d[i];
    if (v !== v) throw new Error('The AI gave broken numbers on this device.');
    if (v > max) max = v;
  }
  if (max < 0.05 && options[optionIndex]?.[0] === 'webgpu') throw new Error('The graphics card found nothing.');
  const out = resizeMask(d, mw, mh, outW, outH);
  cleanGhost(out, outW, outH);
  return out;
}

// Both models can leave the background faintly there (MODNet a few %, RMBG up to ~40% on plain
// walls), which showed as a see-through ghost of what was removed.
// 1. Faint parts far from the solid subject are background: gone. Hair and soft edges sit right
//    next to the solid part, so they stay.
// 2. Levels: below LO fully gone, above HI fully kept, soft between.
function cleanGhost(m, W, H) {
  const SOLID = 200, LO = 40, HI = 225, k = 255 / (HI - LO);
  const reach = Math.max(6, Math.round(Math.min(W, H) * 0.03)); // how far soft edges may stick out
  // distance (in pixels, roughly) to the nearest solid pixel: two passes, 3-4 chamfer
  const BIG = 1 << 30, d = new Int32Array(W * H);
  let solid = 0;
  for (let i = 0; i < m.length; i++) if (m[i] >= SOLID) { d[i] = 0; solid++; } else d[i] = BIG;
  if (solid) {
    for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) {
      let v = d[i];
      if (!v) continue;
      if (x > 0) v = Math.min(v, d[i - 1] + 3);
      if (y > 0) {
        v = Math.min(v, d[i - W] + 3);
        if (x > 0) v = Math.min(v, d[i - W - 1] + 4);
        if (x < W - 1) v = Math.min(v, d[i - W + 1] + 4);
      }
      d[i] = v;
    }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1, i = y * W + x; x >= 0; x--, i--) {
      let v = d[i];
      if (!v) continue;
      if (x < W - 1) v = Math.min(v, d[i + 1] + 3);
      if (y < H - 1) {
        v = Math.min(v, d[i + W] + 3);
        if (x < W - 1) v = Math.min(v, d[i + W + 1] + 4);
        if (x > 0) v = Math.min(v, d[i + W - 1] + 4);
      }
      d[i] = v;
    }
  }
  const far = reach * 3;
  for (let i = 0; i < m.length; i++) {
    const v = m[i];
    if (solid && d[i] > far) { m[i] = 0; continue; }
    m[i] = v <= LO ? 0 : v >= HI ? 255 : Math.round((v - LO) * k);
  }
}

let loading = null;

self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'load') {
    loading = load(m.quality, m.wasmOnly);
    try {
      const info = await loading;
      self.postMessage({ type: 'ready', info });
    } catch (err) {
      self.postMessage({ type: 'load-error', message: err.message || String(err) });
    }
  } else if (m.type === 'run') {
    try {
      await loading;
      let mask;
      try {
        mask = await predict(m.width, m.height, m.buffer, m.outW, m.outH);
      } catch (err) {
        // The graphics card path failed: fall back to the next option and try once more.
        console.warn('Inference failed, trying a fallback:', err);
        optionIndex++;
        const info = await loadOption();
        self.postMessage({ type: 'ready', info });
        mask = await predict(m.width, m.height, m.buffer, m.outW, m.outH);
      }
      self.postMessage({ type: 'result', id: m.id, mask: mask.buffer }, [mask.buffer]);
    } catch (err) {
      self.postMessage({ type: 'error', id: m.id, message: err.message || String(err) });
    }
  }
};
