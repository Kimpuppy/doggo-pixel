// A drawing's floor (onFloor, a particle's floor) goes with the drawing: through stamps and base:, and when flip, rot or outline
// moves it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66" })
`;
// a stand-in with its feet on row 8, marked a figure, and a mark 2 rows deep that says it lies on its row 2
const FIGURE = `fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true }, (c) => c.rect(4 + c.frame, 2, 2, 7, "k"))
sprite("mark", { w: 8, h: 4, pivot: [0, 0] }, rect(0, 1, 8, 2, "g"), onFloor(2))
`;
const scene = (track: string) => `anim("t", { loop: false, tracks: [{ asset: "man", until: 200 }, ${track}] })\n`;

async function floors(art: string): Promise<{ row: number; to?: number; laid?: true }[] | undefined> {
  const { project } = await load({ "art.dgpx.js": HEAD + FIGURE + art });
  try {
    return new Renderer(project).build("t").landing?.floors.map(({ row, to, laid }) => ({ row, ...(to === undefined ? {} : { to }), ...(laid ? { laid } : {}) }));
  } finally {
    project.dispose();
  }
}
// an fx that stamps the mark with its top on row 11: the mark's floor is the fx's row 13
const RING = (opts = "") => `fx("ring", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40] }, (c) => c.stamp("mark", 4, 11${opts}))\n`;

test("a stamp brings the floor of what it stamps, where it lies and flipped with it; a turn leaves it", async () => {
  assert.deepEqual(await floors(RING() + scene(`"ring"`)), [{ row: 13, laid: true }]);
  // flipped upside down about its pivot it lies above the point, rows 7 to 10, and its row 2 is row 1 of those: where its rect is now
  assert.deepEqual(await floors(RING(`, { flip: "y" }`) + scene(`"ring"`)), [{ row: 8, laid: true }]);
  assert.equal(await floors(RING(`, { rot: 90 }`) + scene(`"ring"`)), undefined);
  // two stamps deep
  assert.deepEqual(await floors(RING() + `fx("outer", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40] }, (c) => c.stamp("ring", 0, -2))\n` + scene(`"outer"`)), [{ row: 11, laid: true }]);
});

test("a base: variant starts with its base's floor, moved by its own flip, rot and outline", async () => {
  assert.deepEqual(await floors(RING() + `fx("again", { base: "ring" })\n` + scene(`"again"`)), [{ row: 13, laid: true }]);
  assert.deepEqual(await floors(RING() + `fx("upside", { base: "ring", flip: "y" })\n` + scene(`"upside"`)), [{ row: 2, laid: true }]);
  assert.deepEqual(await floors(RING() + `fx("round", { base: "ring", rot: 180 })\n` + scene(`"round"`)), [{ row: 2, laid: true }]);
  assert.equal(await floors(RING() + `fx("side", { base: "ring", rot: 90 })\n` + scene(`{ asset: "side", x: 0, y: 0 }`)), undefined);
  // an outline grows the canvas a px each side: the drawing, and its floor, are a row lower in it, and its pivot with them since
  // later, so placed by its pivot it lies where the base's does
  assert.deepEqual(await floors(RING() + `fx("lined", { base: "ring", outline: "k" })\n` + scene(`{ asset: "lined", x: 0, y: 0 }`)), [{ row: 13, laid: true }]);
});

test("a particle's floor and a span move with the asset too", async () => {
  const DUST = (opts: string) => `fx("dust", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40]${opts} }, burst({ n: 2, from: [8, 2], life: 60, floor: [12, 14], keys: "g", draw: "dot" }))\n`;
  assert.deepEqual(await floors(DUST("") + scene(`"dust"`)), [{ row: 12, to: 14 }]);
  assert.deepEqual(await floors(DUST(`, flip: "y"`) + scene(`"dust"`)), [{ row: 1, to: 3 }]);
});

test("a stamp's floor stays only where it lies the same on every frame; a stamp with reline lies by its frame, not its pad", async () => {
  // falling 4 rows a frame it is in the air on two of its frames: no floor, as a track that moves has none
  const FALL = `fx("fall", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40, 40] }, (c) => c.stamp("mark", 4, -3 + 4 * c.frame))\n`;
  assert.equal(await floors(FALL + scene(`"fall"`)), undefined);
  // two marks that lie still, each at its own depth, on both frames: both
  const TWO = `fx("two", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40] }, (c) => { c.stamp("mark", 0, 11); c.stamp("mark", 8, 9) })\n`;
  assert.deepEqual((await floors(TWO + scene(`"two"`)))?.sort((a, b) => a.row - b.row), [{ row: 11, laid: true }, { row: 13, laid: true }]);
  // reline pads the picture a px each side: the floor is still the mark's row 2, at row 13
  assert.deepEqual(await floors(RING(`, { reline: "k" }`) + scene(`"ring"`)), [{ row: 13, laid: true }]);
});

test("one that only stamps a drawing that says onFloor is still the feet; an anim of tracks keeps its tracks' floors", async () => {
  // no figure marked: the hero is the feet, his shadow lies on them, and the crack 5 rows under them is told
  const art = `sprite("shadow", { w: 4, h: 1, pivot: [0, 0] }, rect(0, 0, 4, 1, "g"), onFloor(0))
