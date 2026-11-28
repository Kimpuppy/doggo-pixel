// Builds assets into frames of palette indices, once each, in the order
// base -> items -> mx/my -> after -> swap -> flip, rot -> outline, outline8, inline.
import { DgpxError, didYouMean } from "../core/errors.ts";
import type { AssetDef, BehindItem, Color, Item, Loc } from "../core/model.ts";
import type { Project } from "../sandbox/loader.ts";
import * as draw from "./draw.ts";
import * as particles from "./particles.ts";
import { reduceKeys } from "../imaging/reduce.ts";
import { Raster } from "./raster.ts";
import type { Turned } from "./rotsprite.ts";
import { turnLoss } from "./turnloss.ts";
import { materials } from "../imaging/shrink.ts";
import * as tidy from "./tidy.ts";
import { oklab } from "../core/oklab.ts";
import type { SplitCut } from "./split.ts";
import type { Veil } from "./veil.ts";
import { gridRows } from "../core/grid.ts";
import { cpuNow, describeOp, describeValue, gridSize, hasBehind, hashName, isPair, isRecord, keyIndex, MAX_SIZE, mirrored } from "./build-util.ts";
import { addFloor, mirroredFloors, movedFloor } from "./floors.ts";
import { makeVeilKeys, withVeils } from "./veil-keys.ts";
import { pngPicture } from "./png-in.ts";
import { splitCut } from "./split-cut.ts";
import { op as drawOp } from "./ops.ts";
import { tracks } from "./tracks.ts";
import { scene } from "./scene.ts";
import { checkDir, checkFps, checkLoop, checkNext, joinSame, passedPivot, pivotOn, timedOn, timing, wrongOverscan, wrongRest } from "./timing.ts";
import { type Built, type Clip, type Ctx, type Current, FIGURE_READS, type FigureRead, type FigureSource, FnOp, type PoseNote, type Redrawn, type TraceRequest, type TurnNote } from "./built.ts";

export type { Built, Clip, Cue, Hit, Placed, PoseNote, Redrawn, TraceEvent, TraceRequest, TurnNote } from "./built.ts";
export { cpuNow } from "./build-util.ts";
export { frameAt } from "./timing.ts";

export class Renderer {
  readonly project: Project;
  /** Palette keys in index order (index k + 1 is keys[k]): the file's, then those veils make. */
  readonly keys: string[];
  /** The file's own keys. */
  readonly fileKeys: string[];
  /** Per veil option: for each step's key, what each key beneath becomes. @internal */
  readonly veils = new Map<string, Map<number, Map<number, number>>>();
  /** How to work out the colour of each key veils make, in index order. @internal */
  readonly veilMade: { under: number; root: number; veil: Veil; strength: number; color: Veil["color"] }[] = [];
  /** Keys each veil track made and wanted past VEIL_KEYS, for the error. @internal */
  readonly veilCounts = new Map<string, { anim: string; track: string; made: number; wanted: number }>();
  /** @internal */
  readonly index: Map<string, number>;
  /** @internal */
  readonly rampPos = new Map<number, { ramp: number[]; pos: number }>();
  private readonly cache = new Map<string, Built>();
  /** @internal */
  readonly splitCuts = new Map<string, SplitCut & { pivot: Built["pivotSpec"] }>();
  /** crumble() results, by picture and options. @internal */
  readonly crumbles = new Map<string, draw.Clump[]>();
  /** Particle start points by from function, births and figures read (null: not born). @internal */
  readonly froms = new Map<string, { at: ([number, number] | null)[]; asked: boolean }>();
  /** Stamps of fx that read the figures' points, as drawn again per figure source. @internal */
  readonly stamped = new WeakMap<FigureSource, Map<string, Redrawn>>();
  /** A number per figure source a from function read, for its cache key. @internal */
  readonly figureIds = new WeakMap<FigureSource, number>();
  /** @internal */
  figureCount = 0;
  /** Each frame's density joins, by the frame's raster. @internal */
  readonly joins = new WeakMap<Raster, Map<string, { keying: string; joined: particles.Joined }>>();
  /** Particle floors by asset, in its rows: "row", or "low,high" for a span. @internal */
  readonly floors = new Map<string, Set<string>>();
  /** onFloor(row) floors by asset, in the same form. @internal */
  readonly laid = new Map<string, Set<string>>();
  /** Assets whose function items asked c.point, with the strongest reason. */
  private readonly reading = new Map<string, FigureRead>();
  /**
   * Assets that say onFloor, and their base: variants (not feet). One that only stamps such a drawing still counts.
   * @internal
   */
  readonly saysOnFloor = new Set<string>();
  /** Each asset as drawn again on its first track in each anim, with that drawing's notes, for the check. */
  readonly redrawnOn = new Map<string, Map<string, Redrawn>>();
  private readonly building: string[] = [];
  /** Ms each asset took to build, without its inner builds, for the check. */
  readonly buildMs = new Map<string, number>();
  /** The assets each one asked for while built, for the check. */
  readonly uses = new Map<string, Set<string>>();
  /** For each build under way, the ms its inner builds took. @internal */
  readonly inner: number[] = [];
  /** Everything drawn outside a canvas so far, for the check. */
  readonly clips: Clip[] = [];
  /** Each pose() drawn so far, for the check, tracks and dgpx_describe. */
  readonly poses: PoseNote[] = [];
  /** Each cleanup op run so far, for dgpx_look and the history. */
  readonly fixes: { asset: string; frame: number; op: string; changed: number }[] = [];
  /** Each part turned by RotSprite so far, with what it lost, for the check. */
  readonly turns: TurnNote[] = [];
  /** Each key's ramp and the keys shared by several ramps, for turn loss. */
  private readonly materials: ReturnType<typeof materials>;
  /** Set before a build to record how one pixel came to be (see TraceRequest). */
  trace?: TraceRequest;
  /** @internal */
  current?: Current;

