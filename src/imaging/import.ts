// An image into palette keys on its own pixel grid: each cell takes the key most of its inner pixels are nearest in OKLab.
// Returns a Raster of palette indices and a diagnosis of how far the grid can be trusted. A size asked for is cut exactly or
// shrunk to (shrink.ts); a base's key is kept where the cell reads as the same color.
import { colorOf, rgbAt, rgbOf } from "../core/color.ts";
import { labDistance, nearestLab, oklab, oklabDistance, RAMP_GAP_MIN } from "../core/oklab.ts";
import type { Color } from "../core/model.ts";
import { connected, N4, N8_ROWS } from "../core/regions.ts";
import { Raster } from "../render/raster.ts";
import { type AxisGrid, findGrid, fitCuts, type KeyMap, profiles } from "./grid.ts";
import { type Blocks, blocksOf, driftAt, edgeProfiles, lattice, rhythm } from "./period.ts";
import { reduceKeys } from "./reduce.ts";
import { shrink } from "./shrink.ts";
import type { Box } from "./compare.ts";

/** An image as RGBA bytes, row by row. */
export interface Rgba {
  w: number;
  h: number;
  data: Uint8Array;
}

export interface ImportOptions {
  /** Alpha from which a pixel counts as drawn (0-255). */
  alphaMin?: number;
  /** The cell size, when the grid isn't found or is found wrong. */
  pixel?: number;
  /** The grid outright, its cuts used as they are (nothing searched for or snapped to edges). */
  grid?: { x: AxisGrid; y: AxisGrid };
  /** The size asked for, in cells across and down; never enlarged past the image's blocks. */
  cells?: [number, number];
  /** Keys grouped by material (the palette's ramps, as indices): a shrink votes by material first. */
  ramps?: number[][];
  /** Cut at fixed steps without snapping to edges: `cells` cells, else cells of `pixel`, else of the measured blocks. */
  fixed?: boolean;
  /** At most this many keys. */
  maxKeys?: number;
  /** Clear the ground: cells of this key (true: the border's commonest) joined 4-way to the border, a same-key subject included. */
  background?: true | number;
  /** The image's ground color (e.g. dgpx_generate's magenta): pixels this close to it read as clear first. */
  groundColor?: Color;
  /** The base's keys at the asked size: a cell within RAMP_GAP_MIN of the base's color there takes the base's key. */
  base?: Raster;
}

/** A color the palette lacks: what the cells it covers looked like on average, and the key they got. */
export interface Missing {
  color: Color;
  /** The share of the drawing's pixels (cells' inner parts) in this color. */
  share: number;
  nearest: number;
  distance: number;
}

/** How the cuts were made and how far they can be trusted. */
export interface Diagnosis {
  /**
   * grid: given outright; fixed: fixed steps; given: the pixel given; pixels: already 1x; measured: the edges' block size;
   * asked: exactly the asked cells; searched: the edge search's guess.
   */
  method: "grid" | "fixed" | "given" | "pixels" | "measured" | "asked" | "searched";
  /** For a picture already at 1x: its colors, and the share of its runs (across and down) 1 px long. */
  onePx?: { colors: number; runs: number };
  /** The blocks measured before cutting (none when the image has no edges). */
  blocks?: Blocks;
  /** The size asked for and the cut's cells against it, across and down. */
  asked?: { cells: [number, number]; ratio: [number, number] };
  /** The cut's size when it was shrunk to the asked one, the outline key kept, and the cells of the dots kept. */
  shrunk?: { from: [number, number]; outline?: number; dots: [number, number][] };
  /** What to look at before trusting the cut, one sentence each. */
  warnings: string[];
}

