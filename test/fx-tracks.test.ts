// A track that draws something made from its picture: as, grow, fade, lag and show.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
`;
// one pixel moving right: 100, 60 and 40 ms
const BODY = `anim("body", { w: 5, h: 3, loop: false, hits: [{ frame: 1, freeze: 80 }], marks: { cancel: 2 } },
  frame({ ms: 100 }, px(1, 1, "k")), frame({ ms: 60 }, px(2, 1, "k")), frame({ ms: 40 }, px(3, 1, "k")))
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

async function fails(art: string, message: RegExp) {
  await assert.rejects(built(art, "t", () => 0), (e: unknown) => e instanceof DgpxError && message.test(e.message));
}

const rows = (b: ReturnType<Renderer["build"]>, r: Renderer) => b.frames.map((f) => ascii(f, r.keys).replace(/\r?\n/g, "/"));

test("as paints the picture one key; grow draws only around it, past its own canvas; fade takes a dithered share", async () => {
  const dot = `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))\n`;
  const body = `anim("still", { w: 3, h: 3, frames: 2, fps: 10, loop: false }, px(1, 1, "k"))\n`;
  await built(body + `anim("t", { tracks: [{ asset: "still", as: "r" }] })\n`, "t", (b, r) => assert.equal(rows(b, r)[0], ".../.r./..."));
  await built(body + `anim("t", { tracks: [{ asset: "still", as: "r", grow: 1 }, "still"] })\n`, "t", (b, r) => assert.equal(rows(b, r)[0], ".r./rkr/.r."));
  // only around it: without the body over it, the middle stays clear
  await built(body + `anim("t", { tracks: [{ asset: "still", as: "r", grow: 1 }] })\n`, "t", (b, r) => assert.equal(rows(b, r)[0], ".r./r.r/.r."));
  // a sprite 1 px wide grows past its own canvas, by steps of 4-way neighbours
  await built(dot + `anim("t", { w: 5, h: 5, tracks: [{ asset: "dot", as: "r", grow: 2, at: 0, until: 50, x: 2, y: 2 }] })\n`, "t", (b, r) => assert.equal(rows(b, r)[0], "..r../.rrr./rr.rr/.rrr./..r.."));
  const block = `anim("block", { w: 4, h: 4, frames: 2, fps: 10, loop: false }, rect(0, 0, 4, 4, "k", { fill: true }))\n`;
  await built(block + `anim("t", { tracks: [{ asset: "block", fade: 0.5 }] })\n`, "t", (b, r) => {
    const drawn = rows(b, r)[0].replace(/[^k]/g, "").length;
    assert.equal(drawn, 8);
  });
  // the colour stays the picture's without as
  await built(block + `anim("t", { tracks: [{ asset: "block", as: "g", fade: 0.25 }] })\n`, "t", (b, r) => assert.equal(rows(b, r)[0].replace(/[^g]/g, "").length, 12));
});

test("as in several keys keeps the picture's shading: each pixel by how light its own key is, then the fade", async () => {
  const shaded = `pal({ w: "#ffffff" })\nanim("still", { w: 3, h: 1, frames: 2, fps: 10, loop: false }, px(0, 0, "k"), px(1, 0, "g"), px(2, 0, "w"))\n`;
  await built(shaded + `anim("t", { tracks: [{ asset: "still", as: "rgk" }] })\n`, "t", (b, r) => assert.equal(rows(b, r)[0], "rgk"));
  // two keys: the dark half and the light half
  await built(shaded + `anim("t", { tracks: [{ asset: "still", as: "rg" }] })\n`, "t", (b, r) => assert.equal(rows(b, r)[0], "rgg"));
  const block = `anim("block", { w: 4, h: 4, frames: 2, fps: 10, loop: false }, rect(0, 0, 4, 4, "k", { fill: true }))\n`;
  await built(block + `anim("t", { tracks: [{ asset: "block", as: "gr", fade: 0.25 }] })\n`, "t", (b, r) => assert.equal(rows(b, r)[0].replace(/[^g]/g, "").length, 12));
});

test("lag: the picture and the place come late, and a one-shot runs on until the late one ends", async () => {
  await built(BODY + `anim("t", { tracks: [{ asset: "body", lag: 50, as: "r" }, "body"] })\n`, "t", (b, r) => {
    assert.equal(b.durations.reduce((a, d) => a + d, 0), 250);
    // the late one's change at 150 is 10 ms from the body's at 160: it waits for that one
    assert.deepEqual(b.durations, [100, 60, 50, 40]);
    assert.deepEqual(rows(b, r), ["...../.k.../.....", "...../.rk../.....", "...../..rk./.....", "...../...k./....."]);
  });
  // on a path: it is where it was
  const dot = `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))\n`;
  await built(BODY + dot + `anim("mover", { w: 1, h: 1, pivot: [0, 0], frames: 2, fps: 5, loop: false }, px(0, 0, "k"))\nanim("t", { w: 8, h: 1, tracks: [{ asset: "mover", x: (t) => t / 40, y: 0 }, { asset: "mover", lag: 80, as: "r", x: (t) => t / 40, y: 0 }] })\n`, "t", (b, r) => {
    const at = (ms: number) => {
      let [k, s] = [0, 0];
      while (s + b.durations[k] <= ms) s += b.durations[k++];
      return rows(b, r)[k];
    };
    assert.equal(at(0), "k.......");
    assert.equal(at(160), "..r.k...");
  });
});

