// A generated part against its base (dgpx_generate's base), cell for cell: how much of the approved drawing it kept.
// A change touching newly drawn cells is that drawing covering the base; one apart from it is unexplained.
import { connected, N8_ROWS } from "../core/regions.ts";
import type { Raster } from "../render/raster.ts";

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cells: number;
}

export interface Compared {
  /** Cells the base drew. */
  drawn: number;
  /** Of those, cells the result kept the same key in. */
  kept: number;
  /** Cells the result drew in another key. */
  changed: number;
  /** Cells the result left clear. */
  erased: number;
  /** Cells the base left clear that the result drew. */
  added: number;
  /** Changed and erased cells in 8-way clusters: those touching an added cell, those apart, and where the biggest apart ones are. */
  joined: number;
  apart: number;
  apartAt: Box[];
}

const BOXES = 3;

/** `base` holds the base's keys (0 clear); both are the same size. */
export function compareWithBase(result: Raster, base: Raster): Compared {
  const { w, h } = base;
  let [drawn, kept, changed, erased, added] = [0, 0, 0, 0, 0];
  // 1: changed or erased, 2: added
  const marks = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const [b, r] = [base.data[i], result.data[i]];
    if (b === 0) {
      if (r !== 0) {
        added++;
        marks[i] = 2;
      }
      continue;
    }
    drawn++;
    if (r === b) kept++;
    else {
      if (r === 0) erased++;
      else changed++;
      marks[i] = 1;
    }
  }
  // clusters of changed and erased cells, 8-way; joined when one of them touches an added cell
  let [joined, apart] = [0, 0];
  const boxes: Box[] = [];
  const seen = new Uint8Array(w * h);
  const grid = { w, h };
  for (let i = 0; i < w * h; i++) {
    if (marks[i] !== 1 || seen[i]) continue;
    const box = { x0: w, y0: h, x1: -1, y1: -1, cells: 0 };
    let touches = false;
    for (const j of connected(i, grid, N8_ROWS, seen, (k) => marks[k] === 1)) {
      const [x, y] = [j % w, Math.floor(j / w)];
      Object.assign(box, { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y), cells: box.cells + 1 });
      for (const [dx, dy] of N8_ROWS) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && marks[ny * w + nx] === 2) touches = true;
      }
    }
    if (touches) joined += box.cells;
    else {
      apart += box.cells;
      boxes.push(box);
    }
  }
  boxes.sort((a, b) => b.cells - a.cells || a.y0 - b.y0 || a.x0 - b.x0);
  return { drawn, kept, changed, erased, added, joined, apart, apartAt: boxes.slice(0, BOXES) };
}
