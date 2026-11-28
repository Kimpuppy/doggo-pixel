// checkArt's rules on an asset's canvas (check.ts): pivot-ground, clipped.
import type { CheckContext } from "./context.ts";

export function pivotGroundRule(c: CheckContext): void {
  const { project, built, report, ran } = c;
  // pivot-ground: a bottom pivot with nothing on the bottom row floats; split() layers keep their picture's pivot, so are skipped
  const grounded = built.filter((b) => b.pivotSpec === "bottom" && project.assets.get(b.name)!.opts.split === undefined);
  if (ran("pivot-ground", grounded.length > 0, 'no asset has pivot: "bottom"')) {
    for (const b of grounded) {
      const empty = b.frames.map((f, i) => (Array.from({ length: f.w }, (_, x) => f.get(x, f.h - 1)).every((v) => v === 0) ? i : -1)).filter((i) => i >= 0);
      if (empty.length) {
        report.warnings.push({ rule: "pivot-ground", asset: b.name, frames: empty, message: `pivot is "bottom" but the bottom row is empty on frame${empty.length > 1 ? "s" : ""} ${empty.join(", ")}: it will float` });
      }
    }
  }
}

export function clippedRule(c: CheckContext): void {
  const { renderer, built, report, ran } = c;
  // clipped: drawing that fell outside its canvas
  if (ran("clipped", built.length > 0, "the file defines no assets")) {
    for (const c of renderer.clips.filter((c) => built.some((b) => b.name === c.asset))) {
      const b = renderer.build(c.asset);
      report.warnings.push({ rule: "clipped", asset: c.asset, loc: c.loc, frames: c.frames, message: `${c.pixels} px drawn outside the ${b.w}x${b.h} canvas were lost${c.track ? `; a track that goes off it on purpose says so with clip: [0, 0, ${b.w}, ${b.h}]` : ""}`, values: { px: c.pixels, w: b.w, h: b.h, byTrack: !!c.track } });
    }
  }
}
