// The renderer's rules, each on a small file: processing order, sizes, pivots, stamps, frames, timing, function items, variants,
// ramps, and the errors drawing can raise.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { type Built, Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)\npal({ k: "#000", d: "#222", G: "#484", g: "#8c6", w: "#fff", r: "#e75" })\nramps("kdGg")\n`;

/** Builds one asset of a file and returns it with a frame-to-text helper. */
async function build(body: string, name: string): Promise<Built & { text: (f?: number) => string }> {
  const { project } = await load({ "art.dgpx.js": HEAD + body });
  try {
    const r = new Renderer(project);
    const b = r.build(name);
    return Object.assign(b, { text: (f = 0) => ascii(b.frames[f], r.keys) });
  } finally {
    project.dispose();
  }
}

async function buildError(body: string, name: string): Promise<DgpxError> {
  try {
    await build(body, name);
  } catch (e) {
    if (e instanceof DgpxError) return e;
    throw e;
  }
  return assert.fail("expected the build to fail");
}

test("mirror runs before after: and swap", async () => {
  const b = await build(`sprite("a", { mx: true, after: [px(3, 0, "w")], swap: { g: "r" } }, "gG")\n`, "a");
  assert.equal(b.text(), "rGGw");
});

test("mx: \"c\" shares the middle column", async () => {
  const b = await build(`sprite("a", { mx: "c" }, "gGd")\n`, "a");
  assert.equal(b.text(), "gGdGg");
});

test("an outline grows the canvas by one on every side, and the pivot follows the final size", async () => {
  const b = await build(`sprite("a", { outline: "k", pivot: "bottom" }, "gg\\ngg")\n`, "a");
  assert.equal(b.text(), ".kk.\nkggk\nkggk\n.kk.");
  assert.deepEqual(b.pivot, { x: 2, y: 4 });
});

test("inline paints the edge without growing", async () => {
  const b = await build(`sprite("a", { inline: "k" }, "ggg\\nggg\\nggg")\n`, "a");
  assert.equal(b.text(), "kkk\nkgk\nkkk");
});

test("flip and rot turn the drawing", async () => {
  assert.equal((await build(`sprite("a", { flip: "x" }, "gw")\n`, "a")).text(), "wg");
  assert.equal((await build(`sprite("a", { rot: 90 }, "gw")\n`, "a")).text(), "g\nw");
});

test("stamp puts the target's pivot on the point", async () => {
  const body = `sprite("_tl", { pivot: [0, 0] }, "w")\nsprite("_mid", "gg\\ngg")\nsprite("a", { w: 6, h: 6 }, stamp("_tl", 1, 1), stamp("_mid", 4, 4))\n`;
  assert.equal((await build(body, "a")).text(), "......\n.w....\n......\n...gg.\n...gg.\n......");
});

test("stamp flips and swaps a copy, its pivot flipped with it", async () => {
  const body = `sprite("_p", { pivot: [0, 0] }, "gw")\nsprite("a", { w: 4, h: 1 }, stamp("_p", 2, 0, { flip: "x", swap: { g: "r" } }))\n`;
  assert.equal((await build(body, "a")).text(), "wr..");
});

test("a frame() patch shows on its frame only, with its own timing", async () => {
  const body = `anim("a", { fps: 10 }, "ggg", frame({ hold: 2 }), frame({ ms: 50 }, px(1, 0, "w")), frame())\n`;
  const b = await build(body, "a");
  assert.deepEqual([b.text(0), b.text(1), b.text(2)], ["ggg", "gwg", "ggg"]);
  assert.deepEqual(b.durations, [200, 50, 100]);
});

test("a function item draws with the frame's clock", async () => {
  const body = `anim("a", { w: 3, h: 3, frames: 3, fps: 10 }, (c) => { c.px(c.frame, c.t / 100, "w"); c.px(2, 0, c.phase > 0.5 ? "r" : "g") })\n`;
  const b = await build(body, "a");
  assert.deepEqual([b.text(0), b.text(1), b.text(2)], ["w.g\n...\n...", "..g\n.w.\n...", "..r\n...\n..w"]);
});

test("a variant keeps its base's timing, loop, direction and pivot", async () => {
  const body = `anim("a", { fps: 4, loop: false, dir: "pingpong", pivot: "bottom" }, "g", frame(), frame(px(0, 0, "w")))\nanim("b", { base: "a", swap: { g: "r" } })\n`;
  const b = await build(body, "b");
  assert.deepEqual([b.text(0), b.text(1)], ["r", "w"]);
  assert.deepEqual([b.durations, b.loop, b.dir, b.pivot], [[250, 250], false, "pingpong", { x: 0.5, y: 1 }]);
});

