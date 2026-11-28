// dgpx_look's picture: frames of a region scaled up side by side, 1024 px at most, clear as a checker, a pixel grid from 4x
// (blue every 8 px). An effect's frames show their start times and repeat at 1x below.
import { colorOf } from "../core/color.ts";
import type { Color } from "../core/model.ts";
import { oklab } from "../core/oklab.ts";
import { encodePng } from "../output/png.ts";
import { GLYPH_H, GLYPH_W, glyph } from "../render/font.ts";
import { Raster } from "../render/raster.ts";

export const LOOK_MAX = 1024;
/** The largest scale dgpx_look picks by itself. */
export const AUTO_SCALE_MAX = 16;
const GRID_FROM = 4;
const GAP = 4;

/** Checker colours, the pixel grid and its 8 px line; shared with the other views. */
export const CHECK_A = 0xe8e8e8ff;
export const CHECK_B = 0xcdcdcdff;
export const GRID = 0x7a7a7aff;
export const MAJOR = 0x2f9bffff;
const GAP_COLOR = 0x5a5a5aff;
const INK = 0xffffffff;
/** Start times over the frames: digits at 2x, 2 px clear above and below. */
const TIME_SCALE = 2;
const TIME_H = GLYPH_H * TIME_SCALE + 4;

export type Region = [number, number, number, number];

export interface LookOptions {
  scale?: number;
  grey?: boolean;
  /** Shown under the frames instead of the checker: a color, or a picture per frame offset by dx, dy. */
  on?: { color: Color } | { pics: Raster[]; dx: number; dy: number };
  /** Each frame's start in ms, written over it; also repeats the frames at 1x below. */
  times?: number[];
}

export interface LookImage {
  png: Uint8Array;
  w: number;
  h: number;
  scale: number;
  cols: number;
  /** Whether the frames repeat at 1x below. */
  row: boolean;
  /** Set when the asked scale was lowered to fit. */
  note?: string;
}

/** The same color as a grey of its lightness (OKLab L). */
function grey(c: Color): Color {
  const lin = oklab(c)[0] ** 3;
  const v = Math.round(255 * (lin <= 0.0031308 ? 12.92 * lin : 1.055 * lin ** (1 / 2.4) - 0.055));
  const g = Math.max(0, Math.min(255, v));
  return colorOf(g, g, g);
}

/** How many 1x frames of width rw fit across W. */
const smallCols = (n: number, rw: number, W: number) => Math.min(n, Math.max(1, Math.floor((W + GAP) / (rw + GAP))));

/** The output size for n frames of rw x rh at scale s in `cols` columns, with time rows and the 1x row if asked. */
function size(n: number, rw: number, rh: number, s: number, cols: number, top: number, row: boolean): [number, number] {
  const rows = Math.ceil(n / cols);
  const W = cols * rw * s + (cols - 1) * GAP;
  const H = rows * (rh * s + top) + (rows - 1) * GAP;
  if (!row || s === 1) return [W, H];
  const small = Math.ceil(n / smallCols(n, rw, W));
  return [W, H + GAP + small * rh + (small - 1) * GAP];
}

/** The scale and columns: as big as fits (or as asked, if it fits), more columns on a tie. */
function layout(n: number, rw: number, rh: number, asked: number | undefined, top: number, row: boolean): { scale: number; cols: number } | undefined {
  let best: { scale: number; cols: number } | undefined;
  for (let cols = n; cols >= 1; cols--) {
    let s = asked ?? AUTO_SCALE_MAX;
    while (s >= 1 && Math.max(...size(n, rw, rh, s, cols, top, row)) > LOOK_MAX) s--;
    if (s >= 1 && (!best || s > best.scale)) best = { scale: s, cols };
  }
  return best;
}

/** Whether n frames of a region fit at some scale; timed: with their times over them. */
export const lookFits = (n: number, region: Region, scale: number | undefined, timed: boolean): boolean => layout(n, region[2], region[3], scale, timed ? TIME_H : 0, false) !== undefined;

export function lookImage(frames: Raster[], colors: Color[], region: Region, options: LookOptions = {}): LookImage | undefined {
  const [rx, ry, rw, rh] = region;
  const { on, times } = options;
  const top = times ? TIME_H : 0;
  // drop the 1x row when it would lower the scale
  const without = layout(frames.length, rw, rh, options.scale, top, false);
  const within = times ? layout(frames.length, rw, rh, options.scale, top, true) : undefined;
  const row = within !== undefined && within.scale === without?.scale && within.scale > 1;
  const fit = row ? within : without;
  if (!fit) return undefined;
  const { scale: s, cols } = fit;
  const [W, H] = size(frames.length, rw, rh, s, cols, top, row);
  const out = new Raster(W, H);
  const n = colors.length;
  // indices after the palette's (1..n)
  const [ca, cb, grid, major, gap, onColor, ink] = [n + 1, n + 2, n + 3, n + 4, n + 5, n + 6, n + 7];
  out.data.fill(gap);
  const paint = (f: Raster, i: number, ox: number, oy: number, cell: number) => {
    for (let y = 0; y < rh * cell; y++) {
      const py = ry + Math.floor(y / cell);
      for (let x = 0; x < rw * cell; x++) {
        const px = rx + Math.floor(x / cell);
        let v = f.get(px, py);
        if (v === 0 && on) v = "color" in on ? onColor : on.pics[i].get(px + on.dx, py + on.dy);
        if (v === 0) v = (px + py) % 2 ? cb : ca;
        if (cell >= GRID_FROM && (x % cell === 0 || y % cell === 0)) v = (x % cell === 0 && px % 8 === 0) || (y % cell === 0 && py % 8 === 0) ? major : grid;
        out.data[(oy + y) * W + ox + x] = v;
      }
    }
  };
  frames.forEach((f, i) => {
    const ox = (i % cols) * (rw * s + GAP);
    const oy = Math.floor(i / cols) * (rh * s + top + GAP);
    paint(f, i, ox, oy + top, s);
    if (!times) return;
    [...String(times[i])].forEach((ch, k) => {
      for (const [gx, gy] of glyph(ch)!) {
        for (let dy = 0; dy < TIME_SCALE; dy++) {
          for (let dx = 0; dx < TIME_SCALE; dx++) {
            const x = (k * (GLYPH_W + 1) + gx) * TIME_SCALE + dx;
            if (x < rw * s) out.data[(oy + 2 + gy * TIME_SCALE + dy) * W + ox + x] = ink;
          }
        }
      }
    });
  });
  // the frames at 1x below, at their played size
  if (row) {
    const across = smallCols(frames.length, rw, W);
    const y0 = Math.ceil(frames.length / cols) * (rh * s + top + GAP);
    frames.forEach((f, i) => paint(f, i, (i % across) * (rw + GAP), y0 + Math.floor(i / across) * (rh + GAP), 1));
  }
  const shade = (c: Color) => (options.grey ? grey(c) : c);
  const palette = colors.map(shade).concat([CHECK_A, CHECK_B, GRID, MAJOR, GAP_COLOR, on && "color" in on ? shade(on.color) : GAP_COLOR, INK]);
  const note = options.scale !== undefined && s < options.scale ? `scale ${options.scale} came down to ${s} to stay within ${LOOK_MAX} px` : undefined;
  return { png: encodePng(out, palette), w: W, h: H, scale: s, cols, row, note };
}
