// dgpx_list names the art files beside a file that include it (a kit); dgpx_check drops notRun's reasons before any LOOK entry
// past its budget; the test pool's worker count follows free memory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CHECK_BUDGET, checkTool, listTool, tokens } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { workersFor } from "./pool.ts";

function folder(files: Record<string, string>): Workspace {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-"));
  mkdirSync(path.join(root, "art"));
  cpSync("examples/palette.hex", path.join(root, "art/palette.hex"));
  for (const [p, text] of Object.entries(files)) writeFileSync(path.join(root, p), text);
  return new Workspace(root);
}
const HEAD = `format(1)\nuse("palette.hex")\n`;
const KIT = `format(1)\nconst shared = 1\n`;

test("dgpx_list says which art files beside a file include it; not one that names it in a comment", async () => {
  const ws = folder({
    "art/kit.dgpx.js": KIT,
    "art/a.dgpx.js": `${HEAD}include("kit.dgpx.js")\nsprite("a", { w: 1, h: 1 }, px(0, 0, "b"))\n`,
    "art/b.dgpx.js": `${HEAD}// include("kit.dgpx.js") is what a kit would want\nsprite("b", { w: 1, h: 1 }, px(0, 0, "b"))\n`,
  });
  const head = (await listTool(ws, { path: "art/kit.dgpx.js" })).split("\n")[0];
  assert.match(head, /; included by 1 art file beside it: a$/);
  assert.doesNotMatch((await listTool(ws, { path: "art/a.dgpx.js" })).split("\n")[0], /included by/);
  // seven of them: five named, and how many more
  const many = folder({ "art/kit.dgpx.js": KIT, ...Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`art/f${i}.dgpx.js`, `${HEAD}include("kit.dgpx.js")\n`])) });
  assert.match((await listTool(many, { path: "art/kit.dgpx.js" })).split("\n")[0], /; included by 7 art files beside it: f0, f1, f2, f3, f4 and 2 more$/);
});

test("dgpx_check past its budget leaves out notRun's reasons first, the rules still named, and LOOK entries only if it must", async () => {
  // a pivot over clear pixels says where on each asset: entries that stay apart. Some count of them fits once the reasons are gone
  const off = (n: number) => `sprite("s${n}", { w: 8, h: 8, pivot: [1, 1] }, rect(4, 4, 2, 2, "b"))`;
  const at = async (n: number) => checkTool(folder({ "art/a.dgpx.js": HEAD + Array.from({ length: n }, (_, i) => off(i)).join("\n") }), { path: "art/a.dgpx.js" });
  let n = 1;
  let r = await at(n);
  while (!r.more) r = await at(++n);
  assert.deepEqual(r.more, { warnings: 0, look: 0, reasons: true }, `${n} assets`);
  assert.ok(r.notRun.length > 0 && r.notRun.every((e) => e.reason === undefined));
  assert.equal(r.look.length, n);
  assert.ok(tokens(JSON.stringify(r)) <= CHECK_BUDGET);
  // one fewer keeps them
  assert.ok((await at(n - 1)).notRun.every((e) => typeof e.reason === "string"));
  // far past it, LOOK entries go too, counted
  const far = await at(40);
  assert.equal(far.more?.reasons, true);
  assert.equal(far.look.length + far.more!.look, 40);
});

test("the test pool takes a worker for each 768 MB free, one at least, a core each but one, 8 at most", () => {
  const MB = 2 ** 20;
  // at 1.4 GB free a run stopped on VirtualAlloc and heap errors: one worker
  assert.equal(workersFor(40, 1.4 * 1024 * MB, 16), 1);
  assert.equal(workersFor(40, 0, 16), 1);
  assert.equal(workersFor(40, 3 * 768 * MB, 16), 3);
  assert.equal(workersFor(40, 64 * 1024 * MB, 16), 8);
  assert.equal(workersFor(3, 64 * 1024 * MB, 16), 3);
  assert.equal(workersFor(40, 64 * 1024 * MB, 4), 3);
});

test("dgpx_list reads includes as the engine runs them: anywhere on a line, a space before the bracket, not in comments or strings", async () => {
  const kitHead = async (a: string) => (await listTool(folder({ "art/kit.dgpx.js": KIT, "art/other.dgpx.js": KIT, "art/a.dgpx.js": `${HEAD}${a}\n` }), { path: "art/kit.dgpx.js" })).split("\n")[0];
  for (const line of [`include("other.dgpx.js"); include("kit.dgpx.js")`, `include("kit.dgpx.js"); include("other.dgpx.js")`, `/* a kit */ include("kit.dgpx.js")`, `include ("kit.dgpx.js")`, `include("../art/kit.dgpx.js")`]) {
    assert.match(await kitHead(line), /included by 1 art file beside it: a$/, line);
  }
  for (const line of [`/*\ninclude("kit.dgpx.js")\n*/`, `const s = 'include("kit.dgpx.js")'`, `myinclude("kit.dgpx.js")`]) {
    assert.doesNotMatch(await kitHead(line), /included by/, line);
  }
  // a folder named like an art file is passed over
  const ws = folder({ "art/kit.dgpx.js": KIT, "art/a.dgpx.js": `${HEAD}include("kit.dgpx.js")\n` });
  mkdirSync(path.join(ws.resolve("art"), "old.dgpx.js"));
  assert.match((await listTool(ws, { path: "art/kit.dgpx.js" })).split("\n")[0], /included by 1 art file beside it: a$/);
});
