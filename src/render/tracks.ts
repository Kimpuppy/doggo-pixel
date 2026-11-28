// An anim of tracks: assets played together, merged into one anim (see tracks()).
import { DgpxError, didYouMean } from "../core/errors.ts";
import type { AssetDef, Color } from "../core/model.ts";
import { oklab } from "../core/oklab.ts";
import { unevenTracks } from "../check/track-rate.ts";
import type { Renderer } from "./build.ts";
import { cpuNow, describeValue, eachKeptOff, isRecord, lowestRow, MAX_SIZE } from "./build-util.ts";
import type { Built, Cue, FigureSource, Hit, Redrawn } from "./built.ts";
import * as draw from "./draw.ts";
import { addFloor } from "./floors.ts";
import { Raster } from "./raster.ts";
import { stepCopies } from "./track-steps.ts";
import { checkDir, checkFps, checkLoop, checkNext, cycle, frameIn, joinSame, passedPivot, pivotOn, timedOn, wrongOverscan, wrongRest } from "./timing.ts";
import { layerColor, levelOf, readVeil, shineColor, type Veil, veiled } from "./veil.ts";
import { VEIL_KEYS } from "./veil-keys.ts";

/** An anim of tracks loops at most this long (ms), in at most TRACKS_FRAMES frames. */
const TRACKS_MS = 30000;
const TRACKS_FRAMES = 256;
/** Ms between a path track's moves, and the shortest frame its moves may cut. */
const TRACK_STEP_MS = 40;
const FRAME_MIN_MS = 20;

/**
 * anim(name, { tracks: [...] }): assets played together, merged into one anim with a frame per stretch where nothing changes.
 * - A plain looping track loops (the anim loops over their least common multiple); a one-shot plays once and holds.
 * - A timed track (at, until) shows from `at` to its end or `until`, repeating till `until` if it loops.
 * - Each track draws over the earlier ones, at the top-left or with its pivot on x, y (numbers or functions of ms);
 *   follow: a layer moves it with that layer of an earlier track's pose().
 * Derived tracks (as, grow, fade, lag, show, only) draw something made from the picture and bring no poses, hits or marks.
 * lift lights the keys under the track along ramps, strongest at its pivot, none at r. veil remaps the keys beneath (veil.ts).
 */
export function tracks(renderer: Renderer, asset: AssetDef): Built {
  const o = asset.opts;
  const at = renderer.where(asset.loc);
  const fail = (message: string, hint?: string) => new DgpxError("option", message, { loc: at, asset: asset.name, hint });
  if (asset.kind !== "anim") throw fail("tracks are an anim's");
  if (asset.items.length) throw fail("an anim of tracks draws nothing of its own", "make what it draws a track of its own");
  const other = Object.keys(o).filter((k) => !["tracks", "w", "h", "pivot", "fps", "loop", "dir", "figure", "next", "rest", "overscan"].includes(k));
  if (other.length) throw fail(`tracks take w, h, pivot, fps, loop, dir, figure, next, rest and overscan only; got ${other.join(", ")}`, other.includes("hits") || other.includes("marks") ? "put hits and marks on a track's own anim: they come along at their time" : undefined);
  // check dir, loop and fps as any anim's
  if (o.dir !== undefined) checkDir(o.dir, fail);
  if (o.loop !== undefined) checkLoop(o.loop, fail);
  if (o.fps !== undefined) checkFps(o.fps, fail);
  if (!Array.isArray(o.tracks) || !o.tracks.length) throw fail(`tracks is ${Array.isArray(o.tracks) ? "empty" : describeValue(o.tracks)}; it is a list of assets, or of { asset, follow, at, until, x, y }`);
  const read = readTracks(renderer, o, fail);
  const clock = tracksClock(o, fail, read);
  const places = trackPlaces(renderer, fail, read, clock);
  redrawReaders(renderer, asset, read, clock, places);
  const timing = frameTimes(fail, read, clock, places);
  const drawn = drawFrames(renderer, asset, at, fail, read, clock, places, timing);
  const struck = trackHits(read, clock, timing);
  const ended = tracksEnding(renderer, asset, o, fail, read, clock, timing, drawn, struck);
  const cued = trackCues(renderer, asset, o, fail, read, clock, places, timing, drawn);
  return tracksResult(renderer, asset, o, fail, read, clock, drawn, ended, cued);
}

type Fail = (message: string, hint?: string) => DgpxError;
type Read = ReturnType<typeof readTracks>;
type Clock = ReturnType<typeof tracksClock>;
type Places = ReturnType<typeof trackPlaces>;
type Timing = ReturnType<typeof frameTimes>;
type Drawn = ReturnType<typeof drawFrames>;
type Struck = ReturnType<typeof trackHits>;
type Ended = ReturnType<typeof tracksEnding>;
type Cued = ReturnType<typeof trackCues>;

