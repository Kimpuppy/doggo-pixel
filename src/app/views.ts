// dgpx_look's other views (vs, and a PNG as path): a raw image with its facts, a png: part's cuts, two frames compared as marks,
// ringed cells, and pose() skeletons.
import { rgbAt, rgbOf } from "../core/color.ts";
import type { Color } from "../core/model.ts";
import { measureBlocks } from "../imaging/period.ts";
import { encodeRgbaPng, type Rgba } from "../output/png.ts";
import { AUTO_SCALE_MAX, CHECK_A, CHECK_B, GRID as GRID_COLOR, LOOK_MAX, MAJOR as MAJOR_COLOR } from "./look.ts";

// the checker and the grid of the frames' picture (look.ts)
const CHECK: number[][] = [rgbOf(CHECK_A), rgbOf(CHECK_B)];
const GRID: number[] = rgbOf(GRID_COLOR);
const MAJOR: number[] = rgbOf(MAJOR_COLOR);
const MARK = [0xff, 0x2a, 0xd0];
const AUTO_MAX = AUTO_SCALE_MAX;

/** An image scaled to fit LOOK_MAX (whole steps up to AUTO_MAX x, or every nth pixel down), clear as a checker. */
export function pngView(img: Rgba): { png: Uint8Array; scale: string } {
  const long = Math.max(img.w, img.h);
  const up = Math.max(1, Math.min(AUTO_MAX, Math.floor(LOOK_MAX / long)));
  const down = Math.ceil(long / LOOK_MAX);
  const [w, h] = down > 1 ? [Math.floor(img.w / down), Math.floor(img.h / down)] : [img.w * up, img.h * up];
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [sx, sy] = down > 1 ? [x * down, y * down] : [Math.floor(x / up), Math.floor(y / up)];
      const o = (sy * img.w + sx) * 4;
      const c = img.data[o + 3] < 128 ? CHECK[(sx + sy) % 2] : [img.data[o], img.data[o + 1], img.data[o + 2]];
      out.set([...c, 255], (y * w + x) * 4);
    }
  }
  return { png: encodeRgbaPng(w, h, out), scale: down > 1 ? `1 px in ${down}` : `${up}x` };
}

/** An image's facts before import: size, color count, measured blocks. */
export function pngFacts(img: Rgba): string {
  const colors = new Set<number>();
  let clear = 0;
  for (let i = 0; i < img.w * img.h; i++) {
    const o = i * 4;
    if (img.data[o + 3] < 128) clear++;
    else colors.add(rgbAt(img.data, o));
  }
  const b = measureBlocks(img);
  const blocks = !b ? "no edges to measure blocks on" : b.steady ? `blocks ${b.step.toFixed(2)} px, about ${Math.round(img.w / b.step)}x${Math.round(img.h / b.step)} cells` : `no steady block size (${b.why}): give the import cells`;
  return `${img.w}x${img.h} image, ${colors.size} color${colors.size === 1 ? "" : "s"}${clear ? `, ${Math.round((clear / (img.w * img.h)) * 100)}% clear` : ""}; ${blocks}`;
}

/** The source image of a part, each cell drawn S px from its own cut (xs, ys: cut lines in image px), with a grid. */
export function cutsView(src: Rgba, xs: number[], ys: number[], S: number): Uint8Array {
  const [cw, ch] = [xs.length - 1, ys.length - 1];
  const [w, h] = [cw * S, ch * S];
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const cy = Math.floor(y / S);
    const sy = Math.min(src.h - 1, ys[cy] + Math.floor(((y % S) + 0.5) * ((ys[cy + 1] - ys[cy]) / S)));
    for (let x = 0; x < w; x++) {
      const cx = Math.floor(x / S);
      const sx = Math.min(src.w - 1, xs[cx] + Math.floor(((x % S) + 0.5) * ((xs[cx + 1] - xs[cx]) / S)));
      const o = (sy * src.w + sx) * 4;
      let c = src.data[o + 3] < 128 ? CHECK[(cx + cy) % 2] : [src.data[o], src.data[o + 1], src.data[o + 2]];
      if (x % S === 0 || y % S === 0) c = (x % S === 0 && cx % 8 === 0) || (y % S === 0 && cy % 8 === 0) ? MAJOR : GRID;
      out.set([...c, 255], (y * w + x) * 4);
    }
  }
  return encodeRgbaPng(w, h, out);
}

