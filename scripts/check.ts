// node scripts/check.ts <art.dgpx.js> [--json]
// dgpx_check's full report on an art file: warnings (exit 1 if any, changed approved frames included), LOOK lines, what ran.
import { checkArtFile } from "../src/app/check.ts";
import { capFinding } from "../src/check/check.ts";
import { workFolderOf } from "../src/app/cli.ts";
import { DgpxError } from "../src/core/errors.ts";
import { reportWords, toolWords } from "../src/mcp/hints.ts";

const args = process.argv.slice(2);
const json = args.includes("--json");
const art = args.find((a) => !a.startsWith("--"));
if (!art) {
  console.error("usage: node scripts/check.ts <art.dgpx.js> [--json]");
  process.exit(2);
}

try {
  const { ws, path: file } = workFolderOf(art);
  // in the tools' words; --json adds each finding's kind and values
  const report = reportWords(await checkArtFile(ws, { path: file }));
  ws.free();
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    for (const w of report.warnings) console.log(`WARN ${w.loc ? w.loc + " " : ""}[${w.rule}]${w.asset ? ` ${w.asset}` : ""}${w.frames ? ` frames ${w.frames.join(",")}` : ""}: ${w.message}`);
    for (const l of report.look.map((x) => capFinding(x))) console.log(`LOOK [${l.rule}] ${l.asset} frames ${l.frames.join(",")}${l.at.length ? ` at ${l.at.map((p) => p.join(",")).join(" ")}${l.more ? ` (+${l.more})` : ""}` : ""}: ${l.message}${l.fix ? ` [fix: ${l.fix}]` : ""}`);
    console.log(report.ok ? "no warnings" : `${report.warnings.length} warning${report.warnings.length > 1 ? "s" : ""}`);
    console.log(`ran: ${report.ran.join(", ")}${report.notRun.length ? `; not run: ${report.notRun.map((n) => `${n.rule} (${n.reason})`).join(", ")}` : ""}`);
  }
  process.exitCode = report.ok ? 0 : 1;
} catch (e) {
  if (!(e instanceof DgpxError)) throw e;
  console.error(toolWords(e).format());
  process.exit(1);
}
