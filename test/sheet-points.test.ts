// A sheet carries a figure's points on each frame, in px from the pivot (x right, y up); a track that avoids them goes in a
// tracksOnly sheet with avoid on its cue and, played from the sheet alone, keeps off them as the merged frames do.
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifySheet } from "../src/output/roundtrip.ts";
import { encodePng } from "../src/output/png.ts";
import { packSheet, type SheetJson } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}

/** The sheet packed, and what reading it back finds wrong (nothing when it round-trips). */
const exported = (r: Renderer, name: string, edit = (j: SheetJson) => j) => {
  const { image, json } = packSheet(r.project.sheets.get(name)!, r, 32);
  return { json, problems: verifySheet(r, name, edit(structuredClone(json)), encodePng(image, r.colors())) };
};

// a figure 9x9, its pivot at its feet (4, 8), whose head is a px at (4, 2) and then (5, 2); a field of g all over a 9x9 fx
const MAN = `anim("man", { w: 9, h: 9, pivot: [4, 8], loop: false, figure: true, points: { head: [[4, 2], [5, 2]], hand: [[6, 5]] } }, frame({ ms: 100 }, px(4, 2, "k")), frame({ ms: 100 }, px(5, 2, "k")))\n`;
const FIELD = `fx("field", { w: 9, h: 9, pivot: [4, 8], ms: [200] }, rect(0, 0, 9, 9, "g"))\n`;

test("a sheet's frames carry a figure's points, from the pivot with y up; anyone else's points stay out", async () => {
  const art = MAN + `anim("pot", { w: 5, h: 5, pivot: [2, 4], points: { lid: [[2, 0]] } }, px(2, 0, "r"))\nsheet("s", ["man", "pot"])\n`;
  await built(art, (r) => {
    const { json, problems } = exported(r, "s");
    assert.deepEqual(problems, []);
    assert.deepEqual(json.frames.map((f) => [f.name, f.points]), [["man/0", { head: [0, 6], hand: [2, 3] }], ["man/1", { head: [1, 6], hand: [2, 3] }], ["pot/0", undefined]]);
    // read back, points that aren't the figure's are told
    const moved = exported(r, "s", (j) => ((j.frames[1].points!.head = [1, 5]), j)).problems;
    assert.deepEqual(moved, ["man/1: points {\"head\":[1,5],\"hand\":[2,3]}; the figure's are {\"head\":[1,6],\"hand\":[2,3]}"]);
  });
});

test("tracksOnly: a track that avoids the figures' points goes in with avoid on its cue, and plays back as the merged frames", async () => {
  const scene = (tracks: string) => MAN + FIELD + `anim("s", { w: 9, h: 9, pivot: [4, 8], loop: false, tracks: [${tracks}] })\nsheet("cues", ["s"], { tracksOnly: true })\n`;
  await built(scene(`"man", { asset: "field", avoid: { head: 1 } }`), (r) => {
    const { json, problems } = exported(r, "cues");
    assert.deepEqual(problems, []);
    const s = json.animations.find((a) => a.name === "s")!;
    assert.deepEqual(s.cues!.map((c) => [c.asset, c.avoid]), [["man", undefined], ["field", { head: 1 }]]);
    assert.deepEqual(json.frames.find((f) => f.name === "man/0")!.points, { head: [0, 6], hand: [2, 3] });
    // played without its avoid, the field covers his head: the read back tells
    const bare = exported(r, "cues", (j) => (delete j.animations.find((a) => a.name === "s")!.cues![1].avoid, j)).problems;
    assert.ok(bare.some((p) => /animation 's': at 0 ms, played from its cues, \d+ px differ/.test(p)), bare.join("\n"));
  });
  // a figure baked from its picture (as) keeps its points, moved as far as it grew; one that moves takes them along
  for (const man of [`{ asset: "man", as: "r" }`, `{ asset: "man", as: "r", grow: 1 }`, `{ asset: "man", x: (t) => 3 + Math.floor(t / 100), y: 8 }`]) {
    await built(scene(`${man}, { asset: "field", avoid: { head: 1 } }`), (r) => assert.deepEqual(exported(r, "cues").problems, [], man));
  }
});

