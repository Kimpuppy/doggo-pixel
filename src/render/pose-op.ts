// pose() of op(): a split's layers composed in a pose (pose.ts), its pivot on (x, y), with the note it leaves.
import type { DgpxError } from "../core/errors.ts";
import type { OpItem, SplitDef } from "../core/model.ts";
import { N4 } from "../core/regions.ts";
import type { Renderer } from "./build.ts";
import { describeValue } from "./build-util.ts";
import type { Built, Ctx } from "./built.ts";
import { angleGap, composePose, reachTurns, turnsInAll, type Reach, type RodOver } from "./pose.ts";
import type { Raster } from "./raster.ts";
import type { SplitCut } from "./split.ts";

/**
 * pose(split, x, y, { layer: [dx, dy] }): the split's layers composed in that pose, its pivot on (x, y). It notes where each layer
 * went and, when one moved, what it showed, the holes it closed and the layers left floating (for the check).
 */
export function pose(renderer: Renderer, r: Raster, op: OpItem, c: Ctx, fail: (m: string, h?: string) => DgpxError, num: (i: number, n: string) => number): void {
  const [name, , , raw] = op.args;
  const def = typeof name === "string" ? renderer.project.splits.get(name) : undefined;
  if (!def) throw fail(`${describeValue(name)} (argument 1) is not a split()`, `splits: ${[...renderer.project.splits.keys()].join(", ") || "none"}`);
  const [x, y] = [num(1, "x"), num(2, "y")];
  const layers = def.layers.map((l) => l.name);
  const offsets = new Map<string, [number, number, number]>();
  const pictures = new Map<number, Raster>();
  // a layer drawn by one of its angles' drawings: the point that drawing was turned about
  const turnedAbout = new Map<number, [number, number]>();
  // a rod's keys across it in this pose
  const rodKeys = new Map<number, number[]>();
  // a stretching layer's move of the rest of it in this pose
  const stretchBy = new Map<number, [number, number]>();
  // rods whose stripe this pose leaves out
  const noStripe = new Set<number>();
  // rods' past, start and hem this pose sets
  const rodOver = new Map<number, RodOver>();
  const cut = renderer.splitCut(def.name);
  if (raw !== undefined) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw fail(`offsets (argument 4) is ${describeValue(raw)}; it is { layer: [dx, dy] or [dx, dy, degrees] }`);
    const reaches: [string, Reach][] = [];
    for (let [layer, v] of Object.entries(raw)) {
      if (!layers.includes(layer)) throw fail(`'${layer}' is not a layer of split '${def.name}'`, `layers: ${layers.join(", ")}`);
      // { reach: [dx, dy], turn? }: the joint placed by turning the two jointed layers above it;
      // { picture, by? }: the layer drawn from another drawing of the split's size, moved by `by`
      if (typeof v === "object" && v !== null && !Array.isArray(v)) {
        const { reach, turn = 0, picture, by, keys, straight, via, stretch, stripe, past, start, hem, ...rest } = v as { reach?: unknown; turn?: unknown; picture?: unknown; by?: unknown; keys?: unknown; straight?: unknown; via?: unknown; stretch?: unknown; stripe?: unknown; past?: unknown; start?: unknown; hem?: unknown };
        const bad = () => fail(`'${layer}' is ${JSON.stringify(v)}; it is { reach: [dx, dy], turn? } (its joint's rest place moved by dx, dy px, got to by turning the two jointed layers above it; turn its angle in all, 0 as drawn), { picture, by? } (drawn from that asset, the split's size, moved by by: [dx, dy] or [dx, dy, degrees]), or both but by; a rod may take keys: "..." too (its keys across it in this pose)`);
        const drawn = past !== undefined || start !== undefined || hem !== undefined;
        if (Object.keys(rest).length || (reach === undefined && picture === undefined && keys === undefined && stretch === undefined && stripe === undefined && !drawn) || (reach !== undefined && by !== undefined)) throw bad();
        // past, start, hem: a rod's run past its ends, its start (false: none, or "line") and hem row (false: none) in this pose
        if (drawn) {
          const l = def.layers.find((x) => x.name === layer)!;
          if (l.rod === undefined) throw fail(`'${layer}' takes past, start or hem, but it is not a rod`, "past, start and hem in a pose are a rod's own, set for that pose");
          if (past !== undefined && !(Array.isArray(past) && past.length === 2 && past.every((n) => typeof n === "number" && Number.isFinite(n)))) throw fail(`'${layer}' has past ${JSON.stringify(past)}; it is [before, after] px: how far the rod runs on past its joint and its end in this pose`);
          if (start !== undefined && start !== false && start !== "line") throw fail(`'${layer}' has start ${JSON.stringify(start)}; it is false (no start: a round end at its joint) or "line" in this pose`);
          if (hem !== undefined && hem !== false && !(typeof hem === "number" && Number.isFinite(hem))) throw fail(`'${layer}' has hem ${JSON.stringify(hem)}; it is a row, or false (no hem) in this pose`);
          rodOver.set(layers.indexOf(layer), { ...(past !== undefined ? { past: past as [number, number] } : {}), ...(start !== undefined ? { start: start as false | "line" } : {}), ...(hem !== undefined ? { hem: hem as false | number } : {}) });
          if (reach === undefined && picture === undefined && by === undefined && keys === undefined && stretch === undefined && stripe === undefined) continue;
        }
        // stripe: false: the rod's stripe left out in this pose
        if (stripe !== undefined) {
          if (stripe !== false || (def.layers.find((x) => x.name === layer)!.rod as { stripe?: unknown } | undefined)?.stripe === undefined) throw fail(`'${layer}' has stripe ${JSON.stringify(stripe)}; it is false, on a rod with a stripe: its stripe left out in this pose`);
          noStripe.add(layers.indexOf(layer));
          if (reach === undefined && picture === undefined && by === undefined && keys === undefined && stretch === undefined) continue;
        }
        // stretch: [dx, dy]: the rest of a stretching layer moved that far, the part between stretched
        if (stretch !== undefined) {
          if (def.layers.find((x) => x.name === layer)!.stretch === undefined) throw fail(`'${layer}' stretches, but split '${def.name}' gives it no stretch`, "give the layer stretch: { cells, elbow, edge }");
          if (!(Array.isArray(stretch) && stretch.length === 2 && stretch.every((n) => Number.isInteger(n)))) throw fail(`'${layer}' stretches by ${JSON.stringify(stretch)}; it is [dx, dy], whole px: where the rest of it goes, its part above the elbow drawn between`);
          stretchBy.set(layers.indexOf(layer), [stretch[0], stretch[1]]);
          if (reach === undefined && picture === undefined && by === undefined && keys === undefined) continue;
        }
        // keys: a rod's keys across it in this pose, from its left as it hangs
        if (keys !== undefined) {
          const l = def.layers.find((x) => x.name === layer)!;
          if (l.rod === undefined) throw fail(`'${layer}' takes keys ${JSON.stringify(keys)}, but it is not a rod`, "keys in a pose are a rod's keys across it");
          if (typeof keys !== "string" || keys === "" || ![...keys].every((k) => renderer.index.has(k))) throw fail(`'${layer}' takes keys ${JSON.stringify(keys)}; they are palette keys across the rod, from its left as it hangs, like "dsssss"`);
          rodKeys.set(layers.indexOf(layer), [...keys].map((k) => renderer.index.get(k)!));
          if (reach === undefined && picture === undefined && by === undefined && stretch === undefined) continue;
        }
        if (reach !== undefined && (!(Array.isArray(reach) && reach.length === 2 && reach.every((n) => typeof n === "number" && Number.isFinite(n))) || typeof turn !== "number" || !Number.isFinite(turn))) throw bad();
        if (straight !== undefined && (reach === undefined || typeof straight !== "boolean")) throw fail(`'${layer}' has straight ${JSON.stringify(straight)}; it is true or false beside a reach: the two layers above stand in one line to the place, the middle joint at its share of the way at rest`);
        // via: [dx, dy]: the middle joint's place, its rest place moved that far
        if (via !== undefined && (reach === undefined || straight === true || !(Array.isArray(via) && via.length === 2 && via.every((n) => typeof n === "number" && Number.isFinite(n))))) throw fail(`'${layer}' has via ${JSON.stringify(via)}; it is [dx, dy] beside a reach (not a straight one): the middle joint on its rest place moved that far, the rods drawn as long as that makes them`);
        if (picture !== undefined) {
          if (typeof picture !== "string" || !renderer.project.assets.has(picture)) throw fail(`'${layer}' is drawn from ${JSON.stringify(picture)}, which is not an asset`);
          const pic = renderer.build(picture).frames[0];
          const [pw, ph] = [cut.layers[0].raster.w, cut.layers[0].raster.h];
          if (pic.w !== pw || pic.h !== ph) throw fail(`'${layer}' is drawn from '${picture}', ${pic.w}x${pic.h}; it is the split's size, ${pw}x${ph}`);
          pictures.set(layers.indexOf(layer), pic);
        }
        if (reach !== undefined) {
          reaches.push([layer, { to: [reach[0], reach[1]], turn: turn as number, straight: straight === true, ...(via !== undefined ? { via: via as [number, number] } : {}) }]);
          continue;
        }
        if (by === undefined) continue;
        v = by;
      }
      // a fraction moves the joint exactly and the drawn px by the nearest whole px
      if (!(Array.isArray(v) && (v.length === 2 || v.length === 3) && v.every((n) => typeof n === "number" && Number.isFinite(n)))) {
        throw fail(`'${layer}' moves by ${JSON.stringify(v)}; it is [dx, dy] px, or [dx, dy, degrees] turned clockwise about its joint`);
      }
      const deg = v.length === 3 ? (v[2] as number) : 0;
      if (deg % 360 !== 0 && def.layers.find((l) => l.name === layer)!.joint === undefined) {
        throw fail(`'${layer}' turns ${deg} degrees but has no joint to turn about`, `give split '${def.name}' layer '${layer}' joint: [x, y], at pixel edges in the picture${jointHint(def, cut, layers.indexOf(layer))}`);
      }
      offsets.set(layer, [v[0], v[1], deg]);
    }
    // each reach after the moves it hangs from; the three layers it turns are its own
    const owner = new Map<string, string>();
    for (const [layer, r] of reaches) {
      const got = reachTurns(def, offsets, layer, r);
      if ("error" in got) throw fail(got.error, got.hint);
      for (const [name] of got.turns) {
        // the top one may move ([dx, dy]: a shoulder with a leaning torso), not turn
        const free = name === got.turns[0][0] && offsets.has(name) && offsets.get(name)![2] === 0 && !owner.has(name);
        const by = owner.get(name) ?? (offsets.has(name) && !free ? "" : undefined);
        if (by !== undefined) throw fail(`'${name}' is turned by the reach of '${layer}'${by ? ` and of '${by}'` : ", and the pose turns or moves it too"}`, `leave '${name}' out of the pose: a reach turns '${got.turns.map(([n]) => n).join("', '")}' (the first may move by [dx, dy])`);
        owner.set(name, layer);
      }
      for (const [name, deg] of got.turns) offsets.set(name, [...((offsets.get(name) ?? [0, 0, 0]).slice(0, 2) as [number, number]), deg]);
      // a straight reach, or one via a place, also moves the middle and reaching layers along the line
      for (const [name, [mx, my]] of got.moves ?? []) {
        const [dx, dy, deg] = offsets.get(name)!;
        offsets.set(name, [dx + mx, dy + my, deg]);
      }
    }
  }
  // angles: a layer's angle in all goes to the nearest it was checked at, parents first
  {
    const depth = (i: number): number => (typeof def.layers[i].attach === "string" ? 1 + depth(layers.indexOf(def.layers[i].attach as string)) : 0);
    const order = def.layers.map((_, i) => i).filter((i) => Array.isArray(def.layers[i].angles)).sort((a, b) => depth(a) - depth(b));
    for (const i of order) {
      const total = turnsInAll(def, offsets)[i];
      const entries = (def.layers[i].angles as (number | [number, string, [number, number]?])[]).map((v) => (typeof v === "number" ? { deg: v } : { deg: v[0], asset: v[1], about: v[2] }));
      const near = entries.reduce((a, b) => (Math.abs(angleGap(b.deg, total)) < Math.abs(angleGap(a.deg, total)) ? b : a));
      // a drawing of the layer at that angle: drawn as is, its pivot where the turn puts it
      if (near.asset !== undefined) {
        const pic = renderer.build(near.asset).frames[0];
        const [pw, ph] = [cut.layers[0].raster.w, cut.layers[0].raster.h];
        if (pic.w !== pw || pic.h !== ph) throw fail(`'${layers[i]}' at ${near.deg} degrees is drawn by '${near.asset}', ${pic.w}x${pic.h}; it is the split's size, ${pw}x${ph}`);
        if (pictures.has(i)) throw fail(`'${layers[i]}' is drawn by the pose's picture and by '${near.asset}' for ${near.deg} degrees`, "leave the picture out of the pose, or the drawing out of angles");
        pictures.set(i, pic);
        turnedAbout.set(i, near.about ?? (def.layers[i].joint as [number, number]));
      }
      const by = angleGap(near.deg, total);
      if (Math.abs(by) < 1e-9) continue;
      const [dx, dy, deg] = offsets.get(layers[i]) ?? [0, 0, 0];
      offsets.set(layers[i], [dx, dy, deg + by]);
    }
  }
  const { w, h } = cut.layers[0].raster;
  // this frame's of what lies beneath, through keptOf when equal frames were joined (as a stamp's)
  const frameNow = (b: Built) => (b.keptOf ? b.keptOf[c.frame % b.keptOf.length] : c.frame % b.frames.length);
  const beneath = (li: number): Raster | undefined => {
    const asset = def.layers[li].beneath;
    if (typeof asset !== "string") return undefined;
    const b = renderer.build(asset);
    if (b.w !== w || b.h !== h) throw fail(`beneath of layer '${layers[li]}' is '${asset}', ${b.w}x${b.h}; it is the split's size, ${w}x${h}`);
    return b.frames[frameNow(b)];
  };
  const line = typeof def.opts.line === "string" && def.opts.line ? renderer.index.get([...def.opts.line][0]) : undefined;
  // the keys that may touch the outside: the asset's edge or style() as keys, else the split's line keys
  const rule = renderer.edgeRule(renderer.project.assets.get(c.asset)!);
  const lineKeys = typeof def.opts.line === "string" ? [...def.opts.line].map((k) => renderer.index.get(k)!).filter((v) => v !== undefined) : [];
  const edge = rule !== undefined && rule !== "none" && "keys" in rule ? rule.keys : new Set(lineKeys);
  const posed = composePose(cut, def, offsets, beneath, line, edge, pictures, turnedAbout, rodKeys, stretchBy, noStripe, rodOver);
  const p = cut.pivot;
  const [px, py] = p === "bottom" ? [w / 2, h] : Array.isArray(p) ? p : [w / 2, h / 2];
  const [x0, y0] = [x - Math.floor(px), y - Math.floor(py)];
  if (r.watch && renderer.current) {
    // dgpx_steps: follow the watched pixel into the layer (<split>_<layer>) or what lies beneath
    const [lx, ly] = [r.watch.x - x0, r.watch.y - y0];
    const k = lx >= 0 && ly >= 0 && lx < w && ly < h ? ly * w + lx : -1;
    const li = k >= 0 ? posed.drawn.layer[k] : -1;
    if (li >= 0 && posed.drawn.from[k] >= 0) {
      const i = posed.drawn.from[k];
      const under = posed.drawn.kind[k] === 3 ? (def.layers[li].beneath as string) : undefined;
      const name = under ?? `${def.name}_${def.layers[li].name}`;
      renderer.current.stamp = { name, frame: under ? frameNow(renderer.build(under)) : 0, x: i % w, y: Math.floor(i / w) };
    }
  }
  r.blit(posed.img, x0, y0);
  // the base's floors come along where the pose puts it, as a stamp's do; a layer's move doesn't lift them
  if (c.ground && def.opts.base !== undefined) {
    for (const [from, kind] of [[renderer.floors, "floor"], [renderer.laid, "laid"]] as const) {
      for (const rows of from.get(def.opts.base) ?? []) {
        const key = `${kind}|pose:${def.name}|${rows}`;
        const byFrame = c.ground.stamps.get(key) ?? new Map<number, Set<string>>();
        c.ground.stamps.set(key, byFrame);
        const here = byFrame.get(c.frame) ?? new Set<string>();
        byFrame.set(c.frame, here);
        here.add(rows.split(",").map((n) => Number(n) + y0).join(","));
      }
    }
  }
  {
    const at = (q: [number, number]): [number, number] => [q[0] + x0, q[1] + y0];
    renderer.poses.push({
      asset: c.asset,
      frame: c.frame,
      split: def.name,
      at: [x0, y0],
      offsets: posed.offsets,
      moved: posed.moved,
      revealed: posed.revealed.map(at),
      holes: posed.holes.map(at),
      detached: posed.detached,
      attached: def.layers.some((l) => l.attach !== undefined),
      turns: posed.turns,
      places: posed.places,
      bends: posed.bends.map((b) => ({ ...b, at: [b.at[0] + x0, b.at[1] + y0] as [number, number] })),
      rods: posed.rods.map((r) => ({ ...r, from: [r.from[0] + x0, r.from[1] + y0] as [number, number], to: [r.to[0] + x0, r.to[1] + y0] as [number, number] })),
      joints: posed.joints.map((j) => ({ ...j, at: [j.at[0] + x0, j.at[1] + y0] as [number, number] })),
      seen: posed.seen,
      clumps: posed.clumps.map(at),
    });
    // a layer's angle in all: its own and what it attaches to, turned at once
    for (const t of posed.turned) renderer.noteTurn(c, { part: def.name, layer: t.layer, asked: t.deg, deg: t.deg }, t.src, t.t, t.pivot, at(t.at), line);
  }
}

