// pose(): a split()'s layers drawn bottom to top into one picture, each moved and turned about its joint along with its parent.
// The shared layers never change, so a pose changes no other. Turns are exact by quarter turns, else RotSprite.
// Under-paint shows only as far as the pose moves a layer off its cover; beneath shows only where the layer was at rest;
// either against the clear outside takes the line key. gap: "line" keeps others' under-paint out of a layer's rest place.
import { bendRange, hang, norm } from "../core/bones.ts";
import type { SplitDef } from "../core/model.ts";
import { connected, N4, N8_ROWS } from "../core/regions.ts";
import { Raster } from "./raster.ts";
import { isQuarter, rotSpriteOnto, turnPart, type Turned } from "./rotsprite.ts";
import type { SplitCut } from "./split.ts";

// Values tuned on one character.
/** Default stripe start, in rows from the joint's row (below 0: above). */
const STRIPE_FROM = -4;
/** Default light direction on a rod's edges, [dx, dy] px: up and ahead. */
const ROD_LIT: [number, number] = [1, -1];
/**
 * Filling a limb's join at a turned cuff, px: clear px within CUFF_BEFORE of the cuff's edge and CUFF_INSET in from its corners take
 * the nearest limb px's colour in the row, at most CUFF_REACH away.
 */
const CUFF_BEFORE = 1.5;
const CUFF_INSET = 0.5;
const CUFF_REACH = 5;
/** Default sliver: a rod showing this many px or fewer is left out. */
const SLIVER_PX = 3;
/** Most redraws of the stack and lines while dropping a limb's bits. */
const BITS_ROUNDS = 4;

export interface Posed {
  img: Raster;
  /** Pixels hidden at rest that show, and clear pixels newly closed in. */
  revealed: [number, number][];
  holes: [number, number][];
  /** Attached layers touching their parent at rest but not visibly in this pose. */
  detached: { layer: string; parent: string }[];
  /** The layers moved, with their total offsets ("head 0,-2"). */
  moved: string[];
  /** Every layer's total offset (a turned layer's, of its joint). */
  offsets: Record<string, [number, number]>;
  /** The layers turned, by their total angle. */
  turns: Record<string, number>;
  /** Where each layer's pixels went: middle x, lowest row, and rest box corners moved. */
  places: Record<string, { cx: number; bottom: number; corners: [number, number][] }>;
  /** Per pixel: layer (-1 clear), kind (1 own, 2 under-paint, 3 beneath) and source pixel, for dgpx_steps. */
  drawn: { layer: Int16Array; kind: Uint8Array; from: Int32Array };
  /** Layers RotSprite turned: cropped pixels, the turn, its pivot there, its top-left here. */
  turned: { layer: string; deg: number; src: Raster; t: Turned; pivot: { x: number; y: number }; at: [number, number] }[];
  /**
   * Each bend layer: clockwise angle from straight on its parent's bone, both bones' angles from hanging, the joint, range, planted,
   * and grounded (its pixels reach within 1 px of their lowest rest row).
   */
  bends: { layer: string; parent: string; deg: number; bones: [number, number]; at: [number, number]; range: [number, number]; planted: boolean; grounded: boolean }[];
  /** Each rod: its bone as posed, width, cells drawn and shown, and whether it was dropped as a sliver. */
  rods: { layer: string; from: [number, number]; to: [number, number]; width: number; cells: number; shown: number; dropped: boolean }[];
  /** Each jointed layer: the joint as posed and the jointed layer it hangs from. */
  joints: { layer: string; parent?: string; at: [number, number] }[];
  /** Each layer: own px drawn, and how many show at the end. */
  seen: Record<string, { drawn: number; shown: number }>;
  /** Line-pass cells touching no fill: a line on a line where parts meet. */
  clumps: [number, number][];
}

/** A layer's total move: p goes to R(deg) p + m, R clockwise on screen (y down). */
interface Move {
  deg: number;
  m: [number, number];
}

/** cos and sin of deg, exact for quarter turns. */
function cosSin(deg: number): [number, number] {
  if (isQuarter(deg)) return ([[1, 0], [0, 1], [-1, 0], [0, -1]] as [number, number][])[(((Math.round(deg / 90) % 4) + 4) % 4)];
  const a = (deg * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)];
}
const turnBy = (deg: number, [x, y]: [number, number]): [number, number] => {
  const [c, s] = cosSin(deg);
  return [x * c - y * s, x * s + y * c];
};
const apply = (t: Move, p: [number, number]): [number, number] => {
  const [x, y] = turnBy(t.deg, p);
  return [x + t.m[0], y + t.m[1]];
};
const undo = (t: Move, [x, y]: [number, number]): [number, number] => turnBy(-t.deg, [x - t.m[0], y - t.m[1]]);
const still = (deg: number) => isQuarter(deg) && Math.round(deg / 90) % 4 === 0;

/** Clear pixels no 4-way path of clear pixels joins to the border. */
function enclosed(w: number, h: number, clear: (i: number) => boolean): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (clear(i)) out[i] = 1;
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (!out[i]) continue;
    out[i] = 0;
    const [x, y] = [i % w, Math.floor(i / w)];
    for (const [dx, dy] of N4) if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h) stack.push((y + dy) * w + x + dx);
  }
  return out;
}

/** Each layer's total move: its own (turned about its joint, then moved), then its parents'. */
function movesOf(def: SplitDef, own: Map<string, [number, number, number]>): Move[] {
  const index = new Map(def.layers.map((l, i) => [l.name, i]));
  const parent = def.layers.map((l) => (typeof l.attach === "string" ? index.get(l.attach)! : -1));
  const joint = (i: number) => def.layers[i].joint as [number, number];
  const moves: Move[] = [];
  const total = (i: number): Move => {
    if (moves[i]) return moves[i];
    const [dx, dy, a] = own.get(def.layers[i].name) ?? [0, 0, 0];
    let o: Move = { deg: 0, m: [dx, dy] };
    if (!still(a)) {
      const [jx, jy] = turnBy(a, joint(i));
      o = { deg: a, m: [joint(i)[0] - jx + dx, joint(i)[1] - jy + dy] };
    }
    if (parent[i] < 0) return (moves[i] = o);
    const p = total(parent[i]);
    const [mx, my] = turnBy(p.deg, o.m);
    return (moves[i] = { deg: p.deg + o.deg, m: [mx + p.m[0], my + p.m[1]] });
  };
  for (let i = 0; i < def.layers.length; i++) total(i);
  return moves;
}

/** Each layer's total angle: its own plus its parents'. */
export const turnsInAll = (def: SplitDef, own: Map<string, [number, number, number]>) => movesOf(def, own).map((m) => m.deg);
/** How far angle a is from b, clockwise, in (-180, 180]. */
export const angleGap = (a: number, b: number) => norm(a - b);

/** The clockwise turn that takes the direction of u to that of v. */
const turnFrom = ([ux, uy]: [number, number], [vx, vy]: [number, number]) => (Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * 180) / Math.PI;
/** The clockwise angle at a joint from straight on the parent's bone (up) to the layer's (own). */
const bendOf = (up: [number, number], own: [number, number]) => norm(hang(own) - hang(up));

/** A rod's draw options a pose sets: run past its ends, start (false: none), hem (false: none). */
export interface RodOver {
  past?: [number, number];
  start?: false | "line";
  hem?: false | number;
}

/** How a rod is drawn: width, keys, px past its joint and end, start and shape. */
interface RodDraw {
  width: number;
  keys: number[];
  past: [number, number];
  start?: "line" | { keys: number[]; keep: number };
  /** turned: a shade column on that side; hide: turned anyway, then given the rod's key, so the outline doesn't change */
  stripe?: { key: number; side: "left" | "right"; hide?: boolean };
  shape?: "turned" | "round" | "rows";
  line?: number;
  /** rows: no rod hangs from it, so its last row keeps its width */
  end?: boolean;
}

/**
 * A rod drawn by rows: `width` px per row centred on the bone, one more when the slant thins it by 0.6 px or more.
 * Past 45 degrees from upright it fills columns of width + 1 instead. Keys run across from its left.
 */
function rowsCells(J: [number, number], E: [number, number], d: RodDraw, w: number, h: number): [number, number][] {
  const out = new Map<number, number>();
  const [vx, vy] = [E[0] - J[0], E[1] - J[1]];
  const down = vy >= 0;
  const from = down ? J[1] - d.past[0] : E[1] - d.past[1];
  const to = down ? E[1] + d.past[1] : J[1] + d.past[0];
  const th = Math.atan2(Math.abs(vx), Math.abs(vy));
  const key = (i: number, n: number) => d.keys[Math.min(d.keys.length - 1, Math.floor((i * d.keys.length) / n))];
  const set = (x: number, y: number, v: number) => {
    if (x >= 0 && y >= 0 && x < w && y < h) out.set(y * w + x, v);
  };
  if (th <= Math.PI / 4 + 1e-12) {
    const n0 = d.width * (1 - Math.cos(th)) > 0.6 ? d.width + 1 : d.width;
    // the last row whose middle is at or before `to`, allowing float noise
    const last = Math.floor(to - 0.5 + 1e-9);
    for (let y = Math.ceil(from - 0.5); y <= last; y++) {
      const n = d.end && y === last ? d.width : n0;
      const x0 = Math.round(J[0] + ((y + 0.5 - J[1]) / (Math.abs(vy) < 1e-12 ? 1e-12 : vy)) * vx - n / 2);
      for (let i = 0; i < n; i++) set(x0 + i, y, key(i, n));
    }
  } else {
    const n = d.width + 1;
    const [xa, xb] = [Math.min(J[0], E[0]) - 0.5, Math.max(J[0], E[0]) + 0.5];
    for (let x = Math.ceil(xa - 0.5); x + 0.5 <= xb; x++) {
      const y0 = Math.round(J[1] + ((x + 0.5 - J[0]) / vx) * vy - n / 2);
      for (let i = 0; i < n; i++) if (y0 + i >= from - 0.5 && y0 + i + 0.5 <= to) set(x, y0 + i, key(i, n));
    }
  }
  return [...out];
}

/**
 * A rod's cells from J to E, extended past[0] before J and past[1] past E (negative: short): `width` px across, with round ends.
 * Keys run across from its left as it hangs. start "line": only the px within 1 before J, in the line key.
 */
