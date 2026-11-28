// node scripts/verify-sheet.ts <art.dgpx.js> <sheet.dgpxsheet.json>
// Reads an exported sheet back and compares it with the art file built afresh.
import { readFileSync } from "node:fs";
import path from "node:path";
import { DgpxError } from "../src/core/errors.ts";
import { toolWords } from "../src/mcp/hints.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import type { SheetJson } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { loadArt } from "../src/sandbox/loader.ts";

const [art, jsonPath] = process.argv.slice(2);
if (!art || !jsonPath) {
  console.error("usage: node scripts/verify-sheet.ts <art.dgpx.js> <sheet.dgpxsheet.json>");
  process.exit(2);
}

try {
  const json = JSON.parse(readFileSync(jsonPath, "utf8")) as SheetJson;
  const png = readFileSync(path.join(path.dirname(jsonPath), json.image));
  const project = await loadArt(art);
  try {
    const problems = verifySheet(new Renderer(project), path.basename(json.image, ".png"), json, png);
    for (const p of problems) console.log(`FAIL ${p}`);
    console.log(problems.length ? `${problems.length} problem${problems.length > 1 ? "s" : ""}` : `round-trips: ${json.frames.length} frames, ${json.animations.length} animations, ppu ${json.ppu}`);
    process.exitCode = problems.length ? 1 : 0;
  } finally {
    project.dispose();
  }
} catch (e) {
  if (!(e instanceof DgpxError)) throw e;
  console.error(toolWords(e).format());
  process.exit(1);
}