/**
 * Where a layer might turn, for the error when it has no joint: on the edges it shares with what it attaches to, the middle of a
 * seam (a neck, a waist) or the upper end of a side edge (an arm, a leg).
 */
function jointHint(def: SplitDef, cut: SplitCut, li: number): string {
  const names = def.layers.map((l) => l.name);
  const up = def.layers[li].attach;
  const { w, h } = cut.layers[0].raster;
  // the middles of the edges it shares with the layers `want` takes, and those layers
  const shared = (want: (o: number) => boolean) => {
    const mids: [number, number][] = [];
    const met = new Set<number>();
    cut.owner.forEach((o, i) => {
      if (o !== li) return;
      const [x, y] = [i % w, Math.floor(i / w)];
      for (const [dx, dy] of N4) {
        const n = x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h ? cut.owner[(y + dy) * w + x + dx] : -1;
        if (n < 0 || n === li || !want(n)) continue;
        mids.push([x + 0.5 + dx / 2, y + 0.5 + dy / 2]);
        met.add(n);
      }
    });
    return { mids, other: [...met].sort((a, b) => a - b).map((n) => `'${names[n]}'`).join(" and ") };
  };
  let { mids, other } = shared(typeof up === "string" ? (o) => o === names.indexOf(up) : (o) => def.layers[o].attach === undefined);
  if (!mids.length) ({ mids, other } = shared(() => true));
  if (!mids.length) return "";
  const round = (v: number) => Math.round(v * 2) / 2;
  const at = (pts: [number, number][]) => `[${round(pts.reduce((s, p) => s + p[0], 0) / pts.length)}, ${round(pts.reduce((s, p) => s + p[1], 0) / pts.length)}]`;
  const span = (k: 0 | 1, pts: number[][]) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
  const own = [...cut.owner.keys()].filter((i) => cut.owner[i] === li).map((i) => [i % w, Math.floor(i / w)]);
  if (span(1, mids) > span(0, mids) && span(1, own) > span(0, own)) {
    const [y0, y1] = [Math.min(...mids.map((m) => m[1])), Math.max(...mids.map((m) => m[1]))];
    return `; it lies beside ${other} from y ${y0} to ${y1}: its upper end, where it hangs from (a shoulder, a hip), is round ${at(mids.filter((m) => m[1] <= y0 + Math.max(1, (y1 - y0) / 4)))}`;
  }
  return `; it meets ${other} round ${at(mids)}`;
}