function capsule(J: [number, number], E: [number, number], d: RodDraw, w: number, h: number): [number, number][] {
  const { width, keys, past } = d;
  const [ex, ey] = [E[0] - J[0], E[1] - J[1]];
  const len = Math.hypot(ex, ey);
  const [ux, uy] = len > 1e-9 ? [ex / len, ey / len] : [0, 1];
  const r = width / 2;
  const [a0, a1] = [-past[0], len + past[1]];
  const [A, B] = [[ux * a0, uy * a0], [ux * a1, uy * a1]];
  const out: [number, number][] = [];
  const reach = Math.max(Math.abs(a0), Math.abs(a1)) + r + 1;
  const [x0, x1] = [Math.max(0, Math.floor(J[0] - reach)), Math.min(w - 1, Math.ceil(J[0] + reach))];
  const [y0, y1] = [Math.max(0, Math.floor(J[1] - reach)), Math.min(h - 1, Math.ceil(J[1] + reach))];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const [cx, cy] = [x + 0.5 - J[0], y + 0.5 - J[1]];
      const along = cx * ux + cy * uy;
      const s = ux * cy - uy * cx;
      // round: every px within width / 2 of the segment, edge included
      const round = d.shape === "round";
      const body = along >= a0 && along <= a1 && (round ? Math.abs(s) <= r + 1e-9 : s >= -r - 1e-9 && s < r - 1e-9);
      const end = (px: number, py: number) => (round ? Math.hypot(cx - px, cy - py) <= r + 1e-9 : Math.hypot(cx - px, cy - py) < r - 1e-9);
      if (!body && !end(A[0], A[1]) && !end(B[0], B[1])) continue;
      if (d.start === "line" && along < 0) {
        if (along >= -1 && d.line) out.push([y * w + x, d.line]);
        continue;
      }
      out.push([y * w + x, keys[Math.min(keys.length - 1, Math.max(0, Math.floor(((r - s) / width) * keys.length)))]]);
    }
  }
  return out;
}

/**
 * shape "turned": a rod drawn upright, then turned to its bone by RotSprite about its joint, so its edges step evenly.
 * The joint sits on a pixel edge for even widths, a pixel middle for odd. Keys run across by column.
 */
function turnedCapsule(J: [number, number], E: [number, number], d: RodDraw, w: number, h: number): [number, number][] {
  const { width, keys, past } = d;
  const [ex, ey] = [E[0] - J[0], E[1] - J[1]];
  const len = Math.hypot(ex, ey);
  const r = width / 2;
  const gw = 2 * Math.ceil(r + 2);
  const P = { x: gw / 2 + (width % 2 ? 0.5 : 0), y: Math.ceil(Math.max(0, past[0]) + r + 2) };
  const gh = Math.ceil(P.y + len + Math.max(0, past[1]) + r + 2);
  const up = new Raster(gw, gh);
  // start: { keys, keep }: rows before the joint take keys[0], keys[1], ... the last key; only `keep` rows survive the turn
  const band = typeof d.start === "object" ? d.start : undefined;
  const key = (x: number) => keys[Math.min(keys.length - 1, Math.max(0, Math.floor(((x + 0.5 - (P.x - r)) / width) * keys.length)))];
  // a hidden stripe's px and the rod's own key there
  const plain = new Map<number, number>();
  for (let y = 0; y < gh; y++) {
    const cy = y + 0.5;
    const ty = Math.max(P.y - past[0], Math.min(P.y + len + past[1], cy));
    const xs: number[] = [];
    for (let x = 0; x < gw; x++) if (Math.hypot(x + 0.5 - P.x, cy - ty) <= r + 1e-9) xs.push(x);
    for (const x of xs) {
      if (d.start === "line" && cy < P.y) {
        if (cy >= P.y - 1 && d.line) up.data[y * gw + x] = d.line;
        continue;
      }
      if (band && cy < P.y) {
        const row = Math.floor(P.y - cy);
        up.data[y * gw + x] = band.keys[Math.min(band.keys.length - 1, row)];
        continue;
      }
      up.data[y * gw + x] = key(x);
    }
    // stripe: each row's end px on that side, except start rows; hidden ones get the rod's key after the turn
    if (d.stripe && xs.length && (cy >= P.y || !d.start)) {
      const x = d.stripe.side === "right" ? xs[xs.length - 1] : xs[0];
      up.data[y * gw + x] = d.stripe.key;
      if (d.stripe.hide) plain.set(y * gw + x, key(x));
    }
  }
  const out = rotSpriteOnto(up, len > 1e-9 ? hang([ex, ey]) : 0, P, { x: J[0], y: J[1] }, w, h);
  return out
    .filter(([, , s]) => !band || Math.floor(P.y - (Math.floor(s / gw) + 0.5)) < band.keep)
    .map(([i, v, s]) => [i, v === d.stripe?.key && plain.has(s) ? plain.get(s)! : v] as [number, number]);
}

/** A picture's part that stretches between its joint and the rest of it. */
export interface Stretch {
  /** per row, the x range of the stretching part's px */
  cells: Record<string, [number, number]>;
  /** the first row of the rest (the elbow), which moves whole */
  elbow: number;
  /** the side whose line shows, kept even */
  edge: "left" | "right";
}

/**
 * `src` with the rest moved by [dx, dy] and the stretching part redrawn between the fixed joint and the rest: rows repeated or
 * removed where its showing line stays most even, and dx spread over the row boundaries with the smallest steps.
 */
export function stretchPicture(src: Raster, o: Stretch, dx: number, dy: number): Raster {
  const [W, H] = [src.w, src.h];
  const img = new Raster(W, H);
  const sleeve = new Map(Object.entries(o.cells).map(([k, v]) => [Number(k), v] as [number, [number, number]]));
  const rows = [...sleeve.keys()];
  const [s0, s1] = [Math.min(...rows), o.elbow - 1];
  const masked = (x: number, y: number) => sleeve.has(y) && x >= sleeve.get(y)![0] && x <= sleeve.get(y)![1];
  const inSleeve = (x: number, y: number) => y <= s1 && masked(x, y);
  const copy = (sx: number, sy: number, tx: number, ty: number) => {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
    const v = src.get(sx, sy);
    if (v) img.set(tx, ty, v);
  };
  const line = (y: number) => {
    const xs = [...Array(W).keys()].filter((x) => masked(x, y) && src.get(x, y));
    return o.edge === "left" ? Math.min(...xs) : Math.max(...xs);
  };
  const rowsOf = [...Array(Math.max(0, s1 - s0 + 1)).keys()].map((i) => s0 + i);
  for (let u = 0; u < Math.abs(dy); u++) {
    if (dy > 0) {
      const longest = (rs: number[]) => {
        const e = [...rs.map(line), line(o.elbow)];
        let [run, most] = [1, 1];
        for (let i = 1; i < e.length; i++) {
          run = e[i] === e[i - 1] ? run + 1 : 1;
          most = Math.max(most, run);
        }
        return most;
      };
      const mid = rowsOf.length / 2;
      let at = 1;
      for (let i = 1; i < rowsOf.length; i++) {
        const a = [...rowsOf.slice(0, i + 1), ...rowsOf.slice(i)];
        const b = [...rowsOf.slice(0, at + 1), ...rowsOf.slice(at)];
        if (longest(a) < longest(b) || (longest(a) === longest(b) && Math.abs(i - mid) < Math.abs(at - mid))) at = i;
      }
      // with one row, only the top row can repeat
      at = Math.min(at, rowsOf.length - 1);
      rowsOf.splice(at, 0, rowsOf[at]);
    } else if (rowsOf.length > 1) {
      const next = (i: number) => (i + 1 < rowsOf.length ? line(rowsOf[i + 1]) : line(o.elbow));
      let best = 1;
      for (let i = 1; i < rowsOf.length; i++) if (Math.abs(next(i) - line(rowsOf[i - 1])) < Math.abs(next(best) - line(rowsOf[best - 1]))) best = i;
      rowsOf.splice(best, 1);
    }
  }
  const n = rowsOf.length;
  const steps = rowsOf.map((r, i) => (i + 1 < n ? line(rowsOf[i + 1]) : line(o.elbow)) - line(r));
  const inc = new Array<number>(n).fill(0);
  const sgn = Math.sign(dx);
  for (let u = 0; u < Math.abs(dx); u++) {
    let best = 0;
    for (let b = 1; b < n; b++) if (Math.abs(steps[b] + sgn) < Math.abs(steps[best] + sgn)) best = b;
    if (Math.abs(steps[best] + sgn) >= 2) best = 0;
    steps[best] += sgn;
    inc[best] += sgn;
  }
  rowsOf.forEach((sy, t) => {
    const share = inc.slice(0, t).reduce((a, v) => a + v, 0);
    for (let x = 0; x < W; x++) if (inSleeve(x, sy)) copy(x, sy, x + share, s0 + t);
  });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!inSleeve(x, y)) copy(x, y, x + dx, y + dy);
  return img;
}

/** A reach: the layer's joint at its rest place moved by `to`, the layer at total angle `turn`. */
export interface Reach {
  to: [number, number];
  turn: number;
  /** the two layers above in one straight line, the middle joint at its rest share of the way */
  straight?: boolean;
  /** the middle joint at its rest place moved by [dx, dy] */
  via?: [number, number];
}

/**
 * The own angles for a reach: the two jointed layers above (thigh, shin) turn so the layer's joint lands on its rest place moved
 * by `to`, keeping their rest lengths. The middle joint bends the way its bend range allows, else nearer its rest bend; one
 * straight at rest needs a bend range. Out of reach by more than 0.5 px is an error.
 */
