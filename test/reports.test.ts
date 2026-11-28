// What the check and the tools say of the examples must stay as the snapshot says. After a deliberate change, read it with
// node scripts/update-golden.ts reports --dump <folder>, then take a new snapshot with node scripts/update-golden.ts reports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hashTexts, REPORTS, reportTexts } from "./reports.ts";

test("every example's notes, check report and tool answers match their snapshot", async () => {
  const golden = JSON.parse(readFileSync(REPORTS, "utf8")) as Record<string, string>;
  const now = hashTexts(await reportTexts());
  assert.deepEqual(Object.keys(now).sort(), Object.keys(golden).sort(), "the examples' assets changed: take a new snapshot after checking them");
  const moved = Object.keys(now).filter((k) => now[k] !== golden[k]);
  assert.deepEqual(moved, [], `these say something else now: ${moved.slice(0, 20).join(", ")}${moved.length > 20 ? `, and ${moved.length - 20} more` : ""}`);
});