export interface Imported {
  raster: Raster;
  x: AxisGrid;
  y: AxisGrid;
  diagnosis: Diagnosis;
  /** How far the cells' colors are from the keys they became, in OKLab. */
  error: { mean: number; max: number };
  /** Colors far from every key, grouped: keys to add before importing again. */
  missing: Missing[];
  /** The ground cleared: its key, cells, and pockets cleared or kept (with the nearest drawing key and its OKLab distance). */
  background?: { key: number; cleared: number; pockets: number; kept?: { pockets: number; cells: number; near: number; distance: number } };
  /** With a base of the result's size: the cells that took the base's key over one of the same color. */
  preferred?: number;
  /** With a base: the cells that took a key of the base's material, about as near as their own nearest. */
  materials?: number;
  /** Cells about as near a key of another material as to their nearest (not counted after a shrink), and where. */
  ambiguous?: { cells: number; at: Box[] };
}

/** The share of a cell's width left out on each side when it votes. */
const EDGE = 0.2;
/** Fixed cuts are flagged when blocks drift further than this share of a block between regions. */
const DRIFT_WARN = 0.25;
/** A cut this many times denser than asked loses one-cell details when shrunk. */
const DENSE_WARN = 1.3;
/** Blocks within this share of the asked cell are cut to exactly the asked count instead of shrunk. */
const ABOUT_ASKED = 0.1;
/** Blocks giving under this share of the asked cells aren't trusted: a structure's period gives 0.1-0.2, coarse drawing 0.5-0.9. */
const UNLIKELY = 0.3;
/**
 * No steady blocks, at most this many colors and this share of runs 1 px long: already 1x. Measured: 1x pixel art 14-21 colors
 * and 31-62%; generated 16,000-75,000 colors (67-69%); clean enlargements 9-15 colors and none.
 */
const ONE_PX_COLORS = 256;
const ONE_PX_RUNS = 0.2;

/** A picture's exact colors (drawn pixels) up to ONE_PX_COLORS + 1, and the share of its runs 1 px long. */
function onePx(img: Rgba, alphaMin: number): { colors: number; runs: number } {
  const at = (x: number, y: number) => {
    const o = (y * img.w + x) * 4;
    return img.data[o + 3] < alphaMin ? -1 : rgbAt(img.data, o);
  };
  const colors = new Set<number>();
  let [runs, ones] = [0, 0];
  const scan = (n: number, get: (i: number) => number) => {
    for (let i = 0; i < n; ) {
      const c = get(i);
      let j = i + 1;
      while (j < n && get(j) === c) j++;
      if (c >= 0) {
        runs++;
        if (j - i === 1) ones++;
        if (colors.size <= ONE_PX_COLORS) colors.add(c);
      }
      i = j;
    }
  };
  for (let y = 0; y < img.h; y++) scan(img.w, (x) => at(x, y));
  for (let x = 0; x < img.w; x++) scan(img.h, (y) => at(x, y));
  return { colors: colors.size, runs: runs ? ones / runs : 0 };
}
/** A ground this far (OKLab) from every used key is not the drawing's, so its enclosed pockets are cleared too. */
const DISTINCT = 0.25;
/** Keys under this share of the drawing (a fringe where ground and outline blur) don't count as used. */
const USED_SHARE = 0.005;
/** A cell takes the base's material when its key is at most this much farther (OKLab) than its nearest: noise, not a change. */
const MATERIAL_SLACK = 0.05;
/** A cell this close (OKLab) to a key of another material as to its nearest is ambiguous. */
const AMBIGUOUS = 0.02;
/** Pixels this close to a given ground color (RGB differences summed) are ground. */
const GROUND_NEAR = 60;
/** Over this (OKLab), a pixel's color is one the palette lacks. */
export const FAR = 0.1;
/** Of the colors the palette lacks: at most this many groups, each at least this share of the drawing. */
const MISSING_MAX = 4;
const MISSING_MIN = 0.01;
/** How many of its own colors an image is read in to find its edges. */
const OWN_COLORS = 32;
/** Two of an image's own colors closer than this (OKLab) are one. */
const OWN_APART = 0.08;

/** The mean color of a bin of pixels: [count, r, g, b sums]. */
const meanColor = ([n, r, g, b]: [number, number, number, number]): Color => colorOf(Math.round(r / n), Math.round(g / n), Math.round(b / n));

