// split(): one picture cut into layers, bottom to top. Each opaque pixel goes to a layer that takes it outright (rect, keys, flood;
// later wins), else to the nearest seed's in 4-way steps; a pixel no layer takes is an error. under: n paints each layer up to n px
// under the layers above, so a slightly moved part shows no hole.
import type { SplitDef } from "../core/model.ts";
import { connected, N4 } from "../core/regions.ts";
import { Raster } from "./raster.ts";

export interface SplitCut {
  /** Bottom to top: each layer's picture, own and under-painted pixel counts, and each under pixel's steps from its own (else 0). */
  layers: { name: string; raster: Raster; own: number; under: number; depth: Uint8Array }[];
  /** The layer each pixel of the picture went to (-1 where it is clear). */
  owner: Int16Array;
  /** Each rod layer's keys across it, from its left as it hangs (set by the renderer). */
  rods?: (number[] | undefined)[];
  /** Each rod layer's shade and light keys for its limb's edges, if it has them (set by the renderer). */
  rodEdges?: ({ shade?: number; light?: number } | undefined)[];
  /** Each layer's seal keys, the first put beside its other keys on clear px (set by the renderer). */
  seals?: (number[] | undefined)[];
  /** Each rod layer's stripe key, if it has one (set by the renderer). */
  stripes?: (number | undefined)[];
  /** Each layer's specks key and the keys its pieces take (set by the renderer). */
  specks?: ({ key: number; keys: number[] } | undefined)[];
  /** Each rod layer's start keys, when its start is { keys } (set by the renderer). */
  startKeys?: (number[] | undefined)[];
  /** Each layer's seam keys, by entry (set by the renderer). */
  seamKeys?: ((number | undefined)[] | undefined)[];
  /** Each layer's seam and strip entries' line keys, if given (set by the renderer). */
  seamLines?: ((Set<number> | undefined)[] | undefined)[];
  stripLines?: ((Set<number> | undefined)[] | undefined)[];
  thinLines?: ((Set<number> | undefined)[] | undefined)[];
}

const isInt = (v: unknown): v is number => Number.isInteger(v);
const isPoint = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(isInt);
const isRect = (v: unknown): v is [number, number, number, number] => Array.isArray(v) && v.length === 4 && v.every(isInt);

/**
 * Cuts `src` into the layers of `def`. `pictures` holds a layer's whole drawing (hidden parts too): it takes the pixels of `src` it
 * matches outright and becomes the layer's own pixels, with nothing painted under.
 */
