// The check's rules, measures and rule list on small files: a rule with nothing to run on is listed in notRun with its reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import { type CheckReport, checkArt } from "../src/check/check.ts";
import { measure } from "../src/check/measure.ts";
import { Raster } from "../src/render/raster.ts";
import { cpuNow, Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#000", d: "#222", G: "#484", g: "#8c6", w: "#fff", x: "#8c7" })\n`;

async function check(body: string): Promise<CheckReport> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    return checkArt(new Renderer(project));
  } finally {
    project.dispose();
  }
}

const rules = (r: CheckReport, key: "warnings" | "look") => r[key].map((x) => x.rule);
const notRun = (r: CheckReport) => Object.fromEntries(r.notRun.map((n) => [n.rule, n.reason]));

test("rules with nothing to run on are listed in notRun, with reasons", async () => {
  const r = await check(`sprite("dot", { w: 3, h: 3 }, px(1, 1, "g"))`);
  assert.equal(r.ok, true);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(notRun(r), {
    "ramp-gap": "the file has no ramps()",
    "duplicate-frame": "no animation has 2 frames or more",
    "short-frame": "no animation has 2 frames or more",
    "fx-tail": "no fx of 2 frames or more plays once, forward",
    "loop-seam": "no loop of 3 frames or more plays one way",
    "floor-line": "no tracks with a figure and an fx whose particles have a floor or that says onFloor",
    "pivot-ground": 'no asset has pivot: "bottom"',
    "l-corner": "no 1 px line of 4 px or more to read",
    jaggy: "no 1 px line of 4 px or more to read",
    banding: "no drawing of 50 px or more",
    noise: "no drawing of 50 px or more",
    // a dot has nothing inside an edge
    "open-outline": "no asset but parts is outlined (one key on 60% of its edge, round other keys)",
    knob: "no asset but parts is outlined",
    expect: "no expect() on the assets checked",
    revealed: "no pose() moves a layer",
    detached: "no pose() moves a split with attached layers",
    bend: "no pose() moves a split with a layer that has bend",
    rod: "no pose() moves a split with a rod",
    "line-clump": "no pose() moves a split with a rod",
    turn: "nothing is turned but by quarter turns",
    seam: "no asset repeats (tile)",
    "fx-left": "no anim of tracks plays once, forward, with an effect in it",
    "lost-hits": "no anim is made of tracks",
    "cut-track": "no anim of tracks plays once, forward",
    "track-rate": "no anim is made of tracks",
  });
  assert.deepEqual(r.ran, ["slow-build", "clipped", "pivot-clear"]);
});

test("every rule is in ran or notRun, never both", async () => {
  const r = await check(`ramps("kdGg")\nanim("a", { w: 10, h: 10, frames: 2, pivot: "bottom" }, (c) => [c.rect(0, 0, 10, 10, c.frame ? "g" : "G")])`);
  const all = [...r.ran, ...r.notRun.map((n) => n.rule)];
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual([...all].sort(), ["banding", "bend", "clipped", "cut-track", "detached", "duplicate-frame", "expect", "floor-line", "fx-left", "fx-tail", "jaggy", "knob", "l-corner", "line-clump", "loop-seam", "lost-hits", "noise", "open-outline", "pivot-clear", "pivot-ground", "ramp-gap", "revealed", "rod", "seam", "short-frame", "slow-build", "track-rate", "turn"]);
  // the rect fills its canvas: the canvas's border is not background, so it has no edge to read
  assert.deepEqual(notRun(r), {
    "fx-left": "no anim of tracks plays once, forward, with an effect in it",
    "lost-hits": "no anim is made of tracks",
    "cut-track": "no anim of tracks plays once, forward",
    "track-rate": "no anim is made of tracks",
    "fx-tail": "no fx of 2 frames or more plays once, forward",
    "loop-seam": "no loop of 3 frames or more plays one way",
    "floor-line": "no tracks with a figure and an fx whose particles have a floor or that says onFloor",
    "l-corner": "no 1 px line of 4 px or more to read",
    jaggy: "no 1 px line of 4 px or more to read",
    "pivot-clear": 'no asset but parts has a pivot other than "bottom"',
    "open-outline": "no asset but parts is outlined (one key on 60% of its edge, round other keys)",
    knob: "no asset but parts is outlined",
    expect: "no expect() on the assets checked",
    revealed: "no pose() moves a layer",
    detached: "no pose() moves a split with attached layers",
    bend: "no pose() moves a split with a layer that has bend",
    rod: "no pose() moves a split with a rod",
    "line-clump": "no pose() moves a split with a rod",
    turn: "nothing is turned but by quarter turns",
    seam: "no asset repeats (tile)",
  });
  assert.equal(r.ok, true);
});

