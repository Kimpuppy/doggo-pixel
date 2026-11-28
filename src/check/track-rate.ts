// track-rate: tracks changing every second or third frame beside one changing every frame; fills Built.uneven (check.ts).
import type { Built } from "../render/built.ts";
import type { Raster } from "../render/raster.ts";

/**
 * Told: a track resting every other (or third) frame UNEVEN_RESTS times in a row, while the anim changes UNEVEN_SWING times as many
 * px (UNEVEN_PX at least) on its change frames as on its rests. Tuned on one case; shorter or milder ones read as a beat.
 */
const UNEVEN_RESTS = 8;
const UNEVEN_SWING = 2.5;
const UNEVEN_PX = 300;

/**
 * Each track's longest stretch changing every second or third frame while another changes on every frame between.
 * shown[i][k]: what track i drew on frame k and where; times: frame starts; repeating tracks are left out (loops keep their beat).
 */
export function unevenTracks(names: string[], shown: ({ picture: Raster; dx: number; dy: number } | undefined)[][], frames: Raster[], times: number[], total: number, repeating: boolean[]): NonNullable<Built["uneven"]> {
  // px a frame changes from the one before, counted lazily
  const steps = new Map<number, number>();
  const step = (k: number) => {
    let c = steps.get(k);
    if (c === undefined) {
      const [was, now] = [frames[k - 1].data, frames[k].data];
      c = 0;
      for (let at = 0; at < now.length; at++) if (now[at] !== was[at]) c++;
      steps.set(k, c);
    }
    return c;
  };
  const middle = (vs: number[]) => {
    const sorted = [...vs].sort((a, z) => a - z);
    return sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  };
  const drawn = (e: { picture: Raster } | undefined) => !!e && e.picture.data.some((v) => v !== 0);
  const changed = shown.map((byFrame) =>
    times.map((_, k) => {
      if (k === 0) return false;
      const [a, b] = [byFrame[k - 1], byFrame[k]];
      if (!drawn(a) || !drawn(b)) return drawn(a) !== drawn(b);
      return a!.dx !== b!.dx || a!.dy !== b!.dy || (a!.picture !== b!.picture && !a!.picture.equals(b!.picture));
    }),
  );
  const ms = (k: number) => (times[k + 1] ?? total) - times[k];
  const usual = (steps: number[]) => {
    const count = new Map<number, number>();
    for (const s of steps) count.set(s, (count.get(s) ?? 0) + 1);
    return [...count].sort((a, z) => z[1] - a[1] || a[0] - z[0])[0][0];
  };
  const out: NonNullable<Built["uneven"]> = [];
  names.forEach((name, i) => {
    if (repeating[i]) return;
    const at = changed[i].flatMap((c, k) => (c ? [k] : []));
    let best: NonNullable<Built["uneven"]>[number] | undefined;
    let bestRests = 0;
    // stretches of changes 2-3 frames apart, then the part of each where another track changed on every frame
    for (let a = 0; a < at.length - 1; ) {
      let b = a;
      while (b + 1 < at.length && at[b + 1] - at[b] >= 2 && at[b + 1] - at[b] <= 3) b++;
      for (let j = 0; b - a >= UNEVEN_RESTS && j < names.length; j++) {
        if (j === i || names[j] === name) continue;
        // the run of changes whose frames up to the next change the other changed on, every one
        for (let s = a; s < b; ) {
          let e = s;
          while (e < b && Array.from({ length: at[e + 1] - at[e] }, (_, d) => at[e] + 1 + d).every((k) => changed[j][k])) e++;
          // median change on its change frames against its rest frames
          if (e - s >= UNEVEN_RESTS && e - s > bestRests) {
            const on = middle(Array.from({ length: e - s }, (_, d) => step(at[s + d + 1])));
            const off = middle(Array.from({ length: at[e] - at[s] }, (_, d) => at[s] + 1 + d).filter((k) => !at.includes(k)).map(step));
            if (on >= UNEVEN_PX && on >= UNEVEN_SWING * off) {
              bestRests = e - s;
              const gaps = Array.from({ length: e - s }, (_, d) => times[at[s + d + 1]] - times[at[s + d]]);
              const between = Array.from({ length: at[e] - at[s] }, (_, d) => ms(at[s] + 1 + d));
              best = { asset: name, with: names[j], from: times[at[s]], to: times[at[e]], every: usual(gaps), withEvery: usual(between), on, off };
            }
          }
          s = Math.max(e, s + 1);
        }
      }
      a = Math.max(b, a + 1);
    }
    if (best) out.push(best);
  });
  return out;
}
