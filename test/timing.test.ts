// The frame an anim shows at a time (timing.ts), however it is asked: frameAt, a GIF's playing order, a track, a scene's clock, scan's
// picture. Reverse and pingpong at the edges, times before the start and past the end, one-shots and loops.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { playOrder } from "../src/output/export.ts";
import { type Built, Renderer } from "../src/render/build.ts";
import { Raster } from "../src/render/raster.ts";
import { cycle, frameAt } from "../src/render/timing.ts";
import { load } from "./helpers.ts";

type Dir = Built["dir"];
/** An anim of these frame times, nothing drawn: all that the clock reads. */
const clip = (durations: number[], dir: Dir, loop: boolean): Built => {
  const frames = durations.map(() => new Raster(1, 1));
  return { name: "clip", kind: "anim", w: 1, h: 1, frames, bodies: frames, durations, fps: 10, pivot: { x: 0, y: 0 }, pivotSpec: [0, 0], loop, dir };
};
const UNEVEN = [100, 50, 200];
const shown = (dir: Dir, loop: boolean, times: number[]) => times.map((t) => frameAt(clip(UNEVEN, dir, loop), t));

test("cycle: the frames in playing order and how long that takes, for each dir", () => {
  assert.deepEqual(cycle(clip(UNEVEN, "forward", true)), { order: [0, 1, 2], ms: 350 });
  assert.deepEqual(cycle(clip(UNEVEN, "reverse", true)), { order: [2, 1, 0], ms: 350 });
  // a pingpong plays its ends once: there, and back through the middle
  assert.deepEqual(cycle(clip(UNEVEN, "pingpong", true)), { order: [0, 1, 2, 1], ms: 400 });
  assert.deepEqual(cycle(clip([10, 20, 30, 40], "pingpong", false)), { order: [0, 1, 2, 3, 2, 1], ms: 150 });
  assert.deepEqual(cycle(clip([10, 20], "pingpong", true)), { order: [0, 1], ms: 30 });
  for (const dir of ["forward", "reverse", "pingpong"] as const) assert.deepEqual(cycle(clip([80], dir, true)), { order: [0], ms: 80 }, dir);
});

test("a GIF's playing order is the cycle's, for each dir and 1 to 4 frames", () => {
  for (const dir of ["forward", "reverse", "pingpong"] as const) {
    for (let n = 1; n <= 4; n++) {
      const b = clip(Array.from({ length: n }, (_, i) => 10 * (i + 1)), dir, true);
      assert.deepEqual(playOrder(b), cycle(b).order, `${dir}, ${n} frames`);
    }
  }
  assert.deepEqual(playOrder(clip(UNEVEN, "reverse", false)), [2, 1, 0]);
  assert.deepEqual(playOrder(clip([1, 1, 1, 1], "pingpong", false)), [0, 1, 2, 3, 2, 1]);
});

test("frameAt forward: each frame from its start up to the next one's; a loop goes round, before 0 too; a one-shot holds its ends", () => {
  const at = [-351, -350, -1, 0, 99, 99.5, 100, 100.5, 149, 150, 349, 350, 449, 450, 1000];
  assert.deepEqual(shown("forward", true, at), [2, 0, 2, 0, 0, 0, 1, 1, 1, 2, 2, 0, 0, 1, 2]);
  assert.deepEqual(shown("forward", false, at), [0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2, 2]);
});

test("frameAt reverse: from its last frame, each for its own time; a one-shot ends held on its first", () => {
  const at = [-101, -100, -1, 0, 199, 200, 249, 250, 349, 350, 549, 550, 1000];
  assert.deepEqual(shown("reverse", true, at), [1, 0, 0, 2, 2, 1, 1, 0, 0, 2, 2, 1, 0]);
  assert.deepEqual(shown("reverse", false, at), [2, 2, 2, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0]);
});

test("frameAt pingpong: there and back through the middle; a one-shot ends held on the frame before its first", () => {
  const at = [-51, -50, -1, 0, 99, 100, 149, 150, 349, 350, 399, 400, 500, 1000];
  assert.deepEqual(shown("pingpong", true, at), [2, 1, 1, 0, 0, 1, 1, 2, 2, 1, 1, 0, 1, 2]);
  assert.deepEqual(shown("pingpong", false, at), [0, 0, 0, 0, 0, 1, 1, 2, 2, 1, 1, 1, 1, 1]);
});