export function reachTurns(def: SplitDef, own: Map<string, [number, number, number]>, layer: string, r: Reach): { turns: [string, number][]; moves?: [string, [number, number]][] } | { error: string; hint?: string } {
  const index = new Map(def.layers.map((l, i) => [l.name, i]));
  const up = (i: number) => (i >= 0 && typeof def.layers[i].attach === "string" ? index.get(def.layers[i].attach as string)! : -1);
  const li = index.get(layer)!;
  const [pi, gi] = [up(li), up(up(li))];
  const J = (i: number) => (i >= 0 ? (def.layers[i].joint as [number, number] | undefined) : undefined);
  const [A0, K0, H0] = [J(li), J(pi), J(gi)];
  if (!A0 || !K0 || !H0) {
    return { error: `'${layer}' reaches, but a reach turns the two layers above it about their joints: it needs a joint, and to hang from a layer with one that hangs from another with one (a foot on a shin on a thigh)`, hint: `chain: ${[li, pi, gi].filter((i) => i >= 0).map((i) => `'${def.layers[i].name}'${J(i) ? " (joint)" : " (no joint)"}`).join(" on ")}` };
  }
  const [mid, top] = [def.layers[pi].name, def.layers[gi].name];
  // the top layer may move (its own [dx, dy]), never turn: its turn is the reach's
  const still = new Map(own);
  for (const name of [top, mid, layer]) still.set(name, [...((own.get(name) ?? [0, 0, 0]).slice(0, 2) as [number, number]), 0]);
  const moves = movesOf(def, still);
  const H = apply(moves[gi], H0);
  const T: [number, number] = [A0[0] + r.to[0], A0[1] + r.to[1]];
  const [L1, L2] = [Math.hypot(K0[0] - H0[0], K0[1] - H0[1]), Math.hypot(A0[0] - K0[0], A0[1] - K0[1])];
  const d = Math.hypot(T[0] - H[0], T[1] - H[1]);
  // straight: both turn onto the line to the place, joints moved along it (middle at its rest share), so rods change length
  if (r.straight) {
    if (d < 1e-9) return { error: `'${layer}' reaches straight, but the place is on '${top}''s joint` };
    const dir: [number, number] = [(T[0] - H[0]) / d, (T[1] - H[1]) / d];
    const share = L1 / (L1 + L2);
    const sTop = turnFrom([K0[0] - H0[0], K0[1] - H0[1]], dir);
    const sMid = turnFrom([A0[0] - K0[0], A0[1] - K0[1]], dir);
    const dMid = share * d - L1;
    const dEnd = (1 - share) * d - L2;
    return {
      turns: [[top, norm(sTop - moves[gi].deg)], [mid, norm(sMid - sTop)], [layer, norm(r.turn - sMid)]],
      moves: [[mid, turnBy(-sTop, [dir[0] * dMid, dir[1] * dMid])], [layer, turnBy(-sMid, [dir[0] * dEnd, dir[1] * dEnd])]],
    };
  }
  // via: the middle joint placed at rest + via, both layers turned through it, rods changing length; the bend range is not applied
  if (r.via) {
    const V: [number, number] = [K0[0] + r.via[0], K0[1] + r.via[1]];
    const [d1, d2] = [Math.hypot(V[0] - H[0], V[1] - H[1]), Math.hypot(T[0] - V[0], T[1] - V[1])];
    if (d1 < 1e-9 || d2 < 1e-9) return { error: `'${layer}' reaches via [${r.via.join(", ")}], but '${mid}''s joint would be on ${d1 < 1e-9 ? `'${top}''s joint` : "the place"}` };
    const [u1, u2]: [number, number][] = [[(V[0] - H[0]) / d1, (V[1] - H[1]) / d1], [(T[0] - V[0]) / d2, (T[1] - V[1]) / d2]];
    const sTop = turnFrom([K0[0] - H0[0], K0[1] - H0[1]], u1);
    const sMid = turnFrom([A0[0] - K0[0], A0[1] - K0[1]], u2);
    return {
      turns: [[top, norm(sTop - moves[gi].deg)], [mid, norm(sMid - sTop)], [layer, norm(r.turn - sMid)]],
      moves: [[mid, turnBy(-sTop, [u1[0] * (d1 - L1), u1[1] * (d1 - L1)])], [layer, turnBy(-sMid, [u2[0] * (d2 - L2), u2[1] * (d2 - L2)])]],
    };
  }
  const from = `its joint would be ${d.toFixed(1)} px from '${top}''s joint (${+H[0].toFixed(2)}, ${+H[1].toFixed(2)})`;
  if (d > L1 + L2 + 0.5) return { error: `'${layer}' can't reach [${r.to.join(", ")}]: ${from}, and '${top}' and '${mid}' reach ${(L1 + L2).toFixed(1)} px (${L1.toFixed(1)} and ${L2.toFixed(1)})`, hint: "reach nearer, or move what they hang from toward it" };
  if (d < Math.abs(L1 - L2) - 0.5 || d < 1e-9) return { error: `'${layer}' can't reach [${r.to.join(", ")}]: ${from}, nearer than '${top}' and '${mid}' fold (${Math.abs(L1 - L2).toFixed(1)} px)`, hint: "reach farther, or move what they hang from away from it" };
  const dd = Math.min(L1 + L2, Math.max(Math.abs(L1 - L2), d));
  const base = Math.atan2(T[1] - H[1], T[0] - H[0]);
  const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * dd))));
  const rest = bendOf([K0[0] - H0[0], K0[1] - H0[1]], [A0[0] - K0[0], A0[1] - K0[1]]);
  const range = bendRange(def, def.layers[pi].name);
  const ways = [1, -1].map((s) => {
    const K: [number, number] = [H[0] + L1 * Math.cos(base + s * a), H[1] + L1 * Math.sin(base + s * a)];
    const [thigh, shin]: [number, number][] = [[K[0] - H[0], K[1] - H[1]], [T[0] - K[0], T[1] - K[1]]];
    const bend = bendOf(thigh, shin);
    const off = range ? Math.max(0, range[0] - bend, bend - range[1]) : 0;
    return { thigh, shin, bend, off };
  });
  if (!range && Math.abs(rest) < 0.5 && Math.abs(ways[0].bend - ways[1].bend) > 0.5) {
    return { error: `'${layer}' reaches, but '${mid}' is straight at rest, so it isn't known which way it bends`, hint: `give split '${def.name}' layer '${mid}' bend: [least, most] degrees, clockwise from straight (a right-facing knee bends forward: [0, 150])` };
  }
  const [way] = ways.sort((p, q) => p.off - q.off || Math.abs(p.bend - rest) - Math.abs(q.bend - rest));
  const tTop = turnFrom([K0[0] - H0[0], K0[1] - H0[1]], way.thigh);
  const tMid = turnFrom([A0[0] - K0[0], A0[1] - K0[1]], way.shin);
  return { turns: [[top, norm(tTop - moves[gi].deg)], [mid, norm(tMid - tTop)], [layer, norm(r.turn - tMid)]] };
}

/**
 * `own`: each layer's own [dx, dy, deg] (clockwise about its joint, at pixel edges); `beneath`: the picture under a layer;
 * `line`: the key for under-paint and beneath against the outside, and for gap: "line" cells beside fill not in `edge`.
 */
export function composePose(cut: SplitCut, def: SplitDef, own: Map<string, [number, number, number]>, beneath: (layer: number) => Raster | undefined, line: number | undefined, edge: Set<number>, pictures: Map<number, Raster> = new Map(), turnedAbout: Map<number, [number, number]> = new Map(), rodKeys: Map<number, number[]> = new Map(), stretchBy: Map<number, [number, number]> = new Map(), noStripe: Set<number> = new Set(), rodOver: Map<number, RodOver> = new Map()): Posed {
  const base = poseState(cut, def, own, beneath, line, edge, pictures, turnedAbout, rodKeys, stretchBy, noStripe, rodOver);
  const withRods = rodsAt(base);
  rodRows(withRods);
  rodEdges(withRods);
  const buffered = stackBuffers(withRods);
  rodCuffs(buffered);
  const stacked = stackPass(buffered);
  const s = linePass(stacked);
  bitsPass(s);
  seamPass(s);
  closePass(s);
  knobsPass(s);
  piecesPass(s);
  lastCleanups(s);
  const holes = newHoles(s);
  const detached = detachedLayers(s);
  const { offsets, turns, places, moved } = layerPlaces(s);
  const bends = layerBends(s, places);
  const rods = rodNotes(s, places);
  const joints = jointNotes(s);
  const { seenBy, clumps } = seenAndClumps(s);
  const { img, revealed, top, kind, from, turned } = s;
  return { img, revealed, holes, detached, moved, offsets, turns, places, drawn: { layer: top, kind, from }, turned, bends, rods, joints, seen: seenBy, clumps };
}

// composePose's passes share one state object made by poseState, grown by passes that make what later ones read.

/** composePose's arguments, the split's tables and moves, and the picture with who drew each pixel and how. */
type PoseState = ReturnType<typeof poseState>;
type WithRods = ReturnType<typeof rodsAt>;
type Buffered = ReturnType<typeof stackBuffers>;
type Stacked = ReturnType<typeof stackPass>;
type Lined = ReturnType<typeof linePass>;

