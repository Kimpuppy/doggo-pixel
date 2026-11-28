// Particles as numbers: burst() and emit(). Each is stepped 1 ms at a time from its birth, so frame times don't change it.
import { N4 } from "../core/regions.ts";
import { ditherGone } from "./draw.ts";
import { seeded, smoothNoise } from "./noise.ts";
import type { Raster } from "./raster.ts";

/** A number, or [low, high] to pick each particle's own value from. */
export type Range = number | [number, number];

export type Shape = "dot" | "streak" | "cross" | "puff" | "chunk" | "density" | "shard";

export interface Spray {
  from: [number, number];
  /** Px off from, either way, on each axis. */
  spread: [Range, Range];
  /** Px from `from` it is born at, along its angle. */
  ring?: Range;
  /** Where it ends its life; it is pulled in faster and faster. */
  to?: [number, number];
  /** A moving `to` by fx time (null: not there, not drawn). */
  toAt?: (time: number) => [number, number] | null;
  /** Sideways speed round `to` as a share of its speed in; spirals in. */
  curl?: number;
  /** Births are arrival times: all of a burst end together. */
  arrive?: boolean;
  /** Degrees: 0 right, 90 down. */
  angle: Range;
  /** Px a second. */
  speed: Range;
  /** Ms. */
  life: Range;
  /** Px a second, each second, downward. */
  gravity: number;
  /** Share of its speed lost each second. */
  drag: number;
  /** The row it can't fall past ([low, high]: its own), and the share of speed a bounce keeps. */
  floor?: Range;
  bounce: number;
  /** Px it wanders to each side, SWAY_HZ times a second. */
  sway: Range;
  draw: Shape;
  /** Radius at birth and at the end, for puff, density and shard. */
  size: [Range, Range];
  /** Density steps, weakest first, one per key. */
  marks?: number[];
  /** Noise added to a density, so its thin parts break up first. */
  rough?: number;
  /** A density's height as a share of its width. */
  flat?: number;
  /** A density particle's weight at its middle (default 1). */
  weight?: Range;
  /** Densities of one join in a frame are summed and keyed as one picture. */
  join?: string;
  /** Key of a puff's underside row, or of a density's lower edge. */
  under?: number;
  /** Key of a density's upper edge; a shard's upper side over its life. */
  lit?: number[];
  /** A shard's corner count (3 to 8) or its own convex outline as [along, across] shares of its size. */
  corners?: Range | [number, number][];
  /** A shard's length over width, spin (degrees a second) and tumble (turns a second). */
  stretch?: Range;
  spin?: Range;
  tumble?: Range;
  /** A shard's angle at birth, degrees; random unless given. */
  deg?: Range;
  /** A shard's edge keys: upper-left edge, then lower-right edge. */
  rim?: [number, number];
  /** A shard at rest tips onto its lowest side and melts where it lies. */
  lie?: boolean;
  /** Keys over its life, in order. */
  keys: number[];
  /** A streak's length in px, no longer than the way it has come; else as far as it went in STREAK_MS. */
  long?: number;
  /** A streak's keys behind its head, nearest first. */
  tail?: number[];
  /** Share of its life after which it fades out; undefined keeps it whole. */
  fade?: number;
  /** What it leaves when it ends: n each, for that share of particles, keeping `carry` of its speed. */
  then?: { n: number; share: number; carry: number; spray: Spray };
}

