// Small helpers for a build (build.ts): CPU clock, ops and values as text, canvas limit, seeds, grid size and value tests.
import { gridRows } from "../core/grid.ts";
import type { AssetOpts, Item, OpItem } from "../core/model.ts";
import type { Raster } from "./raster.ts";

/** This thread's CPU time (ms), so other programs' load doesn't count. Windows counts it in steps of about 16 ms. */
export const cpuNow = () => {
  const u = (process as unknown as { threadCpuUsage(): { user: number; system: number } }).threadCpuUsage();
  return (u.user + u.system) / 1000;
};

/** An op as it was written, short: rect(2, 10, 12, 4, "B"). */
export const describeOp = (op: OpItem) => {
  const s = `${op.name}(${op.args.map((a) => JSON.stringify(a)).join(", ")})`;
  return s.length > 60 ? `${s.slice(0, 57)}...` : s;
};

/** The longest side of a canvas. A bigger scene is drawn in pieces (tiles, layers); a sheet may be bigger. */
export const MAX_SIZE = 1024;
/** The lowest row any of the frames draws on. */
export const lowestRow = (frames: Raster[]) =>
  Math.max(
    ...frames.map((f) => {
      for (let i = f.data.length - 1; i >= 0; i--) if (f.data[i] !== 0) return Math.floor(i / f.w);
      return -1;
    }),
  );

export const describeValue = (v: unknown) => (typeof v === "string" ? JSON.stringify(v) : v === undefined ? "nothing" : Array.isArray(v) ? "an array" : String(v));

/** The index a written key draws in: 0 for "_" (erases), a palette index, or undefined for neither. */
export const keyIndex = (index: Map<string, number>, key: unknown): number | undefined => (key === "_" ? 0 : typeof key === "string" ? index.get(key) : undefined);

/** Each px of a w x h picture at (dx, dy) within a point's reach (`avoid` by name): what a track's avoid and a burst's keep off. */
export function eachKeptOff(w: number, h: number, dx: number, dy: number, avoid: Record<string, number>, points: { name: string; x: number; y: number }[], visit: (x: number, y: number) => void): void {
  for (const p of points) {
    const reach = avoid[p.name];
    if (reach === undefined) continue;
    for (let y = Math.max(0, Math.ceil(p.y - reach - dy)); y <= Math.min(h - 1, Math.floor(p.y + reach - dy)); y++) {
      for (let x = Math.max(0, Math.ceil(p.x - reach - dx)); x <= Math.min(w - 1, Math.floor(p.x + reach - dx)); x++) {
        if ((x + dx - p.x) ** 2 + (y + dy - p.y) ** 2 <= reach * reach) visit(x, y);
      }
    }
  }
}

/** FNV-1a: an asset's default seed, from its name. */
export function hashName(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  return h >>> 0;
}


/** The size of an asset's grid items, drawn at (0, 0): the widest row by the most rows. */
export function gridSize(items: Item[]): { w: number; h: number } | undefined {
  let w = 0;
  let h = 0;
  let any = false;
  const visit = (list: Item[]) => {
    for (const item of list) {
      if (item.kind === "grid") {
        const rows = gridRows(item.text);
        any = true;
        h = Math.max(h, rows.length);
        for (const row of rows) w = Math.max(w, [...row].length);
      } else if (item.kind === "frame" || item.kind === "behind") visit(item.items);
    }
  };
  visit(items);
  return any ? { w, h } : undefined;
}

export const hasBehind = (items: Item[]): boolean => items.some((i) => i.kind === "behind" || (i.kind === "frame" && hasBehind(i.items)));

export const mirrored = (n: number, m: AssetOpts["mx"]) => (m === "c" ? 2 * n - 1 : m ? 2 * n : n);

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const isPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n));
