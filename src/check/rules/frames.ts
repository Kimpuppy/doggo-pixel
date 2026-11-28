// checkArt's rules on an anim's frames (check.ts): duplicate-frame, fx-tail, loop-seam, short-frame.
import { gifPlay } from "../../output/export.ts";
import type { Built } from "../../render/build.ts";
import type { Raster } from "../../render/raster.ts";
import type { CheckContext } from "./context.ts";

/** An fx's last frame drawing at least this share of its fullest frame is cut off when it ends. */
export const FX_TAIL_SHARE = 0.25;
/** A loop's last step is a jump from this many px, over this many times its usual step and above every other step. */
export const LOOP_SEAM_MIN = 8;
export const LOOP_SEAM_TIMES = 2;

const same = (a: Raster, b: Raster) => a.equals(b);
/** A GIF plays nothing shorter. */
const SHORTEST_FRAME_MS = 20;
const drawnPixels = (f: Raster) => f.data.reduce((n, v) => n + (v !== 0 ? 1 : 0), 0);
const changedPixels = (a: Raster, b: Raster) => a.data.reduce((n, v, i) => n + (v !== b.data[i] ? 1 : 0), 0);

export function duplicateFrameRule(c: CheckContext, anims: Built[], layersOnly: Set<string>): void {
  const { project, report, ran } = c;
  // duplicate-frame: two frames in a row the same, or a loop's last the same as its first; scenes are left out
  if (ran("duplicate-frame", anims.length > 0, "no animation has 2 frames or more")) {
    const empty = (f: Raster) => f.data.every((v) => v === 0);
    for (const b of anims) {
      if (layersOnly.has(b.name)) continue;
      const n = b.frames.length;
      // all one drawing: told once
      if (b.frames.every((f) => same(f, b.frames[0]))) {
        report.warnings.push({ rule: "duplicate-frame", asset: b.name, frames: [0, n - 1], message: `all ${n} frames are the same: nothing moves; one frame would do, lasting the whole time (or a sprite)`, kind: "all-same", values: { frames: n } });
        continue;
      }
      // in an fx or tracks anim, a frame kept apart for a hit or mark may repeat the one before
      const opts = project.assets.get(b.name)!.opts;
      const pinned = opts.fx || opts.tracks ? new Set([...(b.hits ?? []).map((h) => h.frame), ...Object.values(b.marks ?? {}).map((m) => m.frame)]) : new Set<number>();
      for (let i = 0; i + 1 < n; i++) {
        if (!pinned.has(i + 1) && same(b.frames[i], b.frames[i + 1])) {
          report.warnings.push({ rule: "duplicate-frame", asset: b.name, frames: [i, i + 1], message: `frames ${i} and ${i + 1} are the same: it reads as a stutter; give one frame more time with ms or hold instead`, kind: "in-a-row", values: { frame: i, other: i + 1 } });
        }
      }
      // an empty first and last frame are one empty stretch, not a repeat
      if (b.loop && b.dir !== "pingpong" && same(b.frames[0], b.frames[n - 1]) && !empty(b.frames[0])) {
        report.warnings.push({ rule: "duplicate-frame", asset: b.name, frames: [n - 1, 0], message: "the last frame is the same as the first: the loop shows it twice in a row", kind: "loop-ends" });
      }
    }
  }
}

export function fxTailRule(c: CheckContext): void {
  const { project, built, report, ran } = c;
  // fx-tail: a one-shot effect that still draws much on its last frame vanishes all at once
  const shots = built.filter((b) => project.assets.get(b.name)!.opts.fx && !b.loop && !b.next && b.dir === "forward" && b.frames.length >= 2);
  if (ran("fx-tail", shots.length > 0, "no fx of 2 frames or more plays once, forward")) {
    for (const b of shots) {
      const [last, peak] = [drawnPixels(b.frames[b.frames.length - 1]), Math.max(...b.frames.map(drawnPixels))];
      if (peak > 0 && last / peak >= FX_TAIL_SHARE) {
        report.warnings.push({ rule: "fx-tail", asset: b.name, frames: [b.frames.length - 1], message: `its last frame still draws ${last} px, ${Math.round((last / peak) * 100)}% of its fullest (${peak} px): it vanishes all at once; fade() it out or add a frame`, values: { px: last, share: last / peak, peak } });
      }
    }
  }
}

export function loopSeamRule(c: CheckContext): void {
  const { built, report, ran } = c;
  // loop-seam (look): a loop's step from its last frame to its first, against its usual step
  const loops = built.filter((b) => b.kind === "anim" && b.loop && b.dir !== "pingpong" && b.frames.length >= 3 && !b.placed);
  if (ran("loop-seam", loops.length > 0, "no loop of 3 frames or more plays one way")) {
    for (const b of loops) {
      const n = b.frames.length;
      const steps = b.frames.slice(1).map((f, i) => changedPixels(b.frames[i], f)).sort((x, y) => x - y);
      const usual = steps[Math.floor(steps.length / 2)];
      const seam = changedPixels(b.frames[n - 1], b.frames[0]);
      // past every other step too: a loop of two poses has big steps throughout
      if (seam >= LOOP_SEAM_MIN && seam > usual * LOOP_SEAM_TIMES && seam > steps[steps.length - 1]) {
        report.look.push({ rule: "loop-seam", asset: b.name, frames: [n - 1, 0], at: [], message: `the loop's step from frame ${n - 1} to 0 changes ${seam} px; a step usually changes ${usual}: it can read as a jump, unless meant`, values: { frame: n - 1, other: 0, px: seam, usual } });
      }
    }
  }
}

export function shortFrameRule(c: CheckContext, anims: Built[]): void {
  const { report, ran } = c;
  // short-frame: tracks whose times don't share a step leave stretches of a few ms, which a GIF can't play
  if (ran("short-frame", anims.length > 0, "no animation has 2 frames or more")) {
    for (const b of anims) {
      const short = b.durations.flatMap((d, i) => (d < SHORTEST_FRAME_MS ? [i] : []));
      if (short.length) report.warnings.push({ rule: "short-frame", asset: b.name, frames: short, message: `${short.length} frame${short.length > 1 ? "s" : ""} under ${SHORTEST_FRAME_MS} ms, the least a GIF plays: keep every ms, at, until and show on one step`, kind: "frames", values: { frames: short.length, min: SHORTEST_FRAME_MS } });
      // (look) a hit's shake cuts frames into pieces; one under 20 ms plays as 20, taking time from its neighbours
      if (!b.hits?.some((h) => h.shake)) continue;
      const played = gifPlay(b);
      const pieces: { ms: number; of: number }[] = [];
      played.frames.forEach((f, i) => {
        const last = pieces[pieces.length - 1];
        if (last && same(played.frames[i - 1], f)) last.ms += played.delays[i];
        else pieces.push({ ms: played.delays[i], of: played.of[i] });
      });
      const cut = [...new Set(pieces.filter((p) => p.ms < SHORTEST_FRAME_MS && p.of >= 0).map((p) => p.of))].sort((a, z) => a - z);
      if (cut.length) report.look.push({ rule: "short-frame", asset: b.name, frames: cut, at: [], message: `a shake's 40 ms throws leave a piece of frame${cut.length > 1 ? "s" : ""} ${cut.slice(0, 6).join(", ")}${cut.length > 6 ? ", ..." : ""} under ${SHORTEST_FRAME_MS} ms in its GIF, played as ${SHORTEST_FRAME_MS} from those beside: keep the freeze and the frames the shake crosses in 20 ms steps`, kind: "shake-pieces", values: { frameNos: cut, min: SHORTEST_FRAME_MS } });
    }
  }
}
