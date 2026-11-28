// Before tracks() is split into phases: the branches of src/render/tracks.ts no test ran, held as they are. Each error with its
// whole message and hint; each other branch by the smallest art that runs it, holding the frames, durations, cues or points it
// decides.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import type { Built } from "../src/render/built.ts";
import type { Project } from "../src/sandbox/loader.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", r: "#cc3333", b: "#3355cc" })
`;

async function built<T>(art: string, read: (r: Renderer, b: Built) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    return read(r, r.build("t"));
  } finally {
    project.dispose();
  }
}
/** The message and hint building "t" fails with; `change` alters the loaded project first. */
async function failure(art: string, change?: (p: Project) => void): Promise<{ message: string; hint: string | undefined }> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    change?.(project);
    new Renderer(project).build("t");
  } catch (e) {
    if (!(e instanceof DgpxError)) throw e;
    return { message: e.message, hint: e.hint };
  } finally {
    project.dispose();
  }
  return assert.fail("expected the build to fail");
}
/** Each frame's rows by key, "/" between rows. */
const rows = (r: Renderer, b: Built) => b.frames.map((f) => Array.from({ length: f.h }, (_, y) => Array.from(f.data.subarray(y * f.w, y * f.w + f.w), (v) => (v === 0 ? "." : r.keys[v - 1])).join("")).join("/"));
const cues = (b: Built) => b.cues!.map((c) => c.cue);

const S = `sprite("s", { w: 2, h: 1 }, px(0, 0, "k"))\n`;
// a beat whose hit freezes 80 ms at 40 ms, and a run that changes every 40 ms, as in another test: with throughFreeze on the run, the
// other tracks hold for the freeze
const BEAT = `fx("beat", { w: 12, h: 4, pivot: [0, 0], ms: [40, 40, 40, 40], hits: [{ frame: 1, freeze: 80 }] }, (c) => c.px(c.frame, 0, "k"))
anim("run", { w: 12, h: 4, pivot: [0, 0], loop: false }, ${Array.from({ length: 6 }, (_, k) => `frame({ ms: 40 }, px(${k}, 3, "g"))`).join(", ")})
`;
// a figure whose hand moves a px right each 100 ms; an fx that marks the hand 2 px below it (c.point)
const MAN = (more = "") => `fx("man", { w: 8, h: 4, pivot: [0, 0], ms: [100, 100], figure: true, points: { nearHand: [[2, 1], [3, 1]] }${more} }, (c) => c.px(2 + c.frame, 1, "k"))\n`;
const BEAM = (opts = "", side = "", when = "") => `fx("beam", { w: 8, h: 4, pivot: [0, 0], ms: [100, 100]${opts} }, ${side}(c) => { const p = c.point("nearHand"${when}); if (p) c.px(p[0], p[1] + 2, "g") })\n`;

// No art reaches it (a sprite or fx can't take tracks, a scene is built before), so the loaded asset is made a sprite
test("an asset of tracks that is not an anim is told so", async () => {
  const told = await failure(S + `anim("t", { tracks: ["s"] })\n`, (p) => {
    (p.assets.get("t") as { kind: string }).kind = "sprite";
  });
  assert.deepEqual(told, { message: "tracks are an anim's", hint: undefined });
});

test("an anim of tracks with items of its own is told so", async () => {
  assert.deepEqual(await failure(S + `anim("t", { tracks: ["s"] }, px(0, 0, "k"))\n`), { message: "an anim of tracks draws nothing of its own", hint: "make what it draws a track of its own" });
});

test("tracks that are no list, or an empty one, are told so", async () => {
  assert.deepEqual(await failure(S + `anim("t", { tracks: [] })\n`), { message: "tracks is empty; it is a list of assets, or of { asset, follow, at, until, x, y }", hint: undefined });
  assert.deepEqual(await failure(S + `anim("t", { tracks: "s" })\n`), { message: `tracks is "s"; it is a list of assets, or of { asset, follow, at, until, x, y }`, hint: undefined });
});

// As in steps on a track whose asset is not defined builds nothing there, and the track is told not defined after
test("as steps on a track whose asset is not defined: told not defined, with the name it was likely meant to be", async () => {
  const STREAK = `anim("streak", { w: 2, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 40 }, px(0, 0, "k")), frame({ ms: 40 }, px(1, 0, "k")))\n`;
  assert.deepEqual(await failure(STREAK + `anim("t", { tracks: [{ asset: "streek", as: [["k", 40]] }] })\n`), { message: "track 'streek' is not defined", hint: "did you mean 'streak'?" });
});

test("a track's x that is neither a number nor a function is told so", async () => {
  assert.deepEqual(await failure(S + `anim("t", { tracks: [{ asset: "s", x: "1", y: 0 }] })\n`), { message: "track 's': x and y are numbers, or functions (t, T) of the ms since it started and of the anim's ms", hint: undefined });
});

test("an anim of tracks with w and no h, or a size that is no whole number of px, is told so", async () => {
  assert.deepEqual(await failure(S + `anim("t", { w: 2, tracks: ["s"] })\n`), { message: "w and h go together", hint: undefined });
  assert.deepEqual(await failure(S + `anim("t", { w: 0, h: 1, tracks: ["s"] })\n`), { message: "size 0x1 is not a whole number of pixels from 1 to 1024", hint: undefined });
  assert.deepEqual(await failure(S + `anim("t", { w: 1.5, h: 1, tracks: ["s"] })\n`), { message: "size 1.5x1 is not a whole number of pixels from 1 to 1024", hint: undefined });
});

test("tracks that last longer than 30000 ms are told so", async () => {
  assert.deepEqual(await failure(S + `anim("t", { tracks: [{ asset: "s", until: 30040 }] })\n`), { message: "the tracks last 30040 ms, more than 30000", hint: undefined });
});

// 29960 ms on the clock of the tracks that hold, 30040 with the 80 ms freeze
test("tracks that last longer than 30000 ms with their freezes are told so", async () => {
  const art = BEAT + `sprite("pad", { w: 12, h: 4 }, px(0, 0, "b"))\nanim("t", { tracks: ["beat", { asset: "run", throughFreeze: true }, { asset: "pad", until: 29960 }] })\n`;
  assert.deepEqual(await failure(art), { message: "the tracks last 30040 ms with their freezes, more than 30000", hint: undefined });
});

// 257 frames of 20 ms, each unlike the one before
test("tracks that change more than 256 times are told so", async () => {
  const art = `fx("many", { w: 20, h: 20, pivot: [0, 0], ms: [${Array(257).fill(20).join(", ")}] }, (c) => c.px(c.frame % 20, Math.floor(c.frame / 20), "k"))\nanim("t", { tracks: ["many"] })\n`;
  assert.deepEqual(await failure(art), { message: "the tracks change 257 times in a loop, more than 256 frames", hint: undefined });
});

// Its three branches: a dir that is not forward with hits, with marks only, and dir "forward" said
test("hits or marks on an anim of tracks that doesn't play forward are told; forward said keeps them", async () => {
  const HIT = `fx("hit", { w: 2, h: 1, pivot: [0, 0], ms: [40, 40], hits: [{ frame: 1, freeze: 80 }] }, (c) => c.px(c.frame, 0, "k"))\n`;
  assert.deepEqual(await failure(HIT + `anim("t", { dir: "reverse", tracks: ["hit"] })\n`), { message: `hits and marks read the frames forward; dir is "reverse"`, hint: undefined });
  const MARKED = `anim("m", { w: 2, h: 1, pivot: [0, 0], loop: false, marks: { cancel: 1 } }, frame({ ms: 40 }, px(0, 0, "k")), frame({ ms: 40 }, px(1, 0, "k")))\n`;
  assert.deepEqual(await failure(MARKED + `anim("t", { dir: "pingpong", tracks: ["m"] })\n`), { message: `hits and marks read the frames forward; dir is "pingpong"`, hint: undefined });
  await built(HIT + `anim("t", { dir: "forward", tracks: ["hit"] })\n`, (r, b) => {
    assert.deepEqual(rows(r, b), ["k.", ".k"]);
    assert.deepEqual(b.durations, [40, 40]);
    assert.deepEqual(b.hits, [{ frame: 1, at: 40, freeze: 80 }]);
    assert.equal(b.dir, "forward");
  });
});

// An fx that asks c.point on a track that holds for a freeze reads its figures on its own clock, which stands
// still through the freeze, each of its ms once. A figure of three frames whose hit at 100 ms freezes 80 ms: the beam asks where
// the hand is at 250 ms of its own, which is 330 ms of the anim's, in the figure's third frame (x 4); on the anim's clock it would
// be the second (x 3)
test("an fx asking c.point on a track that holds for a freeze reads the figure on its held clock", async () => {
  const FIGURE = `fx("man", { w: 8, h: 4, pivot: [0, 0], ms: [100, 100, 100], figure: true, points: { nearHand: [[2, 1], [3, 1], [4, 1]] }, hits: [{ frame: 1, freeze: 80 }] }, (c) => c.px(2 + c.frame, 1, "k"))\n`;
  const FLOW = `anim("flow", { w: 8, h: 4, pivot: [0, 0], loop: false }, ${Array.from({ length: 7 }, (_, k) => `frame({ ms: 40 }, px(${k}, 0, "r"))`).join(", ")})\n`;
  await built(FIGURE + BEAM("", "", ", 250") + FLOW + `anim("t", { tracks: ["man", "beam", { asset: "flow", throughFreeze: true }] })\n`, (r, b) => {
    assert.deepEqual(rows(r, b), [
      "r......./..k...../......../....g...",
      ".r....../..k...../......../....g...",
      "..r...../..k...../......../....g...",
      "..r...../...k..../......../....g...",
      "...r..../...k..../......../....g...",
      "....r.../...k..../......../....g...",
      ".....r../...k..../......../....g...",
      "......r./...k..../......../....g...",
      "......r./....k.../......../........",
    ]);
    assert.deepEqual(b.durations, [40, 40, 20, 20, 40, 40, 40, 40, 100]);
    assert.deepEqual(b.hits, [{ frame: 3, at: 100, freeze: 80, baked: true }]);
    assert.deepEqual(cues(b), [
      { asset: "man", at: 0, until: 380, from: 0, repeat: false, order: 0, x: 0, y: 0, holds: [[100, 80]] },
      { asset: "t#1", at: 0, until: 280, from: 0, repeat: false, order: 1, x: 0, y: 0, holds: [[100, 80]], with: "man" },
      { asset: "flow", at: 0, until: 380, from: 0, repeat: false, order: 2, x: 0, y: 0, with: "man" },
    ]);
  });
});

// Such an fx with points of its own reads them again for its frames as drawn again: the hand holds still for its first
// two frames, which are joined there, so it keeps the first and third of its three points (built alone it has all three)
test("an fx asking c.point with points of its own reads them again for its frames drawn again", async () => {
  const FIGURE = `fx("man", { w: 8, h: 4, pivot: [0, 0], ms: [200, 100], figure: true, points: { nearHand: [[2, 1], [3, 1]] } }, (c) => c.px(2 + c.frame, 1, "k"))\n`;
  const TIPPED = `fx("beam", { w: 8, h: 4, pivot: [0, 0], ms: [100, 100, 100], points: { tip: [[1, 1], [2, 2], [3, 3]] } }, (c) => { const p = c.point("nearHand"); if (p) c.px(p[0], p[1] + 2, "g") })\n`;
  await built(FIGURE + TIPPED + `anim("t", { tracks: ["man", "beam"] })\n`, (r, b) => {
    assert.deepEqual(rows(r, b), ["......../..k...../......../..g.....", "......../...k..../......../...g...."]);
    assert.deepEqual(b.durations, [200, 100]);
    const picture = b.cues!.find((c) => c.cue.asset === "t#1")!.picture();
    assert.deepEqual(picture.keptOf, [0, 0, 1]);
    assert.deepEqual(picture.points, { tip: [[1, 1], [3, 3]] });
    assert.equal(picture.readsFigures, true);
    assert.equal(picture.readsFiguresBy, "point");
    assert.deepEqual(r.build("beam").points, { tip: [[1, 1], [2, 2], [3, 3]] });
  });
});

// Such an fx on a track with only draws the side it takes of what was drawn again: the front, without the b behind
test("an fx asking c.point on a track with only draws that side of it drawn again", async () => {
  await built(MAN() + BEAM("", `behind(px(0, 0, "b")), `) + `anim("t", { tracks: ["man", { asset: "beam", only: "front" }] })\n`, (r, b) => {
    assert.deepEqual(rows(r, b), ["......../..k...../......../..g.....", "......../...k..../......../...g...."]);
    assert.deepEqual(b.durations, [100, 100]);
    assert.deepEqual(cues(b), [
      { asset: "man", at: 0, until: 200, from: 0, repeat: false, order: 0, x: 0, y: 0 },
      { asset: "t#1", at: 0, until: 200, from: 0, repeat: false, order: 1, x: 0, y: 0, with: "man", made: true },
    ]);
  });
  // the behind side alone, for the difference: only the b
  await built(MAN() + BEAM("", `behind(px(0, 0, "b")), `) + `anim("t", { tracks: [{ asset: "beam", only: "behind" }, "man"] })\n`, (r, b) => {
    assert.deepEqual(rows(r, b), ["b......./..k...../......../........", "b......./...k..../......../........"]);
  });
});

// A repeating track that holds for a freeze starts over by its own clock: a blink of two 40 ms frames until 200 ms holds
// its frame through the freeze, and ends at 280 ms of the anim's. On the anim's clock it would start over once more past its end,
// a stretch more that is joined again (keptOf)
test("a repeating track that holds for a freeze starts over on its held clock", async () => {
  const art = BEAT + `anim("blink", { w: 12, h: 4, pivot: [0, 0], loop: true }, frame({ ms: 40 }, px(0, 2, "b")), frame({ ms: 40 }, px(1, 2, "b")))
