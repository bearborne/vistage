// "Erase & fill" AI worker: MI-GAN (Picsart AI Research, MIT license).
// Given a photo and a mask of what to remove, it paints in what was probably behind it.
import * as ort from 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.wasm.min.mjs';

ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
ort.env.wasm.numThreads = 1; // one thread: less memory, so it can start on phones

const MODEL_URL = 'https://huggingface.co/andraniksargsyan/migan/resolve/main/migan_pipeline_v2.onnx';
const CACHE_NAME = 'vistage-models';

let session = null;

// Download the model once, show progress, and keep it in the browser's cache.
async function fetchModel() {
  const cache = await caches.open(CACHE_NAME).catch(() => null);
  const hit = cache && (await cache.match(MODEL_URL));
  if (hit) return hit.arrayBuffer();
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`Could not download the fill model (error ${res.status}).`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    self.postMessage({ type: 'progress', loaded, total });
  }
  const bytes = new Uint8Array(loaded);
  let o = 0;
  for (const c of chunks) { bytes.set(c, o); o += c.length; }
  if (cache) cache.put(MODEL_URL, new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {});
  return bytes.buffer;
}

let loading = null;
async function load() {
  const buf = await fetchModel();
  session = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
}

// rgba: the photo crop (RGBA). hole: 255 where something should be removed.
async function inpaint(width, height, rgba, hole) {
  const n = width * height;
  const img = new Uint8Array(3 * n);
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    img[i] = rgba[i * 4];
    img[n + i] = rgba[i * 4 + 1];
    img[2 * n + i] = rgba[i * 4 + 2];
    mask[i] = hole[i] ? 0 : 255; // MI-GAN: 0 = fill this in, 255 = keep
  }
  const out = await session.run({
    image: new ort.Tensor('uint8', img, [1, 3, height, width]),
    mask: new ort.Tensor('uint8', mask, [1, 1, height, width]),
  });
  const r = out.result.data;
  const result = new Uint8ClampedArray(4 * n);
  for (let i = 0; i < n; i++) {
    result[i * 4] = r[i];
    result[i * 4 + 1] = r[n + i];
    result[i * 4 + 2] = r[2 * n + i];
    result[i * 4 + 3] = 255;
  }
  return result;
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    loading = loading || load();
    await loading;
    if (m.type === 'inpaint') {
      const result = await inpaint(m.width, m.height, new Uint8ClampedArray(m.rgba), new Uint8Array(m.hole));
      self.postMessage({ type: 'done', id: m.id, result: result.buffer }, [result.buffer]);
    } else {
      self.postMessage({ type: 'done', id: m.id });
    }
  } catch (err) {
    console.error(err);
    loading = null;
    self.postMessage({ type: 'error', id: m.id, message: err.message || String(err) });
  }
};