// Each track's options read into its record, one track per as step.
function readTracks(renderer: Renderer, o: AssetDef["opts"], fail: Fail) {
  // each asset's frames in its dir's playing order, and how long that takes
  const plays = new WeakMap<Built, { order: number[]; ms: number }>();
  const playOf = (b: Built) => plays.get(b) ?? plays.set(b, cycle(b)).get(b)!;
  const length = (b: Built) => playOf(b).ms;
  // as in steps: a track per step (stepCopies) from when it first shows. A step past a one-shot's end is dropped, unless every step is
  const stepped = new WeakMap<object, { left: number }>();
  const given = (o.tracks as unknown[]).flatMap((t) => {
    if (!isRecord(t) || !Array.isArray(t.as)) return [t];
    const built = typeof t.asset === "string" && renderer.project.assets.has(t.asset) ? renderer.build(t.asset) : undefined;
    const still = !!built && built.frames.length < 2;
    const timed = t.at !== undefined || t.until !== undefined;
    const repeats = !!built && !still && built.loop && (!timed || t.until !== undefined);
    const whole = (v: unknown) => (Number.isInteger(v) ? (v as number) : 0);
    const first = Math.max(Array.isArray(t.show) ? whole(t.show[0]) : 0, whole(t.at) + (repeats ? 0 : whole(t.lag)));
    const copies = stepCopies(t, fail, first, still)!;
    const group = { left: copies.length };
    for (const c of copies) stepped.set(c, group);
    return copies;
  });
  const parsed = given.map((t: unknown) => {
    const tr = (typeof t === "string" ? { asset: t } : t) as { asset?: unknown; follow?: unknown; at?: unknown; until?: unknown; cut?: unknown; x?: unknown; y?: unknown; as?: unknown; below?: unknown; fade?: unknown; fadeOn?: unknown; grow?: unknown; lag?: unknown; show?: unknown; lift?: unknown; only?: unknown; veil?: unknown; clip?: unknown; avoid?: unknown; pin?: unknown; name?: unknown; throughFreeze?: unknown };
    if (!isRecord(tr) || typeof tr.asset !== "string" || Object.keys(tr).some((k) => !["asset", "follow", "at", "until", "cut", "x", "y", "as", "below", "fade", "fadeOn", "grow", "lag", "show", "lift", "only", "veil", "clip", "avoid", "pin", "name", "throughFreeze"].includes(k)) || (tr.follow !== undefined && typeof tr.follow !== "string")) {
      throw fail(`a track is ${describeValue(t)}; it is an asset's name, or { asset, follow: a layer, at, until, cut, x, y, as, fade, fadeOn, grow, lag, show, lift, only, veil, clip, below, avoid, pin, name, throughFreeze }`);
    }
    // throughFreeze: it plays on through hit freezes while the other tracks hold
    if (tr.throughFreeze !== undefined && tr.throughFreeze !== true) throw fail(`track '${tr.asset}': throughFreeze is ${describeValue(tr.throughFreeze)}; it is true, or left out`);
    // name: another name c.point(point, t, figure) knows this figure by
    if (tr.name !== undefined && (typeof tr.name !== "string" || tr.name === "" || renderer.project.assets.has(tr.name))) {
      throw fail(`track '${tr.asset}': name is ${describeValue(tr.name)}; it is a name of its own, not an asset's, that c.point(point, t, figure) knows this figure by`, typeof tr.name === "string" && renderer.project.assets.has(tr.name) ? "an asset's name already names its figures: give the track another" : undefined);
    }
    // pin: "nearHand", or { point, x, y }: its pivot x, y px off that point of the last earlier figure showing
    const pinGiven = typeof tr.pin === "string" ? { point: tr.pin } : tr.pin;
    if (pinGiven !== undefined && !(isRecord(pinGiven) && typeof pinGiven.point === "string" && pinGiven.point !== "" && Object.keys(pinGiven).every((k) => ["point", "x", "y"].includes(k)) && ["x", "y"].every((k) => pinGiven[k] === undefined || (typeof pinGiven[k] === "number" && Number.isFinite(pinGiven[k] as number))))) {
      throw fail(`track '${tr.asset}': pin is ${describeValue(tr.pin)}; it is a figure's point, "nearHand", or { point, x, y }, x and y px off it`);
    }
    if (pinGiven !== undefined && (tr.x !== undefined || tr.follow !== undefined)) throw fail(`track '${tr.asset}': pin places it, and ${tr.x !== undefined ? "x and y" : "follow"} too`, "give it one of them");
    const pin = pinGiven === undefined ? undefined : { point: pinGiven.point as string, x: (pinGiven.x ?? 0) as number, y: (pinGiven.y ?? 0) as number };
    // avoid: { head: 7 } keeps it that many px off the figures' named points
    if (tr.avoid !== undefined && !(isRecord(tr.avoid) && Object.keys(tr.avoid).length > 0 && Object.values(tr.avoid).every((v) => typeof v === "number" && v > 0 && Number.isFinite(v)))) {
      throw fail(`track '${tr.asset}': avoid is ${describeValue(tr.avoid)}; it is { point: px }, as { head: 7 }, a figure's point and how far off it nothing of this track is drawn`);
    }
    if (!renderer.project.assets.has(tr.asset)) throw fail(`track '${tr.asset}' is not defined`, didYouMean(tr.asset, renderer.project.assets.keys()) && `did you mean '${didYouMean(tr.asset, renderer.project.assets.keys())}'?`);
    if (tr.at !== undefined && (!Number.isInteger(tr.at) || (tr.at as number) < 0)) throw fail(`track '${tr.asset}': at is ${describeValue(tr.at)}; it is whole ms, 0 or more`);
    const start = (tr.at ?? 0) as number;
    if (tr.until !== undefined && (!Number.isInteger(tr.until) || (tr.until as number) <= start)) throw fail(`track '${tr.asset}': until is ${describeValue(tr.until)}; it is whole ms, after it starts (${start})`);
    if ((tr.x === undefined) !== (tr.y === undefined)) throw fail(`track '${tr.asset}': x and y go together`);
    for (const v of [tr.x, tr.y]) {
      if (v !== undefined && typeof v !== "number" && !(isRecord(v) && typeof v.fn === "number")) throw fail(`track '${tr.asset}': x and y are numbers, or functions (t, T) of the ms since it started and of the anim's ms`);
    }
    // cut: true says it is meant to end before the anim; the check leaves it be
    if (tr.cut !== undefined && tr.cut !== true) throw fail(`track '${tr.asset}': cut is ${describeValue(tr.cut)}; it is true, or left out`);
    // below: the canvas row an as track paints from down: a number, (t, T), or (t, T, x) per column
    if (tr.below !== undefined && typeof tr.below !== "number" && !(isRecord(tr.below) && typeof tr.below.fn === "number")) throw fail(`track '${tr.asset}': below is ${describeValue(tr.below)}; it is a row, or a function (t, T) of the ms since it started and of the anim's ms giving one, or (t, T, x) giving the row at each column x of the anim's canvas`);
    if (tr.below !== undefined && tr.as === undefined) throw fail(`track '${tr.asset}': below says from which row an as track paints, and it has no as`, 'as: "w"');
    const built = renderer.build(tr.asset);
    const until = tr.until as number | undefined;
    const still = built.frames.length < 2;
    const timed = tr.at !== undefined || until !== undefined;
    const repeats = timed ? until !== undefined && built.loop && !still : built.loop && !still;
    // one that only stamps such an fx keeps its picture built alone on a repeating track
    if (built.readsFigures && repeats && built.readsFiguresBy !== "stamp") {
      if (built.readsFiguresBy === "avoid") throw fail(`track '${tr.asset}' repeats it, and its particles keep off the figures (avoid): the figure is somewhere else each time round`, "play it once, or give the track avoid instead");
      throw fail(`track '${tr.asset}' repeats it, and it asks c.point: the figure is somewhere else each time round`, "play it once: no until, or loop: false");
    }
    // what the track makes of its picture
    const asKeys = typeof tr.as === "string" ? [...tr.as] : [];
    if (tr.as !== undefined && (!asKeys.length || asKeys.some((k) => renderer.index.get(k) === undefined))) throw fail(`track '${tr.asset}': as is ${describeValue(tr.as)}; it is a palette key, or several from dark to light`, `palette keys: ${renderer.fileKeys.join(" ")}`);
    if (tr.fade !== undefined && !(typeof tr.fade === "number" && tr.fade >= 0 && tr.fade < 1)) throw fail(`track '${tr.asset}': fade is ${describeValue(tr.fade)}; it is the share that goes, from 0 up to but not 1`);
    // fadeOn: a fade's dither on the picture or fixed on the canvas
    if (tr.fadeOn !== undefined && tr.fadeOn !== "picture" && tr.fadeOn !== "canvas") throw fail(`track '${tr.asset}': fadeOn is ${describeValue(tr.fadeOn)}; it is "picture" (the fade's dither on its picture, as by default) or "canvas" (on the canvas, where copies of one picture thin out the same px)`);
    if (tr.grow !== undefined && (!Number.isInteger(tr.grow) || (tr.grow as number) < 1)) throw fail(`track '${tr.asset}': grow is ${describeValue(tr.grow)}; it is whole px, 1 or more`);
    if (tr.grow !== undefined && tr.as === undefined) throw fail(`track '${tr.asset}': grow draws only around the picture, and needs a key`, 'as: "R"');
    if (tr.grow !== undefined && asKeys.length > 1) throw fail(`track '${tr.asset}': grow draws in one key; as is ${describeValue(tr.as)}`, 'as: "R"');
    if (tr.lag !== undefined && (!Number.isInteger(tr.lag) || (tr.lag as number) < FRAME_MIN_MS)) throw fail(`track '${tr.asset}': lag is ${describeValue(tr.lag)}; it is whole ms, ${FRAME_MIN_MS} or more`);
    if (tr.show !== undefined && !(Array.isArray(tr.show) && tr.show.length === 2 && tr.show.every(Number.isInteger) && tr.show[0] >= 0 && tr.show[1] > tr.show[0])) throw fail(`track '${tr.asset}': show is ${describeValue(tr.show)}; it is [from, to] in whole ms, on the anim's clock`);
    if (still && (tr.lag !== undefined || tr.show !== undefined)) throw fail(`track '${tr.asset}' has one frame: ${tr.lag !== undefined ? "lag has nothing to be late with" : "show has no clock to keep"}`, tr.lag !== undefined ? undefined : "at and until time a sprite");
    if (tr.only !== undefined && tr.only !== "behind" && tr.only !== "front") throw fail(`track '${tr.asset}': only is ${describeValue(tr.only)}; it is "behind" or "front"`);
    if (tr.only !== undefined && !built.sides) throw fail(`track '${tr.asset}' has no behind() in it, so only has no side to take`, "behind(...) in its fx says what goes behind the body");
    const lift = tr.lift as { r: number; steps: number; ms?: number; x?: number; y?: number; ramps?: string[] } | undefined;
    if (lift !== undefined) {
      const number = (v: unknown) => typeof v === "number" && Number.isFinite(v);
      const lf = (message: string, hint?: string) => fail(`track '${tr.asset}': lift ${message}`, hint);
      if (!isRecord(lift) || Object.keys(lift).some((k) => !["r", "steps", "ms", "x", "y", "ramps"].includes(k))) throw lf(`is ${describeValue(lift)}; it is { r, steps, ms, x, y, ramps }`);
      if (!(number(lift.r) && lift.r > 0)) throw lf(`r is ${describeValue(lift.r)}; it is px, above 0`);
      if (!Number.isInteger(lift.steps) || lift.steps < 1) throw lf(`steps is ${describeValue(lift.steps)}; it is a whole number, 1 or more`);
      if (lift.ms !== undefined && !(number(lift.ms) && lift.ms > 0)) throw lf(`ms is ${describeValue(lift.ms)}; it is how long it dies away over, above 0`);
      for (const v of [lift.x, lift.y]) if (v !== undefined && !number(v)) throw lf(`x and y are px from its pivot; got ${describeValue(v)}`);
      if (lift.ramps !== undefined && !(Array.isArray(lift.ramps) && lift.ramps.every((k) => typeof k === "string" && [...k].length >= 2))) throw lf(`ramps is ${describeValue(lift.ramps)}; it is a list of strings of keys, dark to light`);
      for (const ramp of lift.ramps ?? []) for (const ch of ramp) if (renderer.index.get(ch) === undefined) throw lf(`ramps: '${ch}' in "${ramp}" is not a palette key`, `palette keys: ${renderer.fileKeys.join(" ")}`);
      if (!lift.ramps && !renderer.rampPos.size) throw lf("moves keys along ramps, and the file has none", 'ramps("kQqrPRL", ...), or ramps: ["cQq", ...] in the lift');
    }
    if (tr.clip !== undefined && !(Array.isArray(tr.clip) && tr.clip.length === 4 && tr.clip.every(Number.isInteger) && tr.clip[2] >= 1 && tr.clip[3] >= 1)) throw fail(`track '${tr.asset}': clip is ${describeValue(tr.clip)}; it is [x, y, w, h] on the anim's canvas, in whole px`);
    const veil = tr.veil === undefined ? undefined : readVeil(tr.veil, (k) => renderer.index.has(k));
    if (typeof veil === "string") throw fail(`track '${tr.asset}': veil ${veil}`, `palette keys: ${renderer.fileKeys.join(" ")}`);
    const lag = (tr.lag ?? 0) as number;
    let showing = tr.show as [number, number] | undefined;
    // a plain one-shot fx track is gone when it ends; a body holds its last frame
    const over = timed || (built.fx && !built.cues && !repeats && !still && showing === undefined);
    let end = over ? (still || repeats ? until : Math.min(until ?? Infinity, start + lag + length(built))) : undefined;
    // a timed track shows only while it plays and ends when last shown
    if (showing && timed) {
      const [from, to] = [Math.max(showing[0], start), Math.min(showing[1], end ?? Infinity)];
      if (from >= to) {
        const group = stepped.get(t as object);
        if (group && --group.left > 0) return null;
        if (group) throw fail(`track '${tr.asset}': none of its as steps shows: it plays from ${start} to ${end}`, "its steps start when it first shows, and each is shown no longer than it plays");
        throw fail(`track '${tr.asset}': show is [${showing.join(", ")}], and it plays from ${start} to ${end}: it would never show`, "show is on the anim's clock, like at and until");
      }
      showing = [from, to];
      end = to;
    }
    const derived = [tr.as, tr.fade, tr.grow, tr.lag, tr.show, tr.only, tr.veil].some((v) => v !== undefined);
    const source = tr.only === undefined ? built.frames : built.sides![tr.only as "behind" | "front"];
    const pictures = new Map<number, Raster>();
    // as with several keys: what each palette key becomes, by its lightness
    const shades = asKeys.length > 1 ? [0, ...renderer.colors().map((c) => renderer.index.get(asKeys[Math.min(asKeys.length - 1, Math.floor(oklab(c)[0] * asKeys.length))])!)] : undefined;
    // each key's place in the lift's own ramps (the first it is in)
    const liftRamps = new Map<number, { ramp: number[]; pos: number }>();
    for (const ramp of lift?.ramps ?? []) {
      const indices = [...ramp].map((ch) => renderer.index.get(ch)!);
      indices.forEach((v, pos) => {
        if (!liftRamps.has(v)) liftRamps.set(v, { ramp: indices, pos });
      });
    }
    return { asset: tr.asset, follow: tr.follow as string | undefined, built, start, end, over, timed, still, repeats, cut: tr.cut === true, below: tr.below as number | { fn: number; columns?: true } | undefined, x: tr.x as number | { fn: number } | undefined, y: tr.y as number | { fn: number } | undefined, as: asKeys.length === 1 ? renderer.index.get(asKeys[0]) : undefined, shades, fade: tr.fade as number | undefined, fadeOnCanvas: tr.fadeOn === "canvas", faded: new Map<string, Raster>(), grow: (tr.grow ?? 0) as number, lag, showing, derived, source, pictures, lift, liftRamps, veil: veil && renderer.veils.get(veil.id)!, veiling: veil, clip: tr.clip as [number, number, number, number] | undefined, avoid: tr.avoid as Record<string, number> | undefined, pin, only: tr.only as "behind" | "front" | undefined, redrawn: false, ground: undefined as { floors: Set<string>; laid: Set<string> } | undefined, name: tr.name as string | undefined, through: tr.throughFreeze === true, until, clock0: start };
  });
  const list = parsed.filter((t): t is NonNullable<(typeof parsed)[number]> => t !== null);
  return { playOf, length, list };
}