function poseState(cut: SplitCut, def: SplitDef, own: Map<string, [number, number, number]>, beneath: (layer: number) => Raster | undefined, line: number | undefined, edge: Set<number>, pictures: Map<number, Raster>, turnedAbout: Map<number, [number, number]>, rodKeys: Map<number, number[]>, stretchBy: Map<number, [number, number]>, noStripe: Set<number>, rodOver: Map<number, RodOver>) {
  const { w, h } = cut.layers[0].raster;
  const n = cut.layers.length;
  const index = new Map(def.layers.map((l, i) => [l.name, i]));
  const parent = def.layers.map((l) => (typeof l.attach === "string" ? index.get(l.attach)! : -1));
  const ownOf = (i: number) => own.get(def.layers[i].name) ?? [0, 0, 0];
  const joint = (i: number) => def.layers[i].joint as [number, number];
  const moves = movesOf(def, own);
  // a turned layer's pivot: its own joint if it turns, else its parent's
  const pivotOf = (i: number): [number, number] => (!still(ownOf(i)[2]) ? joint(i) : parent[i] >= 0 ? pivotOf(parent[i]) : [w / 2, h / 2]);
  const at = (t: Move, i: number): [number, number] => {
    const [x, y] = apply(t, [(i % w) + 0.5, Math.floor(i / w) + 0.5]);
    return [Math.floor(x), Math.floor(y)];
  };

  /** Each drawn pixel of `r` moved by `t`, with its source pixel; turned as a cropped part about `pivot`. Returns the turn. */
  const place = (r: Raster, t: Move, pivot: [number, number], each: (x: number, y: number, v: number, i: number) => void, exact = false) => {
    if (still(t.deg)) {
      for (let i = 0; i < w * h; i++) if (r.data[i]) each(...at(t, i), r.data[i], i);
      return undefined;
    }
    let [x0, y0, x1, y1] = [w, h, -1, -1];
    r.data.forEach((v, i) => {
      if (!v) return;
      const [x, y] = [i % w, Math.floor(i / w)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    });
    if (x1 < 0) return undefined;
    // crop with a clear px all round: Scale2x repeats edge px, so a tight crop loses outline px
    [x0, y0] = [x0 - 1, y0 - 1];
    const part = new Raster(x1 - x0 + 2, y1 - y0 + 2);
    for (let y = 1; y < part.h - 1; y++) part.data.set(r.data.subarray((y + y0) * w + x0 + 1, (y + y0) * w + x1 + 1), y * part.w + 1);
    const local = { x: pivot[0] - x0, y: pivot[1] - y0 };
    const t2 = turnPart(part, t.deg, local);
    const [px, py] = apply(t, pivot);
    const top: [number, number] = [Math.round(px - t2.pivot.x), Math.round(py - t2.pivot.y)];
    const fromPart = (s: number) => (Math.floor(s / part.w) + y0) * w + (s % part.w) + x0;
    if (exact && !t2.exact) {
      // exact: sampled at its exact place, as a rod is drawn
      for (const [i, v, s] of rotSpriteOnto(part, t.deg, local, { x: px, y: py }, w, h)) each(i % w, Math.floor(i / w), v, fromPart(s));
    } else {
      t2.img.data.forEach((v, k) => {
        const s = t2.from[k];
        if (!v || s < 0) return;
        each(top[0] + (k % t2.img.w), top[1] + Math.floor(k / t2.img.w), v, fromPart(s));
      });
    }
    return { part, origin: [x0, y0] as [number, number], t: t2, pivot: local, at: top };
  };

  // turnAt: the drawing turns about that point (RotSprite keeps it in place), then moves with its joint
  const spunAt = (li: number): [number, number] | undefined => {
    const ta = def.layers[li].turnAt as [number, number] | undefined;
    return ta && !still(moves[li].deg) ? ta : undefined;
  };
  const spun = (li: number, ta: [number, number]): Move => {
    const [jx, jy] = apply(moves[li], joint(li));
    const [rx, ry] = turnBy(moves[li].deg, ta);
    return { deg: moves[li].deg, m: [jx - joint(li)[0] + ta[0] - rx, jy - joint(li)[1] + ta[1] - ry] };
  };

  const img = new Raster(w, h);
  // per pixel: the top layer, and how: 1 own, 2 under-paint, 3 beneath
  const top = new Int16Array(w * h).fill(-1);
  const kind = new Uint8Array(w * h);
  const from = new Int32Array(w * h).fill(-1);
  // a gap: "line" layer's rest place takes no under-paint
  const gaps = def.layers.map((l) => l.gap === "line");
  const put = (x: number, y: number, v: number, li: number, k: number, i: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    if (k === 2 && cut.owner[y * w + x] >= 0 && gaps[cut.owner[y * w + x]]) return;
    img.data[y * w + x] = v;
    top[y * w + x] = li;
    kind[y * w + x] = k;
    from[y * w + x] = i;
  };
  const turned: Posed["turned"] = [];
  return { cut, def, beneath, line, edge, pictures, turnedAbout, rodKeys, stretchBy, noStripe, rodOver, w, h, n, index, parent, joint, moves, pivotOf, at, place, spunAt, spun, img, top, kind, from, gaps, put, turned };
}

/** The rods drawn by rule along their bones as posed (fill only). */
function rodsAt(s: PoseState) {
  const { cut, def, line, pictures, rodKeys, noStripe, rodOver, w, h, parent, joint, moves } = s;
  const rodAt = def.layers.map((l, li) => {
    // a pose may give a rod its own keys
    const keys = cut.rods?.[li] ? rodKeys.get(li) ?? cut.rods[li] : undefined;
    // a picture the pose gives a rod layer replaces the rod
    if (!keys || pictures.has(li)) return undefined;
    const kid = def.layers.findIndex((_, ki) => parent[ki] === li && def.layers[ki].joint !== undefined);
    const [J, E] = [apply(moves[li], joint(li)), kid >= 0 ? apply(moves[kid], joint(kid)) : apply(moves[li], l.tip as [number, number])];
    const o = l.rod as { width: number; past?: [number, number]; start?: "line" | { keys: string; keep?: number }; shape?: "turned" | "round" | "rows"; stripe?: { side: "left" | "right" } };
    const ov = rodOver.get(li);
    const st = ov?.start === false ? undefined : ov?.start === "line" ? "line" : typeof o.start === "object" ? { keys: cut.startKeys![li]!, keep: o.start.keep ?? Infinity } : o.start;
    // a turned rod's stripe is drawn upright (rows: in rodRows); a pose may hide it
    const stripe = o.shape === "turned" && o.stripe && cut.stripes?.[li] !== undefined ? { key: cut.stripes[li]!, side: o.stripe.side, hide: noStripe.has(li) } : undefined;
    const d: RodDraw = { width: o.width, keys, past: ov?.past ?? o.past ?? [0, 0], start: st, stripe, shape: o.shape, line, end: kid < 0 || def.layers[kid].rod === undefined };
    return { J, E, width: o.width, cells: (o.shape === "turned" ? turnedCapsule : o.shape === "rows" ? rowsCells : capsule)(J, E, d, w, h) };
  });
  return Object.assign(s, { rodAt });
}

/** A limb drawn by rows: hem, even, stripe and cut. */
function rodRows(s: WithRods): void {
  const { cut, def, noStripe, rodOver, w, h, parent, joint, moves, rodAt } = s;
  // in order: even fills one-row notches then pulls in one-row bumps in the side lines; stripe puts its key on each row's end px
  // from the joint row + from to the next joint or `rows` rows; cut drops px above that row, moved with the limb's top joint
  {
    const limbOf = (li: number): number => (parent[li] >= 0 && rodAt[parent[li]] ? limbOf(parent[li]) : li);
    const limbs = new Map<number, number[]>();
    rodAt.forEach((r, li) => {
      if (r) limbs.set(limbOf(li), [...(limbs.get(limbOf(li)) ?? []), li]);
    });
    const ro = (li: number) => def.layers[li].rod as { even?: boolean; stripe?: { key: string; side: "left" | "right"; from?: number; rows?: number }; cut?: number; hem?: number };
    // hem: drop its run before its joint above that row, moved with its joint
    rodAt.forEach((r, li) => {
      const ov = rodOver.get(li);
      const hem = r ? (ov?.hem === false ? undefined : ov?.hem ?? ro(li).hem) : undefined;
      if (!r || hem === undefined) return;
      const dy = r.J[1] - joint(li)[1];
      const L = Math.hypot(r.E[0] - r.J[0], r.E[1] - r.J[1]) || 1;
      const [ux, uy] = [(r.E[0] - r.J[0]) / L, (r.E[1] - r.J[1]) / L];
      r.cells = r.cells.filter(([i]) => {
        const [x, y] = [i % w, Math.floor(i / w)];
        return !(y < hem + dy && (x + 0.5 - r.J[0]) * ux + (y + 0.5 - r.J[1]) * uy < 0);
      });
    });
    for (const [top, members] of limbs) {
      if (!members.some((li) => ro(li).even || (ro(li).stripe && (def.layers[li].rod as { shape?: string }).shape !== "turned") || ro(li).cut !== undefined)) continue;
      const own = new Map<number, [number, number]>(); // px -> [rod, key]
      for (const li of members) for (const [i, v] of rodAt[li]!.cells) own.set(i, [li, v]);
      const spans = () => {
        const sp: ([number, number] | null)[] = new Array(h).fill(null);
        for (const i of own.keys()) {
          const [x, y] = [i % w, Math.floor(i / w)];
          const s0 = sp[y];
          sp[y] = s0 ? [Math.min(s0[0], x), Math.max(s0[1], x)] : [x, x];
        }
        return sp;
      };
      if (members.some((li) => ro(li).even)) {
        let sp = spans();
        for (let y = 1; y < h - 1; y++) {
          const [a, b, c] = [sp[y - 1], sp[y], sp[y + 1]];
          if (!a || !b || !c) continue;
          const fill = (x0: number, x1: number, edge: number) => {
            const e = own.get(y * w + edge)!;
            for (let x = x0; x <= x1; x++) if (!own.has(y * w + x)) own.set(y * w + x, e);
          };
          if (b[1] < a[1] && b[1] < c[1]) fill(b[1] + 1, Math.min(a[1], c[1]), b[1]);
          if (b[0] > a[0] && b[0] > c[0]) fill(Math.max(a[0], c[0]), b[0] - 1, b[0]);
        }
        sp = spans();
        for (let y = 1; y < h - 1; y++) {
          const [a, b, c] = [sp[y - 1], sp[y], sp[y + 1]];
          if (!a || !b || !c) continue;
          if (b[1] > a[1] && b[1] > c[1]) for (let x = Math.max(a[1], c[1]) + 1; x <= b[1]; x++) own.delete(y * w + x);
          if (b[0] < a[0] && b[0] < c[0]) for (let x = b[0]; x < Math.min(a[0], c[0]); x++) own.delete(y * w + x);
        }
      }
      for (const li of members) {
        const st = ro(li).stripe;
        if (!st || noStripe.has(li) || (def.layers[li].rod as { shape?: string }).shape === "turned") continue;
        const kid = def.layers.findIndex((_, ki) => parent[ki] === li && def.layers[ki].joint !== undefined);
        const [J, E] = [rodAt[li]!.J, kid >= 0 ? apply(moves[kid], joint(kid)) : rodAt[li]!.E];
        const sp = spans();
        const v = cut.stripes?.[li];
        if (v === undefined) continue;
        for (let y = Math.ceil(J[1] + (st.from ?? STRIPE_FROM) - 1e-9); y < Math.min(E[1], J[1] + (st.rows ?? Infinity)); y++) {
          const s0 = y >= 0 && y < h ? sp[y] : null;
          if (!s0) continue;
          const i = y * w + (st.side === "right" ? s0[1] : s0[0]);
          own.set(i, [own.get(i)![0], v]);
        }
      }
      const cutAt = members.map((li) => ro(li).cut).find((c) => c !== undefined);
      if (cutAt !== undefined) {
        const dy = apply(moves[top], joint(top))[1] - joint(top)[1];
        for (const i of [...own.keys()]) if (Math.floor(i / w) < cutAt + dy) own.delete(i);
      }
      for (const li of members) rodAt[li]!.cells = [...own].filter(([, [r]]) => r === li).map(([i, [, v]]) => [i, v] as [number, number]);
    }
  }
}

/** A limb with a round rod made one shape, and its shade and light edges. */
function rodEdges(s: WithRods): void {
  const { cut, def, w, h, parent, rodAt } = s;
  // round: fill clear px held on 3 or 4 sides by the limb; shade/light keys go on edges facing away from/toward lit
  {
    const limbOf = (li: number): number => (parent[li] >= 0 && rodAt[parent[li]] ? limbOf(parent[li]) : li);
    const limbs = new Map<number, number[]>();
    rodAt.forEach((r, li) => {
      if (!r) return;
      const k = limbOf(li);
      limbs.set(k, [...(limbs.get(k) ?? []), li]);
    });
    const opt = (li: number) => def.layers[li].rod as { shape?: string; lit?: [number, number] };
    for (const members of limbs.values()) {
      const round = members.some((li) => opt(li).shape === "round");
      const edged = members.filter((li) => cut.rodEdges?.[li]);
      if (!round && !edged.length) continue;
      const owner = new Map<number, number>();
      const value = new Map<number, number>();
      for (const li of members) for (const [i, v] of rodAt[li]!.cells) if (!owner.has(i)) (owner.set(i, li), value.set(i, v));
      const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && owner.has(y * w + x);
      if (round) {
        for (let i = 0; i < w * h; i++) {
          if (owner.has(i)) continue;
          const [x, y] = [i % w, Math.floor(i / w)];
          const held = N4.filter(([dx, dy]) => inside(x + dx, y + dy));
          if (held.length < 3) continue;
          const j = (y + held[0][1]) * w + x + held[0][0];
          owner.set(i, owner.get(j)!);
          value.set(i, value.get(j)!);
          rodAt[owner.get(j)!]!.cells.push([i, value.get(j)!]);
        }
      }
      for (const li of edged) {
        const { shade, light } = cut.rodEdges![li]!;
        const [lx, ly] = opt(li).lit ?? ROD_LIT;
        const [sx, sy] = [Math.sign(lx), Math.sign(ly)];
        rodAt[li]!.cells = rodAt[li]!.cells.map(([i, v]) => {
          const [x, y] = [i % w, Math.floor(i / w)];
          const away = (sx !== 0 && !inside(x - sx, y)) || (sy !== 0 && !inside(x, y - sy));
          const toward = (sx !== 0 && !inside(x + sx, y)) || (sy !== 0 && !inside(x, y + sy));
          return [i, away && shade ? shade : toward && light ? light : v];
        });
      }
    }
  }
}

/** What the stack reads besides the picture: rods left out, their bits left out, and what each layer drew. */
function stackBuffers(s: WithRods) {
  const { n } = s;
  const dropped = new Map<number, number>();
  // each rod's cells dropped as its limb's small pieces
  const bitsOut = new Map<number, Set<number>>();
  const drawnBy = new Array<number>(n).fill(0);
  return Object.assign(s, { dropped, bitsOut, drawnBy });
}

/** A limb of rods cut at the cuff of the layer hung from it. */
function rodCuffs(s: WithRods): void {
  const { cut, def, pictures, turnedAbout, w, h, parent, moves, pivotOf, place, spunAt, spun, rodAt } = s;
  // cuff: [[x0, y0], [x1, y1]], the edge (corners at pixel edges) where a limb of rods ends on this layer. When it turns, rod px
  // past that edge go, and clear px just before it take the nearest limb colour in the row (CUFF_* values)
  def.layers.forEach((l, li) => {
    const cf = l.cuff as [[number, number], [number, number]] | undefined;
    if (!cf || still(moves[li].deg)) return;
    let up = parent[li];
    while (up >= 0 && !rodAt[up]) up = parent[up];
    if (up < 0) return;
    const rootOf = (i: number): number => (parent[i] >= 0 && rodAt[parent[i]] ? rootOf(parent[i]) : i);
    const members = rodAt.map((r, i) => (r && rootOf(i) === rootOf(up) ? i : -1)).filter((i) => i >= 0);
    const pic = pictures.get(li);
    const spin = spunAt(li);
    const t: Move = spin ? spun(li, spin) : moves[li];
    const own = new Map<number, number>();
    // its px as the stack draws them: a pre-turned drawing only moves
    const about = turnedAbout.get(li);
    const drawn: Move = about ? (([px, py]) => ({ deg: 0, m: [Math.round(px - about[0]), Math.round(py - about[1])] as [number, number] }))(apply(moves[li], about)) : t;
    place(pic ?? cut.layers[li].raster, drawn, spin ?? pivotOf(li), (x, y, v, i) => {
      if (x >= 0 && y >= 0 && x < w && y < h && (pic || !cut.layers[li].depth[i])) own.set(y * w + x, v);
    }, l.exact === true);
    if (!own.size) return;
    const [A, B] = cf.map((p) => apply(t, p));
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (len < 1e-9) return;
    const u = [(B[0] - A[0]) / len, (B[1] - A[1]) / len];
    const side = (i: number) => ((i % w) + 0.5 - A[0]) * u[1] - (Math.floor(i / w) + 0.5 - A[1]) * u[0];
    const along = (i: number) => ((i % w) + 0.5 - A[0]) * u[0] + (Math.floor(i / w) + 0.5 - A[1]) * u[1];
    for (const r of members) rodAt[r]!.cells = rodAt[r]!.cells.filter(([i]) => own.has(i) || side(i) >= 0);
    const limbPx = new Map<number, number>();
    for (const r of members) for (const [i, v] of rodAt[r]!.cells) limbPx.set(i, v);
    for (let i = 0; i < w * h; i++) {
      if (limbPx.has(i) || own.has(i) || side(i) < 0 || side(i) > CUFF_BEFORE || along(i) < CUFF_INSET || along(i) > len - CUFF_INSET) continue;
      const [x, y] = [i % w, Math.floor(i / w)];
      let from = -1;
      for (let d = 1; d <= CUFF_REACH && from < 0; d++) for (const xx of [x - d, x + d]) if (from < 0 && xx >= 0 && xx < w && limbPx.has(y * w + xx)) from = y * w + xx;
      if (from < 0) continue;
      const v = own.get(from) ?? limbPx.get(from)!;
      rodAt[up]!.cells.push([i, v]);
      limbPx.set(i, v);
    }
  });
}

/** The layers stacked, and stacked again with each rod that shows a sliver left out. */
function stackPass(s: Buffered) {
  const { cut, def, beneath, pictures, turnedAbout, stretchBy, w, h, n, index, parent, moves, pivotOf, place, spunAt, spun, img, top, kind, from, put, turned, rodAt, dropped, bitsOut, drawnBy } = s;
  const stackLayer = (li: number) => {
    const b = beneath(li);
    if (b) {
      const mine = new Raster(w, h, b.data.map((v, i) => (cut.owner[i] === li ? v : 0)));
      const p = parent[li] >= 0 ? moves[parent[li]] : { deg: 0, m: [0, 0] as [number, number] };
      place(mine, p, parent[li] >= 0 ? pivotOf(parent[li]) : [w / 2, h / 2], (x, y, v, i) => put(x, y, v, li, 3, i));
    }
    const rod = rodAt[li];
    if (rod) {
      const out = bitsOut.get(li);
      for (const [i, v] of rod.cells) if (!out?.has(i)) put(i % w, Math.floor(i / w), v, li, 1, -1);
      drawnBy[li] = rod.cells.length;
      return;
    }
    // a picture the pose gives the layer replaces its own
    const pic = pictures.get(li);
    const l0 = pic ? { raster: pic, depth: new Uint8Array(w * h) } : cut.layers[li];
    // stretch by the pose's [dx, dy] (stretchPicture)
    const sb = stretchBy.get(li);
    const l = sb && def.layers[li].stretch ? { raster: stretchPicture(l0.raster, def.layers[li].stretch as Stretch, sb[0], sb[1]), depth: new Uint8Array(w * h) } : l0;
    // a pre-turned drawing moves by whole px so its turn point lands where the layer's turn puts it
    const about = turnedAbout.get(li);
    const spin = spunAt(li);
    const t: Move = about ? (([px, py]) => ({ deg: 0, m: [Math.round(px - about[0]), Math.round(py - about[1])] as [number, number] }))(apply(moves[li], about)) : spin ? spun(li, spin) : moves[li];
    // yields: { rect, to }: in rect columns where one of to's layers is under the bottom row, this layer's px are left out
    const yo = def.layers[li].yields as { rect: [number, number, number, number]; to: string[] } | undefined;
    const give = new Set<number>();
    if (yo) {
      const to = new Set(yo.to.map((k) => index.get(k)!));
      // the rect moves upright with its own middle, not with (0, 0)
      const mid: [number, number] = [yo.rect[0] + yo.rect[2] / 2, yo.rect[1] + yo.rect[3] / 2];
      const [tx, ty] = turnBy(t.deg, mid);
      const [ox, oy] = [t.m[0] + (tx - mid[0]), t.m[1] + (ty - mid[1])].map(Math.round);
      const [rx, ry, rw, rh] = [yo.rect[0] + ox, yo.rect[1] + oy, yo.rect[2], yo.rect[3]];
      for (let x = rx; x < rx + rw; x++) {
        const b = (ry + rh - 1) * w + x;
        if (x < 0 || x >= w || ry + rh - 1 < 0 || ry + rh - 1 >= h || !to.has(top[b])) continue;
        for (let y = ry; y < ry + rh; y++) if (y >= 0 && y < h) give.add(y * w + x);
      }
    }
    const done = place(l.raster, t, spin ?? pivotOf(li), (x, y, v, i) => {
      if (give.has(y * w + x)) return;
      const d = l.depth[i];
      if (d) {
        // under-paint shows only as deep as this layer and its cover moved apart
        const [ax, ay] = apply(moves[cut.owner[i]], [(i % w) + 0.5, Math.floor(i / w) + 0.5]);
        const [bx, by] = apply(t, [(i % w) + 0.5, Math.floor(i / w) + 0.5]);
        if (d > Math.round(Math.max(Math.abs(ax - bx), Math.abs(ay - by)))) return;
      }
      if (!d) drawnBy[li]++;
      put(x, y, v, li, d ? 2 : 1, i);
    }, def.layers[li].exact === true);
    // seal: clear px beside its own non-seal px take seal[0], closing outlines RotSprite opened
    const seal = cut.seals?.[li];
    if (seal) {
      const mine: number[] = [];
      for (let i = 0; i < w * h; i++) if (top[i] === li && kind[i] === 1 && !seal.includes(img.data[i])) mine.push(i);
      for (const i of mine) {
        for (const [dx, dy] of N4) {
          const [x, y] = [(i % w) + dx, Math.floor(i / w) + dy];
          if (x >= 0 && y >= 0 && x < w && y < h && top[y * w + x] < 0) put(x, y, seal[0], li, 1, -1);
        }
      }
    }
    if (done && !done.t.exact) {
      // the turn, counting its own pixels only, not under-paint
      const src = done.part.clone();
      src.data.forEach((_, k) => l.depth[(Math.floor(k / src.w) + done.origin[1]) * w + (k % src.w) + done.origin[0]] && (src.data[k] = 0));
      turned.push({ layer: def.layers[li].name, deg: t.deg, src, t: done.t, pivot: done.pivot, at: done.at });
    }
  };
  const stack = () => {
    img.data.fill(0);
    top.fill(-1);
    kind.fill(0);
    from.fill(-1);
    turned.length = 0;
    drawnBy.fill(0);
    for (let li = 0; li < n; li++) if (!dropped.has(li)) stackLayer(li);
  };
  stack();
  // drop rods showing `sliver` px or fewer and stack again, so what lies behind shows
  rodAt.forEach((r, li) => {
    if (!r) return;
    let shown = 0;
    for (let i = 0; i < w * h; i++) if (top[i] === li) shown++;
    if (shown > 0 && shown <= ((def.layers[li].rod as { sliver?: number }).sliver ?? SLIVER_PX)) dropped.set(li, shown);
  });
  if (dropped.size) stack();
  return Object.assign(s, { stackLayer, stack });
}

/** What the rest pose hides that shows, its edge in the line key, and the rods' lines. */
function linePass(s: Stacked) {
  const { cut, def, line, edge, w, h, n, parent, img, top, kind, from, gaps, rodAt } = s;
  const revealed: [number, number][] = [];
  const lineOf = new Int16Array(w * h).fill(-1);
  const limb = (li: number): number => (parent[li] >= 0 && rodAt[parent[li]] ? limb(parent[li]) : li);
  // a layer hung at a joint from a rod, directly or through jointed layers, belongs to that limb
  const limbAbove = (li: number): number => (rodAt[li] ? limb(li) : def.layers[li].joint !== undefined && parent[li] >= 0 ? limbAbove(parent[li]) : -1);
  const draw = (j: number, li: number) => {
    img.data[j] = line!;
    kind[j] = 4;
    lineOf[j] = li;
    top[j] = li;
    from[j] = -1;
  };
  const finish = () => {
    revealed.length = 0;
    lineOf.fill(-1);
    const outer: number[] = [];
    for (let i = 0; i < w * h; i++) {
      if (!img.data[i] || kind[i] === 1) continue;
      const [x, y] = [i % w, Math.floor(i / w)];
      revealed.push([x, y]);
      if (N4.some(([ax, ay]) => x + ax >= 0 && y + ay >= 0 && x + ax < w && y + ay < h && img.data[(y + ay) * w + x + ax] === 0)) outer.push(i);
    }
    if (line) for (const i of outer) img.data[i] = line;
    // a gap layer's clear place takes the line key beside fill
    if (line && gaps.some(Boolean)) {
      const shut: number[] = [];
      for (let i = 0; i < w * h; i++) {
        if (img.data[i] !== 0 || cut.owner[i] < 0 || !gaps[cut.owner[i]]) continue;
        const [x, y] = [i % w, Math.floor(i / w)];
        const fill = N4.some(([ax, ay]) => {
          const v = x + ax >= 0 && y + ay >= 0 && x + ax < w && y + ay < h ? img.data[(y + ay) * w + x + ax] : 0;
          return v !== 0 && !edge.has(v);
        });
        if (fill) shut.push(i);
      }
      for (const i of shut) {
        img.data[i] = line;
        revealed.push([i % w, Math.floor(i / w)]);
      }
    }

    // the rods' lines: each rod cell lines 4-way neighbours that are clear or behind it, not its own limb's rods nor its parent
    // within `open` px of its joint. Front to back, so a rod behind lines only what still shows.
    if (!line || !rodAt.some(Boolean)) return;
    for (let li = n - 1; li >= 0; li--) {
      const rod = rodAt[li];
      if (!rod) continue;
      const open = (def.layers[li].rod as { open?: number }).open ?? 0;
      const marks = new Set<number>();
      for (let i = 0; i < w * h; i++) {
        if (top[i] !== li || kind[i] !== 1 || img.data[i] === line) continue;
        const [x, y] = [i % w, Math.floor(i / w)];
        for (const [dx, dy] of N4) {
          const [nx, ny] = [x + dx, y + dy];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          const o = top[j];
          if (img.data[j] !== 0) {
            if (o < 0 || o >= li || (rodAt[o] && limb(o) === limb(li))) continue;
            if (o === parent[li] && Math.hypot(nx + 0.5 - rod.J[0], ny + 0.5 - rod.J[1]) <= open) continue;
          }
          marks.add(j);
        }
      }
      for (const j of marks) draw(j, li);
    }
  };
  finish();
  return Object.assign(s, { revealed, lineOf, limb, limbAbove, draw, finish });
}

/** Small pieces of a limb with bits left out, the stack and lines drawn again. */
function bitsPass(s: Lined): void {
  const { def, line, w, h, img, top, kind, rodAt, bitsOut, stack, limb, limbAbove, finish } = s;
  // bits: n: 8-way pieces of a limb's visible fill of n px or fewer, touching nothing hung from it, are dropped and the stack
  // and lines redrawn, up to BITS_ROUNDS times
  if (line && rodAt.some((r, li) => r && (def.layers[li].rod as { bits?: number }).bits !== undefined)) {
    for (let round = 0; round < BITS_ROUNDS; round++) {
      const size = new Map<number, number>();
      rodAt.forEach((r, li) => {
        const b = r ? (def.layers[li].rod as { bits?: number }).bits : undefined;
        if (b !== undefined) size.set(limb(li), Math.max(size.get(limb(li)) ?? 0, b));
      });
      const met = new Uint8Array(w * h);
      const grid = { w, h };
      let left = 0;
      for (let i = 0; i < w * h; i++) {
        if (met[i] || kind[i] !== 1 || top[i] < 0 || !rodAt[top[i]] || !size.has(limb(top[i]))) continue;
        const L = limb(top[i]);
        const g = connected(i, grid, N8_ROWS, met, (j) => top[j] >= 0 && kind[j] === 1 && !!rodAt[top[j]] && limb(top[j]) === L);
        let touches = false;
        for (const c of g) {
          const [x, y] = [c % w, Math.floor(c / w)];
          for (const [dx, dy] of N8_ROWS) {
            const [nx, ny] = [x + dx, y + dy];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const o = top[ny * w + nx];
            if (o >= 0 && !rodAt[o] && kind[ny * w + nx] !== 4 && limbAbove(o) === L) touches = true;
          }
        }
        if (touches || g.filter((j) => img.data[j] !== line).length > size.get(L)!) continue;
        for (const j of g) {
          if (!bitsOut.has(top[j])) bitsOut.set(top[j], new Set());
          bitsOut.get(top[j])!.add(j);
        }
        left += g.length;
      }
      if (!left) break;
      stack();
      finish();
    }
  }
}

/** seam, strip and thin of each layer. */
function seamPass(s: Lined): void {
  const { cut, def, line, edge, w, h, index, img, top, kind } = s;
  // seam: a line px between a with layer (fill, or line when beside is "line") and its own fill takes key or that fill: two lines
  // become one. strip: a line px beside a with layer's line takes fill from above or below and the px beyond becomes its line.
  def.layers.forEach((l, li) => {
    const list = l.seam as { with: string[]; beside?: "fill" | "line"; key?: string }[] | undefined;
    const strips = l.strip as { with: string[] }[] | undefined;
    const thins = l.thin as { with: string[] }[] | undefined;
    if (!list && !strips && !thins) return;
    const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1);
    const isFill = (j: number) => j >= 0 && img.data[j] !== 0 && !edge.has(img.data[j]);
    const sets: [number, number][] = [];
    (list ?? []).forEach((o, n) => {
      const lines = cut.seamLines?.[li]?.[n] ?? new Set(line !== undefined ? [line] : []);
      const isLine = (j: number) => j >= 0 && img.data[j] !== 0 && lines.has(img.data[j]);
      const withSet = new Set(o.with.map((k) => index.get(k)!));
      const key = o.key !== undefined ? cut.seamKeys?.[li]?.[n] : undefined;
      for (let i = 0; i < w * h; i++) {
        if (top[i] !== li || !isLine(i)) continue;
        const [x, y] = [i % w, Math.floor(i / w)];
        if (img.data[at(x, y - 1)] === 0 || img.data[at(x, y + 1)] === 0 || at(x, y - 1) < 0 || at(x, y + 1) < 0) continue;
        for (const s of [-1, 1]) {
          const [a, b] = [at(x + s, y), at(x - s, y)];
          if (a < 0 || b < 0 || !withSet.has(top[a]) || !(o.beside === "line" ? isLine(a) : isFill(a)) || top[b] !== li || !isFill(b)) continue;
          sets.push([i, key ?? img.data[b]]);
          break;
        }
      }
    });
    for (const [i, v] of sets) img.data[i] = v;
    (strips ?? []).forEach((o, n) => {
      const lines = cut.stripLines?.[li]?.[n] ?? new Set(line !== undefined ? [line] : []);
      const isLine = (j: number) => j >= 0 && img.data[j] !== 0 && lines.has(img.data[j]);
      const withSet = new Set(o.with.map((k) => index.get(k)!));
      const put2: [number, number, number][] = [];
      for (let i = 0; i < w * h; i++) {
        if (top[i] !== li || !isLine(i)) continue;
        const [x, y] = [i % w, Math.floor(i / w)];
        for (const d of [1, -1]) {
          const [nb, ob] = [at(x - d, y), at(x + d, y)];
          if (ob < 0 || nb < 0 || !withSet.has(top[nb]) || !isLine(nb) || top[ob] === li) continue;
          let fill = -1;
          for (const yy of [y - 1, y + 1]) for (const xx of [x - d, x, x + d]) {
            const j = at(xx, yy);
            if (fill < 0 && j >= 0 && top[j] === li && isFill(j)) fill = j;
          }
          if (fill < 0) continue;
          put2.push([i, img.data[fill], ob]);
          break;
        }
      }
      for (const [i, v, ob] of put2) {
        img.data[i] = v;
        img.data[ob] = line!;
        top[ob] = li;
        kind[ob] = 4;
      }
    });
    // thin: a line px between a with layer's line and the clear is left out
    (thins ?? []).forEach((o, n) => {
      const lines = cut.thinLines?.[li]?.[n] ?? new Set(line !== undefined ? [line] : []);
      const isLine = (j: number) => j >= 0 && img.data[j] !== 0 && lines.has(img.data[j]);
      const withSet = new Set(o.with.map((k) => index.get(k)!));
      const out: number[] = [];
      for (let i = 0; i < w * h; i++) {
        if (top[i] !== li || !isLine(i)) continue;
        const [x, y] = [i % w, Math.floor(i / w)];
        if ([-1, 1].some((d) => withSet.has(top[at(x - d, y)]) && isLine(at(x - d, y)) && at(x + d, y) >= 0 && img.data[at(x + d, y)] === 0)) out.push(i);
      }
      for (const i of out) {
        img.data[i] = 0;
        top[i] = -1;
        kind[i] = 0;
      }
    });
  });
}