  /** The color of each index (k + 1 is keys[k]): the file's own palette, or one from palettes(). */
  colors(palette?: string): Color[] {
    if (palette === undefined) return withVeils(this, this.fileKeys.map((k) => this.project.palette.get(k)!.color));
    const alt = this.project.palettes.get(palette);
    if (!alt) {
      const names = [...this.project.palettes.keys()];
      const close = didYouMean(palette, names);
      throw new DgpxError("palette", `'${palette}' is not a palette from palettes()`, { hint: close ? `did you mean '${close}'?` : names.length ? `palettes: ${names.join(", ")}` : "the file defines no palettes()" });
    }
    return withVeils(this, this.fileKeys.map((k) => alt.colors.get(k)!));
  }

  constructor(project: Project) {
    this.project = project;
    this.fileKeys = [...project.palette.keys()];
    this.keys = [...this.fileKeys];
    this.index = new Map(this.keys.map((k, i) => [k, i + 1]));
    for (const ramp of project.ramps) {
      const indices = [...ramp.keys].map((k) => this.index.get(k)!);
      indices.forEach((v, pos) => {
        if (!this.rampPos.has(v)) this.rampPos.set(v, { ramp: indices, pos });
      });
    }
    this.materials = materials(project.ramps.map((ramp) => [...ramp.keys].map((k) => this.index.get(k)!)));
    makeVeilKeys(this);
  }

  /**
   * Notes what turning `src` into `t` lost; `at` is its top-left in the frame, `line` a reline key not counted.
   * @internal
   */
  noteTurn(c: Ctx, what: { part: string; layer?: string; asked: number; deg: number }, src: Raster, t: Turned, pivot: { x: number; y: number }, at: [number, number], line?: number): void {
    const colors = this.colors();
    const skip = new Set(this.materials.shared);
    if (line !== undefined) skip.add(line);
    const loss = turnLoss(src, t, what.deg, pivot, this.materials.mat, (k) => oklab(colors[k - 1])[0], skip);
    const key = (v: number) => this.keys[v - 1];
    const moved = (p: [number, number]): [number, number] => [p[0] + at[0], p[1] + at[1]];
    this.turns.push({
      asset: c.asset,
      frame: c.frame,
      ...what,
      dots: loss.dots.map((d) => ({ key: key(d.key), at: moved(d.at) })),
      sections: loss.sections.map((s) => ({ key: key(s.key), size: s.size, pieces: s.pieces, at: moved(s.at) })),
      apart: loss.apart.map(([a, b]) => [key(a), key(b)]),
      thin: loss.thin,
    });
  }

  build(name: string): Built {
    const by = this.building[this.building.length - 1];
    if (by !== undefined) {
      const used = this.uses.get(by);
      if (used) used.add(name);
      else this.uses.set(by, new Set([name]));
    }
    const cached = this.cache.get(name);
    if (cached) return cached;
    const asset = this.project.assets.get(name);
    if (!asset) {
      const close = didYouMean(name, this.project.assets.keys());
      throw new DgpxError("asset", `'${name}' is not defined`, { hint: close && `did you mean '${close}'?` });
    }
    if (this.building.includes(name)) {
      throw new DgpxError("cycle", `${[...this.building, name].join(" -> ")}: an asset can't use itself`, { loc: this.where(asset.loc), asset: name });
    }
    this.building.push(name);
    this.inner.push(0);
    const start = cpuNow();
    try {
      const figure = asset.opts.figure;
      if (figure !== undefined && typeof figure !== "boolean") throw new DgpxError("option", `figure is ${describeValue(figure)}; it is true for a body (a figure), not an effect`, { loc: this.where(asset.loc), asset: name });
      const built = this.make(asset);
      // a variant that keeps its base's frames as they lie (a recolour) keeps its figure and points; figure: false opts out
      const base = asset.opts.base !== undefined ? this.cache.get(asset.opts.base) : undefined;
      const lies =
        base !== undefined &&
        asset.kind !== "sprite" &&
        asset.items.length === 0 &&
        base.frames.length === built.frames.length &&
        (["flip", "rot", "outline", "outline8", "mx", "my", "after"] as const).every((k) => asset.opts[k] === undefined);
      if (figure === true || (figure === undefined && lies && base.figure)) built.figure = true;
      if (asset.opts.points !== undefined) built.points = this.pointsOf(asset, built);
      else if (lies && base.points) built.points = base.points;
      const why = this.reading.get(name) ?? (asset.opts.base !== undefined ? this.cache.get(asset.opts.base)?.readsFiguresBy : undefined);
      if (why !== undefined) [built.readsFigures, built.readsFiguresBy] = [true, why];
      this.cache.set(name, built);
      return built;
    } finally {
      const spent = cpuNow() - start;
      this.buildMs.set(name, spent - this.inner.pop()!);
      if (this.inner.length) this.inner[this.inner.length - 1] += spent;
      this.building.pop();
    }
  }

