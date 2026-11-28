// Shapes drawn into a raster by fixed algorithms, the same on every platform: Bresenham lines, midpoint ellipses, scanline polygons.
import { N4, N8 } from "../core/regions.ts";
import { Raster } from "./raster.ts";
export type { Clump, CrumbleOptions, Sweep } from "./draw-fx.ts";
export { aura, bolt, crumble, crumbleClumps, scan, sweep, trail } from "./draw-fx.ts";
export { cutBelow, cutTo, fadeOnCanvas, lifted, madeFrom } from "./draw-track.ts";
export { cleanAngle, cleanSlope } from "./slope.ts";

export function rect(r: Raster, x: number, y: number, w: number, h: number, v: number): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) r.set(xx, yy, v);
}

export function hline(r: Raster, x0: number, x1: number, y: number, v: number): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) r.set(x, y, v);
}

export function line(r: Raster, x0: number, y0: number, x1: number, y1: number, v: number): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    r.set(x0, y0, v);
    if (x0 === x1 && y0 === y1) return;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

/** A midpoint ellipse centered on a pixel; `fill` paints the inside too. rx = ry is a circle. */
export function ellipse(r: Raster, cx: number, cy: number, rx: number, ry: number, v: number, fill: boolean): void {
  if (rx === 0 || ry === 0) return line(r, cx - rx, cy - ry, cx + rx, cy + ry, v);
  const plot = (x: number, y: number) => {
    if (fill) {
      hline(r, cx - x, cx + x, cy + y, v);
      hline(r, cx - x, cx + x, cy - y, v);
    } else {
      r.set(cx + x, cy + y, v);
      r.set(cx - x, cy + y, v);
      r.set(cx + x, cy - y, v);
      r.set(cx - x, cy - y, v);
    }
  };
  const a2 = rx * rx;
  const b2 = ry * ry;
  let x = 0;
  let y = ry;
  let d1 = b2 - a2 * ry + a2 / 4;
  let dx = 2 * b2 * x;
  let dy = 2 * a2 * y;
  while (dx < dy) {
    plot(x, y);
    if (d1 < 0) {
      x++;
      dx += 2 * b2;
      d1 += dx + b2;
    } else {
      x++;
      y--;
      dx += 2 * b2;
      dy -= 2 * a2;
      d1 += dx - dy + b2;
    }
  }
  let d2 = b2 * (x + 0.5) * (x + 0.5) + a2 * (y - 1) * (y - 1) - a2 * b2;
  while (y >= 0) {
    plot(x, y);
    if (d2 > 0) {
      y--;
      dy -= 2 * a2;
      d2 += a2 - dy;
    } else {
      y--;
      x++;
      dx += 2 * b2;
      dy -= 2 * a2;
      d2 += dx - dy + a2;
    }
  }
}

/** A filled polygon (even-odd) plus its edges; spans are rounded like the edges, so no gap opens between them. */
export function poly(r: Raster, pts: [number, number][], v: number): void {
  const ys = pts.map((p) => p[1]);
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) hline(r, Math.round(xs[i]), Math.round(xs[i + 1]), y, v);
  }
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    line(r, ax, ay, bx, by, v);
  }
}

/** Repaints the 4-connected region of (x, y)'s index. */
/** A Bayer 4x4 matrix: the order pixels go in, so what is left stays even at every amount. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** With a from: how long the fade's front is, as a share of the way across the drawing. */
const FADE_FRONT = 0.5;

export type FadeFrom = "left" | "right" | "top" | "bottom" | [number, number];

