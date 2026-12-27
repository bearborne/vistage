// The photo math of the Adjust and Color panels. Used by the page (app.js) and, so that sliders and
// scrolling never wait for it, by the background helpers (adjust-worker.js).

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

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const cl01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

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

// Only the bright parts of a photo (for glows): 0 below light gray, up to 255 for pure white.
const brightPass = (L) => (L > 160 ? (L - 160) * 2.684 : 0);

// The Adjust sliders, applied to pixels. Used for the subject and for the background.
// src/out: RGBA bytes, W×H. alpha: mask for out's alpha, or null to keep src's alpha.
// gains: extra per-channel multipliers. blurOf(r): blurred brightness of src (for Sharpness/Structure).
const LIGHT_STRENGTH = 0.5;
function adjustPixels(src, out, alpha, W, H, x0, y0, x1, y1, adj, gains, colorEdit, blurOf, part = null) {
  // part: src is only a piece of a bigger photo (FW×FH) whose top left corner is at ox, oy
  const { ox = 0, oy = 0, FW = W, FH = H } = part || {};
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
  const big = Math.max(FW, FH);
  const glowH = hal ? blurOf(Math.max(2, Math.round(big / 70)), true) : null;
  const glowB = bloom ? blurOf(Math.max(3, Math.round(big / 35)), true) : null;
  const sharp = a.sharpness / 100, struct = a.structure / 100, grain = a.grain / 100;
  const blurS = sharp ? blurOf(1) : null;
  const blurL = struct || bril ? blurOf(Math.max(2, Math.round(big / 150))) : null;
  // Grain: size grows with the photo, so it looks the same on the small preview and the full picture
  const gType = a.grainType | 0;
  const gScale = (big / 1600) * (0.5 + (a.grainSize / 100) * 3.5) * (gType === 2 ? 2.2 : 1);
  // Relight: brightness falls off with distance from the light, about like a real lamp (1 / (1 + d²)).
  // Right next to the light it gets a little brighter; far away it goes almost black.
  const rl = a.relight / 100;
  const lx = a.lightX * FW - ox, ly = a.lightY * FH - oy;
  const lR = (0.08 + (a.lightSize / 100) * 0.9) * big, lR2 = 1 / (lR * lR);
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
        const gx = x + ox, gy = y + oy;
        const Lg = Math.max(0, Math.min(1, (0.299 * r + 0.587 * g + 0.114 * b) / 255));
        const mid = 0.25 + 3 * Lg * (1 - Lg); // film grain: strongest in the middle tones
        const amt = grain * 30;
        if (gType === 1) { // color film: each color has its own grain
          const k = amt * mid * 0.9;
          r += grainNoise(gx, gy, gScale, 1) * k; g += grainNoise(gx, gy, gScale, 2) * k; b += grainNoise(gx, gy, gScale, 3) * k;
        } else if (gType === 3) { // digital: sharp, even everywhere, a little color speckle
          const s = Math.max(1, gScale * 0.6);
          const n = grainHash((gx / s) | 0, (gy / s) | 0, 0) * amt * 0.8;
          r += n + grainHash((gx / s) | 0, (gy / s) | 0, 1) * amt * 0.25; g += n; b += n + grainHash((gx / s) | 0, (gy / s) | 0, 2) * amt * 0.25;
        } else { // film (fine, two layers) or soft clumps (bigger, smoother)
          const n = (gType === 2 ? grainNoise(gx, gy, gScale, 0) * 1.2
            : grainNoise(gx, gy, gScale, 0) * 0.75 + grainNoise(gx, gy, gScale * 0.5, 4) * 0.4) * amt * mid;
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

// How far (in pixels) the blurs these sliders need reach past a spot. 0 = no blur needed.
function blurReach(adj, W, H) {
  const big = Math.max(W, H), a = adj || {};
  let r = 0;
  if (a.sharpness) r = 1;
  if (a.structure || a.brilliance) r = Math.max(r, 2, Math.round(big / 150));
  if (a.halation) r = Math.max(r, 2, Math.round(big / 70));
  if (a.bloom) r = Math.max(r, 3, Math.round(big / 35));
  return r ? 3 * r + 2 : 0;
}

export { defaultAdjust, clamp, cl01, blurFloat, hexRgb, rgbToHsl, hslToRgb, makeColorEdit, brightPass, adjustPixels, lumBlur, blurReach };
