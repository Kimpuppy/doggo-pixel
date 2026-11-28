// OKLab (Björn Ottosson): a color space where equal distances look about equally different.
import { rgbOf, toLinear } from "./color.ts";
import type { Color } from "./model.ts";

export function oklab(color: Color): [number, number, number] {
  const [red, green, blue] = rgbOf(color);
  const r = toLinear(red / 255);
  const g = toLinear(green / 255);
  const b = toLinear(blue / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Ramp steps closer than this in OKLab read as one tone (pxl spaces its own about 0.1 apart). */
export const RAMP_GAP_MIN = 0.05;

/** How far apart two OKLab colors are. */
export function labDistance(p: [number, number, number], q: [number, number, number]): number {
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

export function oklabDistance(a: Color, b: Color): number {
  const p = oklab(a);
  const q = oklab(b);
  return labDistance(p, q);
}

/** The first nearest OKLab color to p that `ok` (given index + 1) allows, as [index + 1, distance]; [0, Infinity] when none. */
export function nearestLab(p: [number, number, number], labs: [number, number, number][], ok?: (n: number) => boolean): [number, number] {
  let [best, d] = [0, Infinity];
  labs.forEach((q, k) => {
    const e = labDistance(p, q);
    if ((!ok || ok(k + 1)) && e < d) [best, d] = [k + 1, e];
  });
  return [best, d];
}
