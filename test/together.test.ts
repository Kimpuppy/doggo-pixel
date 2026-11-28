// expect("together") (the hit's candidate): when the lead layers move between frames, one follow layer moves too; a leg returning
// while the body holds still counts as moving on its own. A layer drawn from a whole drawing (a pose's picture) is placed by that
// drawing, so a leaning torso drawn as another picture counts as moving.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)
pal({ k: "#1a1424", b: "#705347", G: "#f4c66f" })
`;
// a body on one leg, the leg hanging from the hip (2.5, 3)
const FIG = `sprite("fig", \`
  .kkk.
  .kGk.
  .kkk.
  ..b..
  ..b..
  ..b..\`)
sprite("lean", \`
  kkk..
  kGk..
  .kkk.
  .....
  .....
  .....\`)
split("fig", { base: "fig" }, { body: { rect: [0, 0, 5, 3] }, leg: { rect: [0, 3, 5, 3], attach: "body", joint: [2.5, 3] } })
`;
const poses = (frames: string[]) => frames.map((o) => `frame(pose("fig", 3, 4, ${o}))`).join(", ");

async function check(body: string, assets: string[]) {
  const { project } = await load({ "art.dgpx.js": PAL + FIG + body });
  try {
    const r = new Renderer(project);
    return checkArt(r, assets).warnings.filter((w) => w.rule === "expect");
  } finally {
    project.dispose();
  }
}

test("together: the leg returning while the body holds still is told, frame by frame; with the body moving it isn't", async () => {
  const body = `anim("alone", { w: 7, h: 9, frames: 3, loop: false }, ${poses(["{ leg: [0, 0, 90] }", "{ leg: [0, 0, 45] }", "{}"])})
anim("with", { w: 7, h: 9, frames: 3, loop: false }, ${poses(["{ body: [0, 2], leg: [0, 0, 90] }", "{ body: [0, 1], leg: [0, 0, 45] }", "{}"])})
expect("alone", "together", "leg", "body")
expect("with", "together", "leg", "body")
`;
  const w = await check(body, ["alone", "with"]);
  assert.deepEqual(w.map((x) => [x.asset, x.frames]), [["alone", [0, 1]]]);
  assert.match(w[0].message, /^expect\("alone", "together"\): 'leg' moves while none of 'body' moves: 0->1: 'leg' \d px; 1->2: 'leg' \d px \(a part moving on its own/);
});

test("together: a lead moving less than n px doesn't count; round a loop the last step counts too", async () => {
  const body = `anim("small", { w: 7, h: 9, frames: 2, loop: false }, ${poses(["{ leg: [1, 0] }", "{}"])})
anim("loop", { w: 7, h: 9, frames: 2 }, ${poses(["{ body: [0, 1] }", "{ leg: [1, 0], body: [0, 1] }"])})
expect("small", "together", "leg", "body", 2)
expect("loop", "together", "leg", "body")
`;
  const w = await check(body, ["small", "loop"]);
  // the loop: frame 0 to 1 the leg moves with the body still (both at [0, 1]); 1 to 0 likewise
  assert.deepEqual(w.map((x) => [x.asset, x.frames]), [["loop", [0, 1]]]);
});

test("together: a body drawn from another picture in a pose (leaning) counts as moving; wrong arguments are told", async () => {
  const body = `anim("leans", { w: 7, h: 9, frames: 2, loop: false }, ${poses(["{ leg: [0, 0, 90], body: { picture: \"lean\" } }", "{}"])})
expect("leans", "together", "leg", "body")
expect("leans", "together", "leg")
`;
  const w = await check(body, ["leans"]);
  assert.deepEqual(w.map((x) => x.message), [`expect("leans", "together"): takes the lead layers, the follow layers (each a layer or a list) and the px a lead must move to count (1)`]);
});

test("together: a figure pushed back whole while its leg moves on is seen to move", async () => {
  // frame 1 puts the pose 1 px left: the body moves in the anim's frame, though not in the split's
  const body = `anim("pushed", { w: 7, h: 9, frames: 2, loop: false }, frame(pose("fig", 3, 4, { leg: [0, 0, 90] })), frame(pose("fig", 2, 4, { leg: [0, 0, 45] })))
expect("pushed", "together", "leg", "body")
`;
  assert.deepEqual(await check(body, ["pushed"]), []);
});
