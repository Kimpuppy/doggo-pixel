// A look at assets: pictures and findings as data, with changes since the last look (.dgpx-cache/look) and since approval.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type ApprovalChange, type ApprovalState, changesSinceApproved, changeText, drawnBy, readApprovals } from "../check/approved.ts";
import { checkArt, type CheckReport, type LookFinding, type Warning } from "../check/check.ts";
import { oklabDistance } from "../core/oklab.ts";
import { parseHex, rgbAt } from "../core/color.ts";
import { DgpxError, didYouMean } from "../core/errors.ts";
import type { Color } from "../core/model.ts";
import { type Lineage, readHistory } from "../imaging/history.ts";
import { decodePng, type Rgba } from "../output/png.ts";
import { ascii } from "../render/ascii.ts";
import { type Built, frameAt, type Renderer } from "../render/build.ts";
import { Raster } from "../render/raster.ts";
import { checkRegion, parseFrames, withArt } from "./art.ts";
import { madeOf } from "./lineage.ts";
import { AUTO_SCALE_MAX, LOOK_MAX, lookFits, lookImage, type LookImage, type LookOptions, type Region } from "./look.ts";
import { bonesView, cutsView, marks, pngFacts, pngView, pointsView, viewScale } from "./views.ts";
import type { Art, Workspace } from "./workspace.ts";

/** What `on` puts under the shown frames: a color, or another asset at the same time, pivots aligned. */
function onOf(renderer: Renderer, on: string, b: Built, shown: number[]): NonNullable<LookOptions["on"]> {
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(on)) return { color: parseHex(on)! };
  if (!renderer.project.assets.has(on)) {
    const near = didYouMean(on, renderer.project.assets.keys());
    throw new DgpxError("option", `on "${on}" is neither "#rrggbb" nor an asset`, { asset: b.name, hint: near && `did you mean '${near}'?` });
  }
  const o = renderer.build(on);
  const starts = shown.map((f) => b.durations.slice(0, f).reduce((a, d) => a + d, 0));
  return { pics: starts.map((t) => o.frames[frameAt(o, t)]), dx: Math.round(o.pivot.x - b.pivot.x), dy: Math.round(o.pivot.y - b.pivot.y) };
}

/** What vs sets a look against, besides the last look. */
type Against = { kind: "source" } | { kind: "bones" } | { kind: "png"; file: string } | { kind: "at"; points: [number, number][] } | { kind: "asset"; asset: string; frame?: number };