  /** @internal */
  where(loc: Loc): string {
    return this.project.where(loc);
  }

  /**
   * points: { name: [[x, y], ...] }, one per drawn frame or one for all, in the asset's px. Joined fx frames take the first's.
   * @internal
   */
  pointsOf(asset: AssetDef, built: Built): Record<string, [number, number][]> {
    const fail = (message: string) => new DgpxError("option", message, { loc: this.where(asset.loc), asset: asset.name, hint: "points: { head: [[x, y], ...] }, a point for each frame, or one for all" });
    const given = asset.opts.points;
    if (!isRecord(given)) throw fail(`points is ${describeValue(given)}; it is { name: [[x, y], ...] }`);
    const keptOf = built.keptOf ?? built.frames.map((_, i) => i);
    const out: Record<string, [number, number][]> = {};
    for (const [name, list] of Object.entries(given)) {
      if (!Array.isArray(list) || !list.every(isPair)) throw fail(`points.${name} is ${describeValue(list)}; it is a list of [x, y]`);
      if (list.length !== 1 && list.length !== keptOf.length) throw fail(`points.${name} has ${list.length} points for ${keptOf.length} frames; give one for each frame, or one for all`);
      out[name] = built.frames.map((_, k) => list[list.length === 1 ? 0 : keptOf.indexOf(k)] as [number, number]);
    }
    return out;
  }

  private make(asset: AssetDef, figureSource?: FigureSource): Built {
    if (asset.kind === "scene") return scene(this, asset);
    if (asset.opts.tracks !== undefined) return tracks(this, asset);
    const o = asset.opts;
    const at = this.where(asset.loc);
    const fail = (code: "option" | "size", message: string, hint?: string) => new DgpxError(code, message, { loc: at, asset: asset.name, hint });
    const wrongOption = (message: string, hint?: string) => fail("option", message, hint);
    if (o.png !== undefined && o.base !== undefined) throw fail("option", "png: and base: both give the starting picture; use one");
    // fail a bad edge here, not later in the check
    this.edgeRule(asset);
    // a split() layer starts from its layer of the cut picture, as a png: part starts from the png
    const cut = o.split !== undefined ? this.splitCut(o.split.of) : undefined;
    const png = o.png !== undefined ? pngPicture(this, o.png, asset.loc, asset.name) : cut ? cut.layers.find((l) => l.name === o.split!.layer)!.raster : undefined;
    // a variant of an fx that asks c.point, drawn again with a figure, starts from its base drawn again with it
    const alone = o.base !== undefined ? this.build(o.base) : undefined;
    const redrawn = figureSource && alone?.readsFigures ? this.redrawWithFigures(this.project.assets.get(o.base!)!, figureSource) : undefined;
    const base = redrawn?.built ?? alone;
    if (o.base !== undefined && this.saysOnFloor.has(o.base)) this.saysOnFloor.add(asset.name);

    const frameItems = asset.items.filter((i) => i.kind === "frame");
    const msList = o.ms as number[] | undefined;
    const count = asset.kind === "sprite" ? 1 : (o.frames ?? (frameItems.length || (Array.isArray(msList) ? msList.length : 0) || (base?.kind === "anim" ? base.frames.length : 1)));
    if (!Number.isInteger(count) || count < 1) throw fail("option", `frames is ${describeValue(count)}; an anim has a whole number of frames, 1 or more`);
    if (msList !== undefined && !(Array.isArray(msList) && msList.length === count && msList.every((n) => typeof n === "number" && n > 0))) {
      throw fail("option", `ms is ${describeValue(msList)}; it is a list of ${count} frame time${count === 1 ? "" : "s"}, each above 0`);
    }
    if (o.fx && o.pivot === undefined && !base) throw fail("option", "an fx states its pivot: the point it is placed by (a foot, a point of impact)", "pivot: [x, y]");
    if (frameItems.length > count) throw fail("option", `there are ${frameItems.length} frame() items but frames: ${count}`);
    const fps = o.fps ?? base?.fps ?? 8;
    checkFps(fps, wrongOption);

    let w: number | undefined;
    let h: number | undefined;
    if (base) {
      if ((o.w !== undefined && o.w !== base.w) || (o.h !== undefined && o.h !== base.h)) {
        throw fail("size", `w and h (${o.w ?? base.w}x${o.h ?? base.h}) differ from base '${base.name}' (${base.w}x${base.h})`);
      }
      w = base.w;
      h = base.h;
    } else if (png) {
      if ((o.w !== undefined && o.w !== png.w) || (o.h !== undefined && o.h !== png.h)) {
        throw fail("size", `w and h (${o.w ?? png.w}x${o.h ?? png.h}) differ from the png (${png.w}x${png.h})`);
      }
      w = png.w;
      h = png.h;
    } else {
      const g = gridSize([...asset.items]);
      w = o.w ?? (g && mirrored(g.w, o.mx));
      h = o.h ?? (g && mirrored(g.h, o.my));
      if (w === undefined || h === undefined) throw fail("size", "has no size: give w and h, a grid, or a base");
    }
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > MAX_SIZE || h > MAX_SIZE) {
      const big = typeof w === "number" && typeof h === "number" && (w > MAX_SIZE || h > MAX_SIZE);
      throw fail("size", `size ${describeValue(w)}x${describeValue(h)} is not a whole number of pixels from 1 to ${MAX_SIZE}`, big ? "draw a bigger scene in pieces (tiles, parallax layers) of 1024 px or less" : undefined);
    }

