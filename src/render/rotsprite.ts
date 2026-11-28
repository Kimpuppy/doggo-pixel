// RotSprite (Xenowhirl's idea, our code): turns pixel art by any angle without blurring or new colors.
// The drawing is grown 8x by Scale2x, then each output pixel takes the key under its middle, turned back.
import { outline } from "./draw.ts";
import { Raster } from "./raster.ts";

/** The longest side a part may have to be turned (8x is kept in memory while it turns). */
export const ROT_MAX = 256;
const SCALE = 8;

/** Scale2x (EPX): each pixel becomes 2x2, taking a neighbor's key where two neighbors agree. */
function scale2x(r: Raster): Raster {
  const out = new Raster(r.w * 2, r.h * 2);
  const at = (x: number, y: number) => r.data[Math.min(r.h - 1, Math.max(0, y)) * r.w + Math.min(r.w - 1, Math.max(0, x))];
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const p = at(x, y);
      const [a, b, c, d] = [at(x, y - 1), at(x + 1, y), at(x - 1, y), at(x, y + 1)];
      const o = 2 * y * out.w + 2 * x;
      out.data[o] = c === a && c !== d && a !== b ? a : p;
      out.data[o + 1] = a === b && a !== c && b !== d ? b : p;
      out.data[o + out.w] = d === c && d !== b && c !== a ? c : p;
      out.data[o + out.w + 1] = b === d && b !== a && d !== c ? d : p;
    }
  }
  return out;
}

/** The drawing 8 times as big: Scale2x three times. */
function grown(r: Raster): Raster {
  let big = r;
  for (let i = 0; i < 3; i++) big = scale2x(big);
  return big;
}

/** The index in `r` of the pixel under (bx, by) of its 8x drawing (a neighbor where Scale2x took its key); none where clear. */
function sourceAt(r: Raster, big: Raster, bx: number, by: number): number | undefined {
  if (bx < 0 || by < 0 || bx >= big.w || by >= big.h) return undefined;
  const v = big.data[by * big.w + bx];
  if (v === 0) return undefined;
  const [ox, oy] = [Math.floor(bx / SCALE), Math.floor(by / SCALE)];
  const near = [[0, 0], [0, -1], [1, 0], [-1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].find(([ax, ay]) => r.get(ox + ax, oy + ay) === v) ?? [0, 0];
  return (oy + near[1]) * r.w + ox + near[0];
}

export interface Turned {
  img: Raster;
  /** Where the pivot is in img (pixel-edge coordinates, like an asset's pivot). */
  pivot: { x: number; y: number };
  /** For each pixel of img, the index of the pixel of the source it came from, or -1 where clear. */
  from: Int32Array;
}

/** `r` turned `deg` degrees clockwise about `pivot` (pixel-edge coordinates), cropped to the drawing, with the pivot's new place. */
export function rotSprite(r: Raster, deg: number, pivot: { x: number; y: number }): Turned {
  const rad = (deg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
  // the turned corners round the pivot, and the whole pixels that hold them
  const corners = [
    [0, 0],
    [r.w, 0],
    [0, r.h],
    [r.w, r.h],
  ].map(([x, y]) => [(x - pivot.x) * cos - (y - pivot.y) * sin, (x - pivot.x) * sin + (y - pivot.y) * cos]);
  const minX = Math.floor(pivot.x + Math.min(...corners.map((c) => c[0])) + 1e-9);
  const minY = Math.floor(pivot.y + Math.min(...corners.map((c) => c[1])) + 1e-9);
  const maxX = Math.ceil(pivot.x + Math.max(...corners.map((c) => c[0])) - 1e-9);
  const maxY = Math.ceil(pivot.y + Math.max(...corners.map((c) => c[1])) - 1e-9);
  const img = new Raster(maxX - minX, maxY - minY);
  const from = new Int32Array(img.w * img.h).fill(-1);

  const big = grown(r);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      // this pixel's middle, turned back round the pivot into the source
      const [dx, dy] = [minX + x + 0.5 - pivot.x, minY + y + 0.5 - pivot.y];
      const [sx, sy] = [pivot.x + dx * cos + dy * sin, pivot.y - dx * sin + dy * cos];
      const [bx, by] = [Math.floor(sx * SCALE), Math.floor(sy * SCALE)];
      const source = sourceAt(r, big, bx, by);
      if (source === undefined) continue;
      img.data[y * img.w + x] = big.data[by * big.w + bx];
      from[y * img.w + x] = source;
    }
  }
  return { img, pivot: { x: pivot.x - minX, y: pivot.y - minY }, from };
}

/**
 * `r` turned `deg` clockwise about `pivot`, laid with the pivot on `to` in a w x h picture without rounding to whole px.
 * Returns the covered cells as [cell, key, source index], as rotSprite's `from`.
 */
