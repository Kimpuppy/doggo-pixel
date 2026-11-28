// When a track can show, and a track with `as` steps split into one track per step.
import type { DgpxError } from "../core/errors.ts";
import { describeValue, isRecord } from "./build-util.ts";

/** When a track can show on its anim's clock; open-ended when that needs a build to tell. */
export function trackSpan(track: Record<string, unknown>): [number, number] {
  const num = (v: unknown, or: number) => (typeof v === "number" ? v : or);
  const window = Array.isArray(track.show) ? track.show : [];
  const end = track.lag ? Infinity : Math.min(num(track.until, Infinity), num(window[1], Infinity));
  return [Math.max(num(track.at, 0), num(window[0], -Infinity)), end];
}

/**
 * A track with `as` steps ([[keys, ms], ...] or [keys, ms, fade]) as one track per step, from `first` (else when it first shows),
 * each for its ms, cut at its show's to and its until. A still track takes at and until instead of show. undefined without steps.
 */
export function stepCopies(t: unknown, fail: (message: string, hint?: string) => DgpxError, first?: number, still = false): Record<string, unknown>[] | undefined {
  if (!isRecord(t) || !Array.isArray(t.as)) return undefined;
  const named = typeof t.asset === "string" ? t.asset : describeValue(t.asset);
  const steps = t.as as unknown[];
  const fades = (st: unknown[]) => st.length === 2 || (typeof st[2] === "number" && st[2] >= 0 && st[2] < 1);
  if (!steps.length || !steps.every((st) => Array.isArray(st) && (st.length === 2 || st.length === 3) && typeof st[0] === "string" && Number.isInteger(st[1]) && (st[1] as number) > 0 && fades(st))) {
    throw fail(`track '${named}': as is ${describeValue(t.as)}; it is a palette key, several from dark to light, or steps one after another: [["w", 40], ["w", 40, 0.5]], keys, whole ms and a fade if it has its own`);
  }
  if (t.name !== undefined) throw fail(`track '${named}': its as steps make a track of each step, and a name is one track's`, "give the name to a track of its own");
  if (t.show !== undefined && !(Array.isArray(t.show) && t.show.length === 2 && t.show.every(Number.isInteger) && t.show[0] >= 0 && t.show[1] > t.show[0])) throw fail(`track '${named}': show is ${describeValue(t.show)}; it is [from, to] in whole ms, on the anim's clock`);
  const window = t.show as [number, number] | undefined;
  const whole = (v: unknown, or: number) => (Number.isInteger(v) ? (v as number) : or);
  const to = Math.min(window?.[1] ?? Infinity, whole(t.until, Infinity));
  let s = first ?? Math.max(window?.[0] ?? 0, whole(t.at, 0));
  const out: Record<string, unknown>[] = [];
  for (const [keys, ms, fade] of steps as [string, number, number?][]) {
    const end = Math.min(s + ms, to);
    // a step's own fade in place of the track's
    const own = fade === undefined ? {} : { fade };
    if (s < end) out.push(still ? { ...t, as: keys, ...own, at: s, until: end } : { ...t, as: keys, ...own, show: [s, end] });
    s += ms;
  }
  if (!out.length) throw fail(`track '${named}': none of its as steps shows: they start at ${first ?? s}, and it shows no further than ${to}`, "its steps start when it first shows: its at, or its show's from if later");
  return out;
}
