// checkArt's rules read on each asset's drawing (check.ts): l-corner, jaggy, pivot-clear, open-outline, knob, banding, noise.
import { N4 } from "../../core/regions.ts";
import type { Raster } from "../../render/raster.ts";
import { knobs as findKnobs, lineTest, smallGaps, onEdge as tidyOnEdge } from "../../render/tidy.ts";
import { lineFlaws } from "../lines.ts";
import { measure } from "../measure.ts";
import type { CheckContext } from "./context.ts";

/** Banding pairs per 1000 opaque pixels above which the grid shows. */
export const BANDING_LOOK = 30;
/** A share of lone pixels above which a drawing reads as noise. */
export const NOISE_LOOK = 0.3;
/** Positions an answer lists per LOOK entry (capFinding); the rest are counted in `more`. */
export const LOOK_AT_MAX = 10;
/** Banding and noise are read on drawings of at least this many pixels. */
const MEASURED_MIN = 50;
/** A drawing is outlined when one key is at least this share of its edge over all frames, with other keys inside. */
export const OUTLINE_SHARE = 0.6;

/** Positions found on several frames, each listed once with the frames it was on. */
function byPosition(found: { f: number; at: [number, number][] }[]): { at: [number, number][]; frames: number[] } {
  const frames = new Set<number>();
  const seen = new Map<string, [number, number]>();
  for (const { f, at } of found) {
    for (const p of at) {
      seen.set(p.join(","), p);
      frames.add(f);
    }
  }
  return { at: [...seen.values()], frames: [...frames].sort((a, b) => a - b) };
}

/** Whether every pixel touching the pivot point is clear (four at a pixel corner, one inside a pixel). */
function pivotOnClear(f: Raster, x: number, y: number): boolean {
  const xs = Number.isInteger(x) ? [x - 1, x] : [Math.floor(x)];
  const ys = Number.isInteger(y) ? [y - 1, y] : [Math.floor(y)];
  return xs.every((px) => ys.every((py) => f.get(px, py) === 0));
}

/** The silhouette's edge: drawn pixels 4-next to a clear one, as indices; the canvas border is not clear. */
function edgePixels(f: Raster): number[] {
  const out: number[] = [];
  for (let y = 0; y < f.h; y++) {
    for (let x = 0; x < f.w; x++) {
      if (f.data[y * f.w + x] === 0) continue;
      const clear = (nx: number, ny: number) => nx >= 0 && ny >= 0 && nx < f.w && ny < f.h && f.data[ny * f.w + nx] === 0;
      if (clear(x + 1, y) || clear(x - 1, y) || clear(x, y + 1) || clear(x, y - 1)) out.push(y * f.w + x);
    }
  }
  return out;
}

/** The outline's key: the key on OUTLINE_SHARE of the edge over all the frames, with other keys inside. */
function outlineKey(edges: { f: Raster; at: number[] }[]): number | undefined {
  const count = new Map<number, number>();
  let total = 0;
  for (const { f, at } of edges) {
    for (const i of at) count.set(f.data[i], (count.get(f.data[i]) ?? 0) + 1);
    total += at.length;
  }
  if (total === 0) return undefined;
  const [key, n] = [...count].reduce((a, b) => (b[1] > a[1] ? b : a));
  if (n / total < OUTLINE_SHARE) return undefined;
  const round = edges.some(({ f, at }) => {
    const edge = new Set(at);
    return f.data.some((v, i) => v !== 0 && v !== key && !edge.has(i));
  });
  return round ? key : undefined;
}

