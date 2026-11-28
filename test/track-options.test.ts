// Track options: x and y functions given the anim's ms as well as the track's, cut: true for a track meant to end
// early, and below for an as track that paints only from a row down.
import { test } from "node:test";
import assert from "node:assert/strict";
import { type CheckReport, checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", r: "#c2261f", w: "#ffffff" })
sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))
sprite("bar", { w: 1, h: 6, pivot: [0, 0] }, rect(0, 0, 1, 6, "k"))
anim("body", { w: 1, h: 6, pivot: [0, 0], frames: 4, fps: 10, loop: false }, (c) => c.rect(0, 0, 1, 6, c.frame % 2 ? "r" : "k"))
`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const column = (b: ReturnType<Renderer["build"]>, r: Renderer, k: number, x = 0) => Array.from({ length: b.h }, (_, y) => [".", ...r.keys][b.frames[k].get(x, y)]).join("");

test("x and y functions get the ms since the track started and the anim's ms", async () => {
  // the dot starts at 100 ms: by the anim's clock it is at 10 then, by its own at 0
  const art = `anim("t", { w: 30, h: 1, pivot: [0, 0], tracks: [{ asset: "body", x: 0, y: -5 }, { asset: "dot", at: 100, x: (t, T) => T / 10, y: 0 }, { asset: "dot", at: 100, x: (t) => t / 10 + 20, y: 0 }] })\n`;
  await built(art, (r) => {
    const b = r.build("t");
    const at = (k: number) => Array.from({ length: 30 }, (_, x) => b.frames[k].get(x, 0) ? x : -1).filter((x) => x >= 0 && x !== 0);
    const k = b.frames.findIndex((_, i) => at(i).length === 2);
    assert.deepEqual(at(k), [10, 20]);
  });
});

test("cut: true says a track is meant to end before the anim: cut-track leaves it be", async () => {
  const check = (track: string): Promise<CheckReport> => built(`anim("t", { w: 1, h: 6, pivot: [0, 0], tracks: [{ asset: "body", until: 200${track} }, { asset: "bar", at: 300, until: 400 }] })\n`, (r) => checkArt(r, ["t"]));
  const told = (rep: CheckReport) => rep.look.filter((l) => l.rule === "cut-track").map((l) => l.message.match(/track '(\w+)'/)?.[1]);
  assert.deepEqual(told(await check("")), ["body"]);
  assert.deepEqual(told(await check(", cut: true")), []);
});

test("below: an as track paints from that row of the anim's canvas down, a row that can move with time", async () => {
  // the body in k and r, and over it the same in w from row 3 down, then a line rising a row each 100 ms from row 5
  const fixed = `anim("t", { w: 1, h: 6, pivot: [0, 0], tracks: ["body", { asset: "body", as: "w", below: 3 }] })\n`;
  await built(fixed, (r) => {
    const b = r.build("t");
    assert.equal(column(b, r, 0), "kkkwww");
  });
  // a row each 100 ms, with the body's frames: a line that moves at other times makes frames of its own
  const rising = `anim("t", { w: 1, h: 6, pivot: [0, 0], tracks: ["body", { asset: "body", as: "w", below: (t) => 5 - Math.floor(t / 100) }] })\n`;
  await built(rising, (r) => {
    const b = r.build("t");
    assert.deepEqual(b.frames.map((_, k) => column(b, r, k)), ["kkkkkw", "rrrrww", "kkkwww", "rrwwww"]);
  });
});

test("cut and below: what they tell when written wrong", async () => {
  const fails = async (track: string, message: RegExp) => {
    await assert.rejects(built(`anim("t", { w: 1, h: 6, pivot: [0, 0], tracks: [{ asset: "body"${track} }] })\n`, (r) => r.build("t")), (e: unknown) => e instanceof DgpxError && message.test(e.message), track);
  };
  await fails(`, cut: "yes"`, /cut is "yes"; it is true, or left out/);
  await fails(`, below: 3`, /below says from which row an as track paints, and it has no as/);
  await fails(`, as: "w", below: "low"`, /below is "low"; it is a row, or a function \(t, T\)/);
  await fails(`, as: "w", below: (t) => "low"`, /x, y or below function gave "low" at 0 ms; it gives a number/);
});
