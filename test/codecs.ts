// Test-only PNG writer for any color type and row filter (the GIF and .aseprite readers are the exporter's own).
import { deflateSync } from "node:zlib";

export { aseComposite, type AseRead, type GifRead, readAseprite, readGif } from "../src/output/read.ts";

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): number[] {
  const body = [...type].map((c) => c.charCodeAt(0)).concat([...data]);
  const len = data.length;
  const crc = crc32(Uint8Array.from(body));
  return [len >>> 24, (len >>> 16) & 255, (len >>> 8) & 255, len & 255, ...body, crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255];
}

export interface RawPng {
  w: number;
  h: number;
  type: 0 | 2 | 3 | 4 | 6;
  depth?: number;
  /** Unfiltered scanline bytes, row by row. */
  rows: number[][];
  /** The filter of each row (0-4); default 0. */
  filters?: number[];
  palette?: number[];
  trns?: number[];
  interlace?: boolean;
}

export function writePng(p: RawPng): Uint8Array {
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[p.type];
  const depth = p.depth ?? 8;
  const bpp = Math.max(1, (channels * depth) / 8);
  const raw: number[] = [];
  p.rows.forEach((row, y) => {
    const f = p.filters?.[y] ?? 0;
    raw.push(f);
    row.forEach((v, i) => {
      const a = i >= bpp ? row[i - bpp] : 0;
      const b = y > 0 ? p.rows[y - 1][i] : 0;
      const c = i >= bpp && y > 0 ? p.rows[y - 1][i - bpp] : 0;
      const pa = Math.abs(b - c);
      const pb = Math.abs(a - c);
      const pc = Math.abs(a + b - 2 * c);
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      raw.push((v - [0, a, b, (a + b) >>> 1, paeth][f] + 256) & 255);
    });
  });
  const ihdr = [p.w >>> 24, (p.w >>> 16) & 255, (p.w >>> 8) & 255, p.w & 255, p.h >>> 24, (p.h >>> 16) & 255, (p.h >>> 8) & 255, p.h & 255, depth, p.type, 0, 0, p.interlace ? 1 : 0];
  // concatenated, not pushed with spread: a big image's data overflows the call stack as arguments
  const parts = [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], chunk("IHDR", Uint8Array.from(ihdr))];
  if (p.palette) parts.push(chunk("PLTE", Uint8Array.from(p.palette)));
  if (p.trns) parts.push(chunk("tRNS", Uint8Array.from(p.trns)));
  parts.push(chunk("IDAT", deflateSync(Uint8Array.from(raw))), chunk("IEND", new Uint8Array(0)));
  return Uint8Array.from(parts.flat());
}