/** Whether a pixel is one of those gone when this share has faded. */
export function ditherGone(x: number, y: number, share: number): boolean {
  return share > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/** A round light: middle, power there, reach (where it falls to 0), and an optional falloff of its own. */
export type Light = [x: number, y: number, power: number, reach: number, falloff?: number];

/**
 * Round lights as a picture: at each px the strongest, power * (1 - d / reach) ** falloff (rows counted squash times), takes the key
 * of the last mark it passes. band shifts each mark by -band / 2 to band / 2 in Bayer order, so steps don't show as rings.
 */
export function lights(r: Raster, list: Light[], marks: number[], keys: number[], band: number, falloff: number, squash: number): void {
  if (!list.length) return;
  const x0 = Math.max(0, Math.floor(Math.min(...list.map((l) => l[0] - l[3]))));
  const x1 = Math.min(r.w - 1, Math.ceil(Math.max(...list.map((l) => l[0] + l[3]))));
  const y0 = Math.max(0, Math.floor(Math.min(...list.map((l) => l[1] - l[3] / squash))));
  const y1 = Math.min(r.h - 1, Math.ceil(Math.max(...list.map((l) => l[1] + l[3] / squash))));
  if (x1 < x0 || y1 < y0) return;
  const w = x1 - x0 + 1;
  // the strongest value at each px of the box, filled one light at a time over the rows and columns it reaches
  const most = new Float64Array(w * (y1 - y0 + 1));
  for (const [lx, ly, power, reach, own] of list) {
    if (power <= 0) continue;
    const ya = Math.max(y0, Math.floor(ly - reach / squash));
    const yb = Math.min(y1, Math.ceil(ly + reach / squash));
    for (let y = ya; y <= yb; y++) {
      const dy = (y - ly) * squash;
      if (Math.abs(dy) >= reach) continue;
      // one px more each side so rounding never drops a px; d < reach decides
      const half = Math.sqrt(reach * reach - dy * dy);
      const xa = Math.max(x0, Math.floor(lx - half) - 1);
      const xb = Math.min(x1, Math.ceil(lx + half) + 1);
      for (let x = xa, i = (y - y0) * w + xa - x0; x <= xb; x++, i++) {
        if (power <= most[i]) continue;
        const d = Math.sqrt((x - lx) * (x - lx) + dy * dy);
        if (d < reach) most[i] = Math.max(most[i], power * (1 - d / reach) ** (own ?? falloff));
      }
    }
  }
  for (let y = y0, i = 0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++, i++) {
      if (most[i] <= 0) continue;
      const nudge = ((BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * band;
      let n = 0;
      while (n < marks.length && most[i] > marks[n] + nudge) n++;
      if (n) r.set(x, y, keys[n - 1]);
    }
  }
}

/** Erases a region's drawn pixels in Bayer order (0 none, 1 all); with from, a front crosses from that side or point. */
export function fade(r: Raster, amount: number, [x0, y0, w, h]: [number, number, number, number], from?: FadeFrom): void {
  const far = (x: number, y: number) =>
    from === "left" ? x : from === "right" ? -x : from === "top" ? y : from === "bottom" ? -y : Array.isArray(from) ? Math.hypot(x + 0.5 - from[0], y + 0.5 - from[1]) : 0;
  const drawn: [number, number][] = [];
  for (let y = Math.max(0, y0); y < Math.min(r.h, y0 + h); y++) {
    for (let x = Math.max(0, x0); x < Math.min(r.w, x0 + w); x++) if (r.get(x, y) !== 0) drawn.push([x, y]);
  }
  const dist = drawn.map(([x, y]) => far(x, y));
  // one at a time: spreading over about 120,000 px into Math.min overflows the stack
  let [near, end] = [Infinity, -Infinity];
  for (const d of dist) [near, end] = [Math.min(near, d), Math.max(end, d)];
  drawn.forEach(([x, y], i) => {
    const across = end > near ? (dist[i] - near) / (end - near) : 0;
    const share = from === undefined ? amount : Math.max(0, Math.min(1, (amount * (1 + FADE_FRONT) - across) / FADE_FRONT));
    if (ditherGone(x, y, share)) r.set(x, y, 0);
  });
}

/** A cross of four arms, `arm` px long, keys from its middle to the tips. */
export function glint(r: Raster, x: number, y: number, arm: number, keys: number[]): void {
  for (let d = arm; d >= 0; d--) {
    const v = keys[Math.floor((d / (arm + 1)) * keys.length)];
    for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) r.set(x + dx, y + dy, v);
  }
}

/** Part of an ellipse's 1 px ring: the angles (0 right, 90 down) going from a0 to a1, either way round. */
export function arc(r: Raster, cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, v: number): void {
  // drawn apart, so what falls off the canvas counts only if it is on the arc
  const ring = new Raster(2 * rx + 1, 2 * ry + 1);
  ellipse(ring, rx, ry, rx, ry, 1, false);
  const span = Math.abs(a1 - a0);
  const dir = Math.sign(a1 - a0);
  for (let y = 0; y < ring.h; y++) {
    for (let x = 0; x < ring.w; x++) {
      if (ring.get(x, y) === 0) continue;
      const a = (Math.atan2((y - ry) / Math.max(ry, 1), (x - rx) / Math.max(rx, 1)) * 180) / Math.PI;
      if (span >= 360 || (((a - a0) * dir) % 360 + 360) % 360 <= span) r.set(cx - rx + x, cy - ry + y, v);
    }
  }
}

export function fill(r: Raster, x: number, y: number, v: number): void {
  // on a tiled canvas the region goes on across the edge
  const start = r.index(x, y);
  if (start < 0) return;
  const from = r.data[start];
  if (from === v) return;
  const todo: number[] = [x, y];
  while (todo.length) {
    const py = todo.pop()!;
    const px = todo.pop()!;
    const i = r.index(px, py);
    if (i < 0 || r.data[i] !== from) continue;
    r.set(px, py, v);
    const [qx, qy] = [i % r.w, Math.floor(i / r.w)];
    todo.push(qx + 1, qy, qx - 1, qy, qx, qy + 1, qx, qy - 1);
  }
}

/**
 * An outline, after growing the canvas by 1: each clear pixel next to an opaque one takes keyFor of the first one beside it
 * (right, left, below, above, then corners with diagonals).
 */
export function outlineBy(r: Raster, diagonals: boolean, keyFor: (from: number) => number): Raster {
  const src = r.pad(1);
  const out = src.clone();
  const nb = diagonals ? N8 : N4;
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      if (src.get(x, y) !== 0) continue;
      let from = 0;
      for (let i = 0; i < nb.length && from === 0; i++) from = src.get(x + nb[i][0], y + nb[i][1]);
      if (from !== 0) out.set(x, y, keyFor(from));
    }
  }
  return out;
}

