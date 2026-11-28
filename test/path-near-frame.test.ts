// A track's x, y or below path is read at each frame's start; a change gets a frame of its own unless another frame starts within
// FRAME_MIN_MS. One falling just after a frame start, with none starting soon after, is read by the frame before it, so it shows
// on time.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", a: "#333333", b: "#666666", g: "#4c8a44" })
sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))
`;
// a wall whose frames start at 0 and 70 ms (and more): the dot's path changes at 75 ms, read at its 80 ms step
const wall = (ms: number[]) => `anim("w", { w: 8, h: 2, pivot: [0, 0], loop: false }, ${ms.map((m, k) => `frame({ ms: ${m} }, rect(0, 0, 1, 1, "${"ab"[k % 2]}"))`).join(", ")})\n`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
/** Where the dot (key k) is in each frame, and when each frame starts. */
const dots = (r: Renderer) => {
  const b = r.build("t");
  let s = 0;
  return b.frames.map((f, k) => {
    const at = [...f.data].indexOf(1);
    const out = { s, x: at % f.w, y: Math.floor(at / f.w) };
    s += b.durations[k];
    return out;
  });
};

test("a change on a path just after a frame starts, with no frame soon after it, is read by that frame", async () => {
  // before: the frame from 70 ms read the dot at x 2, and nothing after it showed x 6
  const x = await built(wall([70, 200]) + `anim("t", { loop: false, tracks: ["w", { asset: "dot", x: (t) => (t < 75 ? 2 : 6), y: 1 }] })\n`, dots);
  assert.deepEqual(x, [{ s: 0, x: 2, y: 1 }, { s: 70, x: 6, y: 1 }]);
  // a frame starting soon after it (85 ms) shows it, as before: the one from 70 ms keeps x 2
  const soon = await built(wall([70, 15, 185]) + `anim("t", { loop: false, tracks: ["w", { asset: "dot", x: (t) => (t < 75 ? 2 : 6), y: 1 }] })\n`, dots);
  assert.deepEqual(soon, [{ s: 0, x: 2, y: 1 }, { s: 70, x: 2, y: 1 }, { s: 85, x: 6, y: 1 }]);
  // a change with a frame of its own is as before
  const own = await built(wall([30, 240]) + `anim("t", { loop: false, tracks: ["w", { asset: "dot", x: (t) => (t < 75 ? 2 : 6), y: 1 }] })\n`, dots);
  assert.deepEqual(own, [{ s: 0, x: 2, y: 1 }, { s: 30, x: 2, y: 1 }, { s: 80, x: 6, y: 1 }]);
});

test("one row of below is read the same way, and a tracksOnly sheet plays it back", async () => {
  // the green wall's lower row only, from 75 ms (row 1 from the anim's top): before, it stayed whole
  const BELOW = `anim("t", { loop: false, tracks: ["w", { asset: "w", as: "g", below: (t) => (t < 75 ? 0 : 1) }] })\n`;
  const rows = await built(wall([70, 200]).replace('rect(0, 0, 1, 1, "a")', 'rect(0, 0, 1, 2, "a")').replace('rect(0, 0, 1, 1, "b")', 'rect(0, 0, 1, 2, "b")') + BELOW, (r) => r.build("t").frames.map((f) => [f.data[0], f.data[8]]));
  // keys: k 1, a 2, b 3, g 4; the wall's second frame is b
  assert.deepEqual(rows, [[4, 4], [3, 4]]);
  const problems = await built(wall([70, 200]) + `anim("t", { loop: false, tracks: ["w", { asset: "dot", x: (t) => (t < 75 ? 2 : 6), y: 1 }] })\nsheet("s", ["t"], { tracksOnly: true })\n`, (r) => {
    const { image, json, extra } = packSheet(r.project.sheets.get("s")!, r, 32);
    return verifySheet(r, "s", json, encodePng(image, [...r.colors(), ...extra]));
  });
  assert.deepEqual(problems, []);
});

test("pulled: x, y beside a below of the column, and a change whose next frame is where the track ends", async () => {
  const columns = await built(wall([70, 200]) + `anim("t", { loop: false, tracks: ["w", { asset: "dot", x: (t) => (t < 75 ? 2 : 6), y: 1, as: "k", below: (t, T, x) => 0 }] })\n`, dots);
  assert.deepEqual(columns.map((d) => d.x), [2, 6]);
  // it ends at 90: that frame start is not one that shows it
  const ends = await built(wall([70, 200]) + `anim("t", { loop: false, tracks: ["w", { asset: "dot", x: (t) => (t < 75 ? 2 : 6), y: 1, at: 0, until: 90 }] })\n`, dots);
  assert.deepEqual(ends.slice(0, 2), [{ s: 0, x: 2, y: 1 }, { s: 70, x: 6, y: 1 }]);
});

test("not pulled: a lagged track, a c.point scene's figure; no frame in the last 20 ms", async () => {
  // lagged, its picture changes with its place and has no frame either: the two stay together, as before
  const lag = await built(wall([70, 200]) + `anim("m", { w: 1, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 35 }, px(0, 0, "k")), frame({ ms: 300 }, px(0, 0, "g")))
anim("t", { loop: false, tracks: ["w", { asset: "m", lag: 40, x: (t) => (t < 35 ? 2 : 6), y: 1 }] })\n`, dots);
  assert.deepEqual(lag.find((d) => d.s === 70)?.x, 2);
  // a figure a c.point fx reads stays where the fx was drawn with it
  const FIG = `fx("man", { w: 4, h: 2, pivot: [0, 0], ms: [270], figure: true, points: { nearHand: [[0, 0]] } }, (c) => c.px(0, 1, "k"))
fx("beam", { w: 8, h: 2, pivot: [0, 0], ms: [70, 200] }, (c) => { const p = c.point("nearHand"); if (p) c.px(p[0], 0, "g") })
anim("t", { w: 8, h: 2, loop: false, tracks: [{ asset: "man", x: (t) => (t < 75 ? 0 : 6), y: 0 }, "beam"] })\n`;
  const handOn = await built(FIG, (r) => r.build("t").frames.map((f) => [[...f.data].indexOf(1) % f.w, [...f.data].indexOf(4) % f.w]));
  assert.ok(handOn.every(([body, beam]) => body === beam), JSON.stringify(handOn));
  // a change 5 ms before the end makes no 5 ms frame: the end counts as a frame start
  const last = await built(wall([50, 35]) + `anim("t", { loop: false, tracks: ["w", { asset: "dot", x: (t) => (t < 75 ? 2 : 6), y: 1 }] })\n`, (r) => r.build("t").durations);
  assert.deepEqual(last, [50, 35]);
});