// Size and length checks, and the clock with the hits' freezes.
function tracksClock(o: AssetDef["opts"], fail: Fail, read: Read) {
  const { length, list } = read;
  const first = list[0];
  if ((o.w === undefined) !== (o.h === undefined)) throw fail("w and h go together");
  if (o.w !== undefined && (!Number.isInteger(o.w) || !Number.isInteger(o.h) || o.w < 1 || o.h! < 1 || o.w > MAX_SIZE || o.h! > MAX_SIZE)) throw fail(`size ${describeValue(o.w)}x${describeValue(o.h)} is not a whole number of pixels from 1 to ${MAX_SIZE}`);
  const named = list.flatMap((t) => (t.name !== undefined ? [t.name] : []));
  const twice = named.find((n, i) => named.indexOf(n) !== i);
  if (twice !== undefined) throw fail(`two tracks are named '${twice}'`, "a track's name picks one figure: give each its own");
  const [w, h] = [o.w ?? first.built.w, o.h ?? first.built.h];
  for (const t of list) if (t.x === undefined && !t.pin && (t.built.w !== w || t.built.h !== h)) throw fail(`track '${t.asset}' is ${t.built.w}x${t.built.h}; the tracks are one size, ${w}x${h}`, "give it x and y to place it by its pivot");

  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const loopingTracks = list.filter((t) => !t.timed && t.repeats);
  const meet = loopingTracks.length ? loopingTracks.map((t) => length(t.built)).reduce((a, b) => (a / gcd(a, b)) * b) : undefined;
  if (meet !== undefined && meet > TRACKS_MS) throw fail(`the tracks' loops (${loopingTracks.map((t) => length(t.built)).join(", ")} ms) meet again only after ${meet} ms, more than ${TRACKS_MS}`, "make their lengths share more factors");
  const ends = list.flatMap((t) => (t.end !== undefined ? [t.end] : !t.timed && !t.still && !t.repeats ? [Math.min(t.showing?.[1] ?? Infinity, length(t.built) + t.lag)] : []));
  if (meet === undefined && !ends.length) throw fail("no track is an anim of 2 frames or more: nothing moves");
  const last = ends.length ? Math.max(...ends) : 0;
  const sceneTotal = meet === undefined ? last : Math.max(1, Math.ceil(last / meet)) * meet;
  if (sceneTotal > TRACKS_MS) throw fail(`the tracks last ${sceneTotal} ms, more than ${TRACKS_MS}`);

  // throughFreeze: each freeze (from the holding tracks' hits) is baked into the frames, making the anim longer; holding tracks
  // run on a clock that stops through each freeze while throughFreeze tracks play on
  const holds: [number, number][] = [];
  if (list.some((t) => t.through)) {
    const bad = list.find((t) => t.through && !t.derived && t.built.hits?.some((h) => h.freeze > 0));
    if (bad) throw fail(`track '${bad.asset}' plays on through the hits' freezes (throughFreeze), and its asset's hits freeze`, "give the freeze to a track that holds for it");
    const freezes = new Map<number, number>();
    for (const t of list) {
      if (t.derived || t.through) continue;
      const end = Math.min(t.end ?? sceneTotal, sceneTotal);
      const starts: number[] = [];
      if (t.still || !t.repeats) starts.push(t.start);
      else for (let c = t.start; c < end; c += length(t.built)) starts.push(c);
      // a freeze already baked into its frames isn't held again
      for (const h of t.built.hits ?? []) for (const c of starts) if (h.freeze > 0 && !h.baked && c + h.at < end) freezes.set(c + h.at, Math.max(freezes.get(c + h.at) ?? 0, h.freeze));
    }
    holds.push(...[...freezes].sort((a, z) => a[0] - z[0]));
  }
  /** Holding-clock ms to anim ms, adding the freezes before it. */
  const realOf = (s: number) => holds.reduce((v, [at, ms]) => (at < s ? v + ms : v), s);
  /** Anim ms to holding-clock ms, which stops through each freeze. */
  const heldOf = (v: number) => {
    let acc = 0;
    for (const [at, ms] of holds) {
      if (v < at + acc) break;
      if (v < at + acc + ms) return at;
      acc += ms;
    }
    return v - acc;
  };
  const holding = (t: (typeof list)[number]) => holds.length > 0 && !t.through;
  if (holds.length) {
    // every track's times onto the anim's clock
    for (const t of list) {
      if (holding(t)) {
        [t.start, t.end, t.showing] = [realOf(t.start), t.end === undefined ? undefined : realOf(t.end), t.showing?.map(realOf) as [number, number] | undefined];
        continue;
      }
      const start = realOf(t.start);
      let end = t.end === undefined ? undefined : t.still || t.repeats ? (t.until === undefined ? undefined : realOf(t.until)) : Math.min(t.until === undefined ? Infinity : realOf(t.until), start + t.lag + length(t.built));
      let showing = t.showing?.map(realOf) as [number, number] | undefined;
      if (showing && t.timed) {
        showing = [Math.max(showing[0], start), Math.min(showing[1], end ?? Infinity)];
        end = showing[1];
      }
      [t.start, t.end, t.showing] = [start, end, showing];
    }
  }
  // its length on the anim's clock; only holding tracks are delayed by the freezes
  const playedEnds = list.flatMap((t) => (t.end !== undefined ? [t.end] : !t.timed && !t.still && !t.repeats ? [Math.min(t.showing?.[1] ?? Infinity, holding(t) ? realOf(length(t.built) + t.lag) : length(t.built) + t.lag)] : []));
  const total = !holds.length || meet !== undefined || !playedEnds.length ? realOf(sceneTotal) : Math.max(...playedEnds);
  if (total > TRACKS_MS) throw fail(`the tracks last ${total} ms with their freezes, more than ${TRACKS_MS}`);
  /** A track's own ms at anim ms s (holding tracks stop through freezes). */
  const ownAt = (t: (typeof list)[number], s: number) => (holding(t) ? heldOf(s) - t.clock0 : s - t.start) - t.lag;
  /** The anim's ms at a track's own ms u. */
  const animAt = (t: (typeof list)[number], u: number) => (holding(t) ? realOf(t.clock0 + t.lag + u) : t.start + t.lag + u);
  return { first, w, h, loopingTracks, holds, realOf, heldOf, holding, total, ownAt, animAt };
}

