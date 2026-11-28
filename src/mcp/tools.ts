// Each dgpx_* tool's answer: src/app tasks worded for an agent within the token budgets. Plain functions on a Workspace,
// apart from MCP, so tests call them directly.
import { approvedOn, frameList } from "../check/approved.ts";
import { capFinding, type CheckReport, type LookFinding, LOOK_AT_MAX, RAMP_GAP_MIN, type Warning, wordsOnly } from "../check/check.ts";
import { effectText, posePathsText, sceneText } from "../check/describe.ts";
import { toHex } from "../core/color.ts";
import { DgpxError, type ErrorInfo } from "../core/errors.ts";
import type { importImage } from "../imaging/import.ts";
import { lineageText } from "../imaging/history.ts";
import type { ProviderEntry } from "../gen/provider.ts";
import type { Built } from "../render/build.ts";
import { storyText } from "../render/trace.ts";
import { approveFrames } from "../app/approve.ts";
import { keyGrid } from "../app/ascii.ts";
import { checkArtFile } from "../app/check.ts";
import { describeAsset, pixelStory } from "../app/describe.ts";
import { exportArtFile, type ExportResult } from "../app/export.ts";
import { generateImages, MASK_AROUND } from "../app/generate.ts";
import { importPart } from "../app/import.ts";
import { type MapEntry, mapArtFile } from "../app/list.ts";
import { LOOK_MAX, type Region } from "../app/look.ts";
import { type AssetLook, lookAt, type MarkCount, type SinceLast, type TiledLook, type Versus } from "../app/lookat.ts";
import { newArtFile, type Template } from "../app/new.ts";
import { type PatchEdit, patchArtFile } from "../app/patch.ts";
import type { Workspace } from "../app/workspace.ts";
import { CHECK_BUDGET, tokens } from "./budget.ts";
import { factsWords, inToolWords, reasonWords, toolWordsOf } from "./hints.ts";

export { CHECK_BUDGET, LOOK_TEXT_BUDGET, tokens } from "./budget.ts";
export { GEN_COUNT_MAX } from "../app/generate.ts";
export { IMPORT_MAX } from "../app/import.ts";
export type { PatchEdit } from "../app/patch.ts";
export type { Template } from "../app/new.ts";

/** dgpx_ascii prints at most this many columns and rows; a region shows the rest. */
export const ASCII_MAX = 96;

// ---- dgpx_new

export async function newTool(ws: Workspace, input: { path: string; template: Template; palette?: string }): Promise<{ path: string; assets: string[] }> {
  return inToolWords(newArtFile(ws, input));
}

// ---- dgpx_list

/** Max characters of a comment's first line the list shows. */
const NOTE_MAX = 80;

/** A comment's first line, cut at a word before NOTE_MAX characters when longer. */
function brief(note: string): string {
  if (note.length <= NOTE_MAX) return note;
  const cut = note.lastIndexOf(" ", NOTE_MAX - 4);
  return `${note.slice(0, cut > 0 ? cut : NOTE_MAX - 4)} ...`;
}

export async function listTool(ws: Workspace, input: { path: string }): Promise<string> {
  const m = await inToolWords(mapArtFile(ws, input));
  // uncommented constants fold into the line before, so many small values don't fill the list; not after a trailing comment,
  // which is about its line only
  const constant = (e: { kind: string; code?: true }) => !e.code && (e.kind === "const" || e.kind === "let" || e.kind === "var");
  const folded: (MapEntry & { names: (string | undefined)[] })[] = [];
  for (const e of m.entries) {
    const last = folded[folded.length - 1];
    if (last && constant(last) && !last.noteOfLine && constant(e) && e.note === undefined) {
      last.names.push(e.kind === last.kind ? e.name : `${e.kind} ${e.name}`);
      last.end = e.end;
    } else folded.push({ ...e, names: [e.name] });
  }
  const out = folded.map((e) => {
    const range = e.end > e.line ? `${e.line}-${e.end}` : `${e.line}`;
    const label = `${e.kind}${e.names[0] !== undefined ? ` ${e.names.join(", ")}` : ""}${e.code ? " (made by code)" : ""}`;
    return `${range.padEnd(8)}${label}${e.note ? `  // ${brief(e.note)}` : ""}`;
  });
  const by = m.includedBy;
  const kit = by.length ? `; included by ${by.length} art file${by.length > 1 ? "s" : ""} beside it: ${by.slice(0, 5).join(", ")}${by.length > 5 ? ` and ${by.length - 5} more` : ""}` : "";
  const head = `${m.file}: ${m.assets} assets (${m.parts} parts), ${m.sheets} sheets, ${m.paletteKeys} palette keys, ${m.ramps} ramps${m.fromIncluded > 0 ? `; ${m.fromIncluded} assets come from included files` : ""}${kit}`;
  return [head, ...out].join("\n");
}