const SWAY_HZ = 2;
/** Share of its pull toward `to` it has at birth. */
const PULL_START = 0.3;
/** How close to `to` a curl stops turning, as a share of the way left. */
const CURL_NEAREST = 0.001;
/** A streak's length in ms of its movement. */
const STREAK_MS = 30;
/** Ms a chunk shows each way round. */
const CHUNK_TURN_MS = 60;
/** Share of speed along the floor a bounce keeps. */
const BOUNCE_KEEP = 0.7;
/** How far behind its near side a puff's far side fades, as a share of the fade. */
const PUFF_FRONT = 0.5;
/** Ms a density particle takes to reach full weight. */
const DENSITY_RISE_MS = 60;
/** A density's noise cell (px) and its upward drift (px a second). */
const DENSITY_GRAIN = 5;
const DENSITY_DRIFT = 12;
/** A density's edge test: rows looked up or down, and how much thinner it must be there. */
const EDGE_ROWS = 2;
const EDGE_DROP = 0.45;
/** Neighbours (of four) past the weakest mark a weakest-mark px needs. */
const LONE_NEEDS = 2;
/** Share of a shard's spin a bounce keeps, and the speed (px a second) under which it rests. */
const SHARD_SPIN_KEEP = 0.4;
const SHARD_REST = 24;
/** A tumbling shard's narrowest share of its width, and the share past which it shows all lit. */
const SHARD_EDGE_ON = 0.25;
const SHARD_FACE_ON = 0.85;
/** How far outside a shard's edges a px middle still counts, so small shards keep their px. */
const SHARD_GROW = 0.4;
/** Ms a resting shard takes to tip over. */
const SHARD_TIP_MS = 90;
/** A shard's own picks: two for each of up to 8 corners. */
const SHARD_PICKS = 8;
/** A chunk's cells by turn; odd particles add the third cell. */
const CHUNK = [
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [1, 1], [0, 1]],
  [[0, 0], [0, 1], [-1, 1]],
  [[0, 0], [-1, 1], [-1, 0]],
];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  sway: number;
  phase: number;
  odd: boolean;
  /** How far into its fade a small one goes. */
  gone: number;
  floor?: number;
  size: [number, number];
  weight: number;
  shard?: ShardShape;
  /** Birth time on the fx clock. */
  born: number;
}

interface ShardShape {
  /** Corners round its middle: angle, and distance as a share of its size. */
  corners: [number, number][];
  /** Length and width as shares of its size. */
  long: number;
  wide: number;
  deg: number;
  spin: number;
  tumble: number;
  phase: number;
}

/** A particle's own floor, size, weight and shard shape, from a separate stream so roll()'s picks stay put. */
function own(p: Particle, s: Spray, rnd: () => number): Particle {
  const floor = pick(rnd, s.floor ?? 0);
  p.floor = s.floor === undefined ? undefined : floor;
  p.size = [pick(rnd, s.size[0]), pick(rnd, s.size[1])];
  p.weight = pick(rnd, s.weight ?? 1);
  if (s.draw !== "shard") return p;
  const outline = Array.isArray(s.corners) && Array.isArray(s.corners[0]) ? (s.corners as [number, number][]) : undefined;
  const n = Math.round(pick(rnd, outline ? 0 : ((s.corners as Range | undefined) ?? [4, 6])));
  const stretch = pick(rnd, s.stretch ?? 1);
  const spots = Array.from({ length: SHARD_PICKS }, () => [rnd(), rnd()]);
  p.shard = {
    // evenly round, each a little off its place and distance: uneven but convex
    corners: outline
      ? outline.map(([along, across]) => [Math.atan2(across, along), Math.hypot(along, across)])
      : spots.slice(0, n).map(([a, far], i) => [((i + 0.6 * (a - 0.5)) * 2 * Math.PI) / n, 0.7 + 0.3 * far]),
    long: Math.sqrt(stretch),
    wide: 1 / Math.sqrt(stretch),
    deg: s.deg === undefined ? rnd() * 360 : pick(rnd, s.deg),
    spin: pick(rnd, s.spin ?? 0),
    tumble: pick(rnd, s.tumble ?? 0),
    phase: rnd() * Math.PI * 2,
  };
  return p;
}

/** The seed of own()'s stream. */
const ownSeed = (seed: number) => seed ^ 0x51ad;

/** Always one pick, so changing a value doesn't reshuffle the others. */
function pick(rnd: () => number, v: Range): number {
  const u = rnd();
  return Array.isArray(v) ? v[0] + u * (v[1] - v[0]) : v;
}

/** A new particle; with a slot [i, n], its angle takes its own share of the range so a burst fans out evenly. */
function roll(rnd: () => number, s: Spray, slot?: [number, number], from: [number, number] = s.from): Particle {
  const [ox, oy] = [pick(rnd, s.spread[0]), pick(rnd, s.spread[1])];
  const [sideX, sideY] = [rnd() * 2 - 1, rnd() * 2 - 1];
  const angle = pick(rnd, s.angle);
  const fanned = slot && Array.isArray(s.angle) ? s.angle[0] + ((angle - s.angle[0]) / Math.max(1e-9, s.angle[1] - s.angle[0]) + slot[0]) * ((s.angle[1] - s.angle[0]) / slot[1]) : angle;
  const a = (fanned * Math.PI) / 180;
  const speed = pick(rnd, s.speed);
  const p = {
    x: from[0] + ox * sideX,
    y: from[1] + oy * sideY,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    life: pick(rnd, s.life),
    sway: pick(rnd, s.sway),
    phase: rnd() * Math.PI * 2,
    odd: rnd() < 0.5,
    gone: rnd(),
    // own() sets it
    size: [0, 0] as [number, number],
    weight: 1,
    born: 0,
  };
  if (s.ring !== undefined) {
    const far = pick(rnd, s.ring);
    p.x += Math.cos(a) * far;
    p.y += Math.sin(a) * far;
  }
  return p;
}