// Where each track is drawn and which frame it shows at an anim time.
function trackPlaces(renderer: Renderer, fail: Fail, read: Read, clock: Clock) {
  const { playOf, length, list } = read;
  const { w, holding, heldOf, total, ownAt } = clock;
  // each track's path and below rows by its own ms; functions are read once
  const paths = list.map((t) => {
    // on its own clock (a holding track's stops through freezes)
    const [from, to] = holding(t) ? [t.clock0, heldOf(t.end ?? total)] : [t.start, t.end ?? total];
    const span = Math.max(0, to - from);
    const values = (v: typeof t.x) => (isRecord(v) ? renderer.project.pathValues(v.fn, span, from + t.lag) : undefined);
    // a per-column below, read every TRACK_STEP_MS
    const columns = isRecord(t.below) && t.below.columns ? renderer.project.columnValues(t.below.fn, span, from + t.lag, w, TRACK_STEP_MS) : undefined;
    // a veil's strength, read every ms
    const strengths = t.veiling?.strength ? renderer.project.strengthValues(t.veiling.strength.fn, span, from + t.lag) : undefined;
    return { xs: values(t.x), ys: values(t.y), belows: columns ? undefined : values(t.below), columns, strengths };
  });
  /** A veil's strength at its own ms u, clamped to the values read. */
  const strengthAt = (i: number, u: number) => {
    const st = paths[i].strengths!;
    return st[Math.min(st.length - 1, Math.max(0, u))];
  };
  /** For a veil with changing strength: each step's key and its share. */
  const shares = list.map((t) => (t.veiling?.levels ? new Map(t.veiling.steps.map(([key, st]) => [renderer.index.get(key)!, st])) : undefined));
  /** The level of each step (and of the late half) at own ms u, as a key: a change needs a new frame. */
  const levelsAt = (i: number, u: number) => {
    const v = list[i].veiling!;
    const late = strengthAt(i, u - (v.stagger ?? 0));
    return [...shares[i]!.values()].map((share) => `${levelOf(v.levels!, share * strengthAt(i, u))}/${levelOf(v.levels!, share * late)}`).join();
  };
  // per track, the own ms a frame starting at s reads its path at, when moved to catch a change that got no frame
  const pulled = list.map(() => new Map<number, number>());
  const sampleMs = (i: number, s: number) => pulled[i].get(s) ?? Math.max(0, ownAt(list[i], s));
  /** The row an as track with below paints from at s ms, or a row per column. */
  const belowAt = (i: number, s: number): number | number[] => {
    const t = list[i];
    const { belows: rows, columns } = paths[i];
    const u = columns ? Math.max(0, ownAt(t, s)) : sampleMs(i, s);
    // the sample nearest the frame's start (a tie the earlier), so a change between frames still shows
    if (columns) return columns[Math.min(columns.length - 1, Math.max(0, Math.ceil(u / TRACK_STEP_MS - 0.5)))];
    if (!rows) return Math.round(t.below as number);
    return rows[Math.min(rows.length - 1, u)];
  };
  const flooredPivot = (b: Built) => [Math.floor(b.pivot.x), Math.floor(b.pivot.y)];
  /** A pinned track's place at s, on the last earlier figure showing; none when none does. */
  const pinnedAt = (i: number, s: number): [number, number] | undefined => {
    const t = list[i];
    const pin = t.pin!;
    for (let j = i - 1; j >= 0; j--) {
      const u = list[j];
      const points = u.built.figure && !u.derived && !u.pin ? u.built.points?.[pin.point] : undefined;
      const f = points ? trackFrameAt(u, s) : -1;
      if (f < 0) continue;
      // where the figure is drawn, its follow included; it is drawn, as it shows a frame and isn't pinned
      const [fx, fy] = drawnAt(j, s)!;
      const [px, py] = flooredPivot(t.built);
      return [Math.round(fx + points![f][0] + pin.x) - px, Math.round(fy + points![f][1] + pin.y) - py];
    }
    return undefined;
  };
  const placeOf = (i: number, s: number): [number, number] => {
    const t = list[i];
    if (t.pin) return pinnedAt(i, s) ?? [0, 0];
    if (t.x === undefined) return [0, 0];
    const [px, py] = flooredPivot(t.built);
    const u = sampleMs(i, s);
    const { xs, ys } = paths[i];
    return [(xs ? xs[u] : Math.round(t.x as number)) - px, (ys ? ys[u] : Math.round(t.y as number)) - py];
  };
  const wrap = (s: number, n: number) => ((s % n) + n) % n;
  /** The frame a track shows at s ms, or -1 when it isn't showing. */
  const trackFrameAt = (t: (typeof list)[number], s: number) => {
    if (s < t.start || (t.end !== undefined && s >= t.end)) return -1;
    if (t.showing && (s < t.showing[0] || s >= t.showing[1])) return -1;
    const b = t.built;
    if (t.still) return 0;
    let r = ownAt(t, s);
    if (t.repeats) r = wrap(r, length(b));
    else if (r < 0) return -1;
    return frameIn(playOf(b).order, b.durations, r);
  };
  /** Where track i is drawn at s, its follow included; none when not drawn. */
  const drawnAt = (i: number, s: number): [number, number] | undefined => {
    const t = list[i];
    if (trackFrameAt(t, s) < 0 || (t.pin && !pinnedAt(i, s))) return undefined;
    let [dx, dy] = placeOf(i, s);
    if (t.follow !== undefined) {
      const pose = list
        .slice(0, i)
        .reverse()
        .map((e) => renderer.poses.find((n) => n.asset === e.asset && n.frame === trackFrameAt(e, s) && t.follow! in n.offsets))
        .find((n) => n);
      if (!pose) throw fail(`track '${t.asset}' follows '${t.follow}', but no track before it draws a pose() with that layer at ${s} ms`);
      if (pose.turns[t.follow] !== undefined) throw fail(`track '${t.asset}' follows '${t.follow}', which a pose() turns at ${s} ms: a track moves with its layer but doesn't turn with it`, "draw what turns with the layer in that layer, or move the layer without turning it");
      dx += pose.offsets[t.follow][0];
      dy += pose.offsets[t.follow][1];
    }
    return [dx, dy];
  };
  // the figures' points where they are drawn (drawnAt, not placeOf), veils excluded: for avoid and redrawn fx bursts
  const pointsAt = (s: number) =>
    list.flatMap((t, i) => {
      const f = t.built.figure && t.built.points && !t.veil ? trackFrameAt(t, s) : -1;
      const place = f < 0 ? undefined : drawnAt(i, s);
      if (!place) return [];
      return Object.entries(t.built.points!).map(([name, ps]) => ({ name, x: place[0] + ps[f][0], y: place[1] + ps[f][1] }));
    });
  return { paths, strengthAt, shares, levelsAt, pulled, sampleMs, belowAt, flooredPivot, placeOf, wrap, trackFrameAt, drawnAt, pointsAt };
}

