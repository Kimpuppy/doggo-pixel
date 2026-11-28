// A track's clip: only what falls in a part of the anim's canvas is drawn, and that part stays put as the picture moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", r: "#c2261f" })
sprite("bar", { w: 4, h: 1, pivot: [0, 0] }, rect(0, 0, 4, 1, "k"))
anim("walks", { w: 4, h: 1, pivot: [0, 0], loop: false, hits: [{ frame: 1, freeze: 30 }] }, frame({ ms: 100 }, rect(0, 0, 4, 1, "k")), frame({ ms: 100 }, rect(0, 0, 4, 1, "r")), frame({ ms: 100 }, rect(0, 0, 4, 1, "k")))
`;

async function built<T>(art: string, name: string, read: (b: ReturnType<Renderer["build"]>, r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    return read(r.build(name), r);
  } finally {
    project.dispose();
  }
}
const row = (b: ReturnType<Renderer["build"]>, r: Renderer, k = 0) => Array.from({ length: b.w }, (_, x) => [".", ...r.keys][b.frames[k].get(x, 0)]).join("");
const WIDE = `w: 10, h: 1, pivot: [0, 0]`;

test("clip: the part stays put as the picture moves through it, one track on each side of a door", async () => {
  const door = `anim("t", { ${WIDE}, tracks: [{ asset: "walks", until: 300, x: (t) => Math.floor(t / 100), y: 0, clip: [0, 0, 3, 1] }, { asset: "walks", until: 300, x: (t) => 6 + Math.floor(t / 100), y: 0, clip: [7, 0, 3, 1] }] })\n`;
  await built(door, "t", (b, r) => {
    // a path adds frames of its own, so read what comes one after the other
    const rows = b.frames.map((_, k) => row(b, r, k)).filter((v, k, all) => v !== all[k - 1]);
    assert.deepEqual(rows, ["kkk....kkk", ".rr....rrr", "..k.....kk"]);
  });
});

test("clip goes with what a track makes of its picture, and a veil", async () => {
  await built(`anim("t", { ${WIDE}, tracks: [{ asset: "walks", until: 300, x: 1, y: 0, as: "r", clip: [2, 0, 2, 1] }] })\n`, "t", (b, r) => assert.equal(row(b, r), "..rr......"));
  await built(`sprite("wall", { ${WIDE} }, rect(0, 0, 10, 1, "k"))\nanim("t", { ${WIDE}, tracks: ["wall", { asset: "walks", until: 300, x: 0, y: 0, veil: { mix: "#ffffff", steps: { k: 0.5 } }, clip: [1, 0, 2, 1] }] })\n`, "t", (b, r) => {
    const keys = row(b, r);
    assert.equal(keys[0], "k");
    assert.notEqual(keys[1], "k");
    assert.notEqual(keys[2], "k");
    assert.equal(keys[3], "k");
  });
});

test("clip: a plain body keeps its hits, and what it cuts is not lost off the canvas", async () => {
  const art = `anim("t", { ${WIDE}, tracks: [{ asset: "walks", until: 300, x: 8, y: 0, clip: [0, 0, 10, 1] }] })\nanim("u", { ${WIDE}, tracks: [{ asset: "walks", until: 300, x: 8, y: 0 }] })\n`;
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    const clipped = checkArt(r, ["t", "u"]).warnings.filter((w) => w.rule === "clipped").map((w) => w.asset);
    assert.deepEqual(clipped, ["u"]);
    assert.match(checkArt(r, ["u"]).warnings[0].message, /says so with clip: \[0, 0, 10, 1\]/);
    assert.equal(r.build("t").hits?.[0].freeze, 30);
  } finally {
    project.dispose();
  }
});

test("clip: a cue says the part it shows in, from the anim's pivot", async () => {
  await built(`fx("spark", { w: 2, h: 1, pivot: [0, 0], ms: [50, 50] }, rect(0, 0, 2, 1, "r"))\nanim("t", { w: 10, h: 1, pivot: [5, 0], tracks: [{ asset: "bar", x: 1, y: 0 }, { asset: "spark", x: 3, y: 0, clip: [4, 0, 2, 1] }] })\n`, "t", (b) => {
    assert.deepEqual(b.cues?.[1].cue.clip, [-1, 0, 2, 1]);
    assert.equal(b.cues?.[0].cue.clip, undefined);
  });
});

test("clip that is not a part of the canvas says what it takes", async () => {
  for (const bad of ["[0, 0, 3]", "[0, 0, 0, 1]", "[0.5, 0, 3, 1]", "3"]) {
    await assert.rejects(built(`anim("t", { ${WIDE}, tracks: [{ asset: "bar", x: 0, y: 0, clip: ${bad} }] })\n`, "t", () => 0), (e: DgpxError) => /clip is .*; it is \[x, y, w, h\]/.test(e.message));
  }
});

test("stickman: a knee under his sole is told when it happens, by the side", async () => {
  const kit = readFileSync("examples/stickman.dgpx.js", "utf8");
  await assert.rejects(load({ "art.dgpx.js": `format(1)\ninclude("stickman.dgpx.js")\nmoves("_low", [[0, {}], [80, { down: 10, farFoot: 1 }]])\n`, "stickman.dgpx.js": kit }), /at \d+ ms his far knee goes under the floor/);
  const { project } = await load({ "art.dgpx.js": `format(1)\ninclude("stickman.dgpx.js")\nmoves("_kneel", [[0, {}], [80, { down: 3, farFoot: 2 }]])\n`, "stickman.dgpx.js": kit });
  project.dispose();
});