export function lineRules(c: CheckContext, layersOnly: Set<string>): void {
  const { renderer, project, built, report, ran } = c;
  // look: line flaws on the drawing before its outline; banding and noise on the finished frame.
  // Scenes and variants that draw nothing of their own get measures only; fx() gets no l-corner or banding (its curves make them).
  let lines = 0;
  let cornerLines = 0;
  let anchored = 0;
  let outlined = 0;
  // a tracks anim containing an fx, at any depth, counts as an fx for L-corners
  const hasFx = (name: string, seen = new Set<string>()): boolean => {
    const def = project.assets.get(name);
    if (!def || seen.has(name)) return false;
    seen.add(name);
    if (def.opts.fx) return true;
    const tracks = Array.isArray(def.opts.tracks) ? (def.opts.tracks as unknown[]) : [];
    return tracks.some((t) => {
      const asset = typeof t === "string" ? t : (t as { asset?: unknown })?.asset;
      return typeof asset === "string" && hasFx(asset, seen);
    });
  };
  for (const b of built) {
    const def = project.assets.get(b.name)!;
    if (def.kind === "scene" || (def.opts.base !== undefined && def.items.length === 0 && !def.opts.after?.length)) {
      report.measures[b.name] = measure(b.frames[0]);
      continue;
    }
    const flaws = b.bodies.map((body, f) => ({ f, ...lineFlaws(body) }));
    lines += flaws.reduce((n, x) => n + x.lines, 0);
    const fxLike = hasFx(b.name);
    if (!fxLike) cornerLines += flaws.reduce((n, x) => n + x.lines, 0);
    const corners = byPosition(flaws.map((x) => ({ f: x.f, at: x.lCorners })));
    const jags = byPosition(flaws.map((x) => ({ f: x.f, at: x.jaggies })));
    if (corners.at.length && !fxLike) report.look.push({ rule: "l-corner", asset: b.name, ...corners, message: `${corners.at.length} L-corner${corners.at.length > 1 ? "s" : ""}: an elbow where the line could step diagonally; remove the pixel at the elbow unless the corner is meant`, values: { lCorners: corners.at.length } });
    if (jags.at.length) report.look.push({ rule: "jaggy", asset: b.name, ...jags, message: `${jags.at.length} jagg${jags.at.length > 1 ? "ies" : "y"}: a run out of order along a line; even the runs out (1 1 2 2 3, or n and n+1)`, values: { jaggies: jags.at.length } });

    // pivot-clear: a pivot over nothing; "_" parts are skipped (their pivot is only a stamp handle)
    if (b.pivotSpec !== "bottom" && !b.name.startsWith("_") && !def.opts.fx && !layersOnly.has(b.name)) {
      anchored++;
      const clear = b.frames.map((f, i) => (pivotOnClear(f, b.pivot.x, b.pivot.y) ? i : -1)).filter((i) => i >= 0);
      if (clear.length) {
        report.look.push({ rule: "pivot-clear", asset: b.name, frames: clear, at: [[b.pivot.x, b.pivot.y]], message: `the pivot (${b.pivot.x}, ${b.pivot.y}) is over clear pixels: the asset is placed by it, anchored on nothing there; move the pivot unless that is meant (a ring's middle)`, values: { x: b.pivot.x, y: b.pivot.y } });
      }
    }

    // open-outline: edge pixels that aren't the outline (the asset's edge rule, else its most common edge key) are a gap.
    // Parts and split() layers have open cut sides, so are left out.
    let openEdges: number | undefined;
    const rule = renderer.edgeRule(def);
    if (!b.name.startsWith("_") && def.opts.split === undefined && rule !== "none") {
      // a pixel touching only small enclosed gaps is no edge
      const edges = b.frames.map((f) => {
        const gaps = smallGaps(f);
        const outside = (p: number) => N4.some(([dx, dy]) => {
          const [x, y] = [(p % f.w) + dx, Math.floor(p / f.w) + dy];
          return x >= 0 && y >= 0 && x < f.w && y < f.h && f.data[y * f.w + x] === 0 && !gaps[y * f.w + x];
        });
        return { f, at: edgePixels(f).filter(outside) };
      });
      const line = rule ? undefined : outlineKey(edges);
      if (rule || line !== undefined) {
        outlined++;
        const isLine = (f: Raster, p: number) =>
          rule ? tidyOnEdge(f, p % f.w, Math.floor(p / f.w), rule, (v) => renderer.rampOf(v)) : f.data[p] === line;
        const open = byPosition(edges.map(({ f, at }, i) => ({ f: i, at: at.filter((p) => !isLine(f, p)).map((p): [number, number] => [p % f.w, Math.floor(p / f.w)]) })));
        openEdges = open.at.length;
        if (openEdges) {
          const selout = !!rule && "selout" in rule;
          const edge = selout ? undefined : rule && "keys" in rule ? renderer.edgeOf(def) : renderer.keys[line! - 1];
          const what = selout
            ? "in a fill tone touch the clear background where the outline is selout (a step darker than the fill behind it)"
            : `of other keys touch the clear background where the outline is '${edge}'`;
          report.look.push({
            rule: "open-outline",
            asset: b.name,
            ...open,
            message: `${openEdges} edge pixel${openEdges > 1 ? "s" : ""} ${what}: a gap in the line (parts drawn apart, a part moved off its place, a hole), unless the edge is meant open (an effect, a trail)`,
            fix: rule ? "close()" : `edge: "${renderer.keys[line! - 1]}", then close()`,
            kind: selout ? "selout" : "keys",
            values: { openEdges, ...(edge === undefined ? {} : { edge: String(edge) }) },
          });
        }

        // knob: a pixel out past the line on three sides; one with the same 3x3 in over half the frames is the drawing's own
        const found = b.frames.map((f) => {
          const isLine = rule ? lineTest(f, rule, (v) => renderer.rampOf(v)) : (x: number, y: number) => f.get(x, y) === line;
          return findKnobs(f, isLine)
            .filter((k) => k.kind !== "step")
            .map((k) => ({ ...k, around: [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => f.get(k.x + dx, k.y + dy))).join(",") }));
        });
        const frames = (around: string) => found.filter((ks) => ks.some((k) => k.around === around)).length;
        const fresh = found.map((ks) => (found.length === 1 ? ks : ks.filter((k) => frames(k.around) * 2 <= found.length)));
        const n = fresh.reduce((sum, ks) => sum + ks.length, 0);
        if (n) {
          const listed = fresh.flatMap((ks, f) => ks.map((k) => `${found.length > 1 ? `f${f} ` : ""}${k.kind} ${k.x},${k.y}`));
          report.look.push({
            rule: "knob",
            asset: b.name,
            ...byPosition(fresh.map((ks, f) => ({ f, at: ks.map((k): [number, number] => [k.x, k.y]) }))),
            message: `${n} knob${n > 1 ? "s" : ""} out past the line (spur: line on line, bump: off a straight line)${found.length > 1 ? " no other frame has" : ""}: ${listed.slice(0, LOOK_AT_MAX).join(", ")}${n > LOOK_AT_MAX ? `, ${n - LOOK_AT_MAX} more` : ""}; unless meant (a tip, a corner)`,
            fix: "trim([x, y], ...) in its frame",
            values: { knobs: n, ...(n > LOOK_AT_MAX ? { more: n - LOOK_AT_MAX } : {}) },
          });
        }
      }
    }

    const m = measure(b.frames[0]);
    report.measures[b.name] = { ...m, lCorners: corners.at.length, jaggies: jags.at.length, ...(openEdges === undefined ? {} : { openEdges }) };
    if (!def.opts.fx && m.pixels >= MEASURED_MIN && m.banding.per1000 >= BANDING_LOOK) {
      report.look.push({ rule: "banding", asset: b.name, frames: [0], at: [], count: m.banding.pairs, message: `${m.banding.pairs} banding pairs (${m.banding.per1000.toFixed(1)} per 1000 px): runs of two colors side by side with their ends lined up show the grid; stagger the ends`, values: { pairs: m.banding.pairs, per1000: m.banding.per1000 } });
    }
    if (m.pixels >= MEASURED_MIN && m.lone >= NOISE_LOOK) {
      report.look.push({ rule: "noise", asset: b.name, frames: [0], at: [], message: `${Math.round(m.lone * 100)}% of the pixels stand alone: it reads as noise; merge specks into their neighbors or grow them into small shapes`, values: { lone: m.lone } });
    }
  }
  const isFx = (b: (typeof built)[number]) => project.assets.get(b.name)!.opts.fx;
  const fxLeftOut = built.some(isFx) ? " (fx() assets are left out)" : "";
  const cornersLeftOut = built.some((b) => hasFx(b.name)) ? " (fx() assets are left out, and anims of tracks with one)" : "";
  ran("l-corner", cornerLines > 0, `no 1 px line of 4 px or more to read${cornersLeftOut}`);
  ran("jaggy", lines > 0, "no 1 px line of 4 px or more to read");
  ran("pivot-clear", anchored > 0, 'no asset but parts has a pivot other than "bottom"');
  ran("open-outline", outlined > 0, `no asset but parts is outlined (one key on ${OUTLINE_SHARE * 100}% of its edge, round other keys)`);
  ran("knob", outlined > 0, "no asset but parts is outlined");
  const measured = built.some((b) => report.measures[b.name].pixels >= MEASURED_MIN);
  ran("banding", built.some((b) => !isFx(b) && report.measures[b.name].pixels >= MEASURED_MIN), `no drawing of ${MEASURED_MIN} px or more${fxLeftOut}`);
  ran("noise", measured, `no drawing of ${MEASURED_MIN} px or more`);
}
