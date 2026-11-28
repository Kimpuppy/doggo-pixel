// A base: variant that keeps its base's frames (a recolour) is a body too, with its points, hits and marks; one flipped, turned,
// mirrored or outlined, or with frames of its own, gets its own; figure: false makes it none.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", w: "#ffffff" })
anim("man", { w: 8, h: 8, fps: 10, figure: true, points: { nearHand: [[5, 4], [6, 4]] } }, frame(rect(3, 1, 2, 6, "k")), frame(rect(4, 1, 2, 6, "k")))
`;
async function variant(opts: string) {
  const { project } = await load({ "art.dgpx.js": HEAD + `anim("v", { base: "man"${opts} })\n` });
  try {
    const b = new Renderer(project).build("v");
    return { figure: b.figure, points: b.points };
  } finally {
    project.dispose();
  }
}

test("a recolour of a figure is a figure with its points; flipped, outlined, of other frames, or figure: false, it isn't", async () => {
  assert.deepEqual(await variant(`, swap: { k: "w" }`), { figure: true, points: { nearHand: [[5, 4], [6, 4]] } });
  assert.deepEqual(await variant(`, flip: "x"`), { figure: undefined, points: undefined });
  assert.deepEqual(await variant(`, outline: "w"`), { figure: undefined, points: undefined });
  assert.deepEqual(await variant(`, frames: 1`), { figure: undefined, points: undefined });
  assert.deepEqual(await variant(`, swap: { k: "w" }, figure: false`), { figure: undefined, points: { nearHand: [[5, 4], [6, 4]] } });
  // its own points stand
  assert.deepEqual(await variant(`, points: { head: [[4, 1]] }`), { figure: true, points: { head: [[4, 1], [4, 1]] } });
});

test("dgpx_check gives banding on several assets as one entry, as l-corner: also says how many on the others", async () => {
  const { mkdirSync, mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const path = (await import("node:path")).default;
  const { checkTool } = await import("../src/mcp/tools.ts");
  const { Workspace } = await import("../src/mcp/workspace.ts");
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-"));
  mkdirSync(path.join(root, "art"));
  // rows of two colours with their ends lined up, as check.test.ts's "bands"
  const bands = (n: string) => `sprite("${n}", { w: 10, h: 10 }, (c) => { for (let y = 0; y < 10; y++) c.rect(0, y, 10, 1, y % 2 ? "g" : "G") })`;
  writeFileSync(path.join(root, "art/a.dgpx.js"), `format(1)\npal({ G: "#448844", g: "#88cc66" })\n${bands("one")}\n${bands("two")}\n`);
  const r = await checkTool(new Workspace(root), { path: "art/a.dgpx.js" });
  const banding = r.look.filter((l) => l.rule === "banding");
  assert.equal(banding.length, 1);
  assert.equal(banding[0].asset, "one");
  assert.deepEqual(Object.keys(banding[0].also ?? {}), ["two"]);
  // how many pairs on the other, from its own entry: a banding entry lists no places
  const alone = await checkTool(new Workspace(root), { path: "art/a.dgpx.js", assets: ["two"] });
  const pairs = Number(/^(\d+) banding pairs/.exec(alone.look.find((l) => l.rule === "banding")!.message)![1]);
  assert.ok(pairs > 0);
  assert.deepEqual(banding[0].also, { two: pairs });
});

test("a variant with items or after of its own, which may move the body, or a sprite, takes neither figure nor points", async () => {
  const of = async (decl: string, name = "v") => {
    const { project } = await load({ "art.dgpx.js": HEAD + `anim("man1", { w: 8, h: 8, figure: true, points: { nearHand: [[5, 4]] } }, rect(3, 1, 2, 6, "k"))\n` + decl + "\n" });
    try {
      const b = new Renderer(project).build(name);
      return { figure: b.figure, points: b.points };
    } finally {
      project.dispose();
    }
  };
  const none = { figure: undefined, points: undefined };
  assert.deepEqual(await of(`anim("v", { base: "man", after: [mirror([0, 0, 8, 8], "x")] })`), none);
  assert.deepEqual(await of(`anim("v", { base: "man" }, px(0, 0, "w"))`), none);
  assert.deepEqual(await of(`sprite("v", { base: "man1", swap: { k: "w" } })`), none);
  // a recolour of the one-frame figure as an anim is one
  assert.deepEqual(await of(`anim("v", { base: "man1", swap: { k: "w" } })`), { figure: true, points: { nearHand: [[5, 4]] } });
});