function vsOf(vs: string): Against | undefined {
  if (vs === "last") return undefined;
  if (vs === "source") return { kind: "source" };
  if (vs === "bones") return { kind: "bones" };
  if (vs.startsWith("png:")) return { kind: "png", file: vs.slice(4) };
  if (vs.startsWith("at:")) {
    const points = vs
      .slice(3)
      .trim()
      .split(/\s+/)
      .map((p) => p.split(",").map(Number));
    if (!points.length || !points.every((p) => p.length === 2 && p.every((n) => Number.isInteger(n) && n >= 0))) {
      throw new DgpxError("option", `vs "${vs}" is not "at:x,y x,y ..."`, { hint: 'cells to mark, as "at:12,30 13,30"' });
    }
    return { kind: "at", points: points as [number, number][] };
  }
  const m = /^([A-Za-z_][A-Za-z0-9_-]*)(?:#(\d+))?$/.exec(vs);
  if (!m) throw new DgpxError("option", `vs "${vs}" is not "last", "source", "bones", an asset[#frame], "png:path" or "at:x,y ..."`, { hint: 'use vs "last"' });
  return { kind: "asset", asset: m[1], ...(m[2] !== undefined ? { frame: Number(m[2]) } : {}) };
}

/** px changed, erased and new between two same-size pictures, and their box [x0, y0, x1, y1] if any. */
export interface MarkCount {
  changed: number;
  erased: number;
  added: number;
  box?: [number, number, number, number];
}

/** A look set against what vs names, with its picture if any. */
export type Versus =
  /** The image the part was cut from, each cell from its own cut. */
  | { kind: "source"; image: string; cells: [number, number]; scale: number; png: Uint8Array }
  /** Against a same-size PNG or another asset: each shown frame as marks. */
  | { kind: "marks"; of: string; frames: { frame: number; marks: MarkCount }[]; png?: Uint8Array }
  /** A bigger PNG laid under the asset's cells. */
  | { kind: "under"; file: string; size: [number, number]; scale: number; png: Uint8Array }
  /** Cells by coordinates: each one's key (none when clear) and what drew it. */
  | { kind: "at"; frame: number; scale: number; points: { x: number; y: number; key?: string; by?: { loc: string; what: string } }[]; png: Uint8Array }
  /** pose() skeletons over the frames; no scale or picture without a jointed pose(). */
  | { kind: "bones"; frames: number[]; scale?: number; joints: { layer: string; at: [number, number] }[]; png?: Uint8Array };

/** Mark counts without the picture. */
const counted = (m: ReturnType<typeof marks>): MarkCount => ({ changed: m.changed, erased: m.erased, added: m.added, ...(m.box ? { box: m.box } : {}) });

/** A look set against what vs names. */
function versusOf(ws: Workspace, art: Art, name: string, b: Built, shown: number[], colors: Color[], against: Against, region: Region = [0, 0, b.w, b.h]): Versus {
  const { renderer, project } = art;
  const rgb = (f: Raster) => (i: number) => (f.data[i] ? (colors[f.data[i] - 1] >>> 8) + 1 : 0);
  const marked = (m: ReturnType<typeof marks>[]) => lookImage(m.map((x) => new Raster(b.w, b.h, x.data)), MARK_COLORS, [0, 0, b.w, b.h])?.png;
  const readPng = (file: string) => {
    const abs = ws.resolve(file, "vs png");
    if (!existsSync(abs) || !/\.png$/i.test(file)) throw new DgpxError("read", `vs png: '${file}' is no PNG in the work folder`);
    return decodePng(new Uint8Array(readFileSync(abs)));
  };
  switch (against.kind) {
    case "source": {
      // the source image by the cuts kept in the import's history
      const def = project.assets.get(name)!;
      const h = typeof def.opts.png === "string" ? readHistory(path.resolve(path.dirname(def.loc.file), def.opts.png)) : undefined;
      const cuts = h?.imported.cuts;
      if (!h || !cuts) throw new DgpxError("option", `vs "source": '${name}' starts from no part whose history keeps the cuts of its import`, { asset: name, tip: "import-cuts" });
      const src = readPng(h.image);
      const S = viewScale(cuts.x.length - 1, cuts.y.length - 1);
      return { kind: "source", image: h.image, cells: [cuts.x.length - 1, cuts.y.length - 1], scale: S, png: cutsView(src, cuts.x, cuts.y, S) };
    }
    case "png": {
      const img = readPng(against.file);
      if (img.w === b.w && img.h === b.h) {
        const was = (i: number) => (img.data[i * 4 + 3] < 128 ? 0 : rgbAt(img.data, i * 4) + 1);
        const m = shown.map((f) => marks(b.w, b.h, rgb(b.frames[f]), was));
        return { kind: "marks", of: against.file, frames: shown.map((f, i) => ({ frame: f, marks: counted(m[i]) })), png: marked(m) };
      }
      if (img.w < b.w || img.h < b.h) throw new DgpxError("option", `vs png: '${against.file}' is ${img.w}x${img.h}, smaller than '${name}' (${b.w}x${b.h})`, { asset: name, hint: "a PNG of the asset's size is compared; a bigger one is laid under its cells" });
      const xs = Array.from({ length: b.w + 1 }, (_, i) => Math.round((i * img.w) / b.w));
      const ys = Array.from({ length: b.h + 1 }, (_, i) => Math.round((i * img.h) / b.h));
      const S = viewScale(b.w, b.h);
      return { kind: "under", file: against.file, size: [img.w, img.h], scale: S, png: cutsView(img, xs, ys, S) };
    }
    case "at": {
      const f = shown[0];
      const frame = b.frames[f];
      for (const [x, y] of against.points) if (x >= b.w || y >= b.h) throw new DgpxError("option", `vs at: ${x},${y} is outside '${name}' (${b.w}x${b.h})`, { asset: name });
      const points = against.points.map(([x, y]) => {
        const v = frame.get(x, y);
        let by: ReturnType<typeof drawnBy>;
        try {
          by = drawnBy(renderer, name, f, [x, y]);
        } catch {
          by = undefined;
        }
        return { x, y, ...(v ? { key: renderer.keys[v - 1] } : {}), ...(by ? { by: { loc: art.loc(by.loc) ?? by.loc, what: by.what } } : {}) };
      });
      const S = viewScale(b.w, b.h);
      return { kind: "at", frame: f, scale: S, points, png: pointsView(b.w, b.h, (x, y) => (frame.get(x, y) ? colors[frame.get(x, y) - 1] : 0), against.points, S) };
    }
    case "bones": {
      // each frame's pose() skeletons in frame px
      const notes = (f: number) => renderer.poses.filter((n) => n.asset === name && n.frame === f && n.joints.length);
      if (!shown.some((f) => notes(f).length)) return { kind: "bones", frames: shown, joints: [] };
      // in the region asked, if any
      const [rx, ry, rw, rh] = region;
      const skeletons = shown.map((f) =>
        notes(f).reduce<{ bones: [number, number, number, number, boolean][]; joints: [number, number][] }>((acc, n) => {
          const at = new Map(n.joints.map((j) => [j.layer, j.at]));
          for (const j of n.joints) if (j.parent !== undefined && !n.rods.some((r) => r.layer === j.parent)) acc.bones.push([at.get(j.parent)![0] - rx, at.get(j.parent)![1] - ry, j.at[0] - rx, j.at[1] - ry, false]);
          for (const r of n.rods) acc.bones.push([r.from[0] - rx, r.from[1] - ry, r.to[0] - rx, r.to[1] - ry, true]);
          acc.joints.push(...n.joints.map((j) => [j.at[0] - rx, j.at[1] - ry] as [number, number]));
          return acc;
        }, { bones: [], joints: [] }),
      );
      const S = Math.max(1, Math.min(AUTO_SCALE_MAX, Math.floor(LOOK_MAX / Math.max(shown.length * (rw + 1) - 1, rh))));
      const joints = notes(shown[0]).flatMap((n) => n.joints.map((j) => ({ layer: j.layer, at: j.at })));
      const png = bonesView(rw, rh, shown.map((f) => (x, y) => (b.frames[f].get(x + rx, y + ry) ? colors[b.frames[f].get(x + rx, y + ry) - 1] : 0)), skeletons, S);
      return { kind: "bones", frames: shown, scale: S, joints, png };
    }
    case "asset": {
      const o = renderer.build(against.asset);
      if (o.w !== b.w || o.h !== b.h) throw new DgpxError("option", `vs '${against.asset}' is ${o.w}x${o.h}; '${name}' is ${b.w}x${b.h}`, { asset: name, hint: "set an asset against one of its size" });
      if (against.frame !== undefined && against.frame >= o.frames.length) throw new DgpxError("option", `vs: '${against.asset}' has frames 0 to ${o.frames.length - 1}`, { asset: name });
      const m = shown.map((f) => marks(b.w, b.h, rgb(b.frames[f]), rgb(o.frames[against.frame ?? f % o.frames.length])));
      return { kind: "marks", of: `${against.asset}${against.frame !== undefined ? `#${against.frame}` : ""}`, frames: shown.map((f, i) => ({ frame: f, marks: counted(m[i]) })), png: marked(m) };
    }
  }
}

/** A raw PNG in the work folder, scaled to look at, with its facts. */
export interface PngLook {
  file: string;
  /** Its size, colors and blocks, in words. */
  facts: string;
  png: Uint8Array;
  /** "16x", or "1 px in 2" when scaled down. */
  scale: string;
}

function lookPng(ws: Workspace, file: string): PngLook {
  const abs = ws.resolve(file);
  if (!existsSync(abs)) throw new DgpxError("read", `'${file}' does not exist`);
  let img: Rgba;
  try {
    img = decodePng(new Uint8Array(readFileSync(abs)));
  } catch (e) {
    throw new DgpxError("read", `can't read '${file}' as a PNG: ${(e as Error).message}`);
  }
  const view = pngView(img);
  return { file, facts: pngFacts(img), png: view.png, scale: view.scale };
}

/** Mark colours: same, changed, erased, new (gray, red, blue, green). */
const MARK_COLORS = [0x9a9aa4ff, 0xe0403cff, 0x3c78e0ff, 0x3cc060ff];

/** Each changed frame of the approval against the built one, as marks; none when the size changed. */
function approvalMarks(c: ApprovalChange, b: Built, keys: string[]): Raster[] {
  if (c.gone || c.size) return [];
  return c.frames
    .filter((f) => !f.gone)
    .map((f) => {
      // by code point: a key past the basic plane is two string units
      const was = c.approval.frames[f.frame].map((row) => [...row]);
      const now = ascii(b.frames[f.frame], keys).split("\n").map((row) => [...row]);
      const r = new Raster(b.w, b.h);
      for (let y = 0; y < b.h; y++) {
        for (let x = 0; x < b.w; x++) {
          const [p, q] = [was[y][x], now[y][x]];
          r.data[y * b.w + x] = p === "." ? (q === "." ? 0 : 4) : q === "." ? 3 : p === q ? 1 : 2;
        }
      }
      return r;
    });
}

/** For "all" n frames: show 1 in this many plus the last to fit; 1 if they fit or nothing helps. */
function thinning(n: number, fits: (count: number) => boolean): number {
  for (let every = 1; every < n; every++) if (fits(Math.ceil((n - 1) / every) + 1)) return every;
  return 1;
}

interface Snapshot {
  w: number;
  h: number;
  frames: string[];
}

/** What changed since the last look at an asset. */
export type SinceLast =
  | { kind: "first" }
  | { kind: "size"; was: [number, number]; now: [number, number] }
  /** px changed, their box [x, y, w, h] and frames. `counts`: frame count before and now, if it changed. */
  | { kind: "same"; counts?: [number, number] }
  | { kind: "changed"; px: number; box: [number, number, number, number]; frames: number[]; counts?: [number, number] };

/** The last look's snapshot; none if unreadable (cut short), so it is rewritten instead of failing every look. */
function readSnapshot(file: string): Snapshot | undefined {
  try {
    const s = JSON.parse(readFileSync(file, "utf8")) as Partial<Snapshot> | null;
    return s && Number.isInteger(s.w) && Number.isInteger(s.h) && Array.isArray(s.frames) && s.frames.every((f) => typeof f === "string") ? (s as Snapshot) : undefined;
  } catch {
    return undefined;
  }
}

function sinceLast(prev: Snapshot | undefined, now: Snapshot): SinceLast {
  if (!prev) return { kind: "first" };
  if (prev.w !== now.w || prev.h !== now.h) return { kind: "size", was: [prev.w, prev.h], now: [now.w, now.h] };
  let count = 0;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
  const frames: number[] = [];
  for (let f = 0; f < Math.min(prev.frames.length, now.frames.length); f++) {
    const a = prev.frames[f];
    const b = now.frames[f];
    if (a === b) continue;
    frames.push(f);
    const pa = [...a];
    const pb = [...b];
    // rows are joined with "\n": w + 1 characters a row
    for (let i = 0; i < pb.length; i++) {
      if (pa[i] === pb[i]) continue;
      count++;
      const x = i % (now.w + 1);
      const y = Math.floor(i / (now.w + 1));
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
  }
  const counts = prev.frames.length !== now.frames.length ? { counts: [prev.frames.length, now.frames.length] as [number, number] } : {};
  if (count === 0) return { kind: "same", ...counts };
  return { kind: "changed", px: count, box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], frames, ...counts };
}

/** A tiled frame repeated: copies each way, the window round the first seam if too big, where copies meet, seam checks. */
export interface TiledLook {
  tile: "x" | "y" | "xy";
  frame: number;
  across: number;
  down: number;
  window?: [number, number];
  meet: { x?: number[]; y?: number[] };
  seams: LookFinding[];
  png?: Uint8Array;
}

/** A tiled frame repeated 3 times per tiled axis (2 if over LOOK_MAX), cut round the first seam if still too big. */
function tiledView(f: Raster, tile: "x" | "y" | "xy"): { r: Raster; across: number; down: number; window?: [number, number]; meet: TiledLook["meet"] } {
  const times = (len: number) => Math.max(2, Math.min(3, Math.floor(LOOK_MAX / len)));
  const [nx, ny] = [tile.includes("x") ? times(f.w) : 1, tile.includes("y") ? times(f.h) : 1];
  const all = new Raster(f.w * nx, f.h * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) all.blit(f, i * f.w, j * f.h);
  const [x0, y0] = [all.w > LOOK_MAX ? f.w - LOOK_MAX / 2 : 0, all.h > LOOK_MAX ? f.h - LOOK_MAX / 2 : 0];
  const [w, h] = [Math.min(all.w, LOOK_MAX), Math.min(all.h, LOOK_MAX)];
  const r = new Raster(w, h);
  for (let y = 0; y < h; y++) r.data.set(all.data.subarray((y + y0) * all.w + x0, (y + y0) * all.w + x0 + w), y * w);
  const meet = (n: number, len: number, from: number, size: number) => Array.from({ length: n - 1 }, (_, k) => (k + 1) * len - from).filter((p) => p > 0 && p < size);
  return { r, across: nx, down: ny, ...(x0 || y0 ? { window: [w, h] as [number, number] } : {}), meet: { ...(nx > 1 ? { x: meet(nx, f.w, x0, w) } : {}), ...(ny > 1 ? { y: meet(ny, f.h, y0, h) } : {}) } };
}

/** An asset against its approval: state, time, frames, and any change since in words and marks. */
export interface ApprovedLook {
  state: ApprovalState;
  at: string;
  frames: number[];
  changed?: { change: ApprovalChange; told: string; marked: number[]; png?: Uint8Array };
}

/** One asset of a look. */
export interface AssetLook {
  name: string;
  built: Built;
  /** A scene(): placed assets on one canvas. */
  scene: boolean;
  palette?: string;
  /** What was put under it, as asked. */
  on?: string;
  /** Frames asked for, and those shown: 1 in `every` plus the last when they don't all fit. */
  asked: number;
  shown: number[];
  every: number;
  region: Region;
  /** An effect's frame start times, ms. */
  times?: number[];
  image: LookImage;
  last: SinceLast;
  approved?: ApprovedLook;
  versus?: Versus;
  /** The cleanup ops its build ran, in words. */
  cleaned: string[];
  made?: Lineage;
  /** A split() layer: its index from the bottom among `layers`, and its own and under-painted px. */
  split?: { of: string; layer: number; layers: string[]; own: number; under: number };
  tiled?: TiledLook;
  /** The check's warnings, measures and LOOK entries for it. */
  warnings: Warning[];
  measures: CheckReport["measures"][string];
  finds: LookFinding[];
  /** The art's key count, and the smallest OKLab step within a ramp, if any. */
  keys: number;
  rampGapMin?: number;
}

export type Looked = { png: PngLook } | { assets: AssetLook[] };

export async function lookAt(
  ws: Workspace,
  input: { path: string; assets: string | string[]; frames?: string; region?: Region; scale?: number; grey?: boolean; vs?: string; palette?: string; on?: string },
): Promise<Looked> {
  // a PNG as path: the raw image
  if (/\.png$/i.test(input.path)) return { png: lookPng(ws, input.path) };
  const vs = input.vs ?? "last";
  if (vs.startsWith("git:")) throw new DgpxError("option", `vs "${vs}" needs git, which this work folder doesn't use yet`, { hint: 'use vs "last"' });
  // what each asset is set against besides its last look
  const against = vsOf(vs);
  if (input.scale !== undefined && (!Number.isInteger(input.scale) || input.scale < 1)) throw new DgpxError("option", `scale ${input.scale} is not a whole number from 1`);
  const names = Array.isArray(input.assets) ? input.assets : [input.assets];
  return withArt(ws, input.path, (art) => {
    const { renderer, project } = art;
    const colors = renderer.colors(input.palette);
    const colorOf = (k: string) => colors[renderer.keys.indexOf(k)];
    const cache = ws.resolve(".dgpx-cache/look");
    const approvals = readApprovals(ws.resolve(art.file));
    const assets: AssetLook[] = [];
    for (const name of names) {
      const b = renderer.build(name);
      const asked = parseFrames(input.frames ?? "0", b.frames.length, name);
      const region = checkRegion(input.region, b.w, b.h);
      const every = input.frames === "all" ? thinning(asked.length, (count) => lookFits(count, region, input.scale, !!b.fx)) : 1;
      const shown = every > 1 ? asked.filter((f) => f % every === 0 || f === asked.length - 1) : asked;
      const times = b.fx ? shown.map((f) => b.durations.slice(0, f).reduce((a, d) => a + d, 0)) : undefined;
      const on = input.on !== undefined ? onOf(renderer, input.on, b, shown) : undefined;
      const img = lookImage(shown.map((f) => b.frames[f]), colors, region, { scale: input.scale, grey: input.grey, on, times });
      if (!img) throw new DgpxError("option", `${region[2]}x${region[3]} is more than a look shows (1024 px)`, { asset: name, hint: "give a region [x, y, w, h]", tip: "look-size" });

      const file = path.join(cache, `${`${art.file}#${name}`.replace(/[^A-Za-z0-9._-]/g, "_")}.json`);
      const now: Snapshot = { w: b.w, h: b.h, frames: b.frames.map((f) => ascii(f, renderer.keys)) };
      const prev = existsSync(file) ? readSnapshot(file) : undefined;
      mkdirSync(cache, { recursive: true });
      writeFileSync(file, JSON.stringify(now));

      // changes since its approval, with marks
      const approval = approvals?.assets[name];
      let approved: ApprovedLook | undefined;
      if (approval) {
        const [c] = changesSinceApproved(renderer, approvals!, [name]);
        approved = { state: approval.state, at: approval.at, frames: Object.keys(approval.frames).map(Number) };
        if (c) {
          const marked = lookImage(approvalMarks(c, b, renderer.keys), MARK_COLORS, [0, 0, b.w, b.h]);
          approved.changed = { change: c, told: changeText(c, renderer, (loc) => art.loc(loc) ?? loc), marked: c.frames.filter((f) => !f.gone).map((f) => f.frame), ...(marked ? { png: marked.png } : {}) };
        }
      }
      const versus = against ? versusOf(ws, art, name, b, shown, colors, against, region) : undefined;
      // its cleanup ops and lineage
      const { made, cleaned } = madeOf(ws, art, name);
      // a split() layer's place and own/under px
      const part = project.assets.get(name)!.opts.split;
      let split: AssetLook["split"];
      if (part) {
        const layers = renderer.splitCut(part.of).layers;
        const i = layers.findIndex((l) => l.name === part.layer);
        split = { of: part.of, layer: i, layers: layers.map((l) => l.name), own: layers[i].own, under: layers[i].under };
      }

      // no slow-build entry, so nothing is rebuilt to time it
      const report = checkArt(renderer, [name], Infinity);
      // a tiled asset: its first shown frame repeated, with its seam checks
      let tiled: TiledLook | undefined;
      if (b.tile) {
        const { r, ...view } = tiledView(b.frames[shown[0]], b.tile);
        const png = lookImage([r], colors, [0, 0, r.w, r.h])?.png;
        tiled = { tile: b.tile, frame: shown[0], ...view, seams: report.look.filter((l) => l.rule === "seam" && l.asset === name), ...(png ? { png } : {}) };
      }
      const gaps = project.ramps.flatMap((r) => [...r.keys].slice(1).map((k, i) => oklabDistance(colorOf(r.keys[i]), colorOf(k))));
      assets.push({
        name,
        built: b,
        scene: project.assets.get(name)!.kind === "scene",
        ...(input.palette ? { palette: input.palette } : {}),
        ...(input.on !== undefined ? { on: input.on } : {}),
        asked: asked.length,
        shown,
        every,
        region,
        ...(times ? { times } : {}),
        image: img,
        last: sinceLast(prev, now),
        ...(approved ? { approved } : {}),
        ...(versus ? { versus } : {}),
        cleaned,
        ...(made ? { made } : {}),
        ...(split ? { split } : {}),
        ...(tiled ? { tiled } : {}),
        warnings: report.warnings.filter((w) => w.asset === name || w.asset === undefined).map((w) => ({ ...w, loc: art.loc(w.loc) })),
        measures: report.measures[name],
        finds: report.look,
        keys: renderer.keys.length,
        ...(gaps.length ? { rampGapMin: Math.min(...gaps) } : {}),
      });
    }
    return { assets };
  });
}
