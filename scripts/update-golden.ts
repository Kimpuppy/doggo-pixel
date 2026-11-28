// node scripts/update-golden.ts [examples] [reports] [pixels] [--dump <folder>]
// Retakes the tests' snapshots; look at the output first. No name: examples' output (test/golden.json).
// reports: check and tool texts (test/golden-reports.json; --dump writes each text to the folder).
// pixels: the pixel comparison's images (test/pixels/).
import { writeFileSync } from "node:fs";
import { GOLDEN, hashExamples } from "../test/examples.ts";
import { allPixels, PIXELS } from "../test/pixels.ts";
import { hashTexts, REPORTS, reportTexts } from "../test/reports.ts";

const args = process.argv.slice(2);
const at = args.indexOf("--dump");
const dump = at >= 0 ? args.splice(at, 2)[1] : undefined;
const what = args.length ? args : ["examples"];
const known = ["examples", "reports", "pixels"];
const bad = what.find((w) => !known.includes(w));
if (bad !== undefined || (at >= 0 && !dump)) {
  console.error("usage: node scripts/update-golden.ts [examples] [reports] [pixels] [--dump <folder>]");
  process.exit(2);
}
const write = (file: string, hashes: Record<string, string>) => writeFileSync(file, JSON.stringify(hashes, null, 2) + "\n");

if (what.includes("examples")) {
  const hashes = await hashExamples();
  write(GOLDEN, hashes);
  console.log(`${Object.keys(hashes).length} hashes (assets and exported files) -> ${GOLDEN}`);
}
if (what.includes("reports")) {
  const hashes = hashTexts(await reportTexts(dump));
  write(REPORTS, hashes);
  console.log(`${Object.keys(hashes).length} hashes (notes, check reports, tool answers) -> ${REPORTS}${dump ? `; the texts -> ${dump}` : ""}`);
}
if (what.includes("pixels")) {
  const { images } = await allPixels(true);
  console.log(`${images} images -> ${PIXELS}`);
}
