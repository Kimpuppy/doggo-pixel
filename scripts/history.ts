// node scripts/history.ts <art.dgpx.js>
// An art file's approved assets and how each was made when approved (from <name>.approved.json): generator, import fixes,
// hand edits, art-file overdraws. For judging a generator by what it drew.
import path from "node:path";
import { approvedOn, readApprovals } from "../src/check/approved.ts";
import { DgpxError } from "../src/core/errors.ts";
import { percentText } from "../src/imaging/history.ts";

const art = process.argv[2];
if (!art) {
  console.error("usage: node scripts/history.ts <art.dgpx.js>");
  process.exit(2);
}

try {
  const approvals = readApprovals(path.resolve(art));
  const assets = Object.entries(approvals?.assets ?? {});
  if (!assets.length) {
    console.log("nothing approved (dgpx_approve)");
    process.exit(0);
  }
  const rows = [["asset", "state", "approved", "made by", "engine fixes", "base kept", "hand edits", "ops over"]];
  for (const [name, a] of assets) {
    const m = a.made;
    rows.push([
      name,
      a.state,
      approvedOn(a.at),
      m ? (m.provider ?? "an image") : "the art file",
      m ? m.engine.join(", ") || "none" : "-",
      m?.base ? percentText(m.base.kept, m.base.drawn) : "-",
      m ? (m.resized ? "resized" : `${m.edited} px (${percentText(m.edited, m.cells)})`) : "-",
      m ? String(m.over) : "-",
    ]);
  }
  const widths = rows[0].map((_, c) => Math.max(...rows.map((r) => r[c].length)));
  for (const r of rows) console.log(r.map((v, c) => v.padEnd(widths[c])).join("  ").trimEnd());

  const made = assets.map(([, a]) => a.made).filter((m) => m !== undefined);
  const edited = made.filter((m) => m.edited || m.resized);
  const px = made.reduce((s, m) => s + m.edited, 0);
  const cells = made.reduce((s, m) => s + m.cells, 0);
  console.log(
    `\napproved assets that start from an imported part: ${made.length} of ${assets.length}; of those, edited by hand after import: ${edited.length} (${px} px, ${percentText(px, cells)} of their cells); drawn over in the art file: ${made.filter((m) => m.over).length}`,
  );
} catch (e) {
  if (!(e instanceof DgpxError)) throw e;
  console.error(e.format());
  process.exit(1);
}