// Each fx that asks c.point drawn again with the figures where they are here.
function redrawReaders(renderer: Renderer, asset: AssetDef, read: Read, clock: Clock, places: Places) {
  const { list } = read;
  const { holding, heldOf, total, animAt } = clock;
  const { placeOf, trackFrameAt, drawnAt, pointsAt } = places;
  // per own ms, each point from the last earlier figure showing it, else the first later one; and where its canvas lies
  list.forEach((t, i) => {
    if (!t.built.readsFigures || t.repeats) return;
    const isFigureTrack = (u: (typeof list)[number]) => u.built.figure && u.built.points && !u.derived && !u.veil;
    const figureTracks = [...list.flatMap((u, j) => (j < i && isFigureTrack(u) ? [{ u, j }] : [])).reverse(), ...list.flatMap((u, j) => (j > i && isFigureTrack(u) ? [{ u, j }] : []))];
    const table: FigureSource["table"] = [];
    let was = "";
    // each own ms once (a holding track's stops through freezes)
    let ownWas = -Infinity;
    for (let s = 0; s < total; s++) {
      const own = holding(t) ? heldOf(s) - t.clock0 : s - t.start;
      if (own === ownWas) continue;
      ownWas = own;
      const points: Record<string, [number, number]> = {};
      for (const { u, j } of figureTracks) {
        const f = trackFrameAt(u, s);
        const place = f < 0 ? undefined : drawnAt(j, s);
        if (!place) continue;
        for (const [name, ps] of Object.entries(u.built.points!)) {
          const p: [number, number] = [place[0] + ps[f][0], place[1] + ps[f][1]];
          points[name] ??= p;
          // also by asset name and track name, for c.point(name, t, figure)
          points[`${u.asset}\u0000${name}`] ??= p;
          if (u.name !== undefined) points[`${u.name}\u0000${name}`] ??= p;
        }
      }
      const key = JSON.stringify(points);
      if (key === was) table[table.length - 1][1]++;
      else table.push([own, own + 1, points]);
      was = key;
    }
    const def = renderer.project.assets.get(t.asset)!;
    const at = (u: number): [number, number] => drawnAt(i, animAt(t, u)) ?? placeOf(i, animAt(t, u));
    // the figures' points for its bursts' avoid, cached per time
    const seen = new Map<number, ReturnType<typeof pointsAt>>();
    const points = (u: number) => seen.get(u) ?? seen.set(u, pointsAt(animAt(t, u))).get(u)!;
    // count this time to the fx, without its inner builds, as in build()
    renderer.inner.push(0);
    const start = cpuNow();
    let drawn: Redrawn;
    try {
      drawn = renderer.redrawWithFigures(def, { table: table.filter(([, , p]) => Object.keys(p).length), at, points });
    } finally {
      const spent = cpuNow() - start;
      renderer.buildMs.set(t.asset, renderer.buildMs.get(t.asset)! + spent - renderer.inner.pop()!);
      renderer.inner[renderer.inner.length - 1] += spent;
    }
    const again = drawn.built;
    if (t.built.figure) again.figure = true;
    // its points as built alone: its own, or those a recolour took from its base
    if (def.opts.points !== undefined) again.points = renderer.pointsOf(def, again);
    else if (t.built.points) again.points = t.built.points;
    [again.readsFigures, again.readsFiguresBy] = [true, t.built.readsFiguresBy];
    const byAnim = renderer.redrawnOn.get(t.asset) ?? new Map<string, Redrawn>();
    renderer.redrawnOn.set(t.asset, byAnim);
    if (!byAnim.has(asset.name)) byAnim.set(asset.name, drawn);
    t.built = again;
    t.source = t.only === undefined ? again.frames : again.sides![t.only];
    t.redrawn = true;
    t.ground = { floors: drawn.floors, laid: drawn.laid };
  });
}

// Frame start times: every time something in a track changes.
function frameTimes(fail: Fail, read: Read, clock: Clock, places: Places) {
  const { playOf, length, list } = read;
  const { holding, heldOf, total, ownAt, animAt } = clock;
  const { paths, levelsAt, pulled, wrap, trackFrameAt } = places;
  // each track's cycle starts, in own ms
  const cycles = list.map((t) => {
    if (t.still || !t.repeats) return [0];
    const out: number[] = [];
    const end = Math.min(t.end ?? total, total);
    for (let u = 0; u < (holding(t) ? heldOf(end) - t.clock0 : end - t.start); u += length(t.built)) out.push(u);
    return out;
  });
  const starts = new Set<number>([0]);
  const lateStarts: number[] = [];
  list.forEach((t, i) => {
    // a lagged loop is already going: include its earlier cycles
    const len = length(t.built);
    const before = t.lag && t.repeats ? Array.from({ length: Math.ceil(t.lag / len) }, (_, k) => -len * (k + 1)) : [];
    for (const c of [...before, ...cycles[i]]) {
      let u = c;
      for (const f of playOf(t.built).order) {
        const d = t.built.durations[f];
        const s = animAt(t, u);
        const on = t.lag && t.repeats && !t.timed ? wrap(s, total) : s;
        const inside = (!t.showing || (on >= t.showing[0] && on < t.showing[1])) && (!t.lag || !t.timed || on >= t.start);
        if (!t.still && inside) {
          if (t.lag) lateStarts.push(on);
          else starts.add(on);
        }
        u += d;
      }
    }
    if (t.timed) starts.add(t.start);
    if (t.end !== undefined) starts.add(t.end);
    if (t.showing) t.showing.forEach((s) => starts.add(s));
  });
  // a lagged track adds no frame shorter than FRAME_MIN_MS
  for (const s of lateStarts.sort((a, b) => a - b)) if (![...starts, total].some((c) => Math.abs(c - s) < FRAME_MIN_MS)) starts.add(s);
  // a path track moves every TRACK_STEP_MS at most and adds no frame shorter than FRAME_MIN_MS (a GIF can't play tiny frames)
  // path changes that got no frame of their own
  const unmet: [number, number][] = [];
  paths.forEach(({ xs, ys, belows, columns, strengths }, i) => {
    const span = Math.max(xs?.length ?? 0, ys?.length ?? 0, belows?.length ?? 0, (columns?.length ?? 0) * TRACK_STEP_MS, strengths?.length ?? 0);
    const rowsAt = (u: number) => columns![Math.min(columns!.length - 1, Math.floor(u / TRACK_STEP_MS))].join();
    let was = 0;
    for (let u = TRACK_STEP_MS; u < span; u += TRACK_STEP_MS) {
      if ((!xs || xs[u] === xs[was]) && (!ys || ys[u] === ys[was]) && (!belows || belows[u] === belows[was]) && (!columns || rowsAt(u) === rowsAt(was)) && (!strengths || levelsAt(i, u) === levelsAt(i, was))) continue;
      was = u;
      const s = animAt(list[i], u);
      const hidden = list[i].showing && (s < list[i].showing![0] || s >= list[i].showing![1]);
      if (hidden) continue;
      // nor within FRAME_MIN_MS of the anim's end
      if (![...starts, total].some((c) => Math.abs(c - s) < FRAME_MIN_MS)) starts.add(s);
      else unmet.push([i, s]);
    }
  });
  const times = [...starts].filter((s) => s < total).sort((a, b) => a - b);
  // a path change with no frame at or just after it is read by the frame starting less than FRAME_MIN_MS before it.
  // Not for lagged tracks (picture and place stay together), redrawn fx, or the figures they read (already drawn with them).
  const reading = list.some((t) => t.redrawn);
  for (const [i, s] of unmet) {
    const t = list[i];
    if (t.lag || t.redrawn || (reading && t.built.figure && t.built.points)) continue;
    if (times.some((c) => c >= s && c - s < FRAME_MIN_MS && trackFrameAt(t, c) >= 0)) continue;
    const before = times.filter((c) => c < s).pop();
    if (before !== undefined && s - before < FRAME_MIN_MS && trackFrameAt(t, before) >= 0) pulled[i].set(before, ownAt(t, s));
  }
  if (times.length > TRACKS_FRAMES) throw fail(`the tracks change ${times.length} times in a loop, more than ${TRACKS_FRAMES} frames`);
  return { cycles, times };
}

