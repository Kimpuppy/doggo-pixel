// slow-build: assets and scenes slow to build, timed by CPU and judged at the machine's usual pace (check.ts).
import { DgpxError } from "../core/errors.ts";
import { cpuNow, Renderer } from "../render/build.ts";
import { loadArtNow } from "../sandbox/loader.ts";
import type { CheckContext } from "./rules/context.ts";

/** An asset slower than this to build (ms) is told: every look, check and export of its file waits for it. */
export const SLOW_BUILD_MS = 1000;

/** Extra builds, at most, of an asset over SLOW_BUILD_MS before it is told by its least time: one build can run long under load. */
export const SLOW_BUILD_AGAIN = 2;

/** A tracks scene slower than this (ms) with all it uses is told, with its slowest parts; above the slowest example scene. */
export const SLOW_TRACKS_MS = 4000;

/**
 * A fixed sandbox job and its CPU time (ms) on the reference machine the limits are set for: builds are judged by their CPU time scaled by it,
 * which stays steady under load where raw times don't.
 */
const REFERENCE = `format(1)
pal({ k: "#000000", g: "#88cc66" })
fx("ref", { w: 64, h: 64, pivot: [0, 0], ms: Array(9).fill(40) }, (c) => {
  let s = c.frame
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    s = (s * 1103515245 + 12345 + x * y) % 2147483647
    const v = Math.sin(x * 0.3 + c.frame) * Math.cos(y * 0.2) + (s % 1000) / 1000
    if (v > 0.6) c.px(x, y, v > 1.2 ? "k" : "g")
  }
})
`;
export const REFERENCE_MS = 250;
/** The pace is worked out when a build takes over this share of the limit, by the least of this many runs of the job. */
const PACE_FROM = 0.5;
const PACE_RUNS = 2;
/** A worked-out pace is reused for this long (ms). */
const PACE_KEPT_MS = 60_000;
let pacing: { at: number; pace: number } | undefined;

/** How slow the machine is now, 1 at its usual pace: the job's least CPU time over REFERENCE_MS. */
export function machinePace(): number {
  if (pacing && Date.now() - pacing.at < PACE_KEPT_MS) return pacing.pace;
  let least = Infinity;
  for (let k = 0; k < PACE_RUNS; k++) {
    const project = loadArtNow("<dgpx-reference>.dgpx.js", { readFile: () => REFERENCE });
    try {
      const start = cpuNow();
      new Renderer(project).build("ref");
      least = Math.min(least, cpuNow() - start);
    } finally {
      project.dispose();
    }
  }
  pacing = { at: Date.now(), pace: least / REFERENCE_MS };
  return pacing.pace;
}

/** What slow-build adds when the machine runs at another pace than its usual: the CPU now and the pace. */
export function slowPaced(ms: number, pacing: number): string {
  return Math.abs(pacing - 1) < 0.05 ? "" : ` at the machine's usual pace (${Math.round(ms)} ms of CPU now, while a fixed job takes ${pacing.toFixed(2)} times its usual time)`;
}

/** What slow-build says of a slow asset; only a file's first entry says what to do, the rest point to it (first). */
export function slowAssetWords(ms: number, paced: string, builds: number, frames: number, slowMs: number, first?: string): string {
  const todo = first === undefined ? "every look, check and export of the file waits for it; work out what its frames share once, outside the function (a table of poses, the values each px keeps), read arrays by index rather than taking them apart at each px, and draw rows with c.grid" : `as told for '${first}'`;
  return `builds in ${Math.round(ms)} ms by itself${paced}, the least of ${builds} build${builds > 1 ? "s" : ""} (${frames} frame${frames > 1 ? "s" : ""}, about ${Math.round(ms / frames)} ms a frame), over ${slowMs} ms: ${todo}`;
}

/** What slow-build says of a scene that builds in ms with all it uses over tracksMs, its slowest parts named. */
export function slowTracksWords(ms: number, paced: string, builds: number, tracksMs: number, slowest: string): string {
  return `the scene builds in ${Math.round(ms)} ms with all it uses${paced}, the least of ${builds} build${builds > 1 ? "s" : ""}, over ${tracksMs} ms; the slowest parts: ${slowest}: make those faster first, or give a stretch where little moves fewer, longer frames`;
}

