// 1 px line flaws (Pedro Medeiros, Saint11; pxl's lineFlaws):
// - L-corner: a 3 px elbow where the line could step diagonally; a shape's corner (both arms 2 px or longer) is meant.
// - jaggy: a run out of order along a stretch; steady slopes and curves with at most one turn read smooth.
// A line: pixels of one key in no 2x2 block of it, touching clear (canvas edge counts), in pieces of `minLength` px or more.
import { connected, N4, N8 } from "../core/regions.ts";
import type { Raster } from "../render/raster.ts";

export interface LineFlaws {
  /** How many line pieces there were to read. */
  lines: number;
  lCorners: [number, number][];
  jaggies: [number, number][];
}

export function lineFlaws(r: Raster, minLength = 4): LineFlaws {
  const { w, h } = r;
  const line = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = r.get(x, y);
      if (v === 0) continue;
      const inBlock = [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dy]) => {
        const x0 = x + dx;
        const y0 = y + dy;
        return r.get(x0, y0) === v && r.get(x0 + 1, y0) === v && r.get(x0, y0 + 1) === v && r.get(x0 + 1, y0 + 1) === v;
      });
      if (!inBlock && N8.some(([dx, dy]) => r.get(x + dx, y + dy) === 0)) line[y * w + x] = 1;
    }
  }
  const on = (x: number, y: number, v: number) => x >= 0 && y >= 0 && x < w && y < h && line[y * w + x] === 1 && r.data[y * w + x] === v;
  const neighbors = (x: number, y: number, v: number) => N8.filter(([dx, dy]) => on(x + dx, y + dy, v)).map(([dx, dy]) => [x + dx, y + dy] as [number, number]);

  // pieces: 8-connected pixels of one key on the line mask
  const seen = new Uint8Array(w * h);
  const grid = { w, h };
  const pieces: { v: number; px: [number, number][] }[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!line[i] || seen[i]) continue;
    const v = r.data[i];
    const px = connected(i, grid, N8, seen, (k) => line[k] === 1 && r.data[k] === v).map((j): [number, number] => [j % w, Math.floor(j / w)]);
    if (px.length >= minLength) pieces.push({ v, px: px.sort((a, b) => a[1] - b[1] || a[0] - b[0]) });
  }

  const lCorners: [number, number][] = [];
  const flagged = new Set<number>();
  const arm = (x: number, y: number, dx: number, dy: number, v: number) => {
    let n = 0;
    while (on(x + (n + 1) * dx, y + (n + 1) * dy, v)) n++;
    return n;
  };
  for (const { v, px } of pieces) {
    for (const [x, y] of px) {
      // an elbow: one neighbor across, one up or down, and the line stays joined without it
      const hs = [-1, 1].filter((dx) => on(x + dx, y, v));
      const vs = [-1, 1].filter((dy) => on(x, y + dy, v));
      if (hs.length !== 1 || vs.length !== 1 || !redundant(neighbors(x, y, v))) continue;
      if (arm(x, y, hs[0], 0, v) >= 2 && arm(x, y, 0, vs[0], v) >= 2) continue;
      if (N4.some(([dx, dy]) => flagged.has((y + dy) * w + x + dx))) continue;
      flagged.add(y * w + x);
      lCorners.push([x, y]);
    }
  }

  const jaggies: [number, number][] = [];
  for (const { v, px } of pieces) {
    if (px.length < 5 || px.some(([x, y]) => neighbors(x, y, v).length > 2)) continue;
    const path = walk(px, (x, y) => neighbors(x, y, v));
    for (const stretch of stretches(path)) {
      const bad = jaggyIn(stretch);
      if (bad) jaggies.push(bad);
    }
  }
  return { lines: pieces.length, lCorners, jaggies };
}

