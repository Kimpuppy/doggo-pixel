// ramp-gap, checkArt's rule on the file's ramps (check.ts).
import { oklabDistance, RAMP_GAP_MIN } from "../../core/oklab.ts";
import type { CheckContext } from "./context.ts";

export function rampGapRule(c: CheckContext): void {
  const { project, report, ran } = c;
  // ramp-gap: neighboring ramp steps too close to tell apart, in the palette and in each palettes()
  if (ran("ramp-gap", project.ramps.length > 0, "the file has no ramps()")) {
    const palettes: [string, (k: string) => number, string?][] = [
      ["", (k) => project.palette.get(k)!.color],
      ...[...project.palettes.values()].map((p): [string, (k: string) => number, string] => [` in palette '${p.name}'`, (k) => p.colors.get(k)!, p.name]),
    ];
    for (const [where, color, palette] of palettes) {
      for (const ramp of project.ramps) {
        const keys = [...ramp.keys];
        for (let i = 0; i + 1 < keys.length; i++) {
          const d = oklabDistance(color(keys[i]), color(keys[i + 1]));
          if (d < RAMP_GAP_MIN) {
            report.warnings.push({
              rule: "ramp-gap",
              loc: project.where(ramp.loc),
              message: `'${keys[i]}' and '${keys[i + 1]}' in ramp "${ramp.keys}" are ${d.toFixed(3)} apart in OKLab${where}; steps read apart from about ${RAMP_GAP_MIN}: spread the ramp or merge the two`,
              values: { key: keys[i], other: keys[i + 1], ramp: ramp.keys, gap: d, min: RAMP_GAP_MIN, ...(palette === undefined ? {} : { palette }) },
            });
          }
        }
      }
    }
  }
}