anim("hero", { w: 16, h: 16, fps: 10 }, frame(rect(4, 2, 2, 7, "k"), (c) => c.stamp("shadow", 3, 8)), frame(rect(5, 2, 2, 7, "k"), (c) => c.stamp("shadow", 3, 8)))
anim("crack", { w: 16, h: 16, fps: 10, loop: false }, frame(rect(0, 13, 4, 2, "g"), onFloor(13)), frame(rect(0, 13, 6, 2, "g")))
anim("t2", { loop: false, tracks: [{ asset: "hero", until: 200 }, "crack"] })\n`;
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const landing = new Renderer(project).build("t2").landing;
    assert.equal(landing?.feet, 8);
    assert.deepEqual(landing?.floors.map((f) => [f.asset, f.row]), [["hero", 8], ["crack", 13]]);
  } finally {
    project.dispose();
  }
  // the ring in an anim of tracks, played as a track or stamped
  const INNER = RING() + `anim("inner", { w: 16, h: 16, loop: false, tracks: ["ring"] })\n`;
  assert.deepEqual(await floors(INNER + scene(`"inner"`)), [{ row: 13, laid: true }]);
  assert.deepEqual(await floors(INNER + `fx("holder", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40] }, (c) => c.stamp("inner", 0, 1, { frame: 0, pivot: [0, 0] }))\n` + scene(`"holder"`)), [{ row: 14, laid: true }]);
});

test("an fx drawn again for c.point keeps the floors of that drawing: another anim's figure lies elsewhere", async () => {
  const MEN = `fx("low", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { foot: [[6, 14]] } }, (c) => c.rect(5, 8, 2, 7, "k"))\n`;
  const RINGP = `fx("ringp", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40] }, (c) => { const p = c.point("foot"); if (p) c.stamp("mark", p[0] - 4, p[1] - 2) })\n`;
  const art = MEN + `fx("high", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { foot: [[6, 8]] } }, (c) => c.rect(5, 2, 2, 7, "k"))\n` + RINGP +
    `anim("t", { loop: false, tracks: [{ asset: "high", until: 200 }, "ringp"] })\nanim("u", { loop: false, tracks: [{ asset: "low", until: 200 }, "ringp"] })\n`;
  const { project } = await load({ "art.dgpx.js": HEAD + FIGURE + art });
  try {
    const r = new Renderer(project);
    assert.deepEqual(r.build("t").landing?.floors.map((f) => f.row), [8]);
    assert.deepEqual(r.build("u").landing?.floors.map((f) => f.row), [14]);
    // built alone it lies nowhere
    r.build("ringp");
    assert.deepEqual(r.build("u").landing?.floors.map((f) => f.row), [14]);
  } finally {
    project.dispose();
  }
});
