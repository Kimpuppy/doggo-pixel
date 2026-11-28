// Every asset and every exported file of every example as hashes; test/golden.json is the snapshot (same bytes on every build and
// platform).
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inWorkers } from "./pool.ts";
import { TARGETS, exportArt } from "../src/output/export.ts";
import { Renderer } from "../src/render/build.ts";
import { hashBuilt } from "../src/render/hash.ts";
import { loadArt } from "../src/sandbox/loader.ts";

export const EXAMPLES = fileURLToPath(new URL("../examples/", import.meta.url));
export const GOLDEN = fileURLToPath(new URL("./golden.json", import.meta.url));

/** "asset <file>:<name>" for each built asset of one example and "file <file>:<path>" for each exported file. */
export async function hashExample(dir: string, file: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const project = await loadArt(path.join(dir, file));
  try {
    const r = new Renderer(project);
    // each asset once, in the file that defines it (a scene's file includes the others)
    const own = [...project.assets.values()].filter((a) => a.loc.file === project.entry).map((a) => a.name);
    const only = [...own.filter((n) => !n.startsWith("_")), ...[...project.sheets.values()].filter((s) => s.loc.file === project.entry).map((s) => s.name)];
    for (const name of own.sort()) out[`asset ${file}:${name}`] = hashBuilt(r.build(name), r.keys, r.colors());
    for (const f of exportArt(r, { targets: TARGETS, only })) out[`file ${file}:${f.path}`] = createHash("sha256").update(f.bytes).digest("hex").slice(0, 16);
    for (const palette of project.palettes.keys()) {
      for (const f of exportArt(r, { targets: TARGETS, only, palette })) out[`file ${file}:${palette}/${f.path}`] = createHash("sha256").update(f.bytes).digest("hex").slice(0, 16);
    }
  } finally {
    project.dispose();
  }
  return out;
}

/** The hashes of the examples in file order: in worker threads, or one after another when asked. */
export async function hashExamples(dir = EXAMPLES, keep: (file: string) => boolean = () => true, { here = false } = {}): Promise<Record<string, string>> {
  const files = readdirSync(dir).filter((f) => f.endsWith(".dgpx.js") && keep(f)).sort();
  if (!here) return Object.assign({}, ...(await inWorkers<{ dir: string; file: string }, Record<string, string>>(new URL("./examples-worker.ts", import.meta.url), files.map((file) => ({ dir, file })))));
  const parts: Record<string, string>[] = [];
  for (const file of files) parts.push(await hashExample(dir, file));
  return Object.assign({}, ...parts);
}