/** Where it is after `age` ms; undefined while a moving `to` isn't there. flight() is the same loop with a shard's turn and rest. */
function moved(p: Particle, s: Spray, age: number): { x: number; y: number; vx: number; vy: number } | undefined {
  const to = s.toAt ? s.toAt(p.born + age) : s.to;
  if (s.toAt && !to) return undefined;
  let { x, y, vx, vy } = p;
  const dt = 0.001;
  const keep = Math.max(0, 1 - s.drag * dt);
  for (let k = 0; k < Math.floor(age); k++) {
    vy += s.gravity * dt;
    vx *= keep;
    vy *= keep;
    x += vx * dt;
    y += vy * dt;
    if (p.floor !== undefined && y > p.floor) {
      y = p.floor;
      vy = -vy * s.bounce;
      vx *= BOUNCE_KEEP;
    }
  }
  x += p.sway * Math.sin((age / 1000) * Math.PI * 2 * SWAY_HZ + p.phase);
  if (!to) return { x, y, vx, vy };
  // pulled in faster and faster: at the end of its life it is on `to`
  const u = age / p.life;
  const [w, pull] = [PULL_START * u + (1 - PULL_START) * u * u, ((PULL_START + 2 * (1 - PULL_START) * u) * 1000) / p.life];
  const [gapX, gapY] = [to[0] - x, to[1] - y];
  const [offX, offY] = [(x - to[0]) * (1 - w), (y - to[1]) * (1 - w)];
  const [goX, goY] = [vx * (1 - w) + gapX * pull, vy * (1 - w) + gapY * pull];
  if (!s.curl) return { x: to[0] + offX, y: to[1] + offY, vx: goX, vy: goY };
  // the turn grows with the log of how far in it has come: slow far out, fast near `to`
  const turn = s.curl * -Math.log(Math.max(CURL_NEAREST, 1 - w));
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [sideX, sideY] = [goX + s.curl * pull * gapY, goY - s.curl * pull * gapX];
  return { x: to[0] + offX * cos - offY * sin, y: to[1] + offX * sin + offY * cos, vx: sideX * cos - sideY * sin, vy: sideX * sin + sideY * cos };
}

/** A shard after `age` ms: it spins as it flies, spins less after each bounce, and rests (`rested`: at that age) under SHARD_REST. */
function flight(p: Particle, s: Spray, age: number): { x: number; y: number; vx: number; vy: number; deg: number; rested?: number } {
  let { x, y, vx, vy } = p;
  let { deg, spin } = p.shard!;
  const dt = 0.001;
  const keep = Math.max(0, 1 - s.drag * dt);
  for (let k = 0; k < Math.floor(age); k++) {
    vy += s.gravity * dt;
    vx *= keep;
    vy *= keep;
    x += vx * dt;
    y += vy * dt;
    deg += spin * dt;
    if (p.floor !== undefined && y > p.floor) {
      y = p.floor;
      vy = -vy * s.bounce;
      vx *= BOUNCE_KEEP;
      spin *= SHARD_SPIN_KEEP;
      if (-vy < SHARD_REST) return { x, y, vx: 0, vy: 0, deg, rested: k + 1 };
    }
  }
  return { x, y, vx, vy, deg };
}

/** A shard's size at `age`: after its fade it melts to its end size. */
function sizeOf(p: Particle, s: Spray, age: number): number {
  const u = age / p.life;
  return p.size[0] + (p.size[1] - p.size[0]) * (s.fade !== undefined && u > s.fade ? (u - s.fade) / (1 - s.fade) : 0);
}

/** A shard's corners round (x, y), turned `deg`, at `size`, its width times `squash`. */
function cornersOf(shape: ShardShape, x: number, y: number, deg: number, size: number, squash: number): [number, number][] {
  const [ux, uy] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return shape.corners.map(([a, far]) => {
    const [along, across] = [Math.cos(a) * far * size * shape.long, Math.sin(a) * far * size * shape.wide * squash];
    return [x + along * ux - across * uy, y + along * uy + across * ux];
  });
}

