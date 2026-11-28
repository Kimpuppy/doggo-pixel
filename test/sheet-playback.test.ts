// tracksOnly sheets that didn't play back as their merged frames. The read-back check drew a clipped cue whole; a pinned track
// went on as one cue while its figure was gone; an as track with below had its picture baked uncut and no word of the cut on its
// cue. And fx-left counted a px twice when a lift and a veil, or a lift and the track's own picture, both changed it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", a: "#333333", b: "#666666", c: "#999999", d: "#cccccc", t: "#111111", g: "#4c8a44", r: "#c2261f" })
ramps("abcd")
`;
// a wall 4x1 that changes key halfway, and a dot
const WALL = `anim("w2", { w: 4, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 40 }, rect(0, 0, 4, 1, "a")), frame({ ms: 40 }, rect(0, 0, 4, 1, "b")))
sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))
`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}

/** The tracksOnly sheet of anim t: its cues, and what reading it back finds wrong (nothing when it plays back as the merged frames). */
const exported = (art: string) =>
  built(art + `sheet("s", ["t"], { tracksOnly: true })\n`, (r) => {
    const { image, json } = packSheet(r.project.sheets.get("s")!, r, 32);
    return { cues: json.animations.find((a) => a.name === "t")!.cues!, problems: verifySheet(r, "s", json, encodePng(image, r.colors())) };
  });

test("a clipped track plays back from its cue as the merged frames: the read-back check keeps to the clip as a game does", async () => {
  // the dot at 0,0 is outside the clip [2, 0, 2, 1]: the merged frames have none of it
  const { cues, problems } = await exported(WALL + `anim("t", { tracks: ["w2", { asset: "dot", x: 0, y: 0, clip: [2, 0, 2, 1] }] })\n`);
  assert.deepEqual(problems, []);
  assert.deepEqual(cues[1].clip, [2, 0, 2, 1]);
  // the same with the anim's pivot elsewhere: the clip goes from the pivot
  const moved = await exported(WALL + `anim("t", { pivot: [1, 0], tracks: ["w2", { asset: "dot", x: 3, y: 0, clip: [2, 0, 2, 1] }] })\n`);
  assert.deepEqual(moved.problems, []);
  assert.deepEqual(moved.cues[1].clip, [1, 0, 2, 1]);
});

test("a pinned track whose figure is gone for a while comes back as a cue of its own, on its clock run on", async () => {
  const MAN = `anim("man", { w: 4, h: 1, pivot: [0, 0], loop: false, figure: true, points: { hand: [[2, 0], [3, 0]] } }, frame({ ms: 40 }, px(0, 0, "g")), frame({ ms: 40 }, px(1, 0, "g")))
anim("blink", { w: 1, h: 1, pivot: [0, 0] }, frame({ ms: 40 }, px(0, 0, "k")), frame({ ms: 40 }, px(0, 0, "r")), frame({ ms: 40 }, px(0, 0, "t")), frame({ ms: 40 }, px(0, 0, "d")))
`;
  const { cues, problems } = await exported(MAN + `anim("t", { tracks: [{ asset: "man", at: 0, until: 40 }, { asset: "man", at: 80, until: 120 }, { asset: "blink", at: 0, until: 160, pin: "hand" }] })\n`);
  assert.deepEqual(problems, []);
  assert.deepEqual(cues.map((c) => [c.asset, c.at, c.until, c.from]), [["man", 0, 40, 0], ["man", 80, 120, 0], ["blink", 0, 40, 0], ["blink", 80, 120, 80]]);
});

test("an as track with below says on its cue from which row down it shows, a row that moves as well", async () => {
  const still = await exported(WALL + `sprite("bar", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "t"))
anim("w3", { w: 3, h: 2, pivot: [0, 0], loop: false }, frame({ ms: 40 }, rect(0, 0, 3, 2, "a")), frame({ ms: 40 }, rect(0, 0, 3, 2, "b")))
sprite("tall", { w: 1, h: 2, pivot: [0, 0] }, rect(0, 0, 1, 2, "t"))
anim("t", { tracks: ["w3", { asset: "tall", x: 1, y: 0, as: "k", below: 1 }] })\n`);
  assert.deepEqual(still.problems, []);
  assert.deepEqual(still.cues[1].below, [[0, 1]]);
  // rising: 8, 7, 6, 5 on the canvas as it goes; from the anim's pivot at its feet (row 8)
  const rising = await exported(`anim("bg", { w: 9, h: 9, pivot: [4, 8], loop: false }, frame({ ms: 100 }, rect(0, 0, 9, 9, "a")), frame({ ms: 100 }, rect(0, 0, 9, 9, "b")))
