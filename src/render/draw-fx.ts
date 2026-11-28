// The effect ops drawn into a raster (draw.ts): sweep, trail, aura, scan, crumble and bolt, with their helpers.
import { ditherGone, line } from "./draw.ts";
import { gridValue, mix, patchy, seeded, smoothNoise } from "./noise.ts";
import { Raster } from "./raster.ts";

export interface Sweep {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Degrees the ellipse is turned, clockwise on screen. */
  tilt: number;
  /** Angles (0 right, 90 down): the tail at from, the head at to. */
  from: number;
  to: number;
  /** What the radius is multiplied by at the head, from 1 at the tail. */
  grow: number;
  /** Px across at the head. */
  width: number;
  /** Across the band from its outer edge: the first 1 px, the others at the `bands` shares of what is left. */
  keys: number[];
  bands: number[];
  /** Up to this many keys further along, toward the tail. */
  dark: number;
  /** Share of the tail not drawn, width multiplier, and share of the tail with every other pixel gone. */
  eat: number;
  thin: number;
  holes: number;
}

/** Share of the way from the tail where the band starts narrowing to a round tip. */
const SWEEP_HEAD = 0.88;

/** The band a swung tip leaves: its outer edge on the ellipse, thick at the head, thin at the tail. */
export function sweep(r: Raster, o: Sweep): void {
  const RAD = Math.PI / 180;
  const [cos, sin] = [Math.cos(o.tilt * RAD), Math.sin(o.tilt * RAD)];
  const span = o.to - o.from;
  const dir = Math.sign(span);
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const [dx, dy] = [x + 0.5 - o.cx, y + 0.5 - o.cy];
      const [u, v] = [dx * cos + dy * sin, -dx * sin + dy * cos];
      const a = Math.atan2(v / o.ry, u / o.rx) / RAD;
      const t = (((((a - o.from) * dir) % 360) + 360) % 360) / Math.abs(span);
      if (t > 1 || t < o.eat) continue;
      // px in from the outer edge, along the ray from the center
      const [dist, rho] = [Math.hypot(u, v), Math.hypot(u / o.rx, v / o.ry) / (1 + (o.grow - 1) * t)];
      const d = dist / rho - dist;
      const s = (t - o.eat) / (1 - o.eat);
      const w = o.width * o.thin * (s < SWEEP_HEAD ? Math.pow(s / SWEEP_HEAD, 1.1) : Math.sqrt(Math.max(0, 1 - ((s - SWEEP_HEAD) / (1 - SWEEP_HEAD)) ** 2)));
      if (d < 0 || d >= w) continue;
      if (t < o.holes && (x + y) % 2 === 0) continue;
      const band = d < 1 ? 0 : 1 + o.bands.filter((b) => d >= 1 + b * (w - 1)).length;
      r.set(x, y, o.keys[Math.min(o.keys.length - 1, band + Math.round(o.dark * Math.max(0, 1 - s / 0.5)))]);
    }
  }
}

/** A band along a path, 1 px at the tail to `width` at the head, keys from its middle out, up to `dark` darker toward the tail. */
export function trail(r: Raster, pts: [number, number][], width: number, keys: number[], dark: number): void {
  const lengths = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  const total = lengths.reduce((a, c) => a + c, 0);
  const pad = Math.ceil(width / 2) + 1;
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])) - pad, Math.max(...pts.map((p) => p[0])) + pad];
  const [y0, y1] = [Math.min(...pts.map((p) => p[1])) - pad, Math.max(...pts.map((p) => p[1])) + pad];
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
    for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
      // the nearest place on the path, and how far along it that is
      let [d, along, walked] = [Infinity, 0, 0];
      lengths.forEach((len, i) => {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[i + 1];
        const k = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (len * len))) : 0;
        const near = Math.hypot(x - ax - k * (bx - ax), y - ay - k * (by - ay));
        if (near < d) [d, along] = [near, walked + k * len];
        walked += len;
      });
      const s = total > 0 ? along / total : 1;
      const half = (1 + (width - 1) * s) / 2;
      if (d > half) continue;
      const band = Math.min(keys.length - 1, Math.floor((d / half) * keys.length));
      r.set(x, y, keys[Math.min(keys.length - 1, band + Math.round(dark * Math.max(0, 1 - s / 0.5)))]);
    }
  }
}