test("ramp-gap: neighboring ramp steps too close in OKLab, at the ramps() call", async () => {
  const r = await check(`ramps("kdGgx")\nsprite("s", { w: 2, h: 2 }, px(0, 0, "g"))`);
  assert.equal(r.ok, false);
  assert.deepEqual(rules(r, "warnings"), ["ramp-gap"]);
  assert.match(r.warnings[0].message, /'g' and 'x' in ramp "kdGgx" are 0\.0\d\d apart/);
  assert.match(r.warnings[0].loc!, /art\.dgpx\.js:3:\d+$/);
});

test("duplicate-frame: two frames in a row the same, and a loop's last the same as its first", async () => {
  const r = await check(`anim("a", { w: 2, h: 2, frames: 3 }, (c) => [c.px(0, 0, c.frame === 1 ? "g" : "G")])
anim("b", { w: 2, h: 2, frames: 3 }, (c) => [c.px(0, 0, c.frame === 2 ? "g" : "G")])
anim("c", { w: 2, h: 2, frames: 3, dir: "pingpong" }, (c) => [c.px(0, 0, c.frame === 1 ? "g" : "G")])`);
  // a plays G g G: the loop shows G twice; b plays G G g; c plays G g G g, back and forth
  assert.deepEqual(r.warnings.map((w) => [w.asset, w.frames]), [["a", [2, 0]], ["b", [0, 1]]]);
  const once = await check(`anim("a", { w: 2, h: 2, frames: 3, loop: false }, (c) => [c.px(0, 0, c.frame === 1 ? "g" : "G")])`);
  assert.deepEqual(once.warnings, []);
});

test("duplicate-frame: all one drawing told once; a loop's empty ends are one stretch; a frame an fx keeps for its hit is no stutter", async () => {
  const r = await check(`fx("flash", { w: 4, h: 4, pivot: [2, 4], loop: true, ms: [40, 40, 40, 40] }, (c) => { if (c.frame === 1) c.rect(0, 0, 4, 4, "g"); if (c.frame === 2) c.rect(1, 1, 2, 2, "g") })
fx("still", { w: 4, h: 4, pivot: [2, 4], loop: true, ms: [40, 40, 40, 40] }, (c) => c.rect(0, 0, 2, 2, "g"))
anim("same", { w: 4, h: 4, frames: 3, fps: 10 }, (c) => c.px(1, 1, "k"))
fx("hit", { w: 4, h: 4, pivot: [2, 4], ms: [40, 40, 40], hits: [{ frame: 1, shake: { amp: 1, ms: 40 } }] }, (c) => c.rect(0, 0, c.frame === 2 ? 3 : 2, 2, "g"))
anim("body", { w: 4, h: 4, frames: 4, fps: 25, loop: false }, (c) => c.rect(0, 0, 1 + c.frame, 1, "k"))
anim("scene", { tracks: [{ asset: "body", until: 60 }, { asset: "hit", at: 60 }] })
anim("stutter", { w: 4, h: 4, frames: 3, fps: 10 }, (c) => c.px(c.frame === 2 ? 2 : 1, 1, "k"))`);
  const dup = r.warnings.filter((w) => w.rule === "duplicate-frame");
  // flash: empty, lit, lit smaller, empty; scene: the hit's frame kept apart, also in the anim of tracks; until's cut left no frame
  assert.deepEqual(dup.map((w) => [w.asset, w.frames]), [["still", [0, 3]], ["same", [0, 2]], ["stutter", [0, 1]]]);
  assert.match(dup[0].message, /^all 4 frames are the same: nothing moves; one frame would do/);
  // a hand-drawn anim joins nothing: a hit doesn't excuse its repeat
  const drawn = await check(`anim("a", { w: 2, h: 2, frames: 3, loop: false, hits: [{ frame: 1, shake: { amp: 1, ms: 40 } }] }, (c) => [c.px(0, 0, c.frame === 2 ? "g" : "G")])`);
  assert.deepEqual(drawn.warnings.filter((w) => w.rule === "duplicate-frame").map((w) => w.frames), [[0, 1]]);
});

