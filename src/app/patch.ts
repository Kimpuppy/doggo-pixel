// Edits an art file by exact text, for clients without file tools: each old must occur once, and the file is written only if it
// still loads. Then every asset is built.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { DgpxError } from "../core/errors.ts";
import type { Workspace } from "./workspace.ts";

export interface PatchEdit {
  old: string;
  new: string;
}

export interface Patched {
  /** The file, relative to the work folder. */
  file: string;
  /** Where each edit's new text is now: its first and last line. */
  lines: [number, number][];
  /** The asset count, and the assets that don't build with their errors. */
  assets: number;
  errors: { code: string; asset: string; message: string; loc?: string; tip?: string }[];
}

export async function patchArtFile(ws: Workspace, input: { path: string; edits: PatchEdit[] }): Promise<Patched> {
  const abs = ws.resolve(input.path);
  if (!abs.endsWith(".dgpx.js")) throw new DgpxError("option", `'${input.path}' is not an art file (.dgpx.js)`);
  if (!existsSync(abs)) throw new DgpxError("read", `'${input.path}' does not exist`, { tip: "new-art" });
  if (!input.edits.length) throw new DgpxError("option", "edits is empty");
  const before = readFileSync(abs, "utf8");
  // a file with CRLF line ends takes the edits with CRLF too
  const eol = (t: string) => (before.includes("\r\n") ? t.replace(/\r?\n/g, "\r\n") : t);

  let text = before;
  // each edit's new text, shifted by later edits
  const placed: { at: number; length: number }[] = [];
  input.edits.forEach((e, i) => {
    const [old, now] = [eol(e.old), eol(e.new)];
    const what = `edit ${i + 1}`;
    if (old === "") throw new DgpxError("option", `${what}: old is empty`, { hint: "quote the text to replace, with enough around it to be found once" });
    const at = text.indexOf(old);
    if (at < 0) throw new DgpxError("option", `${what}: old is not in the file${i ? " (after the edits before it)" : ""}`, { hint: "copy it as the file has it: spaces and line breaks count" });
    if (text.indexOf(old, at + 1) >= 0) throw new DgpxError("option", `${what}: old is in the file more than once`, { hint: "take in more of the text around it until it is found once" });
    text = text.slice(0, at) + now + text.slice(at + old.length);
    for (const p of placed) if (p.at > at) p.at += now.length - old.length;
    placed.push({ at, length: now.length });
  });

  const lineAt = (i: number) => text.slice(0, i).split("\n").length;
  const lines = placed.map((p): [number, number] => [lineAt(p.at), lineAt(p.at + Math.max(0, p.length - 1))]);
  // built before writing, and kept so the next call doesn't build it again
  const art = await ws.loadText(input.path, text);
  try {
    const errors: Patched["errors"] = [];
    for (const name of art.project.assets.keys()) {
      try {
        art.renderer.build(name);
      } catch (e) {
        if (!(e instanceof DgpxError)) throw e;
        errors.push({ code: e.code, asset: name, message: e.message, ...(e.loc ? { loc: art.loc(e.loc) } : {}), ...(e.tip === undefined ? {} : { tip: e.tip }) });
      }
    }
    writeFileSync(abs, text);
    art.keep();
    return { file: ws.rel(abs), lines, assets: art.project.assets.size, errors };
  } catch (e) {
    throw e instanceof DgpxError ? art.relocate(e) : e;
  } finally {
    art.release();
  }
}