/** Each canvas px's distance to the nearest drawn px of a picture at (dx, dy), by steps of 1 and sqrt 2. */
function distanceFrom(picture: Raster, dx: number, dy: number, w: number, h: number): Float64Array {
  const dist = new Float64Array(w * h).fill(Infinity);
  for (let y = 0; y < picture.h; y++) {
    for (let x = 0; x < picture.w; x++) {
      const [cx, cy] = [x + dx, y + dy];
      if (picture.get(x, y) !== 0 && cx >= 0 && cy >= 0 && cx < w && cy < h) dist[cy * w + cx] = 0;
    }
  }
  const pass = (i: number, x: number, y: number, side: number) => {
    const from = (ox: number, oy: number, step: number) => {
      if (ox >= 0 && oy >= 0 && ox < w && oy < h) dist[i] = Math.min(dist[i], dist[oy * w + ox] + step);
    };
    from(x - side, y, 1);
    from(x, y - side, 1);
    from(x - side, y - side, Math.SQRT2);
    from(x + side, y - side, Math.SQRT2);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pass(y * w + x, x, y, 1);
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) pass(y * w + x, x, y, -1);
  return dist;
}

/**
 * Flames round a picture at (dx, dy), never over it: pointed tongues rise at speed px a second and fade out high px up, over an
 * edge about low px wide; in a loop they fit it in whole turns. keys go from the picture out; inner pockets stay clear.
 * up shortens them toward the bottom row (none there at 1), lean shifts px sideways per px up, power (0 to 1) shortens all.
 */
