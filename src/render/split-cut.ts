// A split()'s picture cut into its layers (split.ts), once a build, with its layers' rods, seams, lines and seals.
import { DgpxError } from "../core/errors.ts";
import type { Renderer } from "./build.ts";
import { describeValue } from "./build-util.ts";
import type { Built } from "./built.ts";
import { pngPicture } from "./png-in.ts";
import type { Raster } from "./raster.ts";
import { cutLayers, type SplitCut } from "./split.ts";
import { passedPivot } from "./timing.ts";

/** A split()'s layers (cached), with own and under-painted pixel counts and the pivot: the split's own, else its base's. */
export function splitCut(renderer: Renderer, name: string): SplitCut & { pivot: Built["pivotSpec"] } {
  const cached = renderer.splitCuts.get(name);
  if (cached) return cached;
  const def = renderer.project.splits.get(name);
  if (!def) throw new DgpxError("asset", `split '${name}' is not defined`);
  const at = renderer.where(def.loc);
  const fail = (message: string, hint?: string) => new DgpxError("option", message, { loc: at, hint });
  let src: Raster;
  let pivot: Built["pivotSpec"] = def.opts.pivot ?? "center";
  if (def.opts.base !== undefined) {
    const b = renderer.build(def.opts.base);
    const f = def.opts.frame ?? 0;
    if (!Number.isInteger(f) || f < 0 || f >= b.frames.length) throw fail(`split '${name}': frame is ${describeValue(f)}; '${b.name}' has frames 0 to ${b.frames.length - 1}`);
    src = b.frames[f];
    pivot = def.opts.pivot ?? passedPivot(b);
  } else {
    if (def.opts.frame !== undefined) throw fail(`split '${name}': frame is for a base; a png has one picture`);
    src = pngPicture(renderer, def.opts.png, def.loc, `split '${name}'`);
  }
  // a layer's whole drawing (picture), hidden parts and all
  const pictures = def.layers.map((l) => {
    if (typeof l.picture !== "string") return undefined;
    const pic = renderer.build(l.picture).frames[0];
    if (pic.w !== src.w || pic.h !== src.h) throw fail(`split '${name}': picture of layer '${l.name}' is '${l.picture}', ${pic.w}x${pic.h}; it is the split's size, ${src.w}x${src.h}`);
    return pic;
  });
  const cut = { ...cutLayers(src, def, (k) => renderer.index.get(k), fail, pictures), pivot };
  // a rod's keys across it from its left: given, or read at rest at its bone's fullest cross-section
  const lineKeys = new Set([...(typeof def.opts.line === "string" ? def.opts.line : "")].map((k) => renderer.index.get(k)));
  const { w, h } = src;
  cut.rods = def.layers.map((l, li) => {
    const rod = l.rod as { width: number; keys?: string } | undefined;
    if (!rod) return undefined;
    if (rod.keys) return [...rod.keys].map((k) => renderer.index.get(k)!);
    const kid = def.layers.findIndex((k) => k.attach === l.name && k.joint !== undefined);
    const [J, E] = [l.joint as [number, number], (kid >= 0 ? def.layers[kid].joint : l.tip) as [number, number]];
    const len = Math.hypot(E[0] - J[0], E[1] - J[1]) || 1;
    const [lx, ly] = [-(E[1] - J[1]) / len, (E[0] - J[0]) / len];
    let best: number[] = [];
    for (const f of [0.5, 0.65, 0.35, 0.8, 0.2]) {
      const [mx, my] = [J[0] + (E[0] - J[0]) * f, J[1] + (E[1] - J[1]) * f];
      const got = Array.from({ length: rod.width }, (_, i) => {
        const off = rod.width / 2 - (i + 0.5);
        const [x, y] = [Math.floor(mx + lx * off), Math.floor(my + ly * off)];
        const k = y * w + x;
        return x >= 0 && y >= 0 && x < w && y < h && cut.owner[k] === li && !lineKeys.has(src.data[k]) ? src.data[k] : 0;
      });
      if (got.filter(Boolean).length > best.filter(Boolean).length) best = got;
    }
    if (!best.some(Boolean)) throw fail(`split '${name}': layer '${l.name}' is a rod, but none of its own pixels lie across its bone to read its keys from`, "give the rod keys: the palette keys across it, from its left as it hangs");
    const read = best.flatMap((v, i) => (v ? [i] : []));
    return best.map((v, i) => v || best[read.reduce((a, j) => (Math.abs(j - i) < Math.abs(a - i) ? j : a))]);
  });
  const lineSet = (v: unknown) => (typeof v === "string" ? new Set([...v].map((k) => renderer.index.get(k)!)) : undefined);
  cut.seamLines = def.layers.map((l) => (Array.isArray(l.seam) ? (l.seam as { line?: string }[]).map((o) => lineSet(o.line)) : undefined));
  cut.thinLines = def.layers.map((l) => (Array.isArray(l.thin) ? (l.thin as { line?: string }[]).map((o) => lineSet(o.line)) : undefined));
  cut.stripLines = def.layers.map((l) => (Array.isArray(l.strip) ? (l.strip as { line?: string }[]).map((o) => lineSet(o.line)) : undefined));
  cut.seamKeys = def.layers.map((l) => (Array.isArray(l.seam) ? (l.seam as { key?: string }[]).map((o) => (o.key === undefined ? undefined : renderer.index.get(o.key))) : undefined));
  cut.specks = def.layers.map((l) => {
    const o = l.specks as { key?: string; keys?: string } | undefined;
    return o && typeof o.key === "string" && typeof o.keys === "string" ? { key: renderer.index.get(o.key)!, keys: [...o.keys].map((k) => renderer.index.get(k)!) } : undefined;
  });
  cut.startKeys = def.layers.map((l) => {
    const st = (l.rod as { start?: { keys?: string } } | undefined)?.start;
    return typeof st === "object" && st && typeof st.keys === "string" ? [...st.keys].map((k) => renderer.index.get(k)!) : undefined;
  });
  cut.stripes = def.layers.map((l) => {
    const st = (l.rod as { stripe?: { key: string } } | undefined)?.stripe;
    return st ? renderer.index.get(st.key) : undefined;
  });
  cut.seals = def.layers.map((l) => (typeof l.seal === "string" ? [...l.seal].map((k) => renderer.index.get(k)!) : undefined));
  cut.rodEdges = def.layers.map((l) => {
    const rod = l.rod as { shade?: string; light?: string } | undefined;
    if (!rod || (rod.shade === undefined && rod.light === undefined)) return undefined;
    return { shade: rod.shade === undefined ? undefined : renderer.index.get(rod.shade), light: rod.light === undefined ? undefined : renderer.index.get(rod.light) };
  });
  renderer.splitCuts.set(name, cut);
  return cut;
}
