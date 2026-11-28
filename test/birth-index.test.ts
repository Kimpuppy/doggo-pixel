// A particle's from function gets its birth order (from 0) as a third argument, so a file can place particles in turn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { asDrawn, load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44" })
`;

/** The last frame's columns of key k on row y, built from the art. */
async function ks(art: string, y: number): Promise<number[]> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    const frames = asDrawn(r.build("b")).map((f) => ascii(f, r.keys).split(/\r?\n/));
    return [...frames[frames.length - 1][y]].flatMap((ch, x) => (ch === "k" ? [x] : []));
  } finally {
    project.dispose();
  }
}
const even = (n: number, step: number, from = 0) => Array.from({ length: n }, (_, i) => from + i * step);

test("an emit's from gets each particle's place in the order they are born, 0 up", async () => {
  // 20 still dots over a second, each at 2 px times its index: every other px of the row, none twice
  assert.deepEqual(await ks(`fx("b", { w: 40, h: 5, pivot: [0, 0], ms: [1000, 100] }, emit({ rate: 20, until: 1000, from: (t, point, i) => [i * 2, 2], life: 5000, keys: "k" }))\n`, 2), even(20, 2));
  // in a function item too
  assert.deepEqual(await ks(`fx("b", { w: 40, h: 5, pivot: [0, 0], ms: [1000, 100] }, (c) => c.emit({ rate: 20, until: 1000, from: (t, point, i) => [i * 2, 3], life: 5000, keys: "k", seed: 1 }))\n`, 3), even(20, 2));
  // the order is the births' own: those born before 500 ms (row 1) are the first of them, the rest (row 3) the last. About ten each,
  // not just ten: with this seed the tenth is born at 499.84 ms, rounded to 500, the very thing working the index out from t trips on
  const halves = `fx("b", { w: 40, h: 5, pivot: [0, 0], ms: [1000, 100] }, emit({ rate: 20, until: 1000, from: (t, point, i) => [i * 2, t < 500 ? 1 : 3], life: 5000, keys: "k", seed: 9 }))\n`;
  const first = (await ks(halves, 1)).length;
  assert.ok(first >= 9 && first <= 11, `${first}`);
  assert.deepEqual(await ks(halves, 1), even(first, 2));
  assert.deepEqual(await ks(halves, 3), even(20 - first, 2, first * 2));
});

test("a burst's from gets each particle's index too: born at once, they need not start in one place", async () => {
  assert.deepEqual(await ks(`fx("b", { w: 20, h: 5, pivot: [0, 0], ms: [100, 100] }, burst({ n: 5, from: (t, point, i) => [1 + i * 3, 1], life: 5000, keys: "k" }))\n`, 1), even(5, 3, 1));
  // without the index they all start where from says at that one ms
  assert.deepEqual(await ks(`fx("b", { w: 20, h: 5, pivot: [0, 0], ms: [100, 100] }, burst({ n: 5, from: (t) => [4, 1], life: 5000, keys: "k" }))\n`, 1), [4]);
});

test("one that isn't born keeps its index: the others' indices don't move up", async () => {
  // built alone there is no figure, so the odd ones read a point that isn't there, give undefined and aren't born
  assert.deepEqual(await ks(`fx("b", { w: 40, h: 5, pivot: [0, 0], ms: [1000, 100] }, emit({ rate: 20, until: 1000, from: (t, point, i) => (i % 2 ? point("nearHand", t) : [i * 2, 2]), life: 5000, keys: "k" }))\n`, 2), even(10, 4));
});

test("a to function gets no index: it is asked one time at once", async () => {
  // a to that gave something else with an index would fail the build
  const art = (to: string) => `fx("b", { w: 20, h: 5, pivot: [0, 0], ms: [100, 100] }, burst({ n: 3, from: [1, 2], to: ${to}, speed: 0, life: 5000, keys: "k" }))\n`;
  await ks(art(`(t, point, i) => (i === undefined ? [10, 2] : 0)`), 2);
  await assert.rejects(ks(art(`(t, point, i) => (i === undefined ? 0 : [10, 2])`), 2), (e: unknown) => e instanceof DgpxError && /a particle's to function gave 0/.test(e.message));
});