test("frameAt: an anim of one frame shows it at any time", () => {
  for (const dir of ["forward", "reverse", "pingpong"] as const) {
    for (const loop of [true, false]) assert.deepEqual([-5, 0, 79, 80, 999].map((t) => frameAt(clip([80], dir, loop), t)), [0, 0, 0, 0, 0], `${dir}, loop ${loop}`);
  }
});

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", r: "#cc3333", b: "#3355cc" })
`;
// a dot a step right each frame, the frames 100, 50 and 200 ms long
const dot = (name: string, opts: string) => `anim("${name}", { w: 4, h: 1, pivot: [0, 0]${opts} }, ${UNEVEN.map((ms, x) => `frame({ ms: ${ms} }, px(${x}, 0, "g"))`).join(", ")})\n`;
const ANIMS =
  dot("pp_once", ', dir: "pingpong", loop: false') +
  dot("rev", ', dir: "reverse"') +
  dot("rev_once", ', dir: "reverse", loop: false') +
  dot("pp", ', dir: "pingpong"') +
  dot("fw_once", ", loop: false") +
  // 800 ms of a still px at the right end, for the tracks to play beside
  `anim("long", { w: 4, h: 1, pivot: [0, 0], loop: false }, ${Array.from({ length: 8 }, () => `frame({ ms: 100 }, px(3, 0, "k"))`).join(", ")})\n`;

async function drawn(art: string, names: string[]): Promise<Record<string, [string[], number[]]>> {
  const { project } = await load({ "art.dgpx.js": HEAD + ANIMS + art });
  try {
    const r = new Renderer(project);
    return Object.fromEntries(
      names.map((n) => {
        const b = r.build(n);
        return [n, [b.frames.map((f) => Array.from(f.data, (v) => r.keys[v - 1] ?? ".").join("")), b.durations]];
      }),
    );
  } finally {
    project.dispose();
  }
}

test("a track plays its asset in its dir on its own clock: held once played, not there before it starts, round again when it repeats", async () => {
  const art = `anim("a", { tracks: ["long", "pp_once"] })
anim("b", { tracks: ["long", { asset: "rev", lag: 60 }] })
anim("c", { tracks: ["long", { asset: "rev_once", at: 100 }] })
anim("d", { tracks: ["long", { asset: "fw_once", lag: 60 }] })
anim("e", { tracks: ["long", { asset: "pp", at: 130, until: 700 }] })
anim("f", { tracks: ["long", { asset: "rev_once", show: [150, 420] }] })
anim("g", { tracks: ["long", "rev_once"] })
`;
  const t = await drawn(art, ["a", "b", "c", "d", "e", "f", "g"]);
  // a one-shot pingpong, there and back, then held on the frame it ends on (its frame 1) while the other track goes on
  assert.deepEqual(t.a, [["g..k", ".g.k", "..gk", ".g.k"], [100, 50, 200, 450]]);
  // a late loop in reverse is already going when the anim starts: 60 ms before its own 0 it is on its frame 0, the last it plays
  assert.deepEqual(t.b, [["g..k", "..gk", ".g.k", "g..k", "..gk", "g..k", "..gk", ".g.k", "g..k"], [60, 200, 140, 100, 160, 100, 200, 50, 40]]);
  // a timed one-shot in reverse: nothing before it starts, its frames from the last, gone when it has played
  assert.deepEqual(t.c, [["...k", "..gk", ".g.k", "g..k", "...k"], [100, 200, 50, 100, 350]]);
  // a late one-shot is not there before its own 0, and holds its last frame
  assert.deepEqual(t.d, [["...k", "g..k", ".g.k", "..gk"], [60, 100, 140, 500]]);
  // a timed loop with an until goes round again, cut where the until falls
  assert.deepEqual(t.e, [["...k", "g..k", ".g.k", "..gk", ".g.k", "g..k", ".g.k", "..gk", "...k"], [130, 100, 50, 200, 50, 100, 50, 20, 100]]);
  // shown for a while only, its frames running from the anim's start
  assert.deepEqual(t.f, [["...k", "..gk", ".g.k", "g..k", "...k"], [150, 50, 50, 170, 380]]);
  // a plain one-shot in reverse holds its first frame, where it ends
  assert.deepEqual(t.g, [["..gk", ".g.k", "g..k"], [200, 50, 550]]);
});

test("a scene's clock reads a placed anim in its dir: an offset before its start goes round a loop and waits on a one-shot's first frame played", async () => {
  const art = `scene("s_rev", { w: 4, h: 1, fps: 20, frames: 9 }, place("rev", 0, 0))