/** Each pixel's nearest of these colors (index + 1; 0 where clear), and how far it was, in OKLab. */
function fitTo(img: Rgba, alphaMin: number, labs: [number, number, number][]): { keys: Uint16Array; dist: Float32Array } {
  const nearest = new Map<number, [number, number]>();
  const keys = new Uint16Array(img.w * img.h);
  const dist = new Float32Array(img.w * img.h);
  for (let i = 0; i < keys.length; i++) {
    const o = i * 4;
    if (img.data[o + 3] < alphaMin) continue;
    const rgb = rgbAt(img.data, o);
    let hit = nearest.get(rgb);
    if (!hit) {
      // with no colors, index 1
      const [best, bestD] = nearestLab(oklab(((rgb << 8) | 0xff) >>> 0), labs);
      hit = [best || 1, bestD];
      nearest.set(rgb, hit);
    }
    [keys[i], dist[i]] = hit;
  }
  return { keys, dist };
}

/**
 * The image's own main colors: 4-bit bins, most used first, each kept only when apart from those kept. Edges are found on these,
 * not palette keys, so a color between two keys doesn't flip with noise inside a cell.
 */
function ownColors(img: Rgba, alphaMin: number): Color[] {
  const bins = new Map<number, [number, number, number, number]>();
  for (let o = 0; o < img.data.length; o += 4) {
    if (img.data[o + 3] < alphaMin) continue;
    const [r, g, b] = [img.data[o], img.data[o + 1], img.data[o + 2]];
    const bin = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const s = bins.get(bin) ?? [0, 0, 0, 0];
    bins.set(bin, [s[0] + 1, s[1] + r, s[2] + g, s[3] + b]);
  }
  const kept: { color: Color; lab: [number, number, number] }[] = [];
  for (const bin of [...bins.values()].sort((a, b) => b[0] - a[0])) {
    if (kept.length >= OWN_COLORS) break;
    const color = meanColor(bin);
    const lab = oklab(color);
    if (kept.every((k) => labDistance(k.lab, lab) > OWN_APART)) kept.push({ color, lab });
  }
  return kept.map((k) => k.color);
}

