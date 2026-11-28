// checkArt's rules on what pose() and turns did (check.ts): expect, revealed, detached, bend, rod, line-clump, turn.
import type { TurnNote } from "../../render/build.ts";
import { cleanAngle } from "../../render/draw.ts";
import { expectWarnings } from "../expect.ts";
import type { CheckContext } from "./context.ts";

/** What a turn surely lost, in words: dots no pixel comes from, sections gone or in pieces, materials apart. */
function turnLost(n: TurnNote): string {
  const lost = [
    ...(n.dots.length ? [`${n.dots.length} dot${n.dots.length === 1 ? "" : "s"} lost (${n.dots.map((d) => d.key).join(", ")})`] : []),
    ...n.sections.map((s) => `${s.key} ${s.size} px ${s.pieces ? `in ${s.pieces} pieces` : "gone"}`),
    ...n.apart.map(([a, b]) => `${a} and ${b} touch no more`),
  ];
  return lost.length ? lost.join(", ") : "no dot or section lost, no materials apart";
}

export function expectRule(c: CheckContext): void {
  const { renderer, project, built, report, ran, poseNotes } = c;
  // expect: what a pose() anim must keep over all its frames (expect.ts)
  const expects = project.expects.filter((e) => built.some((b) => b.name === e.asset));
  if (ran("expect", expects.length > 0, "no expect() on the assets checked")) report.warnings.push(...expectWarnings(renderer, built, expects, poseNotes));
}

export function revealedRules(c: CheckContext): void {
  const { built, report, ran, poseNotes } = c;
  // revealed / detached (look): moved layers show what the rest pose hides, or leave a layer touching its parent nowhere visible
  const poses = poseNotes.filter((n) => n.moved.length > 0 && built.some((b) => b.name === n.asset));
  if (ran("revealed", poses.length > 0, "no pose() moves a layer")) {
    for (const n of poses.filter((n) => n.revealed.length || n.holes.length)) {
      const shown = n.revealed.length ? `${n.revealed.length} px hidden at rest show (under-paint, beneath)` : "";
      const holes = n.holes.length ? `${n.holes.length} clear px closed in that the picture hasn't` : "";
      const values = { frame: n.frame, split: n.split, moved: n.moved, ...(n.revealed.length ? { revealed: n.revealed.length } : {}), ...(n.holes.length ? { holes: n.holes.length } : {}) };
      report.look.push({ rule: "revealed", asset: n.asset, message: `frame ${n.frame}: pose("${n.split}") moves ${n.moved.join("; ")}: ${[shown, holes].filter(Boolean).join("; ")}`, at: [...n.holes, ...n.revealed], frames: [n.frame], values });
    }
  }
  if (ran("detached", poses.some((n) => n.attached), "no pose() moves a split with attached layers")) {
    for (const n of poses) {
      for (const d of n.detached) {
        report.look.push({ rule: "detached", asset: n.asset, message: `frame ${n.frame}: pose("${n.split}") leaves '${d.layer}' (attached to '${d.parent}') touching it nowhere visible: it floats`, frames: [n.frame], at: [], values: { frame: n.frame, split: n.split, layer: d.layer, parent: d.parent } });
      }
    }
  }
}

