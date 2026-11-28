// seam, checkArt's rule on assets that repeat (check.ts).
import type { Values } from "../../core/values.ts";
import { tileSeamFlaws } from "../tileSeam.ts";
import type { CheckContext } from "./context.ts";

export function seamRule(c: CheckContext): void {
  const { built, report, ran } = c;
  // seam (look): where a tile's copies meet, a broken repeat or a cut (tileSeam.ts)
  const tiled = built.filter((b) => b.tile !== undefined);
  if (ran("seam", tiled.length > 0, "no asset repeats (tile)")) {
    for (const b of tiled) {
      const found = new Map<string, { frames: number[]; at: [number, number][]; kind: string; values: Values }>();
      b.frames.forEach((f, i) => {
        for (const s of tileSeamFlaws(f, b.tile!)) {
          const hit = found.get(s.message) ?? found.set(s.message, { frames: [], at: s.runs.map(([a]): [number, number] => (s.axis === "x" ? [0, a] : [a, 0])), kind: s.kind, values: { tile: b.tile!, axis: s.axis, ...s.values } }).get(s.message)!;
          hit.frames.push(i);
        }
      });
      for (const [message, hit] of found) report.look.push({ rule: "seam", asset: b.name, message: `tile "${b.tile}": ${message}`, ...hit });
    }
  }
}
