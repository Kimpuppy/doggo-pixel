// The keys veils make (veil.ts) and their colours, kept before any build so an index never depends on build order.
import { DgpxError } from "../core/errors.ts";
import type { Color } from "../core/model.ts";
import type { Renderer } from "./build.ts";
import { isRecord } from "./build-util.ts";
import { stepCopies, trackSpan } from "./track-steps.ts";
import { ANSWER, readVeil, veilColor } from "./veil.ts";

/** Veil keys are single characters from the private use area; VEIL_KEYS is how many it holds. */
const VEIL_KEY_START = 0xe000;
export const VEIL_KEYS = 6400;

export function withVeils(renderer: Renderer, colors: Color[]): Color[] {
  for (const m of renderer.veilMade) colors.push(veilColor(colors[m.under - 1], m.veil, m.strength, m.veil.by.get(renderer.fileKeys[m.root - 1]) ?? ANSWER, m.color));
  return colors;
}

/**
 * Keeps a key for each key a veil can lie on at each step, read from the file before any build; later veils also lie on earlier
 * veils' keys. A veil that can't be read is reported when its track is built.
 */
export function makeVeilKeys(renderer: Renderer): void {
  for (const asset of renderer.project.assets.values()) {
    if (!Array.isArray(asset.opts.tracks)) continue;
    // each key that can be on the canvas, and when: a veil-made key only while all its veils show
    const reach = new Map<number, [number, number]>(renderer.fileKeys.map((_, i) => [i + 1, [-Infinity, Infinity]]));
    // `as` steps become one track each, as in tracks(), which reports bad ones
    const quiet = (message: string) => new DgpxError("option", message);
    const tracks = (asset.opts.tracks as unknown[]).flatMap((t) => {
      try {
        return stepCopies(t, quiet) ?? [t];
      } catch {
        return [t];
      }
    });
    for (const track of tracks) {
      if (!isRecord(track) || track.veil === undefined) continue;
      const veil = readVeil(track.veil, (k) => renderer.index.has(k));
      if (typeof veil === "string") continue;
      const tables = renderer.veils.get(veil.id) ?? new Map<number, Map<number, number>>();
      renderer.veils.set(veil.id, tables);
      const span = trackSpan(track);
      const counted = `${asset.name}\u0000${String(track.asset)}`;
      const count = renderer.veilCounts.get(counted) ?? { anim: asset.name, track: String(track.asset), made: 0, wanted: 0 };
      renderer.veilCounts.set(counted, count);
      for (const [under, when] of [...reach]) {
        const [from, to] = [Math.max(when[0], span[0]), Math.min(when[1], span[1])];
        if (from >= to) continue; // never present while this track shows
        const root = under > renderer.fileKeys.length ? renderer.veilMade[under - renderer.fileKeys.length - 1].root : under;
        const answer = veil.by.get(renderer.fileKeys[root - 1]) ?? ANSWER;
        // a veil whose strength changes lies on its ladder's levels, each a step of its own
        for (const [step, strength, color] of veil.levels ?? veil.steps.map(([key, st, c]) => [renderer.index.get(key)!, st, c] as const)) {
          const table = tables.get(step) ?? new Map<number, number>();
          tables.set(step, table);
          if (!table.has(under) && answer.gain === 0 && answer.add === 0) table.set(under, under);
          if (!table.has(under) && renderer.veilMade.length < VEIL_KEYS) {
            renderer.veilMade.push({ under, root, veil, strength, color });
            renderer.keys.push(String.fromCharCode(VEIL_KEY_START + renderer.veilMade.length - 1));
            table.set(under, renderer.keys.length);
            count.made++;
          } else if (!table.has(under)) count.wanted++;
          const made = table.get(under);
          if (made !== undefined && made !== under) {
            const had = reach.get(made);
            reach.set(made, had ? [Math.min(had[0], from), Math.max(had[1], to)] : [from, to]);
          }
        }
      }
    }
  }
}
