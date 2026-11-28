// Track endings, read by the check: fx-left, lost-hits (hits that only changed copies of an asset play) and cut-track.
import { test } from "node:test";
import assert from "node:assert/strict";
import { type CheckReport, checkArt } from "../src/check/check.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

// a body of 3 frames (120 ms), a longer one of 5 (200 ms), and an effect of 2 frames (80 ms) that draws 4 px, then 2, with a hit
// (frames alike would be joined into one)
const PARTS = `format(1)
pal({ k: "#000", g: "#8c6", w: "#fff" })
anim("body", { w: 8, h: 8, frames: 3, fps: 25, loop: false }, (c) => [c.rect(0, 0, 2, 2 + c.frame, "k")])
anim("long", { w: 8, h: 8, frames: 5, fps: 25, loop: false }, (c) => [c.rect(6, 0, 1, 1 + c.frame, "k")])
fx("boom", { w: 8, h: 8, pivot: [4, 8], ms: [40, 40], hits: [{ frame: 0, shake: { amp: 1, ms: 40 } }] }, (c) => c.rect(4, 4, 2, c.frame ? 1 : 2, "g"))
`;

async function check(scene: string): Promise<CheckReport> {
  const { project } = await load({ "art.dgpx.js": PARTS + scene });
  try {
    return checkArt(new Renderer(project), ["s"]);
  } finally {
    project.dispose();
  }
}
const found = (r: CheckReport, rule: string) => [...r.warnings, ...r.look].filter((e) => e.rule === rule);

test("fx-left: an effect still drawing in a one-shot's last frame is told; one that ends a frame before is not", async () => {
  const left = await check(`anim("s", { tracks: ["boom"] })`);
  assert.equal(left.ok, false);
  assert.equal(found(left, "fx-left").length, 1);
  assert.match(found(left, "fx-left")[0].message, /track 'boom' still draws or changes 2 px in the last frame \(from 40 ms\)/);
  // the body holds its last frame to 120 ms, and the effect is gone from 80
  const past = await check(`anim("s", { tracks: ["body", "boom"] })`);
  assert.deepEqual(found(past, "fx-left"), []);
  assert.ok(past.ran.includes("fx-left"));
  // a loop goes on: there is no last frame to hold
  const looped = await check(`anim("s", { loop: true, tracks: ["boom"] })`);
  assert.deepEqual(found(looped, "fx-left"), []);
});

test("lost-hits: an asset with hits played only through tracks that change its picture loses them; a plain track keeps them", async () => {
  const lost = await check(`anim("s", { tracks: ["body", { asset: "boom", as: "w" }] })`);
  assert.equal(found(lost, "lost-hits").length, 1);
  assert.match(found(lost, "lost-hits")[0].message, /'boom' has hits, and its tracks here all change its picture/);
  const kept = await check(`anim("s", { tracks: ["body", "boom", { asset: "boom", as: "w", show: [0, 40] }] })`);
  assert.deepEqual(found(kept, "lost-hits"), []);
});

test("cut-track (look): a track gone before a one-shot ends, with nothing starting then, is told; one handed on is not", async () => {
  const cut = await check(`anim("s", { tracks: [{ asset: "body", until: 80 }, "long"] })`);
  const looks = found(cut, "cut-track");
  assert.equal(looks.length, 1);
  assert.match(looks[0].message, /track 'body' is gone from 80 ms, 120 ms before the anim ends, and no track starts then/);
  // a look, never a failure
  assert.equal(cut.warnings.some((w) => w.rule === "cut-track"), false);
  const handed = await check(`anim("s", { tracks: [{ asset: "body", until: 80 }, { asset: "body", at: 80 }, "long"] })`);
  assert.deepEqual(found(handed, "cut-track"), []);
});
