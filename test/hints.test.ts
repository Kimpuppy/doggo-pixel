// Tool names live in src/mcp/: texts from the core and src/app name no dgpx_* tool, an error with such a name carries a tip, and
// src/mcp/hints.ts has the words for every tip. What the tools then answer is held by test/pinned-answers.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkArtFile } from "../src/app/check.ts";
import { Workspace } from "../src/app/workspace.ts";
import { DgpxError } from "../src/core/errors.ts";
import { factsWords, inToolWords, reasonWords, reportWords, TIP_KEYS, toolWords, toolWordsOf } from "../src/mcp/hints.ts";

/** Every source file under src/, by its path from the project folder (forward slashes). */
function sources(dir = "src"): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    return e.isDirectory() ? sources(p) : /\.(ts|js)$/.test(e.name) ? [p] : [];
  });
}

/** A source line without its comment: a line of a block comment is all comment, and a // after code starts one. */
const code = (line: string) => (/^\s*(\/\*|\*|\/\/)/.test(line) ? "" : line.replace(/(^|\s)\/\/ .*$/, ""));

test("outside src/mcp/ no text names a dgpx_* tool, but the line a new art file starts with", () => {
  const named = sources()
    .filter((f) => !f.startsWith("src/mcp/"))
    .flatMap((f) => readFileSync(f, "utf8").split(/\r?\n/).flatMap((line, i) => (code(line).includes("dgpx_") ? [`${f}:${i + 1}`] : [])));
  assert.deepEqual(named, ["src/app/new.ts:63"]);
});

test("every tip an error is given outside src/mcp/ has its words in src/mcp/hints.ts, and every one there is given", () => {
  const given = new Set<string>();
  for (const f of sources().filter((f) => !f.startsWith("src/mcp/"))) {
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(/\btip: "([a-z-]+)"/g)) given.add(m[1]);
    // an op's failure takes its tip as the third argument (render/ops.ts)
    for (const m of text.matchAll(/\bfail\([^\n]*, undefined, "([a-z-]+)"\)/g)) given.add(m[1]);
  }
  assert.deepEqual([...given].sort(), [...TIP_KEYS].sort());
});

test("an error with a tip: the core's has no tool's name, the tools' words put it back, and one without a tip stays as it is", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-hints-"));
  const ws = new Workspace(root);
  const missing = await ws.load("none.dgpx.js").then(
    () => assert.fail("no error"),
    (e: unknown) => e as DgpxError,
  );
  assert.deepEqual(missing.toJSON(), { code: "read", message: "'none.dgpx.js' does not exist", loc: undefined, asset: undefined, hint: undefined, tip: "new-art" });
  assert.equal(missing.format(), "[read] 'none.dgpx.js' does not exist.");
  const worded = toolWords(missing);
  assert.deepEqual(Object.keys(worded.toJSON()), ["code", "message", "loc", "asset", "hint"]);
  assert.equal(worded.format(), "[read] 'none.dgpx.js' does not exist. dgpx_new makes an art file");
  await assert.rejects(inToolWords(ws.load("none.dgpx.js")), (e: unknown) => e instanceof DgpxError && e.hint === "dgpx_new makes an art file" && e.tip === undefined);

  const plain = new DgpxError("option", "edits is empty", { hint: "give one" });
  assert.equal(toolWords(plain), plain);
  assert.ok(!("tip" in plain.toJSON()));
  const info = { code: "option", message: "x", loc: "a:1:1" };
  assert.equal(toolWordsOf(info), info);

  // a message with the tool's name in it: made from the core's, each field in its place
  assert.deepEqual(
    Object.entries(toolWordsOf({ code: "size", message: "'a; an import reads b.png' is 5000x1; an import reads 4096 px at most on each side", loc: undefined, hint: undefined, tip: "import-size" })),
    [["code", "size"], ["message", "'a; an import reads b.png' is 5000x1; dgpx_import reads 4096 px at most on each side"], ["loc", undefined], ["hint", undefined]],
  );
  assert.equal(toolWordsOf({ message: "160x96 is more than a look shows (1024 px)", hint: "give a region [x, y, w, h]", tip: "look-size" }).hint, "give a region [x, y, w, h]");
  assert.equal(toolWordsOf({ message: "trim(): trim() takes the knobs to trim: [x, y], ... (the check's knob entry lists them)", tip: "trim-knobs" }).message, "trim(): trim() takes the knobs to trim: [x, y], ... (dgpx_check's knob entry lists them)");
  // a tip with no words here adds nothing and goes
  assert.deepEqual(toolWordsOf({ message: "m", tip: "unknown" }), { message: "m" });

  // the check's reason and a PNG's facts
  assert.deepEqual(reasonWords({ rule: "approved", reason: "nothing approved" }), { rule: "approved", reason: "nothing approved (dgpx_approve)" });
  assert.deepEqual(reasonWords({ rule: "seam", reason: "no asset repeats (tile)" }), { rule: "seam", reason: "no asset repeats (tile)" });
  assert.deepEqual(reasonWords({ rule: "approved" }), { rule: "approved" });
  assert.equal(factsWords("12x8 image, 4 colors; no steady block size (across): give the import cells"), "12x8 image, 4 colors; no steady block size (across): give dgpx_import cells");
  assert.equal(factsWords("12x8 image, 4 colors; blocks 3.00 px, about 4x3 cells"), "12x8 image, 4 colors; blocks 3.00 px, about 4x3 cells");

  // the task's report says "nothing approved"; in the tools' words it names the tool, the rest as it is
  writeFileSync(path.join(root, "a.dgpx.js"), `format(1)\npal({ k: "#1a1424" })\nsprite("dot", { w: 2, h: 2, edge: "k", after: [trim()] }, px(0, 0, "k"))\n`);
  const report = await checkArtFile(ws, { path: "a.dgpx.js" }, Infinity);
  ws.free();
  assert.deepEqual(report.notRun.at(-1), { rule: "approved", reason: "nothing approved" });
  assert.deepEqual([report.errors[0].message, report.errors[0].tip], ["trim(): trim() takes the knobs to trim: [x, y], ... (the check's knob entry lists them)", "trim-knobs"]);
  const inWords = reportWords(report);
  assert.deepEqual(inWords.notRun.at(-1), { rule: "approved", reason: "nothing approved (dgpx_approve)" });
  assert.deepEqual([inWords.errors[0].message, "tip" in inWords.errors[0]], ["trim(): trim() takes the knobs to trim: [x, y], ... (dgpx_check's knob entry lists them)", false]);
  assert.deepEqual([Object.keys(inWords), inWords.ran, inWords.notRun.slice(0, -1)], [Object.keys(report), report.ran, report.notRun.slice(0, -1)]);
});