/** An outline: every clear pixel next to an opaque one, after growing the canvas by 1. */
export function outline(r: Raster, v: number, diagonals: boolean): Raster {
  return outlineBy(r, diagonals, () => v);
}

/** An inside outline, the canvas unchanged: each opaque pixel next to a clear one (or the edge) takes keyFor of its own key. */
export function inlineBy(r: Raster, keyFor: (own: number) => number): Raster {
  const out = r.clone();
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const v = r.get(x, y);
      if (v === 0) continue;
      // a tiled axis's edge is no edge: the other side goes on there (r.wrap)
      const edge = (!r.wrap?.x && (x === 0 || x === r.w - 1)) || (!r.wrap?.y && (y === 0 || y === r.h - 1));
      if (edge || r.get(x + 1, y) === 0 || r.get(x - 1, y) === 0 || r.get(x, y + 1) === 0 || r.get(x, y - 1) === 0) out.set(x, y, keyFor(v));
    }
  }
  return out;
}

/** An inside outline: every opaque pixel next to a clear one (or the edge), the canvas unchanged. */
export function inline(r: Raster, v: number): Raster {
  return inlineBy(r, () => v);
}

/**
 * A band: parallel lines from (x0, y0) out by (dx, dy), one per key across it (left to right when steep, top to bottom when flat),
 * the middle (left of two) through (x0, y0). tip closes the far end with the first key, as a blade's point.
 */
export function band(r: Raster, x0: number, y0: number, dx: number, dy: number, keys: number[], tip: boolean): void {
  const steep = Math.abs(dy) >= Math.abs(dx);
  const middle = Math.floor((keys.length - 1) / 2);
  const across = (o: number): [number, number] => (steep ? [o, 0] : [0, o]);
  keys.forEach((v, i) => {
    const [ox, oy] = across(i - middle);
    line(r, x0 + ox, y0 + oy, x0 + dx + ox, y0 + dy + oy, v);
  });
  if (!tip || keys.length < 3) return;
  const [sx, sy] = steep ? [0, Math.sign(dy)] : [Math.sign(dx), 0];
  for (let i = 1; i < keys.length - 1; i++) {
    const [ox, oy] = across(i - middle);
    r.set(x0 + dx + sx + ox, y0 + dy + sy + oy, keys[0]);
  }
}
