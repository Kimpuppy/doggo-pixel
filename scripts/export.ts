// node scripts/export.ts <art.dgpx.js> [outDir] [--share N] [--only a,b] [--palette name] [--normal directx] [--rgba]
// dgpx_export from the command line: builds an art file and writes every target (outDir defaults to out/ beside it).
// Every file is read back and checked; exit 1 if one is wrong or an asset failed.
import path from "node:path";
import { workFolderOf } from "../src/app/cli.ts";
import { exportInto } from "../src/app/export.ts";
import { DgpxError } from "../src/core/errors.ts";
import { toolWords, toolWordsOf } from "../src/mcp/hints.ts";
import { TARGETS } from "../src/output/export.ts";
import type { NormalFormat } from "../src/output/normal.ts";
import { LIST_FILE } from "../src/output/write.ts";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const share = flag("--share");
const palette = flag("--palette");
const only = flag("--only");
const normal = flag("--normal") as NormalFormat | undefined;
// --rgba: PNGs as RGBA, not indexed (takes no value)
const rgba = args.includes("--rgba");
if (rgba) args.splice(args.indexOf("--rgba"), 1);
const [art, outArg] = args;
if (!art) {
  console.error("usage: node scripts/export.ts <art.dgpx.js> [outDir] [--share N] [--only a,b] [--palette name] [--normal directx] [--rgba]");
  process.exit(2);
}
const outDir = outArg ?? path.join(path.dirname(path.resolve(art)), "out");

try {
  const { ws, path: file } = workFolderOf(art);
  const r = await exportInto(ws, { path: file, outDir, targets: TARGETS, assets: only?.split(","), share: share ? Number(share) : undefined, palette, normal, rgba }, path.resolve(outDir));
  for (const f of r.files) console.log(`${f.path}  ${f.bytes} bytes  ${f.sha256.slice(0, 12)}  ${f.was}`);
  for (const w of r.warnings) console.log(`note ${w.path}: ${w.message}`);
  for (const m of r.moved ?? []) console.log(`moved ${m.from} -> ${m.to}`);
  for (const e of r.errors.map((x) => toolWordsOf(x))) console.log(e.code === "verify" ? `VERIFY ${e.message}` : `ERROR [${e.code}]${e.asset ? ` ${e.asset}` : ""}: ${e.message}${e.loc ? ` (${e.loc})` : ""}`);
  console.log(`-> ${outDir} (${LIST_FILE})`);
  if (r.errors.length) process.exitCode = 1;
} catch (e) {
  if (!(e instanceof DgpxError)) throw e;
  console.error(toolWords(e).format());
  process.exit(1);
}