test("lag: a loop is already going when it starts, and the loop stays as long", async () => {
  const loop = `anim("idle", { w: 2, h: 1, fps: 10 }, frame(px(0, 0, "k")), frame(px(1, 0, "k")))\n`;
  await built(loop + `anim("t", { tracks: [{ asset: "idle", lag: 50, as: "r" }] })\n`, "t", (b, r) => {
    assert.equal(b.loop, true);
    assert.equal(b.durations.reduce((a, d) => a + d, 0), 200);
    // 50 ms late: till 50 it still shows the loop's last frame
    assert.deepEqual(b.durations, [50, 100, 50]);
    assert.deepEqual(rows(b, r), [".r", "r.", ".r"]);
  });
});

test("lag: no frame shorter than 20 ms comes of it; it changes with the frames there", async () => {
  await built(BODY + `anim("t", { tracks: ["body", { asset: "body", lag: 95, as: "r" }, { asset: "body", lag: 45, as: "g" }] })\n`, "t", (b) => {
    assert.ok(Math.min(...b.durations) >= 20, b.durations.join());
  });
});

test("show with at: on the anim's clock, the frames running from when the track started", async () => {
  // it starts at 100, so by 200 it is 100 ms in: the second of the body's frames, which the plain track left at 100
  await built(BODY + `anim("t", { tracks: ["body", { asset: "body", at: 100, as: "r", show: [200, 260] }] })\n`, "t", (b, r) => {
    assert.deepEqual(rows(b, r), ["...../.k.../.....", "...../..k../.....", "...../...k./.....", "...../..rk./....."]);
    assert.deepEqual(b.durations, [100, 60, 40, 60]);
    assert.deepEqual(b.cues!.map(({ cue }) => [cue.at, cue.until, cue.from]), [[0, 260, 0], [200, 260, 100]]);
  });
  // what it can't show adds no frames, and doesn't make the anim longer
  await built(BODY + `anim("t", { tracks: ["body", { asset: "body", at: 100, as: "r", show: [20, 900] }] })\n`, "t", (b) => {
    assert.deepEqual(b.durations, [100, 60, 40, 60, 40]);
  });
  // with until too: what is left of show is from at to where it stops being shown
  const loop = `anim("spin", { w: 3, h: 1, fps: 10 }, frame(px(0, 0, "k")), frame(px(1, 0, "k")))\n`;
  await built(loop + BODY + `anim("t", { w: 5, h: 3, tracks: ["body", { asset: "spin", x: 1, y: 0, at: 50, until: 150, as: "r", show: [0, 90] }] })\n`, "t", (b, r) => {
    assert.equal(rows(b, r)[1], "r..../.k.../.....");
    assert.deepEqual(b.durations, [50, 40, 10, 60, 40]);
  });
});

test("show draws the track only then, on its clock from 0 when it has no at", async () => {
  await built(BODY + `anim("t", { tracks: ["body", { asset: "body", as: "r", show: [100, 160] }] })\n`, "t", (b, r) => {
    assert.deepEqual(b.durations, [100, 60, 40]);
    assert.deepEqual(rows(b, r), ["...../.k.../.....", "...../..r../.....", "...../...k./....."]);
  });
  await built(BODY + `anim("t", { tracks: ["body", { asset: "body", as: "r", at: 100, until: 160 }] })\n`, "t", (b, r) => {
    assert.equal(rows(b, r)[1], "...../.rk../.....");
  });
  // moving where it isn't drawn makes no frames
  await built(BODY + `anim("t", { w: 40, h: 3, tracks: [{ asset: "body", x: 2, y: 1 }, { asset: "body", as: "r", show: [100, 160], x: (t) => t / 10, y: 1 }] })\n`, "t", (b) => {
    assert.deepEqual(b.durations.filter((_, k) => b.durations.slice(0, k).reduce((a, d) => a + d, 0) >= 160), [40]);
  });
  // a window past the end doesn't lengthen it, and one that ends first doesn't either
  await built(BODY + `anim("t", { tracks: ["body", { asset: "body", as: "r", show: [100, 900] }] })\n`, "t", (b) => assert.equal(b.durations.reduce((a, d) => a + d, 0), 200));
});

test("a made track brings no hits, marks or poses of its own, and marks the anim as an effect for the views", async () => {
  await built(BODY + `anim("t", { tracks: ["body", { asset: "body", lag: 30, as: "r" }] })\n`, "t", (b) => {
    assert.deepEqual(b.hits?.map((h) => h.at), [100]);
    assert.equal(b.marks?.cancel.at, 160);
    assert.equal(b.fx, true);
  });
  await built(BODY + `anim("t", { tracks: ["body"] })\n`, "t", (b) => assert.equal(b.fx, undefined));
});

test("what a made track tells when written wrong", async () => {
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", as: "z" }] })\n`, /as is "z"; it is a palette key, or several from dark to light/);
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", as: "kz" }] })\n`, /as is "kz"/);
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", as: "" }] })\n`, /as is ""/);
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", as: "kr", grow: 1 }] })\n`, /grow draws in one key/);
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", fade: 1 }] })\n`, /fade is 1/);
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", as: "r", grow: 0 }] })\n`, /grow is 0/);
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", grow: 1 }] })\n`, /needs a key/);
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", lag: 10 }] })\n`, /lag is 10; it is whole ms, 20 or more/);
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", show: [50, 50] }] })\n`, /show is an array/);
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", show: [0, 50], at: 100 }] })\n`, /show is \[0, 50\], and it plays from 100 to 300: it would never show/);
  const dot = `sprite("dot", { w: 5, h: 3 }, px(0, 0, "k"))\n`;
  await fails(BODY + dot + `anim("t", { tracks: ["body", { asset: "dot", lag: 40 }] })\n`, /has one frame: lag/);
  await fails(BODY + dot + `anim("t", { tracks: ["body", { asset: "dot", show: [0, 40] }] })\n`, /has one frame: show/);
  await fails(BODY + `anim("t", { tracks: [{ asset: "body", glow: 1 }] })\n`, /as, fade, fadeOn, grow, lag, show/);
});