export function importImage(img: Rgba, colors: Color[], options: ImportOptions = {}): Imported | undefined {
  const alphaMin = options.alphaMin ?? 128;
  if (options.groundColor !== undefined) img = withoutGround(img, options.groundColor);
  const labs = colors.map(oklab);
  const { keys, dist } = fitTo(img, alphaMin, labs);
  const own = fitTo(img, alphaMin, ownColors(img, alphaMin).map(oklab)).keys;
  const cut = cutGrid(img, alphaMin, { w: img.w, h: img.h, data: own }, options);
  if (!cut) return undefined;
  const { grid, diagnosis } = cut;
  const { x, y } = grid;
  const out = new Raster(x.cuts.length - 1, y.cuts.length - 1);
  let errSum = 0;
  let errMax = 0;
  let drawn = 0;
  // inner pixels far from every key, binned by 4 bits a channel: [count, r, g, b sums]
  const farBins = new Map<number, [number, number, number, number]>();
  let inner = 0;
  // each cell's inner drawn pixels, summed: [r, g, b, count], for the materials below
  const sums = new Float64Array(out.w * out.h * 4);
  for (let cy = 0; cy < out.h; cy++) {
    for (let cx = 0; cx < out.w; cx++) {
      const [x0, x1, y0, y1] = [x.cuts[cx], x.cuts[cx + 1], y.cuts[cy], y.cuts[cy + 1]];
      // the inner part of the cell, at least one pixel
      const ix = Math.floor((x1 - x0) * EDGE);
      const iy = Math.floor((y1 - y0) * EDGE);
      const votes = new Map<number, number>();
      const far = new Map<number, number>();
      for (let py = y0 + iy; py < Math.max(y0 + iy + 1, y1 - iy); py++) {
        for (let px = x0 + ix; px < Math.max(x0 + ix + 1, x1 - ix); px++) {
          const i = py * img.w + px;
          votes.set(keys[i], (votes.get(keys[i]) ?? 0) + 1);
          far.set(keys[i], Math.max(far.get(keys[i]) ?? 0, dist[i]));
          if (keys[i] === 0) continue;
          inner++;
          const c = (cy * out.w + cx) * 4;
          sums[c] += img.data[i * 4];
          sums[c + 1] += img.data[i * 4 + 1];
          sums[c + 2] += img.data[i * 4 + 2];
          sums[c + 3]++;
          if (dist[i] > FAR) {
            const [r, g, b] = img.data.subarray(i * 4, i * 4 + 3);
            const bin = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
            const s = farBins.get(bin) ?? [0, 0, 0, 0];
            farBins.set(bin, [s[0] + 1, s[1] + r, s[2] + g, s[3] + b]);
          }
        }
      }
      let pick = 0;
      let most = -1;
      for (const [k, n] of [...votes].sort((a, b) => a[0] - b[0])) if (n > most) [pick, most] = [k, n];
      out.data[cy * out.w + cx] = pick;
      if (pick !== 0) {
        const d = far.get(pick)!;
        errSum += d;
        errMax = Math.max(errMax, d);
        drawn++;
      }
    }
  }

  // with maxKeys, the keys kept, so the base can't bring back merged-away keys
  let kept: Set<number> | undefined;
  const keeps = (v: number) => !kept || kept.has(v);
  if (options.maxKeys !== undefined) {
    const counts = new Map<number, number>();
    for (const v of out.data) if (v !== 0) counts.set(v, (counts.get(v) ?? 0) + 1);
    const map = reduceKeys(counts, colors, options.maxKeys);
    out.data.set(out.data.map((v) => (v === 0 ? 0 : map.get(v)!)));
    kept = new Set(map.values());
  }
  const background = options.background === undefined ? undefined : clearGround(out, options.background, colors);
  const missing = missingColors(farBins, inner, labs);
  let raster = out;
  if (options.cells) {
    const [aw, ah] = options.cells;
    const ratio: [number, number] = [out.w / aw, out.h / ah];
    diagnosis.asked = { cells: options.cells, ratio };
    if (out.w >= aw && out.h >= ah && (out.w > aw || out.h > ah)) {
      const s = shrink(out, aw, ah, colors, options.ramps);
      raster = s.raster;
      diagnosis.shrunk = { from: [out.w, out.h], ...(s.outline !== undefined ? { outline: s.outline } : {}), dots: s.dots };
      const most = Math.max(...ratio);
      if (most > DENSE_WARN) {
        diagnosis.warnings.push(`the image holds ${out.w}x${out.h} cells, ${most.toFixed(2)}x the asked ${aw}x${ah}: shrunk to it, which loses one-cell details this far (eyes, buckles); generating again at the asked size gives a cleaner result`);
      }
    } else if (out.w < aw || out.h < ah) {
      diagnosis.warnings.push(`the image holds fewer cells than asked (${out.w}x${out.h} for ${aw}x${ah}): its blocks are bigger than asked, so it is kept at its own size, not enlarged`);
    }
  }
  // the base's key where the cell's reads as the same color (base keys past the palette are skipped)
  const base = options.base;
  let preferred: number | undefined;
  if (base && base.w === raster.w && base.h === raster.h) {
    preferred = 0;
    for (let i = 0; i < raster.data.length; i++) {
      const [k, b] = [raster.data[i], base.data[i]];
      if (k !== 0 && b !== 0 && k !== b && b <= colors.length && keeps(b) && oklabDistance(colors[k - 1], colors[b - 1]) < RAMP_GAP_MIN) {
        raster.data[i] = b;
        preferred++;
      }
    }
  }
  // materials, on the cut's own cells: a cell about as near the base's material as its own nearest takes it;
  // cells about as near another material are reported
  const material = materialOf(options.ramps, colors.length);
  const labAt = (i: number): [number, number, number] | undefined => {
    const n = sums[i * 4 + 3];
    return n ? oklab(colorOf(Math.round(sums[i * 4] / n), Math.round(sums[i * 4 + 1] / n), Math.round(sums[i * 4 + 2] / n))) : undefined;
  };
  let materials: number | undefined;
  let ambiguous: Imported["ambiguous"];
  if (raster === out) {
    if (base && base.w === raster.w && base.h === raster.h) {
      materials = 0;
      for (let i = 0; i < raster.data.length; i++) {
        const [k, b] = [raster.data[i], base.data[i]];
        const p = labAt(i);
        if (!k || !b || b > colors.length || material[k] === material[b] || !p) continue;
        const dk = labDistance(p, labs[k - 1]);
        const [u, du] = nearestLab(p, labs, (v) => material[v] === material[b] && keeps(v));
        if (u && du - dk <= MATERIAL_SLACK) {
          raster.data[i] = u;
          materials++;
        }
      }
    }
    const loose: number[] = [];
    for (let i = 0; i < raster.data.length; i++) {
      const p = labAt(i);
      if (!raster.data[i] || !p) continue;
      const [k1, d1] = nearestLab(p, labs);
      const [k2, d2] = nearestLab(p, labs, (v) => material[v] !== material[k1]);
      if (k2 && d2 - d1 < AMBIGUOUS) loose.push(i);
    }
    ambiguous = { cells: loose.length, at: clusters(loose, raster.w, raster.h).slice(0, 3) };
  }
  return {
    raster,
    x,
    y,
    diagnosis,
    error: { mean: drawn ? errSum / drawn : 0, max: errMax },
    missing,
    ...(background ? { background } : {}),
    ...(preferred !== undefined ? { preferred } : {}),
    ...(materials !== undefined ? { materials } : {}),
    ...(ambiguous ? { ambiguous } : {}),
  };
}