test("shade and light step along the ramp, clamped at its ends; other keys stay", async () => {
  assert.equal((await build(`sprite("a", "gGdkw", shade())\n`, "a")).text(), "Gdkkw");
  assert.equal((await build(`sprite("a", "gGdkw", light([0, 0, 2, 1], 2))\n`, "a")).text(), "ggdkw");
});

test("shapes: rect, line, ring, circ, poly, fill, text", async () => {
  const body = `sprite("a", { w: 7, h: 7 }, rect(0, 0, 7, 7, "d"), ring(3, 3, 3, "k"), fill(3, 3, "g"), line(0, 6, 6, 0, "w"))\n`;
  // A radius-3 midpoint ring: its corners stay clear; the line from corner to corner is drawn last.
  assert.equal((await build(body, "a")).text(), "ddkkkdw\ndkgggwd\nkgggwgk\nkggwggk\nkgwgggk\ndwgggkd\nwdkkkdd");
  // Row 1's edges fall on half pixels (x = 0.5 and 1.5); Bresenham rounds both ties outward.
  assert.equal((await build(`sprite("a", { w: 3, h: 3 }, poly([0, 0, 2, 0, 1, 2], "g"))\n`, "a")).text(), "ggg\nggg\n.g.");
  // A fill and its edges never leave a gap: every row of a convex polygon is solid from its first pixel to its last.
  const gem = (await build(`sprite("a", { w: 9, h: 11 }, poly([4, 0, 8, 4, 4, 10, 0, 4], "g"))\n`, "a")).text().split("\n");
  for (const row of gem) assert.doesNotMatch(row, /g\.+g/, row);
  assert.equal((await build(`sprite("a", { w: 3, h: 5 }, text(0, 0, "1", "w"))\n`, "a")).text(), ".w.\nww.\n.w.\n.w.\nwww");
});

test("errors: a key that isn't in the palette, with its location and asset", async () => {
  const e = await buildError(`sprite("a", { w: 2, h: 2 }, rect(0, 0, 2, 2, "z"))\n`, "a");
  assert.equal(e.code, "op");
  assert.equal(e.asset, "a");
  assert.match(e.loc ?? "", /^art\.dgpx\.js:4:\d+$/);
  assert.match(e.hint ?? "", /palette keys: k d G g w r/);
});

test("errors: a number that isn't a number, inside a function item", async () => {
  const e = await buildError(`anim("a", { w: 2, h: 2 }, (c) => {\n  c.px("one", 0, "g")\n})\n`, "a");
  assert.equal(e.code, "op");
  assert.match(e.message, /x \(argument 1\) is "one"/);
  assert.match(e.loc ?? "", /^art\.dgpx\.js:5:\d+$/);
});

test("errors: no size, a cycle, a frame out of range, a png that isn't there", async () => {
  assert.equal((await buildError(`sprite("a", px(0, 0, "g"))\n`, "a")).code, "size");
  assert.equal((await buildError(`sprite("a", { w: 1, h: 1 }, stamp("b", 0, 0))\nsprite("b", { w: 1, h: 1 }, stamp("a", 0, 0))\n`, "a")).code, "cycle");
  const range = await buildError(`sprite("_p", "g")\nsprite("a", { w: 1, h: 1 }, stamp("_p", 0, 0, { frame: 3 }))\n`, "a");
  assert.match(range.message, /'_p' has frames 0 to 0/);
  const missing = await buildError(`sprite("a", { png: "a.png" })\n`, "a");
  assert.deepEqual([missing.code, missing.message, missing.asset], ["read", "can't read 'a.png'", "a"]);
});

test("errors: a function item stamping an asset that isn't there gets a hint", async () => {
  const e = await buildError(`sprite("_head", "g")\nanim("a", { w: 2, h: 2 }, (c) => c.stamp("_haed", 0, 0))\n`, "a");
  assert.equal(e.code, "op");
  assert.match(e.hint ?? "", /did you mean '_head'\?/);
});

// one written key, or "_" (the places that take either read it one way)
const FULL = `rect(0, 0, 4, 2, "g")`;
const drawn = async (body: string) => (await build(body, "a")).text().replace(/\r?\n/g, "/");
const told = async (body: string) => {
  const e = await buildError(body, "a");
  return [e.code, e.message, e.hint];
};

