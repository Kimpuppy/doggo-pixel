// An export: writes the targets, keeps the folder's export list, moves out files of removed assets, and reads every file back.
// Shared by the scripts and the tools.
import path from "node:path";
import { DgpxError, type ErrorInfo } from "../core/errors.ts";
import type { Told, Values } from "../core/values.ts";
import { exportArt, hasNormal, type OutFile, type Target, TARGETS } from "../output/export.ts";
import type { NormalFormat } from "../output/normal.ts";
import { fileProblems } from "../output/roundtrip.ts";
import { LIST_FILE, writeExport } from "../output/write.ts";
import { fwd } from "../core/paths.ts";
import { withArt } from "./art.ts";
import type { Art, Workspace } from "./workspace.ts";

export interface ExportResult {
  /** was: new to the folder, changed, or the same as before. */
  files: { path: string; bytes: number; sha256: string; was: "new" | "changed" | "same" }[];
  /** Counts of each `was`. */
  written: { new: number; changed: number; same: number };
  /** The folder's export list. */
  list: string;
  /** Files of assets or sheets the art file no longer has, moved out (never deleted). */
  moved?: { from: string; to: string }[];
  /**
   * Files that differ from what was asked, unlisted files, another art file's files written over. noted: the message's parts by
   * kind and values (share-scale, gif-hits, gif-times; no-normal, unlisted, taken).
   */
  warnings: { path: string; message: string; noted?: Told[] }[];
  /** Failed assets or sheets, and files that don't read back as built (kind and values from output/roundtrip.ts). */
  errors: (ErrorInfo & { kind?: string; values?: Values })[];
}

export interface ExportInput {
  path: string;
  assets?: string[];
  targets: Target[];
  outDir: string;
  share?: number;
  ppu?: number;
  palette?: string;
  normal?: NormalFormat;
  rgba?: boolean;
}

/** An export into a folder of the work folder. */
export async function exportArtFile(ws: Workspace, input: ExportInput): Promise<ExportResult> {
  return exportInto(ws, input, ws.resolve(input.outDir, "outDir"));
}

/** An export into `out`, which may be outside the work folder; paths inside it are relative, others full. */
export async function exportInto(ws: Workspace, input: ExportInput, out: string): Promise<ExportResult> {
  const bad = input.targets.find((t) => !TARGETS.includes(t));
  if (!input.targets.length || bad !== undefined) {
    throw new DgpxError("option", bad === undefined ? "targets is empty" : `'${bad}' is not an export target`, { hint: `targets: ${TARGETS.join(", ")}` });
  }
  const inside = (abs: string) => {
    const r = path.relative(ws.root, abs);
    return !r.startsWith("..") && !path.isAbsolute(r);
  };
  const rel = (abs: string) => (inside(abs) ? ws.rel(abs) : fwd(abs));
  return withArt(ws, input.path, (art: Art) => {
    const { project, renderer } = art;
    const names = input.assets ?? [...[...project.assets.keys()].filter((n) => !n.startsWith("_")), ...project.sheets.keys()];
    const result: ExportResult = { files: [], written: { new: 0, changed: 0, same: 0 }, list: rel(path.join(out, LIST_FILE)), warnings: [], errors: [] };
    const files: OutFile[] = [];
    for (const name of names) {
      try {
        files.push(...exportArt(renderer, { targets: input.targets, only: [name], share: input.share, ppu: input.ppu, palette: input.palette, normal: input.normal, rgba: input.rgba }));
      } catch (e) {
        if (!(e instanceof DgpxError)) throw e;
        result.errors.push({ ...e.toJSON(), loc: art.loc(e.loc), asset: e.asset ?? name });
      }
    }
    const now = new Date();
    const w = writeExport(out, files, {
      art: art.file,
      known: new Set([...project.assets.keys(), ...project.sheets.keys()]),
      moveTo: path.join(ws.resolve(".dgpx-cache/old-exports"), now.toISOString().replace(/[:.]/g, "-"), inside(out) ? ws.rel(out) : path.basename(out)),
      now,
      verify: (f, bytes, read) => fileProblems(renderer, f, bytes, read, { palette: input.palette, ppu: input.ppu }),
    });
    for (const x of w.written) {
      result.files.push({ path: rel(path.join(out, x.path)), bytes: x.bytes, sha256: x.sha256, was: x.was });
      result.written[x.was]++;
    }
    for (const f of files) if (f.note) result.warnings.push({ path: rel(path.join(out, f.path)), message: f.note, ...(f.noted ? { noted: f.noted } : {}) });
    if (input.targets.includes("normal")) {
      const none = names.filter((n) => project.assets.has(n) && !result.errors.some((e) => e.asset === n) && !hasNormal(renderer, n));
      if (none.length) {
        const more = none.length - 3;
        result.warnings.push({ path: rel(out), message: `no normal map for an fx or a scene: ${none.slice(0, 3).join(", ")}${none.length > 3 ? `, ${more} more` : ""}`, noted: [{ kind: "no-normal", values: { assets: none.slice(0, 3), ...(more > 0 ? { more } : {}) } }] });
      }
    }
    if (w.moved.length) result.moved = w.moved.map((m) => ({ from: rel(m.from), to: rel(m.to) }));
    if (w.unlisted.count) {
      const more = w.unlisted.count - w.unlisted.shown.length;
      result.warnings.push({
        path: rel(out),
        message: `${w.unlisted.count} file${w.unlisted.count > 1 ? "s" : ""} no export list names, left as they are: ${w.unlisted.shown.join(", ")}${more ? `, ${more} more` : ""}`,
        noted: [{ kind: "unlisted", values: { files: w.unlisted.count, paths: w.unlisted.shown, ...(more ? { more } : {}) } }],
      });
    }
    // another art file's files written over under the same names
    for (const t of w.taken) {
      const [many, more] = [t.count > 1, t.count - t.shown.length];
      result.warnings.push({
        path: rel(out),
        message: `${t.count} file${many ? "s" : ""} art file '${t.art}' exported here ${many ? "were" : "was"} written over: ${t.shown.join(", ")}${more ? `, ${more} more` : ""}: both art files export ${many ? "these names" : "this name"} into this folder`,
        noted: [{ kind: "taken", values: { art: t.art, files: t.count, paths: t.shown, ...(more ? { more } : {}) } }],
      });
    }
    for (const p of w.problems) {
      result.errors.push({ code: "verify", message: `${rel(path.join(out, p.path))} doesn't read back as written: ${p.message}`, asset: p.asset, ...(p.kind === undefined ? {} : { kind: p.kind }), ...(p.values ? { values: p.values } : {}) });
    }
    return result;
  });
}
