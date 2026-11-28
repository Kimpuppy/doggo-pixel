// What turning a part by RotSprite surely lost, using Turned.from:
//   dots      small dots (an eye, a rivet) no turned pixel comes from
//   sections  a key's region (4-way) of SECTION_MIN px or more that is gone, or in pieces (8-way)
//   apart     two materials that touched TOUCH_MIN times or more and touch no more
// thin: every pixel within THIN px of the clear, a line better drawn again. A small shape turned to a blob isn't counted.
import { connected, N4, N8, type Ways } from "../core/regions.ts";
import { isDot } from "../imaging/shrink.ts";
import type { Raster } from "./raster.ts";
import type { Turned } from "./rotsprite.ts";

const SECTION_MIN = 3;
const TOUCH_MIN = 2;
const THIN = 2;

export interface TurnLoss {
  /** Positions in the turned image: where the lost dot's or section's middle turned to. */
  dots: { key: number; at: [number, number] }[];
  sections: { key: number; size: number; pieces: number; at: [number, number] }[];
  /** Key pairs, one for each pair of materials: the two that touched most. */
  apart: [number, number][];
  thin: boolean;
}

/** Regions of pixels where `keep` holds, joined (by `nb`) where `same` holds: each pixel's region, or -1. */
function regions(w: number, h: number, keep: (i: number) => boolean, nb: Ways, same: (i: number, j: number) => boolean): Int32Array {
  const id = new Int32Array(w * h).fill(-1);
  const seen = new Uint8Array(w * h);
  const grid = { w, h };
  let n = 0;
  for (let s = 0; s < w * h; s++) {
    if (!keep(s) || seen[s]) continue;
    for (const i of connected(s, grid, nb, seen, (j, i) => keep(j) && same(i, j))) id[i] = n;
    n++;
  }
  return id;
}

/** How many times each pair of materials touches (4-way), and the key pair of each that touches most. */
function touching(w: number, h: number, key: (i: number) => number, mat: (k: number) => number): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = key(y * w + x);
      if (!a) continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (x + dx >= w || y + dy >= h) continue;
        const b = key((y + dy) * w + x + dx);
        if (!b || mat(a) === mat(b)) continue;
        const [ka, kb] = mat(a) < mat(b) ? [a, b] : [b, a];
        const m = `${mat(ka)} ${mat(kb)}`;
        const keys = out.get(m) ?? out.set(m, new Map()).get(m)!;
        keys.set(`${ka} ${kb}`, (keys.get(`${ka} ${kb}`) ?? 0) + 1);
      }
    }
  }
  return out;
}

/** The loss of `src` turned `deg` clockwise about `pivot` into `t`; keys in `skip` aren't counted. mat: material, lum: lightness. */
export function turnLoss(src: Raster, t: Turned, deg: number, pivot: { x: number; y: number }, mat: (k: number) => number, lum: (k: number) => number, skip: Set<number>): TurnLoss {
  const counted = (v: number) => v !== 0 && !skip.has(v);
  const sid = regions(src.w, src.h, (i) => counted(src.data[i]), N4, (i, j) => src.data[i] === src.data[j]);
  const cells: number[][] = [];
  sid.forEach((s, i) => s >= 0 && (cells[s] ??= []).push(i));
  // each turned pixel's source region; pieces: turned pixels of one region joined 8-way
  const tag = new Int32Array(t.img.w * t.img.h).fill(-1);
  t.from.forEach((f, i) => f >= 0 && t.img.data[i] !== 0 && (tag[i] = sid[f]));
  const pid = regions(t.img.w, t.img.h, (i) => tag[i] >= 0, N8, (i, j) => tag[i] === tag[j]);
  const got = cells.map(() => 0);
  const pieces = cells.map(() => new Set<number>());
  tag.forEach((s, i) => {
    if (s < 0) return;
    got[s]++;
    pieces[s].add(pid[i]);
  });

  const rad = (deg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
  const turnedTo = (c: number[]): [number, number] => {
    const mx = c.reduce((a, i) => a + (i % src.w) + 0.5, 0) / c.length - pivot.x;
    const my = c.reduce((a, i) => a + Math.floor(i / src.w) + 0.5, 0) / c.length - pivot.y;
    return [Math.floor(t.pivot.x + mx * cos - my * sin), Math.floor(t.pivot.y + mx * sin + my * cos)];
  };
  const dots: TurnLoss["dots"] = [];
  const sections: TurnLoss["sections"] = [];
  const dotted = cells.map(() => false);
  cells.forEach((c, s) => {
    const key = src.data[c[0]];
    const piece = c.map((i): [number, number] => [i % src.w, Math.floor(i / src.w)]);
    if (isDot(src, piece, mat, lum)) {
      dotted[s] = true;
      if (got[s] === 0) dots.push({ key, at: turnedTo(c) });
    } else if (c.length >= SECTION_MIN && (got[s] === 0 || pieces[s].size > 1)) {
      sections.push({ key, size: c.length, pieces: pieces[s].size, at: turnedTo(c) });
    }
  });

  // materials touching, leaving out dots and gone sections (already told)
  const left = (s: number) => s >= 0 && !dotted[s] && got[s] > 0;
  const before = touching(src.w, src.h, (i) => (left(sid[i]) ? src.data[i] : 0), mat);
  const after = touching(t.img.w, t.img.h, (i) => (left(tag[i]) ? t.img.data[i] : 0), mat);
  const apart: [number, number][] = [];
  for (const [m, keys] of before) {
    const total = [...keys.values()].reduce((a, n) => a + n, 0);
    if (total < TOUCH_MIN || after.has(m)) continue;
    const top = [...keys].sort((a, b) => b[1] - a[1])[0][0].split(" ").map(Number);
    apart.push([top[0], top[1]]);
  }

  // thin: no pixel more than THIN from the clear (8-way steps, the canvas edge clear)
  const far = new Int32Array(src.w * src.h).fill(-1);
  const queue: number[] = [];
  for (let i = 0; i < src.w * src.h; i++) {
    if (src.data[i] === 0) continue;
    const [x, y] = [i % src.w, Math.floor(i / src.w)];
    if (N8.some(([dx, dy]) => x + dx < 0 || y + dy < 0 || x + dx >= src.w || y + dy >= src.h || src.data[(y + dy) * src.w + x + dx] === 0)) {
      far[i] = 1;
      queue.push(i);
    }
  }
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    const [x, y] = [i % src.w, Math.floor(i / src.w)];
    for (const [dx, dy] of N8) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= src.w || y + dy >= src.h) continue;
      const j = (y + dy) * src.w + x + dx;
      if (src.data[j] !== 0 && far[j] < 0) {
        far[j] = far[i] + 1;
        queue.push(j);
      }
    }
  }
  const thin = far.every((d) => d <= THIN);
  return { dots, sections, apart, thin };
}
