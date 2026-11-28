// A track's below can be a function (t, T, x): a row per column x of the anim's canvas, read every 40 ms, from which down an as
// track paints. In a tracksOnly sheet its cue is [ms, [row, ...], x]: a row per column from the anim's pivot, x the first column's
// offset from it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", a: "#333333", g: "#4c8a44", r: "#c2261f" })
`;
// a 6x6 ground that changes halfway, and a field over it that an as track paints r
const ART = `anim("bg", { w: 6, h: 6, pivot: [0, 0], loop: false }, frame({ ms: 80 }, rect(0, 0, 6, 6, "a")), frame({ ms: 80 }, rect(0, 0, 6, 6, "k")))
fx("field", { w: 6, h: 6, pivot: [0, 0], ms: [80, 80] }, (c) => c.rect(0, 0, 6, 6, "g"))
`;
const scene = (below: string, box = "") => ART + `anim("t", { ${box}tracks: ["bg", { asset: "field", as: "r", below: ${below} }] })\nsheet("s", ["t"], { tracksOnly: true })\n`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}

/** Anim t's frames as rows of keys, its cues' below, and what reading its sheet back finds wrong. */
const read = (r: Renderer) => {
  const b = r.build("t");
  const { image, json, extra } = packSheet(r.project.sheets.get("s")!, r, 32);
  return {
    frames: b.frames.map((f) => Array.from({ length: f.h }, (_, y) => Array.from(f.data.subarray(y * f.w, y * f.w + f.w), (v) => r.keys[v - 1] ?? ".").join(""))),
    durations: b.durations,
    below: json.animations.find((a) => a.name === "t")!.cues!.map((c) => c.below),
    problems: verifySheet(r, "s", json, encodePng(image, [...r.colors(), ...extra])),
  };
};

test("a below of the column paints each column from its own row down, and a sheet plays that back", async () => {
  // a slope that comes up a row at 80 ms
  const { frames, below, problems } = await built(scene(`(t, T, x) => 6 - x - Math.floor(t / 80)`), read);
  assert.deepEqual(frames, [
    ["aaaaaa", "aaaaar", "aaaarr", "aaarrr", "aarrrr", "arrrrr"],
    ["kkkkkr", "kkkkrr", "kkkrrr", "kkrrrr", "krrrrr", "rrrrrr"],
  ]);
  assert.deepEqual(below, [undefined, [[0, [6, 5, 4, 3, 2, 1], 0], [80, [5, 4, 3, 2, 1, 0], 0]]]);
  assert.deepEqual(problems, []);
});

test("its rows on a cue go from the anim's pivot; a row that changes between frames makes a frame there, read every 40 ms", async () => {
  // the pivot at (3, 6): rows from it are 6 less, and the first column is 3 left of it
  const pivoted = await built(scene(`(t, T, x) => (x < 3 ? 2 : 4)`, `pivot: [3, 6], `), read);
  assert.deepEqual(pivoted.below[1], [[0, [-4, -4, -4, -2, -2, -2], -3]]);
  assert.deepEqual(pivoted.problems, []);
  // the right half rises at 40 ms, between the ground's frames: a frame of its own; at 20 ms it is only read at 40
  const early = await built(scene(`(t, T, x) => (x >= 3 && t >= 20 ? 1 : 5)`), read);
  assert.deepEqual(early.durations, [40, 40, 80]);
  assert.deepEqual(early.frames[1][1], "aaarrr");
  assert.deepEqual(early.problems, []);
  // a below that never changes makes no frame of its own
  assert.deepEqual((await built(scene(`(t, T, x) => x`), read)).durations, [80, 80]);
  // a change read at 80 ms, too near the ground's frame at 70 to get its own frame: it shows from 70
  const near = ART.replace("frame({ ms: 80 }, rect(0, 0, 6, 6, \"a\")), frame({ ms: 80 }", "frame({ ms: 70 }, rect(0, 0, 6, 6, \"a\")), frame({ ms: 90 }");
  const late = await built(near + `anim("t", { tracks: ["bg", { asset: "field", as: "r", below: (t, T, x) => (t >= 60 ? 1 : 4) }] })
sheet("s", ["t"], { tracksOnly: true })
`, read);
  assert.deepEqual(late.durations, [70, 90]);
  assert.deepEqual(late.frames[1][1], "rrrrrr");
  assert.deepEqual(late.problems, []);
});

test("a below of the column on a track placed off its left edge reads the canvas's columns; one that gives no number is told", async () => {
  const art = ART + `anim("t", { w: 6, h: 6, pivot: [0, 0], tracks: ["bg", { asset: "field", x: -3, y: 0, as: "r", below: (t, T, x) => x }] })\nsheet("s", ["t"], { tracksOnly: true })\n`;
  const { frames, problems } = await built(art, read);
  // the field covers columns 0-2; column x paints from row x down
  assert.deepEqual(frames[0], ["raaaaa", "rraaaa", "rrraaa", "rrraaa", "rrraaa", "rrraaa"]);
  assert.deepEqual(problems, []);
  // what it has off the canvas is told as clipped, as with a below of one row: the 3 columns of 6 rows a frame, in both frames
  const lost = (below: string) => built(ART + `anim("t", { w: 6, h: 6, pivot: [0, 0], tracks: ["bg", { asset: "field", x: -3, y: 0, as: "r", below: ${below} }] })
`, (r) => (r.build("t"), r.clips.map((c) => [c.pixels, c.frames])));
  assert.deepEqual(await lost(`(t, T, x) => 0`), await lost(`0`));
  assert.deepEqual(await lost(`(t, T, x) => 0`), [[36, [0, 1]]]);
  await assert.rejects(built(scene(`(t, T, x) => (x === 4 ? "top" : 0)`), (r) => r.build("t")), /below function gave "top" at 0 ms, column 4; it gives a number/);
  // written with a default, JS counts two parameters: told, not read as a row
  await assert.rejects(built(scene(`(t, T, x = 0) => x`), (r) => r.build("t")), /below is a function of t, T, x = 0; it is \(t, T\) for a row, or \(t, T, x\)/);
});
