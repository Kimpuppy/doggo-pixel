// stamp() and placing an asset's picture on a frame (a stamp, a scene's place()): picture, options, and the blit.
import { type DgpxError, didYouMean } from "../core/errors.ts";
import type { Loc, OpItem } from "../core/model.ts";
import type { Renderer } from "./build.ts";
import { describeValue, isPair } from "./build-util.ts";
import type { Built, Ctx, Redrawn } from "./built.ts";
import * as draw from "./draw.ts";
import type { Raster } from "./raster.ts";
import { ROT_MAX, isQuarter, reline, turnPart, type Turned } from "./rotsprite.ts";
import { frameAt, frameIn } from "./timing.ts";

/** stamp(name, x, y, { flip, swap, frame }): the asset's pivot on (x, y). */
/** An op's asset at this frame's time (a one-shot holds its last frame), and where its pivot goes on (x, y). */
/** One frame of an asset's picture, its last unless told: what comes apart holds still. */
export function pictureOf(renderer: Renderer, name: unknown, frame: unknown, fail: (m: string, h?: string) => DgpxError, num: (i: number, n: string) => number): { picture: Raster; dx: number; dy: number } {
  const named = assetNamed(renderer, name, fail);
  const body = renderer.build(named);
  const shown = frame ?? body.frames.length - 1;
  if (typeof shown !== "number" || !Number.isInteger(shown) || shown < 0 || shown >= body.frames.length) throw fail(`frame is ${describeValue(frame)}; '${named}' has frames 0 to ${body.frames.length - 1}`);
  return pictureAt(body, shown, num);
}

export function pictureNow(renderer: Renderer, name: unknown, c: Ctx, fail: (m: string, h?: string) => DgpxError, num: (i: number, n: string) => number): { picture: Raster; dx: number; dy: number } {
  const body = renderer.build(assetNamed(renderer, name, fail));
  // in its dir: a pingpong's way back and a reverse were read forward
  return pictureAt(body, frameAt(body, c.t), num);
}

/** An op's asset (its first argument) as written: a name, of an asset that is defined. Not built yet. */
function assetNamed(renderer: Renderer, name: unknown, fail: (m: string, h?: string) => DgpxError): string {
  if (typeof name !== "string") throw fail(`name (argument 1) is ${describeValue(name)}; it is an asset's name`);
  if (!renderer.project.assets.has(name)) {
    const close = didYouMean(name, renderer.project.assets.keys());
    throw fail(`'${name}' is not defined`, close && `did you mean '${close}'?`);
  }
  return name;
}

/** Frame `shown` of an asset's picture, and where it goes for its pivot to be on the op's (x, y). */
function pictureAt(body: Built, shown: number, num: (i: number, n: string) => number): { picture: Raster; dx: number; dy: number } {
  return { picture: body.frames[shown], dx: num(1, "x") - Math.floor(body.pivot.x), dy: num(2, "y") - Math.floor(body.pivot.y) };
}

