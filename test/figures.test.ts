// An asset marked figure: true is a body, an fx too; the rules for a scene's ending and feet read it so;
// a slow scene is told with its slowest parts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt, type CheckReport } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#1a1424", g: "#4c8a44" })\n`;

async function check(body: string, only?: string[]): Promise<CheckReport> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    return checkArt(new Renderer(project), only);
  } finally {
    project.dispose();
  }
}
const rule = (r: CheckReport, name: string) => [...r.look, ...r.warnings].filter((l) => l.rule === name);

// a stand-in's loop, drawn as an fx: a body 7 px tall, feet on row 8
const IDLE = (mark: string) => `fx("idle", { w: 12, h: 12, pivot: [0, 0], ms: [100, 100], loop: true${mark} }, (c) => c.rect(4 + c.frame, 2, 2, 7, "k"))\n`;
const GLOW = `fx("glow", { w: 12, h: 12, pivot: [0, 0], ms: [200, 200] }, (c) => { if (c.frame === 0) c.px(1, 1, "g") })\n`;

test("cut-track: a figure gone early is told even when it is an fx; an fx not marked is not, as before", async () => {
  const scene = `anim("t", { loop: false, tracks: [{ asset: "idle", until: 200 }, "glow"] })\n`;
  const marked = rule(await check(IDLE(", figure: true") + GLOW + scene), "cut-track");
  assert.deepEqual(marked.map((l) => l.asset), ["t"]);
  assert.match(marked[0].message, /^track 'idle' is gone from 200 ms, 200 ms before the anim ends/);
  assert.deepEqual(rule(await check(IDLE("") + GLOW + scene), "cut-track"), []);
});

test("cut-track: with a figure in the scene, a prop gone early is not told; without one, an anim gone early is, as before", async () => {
  const ROCK = `anim("rock", { w: 12, h: 12, pivot: [0, 0], frames: 2, fps: 10, loop: false }, (c) => c.px(c.frame, 9, "g"))\n`;
  const withFigure = `anim("t", { loop: false, tracks: [{ asset: "rock", until: 200 }, { asset: "idle", until: 400 }, "glow"] })\n`;
  assert.deepEqual(rule(await check(IDLE(", figure: true") + GLOW + ROCK + withFigure), "cut-track"), []);
  const without = `anim("t", { loop: false, tracks: [{ asset: "rock", until: 200 }, "glow"] })\n`;
  assert.deepEqual(rule(await check(GLOW + ROCK + without), "cut-track").map((l) => l.message.slice(0, 32)), ["track 'rock' is gone from 200 ms"]);
});

test("floor-line: the feet are a figure's, an fx loop's too", async () => {
  const BITS = `fx("bits", { w: 12, h: 12, pivot: [0, 0], ms: [40, 40] }, burst({ n: 2, from: [6, 2], life: 60, floor: 13, keys: "g", draw: "dot" }))\n`;
  const scene = `anim("t", { loop: false, tracks: [{ asset: "idle", until: 200 }, "bits"] })\n`;
  const marked = rule(await check(IDLE(", figure: true") + BITS + scene), "floor-line");
  assert.match(marked[0].message, /the feet are on row 8, and particles land on row 13 \('bits'\)/);
  // not marked, the loop is an effect and there are no feet to read
  assert.deepEqual(rule(await check(IDLE("") + BITS + scene), "floor-line"), []);
});

test("fx-left: a figure holds its last frame on purpose and is no effect left on", async () => {
  const BODY = (mark: string) => `fx("fall", { w: 12, h: 12, pivot: [0, 0], ms: [100, 100]${mark} }, (c) => c.rect(4, 2 + c.frame * 4, 2, 7 - c.frame * 4, "k"))\n`;
  const scene = `anim("t", { loop: false, tracks: ["fall"] })\n`;
  assert.deepEqual(rule(await check(BODY(", figure: true") + scene), "fx-left"), []);
  assert.equal(rule(await check(BODY("") + scene), "fx-left").length, 1);
});

test("figure: true or false, on an anim, an fx or an anim of tracks; anything else is told", async () => {
  // the check tells what fails to build among its errors
  assert.match((await check(IDLE(`, figure: "yes"`))).errors[0].message, /figure is "yes"; it is true for a body \(a figure\), not an effect/);
  await assert.rejects(check(`sprite("s", { w: 2, h: 2, figure: true }, px(0, 0, "k"))\n`), (e: unknown) => e instanceof DgpxError && /has no option 'figure'/.test(e.message));
  assert.equal((await check(IDLE(", figure: true") + `anim("t", { figure: true, tracks: ["idle"] })\n`)).errors.length, 0);
});

test("slow-build: a scene slow with all it uses is told with its slowest parts, though each part builds in time", async () => {
  const { project } = await load({ "art.dgpx.js": PAL + `anim("p", { w: 4, h: 4, frames: 2, fps: 25, loop: false }, (c) => c.px(c.frame, 0, "g"))
anim("q", { w: 4, h: 4, frames: 2, fps: 25, loop: false }, (c) => c.px(0, c.frame, "g"))
anim("w", { w: 4, h: 4, frames: 2, fps: 25, loop: false }, (c) => c.px(c.frame, c.frame, "g"))
anim("v", { w: 4, h: 4, frames: 2, fps: 25, loop: false }, (c) => c.px(3 - c.frame, 0, "g"))
anim("s", { tracks: ["p", "q", "w", "v"] })
` });
  try {
    const r = new Renderer(project);
    r.build("s");
    // times set by hand, with no build again: at a limit of 100 ms an asset, a scene's is 400 ms
    const slow = () => checkArt(r, ["s"], 100, 0, 1).look.filter((l) => l.rule === "slow-build");
    for (const [n, ms] of [["p", 95], ["q", 90], ["w", 85], ["v", 80], ["s", 40]] as const) r.buildMs.set(n, ms);
    assert.deepEqual(slow(), []);
    r.buildMs.set("s", 60);
    const told = slow();
    assert.deepEqual(told.map((l) => l.asset), ["s"]);
    assert.equal(told[0].message, "the scene builds in 410 ms with all it uses, the least of 1 build, over 400 ms; the slowest parts: 'p' 95 ms, 'q' 90 ms, 'w' 85 ms: make those faster first, or give a stretch where little moves fewer, longer frames");
    // a part over the limit is told by itself, and the scene not as well: one cause, one entry
    r.buildMs.set("p", 150);
    assert.deepEqual(slow().map((l) => l.asset), ["p"]);
    r.buildMs.set("p", 95);
    // never when the check doesn't time builds (dgpx_look, the token budget)
    assert.deepEqual(checkArt(r, ["s"], Infinity, 0).look.filter((l) => l.rule === "slow-build"), []);
  } finally {
    project.dispose();
  }
});
