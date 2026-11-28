// A streak of a set length (long: px behind its head) and with keys along it (tail); an as step with a fade of its own; undefined
// told as undefined.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", b: "#3366ff", w: "#ffffff" })
`;
const KEYS = " kgbw";
/** The anim's frames as px and times, to compare two ways of writing it. */
async function frames(art: string, name: string): Promise<{ px: number[][]; ms: number[] }> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const b = new Renderer(project).build(name);
    return { px: b.frames.map((f) => [...f.data]), ms: b.durations };
  } finally {
    project.dispose();
  }
}
/** Row 8 of each frame as keys, "." for clear. */
async function row8(art: string, name = "s"): Promise<string[]> {
  return (await frames(art, name)).px.map((f) => f.slice(8 * 16, 9 * 16).map((v) => (v ? KEYS[v] : ".")).join(""));
}
// one particle going right at 100 px a second along row 8, seen as it is born, 10 ms on and 100 ms on
const RUN = (more: string) => `fx("s", { w: 16, h: 16, pivot: [0, 0], ms: [10, 90, 100] }, burst({ n: 1, from: [2, 8], angle: 0, speed: 100, life: 300, draw: "streak", keys: "g"${more} }))\n`;

test("a streak's long sets its px behind its head, whatever its speed, and no more than the way it has come; tail keys them", async () => {
  // born, it is its head alone; 10 ms on it has come a px; 100 ms on, 5 px behind it
  assert.deepEqual(await row8(RUN(`, long: 5`)), ["..g.............", "..gg............", ".......gggggg..."]);
  // without long, as far as it went in its last 30 ms
  assert.deepEqual(await row8(RUN(``)), ["..g.............", "..gg............", ".........gggg..."]);
  // tail: the px behind its head, nearest first, the last for the rest
  assert.deepEqual(await row8(RUN(`, long: 5, tail: "bw"`)), ["..g.............", "..bg............", ".......wwwwbg..."]);
  assert.deepEqual(await row8(RUN(`, tail: "bwk"`)), ["..g.............", "..bg............", ".........kwbg..."]);
  // going aslant, a px behind may round onto its head: the head keeps its own key
  const ASLANT = `fx("s", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, burst({ n: 1, from: [2.33, 2.33], angle: 45, speed: 100, life: 300, draw: "streak", long: 3, keys: "g", tail: "b" }))\n`;
  assert.equal((await frames(ASLANT, "s")).px[1][9 * 16 + 9], 2);
  // fading, it gets shorter, as a streak does
  const faded = await row8(RUN(`, long: 5, life: 120, fade: 0.5`));
  assert.ok(faded[2].replaceAll(".", "").length < 6, faded[2]);
  // shortened from the way it has come where that is less than long: 6 px come, half faded, 3 px behind its head
  const FADING = `fx("s", { w: 16, h: 16, pivot: [0, 0], ms: [60, 40] }, burst({ n: 1, from: [2, 8], angle: 0, speed: 100, life: 80, fade: 0.5, draw: "streak", long: 8, keys: "g" }))\n`;
  assert.deepEqual((await row8(FADING))[1], ".....gggg.......");
});

test("a long streak counts its px as cells, aslant too; doesn't reach past where it was born; doesn't ask a moving to at its birth", async () => {
  // aslant: the px behind its head takes the tail's first key on every frame, and it is as long throughout
  const ASLANT = `fx("s", { w: 16, h: 16, pivot: [0, 0], ms: Array(12).fill(20) }, burst({ n: 1, from: [1, 1], angle: 45, speed: 60, life: 400, draw: "streak", long: 4, keys: "g", tail: "bw" }))\n`;
  const { px } = await frames(ASLANT, "s");
  for (const [k, f] of px.entries()) {
    const at = (key: number) => f.flatMap((v, n) => (v === key ? [n] : []));
    const [head] = at(2);
    if (k >= 5) assert.equal(f[head - 17], 3, `frame ${k}: the px behind the head`);
    if (k >= 5) assert.equal(at(3).length + at(4).length, 4, `frame ${k}: 4 px behind the head`);
  }
  // half a px on, its px behind rounds onto its head: the head keeps its own key
  assert.deepEqual((await row8(`fx("s", { w: 16, h: 16, pivot: [0, 0], ms: [5, 95] }, burst({ n: 1, from: [2.9, 8], angle: 0, speed: 100, life: 300, draw: "streak", long: 3, keys: "g", tail: "b" }))\n`))[1], "...g............");
  // born at 1.6 (its cell 2), 1.5 px on: back to cell 2, not past it
  assert.deepEqual((await row8(`fx("s", { w: 16, h: 16, pivot: [0, 0], ms: [15, 85] }, burst({ n: 1, from: [1.6, 8], angle: 0, speed: 100, life: 300, draw: "streak", long: 5, keys: "g" }))\n`))[1], "..gg............");
  // a moving to whose point isn't there at its birth: still a streak once it is
  const MEN = `fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { hand: [[14, 8]] } }, (c) => c.rect(14, 2, 1, 7, "k"))\n`;
  const SEEK = `fx("seek", { w: 16, h: 16, pivot: [0, 0], ms: [60, 90, 50] }, burst({ n: 1, from: [2, 8], speed: 0, life: 300, draw: "streak", long: 4, keys: "g", tail: "b", to: (t, point) => point("hand", t, "man") }))\n`;
  const seen = await row8(MEN + SEEK + `anim("t", { loop: false, tracks: [{ asset: "man", at: 50, until: 200 }, "seek"] })\n`, "t");
  assert.match(seen[2], /b+g/);
  // one that arrives, born before 0: nothing asked there
  await frames(`fx("s", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, burst({ n: 1, from: [2, 8], arrive: 200, life: 300, draw: "streak", long: 4, keys: "g", to: (t) => { if (t < 0) throw new Error("asked at " + t); return [14, 8] } }))\n`, "s");
});

test("long and tail are a streak's: elsewhere, or what they can't be, are told", async () => {
  const on = (more: string, draw = "streak") => row8(RUN(`, ${more}`).replace(`draw: "streak"`, `draw: "${draw}"`));
  await assert.rejects(on(`long: 3`, "dot"), /long is a streak's; draw is "dot"/);
  await assert.rejects(on(`tail: "b"`, "dot"), /tail is a streak's; draw is "dot"/);
  await assert.rejects(on(`long: 0`), /long is 0; it is a streak's whole px behind its head, 1 or more/);
  await assert.rejects(on(`long: 2.5`), /long is 2\.5; it is a streak's whole px behind its head, 1 or more/);
  await assert.rejects(on(`tail: "z"`), /'z' in "z" is not a palette key/);
  // what one leaves may be a streak of its own length too
  assert.equal((await on(`then: { n: 1, speed: 0, life: 40, draw: "streak", long: 2, keys: "w" }`)).length, 3);
  await assert.rejects(on(`then: { n: 1, life: 40, long: 2, keys: "w" }`), /then\.long is a streak's; draw is "dot"/);
});

// a body of two 100 ms frames
const BOX = `fx("box", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true }, (c) => c.rect(2, 2, 3 + c.frame, 5, "k"))
`;
const scene = (tracks: string) => `anim("t", { loop: false, tracks: [{ asset: "box", until: 200 }, ${tracks}] })\n`;

test("an as step may have a fade of its own, in place of the track's", async () => {
  assert.deepEqual(await frames(BOX + scene(`{ asset: "box", at: 0, as: [["w", 40], ["w", 40, 0.5]] }`), "t"),
    await frames(BOX + scene(`{ asset: "box", at: 0, as: "w", show: [0, 40] }, { asset: "box", at: 0, as: "w", fade: 0.5, show: [40, 80] }`), "t"));
  assert.deepEqual(await frames(BOX + scene(`{ asset: "box", at: 0, fade: 0.25, as: [["w", 40], ["g", 40, 0.75]] }`), "t"),
    await frames(BOX + scene(`{ asset: "box", at: 0, fade: 0.25, as: "w", show: [0, 40] }, { asset: "box", at: 0, as: "g", fade: 0.75, show: [40, 80] }`), "t"));
  await assert.rejects(frames(BOX + scene(`{ asset: "box", at: 0, as: [["w", 40, 1]] }`), "t"), /as is an array; .*keys, whole ms and a fade if it has its own/);
  await assert.rejects(frames(BOX + scene(`{ asset: "box", at: 0, as: [["w", 40, "half"]] }`), "t"), /as is an array; .*keys, whole ms and a fade if it has its own/);
  await assert.rejects(frames(BOX + scene(`{ asset: "box", at: 0, as: [["w", 40, "0.5"]] }`), "t"), /as is an array; .*keys, whole ms and a fade if it has its own/);
});

test("a function's undefined is told as undefined", async () => {
  const SPARK = `fx("spark", { w: 16, h: 16, pivot: [0, 0], ms: [100] }, burst({ n: 1, from: (ms, point) => undefined, life: 100, keys: "g" }))\n`;
  await assert.rejects(frames(SPARK, "spark"), /a particle's from function gave undefined at 0 ms/);
});