export function aura(r: Raster, picture: Raster, dx: number, dy: number, o: { low: number; high: number; up: number; lean: number; power: number; t: number; loop?: number; speed: number; seed: number; keys: number[] }): void {
  const dist = distanceFrom(picture, dx, dy, r.w, r.h);
  // its outer shape on the canvas: each row's ends, each column's top
  const [rowFirst, rowLast] = [new Int32Array(r.h).fill(r.w), new Int32Array(r.h).fill(-1)];
  const columnTop = new Int32Array(r.w).fill(r.h);
  let [top, bottom] = [r.h, -1];
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      if (dist[y * r.w + x] !== 0) continue;
      [rowFirst[y], rowLast[y], columnTop[x]] = [Math.min(rowFirst[y], x), Math.max(rowLast[y], x), Math.min(columnTop[x], y)];
      [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
    }
  }
  if (bottom < 0) return;
  // the turns gone by: a tongue's life is one; in a loop a whole number of them
  const travel = o.speed > 0 ? (o.high / o.speed) * 1000 : 0;
  const turns = o.loop && travel ? Math.max(1, Math.round(o.loop / travel)) : 0;
  const clock = !travel ? 0 : o.t / (turns ? o.loop! / turns : travel);
  // how far out each px is, as a share of what the flame or the edge allows there
  const share = new Float64Array(r.w * r.h).fill(Infinity);
  const cell = Math.max(4, o.high * 0.35);
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const d = dist[y * r.w + x];
      if (d === 0 || d > o.high || (x > rowFirst[y] && x < rowLast[y] && y > columnTop[x])) continue;
      // the edge stirs at half the tongues' pace
      const stir = 0.5 + 0.5 * Math.sin(2 * Math.PI * (2 * smoothNoise(x / cell, y / cell, o.seed + 2) + y / (cell * 2) + clock / (turns || 2)));
      const reach = Math.min(o.high, o.low * (1 + 0.35 * stir)) * o.power;
      if (d <= reach) share[y * r.w + x] = d / reach;
    }
  }
  const waver = Math.min(1.5, o.high / 8);
  /** The n-th tongue along the top (side 0) or along an end of the rows (side -1 or 1). */
  const tongue = (n: number, side: number) => {
    const seed = o.seed + 5 * side;
    const running = clock + gridValue(n, 0, seed + 1);
    const turn = Math.floor(running);
    const age = running - turn;
    const which = turns ? turn % turns : turn;
    const at = Math.round((n + 0.2 + 0.6 * gridValue(n, which, seed + 2)) * cell);
    if (at >= (side ? r.h : r.w) || (side ? rowLast[at] < 0 : columnTop[at] === r.h)) return;
    const [x, y] = side ? [side < 0 ? rowFirst[at] : rowLast[at], at] : [at, columnTop[at]];
    const height = bottom > top ? (bottom - y) / (bottom - top) : 1;
    const full = (o.low + (o.high - o.low) * (0.5 + 0.5 * gridValue(n, which, seed + 3))) * (1 - o.up * (1 - height)) * (side ? 0.6 : 1) * o.power;
    if (full <= 0) return;
    const shrunk = (1 - age) ** 0.7;
    const [length, half] = [full * shrunk, full * 0.3 * shrunk];
    const risen = o.high * o.power * age * (side ? 0.6 : 1);
    for (let up = 0; up <= length; up++) {
      const along = up / length;
      const wide = half * Math.min(1, (along + 0.15) * 3) * (1 - along);
      const middle = x + side * half * 0.5 + (o.lean + side * 0.25) * (up + risen) + waver * along * Math.sin(2 * Math.PI * (along * 0.8 - age));
      const ny = Math.round(y - risen - up);
      if (ny < 0 || ny >= r.h) continue;
      for (let nx = Math.max(0, Math.round(middle - wide)); nx <= Math.min(r.w - 1, Math.round(middle + wide)); nx++) {
        if (dist[ny * r.w + nx] === 0) continue;
        const out = Math.max(Math.abs(nx - middle) / Math.max(0.5, wide), along);
        share[ny * r.w + nx] = Math.min(share[ny * r.w + nx], Math.min(1, out) * (1 - age * 0.5) + age * 0.5);
      }
    }
  };
  for (let n = 0; n <= r.w / cell; n++) tongue(n, 0);
  for (let n = 0; n <= r.h / cell; n++) {
    tongue(n, -1);
    tongue(n, 1);
  }
  // even out the shares, so the keys lie in bands, close the holes, and leave no lone px
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      if (dist[y * r.w + x] === 0) continue;
      let [sum, near] = [0, 0];
      for (let ny = Math.max(0, y - 1); ny <= Math.min(r.h - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(r.w - 1, x + 1); nx++) {
          if (share[ny * r.w + nx] === Infinity) continue;
          sum += share[ny * r.w + nx];
          near++;
        }
      }
      if (near >= 5 || (near >= 2 && share[y * r.w + x] !== Infinity)) r.set(x, y, o.keys[Math.min(o.keys.length - 1, Math.floor((sum / near) * o.keys.length))]);
    }
  }
}

/**
 * A band of light crossing a picture at (dx, dy) on its px only, its head `done` (0 to 1) of the way from `from`, rows px long.
 * keys go dark to light; levels maps each palette key to one, so the drawing shows through. rim keys the px just outside its head.
 */
