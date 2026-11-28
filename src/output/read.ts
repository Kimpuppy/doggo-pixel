// Readers for exported GIF (each frame as shown, on the first and second loop) and .aseprite (header, palette, layers, tags, cels).
// dgpx_export and the tests read written files back with them.
import { inflateSync } from "node:zlib";
import { colorOf } from "../core/color.ts";

export interface GifRead {
  w: number;
  h: number;
  colors: number[][];
  loops: boolean;
  /** Each frame: its indices, and the colour table they index, its own or the global one. */
  frames: { indices: number[]; rect: [number, number, number, number]; delayCs: number; transparent: number | undefined; disposal: number; colors: number[][] }[];
  /** What a viewer shows after each frame, before disposal: each px 0 clear, else 1 + its 0xrrggbb. */
  shown: number[][];
  /** The same on the second loop, drawn over what the first left. */
  again: number[][];
}

export function readGif(bytes: Uint8Array): GifRead {
  let at = 0;
  const u8 = () => bytes[at++];
  const u16 = () => bytes[at++] | (bytes[at++] << 8);
  const header = String.fromCharCode(...bytes.subarray(0, 6));
  if (header !== "GIF89a") throw new Error(`header ${header}`);
  at = 6;
  const w = u16();
  const h = u16();
  const packed = u8();
  u8();
  u8();
  const colors: number[][] = [];
  if (packed & 0x80) for (let i = 0; i < 1 << ((packed & 7) + 1); i++) colors.push([u8(), u8(), u8()]);
  const out: GifRead = { w, h, colors, loops: false, frames: [], shown: [], again: [] };
  const canvas = new Array<number>(w * h).fill(0);
  const play = (f: GifRead["frames"][number]) => {
    const [fx, fy, fw, fh] = f.rect;
    f.indices.forEach((v, i) => {
      if (v === f.transparent) return;
      if (f.colors[v] === undefined) throw new Error(`a frame uses index ${v}, past its ${f.colors.length}-entry color table`);
      const [r, g, b] = f.colors[v];
      canvas[(fy + Math.floor(i / fw)) * w + fx + (i % fw)] = 1 + ((r << 16) | (g << 8) | b);
    });
    const seen = [...canvas];
    if (f.disposal === 2) for (let y = fy; y < fy + fh; y++) canvas.fill(0, y * w + fx, y * w + fx + fw);
    return seen;
  };
  let gce = { delayCs: 0, transparent: undefined as number | undefined, disposal: 0 };
  const subBlocks = () => {
    const data: number[] = [];
    for (let n = u8(); n > 0; n = u8()) for (let i = 0; i < n; i++) data.push(u8());
    return data;
  };
  for (;;) {
    const b = u8();
    if (b === 0x3b) {
      out.again = out.frames.map(play);
      return out;
    }
    if (b === 0x21) {
      const label = u8();
      const data = subBlocks();
      if (label === 0xf9) gce = { delayCs: data[1] | (data[2] << 8), transparent: data[0] & 1 ? data[3] : undefined, disposal: (data[0] >> 2) & 7 };
      if (label === 0xff && String.fromCharCode(...data.slice(0, 11)) === "NETSCAPE2.0") out.loops = true;
    } else if (b === 0x2c) {
      const fx = u16();
      const fy = u16();
      const fw = u16();
      const fh = u16();
      const own = u8();
      const table = own & 0x80 ? Array.from({ length: 1 << ((own & 7) + 1) }, () => [u8(), u8(), u8()]) : colors;
      const minCode = u8();
      const indices = lzwDecode(subBlocks(), minCode, fw * fh);
      out.frames.push({ indices, rect: [fx, fy, fw, fh], ...gce, colors: table });
      out.shown.push(play(out.frames[out.frames.length - 1]));
    } else throw new Error(`unexpected block 0x${b.toString(16)}`);
  }
}

function lzwDecode(data: number[], minCode: number, count: number): number[] {
  const clear = 1 << minCode;
  const end = clear + 1;
  let size = minCode + 1;
  let dict: number[][] = [];
  const reset = () => {
    dict = Array.from({ length: end + 1 }, (_, i) => [i]);
    size = minCode + 1;
  };
  reset();
  const out: number[] = [];
  let pos = 0;
  const read = () => {
    let code = 0;
    for (let i = 0; i < size; i++, pos++) code |= ((data[pos >> 3] >> (pos & 7)) & 1) << i;
    return code;
  };
  let prev: number[] | undefined;
  while (pos + size <= data.length * 8) {
    const code = read();
    if (code === clear) {
      reset();
      prev = undefined;
      continue;
    }
    if (code === end) break;
    let entry: number[];
    if (code < dict.length) entry = dict[code];
    else if (code === dict.length && prev) entry = [...prev, prev[0]];
    else throw new Error(`bad LZW code ${code} at ${out.length}`);
    out.push(...entry);
    if (prev) {
      dict.push([...prev, entry[0]]);
      if (dict.length === 1 << size && size < 12) size++;
    }
    prev = entry;
  }
  if (out.length !== count) throw new Error(`decoded ${out.length} pixels, expected ${count}`);
  return out;
}

