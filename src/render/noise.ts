// Seeded numbers and noise, the same on every build: what the shapes (draw.ts) and the particles draw their uneven parts with.
/** A number from 0 to 1 for a place on a seeded grid: the same on every build. */
export function gridValue(i: number, j: number, seed: number): number {
  return seeded(Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ seed)();
}

/** Smooth noise from 0 to 1 over a seeded grid. */
export function smoothNoise(x: number, y: number, seed: number): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const node = (i: number, j: number) => gridValue(i, j, seed);
  const smooth = (u: number) => u * u * (3 - 2 * u);
  const [u, v] = [smooth(x - ix), smooth(y - iy)];
  const above = node(ix, iy) + (node(ix + 1, iy) - node(ix, iy)) * u;
  const below = node(ix, iy + 1) + (node(ix + 1, iy + 1) - node(ix, iy + 1)) * u;
  return above + (below - above) * v;
}

/** A seeded random: the same numbers on every build (mulberry32, as the art files' rng()). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number from 0 to 1 for a pair of whole numbers: the same on every build. */
export const mix = (i: number, j: number): number => {
  let v = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
};

/** Smooth noise from 0 to 1 over a plane, for a front that isn't a straight line. */
export function patchy(x: number, y: number, seed: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const soft = (u: number) => u * u * (3 - 2 * u);
  const [u, w] = [soft(x - i), soft(y - j)];
  const at = (a: number, b: number) => mix(a + seed * 131, b + seed * 977);
  const [p, q] = [at(i, j) + (at(i + 1, j) - at(i, j)) * u, at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u];
  return p + (q - p) * w;
}
