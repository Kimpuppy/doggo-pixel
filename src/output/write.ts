// Writes an export and keeps its folder's list, dgpx-export.json (art file, asset, target, size, sha256, time per file).
// Files of removed assets are moved out, never deleted; unlisted and taken-over files are reported. Every file is read back.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Values } from "../core/values.ts";
import type { OutFile, Target } from "./export.ts";

export const LIST_FILE = "dgpx-export.json";
/** Unlisted files named by path; the rest are counted. */
const UNLISTED_SHOWN = 5;
/** Another art file's files written over, named by path per art file. */
const TAKEN_SHOWN = 3;
/** Max files scanned for unlisted ones. */
const WALK_MAX = 2000;

export interface ListEntry {
  path: string;
  /** The art file, from the work folder. */
  art: string;
  asset: string;
  target: Target;
  bytes: number;
  sha256: string;
  at: string;
}

export interface WriteResult {
  written: { path: string; bytes: number; sha256: string; was: "new" | "changed" | "same" }[];
  /** Files of assets the art file no longer has, moved out. */
  moved: { from: string; to: string }[];
  /** Unlisted files, up to UNLISTED_SHOWN, and the total. */
  unlisted: { shown: string[]; count: number };
  /** Files that don't read back as written, and what differs. */
  problems: { path: string; asset: string; message: string; kind?: string; values?: Values }[];
  /** Another art file's listed files written over, per art file: paths up to TAKEN_SHOWN and the total. */
  taken: { art: string; shown: string[]; count: number }[];
}

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

function readList(outDir: string): ListEntry[] {
  const abs = path.join(outDir, LIST_FILE);
  if (!existsSync(abs)) return [];
  try {
    const list = JSON.parse(readFileSync(abs, "utf8"));
    return Array.isArray(list?.files) ? list.files : [];
  } catch {
    return [];
  }
}

/** File paths under dir (forward slashes), WALK_MAX at most, skipping "." folders. */
function walk(dir: string): string[] {
  const out: string[] = [];
  const go = (rel: string) => {
    for (const e of readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      if (out.length >= WALK_MAX) return;
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!e.name.startsWith(".")) go(p);
      } else out.push(p);
    }
  };
  if (existsSync(dir)) go("");
  return out;
}

/**
 * Writes the files and list under outDir. known: the art file's current assets and sheets; moveTo: where others' files go;
 * verify: how a read-back file differs (fileProblems).
 */
export function writeExport(
  outDir: string,
  files: OutFile[],
  o: { art: string; known: Set<string>; moveTo: string; now: Date; verify: (file: OutFile, bytes: Uint8Array, read: (p: string) => Uint8Array | undefined) => (string | { message: string; kind?: string; values?: Values })[] },
): WriteResult {
  const before = readList(outDir);
  const result: WriteResult = { written: [], moved: [], unlisted: { shown: [], count: 0 }, problems: [], taken: [] };
  const at = o.now.toISOString();
  const now: ListEntry[] = [];
  const owner = new Map(before.map((e) => [e.path, e.art]));
  for (const f of files) {
    const was = owner.get(f.path);
    if (was !== undefined && was !== o.art) {
      const t = result.taken.find((x) => x.art === was) ?? result.taken[result.taken.push({ art: was, shown: [], count: 0 }) - 1];
      if (t.count++ < TAKEN_SHOWN) t.shown.push(f.path);
    }
    const abs = path.join(outDir, f.path);
    const old = existsSync(abs) ? sha(readFileSync(abs)) : undefined;
    const hash = sha(f.bytes);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, f.bytes);
    result.written.push({ path: f.path, bytes: f.bytes.length, sha256: hash, was: old === undefined ? "new" : old === hash ? "same" : "changed" });
    now.push({ path: f.path, art: o.art, asset: f.asset, target: f.target, bytes: f.bytes.length, sha256: hash, at });
  }
  // move out files of assets or sheets the art file no longer has
  const written = new Set(files.map((f) => f.path));
  const kept: ListEntry[] = [];
  for (const e of before) {
    if (written.has(e.path)) continue;
    if (e.art !== o.art || o.known.has(e.asset)) {
      kept.push(e);
      continue;
    }
    const from = path.join(outDir, e.path);
    if (!existsSync(from)) continue;
    const to = path.join(o.moveTo, e.path);
    mkdirSync(path.dirname(to), { recursive: true });
    renameSync(from, to);
    result.moved.push({ from, to });
  }
  const list = [...kept, ...now].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, LIST_FILE), JSON.stringify({ version: 1, files: list }, null, 2) + "\n");

  const named = new Set(list.map((e) => e.path));
  const unlisted = walk(outDir).filter((p) => p !== LIST_FILE && !named.has(p));
  result.unlisted = { shown: unlisted.slice(0, UNLISTED_SHOWN), count: unlisted.length };

  // read back from disk, not the bytes in hand
  const read = (p: string) => (written.has(p) ? new Uint8Array(readFileSync(path.join(outDir, p))) : undefined);
  for (const f of files) {
    for (const p of o.verify(f, read(f.path)!, read)) {
      if (typeof p === "string") result.problems.push({ path: f.path, asset: f.asset, message: p });
      else result.problems.push({ path: f.path, asset: f.asset, message: p.message, ...(p.kind === undefined ? {} : { kind: p.kind }), ...(p.values ? { values: p.values } : {}) });
    }
  }
  return result;
}