/** The turn that lays a shard on its lowest edge within a quarter turn of `deg` (the nearest of equals). */
function lowestSide(shape: ShardShape, squash: number, deg: number): number {
  const local = shape.corners.map(([a, far]) => [Math.cos(a) * far * shape.long, Math.sin(a) * far * shape.wide * squash]);
  const wind = Math.sign(local.reduce((sum, a, i) => sum + a[0] * local[(i + 1) % local.length][1] - local[(i + 1) % local.length][0] * a[1], 0)) || 1;
  let [goal, low] = [deg, Infinity];
  local.forEach((a, i) => {
    const b = local[(i + 1) % local.length];
    const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
    const long = Math.hypot(ex, ey);
    if (long < 1e-9) return;
    // outward normal, and the shard's height off this edge
    const [nx, ny] = wind > 0 ? [ey / long, -ex / long] : [-ey / long, ex / long];
    const tall = Math.max(...local.map((c) => (a[0] - c[0]) * nx + (a[1] - c[1]) * ny));
    // the turn that points the normal down
    const flat = 90 - (Math.atan2(ny, nx) * 180) / Math.PI;
    const near = flat + 360 * Math.round((deg - flat) / 360);
    const [turn, best] = [Math.abs(near - deg), Math.abs(goal - deg)];
    if (turn > 90 + 1e-9) return;
    if (tall < low - 1e-6 || (tall < low + 1e-6 && turn < best - 1e-9)) [goal, low] = [near, tall];
  });
  return goal;
}

/** The direction, across its length, of the side facing up. */
function upperSide(deg: number): [number, number] {
  const [ux, uy] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return ux > 0 ? [uy, -ux] : [-uy, ux];
}

/**
 * A shard as drawn at `age`. With lie, once at rest it tips onto its lowest side (lowestSide), its bottom staying put, and its
 * light turns from where it faced in the air to up.
 */
function lain(p: Particle, s: Spray, age: number): { x: number; y: number; vx: number; vy: number; deg: number; size: number; squash: number; lying: boolean; light: number } {
  const shape = p.shard!;
  const flown = flight(p, s, age);
  const size = sizeOf(p, s, age);
  const squashAt = (a: number) => (shape.tumble ? Math.max(SHARD_EDGE_ON, Math.abs(Math.cos(shape.phase + (2 * Math.PI * shape.tumble * a) / 1000))) : 1);
  const { x, y, deg, rested } = flown;
  if (!s.lie || rested === undefined) return { ...flown, size, squash: squashAt(age), lying: false, light: 0 };
  const squash = squashAt(rested);
  const goal = lowestSide(shape, squash, deg);
  const u = Math.min(1, (age - rested) / SHARD_TIP_MS);
  const turned = deg + (goal - deg) * u * u;
  const bottom = Math.max(...cornersOf(shape, x, y, deg, sizeOf(p, s, rested), squash).map((q) => q[1]));
  const down = bottom - Math.max(...cornersOf(shape, x, y, turned, size, squash).map((q) => q[1]));
  const [lx, ly] = upperSide(deg);
  const from = (Math.atan2(ly, lx) * 180) / Math.PI;
  const swing = ((-90 - from + 540) % 360) - 180;
  return { ...flown, y: y + down, deg: turned, size, squash, lying: true, light: from + swing * u * u };
}

