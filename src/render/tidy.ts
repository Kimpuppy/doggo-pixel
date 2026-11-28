// The cleanup ops and the selout outline: rule fixes for generated pictures, each only in its region, each returning how many
// pixels it changed. The asset's edge sets what counts as outline: allowed keys ("kcC"), or selout (a step darker than the fill).
import { labDistance } from "../core/oklab.ts";
import { connected, N4 } from "../core/regions.ts";
import { inlineBy, outlineBy } from "./draw.ts";
import type { Raster } from "./raster.ts";

export type Region = [number, number, number, number];

/** An asset's edge: keys allowed on it (the first is the one close() draws), or selout. */
export type EdgeRule = { keys: Set<number>; line: number } | { selout: true };

/** A key's place in its ramp (dark to light), when it has one. */
export type RampOf = (v: number) => { ramp: number[]; pos: number } | undefined;

/** The cleanup ops' names. */
export const CLEANUP_OPS = ["close", "despeck", "unblend", "restrict", "bridge", "uniform", "mirror", "trim"];

/**
 * despeck merges a piece only off the silhouette's edge, when this share of the pixels round it are one key within SPECK_LIGHT
 * (OKLab lightness), so deliberate 1-2 px details stay.
 */
export const SPECK_RING = 0.75;
export const SPECK_LIGHT = 0.15;

/** The key a step darker than v in its ramp (v itself at the dark end, or with no ramp). */
export function darker(v: number, rampOf: RampOf): number {
  const info = rampOf(v);
  return info && info.pos > 0 ? info.ramp[info.pos - 1] : v;
}

/**
 * Whether pixel (x, y), touching the clear outside, is the outline its edge rule asks for: one of the keys, or for selout darker
 * than a pixel of its ramp behind it (a ramp's darkest, or one with none of its ramp behind, always passes).
 */
export function onEdge(r: Raster, x: number, y: number, rule: EdgeRule, rampOf: RampOf): boolean {
  const v = r.get(x, y);
  if ("keys" in rule) return rule.keys.has(v);
  const info = rampOf(v);
  if (!info || info.pos === 0) return true;
  let same = false;
  for (const [dx, dy] of N4) {
    const n = rampOf(r.get(x + dx, y + dy));
    if (!n || n.ramp !== info.ramp) continue;
    same = true;
    if (n.pos > info.pos) return true;
  }
  return !same;
}

/** A selout outline round the drawing (it grows by 1): each new pixel a step darker than what it outlines. */
export function seloutOutline(r: Raster, diagonals: boolean, rampOf: RampOf): Raster {
  return outlineBy(r, diagonals, (from) => darker(from, rampOf));
}

/** The drawing's edge pixels (next to clear or the canvas's border) each a step darker. */
export function seloutInline(r: Raster, rampOf: RampOf): Raster {
  return inlineBy(r, (own) => darker(own, rampOf));
}

const inRegion = ([x0, y0, w, h]: Region, x: number, y: number) => x >= x0 && y >= y0 && x < x0 + w && y < y0 + h;

/** Writes the changes (index, key) through set, so a watched pixel sees the op; how many changed. */
function apply(r: Raster, changes: [number, number][]): number {
  let n = 0;
  for (const [i, v] of changes) {
    if (r.data[i] === v) continue;
    r.set(i % r.w, Math.floor(i / r.w), v);
    n++;
  }
  return n;
}

/** Enclosed clear pieces (4-way) of up to GAP_KEEP pixels are meant gaps: left clear, not outlined (that drew black blobs). */
export const GAP_KEEP = 3;

