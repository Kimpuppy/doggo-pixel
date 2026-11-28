// Checks the loader runs once every file has run (loader.ts): palettes, ramps, grids, names, expects, style, splits, sheets.
import { DgpxError, didYouMean } from "../core/errors.ts";
import { memberMatches } from "../core/members.ts";
import type { Item, Ramp, SplitDef, SplitLayer } from "../core/model.ts";
import { gridRows } from "../core/grid.ts";
import { restBend } from "../core/bones.ts";
import type { Project } from "./loader.ts";

/** A did-you-mean hint for an asset name that is not defined. */
type AssetHint = (name: string) => string | undefined;

/** Whether v is a string of one or more palette keys. */
const isKeys = (p: Project, v: unknown): boolean => typeof v === "string" && v !== "" && [...v].every((k) => p.palette.has(k));
/** Whether v is one palette key (one code point). */
const isKey = (p: Project, v: unknown): boolean => typeof v === "string" && [...v].length === 1 && p.palette.has(v);

/** Every item of a list, nested ones included. */
function* walk(list: Item[]): Generator<Item> {
  for (const item of list) {
    yield item;
    if (item.kind === "frame" || item.kind === "behind") yield* walk(item.items);
  }
}

/** Checks that need every file run first: keys, ramps and names. */
export function validate(p: Project): void {
  const keys = [...p.palette.keys()];
  const keyList = `palette keys: ${keys.join(" ") || "(none)"}`;

  validatePalettes(p, keys);

  validateRamps(p, keyList);

  const names = [...p.assets.keys()];
  const assetHint = (name: string) => {
    const close = didYouMean(name, names);
    return close ? `did you mean '${close}'?` : undefined;
  };

  validateAssets(p, keyList, assetHint);
  validateExpects(p, assetHint);
  validateStyle(p);
  validateSplits(p, assetHint);

  validateSheets(p, names, assetHint);
}

function validatePalettes(p: Project, keys: string[]): void {
  // another palette recolors exactly the same keys
  for (const alt of p.palettes.values()) {
    const missing = keys.filter((k) => !alt.colors.has(k));
    const extra = [...alt.colors.keys()].filter((k) => !p.palette.has(k));
    if (missing.length || extra.length) {
      const what = [missing.length ? `has no ${missing.join(" ")}` : "", extra.length ? `has keys the palette doesn't: ${extra.join(" ")}` : ""].filter(Boolean).join(" and ");
      throw new DgpxError("palette", `palette '${alt.name}' ${what}`, { loc: p.where(alt.loc), hint: "another palette recolors the same keys: give each of them, and no others" });
    }
  }
}

function validateRamps(p: Project, keyList: string): void {
  // a key belongs to one ramp; only ramp ends (outline keys) can be shared
  const seen = new Map<string, { ramp: Ramp; end: boolean }>();
  for (const ramp of p.ramps) {
    const chars = [...ramp.keys];
    chars.forEach((c, i) => {
      const loc = p.where(ramp.loc);
      if (!p.palette.has(c)) throw new DgpxError("ramp", `ramps("${ramp.keys}"): '${c}' is not a palette key`, { loc, hint: keyList });
      if (chars.indexOf(c) !== i) throw new DgpxError("ramp", `ramps("${ramp.keys}"): '${c}' is in it twice`, { loc });
      const end = i === 0 || i === chars.length - 1;
      const before = seen.get(c);
      if (before && !(before.end && end)) {
        throw new DgpxError("ramp", `'${c}' is in ramps "${before.ramp.keys}" and "${ramp.keys}"; only a ramp's end (an outline) can be shared`, { loc });
      }
      seen.set(c, { ramp, end: end && (before?.end ?? true) });
    });
  }
}

