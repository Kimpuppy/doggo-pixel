// Approved frames (dgpx_approve) against the frames built now, kept in <name>.approved.json beside the art file (not the cache).
// A change to an "approved" asset is a warning; to a "tentative" one, a LOOK entry.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CheckReport } from "./check.ts";
import type { Lineage } from "../imaging/history.ts";
import { toHex } from "../core/color.ts";
import type { Values } from "../core/values.ts";
import { DgpxError } from "../core/errors.ts";
import { connected, N8_ROWS } from "../core/regions.ts";
import { ascii } from "../render/ascii.ts";
import type { Renderer } from "../render/build.ts";
import { tracePixel } from "../render/trace.ts";

export type ApprovalState = "approved" | "tentative";

export interface Approval {
  state: ApprovalState;
  /** When it was last recorded (ISO). */
  at: string;
  w: number;
  h: number;
  /** Frame number to its rows of keys, "." clear. */
  frames: Record<string, string[]>;
  /** "#rrggbb" of each key the frames use. */
  colors: Record<string, string>;
  /** How its png: source was made when approved (generated, fixed, edited). */
  made?: Lineage;
}

export interface Approvals {
  format: 1;
  assets: Record<string, Approval>;
}

/** A cluster of changed pixels (8-way): its box, its size, and one pixel in it, drawn now if any is. */
export interface Cluster {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cells: number;
  at: [number, number];
}

export interface FrameChange {
  frame: number;
  /** The asset has fewer frames now. */
  gone?: boolean;
  changed: number;
  /** The biggest first. */
  clusters: Cluster[];
}

export interface ApprovalChange {
  asset: string;
  approval: Approval;
  /** The asset is no longer in the file. */
  gone?: boolean;
  /** Its size now, when it differs: frames can't be compared pixel for pixel then. */
  size?: [number, number];
  frames: FrameChange[];
  /** Keys whose color is not the approved one; to is missing when the palette no longer has the key. */
  colors: { key: string; from: string; to?: string }[];
}

/** Clusters of a changed frame that a change's text and its LOOK entry tell of: the biggest. */
const CLUSTERS = 3;

/** Where an art file's approvals are kept: beside it, <name>.approved.json. */
export function approvalsPath(artFile: string): string {
  return artFile.replace(/(\.dgpx)?\.js$/i, "") + ".approved.json";
}

/** An art file's approvals (its absolute path); none when it has no approvals file. */
export function readApprovals(artFile: string): Approvals | undefined {
  const file = approvalsPath(artFile);
  if (!existsSync(file)) return undefined;
  try {
    const a = JSON.parse(readFileSync(file, "utf8")) as Approvals;
    if (a?.format !== 1 || typeof a.assets !== "object" || a.assets === null) throw new Error('it is not { "format": 1, "assets": {...} }');
    return a;
  } catch (e) {
    throw new DgpxError("read", `can't read the approvals '${path.basename(file)}': ${(e as Error).message}`, { hint: "fix it, or move it away and approve again" });
  }
}

/** Frame numbers as a short list: 0-3,5. */
export function frameList(frames: number[]): string {
  const sorted = [...frames].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    runs.push(j > i ? `${sorted[i]}-${sorted[j]}` : `${sorted[i]}`);
    i = j;
  }
  return runs.join(",");
}

/** Approves `frames` of an asset as built now; its other approved frames stay at the same size and are dropped at another. */
export function recordApproval(renderer: Renderer, asset: string, frames: number[], state: ApprovalState, prev?: Approval): { approval: Approval; dropped: number } {
  const b = renderer.build(asset);
  const kept = prev && prev.w === b.w && prev.h === b.h ? prev.frames : {};
  const dropped = prev && kept !== prev.frames ? Object.keys(prev.frames).length : 0;
  const rows: Record<string, string[]> = { ...kept };
  for (const f of frames) rows[f] = ascii(b.frames[f], renderer.keys).split("\n");
  const ordered = Object.fromEntries(Object.entries(rows).sort((x, y) => Number(x[0]) - Number(y[0])));
  const colors = renderer.colors();
  const used = new Set(Object.values(ordered).flatMap((r) => [...r.join("")]));
  const keyColors = Object.fromEntries(renderer.keys.filter((k) => used.has(k)).map((k) => [k, toHex(colors[renderer.keys.indexOf(k)])]));
  return { approval: { state, at: new Date().toISOString(), w: b.w, h: b.h, frames: ordered, colors: keyColors }, dropped };
}