/** Draws a shard: lit on its upper side (all over face on, unless lying), rim on its edge px; under 1 px it is one px. */
function drawShard(r: Raster, p: Particle, s: Spray, age: number, key: number): void {
  const shape = p.shard!;
  const { x, y, deg, size, squash, lying, light } = lain(p, s, age);
  if (size < 1) {
    if (size > 0) r.set(Math.round(x), Math.round(y), key);
    return;
  }
  const faceOn = !lying && shape.tumble !== 0 && squash > SHARD_FACE_ON;
  const litKey = s.lit && s.lit[Math.min(s.lit.length - 1, Math.floor((age / p.life) * s.lit.length))];
  const corners = cornersOf(shape, x, y, deg, size, squash);
  // the side facing up; lying, the direction lain() turns its light to
  const [nx, ny] = lying ? [Math.cos((light * Math.PI) / 180), Math.sin((light * Math.PI) / 180)] : upperSide(deg);
  // winding, so inside is the same side of every edge
  const turn = Math.sign(corners.reduce((sum, a, i) => { const b = corners[(i + 1) % corners.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0)) || 1;
  const [x0, x1] = [Math.floor(Math.min(...corners.map((q) => q[0])) - SHARD_GROW), Math.ceil(Math.max(...corners.map((q) => q[0])) + SHARD_GROW)];
  const [y0, y1] = [Math.floor(Math.min(...corners.map((q) => q[1])) - SHARD_GROW), Math.ceil(Math.max(...corners.map((q) => q[1])) + SHARD_GROW)];
  const w = x1 - x0 + 1;
  const mine = new Uint8Array(w * (y1 - y0 + 1));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      let inside = true;
      for (let i = 0; i < corners.length && inside; i++) {
        const [a, b] = [corners[i], corners[(i + 1) % corners.length]];
        const side = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
        inside = side * turn >= -SHARD_GROW;
      }
      if (inside) mine[(py - y0) * w + px - x0] = 1;
    }
  }
  const of = (px: number, py: number) => px >= x0 && px <= x1 && py >= y0 && py <= y1 && mine[(py - y0) * w + px - x0] === 1;
  let drawn = false;
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      if (!of(px, py)) continue;
      // past a hair, as the sine of 180 degrees is 1e-16, not 0
      const lit = litKey !== undefined && (faceOn || (px - x) * nx + (py - y) * ny > 1e-9);
      const edge = !s.rim ? undefined : !of(px, py - 1) || !of(px - 1, py) ? s.rim[0] : !of(px + 1, py) || !of(px, py + 1) ? s.rim[1] : undefined;
      r.set(px, py, edge ?? (lit ? litKey! : key));
      drawn = true;
    }
  }
  // thinner than a px: its middle at least
  if (!drawn) r.set(Math.round(x), Math.round(y), key);
}

function drawOne(r: Raster, p: Particle, s: Spray, age: number): void {
  const u = age / p.life;
  const key = s.keys[Math.min(s.keys.length - 1, Math.floor(u * s.keys.length))];
  const share = s.fade !== undefined && u > s.fade ? (u - s.fade) / (1 - s.fade) : 0;
  if (s.draw === "shard") return drawShard(r, p, s, age, key);
  if (share > p.gone && s.draw !== "puff" && s.draw !== "streak") return;
  const put = (x: number, y: number) => r.set(x, y, key);
  const at = moved(p, s, age);
  if (!at) return;
  const { x, y, vx, vy } = at;
  const [cx, cy] = [Math.round(x), Math.round(y)];
  switch (s.draw) {
    case "dot":
      put(cx, cy);
      return;
    case "streak": {
      // drawn tail first, head last
      const keyAt = (i: number) => (i === 0 || !s.tail ? key : s.tail[Math.min(i, s.tail.length) - 1]);
      if (s.long !== undefined) {
        // a set length back along its way, no longer than it has come from its birth place
        const [bx, by] = [p.x + p.sway * Math.sin(p.phase), p.y];
        const cells = (dx: number, dy: number) => Math.max(Math.abs(dx), Math.abs(dy));
        const came = cells(x - bx, y - by);
        const n = Math.round(Math.min(s.long, came) * (1 - share));
        const speed = cells(vx, vy);
        const [ux, uy] = speed > 1e-9 ? [vx / speed, vy / speed] : came > 1e-9 ? [(x - bx) / came, (y - by) / came] : [0, 0];
        for (let i = n; i >= 0; i--) r.set(Math.round(x - ux * Math.min(i, came)), Math.round(y - uy * Math.min(i, came)), keyAt(i));
        return;
      }
      const back = (Math.min(STREAK_MS, age) * (1 - share)) / 1000;
      const [dx, dy] = [vx * back, vy * back];
      const n = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy))));
      for (let i = n; i >= 0; i--) r.set(Math.round(x - (dx * i) / n), Math.round(y - (dy * i) / n), keyAt(i));
      return;
    }
    case "cross":
      put(cx, cy);
      if (u < 0.5) for (const [ax, ay] of N4) put(cx + ax, cy + ay);
      return;
    case "puff": {
      const size = Math.round(p.size[0] + (p.size[1] - p.size[0]) * (1 - (1 - u) ** 2));
      if (size <= 0) {
        put(cx, cy);
        return;
      }
      // low and wide, as dust on a floor
      const [rx, ry] = [size + 1, size];
      const inside = (dx: number, dy: number) => (dx / rx) ** 2 + (dy / ry) ** 2 <= 1;
      const ahead = Math.sign(vx);
      for (let dy = -ry; dy <= ry + 1; dy++) {
        for (let dx = -rx; dx <= rx; dx++) {
          const body = inside(dx, dy);
          if (!body && (s.under === undefined || !inside(dx, dy - 1))) continue;
          // 0 at the side it came from, 1 at the side it goes to
          const across = ahead === 0 ? 0.5 : ((dx * ahead) / rx + 1) / 2;
          if (!ditherGone(cx + dx, cy + dy, share * (1 + PUFF_FRONT) - across * PUFF_FRONT)) r.set(cx + dx, cy + dy, body ? key : s.under!);
        }
      }
      return;
    }
    case "chunk": {
      const cells = CHUNK[Math.floor(age / CHUNK_TURN_MS) % CHUNK.length];
      for (const [ax, ay] of cells.slice(0, p.odd ? 3 : 2)) put(cx + ax, cy + ay);
      return;
    }
  }
}

