// A track's as in steps, [[keys, ms], ...], one after another; a particle's to as a function of the ms it is drawn at, which may
// read the figures' points.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", b: "#3366ff", w: "#ffffff" })
`;
/** The anim's frames as px and times, to compare two ways of writing it. */
async function frames(art: string, name = "t"): Promise<{ px: number[][]; ms: number[] }> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const b = new Renderer(project).build(name);
    return { px: b.frames.map((f) => [...f.data]), ms: b.durations };
  } finally {
    project.dispose();
  }
}
/** Each frame's px of key g (2), as "x,y". */
async function greens(art: string, name = "t"): Promise<string[]> {
  return (await frames(art, name)).px.map((f) => f.flatMap((v, n) => (v === 2 ? [`${n % 16},${Math.floor(n / 16)}`] : [])).join(" "));
}

// ---- as in steps

// a body of two 100 ms frames, a different shape on each
const BOX = `fx("box", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true }, (c) => c.rect(2, 2, 3 + c.frame, 5, "k"))
`;
const scene = (tracks: string) => `anim("t", { loop: false, tracks: [${tracks}] })\n`;

test("as in steps draws what a track for each step draws: from its show's start, each for its ms, then it shows no more", async () => {
  const body = `{ asset: "box", until: 200 }`;
  // with show: from show's from, and no further than its to
  assert.deepEqual(await frames(BOX + scene(`${body}, { asset: "box", at: 0, show: [40, 160], as: [["g", 40], ["b", 40]] }`)),
    await frames(BOX + scene(`${body}, { asset: "box", at: 0, as: "g", show: [40, 80] }, { asset: "box", at: 0, as: "b", show: [80, 120] }`)));
  assert.deepEqual(await frames(BOX + scene(`${body}, { asset: "box", at: 0, show: [0, 60], as: [["g", 40], ["wgb", 100]] }`)),
    await frames(BOX + scene(`${body}, { asset: "box", at: 0, as: "g", show: [0, 40] }, { asset: "box", at: 0, as: "wgb", show: [40, 60] }`)));
  // without show: from its start (at)
  assert.deepEqual(await frames(BOX + scene(`${body}, { asset: "box", at: 60, as: [["g", 50], ["b", 50]] }`)),
    await frames(BOX + scene(`${body}, { asset: "box", at: 60, as: "g", show: [60, 110] }, { asset: "box", at: 60, as: "b", show: [110, 160] }`)));
  // as many steps as given
  assert.deepEqual(await frames(BOX + scene(`${body}, { asset: "box", at: 0, show: [20, 200], as: [["w", 40], ["g", 40], ["wgb", 40], ["b", 40]] }`)),
    await frames(BOX + scene(`${body}, { asset: "box", at: 0, as: "w", show: [20, 60] }, { asset: "box", at: 0, as: "g", show: [60, 100] }, { asset: "box", at: 0, as: "wgb", show: [100, 140] }, { asset: "box", at: 0, as: "b", show: [140, 180] }`)));
  // a step past its show's end is not made at all
  assert.deepEqual(await frames(BOX + scene(`${body}, { asset: "box", at: 0, show: [0, 40], as: [["g", 40], ["b", 40]] }`)),
    await frames(BOX + scene(`${body}, { asset: "box", at: 0, as: "g", show: [0, 40] }`)));
});

test("as in steps starts when the track first shows and goes no longer than it plays: until, lag, a one-shot's end, a sprite", async () => {
  const body = `{ asset: "box", until: 300 }`;
  // until cuts them, and a step from there on isn't made
  assert.deepEqual(await frames(BOX + scene(`${body}, { asset: "box", at: 0, until: 60, as: [["g", 40], ["b", 40], ["w", 40]] }`)),
    await frames(BOX + scene(`${body}, { asset: "box", at: 0, until: 60, as: "g", show: [0, 40] }, { asset: "box", at: 0, until: 60, as: "b", show: [40, 60] }`)));
  // an at after its show's from: from the at
  assert.deepEqual(await frames(BOX + scene(`${body}, { asset: "box", at: 50, show: [0, 200], as: [["g", 40], ["b", 40]] }`)),
    await frames(BOX + scene(`${body}, { asset: "box", at: 50, as: "g", show: [50, 90] }, { asset: "box", at: 50, as: "b", show: [90, 130] }`)));
  // lag: that much later
  assert.deepEqual(await frames(BOX + scene(`${body}, { asset: "box", at: 0, lag: 60, as: [["g", 40], ["b", 40]] }`)),
    await frames(BOX + scene(`${body}, { asset: "box", at: 0, lag: 60, as: "g", show: [60, 100] }, { asset: "box", at: 0, lag: 60, as: "b", show: [100, 140] }`)));
  // a one-shot ends by its own length: a step past that is left out, and if all are, it is told
  const ONCE = `fx("once", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, (c) => c.rect(2, 2, 3 + c.frame, 5, "k"))\n`;
  assert.deepEqual(await frames(BOX + ONCE + scene(`${body}, { asset: "once", at: 0, as: [["g", 150], ["b", 50], ["w", 100]] }`)),
    await frames(BOX + ONCE + scene(`${body}, { asset: "once", at: 0, as: "g", show: [0, 150] }, { asset: "once", at: 0, as: "b", show: [150, 200] }`)));
  await assert.rejects(frames(BOX + ONCE + scene(`${body}, { asset: "once", at: 0, show: [200, 300], as: [["g", 40]] }`)), /track 'once': none of its as steps shows: it plays from 0 to 200/);
  // a sprite (one frame) takes each step's at and until, as it takes no show
  const DOT = `fx("dot", { w: 16, h: 16, pivot: [0, 0], ms: [100] }, (c) => c.rect(5, 5, 2, 2, "k"))\n`;
  assert.deepEqual(await frames(BOX + DOT + scene(`${body}, { asset: "dot", at: 40, until: 160, as: [["g", 40], ["b", 40]] }`)),
    await frames(BOX + DOT + scene(`${body}, { asset: "dot", at: 40, until: 80, as: "g" }, { asset: "dot", at: 80, until: 120, as: "b" }`)));
  assert.deepEqual(await frames(BOX + DOT + scene(`${body}, { asset: "dot", at: 40, until: 100, as: [["g", 40], ["b", 40]] }`)),
    await frames(BOX + DOT + scene(`${body}, { asset: "dot", at: 40, until: 80, as: "g" }, { asset: "dot", at: 80, until: 100, as: "b" }`)));
});

test("as in steps: what isn't a step, a name, a show that isn't one and a key that isn't the palette's are told", async () => {
  const on = (as: string, more = "") => BOX + scene(`{ asset: "box", until: 200 }, { asset: "box", at: 0, as: ${as}${more} }`);
  await assert.rejects(frames(on(`[]`)), /track 'box': as is an array; it is a palette key, several from dark to light, or steps one after another: \[\["w", 40\], \["w", 40, 0\.5\]\], keys, whole ms and a fade if it has its own/);
  await assert.rejects(frames(on(`[["g"]]`)), /track 'box': as is an array; .*keys, whole ms and a fade if it has its own/);
  await assert.rejects(frames(on(`[["g", 0]]`)), /track 'box': as is an array; .*keys, whole ms and a fade if it has its own/);
  await assert.rejects(frames(on(`[["g", 40.5]]`)), /track 'box': as is an array; .*keys, whole ms and a fade if it has its own/);
  await assert.rejects(frames(on(`[["g", 40]]`, `, name: "one"`)), /track 'box': its as steps make a track of each step, and a name is one track's/);
  await assert.rejects(frames(on(`[["g", 40]]`, `, show: [40]`)), /track 'box': show is an array; it is \[from, to\] in whole ms, on the anim's clock/);
  await assert.rejects(frames(on(`[["g", 40], ["z", 40]]`)), /track 'box': as is "z"; it is a palette key, or several from dark to light/);
});

// ---- a particle's to as a function

// two stand-ins: the right one's hand at x 12 on its first frame, x 13 on its second
const MEN = `fx("left", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[3, 5]] } }, (c) => c.rect(2, 2, 1, 7, "k"))
fx("right", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[12, 6], [13, 6]] } }, (c) => c.rect(12, 2, 1, 7, "k"))
`;
const BOTH = `{ asset: "left", until: 200 }, { asset: "right", until: 200 }`;
// one particle from the bottom left, still but for its to, almost there by the second frame
const SEEK = (to: string, more = "") => `fx("seek", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, burst({ n: 1, from: [2, 14], speed: 0, life: 101, keys: "g", to: ${to}${more} }))\n`;

test("a particle's to may be a function of the ms it is drawn at: it goes where that is then, a figure's point read as from reads it", async () => {
  // the hand moves on to x 13: at the second frame the particle is almost there, where a fixed to of the first hand leaves it at 12
  assert.deepEqual(await greens(MEN + SEEK(`(ms, point) => point("nearHand", ms, "right")`) + scene(`${BOTH}, "seek"`)), ["2,14", "13,6"]);
  assert.deepEqual(await greens(MEN + SEEK(`[12, 6]`) + scene(`${BOTH}, "seek"`)), ["2,14", "12,6"]);
  // the last figure before it, as c.point
  assert.deepEqual(await greens(MEN + SEEK(`(ms, point) => point("nearHand")`) + scene(`${BOTH}, "seek"`)), ["2,14", "13,6"]);
  // where the point isn't there, it isn't drawn: built alone, or once the figure is gone
  assert.deepEqual(await greens(MEN + SEEK(`(ms, point) => point("nearHand", ms, "right")`) + scene(BOTH), "seek"), ["", ""]);
  assert.deepEqual(await greens(MEN + SEEK(`(ms, point) => point("nearHand", ms, "right")`) + scene(`{ asset: "left", until: 200 }, { asset: "right", until: 100 }, "seek"`)), ["2,14", ""]);
  // one that arrives (born its life before then) reads where it goes at its own age
  assert.deepEqual(await greens(MEN + SEEK(`(ms, point) => point("nearHand", ms, "right")`, ", arrive: 101") + scene(`${BOTH}, "seek"`)), ["2,14", "13,6"]);
  // drawn on two tracks, each with its own figure before it: each goes to its own
  assert.deepEqual(await greens(MEN + SEEK(`(ms, point) => point("nearHand")`) + scene(`{ asset: "left", until: 200 }, "seek", { asset: "right", until: 200 }, "seek"`)), ["2,14", "3,5 13,6"]);
});

test("where a to function's point isn't there, nothing is drawn: what a particle leaves and a density's too", async () => {
  // built alone: no hand to go to
  const alone = (more: string) => greens(MEN + SEEK(`(ms, point) => point("nearHand", ms, "right")`, more) + scene(BOTH), "seek");
  assert.deepEqual(await alone(`, then: { n: 2, speed: 20, life: 40, keys: "g" }`), ["", ""]);
  // one that has ended by the second frame, where it would leave them
  assert.deepEqual(await alone(`, life: 50, then: { n: 2, speed: 20, life: 80, keys: "g" }`), ["", ""]);
  assert.deepEqual(await alone(`, draw: "density", size: [2, 3]`), ["", ""]);
});

test("a to function that doesn't move draws as the same fixed to: curl, a stream and what they leave too", async () => {
  const STREAM = (to: string) => `fx("s", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40, 40, 40, 40, 40] }, emit({ rate: 60, at: 0, until: 200, seed: 3, from: [2, 2], spread: [2, 2], angle: [0, 90], speed: [20, 60], life: [80, 160], to: ${to}, curl: 0.6, draw: "streak", keys: "kgb", then: { n: 2, speed: 30, life: 40, keys: "w" } }))