test("slow-build: an asset that builds for longer than the limit is a LOOK entry with its time, and never a warning", async () => {
  const { project } = await load({ "art.dgpx.js": PAL + `sprite("dot", { w: 3, h: 3 }, px(1, 1, "g"))
anim("a", { w: 4, h: 4, frames: 2 }, (c) => c.px(c.frame, 0, "g"))` });
  try {
    // nothing here takes a second
    assert.deepEqual(rules(checkArt(new Renderer(project)), "look").filter((r) => r === "slow-build"), []);
    // over a limit of none, each asset is told by name with its least time of three builds and its time a frame
    const r = checkArt(new Renderer(project), undefined, -1, undefined, 1);
    const slow = r.look.filter((l) => l.rule === "slow-build");
    assert.deepEqual(slow.map((l) => l.asset), ["dot", "a"]);
    assert.match(slow[0].message, /^builds in \d+ ms by itself, the least of 3 builds \(1 frame, about \d+ ms a frame\), over -1 ms: /);
    // the second points to the first for what to do
    assert.match(slow[1].message, /\(2 frames, about \d+ ms a frame\), over -1 ms: as told for 'dot'$/);
    assert.equal(r.warnings.length, 0);
    assert.equal(r.ok, true);
  } finally {
    project.dispose();
  }
});

test("slow-build: each asset is timed by itself, what it uses left out, a slow part is told by name, and a slow build is built again", async () => {
  const { project } = await load({ "art.dgpx.js": PAL + `sprite("dot", { w: 3, h: 3 }, px(1, 1, "g"))
anim("p", { w: 4, h: 4, frames: 2, fps: 25, loop: false }, (c) => c.px(c.frame, 0, "g"))
anim("q", { w: 4, h: 4, frames: 2, fps: 25, loop: false }, (c) => c.px(0, c.frame, "G"))
anim("s", { tracks: ["p", "q"] })` });
  try {
    const r = new Renderer(project);
    r.build("p");
    const start = cpuNow();
    r.build("s");
    const spent = cpuNow() - start;
    // what an asset asked for is kept, built then (q) or already (p)
    assert.deepEqual([...r.uses.get("s")!].sort(), ["p", "q"]);
    // its own time leaves out q's, which was built inside it
    assert.ok(r.buildMs.get("s")! + r.buildMs.get("q")! <= spent);
    // times set by hand, at the machine's usual pace: parts that each build in time are not told, however long they take together
    const slow = (only: string[]) => checkArt(r, only, 100, 0, 1).look.filter((l) => l.rule === "slow-build");
    r.buildMs.set("p", 60);
    r.buildMs.set("q", 50);
    r.buildMs.set("s", 10);
    assert.deepEqual(slow(["s"]), []);
    // a part over the limit is told by itself, asked for or not, and the anim is not
    r.buildMs.set("p", 150);
    const part = slow(["s"]);
    assert.deepEqual(part.map((l) => l.asset), ["p"]);
    assert.match(part[0].message, /^builds in 150 ms by itself, the least of 1 build \(2 frames, about 75 ms a frame\), over 100 ms: /);
    // a build that ran long once is built again in a fresh renderer: it takes no second there, so it is not told
    const d = new Renderer(project);
    d.build("dot");
    d.buildMs.set("dot", 5000);
    assert.equal(checkArt(d, ["dot"], 1000, 0, 1).look.filter((l) => l.rule === "slow-build").length, 1);
    assert.deepEqual(checkArt(d, ["dot"]).look.filter((l) => l.rule === "slow-build"), []);
  } finally {
    project.dispose();
  }
});

