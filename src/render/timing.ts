// An anim's timing: option checks (dir, loop, fps, pivot, next, rest), equal frames joined, hits and marks, the frame at a time.
import type { DgpxError } from "../core/errors.ts";
import { describeValue, isRecord } from "./build-util.ts";
import type { Built, Hit } from "./built.ts";
import type { Raster } from "./raster.ts";

/** A built asset's pivot to pass on: [x, y] where it is now (an outline may have moved it), else as written. */
export const passedPivot = (b: Built): Built["pivotSpec"] => (Array.isArray(b.pivotSpec) ? [b.pivot.x, b.pivot.y] : b.pivotSpec);

/** What is wrong with an anim's rest (how long a GIF holds a one-shot's last frame); undefined when right. */
export function wrongRest(rest: unknown, loop: boolean): [message: string, hint?: string] | undefined {
  if (!(typeof rest === "number" && Number.isInteger(rest) && rest >= 0)) return [`rest is ${describeValue(rest)}; it is whole ms, 0 or more: how long a GIF holds the last frame (500 when left out)`];
  if (loop) return [`rest is ${rest}, but a loop has no last frame to hold`, "give it loop: false, or leave rest out"];
  return undefined;
}

/** What is wrong with an anim's overscan (px on each side a GIF leaves out) for a w x h picture; undefined when right. */
export function wrongOverscan(overscan: unknown, w: number, h: number): [message: string, hint?: string] | undefined {
  if (!(typeof overscan === "number" && Number.isInteger(overscan) && overscan >= 0)) return [`overscan is ${describeValue(overscan)}; it is whole px, 0 or more: what a GIF leaves out on each side`];
  if (2 * overscan >= Math.min(w, h)) return [`overscan is ${overscan}, which leaves nothing of a ${w}x${h} picture`, `under ${Math.ceil(Math.min(w, h) / 2)}`];
  return undefined;
}

// Checks shared by drawn anims (build.ts) and anims of tracks (tracks.ts); each caller runs them in its order with its own `fail`.

/** An anim's dir: one of the three ways its frames play. */
export function checkDir(dir: unknown, fail: (message: string, hint?: string) => DgpxError): void {
  if (dir !== "forward" && dir !== "reverse" && dir !== "pingpong") throw fail(`dir is ${describeValue(dir)}; it is "forward", "reverse" or "pingpong"`);
}

export function checkLoop(loop: unknown, fail: (message: string, hint?: string) => DgpxError): void {
  if (typeof loop !== "boolean") throw fail(`loop is ${describeValue(loop)}; it is true or false`);
}

/** An anim's fps, and a scene's. */
export function checkFps(fps: unknown, fail: (message: string, hint?: string) => DgpxError): void {
  if (typeof fps !== "number" || !(fps > 0)) throw fail(`fps is ${describeValue(fps)}; it is a number above 0`);
}

/** Where a written pivot lies on a w x h canvas: its middle, its bottom edge's middle, or the point given. */
export function pivotOn(spec: unknown, w: number, h: number, fail: (message: string, hint?: string) => DgpxError): { x: number; y: number } {
  if (spec === "center") return { x: w / 2, y: h / 2 };
  if (spec === "bottom") return { x: w / 2, y: h };
  if (Array.isArray(spec) && spec.length === 2 && spec.every((n) => typeof n === "number" && Number.isFinite(n))) return { x: spec[0], y: spec[1] };
  throw fail(`pivot is ${describeValue(spec)}; it is "center", "bottom" or [x, y]`);
}

/** An anim's next, the asset it goes into when it ends. `loops`: the caller's words for a looping anim, which has no end. */
export function checkNext(next: unknown, isAsset: (name: string) => boolean, loops: string | undefined, fail: (message: string, hint?: string) => DgpxError): asserts next is string {
  if (typeof next !== "string") throw fail(`next is ${describeValue(next)}; it is the name of an asset`);
  if (!isAsset(next)) throw fail(`next is '${next}', which is not an asset`);
  if (loops !== undefined) throw fail(`next is '${next}', but ${loops}`, "give it loop: false, or leave next out");
}

/**
 * Equal frames in a row joined into one longer frame: `kept` as drawn, `of` where each went. Frames with a hit or mark stay,
 * and at least two frames remain, since one would be a still.
 */
export function joinSame(lists: Raster[][], durations: number[], hitsAndMarks: Pick<Built, "hits" | "marks">): { kept: number[]; of: number[]; durations: number[] } | undefined {
  const pinned = new Set([...(hitsAndMarks.hits ?? []).map((h) => h.frame), ...Object.values(hitsAndMarks.marks ?? {}).map((m) => m.frame)]);
  const kept = [0];
  const of = [0];
  for (let k = 1; k < durations.length; k++) {
    if (pinned.has(k) || !lists.every((l) => l[k].equals(l[k - 1]))) kept.push(k);
    of.push(kept.length - 1);
  }
  if (kept.length === durations.length || kept.length < 2) return undefined;
  const lengths = kept.map(() => 0);
  durations.forEach((d, k) => {
    lengths[of[k]] += d;
  });
  return { kept, of, durations: lengths };
}

