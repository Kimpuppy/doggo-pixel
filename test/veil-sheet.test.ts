// In a tracksOnly sheet, what a veil or a lift changed comes as frames that each last as long as the frame they changed in;
// a frame in which it changed nothing ends a run, and each run is a cue of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", a: "#333333", b: "#666666", c: "#999999", d: "#cccccc", t: "#111111", u: "#222222" })
ramps("abcd")
`;
// a body 4x1 that is gone for its middle 60 ms, and pictures to lie on it
const BODY = `anim("body", { w: 4, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 40 }, rect(0, 0, 4, 1, "a")), frame({ ms: 60 }), frame({ ms: 40 }, rect(0, 0, 4, 1, "b")))
sprite("even", { w: 4, h: 1, pivot: [0, 0] }, rect(0, 0, 4, 1, "t"))
`;
const VEIL = `{ mix: "#ffffff", steps: { t: 0.5, u: 0.3 } }`;

/** The tracksOnly sheet of anim t: its cues, and what reading it back finds wrong (nothing when it plays back as the merged frames). */
async function exported(art: string) {
  const { project } = await load({ "art.dgpx.js": HEAD + art + `sheet("s", ["t"], { tracksOnly: true })\n` });
  try {
    const r = new Renderer(project);
    const { image, json, extra } = packSheet(project.sheets.get("s")!, r, 32);
    // the veils' layers for a game's background are not what these tests look at
    const cues = json.animations.find((a) => a.name === "t")!.cues!.filter((c) => !c.layer);
    const frames = (asset: string) => json.animations.find((a) => a.name === asset)!.frames.map((i) => json.frames[i].ms);
    return { cues, frames, problems: verifySheet(r, "s", json, encodePng(image, [...r.colors(), ...extra])) };
  } finally {
    project.dispose();
  }
}

test("a veil that changes nothing for a while comes back as a second cue, on from its frames so far", async () => {
  const { cues, frames, problems } = await exported(BODY + `anim("t", { tracks: ["body", { asset: "even", x: 0, y: 0, veil: ${VEIL} }] })\n`);
  assert.deepEqual(problems, []);
  assert.deepEqual(cues.map((c) => [c.asset, c.at, c.until, c.from]), [["body", 0, 140, 0], ["t#1.veil", 0, 40, 0], ["t#1.veil", 100, 140, 40]]);
  // each frame as long as the frame it was changed in: nothing stretched over the gap
  assert.deepEqual(frames("t#1.veil"), [40, 40]);
});

test("veils that overlap, one of them with a gap, play back as the merged frames", async () => {
  // the wall's left half stays; the right half is gone in the middle, and the second veil lies on that half alone
  const art = `anim("wall", { w: 4, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 40 }, rect(0, 0, 4, 1, "a")), frame({ ms: 40 }, rect(0, 0, 2, 1, "b")), frame({ ms: 40 }, rect(0, 0, 2, 1, "c")), frame({ ms: 40 }, rect(0, 0, 4, 1, "d")))
sprite("even", { w: 4, h: 1, pivot: [0, 0] }, rect(0, 0, 4, 1, "t"))
sprite("half", { w: 2, h: 1, pivot: [0, 0] }, rect(0, 0, 2, 1, "u"))
anim("t", { tracks: ["wall", { asset: "even", x: 0, y: 0, veil: ${VEIL} }, { asset: "half", x: 2, y: 0, veil: { mix: "#000000", steps: { u: 0.4 } } }] })\n`;
  const { cues, problems } = await exported(art);
  assert.deepEqual(problems, []);
  assert.deepEqual(cues.map((c) => [c.asset, c.at, c.until, c.from]), [["wall", 0, 160, 0], ["t#1.veil", 0, 160, 0], ["t#2.veil", 0, 40, 0], ["t#2.veil", 120, 160, 40]]);
});

test("a lift that lights nothing for a while comes back as a second cue too", async () => {
  const { cues, problems } = await exported(BODY + `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))
anim("t", { tracks: ["body", { asset: "dot", x: 1, y: 0, lift: { r: 6, steps: 3, ms: 1000 } }] })\n`);
  assert.deepEqual(problems, []);
  assert.deepEqual(cues.map((c) => [c.asset, c.at, c.until, c.from]), [["body", 0, 140, 0], ["t#1.lift", 0, 40, 0], ["t#1.lift", 100, 140, 40], ["dot", 0, 140, 0]]);
});

test("a veil that draws only off the canvas changed nothing: no veil frames, and the sheet keeps its other rows", async () => {
  // k is no step of the veil, so it is drawn as it is, where there is no canvas: no empty change, no veil row of no size,
  // no sheet PNG with nothing in it
  const WALL = `anim("w2", { w: 4, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 40 }, rect(0, 0, 4, 1, "a")), frame({ ms: 40 }, rect(0, 0, 4, 1, "b")))
sprite("rim", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))
`;
  const off = await exported(WALL + `anim("t", { tracks: ["w2", { asset: "rim", x: -3, y: 0, veil: ${VEIL} }] })\n`);
  assert.deepEqual(off.problems, []);
  assert.deepEqual(off.cues.map((c) => c.asset), ["w2"]);
  const lit = await exported(WALL + `anim("t", { tracks: ["w2", { asset: "rim", x: -1, y: 0, lift: { r: 3, steps: 1 }, veil: ${VEIL} }] })\n`);
  assert.deepEqual(lit.problems, []);
  assert.deepEqual([...new Set(lit.cues.map((c) => c.asset))], ["w2", "t#1.lift"]);
});

test("a track with a lift and a veil has the two apart, its lift first, and plays back as the merged frames", async () => {
  // the lift reaches past the veil's picture: what it lit there is in no veil frame
  const art = `sprite("wall", { w: 8, h: 1, pivot: [0, 0] }, rect(0, 0, 8, 1, "a"))
sprite("pair", { w: 2, h: 1, pivot: [0, 0] }, rect(0, 0, 2, 1, "t"))
anim("t", { w: 8, h: 1, pivot: [0, 0], tracks: ["wall", { asset: "pair", at: 0, until: 80, x: 0, y: 0, lift: { r: 6, steps: 3 }, veil: ${VEIL} }] })\n`;
  const { cues, problems } = await exported(art);
  assert.deepEqual(problems, []);
  assert.deepEqual(cues.map((c) => c.asset), ["wall", "t#1.lift", "t#1.veil"]);
});
