// Synthetic drawings for the line-flaw detector: 20 with a flaw planted on purpose and 10 clean ones.
// Key 1 is the line; the rest is clear.
import * as draw from "../src/render/draw.ts";
import { Raster } from "../src/render/raster.ts";

export interface Case {
  name: string;
  kind: "lCorner" | "jaggy" | "clean";
  r: Raster;
}

const turned = (r: Raster, how: string) => (how === "x" ? r.flipX() : how === "y" ? r.flipY() : how === "r" ? r.rot90() : r);

/** A line built from run lengths: each run along the major axis, then one diagonal step. */
function fromRuns(runs: number[], major: "h" | "v"): Raster {
  const len = runs.reduce((a, b) => a + b, 0);
  const r = new Raster(major === "h" ? len + 2 : runs.length + 2, major === "h" ? runs.length + 2 : len + 2);
  let a = 1;
  let b = 1;
  for (const n of runs) {
    for (let i = 0; i < n; i++) major === "h" ? r.set(a + i, b, 1) : r.set(b, a + i, 1);
    a += n;
    b += 1;
  }
  return r;
}

function bresenham(x1: number, y1: number): Raster {
  const r = new Raster(x1 + 3, y1 + 3);
  draw.line(r, 1, 1, x1 + 1, y1 + 1, 1);
  return r;
}

/** A clean line with one extra pixel beside an interior diagonal step: an L-corner. */
function doubled(x1: number, y1: number, at: number): Raster {
  const r = bresenham(x1, y1);
  const px: [number, number][] = [];
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.get(x, y)) px.push([x, y]);
  px.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  for (let i = at; i + 1 < px.length; i++) {
    const [ax, ay] = px[i];
    const [bx, by] = px[i + 1];
    if (ax !== bx && ay !== by) {
      r.set(bx, ay, 1);
      return r;
    }
  }
  throw new Error("no diagonal step to double");
}

/** A 4-connected staircase: every step an L. */
function staircase(steps: number, run: number): Raster {
  const r = new Raster(steps * run + 2, steps + 2);
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i <= run; i++) r.set(1 + s * run + i, 1 + s, 1);
  }
  return r;
}

export const CASES: Case[] = [
  { name: "doubled 1:1", kind: "lCorner", r: doubled(12, 12, 4) },
  { name: "doubled 2:1", kind: "lCorner", r: doubled(16, 8, 3) },
  { name: "doubled 3:1 flipped", kind: "lCorner", r: turned(doubled(18, 6, 5), "x") },
  { name: "doubled 1:2 turned", kind: "lCorner", r: turned(doubled(7, 14, 2), "r") },
  { name: "doubled 5:2 flipped y", kind: "lCorner", r: turned(doubled(15, 6, 6), "y") },
  { name: "staircase run 1", kind: "lCorner", r: staircase(6, 1) },
  { name: "staircase run 2", kind: "lCorner", r: staircase(5, 2) },
  { name: "staircase turned", kind: "lCorner", r: turned(staircase(5, 1), "r") },
  { name: "doubled near the end", kind: "lCorner", r: doubled(10, 10, 7) },
  { name: "doubled 4:3", kind: "lCorner", r: turned(doubled(16, 12, 4), "x") },

  { name: "bump 2 2 4 2 2", kind: "jaggy", r: fromRuns([2, 2, 2, 4, 2, 2, 2], "h") },
  { name: "1 3 1 3", kind: "jaggy", r: fromRuns([2, 1, 3, 1, 3, 1, 2], "h") },
  { name: "dip 3 1 3", kind: "jaggy", r: fromRuns([3, 3, 1, 3, 3], "h") },
  { name: "bump 2 5 2", kind: "jaggy", r: fromRuns([2, 2, 5, 2, 2], "v") },
  { name: "dip 1 1 3 1 1", kind: "jaggy", r: fromRuns([1, 1, 1, 3, 1, 1, 1], "v") },
  { name: "4 2 4 2", kind: "jaggy", r: fromRuns([3, 4, 2, 4, 2, 4, 3], "h") },
  { name: "two turns 1 2 1 3 1", kind: "jaggy", r: fromRuns([1, 1, 2, 1, 3, 1, 1], "h") },
  { name: "bump flipped", kind: "jaggy", r: turned(fromRuns([2, 2, 2, 4, 2, 2, 2], "h"), "x") },
  { name: "1 3 1 3 turned", kind: "jaggy", r: turned(fromRuns([2, 1, 3, 1, 3, 1, 2], "h"), "r") },
  { name: "dip flipped y", kind: "jaggy", r: turned(fromRuns([3, 3, 1, 3, 3], "v"), "y") },

  { name: "line 20:7", kind: "clean", r: bresenham(20, 7) },
  { name: "line 1:1", kind: "clean", r: bresenham(15, 15) },
  { name: "line 7:20", kind: "clean", r: bresenham(7, 20) },
  { name: "line 25:4", kind: "clean", r: bresenham(25, 4) },
  { name: "curve 1 1 2 3 4", kind: "clean", r: fromRuns([1, 1, 1, 2, 3, 4, 4], "h") },
  { name: "s-curve 1 2 3 2 1", kind: "clean", r: fromRuns([1, 1, 2, 3, 2, 1, 1], "h") },
  {
    name: "ring r 6",
    kind: "clean",
    r: (() => {
      const r = new Raster(15, 15);
      draw.ellipse(r, 7, 7, 6, 6, 1, false);
      return r;
    })(),
  },
  {
    name: "ellipse ring 10x5",
    kind: "clean",
    r: (() => {
      const r = new Raster(23, 13);
      draw.ellipse(r, 11, 6, 10, 5, 1, false);
      return r;
    })(),
  },
  {
    name: "box outlines, a T and a filled circle",
    kind: "clean",
    r: (() => {
      const r = new Raster(30, 16);
      draw.rect(r, 1, 1, 10, 7, 1);
      draw.rect(r, 2, 2, 8, 5, 0);
      draw.rect(r, 13, 1, 3, 3, 1);
      r.set(14, 2, 0);
      draw.line(r, 1, 12, 12, 12, 1);
      draw.line(r, 6, 9, 6, 11, 1);
      draw.ellipse(r, 22, 8, 5, 5, 1, true);
      return r;
    })(),
  },
  {
    name: "diamond edges",
    kind: "clean",
    r: (() => {
      const r = new Raster(19, 23);
      const pts: [number, number][] = [[9, 1], [17, 9], [9, 21], [1, 9]];
      pts.forEach((p, i) => draw.line(r, p[0], p[1], pts[(i + 1) % 4][0], pts[(i + 1) % 4][1], 1));
      return r;
    })(),
  },
];
