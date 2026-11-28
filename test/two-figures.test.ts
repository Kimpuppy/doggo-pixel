// c.point(name, t, figure) reads that point of the figure whose track's asset is figure (or the first of a list that shows it),
// wherever its track is in the list. The example stickman gives a chest point too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Renderer } from "../src/render/build.ts";
import { loadArt } from "../src/sandbox/loader.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66" })
`;
// two stand-ins, their hands at x 3 and x 12, the second one's hand moving a px on its second frame
const MEN = `fx("left", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[3, 5]] } }, (c) => c.rect(2, 2, 1, 7, "k"))
fx("right", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[12, 6], [13, 6]] } }, (c) => c.rect(12, 2, 1, 7, "k"))
`;
const BEAM = (body: string) => `fx("beam", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, (c) => { ${body} })\n`;
const scene = (tracks: string) => `anim("t", { loop: false, tracks: [${tracks}] })\n`;
async function greens(art: string) {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return new Renderer(project).build("t").frames.map((f) => [...f.data].flatMap((v, n) => (v === 2 ? [[n % f.w, Math.floor(n / f.w)]] : [])));
  } finally {
    project.dispose();
  }
}
const SPECK = (of: string) => BEAM(`const p = c.point("nearHand", undefined, ${of}); if (p) c.px(p[0], 0, "g")`);

test("c.point(name, t, figure) reads the figure of that name, before or after its track; a list takes the first that shows", async () => {
  const both = `{ asset: "left", until: 200 }, { asset: "right", until: 200 }`;
  // without a name: the last before it, the right one
  assert.deepEqual(await greens(MEN + BEAM(`const p = c.point("nearHand"); if (p) c.px(p[0], 0, "g")`) + scene(`${both}, "beam"`)), [[[12, 0]], [[13, 0]]]);
  assert.deepEqual(await greens(MEN + SPECK(`"left"`) + scene(`${both}, "beam"`)), [[[3, 0]], [[3, 0]]]);
  // named, it may be after the track
  assert.deepEqual(await greens(MEN + SPECK(`"right"`) + scene(`"beam", ${both}`)), [[[12, 0]], [[13, 0]]]);
  // a list: the left one shows only for the first 100 ms
  assert.deepEqual(await greens(MEN + SPECK(`["left", "right"]`) + scene(`{ asset: "left", until: 100 }, { asset: "right", until: 200 }, "beam"`)), [[[3, 0]], [[13, 0]]]);
  // a name no figure in the anim has: nothing
  assert.deepEqual(await greens(MEN + SPECK(`"nobody"`) + scene(`${both}, "beam"`)), [[], []]);
});

test("c.point's figure is a name or a list of names", async () => {
  for (const bad of [`3`, `[]`, `[""]`]) {
    await assert.rejects(greens(MEN + SPECK(bad) + scene(`{ asset: "left", until: 200 }, "beam"`)), /c\.point\("nearHand", t, figure\) is given .* for figure; it is the name of a figure's asset in the anim \(or its track's name\), or a list of them/, bad);
  }
});

test("the example stickman's figures give a chest point, between neck and waist", async () => {
  const project = await loadArt("examples/stickman.dgpx.js");
  try {
    const b = new Renderer(project).build("_idle");
    assert.ok(b.points?.chest && b.points.chest.length === b.frames.length);
    const [hx, hy] = b.points.head[0];
    const [cx, cy] = b.points.chest[0];
    assert.ok(cy > hy && Math.abs(cx - hx) < 6, JSON.stringify([b.points.head[0], b.points.chest[0]]));
  } finally {
    project.dispose();
  }
});

test("a recolour of a figure that asks c.point keeps the points it took from its base when it is drawn again on a track", async () => {
  const HOLDER = `fx("other", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[3, 5]] } }, (c) => c.rect(2, 2, 1, 7, "k"))
fx("holder", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], figure: true, points: { nearHand: [[12, 6]] } }, (c) => { c.point("nearHand", undefined, "other"); c.rect(12, 2, 1, 7, "k") })
fx("holder_red", { base: "holder", swap: { k: "_" } })
`;
  const tracks = `{ asset: "other", until: 200 }, { asset: "holder_red", until: 200 }`;
  // the beam after it and before it: its hand, as the base's would be
  assert.deepEqual(await greens(HOLDER + SPECK(`"holder_red"`) + scene(`${tracks}, "beam"`)), [[[12, 0]], [[12, 0]]]);
  assert.deepEqual(await greens(HOLDER + SPECK(`"holder_red"`) + scene(`{ asset: "other", until: 200 }, "beam", { asset: "holder_red", until: 200 }`)), [[[12, 0]], [[12, 0]]]);
});

test("an fx drawn again on a track counts that drawing as its own build time, not the anim's", async () => {
  // a beam that works hard for each frame it draws, and only with a figure. A thread's CPU clock moves in steps of about 15.6 ms on
  // Windows, so the anim's own time is 0 or one step: the beam's work must be many steps long
  const BUSY = BEAM(`const p = c.point("nearHand"); if (!p) return; let s = 0; for (let i = 0; i < 2000000; i++) s += i % 7; c.px(p[0], 0, s > 0 ? "g" : "k")`);
  const { project } = await load({ "art.dgpx.js": HEAD + MEN + BUSY + scene(`{ asset: "left", until: 200 }, "beam"`) });
  try {
    const r = new Renderer(project);
    r.build("t");
    assert.ok(r.buildMs.get("beam")! > 3 * r.buildMs.get("t")!, `beam ${r.buildMs.get("beam")} ms, t ${r.buildMs.get("t")} ms`);
  } finally {
    project.dispose();
  }
});