export interface AseRead {
  w: number;
  h: number;
  depth: number;
  transparent: number;
  palette: { rgba: number[]; name?: string }[];
  layers: { name: string; flags: number }[];
  tags: { from: number; to: number; dir: number; repeat: number; name: string }[];
  frames: { ms: number; cels: { layer: number; x: number; y: number; w: number; h: number; pixels: Uint8Array }[] }[];
}

export function readAseprite(bytes: Uint8Array): AseRead {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const u8 = () => bytes[at++];
  const u16 = () => ((at += 2), view.getUint16(at - 2, true));
  const u32 = () => ((at += 4), view.getUint32(at - 4, true));
  const str = () => {
    const n = u16();
    at += n;
    return new TextDecoder().decode(bytes.subarray(at - n, at));
  };
  if (u32() !== bytes.length) throw new Error("file size");
  if (u16() !== 0xa5e0) throw new Error("magic");
  const frameCount = u16();
  const out: AseRead = { w: u16(), h: u16(), depth: u16(), transparent: 0, palette: [], layers: [], tags: [], frames: [] };
  at = 28;
  out.transparent = u8();
  at = 128;
  for (let f = 0; f < frameCount; f++) {
    const start = at;
    const size = u32();
    if (u16() !== 0xf1fa) throw new Error(`frame ${f} magic`);
    u16();
    const frame: AseRead["frames"][number] = { ms: u16(), cels: [] };
    at += 2;
    const chunks = u32();
    for (let c = 0; c < chunks; c++) {
      const chunkStart = at;
      const chunkSize = u32();
      const type = u16();
      if (type === 0x2019) {
        const n = u32();
        const first = u32();
        const last = u32();
        at += 8;
        out.palette = Array.from({ length: n }, () => ({ rgba: [0, 0, 0, 0] }));
        for (let i = first; i <= last; i++) {
          const flags = u16();
          out.palette[i] = { rgba: [u8(), u8(), u8(), u8()], ...(flags & 1 ? { name: str() } : {}) };
        }
      } else if (type === 0x2004) {
        const flags = u16();
        at += 14;
        out.layers.push({ name: str(), flags });
      } else if (type === 0x2018) {
        const n = u16();
        at += 8;
        for (let i = 0; i < n; i++) {
          const [from, to, dir, repeat] = [u16(), u16(), u8(), u16()];
          at += 10;
          out.tags.push({ from, to, dir, repeat, name: str() });
        }
      } else if (type === 0x2005) {
        const layer = u16();
        const [x, y] = [view.getInt16(at, true), view.getInt16(at + 2, true)];
        at += 5;
        if (u16() !== 2) throw new Error("only compressed cels");
        at += 7;
        const [w, h] = [u16(), u16()];
        frame.cels.push({ layer, x, y, w, h, pixels: new Uint8Array(inflateSync(bytes.subarray(at, chunkStart + chunkSize))) });
      }
      at = chunkStart + chunkSize;
    }
    if (at !== start + size) throw new Error(`frame ${f} size`);
    out.frames.push(frame);
  }
  return out;
}

/** Each frame as Aseprite shows it: the visible layers' cels, bottom to top, as palette indices (or 0xRRGGBBAA). */
export function aseComposite(a: AseRead, hidden: string[] = []): number[][] {
  const bpp = a.depth / 8;
  return a.frames.map((f) => {
    const canvas = new Array<number>(a.w * a.h).fill(0);
    for (const cel of [...f.cels].sort((p, q) => p.layer - q.layer)) {
      if (hidden.includes(a.layers[cel.layer].name)) continue;
      for (let i = 0; i < cel.w * cel.h; i++) {
        const p = cel.pixels.subarray(i * bpp, (i + 1) * bpp);
        const v = bpp === 1 ? p[0] : p[3] === 0 ? 0 : colorOf(p[0], p[1], p[2], p[3]);
        if (v !== 0) canvas[(cel.y + Math.floor(i / cel.w)) * a.w + cel.x + (i % cel.w)] = v;
      }
    }
    return canvas;
  });
}