scene("s_rev_early", { w: 4, h: 1, fps: 20, frames: 9 }, place("rev", 0, 0, { offset: -50 }))
scene("s_once_early", { w: 4, h: 1, fps: 20, frames: 9 }, place("rev_once", 0, 0, { offset: -120 }))
scene("s_pp_once", { w: 4, h: 1, fps: 20, frames: 10 }, place("pp_once", 0, 0))
scene("s_pp", { w: 4, h: 1, fps: 20 }, place("pp", 0, 0))
`;
  const s = await drawn(art, ["s_rev", "s_rev_early", "s_once_early", "s_pp_once", "s_pp"]);
  const each50 = (n: number) => Array.from({ length: n }, () => 50);
  assert.deepEqual(s.s_rev, [["..g.", "..g.", "..g.", "..g.", ".g..", "g...", "g...", "..g.", "..g."], each50(9)]);
  assert.deepEqual(s.s_rev_early, [["g...", "..g.", "..g.", "..g.", "..g.", ".g..", "g...", "g...", "..g."], each50(9)]);
  assert.deepEqual(s.s_once_early, [["..g.", "..g.", "..g.", "..g.", "..g.", "..g.", "..g.", ".g..", "g..."], each50(9)]);
  // played once there and back, then held on its frame 1
  assert.deepEqual(s.s_pp_once, [["g...", "g...", ".g..", "..g.", "..g.", "..g.", "..g.", ".g..", ".g..", ".g.."], each50(10)]);
  // by default as many frames as the pingpong takes there and back: 400 ms
  assert.deepEqual(s.s_pp, [["g...", "g...", ".g..", "..g.", "..g.", "..g.", "..g.", ".g.."], each50(8)]);
});

test("scan reads an anim's picture at the frame's time in its dir, a one-shot's held once it has played", async () => {
  const scan = (name: string, of: string) => `fx("${name}", { w: 4, h: 1, pivot: [0, 0], ms: [50, 50, 50, 50, 50, 50, 50, 50, 50, 50] }, (c) => c.scan("${of}", 0, 0, { keys: "r", rows: 10, ms: 3000, from: "left" }))\n`;
  const s = await drawn(scan("s1", "rev") + scan("s2", "rev_once") + scan("s3", "pp_once") + scan("s4", "pp"), ["s1", "s2", "s3", "s4"]);
  assert.deepEqual(s.s1, [["....", "..r.", ".r..", "r...", "..r."], [50, 150, 50, 100, 150]]);
  assert.deepEqual(s.s2, [["....", "..r.", ".r..", "r..."], [50, 150, 50, 250]]);
  assert.deepEqual(s.s3, [["....", "r...", ".r..", "..r.", ".r.."], [50, 50, 50, 200, 150]]);
  assert.deepEqual(s.s4, [["....", "r...", ".r..", "..r.", ".r..", "r..."], [50, 50, 50, 200, 50, 100]]);
});

// ---- an anim's options, as a drawn anim and an anim of tracks check them (one check of each option for both)

/** What building `asset` of this art fails with. */
async function failure(art: string, asset: string): Promise<{ code: string; message: string; hint?: string }> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    new Renderer(project).build(asset);
  } catch (e) {
    if (!(e instanceof DgpxError)) throw e;
    return { code: e.code, message: e.message, ...(e.hint !== undefined ? { hint: e.hint } : {}) };
  } finally {
    project.dispose();
  }
  throw new Error(`'${asset}' was built`);
}
const TWO = `frame(px(0, 0, "g")), frame(px(1, 0, "g"))`;
const LOOPING = `anim("round", { w: 2, h: 1, pivot: [0, 0] }, ${TWO})\n`;
const ONCE = `anim("once", { w: 2, h: 1, pivot: [0, 0], loop: false }, ${TWO})\n`;
/** A drawn anim, an fx and an anim of tracks with these options. */
const plain = (opts: string) => `${LOOPING}anim("a", { w: 2, h: 1, ${opts} }, ${TWO})\n`;
const effect = (opts: string) => `${LOOPING}fx("a", { w: 2, h: 1, pivot: [0, 0], ms: [40, 40], ${opts} }, (c) => c.px(c.frame, 0, "g"))\n`;
const tracked = (opts: string, track = "once") => `${LOOPING}${ONCE}anim("a", { tracks: ["${track}"], ${opts} })\n`;
const option = (message: string, hint?: string) => ({ code: "option", message, ...(hint !== undefined ? { hint } : {}) });

test("an anim's dir, loop, fps and pivot written wrong: the same words from a drawn anim and an anim of tracks", async () => {
  for (const [what, art] of [["drawn", plain], ["tracks", tracked]] as const) {
    assert.deepEqual(await failure(art('dir: "sideways"'), "a"), option('dir is "sideways"; it is "forward", "reverse" or "pingpong"'), what);
    assert.deepEqual(await failure(art("dir: 1"), "a"), option('dir is 1; it is "forward", "reverse" or "pingpong"'), what);
    assert.deepEqual(await failure(art("loop: 1"), "a"), option("loop is 1; it is true or false"), what);
    assert.deepEqual(await failure(art('loop: "no"'), "a"), option('loop is "no"; it is true or false'), what);
    assert.deepEqual(await failure(art("fps: 0"), "a"), option("fps is 0; it is a number above 0"), what);
    assert.deepEqual(await failure(art("fps: -8"), "a"), option("fps is -8; it is a number above 0"), what);
    assert.deepEqual(await failure(art('fps: "8"'), "a"), option('fps is "8"; it is a number above 0'), what);
    assert.deepEqual(await failure(art("pivot: [1]"), "a"), option('pivot is an array; it is "center", "bottom" or [x, y]'), what);
    assert.deepEqual(await failure(art('pivot: ["a", 2]'), "a"), option('pivot is an array; it is "center", "bottom" or [x, y]'), what);
    assert.deepEqual(await failure(art('pivot: "top"'), "a"), option('pivot is "top"; it is "center", "bottom" or [x, y]'), what);
    assert.deepEqual(await failure(art("pivot: 3"), "a"), option('pivot is 3; it is "center", "bottom" or [x, y]'), what);
  }
  // a scene's fps is said the same way
  assert.deepEqual(await failure(`${LOOPING}scene("a", { w: 2, h: 1, fps: 0 }, place("round", 0, 0))\n`, "a"), option("fps is 0; it is a number above 0"));
});

test("an anim's pivot as said: the middle, the bottom's middle, or a point, which an outline moves with the drawing", async () => {
  const pivots = async (art: string, names: string[]) => {
    const { project } = await load({ "art.dgpx.js": HEAD + art });
    try {
      const r = new Renderer(project);
      return names.map((n) => [r.build(n).pivot, r.build(n).pivotSpec]);
    } finally {
      project.dispose();
    }
  };
  const art =
    LOOPING +
    ONCE +
    `anim("c", { w: 3, h: 5, pivot: "center" }, ${TWO})\nanim("b", { w: 3, h: 5, pivot: "bottom" }, ${TWO})\nanim("p", { w: 3, h: 5, pivot: [1, 4.5] }, ${TWO})\n` +
    `anim("po", { w: 3, h: 5, pivot: [1, 4.5], outline: "k" }, ${TWO})\nanim("po8", { w: 3, h: 5, pivot: [1, 4.5], outline: "k", outline8: "r" }, ${TWO})\nanim("bo", { w: 3, h: 5, pivot: "bottom", outline: "k" }, ${TWO})\n` +
    `anim("tc", { tracks: ["once"], pivot: "center" })\nanim("tb", { tracks: ["once"], pivot: "bottom" })\nanim("tp", { tracks: ["once"], pivot: [1.5, 0] })\nanim("t", { tracks: ["once"] })\n`;
  assert.deepEqual(await pivots(art, ["c", "b", "p", "po", "po8", "bo", "tc", "tb", "tp", "t"]), [
    [{ x: 1.5, y: 2.5 }, "center"],
    [{ x: 1.5, y: 5 }, "bottom"],
    [{ x: 1, y: 4.5 }, [1, 4.5]],
    [{ x: 2, y: 5.5 }, [1, 4.5]],
    [{ x: 3, y: 6.5 }, [1, 4.5]],
    [{ x: 2.5, y: 7 }, "bottom"],
    [{ x: 1, y: 0.5 }, "center"],
    [{ x: 1, y: 1 }, "bottom"],
    [{ x: 1.5, y: 0 }, [1.5, 0]],
    [{ x: 0, y: 0 }, [0, 0]],
  ]);
});

test("an anim's next written wrong: each caller's own words for one that loops", async () => {
  const hint = "give it loop: false, or leave next out";
  for (const [what, art] of [["drawn", (o: string) => plain(`loop: false, ${o}`)], ["fx", effect], ["tracks", tracked]] as const) {
    assert.deepEqual(await failure(art("next: 3"), "a"), option("next is 3; it is the name of an asset"), what);
    assert.deepEqual(await failure(art("next: true"), "a"), option("next is true; it is the name of an asset"), what);
    assert.deepEqual(await failure(art('next: "rond"'), "a"), option("next is 'rond', which is not an asset"), what);
  }
  assert.deepEqual(await failure(plain('next: "round"'), "a"), option("next is 'round', but a loop has no end to go on from", hint));
  assert.deepEqual(await failure(effect('loop: true, next: "round"'), "a"), option("next is 'round', but a loop has no end to go on from", hint));
  assert.deepEqual(await failure(tracked('next: "round"', "round"), "a"), option("next is 'round', but this anim loops (a track in it repeats) and has no end to go on from", hint));
  assert.deepEqual(await failure(tracked('loop: true, next: "round"'), "a"), option("next is 'round', but this anim loops and has no end to go on from", hint));
});

test("two options written wrong: the first one checked is the one told, in each caller's own order", async () => {
  const told = async (art: string) => (await failure(art, "a")).message.split(" ")[0];
  // a drawn anim: fps, then (once its frames are drawn) pivot, dir, loop, hits and marks, next, rest
  assert.equal(await told(plain('fps: 0, dir: "x"')), "fps");
  assert.equal(await told(plain("fps: 0, pivot: 3")), "fps");
  assert.equal(await told(plain('pivot: 3, dir: "x"')), "pivot");
  assert.equal(await told(plain('dir: "x", loop: 1')), "dir");
  assert.equal(await told(plain("loop: 1, next: 3")), "loop");
  assert.equal(await told(plain('dir: "reverse", loop: 1, marks: { cancel: 1 }')), "loop");
  assert.equal(await told(plain('dir: "reverse", next: 3, marks: { cancel: 1 }')), "hits");
  assert.equal(await told(plain("loop: false, next: 3, rest: -1")), "next");
  assert.equal(await told(plain("loop: false, rest: -1")), "rest");
  // an anim of tracks: dir, loop, fps, then its tracks, next, pivot, rest
  assert.equal(await told(tracked('dir: "x", loop: 1, fps: 0')), "dir");
  assert.equal(await told(tracked("loop: 1, fps: 0")), "loop");
  assert.equal(await told(tracked("fps: 0, pivot: 3")), "fps");
  assert.equal(await told(`${LOOPING}${ONCE}anim("a", { tracks: ["nope"], fps: 0 })\n`), "fps");
  assert.equal(await told(`${LOOPING}${ONCE}anim("a", { tracks: ["nope"], next: 3, pivot: 3 })\n`), "track");
  assert.equal(await told(tracked("next: 3, pivot: 3, rest: -1")), "next");
  assert.equal(await told(tracked("pivot: 3, rest: -1")), "pivot");
  assert.equal(await told(tracked("rest: -1")), "rest");
});