export function cutLayers(src: Raster, def: SplitDef, keyOf: (k: string) => number | undefined, fail: (message: string, hint?: string) => Error, pictures: (Raster | undefined)[] = []): SplitCut {
  const { w, h } = src;
  const opaque = (i: number) => src.data[i] !== 0;
  const at = (x: number, y: number) => y * w + x;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  const label = new Int16Array(w * h).fill(-1);
  const what = (layer: string) => `split '${def.name}' layer '${layer}'`;

  /** One [x, y] or a list of them, each on an opaque pixel. */
  const points = (v: unknown, layer: string, name: string): [number, number][] => {
    if (v === undefined) return [];
    const list = isPoint(v) ? [v] : Array.isArray(v) && v.every(isPoint) ? v : undefined;
    if (!list) throw fail(`${what(layer)}: ${name} is not [x, y] or a list of [x, y]`);
    for (const [x, y] of list) {
      if (!inside(x, y)) throw fail(`${what(layer)}: ${name} (${x}, ${y}) is outside the picture (${w}x${h})`);
      if (!opaque(at(x, y))) throw fail(`${what(layer)}: ${name} (${x}, ${y}) is on a clear pixel`, "put it on the part it stands for");
    }
    return list;
  };

  // what the layers take outright, bottom to top: a later (upper) layer wins
  def.layers.forEach((l, li) => {
    const pic = pictures[li];
    if (pic) for (let i = 0; i < w * h; i++) if (pic.data[i] !== 0 && pic.data[i] === src.data[i]) label[i] = li;
    const rects = l.rect === undefined ? [] : isRect(l.rect) ? [l.rect] : Array.isArray(l.rect) && l.rect.every(isRect) ? l.rect : undefined;
    if (!rects) throw fail(`${what(l.name)}: rect is not [x, y, w, h] or a list of them`);
    for (const [rx, ry, rw, rh] of rects) {
      for (let y = Math.max(0, ry); y < Math.min(h, ry + rh); y++) for (let x = Math.max(0, rx); x < Math.min(w, rx + rw); x++) if (opaque(at(x, y))) label[at(x, y)] = li;
    }
    if (l.keys !== undefined) {
      if (typeof l.keys !== "string" || l.keys === "") throw fail(`${what(l.name)}: keys is not a string of palette keys`);
      for (const k of l.keys) {
        const v = keyOf(k);
        if (v === undefined) throw fail(`${what(l.name)}: '${k}' in keys is not a palette key`);
        for (let i = 0; i < w * h; i++) if (src.data[i] === v) label[i] = li;
      }
    }
    for (const [fx, fy] of points(l.flood, l.name, "flood")) {
      const key = src.data[at(fx, fy)];
      for (const i of connected(at(fx, fy), { w, h }, N4, new Uint8Array(w * h), (j) => src.data[j] === key)) label[i] = li;
    }
  });

  // the rest: the layer of the nearest seed, in 4-way steps inside the picture
  const nearest = new Int16Array(w * h).fill(-1);
  let queue: number[] = [];
  def.layers.forEach((l, li) => {
    const seeds = l.seeds === undefined ? [] : Array.isArray(l.seeds) && l.seeds.every(isPoint) ? points(l.seeds, l.name, "seed") : undefined;
    if (!seeds) throw fail(`${what(l.name)}: seeds is not a list of [x, y]`);
    for (const [x, y] of seeds) {
      if (nearest[at(x, y)] === -1) {
        nearest[at(x, y)] = li;
        queue.push(at(x, y));
      }
    }
  });
  while (queue.length) {
    const next: number[] = [];
    for (const i of queue) {
      const [x, y] = [i % w, Math.floor(i / w)];
      for (const [dx, dy] of N4) {
        const j = at(x + dx, y + dy);
        if (inside(x + dx, y + dy) && opaque(j) && nearest[j] === -1) {
          nearest[j] = nearest[i];
          next.push(j);
        }
      }
    }
    queue = next;
  }
  let missed = 0;
  let box: [number, number, number, number] | undefined;
  for (let i = 0; i < w * h; i++) {
    if (!opaque(i) || label[i] !== -1) continue;
    label[i] = nearest[i];
    if (label[i] !== -1) continue;
    missed++;
    const [x, y] = [i % w, Math.floor(i / w)];
    box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
  }
  if (box) {
    throw fail(
      `split '${def.name}': ${missed} pixel${missed === 1 ? "" : "s"} at ${box[0]},${box[1]}-${box[2]},${box[3]} belong to no layer: no seed reaches them and no rect, keys or flood takes them`,
      "add a seed on that part, or a rect, keys or flood that takes it",
    );
  }

  // each layer's own pixels
  const layers = def.layers.map((l, li) => {
    const raster = new Raster(w, h);
    let own = 0;
    for (let i = 0; i < w * h; i++) {
      if (label[i] === li) {
        raster.data[i] = src.data[i];
        own++;
      }
    }
    return { name: l.name, raster, own, under: 0, depth: new Uint8Array(w * h) };
  });

  // under the layers above: up to `under` steps from the layer's own pixels, in the color it grows from
  const under = def.opts.under ?? 0;
  if (!(isInt(under) && under >= 0)) throw fail(`split '${def.name}': under is ${JSON.stringify(under)}; it is how many px to paint under the layers above, 0 or more`);
  if (def.opts.line !== undefined && typeof def.opts.line !== "string") throw fail(`split '${def.name}': line is not a string of palette keys`);
  const line = new Set<number>();
  for (const k of def.opts.line ?? "") {
    const v = keyOf(k);
    if (v === undefined) throw fail(`split '${def.name}': '${k}' in line is not a palette key`);
    line.add(v);
  }
  layers.forEach((l, li) => {
    const r = l.raster;
    // the color each own pixel spreads: its own, or for a line pixel the nearest own surface's
    const color = new Uint16Array(w * h);
    let reach: number[] = [];
    for (let i = 0; i < w * h; i++) {
      if (label[i] === li && !line.has(r.data[i])) {
        color[i] = r.data[i];
        reach.push(i);
      }
    }
    while (reach.length) {
      const next: number[] = [];
      for (const i of reach) {
        const [x, y] = [i % w, Math.floor(i / w)];
        for (const [dx, dy] of N4) {
          const j = at(x + dx, y + dy);
          if (inside(x + dx, y + dy) && label[j] === li && !color[j]) {
            color[j] = color[i];
            next.push(j);
          }
        }
      }
      reach = next;
    }
    let front: [number, number][] = [];
    for (let i = 0; i < w * h; i++) if (label[i] === li && color[i]) front.push([i, color[i]]);
    for (let step = 0; step < under && front.length; step++) {
      const next: [number, number][] = [];
      for (const [i, c] of front) {
        const [x, y] = [i % w, Math.floor(i / w)];
        for (const [dx, dy] of N4) {
          const j = at(x + dx, y + dy);
          if (inside(x + dx, y + dy) && label[j] > li && r.data[j] === 0) {
            r.data[j] = c;
            l.depth[j] = step + 1;
            l.under++;
            next.push([j, c]);
          }
        }
      }
      front = next;
    }
  });
  // a layer with its whole drawing draws that, hidden parts and all, and needs nothing painted under it
  pictures.forEach((pic, li) => {
    if (!pic) return;
    layers[li] = { name: layers[li].name, raster: pic.clone(), own: pic.data.reduce((n, v) => n + (v !== 0 ? 1 : 0), 0), under: 0, depth: new Uint8Array(w * h) };
  });
  return { layers, owner: label };
}