// ---- dgpx_ascii

export async function asciiTool(ws: Workspace, input: { path: string; asset: string; frame?: number; region?: Region }): Promise<string> {
  const g = await inToolWords(keyGrid(ws, input));
  const [x0, y0, w, h] = g.region;
  const [bw, bh] = g.size;
  if (w > ASCII_MAX || h > ASCII_MAX) {
    throw new DgpxError("option", `${w}x${h} is more than dgpx_ascii prints (${ASCII_MAX}x${ASCII_MAX})`, { asset: g.name, hint: "give a region [x, y, w, h]" });
  }
  const pad = String(y0 + h - 1).length;
  const xs = Array.from({ length: w }, (_, i) => x0 + i);
  const ticks = [xs.map((x) => (x % 10 === 0 ? String(Math.floor(x / 10) % 10) : " ")).join(""), xs.map((x) => String(x % 10)).join("")];
  const region = w < bw || h < bh ? ` region ${x0},${y0} ${w}x${h} of ${bw}x${bh}` : ` ${bw}x${bh}`;
  return [
    `${g.name} frame ${g.frame} of ${g.frames},${region}; keys ${g.used.join(" ") || "none"}; . is clear`,
    ...(w > 10 || x0 >= 10 ? ticks : ticks.slice(1)).map((t) => `${" ".repeat(pad)} ${t}`),
    ...g.rows.map((r, i) => `${String(y0 + i).padStart(pad)} ${r}`),
  ].join("\n");
}

// ---- dgpx_look

/** Frame numbers in order, runs of three or more as 0-3. */
function runs(frames: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < frames.length; i++) {
    let j = i;
    while (frames[j + 1] === frames[j] + 1) j++;
    if (j - i >= 2) out.push(`${frames[i]}-${frames[j]}`);
    else out.push(...frames.slice(i, j + 1).map(String));
    i = j;
  }
  return out.join(",");
}

/** What changed since the last look at this asset. */
function sinceText(s: SinceLast): string {
  if (s.kind === "first") return "vs last: first look";
  if (s.kind === "size") return `vs last: size ${s.was[0]}x${s.was[1]} -> ${s.now[0]}x${s.now[1]}`;
  const counts = s.counts ? `; frames ${s.counts[0]} -> ${s.counts[1]}` : "";
  if (s.kind === "same") return `vs last: no change${counts}`;
  return `vs last: ${s.px} px changed in ${s.box[0]},${s.box[1]} ${s.box[2]}x${s.box[3]} (frame${s.frames.length > 1 ? "s" : ""} ${runs(s.frames)})${counts}`;
}

/** An anim's hits, with the seen time when an earlier freeze delays one. */
function hitsText(hits: NonNullable<Built["hits"]>): string {
  let frozen = 0;
  return hits
    .map((h) => {
      // a freeze in the frames (throughFreeze) is already in its times
      const text = `frame ${h.frame} at ${h.at} ms${frozen ? ` (seen at ${h.at + frozen} ms)` : ""}${h.freeze ? `, freeze ${h.freeze} ms${h.baked ? " in the frames" : ""}` : ""}${h.shake ? `, shake ${h.shake.amp} px ${h.shake.ms} ms` : ""}`;
      if (!h.baked) frozen += h.freeze;
      return text;
    })
    .join("; ");
}

const at = (l: LookFinding | undefined, n = 4) => (l && l.at.length ? ` (${l.at.slice(0, n).map((p) => p.join(",")).join(" ")}${l.at.length > n || l.more ? " ..." : ""})` : "");