export function bendRules(c: CheckContext): void {
  const { built, report, ran, poseNotes } = c;
  // bend (look): a layer bent at its joint outside its split's bend [least, most]; planted: only where it stands on the ground
  const drawnPoses = poseNotes.filter((n) => built.some((b) => b.name === n.asset));
  if (ran("bend", drawnPoses.some((n) => n.bends.length > 0), "no pose() moves a split with a layer that has bend")) {
    for (const n of drawnPoses) {
      for (const b of n.bends) {
        if ((b.planted && !b.grounded) || (b.deg >= b.range[0] - 1e-6 && b.deg <= b.range[1] + 1e-6)) continue;
        const [x, y] = b.at.map((v) => +v.toFixed(1));
        report.look.push({ rule: "bend", asset: n.asset, message: `frame ${n.frame}: pose("${n.split}") bends '${b.layer}' ${+b.deg.toFixed(1)} degrees at its joint (${x}, ${y}) on '${b.parent}', outside [${b.range.join(", ")}]: bones ${+b.bones[0].toFixed(1)} and ${+b.bones[1].toFixed(1)} degrees clockwise from hanging${b.planted ? ", standing on the ground" : ""}`, frames: [n.frame], at: [[Math.floor(b.at[0]), Math.floor(b.at[1])]], values: { frame: n.frame, split: n.split, layer: b.layer, parent: b.parent, deg: b.deg, x, y, min: b.range[0], max: b.range[1], bones: [b.bones[0], b.bones[1]], planted: !!b.planted } });
      }
    }
  }

  // rod (look): a rod left out of a pose as a sliver, 3 px or fewer of it showing
  if (ran("rod", drawnPoses.some((n) => n.rods.length > 0), "no pose() moves a split with a rod")) {
    for (const n of drawnPoses) {
      for (const r of n.rods.filter((r) => r.dropped)) {
        report.look.push({ rule: "rod", asset: n.asset, message: `frame ${n.frame}: pose("${n.split}") leaves out rod '${r.layer}': ${r.shown} of its ${r.cells} px showed, a sliver, so what lies behind it shows instead`, frames: [n.frame], at: [r.from, r.to].map(([x, y]) => [Math.floor(x), Math.floor(y)] as [number, number]), values: { frame: n.frame, split: n.split, layer: r.layer, shown: r.shown, px: r.cells } });
      }
    }
  }
  // line-clump (look): the rods' line pass drew cells touching no fill, a line on a line where two parts meet
  if (ran("line-clump", drawnPoses.some((n) => n.rods.length > 0), "no pose() moves a split with a rod")) {
    for (const n of drawnPoses.filter((n) => n.clumps.length)) {
      report.look.push({ rule: "line-clump", asset: n.asset, message: `frame ${n.frame}: pose("${n.split}") draws ${n.clumps.length} line px touching no fill on any side: a line on a line where parts meet`, at: n.clumps, frames: [n.frame], values: { frame: n.frame, split: n.split, px: n.clumps.length } });
    }
  }
}

export function turnRule(c: CheckContext): void {
  const { built, report, ran, turnNotes } = c;
  // turn (look): every RotSprite turn, with what it surely lost; each is listed since small shape changes aren't counted
  const turns = turnNotes.filter((n) => built.some((b) => b.name === n.asset));
  if (ran("turn", turns.length > 0, "nothing is turned but by quarter turns")) {
    const groups = new Map<string, TurnNote[]>();
    for (const n of turns) {
      const key = JSON.stringify([n.asset, n.part, n.layer, n.asked, n.deg, turnLost(n)]);
      groups.set(key, [...(groups.get(key) ?? []), n]);
    }
    for (const notes of groups.values()) {
      const n = notes[0];
      const deg = +n.deg.toFixed(2);
      const what = n.layer !== undefined ? `layer '${n.layer}' of pose("${n.part}")` : `'${n.part}'`;
      const asked = n.asked !== n.deg ? ` (rot ${n.asked}, snapped)` : "";
      const clean = +cleanAngle(n.deg).toFixed(2);
      const tries = [
        "a quarter turn (90, 180, 270) moves its pixels exactly",
        ...(clean !== deg ? [`${clean} is the nearest clean angle (straight edges on even slopes${n.layer === undefined ? ", snap: true" : ""})`] : []),
        ...(n.thin ? ["it is 4 px across or less: if it is a line (a blade, a staff), drawn again at the angle with band() it stays even"] : []),
        ...(n.dots.length ? ["keep small details (eyes, emblems) parts of their own, moved and not turned"] : []),
      ];
      const frames = [...new Set(notes.map((m) => m.frame))].sort((a, b) => a - b);
      const at = [...new Map(notes.flatMap((m) => [...m.dots.map((d) => d.at), ...m.sections.map((s) => s.at)]).map((p) => [p.join(","), p])).values()];
      report.look.push({
        rule: "turn",
        asset: n.asset,
        message: `${what} turned ${deg}°${asked} by RotSprite: ${turnLost(n)}; a small shape gone round or clumped isn't counted: look at it. To try: ${tries.join("; ")}`,
        at,
        frames,
        values: { part: n.part, ...(n.layer !== undefined ? { layer: n.layer } : {}), deg: n.deg, ...(n.asked !== n.deg ? { asked: n.asked } : {}), ...(n.dots.length ? { dots: n.dots.length } : {}), ...(clean !== deg ? { clean } : {}), thin: !!n.thin },
      });
    }
  }
}