/** A clear cell held on 3 or 4 sides by one limb closed in the line key. */
function closePass(s: Lined): void {
  const { def, line, w, h, n, img, top, kind, rodAt, lineOf, limbAbove, draw } = s;
  // a clear cell held by two parts stays open
  if (line && rodAt.some(Boolean)) {
    const partOf = (j: number) => {
      const o = kind[j] === 4 ? lineOf[j] : top[j];
      const l = o >= 0 ? limbAbove(o) : -1;
      // a px of no layer (a closed gap, a moved strip line) belongs to no part
      return l >= 0 ? l : o >= 0 ? n + o : 2 * n;
    };
    const shut: [number, number][] = [];
    for (let i = 0; i < w * h && def.opts.close !== false; i++) {
      if (img.data[i] !== 0) continue;
      const [x, y] = [i % w, Math.floor(i / w)];
      const held = N4.filter(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && img.data[(y + dy) * w + x + dx] !== 0).map(([dx, dy]) => partOf((y + dy) * w + x + dx));
      if (held.length >= 3 && held.every((o) => o === held[0]) && held[0] < n) shut.push([i, held[0]]);
    }
    for (const [i, li] of shut) draw(i, li);
  }
}

/** knobs: true, trimmed after the lines. */
function knobsPass(s: Lined): void {
  const { def, line, w, h, n, img, top, kind, rodAt, lineOf } = s;
  // on its drawn lines: remove spurs and bumps until none is left, then cut right-angle corners to slants;
  // on its own line px: a stub on a one-px-wide fill goes and that fill becomes the line
  if (line && def.layers.some((l) => l.knobs === true)) {
    const knobby = def.layers.map((l) => l.knobs === true);
    const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1);
    const opaque = (x: number, y: number) => at(x, y) >= 0 && img.data[at(x, y)] !== 0;
    const isK = (x: number, y: number) => opaque(x, y) && img.data[at(x, y)] === line;
    const clearAt = (i: number) => {
      img.data[i] = 0;
      top[i] = -1;
      kind[i] = 0;
      lineOf[i] = -1;
    };
    const drawnFor = (i: number) => kind[i] === 4 && lineOf[i] >= 0 && lineOf[i] < n && knobby[lineOf[i]];
    const passLines: number[] = [];
    for (let i = 0; i < w * h; i++) if (drawnFor(i)) passLines.push(i);
    for (let changed = true; changed; ) {
      changed = false;
      for (const i of passLines) {
        if (!img.data[i] || img.data[i] !== line) continue;
        const [x, y] = [i % w, Math.floor(i / w)];
        const nb = N4.filter(([dx, dy]) => opaque(x + dx, y + dy));
        if (nb.length !== 1) continue;
        const [dx, dy] = nb[0];
        const j = at(x + dx, y + dy);
        const across = [[dy, dx], [-dy, -dx]].every(([p, q]) => !opaque(x + dx + p, y + dy + q) || isK(x + dx + p, y + dy + q));
        if (img.data[j] === line) {
          clearAt(i);
          changed = true;
        } else if (across && kind[j] === 1 && top[j] >= 0 && rodAt[top[j]]) {
          clearAt(i);
          img.data[j] = line;
          changed = true;
        }
      }
    }
    for (let i = 0; i < w * h; i++) {
      if (img.data[i] !== line || kind[i] !== 1 || top[i] < 0 || !knobby[top[i]]) continue;
      const [x, y] = [i % w, Math.floor(i / w)];
      const nb = N4.filter(([dx, dy]) => opaque(x + dx, y + dy));
      if (nb.length !== 1) continue;
      const [dx, dy] = nb[0];
      const j = at(x + dx, y + dy);
      if (img.data[j] === line || ![[dy, dx], [-dy, -dx]].every(([p, q]) => isK(x + dx + p, y + dy + q))) continue;
      clearAt(i);
      img.data[j] = line;
    }
    for (const i of passLines) {
      if (img.data[i] !== line) continue;
      const [x, y] = [i % w, Math.floor(i / w)];
      const k4 = N4.filter(([dx, dy]) => isK(x + dx, y + dy)).length;
      const corner = ([[[0, -1], [1, 0]], [[1, 0], [0, 1]], [[0, 1], [-1, 0]], [[-1, 0], [0, -1]]] as [number, number][][]).some(
        ([[ax, ay], [bx, by]]) => k4 === 2 && isK(x + ax, y + ay) && isK(x + bx, y + by) && !isK(x + ax + bx, y + ay + by) && !opaque(x - ax, y - ay) && !opaque(x - bx, y - by),
      );
      if (corner) clearAt(i);
    }
  }
}

