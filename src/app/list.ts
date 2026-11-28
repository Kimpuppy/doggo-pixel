// The map of an art file: where each definition is, and what it holds in all.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { withArt } from "./art.ts";
import type { Workspace } from "./workspace.ts";

/** A listed DSL call at a line's start and the name it defines; a subset of DSL_NAMES (test/loader.test.ts). */
export const DEFINES = /^(format|pal|use|palettes|ramps|include|sprite|anim|fx|scene|sheet|split)\s*\(\s*(?:"([^"]*)"|'([^']*)')?/;
const JS = /^(?:export\s+)?(?:(function)\s+([A-Za-z_$][\w$]*)|(const|let|var)\s+([A-Za-z_$][\w$]*))/;

/** A definition: a DSL call or declaration at a line's start, or an asset made by code. */
export interface MapEntry {
  /** Its first line, and the last before the next definition and its comment block. */
  line: number;
  end: number;
  /** The DSL call (sprite, anim, ...), or function, const, let, var. */
  kind: string;
  name?: string;
  /** An asset made by code (in a loop, say), with no line of its own. */
  code?: true;
  /** The first line of the comment block above it, else its trailing comment. */
  note?: string;
  /** The note is a trailing comment, about that line only. */
  noteOfLine: boolean;
}

export interface ArtMap {
  /** The file, relative to the work folder. */
  file: string;
  assets: number;
  /** Assets whose name starts with _. */
  parts: number;
  sheets: number;
  paletteKeys: number;
  ramps: number;
  /** Assets that come from included files. */
  fromIncluded: number;
  /** Art files beside it that include it, without .dgpx.js. */
  includedBy: string[];
  entries: MapEntry[];
}

export async function mapArtFile(ws: Workspace, input: { path: string }): Promise<ArtMap> {
  return withArt(ws, input.path, (art) => {
    const abs = ws.resolve(art.file);
    const lines = readFileSync(abs, "utf8").split(/\r?\n/);
    const starts: { line: number; kind: string; name?: string; code?: true }[] = [];
    lines.forEach((text, i) => {
      const d = DEFINES.exec(text);
      if (d) starts.push({ line: i + 1, kind: d[1], name: d[2] ?? d[3] });
      else {
        const j = JS.exec(text);
        if (j) starts.push({ line: i + 1, kind: j[1] ?? j[3], name: j[2] ?? j[4] });
      }
    });
    // assets made by code have no line of their own; an indented one in a block is named as written
    const own = [...art.project.assets.values()].filter((a) => a.loc.file === abs);
    for (const a of own) {
      if (starts.some((s) => s.line === a.loc.line)) continue;
      const d = DEFINES.exec((lines[a.loc.line - 1] ?? "").trimStart());
      if (d && (d[2] ?? d[3]) === a.name) starts.push({ line: a.loc.line, kind: d[1], name: a.name });
      else starts.push({ line: a.loc.line, kind: a.kind, name: a.name, code: true });
    }
    starts.sort((a, b) => a.line - b.line);

    const comment = (i: number) => /^\s*\/\/\s?(.*)$/.exec(lines[i] ?? "")?.[1];
    const entries = starts.map((s, k): MapEntry => {
      // the comment block right above, else a comment at the end of the line
      let c = s.line - 2;
      while (c >= 0 && comment(c) !== undefined) c--;
      const above = c + 1 < s.line - 1 ? comment(c + 1) : undefined;
      const trailing = /\/\/\s?(.*)$/.exec(lines[s.line - 1])?.[1];
      // ends before the next definition and its comment block
      let end = (starts[k + 1]?.line ?? lines.length + 1) - 1;
      while (end > s.line && (lines[end - 1].trim() === "" || comment(end - 1) !== undefined)) end--;
      const note = above ?? (trailing && !DEFINES.test(trailing) ? trailing : undefined);
      return { ...s, end, note, noteOfLine: above === undefined && note !== undefined };
    });
    const all = [...art.project.assets.values()];
    return {
      file: art.file,
      assets: all.length,
      parts: all.filter((a) => a.name.startsWith("_")).length,
      sheets: art.project.sheets.size,
      paletteKeys: art.project.palette.size,
      ramps: art.project.ramps.length,
      fromIncluded: all.length - own.length,
      // for a kit or other included file
      includedBy: includedBy(abs),
      entries,
    };
  });
}

/** Art files in abs's folder whose code calls include() on it, without .dgpx.js, in name order; unreadable files are skipped. */
function includedBy(abs: string): string[] {
  const dir = path.dirname(abs);
  // case-insensitive on Windows and macOS
  const fold = (p: string) => (process.platform === "win32" || process.platform === "darwin" ? path.resolve(p).toLowerCase() : path.resolve(p));
  const same = (a: string, b: string) => fold(a) === fold(b);
  const read = (f: string) => {
    try {
      return readFileSync(path.join(dir, f), "utf8");
    } catch {
      return "";
    }
  };
  return readdirSync(dir)
    .filter((f) => f.endsWith(".dgpx.js") && !same(path.join(dir, f), abs))
    .sort()
    .filter((f) => includesIn(read(f)).some((target) => same(path.resolve(dir, target), abs)))
    .map((f) => f.slice(0, -".dgpx.js".length));
}

/** The literal paths of include("...") calls in code, outside comments and strings. */
function includesIn(src: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < src.length) {
    const [c, next] = [src[i], src[i + 1]];
    if (c === "/" && next === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (c === "/" && next === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? src.length : end + 2;
    } else if (c === '"' || c === "'" || c === "`") {
      i++;
      while (i < src.length && src[i] !== c) i += src[i] === "\\" ? 2 : 1;
      i++;
    } else if (src.startsWith("include", i) && !/[\w$.]/.test(src[i - 1] ?? "")) {
      const m = /^include\s*\(\s*(["'`])([^"'`\n]+)\1\s*\)/.exec(src.slice(i, i + 300));
      if (m) out.push(m[2]);
      i += m ? m[0].length : "include".length;
    } else i++;
  }
  return out;
}
