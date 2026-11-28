// Normal maps after Sprite Fusion's Sprite Normals: each island's height is a log rise from its edge plus its OKLab lightness,
// blurred; Sobel slopes give the normals. Clear pixels are (128, 128, 255, 0). OpenGL has green up; DirectX flips it.
import type { Color } from "../core/model.ts";
import { oklab } from "../core/oklab.ts";
import { connected, N8_ROWS } from "../core/regions.ts";
import type { Raster } from "../render/raster.ts";

export type NormalFormat = "opengl" | "directx";
export const NORMAL_FORMATS: NormalFormat[] = ["opengl", "directx"];

// Sprite Normals' defaults
const STRENGTH = 1.5;
const SHAPE_STRENGTH = 1.15;
const SHAPE_RADIUS = 4;
const SHAPE_SOFTNESS = 1.15;
const DETAIL_STRENGTH = 6;
const DETAIL_SCALE = 0.6;
/** Room around an island for the blurs and the 3x3 slopes. */
const PAD = Math.ceil(3 * Math.max(SHAPE_SOFTNESS, 2 * DETAIL_SCALE)) + 3;

/** Squared distances along one line to the nearest site (cost 0), by the lower envelope of parabolas. */
function envelope(f: Float64Array): Float64Array {
  const n = f.length;
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  let k = -1;
  for (let q = 0; q < n; q++) {
    if (f[q] === Infinity) continue;
    let s = -Infinity;
    while (k >= 0) {
      const p = v[k];
      s = (f[q] + q * q - (f[p] + p * p)) / (2 * (q - p));
      if (s > z[k]) break;
      k--;
    }
    k++;
    v[k] = q;
    z[k] = k === 0 ? -Infinity : s;
    z[k + 1] = Infinity;
  }
  for (let q = 0, j = 0; q < n; q++) {
    while (z[j + 1] < q) j++;
    d[q] = (q - v[j]) ** 2 + f[v[j]];
  }
  return d;
}

/** Euclidean distance from each inside pixel to the nearest outside one (0 outside). Exported for its test. */
export function distance(inside: Uint8Array, w: number, h: number): Float64Array {
  const out = new Float64Array(w * h);
  const row = new Float64Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) row[x] = inside[y * w + x] ? Infinity : 0;
    out.set(envelope(row), y * w);
  }
  const col = new Float64Array(h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) col[y] = out[y * w + x];
    const d = envelope(col);
    for (let y = 0; y < h; y++) out[y * w + x] = Math.sqrt(d[y]);
  }
  return out;
}

/** A separable Gaussian blur; what falls outside the field counts as 0. */
function gaussian(f: Float64Array, w: number, h: number, sigma: number): Float64Array {
  if (sigma < 0.05) return f.slice();
  const r = Math.ceil(3 * sigma);
  const kernel = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / sigma) ** 2));
  const sum = kernel.reduce((a, b) => a + b, 0);
  const k = kernel.map((v) => v / sum);
  const across = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let i = -r; i <= r; i++) if (x + i >= 0 && x + i < w) v += k[i + r] * f[y * w + x + i];
      across[y * w + x] = v;
    }
  }
  const out = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let i = -r; i <= r; i++) if (y + i >= 0 && y + i < h) v += k[i + r] * across[(y + i) * w + x];
      out[y * w + x] = v;
    }
  }
  return out;
}

/** A blur over the island's own pixels only, so the clear around it doesn't darken it. */
function maskedGaussian(f: Float64Array, inside: Uint8Array, w: number, h: number, sigma: number): Float64Array {
  const weight = Float64Array.from(inside);
  const num = gaussian(f.map((v, i) => v * weight[i]), w, h, sigma);
  const den = gaussian(weight, w, h, sigma);
  return num.map((v, i) => (den[i] > 1e-8 ? v / den[i] : 0));
}

/** The frame's 8-connected islands of pixels that aren't clear, each as its pixels' indices. */
function islands(r: Raster): number[][] {
  const seen = new Uint8Array(r.w * r.h);
  const out: number[][] = [];
  const grid = { w: r.w, h: r.h };
  // pixel order within an island doesn't affect the output
  for (let start = 0; start < r.data.length; start++) {
    if (seen[start] || r.data[start] === 0) continue;
    out.push(connected(start, grid, N8_ROWS, seen, (i) => r.data[i] !== 0));
  }
  return out;
}

/** RGBA bytes, one normal per pixel of the frame. */
export function normalMap(frame: Raster, colors: Color[], format: NormalFormat = "opengl"): Uint8Array {
  const out = new Uint8Array(frame.w * frame.h * 4);
  for (let i = 0; i < frame.data.length; i++) out.set([128, 128, 255, 0], i * 4);
  const lightness = colors.map((c) => oklab(c)[0]);

  for (const island of islands(frame)) {
    let [x0, y0, x1, y1] = [frame.w, frame.h, 0, 0];
    for (const i of island) {
      const [x, y] = [i % frame.w, Math.floor(i / frame.w)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    const w = x1 - x0 + 1 + 2 * PAD;
    const h = y1 - y0 + 1 + 2 * PAD;
    const at = (i: number) => (Math.floor(i / frame.w) - y0 + PAD) * w + (i % frame.w) - x0 + PAD;
    const inside = new Uint8Array(w * h);
    const light = new Float64Array(w * h);
    let [low, high] = [1, 0];
    for (const i of island) {
      const l = lightness[frame.data[i] - 1];
      inside[at(i)] = 1;
      light[at(i)] = l;
      [low, high] = [Math.min(low, l), Math.max(high, l)];
    }
    // center the lightness so flat art stays flat
    for (const i of island) light[at(i)] -= (low + high) / 2;

    const shape = distance(inside, w, h).map((d) => SHAPE_STRENGTH * SHAPE_RADIUS * Math.log(1 + Math.max(d - 0.5, 0) / SHAPE_RADIUS));
    const height = gaussian(shape, w, h, SHAPE_SOFTNESS);
    const fine = maskedGaussian(light, inside, w, h, DETAIL_SCALE);
    const broad = maskedGaussian(light, inside, w, h, 2 * DETAIL_SCALE);
    for (let i = 0; i < height.length; i++) height[i] += DETAIL_STRENGTH * (0.7 * fine[i] + 0.3 * broad[i]);

    for (const i of island) {
      const c = at(i);
      const H = (dx: number, dy: number) => height[c + dy * w + dx];
      const sx = (H(1, -1) + 2 * H(1, 0) + H(1, 1) - H(-1, -1) - 2 * H(-1, 0) - H(-1, 1)) / 8;
      const sy = (H(-1, 1) + 2 * H(0, 1) + H(1, 1) - H(-1, -1) - 2 * H(0, -1) - H(1, -1)) / 8;
      // image y runs down, OpenGL green up; float noise counts as 0 so symmetric shapes round evenly
      const flat = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
      const nx = -flat(sx) * STRENGTH;
      const ny = flat(format === "directx" ? -sy : sy) * STRENGTH;
      const len = Math.sqrt(nx * nx + ny * ny + 1);
      const byte = (v: number) => Math.round((v / len) * 127.5 + 127.5);
      out.set([byte(nx), byte(ny), byte(1), 255], i * 4);
    }
  }
  return out;
}