export function scan(r: Raster, picture: Raster, dx: number, dy: number, o: { from: "bottom" | "top" | "left" | "right"; done: number; rows: number; keys: number[]; levels: number[]; rim?: number }): void {
  const along = (x: number, y: number) => (o.from === "bottom" ? -y : o.from === "top" ? y : o.from === "left" ? x : -x);
  let [first, last] = [Infinity, -Infinity];
  for (let y = 0; y < picture.h; y++) {
    for (let x = 0; x < picture.w; x++) {
      if (picture.get(x, y) !== 0) [first, last] = [Math.min(first, along(x + dx, y + dy)), Math.max(last, along(x + dx, y + dy))];
    }
  }
  const head = first + o.done * (last - first + 1 + o.rows);
  const n = o.keys.length;
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const back = (head - along(x, y)) / o.rows;
      if (back <= 0 || back > 1) continue;
      const [px, py] = [x - dx, y - dy];
      const own = picture.get(px, py);
      if (own !== 0) {
        if (!ditherGone(x, y, Math.max(0, (back - 0.25) / 0.75) * 0.85)) r.set(x, y, o.keys[Math.min(n - 1, o.levels[own] + (back * o.rows <= 2 ? 1 : 0))]);
      } else if (o.rim !== undefined && back <= 0.25 && (picture.get(px + 1, py) !== 0 || picture.get(px - 1, py) !== 0 || picture.get(px, py + 1) !== 0 || picture.get(px, py - 1) !== 0)) {
        r.set(x, y, o.rim);
      }
    }
  }
}

export interface CrumbleOptions {
  at: number;
  ms: number;
  /** The side it starts on, as an angle from the picture's middle: 0 right, 90 down. */
  from: number;
  /** How uneven the front is, as a share of ms. */
  rough: number;
  clump: number;
  hold: [number, number];
  wind: [number, number];
  gust: number;
  rise: [number, number];
  gravity: number;
  life: [number, number];
  grey: number;
  /** Each px's key by its own lightness, indexed by key: what it turns to and flies as. */
  ash?: number[];
  heat: number;
  rim?: number[];
  embers?: { share: number; keys: number[] };
  cracks?: { from: [number, number]; at: number; n: number; long: number };
  falls?: { rows: number; floor: number; share: number };
  until?: number;
  seed: number;
}
interface CrumblePx {
  x: number;
  y: number;
  v: number;
  ash: number;
  i: number;
  ember: boolean;
  life: number;
  far: [number, number];
  /** When a crack reaches it. */
  lit?: number;
}
export interface Clump {
  px: CrumblePx[];
  goes: number;
  cx: number;
  cy: number;
  wind: number;
  rise: number;
  hold: number;
  spin: number;
  sway: number;
  low: boolean;
}