export function stamp(renderer: Renderer, r: Raster, op: OpItem, c: Ctx, fail: (m: string, h?: string) => DgpxError, num: (i: number, n: string) => number): void {
  const rawOpts = op.args[3];
  const name = assetNamed(renderer, op.args[0], fail);
  const x = num(1, "x");
  const y = num(2, "y");
  const o = placeOpts(rawOpts, ["flip", "swap", "frame", "rot", "snap", "pivot", "reline"], fail);
  let target = renderer.build(name);
  // this frame's, through keptOf when equal frames were joined (indexing the joined frames plays too fast)
  let f = o.frame ?? (target.keptOf ? target.keptOf[c.frame % target.keptOf.length] : c.frame % target.frames.length);
  const deg = typeof o.rot === "number" ? (o.snap === true ? draw.cleanAngle(o.rot) : o.rot) : 0;
  // stamping an fx that reads the figures' points makes this one read them too; on a track the stamped fx is redrawn with the
  // figures there. The points don't turn or flip with it
  let ground: { floors: Set<string>; laid: Set<string> } | undefined;
  if (target.readsFigures) renderer.noteFigureRead(c.asset, "stamp");
  if (target.readsFigures && c.figures && typeof f === "number" && Number.isInteger(f) && f >= 0 && f < target.frames.length) {
    if (o.flip !== undefined || deg % 360 !== 0) throw fail(`'${name}' reads the figures' points, and this stamp ${o.flip !== undefined ? "flips" : "turns"} it: the points wouldn't ${o.flip !== undefined ? "flip" : "turn"} with it`, "stamp it as it is, or draw a flipped or turned one of its own");
    const drawn = stampRedrawn(renderer, name, target, f, c, o.pivot !== undefined && isPair(o.pivot) ? { x: o.pivot[0], y: o.pivot[1] } : target.pivot, x, y);
    // its frame by time, since the redrawn fx may join equal frames otherwise; f counts frames as drawn, whatever its dir
    const at = target.durations.slice(0, f).reduce((a, d) => a + d, 0);
    [target, f] = [drawn.built, frameIn(drawn.built.frames.map((_, i) => i), drawn.built.durations, at)];
    ground = { floors: drawn.floors, laid: drawn.laid };
  }
  const placed = blitAsset(renderer, r, target, f, x, y, o, c, op, fail);
  // the stamped asset's floors come along, flipped with it; a turn drops them
  if (!c.ground || deg % 360 !== 0) return;
  const flipped = typeof o.flip === "string" && o.flip.includes("y");
  const th = target.frames[placed.frame].h;
  for (const [from, kind] of [[renderer.floors, "floor"], [renderer.laid, "laid"]] as const) {
    for (const rows of (ground ? ground[kind === "floor" ? "floors" : "laid"] : from.get(name)) ?? []) {
      const span = rows.split(",").map((n) => (flipped ? th - 1 - Number(n) : Number(n)) + placed.top);
      const key = `${kind}|${name}|${rows}`;
      const byFrame = c.ground.stamps.get(key) ?? new Map<number, Set<string>>();
      c.ground.stamps.set(key, byFrame);
      const here = byFrame.get(c.frame) ?? new Set<string>();
      byFrame.set(c.frame, here);
      here.add(span.sort((a, b) => a - b).join(","));
    }
  }
}

/**
 * A stamped fx that reads the figures' points, redrawn with `c.figures`: its clock shifted so frame f starts now, its canvas where
 * the stamp puts it. Cached by shift and place, per figure source.
 */
function stampRedrawn(renderer: Renderer, name: string, target: Built, f: number, c: Ctx, pivot: { x: number; y: number }, x: number, y: number): Redrawn {
  const figureSource = c.figures!;
  const shift = c.t - target.durations.slice(0, f).reduce((a, d) => a + d, 0);
  const [x0, y0] = [x - Math.floor(pivot.x), y - Math.floor(pivot.y)];
  const byFigure = renderer.stamped.get(figureSource) ?? new Map<string, Redrawn>();
  renderer.stamped.set(figureSource, byFigure);
  const key = `${name}|${shift}|${x0},${y0}`;
  let drawn = byFigure.get(key);
  if (!drawn) {
    const at = (u: number): [number, number] => {
      const [ax, ay] = figureSource.at(u + shift);
      return [ax + x0, ay + y0];
    };
    const points = figureSource.points;
    drawn = renderer.redrawWithFigures(renderer.project.assets.get(name)!, {
      table: figureSource.table.map(([from, to, p]) => [from - shift, to - shift, p] as [number, number, Record<string, [number, number]>]),
      at,
      ...(points ? { points: (u: number) => points(u + shift) } : {}),
    });
    byFigure.set(key, drawn);
  }
  return drawn;
}

/** stamp()'s and place()'s options: an object of these keys only. */
export function placeOpts(
  raw: unknown,
  keys: string[],
  fail: (m: string, h?: string) => DgpxError,
): { flip?: unknown; swap?: unknown; frame?: unknown; offset?: unknown; rot?: unknown; snap?: unknown; pivot?: unknown; reline?: unknown } {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (typeof o !== "object" || o === null || Array.isArray(o)) throw fail(`options (argument 4) is ${describeValue(o)}; it is { ${keys.join(", ")} }`);
  for (const k of Object.keys(o)) {
    if (!keys.includes(k)) throw fail(`has no option '${k}'`, didYouMean(k, keys) && `did you mean '${didYouMean(k, keys)}'?`);
  }
  return o;
}

/**
 * Frame `f` of `target`, swapped, flipped and turned (rot: degrees clockwise, RotSprite, about the pivot), its pivot on (x, y).
 * pivot: [x, y] in its own frame overrides it. snap turns to the nearest even-slope angle. reline: a key redraws the outline after
 * the turn.
 */