/** 1 where a pixel is in a clear piece no 4-way path of clear pixels joins to the border, of GAP_KEEP pixels or fewer. */
export function smallGaps(r: Raster): Uint8Array {
  const gap = new Uint8Array(r.w * r.h);
  const seen = new Uint8Array(r.w * r.h);
  const grid = { w: r.w, h: r.h };
  for (let i = 0; i < r.w * r.h; i++) {
    if (r.data[i] !== 0 || seen[i]) continue;
    const piece = connected(i, grid, N4, seen, (k) => r.data[k] === 0);
    const open = piece.some((j) => {
      const [x, y] = [j % r.w, Math.floor(j / r.w)];
      return x === 0 || y === 0 || x === r.w - 1 || y === r.h - 1;
    });
    if (!open && piece.length <= GAP_KEEP) for (const j of piece) gap[j] = 1;
  }
  return gap;
}

/**
 * close(): a clear pixel next to fill that the edge rule wants outlined gets the outline (the rule's key, or a step darker).
 * It only adds, since clearing strips hair and horn tips; small enclosed gaps stay clear.
 */
export function close(r: Raster, region: Region, rule: EdgeRule, rampOf: RampOf): number {
  const changes: [number, number][] = [];
  const gaps = smallGaps(r);
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      if (r.get(x, y) !== 0 || !inRegion(region, x, y) || gaps[y * r.w + x]) continue;
      for (const [dx, dy] of N4) {
        const [px, py] = [x + dx, y + dy];
        const v = r.get(px, py);
        if (v === 0 || onEdge(r, px, py, rule, rampOf)) continue;
        changes.push([y * r.w + x, "keys" in rule ? rule.line : darker(v, rampOf)]);
        break;
      }
    }
  }
  return apply(r, changes);
}

/**
 * despeck(n): a one-key piece (4-way) of up to n pixels in the region, off the silhouette's edge, takes its ring's key (see
 * SPECK_RING); a lone fleck in the clear goes. `light` is a key's OKLab lightness.
 */
export function despeck(r: Raster, n: number, region: Region, light: (v: number) => number): number {
  const seen = new Uint8Array(r.w * r.h);
  const changes: [number, number][] = [];
  for (let i = 0; i < r.w * r.h; i++) {
    const v = r.data[i];
    if (v === 0 || seen[i]) continue;
    // a piece goes on across a tiled edge, as its ring is read
    const piece = connected(i, r, N4, seen, (k) => r.data[k] === v);
    const inside = piece.every((j) => inRegion(region, j % r.w, Math.floor(j / r.w)));
    if (!inside || piece.length > n) continue;
    const round = new Map<number, number>();
    const own = new Set(piece);
    let edge = false;
    let total = 0;
    for (const j of piece) {
      const [x, y] = [j % r.w, Math.floor(j / r.w)];
      for (const [dx, dy] of N4) {
        const k = r.index(x + dx, y + dy);
        if (k >= 0 && own.has(k)) continue;
        const u = k < 0 ? 0 : r.data[k];
        if (u === 0) edge = true;
        else {
          round.set(u, (round.get(u) ?? 0) + 1);
          total++;
        }
      }
    }
    let to = 0;
    let most = 0;
    for (const [u, c] of [...round].sort((a, b) => a[0] - b[0])) if (c > most) [to, most] = [u, c];
    if (total > 0 && (edge || most < total * SPECK_RING || Math.abs(light(v) - light(to)) >= SPECK_LIGHT)) continue;
    for (const j of piece) changes.push([j, to]);
  }
  return apply(r, changes);
}

/** Of these keys, the first whose color is nearest p (`lab` is a key's OKLab color): unblend's and restrict's pick. */
function nearestKey(p: [number, number, number], keys: number[], lab: (v: number) => [number, number, number]): number {
  let best = keys[0];
  let d = Infinity;
  for (const u of keys) {
    const e = labDistance(p, lab(u));
    if (e < d) [best, d] = [u, e];
  }
  return best;
}

/**
 * unblend(n): a one-key piece (4-way) of up to n pixels in the region, off the edge, between two or more keys and within their
 * lightness range, takes the nearest: a blurred border pixel. Hand anti-aliasing goes too, so not for finished art. `lab` is OKLab.
 */