anim("slowrun", { w: 12, h: 4, pivot: [0, 0], loop: false }, ${Array.from({ length: 4 }, (_, k) => `frame({ ms: 100 }, px(${k}, 3, "g"))`).join(", ")})
anim("t", { tracks: ["beat", { asset: "blink", at: 0, until: 200 }, { asset: "slowrun", throughFreeze: true }] })
`;
  await built(art, (r, b) => {
    assert.deepEqual(rows(r, b), [
      "k.........../............/b.........../g...........",
      ".k........../............/.b........../g...........",
      ".k........../............/.b........../.g..........",
      "..k........./............/b.........../.g..........",
      "...k......../............/.b........../..g.........",
      "............/............/b.........../..g.........",
      "............/............/............/..g.........",
      "............/............/............/...g........",
    ]);
    assert.deepEqual(b.durations, [40, 60, 60, 40, 40, 40, 20, 100]);
    assert.equal(b.keptOf, undefined);
    assert.deepEqual(b.hits, [{ frame: 1, at: 40, freeze: 80, baked: true }]);
    assert.deepEqual(cues(b), [
      { asset: "beat", at: 0, until: 240, from: 0, repeat: false, order: -1, x: 0, y: 0, holds: [[40, 80]], with: "blink" },
      { asset: "blink", at: 0, until: 280, from: 0, repeat: true, order: 0, x: 0, y: 0, holds: [[40, 80]] },
      { asset: "slowrun", at: 0, until: 400, from: 0, repeat: false, order: 1, x: 0, y: 0, with: "blink" },
    ]);
  });
});

// A veil whose strength changes over a room of g: its clear column leaves the room as it is, and its px of
// r, a key no step of the veil has, is drawn as it is on every frame; the k px take a darker level each 40 ms (none at 0)
test("a veil whose strength changes: a clear px leaves what is beneath, a px of no step is drawn as it is", async () => {
  const art = `sprite("room", { w: 4, h: 2 }, rect(0, 0, 4, 2, "g"))\nsprite("dark", { w: 4, h: 2 }, rect(1, 0, 3, 2, "k"), px(3, 1, "r"))
