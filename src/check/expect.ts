// expect(): what a pose() anim must keep over all its frames, read from each frame's pose() notes.
//   cross a b              the two layers swap front and back at least twice a loop
//   ground layers          in every frame one of them stands on the ground row
//   steady layer n         it moves n px at most a frame step (default 1)
//   shows layers s         each layer shows at least share s of its px (default 0.25)
//   together lead follow n when a lead moves n px or more (default 1), a follow layer moves too, in the anim's frame
import type { ExpectDef } from "../core/model.ts";
import type { Values } from "../core/values.ts";
import type { Built, PoseNote, Renderer } from "../render/build.ts";
import type { Warning } from "./check.ts";

/** The ground row: the split picture's lowest drawn row at rest. */
function groundOf(renderer: Renderer, split: string): number {
  const cut = renderer.splitCut(split);
  const w = cut.layers[0].raster.w;
  let ground = -1;
  cut.owner.forEach((li, i) => li >= 0 && (ground = Math.max(ground, Math.floor(i / w))));
  return ground;
}

const names = (v: unknown): string[] | undefined => (typeof v === "string" ? [v] : Array.isArray(v) && v.length && v.every((s) => typeof s === "string") ? (v as string[]) : undefined);

/** The warnings of the expect()s on these built anims. */
export function expectWarnings(renderer: Renderer, built: Built[], expects: ExpectDef[], poses = renderer.poses): Warning[] {
  const out: Warning[] = [];
  for (const e of expects) {
    const b = built.find((x) => x.name === e.asset);
    if (!b) continue;
    // kind: the rule name, "args" when written wrong, "no-pose" where a frame has no pose()
    const warn = (message: string, frames?: number[], values?: Values, kind: string = e.rule) =>
      out.push({ rule: "expect", asset: e.asset, message: `expect("${e.asset}", "${e.rule}"): ${message}`, loc: renderer.project.where(e.loc), ...(frames?.length ? { frames } : {}), kind, ...(values ? { values } : {}) });
    const [lead, follow] = e.rule === "together" ? [names(e.args[0]), names(e.args[1])] : [undefined, undefined];
    const args = e.rule === "ground" || e.rule === "shows" ? names(e.args[0]) : e.rule === "cross" ? (e.args.length === 2 ? names(e.args) : undefined) : e.rule === "together" ? (lead && follow ? [...lead, ...follow] : undefined) : names(e.args[0]);
    const step = e.rule === "steady" ? (e.args[1] ?? 1) : e.rule === "together" ? (e.args[2] ?? 1) : e.rule === "shows" ? (e.args[1] ?? 0.25) : 0;
    if (!args || (e.rule === "steady" && !(Number.isInteger(step) && (step as number) >= 0)) || (e.rule === "together" && !(Number.isInteger(step) && (step as number) >= 1)) || (e.rule === "shows" && !(typeof step === "number" && step > 0 && step <= 1))) {
      warn(e.rule === "cross" ? "takes two layers" : e.rule === "ground" ? "takes a layer or a list of layers" : e.rule === "together" ? "takes the lead layers, the follow layers (each a layer or a list) and the px a lead must move to count (1)" : e.rule === "shows" ? "takes a layer or a list of layers and the least share of each that shows, above 0 and 1 at most (0.25)" : "takes a layer and the most px it may move (1)", undefined, { expect: e.rule }, "args");
      continue;
    }
    // each frame's pose() of a split with those layers
    const notes: (PoseNote | undefined)[] = b.frames.map((_, f) => poses.find((n) => n.asset === e.asset && n.frame === f && args.every((l) => l in n.offsets)));
    const missing = notes.flatMap((n, f) => (n ? [] : [f]));
    if (missing.length) {
      warn(`frame${missing.length > 1 ? "s" : ""} ${missing.join(", ")} draw${missing.length > 1 ? "" : "s"} no pose() with ${args.map((l) => `'${l}'`).join(", ")}: it can't be told there`, missing, { expect: e.rule, layers: args }, "no-pose");
      continue;
    }
    const ground = groundOf(renderer, notes[0]!.split);
    const place = (f: number, l: string) => notes[f]!.places[l];
    const loops = b.loop && b.frames.length > 1;
    // a pingpong never steps from its last frame to its first
    const round = loops && b.dir !== "pingpong";
    // movement in the anim's frame, including where the pose() was put
    const seen = (f: number, g: number, l: string) => {
      const [[ax, ay], [bx, by]] = [notes[f]!.at, notes[g]!.at];
      return Math.round(Math.max(...place(f, l).corners.map(([x, y], k) => Math.max(Math.abs(place(g, l).corners[k][0] + bx - x - ax), Math.abs(place(g, l).corners[k][1] + by - y - ay)))));
    };
    if (e.rule === "cross") {
      const [a, c] = args;
      const apart = b.frames.map((_, f) => place(f, a).cx - place(f, c).cx);
      const signs = apart.map(Math.sign).filter((s) => s !== 0);
      let swaps = 0;
      for (let i = 0; i + 1 < signs.length; i++) if (signs[i] !== signs[i + 1]) swaps++;
      if (loops && signs.length > 1 && signs[0] !== signs[signs.length - 1]) swaps++;
      if (swaps < 2) warn(`'${a}' and '${c}' swap front and back ${swaps} time${swaps === 1 ? "" : "s"} over the loop, not twice: ${a} - ${c} across by frame ${apart.join(", ")} (a walk's feet swap every half cycle)`, undefined, { layers: [a, c], swaps, min: 2, apart });
    } else if (e.rule === "ground") {
      const off_ = b.frames.flatMap((_, f) => (args.some((l) => place(f, l).bottom === ground) ? [] : [f]));
      if (off_.length) warn(`in frame${off_.length > 1 ? "s" : ""} ${off_.join(", ")} none of ${args.map((l) => `'${l}'`).join(", ")} stands on the ground row (${ground})`, off_, { layers: args, row: ground });
    } else if (e.rule === "shows") {
      // per frame and layer: the share of its drawn px that shows
      const low: string[] = [];
      const at = new Set<number>();
      const told: { layers: string[]; shares: number[]; frameNos: number[] } = { layers: [], shares: [], frameNos: [] };
      for (const l of args) {
        b.frames.forEach((_, f) => {
          const s = notes[f]!.seen[l];
          if (!s || s.drawn === 0 || s.shown / s.drawn >= (step as number)) return;
          low.push(`'${l}' ${Math.round((100 * s.shown) / s.drawn)}% in frame ${f}`);
          at.add(f);
          told.layers.push(l);
          told.shares.push(s.shown / s.drawn);
          told.frameNos.push(f);
        });
      }
      if (low.length) warn(`less than ${Math.round((step as number) * 100)}% shows: ${low.join(", ")} (a part all but hidden reads as gone)`, [...at].sort((p, q) => p - q), { min: step as number, ...told });
    } else if (e.rule === "together") {
      const alone: string[] = [];
      const at: number[] = [];
      const last = round ? b.frames.length : b.frames.length - 1;
      for (let f = 0; f < last; f++) {
        const g = (f + 1) % b.frames.length;
        const went = lead!.map((l) => [l, seen(f, g, l)] as const).filter(([, d]) => d >= (step as number));
        if (went.length && follow!.every((l) => seen(f, g, l) < 1)) {
          alone.push(`${f}->${g}: ${went.map(([l, d]) => `'${l}' ${d} px`).join(", ")}`);
          at.push(f);
        }
      }
      if (alone.length) warn(`${lead!.map((l) => `'${l}'`).join(", ")} move${lead!.length > 1 ? "" : "s"} while none of ${follow!.map((l) => `'${l}'`).join(", ")} moves: ${alone.join("; ")} (a part moving on its own, as a leg returning while the body holds still)`, at, { lead: lead!, follow: follow!, min: step as number, frameNos: at });
    } else {
      const l = args[0];
      const jumps: string[] = [];
      const at: number[] = [];
      const moved: number[] = [];
      const last = round ? b.frames.length : b.frames.length - 1;
      for (let f = 0; f < last; f++) {
        const g = (f + 1) % b.frames.length;
        // the farthest a corner of its box moved
        const d = Math.round(Math.max(...place(f, l).corners.map(([x, y], k) => Math.max(Math.abs(place(g, l).corners[k][0] - x), Math.abs(place(g, l).corners[k][1] - y)))));
        if (d > (step as number)) {
          jumps.push(`${f}->${g}: ${d} px`);
          at.push(f);
          moved.push(d);
        }
      }
      if (jumps.length) warn(`'${l}' moves more than ${step} px from one frame to the next: ${jumps.join(", ")}`, at, { layer: l, max: step as number, frameNos: at, px: moved });
    }
  }
  return out;
}
