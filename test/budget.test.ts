// Budgets on a copy of the examples: each tool's output within its token budget; dgpx_look and dgpx_export within their time
// (median of 10, first run left out).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CHECK_BUDGET, exportTool, LOOK_TEXT_BUDGET, lookTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { TARGETS } from "../src/output/export.ts";
import type { Budget } from "./budget-worker.ts";
import { inWorkers } from "./pool.ts";

const root = mkdtempSync(path.join(tmpdir(), "dgpx-budget-"));
cpSync("examples", path.join(root, "examples"), { recursive: true });
const ws = new Workspace(root);

const FILES = readdirSync("examples").filter((f) => f.endsWith(".dgpx.js")).map((f) => `examples/${f}`);

test("token budget: dgpx_look text within 300 tokens and dgpx_check within 1000 on every example", async () => {
  const measured = await inWorkers<{ root: string; file: string }, Budget>(new URL("./budget-worker.ts", import.meta.url), FILES.map((file) => ({ root, file })));
  measured.forEach(({ looks, check, lean, slow, more, list }, i) => {
    const file = FILES[i];
    for (const [asset, n] of looks) assert.ok(n <= LOOK_TEXT_BUDGET, `${file} ${asset}: ${n} tokens`);
    assert.ok(check <= CHECK_BUDGET, `${file}: ${check} tokens`);
    // the report's own more, not a look entry's: that only says its list of places is capped
    assert.equal(more, undefined, `${file}: the check was cut`);
    // a slow asset's entry, timed by nothing: with notRun's reasons gone, as they go first, it leaves every LOOK entry
    assert.ok(lean + slow <= CHECK_BUDGET, `${file}: a slow-build entry would cut its LOOK entries (${lean} + ${slow} tokens)`);
    assert.ok(list <= 1000, file);
  });
});

async function median(run: () => Promise<unknown>): Promise<number> {
  const ms: number[] = [];
  for (let i = 0; i < 11; i++) {
    const t0 = performance.now();
    await run();
    ms.push(performance.now() - t0);
  }
  const rest = ms.slice(1).sort((a, b) => a - b);
  return (rest[4] + rest[5]) / 2;
}

test("time budget: dgpx_look 300 ms and dgpx_export (every target) 1 s, on the 32x32 walk and the 320x180 backdrop", async () => {
  // every target there is, not a list kept here: a new target is timed as soon as it exists
  const all = TARGETS;
  for (const [file, asset] of [["examples/knight_walk.dgpx.js", "knight_walk"], ["examples/backdrop.dgpx.js", "backdrop"]]) {
    // from a fresh load each time, as a first look at a file: the workspace would keep the art and its built frames
    const look = await median(() => (ws.free(), lookTool(ws, { path: file, assets: asset, frames: "all" })));
    const out = await median(() => (ws.free(), exportTool(ws, { path: file, targets: [...all], outDir: "out" })));
    assert.ok(look <= 300, `${asset} look ${look.toFixed(0)} ms`);
    assert.ok(out <= 1000, `${asset} export ${out.toFixed(0)} ms`);
  }
});
