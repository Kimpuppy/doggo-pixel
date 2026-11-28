// The block size an image's edges repeat at, measured before any grid is cut. Each edge is a point on a circle of period p:
// the mean's length (0-1) is how strongly edges keep that rhythm, its angle the phase. Generated blocks can drift by region.
import type { Rgba } from "./import.ts";

export interface Rhythm {
  /** 0-1: how strongly the edges keep the period. */
  score: number;
  /** Where a block starts, 0 to the period. */
  phase: number;
}

export interface AxisBlocks {
  /** The period the edges repeat at, in image pixels. */
  step: number;
  score: number;
  /** How many times the median period's score this one is: blocks stand out, structure doesn't. */
  contrast: number;
  phase: number;
  /** The farthest any region's phase sits from the whole axis's, in image pixels. */
  drift: number;
  /** Regions with edges enough to place their blocks. */
  regions: number;
  /** How many block positions along the axis have an edge: too few say nothing about the block size. */
  positions: number;
}

export interface Blocks {
  x: AxisBlocks;
  y: AxisBlocks;
  /** Both axes (or the one with edges) keep about the same period strongly enough to cut by. */
  steady: boolean;
  /** The block size to cut by: the axes' periods weighed by their scores. */
  step: number;
  /** Why the blocks aren't steady, when they aren't. */
  why?: string;
}

/** Neighbors whose RGB differ by more than this (summed) make an edge. */
const EDGE_DIFF = 60;
/** Under this score the edges keep no rhythm: a painted image, or noise. */
export const STEADY = 0.08;
/**
 * An axis keeps one block size at a score of CLEAN (scaled-up drawings: 0.55-1.00) or STANDS_OUT times the median period's score
 * (generated sprites: 13-30 times). Flat, painted and 1x images reach neither (0.05-0.46, 1.9-7 times).
 */
export const CLEAN = 0.5;
export const STANDS_OUT = 8;
/** An axis needs edges at this many block positions to measure by (a few flat shapes fit any long period). */
const POSITIONS_MIN = 8;
/** Axes whose periods differ by more than this share don't agree on one block. */
const AXES_APART = 0.08;
/** Periods scoring at least this share of the best count as the block or a fraction of it. */
const NEAR_BEST = 0.8;
const SHORTEST = 2.5;
const LONGEST = 64;
const REGIONS = 8;

/** Edge strength along each axis: for x, how many rows change between columns x - 1 and x (past EDGE_DIFF, or clear on one side). */
export function edgeProfiles(img: Rgba, alphaMin = 128): { x: Float64Array; y: Float64Array } {
  const { w, h, data } = img;
  const x = new Float64Array(w);
  const y = new Float64Array(h);
  const apart = (a: number, b: number) => {
    const [da, db] = [data[a + 3] >= alphaMin, data[b + 3] >= alphaMin];
    if (da !== db) return true;
    return da && Math.abs(data[a] - data[b]) + Math.abs(data[a + 1] - data[b + 1]) + Math.abs(data[a + 2] - data[b + 2]) > EDGE_DIFF;
  };
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const i = (yy * w + xx) * 4;
      if (xx > 0 && apart(i - 4, i)) x[xx]++;
      if (yy > 0 && apart(i - w * 4, i)) y[yy]++;
    }
  }
  return { x, y };
}

/** How strongly the edges from `from` to `to` (exclusive) keep period p, and where a block starts. */
export function rhythm(edges: Float64Array, p: number, from = 1, to = edges.length): Rhythm {
  let [c, s, all] = [0, 0, 0];
  for (let i = Math.max(1, from); i < to; i++) {
    if (!edges[i]) continue;
    const a = (2 * Math.PI * i) / p;
    c += edges[i] * Math.cos(a);
    s += edges[i] * Math.sin(a);
    all += edges[i];
  }
  if (!all) return { score: 0, phase: 0 };
  return { score: Math.hypot(c, s) / all, phase: ((((Math.atan2(s, c) / (2 * Math.PI)) * p) % p) + p) % p };
}

/** The block period: the longest of those scoring near the best (halves repeat as strongly, doubles don't), then fine-tuned. */
export function periodOf(edges: Float64Array, shortest = SHORTEST, longest = LONGEST): { step: number; contrast: number } {
  let top = 0;
  const scores: [number, number][] = [];
  for (let p = shortest; p <= longest; p += 0.02) {
    const r = rhythm(edges, p).score;
    scores.push([p, r]);
    top = Math.max(top, r);
  }
  let best = shortest;
  for (const [p, r] of scores) if (r >= top * NEAR_BEST) best = p;
  let bestScore = rhythm(edges, best).score;
  for (let p = best - 0.1; p <= best + 0.1; p += 0.002) {
    const r = rhythm(edges, p).score;
    if (r > bestScore) [best, bestScore] = [p, r];
  }
  const sorted = scores.map(([, r]) => r).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return { step: best, contrast: median > 0 ? bestScore / median : bestScore > 0 ? Infinity : 0 };
}

