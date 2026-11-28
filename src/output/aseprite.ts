// .aseprite writer (docs/ase-file-specs.md), one asset per file: indexed with entries named by key (0 clear), RGBA over 255 colors.
// Layers: "drawing" and "outline" (if outlines changed pixels), or one per place() in a scene. An anim is one tag; cels are cropped.
import { rgbOf } from "../core/color.ts";
import type { Color } from "../core/model.ts";
import type { Built } from "../render/build.ts";
import { Raster } from "../render/raster.ts";
import { zlibDeflate } from "./deflate.ts";

class Bytes {
  private parts: number[] = [];
  u8(v: number) {
    this.parts.push(v & 0xff);
    return this;
  }
  u16(v: number) {
    return this.u8(v).u8(v >>> 8);
  }
  u32(v: number) {
    return this.u16(v & 0xffff).u16(v >>> 16);
  }
  zeros(n: number) {
    for (let i = 0; i < n; i++) this.u8(0);
    return this;
  }
  str(s: string) {
    const b = new TextEncoder().encode(s);
    this.u16(b.length);
    return this.raw(b);
  }
  raw(b: Uint8Array) {
    for (const v of b) this.parts.push(v);
    return this;
  }
  get length() {
    return this.parts.length;
  }
  done(): Uint8Array {
    return Uint8Array.from(this.parts);
  }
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

function chunk(type: number, body: Bytes): Uint8Array {
  return new Bytes().u32(6 + body.length).u16(type).raw(body.done()).done();
}

const DIRECTION = { forward: 0, reverse: 1, pingpong: 2 } as const;

/** The smallest box around the pixels that aren't clear, or none. */
function bounds(r: Raster): { x: number; y: number; w: number; h: number } | undefined {
  let [x0, y0, x1, y1] = [r.w, r.h, -1, -1];
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      if (r.data[y * r.w + x] === 0) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  return x1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** A frame as its layers: each place() of a scene; else the drawing (its body, centered) and what the outlines changed. */
function layers(b: Built, f: number): Raster[] {
  if (b.placed) {
    return b.placed.map((p) => {
      const r = new Raster(b.w, b.h);
      r.blit(p.frames[f].img, p.frames[f].x, p.frames[f].y);
      return r;
    });
  }
  const final = b.frames[f];
  const body = b.bodies[f];
  const pad = (final.w - body.w) / 2;
  const drawing = body.pad(pad);
  const outline = new Raster(final.w, final.h);
  let changed = false;
  for (let i = 0; i < final.data.length; i++) {
    if (final.data[i] !== drawing.data[i]) {
      outline.data[i] = final.data[i];
      changed = true;
    }
  }
  return changed ? [drawing, outline] : [drawing];
}

/** `colors[k]` is the color of index k + 1 and `keys[k]` its name. */
export function encodeAseprite(b: Built, colors: Color[], keys: string[]): Uint8Array {
  const indexed = colors.length <= 255;
  const perFrame = b.frames.map((_, f) => layers(b, f));
  const names = b.placed
    ? b.placed.map((p, i) => {
        const before = b.placed!.slice(0, i).filter((q) => q.asset === p.asset).length;
        return before ? `${p.asset} ${before + 1}` : p.asset;
      })
    : perFrame.some((l) => l.length > 1)
      ? ["drawing", "outline"]
      : ["drawing"];

  const frames: Uint8Array[] = perFrame.map((ls, f) => {
    const chunks: Uint8Array[] = [];
    if (f === 0) {
      // sRGB, no fixed gamma
      chunks.push(chunk(0x2007, new Bytes().u16(1).u16(0).u32(0).zeros(8)));
      const pal = new Bytes().u32(colors.length + 1).u32(0).u32(colors.length).zeros(8);
      pal.u16(0).u8(0).u8(0).u8(0).u8(0);
      colors.forEach((c, i) => pal.u16(1).u8(c >>> 24).u8(c >>> 16).u8(c >>> 8).u8(0xff).str(keys[i]));
      chunks.push(chunk(0x2019, pal));
      for (const name of names) chunks.push(chunk(0x2004, new Bytes().u16(3).u16(0).u16(0).u16(0).u16(0).u16(0).u8(255).zeros(3).str(name)));
      if (b.kind === "anim") {
        const tags = new Bytes().u16(1).zeros(8);
        tags.u16(0).u16(b.frames.length - 1).u8(DIRECTION[b.dir]).u16(b.loop ? 0 : 1).zeros(6).zeros(3).u8(0).str(b.name);
        chunks.push(chunk(0x2018, tags));
      }
    }
    ls.forEach((r, layer) => {
      const box = bounds(r);
      if (!box) return;
      const px = new Uint8Array(box.w * box.h * (indexed ? 1 : 4));
      for (let y = 0; y < box.h; y++) {
        for (let x = 0; x < box.w; x++) {
          const v = r.data[(box.y + y) * r.w + box.x + x];
          const i = y * box.w + x;
          if (indexed) px[i] = v;
          else if (v !== 0) {
            const c = colors[v - 1];
            px.set([...rgbOf(c), 0xff], i * 4);
          }
        }
      }
      chunks.push(chunk(0x2005, new Bytes().u16(layer).u16(box.x).u16(box.y).u8(255).u16(2).u16(0).zeros(5).u16(box.w).u16(box.h).raw(zlibDeflate(px))));
    });
    const size = 16 + chunks.reduce((n, c) => n + c.length, 0);
    return concat([new Bytes().u32(size).u16(0xf1fa).u16(Math.min(chunks.length, 0xffff)).u16(b.durations[f]).zeros(2).u32(chunks.length).done(), ...chunks]);
  });

  const total = 128 + frames.reduce((n, f) => n + f.length, 0);
  const header = new Bytes().u32(total).u16(0xa5e0).u16(b.frames.length).u16(b.w).u16(b.h).u16(indexed ? 8 : 32);
  // flags: layer opacity is valid; speed (deprecated, per-frame durations rule)
  header.u32(1).u16(b.durations[0]).u32(0).u32(0);
  header.u8(0).zeros(3).u16(colors.length + 1).u8(1).u8(1);
  header.u16(0).u16(0).u16(16).u16(16).zeros(84);
  return concat([header.done(), ...frames]);
}
