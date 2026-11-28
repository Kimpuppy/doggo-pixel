// seam (look): a tile read where its copies meet, a line at a time, each line's most common key left out:
//   rhythm  a line repeats at a period inside but not across the seam
//   jump    where nothing repeats, the seam's sides differ more than nearly any two neighbouring columns inside
import type { Values } from "../core/values.ts";
import type { Raster } from "../render/raster.ts";

/** A line repeats at p when this share of its structure pixels inside equals the one p on... */
const REPEATS = 0.95;
/** ...and holds across the seam when this share does there. */
const HOLDS = 0.9;
/** Structure pixels a line needs to be read for a period. */
const STRUCTURE_MIN = 4;
/** A jump: the seam's sides differ in this share of the lines or more... */
const JUMP_MIN = 0.3;
/** ...and no more than this share of the neighbouring columns inside differ as much. */
const JUMP_RARE = 0.01;

export interface SeamFlaw {
  /** "x": rows meeting at the left and right edges; "y": columns at the top and bottom. */
  axis: "x" | "y";
  kind: "rhythm" | "jump";
  /** The first and last line (row or column) of each run of broken lines. */
  runs: [number, number][];
  /** For rhythm, the periods the broken lines repeat at inside. */
  periods: number[];
  message: string;
  /** What the message states, by name (core/values.ts). */
  values?: Values;
}

/** The lines along an axis: rows for "x" (each w long), columns for "y". */
function linesOf(r: Raster, axis: "x" | "y"): number[][] {
  if (axis === "x") return Array.from({ length: r.h }, (_, y) => Array.from(r.data.subarray(y * r.w, (y + 1) * r.w)));
  return Array.from({ length: r.w }, (_, x) => Array.from({ length: r.h }, (_, y) => r.data[y * r.w + x]));
}

/** Runs of consecutive numbers, as [first, last]. */
function runsOf(ns: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const n of ns) {
    const last = out[out.length - 1];
    if (last && n === last[1] + 1) last[1] = n;
    else out.push([n, n]);
  }
  return out;
}

/** Runs as text; past RUNS_SHOWN, their span and how many. */
const RUNS_SHOWN = 4;
const runText = (runs: [number, number][]) =>
  runs.length > RUNS_SHOWN ? `${runs[0][0]}-${runs[runs.length - 1][1]} (in ${runs.length} stretches)` : runs.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(", ");

/** What breaks where a frame's copies meet along each axis it repeats along. */
export function tileSeamFlaws(frame: Raster, tile: "x" | "y" | "xy"): SeamFlaw[] {
  const out: SeamFlaw[] = [];
  for (const axis of ["x", "y"] as const) {
    if (!tile.includes(axis)) continue;
    const lines = linesOf(frame, axis);
    const len = axis === "x" ? frame.w : frame.h;
    const [lineWord, sideWord] = axis === "x" ? ["rows", "width"] : ["columns", "height"];
    const broken: { i: number; p: number }[] = [];
    const plain: number[] = [];
    lines.forEach((line, i) => {
      if (line.every((v) => v === line[0])) return;
      const count = new Map<number, number>();
      for (const v of line) count.set(v, (count.get(v) ?? 0) + 1);
      const ground = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      // structure in a single run matches itself a little way on, which is no repeat
      let runs = 0;
      line.forEach((v, x) => v !== ground && (x === 0 || line[x - 1] === ground) && runs++);
      if (runs < 2) {
        plain.push(i);
        return;
      }
      // structure pixels from..to equal to the one p on, wrapping past the end
      const rate = (from: number, to: number, p: number) => {
        let [same, n] = [0, 0];
        for (let x = from; x < to; x++) {
          const [a, b] = [line[x], line[(x + p) % len]];
          if (a === ground && b === ground) continue;
          n++;
          if (a === b) same++;
        }
        return { same, n };
      };
      let period = 0;
      for (let p = 2; p <= len / 2 && !period; p++) {
        const r = rate(0, len - p, p);
        if (r.n >= STRUCTURE_MIN && r.same >= REPEATS * r.n) period = p;
      }
      if (!period) {
        plain.push(i);
        return;
      }
      const across = rate(len - period, len, period);
      if (across.n && across.same < HOLDS * across.n) broken.push({ i, p: period });
    });
    if (broken.length) {
      const periods = [...new Set(broken.map((b) => b.p))].sort((a, b) => a - b);
      const runs = runsOf(broken.map((b) => b.i));
      const fits = periods.map((p) => (len % p ? `${len} is no multiple of ${p} (${Math.floor(len / p) * p} or ${Math.ceil(len / p) * p} is)` : `${len} is a multiple of ${p}: the drawing near the seam is off its repeat`));
      out.push({ axis, kind: "rhythm", runs, periods, message: `${lineWord} ${runText(runs)} repeat every ${periods.join(" or ")} px inside but not across the seam: the ${sideWord} ${fits.join("; ")}`, values: { periods, size: len } });
    }
    // where nothing repeats: the seam's two sides against every two neighbouring columns inside
    if (plain.length >= STRUCTURE_MIN) {
      const differ = (a: number, b: number) => plain.filter((i) => lines[i][a] !== lines[i][b]);
      const seam = differ(len - 1, 0);
      const share = seam.length / plain.length;
      const asMuch = Array.from({ length: len - 1 }, (_, x) => differ(x, x + 1).length).filter((n) => n >= seam.length).length;
      if (share >= JUMP_MIN && asMuch <= JUMP_RARE * (len - 1)) {
        const runs = runsOf(seam);
        out.push({ axis, kind: "jump", runs, periods: [], message: `${lineWord} ${runText(runs)}: the two sides of the seam differ in ${Math.round(share * 100)}% of the ${lineWord} that don't repeat, more than ${asMuch === 0 ? "any" : "nearly any"} two neighbouring ${axis === "x" ? "columns" : "rows"} inside: a cut through a shape`, values: { share } });
      }
    }
  }
  return out;
}