function validateAssets(p: Project, keyList: string, assetHint: AssetHint): void {
  for (const asset of p.assets.values()) {
    const all = [...walk(asset.items), ...walk(asset.opts.after ?? [])];
    for (const item of all) {
      if (item.kind === "grid") {
        const rows = gridRows(item.text);
        rows.forEach((row, r) => {
          [...row].forEach((c, x) => {
            if (c !== "." && c !== "_" && !p.palette.has(c)) {
              throw new DgpxError("grid", `'${c}' at row ${r + 1}, column ${x + 1} of a grid is not a palette key`, {
                loc: p.where(item.loc),
                asset: asset.name,
                hint: c === " " ? "use . for a clear pixel" : keyList,
              });
            }
          });
        });
      }
      if (item.kind === "op" && (item.name === "stamp" || item.name === "place") && typeof item.args[0] === "string" && !p.assets.has(item.args[0])) {
        throw new DgpxError("asset", `${item.name}() of '${item.args[0]}', which is not defined`, { loc: p.where(item.loc), asset: asset.name, hint: assetHint(item.args[0]) });
      }
      if (item.kind === "op" && item.name === "pose" && typeof item.args[0] === "string" && !p.splits.has(item.args[0])) {
        const close = didYouMean(item.args[0], [...p.splits.keys()]);
        throw new DgpxError("asset", `pose() of '${item.args[0]}', which is not a split()`, { loc: p.where(item.loc), asset: asset.name, hint: close ? `did you mean '${close}'?` : undefined });
      }
    }
    if (asset.opts.base !== undefined && !p.assets.has(asset.opts.base)) {
      throw new DgpxError("asset", `base '${asset.opts.base}' is not defined`, { loc: p.where(asset.loc), asset: asset.name, hint: assetHint(asset.opts.base) });
    }
  }
}

function validateExpects(p: Project, assetHint: AssetHint): void {
  for (const e of p.expects) {
    const a = p.assets.get(e.asset);
    if (!a || a.kind !== "anim") throw new DgpxError("asset", `expect("${e.asset}", "${e.rule}"): ${a ? "it is a " + a.kind + ", not an anim" : "no such asset"}`, { loc: p.where(e.loc), hint: a ? undefined : assetHint(e.asset) });
  }
}

function validateStyle(p: Project): void {
  // style's edge: keys allowed to touch the clear outside, "selout" or "none"
  const edge = p.style?.opts.edge;
  if (edge !== undefined) {
    const at = { loc: p.where(p.style!.loc), hint: `palette keys: ${[...p.palette.keys()].join(" ")}` };
    if (typeof edge !== "string" || edge === "") throw new DgpxError("option", `style() edge is ${JSON.stringify(edge)}; it is the keys allowed to touch the clear outside ("k", "kcC"), "selout" or "none"`, at);
    const unknown = edge === "selout" || edge === "none" ? undefined : [...edge].find((k) => !p.palette.has(k));
    if (unknown !== undefined) throw new DgpxError("option", `style() edge: '${unknown}' is not a palette key`, at);
  }
}

function validateSplits(p: Project, assetHint: AssetHint): void {
  for (const split of p.splits.values()) {
    if (split.opts.close !== undefined && typeof split.opts.close !== "boolean") {
      throw new DgpxError("option", `split '${split.name}': close is ${JSON.stringify(split.opts.close)}; it is true (a clear cell held on 3 sides by one limb after the rods' lines is closed, the default) or false`, { loc: p.where(split.loc) });
    }
    const base = split.opts.base;
    if (base !== undefined && !p.assets.has(base)) {
      throw new DgpxError("asset", `split '${split.name}': base '${base}' is not defined`, { loc: p.where(split.loc), hint: assetHint(base) });
    }
    // a layer attaches to another of its split, never in a loop
    const layers = split.layers.map((l) => l.name);
    const where = { loc: p.where(split.loc), hint: `layers: ${layers.join(", ")}` };
    for (const l of split.layers) {
      if (l.attach !== undefined && (typeof l.attach !== "string" || !layers.includes(l.attach) || l.attach === l.name)) {
        throw new DgpxError("asset", `split '${split.name}': layer '${l.name}' attaches to ${JSON.stringify(l.attach)}, which is not another of its layers`, where);
      }
    }
    for (const l of split.layers) {
      validateLayer(p, split, l, where, assetHint);
    }
  }
}

