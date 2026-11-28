// A drawing op of an asset's items, checked and drawn. stamp(), pose(), cleanup and particles live in place.ts, pose-op.ts,
// op-cleanup.ts and op-particles.ts.
import { DgpxError, didYouMean } from "../core/errors.ts";
import type { OpItem } from "../core/model.ts";
import { oklab } from "../core/oklab.ts";
import type { Renderer } from "./build.ts";
import { describeValue, isPair, isRecord, keyIndex } from "./build-util.ts";
import type { Ctx } from "./built.ts";
import * as draw from "./draw.ts";
import { noteFloor } from "./floors.ts";
import { GLYPH_W, glyph } from "./font.ts";
import { cleanup } from "./op-cleanup.ts";
import { particleOp } from "./op-particles.ts";
import { pictureNow, pictureOf, stamp } from "./place.ts";
import { pose } from "./pose-op.ts";
import type * as particles from "./particles.ts";
import type { Raster } from "./raster.ts";
import * as tidy from "./tidy.ts";

export function op(renderer: Renderer, r: Raster, op: OpItem, c: Ctx): void {
  const a = op.args;
  const fail = (message: string, hint?: string, tip?: string) => new DgpxError("op", `${op.name}(): ${message}`, { loc: renderer.where(op.loc), asset: c.asset, hint, tip });
  const num = (i: number, name: string) => {
    const v = a[i];
    if (typeof v !== "number" || !Number.isFinite(v)) throw fail(`${name} (argument ${i + 1}) is ${describeValue(v)}; it is a number`);
    return Math.round(v);
  };
  const size = (i: number, name: string) => {
    const v = num(i, name);
    if (v < 0) throw fail(`${name} is ${v}; it can't be negative`);
    return v;
  };
  const key = (i: number) => {
    const v = a[i];
    const idx = keyIndex(renderer.index, v);
    if (idx === undefined) throw fail(`argument ${i + 1} is ${describeValue(v)}, which is not a palette key`, `palette keys: ${renderer.fileKeys.join(" ")}`);
    return idx;
  };
  const real = (v: unknown, name: string): number => {
    if (typeof v !== "number" || !Number.isFinite(v)) throw fail(`${name} is ${describeValue(v)}; it is a number`);
    return v;
  };
  const keyList = (v: unknown, name: string): number[] => {
    if (typeof v !== "string" || v === "") throw fail(`${name} is ${describeValue(v)}; it is palette keys, as a string`);
    return [...v].map((ch) => {
      const idx = renderer.index.get(ch);
      if (idx === undefined) throw fail(`'${ch}' in "${v}" is not a palette key`, `palette keys: ${renderer.fileKeys.join(" ")}`);
      return idx;
    });
  };
  const options = (i: number, allowed: string[]): Record<string, unknown> => {
    const o = a[i] ?? {};
    if (!isRecord(o)) throw fail(`options (argument ${i + 1}) is ${describeValue(o)}; it is { ${allowed.join(", ")} }`);
    for (const k of Object.keys(o)) if (!allowed.includes(k)) throw fail(`has no option '${k}'`, didYouMean(k, allowed) && `did you mean '${didYouMean(k, allowed)}'?`);
    return o;
  };

  switch (op.name) {
    case "px":
      r.set(num(0, "x"), num(1, "y"), key(2));
      return;
    case "rect":
      draw.rect(r, num(0, "x"), num(1, "y"), size(2, "w"), size(3, "h"), key(4));
      return;
    case "line":
      draw.line(r, num(0, "x0"), num(1, "y0"), num(2, "x1"), num(3, "y1"), key(4));
      return;
    case "band": {
      // band(x0, y0, x1, y1, "kwgk", { tip, snap }): lines side by side, on an even slope unless snap: false
      const across = a[4];
      if (typeof across !== "string" || across === "") throw fail(`keys (argument 5) is ${describeValue(across)}; it is the keys across the band, like "kwgk"`);
      const keys = [...across].map((ch) => {
        const v = keyIndex(renderer.index, ch);
        if (v === undefined) throw fail(`'${ch}' in "${across}" is not a palette key`, `palette keys: ${renderer.fileKeys.join(" ")}`);
        return v;
      });
      const bo = (a[5] ?? {}) as { tip?: unknown; snap?: unknown };
      if (typeof bo !== "object" || bo === null || Array.isArray(bo)) throw fail(`options (argument 6) is ${describeValue(bo)}; it is { tip, snap }`);
      for (const k of Object.keys(bo)) if (!["tip", "snap"].includes(k)) throw fail(`has no option '${k}'`, didYouMean(k, ["tip", "snap"]) && `did you mean '${didYouMean(k, ["tip", "snap"])}'?`);
      for (const k of ["tip", "snap"] as const) if (bo[k] !== undefined && typeof bo[k] !== "boolean") throw fail(`${k} is ${describeValue(bo[k])}; it is true or false`);
      const [x0, y0] = [num(0, "x0"), num(1, "y0")];
      let [dx, dy] = [num(2, "x1") - x0, num(3, "y1") - y0];
      if (bo.snap !== false) [dx, dy] = draw.cleanSlope(dx, dy);
      draw.band(r, x0, y0, dx, dy, keys, bo.tip === true);
      return;
    }
    case "circ":
    case "ring": {
      const rad = size(2, "r");
      draw.ellipse(r, num(0, "cx"), num(1, "cy"), rad, rad, key(3), op.name === "circ");
      return;
    }
    case "ellipse": {
      if (a[5] !== undefined && typeof a[5] !== "boolean") throw fail(`ring (argument 6) is ${describeValue(a[5])}; it is true or false`);
      draw.ellipse(r, num(0, "cx"), num(1, "cy"), size(2, "rx"), size(3, "ry"), key(4), a[5] !== true);
      return;
    }
    case "poly": {
      const p = a[0];
      const flat = Array.isArray(p) && p.every((n) => typeof n === "number" && Number.isFinite(n)) && p.length % 2 === 0;
      const pairs = Array.isArray(p) && p.every((q) => Array.isArray(q) && q.length === 2 && q.every((n) => typeof n === "number" && Number.isFinite(n)));
      if (!(flat || pairs)) throw fail("points (argument 1) are [x, y, x, y, ...] or [[x, y], ...]");
      const pts: [number, number][] = flat
        ? Array.from({ length: (p as number[]).length / 2 }, (_, i) => [Math.round((p as number[])[2 * i]), Math.round((p as number[])[2 * i + 1])])
        : (p as number[][]).map((q) => [Math.round(q[0]), Math.round(q[1])]);
      if (pts.length < 3) throw fail(`a polygon has 3 points or more; got ${pts.length}`);
      draw.poly(r, pts, key(1));
      return;
    }
    case "fill":
      draw.fill(r, num(0, "x"), num(1, "y"), key(2));
      return;
    case "text": {
      const x = num(0, "x");
      const y = num(1, "y");
      if (typeof a[2] !== "string") throw fail(`text (argument 3) is ${describeValue(a[2])}; it is a string`);
      const v = key(3);
      [...a[2]].forEach((ch, i) => {
        const ink = glyph(ch);
        if (!ink) throw fail(`the 3x5 font has no '${ch}'`, "it has A-Z, 0-9, space and . , : ! ? - + / ( ) ' \" % = _");
        for (const [gx, gy] of ink) r.set(x + i * (GLYPH_W + 1) + gx, y + gy, v);
      });
      return;
    }
    case "grid":
      if (typeof a[2] !== "string") throw fail(`grid (argument 3) is ${describeValue(a[2])}; it is a string of keys`);
      renderer.grid(r, num(0, "x"), num(1, "y"), a[2], op, c);
      return;
    case "stamp":
      stamp(renderer, r, op, c, fail, num);
      return;
    case "pose":
      pose(renderer, r, op, c, fail, num);
      return;
    case "close":
    case "despeck":
    case "unblend":
    case "restrict":
    case "bridge":
    case "uniform":
    case "mirror":
    case "trim":
      cleanup(renderer, r, op, c, fail, num, key);
      return;
    case "shade":
    case "light": {
      const region = Array.isArray(a[0]) ? a[0] : undefined;
      if (region && !(region.length === 4 && region.every((n) => typeof n === "number"))) throw fail("region (argument 1) is [x, y, w, h]");
      const stepsArg = a[region ? 1 : 0];
      const steps = stepsArg === undefined ? 1 : stepsArg;
      if (typeof steps !== "number" || !Number.isInteger(steps) || steps < 0) throw fail(`steps is ${describeValue(steps)}; it is a whole number, 0 or more`);
      const [x0, y0, w, h] = region ? (region as number[]).map(Math.round) : [0, 0, r.w, r.h];
      const dir = op.name === "shade" ? -1 : 1;
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          const info = renderer.rampPos.get(r.get(x, y));
          if (info) r.set(x, y, info.ramp[Math.max(0, Math.min(info.ramp.length - 1, info.pos + dir * steps))]);
        }
      }
      return;
    }
    case "fade": {
      // fade(amount, { region, from })
      const amount = a[0];
      if (typeof amount !== "number" || !(amount >= 0 && amount <= 1)) throw fail(`amount (argument 1) is ${describeValue(amount)}; it is a share from 0 (all stays) to 1 (all goes)`);
      const fo = options(1, ["region", "from"]);
      const reg = tidy.regionOf(fo.region, r);
      if (!reg) throw fail(`region is ${describeValue(fo.region)}; it is [x, y, w, h] in whole pixels`);
      const from = fo.from;
      if (from !== undefined && !isPair(from) && from !== "left" && from !== "right" && from !== "top" && from !== "bottom") throw fail(`from is ${describeValue(from)}; it is "left", "right", "top", "bottom" or [x, y]`);
      draw.fade(r, amount, reg, from as draw.FadeFrom | undefined);
      return;
    }
    case "sweep": {
      // sweep({ center, radii, tilt, from, to, grow, width, keys, bands, dark, eat, thin, holes })
      const so = options(0, ["center", "radii", "tilt", "from", "to", "grow", "width", "keys", "bands", "dark", "eat", "thin", "holes"]);
      if (!isPair(so.center)) throw fail(`center is ${describeValue(so.center)}; it is [x, y]`);
      const radii = typeof so.radii === "number" ? [so.radii, so.radii] : so.radii;
      if (!isPair(radii) || radii[0] <= 0 || radii[1] <= 0) throw fail(`radii is ${describeValue(so.radii)}; it is r, or [rx, ry], above 0`);
      const [from, to] = [real(so.from, "from"), real(so.to, "to")];
      if (from === to) throw fail(`from and to are both ${from}: it sweeps no angle`);
      const width = real(so.width, "width");
      if (width <= 0) throw fail(`width is ${width}; it is above 0`);
      const bands = so.bands ?? [0.2, 0.45, 0.75];
      if (!Array.isArray(bands) || !bands.every((n) => typeof n === "number" && n >= 0 && n <= 1)) throw fail(`bands is ${describeValue(so.bands)}; it is shares from 0 to 1`);
      const eat = real(so.eat ?? 0, "eat");
      if (eat < 0 || eat >= 1) throw fail(`eat is ${eat}; it is a share of the tail, from 0 to below 1`);
      draw.sweep(r, {
        cx: so.center[0], cy: so.center[1], rx: radii[0], ry: radii[1], tilt: real(so.tilt ?? 0, "tilt"), from, to, grow: real(so.grow ?? 1, "grow"), width,
        keys: keyList(so.keys, "keys"), bands: bands as number[], dark: real(so.dark ?? 2, "dark"), eat, thin: real(so.thin ?? 1, "thin"), holes: real(so.holes ?? 0, "holes"),
      });
      return;
    }
    case "trail": {
      // trail([[x, y], ...], { width, keys, dark }): tail first
      const pts = a[0];
      if (!Array.isArray(pts) || pts.length < 2 || !pts.every(isPair)) throw fail("points (argument 1) are [[x, y], ...], 2 or more, tail first");
      const to = options(1, ["width", "keys", "dark"]);
      const width = real(to.width, "width");
      if (width < 1) throw fail(`width is ${width}; it is 1 or more`);
      draw.trail(r, pts as [number, number][], width, keyList(to.keys, "keys"), real(to.dark ?? 0, "dark"));
      return;
    }
    case "glint":
      draw.glint(r, num(0, "x"), num(1, "y"), size(2, "arm"), keyList(a[3], "keys (argument 4)"));
      return;
    case "lights": {
      // lights([[x, y, power, reach, falloff?], ...], { keys, marks, band, falloff, squash })
      const list = a[0];
      if (!Array.isArray(list)) throw fail(`the lights (argument 1) are ${describeValue(list)}; they are a list of [x, y, power, reach]`);
      const all = list.map((l, i): draw.Light => {
        if (!Array.isArray(l) || (l.length !== 4 && l.length !== 5) || !l.every((v) => typeof v === "number" && Number.isFinite(v))) throw fail(`light ${i + 1} is ${describeValue(l)}; it is [x, y, power, reach], four numbers, and its own falloff if it has one`);
        if (l[3] <= 0) throw fail(`light ${i + 1} reaches ${l[3]}; its reach is more than 0`);
        if (l.length === 5 && l[4] <= 0) throw fail(`light ${i + 1}'s falloff is ${l[4]}; it is more than 0`);
        return l as draw.Light;
      });
      const lo = options(1, ["keys", "marks", "band", "falloff", "squash"]);
      const keys = keyList(lo.keys, "keys");
      const marks = lo.marks;
      if (!Array.isArray(marks) || marks.length !== keys.length || !marks.every((m, i) => typeof m === "number" && Number.isFinite(m) && (i === 0 || m > (marks[i - 1] as number)))) {
        throw fail(`marks is ${describeValue(marks)}; it is ${keys.length} number${keys.length > 1 ? "s" : ""} going up, one for each key, weakest first`);
      }
      const band = real(lo.band ?? 0, "band");
      const falloff = real(lo.falloff ?? 1, "falloff");
      const squash = real(lo.squash ?? 1, "squash");
      if (band < 0) throw fail(`band is ${band}; it can't be negative`);
      if (falloff <= 0 || squash <= 0) throw fail(`${falloff <= 0 ? `falloff is ${falloff}` : `squash is ${squash}`}; it is more than 0`);
      draw.lights(r, all, marks as number[], keys, band, falloff, squash);
      return;
    }
    case "bolt": {
      // bolt(x0, y0, x1, y1, { keys, seed, jitter, forks }): the seed is the asset's and the frame's unless given
      const bo = options(4, ["keys", "seed", "jitter", "forks"]);
      const forks = bo.forks ?? 0;
      if (!Number.isInteger(forks) || (forks as number) < 0) throw fail(`forks is ${describeValue(forks)}; it is a whole number, 0 or more`);
      const seed = bo.seed ?? c.seed + c.frame;
      if (!Number.isInteger(seed)) throw fail(`seed is ${describeValue(seed)}; it is a whole number`);
      const jitter = real(bo.jitter ?? 2, "jitter");
      if (jitter < 0) throw fail(`jitter is ${jitter}; it can't be negative`);
      draw.bolt(r, num(0, "x0"), num(1, "y0"), num(2, "x1"), num(3, "y1"), { seed: seed as number, jitter, forks: forks as number, keys: keyList(bo.keys, "keys") });
      return;
    }
    case "aura": {
      // aura(name, x, y, { reach, keys, up, lean, power, speed, seed }): flames round name's picture at this frame's time
      const ao = options(3, ["reach", "keys", "up", "lean", "power", "speed", "seed"]);
      if (!isPair(ao.reach) || ao.reach[0] < 0 || ao.reach[1] < ao.reach[0] || ao.reach[1] <= 0) throw fail(`reach is ${describeValue(ao.reach)}; it is [low, high] in px, low no more than high, high above 0`);
      const up = real(ao.up ?? 0, "up");
      if (up < 0 || up > 1) throw fail(`up is ${up}; it is a share from 0 to 1`);
      const power = real(ao.power ?? 1, "power");
      if (power < 0 || power > 1) throw fail(`power is ${power}; it is a share from 0 to 1`);
      const speed = real(ao.speed ?? 60, "speed");
      if (speed < 0) throw fail(`speed is ${speed}; it can't be negative`);
      const seed = ao.seed ?? c.seed;
      if (!Number.isInteger(seed)) throw fail(`seed is ${describeValue(seed)}; it is a whole number`);
      const { picture, dx, dy } = pictureNow(renderer, a[0], c, fail, num);
      draw.aura(r, picture, dx, dy, { low: ao.reach[0], high: ao.reach[1], up, lean: real(ao.lean ?? 0, "lean"), power, t: c.t, loop: c.loops ? c.total : undefined, speed, seed: seed as number, keys: keyList(ao.keys, "keys") });
      return;
    }
    case "scan": {
      // scan(name, x, y, { keys, rows, ms, at, from, rim }): a band of light across name's picture at this frame's time
      const so = options(3, ["keys", "rows", "ms", "at", "from", "rim"]);
      const rows = real(so.rows, "rows");
      if (rows <= 0) throw fail(`rows is ${rows}; it is how long the band is, in px, above 0`);
      const ms = real(so.ms, "ms");
      if (ms <= 0) throw fail(`ms is ${ms}; it is how long it takes to cross, above 0`);
      const start = real(so.at ?? 0, "at");
      if (start < 0) throw fail(`at is ${start}; it can't be negative`);
      const from = so.from ?? "bottom";
      if (from !== "bottom" && from !== "top" && from !== "left" && from !== "right") throw fail(`from is ${describeValue(from)}; it is "bottom", "top", "left" or "right"`);
      if (so.rim !== undefined && (typeof so.rim !== "string" || [...so.rim].length !== 1)) throw fail(`rim is ${describeValue(so.rim)}; it is one palette key`);
      const rim = so.rim === undefined ? undefined : keyList(so.rim, "rim")[0];
      const keys = keyList(so.keys, "keys");
      const { picture, dx, dy } = pictureNow(renderer, a[0], c, fail, num);
      if (c.t >= start && c.t < start + ms) draw.scan(r, picture, dx, dy, { from, done: (c.t - start) / ms, rows, keys, levels: [0, ...renderer.colors().map((color) => Math.min(keys.length - 1, Math.floor(oklab(color)[0] * keys.length)))], rim });
      return;
    }
    case "onFloor": {
      // onFloor(row) or onFloor([from, to]): what it draws (a ring, a scorch) lies on that row, for floor-line; draws nothing
      const row = a[0];
      const number = (v: unknown) => typeof v === "number" && Number.isFinite(v);
      if (a.length !== 1 || !(number(row) || (Array.isArray(row) && row.length === 2 && row.every(number) && row[0] <= row[1]))) {
        throw fail(`onFloor is given ${a.map((v) => JSON.stringify(v)).join(", ") || "nothing"}; it is the row of the floor what it draws lies on, or [from, to], rows of its canvas`);
      }
      noteFloor(renderer, c, row as particles.Range, true);
      return;
    }
    case "crumble": {
      // crumble(name, x, y, { ms, ... }): name's picture comes apart, from a side, into what flies off in the wind
      const co = options(3, ["ms", "at", "from", "frame", "rough", "clump", "hold", "wind", "gust", "rise", "gravity", "life", "grey", "ash", "heat", "rim", "embers", "cracks", "falls", "until", "seed"]);
      const ms = real(co.ms, "ms");
      if (ms <= 0) throw fail(`ms is ${ms}; it is how long it takes to cross, above 0`);
      const SIDES: Record<string, number> = { right: 0, bottom: 90, left: 180, top: -90 };
      const from = typeof co.from === "string" ? SIDES[co.from] : co.from === undefined ? -90 : real(co.from, "from");
      if (from === undefined) throw fail(`from is ${describeValue(co.from)}; it is "top", "bottom", "left", "right", or an angle`);
      const pair = (v: unknown, name: string, fallback: [number, number]): [number, number] => {
        if (v === undefined) return fallback;
        if (!isPair(v) || v[1] < v[0]) throw fail(`${name} is ${describeValue(v)}; it is [low, high], low no more than high`);
        return v;
      };
      const clump = real(co.clump ?? 4, "clump");
      if (!Number.isInteger(clump) || clump < 1) throw fail(`clump is ${clump}; it is a whole number of px, from 1`);
      const seed = co.seed ?? c.seed;
      if (!Number.isInteger(seed)) throw fail(`seed is ${describeValue(seed)}; it is a whole number`);
      const record = (v: unknown, name: string, allowed: string): Record<string, unknown> => {
        if (!isRecord(v)) throw fail(`${name} is ${describeValue(v)}; it is { ${allowed} }`);
        return v;
      };
      const share = (v: unknown, name: string): number => {
        const n = real(v, name);
        if (n < 0 || n > 1) throw fail(`${name} is ${n}; it is a share from 0 to 1`);
        return n;
      };
      const embers = co.embers === undefined ? undefined : record(co.embers, "embers", "share, keys");
      const cracks = co.cracks === undefined ? undefined : record(co.cracks, "cracks", "from, at, n, long");
      const falls = co.falls === undefined ? undefined : record(co.falls, "falls", "rows, floor, share");
      if (cracks && !isPair(cracks.from)) throw fail(`cracks.from is ${describeValue(cracks.from)}; it is [x, y]`);
      const ash = co.ash === undefined ? undefined : keyList(co.ash, "ash");
      const made: draw.CrumbleOptions = {
        at: real(co.at ?? 0, "at"), ms, from, rough: share(co.rough ?? 0.2, "rough"), clump, hold: pair(co.hold, "hold", [200, 460]), wind: pair(co.wind, "wind", [-66, -12]), gust: real(co.gust ?? -52, "gust"), rise: pair(co.rise, "rise", [-8, 38]), gravity: real(co.gravity ?? 32, "gravity"), life: pair(co.life, "life", [520, 1280]),
        grey: real(co.grey ?? 0, "grey"), heat: real(co.heat ?? 90, "heat"), seed: seed as number,
        ...(ash ? { ash: [0, ...renderer.colors().map((color) => ash[Math.min(ash.length - 1, Math.floor(oklab(color)[0] * ash.length))])] } : {}),
        ...(co.rim === undefined ? {} : { rim: keyList(co.rim, "rim") }),
        ...(embers ? { embers: { share: share(embers.share, "embers.share"), keys: keyList(embers.keys, "embers.keys") } } : {}),
        ...(cracks ? { cracks: { from: cracks.from as [number, number], at: real(cracks.at ?? 0, "cracks.at"), n: real(cracks.n ?? 5, "cracks.n"), long: real(cracks.long ?? 16, "cracks.long") } } : {}),
        ...(falls ? { falls: { rows: real(falls.rows, "falls.rows"), floor: real(falls.floor, "falls.floor"), share: share(falls.share ?? 0.75, "falls.share") } } : {}),
        ...(co.until === undefined ? {} : { until: real(co.until, "until") }),
      };
      const { picture, dx, dy } = pictureOf(renderer, a[0], co.frame, fail, num);
      const id = JSON.stringify([a[0], co.frame, dx, dy, made]);
      let clumps = renderer.crumbles.get(id);
      if (!clumps) renderer.crumbles.set(id, (clumps = draw.crumbleClumps(picture, dx, dy, made)));
      if (made.falls) noteFloor(renderer, c, made.falls.floor);
      draw.crumble(r, clumps, made, c.t);
      return;
    }
    case "burst":
    case "emit": {
      particleOp(renderer, r, op, c, fail, options, real, keyList);
      return;
    }
    case "arc": {
      // arc(cx, cy, rx, ry, a0, a1, key)
      const [a0, a1] = [real(a[4], "a0 (argument 5)"), real(a[5], "a1 (argument 6)")];
      draw.arc(r, num(0, "cx"), num(1, "cy"), size(2, "rx"), size(3, "ry"), a0, a1, key(6));
      return;
    }
    default:
      throw fail("is not a drawing op");
  }
}