/** Whether a pixel's neighbors still touch one another (8-connected) without it. */
function redundant(nb: [number, number][]): boolean {
  const reached = new Set([0]);
  const todo = [0];
  while (todo.length) {
    const [ax, ay] = nb[todo.pop()!];
    nb.forEach(([bx, by], j) => {
      if (!reached.has(j) && Math.abs(ax - bx) <= 1 && Math.abs(ay - by) <= 1) {
        reached.add(j);
        todo.push(j);
      }
    });
  }
  return reached.size === nb.length;
}

/** A simple piece as an ordered path, from an end (or, for a ring, from its first pixel). */
function walk(px: [number, number][], nb: (x: number, y: number) => [number, number][]): [number, number][] {
  const key = (p: [number, number]) => `${p[0]},${p[1]}`;
  const start = px.find(([x, y]) => nb(x, y).length === 1) ?? px[0];
  const path: [number, number][] = [start];
  const visited = new Set([key(start)]);
  for (;;) {
    const [x, y] = path[path.length - 1];
    const next = nb(x, y).find((p) => !visited.has(key(p)));
    if (!next) return path;
    visited.add(key(next));
    path.push(next);
  }
}

interface Stretch {
  /** "h": steps along rows (runs are horizontal), "v": along columns, "d": diagonal only. */
  kind: "h" | "v" | "d";
  pixels: [number, number][];
}

/** Cuts a path where it changes the way it steps: a stretch keeps its x and y directions. */
function stretches(path: [number, number][]): Stretch[] {
  const out: Stretch[] = [];
  let cur: Stretch = { kind: "d", pixels: [path[0]] };
  let sx = 0;
  let sy = 0;
  for (let i = 1; i < path.length; i++) {
    const dx = path[i][0] - path[i - 1][0];
    const dy = path[i][1] - path[i - 1][1];
    const kind = dy === 0 ? "h" : dx === 0 ? "v" : "d";
    const clash = (kind !== "d" && cur.kind !== "d" && kind !== cur.kind) || (dx !== 0 && sx !== 0 && dx !== sx) || (dy !== 0 && sy !== 0 && dy !== sy);
    if (clash) {
      out.push(cur);
      cur = { kind: "d", pixels: [path[i - 1]] };
      sx = 0;
      sy = 0;
    }
    if (kind !== "d") cur.kind = kind;
    if (dx !== 0) sx = dx;
    if (dy !== 0) sy = dy;
    cur.pixels.push(path[i]);
  }
  out.push(cur);
  return out;
}

/** The first pixel of a run out of order in a stretch, or undefined when it reads smooth. */
function jaggyIn(s: Stretch): [number, number] | undefined {
  if (s.kind === "d") return undefined;
  const runs: { n: number; at: [number, number] }[] = [];
  let n = 1;
  let at = s.pixels[0];
  for (let i = 1; i < s.pixels.length; i++) {
    const along = s.kind === "h" ? s.pixels[i][1] === s.pixels[i - 1][1] : s.pixels[i][0] === s.pixels[i - 1][0];
    if (along) n++;
    else {
      runs.push({ n, at });
      n = 1;
      at = s.pixels[i];
    }
  }
  runs.push({ n, at });
  const inner = runs.slice(1, -1);
  if (inner.length < 3) return undefined;
  const lengths = inner.map((r) => r.n);
  if (Math.max(...lengths) - Math.min(...lengths) <= 1) return undefined;

  let turns = 0;
  let last = 0;
  for (let i = 1; i < lengths.length; i++) {
    const d = Math.sign(lengths[i] - lengths[i - 1]);
    if (d === 0) continue;
    if (last !== 0 && d !== last) turns++;
    last = d;
  }
  for (let i = 1; i + 1 < lengths.length; i++) {
    const up = lengths[i] > lengths[i - 1] && lengths[i] > lengths[i + 1];
    const down = lengths[i] < lengths[i - 1] && lengths[i] < lengths[i + 1];
    if (!up && !down) continue;
    const bump = Math.abs(lengths[i] - lengths[i - 1]) >= 2 && Math.abs(lengths[i] - lengths[i + 1]) >= 2;
    if (bump || turns >= 2) return inner[i].at;
  }
  return undefined;
}