`;
  assert.deepEqual(await frames(STREAM(`() => [12, 11]`), "s"), await frames(STREAM(`[12, 11]`), "s"));
});

test("a to function is read on the fx's clock: in a loop as it wraps, and what a particle leaves not before it ends", async () => {
  // a function that can't be read past 200 ms, the fx's length
  const until200 = `(t) => (t >= 200 ? "past " + t : [12, 2])`;
  const LOOP = `fx("s", { w: 16, h: 16, pivot: [0, 0], ms: [50, 50, 50, 50], loop: true }, emit({ rate: 20, at: 0, until: 200, seed: 2, from: [2, 14], life: 150, keys: "g", to: ${until200} }))\n`;
  assert.equal((await frames(LOOP, "s")).px.length, 4);
  // in the loop, one born late shows at its start again, going where to is then: the same place as a fixed to
  assert.deepEqual(await frames(LOOP, "s"), await frames(LOOP.replace(until200, "[12, 2]"), "s"));
  const LONG = `fx("s", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, burst({ n: 1, from: [2, 14], life: 300, keys: "g", to: ${until200}, then: { n: 1, life: 40, keys: "w" } }))\n`;
  assert.equal((await frames(LONG, "s")).px.length, 2);
});

test("a to function that gives what isn't a place, and one in then, are told", async () => {
  await assert.rejects(greens(MEN + SEEK(`() => "here"`) + scene(`${BOTH}, "seek"`)), /a particle's to function gave "here" at 0 ms; it gives \[x, y\]/);
  await assert.rejects(greens(MEN + SEEK(`() => undefined`) + scene(`${BOTH}, "seek"`)), /a particle's to function gave .*undefined at 0 ms; it gives \[x, y\], or undefined only where a point it read isn't there/);
  await assert.rejects(greens(MEN + SEEK(`[12, 6]`, `, then: { n: 1, life: 40, keys: "g", to: () => [1, 1] }`) + scene(`${BOTH}, "seek"`)), /then\.to is a function/);
  await assert.rejects(greens(MEN + SEEK(`"there"`) + scene(`${BOTH}, "seek"`)), /to is "there"; it is \[x, y\], or a function of the ms a particle is drawn at that gives \[x, y\]/);
});
