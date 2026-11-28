// expect() over an anim drawn with pose(): cross (two layers swap front and back twice a loop), ground, steady; tracks merge anims
// on their own clocks, one following a posed layer; dgpx_describe gives the layer paths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { describeTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { load } from "./helpers.ts";

// a body on two legs (x 1 and x 3), the ground row 3
const FIG = `format(1)
pal({ k: "#1a1424", g: "#4c8a44" })
sprite("fig", \`
  .kkk.
  .kkk.
  .k.k.
  .k.k.\`)
split("fig", { base: "fig" }, { body: { rect: [0, 0, 5, 2] }, left: { rect: [0, 2, 2, 2] }, right: { rect: [2, 2, 3, 2] } })
`;

const anim = (name: string, ...offsets: string[]) => `anim("${name}", { w: 5, h: 4 }, ${offsets.map((o) => `frame(pose("fig", 2, 2, ${o}))`).join(", ")})\n`;

async function check(art: string) {
  const { project } = await load({ "art.dgpx.js": FIG + art });
  const r = new Renderer(project);
  const report = checkArt(r);
  project.dispose();
  return report.warnings.filter((w) => w.rule === "expect").map((w) => [w.asset, w.frames, w.message]);
}

test("expect cross: feet that swap front and back pass; feet that never do are told, with their offsets", async () => {
  assert.deepEqual(
    await check(anim("walk", "{}", "{ left: [3, 0] }", "{}", "{ left: [3, 0] }") + `expect("walk", "cross", "left", "right")\n`),
    [],
  );
  const [[asset, , message]] = await check(anim("shuffle", "{}", "{ left: [1, 0] }") + `expect("shuffle", "cross", "left", "right")\n`);
  assert.equal(asset, "shuffle");
  assert.match(message as string, /^expect\("shuffle", "cross"\): 'left' and 'right' swap front and back 0 times over the loop, not twice: left - right across by frame -2, -1/);
});

test("expect ground and steady: the frames none stands on the ground, and the jumps over n px", async () => {
  const told = await check(
    anim("hop", "{}", "{ left: [0, -1], right: [0, -1] }", "{ body: [0, -2] }") +
      `expect("hop", "ground", ["left", "right"])\nexpect("hop", "steady", "body", 1)\nexpect("hop", "steady", "body", 2)\n`,
  );
  assert.deepEqual(told, [
    ["hop", [1], `expect("hop", "ground"): in frame 1 none of 'left', 'right' stands on the ground row (3)`],
    ["hop", [1, 2], `expect("hop", "steady"): 'body' moves more than 1 px from one frame to the next: 1->2: 2 px, 2->0: 2 px`],
  ]);
});

test("expect: a frame with no pose() of those layers can't be told; expect() of what isn't an anim fails as the file loads", async () => {
  const told = await check(`anim("mixed", { w: 5, h: 4 }, frame(pose("fig", 2, 2)), frame(px(0, 0, "k")))\nexpect("mixed", "steady", "body")\n`);
  assert.deepEqual(told, [["mixed", [1], `expect("mixed", "steady"): frame 1 draws no pose() with 'body': it can't be told there`]]);
  await assert.rejects(load({ "art.dgpx.js": FIG + `expect("fig", "ground", "left")\n` }), (e: unknown) => e instanceof DgpxError && /expect\("fig", "ground"\): it is a sprite, not an anim/.test(e.message));
  await assert.rejects(load({ "art.dgpx.js": FIG + `expect("fig", "fly", "left")\n` }), (e: unknown) => e instanceof DgpxError && /the rule is "cross", "ground", "steady", "together", "shows"; got "fly"/.test(e.message));
});

test("tracks: anims on their own clocks merge into a frame for each stretch none changes; a track follows a posed layer", async () => {
  const { project } = await load({
    "art.dgpx.js":
      FIG +
      `anim("step", { w: 5, h: 4 }, frame({ ms: 100 }, pose("fig", 2, 2)), frame({ ms: 100 }, pose("fig", 2, 2, { left: [0, -1] })))
sprite("dot", { w: 5, h: 4 }, px(1, 3, "g"))
anim("blink", { w: 5, h: 4 }, frame({ ms: 150 }), frame({ ms: 150 }, px(4, 0, "g")))
anim("both", { tracks: ["step", { asset: "dot", follow: "left" }, "blink"] })
expect("both", "steady", "left", 1)
`,
  });
  try {
    const r = new Renderer(project);
    const b = r.build("both");
    // 200 ms and 300 ms meet again at 600: changes at 0 100 150 200 300 400 450 500
    assert.deepEqual(b.durations, [100, 50, 50, 100, 100, 50, 50, 100]);
    const rows = b.frames.map((f) => ascii(f, r.keys).split("\n"));
    // the dot sits on the left foot, and rises with it in the step's second frame (100-200 ms)
    assert.equal(rows[0][3], ".g.k.");
    assert.deepEqual([rows[1][2], rows[1][3]], [".g.k.", "...k."]);
    // the blink's second frame from 150 ms to 300 ms
    assert.deepEqual(rows.map((f) => f[0][4]), [".", ".", "g", "g", ".", ".", "g", "g"]);
    assert.deepEqual(checkArt(r, ["both"]).warnings.filter((w) => w.rule === "expect"), []);
  } finally {
    project.dispose();
  }
});

test("tracks: one size, something that moves, loops that meet within 30 s, and a follow some track before it poses", async () => {
  const fails = async (art: string, message: RegExp) => {
    const { project } = await load({ "art.dgpx.js": FIG + art });
    try {
      assert.throws(() => new Renderer(project).build("t"), (e: unknown) => e instanceof DgpxError && message.test(e.message));
    } finally {
      project.dispose();
    }
  };
  const two = (name: string, a: number, b: number) => `anim("${name}", { w: 5, h: 4 }, frame({ ms: ${a} }), frame({ ms: ${b} }, px(0, 0, "g")))\n`;
  await fails(two("a", 100, 100) + `sprite("big", { w: 6, h: 4 }, px(0, 0, "k"))\nanim("t", { tracks: ["a", "big"] })\n`, /track 'big' is 6x4; the tracks are one size, 5x4/);
  await fails(`anim("t", { tracks: ["fig"] })\n`, /no track is an anim of 2 frames or more/);
  await fails(two("a", 500, 497) + two("b", 500, 499) + `anim("t", { tracks: ["a", "b"] })\n`, /meet again only after \d+ ms, more than 30000/);
  await fails(two("a", 100, 100) + `anim("t", { tracks: ["a", { asset: "fig", follow: "left" }] })\n`, /track 'fig' follows 'left', but no track before it draws a pose\(\) with that layer at 0 ms/);
  await fails(two("a", 100, 100) + `anim("t", { tracks: ["a"], swap: { k: "g" } })\n`, /tracks take w, h, pivot, fps, loop, dir, figure, next, rest and overscan only; got swap/);
});

test("dgpx_describe on an anim drawn with pose(): each layer's offset by frame, the still ones in a line", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-motion-"));
  writeFileSync(path.join(root, "art.dgpx.js"), FIG + anim("walk", "{}", "{ left: [3, 0] }"));
  const text = await describeTool(new Workspace(root), { path: "art.dgpx.js", asset: "walk" });
  assert.equal(text, [`walk: 2 frames; pose("fig") in frames 0-1; each layer's offset by frame (dx,dy; r degrees when turned; - where it isn't posed)`, "  left: 0,0 | 3,0", "  still: body, right"].join("\n"));
});