// The frames: each track drawn in turn at each frame start.
function drawFrames(renderer: Renderer, asset: AssetDef, at: string, fail: Fail, read: Read, clock: Clock, places: Places, timing: Timing) {
  const { list } = read;
  const { w, h, holding, heldOf, total } = clock;
  const { strengthAt, shares, sampleMs, belowAt, trackFrameAt, drawnAt, pointsAt } = places;
  const { times } = timing;
  /** The track's picture for a frame, cached; with fadeOn "canvas", unfaded (placedPicture fades it). */
  const pictureOf = (t: (typeof list)[number], f: number) => {
    if (!t.derived) return t.built.frames[f];
    let made = t.pictures.get(f);
    if (!made) {
      made = draw.madeFrom(t.source[f], { key: t.as, shades: t.shades, grow: t.grow, fade: t.fadeOnCanvas ? undefined : t.fade });
      t.pictures.set(f, made);
    }
    return made;
  };
  /** The track's picture drawn at (dx, dy); with fadeOn "canvas", dithered on the canvas grid. */
  const placedPicture = (t: (typeof list)[number], f: number, dx: number, dy: number) => {
    if (!t.fadeOnCanvas || !t.fade) return pictureOf(t, f);
    const key = `${f}|${dx & 3}|${dy & 3}`;
    let faded = t.faded.get(key);
    if (!faded) {
      faded = draw.fadeOnCanvas(pictureOf(t, f), t.fade, dx, dy);
      t.faded.set(key, faded);
    }
    return faded;
  };
  const frames: Raster[] = [];
  const durations: number[] = [];
  // where each track was drawn, for its cue; what each lift or veil changed per frame
  const played: [number, number, number][][] = list.map(() => []);
  const lit: { k: number; changed: Raster; by: "lift" | "veil" }[][] = list.map(() => []);
  // what each track drew in the last frame, as cut, for fx-left
  const drewLast: ({ picture: Raster; dx: number; dy: number } | undefined)[] = list.map(() => undefined);
  // a veil's picture as cut, in frames where a step of it is on the canvas, for its background layer
  const veiledAt: { k: number; picture: Raster; dx: number; dy: number }[][] = list.map(() => []);
  // what each track drew on each frame, as cut, for track-rate
  const shown: ({ picture: Raster; dx: number; dy: number } | undefined)[][] = list.map(() => []);
  /** Calls `each` for every px of `keys` on the canvas; returning false stops it. */
  const stepsOf = (e: { picture: Raster; dx: number; dy: number }, keys: { has(v: number): boolean }, each: (at: number, v: number) => void | boolean) => {
    for (let y = 0; y < e.picture.h; y++) {
      for (let x = 0; x < e.picture.w; x++) {
        const v = e.picture.data[y * e.picture.w + x];
        const [cx, cy] = [e.dx + x, e.dy + y];
        if (v !== 0 && keys.has(v) && cx >= 0 && cy >= 0 && cx < w && cy < h && each(cy * w + cx, v) === false) return;
      }
    }
  };
  /** Whether a veiled picture has a px of `keys` on the canvas. */
  const hasSteps = (e: { picture: Raster; dx: number; dy: number }, keys: { has(v: number): boolean }) => {
    let any = false;
    stepsOf(e, keys, () => {
      any = true;
      return false;
    });
    return any;
  };
  const avoiding = list.some((t) => t.avoid);
  /** The picture cleared within each avoided point's reach (a copy, when anything changed). */
  const avoided = (picture: Raster, dx: number, dy: number, avoid: Record<string, number>, points: { name: string; x: number; y: number }[]) => {
    let out: Raster | undefined;
    eachKeptOff(picture.w, picture.h, dx, dy, avoid, points, (x, y) => {
      if ((out ?? picture).get(x, y) === 0) return;
      out ??= picture.clone();
      out.set(x, y, 0);
    });
    return out ?? picture;
  };
  /** A changing-strength veil's picture at s: each step px takes the level for share x strength (odd squares `stagger` ms late). */
  const leveled = (i: number, picture: Raster, dx: number, dy: number, s: number) => {
    const v = list[i].veiling!;
    const u = sampleMs(i, s);
    const [now, late] = [strengthAt(i, u), strengthAt(i, u - (v.stagger ?? 0))];
    const out = new Raster(picture.w, picture.h);
    const taken = new Map<number, number | undefined>();
    for (let y = 0; y < picture.h; y++) {
      for (let x = 0; x < picture.w; x++) {
        const at = y * picture.w + x;
        const key = picture.data[at];
        const share = shares[i]!.get(key);
        if (share === undefined) {
          out.data[at] = key;
          continue;
        }
        const odd = v.stagger !== undefined && ((dx + x + dy + y) & 1) === 1;
        const asked = key * 2 + (odd ? 1 : 0);
        if (!taken.has(asked)) taken.set(asked, levelOf(v.levels!, share * (odd ? late : now)));
        out.data[at] = taken.get(asked) ?? 0;
      }
    }
    return out;
  };
  times.forEach((s, k) => {
    const r = new Raster(w, h);
    const points = avoiding ? pointsAt(s) : [];
    // dgpx_steps: each track that draws the watched pixel
    const traced = renderer.trace && renderer.trace.asset === asset.name && renderer.trace.frame === k ? renderer.trace : undefined;
    if (traced) traced.events.push({ kind: "start", from: "blank", value: 0 });
    list.forEach((t, i) => {
      const f = trackFrameAt(t, s);
      const place = drawnAt(i, s);
      if (!place) return;
      let [dx, dy] = place;
      played[i].push([s, dx, dy]);
      if (t.lift) {
        const began = played[i][0][0];
        // on its own clock (a holding track's stops through freezes)
        const clock = (v: number) => (holding(t) ? heldOf(v) : v);
        const fading = 1 - (clock(s) - clock(began)) / (t.lift.ms ?? clock(Math.min(t.end ?? total, t.showing?.[1] ?? total, total)) - clock(began));
        const [fx, fy] = [dx + Math.floor(t.built.pivot.x) + (t.lift.x ?? 0), dy + Math.floor(t.built.pivot.y) + (t.lift.y ?? 0)];
        const changed = draw.lifted(r, t.lift.ramps ? t.liftRamps : renderer.rampPos, fx, fy, t.lift.r, t.lift.steps * Math.max(0, fading));
        if (changed) lit[i].push({ k, changed, by: "lift" });
      }
      const before = r.clipped;
      // grow adds its px on every side
      dx -= t.grow;
      dy -= t.grow;
      const clipped = t.clip ? draw.cutTo(placedPicture(t, f, dx, dy), dx, dy, t.clip) : placedPicture(t, f, dx, dy);
      const from = t.below === undefined ? undefined : belowAt(i, s);
      const below = from === undefined ? clipped : typeof from === "number" ? draw.cutTo(clipped, dx, dy, [dx, from, clipped.w, Math.max(0, dy + clipped.h - from)]) : draw.cutBelow(clipped, dx, dy, from);
      const unleveled = t.avoid ? avoided(below, dx, dy, t.avoid, points) : below;
      const picture = shares[i] ? leveled(i, unleveled, dx, dy, s) : unleveled;
      shown[i][k] = { picture, dx, dy };
      if (k === times.length - 1 && !t.veil) drewLast[i] = { picture, dx, dy };
      if (t.veil && hasSteps({ picture, dx, dy }, t.veil)) veiledAt[i].push({ k, picture, dx, dy });
      if (t.veil) {
        const changed = veiled(r, picture, dx, dy, t.veil, () => {
          // out of veil keys: name the veils that made the most
          if (renderer.veilMade.length >= VEIL_KEYS) {
            const most = [...renderer.veilCounts.values()].filter((v) => v.made + v.wanted > 0).sort((a, z) => z.made + z.wanted - (a.made + a.wanted)).slice(0, 3);
            throw fail(
              `track '${t.asset}': its veil lies on a key it has no place for at ${s} ms: the file's veils made all the ${VEIL_KEYS} keys they can and wanted more; the most: ${most.map((v) => `anim '${v.anim}' track '${v.track}' ${v.made}${v.wanted ? ` (+${v.wanted} it had no room for)` : ""}`).join(", ")}`,
              "veils that show at the same time lie on what the others made, and the keys multiply: give one asset all of a light, show the veils at different times (at, until), or give them fewer steps",
            );
          }
          throw fail(`track '${t.asset}': its veil lies on a key it has no place for at ${s} ms: a key its anim's veils didn't foresee beneath it, as one a veil of another anim made`, "play veils that overlap as tracks of one anim");
        });
        if (changed) lit[i].push({ k, changed, by: "veil" });
      } else r.blit(picture, dx, dy);
      // note px a placed track drew off the canvas, for the check
      const lost = t.x !== undefined || t.pin ? r.clipped - before : 0;
      if (lost > 0) {
        const entry = renderer.clips.find((c) => c.asset === asset.name && c.loc === at);
        if (entry) {
          entry.pixels += lost;
          if (!entry.frames.includes(k)) entry.frames.push(k);
        } else renderer.clips.push({ asset: asset.name, loc: at, pixels: lost, frames: [k], track: true });
      }
      if (traced) {
        const [x, y] = [traced.after[0] - dx, traced.after[1] - dy];
        const value = t.veil && picture.get(x, y) ? r.get(traced.after[0], traced.after[1]) : picture.get(x, y);
        const what = `track '${t.asset}' frame ${f}${t.follow !== undefined ? `, following '${t.follow}' by ${dx},${dy}` : ""}${t.derived ? ", made from its picture" : ""}${t.redrawn ? ", drawn again with its figure (c.point)" : ""}`;
        // no stamp for derived or redrawn tracks: their frames aren't the asset's own
        if (value) traced.events.push({ kind: "write", stage: "items", loc: at, what, value, ...(t.derived || t.redrawn ? {} : { stamp: { name: t.asset, frame: f, x, y } }) });
      }
      if (t.derived) return;
      for (const n of renderer.poses.filter((n) => n.asset === t.asset && n.frame === f)) {
        renderer.poses.push({ ...n, asset: asset.name, frame: k, at: [n.at[0] + dx, n.at[1] + dy], moved: [], revealed: [], holes: [], detached: [], bends: [], rods: [], joints: n.joints.map((j) => ({ ...j, at: [j.at[0] + dx, j.at[1] + dy] as [number, number] })), clumps: [] });
      }
    });
    frames.push(r);
    durations.push((times[k + 1] ?? total) - s);
  });
  return { placedPicture, frames, durations, played, lit, drewLast, veiledAt, shown, stepsOf, hasSteps };
}

// The tracks' hits and marks on the frames.
function trackHits(read: Read, clock: Clock, timing: Timing) {
  const { list } = read;
  const { holds, total, animAt } = clock;
  const { cycles, times } = timing;
  // hits and marks on the frames starting with them; on one frame, the stronger of each
  const hits = new Map<number, Hit>();
  const marks: NonNullable<Built["marks"]> = {};
  list.forEach((t, i) => {
    if (t.derived) return;
    const end = Math.min(t.end ?? total, total);
    for (const h of t.built.hits ?? []) {
      for (const c of cycles[i]) {
        const s = animAt(t, c + h.at);
        const k = s < end ? times.indexOf(s) : -1;
        if (k < 0) continue;
        const had = hits.get(k);
        const shake = had?.shake && (!h.shake || had.shake.amp >= h.shake.amp) ? had.shake : h.shake;
        const freeze = Math.max(had?.freeze ?? 0, h.freeze);
        // baked when a track plays through freezes, or when the longer hit was already baked
        const inFrames = holds.length > 0 || (h.freeze >= (had?.freeze ?? 0) ? h.baked : had?.baked);
        hits.set(k, { frame: k, at: times[k], freeze, ...(shake ? { shake } : {}), ...(inFrames && freeze > 0 ? { baked: true as const } : {}) });
      }
    }
    for (const [name, m] of Object.entries(t.built.marks ?? {})) {
      const s = animAt(t, m.at);
      const k = s < end ? times.indexOf(s) : -1;
      if (k >= 0 && !(name in marks)) marks[name] = { frame: k, at: times[k] };
    }
  });
  return { hits, marks };
}