    // tile: drawing past a repeated edge wraps to the other side
    const tile = o.tile ?? base?.tile;
    if (tile !== undefined) {
      if (tile !== "x" && tile !== "y" && tile !== "xy") throw fail("option", `tile is ${describeValue(tile)}; it is "x", "y" or "xy"`);
      if (o.outline !== undefined || o.outline8 !== undefined) throw fail("option", "tile and outline/outline8 don't go together: an outline grows the canvas by 1 a side, off its repeat", "inline draws the line inside the canvas, or draw it in the items");
      if (o.rot === 90 || o.rot === 270) throw fail("option", `tile and rot ${o.rot} don't go together: a quarter turn swaps the axes it repeats along`, "draw it turned instead");
    }
    const wrap = tile !== undefined ? { x: tile.includes("x"), y: tile.includes("y") } : undefined;

    // behind() keeps each side apart, and these change a frame after it is drawn
    const layered = hasBehind(asset.items);
    const later = (["mx", "my", "reduce", "swap", "flip", "rot", "outline", "outline8", "inline"] as const).filter((k) => o[k] !== undefined);
    if (layered && later.length) throw fail("option", `behind() keeps each side's frames apart, and ${later.join(", ")} would change only the merged ones`, "draw it that way in the items");
    const sides: NonNullable<Built["sides"]> = { behind: [], front: [] };

    const seed = o.seed ?? hashName(asset.name);
    const ground = {
      floors: new Set(redrawn ? redrawn.floors : base ? this.floors.get(base.name) : []),
      laid: new Set(redrawn ? redrawn.laid : base ? this.laid.get(base.name) : []),
      stamps: new Map<string, Map<number, Set<string>>>(),
    };
    // with my, what after draws comes once each frame is mirrored: its floors are kept apart, not mirrored
    const afterGround = o.my ? { floors: new Set<string>(), laid: new Set<string>(), stamps: new Map<string, Map<number, Set<string>>>() } : undefined;
    const frames: Raster[] = [];
    const bodies: Raster[] = [];
    const durations: number[] = [];
    // every frame is drawn first so reduce keeps one mapping for the anim
    const unfinished: Raster[] = [];
    const msOf = (f: number) => {
      const item = frameItems[f];
      const own = item?.kind === "frame" ? item.opts : {};
      const ms = own.ms ?? (own.hold !== undefined ? own.hold * (1000 / fps) : msList ? msList[f] : base?.kind === "anim" && o.fps === undefined ? base.durations[f % base.durations.length] : 1000 / fps);
      if (!(ms > 0)) throw fail("option", `frame ${f + 1} lasts ${describeValue(ms)} ms; a frame lasts more than 0`);
      return Math.round(ms);
    };
    const total = Array.from({ length: count }, (_, f) => msOf(f)).reduce((a, d) => a + d, 0);
    const loops = count > 1 && (o.loop ?? (o.fx ? false : (base?.loop ?? true)));
    // note counts before drawing; later notes are this drawing's
    const noted = [this.poses.length, this.turns.length, this.fixes.length];
    let t = 0;
    for (let f = 0; f < count; f++) {
      const c: Ctx = { asset: asset.name, frame: f, frames: count, t, w, h, seed, total, loops, ...(layered ? { behind: new Raster(w, h) } : {}), ...(figureSource ? { figures: figureSource } : {}), ground };
      const r = base ? base.frames[f % base.frames.length].clone() : png ? png.clone() : new Raster(w, h);
      const traced = this.trace && this.trace.asset === asset.name && this.trace.frame === f ? this.trace : undefined;
      const watch = (stage: "items" | "after", [x, y]: [number, number]) => {
        r.watch = traced && { x, y, seen: (value) => traced.events.push({ kind: "write", stage, value, ...this.current!, loc: this.where(this.current!.loc) }) };
      };
      if (traced) traced.events.push({ kind: "start", from: base ? "base" : cut ? "split" : png ? "png" : "blank", value: r.get(...traced.items) });
      r.wrap = wrap;
      watch("items", traced?.items ?? [0, 0]);
      this.apply(r, asset.items, c);
      r.watch = undefined;
      if (o.mx) for (let y = 0; y < r.h; y++) for (let x = 0; x < Math.floor(r.w / 2); x++) r.set(r.w - 1 - x, y, r.get(x, y));
      if (o.my) for (let y = 0; y < Math.floor(r.h / 2); y++) for (let x = 0; x < r.w; x++) r.set(x, r.h - 1 - y, r.get(x, y));
      watch("after", traced?.after ?? [0, 0]);
      if (o.after) this.apply(r, o.after, afterGround ? { ...c, ground: afterGround } : c);
      r.watch = undefined;
      r.wrap = undefined;
      if (c.behind) {
        sides.behind.push(c.behind);
        sides.front.push(r);
        const both = c.behind.clone();
        both.blit(r, 0, 0);
        unfinished.push(both);
      } else unfinished.push(r);

      durations.push(msOf(f));
      t += msOf(f);
    }

