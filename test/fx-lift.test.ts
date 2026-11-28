// A track's lift: what is under it goes up its ramp, near it most, dying away; kept apart in a tracksOnly sheet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", a: "#333333", b: "#666666", c: "#999999", d: "#cccccc", z: "#ff00ff" })
ramps("abcd")
`;
// a strip of the darkest key, one in no ramp, and a one-frame point of light
const WALL = `sprite("wall", { w: 9, h: 1, pivot: [0, 0] }, rect(0, 0, 9, 1, "a"), px(8, 0, "z"))
sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))
`;

async function built<T>(art: string, name: string, read: (b: ReturnType<Renderer["build"]>, r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    return read(r.build(name), r);
  } finally {
    project.dispose();
  }
}
const rows = (b: ReturnType<Renderer["build"]>, r: Renderer) => b.frames.map((f) => ascii(f, r.keys).replace(/\r?\n/g, "/"));
const fails = (art: string, message: RegExp) => assert.rejects(built(art, "t", () => 0), (e: unknown) => e instanceof DgpxError && message.test(e.message));

test("lift: keys go up their ramp near the track, most at its pivot, none at r; its picture goes over it; a key in no ramp stays", async () => {
  await built(WALL + `anim("t", { tracks: ["wall", { asset: "dot", at: 0, until: 100, x: 0, y: 0, lift: { r: 6, steps: 3 } }] })\n`, "t", (b, r) => {
    assert.equal(rows(b, r)[0], "kccbbaaaz");
  });
  // the light's own ramps instead of the file's: here a goes to z, and d, in no ramp of the light's, stays
  await built(WALL + `sprite("pale", { w: 2, h: 1, pivot: [0, 0] }, px(0, 0, "a"), px(1, 0, "d"))\nanim("t", { w: 2, h: 1, tracks: ["pale", { asset: "dot", at: 0, until: 50, x: 9, y: 9, lift: { r: 40, steps: 1, x: -9, y: -9, ramps: ["az"] } }] })\n`, "t", (b, r) => assert.equal(rows(b, r)[0], "zd"));
  // steps run out at the ramp's end, and x, y move it from the pivot
  await built(WALL + `anim("t", { tracks: ["wall", { asset: "dot", at: 0, until: 100, x: 0, y: 0, lift: { r: 2, steps: 9, x: 5 } }] })\n`, "t", (b, r) => {
    assert.equal(rows(b, r)[0], "kaaadddaz");
  });
});

test("lift dies away over ms, and is gone with its track", async () => {
  const art = WALL + `anim("step", { w: 1, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 50 }, px(0, 0, "k")), frame({ ms: 50 }, px(0, 0, "k")), frame({ ms: 50 }, px(0, 0, "k")))
anim("t", { tracks: ["wall", { asset: "step", x: 8, y: 0, lift: { r: 9, steps: 3, ms: 100 } }] })
anim("t2", { w: 9, h: 1, tracks: ["wall", { asset: "dot", at: 0, until: 50, x: 8, y: 0, lift: { r: 9, steps: 3 } }, { asset: "dot", at: 0, until: 100, x: 0, y: 0 }] })\n`;
  await built(art, "t", (b, r) => {
    const light = rows(b, r).map((t) => [...t].reduce((sum, ch) => sum + Math.max(0, "abcd".indexOf(ch)), 0));
    assert.ok(light[0] > light[1] && light[1] > 0, light.join());
    assert.equal(light[2], 0);
  });
  await built(art, "t2", (b, r) => assert.doesNotMatch(rows(b, r).at(-1)!, /[bcd]/));
});

test("a lift keeps the track's own hits; it says what is wrong with it", async () => {
  const body = `anim("hit", { w: 1, h: 1, pivot: [0, 0], loop: false, hits: [{ frame: 1, freeze: 50 }] }, frame({ ms: 50 }, px(0, 0, "k")), frame({ ms: 50 }, px(0, 0, "k")))\n`;
  await built(WALL + body + `anim("t", { tracks: ["wall", { asset: "hit", x: 0, y: 0, lift: { r: 3, steps: 1 } }] })\n`, "t", (b) => {
    assert.deepEqual(b.hits?.map((h) => h.at), [50]);
    assert.equal(b.fx, true);
  });
  const t = (lift: string) => WALL + `anim("t", { tracks: ["wall", { asset: "dot", at: 0, x: 0, y: 0, lift: ${lift} }] })\n`;
  await fails(t(`{ steps: 1 }`), /r is nothing/);
  await fails(t(`{ r: 0, steps: 1 }`), /r is 0/);
  await fails(t(`{ r: 3, steps: 0 }`), /steps is 0/);
  await fails(t(`{ r: 3, steps: 1.5 }`), /steps is 1\.5/);
  await fails(t(`{ r: 3, steps: 1, ms: 0 }`), /ms is 0/);
  await fails(t(`{ r: 3, steps: 1, x: "a" }`), /x and y are px/);
  await fails(t(`{ r: 3, steps: 1, glow: 1 }`), /it is \{ r, steps, ms, x, y, ramps \}/);
  await fails(t(`{ r: 3, steps: 1, ramps: "ab" }`), /ramps is "ab"/);
  await fails(t(`{ r: 3, steps: 1, ramps: ["a?"] }`), /'\?' in "a\?" is not a palette key/);
  await assert.rejects(
    (async () => {
      const { project } = await load({ "art.dgpx.js": `format(1)\npal({ k: "#1a1424" })\nsprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))\nanim("t", { tracks: [{ asset: "dot", at: 0, until: 50, x: 0, y: 0, lift: { r: 3, steps: 1 } }] })\n` });
      try {
        new Renderer(project).build("t");
      } finally {
        project.dispose();
      }
    })(),
    (e: unknown) => e instanceof DgpxError && /the file has none/.test(e.message),
  );
});

test("in a tracksOnly sheet what a lift changed is its own frames, under the track; played back, it is the merged frames", async () => {
  const art = WALL + `anim("body", { w: 9, h: 3, pivot: "bottom", loop: false }, frame({ ms: 60 }, rect(0, 0, 9, 3, "a")), frame({ ms: 60 }, rect(1, 0, 8, 3, "b")))
anim("step", { w: 3, h: 3, pivot: [1, 1], loop: false }, frame({ ms: 40 }, px(1, 1, "k")), frame({ ms: 40 }, px(0, 0, "k")), frame({ ms: 40 }, px(2, 2, "k")))
anim("t", { tracks: ["body", { asset: "step", at: 30, x: 4, y: 1, lift: { r: 5, steps: 2, ms: 90 } }] })
sheet("s", ["t"], { tracksOnly: true })\n`;
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    const { image, json } = packSheet(project.sheets.get("s")!, r, 32);
    const t = json.animations.find((a) => a.name === "t")!;
    assert.deepEqual(t.cues!.map((c) => c.asset), ["body", "t#1.lift", "step"]);
    const light = t.cues![1];
    assert.equal(light.made, true);
    assert.equal(light.with, "body");
    assert.deepEqual(verifySheet(r, "s", json, encodePng(image, r.colors())), []);
  } finally {
    project.dispose();
  }
});
