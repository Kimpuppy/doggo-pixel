// dgpx_patch: exact-text edits applied in order and written only when the file still loads; where the new text landed, what fails
// to build, a look after; CRLF files; refusals that leave the file as it was.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DgpxError } from "../src/core/errors.ts";
import { patchTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";

const ART = `format(1)
pal({ k: "#1a1424", g: "#8ccf63", w: "#f4ecd8" })

sprite("a", { w: 4, h: 4 }, rect(0, 0, 4, 4, "g"))

sprite("b", { w: 2, h: 2 }, px(0, 0, "w"))
`;

function folder(text = ART): { ws: Workspace; file: string } {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-patch-"));
  writeFileSync(path.join(root, "art.dgpx.js"), text);
  return { ws: new Workspace(root), file: path.join(root, "art.dgpx.js") };
}

async function refused(p: Promise<unknown>): Promise<DgpxError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof DgpxError) return e;
    throw e;
  }
  return assert.fail("expected a refusal");
}

test("patch: edits apply in order; the answer says where the new text is now and that every asset builds", async () => {
  const { ws, file } = folder();
  const r = await patchTool(ws, {
    path: "art.dgpx.js",
    edits: [
      { old: 'px(0, 0, "w"))', new: 'px(0, 0, "w"),\n  px(1, 1, "k"))' },
      // an edit above the first moves it down a line
      { old: 'sprite("a", { w: 4, h: 4 }', new: '// the ground\nsprite("a", { w: 4, h: 4 }' },
    ],
  });
  assert.equal(r.images.length, 0);
  assert.equal(r.text, "patched art.dgpx.js: 2 edits, now at lines 7-8, 4-5\nall 2 assets build");
  assert.match(readFileSync(file, "utf8"), /\/\/ the ground\nsprite\("a"[^]*px\(1, 1, "k"\)\)\n$/);
});

test("patch: a file that would not load is not written; an old not found once is refused", async () => {
  const { ws, file } = folder();
  const broken = await refused(patchTool(ws, { path: "art.dgpx.js", edits: [{ old: 'sprite("b"', new: 'sprit("b"' }] }));
  assert.match(broken.message, /'sprit' is not defined/);
  assert.equal(readFileSync(file, "utf8"), ART);
  const missing = await refused(patchTool(ws, { path: "art.dgpx.js", edits: [{ old: 'rect(0, 0, 4, 4, "g")', new: "x" }, { old: 'rect(0, 0, 4, 4, "g")', new: "y" }] }));
  assert.equal(missing.message, "edit 2: old is not in the file (after the edits before it)");
  const twice = await refused(patchTool(ws, { path: "art.dgpx.js", edits: [{ old: "sprite(", new: "sprite (" }] }));
  assert.match(twice.message, /edit 1: old is in the file more than once/);
  assert.match((await refused(patchTool(ws, { path: "art.dgpx.js", edits: [{ old: "", new: "x" }] }))).message, /edit 1: old is empty/);
  assert.match((await refused(patchTool(ws, { path: "../art.dgpx.js", edits: [{ old: "a", new: "b" }] }))).message, /outside the work folder/);
  assert.equal(readFileSync(file, "utf8"), ART);
});

test("patch: an asset that fails to build is listed with its location, and the file is written", async () => {
  const { ws, file } = folder();
  const r = await patchTool(ws, { path: "art.dgpx.js", edits: [{ old: 'px(0, 0, "w")', new: 'px(0, 0, "q")' }] });
  assert.match(r.text, /\n1 of 2 assets build\nerror \[op\] b: px\(\): argument 3 is "q", which is not a palette key \(art\.dgpx\.js:6:\d+\)$/);
  assert.match(readFileSync(file, "utf8"), /"q"/);
});

test("patch: look shows an asset after the edit, as dgpx_look does", async () => {
  const { ws } = folder();
  const r = await patchTool(ws, { path: "art.dgpx.js", edits: [{ old: 'rect(0, 0, 4, 4, "g")', new: 'rect(0, 0, 4, 4, "w")' }], asset: "a" });
  assert.equal(r.images.length, 1);
  assert.match(r.text, /^patched art\.dgpx\.js: 1 edit, now at line 4\nall 2 assets build\na: sprite 4x4/);
});

test("patch: a file with CRLF line ends takes edits written with LF, and keeps CRLF", async () => {
  const crlf = ART.replace(/\n/g, "\r\n");
  const { ws, file } = folder(crlf);
  await patchTool(ws, { path: "art.dgpx.js", edits: [{ old: '"g"))\n\nsprite("b"', new: '"g"))\n// b\nsprite("b"' }] });
  const now = readFileSync(file, "utf8");
  assert.ok(now.includes('"g"))\r\n// b\r\nsprite("b"'));
  assert.ok(!/[^\r]\n/.test(now));
});
