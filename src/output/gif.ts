// Looping GIF89a previews: one global table (index 0 clear), or per-frame tables past 255 colors. Repeated frames merge;
// others store only the changed area.
// Drawing can't clear a pixel, so each frame picks the previous one's disposal: keep, restore its area, or (failing both) whole.
// Frame ends are rounded to 10 ms so the loop keeps its length; none is under GIF_MIN_CS.
import type { Color } from "../core/model.ts";
import type { Raster } from "../render/raster.ts";

type Rect = [number, number, number, number];

interface Planned {
  frame: Raster;
  ms: number;
  rect: Rect;
  /** 1: keep, 2: restore the frame's area to clear. */
  dispose: 1 | 2;
}

/** The smallest rectangle holding every index where `a` and `b` differ; undefined when they don't. */
function changed(a: Uint16Array, b: Uint16Array, w: number): Rect | undefined {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
  const h = a.length / w;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (a[i] === b[i]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? undefined : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

const union = (a: Rect, b: Rect): Rect => {
  const x = Math.min(a[0], b[0]);
  const y = Math.min(a[1], b[1]);
  return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y];
};

/** Whether a pixel drawn in `before` is clear in `after`, which drawing can't do. */
function clears(before: Uint16Array, after: Uint16Array): boolean {
  for (let i = 0; i < before.length; i++) if (before[i] !== 0 && after[i] === 0) return true;
  return false;
}

function same(a: Uint16Array, b: Uint16Array): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function cleared(canvas: Uint16Array, [x, y, rw, rh]: Rect, w: number): Uint16Array {
  const out = canvas.slice();
  for (let yy = y; yy < y + rh; yy++) out.fill(0, yy * w + x, yy * w + x + rw);
  return out;
}

/** The shortest frame a GIF holds, in hundredths: browsers play a shorter one as 100 ms. */
export const GIF_MIN_CS = 2;

/** Each run of identical frames merged into one, times added. */
export function mergeRepeats(frames: Raster[], delays: number[]): { frame: Raster; ms: number }[] {
  const merged: { frame: Raster; ms: number }[] = [];
  frames.forEach((frame, i) => {
    const last = merged[merged.length - 1];
    if (last && same(last.frame.data, frame.data)) last.ms += delays[i];
    else merged.push({ frame, ms: delays[i] });
  });
  return merged;
}

/** Each frame's time in hundredths from its rounded end, GIF_MIN_CS at least. */
export function centiseconds(ms: number[]): number[] {
  let end = 0;
  let at = 0;
  return ms.map((m) => {
    end += m;
    const cs = Math.max(GIF_MIN_CS, Math.round(end / 10) - at);
    at += cs;
    return cs;
  });
}

/** Merges repeated frames, then picks each frame's area and how the one before it is disposed. */
function plan(frames: Raster[], delays: number[]): Planned[] {
  const { w, h } = frames[0];
  const full: Rect = [0, 0, w, h];
  const merged = mergeRepeats(frames, delays);

  const out: Planned[] = [];
  let canvas: Uint16Array = new Uint16Array(w * h);
  for (const { frame, ms } of merged) {
    const prev = out[out.length - 1];
    let before = canvas;
    if (prev && clears(canvas, frame.data)) {
      const after = cleared(canvas, prev.rect, w);
      if (clears(after, frame.data)) {
        prev.rect = full;
        before = new Uint16Array(w * h);
      } else before = after;
      prev.dispose = 2;
    } else if (prev) prev.dispose = 1;
    out.push({ frame, ms, rect: changed(before, frame.data, w) ?? [0, 0, 1, 1], dispose: 2 });
    canvas = frame.data;
  }
  // the loop back to frame 0, drawn over what the last frame leaves
  const last = out[out.length - 1];
  const first = merged[0].frame.data;
  if (clears(canvas, first)) {
    last.dispose = 2;
    if (clears(cleared(canvas, last.rect, w), first)) last.rect = union(last.rect, changed(new Uint16Array(w * h), canvas, w)!);
  } else last.dispose = 1;
  return out;
}

// The LZW dictionary: an open-addressing hash table reused across frames; 4096 codes fill a quarter at most.
const DICT_SIZE = 1 << 14;
const dictKeys = new Int32Array(DICT_SIZE);
const dictCodes = new Uint16Array(DICT_SIZE);
const slot = (key: number) => {
  let at = Math.imul(key, 0x9e3779b1) >>> 18;
  while (dictKeys[at] !== -1 && dictKeys[at] !== key) at = (at + 1) & (DICT_SIZE - 1);
  return at;
};

/** LZW-compressed image data as GIF sub-blocks, for indices of `minCode` bits. */
function lzw(indices: Uint16Array, minCode: number): Uint8Array {
  const clear = 1 << minCode;
  const end = clear + 1;
  let out = new Uint8Array(Math.max(1024, indices.length));
  let n = 0;
  let bits = 0;
  let acc = 0;
  let size = minCode + 1;
  const emit = (code: number) => {
    acc |= code << bits;
    bits += size;
    while (bits >= 8) {
      if (n === out.length) {
        const more = new Uint8Array(out.length * 2);
        more.set(out);
        out = more;
      }
      out[n++] = acc & 0xff;
      acc >>>= 8;
      bits -= 8;
    }
  };
  dictKeys.fill(-1);
  let next = end + 1;
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = prefix * 4096 + k;
    const at = slot(key);
    if (dictKeys[at] === key) {
      prefix = dictCodes[at];
      continue;
    }
    emit(prefix);
    if (next < 4096) {
      dictKeys[at] = key;
      dictCodes[at] = next++;
      if (next > 1 << size && size < 12) size++;
    } else {
      emit(clear);
      dictKeys.fill(-1);
      next = end + 1;
      size = minCode + 1;
    }
    prefix = k;
  }
  emit(prefix);
  emit(end);
  const last = bits > 0 ? 1 : 0;
  const length = n + last;
  const blocks = new Uint8Array(length + Math.ceil(length / 255) + 1);
  let w = 0;
  for (let i = 0; i < length; i += 255) {
    const count = Math.min(255, length - i);
    blocks[w++] = count;
    for (let j = 0; j < count; j++) blocks[w++] = i + j < n ? out[i + j] : acc & 0xff;
  }
  blocks[w] = 0;
  return blocks;
}