/** A layer's options: hanging, bending, clean-ups, picture, rod and angles. */
function validateLayer(p: Project, split: SplitDef, l: SplitLayer, where: { loc: string; hint: string }, assetHint: AssetHint): void {
  const chain = [l.name];
  for (let up = l.attach as string | undefined; up !== undefined; up = split.layers.find((x) => x.name === up)!.attach as string | undefined) {
    if (chain.includes(up)) throw new DgpxError("cycle", `split '${split.name}': ${[...chain, up].join(" -> ")}: layers attach in a loop`, where);
    chain.push(up);
  }
  if (l.beneath !== undefined && (typeof l.beneath !== "string" || !p.assets.has(l.beneath))) {
    throw new DgpxError("asset", `split '${split.name}': beneath of layer '${l.name}' is ${JSON.stringify(l.beneath)}, which is not an asset`, { loc: p.where(split.loc), hint: typeof l.beneath === "string" ? assetHint(l.beneath) : undefined });
  }
  const j = l.joint;
  if (j !== undefined && !(Array.isArray(j) && j.length === 2 && j.every((v) => typeof v === "number" && Number.isFinite(v)))) {
    throw new DgpxError("option", `split '${split.name}': joint of layer '${l.name}' is ${JSON.stringify(j)}; it is [x, y] in the picture, at pixel edges (the point it turns about)`, { loc: p.where(split.loc) });
  }
  if (l.gap !== undefined && l.gap !== "line") {
    throw new DgpxError("option", `split '${split.name}': gap of layer '${l.name}' is ${JSON.stringify(l.gap)}; it is "line" (the gap it leaves closed by the line key), or left out (the under-paint shows)`, { loc: p.where(split.loc) });
  }
  // bend: the angle at its joint between its parent's bone and its own
  const b = l.bend;
  if (b !== undefined) {
    const at = { loc: p.where(split.loc) };
    if (b !== "oneway" && !(Array.isArray(b) && b.length === 2 && b.every((v) => typeof v === "number" && Number.isFinite(v) && v >= -180 && v <= 180) && b[0] <= b[1])) {
      throw new DgpxError("option", `split '${split.name}': bend of layer '${l.name}' is ${JSON.stringify(b)}; it is [least, most] degrees, -180 to 180, clockwise from straight on the bone it hangs from (a right-facing knee that bends forward only: [0, 150]), or "oneway" (only to the side it bends at rest)`, at);
    }
    const up = split.layers.find((x) => x.name === l.attach);
    if (l.joint === undefined || !up || up.joint === undefined) {
      throw new DgpxError("option", `split '${split.name}': layer '${l.name}' has bend, the angle at its joint from the bone it hangs from, but ${l.joint === undefined ? "has no joint" : up ? `'${up.name}' has no joint` : "hangs from nothing"}`, { ...at, hint: "give it joint: [x, y] and attach it to a layer with a joint (a shin on a thigh)" });
    }
    const kids = split.layers.filter((x) => x.attach === l.name && x.joint !== undefined);
    if (kids.length > 1) {
      throw new DgpxError("option", `split '${split.name}': layer '${l.name}' has bend, but ${kids.map((x) => `'${x.name}'`).join(" and ")} hang from it at joints, so its bone has no one end`, { ...at, hint: "put bend on a layer with at most one jointed layer hanging from it (a shin, a forearm)" });
    }
    // "oneway" needs a joint bent at rest
    const rest = restBend(split, l.name);
    if (b === "oneway" && (rest === undefined || Math.abs(rest) < 0.5)) {
      throw new DgpxError("option", `split '${split.name}': layer '${l.name}' has bend "oneway", the side it bends at rest, but it is straight at rest (${(rest ?? 0).toFixed(1)} degrees)`, { ...at, hint: "give bend: [least, most] degrees, clockwise from straight (a right-facing knee bends forward: [0, 150], an elbow [-150, 0])" });
    }
  }
  if (l.planted !== undefined && ((l.planted !== true && !(Number.isInteger(l.planted) && (l.planted as number) >= 0)) || b === undefined)) {
    throw new DgpxError("option", `split '${split.name}': planted of layer '${l.name}' is ${JSON.stringify(l.planted)}${b === undefined ? " with no bend" : ""}; it is true or px, beside bend: the bend is checked only where the layer stands on the ground, within that many px of its lowest row at rest (true: 1)`, { loc: p.where(split.loc) });
  }
  // tip: the bone's end on a layer with no jointed child (a toe, a tail's end)
  if (l.tip !== undefined) {
    const tip = l.tip;
    if (!(Array.isArray(tip) && tip.length === 2 && tip.every((v) => typeof v === "number" && Number.isFinite(v)))) {
      throw new DgpxError("option", `split '${split.name}': tip of layer '${l.name}' is ${JSON.stringify(tip)}; it is [x, y] in the picture: where its bone ends (a toe, a fingertip, a tail's end)`, { loc: p.where(split.loc) });
    }
    const kid = split.layers.find((x) => x.attach === l.name && x.joint !== undefined);
    if (l.joint === undefined || kid) {
      throw new DgpxError("option", `split '${split.name}': layer '${l.name}' has a tip, but ${kid ? `'${kid.name}' hangs from it at a joint, which ends its bone` : "no joint for its bone to start at"}`, { loc: p.where(split.loc), hint: kid ? "leave the tip out: its bone runs to that joint" : "give it joint: [x, y]" });
    }
  }
  // turnAt: the point a turned layer's drawing turns about in place
  if (l.turnAt !== undefined) {
    const ta = l.turnAt;
    if (!(Array.isArray(ta) && ta.length === 2 && ta.every((v) => typeof v === "number" && Number.isFinite(v)))) {
      throw new DgpxError("option", `split '${split.name}': turnAt of layer '${l.name}' is ${JSON.stringify(ta)}; it is [x, y] in the picture: the point its drawing turns about in place when turned (a px's middle, x.5, keeps that px where it is)`, { loc: p.where(split.loc) });
    }
    if (l.joint === undefined || l.rod !== undefined) {
      throw new DgpxError("option", `split '${split.name}': layer '${l.name}' has turnAt, but ${l.rod !== undefined ? "it is a rod, drawn along its bone, not turned" : "no joint: it turns only with what it hangs from"}`, { loc: p.where(split.loc), hint: l.rod !== undefined ? "leave turnAt out" : "give it joint: [x, y]" });
    }
  }
  validateCleanups(p, split, l);
  // picture: its whole drawing; rod: drawn along its bone; angles: angles it may stand at
  const at = { loc: p.where(split.loc) };
  if (l.picture !== undefined && (typeof l.picture !== "string" || !p.assets.has(l.picture))) {
    throw new DgpxError("asset", `split '${split.name}': picture of layer '${l.name}' is ${JSON.stringify(l.picture)}, which is not an asset`, { ...at, hint: typeof l.picture === "string" ? assetHint(l.picture) : "an asset of the split's size: the layer's whole drawing, hidden parts and all" });
  }
  validateRod(p, split, l, at);
  const ang = l.angles;
  if (ang !== undefined) {
    const deg = (v: unknown) => typeof v === "number" && Number.isFinite(v);
    const point = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every(deg);
    const entry = (v: unknown) => deg(v) || (Array.isArray(v) && (v.length === 2 || v.length === 3) && deg(v[0]) && typeof v[1] === "string" && (v.length === 2 || point(v[2])));
    if (!(Array.isArray(ang) && ang.length > 0 && ang.every(entry))) {
      throw new DgpxError("option", `split '${split.name}': angles of layer '${l.name}' is ${JSON.stringify(ang)}; it is a list of the angles its drawing was checked at, each degrees (turned by RotSprite) or [degrees, asset, [x, y]?] (a drawing of the layer turned that far, the split's size, about its joint or about [x, y]): its angle in all in a pose goes to the nearest`, at);
    }
    for (const v of ang as unknown[]) {
      if (Array.isArray(v) && !p.assets.has(v[1] as string)) throw new DgpxError("asset", `split '${split.name}': angles of layer '${l.name}': ${JSON.stringify(v[1])} is not an asset`, { ...at, hint: assetHint(v[1] as string) });
    }
    if (l.joint === undefined) throw new DgpxError("option", `split '${split.name}': layer '${l.name}' has angles but no joint to turn about`, { ...at, hint: "give it joint: [x, y], at pixel edges in the picture" });
  }
}