test("short-frame: a frame a GIF can't play, by frame, also from tracks whose times don't share a step", async () => {
  const hand = await check(`anim("a", { w: 2, h: 2, loop: false }, frame({ ms: 10 }, px(0, 0, "g")), frame({ ms: 20 }, px(1, 0, "g")), frame({ ms: 19 }, px(0, 1, "g")))`);
  assert.deepEqual(hand.warnings.map((w) => [w.rule, w.frames]), [["short-frame", [0, 2]]]);
  assert.match(hand.warnings[0].message, /2 frames under 20 ms/);
  const tracks = await check(`fx("f", { w: 2, h: 2, pivot: [0, 0], ms: [30, 30] }, (c) => c.px(c.frame, 0, "g"))\nfx("h", { w: 2, h: 2, pivot: [0, 0], ms: [40, 40] }, (c) => c.px(c.frame, 1, "G"))\nanim("t", { tracks: ["f", "h"] })`);
  assert.deepEqual(tracks.warnings.filter((w) => w.rule === "short-frame").map((w) => [w.asset, w.frames]), [["t", [1]]]);
});

test("pivot-ground: a bottom pivot over an empty bottom row, by frame", async () => {
  const r = await check(`anim("hop", { w: 3, h: 4, frames: 2, pivot: "bottom" }, (c) => [c.rect(0, c.frame ? 0 : 1, 3, 3, "g")])
sprite("box", { w: 3, h: 4, pivot: "bottom", outline: "k" }, rect(0, 0, 3, 4, "g"))`);
  assert.deepEqual(r.warnings.map((w) => [w.rule, w.asset, w.frames]), [["pivot-ground", "hop", [1]]]);
});

test("clipped: pixels drawn outside the canvas, at the op that drew them", async () => {
  const r = await check(`sprite("s", { w: 4, h: 4 },\n  rect(2, 2, 4, 4, "g"),\n  px(0, 0, "G"))`);
  assert.deepEqual(r.warnings.map((w) => [w.rule, w.asset, w.frames]), [["clipped", "s", [0]]]);
  assert.match(r.warnings[0].message, /^12 px drawn outside the 4x4 canvas were lost$/);
  assert.match(r.warnings[0].loc!, /art\.dgpx\.js:4:\d+$/);
});

test("look: an L-corner on a line, listed once with every frame it is on", async () => {
  const r = await check(`anim("a", { w: 8, h: 4, frames: 2 }, (c) => [c.line(0, 0, 3, 0, "g"), c.line(3, 1, 7, 1, "g"), c.px(c.frame, 3, "w")])`);
  assert.equal(r.ok, true);
  assert.deepEqual(r.look.map((l) => [l.rule, l.asset, l.frames, l.at]), [["l-corner", "a", [0, 1], [[3, 0]]]]);
  assert.equal(r.measures.a.lCorners, 1);
});

test("look: banding and noise on drawings of 50 px or more", async () => {
  const r = await check(`sprite("bands", { w: 10, h: 10 }, (c) => { const ops = []; for (let y = 0; y < 10; y++) ops.push(c.rect(0, y, 10, 1, y % 2 ? "g" : "G")); return ops })
sprite("specks", { w: 10, h: 10 }, (c) => { const ops = []; for (let i = 0; i < 100; i++) ops.push(c.px(i % 10, Math.floor(i / 10), (i + Math.floor(i / 10)) % 2 ? "g" : "G")); return ops })`);
  assert.deepEqual(r.look.map((l) => [l.rule, l.asset]), [["banding", "bands"], ["noise", "specks"]]);
});