/** Each key's material: the one ramp it is in, or its own (a key in no ramp, or a shared end such as an outline). */
function materialOf(ramps: number[][] | undefined, n: number): number[] {
  const count = new Map<number, number>();
  for (const r of ramps ?? []) for (const v of new Set(r)) count.set(v, (count.get(v) ?? 0) + 1);
  const out = Array.from({ length: n + 1 }, (_, v) => 1000 + v);
  (ramps ?? []).forEach((r, ri) => r.forEach((v) => count.get(v) === 1 && (out[v] = ri)));
  return out;
}

/** Cells (indices on a grid `w` wide and `h` high) in clusters (8-way), each as its box and size, the biggest first. */
function clusters(cells: number[], w: number, h: number): Box[] {
  const set = new Set(cells);
  const seen = new Uint8Array(w * h);
  const grid = { w, h };
  const out: Box[] = [];
  for (const i of cells) {
    if (seen[i]) continue;
    const box = { x0: Infinity, y0: Infinity, x1: -1, y1: -1, cells: 0 };
    for (const j of connected(i, grid, N8_ROWS, seen, (k) => set.has(k))) {
      const [x, y] = [j % w, Math.floor(j / w)];
      Object.assign(box, { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y), cells: box.cells + 1 });
    }
    out.push(box);
  }
  return out.sort((a, b) => b.cells - a.cells || a.y0 - b.y0 || a.x0 - b.x0);
}

/**
 * The cuts and how they were made, first that applies: grid, fixed steps, the given pixel, each pixel (already 1x), the asked
 * cells, the measured block size, else the edge search. All but the first two snap cuts to nearby edges.
 */