/** How a picture comes apart, worked out once: which px leave together and when, and how each flies. */
export function crumbleClumps(picture: Raster, dx: number, dy: number, o: CrumbleOptions): Clump[] {
  const rng = seeded(o.seed);
  const between = ([low, high]: [number, number]) => low + (high - low) * rng();
  const px: CrumblePx[] = [];
  const where = new Map<number, CrumblePx>();
  for (let y = 0; y < picture.h; y++) {
    for (let x = 0; x < picture.w; x++) {
      const v = picture.get(x, y);
      if (v === 0) continue;
      const p: CrumblePx = { x: x + dx, y: y + dy, v, ash: o.ash ? o.ash[v] : v, i: px.length, ember: !!o.embers && rng() < o.embers.share, life: between(o.life), far: [(rng() - 0.5) * 26, (rng() - 0.5) * 26] };
      px.push(p);
      where.set(y * picture.w + x, p);
    }
  }
  if (!px.length) return [];
  const [ux, uy] = [Math.cos((o.from * Math.PI) / 180), Math.sin((o.from * Math.PI) / 180)];
  const along = px.map((p) => p.x * ux + p.y * uy);
  const [low, high] = [Math.min(...along), Math.max(...along)];
  const when = px.map((p, i) => o.at + (1 - (high === low ? 1 : (along[i] - low) / (high - low))) * o.ms + o.rough * o.ms * (patchy(p.x * 0.3, p.y * 0.3, o.seed & 1023) - 0.5));
  // cracks run out from a point, and what is on them shows first and goes first
  if (o.cracks) {
    const { from, at, n, long } = o.cracks;
    for (let c = 0; c < n; c++) {
      const a = ((c + rng() * 0.5) / n) * 2 * Math.PI;
      const reach = long * (0.7 + 0.6 * rng());
      let [x, y] = from;
      const steps = Math.ceil(reach);
      for (let k = 0; k < steps; k++) {
        const bend = a + (rng() - 0.5) * 0.9;
        [x, y] = [x + Math.cos(bend), y + Math.sin(bend)];
        const p = where.get((Math.round(y) - dy) * picture.w + Math.round(x) - dx);
        if (p && Math.round(x) - dx >= 0 && Math.round(x) - dx < picture.w && p.lit === undefined) {
          p.lit = at + c * 40 + k * 8;
          when[p.i] -= 180;
        }
      }
    }
  }
  const lastRow = Math.max(...px.map((p) => p.y));
  const clumps = new Map<number, Clump>();
  const size = o.clump;
  for (const p of px) {
    const id = (Math.floor((p.x + (((p.y % size) + size) % size)) / size) + 4096) * 65536 + Math.floor(p.y / size) + 4096;
    let c = clumps.get(id);
    if (!c) clumps.set(id, (c = { px: [], goes: Infinity, cx: 0, cy: 0, wind: 0, rise: 0, hold: 0, spin: 0, sway: 0, low: false }));
    c.px.push(p);
    c.goes = Math.min(c.goes, when[p.i]);
  }
  const list = [...clumps.values()];
  for (const c of list) {
    c.cx = c.px.reduce((sum, p) => sum + p.x, 0) / c.px.length;
    c.cy = c.px.reduce((sum, p) => sum + p.y, 0) / c.px.length;
    c.wind = between(o.wind);
    c.rise = between(o.rise);
    c.hold = between(o.hold);
    c.spin = (rng() - 0.5) * 0.6;
    c.sway = rng() * 2 * Math.PI;
    const low = rng();
    c.low = !!o.falls && c.cy > lastRow - o.falls.rows && low < o.falls.share;
    if (o.until !== undefined) for (const p of c.px) p.life = Math.min(p.life, o.until - c.goes);
  }
  return list;
}

