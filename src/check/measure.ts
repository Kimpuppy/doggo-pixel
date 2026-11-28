// A drawing's numbers: how many colors, how noisy, how banded.
import type { Raster } from "../render/raster.ts";

export interface Measures {
  /** Distinct keys drawn. */
  colors: number;
  /** Opaque pixels. */
  pixels: number;
  /** Share of opaque pixels with no 4-neighbor of their key: noise when high. */
  lone: number;
  /** Banding: runs of different keys, 2 px or longer, in neighboring rows or columns with both ends lined up. */
  banding: { pairs: number; per1000: number };
}

interface Run {
  v: number;
  start: number;
  end: number;
}

function runs(line: number[]): Run[] {
  const out: Run[] = [];
  for (let i = 0; i < line.length; ) {
    let j = i;
    while (j + 1 < line.length && line[j + 1] === line[i]) j++;
    if (line[i] !== 0) out.push({ v: line[i], start: i, end: j });
    i = j + 1;
  }
  return out;
}

function bandPairs(lines: number[][]): number {
  let pairs = 0;
  for (let i = 0; i + 1 < lines.length; i++) {
    const next = runs(lines[i + 1]);
    for (const a of runs(lines[i])) {
      if (a.end - a.start < 1) continue;
      if (next.some((b) => b.v !== a.v && b.start === a.start && b.end === a.end)) pairs++;
    }
  }
  return pairs;
}

export function measure(r: Raster): Measures {
  const keys = new Set<number>();
  let pixels = 0;
  let lone = 0;
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const v = r.get(x, y);
      if (v === 0) continue;
      keys.add(v);
      pixels++;
      if (r.get(x + 1, y) !== v && r.get(x - 1, y) !== v && r.get(x, y + 1) !== v && r.get(x, y - 1) !== v) lone++;
    }
  }
  const rows = Array.from({ length: r.h }, (_, y) => Array.from({ length: r.w }, (_, x) => r.get(x, y)));
  const cols = Array.from({ length: r.w }, (_, x) => Array.from({ length: r.h }, (_, y) => r.get(x, y)));
  const pairs = bandPairs(rows) + bandPairs(cols);
  return {
    colors: keys.size,
    pixels,
    lone: pixels ? lone / pixels : 0,
    banding: { pairs, per1000: pixels ? (pairs * 1000) / pixels : 0 },
  };
}
