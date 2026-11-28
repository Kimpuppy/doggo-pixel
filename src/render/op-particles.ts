// burst() and emit() of op(): particles (particles.ts), with where they start, where they go and what they keep off.
import type { DgpxError } from "../core/errors.ts";
import type { OpItem } from "../core/model.ts";
import type { Renderer } from "./build.ts";
import { describeValue, eachKeptOff, isPair, isRecord } from "./build-util.ts";
import type { Ctx } from "./built.ts";
import { noteFloor } from "./floors.ts";
import * as particles from "./particles.ts";
import type { Raster } from "./raster.ts";

/** The most particles a burst() or emit() makes. */
const PARTICLES_MAX = 512;

export function particleOp(renderer: Renderer, r: Raster, op: OpItem, c: Ctx, fail: (message: string, hint?: string) => DgpxError, options: (i: number, allowed: string[]) => Record<string, unknown>, real: (v: unknown, name: string) => number, keyList: (v: unknown, name: string) => number[]): void {
  // burst({ n, at, ... }) and emit({ rate, at, until, ... }): see particles.ts
  const each = ["spread", "ring", "to", "curl", "angle", "speed", "life", "gravity", "drag", "floor", "bounce", "sway", "draw", "size", "under", "keys", "fade", "marks", "rough", "flat", "weight", "join", "lit", "corners", "stretch", "spin", "tumble", "deg", "rim", "lie", "long", "tail"];
  const shared = ["seed", "at", "from", "then", "avoid", ...each];
  const po = options(0, op.name === "burst" ? [...shared, "n", "arrive"] : [...shared, "rate", "until"]);
  const range = (v: unknown, name: string, least?: number): particles.Range => {
    const ok = (n: unknown) => typeof n === "number" && Number.isFinite(n) && (least === undefined || n >= least);
    if (Array.isArray(v) ? v.length === 2 && v.every(ok) && v[1] >= v[0] : ok(v)) return v as particles.Range;
    throw fail(`${name} is ${describeValue(v)}; it is a number${least === undefined ? "" : ` of ${least} or more`}, or [low, high]`);
  };
  // a shard's own outline: convex and going round once, since its edges are tested from inside
  const outlineOf = (v: unknown[], name: string): [number, number][] => {
    if (v.length < 3 || v.length > 8 || !v.every(isPair)) throw fail(`${name} is ${describeValue(v)}; it is 3 to 8 corners round its middle, [low, high], or 3 to 8 [along, across] points going round it`);
    const pts = v as [number, number][];
    const bends = pts.map((a, i) => {
      const [b, c] = [pts[(i + 1) % pts.length], pts[(i + 2) % pts.length]];
      const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
      return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    });
    const once = Math.abs(Math.abs(bends.reduce((sum, t) => sum + t, 0)) - 2 * Math.PI) < 1e-6;
    if (!once || !(bends.every((t) => t >= 0) || bends.every((t) => t <= 0))) throw fail(`${name} is ${describeValue(v)}; its points don't go round a convex shape once`, "each turns the same way, as round a crystal: [[-1, -0.5], [0.4, -0.5], [1, 0], [0.4, 0.5], [-1, 0.5]]");
    return pts;
  };
  // what each particle does; also for what one leaves (then), its names prefixed with pre
  const sprayOf = (o: Record<string, unknown>, from: [number, number], pre: string): particles.Spray => {
    const spread = o.spread === undefined ? 0 : o.spread;
    const spreads: [unknown, unknown] = Array.isArray(spread) ? (isPair(spread) ? [spread[0], spread[1]] : [NaN, NaN]) : [spread, spread];
    const shape = o.draw ?? "dot";
    if (!["dot", "streak", "cross", "puff", "chunk", "density", "shard"].includes(shape as string)) throw fail(`${pre}draw is ${describeValue(shape)}; it is "dot", "streak", "cross", "puff", "chunk", "density" or "shard"`);
    if (o.size !== undefined && shape !== "puff" && shape !== "density" && shape !== "shard") throw fail(`${pre}size is a puff's, a density's or a shard's; draw is "${shape}"`);
    if (o.under !== undefined && shape !== "puff" && shape !== "density") throw fail(`${pre}under is a puff's or a density's; draw is "${shape}"`);
    for (const k of shape === "shard" ? ["under"] : ["under", "lit"]) if (o[k] !== undefined && (typeof o[k] !== "string" || [...(o[k] as string)].length !== 1)) throw fail(`${pre}${k} is ${describeValue(o[k])}; it is one palette key`);
    if (o.lit !== undefined && shape !== "density" && shape !== "shard") throw fail(`${pre}lit is a density's or a shard's; draw is "${shape}"`);
    for (const k of ["marks", "rough", "flat", "weight", "join"]) if (o[k] !== undefined && shape !== "density") throw fail(`${pre}${k} is a density's; draw is "${shape}"`);
    for (const k of ["corners", "stretch", "spin", "tumble", "deg", "rim", "lie"]) if (o[k] !== undefined && shape !== "shard") throw fail(`${pre}${k} is a shard's; draw is "${shape}"`);
    if (o.lie !== undefined && typeof o.lie !== "boolean") throw fail(`${pre}lie is ${describeValue(o.lie)}; it is true or false`);
    // a streak's set length and its keys behind its head
    for (const k of ["long", "tail"]) if (o[k] !== undefined && shape !== "streak") throw fail(`${pre}${k} is a streak's; draw is "${shape}"`);
    if (o.long !== undefined && !(Number.isInteger(o.long) && (o.long as number) >= 1)) throw fail(`${pre}long is ${describeValue(o.long)}; it is a streak's whole px behind its head, 1 or more`);
    if (o.lie === true && o.floor === undefined) throw fail(`${pre}lie is how a shard lies on its floor, and there is no floor`, "floor: [low, high]");
    if (shape === "shard") for (const k of ["to", "curl", "sway"]) if (o[k] !== undefined) throw fail(`${pre}${k} doesn't move a shard`, "a shard flies by its speed, gravity and drag, and bounces off floor");
    const flat = real(o.flat ?? 1, `${pre}flat`);
    if (flat <= 0) throw fail(`${pre}flat is ${flat}; it is its rows as a share of its width, above 0`);
    if (o.join !== undefined && (typeof o.join !== "string" || o.join === "")) throw fail(`${pre}join is ${describeValue(o.join)}; it is a name the densities summed together share`);
    const outline = Array.isArray(o.corners) && o.corners.some((q) => Array.isArray(q));
    const corners = o.corners === undefined ? undefined : outline ? outlineOf(o.corners as unknown[], `${pre}corners`) : range(o.corners, `${pre}corners`, 3);
    if (corners !== undefined && !outline && (Array.isArray(corners) ? (corners[1] as number) : corners) > 8) throw fail(`${pre}corners is ${describeValue(corners)}; it is 3 to 8, or [low, high] within them`);
    const rim = o.rim === undefined ? undefined : keyList(o.rim, `${pre}rim`);
    if (rim && rim.length !== 2) throw fail(`${pre}rim is ${describeValue(o.rim)}; it is two palette keys: its upper and left edges', then its lower and right edges'`);
    const size = o.size ?? (shape === "density" ? [3, 6] : shape === "shard" ? [2, 0] : [1, 2]);
    const sizeEnd = (v: unknown) => (typeof v === "number" ? v >= 0 && Number.isFinite(v) : isPair(v) && v[0] >= 0 && v[1] >= v[0]);
    if (!Array.isArray(size) || size.length !== 2 || !size.every(sizeEnd)) throw fail(`${pre}size is ${describeValue(size)}; it is [at birth, at the end], in px of radius, each a number or [low, high] for one of its own`);
    const keys = keyList(o.keys, `${pre}keys`);
    // a density's steps: evenly below one particle's middle weight, unless given
    const marks = o.marks ?? keys.map((_, i) => (i + 1) / (keys.length + 1));
    if (shape === "density" && (!Array.isArray(marks) || marks.length !== keys.length || !marks.every((m, i) => typeof m === "number" && Number.isFinite(m) && m > 0 && (i === 0 || m > (marks[i - 1] as number))))) {
      throw fail(`${pre}marks is ${describeValue(marks)}; it is ${keys.length} number${keys.length > 1 ? "s" : ""} above 0 going up, one for each key, weakest first`);
    }
    const rough = real(o.rough ?? 0, `${pre}rough`);
    if (rough < 0) throw fail(`${pre}rough is ${rough}; it can't be negative`);
    const fadeAt = o.fade;
    if (fadeAt !== undefined && !(typeof fadeAt === "number" && fadeAt >= 0 && fadeAt < 1)) throw fail(`${pre}fade is ${describeValue(fadeAt)}; it is the share of its life after which it thins away, from 0 up to but not 1`);
    const bounce = real(o.bounce ?? 0, `${pre}bounce`);
    if (bounce < 0 || bounce > 1) throw fail(`${pre}bounce is ${bounce}; it is the share of its speed it keeps, from 0 to 1`);
    const drag = real(o.drag ?? 0, `${pre}drag`);
    if (drag < 0) throw fail(`${pre}drag is ${drag}; it can't be negative`);
    if (o.life === undefined) throw fail(`${pre}life is nothing; it is how long a particle lasts, in ms`, "life: [200, 400]");
    // to: [x, y], or (not in then) a function of the draw time in ms, kept in the art file's sandbox by id
    const moving = pre === "" && isRecord(o.to) && typeof o.to.fn === "number";
    if (o.to !== undefined && !isPair(o.to) && !moving) throw fail(`${pre}to is ${describeValue(o.to)}; it is [x, y]${pre === "" ? ", or a function of the ms a particle is drawn at that gives [x, y]" : ""}`);
    if (o.curl !== undefined && o.to === undefined) throw fail(`${pre}curl turns it round to, and there is no to`, "to: [x, y]");
    return {
      from,
      spread: [range(spreads[0], `${pre}spread`, 0), range(spreads[1], `${pre}spread`, 0)],
      ring: o.ring === undefined ? undefined : range(o.ring, `${pre}ring`, 0),
      to: moving ? undefined : (o.to as [number, number] | undefined),
      ...(o.long === undefined ? {} : { long: o.long as number }),
      ...(o.tail === undefined ? {} : { tail: keyList(o.tail, `${pre}tail`) }),
      curl: o.curl === undefined ? undefined : real(o.curl, `${pre}curl`),
      angle: range(o.angle ?? [0, 360], `${pre}angle`),
      speed: range(o.speed ?? 0, `${pre}speed`, 0),
      life: range(o.life, `${pre}life`, 1),
      gravity: real(o.gravity ?? 0, `${pre}gravity`),
      drag,
      floor: o.floor === undefined ? undefined : range(o.floor, `${pre}floor`),
      bounce,
      sway: range(o.sway ?? 0, `${pre}sway`, 0),
      draw: shape as particles.Shape,
      size: size as [particles.Range, particles.Range],
      under: o.under === undefined ? undefined : keyList(o.under, `${pre}under`)[0],
      keys,
      fade: fadeAt as number | undefined,
      ...(shape === "density" ? { marks: marks as number[], rough, flat, ...(o.weight === undefined ? {} : { weight: range(o.weight, `${pre}weight`, 0) }), ...(o.join === undefined ? {} : { join: o.join as string }) } : {}),
      ...(o.lit === undefined ? {} : { lit: keyList(o.lit, `${pre}lit`) }),
      ...(shape === "shard"
        ? {
            corners,
            stretch: o.stretch === undefined ? undefined : range(o.stretch, `${pre}stretch`, 1),
            spin: o.spin === undefined ? undefined : range(o.spin, `${pre}spin`),
            tumble: o.tumble === undefined ? undefined : range(o.tumble, `${pre}tumble`, 0),
            ...(o.deg === undefined ? {} : { deg: range(o.deg, `${pre}deg`) }),
            ...(rim ? { rim: rim as [number, number] } : {}),
            ...(o.lie === true ? { lie: true } : {}),
          }
        : {}),
    };
  };
  // from: [x, y], or a function of birth time in ms (and index), kept in the art file's sandbox by id
  const fromFn = isRecord(po.from) && typeof po.from.fn === "number" ? po.from.fn : undefined;
  if (!isPair(po.from) && fromFn === undefined) throw fail(`from is ${describeValue(po.from)}; it is [x, y], or a function of the ms a particle is born at that gives [x, y]`);
  const s = sprayOf(po, isPair(po.from) ? po.from : [0, 0], "");
  if (po.arrive !== undefined && po.to === undefined) throw fail("arrive is when they reach to, and there is no to", "to: [x, y]");
  if (po.arrive !== undefined && po.at !== undefined) throw fail("arrive and at both say when: arrive starts each its own life before that", "use one or the other");
  const at = real(po.arrive ?? po.at ?? 0, po.arrive !== undefined ? "arrive" : "at");
  if (at < 0) throw fail(`${po.arrive !== undefined ? "arrive" : "at"} is ${at}; it can't be negative`);
  s.arrive = po.arrive !== undefined;
  const seed = po.seed ?? c.seed;
  if (!Number.isInteger(seed)) throw fail(`seed is ${describeValue(seed)}; it is a whole number`);
  if (po.then !== undefined) {
    const then = po.then;
    if (!isRecord(then)) throw fail(`then is ${describeValue(then)}; it is what a particle leaves when it ends: { n, share, life, keys, ... }`);
    for (const k of Object.keys(then)) if (![...each, "n", "share", "carry"].includes(k)) throw fail(`then has no option '${k}'`, k === "from" || k === "at" ? "it starts where and when the particle ends" : undefined);
    if (then.draw === "density") throw fail(`then.draw is "density"; what a particle leaves is drawn one by one`, "give the density a burst or an emit of its own");
    const n = then.n ?? 1;
    if (!Number.isInteger(n) || (n as number) < 1) throw fail(`then.n is ${describeValue(n)}; it is a whole number, 1 or more`);
    const share = real(then.share ?? 1, "then.share");
    if (share <= 0 || share > 1) throw fail(`then.share is ${share}; it is the share of them that leave it, above 0 and up to 1`);
    const carry = real(then.carry ?? 0, "then.carry");
    if (carry < 0) throw fail(`then.carry is ${carry}; it is the share of the particle's speed it keeps, 0 or more`);
    s.then = { n: n as number, share, carry, spray: sprayOf(then, [0, 0], "then.") };
  }
  let births: number[];
  if (op.name === "burst") {
    const n = po.n;
    if (!Number.isInteger(n) || (n as number) < 1 || (n as number) > PARTICLES_MAX) throw fail(`n is ${describeValue(n)}; it is a whole number from 1 to ${PARTICLES_MAX}`);
    births = Array.from({ length: n as number }, () => at);
  } else {
    const rate = po.rate as particles.Range;
    const rates = Array.isArray(rate) ? rate : [rate, rate];
    if (rates.length !== 2 || !rates.every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0) || Math.max(...rates) <= 0) throw fail(`rate is ${describeValue(rate)}; it is particles a second, above 0, or [from, to] along its span`);
    const until = real(po.until ?? c.total, "until");
    if (until <= at) throw fail(`until is ${until}; it is after at (${at}), in ms`);
    births = particles.emitTimes(rate, at, until, seed as number);
    if (births.length > PARTICLES_MAX) throw fail(`rate ${describeValue(rate)} makes ${births.length} particles; at most ${PARTICLES_MAX}`);
  }
  if (s.then && births.length * s.then.n > PARTICLES_MAX) throw fail(`then makes ${births.length * s.then.n} particles; at most ${PARTICLES_MAX}`);
  for (const floor of [s.floor, s.then?.spray.floor]) if (floor !== undefined) noteFloor(renderer, c, floor);
  // where each starts, asked of the art file once per births and figures; reading a figure's point redraws the fx per track,
  // as c.point does
  let froms: ([number, number] | null)[] | undefined;
  const fig = c.figures;
  if (fromFn !== undefined) {
    let figId = fig && renderer.figureIds.get(fig);
    if (fig && figId === undefined) renderer.figureIds.set(fig, (figId = renderer.figureCount++));
    const id = `${fromFn}:${births.join(",")}${fig ? `:${figId}` : ""}`;
    let got = renderer.froms.get(id);
    if (!got) renderer.froms.set(id, (got = renderer.project.pointsAt(fromFn, births, fig && { table: fig.table, at: births.map((b) => fig.at(b)) })));
    if (got.asked) renderer.noteFigureRead(c.asset, "point");
    froms = got.at;
  }
  // a function to: asked of the art file once per draw time and figures; reading a figure's point redraws the fx, as from does
  const toFn = isRecord(po.to) && typeof po.to.fn === "number" ? po.to.fn : undefined;
  if (toFn !== undefined) {
    let figId = fig && renderer.figureIds.get(fig);
    if (fig && figId === undefined) renderer.figureIds.set(fig, (figId = renderer.figureCount++));
    s.toAt = (time: number) => {
      // in a loop, a time past the end wraps to the fx's clock
      const at = c.loops ? ((time % c.total) + c.total) % c.total : time;
      const id = `to:${toFn}:${at}${fig ? `:${figId}` : ""}`;
      let got = renderer.froms.get(id);
      if (!got) renderer.froms.set(id, (got = renderer.project.pointsAt(toFn, [at], fig && { table: fig.table, at: [fig.at(at)] }, "to")));
      if (got.asked) renderer.noteFigureRead(c.asset, "point");
      return got.at[0];
    };
  }
  // avoid: { head: 7 }: no particle within that many px of each figure's named point this frame (the rest of the fx may cover it).
  // Only on an anim's track; built alone there is nothing to keep off
  const avoid = po.avoid;
  if (avoid !== undefined && !(isRecord(avoid) && Object.keys(avoid).length > 0 && Object.values(avoid).every((v) => typeof v === "number" && v > 0 && Number.isFinite(v)))) {
    throw fail(`avoid is ${describeValue(avoid)}; it is { point: px }, as { head: 7 }, a figure's point and how far off it none of them is drawn`);
  }
  if (avoid !== undefined) renderer.noteFigureRead(c.asset, "avoid");
  // densities of one join in this frame sum into one picture, keyed as one
  let joined: particles.Joined | undefined;
  if (s.join !== undefined) {
    const keying = JSON.stringify([s.keys, s.marks, s.rough, s.lit, s.under, avoid === undefined ? undefined : Object.entries(avoid as Record<string, number>).sort(([a], [b]) => (a < b ? -1 : 1))]);
    let joins = renderer.joins.get(r);
    if (!joins) renderer.joins.set(r, (joins = new Map()));
    const had = joins.get(s.join);
    if (had && had.keying !== keying) throw fail(`join '${s.join}' is keyed otherwise by an earlier density in it`, "the densities of one join share keys, marks, rough, lit, under and avoid");
    joined = had?.joined ?? { sum: new Float32Array(r.w * r.h), box: [r.w, r.h, -1, -1], seed: seed as number };
    if (!had) joins.set(s.join, { keying, joined });
  }
  // what is within each avoided point's reach, put back after them, only while particles live
  const most = (v: particles.Range | undefined) => (v === undefined ? 0 : Array.isArray(v) ? v[1] : v);
  const [first, last] = [Math.min(...births) - (s.arrive ? most(s.life) : 0), Math.max(...births) + most(s.life) + most(s.then?.spray.life)];
  const kept: [number, number, number][] = [];
  if (avoid !== undefined && fig?.points && (c.loops || (c.t >= first && c.t <= last))) {
    // the points in the fx's own px (its canvas is laid at (0, 0))
    const [ax, ay] = fig.at(c.t);
    const points = fig.points(c.t).map((p) => ({ name: p.name, x: p.x - ax, y: p.y - ay }));
    eachKeptOff(r.w, r.h, 0, 0, avoid as Record<string, number>, points, (x, y) => kept.push([x, y, r.get(x, y)]));
  }
  // a particle flying out of the picture isn't counted as clipped
  const clipped = r.clipped;
  particles.spray(r, c.t, s, births, seed as number, c.loops ? c.total : undefined, froms, joined);
  r.clipped = clipped;
  for (const [x, y, v] of kept) r.set(x, y, v);
  return;
}