    let reduced: Map<number, number> | undefined;
    if (o.reduce !== undefined) {
      if (!Number.isInteger(o.reduce) || o.reduce < 1) throw fail("option", `reduce is ${describeValue(o.reduce)}; it is how many keys to keep, 1 or more`);
      const counts = new Map<number, number>();
      for (const r of unfinished) for (const v of r.data) if (v !== 0) counts.set(v, (counts.get(v) ?? 0) + 1);
      reduced = reduceKeys(counts, this.colors(), o.reduce);
    }

    for (let [f, r] of unfinished.entries()) {
      const traced = this.trace && this.trace.asset === asset.name && this.trace.frame === f ? this.trace : undefined;
      const change = (kind: "reduce" | "swap", next: Raster) => {
        const [from, to] = traced ? [r.get(...traced.after), next.get(...traced.after)] : [0, 0];
        if (traced && from !== to) traced.events.push({ kind, from, to });
        return next;
      };
      if (reduced) {
        const map = reduced;
        r = change("reduce", r.map((v) => (v === 0 ? 0 : map.get(v)!)));
      }
      if (o.swap) {
        const map = this.swapMap(o.swap, at, asset.name);
        r = change("swap", r.map((v) => map.get(v) ?? v));
      }
      if (o.flip !== undefined) {
        if (o.flip !== "x" && o.flip !== "y" && o.flip !== "xy") throw fail("option", `flip is ${describeValue(o.flip)}; it is "x", "y" or "xy"`);
        if (o.flip.includes("x")) r = r.flipX();
        if (o.flip.includes("y")) r = r.flipY();
      }
      if (o.rot !== undefined) {
        if (o.rot !== 90 && o.rot !== 180 && o.rot !== 270) throw fail("option", `rot is ${describeValue(o.rot)}; it is 90, 180 or 270`);
        for (let q = 0; q < o.rot / 90; q++) r = r.rot90();
      }
      bodies.push(r);
      // an outline in one key, or selout: a step darker in the ramp of what it outlines
      const ramp = (v: number) => this.rampPos.get(v);
      if (o.outline !== undefined) r = o.outline === "selout" ? tidy.seloutOutline(r, false, ramp) : draw.outline(r, this.keyOf(o.outline, at, asset.name, "outline"), false);
      if (o.outline8 !== undefined) r = o.outline8 === "selout" ? tidy.seloutOutline(r, true, ramp) : draw.outline(r, this.keyOf(o.outline8, at, asset.name, "outline8"), true);
      if (o.inline !== undefined) {
        // across a repeated axis the other side is the neighbour, not the outside
        const body = r;
        body.wrap = wrap;
        r = o.inline === "selout" ? tidy.seloutInline(body, ramp) : draw.inline(body, this.keyOf(o.inline, at, asset.name, "inline"));
        body.wrap = undefined;
      }
      frames.push(r);
    }

    const { w: fw, h: fh } = frames[0];
    const pivotSpec = o.pivot ?? (base ? passedPivot(base) : undefined) ?? cut?.pivot ?? "center";
    let pivot = pivotOn(pivotSpec, fw, fh, wrongOption);
    if (Array.isArray(pivotSpec)) {
      // an outline grows the canvas by 1 a side; a px pivot moves with the drawing
      const grown = (o.outline !== undefined ? 1 : 0) + (o.outline8 !== undefined ? 1 : 0);
      pivot = { x: pivot.x + grown, y: pivot.y + grown };
    }