/** The approved assets (those of `only`, when given) that changed since; assets that fail to build are left out. */
export function changesSinceApproved(renderer: Renderer, approvals: Approvals, only?: string[]): ApprovalChange[] {
  const out: ApprovalChange[] = [];
  const colors = renderer.colors();
  for (const [asset, approval] of Object.entries(approvals.assets)) {
    if (only && !only.includes(asset)) continue;
    if (!renderer.project.assets.has(asset)) {
      out.push({ asset, approval, gone: true, frames: [], colors: [] });
      continue;
    }
    let b: ReturnType<Renderer["build"]>;
    try {
      b = renderer.build(asset);
    } catch (e) {
      if (e instanceof DgpxError) continue;
      throw e;
    }
    const change: ApprovalChange = { asset, approval, frames: [], colors: [] };
    for (const [key, from] of Object.entries(approval.colors)) {
      const i = renderer.keys.indexOf(key);
      const to = i < 0 ? undefined : toHex(colors[i]);
      if (to !== from) change.colors.push({ key, from, ...(to ? { to } : {}) });
    }
    if (b.w !== approval.w || b.h !== approval.h) change.size = [b.w, b.h];
    else {
      for (const [f, rows] of Object.entries(approval.frames)) {
        const frame = Number(f);
        if (frame >= b.frames.length) {
          change.frames.push({ frame, gone: true, changed: 0, clusters: [] });
          continue;
        }
        const now = ascii(b.frames[frame], renderer.keys).split("\n");
        const fc = frameChange(frame, rows, now, b.w, b.h);
        if (fc) change.frames.push(fc);
      }
    }
    if (change.size || change.frames.length || change.colors.length) out.push(change);
  }
  return out;
}

/** The pixels of a frame that differ from its approved rows, in clusters (8-way); none when it is the same. */
function frameChange(frame: number, wasRows: string[], nowRows: string[], w: number, h: number): FrameChange | undefined {
  // split by code point: a key past the basic plane is two string units
  const [was, now] = [wasRows.map((row) => [...row]), nowRows.map((row) => [...row])];
  const diff = new Uint8Array(w * h);
  let changed = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (was[y][x] !== now[y][x]) {
        diff[y * w + x] = 1;
        changed++;
      }
    }
  }
  if (!changed) return undefined;
  const clusters: Cluster[] = [];
  const seen = new Uint8Array(w * h);
  const grid = { w, h };
  for (let i = 0; i < w * h; i++) {
    if (!diff[i] || seen[i]) continue;
    const c: Cluster = { x0: w, y0: h, x1: -1, y1: -1, cells: 0, at: [i % w, Math.floor(i / w)] };
    let drawnAt: [number, number] | undefined;
    // the first px drawn now, in the order found
    for (const j of connected(i, grid, N8_ROWS, seen, (k) => diff[k] === 1)) {
      const [x, y] = [j % w, Math.floor(j / w)];
      Object.assign(c, { x0: Math.min(c.x0, x), y0: Math.min(c.y0, y), x1: Math.max(c.x1, x), y1: Math.max(c.y1, y), cells: c.cells + 1 });
      if (!drawnAt && now[y][x] !== ".") drawnAt = [x, y];
    }
    if (drawnAt) c.at = drawnAt;
    clusters.push(c);
  }
  clusters.sort((a, b) => b.cells - a.cells || a.y0 - b.y0 || a.x0 - b.x0);
  return { frame, changed, clusters };
}