// How the tracks end, for the check, and identical frames joined.
function tracksEnding(renderer: Renderer, asset: AssetDef, o: AssetDef["opts"], fail: Fail, read: Read, clock: Clock, timing: Timing, drawn: Drawn, struck: Struck) {
  const { list } = read;
  const { w, h, loopingTracks, total } = clock;
  const { times } = timing;
  const { frames, durations, lit, drewLast, veiledAt, shown, stepsOf } = drawn;
  const { hits, marks } = struck;
  // left: effect tracks still drawing in a one-shot's held last frame; lostHits: hits only derived copies play;
  // cut: tracks gone before a one-shot ends with nothing starting then
  const oneShot = !(o.loop ?? loopingTracks.length > 0) && (o.dir ?? "forward") === "forward";
  // next: the anim it goes on into when it ends
  if (o.next !== undefined) {
    const loops = (o.loop ?? loopingTracks.length > 0) ? `this anim loops${o.loop ? "" : " (a track in it repeats)"} and has no end to go on from` : undefined;
    checkNext(o.next, (name) => renderer.project.assets.has(name), loops, fail);
  }
  // an anim with next isn't held, so its last frame needn't be empty
  const held = oneShot && o.next === undefined;
  const lastK = times.length - 1;
  const left = held
    ? list.flatMap((t, i) => {
        if (!t.over || !t.built.fx || t.built.figure || t.repeats || t.still || t.built.next || t.built.cues) return [];
        // count each canvas px once
        const seen = new Uint8Array(w * h);
        for (const l of lit[i]) if (l.k === lastK) l.changed.data.forEach((v, n) => v !== 0 && (seen[n] = 1));
        // and where a veil still lies, even over nothing (its background layer)
        for (const e of veiledAt[i]) if (e.k === lastK) stepsOf(e, t.veil!, (at) => void (seen[at] = 1));
        const drew = drewLast[i];
        for (let y = 0; drew && y < drew.picture.h; y++) {
          for (let x = 0; x < drew.picture.w; x++) {
            const [cx, cy] = [drew.dx + x, drew.dy + y];
            if (drew.picture.data[y * drew.picture.w + x] !== 0 && cx >= 0 && cy >= 0 && cx < w && cy < h) seen[cy * w + cx] = 1;
          }
        }
        const px = seen.reduce((n, v) => n + v, 0);
        return px > 0 ? [{ asset: t.asset, px, at: times[lastK] }] : [];
      })
    : [];
  const lostHits = [...new Set(list.filter((t) => t.derived && t.built.hits?.length && !list.some((u) => !u.derived && u.asset === t.asset)).map((t) => t.asset))];
  const hasFigures = list.some((t) => t.built.figure && !t.derived);
  const cut = oneShot
    ? list.flatMap((t) => {
        const body = hasFigures ? t.built.figure : !(t.built.fx && !t.built.next);
        if (t.derived || t.still || t.cut || !body || t.end === undefined || t.end >= total) return [];
        return list.some((u) => u !== t && !u.derived && u.start === t.end) ? [] : [{ asset: t.asset, at: t.end, total }];
      })
    : [];
  const ending = left.length || lostHits.length || cut.length ? { ending: { left, lostHits, cut } } : {};
  const unevenly = unevenTracks(list.map((t) => t.asset), shown, frames, times, total, list.map((t) => t.repeats));
  const uneven = unevenly.length ? { uneven: unevenly } : {};
  const hitsAndMarks = { ...(hits.size ? { hits: [...hits.values()].sort((a, b) => a.frame - b.frame) } : {}), ...(Object.keys(marks).length ? { marks } : {}) };
  if (o.dir !== undefined && o.dir !== "forward" && (hitsAndMarks.hits || hitsAndMarks.marks)) throw fail(`hits and marks read the frames forward; dir is "${o.dir}"`);
  // join a stretch that looks the same as the one before it
  const join = joinSame([frames], durations, hitsAndMarks);
  if (join) {
    for (const n of renderer.poses) if (n.asset === asset.name) n.frame = join.of[n.frame];
    for (const c of renderer.clips) if (c.asset === asset.name) c.frames = [...new Set(c.frames.map((k) => join.of[k]))];
  }
  const shownFrames = join ? join.kept.map((k) => frames[k]) : frames;
  return { ending, uneven, hitsAndMarks, join, shownFrames };
}