    const dir = o.dir ?? base?.dir ?? "forward";
    checkDir(dir, wrongOption);
    const loop = o.loop ?? (o.fx ? false : (base?.loop ?? true));
    checkLoop(loop, wrongOption);
    // a variant keeps its base's hits and marks when it keeps its frames
    const same = base?.frames.length === count;
    const hits = o.hits ?? (same ? base?.hits?.map(({ frame, freeze, shake }) => (shake ? { frame, freeze, shake } : { frame, freeze })) : undefined);
    const marks = o.marks ?? (same && base?.marks ? Object.fromEntries(Object.entries(base.marks).map(([k, m]) => [k, m.frame])) : undefined);
    const hitsAndMarks = timing(hits, marks, durations, dir, (m, h) => fail("option", m, h));
    // a freeze baked into the base's frames is baked into the variant's too, so a GIF doesn't hold it twice
    if (o.hits === undefined && same) for (const h of hitsAndMarks.hits ?? []) if (base?.hits?.find((g) => g.frame === h.frame)?.baked) h.baked = true;
    const next = o.next ?? (same ? base?.next : undefined);
    if (next !== undefined) checkNext(next, (name) => this.project.assets.has(name), loop ? "a loop has no end to go on from" : undefined, wrongOption);
    // move: how far a one-shot carries the character; passed to the sheet, not read here
    const move = o.move ?? (same ? base?.move : undefined);
    if (move !== undefined) {
      const said = Array.isArray(move) ? JSON.stringify(move) : describeValue(move);
      if (!Array.isArray(move) || move.length !== 2 || !move.every((n) => Number.isInteger(n))) throw fail("option", `move is ${said}; it is [dx, dy], whole pixels, x right and y up`);
      if (loop) throw fail("option", `move is ${said}, but a loop has no end to leave the character at`, "give it loop: false, or leave move out");
    }
    // rest: how long a GIF holds a one-shot's last frame; a variant that plays once keeps its base's
    const rest = o.rest ?? (loop ? undefined : base?.rest);
    const restWrong = rest === undefined ? undefined : wrongRest(rest, loop);
    if (restWrong) throw fail("option", ...restWrong);
    // overscan: px on each side a GIF leaves out; a variant keeps its base's
    const overscan = o.overscan ?? base?.overscan;
    const overscanWrong = overscan === undefined ? undefined : wrongOverscan(overscan, fw, fh);
    if (overscanWrong) throw fail("option", ...overscanWrong);

    // a stamp's floor counts only when it lies the same on every frame it is stamped on
    for (const g of afterGround ? [ground, afterGround] : [ground]) {
      for (const [key, byFrame] of g.stamps) {
        const shown = [...byFrame.values()].map((rows) => [...rows].sort().join(" "));
        if (shown.some((s) => s !== shown[0])) continue;
        const into = key.startsWith("laid|") ? g.laid : g.floors;
        for (const rows of byFrame.values().next().value!) into.add(rows);
      }
    }
    // my mirrored the floors drawn before after, not after's own
    if (afterGround) {
      for (const kind of ["floors", "laid"] as const) ground[kind] = new Set([...mirroredFloors(ground[kind], h), ...afterGround[kind]]);
    }
    // its floors, moved as its frames were, stored by its name
    for (const [from, into] of [[ground.floors, this.floors], [ground.laid, this.laid]] as const) {
      for (const rows of from) {
        const moved = movedFloor(rows, h, o);
        if (moved !== undefined) addFloor(into, asset.name, moved);
      }
    }