/** Draws one particle at t if alive; in a loop, also its part past the loop's end. */
function show(r: Raster, t: number, p: Particle, s: Spray, born: number, loopMs?: number): void {
  if (loopMs === undefined) {
    const age = t - born;
    if (age >= 0 && age < p.life) drawOne(r, p, s, age);
    return;
  }
  let age = ((t - born) % loopMs + loopMs) % loopMs;
  for (; age < p.life; age += loopMs) drawOne(r, p, s, age);
}

/** Draws what p leaves when it ends, from its own picks. */
function leave(r: Raster, t: number, p: Particle, s: Spray, born: number, seed: number, loopMs?: number): void {
  const { n, carry, spray: next } = s.then!;
  const [rnd, mine] = [seeded(seed), seeded(ownSeed(seed))];
  // nothing before p ends (outside a loop)
  if (loopMs === undefined && t < born + p.life) return;
  const end = s.draw === "shard" ? lain(p, s, p.life) : moved(p, s, p.life);
  if (!end) return;
  const { x, y, vx, vy } = end;
  for (let k = 0; k < n; k++) {
    const child = own(roll(rnd, { ...next, from: [x, y] }, [k, n]), next, mine);
    child.born = born + p.life;
    child.vx += vx * carry;
    child.vy += vy * carry;
    show(r, t, child, next, born + p.life, loopMs);
  }
}

/** A density join's running sum in a frame, its box, and the noise seed of its first spray. */
export interface Joined {
  sum: Float32Array;
  box: [number, number, number, number];
  seed: number;
}

/**
 * Density particles summed into one picture: each adds a weight falling to 0 at its radius; the sum plus rough's noise takes the
 * key of the last mark it passes. lit and under key its thinning top and bottom edges.
 */