anim("t", { tracks: ["room", { asset: "dark", until: 400, veil: { mix: "#000000", steps: { k: 0.5 }, strength: (t) => t / 400 } }] })
`;
  await built(art, (r, b) => {
    const [g, red] = [r.keys.indexOf("g") + 1, r.keys.indexOf("r") + 1];
    assert.deepEqual([g, red, r.keys.length], [2, 3, 84]);
    assert.deepEqual(
      b.frames.map((f) => Array.from(f.data)),
      [
        [2, 2, 2, 2, 2, 2, 2, 3],
        [2, 34, 34, 34, 2, 34, 34, 3],
        [2, 31, 31, 31, 2, 31, 31, 3],
        [2, 30, 30, 30, 2, 30, 30, 3],
        [2, 29, 29, 29, 2, 29, 29, 3],
        [2, 28, 28, 28, 2, 28, 28, 3],
        [2, 27, 27, 27, 2, 27, 27, 3],
        [2, 26, 26, 26, 2, 26, 26, 3],
        [2, 25, 25, 25, 2, 25, 25, 3],
      ],
    );
    assert.deepEqual(b.durations, [40, 40, 40, 40, 40, 40, 40, 80, 40]);
    assert.deepEqual(cues(b), [
      { asset: "t#1.layer", at: 40, until: 400, from: 0, repeat: false, order: -1, x: 0, y: 0, made: true, layer: "mix" },
      { asset: "room", at: 0, until: 400, from: 0, repeat: false, order: 0, x: 0, y: 0 },
      { asset: "t#1.veil", at: 0, until: 400, from: 0, repeat: false, order: 1, x: 0, y: 0, made: true },
    ]);
  });
});

// A lift on a track that holds for a freeze dies away on the held clock: frames 1 to 3 (40 to 160 ms, the freeze and the
// frame after it) light the room alike
test("a lift on a track that holds for a freeze dies away on its held clock", async () => {
  const art = BEAT + `sprite("room", { w: 12, h: 4 }, rect(0, 0, 12, 4, "k"))