function validateCleanups(p: Project, split: SplitDef, l: SplitLayer): void {
  // strays, rim, specks: final clean-ups of its shown px
  for (const k of ["strays", "rim"] as const) {
    if (l[k] !== undefined && l[k] !== true && l[k] !== false) {
      throw new DgpxError("option", `split '${split.name}': ${k} of layer '${l.name}' is ${JSON.stringify(l[k])}; it is true: at the end, ${k === "strays" ? "its px in a line key with one opaque neighbour or none (4-way) go" : "its fill px beside the clear take the line key"}`, { loc: p.where(split.loc) });
    }
  }
  if (l.specks !== undefined) {
    const o = l.specks as { key?: unknown; size?: unknown; keys?: unknown };
    const ok = typeof o === "object" && o !== null && !Array.isArray(o) && Object.keys(o).every((k) => ["key", "size", "keys"].includes(k)) && isKey(p, o.key) && Number.isInteger(o.size) && (o.size as number) >= 1 && isKeys(p, o.keys);
    if (!ok) throw new DgpxError("option", `split '${split.name}': specks of layer '${l.name}' is ${JSON.stringify(l.specks)}; it is { key, size, keys }: at the end, its px of key in pieces (8-way) of size px or fewer (1 or more) each take the commonest of keys round it, else keys' first`, { loc: p.where(split.loc) });
  }
  // cuff: the edge where the limb it hangs from ends
  if (l.cuff !== undefined) {
    const pt = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n));
    if (!(Array.isArray(l.cuff) && l.cuff.length === 2 && l.cuff.every(pt)) || l.rod !== undefined) {
      throw new DgpxError("option", `split '${split.name}': cuff of layer '${l.name}' is ${JSON.stringify(l.cuff)}; it is [[x0, y0], [x1, y1]] on a layer drawn from its picture: two points at pixel edges in it, the edge the limb of rods it hangs from ends on when it is turned (a boot's cuff top)`, { loc: p.where(split.loc) });
    }
  }
  // knobs: its edge's knobs trimmed after the lines
  if (l.knobs !== undefined && l.knobs !== true && l.knobs !== false) {
    throw new DgpxError("option", `split '${split.name}': knobs of layer '${l.name}' is ${JSON.stringify(l.knobs)}; it is true: after the lines, spurs and one-px bumps on the lines drawn for it go (a bump's px becomes the line), right-angle corners of those lines go, and bumps on its own line go`, { loc: p.where(split.loc) });
  }
  // pieces: drops small pieces cut off by layers over it
  if (l.pieces !== undefined) {
    const pc = l.pieces as { size?: unknown; keep?: unknown; between?: unknown; lowLeft?: unknown };
    const names = split.layers.map((x) => x.name);
    const list = (v: unknown) => Array.isArray(v) && v.every((k) => typeof k === "string" && names.includes(k));
    const keepOk = pc && (pc.keep === undefined || list(pc.keep));
    const betweenOk = pc && (pc.between === undefined || (Array.isArray(pc.between) && pc.between.length === 2 && pc.between.every(list)));
    const ll = pc?.lowLeft as { below?: unknown; layers?: unknown } | undefined;
    const lowOk = !pc || pc.lowLeft === undefined || (pc.between !== undefined && typeof ll === "object" && ll !== null && !Array.isArray(ll) && Object.keys(ll).every((k) => k === "below" || k === "layers") && typeof ll.below === "string" && names.includes(ll.below) && list(ll.layers));
    if (typeof pc !== "object" || pc === null || Array.isArray(pc) || Object.keys(pc).some((k) => !["size", "keep", "between", "lowLeft"].includes(k)) || !(Number.isInteger(pc.size) && (pc.size as number) >= 1) || !keepOk || !betweenOk || !lowOk) {
      throw new DgpxError("option", `split '${split.name}': pieces of layer '${l.name}' is ${JSON.stringify(l.pieces)}; it is { size, keep?, between?, lowLeft? }: of what shows of it, px on a row between a px of between[0]'s layers to their left and of between[1]'s to their right are left out (a far limb seen between the near ones; lowLeft: { below, layers } beside between: on rows under the lowest px of below, layers count on the left too), and each piece cut apart by what lies over it but the largest, of size px or fewer (1 or more), unless touching a layer in keep (the arm it hangs on); keep and each of between are lists of its split's layers`, { loc: p.where(split.loc) });
    }
  }
  // yields, seam, thin, strip: how it meets other layers
  {
    const names = split.layers.map((x) => x.name);
    const list = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((k) => typeof k === "string" && names.includes(k));
    const keysOk = (v: unknown) => v === undefined || isKeys(p, v);
    if (l.yields !== undefined) {
      const y = l.yields as { rect?: unknown; to?: unknown };
      if (typeof y !== "object" || y === null || Array.isArray(y) || Object.keys(y).some((k) => k !== "rect" && k !== "to") || !(Array.isArray(y.rect) && y.rect.length === 4 && y.rect.every((n) => Number.isInteger(n)) && (y.rect[2] as number) > 0 && (y.rect[3] as number) > 0) || !list(y.to)) {
        throw new DgpxError("option", `split '${split.name}': yields of layer '${l.name}' is ${JSON.stringify(l.yields)}; it is { rect: [x, y, w, h], to: [layers] }: within rect, in each column where one of to's layers lies under its bottom row, it gives way (its px there left out)`, { loc: p.where(split.loc) });
      }
    }
    if (l.seam !== undefined) {
      const ok = Array.isArray(l.seam) && l.seam.length > 0 && l.seam.every((o) => typeof o === "object" && o !== null && !Array.isArray(o) && Object.keys(o).every((k) => ["with", "beside", "key", "line"].includes(k)) && keysOk((o as { line?: unknown }).line) && list((o as { with?: unknown }).with) && [undefined, "fill", "line"].includes((o as { beside?: unknown }).beside as string | undefined) && ((o as { key?: unknown }).key === undefined || isKey(p, (o as { key?: unknown }).key)));
      if (!ok) throw new DgpxError("option", `split '${split.name}': seam of layer '${l.name}' is ${JSON.stringify(l.seam)}; it is [{ with: [layers], beside?: "fill" or "line", key?, line? }]: its line px (line's keys, else the split's) beside one of with's layers' fill (or line) on one side and its own fill on the other take key, or that fill's key`, { loc: p.where(split.loc) });
    }
    if (l.thin !== undefined) {
      const ok = Array.isArray(l.thin) && l.thin.length > 0 && l.thin.every((o) => typeof o === "object" && o !== null && !Array.isArray(o) && Object.keys(o).every((k) => ["with", "line"].includes(k)) && list((o as { with?: unknown }).with) && keysOk((o as { line?: unknown }).line));
      if (!ok) throw new DgpxError("option", `split '${split.name}': thin of layer '${l.name}' is ${JSON.stringify(l.thin)}; it is [{ with: [layers], line? }]: its line px between one of with's layers' line and the clear are left out`, { loc: p.where(split.loc) });
    }
    if (l.strip !== undefined) {
      const ok = Array.isArray(l.strip) && l.strip.length > 0 && l.strip.every((o) => typeof o === "object" && o !== null && !Array.isArray(o) && Object.keys(o).every((k) => ["with", "line"].includes(k)) && list((o as { with?: unknown }).with) && keysOk((o as { line?: unknown }).line));
      if (!ok) throw new DgpxError("option", `split '${split.name}': strip of layer '${l.name}' is ${JSON.stringify(l.strip)}; it is [{ with: [layers], line? }]: its line px beside one of with's layers' line, with none of its own beyond, takes its fill from the row above or below and the px beyond becomes its line`, { loc: p.where(split.loc) });
    }
  }
  // stretch: its part above the elbow redrawn between the joint and the rest
  if (l.stretch !== undefined) {
    const st = l.stretch as { cells?: unknown; elbow?: unknown; edge?: unknown };
    const cellsOk = st && typeof st.cells === "object" && st.cells !== null && !Array.isArray(st.cells) && Object.keys(st.cells).length > 0 && Object.entries(st.cells as object).every(([k, v]) => /^\d+$/.test(k) && Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n)) && v[0] <= v[1]);
    if (typeof st !== "object" || st === null || Array.isArray(st) || Object.keys(st).some((k) => !["cells", "elbow", "edge"].includes(k)) || !cellsOk || !Number.isInteger(st.elbow) || (st.edge !== "left" && st.edge !== "right") || !Object.keys(st.cells as object).map(Number).includes(st.elbow as number)) {
      throw new DgpxError("option", `split '${split.name}': stretch of layer '${l.name}' is ${JSON.stringify(l.stretch)}; it is { cells, elbow, edge }: cells per row its x range { "25": [26, 28], ... } (the part that stretches, a sleeve above the elbow, and the elbow row's, which reads its line there), elbow the first row moved whole, edge "left" or "right", the side whose line shows`, { loc: p.where(split.loc) });
    }
    if (l.rod !== undefined) throw new DgpxError("option", `split '${split.name}': layer '${l.name}' has stretch, but it is a rod`, { loc: p.where(split.loc), hint: "leave stretch out" });
  }
  // exact: a turned drawing sampled at its exact place
  if (l.exact !== undefined && typeof l.exact !== "boolean") {
    throw new DgpxError("option", `split '${split.name}': exact of layer '${l.name}' is ${JSON.stringify(l.exact)}; it is true or false: true samples its drawing, when turned, at its exact place (the fraction of its move kept), as a rod is drawn`, { loc: p.where(split.loc) });
  }
  // seal: its outline keys, the first put on clear px beside it
  if (l.seal !== undefined) {
    if (!isKeys(p, l.seal)) {
      throw new DgpxError("option", `split '${split.name}': seal of layer '${l.name}' is ${JSON.stringify(l.seal)}; it is the palette keys of its outline, like "kc": a clear px beside one of its px of another key takes the first`, { loc: p.where(split.loc) });
    }
    if (l.rod !== undefined) {
      throw new DgpxError("option", `split '${split.name}': layer '${l.name}' has seal, but it is a rod, outlined by the line pass`, { loc: p.where(split.loc), hint: "leave seal out" });
    }
  }
}