// The pivot and the cues: each track as drawn, for a tracksOnly sheet.
function trackCues(renderer: Renderer, asset: AssetDef, o: AssetDef["opts"], fail: Fail, read: Read, clock: Clock, places: Places, timing: Timing, drawn: Drawn) {
  const { length, list } = read;
  const { first, w, h, holds, realOf, holding, total, ownAt } = clock;
  const { belowAt, flooredPivot, placeOf, wrap } = places;
  const { times } = timing;
  const { placedPicture, played, lit, veiledAt, stepsOf, hasSteps } = drawn;
  // a first track placed on the canvas brings its pivot with it
  const placedPivot = (): [number, number] => {
    const [x, y] = placeOf(0, first.start);
    const [px, py] = flooredPivot(first.built);
    return [x + px, y + py];
  };
  const pivotSpec = o.pivot ?? (first.x !== undefined ? placedPivot() : passedPivot(first.built));
  const p = pivotOn(pivotSpec, w, h, fail);
  // the body: the first figure, else the first track that is neither an fx nor derived
  const bodyAt = list.some((t) => t.built.figure && !t.derived && !t.still)
    ? list.findIndex((t) => t.built.figure && !t.derived && !t.still)
    : list.findIndex((t) => !t.derived && !t.built.fx && !t.still);
  const tracked = list.flatMap((t, i) => {
    if (!played[i].length) return [];
    // each unbroken run of drawn frames is its own cue, its clock running on through gaps
    const ks = played[i].map(([s]) => times.indexOf(s));
    const starts = ks.flatMap((k, n) => (n === 0 || ks[n - 1] !== k - 1 ? [n] : []));
    const cueOf = (first: number, end: number): Cue => {
      const run = played[i].slice(first, end);
      const at = run[0][0];
      const place = run.map(([s, dx, dy]): [number, number, number] => [s, dx + t.built.pivot.x - p.x, dy + t.built.pivot.y - p.y]);
      const moves = place.filter((q, n) => n === 0 || q[1] !== place[n - 1][1] || q[2] !== place[n - 1][2]);
      const clock = ownAt(t, at);
      const after = times[ks[end - 1] + 1] ?? total;
      const until = end < played[i].length ? after : Math.min(t.end ?? total, t.showing?.[1] ?? total, total, t.pin ? after : total);
      // the freezes it holds through while it shows
      const stays = holding(t)
        ? holds.flatMap(([s, ms]): [number, number][] => {
            const [from, to] = [Math.max(realOf(s), at), Math.min(realOf(s) + ms, until)];
            return to > from ? [[from, to - from]] : [];
          })
        : [];
      // below rows from the anim's pivot at each change; the baked picture stays uncut
      const belowRows =
        t.below === undefined
          ? []
          : run
              .map(([s]): [number, number] | [number, number[], number] => {
                const rows = belowAt(i, s);
                return typeof rows === "number" ? [s, rows - p.y] : [s, rows.map((r) => r - p.y), 0 - p.x];
              })
              .filter((q, n, all) => n === 0 || JSON.stringify(q[1]) !== JSON.stringify(all[n - 1][1]));
      return {
        // derived and redrawn tracks get a name of their own
        asset: t.derived || t.redrawn ? `${asset.name}#${i}` : t.asset,
        at,
        // a pinned track ends when its figure goes
        until,
        from: t.still ? 0 : t.repeats ? wrap(clock, length(t.built)) : clock,
        repeat: t.repeats,
        order: bodyAt < 0 ? i : i - bodyAt,
        x: place[0][1],
        y: place[0][2],
        ...(moves.length > 1 ? { path: moves } : {}),
        ...(stays.length ? { holds: stays } : {}),
        ...(bodyAt >= 0 && i !== bodyAt ? { with: list[bodyAt].asset } : {}),
        ...(t.derived ? { made: true as const } : {}),
        ...(t.clip ? { clip: [t.clip[0] - p.x, t.clip[1] - p.y, t.clip[2], t.clip[3]] as [number, number, number, number] } : {}),
        ...(belowRows.length ? { below: belowRows } : {}),
      };
    };
    const runs = starts.map((first, r) => cueOf(first, starts[r + 1] ?? played[i].length));
    const cue = runs[0];
    const picture = (): Built => {
      if (!t.derived) return t.redrawn ? { ...t.built, name: cue.asset } : t.built;
      // with fadeOn "canvas", faded where first drawn; the dither moves with it in the sheet
      const baked = t.built.frames.map((_, f) => placedPicture(t, f, played[i][0][1] - t.grow, played[i][0][2] - t.grow));
      const pivot = { x: t.built.pivot.x + t.grow, y: t.built.pivot.y + t.grow };
      // a baked figure keeps its points, shifted by grow, for a sheet's avoid
      const points = t.built.figure && t.built.points ? { figure: true as const, points: Object.fromEntries(Object.entries(t.built.points).map(([n, ps]) => [n, ps.map(([x, y]) => [x + t.grow, y + t.grow] as [number, number])])) } : {};
      return { name: cue.asset, kind: t.built.kind, w: baked[0].w, h: baked[0].h, frames: baked, bodies: baked, durations: t.built.durations, fps: t.built.fps, pivot, pivotSpec: [pivot.x, pivot.y], loop: t.built.loop, dir: t.built.dir, ...points };
    };
    // what a lift or veil changed, baked as frames of its own (lift first); each run of changed frames is its own cue
    const light = (): { cue: Cue; picture: () => Built }[] =>
      (["lift", "veil"] as const).flatMap((by) => {
        const shown = lit[i].filter((l) => l.by === by);
        return bakedOf(`${asset.name}#${i}.${by}`, shown.map(({ k }) => k), () => shown.map(({ changed }) => changed));
      });
    // a veil's background layer: its steps in their own colours, a cue before every other
    const layer = (): { cue: Cue; picture: () => Built }[] => {
      const v = t.veiling;
      if (!v || !veiledAt[i].length) return [];
      // steps with a colour; a light's shine is a separate layer drawn after it
      const recolour = (colorOf: (strength: number, color: Veil["color"]) => Color | undefined, name: string, kind: NonNullable<Cue["layer"]>) => {
        const colors: Color[] = [];
        const own = new Map<number, number>();
        // a changing-strength veil uses its ladder's levels
        for (const [step, strength, color] of v.levels ?? v.steps.map(([key, st, c]) => [renderer.index.get(key)!, st, c] as const)) {
          const c = colorOf(strength, color);
          if (c !== undefined) own.set(step, colors.push(c));
        }
        const shown = colors.length ? veiledAt[i].filter((e) => hasSteps(e, own)) : [];
        const canvases = () =>
          shown.map((e) => {
            const steps = new Raster(w, h);
            stepsOf(e, own, (at, x) => void (steps.data[at] = own.get(x)!));
            return steps;
          });
        return bakedOf(`${asset.name}#${i}.${name}`, shown.map(({ k }) => k), canvases, colors, kind);
      };
      return [...recolour((st, c) => layerColor(v, st, c), "layer", v.kind), ...recolour((st, c) => shineColor(v, st, c), "shine", "add")];
    };
    /** Frames baked lazily from what changed in anim frames ks, cropped to the change, a cue per run. */
    const bakedOf = (name: string, ks: number[], canvases: () => Raster[], colors?: Color[], kind?: Cue["layer"]): { cue: Cue; picture: () => Built }[] => {
      if (!ks.length) return [];
      const stretch = ks.map((k) => (times[k + 1] ?? total) - times[k]);
      const bake = (): Built => {
        const shown = canvases().map((changed) => ({ changed }));
        const box = shown.reduce(
          (b, { changed }) => {
            for (let y = 0; y < changed.h; y++) {
              for (let x = 0; x < changed.w; x++) {
                if (changed.get(x, y) !== 0) [b[0], b[1], b[2], b[3]] = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
              }
            }
            return b;
          },
          [w, h, -1, -1],
        );
        const [bw, bh] = [box[2] - box[0] + 1, box[3] - box[1] + 1];
        const baked = shown.map(({ changed }) => {
          const cell = new Raster(bw, bh);
          for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) cell.set(x, y, changed.get(box[0] + x, box[1] + y));
          return cell;
        });
        const pivot = { x: p.x - box[0], y: p.y - box[1] };
        return { name, kind: "anim", w: bw, h: bh, frames: baked, bodies: baked, durations: stretch, fps: t.built.fps, pivot, pivotSpec: [pivot.x, pivot.y], loop: false, dir: "forward", ...(colors ? { colors } : {}) };
      };
      let made: Built | undefined;
      const picture = (): Built => (made ??= bake());
      const sum = (from: number, to: number) => stretch.slice(from, to).reduce((a, d) => a + d, 0);
      const starts = ks.flatMap((k, n) => (n === 0 || ks[n - 1] !== k - 1 ? [n] : []));
      return starts.map((first, r) => {
        const at = times[ks[first]];
        return { cue: { asset: name, at, until: at + sum(first, starts[r + 1] ?? ks.length), from: sum(0, first), repeat: false, order: cue.order, x: 0, y: 0, ...(cue.with ? { with: cue.with } : {}), made: true, ...(kind ? { layer: kind } : {}) }, picture };
      });
    };
    // avoid goes on the track's own cues, not on its lift or veil cues
    return t.veil ? [...layer(), ...light()] : [...light(), ...runs.map((c) => ({ cue: t.avoid ? { ...c, avoid: t.avoid } : c, picture }))];
  });
  // veil layers first, with order below every other cue's
  const layers = tracked.filter((c) => c.cue.layer);
  const rest = tracked.filter((c) => !c.cue.layer);
  const lowest = Math.min(0, ...rest.map((c) => c.cue.order));
  const cues = [...layers.map((c, n) => ({ ...c, cue: { ...c.cue, order: lowest - layers.length + n } })), ...rest];
  return { pivotSpec, p, cues };
}

// The floors, the landing, and the built anim.
function tracksResult(renderer: Renderer, asset: AssetDef, o: AssetDef["opts"], fail: Fail, read: Read, clock: Clock, drawn: Drawn, ended: Ended, cued: Cued): Built {
  const { list } = read;
  const { first, w, h, loopingTracks } = clock;
  const { durations, played } = drawn;
  const { ending, uneven, hitsAndMarks, join, shownFrames } = ended;
  const { pivotSpec, p, cues } = cued;
  // floors count only for tracks that don't move vertically
  const rowsOf = (i: number) => played[i].map(([, , dy]) => dy);
  const floors = list.flatMap((t, i) => {
    // a veil's particle floors don't count; its onFloor rows do
    const own = [...(t.veil ? [] : (t.ground?.floors ?? renderer.floors.get(t.asset) ?? [])).values()].map((rows) => ({ rows, laid: false }));
    for (const rows of t.ground?.laid ?? renderer.laid.get(t.asset) ?? []) own.push({ rows, laid: true });
    const ys = new Set(rowsOf(i));
    return own.length && ys.size === 1
      ? own.map(({ rows, laid }) => {
          const [row, to] = rows.split(",").map((n) => Number(n) + rowsOf(i)[0]);
          return { asset: t.asset, row, ...(to === undefined ? {} : { to }), ...(laid ? { laid: true as const } : {}) };
        })
      : [];
  });
  // its tracks' floors are its own too, for when it is a track or stamp itself
  for (const f of floors) addFloor(f.laid ? renderer.laid : renderer.floors, asset.name, f.to === undefined ? `${f.row}` : `${f.row},${f.to}`);
  // feet: the figures', else the non-fx tracks'
  const standing = list.some((t) => t.built.figure && !t.derived);
  // what says onFloor is not feet
  const feet = floors.length ? list.flatMap((t, i) => ((standing ? !t.built.figure : t.built.fx) || t.derived || t.still || !played[i].length || (!standing && renderer.saysOnFloor.has(t.asset)) ? [] : [lowestRow(t.built.frames) + Math.max(...rowsOf(i))])) : [];
  const landing = feet.length ? { landing: { feet: Math.max(...feet), floors: [...new Map(floors.map((f) => [`${f.asset}@${f.row}@${f.to ?? ""}`, f])).values()] } } : {};
  const looping = o.loop ?? loopingTracks.length > 0;
  const restWrong = o.rest === undefined ? undefined : wrongRest(o.rest, looping);
  if (restWrong) throw fail(...restWrong);
  const overscanWrong = o.overscan === undefined ? undefined : wrongOverscan(o.overscan, w, h);
  if (overscanWrong) throw fail(...overscanWrong);
  return { name: asset.name, kind: "anim", cues, ...landing, ...ending, ...uneven, ...(o.next !== undefined ? { next: o.next as string } : {}), ...(o.rest !== undefined ? { rest: o.rest as number } : {}), ...(o.overscan ? { overscan: o.overscan as number } : {}), w, h, frames: shownFrames, bodies: shownFrames, durations: join?.durations ?? durations, fps: o.fps ?? first.built.fps, pivot: p, pivotSpec, loop: looping, dir: o.dir ?? "forward", ...(list.some((t) => t.built.fx || t.derived || t.lift) ? { fx: true as const } : {}), ...(join ? { ...timedOn(hitsAndMarks, join.of), keptOf: join.of } : hitsAndMarks) };
}