/** Hits and marks on the frames they stand on after joinSame. */
export function timedOn(hitsAndMarks: Pick<Built, "hits" | "marks">, of: number[]): Pick<Built, "hits" | "marks"> {
  return {
    ...(hitsAndMarks.hits ? { hits: hitsAndMarks.hits.map((h) => ({ ...h, frame: of[h.frame] })) } : {}),
    ...(hitsAndMarks.marks ? { marks: Object.fromEntries(Object.entries(hitsAndMarks.marks).map(([k, m]) => [k, { ...m, frame: of[m.frame] }])) } : {}),
  };
}

/** An anim's hits and marks as written, checked against its frames, with the time each frame starts. */
export function timing(hits: unknown, marks: unknown, durations: number[], dir: string, fail: (message: string, hint?: string) => DgpxError): Pick<Built, "hits" | "marks"> {
  if (hits === undefined && marks === undefined) return {};
  if (dir !== "forward") throw fail(`hits and marks read the frames forward; dir is "${dir}"`);
  const n = durations.length;
  const starts = durations.map((_, f) => durations.slice(0, f).reduce((a, d) => a + d, 0));
  const frameOf = (v: unknown, what: string) => {
    if (!Number.isInteger(v) || (v as number) < 0 || (v as number) >= n) throw fail(`${what} is ${describeValue(v)}; the frames are 0 to ${n - 1}`);
    return v as number;
  };
  const whole = (v: unknown, what: string, least: number) => {
    if (!Number.isInteger(v) || (v as number) < least) throw fail(`${what} is ${describeValue(v)}; it is a whole number, ${least} or more`);
    return v as number;
  };
  const out: Pick<Built, "hits" | "marks"> = {};
  if (hits !== undefined) {
    if (!Array.isArray(hits)) throw fail(`hits is ${describeValue(hits)}; it is a list of { frame, freeze, shake }`);
    const list = hits.map((h: unknown): Hit => {
      if (!isRecord(h)) throw fail(`a hit is ${describeValue(h)}; it is { frame, freeze, shake: { amp, ms } }`);
      for (const k of Object.keys(h)) if (!["frame", "freeze", "shake"].includes(k)) throw fail(`a hit has no '${k}'`, "a hit is { frame, freeze, shake: { amp, ms } }");
      const frame = frameOf(h.frame, "a hit's frame");
      const freeze = h.freeze === undefined ? 0 : whole(h.freeze, "a hit's freeze", 0);
      if (h.shake === undefined) {
        if (freeze === 0) throw fail(`the hit on frame ${frame} neither freezes nor shakes`);
        return { frame, at: starts[frame], freeze };
      }
      if (!isRecord(h.shake) || Object.keys(h.shake).some((k) => k !== "amp" && k !== "ms")) throw fail(`a hit's shake is ${describeValue(h.shake)}; it is { amp, ms }`);
      return { frame, at: starts[frame], freeze, shake: { amp: whole(h.shake.amp, "a shake's amp", 1), ms: whole(h.shake.ms, "a shake's ms", 1) } };
    });
    list.sort((a, b) => a.frame - b.frame);
    list.forEach((h, i) => {
      if (i > 0 && list[i - 1].frame === h.frame) throw fail(`two hits on frame ${h.frame}; a frame has one`);
    });
    if (list.length) out.hits = list;
  }
  if (marks !== undefined) {
    if (!isRecord(marks)) throw fail(`marks is ${describeValue(marks)}; it is { name: frame }, like { cancel: 6 }`);
    const named = Object.entries(marks).map(([name, f]) => {
      const frame = frameOf(f, `mark '${name}'`);
      return [name, { frame, at: starts[frame] }] as const;
    });
    if (named.length) out.marks = Object.fromEntries(named);
  }
  return out;
}

/** An anim's frames in playing order (pingpong there and back) and how long that takes. */
export function cycle(b: Built): { order: number[]; ms: number } {
  const order = b.frames.map((_, i) => i);
  if (b.dir === "reverse") order.reverse();
  if (b.dir === "pingpong") order.push(...order.slice(1, -1).reverse());
  return { order, ms: order.reduce((n, i) => n + b.durations[i], 0) };
}

/** The frame showing `u` ms into frames played in `order`, each for its own time; the last once all have played. */
export function frameIn(order: number[], durations: number[], u: number): number {
  for (const i of order) {
    if (u < durations[i]) return i;
    u -= durations[i];
  }
  return order[order.length - 1];
}

/** The frame an anim shows `t` ms after it starts: looping, or held on its last frame once played. */
export function frameAt(b: Built, t: number): number {
  const { order, ms } = cycle(b);
  return frameIn(order, b.durations, b.loop ? ((t % ms) + ms) % ms : Math.max(0, t));
}