test("measure: colors, lone pixels, banding pairs", () => {
  const r = new Raster(4, 3);
  // row 0: 1 1 2 2 / row 1: 2 2 1 1 / row 2: . 3 . .
  [[1, 1, 2, 2], [2, 2, 1, 1], [0, 3, 0, 0]].forEach((row, y) => row.forEach((v, x) => r.set(x, y, v)));
  const m = measure(r);
  assert.equal(m.colors, 3);
  assert.equal(m.pixels, 9);
  assert.equal(m.lone, 1 / 9);
  // rows 0 and 1: 1 1 over 2 2 and 2 2 over 1 1; the columns' runs are 1 px
  assert.equal(m.banding.pairs, 2);
});

test("look: pivot-clear, a pivot over clear pixels on some frames; parts and bottom pivots are left out", async () => {
  const r = await check(`anim("ring", { w: 5, h: 5, frames: 2 }, (c) => { c.ring(2, 2, 2, "g"); if (c.frame) c.px(2, 2, "w") })
sprite("dot", { w: 4, h: 4, pivot: [2, 2] }, px(1, 1, "g"))
sprite("gap", { w: 4, h: 4, pivot: [2, 2] }, px(0, 0, "g"))
sprite("_part", { w: 3, h: 3, pivot: [0, 0] }, px(2, 2, "g"))`);
  // the ring's middle is clear on frame 0 only; dot's pivot corner touches its pixel; gap's touches none
  assert.deepEqual(r.look.filter((l) => l.rule === "pivot-clear").map((l) => [l.asset, l.frames, l.at]), [["ring", [0], [[2.5, 2.5]]], ["gap", [0], [[2, 2]]]]);
  assert.equal(r.ok, true);
});

test("look: open-outline, other keys on the edge of a drawing outlined in one key, by frame; parts are left out", async () => {
  // a 4x4 box outlined in k round g; frame 1 loses an outline pixel, frame 2 has its fill a pixel off
  const r = await check(`sprite("_box", { w: 4, h: 4, pivot: [0, 0] }, rect(0, 0, 4, 4, "k"), rect(1, 1, 2, 2, "g"))
sprite("_fill", { w: 2, h: 2, pivot: [0, 0] }, rect(0, 0, 2, 2, "g"))
anim("a", { w: 8, h: 8, frames: 3 }, (c) => {
  c.stamp("_box", 2, 2)
  if (c.frame === 1) c.px(2, 3, "_")
  if (c.frame === 2) c.stamp("_fill", 5, 3)
})`);
  const open = r.look.filter((l) => l.rule === "open-outline");
  assert.deepEqual(open.map((l) => [l.asset, l.frames, l.at]), [["a", [1, 2], [[3, 3], [6, 3], [6, 4]]]]);
  assert.match(open[0].message, /^3 edge pixels of other keys touch the clear background where the outline is 'k'/);
  assert.equal(r.measures.a.openEdges, 3);
  // the parts' own edges are not read
  assert.equal(r.measures._box.openEdges, undefined);
  assert.equal(r.ok, true);
});

test("open-outline: no key on most of the edge, or nothing of another key inside it, is not outlined", async () => {
  // stripes of three keys: the edge is 3 g, 2 G and 3 w, no key on 60% of it; a line, a speck and a one-key blob have no inside
  const r = await check(`sprite("stripes", { w: 5, h: 5 }, rect(1, 1, 1, 3, "g"), rect(2, 1, 1, 3, "G"), rect(3, 1, 1, 3, "w"))
sprite("line", { w: 8, h: 4 }, line(0, 0, 6, 0, "g"), px(1, 2, "w"))
sprite("blob", { w: 6, h: 6 }, rect(1, 1, 4, 4, "g"))`);
  assert.equal(notRun(r)["open-outline"], "no asset but parts is outlined (one key on 60% of its edge, round other keys)");
  assert.deepEqual([r.measures.stripes.openEdges, r.measures.line.openEdges, r.measures.blob.openEdges], [undefined, undefined, undefined]);
});