const MARKED = "; the image after this asset's marks it: red changed, blue erased, green new, gray the same";
const marksText = (m: MarkCount) => (m.box ? `${m.changed} px changed, ${m.erased} erased, ${m.added} new in ${m.box[0]},${m.box[1]}-${m.box[2]},${m.box[3]}` : "the same");

/** The text lines of a vs comparison. */
function versusText(v: Versus, b: Built): string[] {
  switch (v.kind) {
    case "source":
      return [`vs source: ${v.image} as cut into ${v.cells[0]}x${v.cells[1]} cells, each drawn from its own cut at ${v.scale}x, in the image after this asset's`];
    case "marks":
      return [`vs ${v.of}: ${v.frames.map((f) => `frame ${f.frame}: ${marksText(f.marks)}`).join("; ")}${MARKED}`];
    case "under":
      return [`vs ${v.file}: ${v.size[0]}x${v.size[1]} cut evenly into this asset's ${b.w}x${b.h} cells, each drawn from its cut at ${v.scale}x, in the image after this asset's`];
    case "at":
      return [
        `vs at: frame ${v.frame}, the cells ringed in the image after this asset's, at ${v.scale}x`,
        ...v.points.map((p) => `  ${p.x},${p.y}: ${p.key !== undefined ? `'${p.key}'` : "clear"}${p.by ? `, drawn by ${p.by.loc} ${p.by.what}` : ""}`),
      ];
    case "bones": {
      const many = v.frames.length > 1 ? "s" : "";
      if (v.scale === undefined) return [`vs bones: no pose() with joints draws frame${many} ${v.frames.join(", ")}`];
      const first = v.joints.map((j) => `${j.layer} ${+j.at[0].toFixed(1)},${+j.at[1].toFixed(1)}`);
      return [`vs bones: frame${many} ${v.frames.join(", ")} faded, at ${v.scale}x, with each pose()'s bones (yellow, a rod's green) and joints (red) over them in the image after this asset's${first.length ? `; frame ${v.frames[0]}'s joints: ${first.join(", ")}` : ""}`];
    }
  }
}

/** A repeated tiled frame: copies, the window round the seam, where copies meet. */
function tiledText(t: TiledLook): string {
  const where = [...(t.meet.x ? [`x ${t.meet.x.join(", ")}`] : []), ...(t.meet.y ? [`y ${t.meet.y.join(", ")}`] : [])];
  const window = t.window ? `, a ${t.window[0]}x${t.window[1]} window round the seam` : "";
  return `${t.across > 1 && t.down > 1 ? `${t.across}x${t.down}` : `${Math.max(t.across, t.down)} ${t.across > 1 ? "across" : "down"}`}${window} (copies meet at ${where.join(" and ")})`;
}

export interface LookResult {
  images: Uint8Array[];
  text: string;
}

/** What a look says of one asset. */
function assetText(a: AssetLook): string[] {
  const b = a.built;
  const { name, shown, region, image: img } = a;
  let vsApproved: string | undefined;
  if (a.approved) {
    const c = a.approved.changed;
    vsApproved = c
      ? `vs approved: ${c.told}${c.png ? `; the image after this asset's marks it: red changed, blue erased, green new, gray the same (frames ${frameList(c.marked)})` : ""}`
      : `vs approved: frames ${frameList(a.approved.frames)} as ${a.approved.state} ${approvedOn(a.approved.at)}`;
  }
  const s = a.split;
  const splitLine = s && `split '${s.of}' layer ${s.layer + 1} of ${s.layers.length} (bottom to top: ${s.layers.join(", ")}): ${s.own} px its own, ${s.under} painted under the layers above`;
  const t = a.tiled;
  const tileLine = t && `tile "${t.tile}": the last image is frame ${t.frame} repeated ${tiledText(t)}; seam: ${t.seams.length ? t.seams.map((x) => x.message.replace(/^tile "[xy]+": /, "")).join("; ") : "no repeat broken across it, no cut (judge the rest by eye)"}`;
  const m = a.measures;
  const look = (rule: string) => a.finds.find((l) => l.rule === rule);
  const anim = b.kind === "anim" ? `, ${b.frames.length} frames, ${b.fps} fps, ${b.loop ? "loop" : "once"} ${b.dir}` : "";
  const regionText = region[2] < b.w || region[3] < b.h ? `, region ${region[0]},${region[1]} ${region[2]}x${region[3]}` : "";
  return [
    `${name}: ${a.scene ? `scene of ${b.placed!.length} placed` : b.kind} ${b.w}x${b.h}${anim}${a.scene ? "" : `, pivot ${JSON.stringify(b.pivotSpec)} at ${b.pivot.x},${b.pivot.y}`}${a.palette ? `, palette '${a.palette}'` : ""}`,
    `image: ${a.every > 1 ? `1 frame in ${a.every} and the last, as all ${a.asked} are over ${LOOK_MAX} px,` : `frame${shown.length > 1 ? "s" : ""} ${runs(shown)}`} at ${img.scale}x${img.cols < shown.length ? `, ${img.cols} a row` : ""}${regionText}${img.scale >= 4 ? "; grid 1 px, blue every 8 px" : ""}${a.on !== undefined ? `; on ${a.on}` : ""}${a.times ? `; over each frame its start in ms${img.row ? ", below them at 1x" : ""}` : ""}${img.note ? `; ${img.note}` : ""}`,
    sinceText(a.last),
    ...(vsApproved ? [vsApproved] : []),
    ...(a.versus ? versusText(a.versus, b) : []),
    ...(a.cleaned.length && !a.made ? [`cleanup: ${a.cleaned.join(", ")}`] : []),
    ...(a.made ? [lineageText(a.made)] : []),
    ...(splitLine ? [splitLine] : []),
    ...(tileLine ? [tileLine] : []),
    ...(b.hits ? [`hits: ${hitsText(b.hits)}`] : []),
    ...(b.marks ? [`marks: ${Object.entries(b.marks).map(([k, mark]) => `${k} frame ${mark.frame}`).join(", ")}`] : []),
    ...(b.next ? [`next: ${b.next}`] : []),
    ...(b.move ? [`move: ${b.move[0]}, ${b.move[1]} px (where the clip leaves the character)`] : []),
    ...a.warnings.slice(0, 3).map((w) => `warn [${w.rule}] ${w.message}${w.loc ? ` (${w.loc})` : ""}`),
    ...(a.warnings.length > 3 ? [`(+${a.warnings.length - 3} warnings: dgpx_check)`] : []),
    [
      `colors ${m.colors}/${a.keys}`,
      `lone ${Math.round(m.lone * 100)}%`,
      m.lCorners === undefined ? (a.scene ? "lines: in each placed asset" : "lines: as its base") : `L-corners ${m.lCorners}${at(look("l-corner"))} · jaggies ${m.jaggies}${at(look("jaggy"))}`,
      ...(m.openEdges === undefined ? [] : [`open edges ${m.openEdges}${at(look("open-outline"))}`]),
      `banding ${Math.round(m.banding.per1000)}/1000`,
      ...(a.rampGapMin !== undefined ? [`ramp gap min ${a.rampGapMin.toFixed(2)}`] : []),
    ].join(" · "),
  ];
}

export async function lookTool(
  ws: Workspace,
  input: { path: string; assets: string | string[]; frames?: string; region?: Region; scale?: number; grey?: boolean; vs?: string; palette?: string; on?: string },
): Promise<LookResult> {
  const looked = await inToolWords(lookAt(ws, input));
  if ("png" in looked) return { images: [looked.png.png], text: `${looked.png.file}: ${factsWords(looked.png.facts)}; image at ${looked.png.scale}` };
  // each asset's picture, then its approval marks, vs picture and repeated tile
  const images = looked.assets.flatMap((a) => [a.image.png, ...[a.approved?.changed?.png, a.versus?.png, a.tiled?.png].filter((png) => png !== undefined)]);
  return { images, text: looked.assets.flatMap(assetText).join("\n") };
}

// ---- dgpx_check

/** A dgpx_check LOOK entry; the same flaw on other assets goes in `also`. */
type LookEntry = Omit<LookFinding, "frames"> & {
  /** Other assets with this flaw and a count each: positions, or what it counts (banding: pairs). */
  also?: Record<string, number>;
  /** Assets past the first LOOK_AT_MAX of also, not listed. */
  alsoMore?: number;
};

export interface CheckOutput {
  ok: boolean;
  errors: ErrorInfo[];
  warnings: Warning[];
  look: LookEntry[];
  ran: CheckReport["ran"];
  notRun: { rule: CheckReport["notRun"][number]["rule"]; reason?: string }[];
  /** Entries cut for the token budget; reasons: notRun's reasons were cut (they go first). */
  more?: { warnings: number; look: number; reasons?: true };
}

/** Rules whose entries differ across assets only in counts, so one entry covers all (banding included). */
const GROUPED_LOOK: ReadonlySet<LookFinding["rule"]> = new Set(["l-corner", "jaggy", "open-outline", "knob", "banding"]);

/** One entry per grouped rule and fix, at its first asset; other rules unchanged. */
function groupLook(look: Omit<LookFinding, "frames">[]): LookEntry[] {
  const out: LookEntry[] = [];
  const first = new Map<string, LookEntry>();
  for (const { count, ...l } of look) {
    if (!GROUPED_LOOK.has(l.rule)) {
      out.push(l);
      continue;
    }
    const key = JSON.stringify([l.rule, l.fix]);
    const had = first.get(key);
    if (!had) {
      first.set(key, l);
      out.push(l);
    } else if (Object.keys(had.also ?? {}).length < LOOK_AT_MAX) (had.also ??= {})[l.asset] = count ?? l.at.length + (l.more ?? 0);
    else had.alsoMore = (had.alsoMore ?? 0) + 1;
  }
  return out;
}

/** `slowMs`: build time over which an asset is reported slow (default: the check's). Findings are words only, to fit the budget. */
export async function checkTool(ws: Workspace, input: { path: string; assets?: string[] }, slowMs?: number): Promise<CheckOutput> {
  const r = await inToolWords(checkArtFile(ws, input, slowMs));
  const out: CheckOutput = {
    ok: r.ok,
    errors: r.errors.map((e) => toolWordsOf(e)),
    warnings: r.warnings.map((w) => wordsOnly(w)),
    // entries with a fix first, so the budget cuts the others first
    look: groupLook(r.look.map((l) => capFinding(wordsOnly(l))).sort((a, b) => Number(a.fix === undefined) - Number(b.fix === undefined)).map(({ frames: _, ...l }) => l)),
    ran: r.ran,
    notRun: r.notRun.map((n) => reasonWords(n)),
  };
  // over budget, cut notRun's reasons (rules stay named), then LOOK entries, then warnings; errors always stay
  const more: NonNullable<CheckOutput["more"]> = { warnings: 0, look: 0 };
  if (tokens(JSON.stringify(out)) > CHECK_BUDGET && out.notRun.length) {
    out.notRun = out.notRun.map(({ rule }) => ({ rule }));
    more.reasons = true;
    out.more = more;
  }
  while (tokens(JSON.stringify(out)) > CHECK_BUDGET && (out.look.length || out.warnings.length)) {
    if (out.look.length) {
      out.look.pop();
      more.look++;
    } else {
      out.warnings.pop();
      more.warnings++;
    }
    out.more = more;
  }
  return out;
}

// ---- dgpx_export

/** SHA-256 hex digits shown per exported file: enough to tell files apart, at a fifth of the tokens. */
export const SHA_SHOWN = 12;

/** An export's tool answer: short sha256s, and warnings and errors as words only. */
export type ExportOutput = Omit<ExportResult, "files" | "warnings" | "errors"> & { files: { path: string; bytes: number; sha256: string }[]; warnings: { path: string; message: string }[]; errors: ErrorInfo[] };

/** An export's result in the tool's words; separate so tests can cover results hard to produce (a verify error). */
export function exportWords(r: ExportResult): ExportOutput {
  return {
    ...r,
    files: r.files.map((f) => ({ path: f.path, bytes: f.bytes, sha256: f.sha256.slice(0, SHA_SHOWN) })),
    warnings: r.warnings.map((w) => ({ path: w.path, message: w.message })),
    errors: r.errors.map((e) => toolWordsOf(wordsOnly(e))),
  };
}

export async function exportTool(ws: Workspace, input: Parameters<typeof exportArtFile>[1]): Promise<ExportOutput> {
  return exportWords(await inToolWords(exportArtFile(ws, input)));
}

// ---- dgpx_import

/** Under this, the grid found is a guess. */
const LOW_FIT = 0.9;
/** Kept dots listed in the import's answer; the part's history holds them all. */
const DOTS_SHOWN = 10;

export async function importTool(ws: Workspace, input: Parameters<typeof importPart>[1]): Promise<LookResult> {
  const p = await inToolWords(importPart(ws, input));
  const res = p.result;
  const { raster, diagnosis: d } = res;
  const keys = p.keys;
  const fit = Math.min(res.x.fit, res.y.fit);
  const fits = `the grid fits ${Math.round(res.x.fit * 100)}% / ${Math.round(res.y.fit * 100)}% of the gaps between edges`;
  const how = {
    grid: "as given",
    fixed: "fixed steps",
    given: "as given",
    pixels: `already 1x: ${d.onePx?.colors} colors, ${Math.round((d.onePx?.runs ?? 0) * 100)}% of its runs 1 px long; each pixel a cell`,
    measured: `the block size measured; ${fits}`,
    asked: "exactly the asked cells, cut on the edges",
    searched: fits,
  }[d.method];
  const b = d.blocks;
  const axis = (a: NonNullable<typeof b>["x"]) => `${a.step.toFixed(2)} px (repeat ${a.score.toFixed(2)}, ${a.contrast.toFixed(0)}x the median)`;
  const [cutW, cutH] = p.cut;
  const s = d.shrunk;
  const cellsFrom = p.cellsFrom ? ("given" in p.cellsFrom ? "given" : `the record ${p.cellsFrom.record}`) : "";
  const base = p.base;
  const text = [
    `${p.out}: ${p.image[0]}x${p.image[1]} image -> ${cutW}x${cutH} cells of ${Number(res.x.step.toFixed(2))} px (${how})`,
    ...(b ? [`blocks measured: ${axis(b.x)} across, ${axis(b.y)} down; ${b.steady ? `steady at ${b.step.toFixed(2)} px` : "none steady"}`] : []),
    ...(d.asked ? [`asked ${d.asked.cells.join("x")} (${cellsFrom}): the cut holds ${cutW}x${cutH}, ${d.asked.ratio.map((r) => r.toFixed(2)).join(" / ")}x`] : []),
    ...(s
      ? [`shrunk to ${raster.w}x${raster.h}: each cell the material covering most of it${p.ramps ? " (ramps)" : " (no ramps: keys)"}${s.outline ? `, '${keys[s.outline - 1]}' kept on the silhouette` : ""}, ${dotsText(s.dots)}`]
      : []),
    ...d.warnings,
    `keys: ${p.used.length} (${p.used.join(" ")}); color fit mean ${res.error.mean.toFixed(3)}, max ${res.error.max.toFixed(3)} in OKLab`,
    ...(d.method === "searched" && fit < LOW_FIT ? [`the grid is a guess (${Math.round(fit * 100)}%): look at it, or give pixel`] : []),
    ...(res.background ? [backgroundText(res.background, keys)] : []),
    ...(res.ambiguous?.cells
      ? [`ambiguous: ${res.ambiguous.cells} cell${res.ambiguous.cells === 1 ? "" : "s"} about as near a key of another material as to their own, most at ${res.ambiguous.at.map((x) => `${x.x0},${x.y0}-${x.x1},${x.y1}: ${x.cells}`).join("; ")}: where you know the material, restrict() them`]
      : []),
    ...(base
      ? [
          `the base's magenta ground read as clear${base.skipped ? " (background: true skipped: no ground left to guess)" : ""}`,
          ...(res.preferred ? [`${res.preferred} cell${res.preferred === 1 ? "" : "s"} kept the base's key: the image's nearest there reads as the same color (under ${RAMP_GAP_MIN} apart in OKLab)`] : []),
          ...(res.materials ? [`${res.materials} cell${res.materials === 1 ? "" : "s"} kept the base's material: the image's nearest key there is another material's, a key of the base's about as near`] : []),
          baseText(base, [raster.w, raster.h]),
        ]
      : []),
    ...(res.missing.length
      ? [
          `colors the palette lacks: ${res.missing.map((x) => `${toHex(x.color)} (${Math.round(x.share * 100)}% of the drawing, became '${keys[x.nearest - 1]}' at ${x.distance.toFixed(2)})`).join(", ")}; add keys for them (pal or the .hex) and import again, or keep the nearest`,
        ]
      : []),
    `history: ${p.history} (where the part came from and what the import changed; dgpx_look tells edits since)`,
    `use it: sprite("${p.name}", { png: "${p.fromArt}" })`,
  ];
  return { images: p.png ? [p.png] : [], text: text.join("\n") };
}

/** The part against its base: cells kept, added, changed and erased (joined to new drawing or apart), or why not compared. */
function baseText(base: NonNullable<Awaited<ReturnType<typeof importPart>>["base"]>, part: [number, number]): string {
  if (base.gone !== undefined) return `not compared with the base ${base.name}: '${base.gone}' is gone`;
  const c = base.compared;
  if (!c) return `not compared with the base ${base.name}: the part is ${part[0]}x${part[1]}, the base ${base.size![0]}x${base.size![1]}`;
  const pct = c.drawn ? Math.round((c.kept / c.drawn) * 100) : 100;
  const at = c.apartAt.map((b) => `${b.x0},${b.y0}-${b.x1},${b.y1}: ${b.cells}`).join("; ");
  const split = c.changed + c.erased ? `: ${c.joined} next to that new drawing (covering or joining it), ${c.apart} apart${at ? ` (most at ${at})` : ""}` : "";
  return `compared with the base ${base.name}: kept ${c.kept} of the ${c.drawn} cells it drew (${pct}%); drew ${c.added} where it was clear; changed ${c.changed} and erased ${c.erased}${split}`;
}

/** Small dots a shrink kept and where (details or image grain). */
function dotsText(dots: [number, number][]): string {
  if (!dots.length) return "no small dot kept";
  const at = dots.slice(0, DOTS_SHOWN).map((p) => p.join(",")).join(" ");
  return `${dots.length} small dot${dots.length === 1 ? "" : "s"} kept (eyes, rivets; or the image's grain) at ${at}${dots.length > DOTS_SHOWN ? ` and ${dots.length - DOTS_SHOWN} more` : ""}: dgpx_look vs "at:${at}" marks them`;
}

/** The ground cleared, and enclosed pockets of it cleared or kept (and why). */
function backgroundText(b: NonNullable<ReturnType<typeof importImage>>["background"] & {}, keys: string[]): string {
  if (b.key === 0) return "background: the border is mostly clear already: no ground to clear";
  const key = `'${keys[b.key - 1]}'`;
  const joined = b.pockets ? `${b.cleared} cells of ${key} cleared: those joining the border and ${b.pockets} pocket${b.pockets === 1 ? "" : "s"} the drawing closes in (its color is far from every key the drawing uses)` : `${b.cleared} cells of ${key} joining the border cleared`;
  const kept = b.kept
    ? `; ${b.kept.pockets} pocket${b.kept.pockets === 1 ? "" : "s"} of it (${b.kept.cells} cells) the drawing closes in kept: its color is ${b.kept.distance.toFixed(2)} from '${keys[b.kept.near - 1]}', which the drawing uses, so they may be part of it (a magenta ground clears them)`
    : "";
  return `background: ${joined}${kept}`;
}

// ---- dgpx_approve

/** Records frames as approved or tentative, or drops them (draft); dgpx_check then warns when an approved frame changes. */
export async function approveTool(ws: Workspace, input: Parameters<typeof approveFrames>[1]): Promise<string> {
  const r = await inToolWords(approveFrames(ws, input));
  const lines = r.assets.flatMap((a) => {
    if (a.did === "nothing") return [`${a.name}: nothing approved to drop`];
    if (a.did === "dropped") return [`${a.name}: frames ${frameList(a.frames)} dropped${a.left.length ? `; frames ${frameList(a.left)} stay ${a.state}` : "; nothing of it is approved now"}`];
    return [
      `${a.name}: frames ${frameList(a.frames)} recorded as ${a.state}; ${a.state} now: frames ${frameList(a.recorded)} (of ${a.count})${a.otherSize ? `; ${a.otherSize} frame${a.otherSize === 1 ? "" : "s"} recorded at another size dropped` : ""}`,
      ...(a.made ? [`  ${lineageText(a.made)}`] : []),
    ];
  });
  lines.push(`kept in ${r.file}: dgpx_check warns when an approved frame changes (a tentative one is a LOOK entry), and dgpx_look shows the change`);
  return lines.join("\n");
}

// ---- dgpx_steps

/** Every write to one pixel of a frame, with its source line. */
export async function stepsTool(ws: Workspace, input: { path: string; asset: string; x: number; y: number; frame?: number }): Promise<string> {
  const s = await inToolWords(pixelStory(ws, input));
  return storyText(s.story, s.keys, s.where).join("\n");
}

// ---- dgpx_generate

/** Images from a $DGPX_PROVIDERS provider, kept under `out` (default gen/) with a .json record, for dgpx_import. */
export async function generateTool(ws: Workspace, input: Parameters<typeof generateImages>[1], providers?: Map<string, ProviderEntry>): Promise<LookResult> {
  const g = await inToolWords(providers === undefined ? generateImages(ws, input) : generateImages(ws, input, providers));
  const [w, h] = g.size;
  const lines: string[] = [];
  if (g.base) {
    lines.push(`base ${g.base.asset}#${g.base.frame} (${w}x${h}) sent as ${g.base.image}, ${g.base.scale}x, clear cells magenta; its mask ${g.base.mask} opens the clear cells and ${MASK_AROUND} around them`);
  }
  if (g.images.length < g.asked) lines.push(`asked ${g.asked} images, the provider gave ${g.images.length}`);
  for (const m of g.images) {
    const about = [m.model, m.seed !== undefined ? `seed ${m.seed}` : undefined, m.cost].filter(Boolean).join(", ");
    const small = m.w < w || m.h < h ? `; smaller than the drawing (${w}x${h}), so it can't hold a pixel a cell` : "";
    lines.push(`${m.file}: ${m.w}x${m.h}${about ? ` (${about})` : ""}${small}`);
  }
  lines.push(
    `records beside them (.json). Next: dgpx_import image: <one of them> path: ${g.art ?? "<art file>"} out: <part>.png${g.base ? "; it reads the magenta ground as clear and compares the part with the base" : ", background: true to clear the ground"}`,
  );
  return { images: g.images.map((m) => m.preview), text: lines.join("\n") };
}

// ---- dgpx_describe

export async function describeTool(ws: Workspace, input: { path: string; asset: string; frame?: number }): Promise<string> {
  const d = await inToolWords(describeAsset(ws, input));
  return (d.kind === "scene" ? sceneText(d.scene, d.where) : d.kind === "effect" ? effectText(d.effect) : posePathsText(d.paths, frameList)).join("\n");
}

// ---- dgpx_patch

/** Edits an art file by exact text (written only if it still loads), then lists build failures or shows `asset`. */
export async function patchTool(ws: Workspace, input: { path: string; edits: PatchEdit[]; asset?: string }): Promise<LookResult> {
  const p = await inToolWords(patchArtFile(ws, input));
  const lines = p.lines.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`));
  const errors = p.errors.map((e) => `error [${e.code}] ${e.asset}: ${toolWordsOf(e).message}${e.loc ? ` (${e.loc})` : ""}`);
  const head = [
    `patched ${p.file}: ${lines.length} edit${lines.length > 1 ? "s" : ""}, now at line${lines.length > 1 || lines[0].includes("-") ? "s" : ""} ${lines.join(", ")}`,
    errors.length ? `${p.assets - errors.length} of ${p.assets} assets build` : `all ${p.assets} assets build`,
    ...errors.slice(0, 5),
    ...(errors.length > 5 ? [`(+${errors.length - 5} errors: dgpx_check)`] : []),
  ].join("\n");
  if (input.asset === undefined) return { images: [], text: head };
  const look = await lookTool(ws, { path: input.path, assets: input.asset });
  return { images: look.images, text: `${head}\n${look.text}` };
}
