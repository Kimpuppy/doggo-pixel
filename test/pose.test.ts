// pose(): a split()'s layers moved and drawn bottom to top, attached layers moving together, under-paint, beneath, and what the
// check tells a pose reveals, closes in and leaves floating.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", s: "#f4c8a0", r: "#c03030", b: "#3050c0", n: "#e09070" })
`;
// a head on a neck over a body, an arm at its side, outlined in k
const FIGURE = `sprite("fig", \`
  ...kkk...
  ..ksssk..
  ..ksssk..
  ...ksk...
  .kkrrrkk.
  kbkrrrk..
  kbkrrrk..
  .kkrrrk..
  ..kkkkk..\`)
`;
const SPLIT = `split("fig", { base: "fig", under: 2, line: "k" }, { body: [[4, 6]], arm: { seeds: [[1, 6]], attach: "body" }, head: { seeds: [[4, 1]], attach: "body", beneath: "neck" } })
sprite("neck", { w: 9, h: 9 }, grid(3, 3, "knk"))
`;

async function posed(...poses: string[]) {
  const frames = poses.map((p) => `frame(${p})`).join(", ");
  const { project } = await load({ "art.dgpx.js": HEAD + FIGURE + SPLIT + `anim("a", { w: 9, h: 9, frames: ${poses.length} }, ${frames})\n` });
  const r = new Renderer(project);
  const rows = r.build("a").frames.map((f) => ascii(f, r.keys).split("\n"));
  return { project, r, rows };
}

test("pose: at rest the picture; a layer moves what is attached to it; the shared layers don't change", async () => {
  const { project, r, rows } = await posed('pose("fig", 4, 4)', 'pose("fig", 4, 4, { body: [0, 1] })', 'pose("fig", 4, 4)');
  try {
    assert.deepEqual(rows[0].join("\n"), ascii(r.build("fig").frames[0], r.keys));
    // the body down 1: the head and the arm, attached to it, come down with it
    assert.deepEqual(rows[1], [".........", "...kkk...", "..ksssk..", "..ksssk..", "...ksk...", ".kkrrrkk.", "kbkrrrk..", "kbkrrrk..", ".kkrrrk.."]);
    // a pose changes nothing for the next
    assert.deepEqual(rows[2], rows[0]);
  } finally {
    project.dispose();
  }
});

test("pose: under-paint as deep as the pose parts the layers, its edge in the line key; beneath where the layer was", async () => {
  // the head up 1: the body's under-paint shows 1 row deep under it, the neck (beneath) where the head's neck was
  const { project, r, rows } = await posed('pose("fig", 4, 4, { head: [0, -1] })', 'pose("fig", 4, 4, { head: [0, -2] })');
  try {
    assert.deepEqual(rows[0].slice(0, 5), ["..ksssk..", "..ksssk..", "...ksk...", "...knk...", ".kkrrrkk."]);
    // up 2: the body's red 2 rows deep, its edge against the clear outside in the line key, then the neck
    assert.deepEqual(rows[1].slice(0, 5), ["..ksssk..", "...ksk...", "...krk...", "...knk...", ".kkrrrkk."]);
    const report = checkArt(r, ["a"]);
    const revealed = report.look.filter((l) => l.rule === "revealed");
    assert.deepEqual(revealed.map((l) => l.frames), [[0], [1]]);
    assert.match(revealed[0].message, /^frame 0: pose\("fig"\) moves head 0,-1: \d+ px hidden at rest show/);
  } finally {
    project.dispose();
  }
});

test("pose: an attached layer moved off its parent is detached; under-paint bridging the gap keeps it on", async () => {
  // no under-paint: the arm 1 px out leaves a clear column between it and the body
  const BARE = `split("bare", { base: "fig" }, { body: [[4, 6]], arm: { seeds: [[1, 6]], attach: "body" } })\n`;
  const { project } = await load({ "art.dgpx.js": HEAD + FIGURE + BARE + `anim("a", { w: 9, h: 9, frames: 2 }, frame(pose("bare", 4, 4, { arm: [-1, 0] })), frame(pose("fig", 4, 4, { arm: [-1, 0] })))\n` + SPLIT });
  try {
    const r = new Renderer(project);
    assert.equal(ascii(r.build("a").frames[0], r.keys).split("\n")[5], "bk.rrrk..");
    const detached = checkArt(r, ["a"]).look.filter((l) => l.rule === "detached");
    // the second frame's split paints the body 2 px under the arm: its red fills the gap, the arm stays on
    assert.deepEqual(detached.map((l) => [l.frames, l.message]), [[[0], `frame 0: pose("bare") leaves 'arm' (attached to 'body') touching it nowhere visible: it floats`]]);
  } finally {
    project.dispose();
  }
});

test("pose: a clear hole a pose closes in is told; a hole moving with its layer isn't", async () => {
  // a cup and its lid: the lid 1 px right closes the cup
  const CUP = `sprite("cup", \`
  k....
  k.k..
  kkk..\`)
split("cup", { base: "cup" }, { walls: { rect: [0, 1, 5, 2] }, lid: { rect: [0, 0, 5, 1] } })
sprite("ring", \`
  kkk
  k.k
  kkk\`)
split("ring", { base: "ring" }, { all: { rect: [0, 0, 3, 3] } })
`;
  const { project } = await load({ "art.dgpx.js": HEAD + CUP + `anim("a", { w: 5, h: 3, frames: 2 }, frame(pose("cup", 2, 1, { lid: [1, 0] })), frame(pose("ring", 2, 1, { all: [1, 0] })))\n` });
  try {
    const r = new Renderer(project);
    assert.equal(ascii(r.build("a").frames[0], r.keys), [".k...", "k.k..", "kkk.."].join("\n"));
    const revealed = checkArt(r, ["a"]).look.filter((l) => l.rule === "revealed");
    assert.deepEqual(revealed.map((l) => [l.frames, l.at, l.message]), [[[0], [[1, 1]], `frame 0: pose("cup") moves lid 1,0: 1 clear px closed in that the picture hasn't`]]);
  } finally {
    project.dispose();
  }
});

test("pose: a name that is no split, a layer it hasn't and an offset that isn't [dx, dy] are errors at the op", async () => {
  await assert.rejects(load({ "art.dgpx.js": HEAD + FIGURE + SPLIT + 'sprite("x", { w: 9, h: 9 }, pose("fug", 4, 4))\n' }), (e: unknown) => e instanceof DgpxError && /pose\(\) of 'fug', which is not a split\(\)/.test(e.message) && e.hint === "did you mean 'fig'?");
  const fails = async (op: string, message: RegExp) => {
    const { project } = await load({ "art.dgpx.js": HEAD + FIGURE + SPLIT + `sprite("x", { w: 9, h: 9 }, ${op})\n` });
    try {
      assert.throws(() => new Renderer(project).build("x"), (e: unknown) => e instanceof DgpxError && e.code === "op" && message.test(e.message));
    } finally {
      project.dispose();
    }
  };
  await fails('pose("fig", 4, 4, { leg: [0, 1] })', /'leg' is not a layer of split 'fig'/);
  await fails('pose("fig", 4, 4, { arm: ["a", 1] })', /'arm' moves by \["a",1\]; it is \[dx, dy\] px/);
  await fails('pose("fig", 4, 4, [0, 1])', /offsets \(argument 4\) is an array; it is \{ layer: \[dx, dy\] or \[dx, dy, degrees\] \}/);
  await assert.rejects(
    load({ "art.dgpx.js": HEAD + FIGURE + 'split("fig", { base: "fig" }, { body: { seeds: [[4, 6]], attach: "head" }, head: { seeds: [[4, 1]], attach: "body" } })\n' }),
    (e: unknown) => e instanceof DgpxError && e.code === "cycle" && /body -> head -> body: layers attach in a loop/.test(e.message),
  );
});

test('pose: a gap: "line" layer\'s place shows no under-paint when it moves off, closed by the line key beside the fill', async () => {
  const GAP = SPLIT.replace('beneath: "neck" }', 'beneath: "neck", gap: "line" }');
  const { project } = await load({ "art.dgpx.js": HEAD + FIGURE + GAP + `anim("a", { w: 9, h: 9, frames: 2 }, frame(pose("fig", 4, 4, { head: [0, -1] })), frame(pose("fig", 4, 4, { head: [0, -2] })))\n` });
  try {
    const r = new Renderer(project);
    const rows = r.build("a").frames.map((f) => ascii(f, r.keys).split("\n").slice(0, 5));
    // up 1: the neck (beneath) fills the gap, as without the option
    assert.deepEqual(rows[0], ["..ksssk..", "..ksssk..", "...ksk...", "...knk...", ".kkrrrkk."]);
    // up 2: no body under-paint ("...krk..." without it); the line where the gap has fill beside it, the
    // neck against the gap outlined: a thick band, the price of a gap twice as deep
    assert.deepEqual(rows[1], ["..ksssk..", "...ksk...", "....k....", "...kkk...", ".kkrrrkk."]);
    const revealed = checkArt(r, ["a"]).look.filter((l) => l.rule === "revealed" && l.frames[0] === 1);
    assert.ok(revealed[0].at.some(([x, y]) => x === 4 && y === 2), "the closed cell is revealed");
  } finally {
    project.dispose();
  }
  await assert.rejects(
    load({ "art.dgpx.js": HEAD + FIGURE + SPLIT.replace('beneath: "neck" }', 'beneath: "neck", gap: "under" }') }),
    (e: unknown) => e instanceof DgpxError && /split 'fig': gap of layer 'head' is "under"; it is "line"/.test(e.message),
  );
});