function cutGrid(img: Rgba, alphaMin: number, own: KeyMap, options: ImportOptions): { grid: { x: AxisGrid; y: AxisGrid }; diagnosis: Diagnosis } | undefined {
  const prof = edgeProfiles(img, alphaMin);
  const blocks = blocksOf(prof);
  const warnings: string[] = [];
  const done = (grid: { x: AxisGrid; y: AxisGrid } | undefined, method: Diagnosis["method"]): { grid: { x: AxisGrid; y: AxisGrid }; diagnosis: Diagnosis } | undefined =>
    grid && { grid, diagnosis: { method, ...(blocks ? { blocks } : {}), warnings } };

  if (options.grid) return done(options.grid, "grid");
  // no more cells than an axis has px
  const asked = options.cells && ([Math.min(options.cells[0], img.w), Math.min(options.cells[1], img.h)] as [number, number]);
  if (options.fixed) {
    const cells = asked;
    const steps = cells ? [img.w / cells[0], img.h / cells[1]] : options.pixel ? [options.pixel, options.pixel] : blocks?.steady ? [blocks.step, blocks.step] : undefined;
    if (!steps) return undefined;
    const axis = (edges: Float64Array, length: number, step: number, n?: number): AxisGrid => ({ cuts: lattice(length, step, rhythm(edges, step).phase, n), step, fit: 1 });
    // drift of the edges against the cut lattice, by region
    for (const [name, edges, step] of [["across", prof.x, steps[0]], ["down", prof.y, steps[1]]] as const) {
      const { drift, regions } = driftAt(edges, step);
      if (regions >= 2 && drift > step * DRIFT_WARN) {
        warnings.push(`the edges drift up to ${drift.toFixed(1)} px ${name} (${Math.round((drift / step) * 100)}% of a ${step.toFixed(2)} px cell) from one lattice between regions: fixed cuts break thin lines there; without fixed, the cuts follow the edges`);
      }
    }
    return done({ x: axis(prof.x, img.w, steps[0], cells?.[0]), y: axis(prof.y, img.h, steps[1], cells?.[1]) }, "fixed");
  }
  if (options.pixel !== undefined) return done(findGrid(own, options.pixel), "given");
  if (!blocks?.steady) {
    const one = onePx(img, alphaMin);
    if (one.colors <= ONE_PX_COLORS && one.runs >= ONE_PX_RUNS) {
      const every = (n: number): AxisGrid => ({ cuts: Array.from({ length: n + 1 }, (_, i) => i), step: 1, fit: 1 });
      const cut = done({ x: every(img.w), y: every(img.h) }, "pixels");
      return cut && { ...cut, diagnosis: { ...cut.diagnosis, onePx: one } };
    }
  }
  if (asked) {
    const [aw, ah] = asked;
    const est = blocks?.steady ? [img.w / blocks.step, img.h / blocks.step] : [aw, ah];
    const about = Math.abs(est[0] / aw - 1) <= ABOUT_ASKED && Math.abs(est[1] / ah - 1) <= ABOUT_ASKED;
    // blocks giving far fewer cells than asked are more likely the drawing's structure than its blocks
    const unlikely = est[0] < aw * UNLIKELY || est[1] < ah * UNLIKELY;
    if (!blocks?.steady || about || unlikely) {
      if (!blocks?.steady) warnings.push(`no steady block size (${blocks?.why ?? "no edges"}): cut to exactly the asked ${aw}x${ah} on the edges`);
      else if (unlikely) warnings.push(`the blocks measured (${blocks.step.toFixed(2)} px) would give ${Math.round(est[0])}x${Math.round(est[1])} cells, far fewer than the asked ${aw}x${ah}: more likely the drawing's structure than its blocks, so cut to the asked size on the edges instead`);
      const keys = profiles(own);
      const axis = (profile: number[], edges: Float64Array, length: number, n: number): AxisGrid => ({ cuts: fitCuts(profile, length, n, rhythm(edges, length / n).phase), step: length / n, fit: 1 });
      return done({ x: axis(keys.x, prof.x, img.w, aw), y: axis(keys.y, prof.y, img.h, ah) }, "asked");
    }
  }
  if (blocks?.steady) return done(findGrid(own, blocks.step, true), "measured");
  if (blocks) warnings.push(`no steady block size (${blocks.why}): the grid is the edge search's guess`);
  return done(findGrid(own), "searched");
}

/**
 * Clears ground-key cells joined 4-way to the border, then its enclosed pockets when the ground is DISTINCT from every used key;
 * otherwise pockets stay and are counted.
 */
/** The image with its ground color made clear: pixels within GROUND_NEAR of it (RGB, summed). */
function withoutGround(img: Rgba, ground: Color): Rgba {
  const [r, g, b] = rgbOf(ground);
  const data = new Uint8Array(img.data);
  for (let o = 0; o < data.length; o += 4) {
    if (Math.abs(data[o] - r) + Math.abs(data[o + 1] - g) + Math.abs(data[o + 2] - b) <= GROUND_NEAR) data[o + 3] = 0;
  }
  return { w: img.w, h: img.h, data };
}