anim("lamp", { w: 12, h: 4, pivot: [0, 0], loop: false }, frame({ ms: 120 }, px(6, 2, "r")), frame({ ms: 120 }, px(7, 2, "r")))
anim("t", { tracks: ["room", "beat", { asset: "lamp", lift: { r: 5, steps: 2, x: 6, y: 2, ramps: ["kbg"] } }, { asset: "run", throughFreeze: true }] })
`;
  await built(art, (r, b) => {
    assert.deepEqual(rows(r, b), [
      "kkbkbbgbbbbk/kkkbbgbgbbkk/kkbbbbrgbbbk/gkkbbbbgbbkk",
      "kkbkbbbbbkbk/kkkbbbbbbbkk/kkbbbbrbbkbk/kgkbkbbbkbkk",
      "kkbkbbbbbkbk/kkkbbbbbbbkk/kkbbbbrbbkbk/kkgbkbbbkbkk",
      "kkbkbbbbbkbk/kkkbbbbbbbkk/kkbbbbrbbkbk/kkkgkbbbkbkk",
      "kkkkbbbbbkkk/kkkbkbbbkbkk/kkbkbbrbbkbk/kkkbgbbbkbkk",
      "kkkkbbbkbkkk/kkkkkbkbkbkk/kkbkbbbrbkbk/kkkbkgkbkkkk",
      "kkkkbkbkbkkk/kkkkkbkbkkkk/kkbkbkbrbkbk/kkkkkgkbkkkk",
    ]);
    assert.deepEqual(b.durations, [40, 40, 40, 40, 40, 40, 80]);
    assert.deepEqual(b.hits, [{ frame: 1, at: 40, freeze: 80, baked: true }]);
  });
});

// A freeze outside the time a holding track's cue shows is no hold of that cue: the dot shows from 280 to 380 ms, the
// freeze is at 40
test("a freeze outside the time a holding track shows is not among its cue's holds", async () => {
  const art = BEAT + `sprite("dot", { w: 12, h: 4 }, px(5, 2, "b"))\nanim("t", { tracks: ["beat", { asset: "dot", at: 200, until: 300 }, { asset: "run", throughFreeze: true }] })\n`;
  await built(art, (r, b) => {
    assert.deepEqual(rows(r, b).at(-1), "............/............/.....b....../.....g......");
    assert.deepEqual(b.durations, [40, 40, 40, 40, 40, 40, 40, 100]);
    assert.deepEqual(cues(b), [
      { asset: "beat", at: 0, until: 240, from: 0, repeat: false, order: -2, x: 0, y: 0, holds: [[40, 80]], with: "run" },
      { asset: "dot", at: 280, until: 380, from: 0, repeat: false, order: -1, x: 6, y: 2, with: "run" },
      { asset: "run", at: 0, until: 380, from: 0, repeat: false, order: 0, x: 0, y: 0 },
    ]);
  });
});
