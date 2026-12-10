// "Click to select" AI worker: SlimSAM (a small Segment Anything model, Apache 2.0 license).
// It looks at the photo once ("encode"), then every click turns into an object outline in a split second.
import { SamModel, AutoProcessor, RawImage, Tensor, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1';

env.allowLocalModels = false;

const MODEL_ID = 'Xenova/slimsam-50-uniform';
let model = null;
let processor = null;
let encoded = null; // { id, inputs, embeddings }

async function hasWebGPU() {
  try {
    return !!(self.navigator.gpu && (await self.navigator.gpu.requestAdapter()));
  } catch {
    return false;
  }
}

async function load() {
  const progress_callback = (p) => self.postMessage({ type: 'progress', ...p });
  processor = await AutoProcessor.from_pretrained(MODEL_ID);
  const choices = [];
  if (await hasWebGPU()) {
    choices.push({
      device: { vision_encoder: 'webgpu', prompt_encoder_mask_decoder: 'wasm' },
      dtype: { vision_encoder: 'fp16', prompt_encoder_mask_decoder: 'q8' },
    });
  }
  choices.push({ device: 'wasm', dtype: 'q8' });
  for (const c of choices) {
    try {
      model = await SamModel.from_pretrained(MODEL_ID, { ...c, progress_callback });
      return typeof c.device === 'string' ? 'processor (WASM)' : 'graphics card (WebGPU)';
    } catch (err) {
      console.warn('SlimSAM load failed, trying next option:', err);
    }
  }
  throw new Error('The selection model could not be loaded in this browser.');
}

let loading = null;

async function encode(id, width, height, buffer) {
  if (encoded && encoded.id === id) return;
  const image = new RawImage(new Uint8ClampedArray(buffer), width, height, 4).rgb();
  const inputs = await processor(image);
  const embeddings = await model.get_image_embeddings(inputs);
  encoded = { id, inputs, embeddings };
}

// points: [{ x, y, add }] with x, y from 0 to 1.
// Returns all three guesses (small part, bigger part, whole thing) as masks (0 or 255) at the photo's size, with their scores.
async function segment(points) {
  const { inputs, embeddings } = encoded;
  const reshaped = inputs.reshaped_input_sizes[0]; // [height, width]
  const coords = points.flatMap((p) => [p.x * reshaped[1], p.y * reshaped[0]]);
  const input_points = new Tensor('float32', coords, [1, 1, points.length, 2]);
  const input_labels = new Tensor('int64', points.map((p) => (p.add ? 1n : 0n)), [1, 1, points.length]);
  const { pred_masks, iou_scores } = await model({ ...embeddings, input_points, input_labels });
  const processed = await processor.post_process_masks(pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes);
  const m = processed[0]; // dims [1, 3, H, W]: three guesses
  const scores = Array.from(iou_scores.data);
  const [, n, H, W] = m.dims;
  const masks = [];
  for (let k = 0; k < n; k++) {
    const plane = m.data.subarray(k * W * H, (k + 1) * W * H);
    const out = new Uint8Array(W * H);
    for (let i = 0; i < out.length; i++) out[i] = plane[i] ? 255 : 0;
    masks.push(out);
  }
  return { masks, scores };
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      loading = loading || load();
      const info = await loading;
      self.postMessage({ type: 'ready', info });
    } else if (m.type === 'encode') {
      loading = loading || load();
      await loading;
      await encode(m.docId, m.width, m.height, m.buffer);
      self.postMessage({ type: 'encoded', id: m.id });
    } else if (m.type === 'segment') {
      const { masks, scores } = await segment(m.points);
      const buffers = masks.map((x) => x.buffer);
      self.postMessage({ type: 'segmented', id: m.id, masks: buffers, scores }, buffers);
    }
  } catch (err) {
    console.error(err);
    self.postMessage({ type: 'error', id: m.id, message: err.message || String(err) });
  }
};