function clearGround(r: Raster, which: true | number, colors: Color[]): Imported["background"] {
  const border: number[] = [];
  for (let x = 0; x < r.w; x++) border.push(x, (r.h - 1) * r.w + x);
  for (let y = 1; y < r.h - 1; y++) border.push(y * r.w, y * r.w + r.w - 1);
  let key = which === true ? 0 : which;
  if (which === true) {
    // the border's commonest key; clear counts, so a mostly clear border has no ground
    const counts = new Map<number, number>();
    for (const i of border) counts.set(r.data[i], (counts.get(r.data[i]) ?? 0) + 1);
    for (const [k, n] of [...counts].sort((a, b) => a[0] - b[0])) if (n > (counts.get(key) ?? 0)) key = k;
  }
  if (key === 0) return { key: 0, cleared: 0, pockets: 0 };
  const todo = border.filter((i) => r.data[i] === key);
  let cleared = 0;
  while (todo.length) {
    const i = todo.pop()!;
    if (r.data[i] !== key) continue;
    r.data[i] = 0;
    cleared++;
    const x = i % r.w;
    if (x > 0) todo.push(i - 1);
    if (x < r.w - 1) todo.push(i + 1);
    if (i >= r.w) todo.push(i - r.w);
    if (i < r.data.length - r.w) todo.push(i + r.w);
  }

  // the pockets left: the ground key's cells the drawing closes in
  const left = [...r.data.keys()].filter((i) => r.data[i] === key);
  if (!left.length) return { key, cleared, pockets: 0 };
  const counts = new Map<number, number>();
  for (const v of r.data) if (v !== 0 && v !== key) counts.set(v, (counts.get(v) ?? 0) + 1);
  const drawn = [...counts.values()].reduce((s, n) => s + n, 0);
  let near = 0;
  let distance = Infinity;
  for (const [k, n] of [...counts].sort((a, b) => a[0] - b[0])) {
    const d = oklabDistance(colors[key - 1], colors[k - 1]);
    if (n >= drawn * USED_SHARE && d < distance) [near, distance] = [k, d];
  }
  const pockets = (cells: number[]) => {
    const seen = new Uint8Array(r.w * r.h);
    const grid = { w: r.w, h: r.h };
    let n = 0;
    for (const start of cells) {
      if (seen[start]) continue;
      n++;
      connected(start, grid, N4, seen, (j) => r.data[j] === key);
    }
    return n;
  };
  const n = pockets(left);
  if (distance >= DISTINCT) {
    for (const i of left) r.data[i] = 0;
    return { key, cleared: cleared + left.length, pockets: n };
  }
  return { key, cleared, pockets: 0, kept: { pockets: n, cells: left.length, near, distance } };
}

/** The far colors in a few groups (k-medoids over their bins), each its pixels' mean color. */
function missingColors(bins: Map<number, [number, number, number, number]>, inner: number, labs: [number, number, number][]): Missing[] {
  if (!bins.size || !inner) return [];
  const list = [...bins.values()];
  const binColors = list.map((bin) => meanColor(bin));
  const counts = new Map(list.map(([n], i) => [i + 1, n]));
  const groups = new Map<number, [number, number, number, number]>();
  for (const [i, m] of reduceKeys(counts, binColors, MISSING_MAX)) {
    const [n, r, g, b] = list[i - 1];
    const s = groups.get(m) ?? [0, 0, 0, 0];
    groups.set(m, [s[0] + n, s[1] + r, s[2] + g, s[3] + b]);
  }
  return [...groups.values()]
    .filter(([n]) => n >= inner * MISSING_MIN)
    .sort((a, b) => b[0] - a[0])
    .map((bin) => {
      const color = meanColor(bin);
      const [nearest, distance] = nearestLab(oklab(color), labs);
      return { color, share: bin[0] / inner, nearest, distance };
    });
}