/** How far apart two phases sit on a circle of period p. */
const around = (a: number, b: number, p: number) => {
  const d = Math.abs(a - b) % p;
  return Math.min(d, p - d);
};

/** Drift: the farthest a region's phase sits from the whole axis's, in px, over regions with enough edges. */
export function driftAt(edges: Float64Array, step: number): { drift: number; regions: number } {
  const { phase } = rhythm(edges, step);
  let drift = 0;
  let regions = 0;
  const size = edges.length / REGIONS;
  for (let k = 0; k < REGIONS; k++) {
    const r = rhythm(edges, step, Math.round(k * size), Math.round((k + 1) * size));
    if (r.score < STEADY) continue;
    regions++;
    drift = Math.max(drift, around(r.phase, phase, step));
  }
  return { drift, regions };
}

function axisBlocks(edges: Float64Array): AxisBlocks {
  const longest = Math.min(LONGEST, edges.length / 4);
  if (longest < SHORTEST) return { step: 0, score: 0, contrast: 0, phase: 0, drift: 0, regions: 0, positions: 0 };
  const { step, contrast } = periodOf(edges, SHORTEST, longest);
  const { score, phase } = rhythm(edges, step);
  const at = new Set<number>();
  for (let i = 1; i < edges.length; i++) if (edges[i]) at.add(Math.round((i - phase) / step));
  return { step, score, contrast, phase, ...driftAt(edges, step), positions: at.size };
}

/** The blocks of an image, or undefined when it has no edges at all. */
export function measureBlocks(img: Rgba, alphaMin = 128): Blocks | undefined {
  return blocksOf(edgeProfiles(img, alphaMin));
}

/** The blocks its edge profiles say an image has, or undefined when it has no edges at all. */
export function blocksOf(prof: { x: Float64Array; y: Float64Array }): Blocks | undefined {
  if (!prof.x.some((v) => v) && !prof.y.some((v) => v)) return undefined;
  const x = axisBlocks(prof.x);
  const y = axisBlocks(prof.y);
  // every axis with edges must keep a block size, and the same one
  const keeps = (a: AxisBlocks) => a.positions >= POSITIONS_MIN && (a.score >= CLEAN || (a.score >= STEADY && a.contrast >= STANDS_OUT));
  const axes = [["across", x], ["down", y]] as const;
  const loose = axes.filter(([, a]) => a.score > 0 && !keeps(a));
  if (loose.length) {
    const said = loose.map(([name, a]) =>
      a.positions < POSITIONS_MIN
        ? `${name}, edges at only ${a.positions} block positions (${POSITIONS_MIN} needed)`
        : `${name}, the best period ${a.step.toFixed(2)} px repeats ${a.score.toFixed(2)} and stands out ${a.contrast.toFixed(1)}x over the median (${CLEAN} or ${STANDS_OUT}x needed)`,
    );
    return { x, y, steady: false, step: 0, why: said.join("; ") };
  }
  const voting = [x, y].filter((a) => a.score > 0);
  // an image under 10 px a side has no axis long enough to measure
  if (!voting.length) return { x, y, steady: false, step: 0, why: "too few pixels to measure blocks on" };
  if (voting.length === 2 && Math.abs(x.step - y.step) > Math.min(x.step, y.step) * AXES_APART) {
    return { x, y, steady: false, step: 0, why: `the axes disagree: ${x.step.toFixed(2)} px across, ${y.step.toFixed(2)} px down` };
  }
  const step = voting.reduce((s, a) => s + a.step * a.score, 0) / voting.reduce((s, a) => s + a.score, 0);
  return { x, y, steady: true, step };
}

/** Cuts every `step` px from `phase`: exactly `cells` when given, else whole steps plus end cells of half a step or more. */
export function lattice(length: number, step: number, phase: number, cells?: number): number[] {
  const start = phase > step / 2 ? phase - step : phase;
  if (cells !== undefined) {
    const cuts = Array.from({ length: cells + 1 }, (_, k) => Math.round(start + k * step));
    cuts[0] = 0;
    cuts[cells] = length;
    for (let k = 1; k < cells; k++) cuts[k] = Math.min(Math.max(cuts[k], cuts[k - 1] + 1), length - (cells - k));
    return cuts;
  }
  const cuts: number[] = [];
  for (let c = start; c < length; c += step) if (c > -step / 2 && length - c >= step / 2) cuts.push(Math.max(0, Math.round(c)));
  if (cuts[0] !== 0) {
    if (cuts[0] < step / 2) cuts[0] = 0;
    else cuts.unshift(0);
  }
  cuts.push(length);
  return [...new Set(cuts)];
}