function validateRod(p: Project, split: SplitDef, l: SplitLayer, at: { loc: string }): void {
  const rod = l.rod as { width?: unknown; keys?: unknown; open?: unknown; sliver?: unknown; past?: unknown; start?: unknown; shape?: unknown; shade?: unknown; light?: unknown; lit?: unknown; bits?: unknown; even?: unknown; stripe?: unknown; cut?: unknown; hem?: unknown } | undefined;
  const key1 = (v: unknown) => v === undefined || isKey(p, v);
  const stripeOk = (v: unknown) => {
    const o = v as { key?: unknown; side?: unknown; from?: unknown; rows?: unknown };
    return typeof o === "object" && o !== null && !Array.isArray(o) && Object.keys(o).every((k) => ["key", "side", "from", "rows"].includes(k)) && o.key !== undefined && key1(o.key) && (o.side === "left" || o.side === "right") && (o.from === undefined || (typeof o.from === "number" && Number.isFinite(o.from))) && (o.rows === undefined || (typeof o.rows === "number" && Number.isFinite(o.rows)));
  };
  const startOk = (v: unknown) => {
    const o = v as { keys?: unknown; keep?: unknown };
    return typeof o === "object" && o !== null && !Array.isArray(o) && Object.keys(o).every((k) => k === "keys" || k === "keep") && isKeys(p, o.keys) && (o.keep === undefined || (Number.isInteger(o.keep) && (o.keep as number) >= 0));
  };
  if (rod !== undefined) {
    const extra = rod !== null && typeof rod === "object" ? Object.keys(rod).filter((k) => !["width", "keys", "open", "sliver", "past", "start", "shape", "shade", "light", "lit", "bits", "even", "stripe", "cut", "hem"].includes(k)) : [];
    if (rod === null || typeof rod !== "object" || Array.isArray(rod) || extra.length || !Number.isInteger(rod.width) || (rod.width as number) < 1 || (rod.width as number) > 32 || (rod.keys !== undefined && !isKeys(p, rod.keys)) || (rod.open !== undefined && !(Number.isInteger(rod.open) && (rod.open as number) >= 0)) || (rod.sliver !== undefined && !(Number.isInteger(rod.sliver) && (rod.sliver as number) >= 0)) || (rod.past !== undefined && !(Array.isArray(rod.past) && rod.past.length === 2 && rod.past.every((v) => typeof v === "number" && Number.isFinite(v)))) || (rod.start !== undefined && rod.start !== "line" && !startOk(rod.start)) || (rod.shape !== undefined && rod.shape !== "turned" && rod.shape !== "round" && rod.shape !== "rows") || !key1(rod.shade) || !key1(rod.light) || (rod.lit !== undefined && !(Array.isArray(rod.lit) && rod.lit.length === 2 && rod.lit.every((v) => typeof v === "number" && Number.isFinite(v)))) || (rod.bits !== undefined && !(Number.isInteger(rod.bits) && (rod.bits as number) >= 1)) || (rod.even !== undefined && typeof rod.even !== "boolean") || (rod.cut !== undefined && !(typeof rod.cut === "number" && Number.isFinite(rod.cut))) || (rod.hem !== undefined && !(typeof rod.hem === "number" && Number.isFinite(rod.hem))) || (rod.stripe !== undefined && !stripeOk(rod.stripe))) {
      throw new DgpxError("option", `split '${split.name}': rod of layer '${l.name}' is ${JSON.stringify(rod)}; it is { width, keys?, open?, sliver?, past?, start?, shape?, shade?, light?, lit?, bits?, even?, stripe?, cut?, hem? }: width 1 to 32 px square to its bone, keys the palette keys across it from its left as it hangs (else the layer's own, read across it), open px round its joint left unlined on what it hangs from, sliver: showing that many px or fewer it is left out (3; 0 never), past: [px before its joint, px past its end] (minus: short), start: "line" (flat at its joint, the px just before it in the line key) or { keys, keep? } (its run past its joint in rows of those keys, the first keep kept after the turn), shape: "turned" (drawn upright and turned by RotSprite at its joint), "round" (every px within width / 2, its limb's notches filled) or "rows" (width px across each row, columns past 45 degrees), shade and light (a key each for its limb's edges away from and toward the light), lit: [dx, dy] (where the light comes from, [1, -1]), bits: px (its limb's pieces, after the lines, of that many fill px or fewer touching nothing hung from it, left out), even: true (its limb's one-row notches filled and bumps pulled in), stripe: { key, side, from?, rows } (key at that side's end of its rows from its joint row plus from to the next joint or rows below its joint) cut: row (its limb's px above that row, moved as the limb moves, left out) and hem: row (its run past its joint above that row left out)`, at);
    }
    // only shape "turned" draws start: { keys, keep }; "rows" draws no start, the others start: "line"
    if (typeof rod.start === "object" && rod.shape !== "turned") {
      throw new DgpxError("option", `split '${split.name}': layer '${l.name}' has rod start ${JSON.stringify(rod.start)}, rows of keys past its joint, but only shape "turned" draws them, and its rod is ${rod.shape === undefined ? "drawn square to its bone (no shape)" : `"${rod.shape}"`}`, { ...at, hint: `give the rod shape: "turned", or ${rod.shape === "rows" ? "leave start out" : `start: "line" (flat at its joint)`}` });
    }
    const kids = split.layers.filter((x) => x.attach === l.name && x.joint !== undefined);
    if (l.joint === undefined || kids.length > 1 || (kids.length === 0 && l.tip === undefined)) {
      throw new DgpxError("option", `split '${split.name}': layer '${l.name}' is a rod, drawn along its bone from its joint to that of the layer hanging from it (or its tip), but ${l.joint === undefined ? "it has no joint" : kids.length ? `${kids.map((x) => `'${x.name}'`).join(" and ")} hang from it at joints` : "no layer hangs from it at a joint and it has no tip"}`, { ...at, hint: "give it joint: [x, y] and one layer attached to it with a joint (a thigh with a shin, a sleeve with a forearm), or a tip: [x, y] where it ends (a tail's last piece)" });
    }
    if (typeof split.opts.line !== "string" || split.opts.line === "") {
      throw new DgpxError("option", `split '${split.name}': layer '${l.name}' is a rod, drawn fill only and outlined after the stack, but the split has no line key`, { ...at, hint: `give split '${split.name}' line: the outline key first ("k")` });
    }
  }
}

function validateSheets(p: Project, names: string[], assetHint: AssetHint): void {
  for (const sheet of p.sheets.values()) {
    for (const m of sheet.members) {
      if (!memberMatches(m, names).length) {
        throw new DgpxError("sheet", `sheet '${sheet.name}': '${m}' matches no asset`, { loc: p.where(sheet.loc), hint: m.includes("*") ? undefined : assetHint(m) });
      }
    }
  }
}