    // an fx joins runs of identical frames into one; hits and marks count the frames as drawn
    const join = o.fx ? joinSame(layered ? [frames, sides.behind, sides.front] : [frames], durations, hitsAndMarks) : undefined;
    const kept = <T>(list: T[]) => (join ? join.kept.map((k) => list[k]) : list);
    // move its notes onto the joined frames
    if (join) {
      for (const [list, from] of [[this.poses, noted[0]], [this.turns, noted[1]], [this.fixes, noted[2]]] as const) {
        for (const n of list.slice(from)) if (n.asset === asset.name) n.frame = join.of[n.frame];
      }
      for (const c of this.clips) if (c.asset === asset.name) c.frames = [...new Set(c.frames.map((k) => join.of[k]))];
    }
    return { name: asset.name, kind: asset.kind, w: fw, h: fh, frames: kept(frames), bodies: kept(bodies), durations: join?.durations ?? durations, fps, pivot, pivotSpec, loop, dir, ...(tile !== undefined ? { tile } : {}), ...(o.fx ? { fx: true as const } : {}), ...(layered ? { sides: { behind: kept(sides.behind), front: kept(sides.front) } } : {}), ...(join ? { ...timedOn(hitsAndMarks, join.of), keptOf: join.of } : hitsAndMarks), ...(next !== undefined ? { next } : {}), ...(move !== undefined ? { move: [move[0], move[1]] as [number, number] } : {}), ...(rest !== undefined ? { rest: rest as number } : {}), ...(overscan ? { overscan: overscan as number } : {}) };
  }

  /**
   * Draws again, with the figures there, an asset whose function items asked c.point. Clips count once (the larger build's);
   * this drawing's notes are returned apart, the asset's own stay its first build's. A trace is the first build's.
   * @internal
   */
  redrawWithFigures(asset: AssetDef, figureSource: FigureSource): Redrawn {
    // this drawing's floors, kept apart from its first build's
    const kept = [this.floors.get(asset.name), this.laid.get(asset.name)] as const;
    this.floors.delete(asset.name);
    this.laid.delete(asset.name);
    const keep = (into: Map<string, Set<string>>, had: Set<string> | undefined) => {
      const mine = into.get(asset.name) ?? new Set<string>();
      if (had) into.set(asset.name, had);
      else into.delete(asset.name);
      return mine;
    };
    const clips = this.clips.splice(0);
    const [poses, turns, fixes] = [this.poses.length, this.turns.length, this.fixes.length];
    const trace = this.trace;
    this.trace = undefined;
    const own = <T extends { asset: string }>(list: T[], from: number): T[] => {
      const added = list.splice(from);
      list.push(...added.filter((n) => n.asset !== asset.name));
      return added.filter((n) => n.asset === asset.name);
    };
    try {
      const built = this.make(asset, figureSource);
      return { built, poses: own(this.poses, poses), turns: own(this.turns, turns), fixes: own(this.fixes, fixes), floors: keep(this.floors, kept[0]), laid: keep(this.laid, kept[1]) };
    } catch (e) {
      keep(this.floors, kept[0]);
      keep(this.laid, kept[1]);
      // a failed drawing's notes go with it
      this.poses.splice(poses);
      this.turns.splice(turns);
      this.fixes.splice(fixes);
      throw e;
    } finally {
      const again = this.clips.splice(0, this.clips.length, ...clips);
      for (const c of again) {
        const had = this.clips.find((x) => x.asset === c.asset && x.loc === c.loc);
        if (!had) this.clips.push(c);
        else if (c.pixels > had.pixels) Object.assign(had, { pixels: c.pixels, frames: c.frames });
      }
      this.trace = trace;
    }
  }

  /** A split()'s picture cut into its layers, once a build: splitCut() in split-cut.ts. */
  splitCut(name: string): SplitCut & { pivot: Built["pivotSpec"] } {
    return splitCut(this, name);
  }

  /** Items in order; the k-th frame() item only on frame k. */
  private apply(r: Raster, items: Item[], c: Ctx): void {
    let k = 0;
    for (const item of items) {
      if (item.kind === "grid") this.tracked(r, item, c, () => "grid", () => this.grid(r, 0, 0, item.text, item, c));
      else if (item.kind === "op") this.tracked(r, item, c, () => describeOp(item), () => drawOp(this, r, item, c));
      else if (item.kind === "fn") {
        const ctx = { frame: c.frame, frames: c.frames, phase: c.frame / c.frames, t: c.t, w: c.w, h: c.h, seed: c.seed, ...(c.figures ? { figure: c.figures.table, at: c.figures.at(c.t) } : {}) };
        const { ops, asked } = this.project.callFunction(item.id, ctx);
        if (asked) this.noteFigureRead(c.asset, "point");
        let locs: Loc[] | undefined;
        const located = () => {
          if (!locs) {
            try {
              const again = this.project.locate(item.id, ctx);
              // a function an op holds (a burst's from) gets another id here, so ids compare equal
              const text = (args: unknown[]) => JSON.stringify(args, (key, v) => (key === "fn" && typeof v === "number" ? 0 : v));
              const same = again.ops.length === ops.length && again.ops.every(([name, args], k) => name === ops[k][0] && text(args) === text(ops[k][1]));
              locs = same ? again.locs : [];
            } catch (e) {
              if (!(e instanceof DgpxError)) throw e;
              locs = [];
            }
          }
          return locs;
        };
        ops.forEach(([name, args], k) => {
          const op = new FnOp(name, args, k, located, item.loc);
          this.tracked(r, op, c, () => describeOp(op), () => drawOp(this, r, op, c));
        });
      } else if (item.kind === "behind") this.behind(r, item, c);
      else if (k++ === c.frame) this.apply(r, item.items, c);
    }
  }

  /** behind(): its items on their own picture, then each px to its side. */
  private behind(r: Raster, item: BehindItem, c: Ctx): void {
    const own = new Raster(r.w, r.h);
    const watch = r.watch;
    // mark trace writes that land behind the front
    const under = (seen: (value: number) => void) => (value: number) => {
      seen(value);
      const last = this.trace?.events[this.trace.events.length - 1];
      if (last?.kind === "write") last.behind = true;
    };
    own.watch = watch && (item.above === undefined || watch.y < item.above) ? { ...watch, seen: under(watch.seen) } : watch;
    this.apply(own, item.items, c);
    r.watch = undefined;
    for (let y = 0; y < r.h; y++) {
      for (let x = 0; x < r.w; x++) {
        const v = own.get(x, y);
        if (v !== 0) (item.above === undefined || y < item.above ? c.behind! : r).set(x, y, v);
      }
    }
    r.watch = watch;
  }

  /** Runs one drawing step as the current op and notes pixels it drew outside the canvas. @internal */
  tracked(r: Raster, at: { loc: Loc }, c: Ctx, what: () => string, draw: () => void): void {
    const before = r.clipped;
    const outer = this.current;
    this.current = {
      get loc() {
        return at.loc;
      },
      get what() {
        return what();
      },
    };
    try {
      draw();
    } finally {
      this.current = outer;
    }
    const lost = r.clipped - before;
    if (lost === 0) return;
    const where = this.where(at.loc);
    const entry = this.clips.find((x) => x.asset === c.asset && x.loc === where);
    if (entry) {
      entry.pixels += lost;
      if (!entry.frames.includes(c.frame)) entry.frames.push(c.frame);
    } else this.clips.push({ asset: c.asset, loc: where, pixels: lost, frames: [c.frame] });
  }

  /** A source location as text, worked out lazily. */
  private said(loc: string | (() => string)): string {
    return typeof loc === "function" ? loc() : loc;
  }

  /** @internal */
  keyOf(key: unknown, loc: string | (() => string), asset: string, what: string): number {
    const v = keyIndex(this.index, key);
    if (v === undefined) {
      throw new DgpxError("option", `${what} is ${describeValue(key)}, which is not a palette key`, { loc: this.said(loc), asset, hint: `palette keys: ${this.fileKeys.join(" ")}` });
    }
    return v;
  }

  /** @internal */
  swapMap(swap: unknown, loc: string | (() => string), asset: string): Map<number, number> {
    if (swap === null || typeof swap !== "object" || Array.isArray(swap)) {
      throw new DgpxError("option", `swap is ${describeValue(swap)}; it maps keys to keys, like { b: "r" }`, { loc: this.said(loc), asset });
    }
    const map = new Map<number, number>();
    for (const [from, to] of Object.entries(swap)) {
      // ramp: ["knBb", "kNRr"] (or a list of pairs) swaps ramps step by step
      if (from === "ramp") for (const [a, b] of this.rampPairs(to, loc, asset)) map.set(a, b);
      else map.set(this.keyOf(from, loc, asset, `swap key '${from}'`), this.keyOf(to, loc, asset, `swap of '${from}'`));
    }
    return map;
  }

  /** The key-for-key pairs of swap's ramp entry: each side a ramp from ramps(), the two the same length. */
  private rampPairs(v: unknown, loc: string | (() => string), asset: string): [number, number][] {
    const fail = (message: string, hint?: string) => new DgpxError("option", message, { loc: this.said(loc), asset, hint });
    const pairs = Array.isArray(v) && v.length === 2 && v.every((s) => typeof s === "string") ? [v] : v;
    if (!Array.isArray(pairs) || !pairs.every((p) => Array.isArray(p) && p.length === 2 && p.every((s) => typeof s === "string"))) {
      throw fail(`swap ramp is ${describeValue(v)}; it is ["knBb", "kNRr"], or a list of such pairs`);
    }
    const ramps = this.project.ramps.map((r) => r.keys);
    const out: [number, number][] = [];
    for (const [a, b] of pairs as [string, string][]) {
      for (const s of [a, b]) {
        if (!ramps.includes(s)) {
          const close = didYouMean(s, ramps);
          throw fail(`swap ramp "${s}" is not a ramp from ramps()`, close ? `did you mean "${close}"?` : `ramps: ${ramps.map((r) => `"${r}"`).join(" ") || "(none)"}`);
        }
      }
      const [from, to] = [[...a], [...b]];
      if (from.length !== to.length) throw fail(`swap ramp "${a}" has ${from.length} steps and "${b}" ${to.length}; a ramp swaps for one as long`);
      from.forEach((k, i) => out.push([this.keyOf(k, loc, asset, "swap ramp"), this.keyOf(to[i], loc, asset, "swap ramp")]));
    }
    return out;
  }

  /** @internal */
  grid(r: Raster, x0: number, y0: number, text: string, at: { loc: Loc }, c: Ctx): void {
    if (r.watch && this.current) this.current.detail = `row ${r.watch.y - y0 + 1}, column ${r.watch.x - x0 + 1}`;
    gridRows(text).forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === ".") return;
        const v = keyIndex(this.index, ch);
        if (v === undefined) {
          throw new DgpxError("grid", `'${ch}' at row ${y + 1}, column ${x + 1} of a grid is not a palette key`, { loc: this.where(at.loc), asset: c.asset, hint: ch === " " ? "use . for a clear pixel" : `palette keys: ${this.fileKeys.join(" ")}` });
        }
        r.set(x0 + x, y0 + y, v);
      });
    });
  }

  /** Notes that an asset reads the figures' points, keeping the strongest reason. @internal */
  noteFigureRead(asset: string, why: FigureRead): void {
    const had = this.reading.get(asset);
    if (had === undefined || FIGURE_READS.indexOf(why) > FIGURE_READS.indexOf(had)) this.reading.set(asset, why);
  }

  /** An asset's edge as written: its own, else the project's style(), else undefined. */
  edgeOf(asset: AssetDef): unknown {
    return asset.opts.edge ?? (asset.opts.fx ? "none" : this.project.style?.opts.edge);
  }

  /** An asset's edge as a rule (keys allowed to touch the outside, the first the outline key), "selout", "none" or undefined. */
  edgeRule(asset: AssetDef): tidy.EdgeRule | "none" | undefined {
    const e = this.edgeOf(asset);
    if (e === undefined || e === "none") return e;
    if (e === "selout") return { selout: true };
    const at = this.where(asset.opts.edge !== undefined ? asset.loc : this.project.style!.loc);
    if (typeof e !== "string" || e === "") throw new DgpxError("option", `edge is ${describeValue(e)}; it is the keys allowed to touch the clear outside ("k", "kcC"), "selout" or "none"`, { loc: at, asset: asset.name });
    const keys = [...e].map((k) => this.keyOf(k, at, asset.name, "edge"));
    return { keys: new Set(keys), line: keys[0] };
  }

  /** A key's place in its ramp, dark to light (a shared end goes with the first ramp it is in). */
  rampOf(v: number): { ramp: number[]; pos: number } | undefined {
    return this.rampPos.get(v);
  }
}
