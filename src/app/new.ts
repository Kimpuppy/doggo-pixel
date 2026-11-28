// A new art file from a template.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { oklab } from "../core/oklab.ts";
import { parseHex } from "../core/color.ts";
import { DgpxError } from "../core/errors.ts";
import { fwd } from "../core/paths.ts";
import { withArt } from "./art.ts";
import type { Workspace } from "./workspace.ts";

export type Template = "sprite" | "anim" | "sheet";

const DEFAULT_PALETTE = 'pal({ k: "#1a1424", n: "#24306a", B: "#3a5aa8", b: "#5a8ad8", w: "#f4ecd8" })\nramps("knBb")';

/** Line, dark, mid and light keys of a palette file, by lightness. */
function roles(hexFile: string): [string, string, string, string] {
  const keys = readFileSync(hexFile, "utf8")
    .split(/\r?\n/)
    .map((l) => /^\s*#?([0-9a-fA-F]{6})\s+(\S)/.exec(l))
    .filter((m) => m !== null)
    .map((m) => ({ key: m[2], l: oklab(parseHex(m[1])!)[0] }))
    .sort((a, b) => a.l - b.l);
  if (keys.length < 4) throw new DgpxError("palette", `the palette has ${keys.length} keys; a template needs 4 or more`);
  const at = (q: number) => keys[Math.min(keys.length - 1, Math.round(q * (keys.length - 1)))].key;
  return [keys[0].key, at(0.3), at(0.55), at(0.85)];
}

const SPRITE = (name: string) => `sprite("${name}", { w: 16, h: 16, outline: LINE }, (c) => {
  c.circ(7, 8, 6, MID)
  c.circ(5, 6, 2, LIGHT)
  c.rect(3, 13, 9, 2, DARK)
})`;

const ANIM = (name: string) => `// A bounce: the body squashes while its bottom stays on the bottom row (pivot "bottom").
anim("${name}", { w: 16, h: 16, frames: 4, fps: 8, outline: LINE, pivot: "bottom" }, (c) => {
  const y = [0, 1, 2, 1][c.frame]
  c.ellipse(8, 9 + y, 6, 6 - y, MID)
  c.circ(6, 7 + y, 2, LIGHT)
  c.rect(3, 15, 10, 1, DARK)
})`;

/** Writes an art file from a template; refused when the file is there already. */
export async function newArtFile(ws: Workspace, input: { path: string; template: Template; palette?: string }): Promise<{ path: string; assets: string[] }> {
  const abs = ws.resolve(input.path);
  if (!abs.endsWith(".dgpx.js")) throw new DgpxError("option", `'${input.path}' does not end in .dgpx.js`);
  if (existsSync(abs)) throw new DgpxError("option", `'${input.path}' already exists`, { hint: "edit it, or give another path" });
  if (!["sprite", "anim", "sheet"].includes(input.template)) throw new DgpxError("option", `template '${input.template}' is not sprite, anim or sheet`);
  const name = path.basename(abs, ".dgpx.js").replace(/[^A-Za-z0-9_]/g, "_");

  let head = DEFAULT_PALETTE;
  let keys: [string, string, string, string] = ["k", "n", "B", "b"];
  if (input.palette !== undefined) {
    const pal = ws.resolve(input.palette, "palette");
    if (!existsSync(pal)) throw new DgpxError("read", `palette '${input.palette}' does not exist`);
    const rel = fwd(path.relative(path.dirname(abs), pal));
    if (rel.startsWith("..")) throw new DgpxError("sandbox", `palette '${input.palette}' is outside the art file's folder`, { hint: "an art file reads only inside its own folder: put the palette next to it" });
    head = `use(${JSON.stringify(rel)})`;
    keys = roles(pal);
  }
  const body =
    input.template === "sprite" ? SPRITE(name) : input.template === "anim" ? ANIM(name) : `${SPRITE(`${name}_idle`)}\n\n${ANIM(`${name}_bounce`)}\n\nsheet("${name}", ["${name}_*"], { pad: 1 })`;
  const text = [
    `// ${name}: made by dgpx_new from the ${input.template} template.`,
    "format(1)",
    head,
    "",
    "// Keys by role, to change as the drawing grows.",
    `const LINE = ${JSON.stringify(keys[0])}, DARK = ${JSON.stringify(keys[1])}, MID = ${JSON.stringify(keys[2])}, LIGHT = ${JSON.stringify(keys[3])}`,
    "",
    body,
    "",
  ].join("\n");
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, text);
  try {
    return await withArt(ws, input.path, (art) => ({ path: art.file, assets: [...art.project.assets.keys()] }));
  } catch (e) {
    // remove a file that doesn't load, so the next try isn't refused as "already exists"
    rmSync(abs, { force: true });
    throw e;
  }
}
