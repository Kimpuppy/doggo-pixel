// onFloor(row) in an fx says what it draws there lies on the floor at that row (a ring, a scorch, frost). It draws nothing;
// floor-line reads the row against the feet as for a particle's floor, on a veil's track too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", t: "#222222", w: "#ffffff" })
`;
// a stand-in 7 px tall with its feet on row 8, marked a figure, and a ring drawn on row 13 that says so
const FIGURE = `fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true }, (c) => c.rect(4 + c.frame, 2, 2, 7, "k"))\n`;
const ring = (said: string) => `fx("ring", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40] }, (c) => { ${said}c.ellipse(8, 13, 4, 1, "g") })\n`;
const scene = (track = `"ring"`) => `anim("t", { loop: false, tracks: [{ asset: "man", until: 200 }, ${track}] })\n`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const floorLine = (r: Renderer) => checkArt(r).look.filter((l) => l.rule === "floor-line").map((l) => l.message);

test("a ring that says onFloor(13) is read against the feet on row 8: a LOOK entry that names it as a drawing; it draws nothing", async () => {
  const said = await built(FIGURE + ring("c.onFloor(13); ") + scene(), (r) => ({ floors: r.build("t").landing?.floors, look: floorLine(r), frames: r.build("t").frames.map((f) => [...f.data]) }));
  assert.deepEqual(said.floors, [{ asset: "ring", row: 13, laid: true }]);
  assert.equal(said.look.length, 1);
  assert.match(said.look[0], /the feet are on row 8, and particles land or drawings lie \(onFloor\) on row 13 \('ring'\)/);
  // without it nothing is read, and the frames are the same
  const quiet = await built(FIGURE + ring("") + scene(), (r) => ({ floors: r.build("t").landing?.floors, look: floorLine(r), frames: r.build("t").frames.map((f) => [...f.data]) }));
  assert.equal(quiet.floors, undefined);
  assert.deepEqual(quiet.look, []);
  assert.deepEqual(quiet.frames, said.frames);
  // on its feet's row it is nothing to tell
  assert.deepEqual(await built(FIGURE + ring("c.onFloor(9); ") + scene(), floorLine), []);
});

test("onFloor is read on a veil's track and moves with a placed track; a span is off only if the feet are off all of it", async () => {
  // a scorch as a veil: what it says is read, where a particle floor on a veil is not
  const veil = `{ asset: "ring", veil: { mix: "#000000", steps: { g: 0.5 } } }`;
  assert.deepEqual(await built(FIGURE + ring("c.onFloor(13); ") + scene(veil), (r) => r.build("t").landing?.floors), [{ asset: "ring", row: 13, laid: true }]);
  const BITS = `fx("ring", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40] }, (c) => c.px(8, 13, "g"), burst({ n: 2, from: [8, 2], life: 60, floor: 13, keys: "g", draw: "dot" }))\n`;
  assert.equal(await built(FIGURE + BITS + scene(veil), (r) => r.build("t").landing), undefined);
  // placed 2 rows up, its floor goes with it
  assert.deepEqual(await built(FIGURE + ring("c.onFloor(13); ") + scene(`{ asset: "ring", x: 0, y: -2 }`), (r) => r.build("t").landing?.floors), [{ asset: "ring", row: 11, laid: true }]);
  assert.deepEqual(await built(FIGURE + ring("c.onFloor([6, 14]); ") + scene(), floorLine), []);
  assert.equal((await built(FIGURE + ring("c.onFloor([13, 15]); ") + scene(), floorLine)).length, 1);
});

test("in a scene with no figure marked, an anim that says onFloor is not taken for the feet", async () => {
  // the feet are read from the anims that are no fx: the crack's own bottom row (14) would hide that it lies 5 rows under his feet
  const art = `anim("hero", { w: 16, h: 16, fps: 10 }, frame(rect(4, 2, 2, 7, "k")), frame(rect(5, 2, 2, 7, "k")))
anim("crack", { w: 16, h: 16, fps: 10, loop: false }, frame(rect(0, 13, 4, 2, "g"), onFloor(13)), frame(rect(0, 13, 6, 2, "g")))
anim("t", { loop: false, tracks: [{ asset: "hero", until: 200 }, "crack"] })\n`;
  const read = await built(art, (r) => ({ feet: r.build("t").landing?.feet, look: floorLine(r) }));
  assert.equal(read.feet, 8);
  assert.equal(read.look.length, 1);
});

test("onFloor takes a row or [from, to]", async () => {
  for (const [said, shown] of [["c.onFloor()", "nothing"], [`c.onFloor("13")`, `"13"`], ["c.onFloor([14, 6])", "[14,6]"], ["c.onFloor(13, 14)", "13, 14"]]) {
    await assert.rejects(
      built(FIGURE + ring(`${said}; `) + scene(), (r) => r.build("t")),
      (e: Error) => e.message.includes(`onFloor is given ${shown}; it is the row of the floor what it draws lies on, or [from, to]`),
      said,
    );
  }
});