/** pieces of each layer left out, what lies under them drawn again. */
function piecesPass(s: Lined): void {
  const { def, line, edge, w, h, index, img, top, kind, from, turned, dropped, drawnBy, stackLayer } = s;
  // pieces: drop its px between between[0]'s layers (left) and between[1]'s (right), and every 8-way piece but the largest of
  // `size` px or fewer touching no keep layer. What lies under shows; fill left beside the clear takes the line key.
  def.layers.forEach((l, li) => {
    const o = l.pieces as { size: number; keep?: string[]; between?: [string[], string[]]; lowLeft?: { below: string; layers: string[] } } | undefined;
    if (!o) return;
    const named = (names: string[] = []) => new Set(names.map((k) => index.get(k)!));
    const keep = named(o.keep);
    const [left, right] = o.between ? [named(o.between[0]), named(o.between[1])] : [new Set<number>(), new Set<number>()];
    const around = (i: number) => {
      const [x, y] = [i % w, Math.floor(i / w)];
      const out: number[] = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h) out.push((y + dy) * w + x + dx);
      return out;
    };
    const out = new Set<number>();
    if (o.between) {
      // lowLeft: { below, layers }: under below's lowest shown row, layers also count on the left
      const low = o.lowLeft ? named(o.lowLeft.layers) : new Set<number>();
      let hem = h;
      if (o.lowLeft) {
        const b = index.get(o.lowLeft.below)!;
        for (let i = 0; i < w * h; i++) if (top[i] === b) hem = Math.floor(i / w);
      }
      for (let y = 0; y < h; y++) {
        const row = (x0: number, x1: number, of: Set<number>) => {
          for (let x = x0; x < x1; x++) if (of.has(top[y * w + x])) return true;
          return false;
        };
        for (let x = 0; x < w; x++) if (top[y * w + x] === li && (row(0, x, left) || (y > hem && row(0, x, low))) && row(x + 1, w, right) && !row(x + 1, w, left)) out.add(y * w + x);
      }
    }
    const groups: number[][] = [];
    const met = new Uint8Array(w * h);
    const grid = { w, h };
    for (let i = 0; i < w * h; i++) {
      if (top[i] !== li || met[i] || out.has(i)) continue;
      groups.push(connected(i, grid, N8_ROWS, met, (j) => top[j] === li && !out.has(j)));
    }
    groups.sort((a, b) => a.length - b.length);
    for (const g of groups.slice(0, -1)) if (g.length <= o.size && !g.some((i) => around(i).some((j) => keep.has(top[j])))) for (const i of g) out.add(i);
    if (!out.size) return;
    // what lies under them: the layers below drawn again alone
    const cells = [...out];
    const saved = [img.data.slice(), top.slice(), kind.slice(), from.slice(), turned.length, drawnBy.slice()] as const;
    img.data.fill(0);
    top.fill(-1);
    kind.fill(0);
    from.fill(-1);
    for (let lj = 0; lj < li; lj++) if (!dropped.has(lj)) stackLayer(lj);
    const under = cells.map((i) => [img.data[i], top[i], kind[i], from[i]]);
    img.data.set(saved[0]);
    top.set(saved[1]);
    kind.set(saved[2]);
    from.set(saved[3]);
    turned.length = saved[4];
    saved[5].forEach((v, k) => (drawnBy[k] = v));
    cells.forEach((i, k) => ([img.data[i], top[i], kind[i], from[i]] = under[k]));
    // its fill left beside the clear takes the line key
    if (line) {
      const shut: number[] = [];
      for (let i = 0; i < w * h; i++) {
        if (top[i] !== li || edge.has(img.data[i])) continue;
        const [x, y] = [i % w, Math.floor(i / w)];
        if (N4.some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && img.data[(y + dy) * w + x + dx] === 0)) shut.push(i);
      }
      for (const i of shut) img.data[i] = line;
    }
  });
}