export function slowBuildRule(c: CheckContext, slowMs: number, again: number, pace: number | undefined): void {
  const { renderer, project, names, built, report, ran } = c;
  // slow-build: each asset, and each part the checked ones use, is timed by itself. One over the limit is built again in a freshly
  // loaded file until a build comes in under it, and told by its least time.
  if (ran("slow-build", built.length > 0, "nothing was built")) {
    const partsOf = (n: string, by: Renderer = renderer) => {
      const seen = new Set<string>();
      const todo = [...(by.uses.get(n) ?? [])];
      while (todo.length) {
        const d = todo.pop()!;
        if (d === n || seen.has(d)) continue;
        seen.add(d);
        todo.push(...(by.uses.get(d) ?? []));
      }
      return [...seen];
    };
    const framesOf = (n: string) => {
      try {
        return renderer.build(n).frames.length;
      } catch (e) {
        if (!(e instanceof DgpxError)) throw e;
        return 1;
      }
    };
    // the pace is worked out only when a build may be slow
    const timedAssets = new Set(names.flatMap((m) => [m, ...partsOf(m)]));
    const trackAnims = names.filter((m) => project.assets.get(m)?.opts.tracks !== undefined && renderer.buildMs.has(m));
    const tracksMs = slowMs * (SLOW_TRACKS_MS / SLOW_BUILD_MS);
    const timed = (r: Renderer, n: string) => {
      const parts = partsOf(n, r).map((m) => [m, r.buildMs.get(m) ?? 0] as [string, number]).sort((a, b) => b[1] - a[1]);
      return { total: (r.buildMs.get(n) ?? 0) + parts.reduce((t, [, ms]) => t + ms, 0), parts };
    };
    const mayBeSlow = Number.isFinite(slowMs) && ([...timedAssets].some((n) => (renderer.buildMs.get(n) ?? 0) > slowMs * PACE_FROM) || trackAnims.some((n) => timed(renderer, n).total > tracksMs * PACE_FROM));
    const pacing = pace ?? (mayBeSlow ? machinePace() : 1);
    const usual = (ms: number) => ms / pacing;
    const paced = (ms: number) => slowPaced(ms, pacing);
    // only the first entry carries what to do, to keep the check within budget
    let first: string | undefined;
    // a scene using an asset told here is not told as well
    const told = new Set<string>();
    for (const n of timedAssets) {
      let least = renderer.buildMs.get(n) ?? 0;
      let builds = 1;
      for (; builds <= again && usual(least) > slowMs; builds++) {
        let fresh: typeof project | undefined;
        try {
          fresh = project.reload();
          const r = new Renderer(fresh);
          r.build(n);
          least = Math.min(least, r.buildMs.get(n) ?? 0);
        } catch (e) {
          if (!(e instanceof DgpxError)) throw e;
        } finally {
          fresh?.dispose();
        }
      }
      if (usual(least) <= slowMs) continue;
      const [ms, atPace, frames] = [usual(least), paced(least), framesOf(n)];
      const message = slowAssetWords(ms, atPace, builds, frames, slowMs, first);
      // cpu and pace only when the machine runs off its usual pace
      const values = { ms, builds, frames, max: slowMs, ...(atPace ? { cpu: least, pace: pacing } : {}), ...(first === undefined ? {} : { first }) };
      first ??= n;
      told.add(n);
      report.look.push({ rule: "slow-build", asset: n, frames: [], at: [], message, kind: "asset", values });
    }
    // a scene with all it uses, rebuilt while over the limit and told by its least time with its slowest parts;
    // skipped when it or a part was already told
    for (const n of trackAnims) {
      if (told.has(n) || partsOf(n).some((m) => told.has(m))) continue;
      let best = timed(renderer, n);
      let builds = 1;
      for (; builds <= again && usual(best.total) > tracksMs; builds++) {
        let fresh: typeof project | undefined;
        try {
          fresh = project.reload();
          const r = new Renderer(fresh);
          r.build(n);
          const now = timed(r, n);
          if (now.total < best.total) best = now;
        } catch (e) {
          if (!(e instanceof DgpxError)) throw e;
        } finally {
          fresh?.dispose();
        }
      }
      if (usual(best.total) <= tracksMs) continue;
      const parts = best.parts.slice(0, 3).map(([m, ms]) => [m, usual(ms)] as const);
      const slowest = parts.map(([m, ms]) => `'${m}' ${Math.round(ms)} ms`).join(", ");
      const [ms, atPace] = [usual(best.total), paced(best.total)];
      const values = { ms, builds, max: tracksMs, ...(atPace ? { cpu: best.total, pace: pacing } : {}), parts: parts.map(([m]) => m), partMs: parts.map(([, ms]) => ms) };
      report.look.push({ rule: "slow-build", asset: n, frames: [], at: [], message: slowTracksWords(ms, atPace, builds, tracksMs, slowest), kind: "tracks", values });
    }
  }
}
