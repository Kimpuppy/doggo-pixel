// A sheet: a row of frames per member (wrapped at `cols`, `pad` px apart), and its .dgpxsheet.json of frame places, playback
// and figure points.
import { DgpxError, didYouMean } from "../core/errors.ts";
import { memberMatches } from "../core/members.ts";
import type { Color, SheetDef } from "../core/model.ts";
import type { Built, Cue, Renderer } from "../render/build.ts";
import { Raster } from "../render/raster.ts";

export interface SheetJson {
  version: 1;
  image: string;
  size: { w: number; h: number };
  ppu: number;
  frames: { name: string; x: number; y: number; w: number; h: number; pivot: { x: number; y: number }; ms: number; points?: Record<string, [number, number]> }[];
  animations: { name: string; frames: number[]; fps: number; loop: boolean; dir: Built["dir"]; hits?: Built["hits"]; marks?: Built["marks"]; next?: string; move?: [number, number]; ms?: number; cues?: Cue[] }[];
}

/**
 * rows: what has cells. played: with tracksOnly, merged anims kept as cues only, their tracks in rows.
 * A track anim that is another member's track stays merged.
 */
export function sheetPlan(sheet: SheetDef, renderer: Renderer, where: string): { rows: Built[]; played: Built[] } {
  const members = sheetMembers(sheet, [...renderer.project.assets.keys()], where).map((n) => renderer.build(n));
  if (sheet.opts.tracksOnly === undefined || sheet.opts.tracksOnly === false) return { rows: members, played: [] };
  if (sheet.opts.tracksOnly !== true) throw new DgpxError("sheet", `sheet '${sheet.name}': tracksOnly is ${sheet.opts.tracksOnly}; it is true or false`, { loc: where });
  const inner = new Set(members.flatMap((b) => (b.cues ?? []).map((c) => c.cue.asset)));
  const rows = new Map<string, Built>();
  const played: Built[] = [];
  for (const b of members) {
    if (!b.cues || inner.has(b.name)) {
      rows.set(b.name, b);
      continue;
    }
    played.push(b);
    for (const c of b.cues) if (!rows.has(c.cue.asset)) rows.set(c.cue.asset, c.picture());
  }
  return { rows: [...rows.values()], played };
}

/** A sheet's members in order: each name, or each asset a glob matches in definition order, once. */
export function sheetMembers(sheet: SheetDef, assetNames: string[], where: string): string[] {
  const out: string[] = [];
  for (const m of sheet.members) {
    const hits = memberMatches(m, assetNames);
    if (hits.length === 0) {
      const close = m.includes("*") ? undefined : didYouMean(m, assetNames);
      throw new DgpxError("sheet", `sheet '${sheet.name}': '${m}' matches no asset`, { loc: where, hint: close && `did you mean '${close}'?` });
    }
    for (const h of hits) if (!out.includes(h)) out.push(h);
  }
  return out;
}

/** Unity's convention: a pivot as a share of the frame, from its bottom-left corner. */
const pivotRatio = (b: Built) => ({ x: b.pivot.x / b.w, y: 1 - b.pivot.y / b.h });

/** A figure's points on frame f, in px from its pivot, x right and y up. Figures only. */
export const framePoints = (b: Built, f: number): Record<string, [number, number]> | undefined =>
  b.figure && b.points ? Object.fromEntries(Object.entries(b.points).map(([n, ps]) => [n, [ps[f][0] - b.pivot.x, b.pivot.y - ps[f][1]]])) : undefined;

/** Where each frame went: the asset, its frame and the cell's top-left. */
export interface Cell {
  b: Built;
  f: number;
  x: number;
  y: number;
}

/** extra: rows' own colours (a veil's layer), with alpha, indexed after the palette's. */
export function packSheet(sheet: SheetDef, renderer: Renderer, ppuFallback: number): { image: Raster; json: SheetJson; cells: Cell[]; extra: Color[] } {
  const where = renderer.project.where(sheet.loc);
  const pad = sheet.opts.pad ?? 0;
  const cols = sheet.opts.cols;
  const ppu = sheet.opts.ppu ?? ppuFallback;
  if (!Number.isInteger(pad) || pad < 0) throw new DgpxError("sheet", `sheet '${sheet.name}': pad is ${pad}; it is a whole number of pixels, 0 or more`, { loc: where });
  if (cols !== undefined && (!Number.isInteger(cols) || cols < 1)) throw new DgpxError("sheet", `sheet '${sheet.name}': cols is ${cols}; it is a whole number, 1 or more`, { loc: where });
  if (!(ppu > 0)) throw new DgpxError("sheet", `sheet '${sheet.name}': ppu is ${ppu}; it is a number above 0`, { loc: where });

  const { rows: members, played } = sheetPlan(sheet, renderer, where);
  const cells: Cell[] = [];
  let y = 0;
  let width = 0;
  for (const b of members) {
    const per = cols ?? b.frames.length;
    b.frames.forEach((_, f) => {
      if (f > 0 && f % per === 0) y += b.h + pad;
      const x = (f % per) * (b.w + pad);
      cells.push({ b, f, x, y });
      width = Math.max(width, x + b.w);
    });
    y += b.h + pad;
  }
  const height = Math.max(0, y - pad);

  const image = new Raster(width, height);
  const json: SheetJson = { version: 1, image: `${sheet.name}.png`, size: { w: width, h: height }, ppu, frames: [], animations: [] };
  const extra: Color[] = [];
  const offsets = new Map<Built, number>();
  for (const c of cells) {
    if (c.b.colors) {
      // its own colours after the palette's, once per row
      if (!offsets.has(c.b)) offsets.set(c.b, renderer.keys.length + extra.push(...c.b.colors) - c.b.colors.length);
      const [frame, at] = [c.b.frames[c.f], offsets.get(c.b)!];
      for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) if (frame.data[y * frame.w + x] !== 0) image.set(c.x + x, c.y + y, at + frame.data[y * frame.w + x]);
    } else image.blit(c.b.frames[c.f], c.x, c.y);
    const points = framePoints(c.b, c.f);
    json.frames.push({ name: c.b.kind === "anim" ? `${c.b.name}/${c.f}` : c.b.name, x: c.x, y: c.y, w: c.b.w, h: c.b.h, pivot: pivotRatio(c.b), ms: c.b.durations[c.f], ...(points ? { points } : {}) });
  }
  let at = 0;
  for (const b of members) {
    if (b.kind === "anim") json.animations.push({ name: b.name, frames: b.frames.map((_, i) => at + i), fps: b.fps, loop: b.loop, dir: b.dir, ...(b.hits ? { hits: b.hits } : {}), ...(b.marks ? { marks: b.marks } : {}), ...(b.next ? { next: b.next } : {}), ...(b.move ? { move: b.move } : {}) });
    at += b.frames.length;
  }
  for (const b of played) {
    json.animations.push({ name: b.name, frames: [], fps: b.fps, loop: b.loop, dir: b.dir, ms: b.durations.reduce((a, d) => a + d, 0), cues: b.cues!.map((c) => c.cue), ...(b.next ? { next: b.next } : {}) });
  }
  return { image, json, cells, extra };
}