/** Two same-size pictures as marks (0 clear in both, 1 same, 2 changed, 3 erased, 4 new), with counts and their box. */
export function marks(w: number, h: number, now: (i: number) => number, was: (i: number) => number): { data: Uint16Array; changed: number; erased: number; added: number; box?: [number, number, number, number] } {
  const data = new Uint16Array(w * h);
  let [changed, erased, added] = [0, 0, 0];
  let box: [number, number, number, number] | undefined;
  for (let i = 0; i < w * h; i++) {
    const [p, q] = [was(i), now(i)];
    const m = p === 0 ? (q === 0 ? 0 : 4) : q === 0 ? 3 : p === q ? 1 : 2;
    data[i] = m;
    if (m < 2) continue;
    if (m === 2) changed++;
    else if (m === 3) erased++;
    else added++;
    const [x, y] = [i % w, Math.floor(i / w)];
    box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
  }
  return { data, changed, erased, added, ...(box ? { box } : {}) };
}

/** A frame at S px a cell with the cells at `points` ringed. `color` gives a pixel's color (0 clear). */
export function pointsView(w: number, h: number, color: (x: number, y: number) => Color, points: [number, number][], S: number): Uint8Array {
  const out = new Uint8Array(w * S * h * S * 4);
  const ring = new Set(points.map(([x, y]) => y * w + x));
  for (let y = 0; y < h * S; y++) {
    for (let x = 0; x < w * S; x++) {
      const [cx, cy] = [Math.floor(x / S), Math.floor(y / S)];
      const v = color(cx, cy);
      let c = v === 0 ? CHECK[(cx + cy) % 2] : rgbOf(v);
      const [u, t] = [x % S, y % S];
      if (S >= 4 && (u === 0 || t === 0)) c = GRID;
      if (ring.has(cy * w + cx) && (u < 2 || t < 2 || u >= S - 2 || t >= S - 2)) c = MARK;
      out.set([...c, 255], (y * w * S + x) * 4);
    }
  }
  return encodeRgbaPng(w * S, h * S, out);
}

/** Faded frames at S px a cell under each pose()'s skeleton: bones yellow (rods green), joints red. Points in frame px. */
export function bonesView(w: number, h: number, frames: ((x: number, y: number) => Color)[], skeletons: { bones: [number, number, number, number, boolean][]; joints: [number, number][] }[], S: number): Uint8Array {
  const W = frames.length * (w + 1) - 1;
  const out = new Uint8Array(W * S * h * S * 4);
  const set = (x: number, y: number, c: number[]) => x >= 0 && y >= 0 && x < W * S && y < h * S && out.set([...c, 255], (Math.floor(y) * W * S + Math.floor(x)) * 4);
  frames.forEach((color, k) => {
    const ox = k * (w + 1) * S;
    for (let y = 0; y < h * S; y++) {
      for (let x = 0; x < w * S; x++) {
        const [cx, cy] = [Math.floor(x / S), Math.floor(y / S)];
        const v = color(cx, cy);
        const c = v === 0 ? CHECK[(cx + cy) % 2] : rgbOf(v).map((u) => Math.round(u * 0.45 + 255 * 0.55));
        set(ox + x, y, c);
      }
    }
    const dot = (x: number, y: number, r: number, c: number[]) => {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) set(ox + x * S + dx, y * S + dy, c);
    };
    const t = Math.max(0, Math.floor(S / 8));
    for (const [x0, y0, x1, y1, rod] of skeletons[k].bones) {
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * S * 2));
      for (let i = 0; i <= steps; i++) dot(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, t, rod ? [0x2c, 0xb8, 0x4a] : [0xf0, 0xc0, 0x10]);
    }
    for (const [x, y] of skeletons[k].joints) dot(x, y, Math.max(1, Math.floor(S / 4)), [0xe0, 0x30, 0x30]);
  });
  return encodeRgbaPng(W * S, h * S, out);
}

/** The largest scale for w x h cells within LOOK_MAX, AUTO_MAX at most. */
export function viewScale(w: number, h: number): number {
  return Math.max(1, Math.min(AUTO_MAX, Math.floor(LOOK_MAX / Math.max(w, h))));
}
