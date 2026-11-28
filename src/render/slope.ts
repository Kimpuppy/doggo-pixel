// Slopes and angles snapped to the nearest one whose stairs are even (draw.ts).

/** Slopes whose stairs are even, as run and rise: flat, 3:1, 2:1, 1:1, 1:2, 1:3, upright. */
const CLEAN = [
  [1, 0],
  [3, 1],
  [2, 1],
  [1, 1],
  [1, 2],
  [1, 3],
  [0, 1],
];

/**
 * (dx, dy) turned to the nearest even slope, about as long, ending where its last stair ends.
 * n stairs of a:b span a*n - 1 by b*n - 1.
 */
export function cleanSlope(dx: number, dy: number): [number, number] {
  const len = Math.hypot(dx, dy);
  if (len === 0) return [0, 0];
  let best: [number, number] = [0, 0];
  let bestCos = -2;
  for (const [a, b] of CLEAN) {
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const cos = (dx * sx * a + dy * sy * b) / (len * Math.hypot(a, b));
      if (cos > bestCos + 1e-12) {
        const n = Math.max(2, Math.round(len / Math.hypot(a, b)));
        const span = (s: number) => (s === 0 ? 0 : s * n - 1);
        // flat or upright: as long as asked
        const v: [number, number] = a === 0 || b === 0 ? [sx * a * Math.round(len), sy * b * Math.round(len)] : [sx * span(a), sy * span(b)];
        [best, bestCos] = [v, cos];
      }
    }
  }
  return best;
}

/** Degrees turned to the nearest angle that leaves a straight edge on an even slope (18.43, 26.57, 45, ...). */
export function cleanAngle(deg: number): number {
  const angles = CLEAN.flatMap(([a, b]) => {
    const t = (Math.atan2(b, a) * 180) / Math.PI;
    return [t, t + 90, t + 180, t + 270];
  });
  const off = (a: number) => Math.abs((((deg - a) % 360) + 540) % 360 - 180);
  const best = angles.reduce((p, q) => (off(q) < off(p) - 1e-9 ? q : p));
  // keep the turns the caller counted (rot 400 snaps near 40, not near -320)
  return best + 360 * Math.round((deg - best) / 360);
}
