// A figure's points and a track's avoid: { head: r } (nothing drawn within r px of them at each time); a sheet that keeps tracks
// apart carries it on the cue.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { ascii } from "../src/render/ascii.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { asDrawn, load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44" })
`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const rows = (r: Renderer, name: string) => asDrawn(r.build(name)).map((f) => ascii(f, r.keys).split(/\r?\n/));

// a figure 9x9 whose head is a px at (4, 2) and then (5, 2); a field of g all over a 9x9 fx
const MAN = `anim("man", { w: 9, h: 9, pivot: [0, 0], loop: false, figure: true, points: { head: [[4, 2], [5, 2]] } }, frame({ ms: 100 }, px(4, 2, "k")), frame({ ms: 100 }, px(5, 2, "k")))\n`;
const FIELD = `fx("field", { w: 9, h: 9, pivot: [0, 0], ms: [200] }, rect(0, 0, 9, 9, "g"))\n`;

test("points: one for each frame as drawn, or one for all; an fx's frames that came out the same take the first's", async () => {
  await built(MAN, (r) => assert.deepEqual(r.build("man").points, { head: [[4, 2], [5, 2]] }));
  await built(`fx("f", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40, 40], points: { hand: [[1, 1], [2, 2], [3, 3]] } }, (c) => c.px(c.frame < 2 ? 0 : 1, 0, "k"))\n`, (r) => {
    const b = r.build("f");
    // the first two frames are the same picture and are one frame now
    assert.equal(b.frames.length, 2);
    assert.deepEqual(b.points, { hand: [[1, 1], [3, 3]] });
  });
  await built(`anim("a", { w: 4, h: 4, frames: 3, points: { head: [[2, 1]] } }, (c) => c.px(c.frame, 0, "k"))\n`, (r) => assert.deepEqual(r.build("a").points, { head: [[2, 1], [2, 1], [2, 1]] }));
});

test("points: what they tell when written wrong", async () => {
  const errors = (art: string) => built(art, (r) => checkArt(r).errors.map((e) => e.message));
  assert.match((await errors(`anim("a", { w: 4, h: 4, frames: 3, points: [1, 2] }, (c) => c.px(0, 0, "k"))\n`))[0], /points is an array; it is \{ name: \[\[x, y\], \.\.\.\] \}/);
  assert.match((await errors(`anim("a", { w: 4, h: 4, frames: 3, points: { head: [[1, 1], [2, 2]] } }, (c) => c.px(0, 0, "k"))\n`))[0], /points\.head has 2 points for 3 frames; give one for each frame, or one for all/);
  assert.match((await errors(`anim("a", { w: 4, h: 4, frames: 3, points: { head: [1, 1] } }, (c) => c.px(0, 0, "k"))\n`))[0], /points\.head is an array; it is a list of \[x, y\]/);
});

test("avoid: a track draws nothing within its reach of the figures' points, where they are at each time", async () => {
  const art = MAN + FIELD + `anim("s", { w: 9, h: 9, loop: false, tracks: ["man", { asset: "field", avoid: { head: 1 } }] })\n`;
  await built(art, (r) => {
    const [first, second] = rows(r, "s");
    // a plus round the head, (4, 2) then (5, 2), is left to what is beneath: the head's px, and nothing round it
    assert.deepEqual(first.slice(0, 4), ["ggggggggg", "gggg.gggg", "ggg.k.ggg", "gggg.gggg"]);
    assert.deepEqual(second.slice(0, 4), ["ggggggggg", "ggggg.ggg", "gggg.k.gg", "ggggg.ggg"]);
  });
  // placed: the points go where the figure goes
  const placed = MAN + FIELD + `anim("s", { w: 12, h: 9, pivot: [0, 0], loop: false, tracks: [{ asset: "man", x: 3, y: 0 }, { asset: "field", x: 0, y: 0, avoid: { head: 1 } }] })\n`;
  // the head at (7, 2): (6, 2) and (8, 2) left clear; the field is 9 px wide, so 9 to 11 are clear anyway
  await built(placed, (r) => assert.equal(rows(r, "s")[0][2], "gggggg.k...."));
  // a point it doesn't avoid, or a figure without points: drawn all over
  await built(MAN + FIELD + `anim("s", { w: 9, h: 9, loop: false, tracks: ["man", { asset: "field", avoid: { hand: 1 } }] })\n`, (r) => assert.equal(rows(r, "s")[0][2], "ggggggggg"));
});

test("avoid: what it tells when written wrong; a sheet that keeps tracks apart carries it on the cue", async () => {
  const errors = (art: string) => built(MAN + FIELD + art, (r) => checkArt(r).errors.map((e) => e.message));
  for (const bad of [`{ head: 0 }`, `{}`, `7`, `{ head: "7" }`]) {
    assert.match((await errors(`anim("s", { w: 9, h: 9, loop: false, tracks: ["man", { asset: "field", avoid: ${bad} }] })\n`))[0], /avoid is .*; it is \{ point: px \}, as \{ head: 7 \}/);
  }
  const art = MAN + FIELD + `anim("s", { w: 9, h: 9, loop: false, tracks: ["man", { asset: "field", avoid: { head: 1 } }] })\nsheet("cues", ["s"], { tracksOnly: true })\n`;
  await built(art, (r) => assert.deepEqual(packSheet(r.project.sheets.get("cues")!, r, 32).json.animations.find((a) => a.name === "s")!.cues![1].avoid, { head: 1 }));
});