export function rotSpriteOnto(r: Raster, deg: number, pivot: { x: number; y: number }, to: { x: number; y: number }, w: number, h: number): [number, number, number][] {
  const rad = (deg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
  const corners = [
    [0, 0],
    [r.w, 0],
    [0, r.h],
    [r.w, r.h],
  ].map(([x, y]) => [to.x + (x - pivot.x) * cos - (y - pivot.y) * sin, to.y + (x - pivot.x) * sin + (y - pivot.y) * cos]);
  const [x0, x1] = [Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0])))), Math.min(w - 1, Math.ceil(Math.max(...corners.map((c) => c[0]))))];
  const [y0, y1] = [Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1])))), Math.min(h - 1, Math.ceil(Math.max(...corners.map((c) => c[1]))))];
  const big = grown(r);
  const out: [number, number, number][] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const [dx, dy] = [x + 0.5 - to.x, y + 0.5 - to.y];
      const [bx, by] = [Math.floor((pivot.x + dx * cos + dy * sin) * SCALE), Math.floor((pivot.y - dx * sin + dy * cos) * SCALE)];
      const source = sourceAt(r, big, bx, by);
      if (source === undefined) continue;
      out.push([y * w + x, big.data[by * big.w + bx], source]);
    }
  }
  return out;
}

/** `r` turned by quarter turns clockwise about `pivot`, moving every pixel so none is lost (RotSprite may lose some at 90). */
export function quarterTurn(r: Raster, quarters: number, pivot: { x: number; y: number }): Turned {
  let img = r;
  let p = { ...pivot };
  let from = Int32Array.from(r.data, (v, i) => (v !== 0 ? i : -1));
  for (let q = 0; q < (((quarters % 4) + 4) % 4); q++) {
    // as Raster.rot90: (x, y) goes to (h - 1 - y, x), a point (x, y) to (h - y, x)
    const next = new Int32Array(img.w * img.h);
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) next[x * img.h + (img.h - 1 - y)] = from[y * img.w + x];
    p = { x: img.h - p.y, y: p.x };
    img = img.rot90();
    from = next;
  }
  return { img, pivot: p, from };
}

/** Whether `deg` is a whole number of quarter turns. */
export const isQuarter = (deg: number) => Math.abs(deg / 90 - Math.round(deg / 90)) < 1e-9;

/** A part turned `deg` clockwise about `pivot`: by quarter turns when it is a multiple of 90 (exact), else by RotSprite. */
export function turnPart(r: Raster, deg: number, pivot: { x: number; y: number }): Turned & { exact: boolean } {
  if (isQuarter(deg)) return { ...quarterTurn(r, Math.round(deg / 90), pivot), exact: true };
  return { ...rotSprite(r, deg, pivot), exact: false };
}

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Tidies a redrawn outline of key `k`: removes spurs (clear on three sides) not against the fill, and in a 2x2 clump of outline,
 * edge pixels touching no other key.
 */
function tidy(img: Raster, k: number): void {
  const isClear = (x: number, y: number) => img.get(x, y) === 0;
  const spurs: number[] = [];
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (img.get(x, y) !== k) continue;
      const held = SIDES.filter(([dx, dy]) => !isClear(x + dx, y + dy));
      if (held.length <= 1 && held.every(([dx, dy]) => img.get(x + dx, y + dy) === k)) spurs.push(y * img.w + x);
    }
  }
  for (const i of spurs) img.data[i] = 0;
  const clumped: number[] = [];
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (img.get(x, y) !== k || !SIDES.some(([dx, dy]) => isClear(x + dx, y + dy))) continue;
      if (SIDES.some(([dx, dy]) => img.get(x + dx, y + dy) !== 0 && img.get(x + dx, y + dy) !== k)) continue;
      const inClump = [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([cx, cy]) =>
        [[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) => img.get(x + cx + dx, y + cy + dy) === k),
      );
      if (inClump) clumped.push(y * img.w + x);
    }
  }
  for (const i of clumped) img.data[i] = 0;
}

/**
 * Redraws the outline after a turn: key `k` pixels on the edge removed, then a tidied 1 px outline of `k` round the rest (the
 * canvas 1 px bigger). The new outline's `from` is -1.
 */
export function reline(t: Turned, k: number): Turned {
  const bare = t.img.clone();
  for (let y = 0; y < bare.h; y++) {
    for (let x = 0; x < bare.w; x++) {
      if (t.img.get(x, y) !== k) continue;
      if (SIDES.some(([dx, dy]) => t.img.get(x + dx, y + dy) === 0)) bare.set(x, y, 0);
    }
  }
  const img = outline(bare, k, false);
  tidy(img, k);
  const from = new Int32Array(img.w * img.h).fill(-1);
  for (let y = 0; y < bare.h; y++) for (let x = 0; x < bare.w; x++) if (bare.get(x, y) !== 0) from[(y + 1) * img.w + x + 1] = t.from[y * bare.w + x];
  return { img, pivot: { x: t.pivot.x + 1, y: t.pivot.y + 1 }, from };
}
