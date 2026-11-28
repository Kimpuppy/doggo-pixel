// Frames in a row that come out the same are one frame: an fx's, and those of tracks; a hit or a mark keeps its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { Renderer } from "../src/render/build.ts";
import { tracePixel } from "../src/render/trace.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
`;
// four frames of 40 ms: a px on the first two, another on the last two
const TWICE = `{ w: 3, h: 1, pivot: [0, 0], ms: [40, 40, 40, 40] }`;
const DRAW = `(c) => c.px(c.t < 80 ? 0 : 1, 0, "k")`;

async function built<T>(art: string, name: string, read: (b: ReturnType<Renderer["build"]>, r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    return read(r.build(name), r);
  } finally {
    project.dispose();
  }
}

test("an fx's frames that come out the same are one longer frame, in the same time", async () => {
  await built(`fx("f", ${TWICE}, ${DRAW})\n`, "f", (b) => {
    assert.equal(b.frames.length, 2);
    assert.deepEqual(b.durations, [80, 80]);
    assert.deepEqual(b.keptOf, [0, 0, 1, 1]);
  });
});

test("an fx's hits and marks count the frames as drawn, and keep a frame of their own", async () => {
  await built(`fx("f", { ${TWICE.slice(2, -2)}, hits: [{ frame: 3, freeze: 30 }], marks: { cancel: 1 } }, ${DRAW})\n`, "f", (b) => {
    assert.deepEqual(b.durations, [40, 40, 40, 40]);
    assert.deepEqual(b.hits?.map((h) => [h.frame, h.at]), [[3, 120]]);
    assert.equal(b.marks?.cancel.frame, 1);
  });
  await built(`fx("f", { ${TWICE.slice(2, -2)}, hits: [{ frame: 2, freeze: 30 }] }, ${DRAW})\n`, "f", (b) => {
    assert.deepEqual(b.durations, [80, 80]);
    assert.deepEqual(b.hits?.map((h) => [h.frame, h.at]), [[1, 80]]);
  });
});

test("an fx that never changes stays two frames, for its time, and its warning", async () => {
  await built(`fx("f", ${TWICE}, px(0, 0, "k"))\n`, "f", (b) => {
    assert.equal(b.frames.length, 4);
    assert.equal(b.keptOf, undefined);
  });
});

test("behind(): frames are one only when each side is the same", async () => {
  await built(`fx("f", ${TWICE}, behind((c) => c.px(0, 0, "g")), (c) => c.px(0, 0, c.t < 80 ? "k" : "r"))\n`, "f", (b) => {
    assert.deepEqual(b.durations, [80, 80]);
    assert.equal(b.sides?.front.length, 2);
    assert.equal(b.sides?.behind.length, 2);
  });
  // the front covers what changes behind: frames look the same, and the sides don't
  await built(`fx("f", ${TWICE}, behind((c) => c.px(0, 0, c.t < 80 ? "g" : "r")), px(0, 0, "k"), (c) => c.px(1, 0, c.t < 40 ? "k" : "r"))\n`, "f", (b) => {
    assert.deepEqual(b.durations, [40, 40, 80]);
  });
});

test("tracks: a stretch that looks as the one before it is part of it, and a hit keeps its frame", async () => {
  const fx = `fx("f", { w: 3, h: 1, pivot: [0, 0], ms: [40, 40] }, (c) => c.px(c.frame, 0, "k"))\n`;
  // the second track starts at 80 with nothing to show on the first's last frame
  await built(fx + `sprite("still", { w: 3, h: 1, pivot: [0, 0] }, px(1, 0, "k"))\nanim("t", { w: 3, h: 1, tracks: [{ asset: "f", until: 160 }, { asset: "still", at: 80, until: 160 }, { asset: "still", at: 120, until: 160 }] })\n`, "t", (b) => {
    assert.ok(b.keptOf);
    assert.equal(b.durations.reduce((a, d) => a + d, 0), 160);
    b.frames.forEach((f, k) => assert.ok(k === 0 || !f.equals(b.frames[k - 1])));
  });
  const hit = `anim("hit", { w: 3, h: 1, pivot: [0, 0], loop: false, hits: [{ frame: 1, freeze: 30 }] }, frame({ ms: 40 }, px(0, 0, "k")), frame({ ms: 40 }, px(0, 0, "k")))\n`;
  await built(hit + `anim("t", { w: 3, h: 1, tracks: [{ asset: "hit", until: 80 }] })\n`, "t", (b) => {
    assert.deepEqual(b.durations, [40, 40]);
    assert.deepEqual(b.hits?.map((h) => h.frame), [1]);
  });
});

test("dgpx_steps finds the frame as drawn behind a joined one", async () => {
  const { project } = await load({ "art.dgpx.js": HEAD + `fx("f", ${TWICE}, ${DRAW})\n` });
  try {
    const story = tracePixel(project, "f", 1, 1, 0);
    assert.equal(story.frame, 1);
    assert.equal(story.writes.length, 1);
    assert.equal(story.value, new Renderer(project).build("f").frames[1].get(1, 0));
  } finally {
    project.dispose();
  }
});

test("the check has nothing to say of frames it has joined", async () => {
  const { project } = await load({ "art.dgpx.js": HEAD + `fx("f", ${TWICE}, ${DRAW})\n` });
  try {
    assert.deepEqual(checkArt(new Renderer(project)).warnings.filter((w) => w.rule === "duplicate-frame"), []);
  } finally {
    project.dispose();
  }
});
