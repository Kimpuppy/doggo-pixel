// What a track makes of its picture (draw.ts): recoloured or grown, faded on the canvas, cut, and lit round a point.
import { ditherGone, fade } from "./draw.ts";
import { Raster } from "./raster.ts";

/**
 * A dithered share of a picture gone, the dither fixed on the canvas at (ox, oy), not on the picture, so two copies an odd px
 * apart (afterimages) don't fill each other's gaps.
 */
export function fadeOnCanvas(r: Raster, amount: number, ox: number, oy: number): Raster {
  const out = r.clone();
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) if (out.data[y * out.w + x] !== 0 && ditherGone(x + ox, y + oy, amount)) out.data[y * out.w + x] = 0;
  }
  return out;
}

/**
 * What a track makes of its picture: all in one key, shades per key, or with grow only a ring grow px wide (4-way) round it;
 * then a dithered share gone.
 */
export function madeFrom(src: Raster, o: { key?: number; shades?: number[]; grow: number; fade?: number }): Raster {
  const out = src.pad(o.grow);
  if (o.grow) {
    const body = out.clone();
    for (let n = 0; n < o.grow; n++) {
      const was = out.clone();
      for (let y = 0; y < out.h; y++) {
        for (let x = 0; x < out.w; x++) {
          if (was.get(x, y) === 0 && (was.get(x + 1, y) !== 0 || was.get(x - 1, y) !== 0 || was.get(x, y + 1) !== 0 || was.get(x, y - 1) !== 0)) out.set(x, y, o.key!);
        }
      }
    }
    for (let i = 0; i < out.data.length; i++) if (body.data[i] !== 0) out.data[i] = 0;
  } else if (o.key !== undefined) {
    for (let i = 0; i < out.data.length; i++) if (out.data[i] !== 0) out.data[i] = o.key;
  } else if (o.shades) {
    for (let i = 0; i < out.data.length; i++) out.data[i] = o.shades[out.data[i]];
  }
  if (o.fade) fade(out, o.fade, [0, 0, out.w, out.h]);
  return out;
}

/** What of a picture placed at x, y falls inside a part of the canvas. */
/** src at (x, y), kept only on and below rows[c] for each canvas column c; a column past rows keeps all. */
export function cutBelow(src: Raster, x: number, y: number, rows: number[]): Raster {
  const out = new Raster(src.w, src.h);
  for (let sx = 0; sx < src.w; sx++) {
    const row = rows[x + sx] ?? -Infinity;
    for (let sy = Math.max(0, row - y); sy < src.h; sy++) out.data[sy * src.w + sx] = src.data[sy * src.w + sx];
  }
  return out;
}

export function cutTo(src: Raster, x: number, y: number, [cx, cy, cw, ch]: [number, number, number, number]): Raster {
  const out = new Raster(src.w, src.h);
  for (let sy = Math.max(0, cy - y); sy < Math.min(src.h, cy + ch - y); sy++) {
    for (let sx = Math.max(0, cx - x); sx < Math.min(src.w, cx + cw - x); sx++) out.data[sy * src.w + sx] = src.data[sy * src.w + sx];
  }
  return out;
}

/**
 * Lights pixels round a point up their ramp by up to `steps`, none at radius, dithered between steps.
 * Returns the changed pixels as their own canvas (undefined when none).
 */
export function lifted(r: Raster, ramps: Map<number, { ramp: number[]; pos: number }>, cx: number, cy: number, radius: number, steps: number): Raster | undefined {
  let changed: Raster | undefined;
  const reach = Math.ceil(radius);
  // whole px rows and columns, since the point may lie between two (x, y of 0.5)
  for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(r.h - 1, Math.ceil(cy + reach)); y++) {
    for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(r.w - 1, Math.ceil(cx + reach)); x++) {
      const info = ramps.get(r.get(x, y));
      if (!info) continue;
      const v = steps * (1 - Math.hypot(x - cx, y - cy) / radius);
      if (v <= 0) continue;
      const by = Math.floor(v) + (ditherGone(x, y, v % 1) ? 1 : 0);
      if (by <= 0) continue;
      const to = info.ramp[Math.min(info.ramp.length - 1, info.pos + by)];
      if (to === r.get(x, y)) continue;
      r.set(x, y, to);
      (changed ??= new Raster(r.w, r.h)).set(x, y, to);
    }
  }
  return changed;
}
