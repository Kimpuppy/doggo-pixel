// Finding the pixel grid in a scaled-up image (the approach of Sprite Fusion's Pixel Snapper): an edge profile per axis, the
// step that explains the gaps between strong edges, then a walker moving each cut to the nearest strong edge so drifting cells
// still cut on their edges. Input is palette keys, so color noise makes no edge.

/** An image as one key per pixel (0 clear), the way the importer reads it. */
export interface KeyMap {
  w: number;
  h: number;
  data: Uint16Array;
}

/** A grid's cuts on one axis: 0, ..., length, each cell between two cuts. */
export interface AxisGrid {
  cuts: number[];
  /** The step found or given. */
  step: number;
  /** The share of gaps between strong edges the step explains: 1 when given. */
  fit: number;
}

const PEAK_SHARE = 0.2;
const EXPLAINED = 0.8;
const MAX_STEP = 64;
const WINDOW = 0.35;
const TOLERANCE_MAX = 2.5;
/** How much looser than the closest fit a coarser step may fit and still be taken (a share of a step). */
const RESIDUAL_SLACK = 0.03;

/** Edge strength along each axis: for x, profile[x] is how many rows change key between columns x - 1 and x. */
export function profiles(img: KeyMap): { x: number[]; y: number[] } {
  const { w, h, data } = img;
  const x = new Array<number>(w).fill(0);
  const y = new Array<number>(h).fill(0);
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const i = yy * w + xx;
      if (xx > 0 && data[i] !== data[i - 1]) x[xx]++;
      if (yy > 0 && data[i] !== data[i - w]) y[yy]++;
    }
  }
  return { x, y };
}

/** Local maxima above a share of the strongest, as [position, strength]; of peaks a pixel apart only the stronger stays. */
function peaks(profile: number[]): [number, number][] {
  const max = Math.max(...profile);
  if (max === 0) return [];
  const found: [number, number][] = [];
  for (let i = 1; i < profile.length; i++) {
    const v = profile[i];
    if (v >= max * PEAK_SHARE && v > (profile[i - 1] ?? 0) && v >= (profile[i + 1] ?? 0)) found.push([i, v]);
  }
  const kept: [number, number][] = [];
  for (const p of [...found].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    if (!kept.some(([q]) => Math.abs(q - p[0]) <= 1)) kept.push(p);
  }
  return kept.sort((a, b) => a[0] - b[0]);
}

/** How far a gap of one cell may be off a step: each of its two edges can be a pixel off, or more. */
const tolerance = (step: number) => Math.max(1, Math.min(TOLERANCE_MAX, step * 0.25));

/** The share of gaps between neighboring edges that are whole steps, within a tolerance growing with the cells between. */
function explained(gaps: number[], step: number): number {
  let hit = 0;
  for (const d of gaps) {
    const n = Math.round(d / step);
    if (n >= 1 && Math.abs(d - n * step) <= tolerance(step) * Math.sqrt(n)) hit++;
  }
  return gaps.length ? hit / gaps.length : 0;
}

/** How far, on average, gaps are from a whole number of steps (at least one), as a share of a step. */
function residual(gaps: number[], step: number): number {
  let sum = 0;
  for (const d of gaps) sum += Math.min(Math.abs(d - Math.max(1, Math.round(d / step)) * step), step / 2) / step;
  return gaps.length ? sum / gaps.length : 0;
}

/** The step that fits the explained gaps best, in least squares: a fraction, as the image was scaled. */
function refine(gaps: number[], step: number): number {
  let dn = 0;
  let nn = 0;
  for (const d of gaps) {
    const n = Math.round(d / step);
    if (n >= 1 && Math.abs(d - n * step) <= tolerance(step) * Math.sqrt(n)) [dn, nn] = [dn + d * n, nn + n * n];
  }
  return nn ? dn / nn : step;
}

const gapsOf = (ps: [number, number][]) => ps.slice(1).map(([p], i) => p - ps[i][0]);

/**
 * Cuts from 0 to length, anchored on the first strong edge; each next cut moves to the strongest real edge within a third of a
 * step of where expected. A sliver under half a step at either end joins its neighbor.
 */
