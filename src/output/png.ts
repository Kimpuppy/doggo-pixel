// PNG writer (indexed, index 0 clear; RGBA over 255 colors; our own deflate) and reader for png: parts
// (8-bit gray, RGB, gray+alpha, RGBA, indexed 1-8 bit; not interlaced).
import { inflateSync } from "node:zlib";
import { rgbaOf, rgbOf } from "../core/color.ts";
import type { Color } from "../core/model.ts";
import type { Raster } from "../render/raster.ts";
import { zlibDeflate } from "./deflate.ts";

const SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** `colors[k]` is the color of index k + 1 (index 0 is clear). */
export function encodePng(r: Raster, colors: Color[]): Uint8Array {
  const indexed = colors.length <= 255;
  const bpp = indexed ? 1 : 4;
  const raw = new Uint8Array(r.h * (1 + r.w * bpp));
  for (let y = 0; y < r.h; y++) {
    const row = y * (1 + r.w * bpp);
    for (let x = 0; x < r.w; x++) {
      const v = r.data[y * r.w + x];
      if (indexed) raw[row + 1 + x] = v;
      else if (v !== 0) {
        const c = colors[v - 1];
        raw.set(rgbaOf(c), row + 1 + x * 4);
      }
    }
  }
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, r.w);
  view.setUint32(4, r.h);
  ihdr[8] = 8;
  ihdr[9] = indexed ? 3 : 6;
  const parts = [SIGNATURE, chunk("IHDR", ihdr)];
  if (indexed) {
    const plte = new Uint8Array(3 * (colors.length + 1));
    colors.forEach((c, i) => plte.set(rgbOf(c), 3 * (i + 1)));
    // per-colour alpha (veil layers); otherwise only index 0 is transparent
    const alphas = colors.some((c) => (c & 0xff) !== 0xff) ? Uint8Array.of(0, ...colors.map((c) => c & 0xff)) : Uint8Array.of(0);
    parts.push(chunk("PLTE", plte), chunk("tRNS", alphas));
  }
  parts.push(chunk("IDAT", zlibDeflate(raw)), chunk("IEND", new Uint8Array(0)));
  return concat(parts);
}

/** RGBA bytes as they are (a normal map: data, not colors from the palette). */
export function encodeRgbaPng(w: number, h: number, rgba: Uint8Array): Uint8Array {
  const raw = new Uint8Array(h * (1 + w * 4));
  for (let y = 0; y < h; y++) raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (1 + w * 4) + 1);
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, w);
  view.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return concat([SIGNATURE, chunk("IHDR", ihdr), chunk("IDAT", zlibDeflate(raw)), chunk("IEND", new Uint8Array(0))]);
}

export interface Rgba {
  w: number;
  h: number;
  /** r, g, b, a for each pixel, row by row. */
  data: Uint8Array;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Throws a plain Error with a reason; the caller adds where the file was used. */
export function decodePng(bytes: Uint8Array): Rgba {
  if (bytes.length < 8 || SIGNATURE.some((b, i) => bytes[i] !== b)) throw new Error("not a PNG file");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let w = 0;
  let h = 0;
  let depth = 0;
  let type = 0;
  let palette: Uint8Array | undefined;
  let trns: Uint8Array | undefined;
  const idat: Uint8Array[] = [];
  for (let at = 8; at + 8 <= bytes.length; ) {
    const len = view.getUint32(at);
    const name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + len);
    if (name === "IHDR") {
      w = view.getUint32(at + 8);
      h = view.getUint32(at + 12);
      depth = data[8];
      type = data[9];
      if (data[12] !== 0) throw new Error("interlaced PNGs aren't read; save it without interlacing");
    } else if (name === "PLTE") palette = data;
    else if (name === "tRNS") trns = data;
    else if (name === "IDAT") idat.push(data);
    else if (name === "IEND") break;
    at += 12 + len;
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (channels === undefined) throw new Error(`PNG color type ${type} is not one this reads`);
  if (depth !== 8 && !(type === 3 && [1, 2, 4].includes(depth))) throw new Error(`${depth}-bit PNGs of color type ${type} aren't read; save it as 8-bit`);
  if (type === 3 && !palette) throw new Error("an indexed PNG without a palette");

  const raw = inflateSync(concat(idat));
  const stride = Math.ceil((w * channels * depth) / 8);
  const bpp = Math.max(1, (channels * depth) / 8);
  const rows = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? rows[y * stride + i - bpp] : 0;
      const b = y > 0 ? rows[(y - 1) * stride + i] : 0;
      const c = i >= bpp && y > 0 ? rows[(y - 1) * stride + i - bpp] : 0;
      const pred = [0, a, b, (a + b) >>> 1, paeth(a, b, c)][filter];
      if (pred === undefined) throw new Error(`PNG row ${y + 1} has filter ${filter}`);
      rows[y * stride + i] = (line[i] + pred) & 0xff;
    }
  }

  // without an alpha channel, tRNS names the one clear grey or colour, two bytes a sample (the first 0 at 8 bits)
  const samples = type === 0 ? 1 : type === 2 ? 3 : 0;
  const clear = trns && samples && trns.length >= 2 * samples && [0, 2, 4].slice(0, samples).every((k) => trns[k] === 0) ? [trns[1], trns[3], trns[5]] : undefined;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const p = y * stride + x * channels;
      if (type === 3) {
        const bit = x * depth;
        const idx = depth === 8 ? rows[y * stride + x] : (rows[y * stride + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
        out.set([palette![3 * idx], palette![3 * idx + 1], palette![3 * idx + 2], trns && idx < trns.length ? trns[idx] : 255], o);
      } else if (type === 0) out.set([rows[p], rows[p], rows[p], clear && rows[p] === clear[0] ? 0 : 255], o);
      else if (type === 4) out.set([rows[p], rows[p], rows[p], rows[p + 1]], o);
      else if (type === 2) out.set([rows[p], rows[p + 1], rows[p + 2], clear && rows[p] === clear[0] && rows[p + 1] === clear[1] && rows[p + 2] === clear[2] ? 0 : 255], o);
      else out.set(rows.subarray(p, p + 4), o);
    }
  }
  return { w, h, data: out };
}
