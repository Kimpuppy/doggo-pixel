// A cut denser than asked, shrunk to size. Each new cell weighs the old cells its box covers and takes:
//   - the outline key, when silhouette outline covers a quarter of the box or more, so the outline stays closed;
//   - else clear, when clear covers more than drawing;
//   - else the most covering material (ramp), then its most covering key; ties to the lower key;
//   - or a small dot (an eye, a rivet), in the cell its center falls in, once per dot.
// Shrinking far still loses what is one old cell wide; the importer warns of it.
import { oklab } from "../core/oklab.ts";
import type { Color } from "../core/model.ts";
import { N4 } from "../core/regions.ts";
import { Raster } from "../render/raster.ts";

export interface Shrunk {
  raster: Raster;
  /** The key kept on the silhouette, if the drawing has clear around it. */
  outline?: number;
  /** Small dots kept against their material's vote: the cells they went to. */
  dots: [number, number][];
}

/** A silhouette's outline key has at least this share of its cells. */
const OUTLINE_SHARE = 0.4;
/** Silhouette outline covering this share of a new cell's box keeps the new cell outline. */
const OUTLINE_BOX = 0.25;
const DOT_MAX = 4;
/** A dot differs from the material around it by this much lightness (OKLab L). */
const DOT_CONTRAST = 0.3;
/** ...and that material covers this share of the cells around it. */
const DOT_RING = 0.6;

/** A key's material is its ramp; a key in several ramps (an outline shared by all, `shared`) is its own, as is a key in none. */
export function materials(ramps: number[][]): { mat: (k: number) => number; shared: Set<number> } {
  const material = new Map<number, number>();
  const shared = new Set<number>();
  ramps.forEach((r, i) => r.forEach((k) => (material.has(k) && material.get(k) !== -(i + 1) ? shared.add(k) : material.set(k, -(i + 1)))));
  for (const k of shared) material.delete(k);
  return { mat: (k: number) => (k === 0 ? 0 : (material.get(k) ?? k)), shared };
}

/** Whether a 4-way piece of one key is a small dot: DOT_MAX cells at most, off the silhouette, in one material, DOT_CONTRAST apart. */
export function isDot(src: Raster, piece: [number, number][], mat: (k: number) => number, lum: (k: number) => number): boolean {
  if (piece.length > DOT_MAX) return false;
  const v = src.get(piece[0][0], piece[0][1]);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= src.w || y >= src.h ? 0 : src.get(x, y));
  const ring = new Map<number, number>();
  const ringKeys = new Map<number, number>();
  let around = 0;
  for (const [px, py] of piece) {
    for (const [dx, dy] of N4) {
      const n = at(px + dx, py + dy);
      if (n === v) continue;
      if (n === 0) return false;
      around++;
      ring.set(mat(n), (ring.get(mat(n)) ?? 0) + 1);
      ringKeys.set(n, (ringKeys.get(n) ?? 0) + 1);
    }
  }
  if (around === 0) return false;
  const [ringMat, ringN] = [...ring].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  if (ringMat === mat(v) || ringN < around * DOT_RING) return false;
  const main = [...ringKeys].filter(([k]) => mat(k) === ringMat).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  return Math.abs(lum(v) - lum(main)) >= DOT_CONTRAST;
}

export function shrink(src: Raster, w: number, h: number, colors: Color[], ramps: number[][] = []): Shrunk {
  const { mat } = materials(ramps);
  const lum = (k: number) => oklab(colors[k - 1])[0];
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= src.w || y >= src.h ? 0 : src.get(x, y));

  // the silhouette: drawn cells touching clear; the outline key, if one has most of it
  const rim = new Uint8Array(src.w * src.h);
  const rimKeys = new Map<number, number>();
  let rimCells = 0;
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const v = src.get(x, y);
    if (v === 0 || !N4.some(([dx, dy]) => at(x + dx, y + dy) === 0)) continue;
    rim[y * src.w + x] = 1;
    rimCells++;
    rimKeys.set(v, (rimKeys.get(v) ?? 0) + 1);
  }
  let outline: number | undefined;
  for (const [k, n] of [...rimKeys].sort((a, b) => a[0] - b[0])) if (n >= rimCells * OUTLINE_SHARE && (outline === undefined || n > rimKeys.get(outline)!)) outline = k;

  const out = new Raster(w, h);
  const sx = src.w / w;
  const sy = src.h / h;
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      const [x0, x1, y0, y1] = [tx * sx, (tx + 1) * sx, ty * sy, (ty + 1) * sy];
      const byMat = new Map<number, number>();
      const byKey = new Map<number, number>();
      let clear = 0;
      let drawn = 0;
      let rimOutline = 0;
      for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
          const wt = wy * (Math.min(x + 1, x1) - Math.max(x, x0));
          if (wt <= 0) continue;
          const v = src.get(x, y);
          if (v === 0) {
            clear += wt;
            continue;
          }
          drawn += wt;
          byMat.set(mat(v), (byMat.get(mat(v)) ?? 0) + wt);
          byKey.set(v, (byKey.get(v) ?? 0) + wt);
          if (v === outline && rim[y * src.w + x]) rimOutline += wt;
        }
      }
      if (rimOutline >= sx * sy * OUTLINE_BOX - 1e-9) {
        out.set(tx, ty, outline!);
        continue;
      }
      if (clear > drawn || drawn === 0) continue;
      const most = (m: Map<number, number>, keep: (k: number) => boolean = () => true) => {
        let pick = 0;
        let best = -1;
        for (const [k, n] of [...m].sort((a, b) => a[0] - b[0])) if (keep(k) && n > best) [pick, best] = [k, n];
        return pick;
      };
      const winMat = most(byMat);
      out.set(tx, ty, most(byKey, (k) => mat(k) === winMat));
    }
  }

  // small dots (see isDot)
  const dots: [number, number][] = [];
  const seen = new Uint8Array(src.w * src.h);
  const claimed = new Uint8Array(w * h);
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const v = src.get(x, y);
      if (v === 0 || seen[y * src.w + x]) continue;
      const piece = [[x, y]];
      seen[y * src.w + x] = 1;
      for (let i = 0; i < piece.length; i++) {
        for (const [dx, dy] of N4) {
          const [nx, ny] = [piece[i][0] + dx, piece[i][1] + dy];
          if (at(nx, ny) === v && !seen[ny * src.w + nx]) {
            seen[ny * src.w + nx] = 1;
            piece.push([nx, ny]);
          }
        }
      }
      if (piece.length > DOT_MAX || piece.some(([px, py]) => rim[py * src.w + px]) || !isDot(src, piece as [number, number][], mat, lum)) continue;
      const cx = piece.reduce((s, [px]) => s + px + 0.5, 0) / piece.length;
      const cy = piece.reduce((s, [, py]) => s + py + 0.5, 0) / piece.length;
      const [tx, ty] = [Math.min(w - 1, Math.floor(cx / sx)), Math.min(h - 1, Math.floor(cy / sy))];
      if (claimed[ty * w + tx] || out.get(tx, ty) === v || out.get(tx, ty) === 0) continue;
      claimed[ty * w + tx] = 1;
      out.set(tx, ty, v);
      dots.push([tx, ty]);
    }
  }
  return { raster: out, ...(outline !== undefined ? { outline } : {}), dots };
}