/** strays, rim and specks, last on a layer's px as they show. */
function lastCleanups(s: Lined): void {
  const { cut, def, line, edge, w, h, img, top, kind } = s;
  // strays: line px with at most one opaque 4-way neighbour go; rim: fill beside the clear takes the line key (past the canvas
  // edge is not clear); specks: 8-way pieces of key of `size` px or fewer take the commonest of keys round them, else keys[0]
  if (def.layers.some((l) => l.strays === true || l.rim === true || l.specks !== undefined)) {
    const opaqueAt = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && img.data[y * w + x] !== 0;
    for (let i = 0; i < w * h; i++) {
      if (!img.data[i] || top[i] < 0 || def.layers[top[i]].strays !== true || !edge.has(img.data[i])) continue;
      const [x, y] = [i % w, Math.floor(i / w)];
      if (N4.filter(([dx, dy]) => opaqueAt(x + dx, y + dy)).length > 1) continue;
      img.data[i] = 0;
      top[i] = -1;
      kind[i] = 0;
    }
    if (line) {
      for (let i = 0; i < w * h; i++) {
        if (!img.data[i] || top[i] < 0 || def.layers[top[i]].rim !== true || edge.has(img.data[i])) continue;
        const [x, y] = [i % w, Math.floor(i / w)];
        if (N4.some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && img.data[(y + dy) * w + x + dx] === 0)) img.data[i] = line;
      }
    }
    def.layers.forEach((l, li) => {
      const o = l.specks as { size: number } | undefined;
      const sk = cut.specks?.[li];
      if (!o || !sk) return;
      const { key, keys } = sk;
      const seen = new Uint8Array(w * h);
      const grid = { w, h };
      for (let i = 0; i < w * h; i++) {
        if (seen[i] || top[i] !== li || img.data[i] !== key) continue;
        // rewritten in the order found; later cells read earlier ones' new keys (test/regions.test.ts)
        const piece = connected(i, grid, N8_ROWS, seen, (j) => top[j] === li && img.data[j] === key);
        if (piece.length > o.size) continue;
        for (const c of piece) {
          const [cx, cy] = [c % w, Math.floor(c / w)];
          const count = new Map<number, number>();
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const v = opaqueAt(cx + dx, cy + dy) ? img.data[(cy + dy) * w + cx + dx] : 0;
              if (keys.includes(v)) count.set(v, (count.get(v) ?? 0) + 1);
            }
          }
          img.data[c] = [...count].sort((a, b) => b[1] - a[1] || keys.indexOf(a[0]) - keys.indexOf(b[0]))[0]?.[0] ?? keys[0];
        }
      }
    });
  }
}