export function walk(profile: number[], length: number, step: number, start: number): number[] {
  const window = Math.max(1, step * WINDOW);
  const strong = (Math.max(...profile) || 1) * PEAK_SHARE;
  const back: number[] = [];
  for (let c = start; c >= step / 2; c -= step) back.push(Math.round(c));
  const cuts = [0, ...back.reverse()];
  let at = start;
  for (;;) {
    const target = at + step;
    if (target >= length - step / 2) break;
    let pick = Math.round(target);
    let best = -1;
    for (let i = Math.max(1, Math.ceil(target - window)); i <= Math.min(length - 1, Math.floor(target + window)); i++) {
      if (profile[i] > best) [pick, best] = [i, profile[i]];
    }
    if (best < strong) pick = Math.round(target);
    if (pick - cuts[cuts.length - 1] >= step / 2) cuts.push(pick);
    at = best < strong ? target : pick;
  }
  cuts.push(length);
  return cuts;
}

/**
 * Exactly `cells` cells from 0 to length: each inner cut goes to the strongest edge within a third of a cell of its lattice place
 * (from `phase`), shifted by the previous cut's offset; else the shifted place. Cuts stay at least half a cell apart.
 */
export function fitCuts(profile: number[], length: number, cells: number, phase = 0): number[] {
  const step = length / cells;
  const window = Math.max(1, step * WINDOW);
  const strong = (Math.max(...profile) || 1) * PEAK_SHARE;
  const offset = phase > step / 2 ? phase - step : phase;
  const cuts = [0];
  let shift = 0;
  for (let k = 1; k < cells; k++) {
    const place = offset + k * step;
    const target = place + shift;
    const lo = Math.max(cuts[k - 1] + Math.max(1, Math.ceil(step / 2)), Math.ceil(target - window));
    const hi = Math.min(length - (cells - k), Math.floor(target + window));
    let pick = Math.round(target);
    let best = -1;
    for (let i = lo; i <= hi; i++) if (profile[i] > best) [pick, best] = [i, profile[i]];
    if (best < strong) pick = Math.round(target);
    pick = Math.min(Math.max(pick, cuts[k - 1] + 1), length - (cells - k));
    if (best >= strong) shift = Math.max(-step / 2, Math.min(step / 2, pick - place));
    cuts.push(pick);
  }
  cuts.push(length);
  return cuts;
}

/**
 * Both axes' cuts with one square step: the best-fitting step (by quarters), raised to its largest multiple that fits about as
 * well (a divisor fits too), then refined to a fraction. Flat axes don't vote. Given `pixel`, fit is 1 unless `measured`.
 */
export function findGrid(img: KeyMap, pixel?: number, measured = false): { x: AxisGrid; y: AxisGrid } | undefined {
  const prof = profiles(img);
  const [px, py] = [peaks(prof.x), peaks(prof.y)];
  const [gx, gy] = [gapsOf(px), gapsOf(py)];
  const fitOf = (gaps: number[], step: number) => (gaps.length ? explained(gaps, step) : 1);
  let step = pixel !== undefined && measured ? refine([...gx, ...gy], pixel) : pixel;
  if (step === undefined) {
    if (!gx.length && !gy.length) return undefined;
    const top = Math.min(MAX_STEP, Math.max(img.w, img.h) / 2);
    const fits = new Map<number, number>();
    for (let s = 2; s <= top; s += 0.25) {
      if (Math.min(fitOf(gx, s), fitOf(gy, s)) >= EXPLAINED) fits.set(s, Math.max(residual(gx, s), residual(gy, s)));
    }
    if (!fits.size) return undefined;
    let best = 0;
    for (const [s, r] of fits) if (!best || r < fits.get(best)!) best = s;
    let chosen = best;
    for (let k = 2; best * k <= top; k++) {
      const r = fits.get(best * k);
      if (r !== undefined && r <= fits.get(best)! + RESIDUAL_SLACK) chosen = best * k;
    }
    step = refine([...gx, ...gy], chosen);
  }
  const s = step;
  const axis = (profile: number[], ps: [number, number][], gaps: number[], length: number): AxisGrid => ({
    cuts: walk(profile, length, s, ps.length ? ps[0][0] : 0),
    step: s,
    fit: pixel === undefined || measured ? fitOf(gaps, s) : 1,
  });
  return { x: axis(prof.x, px, gx, img.w), y: axis(prof.y, py, gy, img.h) };
}