test("_ in place of a key erases: an op's key, a band's keys, a grid's cell, a swap, an outline, an edge", async () => {
  assert.equal(await drawn(`sprite("a", { w: 4, h: 2 }, ${FULL}, px(1, 0, "_"))\n`), "g.gg/gggg");
  assert.equal(await drawn(`sprite("a", { w: 4, h: 2 }, ${FULL}, rect(1, 0, 2, 2, "_"))\n`), "g..g/g..g");
  assert.equal(await drawn(`sprite("a", { w: 4, h: 2 }, ${FULL}, band(0, 0, 3, 0, "_"))\n`), "..../gggg");
  assert.equal(await drawn(`sprite("a", { w: 4, h: 3 }, rect(0, 0, 4, 3, "g"), band(0, 1, 3, 1, "w_"))\n`), "gggg/wwww/....");
  // a grid drawn by a function, and one that is an item with a place
  assert.equal(await drawn(`sprite("a", { w: 4, h: 2 }, ${FULL}, (c) => c.grid(1, 0, "_w"))\n`), "g.wg/gggg");
  assert.equal(await drawn(`sprite("a", { w: 4, h: 2 }, ${FULL}, grid(1, 0, "_w."))\n`), "g.wg/gggg");
  // a swap to _ clears a key, and from _ fills the clear
  assert.equal(await drawn(`sprite("a", { w: 4, h: 2, swap: { g: "_" } }, ${FULL}, px(0, 0, "w"))\n`), "w.../....");
  assert.equal(await drawn(`sprite("a", { w: 4, h: 2, swap: { _: "w" } }, px(0, 0, "g"))\n`), "gwww/wwww");
  assert.equal(await drawn(`sprite("p", { w: 2, h: 1, pivot: [0, 0] }, "gw")\nsprite("a", { w: 4, h: 1 }, rect(0, 0, 4, 1, "r"), stamp("p", 1, 0, { swap: { g: "_" } }))\n`), "rrwr");
  // an outline in _ grows the canvas and draws nothing; an inline in _ eats the edge
  assert.equal(await drawn(`sprite("a", { w: 2, h: 1, outline: "_" }, px(0, 0, "g"))\n`), "..../.g../....");
  assert.equal(await drawn(`sprite("a", { w: 3, h: 3, inline: "_" }, rect(0, 0, 3, 3, "g"))\n`), ".../.g./...");
  assert.equal(await drawn(`sprite("a", { w: 2, h: 1, edge: "_k" }, px(0, 0, "g"))\n`), "g.");
  // a list of keys to draw in takes no _
  assert.deepEqual(await told(`sprite("a", { w: 5, h: 5 }, glint(2, 2, 2, "_w"))\n`), ["op", `glint(): '_' in "_w" is not a palette key`, "palette keys: k d G g w r"]);
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2 }, ${FULL}, restrict([0, 0, 4, 2], "g_"))\n`), ["op", `restrict(): keys (argument 2) is "g_"; it is the palette keys allowed there, as a string`, undefined]);
});

test("what is no key, where a key or _ is taken: told in each place's own words", async () => {
  const hint = "palette keys: k d G g w r";
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2 }, px(1, 0, "z"))\n`), ["op", `px(): argument 3 is "z", which is not a palette key`, hint]);
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2 }, px(1, 0, 3))\n`), ["op", "px(): argument 3 is 3, which is not a palette key", hint]);
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2 }, px(1, 0, "gg"))\n`), ["op", `px(): argument 3 is "gg", which is not a palette key`, hint]);
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2 }, px(1, 0))\n`), ["op", "px(): argument 3 is nothing, which is not a palette key", hint]);
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2 }, band(0, 0, 3, 0, "gz"))\n`), ["op", `band(): 'z' in "gz" is not a palette key`, hint]);
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2 }, band(0, 0, 3, 0, ""))\n`), ["op", `band(): keys (argument 5) is ""; it is the keys across the band, like "kwgk"`, undefined]);
  // a grid drawn by a function is read at the build: the loader reads only the grids that are items
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2 }, (c) => c.grid(1, 0, "gz"))\n`), ["grid", "'z' at row 1, column 2 of a grid is not a palette key", hint]);
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2 }, (c) => c.grid(1, 0, "g w"))\n`), ["grid", "' ' at row 1, column 2 of a grid is not a palette key", "use . for a clear pixel"]);
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2, swap: { g: "z" } }, ${FULL})\n`), ["option", `swap of 'g' is "z", which is not a palette key`, hint]);
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2, swap: { z: "g" } }, ${FULL})\n`), ["option", `swap key 'z' is "z", which is not a palette key`, hint]);
  assert.deepEqual(await told(`sprite("a", { w: 4, h: 2, swap: { g: 3 } }, ${FULL})\n`), ["option", "swap of 'g' is 3, which is not a palette key", hint]);
  assert.deepEqual(await told(`sprite("a", { w: 2, h: 1, outline: "z" }, px(0, 0, "g"))\n`), ["option", `outline is "z", which is not a palette key`, hint]);
  assert.deepEqual(await told(`sprite("a", { w: 2, h: 1, outline: 3 }, px(0, 0, "g"))\n`), ["option", "outline is 3, which is not a palette key", hint]);
  assert.deepEqual(await told(`sprite("a", { w: 2, h: 1, edge: "kz" }, px(0, 0, "g"))\n`), ["option", `edge is "z", which is not a palette key`, hint]);
});