fx("field", { w: 9, h: 9, pivot: [4, 8], ms: [40, 40, 40, 40, 40] }, (c) => c.rect(0, 0, 9, 9, c.t < 100 ? "g" : "k"))
anim("t", { tracks: ["bg", { asset: "field", as: "r", below: (t, T) => 8 - Math.floor(t / 50) }] })\n`);
  assert.deepEqual(rising.problems, []);
  assert.deepEqual(rising.cues[1].below, [[0, 0], [80, -1], [100, -2], [160, -3]]);
  // a track without below says nothing of it
  assert.equal(rising.cues[0].below, undefined);
});

test("fx-left counts each px of the last frame once", async () => {
  const art = `sprite("wall", { w: 8, h: 1, pivot: [0, 0] }, rect(0, 0, 8, 1, "a"))
fx("pair", { w: 2, h: 1, pivot: [0, 0], ms: [40, 40] }, (c) => c.rect(0, 0, 2, 1, "t"))
anim("both", { w: 8, h: 1, pivot: [0, 0], loop: false, tracks: [{ asset: "wall", until: 80 }, { asset: "pair", x: 0, y: 0, lift: { r: 6, steps: 3, ms: 1000 }, veil: { mix: "#ffffff", steps: { t: 0.5 } } }] })
anim("lift", { w: 8, h: 1, pivot: [0, 0], loop: false, tracks: [{ asset: "wall", until: 80 }, { asset: "pair", x: 0, y: 0, lift: { r: 6, steps: 3, ms: 1000 } }] })
anim("off", { w: 8, h: 1, pivot: [0, 0], loop: false, tracks: [{ asset: "wall", until: 80 }, { asset: "pair", x: 7, y: 0 }] })\n`;
  await built(art, (r) => {
    const wall = r.build("wall").frames[0].data;
    for (const name of ["both", "lift", "off"]) {
      const b = r.build(name);
      const last = b.frames[b.frames.length - 1].data;
      const differ = last.reduce((n, v, i) => n + (v !== wall[i] ? 1 : 0), 0);
      assert.deepEqual(b.ending?.left?.map((l) => l.px), [differ], name);
    }
  });
});

test("fx-left reads a track where it was drawn and as it was cut: following a layer, and below a row", async () => {
  // the layer moves up a row, and the spark with it: at y 3 it is drawn on the bottom row, at y 0 above the canvas
  const follow = `sprite("fig", \`
  .k.
  kgk
  .k.\`)
split("fig", { base: "fig" }, { all: { rect: [0, 0, 3, 3] } })
anim("body", { w: 3, h: 3, loop: false }, frame({ ms: 40 }, pose("fig", 1, 1, { all: [0, -1] })), frame({ ms: 40 }, pose("fig", 1, 1, { all: [0, -1] })))
fx("spark", { w: 1, h: 1, pivot: [0, 0], ms: [40, 40] }, (c) => c.px(0, 0, "r"))
anim("on", { loop: false, tracks: ["body", { asset: "spark", follow: "all", x: 0, y: 3 }] })
anim("off", { loop: false, tracks: ["body", { asset: "spark", follow: "all", x: 0, y: 0 }] })
sprite("wall", { w: 4, h: 4, pivot: [0, 0] }, rect(0, 0, 4, 4, "a"))
fx("field", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40] }, (c) => c.rect(0, 0, 4, 2, "g"))
anim("below", { w: 4, h: 4, pivot: [0, 0], loop: false, tracks: [{ asset: "wall", until: 80 }, { asset: "field", x: 0, y: 0, as: "r", below: 3 }] })\n`;
  await built(follow, (r) => {
    assert.deepEqual(r.build("on").ending?.left?.map((l) => l.px), [1]);
    // nothing of it is on the canvas, nor of the field above row 3
    assert.deepEqual(r.build("off").ending?.left ?? [], []);
    assert.deepEqual(r.build("below").ending?.left ?? [], []);
  });
});
