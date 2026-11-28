// What dgpx_help promises, held to the engine: each test is one claim the reference makes, in the words an agent read it in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { help } from "../src/mcp/help.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#1a1424", a: "#3a4256", M: "#66748c", s: "#a4b0c4", R: "#a82c38", r: "#e05848", P: "#2e54a8", q: "#5c90e6" })\n`;
const WALK = `anim("walk", { w: 6, h: 6, frames: 4, fps: 6, loop: false, dir: "pingpong", outline: "k", pivot: "bottom" }, (c) => { c.rect(1, 1, 4, 5, "R"); c.px(1 + (c.frame % 2), 1, "r") })\n`;

async function renderer(body: string) {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  return { r: new Renderer(project), dispose: () => project.dispose() };
}

test("assets: a base variant takes the base's size, frames, fps, times, loop, dir and pivot", async () => {
  assert.match(help("base"), /It takes the base's size .* frame count, fps and frame times, loop, dir and pivot/);
  const { r, dispose } = await renderer(WALK + `anim("blue", { base: "walk", swap: { R: "P", r: "q" } })\n`);
  try {
    const [walk, blue] = [r.build("walk"), r.build("blue")];
    assert.deepEqual(
      [blue.w, blue.h, blue.frames.length, blue.fps, blue.durations, blue.loop, blue.dir, blue.pivotSpec],
      [walk.w, walk.h, walk.frames.length, walk.fps, walk.durations, walk.loop, walk.dir, walk.pivotSpec],
    );
  } finally {
    dispose();
  }
});

test("assets: a base variant starts from the finished frames, so an outline given again adds a ring", async () => {
  assert.match(help("base"), /its outline included, so give no outline again \(that adds a second ring\)/);
  const { r, dispose } = await renderer(WALK + `anim("twice", { base: "walk", outline: "a" })\n`);
  try {
    assert.deepEqual([r.build("walk").w, r.build("twice").w], [8, 10]);
  } finally {
    dispose();
  }
});

test("assets: swap maps keys already in the palette; another key is an option error", async () => {
  assert.match(help("swap"), /swap: \{ from: to \}: both are keys already in the palette/);
  const { r, dispose } = await renderer(WALK + `anim("green", { base: "walk", swap: { R: "G" } })\n`);
  try {
    assert.throws(() => r.build("green"), (e) => e instanceof DgpxError && e.code === "option" && /swap of 'R' is "G", which is not a palette key/.test(e.message));
  } finally {
    dispose();
  }
});

test("file: ramps takes any number of ramps", async () => {
  assert.match(help("ramps"), /any number of ramps/);
  const { r, dispose } = await renderer(`ramps("kaMs", "kRr", "kPq")\n` + WALK);
  try {
    assert.equal(r.project.ramps.length, 3);
  } finally {
    dispose();
  }
});

test("sizes: an outline adds 1 px on every side, so w: 30, h: 30 makes 32x32", async () => {
  assert.match(help("sizes"), /for a 32x32 result with an outline, draw on w: 30, h: 30/);
  const { r, dispose } = await renderer(`sprite("s", { w: 30, h: 30, outline: "k" }, rect(0, 0, 30, 30, "R"))\n`);
  try {
    assert.deepEqual([r.build("s").w, r.build("s").h], [32, 32]);
  } finally {
    dispose();
  }
});

test("check: look entries never make ok false; a detail just inside an edge leaves a strip with an elbow", async () => {
  assert.match(help("check"), /look entries never make it false/);
  assert.match(help("check"), /a detail drawn just inside a shape's edge .* leaves a 1 px strip of the shape, and that strip can make an elbow/);
  // a helmet with an eye one pixel in from its right side, as the first run drew it
  const { r, dispose } = await renderer(`sprite("helmet", { w: 6, h: 6 }, rect(0, 0, 6, 6, "M"), px(4, 3, "a"), px(4, 4, "a"))\n`);
  try {
    const report = checkArt(r);
    assert.equal(report.ok, true);
    assert.deepEqual(report.look.map((l) => l.rule), ["l-corner"]);
  } finally {
    dispose();
  }
});

test("sheets: a row per member, cells named by sprite or anim/frame, pivot from the bottom-left", async () => {
  assert.match(help("sheet"), /named by the sprite \("coin"\) or the anim and frame \("walk\/0"\)/);
  assert.match(help("sheet"), /pivot "bottom" is \{ x: 0\.5, y: 0 \}/);
  const { r, dispose } = await renderer(WALK + `sprite("coin", { w: 3, h: 3 }, rect(0, 0, 3, 3, "r"))\nsheet("s", ["coin", "walk"], { pad: 1, cols: 3 })\n`);
  try {
    const { json } = packSheet(r.project.sheets.get("s")!, r, 32);
    assert.deepEqual(
      json.frames.map((f) => [f.name, f.x, f.y]),
      [["coin", 0, 0], ["walk/0", 0, 4], ["walk/1", 9, 4], ["walk/2", 18, 4], ["walk/3", 0, 13]],
    );
    assert.deepEqual(json.frames[1].pivot, { x: 0.5, y: 0 });
    assert.deepEqual(json.animations[0].frames, [1, 2, 3, 4]);
  } finally {
    dispose();
  }
});