test("avoid keeps off the figures where they are drawn, and a sheet plays that back; what a lift lit carries no avoid", async () => {
  const scene = (tracks: string, box = `w: 9, h: 9, pivot: [4, 8]`) => `anim("s", { ${box}, loop: false, tracks: [${tracks}] })\nsheet("cues", ["s"], { tracksOnly: true })\n`;
  // row y of the merged frame f, 9 px wide, a key for each px
  const row = (r: Renderer, f: number, y: number) => Array.from(r.build("s").frames[f].data.subarray(y * 9, y * 9 + 9),(v) => r.keys[v - 1] ?? ".").join("");
  // following a layer that moves down 2 px, his head is drawn at (5, 4): the hole goes with it, none is left at (5, 2)
  const FIG = `sprite("fig", \`
.........
.........
.........
.........
....r....
....r....
..r...r..
..r...r..
..r...r..\`)
split("fig", { base: "fig" }, { body: { rect: [0, 0, 9, 6] }, left: { rect: [0, 6, 4, 3] }, right: { rect: [4, 6, 5, 3] } })
anim("step", { w: 9, h: 9, pivot: [4, 8], loop: false }, frame({ ms: 100 }, pose("fig", 4, 4)), frame({ ms: 100 }, pose("fig", 4, 4, { left: [0, 2] })))
`;
  await built(FIG + MAN + FIELD + scene(`"step", { asset: "man", follow: "left" }, { asset: "field", avoid: { head: 1 } }`), (r) => {
    assert.deepEqual(exported(r, "cues").problems, []);
    assert.equal(row(r, 1, 2), "ggggggggg");
    assert.equal(row(r, 1, 4)[5], "k");
  });
  // pinned to a steed that goes at 100 ms, he goes with it: no hole where no one is, and his cue ends then
  const STEED = `anim("steed", { w: 9, h: 9, pivot: [4, 8], loop: false, figure: true, points: { saddle: [[4, 8], [4, 8]] } }, frame({ ms: 100 }, px(0, 8, "r")), frame({ ms: 100 }, px(1, 8, "r")))\n`;
  await built(STEED + MAN + FIELD + scene(`{ asset: "steed", at: 0, until: 100 }, { asset: "man", pin: "saddle" }, { asset: "field", avoid: { head: 1 } }`), (r) => {
    const { json, problems } = exported(r, "cues");
    assert.deepEqual(problems, []);
    assert.equal(json.animations.find((a) => a.name === "s")!.cues!.find((c) => c.asset === "man")!.until, 100);
    assert.equal(row(r, 1, 2), "ggggggggg");
  });
  // a figure played again as a veil draws no figure: its head is no head to keep off
  const VEILED = `pal({ t: "#111111" })
anim("head", { w: 9, h: 9, pivot: [4, 8], loop: false, figure: true, points: { head: [[4, 2], [4, 2]] } }, frame({ ms: 100 }, px(4, 2, "r")), frame({ ms: 100 }, px(4, 2, "r")))
fx("wide", { w: 12, h: 12, pivot: [6, 12], ms: [200] }, rect(0, 0, 12, 12, "g"))
`;
  await built(VEILED + scene(`{ asset: "head", x: 4, y: 8 }, { asset: "head", x: 7, y: 11, veil: { mix: "#ffffff", steps: { t: 0.5 } } }, { asset: "wide", x: 6, y: 12, avoid: { head: 1 } }`, `w: 12, h: 12`), (r) => assert.deepEqual(exported(r, "cues").problems, []));
  // a lift lights round its track whatever it avoids: only the track's own cue says avoid
  const LIFT = `pal({ a: "#333333", b: "#666666", c: "#999999", d: "#cccccc" })
ramps("abcd")
anim("slab", { w: 9, h: 9, pivot: [4, 8], loop: false, figure: true, points: { head: [[4, 2], [5, 2]] } }, frame({ ms: 100 }, rect(0, 0, 9, 9, "a")), frame({ ms: 100 }, rect(0, 0, 9, 9, "a")))
sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))
`;
  await built(LIFT + scene(`"slab", { asset: "dot", at: 0, until: 200, x: 4, y: 4, lift: { r: 6, steps: 3 }, avoid: { head: 2 } }`), (r) => {
    const { json, problems } = exported(r, "cues");
    assert.deepEqual(problems, []);
    assert.deepEqual(json.animations.find((a) => a.name === "s")!.cues!.map((c) => [c.asset, c.avoid]), [["slab", undefined], ["s#1.lift", undefined], ["dot", { head: 2 }]]);
  });
});