export function blitAsset(
  renderer: Renderer,
  r: Raster,
  target: Built,
  f: unknown,
  x: number,
  y: number,
  o: { flip?: unknown; swap?: unknown; rot?: unknown; snap?: unknown; pivot?: unknown; reline?: unknown },
  c: Ctx,
  written: { loc: Loc },
  fail: (m: string, h?: string) => DgpxError,
): { img: Raster; x: number; y: number; frame: number; top: number } {
  const name = target.name;
  if (typeof f !== "number" || !Number.isInteger(f) || f < 0 || f >= target.frames.length) {
    throw fail(`frame is ${describeValue(f)}; '${name}' has frames 0 to ${target.frames.length - 1}`);
  }
  let img = target.frames[f];
  let pivot = { ...target.pivot };
  if (o.pivot !== undefined) {
    const p = o.pivot;
    if (!(Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && Number.isFinite(n)))) throw fail(`pivot is ${describeValue(p)}; it is [x, y] in '${name}'`);
    pivot = { x: p[0], y: p[1] };
  }
  if (o.swap !== undefined) {
    const map = renderer.swapMap(o.swap, () => renderer.where(written.loc), c.asset);
    img = img.map((v) => map.get(v) ?? v);
  }
  if (o.flip !== undefined) {
    if (o.flip !== "x" && o.flip !== "y" && o.flip !== "xy") throw fail(`flip is ${describeValue(o.flip)}; it is "x", "y" or "xy"`);
    if (o.flip.includes("x")) {
      img = img.flipX();
      pivot.x = img.w - pivot.x;
    }
    if (o.flip.includes("y")) {
      img = img.flipY();
      pivot.y = img.h - pivot.y;
    }
  }
  let from: Int32Array | undefined;
  const flipped = img;
  // the stamped frame's own top, flipped as it is but before a turn or reline pads it
  const top = y - Math.floor(pivot.y);
  if (o.rot !== undefined && (typeof o.rot !== "number" || !Number.isFinite(o.rot))) throw fail(`rot is ${describeValue(o.rot)}; it is degrees, clockwise`);
  if (o.snap !== undefined && typeof o.snap !== "boolean") throw fail(`snap is ${describeValue(o.snap)}; it is true or false`);
  const deg = typeof o.rot === "number" ? (o.snap === true ? draw.cleanAngle(o.rot) : o.rot) : 0;
  if (deg % 360 !== 0 || o.reline !== undefined) {
    // a quarter turn moves pixels; any other angle is RotSprite's, and leaves a note of what it lost
    const line = o.reline !== undefined ? renderer.keyOf(o.reline, () => renderer.where(written.loc), c.asset, "reline") : undefined;
    if (!isQuarter(deg) && (img.w > ROT_MAX || img.h > ROT_MAX)) throw fail(`rot: '${name}' is ${img.w}x${img.h}; parts up to ${ROT_MAX} px a side are turned (by quarter turns, any size)`, "turn a smaller part");
    const part = img;
    const at = { ...pivot };
    let turned: Turned & { exact?: boolean } = turnPart(part, deg, at);
    if (!turned.exact) {
      renderer.noteTurn(c, { part: name, asked: o.rot as number, deg }, part, turned, at, [x - Math.floor(turned.pivot.x), y - Math.floor(turned.pivot.y)], line);
    }
    if (line !== undefined) turned = reline(turned, line);
    [img, pivot, from] = [turned.img, turned.pivot, turned.from];
  }
  const [x0, y0] = [x - Math.floor(pivot.x), y - Math.floor(pivot.y)];
  if (r.watch && renderer.current) {
    // the watched pixel's source in the stamped asset's own frame (before turn and flip)
    let [lx, ly] = [r.watch.x - x0, r.watch.y - y0];
    if (img.get(lx, ly) !== 0) {
      // an outline reline drew comes from no pixel of the part: the stamp drew it
      const src = from ? from[ly * img.w + lx] : ly * flipped.w + lx;
      if (src >= 0) {
        [lx, ly] = [src % flipped.w, Math.floor(src / flipped.w)];
        const flip = typeof o.flip === "string" ? o.flip : "";
        renderer.current.stamp = { name, frame: f, x: flip.includes("x") ? flipped.w - 1 - lx : lx, y: flip.includes("y") ? flipped.h - 1 - ly : ly };
      }
    }
  }
  r.blit(img, x0, y0);
  return { img, x: x0, y: y0, frame: f, top };
}