/** Clear regions closed in that the picture hasn't. */
function newHoles(s: Lined): [number, number][] {
  const { cut, w, h, moves, img } = s;
  // a rest hole counts where it was or moved by any layer's move
  const restHoles = enclosed(w, h, (i) => cut.owner[i] < 0);
  const nowHoles = enclosed(w, h, (i) => img.data[i] === 0);
  const holes: [number, number][] = [];
  const seen = new Uint8Array(w * h);
  const shifts: Move[] = [{ deg: 0, m: [0, 0] }, ...moves];
  const grid = { w, h };
  for (let i = 0; i < w * h; i++) {
    if (!nowHoles[i] || seen[i]) continue;
    // listed in the order found (test/regions.test.ts)
    const region = connected(i, grid, N4, seen, (k) => nowHoles[k] !== 0);
    const old = region.some((j) =>
      shifts.some((t) => {
        const [x, y] = undo(t, [(j % w) + 0.5, Math.floor(j / w) + 0.5]).map(Math.floor);
        return x >= 0 && y >= 0 && x < w && y < h && restHoles[y * w + x];
      }),
    );
    if (!old) holes.push(...region.map((j): [number, number] => [j % w, Math.floor(j / w)]));
  }
  return holes;
}

/** Attached layers touching their parent at rest and nowhere visible now. */
function detachedLayers(s: Lined): Posed["detached"] {
  const { cut, def, w, h, n, parent, top } = s;
  const touches = (of: (i: number) => number, a: number, b: number) => {
    for (let i = 0; i < w * h; i++) {
      if (of(i) !== a) continue;
      const [x, y] = [i % w, Math.floor(i / w)];
      if (N4.some(([ax, ay]) => x + ax >= 0 && y + ay >= 0 && x + ax < w && y + ay < h && of((y + ay) * w + x + ax) === b)) return true;
    }
    return false;
  };
  const detached: Posed["detached"] = [];
  for (let li = 0; li < n; li++) {
    const p = parent[li];
    if (p < 0 || !top.includes(li) || !touches((i) => cut.owner[i], li, p)) continue;
    if (!touches((i) => top[i], li, p)) detached.push({ layer: def.layers[li].name, parent: def.layers[p].name });
  }
  return detached;
}

/** Each layer's offset, angle and where its own pixels went, and the layers moved. */
function layerPlaces(s: Lined) {
  const { cut, def, pictures, turnedAbout, w, h, moves, pivotOf, at, spunAt, spun } = s;
  // a turned layer's offset is its pivot's
  const offsets: Posed["offsets"] = {};
  const turns: Posed["turns"] = {};
  const places: Posed["places"] = {};
  const moved: string[] = [];
  def.layers.forEach((l, li) => {
    const t = moves[li];
    // measured on its whole drawing if it has one, else on its own pixels of the picture
    const pic = pictures.get(li) ?? (typeof l.picture === "string" ? cut.layers[li].raster : undefined);
    const about = turnedAbout.get(li);
    const spin = spunAt(li);
    const tp: Move = about ? (([px, py]) => ({ deg: 0, m: [Math.round(px - about[0]), Math.round(py - about[1])] as [number, number] }))(apply(t, about)) : spin ? spun(li, spin) : t;
    const mine = (i: number) => (pic ? pic.data[i] !== 0 : cut.owner[i] === li);
    const q: [number, number] = still(t.deg) ? [0, 0] : pivotOf(li);
    const [qx, qy] = apply(t, q);
    offsets[l.name] = [Math.round(qx - q[0]) || 0, Math.round(qy - q[1]) || 0];
    if (!still(t.deg)) turns[l.name] = t.deg;
    if (offsets[l.name][0] || offsets[l.name][1] || !still(t.deg)) moved.push(`${l.name} ${offsets[l.name].join(",")}${still(t.deg) ? "" : ` r${+t.deg.toFixed(2)}`}`);
    let [x0, x1, bottom, bx0, by0, bx1, by1] = [Infinity, -Infinity, -Infinity, Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < w * h; i++) {
      if (!mine(i)) continue;
      const [x, y] = at(tp, i);
      [x0, x1, bottom] = [Math.min(x0, x), Math.max(x1, x), Math.max(bottom, y)];
      [bx0, by0, bx1, by1] = [Math.min(bx0, i % w), Math.min(by0, Math.floor(i / w)), Math.max(bx1, i % w + 1), Math.max(by1, Math.floor(i / w) + 1)];
    }
    const corners = ([[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1]] as [number, number][]).map((c) => apply(tp, c));
    places[l.name] = { cx: (x0 + x1) / 2, bottom, corners };
  });
  return { offsets, turns, places, moved };
}

/** Each layer with bend: the angle at its joint, and whether it stands on the ground. */
function layerBends(s: Lined, places: Posed["places"]): Posed["bends"] {
  const { cut, def, w, parent, joint, moves } = s;
  // its bone runs to its jointed child, else its tip, else straight down; grounded: within `planted` px (true: 1) of its rest bottom
  const bends: Posed["bends"] = [];
  def.layers.forEach((l, li) => {
    if (l.bend === undefined) return;
    const p = parent[li];
    const kid = def.layers.findIndex((k, ki) => parent[ki] === li && k.joint !== undefined);
    const end: [number, number] = kid >= 0 ? joint(kid) : (l.tip as [number, number] | undefined) ?? [joint(li)[0], joint(li)[1] + 1];
    const [J, P, E] = [apply(moves[li], joint(li)), apply(moves[p], joint(p)), apply(moves[li], end)];
    const bones: [number, number] = [hang([J[0] - P[0], J[1] - P[1]]), hang([E[0] - J[0], E[1] - J[1]])];
    let rest = -Infinity;
    cut.owner.forEach((o, i) => {
      if (o === li) rest = Math.max(rest, Math.floor(i / w));
    });
    bends.push({ layer: l.name, parent: def.layers[p].name, deg: norm(bones[1] - bones[0]), bones, at: J, range: bendRange(def, l.name)!, planted: l.planted !== undefined, grounded: places[l.name].bottom >= rest - (typeof l.planted === "number" ? l.planted : 1) });
  });
  return bends;
}

/** Each rod's bone as posed and how much of it shows (its place goes in places). */
function rodNotes(s: Lined, places: Posed["places"]): Posed["rods"] {
  const { def, w, h, top, kind, rodAt, dropped } = s;
  const rods: Posed["rods"] = [];
  rodAt.forEach((r, li) => {
    if (!r) return;
    const xs = r.cells.map(([i]) => i % w);
    const ys = r.cells.map(([i]) => Math.floor(i / w));
    if (xs.length) {
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      places[def.layers[li].name] = { cx: (x0 + x1) / 2, bottom: y1, corners: [[x0, y0], [x1 + 1, y0], [x0, y1 + 1], [x1 + 1, y1 + 1]] };
    }
    let shown = 0;
    for (let i = 0; i < w * h; i++) if (top[i] === li && kind[i] === 1) shown++;
    rods.push({ layer: def.layers[li].name, from: r.J, to: r.E, width: r.width, cells: r.cells.length, shown: dropped.get(li) ?? shown, dropped: dropped.has(li) });
  });
  return rods;
}

/** Each joint as posed, with the jointed layer it hangs from. */
function jointNotes(s: Lined): Posed["joints"] {
  const { def, parent, joint, moves } = s;
  const jointUp = (li: number): number => (parent[li] < 0 ? -1 : def.layers[parent[li]].joint !== undefined ? parent[li] : jointUp(parent[li]));
  const joints: Posed["joints"] = def.layers.flatMap((l, li) => (l.joint === undefined ? [] : [{ layer: l.name, ...(jointUp(li) >= 0 ? { parent: def.layers[jointUp(li)].name } : {}), at: apply(moves[li], joint(li)) }]));
  return joints;
}

/** What each layer drew and what of it shows, and the line pass's cells touching no fill. */
function seenAndClumps(s: Lined) {
  const { def, line, w, h, img, top, kind, drawnBy } = s;
  const seenBy: Posed["seen"] = {};
  def.layers.forEach((l, li) => (seenBy[l.name] = { drawn: drawnBy[li], shown: 0 }));
  for (let i = 0; i < w * h; i++) if (top[i] >= 0 && kind[i] === 1) seenBy[def.layers[top[i]].name].shown++;
  const clumps: Posed["clumps"] = [];
  for (let i = 0; i < w * h; i++) {
    if (kind[i] !== 4) continue;
    const [x, y] = [i % w, Math.floor(i / w)];
    const fill = N4.some(([dx, dy]) => {
      const v = x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h ? img.data[(y + dy) * w + x + dx] : 0;
      return v !== 0 && v !== line;
    });
    if (!fill) clumps.push([x, y]);
  }
  return { seenBy, clumps };
}
