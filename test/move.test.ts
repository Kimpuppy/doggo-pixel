// move: [dx, dy] px (x right, y up) a one-shot moves the character when its steps are drawn in its frames. The engine only carries
// it: to the sheet, to dgpx_look's text and through a variant that keeps its frames.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DgpxError } from "../src/core/errors.ts";
import { exportTool, lookTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424" })
`;
const STEP = (more: string) => `anim("lunge", { w: 4, h: 2, loop: false${more} }, frame({ ms: 80 }, px(0, 0, "k")), frame({ ms: 60 }, px(2, 0, "k")))\n`;

async function built<T>(art: string, name: string, read: (b: ReturnType<Renderer["build"]>) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project).build(name));
  } finally {
    project.dispose();
  }
}
const fails = (art: string, name: string, message: RegExp) =>
  assert.rejects(built(art, name, () => 0), (e: unknown) => e instanceof DgpxError && message.test(e.message));

test("move: carried on the built anim, kept by a variant that keeps its frames, absent when unset", async () => {
  assert.deepEqual(await built(STEP(", move: [10, 0]"), "lunge", (b) => b.move), [10, 0]);
  assert.equal(await built(STEP(""), "lunge", (b) => b.move), undefined);
  assert.deepEqual(await built(STEP(", move: [-8, 0]") + `anim("lunge2", { base: "lunge" })\n`, "lunge2", (b) => b.move), [-8, 0]);
});

test("move: whole pixels, two numbers, on a one-shot only, and not on an fx", async () => {
  await fails(STEP(", move: [1.5, 0]"), "lunge", /move is \[1\.5, ?0\]; it is \[dx, dy\], whole pixels/);
  await fails(STEP(", move: 10"), "lunge", /move is 10; it is \[dx, dy\]/);
  await fails(`anim("walk", { w: 4, h: 2, move: [4, 0] }, frame({ ms: 80 }, px(0, 0, "k")), frame({ ms: 60 }, px(2, 0, "k")))\n`, "walk", /a loop has no end to leave the character at/);
  await assert.rejects(load({ "art.dgpx.js": HEAD + `fx("puff", { w: 2, h: 2, pivot: [0, 0], ms: [40], move: [1, 0] }, (c) => c.px(0, 0, "k"))\n` }), /move/);
});

test("move: in the sheet's animations, in dgpx_look's text, and checked by the sheet's round trip", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-move-"));
  writeFileSync(path.join(root, "art.dgpx.js"), HEAD + STEP(", move: [10, 0]") + `anim("idle", { w: 4, h: 2 }, frame({ ms: 100 }, px(1, 1, "k")))\nsheet("s", ["lunge", "idle"])\n`);
  const ws = new Workspace(root);
  const { text } = await lookTool(ws, { path: "art.dgpx.js", assets: "lunge" });
  assert.match(text, /\nmove: 10, 0 px/);
  const out = await exportTool(ws, { path: "art.dgpx.js", targets: ["sheet"], outDir: "out" });
  assert.deepEqual(out.errors ?? [], []);
  const json = JSON.parse(readFileSync(path.join(root, "out/s.dgpxsheet.json"), "utf8"));
  assert.deepEqual(json.animations.map((a: { name: string; move?: number[] }) => [a.name, a.move]), [["lunge", [10, 0]], ["idle", undefined]]);
});