/** `colors[k]` is the color of index k + 1. Delays are in ms; a GIF counts hundredths (see centiseconds). */
export function encodeGif(frames: Raster[], delays: number[], colors: Color[]): Uint8Array {
  // over 255 colours plus clear: a table per frame of the colours it draws
  const local = colors.length + 1 > 256;
  const { w, h } = frames[0];
  let bits = 1;
  while (1 << bits < (local ? 256 : colors.length + 1)) bits++;
  const bytes: number[] = [];
  const parts: Uint8Array[] = [];
  const u16 = (n: number) => bytes.push(n & 0xff, (n >> 8) & 0xff);

  bytes.push(...[..."GIF89a"].map((c) => c.charCodeAt(0)));
  u16(w);
  u16(h);
  /** A colour table of 2 ** n entries: clear first, then cs. */
  const table = (cs: Color[], n: number) => {
    for (let i = 0; i < 1 << n; i++) {
      const c = i === 0 || i > cs.length ? 0 : cs[i - 1];
      bytes.push(c >>> 24, (c >>> 16) & 0xff, (c >>> 8) & 0xff);
    }
  };
  if (local) bytes.push(((bits - 1) << 4), 0, 0);
  else {
    bytes.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);
    table(colors, bits);
  }
  bytes.push(0x21, 0xff, 0x0b, ...[..."NETSCAPE2.0"].map((c) => c.charCodeAt(0)), 0x03, 0x01, 0x00, 0x00, 0x00);

  const planned = plan(frames, delays);
  const cs = centiseconds(planned.map((p) => p.ms));
  for (const [i, { frame, rect, dispose }] of planned.entries()) {
    const [x, y, rw, rh] = rect;
    // graphic control: the disposal, transparent index 0
    bytes.push(0x21, 0xf9, 0x04, (dispose << 2) | 1);
    u16(cs[i]);
    bytes.push(0, 0);
    bytes.push(0x2c);
    u16(x);
    u16(y);
    u16(rw);
    u16(rh);
    const area = new Uint16Array(rw * rh);
    for (let yy = 0; yy < rh; yy++) area.set(frame.data.subarray((y + yy) * w + x, (y + yy) * w + x + rw), yy * rw);
    let minCode = Math.max(2, bits);
    if (local) {
      const used = [...new Set(area)].filter((v) => v !== 0).sort((a, c) => a - c);
      if (used.length > 255) throw new Error(`a GIF frame holds 255 colors and clear; frame ${i} draws ${used.length}`);
      const on = new Map(used.map((v, k) => [v, k + 1]));
      for (let k = 0; k < area.length; k++) area[k] = area[k] === 0 ? 0 : on.get(area[k])!;
      let n = 1;
      while (1 << n < used.length + 1) n++;
      bytes.push(0x80 | (n - 1));
      table(used.map((v) => colors[v - 1]), n);
      minCode = Math.max(2, n);
    } else bytes.push(0);
    bytes.push(minCode);
    parts.push(Uint8Array.from(bytes), lzw(area, minCode));
    bytes.length = 0;
  }
  bytes.push(0x3b);
  parts.push(Uint8Array.from(bytes));
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