export function unblend(r: Raster, n: number, region: Region, lab: (v: number) => [number, number, number]): number {
  const seen = new Uint8Array(r.w * r.h);
  const changes: [number, number][] = [];
  for (let i = 0; i < r.w * r.h; i++) {
    const v = r.data[i];
    if (v === 0 || seen[i]) continue;
    // the piece goes on across a tiled edge
    const piece = connected(i, r, N4, seen, (k) => r.data[k] === v);
    const inside = piece.every((j) => inRegion(region, j % r.w, Math.floor(j / r.w)));
    // what is round the piece: the clear (or off the canvas), and the other keys
    let edge = false;
    const round = new Set<number>();
    for (const j of piece) {
      const [x, y] = [j % r.w, Math.floor(j / r.w)];
      for (const [dx, dy] of N4) {
        const k = r.index(x + dx, y + dy);
        const u = k < 0 ? 0 : r.data[k];
        if (u === 0) edge = true;
        else if (u !== v) round.add(u);
      }
    }
    if (!inside || edge || piece.length > n || round.size < 2) continue;
    const [l] = lab(v);
    const ls = [...round].map((u) => lab(u)[0]);
    if (l > Math.max(...ls) || l < Math.min(...ls)) continue;
    const to = nearestKey(lab(v), [...round].sort((a, b) => a - b), lab);
    for (const j of piece) changes.push([j, to]);
  }
  return apply(r, changes);
}

/** restrict(region, keys): a drawn pixel in the region not in `allowed` takes the nearest allowed key. `lab` is OKLab. */
export function restrict(r: Raster, inside: (i: number) => boolean, allowed: number[], lab: (v: number) => [number, number, number]): number {
  const to = new Map<number, number>();
  const changes: [number, number][] = [];
  for (let i = 0; i < r.w * r.h; i++) {
    const v = r.data[i];
    if (v === 0 || allowed.includes(v) || !inside(i)) continue;
    if (!to.has(v)) to.set(v, nearestKey(lab(v), allowed, lab));
    changes.push([i, to.get(v)!]);
  }
  return apply(r, changes);
}

/** bridge(key, n): a gap of n pixels or fewer between two pixels of key on a row or a column, all drawn and none of key, takes key. */
export function bridge(r: Raster, key: number, n: number, region: Region): number {
  const changes: [number, number][] = [];
  const [x0, y0, w, h] = region;
  const scan = (len: number, at: (k: number) => number) => {
    let last = -1;
    for (let k = 0; k < len; k++) {
      const i = at(k);
      if (i < 0) continue;
      const v = r.data[i];
      if (v === key) {
        const gap = last >= 0 ? k - last - 1 : 0;
        if (gap >= 1 && gap <= n) {
          let drawn = true;
          for (let g = last + 1; g < k; g++) if (r.data[at(g)] === 0) drawn = false;
          if (drawn) for (let g = last + 1; g < k; g++) changes.push([at(g), key]);
        }
        last = k;
      } else if (v === 0) last = -1;
    }
  };
  const cell = (x: number, y: number) => (x >= 0 && y >= 0 && x < r.w && y < r.h ? y * r.w + x : -1);
  for (let y = y0; y < y0 + h; y++) scan(w, (k) => cell(x0 + k, y));
  for (let x = x0; x < x0 + w; x++) scan(h, (k) => cell(x, y0 + k));
  return apply(r, changes);
}

/** uniform(rows | cols): each row (or column) of the region, its drawn pixels in the key most of them have. */
export function uniform(r: Raster, region: Region, dir: "rows" | "cols"): number {
  const changes: [number, number][] = [];
  const [x0, y0, w, h] = region;
  const lines = dir === "rows" ? h : w;
  const len = dir === "rows" ? w : h;
  for (let a = 0; a < lines; a++) {
    const cells: number[] = [];
    for (let b = 0; b < len; b++) {
      const [x, y] = dir === "rows" ? [x0 + b, y0 + a] : [x0 + a, y0 + b];
      if (x >= 0 && y >= 0 && x < r.w && y < r.h && r.get(x, y) !== 0) cells.push(y * r.w + x);
    }
    const count = new Map<number, number>();
    for (const i of cells) count.set(r.data[i], (count.get(r.data[i]) ?? 0) + 1);
    let to = 0;
    let most = 0;
    for (const [u, c] of [...count].sort((p, q) => p[0] - q[0])) if (c > most) [to, most] = [u, c];
    for (const i of cells) changes.push([i, to]);
  }
  return apply(r, changes);
}