/** The picture as it stands at t, then what has left it. */
export function crumble(r: Raster, clumps: Clump[], o: CrumbleOptions, t: number): void {
  const put = (x: number, y: number, v: number) => {
    const [a, b] = [Math.round(x), Math.round(y)];
    if (a >= 0 && b >= 0 && a < r.w && b < r.h) r.set(a, b, v);
  };
  const rim = o.rim;
  const hottest = rim ? rim.length - 1 : 0;
  for (const c of clumps) {
    const left = c.goes - t;
    if (left <= 0) continue;
    for (const p of c.px) {
      if (rim && left < o.heat) put(p.x, p.y, rim[Math.min(hottest, Math.floor((1 - left / o.heat) * rim.length))]);
      else if (rim && p.lit !== undefined && t >= p.lit) put(p.x, p.y, rim[t < p.lit + 120 ? hottest : t < p.lit + 240 ? Math.max(0, hottest - 1) : 0]);
      else put(p.x, p.y, left < o.grey ? p.ash : p.v);
    }
  }
  const way = Math.sign(o.wind[0] + o.wind[1]) || -1;
  for (const c of clumps) {
    const age = t - c.goes;
    if (age < 0) continue;
    const a = age / 1000;
    const wander = Math.min(1, a * 2);
    const [gx, gy] = c.low ? [way * 6 * a, 46 * a * a] : [c.wind * a + (o.gust * a * a) / 2 + 5 * Math.sin(a * 2.6 + c.sway) * wander, -c.rise * a + (o.gravity * a * a) / 2 + 4 * Math.cos(a * 3.1 + c.sway) * wander];
    const turn = (Math.min(age, c.hold) * c.spin * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const free = Math.max(0, age - c.hold) / 1000;
    for (const p of c.px) {
      if (age >= p.life) continue;
      const u = age / p.life;
      if (u > 0.68 && mix(p.i, Math.floor(age / 80)) < (u - 0.68) / 0.32) continue;
      const [rx, ry] = [p.x - c.cx, p.y - c.cy];
      const x = c.cx + rx * cos - ry * sin + gx + p.far[0] * free + (p.ember ? way * 20 * free : 0);
      const y = c.cy + rx * sin + ry * cos + gy + p.far[1] * free - (p.ember ? 24 * free : 0);
      if (c.low && o.falls && y > o.falls.floor) continue;
      const hot = rim && age < 100 && mix(p.i, 8) < 0.45;
      put(x, y, p.ember && o.embers ? o.embers.keys[Math.min(o.embers.keys.length - 1, Math.floor(u * o.embers.keys.length))] : hot ? rim[Math.max(0, Math.min(hottest, age < 50 ? hottest - 1 : 0))] : p.ash);
    }
  }
}

/** Px between a bolt's bends. */
const BOLT_STEP = 5;

/** A zigzag line, each bend up to `jitter` px off straight. keys: core, glow beside it (4-way), then the forks (the last key). */
export function bolt(r: Raster, x0: number, y0: number, x1: number, y1: number, o: { seed: number; jitter: number; forks: number; keys: number[] }): void {
  const rnd = seeded(o.seed);
  const [dx, dy] = [x1 - x0, y1 - y0];
  const len = Math.hypot(dx, dy);
  const [nx, ny] = len > 0 ? [-dy / len, dx / len] : [0, 0];
  const n = Math.max(1, Math.round(len / BOLT_STEP));
  const joints: [number, number][] = Array.from({ length: n + 1 }, (_, i) => {
    const off = i === 0 || i === n ? 0 : (rnd() * 2 - 1) * o.jitter;
    return [Math.round(x0 + (dx * i) / n + nx * off), Math.round(y0 + (dy * i) / n + ny * off)];
  });
  const core = new Raster(r.w, r.h);
  // tiled as the canvas is, so the core wraps with the forks and rim
  core.wrap = r.wrap;
  joints.slice(1).forEach((p, i) => line(core, joints[i][0], joints[i][1], p[0], p[1], 1));
  r.clipped += core.clipped;
  const fork = o.keys[o.keys.length - 1];
  for (let k = 0; k < o.forks; k++) {
    const [ox, oy] = joints[Math.floor(rnd() * Math.max(1, n - 1)) + (n > 1 ? 1 : 0)];
    let [px, py] = [ox, oy];
    const turn = ((rnd() < 0.5 ? -1 : 1) * (25 + rnd() * 25) * Math.PI) / 180;
    const [fx, fy] = [Math.cos(turn) * dx - Math.sin(turn) * dy, Math.sin(turn) * dx + Math.cos(turn) * dy];
    // it bends as often as the main line, so it reads as a branch of it
    const reach = 0.2 + rnd() * 0.15;
    const steps = Math.max(2, Math.round((len * reach) / BOLT_STEP));
    for (let i = 1; i <= steps; i++) {
      const off = i === steps ? 0 : (rnd() * 2 - 1) * o.jitter;
      const [qx, qy] = [Math.round(ox + (fx * reach * i) / steps + nx * off), Math.round(oy + (fy * reach * i) / steps + ny * off)];
      line(r, px, py, qx, qy, fork);
      [px, py] = [qx, qy];
    }
  }
  if (o.keys.length > 1) {
    core.data.forEach((v, i) => {
      if (v === 0) return;
      const [x, y] = [i % r.w, Math.floor(i / r.w)];
      for (const [ax, ay] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (core.get(ax, ay) === 0) r.set(ax, ay, o.keys[1]);
    });
  }
  core.data.forEach((v, i) => {
    if (v !== 0) r.set(i % r.w, Math.floor(i / r.w), o.keys[0]);
  });
}
