// A scene: assets placed on one canvas, each by the scene's clock.
import { DgpxError } from "../core/errors.ts";
import type { AssetDef, OpItem } from "../core/model.ts";
import type { Renderer } from "./build.ts";
import { describeOp, describeValue, hashName, MAX_SIZE } from "./build-util.ts";
import type { Built, Ctx, Placed } from "./built.ts";
import { blitAsset, placeOpts } from "./place.ts";
import { Raster } from "./raster.ts";
import { checkFps, cycle, frameAt } from "./timing.ts";

/**
 * scene(name, { w, h, fps, frames }, place(...), ...): each place() puts an asset's pivot on (x, y), later ones on top.
 * An anim plays by the scene's clock from offset ms, unless frame fixes one. fps defaults to the fastest anim's (8 with none),
 * frames to enough for the longest anim to play once.
 */
export function scene(renderer: Renderer, asset: AssetDef): Built {
  const o = asset.opts;
  const at = renderer.where(asset.loc);
  const fail = (code: "option" | "size", message: string, hint?: string) => new DgpxError(code, message, { loc: at, asset: asset.name, hint });
  const [w, h] = [o.w as number, o.h as number];
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > MAX_SIZE || h > MAX_SIZE) {
    throw fail("size", `size ${describeValue(w)}x${describeValue(h)} is not a whole number of pixels from 1 to ${MAX_SIZE}`, w === undefined || h === undefined ? "a scene takes w and h" : undefined);
  }
  const places = asset.items.map((item) => {
    const op = item as OpItem;
    const opFail = (message: string, hint?: string) => new DgpxError("op", `place(): ${message}`, { loc: renderer.where(op.loc), asset: asset.name, hint });
    const [name, x, y, raw] = op.args;
    if (typeof name !== "string") throw opFail(`name (argument 1) is ${describeValue(name)}; it is an asset's name`);
    for (const [v, what] of [[x, "x (argument 2)"], [y, "y (argument 3)"]] as const) {
      if (typeof v !== "number" || !Number.isFinite(v)) throw opFail(`${what} is ${describeValue(v)}; it is a number`);
    }
    const opts = placeOpts(raw, ["frame", "flip", "swap", "offset", "rot", "snap", "pivot", "reline"], opFail);
    if (opts.offset !== undefined && (typeof opts.offset !== "number" || !Number.isFinite(opts.offset))) throw opFail(`offset is ${describeValue(opts.offset)}; it is ms into the anim`);
    return { op, target: renderer.build(name), x: Math.round(x as number), y: Math.round(y as number), opts, fail: opFail };
  });

  const playing = places.filter((p) => p.target.kind === "anim" && p.opts.frame === undefined);
  const fps = o.fps ?? (playing.length ? Math.max(...playing.map((p) => p.target.fps)) : 8);
  checkFps(fps, (message) => fail("option", message));
  const tick = Math.round(1000 / fps);
  const count = o.frames ?? Math.max(1, ...playing.map((p) => Math.ceil(cycle(p.target).ms / tick)));
  if (!Number.isInteger(count) || count < 1) throw fail("option", `frames is ${describeValue(count)}; a scene has a whole number of frames, 1 or more`);

  const seed = hashName(asset.name);
  const shownAt = (p: (typeof places)[number], t: number): unknown => p.opts.frame ?? (p.target.kind === "anim" ? frameAt(p.target, t + ((p.opts.offset as number | undefined) ?? 0)) : 0);
  const placed: Placed[] = places.map((p) => ({ asset: p.target.name, loc: renderer.where(p.op.loc), x: p.x, y: p.y, frames: [], next: shownAt(p, count * tick) as number }));
  const frames: Raster[] = [];
  for (let f = 0; f < count; f++) {
    const c: Ctx = { asset: asset.name, frame: f, frames: count, t: f * tick, w, h, seed, total: 0, loops: false };
    const r = new Raster(w, h);
    const traced = renderer.trace && renderer.trace.asset === asset.name && renderer.trace.frame === f ? renderer.trace : undefined;
    if (traced) {
      traced.events.push({ kind: "start", from: "blank", value: 0 });
      r.watch = { x: traced.items[0], y: traced.items[1], seen: (value) => traced.events.push({ kind: "write", stage: "items", value, ...renderer.current!, loc: renderer.where(renderer.current!.loc) }) };
    }
    places.forEach((p, i) => {
      renderer.tracked(r, p.op, c, () => describeOp(p.op), () => {
        placed[i].frames.push(blitAsset(renderer, r, p.target, shownAt(p, c.t), p.x, p.y, p.opts, c, p.op, p.fail));
      });
    });
    r.watch = undefined;
    frames.push(r);
  }
  const kind = count > 1 ? "anim" : "sprite";
  return { name: asset.name, kind, w, h, frames, bodies: frames, durations: frames.map(() => tick), fps, pivot: { x: w / 2, y: h / 2 }, pivotSpec: "center", loop: true, dir: "forward", placed };
}