/** The op that draws a pixel now (its write that shows), or undefined when nothing does (it was erased). */
export function drawnBy(renderer: Renderer, asset: string, frame: number, [x, y]: [number, number]): { loc: string; what: string } | undefined {
  const story = tracePixel(renderer.project, asset, frame, x, y);
  const w = story.shown === undefined ? undefined : story.writes[story.shown];
  return w && { loc: w.loc, what: w.what };
}

/** The day an approval was recorded, on this computer's clock: YYYY-MM-DD. */
export function approvedOn(at: string): string {
  const d = new Date(at);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

/** One change as text: its frames (pixels and where), its colors; `where` makes a location readable. */
export function changeText(c: ApprovalChange, renderer: Renderer, where = (loc: string) => loc): string {
  const when = `${c.approval.state} ${approvedOn(c.approval.at)}`;
  if (c.gone) return `'${c.asset}' (${when}) is no longer in the file`;
  const parts: string[] = [];
  if (c.size) parts.push(`it is ${c.size[0]}x${c.size[1]} now, ${c.approval.w}x${c.approval.h} when approved`);
  for (const f of c.frames) {
    if (f.gone) {
      parts.push(`frame ${f.frame} is gone`);
      continue;
    }
    const told = f.clusters.slice(0, CLUSTERS);
    const at = told.map((k) => {
      const by = drawnBy(renderer, c.asset, f.frame, k.at);
      return `${k.cells} at ${k.x0},${k.y0}-${k.x1},${k.y1} (${by ? `drawn by ${where(by.loc)} ${by.what}` : "erased"})`;
    });
    parts.push(`frame ${f.frame}: ${f.changed} px changed, ${at.join("; ")}${told.length && f.changed > told.reduce((s, k) => s + k.cells, 0) ? "; more elsewhere" : ""}`);
  }
  if (c.colors.length) parts.push(`colors: ${c.colors.map((k) => `'${k.key}' ${k.from} -> ${k.to ?? "gone"}`).join(", ")}`);
  return `'${c.asset}' changed since ${when}: ${parts.join("; ")}`;
}

/** What changeText states, by name: when and as what it was approved, the sizes, and px changed per frame. */
function changeValues(c: ApprovalChange): Values {
  const told = { state: c.approval.state, day: approvedOn(c.approval.at) };
  if (c.gone) return told;
  const changed = c.frames.filter((f) => !f.gone);
  const gone = c.frames.filter((f) => f.gone).map((f) => f.frame);
  return {
    ...told,
    ...(c.size ? { w: c.size[0], h: c.size[1], approvedW: c.approval.w, approvedH: c.approval.h } : {}),
    ...(changed.length ? { frameNos: changed.map((f) => f.frame), px: changed.map((f) => f.changed) } : {}),
    ...(gone.length ? { goneNos: gone } : {}),
    ...(c.colors.length ? { keys: c.colors.map((k) => k.key) } : {}),
  };
}

/** The approved rule: a warning per changed approved asset, a LOOK entry per changed tentative one. */
export function checkApproved(report: CheckReport, renderer: Renderer, approvals: Approvals | undefined, only?: string[], where = (loc: string) => loc): void {
  const names = approvals ? Object.keys(approvals.assets).filter((a) => !only || only.includes(a)) : [];
  if (!names.length) {
    report.notRun.push({ rule: "approved", reason: "nothing approved" });
    return;
  }
  report.ran.push("approved");
  for (const c of changesSinceApproved(renderer, approvals!, only)) {
    const frames = c.frames.map((f) => f.frame);
    const message = changeText(c, renderer, where);
    const told = { kind: c.gone ? "gone" : "changed", values: changeValues(c) };
    if (c.approval.state === "approved") report.warnings.push({ rule: "approved", asset: c.asset, message, ...(frames.length ? { frames } : {}), ...told });
    else report.look.push({ rule: "approved", asset: c.asset, message, frames, at: c.frames.flatMap((f) => f.clusters.slice(0, CLUSTERS).map((k) => k.at)), ...told });
  }
  report.ok = report.warnings.length === 0 && report.errors.length === 0;
}