// a figure with its feet on row 8, and particles from row 2
const FIGURE = `anim("man", { w: 12, h: 12, pivot: [0, 0], fps: 10, loop: false }, frame(rect(4, 2, 2, 7, "k")), frame(rect(5, 2, 2, 7, "k")))\n`;
const LANDS = (floor: string) => `fx("bits", { w: 12, h: 12, pivot: [0, 0], ms: [40, 40] }, burst({ n: 2, from: [6, 2], life: 60, ${floor}, keys: "g", draw: "dot" }))\n`;
const floorLine = (r: CheckReport) => r.look.filter((l) => l.rule === "floor-line");

test("floor-line: particles landing over 4 px off the feet are a LOOK entry, and never a warning", async () => {
  const r = await check(FIGURE + LANDS("floor: 13") + `anim("t", { tracks: ["man", "bits"] })\n`);
  assert.equal(r.ran.includes("floor-line"), true);
  assert.deepEqual(floorLine(r).map((l) => l.asset), ["t"]);
  assert.match(floorLine(r)[0].message, /the feet are on row 8, and particles land on row 13 \('bits'\)/);
  assert.equal(r.warnings.filter((w) => w.rule === "floor-line").length, 0);
  // above them just the same, and up to 4 px is near enough
  assert.equal(floorLine(await check(FIGURE + LANDS("floor: 3") + `anim("t", { tracks: ["man", "bits"] })\n`)).length, 1);
  for (const floor of [4, 12]) assert.deepEqual(floorLine(await check(FIGURE + LANDS(`floor: ${floor}`) + `anim("t", { tracks: ["man", "bits"] })\n`)), []);
});

test("floor-line: a span of floors lies over the floor's depth, off the feet only if the feet are off all of it", async () => {
  assert.deepEqual(floorLine(await check(FIGURE + LANDS("floor: [6, 20]") + `anim("t", { tracks: ["man", "bits"] })\n`)), []);
  assert.match(floorLine(await check(FIGURE + LANDS("floor: [14, 20]") + `anim("t", { tracks: ["man", "bits"] })\n`))[0].message, /particles land on rows 14 to 20 \('bits'\)/);
});

test("floor-line: rows are the scene's, wherever the tracks are placed", async () => {
  const placed = (y: number) => FIGURE + LANDS("floor: 8") + `anim("t", { w: 12, h: 30, tracks: [{ asset: "man", x: 0, y: 0 }, { asset: "bits", x: 0, y: ${y} }] })\n`;
  assert.deepEqual(floorLine(await check(placed(0))), []);
  assert.match(floorLine(await check(placed(9)))[0].message, /row 17 \('bits'\)/);
  // a moving effect takes its floor with it, and has no row to hold against the feet
  const moving = FIGURE + LANDS("floor: 13") + `anim("t", { w: 12, h: 30, tracks: ["man", { asset: "bits", x: 0, y: (t) => t / 10 }] })\n`;
  assert.deepEqual(floorLine(await check(moving)), []);
});

test("floor-line: what a particle leaves and what crumble lets fall have floors too; a sprite is no figure", async () => {
  const then = `fx("bits", { w: 12, h: 12, pivot: [0, 0], ms: [40, 40] }, burst({ n: 1, from: [6, 2], life: 20, keys: "g", draw: "dot", then: { life: 20, floor: 13, keys: "g", draw: "dot" } }))\n`;
  assert.match(floorLine(await check(FIGURE + then + `anim("t", { tracks: ["man", "bits"] })\n`))[0].message, /row 13/);
  const crumbled = `fx("gone", { w: 12, h: 12, pivot: [0, 0], ms: [40, 40] }, crumble("man", 0, 0, { ms: 40, falls: { rows: 2, floor: 2 } }))\n`;
  assert.match(floorLine(await check(FIGURE + crumbled + `anim("t", { tracks: ["man", "gone"] })\n`))[0].message, /row 2 \('gone'\)/);
  const room = `sprite("room", { w: 12, h: 12, pivot: [0, 0] }, rect(0, 0, 12, 12, "d"))\n`;
  const alone = await check(room + LANDS("floor: 13") + `anim("t", { tracks: ["room", "bits"] })\n`);
  assert.equal(alone.notRun.some((n) => n.rule === "floor-line"), true);
});