function density(r: Raster, t: number, s: Spray, all: { born: number; p: Particle }[], seed: number, loopMs?: number, joined?: Joined): void {
  const sum = joined?.sum ?? new Float32Array(r.w * r.h);
  let [x0, y0, x1, y1] = joined?.box ?? [r.w, r.h, -1, -1];
  const flat = s.flat ?? 1;
  const add = (p: Particle, age: number) => {
    const u = age / p.life;
    const radius = p.size[0] + (p.size[1] - p.size[0]) * (1 - (1 - u) ** 2);
    const weight = p.weight * Math.min(1, age / DENSITY_RISE_MS) * (s.fade !== undefined && u > s.fade ? 1 - (u - s.fade) / (1 - s.fade) : 1);
    if (radius <= 0 || weight <= 0) return;
    const at = moved(p, s, age);
    if (!at) return;
    const { x, y } = at;
    const rows = radius * flat;
    const [ax, bx] = [Math.max(0, Math.ceil(x - radius)), Math.min(r.w - 1, Math.floor(x + radius))];
    const [ay, by] = [Math.max(0, Math.ceil(y - rows)), Math.min(r.h - 1, Math.floor(y + rows))];
    for (let py = ay; py <= by; py++) {
      for (let px = ax; px <= bx; px++) {
        const q = ((px - x) / radius) ** 2 + ((py - y) / rows) ** 2;
        if (q < 1) sum[py * r.w + px] += weight * (1 - q);
      }
    }
    [x0, y0, x1, y1] = [Math.min(x0, ax), Math.min(y0, ay), Math.max(x1, bx), Math.max(y1, by)];
  };
  for (const { born, p } of all) {
    if (loopMs === undefined) {
      if (t - born >= 0 && t - born < p.life) add(p, t - born);
      continue;
    }
    for (let age = ((t - born) % loopMs + loopMs) % loopMs; age < p.life; age += loopMs) add(p, age);
  }
  if (joined) joined.box = [x0, y0, x1, y1];
  if (x1 < x0) return;
  // the sum with noise over the box plus EDGE_ROWS
  const [w, top] = [x1 - x0 + 3, y0 - EDGE_ROWS];
  const v = new Float32Array(w * (y1 - y0 + 1 + 2 * EDGE_ROWS));
  const rise = (t / 1000) * DENSITY_DRIFT;
  const marks = s.marks!;
  for (let y = Math.max(0, top); y <= Math.min(r.h - 1, y1 + EDGE_ROWS); y++) {
    for (let x = Math.max(0, x0 - 1); x <= Math.min(r.w - 1, x1 + 1); x++) {
      let d = sum[y * r.w + x];
      if (d <= 0) continue;
      // less noise below the weakest mark, so faint edges don't turn to specks
      if (s.rough) d += s.rough * Math.min(1, d / marks[0]) * (2 * smoothNoise(x / DENSITY_GRAIN, (y + rise) / DENSITY_GRAIN, seed) - 1);
      v[(y - top) * w + x - x0 + 1] = d;
    }
  }
  const at = (x: number, y: number) => v[(y - top) * w + x - x0 + 1];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = at(x, y);
      let n = 0;
      while (n < marks.length && d > marks[n]) n++;
      if (!n) continue;
      if (n === 1 && (at(x - 1, y) > marks[0] ? 1 : 0) + (at(x + 1, y) > marks[0] ? 1 : 0) + (at(x, y - 1) > marks[0] ? 1 : 0) + (at(x, y + 1) > marks[0] ? 1 : 0) < LONE_NEEDS) continue;
      let key = s.keys[n - 1];
      if (s.lit !== undefined && n >= 2 && at(x, y - EDGE_ROWS) < d - EDGE_DROP) key = s.lit[0];
      else if (s.under !== undefined && n === marks.length && at(x, y + EDGE_ROWS) < d - EDGE_DROP) key = s.under;
      r.set(x, y, key);
    }
  }
}

/**
 * Draws the particles born at `births` (ms) as they are at t, over what they left; seamless in a loop. `froms`: each birth's
 * start when from is a function (null: not born). `joined`: the density join to add to.
 */
export function spray(r: Raster, t: number, s: Spray, births: number[], seed: number, loopMs?: number, froms?: ([number, number] | null)[], joined?: Joined): void {
  const [rnd, mine] = [seeded(seed), seeded(ownSeed(seed))];
  const together = births.every((b) => b === births[0]);
  // an unborn one still takes its picks, so the rest stay the same
  const all = births.map((at, i) => {
    const p = own(roll(rnd, s, together ? [i, births.length] : undefined, froms?.[i] ?? s.from), s, mine);
    p.born = s.arrive ? at - p.life : at;
    return { born: p.born, p, unborn: froms?.[i] === null };
  });
  const share = s.then?.share ?? 0;
  // exactly that share, spread evenly
  if (s.then) all.forEach(({ born, p, unborn }, i) => { if (!unborn && Math.floor((i + 1) * share) > Math.floor(i * share)) leave(r, t, p, s, born, seed + 2 + i, loopMs); });
  const live = all.filter((a) => !a.unborn);
  if (s.draw === "density") density(r, t, s, live, joined?.seed ?? seed, loopMs, joined);
  else for (const { born, p } of live) show(r, t, p, s, born, loopMs);
}

/** Birth times for a rate over [at, until], even with a little jitter; [low, high] ramps the rate. */
export function emitTimes(rate: Range, at: number, until: number, seed: number): number[] {
  const rnd = seeded(seed + 1);
  const [low, high] = Array.isArray(rate) ? rate : [rate, rate];
  const n = Math.max(1, Math.round((((low + high) / 2) * (until - at)) / 1000));
  const place = (share: number) => (Math.sqrt(low * low + share * (high * high - low * low)) - low) / (high - low);
  return Array.from({ length: n }, (_, i) => {
    const u = i + rnd();
    return Math.round(low === high ? at + ((until - at) * u) / n : at + (until - at) * place(u / n));
  });
}