/** mirror(x | y): the region's left (or top) half copied over its right (or bottom) half, flipped. */
export function mirror(r: Raster, region: Region, axis: "x" | "y"): number {
  const changes: [number, number][] = [];
  const [x0, y0, w, h] = region;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (axis === "x" ? x >= Math.floor(w / 2) : y >= Math.floor(h / 2)) continue;
      const [tx, ty] = axis === "x" ? [x0 + w - 1 - x, y0 + y] : [x0 + x, y0 + h - 1 - y];
      if (tx < 0 || ty < 0 || tx >= r.w || ty >= r.h) continue;
      changes.push([ty * r.w + tx, r.get(x0 + x, y0 + y)]);
    }
  }
  return apply(r, changes);
}

/**
 * A knob: an opaque pixel with one opaque 4-neighbour (n). spur: a line pixel outlining nothing; bump: one px out from a straight
 * line; step: a step of a slanted line.
 */
export interface Knob {
  x: number;
  y: number;
  kind: "spur" | "bump" | "step";
  n: [number, number];
}

/** Whether a pixel is the edge rule's line: the outline key, or for selout its ramp's darkest or darker than a ramp px beside it. */
export function lineTest(r: Raster, rule: EdgeRule, rampOf: RampOf): (x: number, y: number) => boolean {
  if ("keys" in rule) return (x, y) => r.get(x, y) === rule.line;
  return (x, y) => {
    const info = rampOf(r.get(x, y));
    if (!info) return false;
    if (info.pos === 0) return true;
    return N4.some(([dx, dy]) => {
      const n = rampOf(r.get(x + dx, y + dy));
      return n !== undefined && n.ramp === info.ramp && n.pos > info.pos;
    });
  };
}

/** The knob at (x, y), if it is one. */
export function knobAt(r: Raster, x: number, y: number, isLine: (x: number, y: number) => boolean): Knob | undefined {
  if (r.get(x, y) === 0) return undefined;
  const nb = N4.filter(([dx, dy]) => r.get(x + dx, y + dy) !== 0);
  if (nb.length !== 1) return undefined;
  const [dx, dy] = nb[0];
  const n: [number, number] = [x + dx, y + dy];
  const across = [
    [dy, dx],
    [-dy, -dx],
  ].every(([p, q]) => isLine(n[0] + p, n[1] + q));
  return { x, y, kind: isLine(x, y) && isLine(n[0], n[1]) ? "spur" : across ? "bump" : "step", n };
}

/** Every knob of the picture, row by row. */
export function knobs(r: Raster, isLine: (x: number, y: number) => boolean): Knob[] {
  const out: Knob[] = [];
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const k = knobAt(r, x, y, isLine);
      if (k) out.push(k);
    }
  }
  return out;
}

/** trim for one knob: a spur goes; a bump goes and its neighbour becomes line (lineFor). Steps are the caller's to refuse. */
export function trimKnob(r: Raster, k: Knob, isLine: (x: number, y: number) => boolean, lineFor: (v: number) => number): number {
  const changes: [number, number][] = [[k.y * r.w + k.x, 0]];
  if (k.kind === "bump" && !isLine(k.n[0], k.n[1])) changes.push([r.index(k.n[0], k.n[1]), lineFor(r.get(k.n[0], k.n[1]))]);
  return apply(r, changes);
}

/** A region as [x, y, w, h], the canvas when not given. */
export function regionOf(v: unknown, r: Raster): Region | undefined {
  if (v === undefined) return [0, 0, r.w, r.h];
  return Array.isArray(v) && v.length === 4 && v.every((n) => Number.isInteger(n)) ? (v as Region) : undefined;
}
