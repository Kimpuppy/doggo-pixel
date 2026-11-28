// The cleanup ops of op() (tidy.ts): close, trim, despeck, unblend, restrict, bridge, uniform and mirror.
import { type DgpxError, didYouMean } from "../core/errors.ts";
import type { OpItem } from "../core/model.ts";
import { oklab } from "../core/oklab.ts";
import type { Renderer } from "./build.ts";
import { describeOp, describeValue } from "./build-util.ts";
import type { Ctx } from "./built.ts";
import type { Raster } from "./raster.ts";
import * as tidy from "./tidy.ts";

/**
 * The cleanup ops, each only in its region (default the canvas): close(region?), despeck(n, region?), unblend(n, region?),
 * restrict(region | asset, keys), bridge(key, n, region?), uniform(region, "rows" | "cols"), mirror(region, "x" | "y"),
 * trim([x, y], ...). Each notes how many pixels it changed.
 */
export function cleanup(renderer: Renderer, r: Raster, op: OpItem, c: Ctx, fail: (m: string, h?: string, tip?: string) => DgpxError, num: (i: number, n: string) => number, key: (i: number) => number): void {
  const a = op.args;
  const region = (i: number) => {
    const reg = tidy.regionOf(a[i], r);
    if (!reg) throw fail(`region (argument ${i + 1}) is ${describeValue(a[i])}; it is [x, y, w, h] in whole pixels`);
    return reg;
  };
  const count = (i: number, name: string) => {
    const n = num(i, name);
    if (n < 1) throw fail(`${name} is ${n}; it is 1 or more`);
    return n;
  };
  const ramp = (v: number) => renderer.rampPos.get(v);
  // close() and trim() draw the line the asset's edge (or the project's style()) asks for
  const edge = () => {
    const rule = renderer.edgeRule(renderer.project.assets.get(c.asset)!);
    if (rule === undefined || rule === "none") {
      throw fail(`'${c.asset}' has ${rule === "none" ? 'edge: "none"' : "no edge"}: ${op.name}() draws the outline its edge asks for`, 'give the asset (or style()) edge: the outline key (and keys allowed to touch the outside, "kcC"), or "selout"');
    }
    return rule;
  };
  let changed: number;
  switch (op.name) {
    case "close":
      changed = tidy.close(r, region(0), edge(), ramp);
      break;
    case "trim": {
      // the knobs dgpx_check lists; a point that is no knob now is refused
      const rule = edge();
      if (a.length === 0) throw fail("trim() takes the knobs to trim: [x, y], ... (the check's knob entry lists them)", undefined, "trim-knobs");
      const isLine = tidy.lineTest(r, rule, ramp);
      const lineFor = "keys" in rule ? () => rule.line : (v: number) => tidy.darker(v, ramp);
      changed = 0;
      a.forEach((p, i) => {
        if (!Array.isArray(p) || p.length !== 2 || !p.every((n) => Number.isInteger(n))) throw fail(`point (argument ${i + 1}) is ${describeValue(p)}; it is [x, y] in whole pixels`);
        const k = tidy.knobAt(r, p[0], p[1], isLine);
        if (!k) throw fail(`${p[0]},${p[1]} is no knob now: a knob is an opaque pixel with one opaque neighbour (4-way)`);
        if (k.kind === "step") throw fail(`${p[0]},${p[1]} is a step of a slanted line, not a knob: trimming it cuts into the shape`);
        changed += tidy.trimKnob(r, k, isLine, lineFor);
      });
      break;
    }
    case "despeck": {
      const colors = renderer.colors();
      changed = tidy.despeck(r, count(0, "n"), region(1), (v) => oklab(colors[v - 1])[0]);
      break;
    }
    case "unblend": {
      const colors = renderer.colors();
      changed = tidy.unblend(r, count(0, "n"), region(1), (v) => oklab(colors[v - 1]));
      break;
    }
    case "restrict": {
      // the region: [x, y, w, h], or the pixels an asset of the canvas's size draws this frame
      let inside: (i: number) => boolean;
      if (typeof a[0] === "string") {
        if (!renderer.project.assets.has(a[0])) throw fail(`region '${a[0]}' is not an asset`, didYouMean(a[0], renderer.project.assets.keys()) && `did you mean '${didYouMean(a[0], renderer.project.assets.keys())}'?`);
        const m = renderer.build(a[0]);
        if (m.w !== r.w || m.h !== r.h) throw fail(`region '${a[0]}' is ${m.w}x${m.h}; as a region it is this canvas's size, ${r.w}x${r.h}`);
        // this frame's, through keptOf when equal frames were joined
        const mask = m.frames[m.keptOf ? m.keptOf[c.frame % m.keptOf.length] : c.frame % m.frames.length];
        inside = (i) => mask.data[i] !== 0;
      } else {
        const [x0, y0, w, h] = region(0);
        inside = (i) => i % r.w >= x0 && i % r.w < x0 + w && Math.floor(i / r.w) >= y0 && Math.floor(i / r.w) < y0 + h;
      }
      if (typeof a[1] !== "string" || a[1] === "" || a[1].includes("_")) throw fail(`keys (argument 2) is ${describeValue(a[1])}; it is the palette keys allowed there, as a string`);
      const allowed = [...a[1]].map((k) => renderer.keyOf(k, () => renderer.where(op.loc), c.asset, "restrict's keys"));
      const colors = renderer.colors();
      changed = tidy.restrict(r, inside, allowed, (v) => oklab(colors[v - 1]));
      break;
    }
    case "bridge":
      changed = tidy.bridge(r, key(0), count(1, "n"), region(2));
      break;
    case "uniform":
      if (a[1] !== "rows" && a[1] !== "cols") throw fail(`direction (argument 2) is ${describeValue(a[1])}; it is "rows" or "cols"`);
      changed = tidy.uniform(r, region(0), a[1]);
      break;
    default:
      if (a[1] !== "x" && a[1] !== "y") throw fail(`axis (argument 2) is ${describeValue(a[1])}; it is "x" (left half onto the right) or "y" (top onto bottom)`);
      changed = tidy.mirror(r, region(0), a[1]);
  }
  renderer.fixes.push({ asset: c.asset, frame: c.frame, op: describeOp(op), changed });
}
