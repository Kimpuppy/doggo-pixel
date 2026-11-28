// A sheet that keeps an anim's tracks apart: cues, so a game can cut the body and let its effects run on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
`;
// a body of 100, 60 and 40 ms, and a spark
const PARTS = `anim("body", { w: 5, h: 3, pivot: "bottom", loop: false, hits: [{ frame: 1, freeze: 80 }] }, frame({ ms: 100 }, px(1, 1, "k")), frame({ ms: 60 }, px(2, 1, "k")), frame({ ms: 40 }, px(3, 1, "k")))
fx("spark", { w: 3, h: 3, pivot: [1, 1], ms: [40, 40] }, frame(px(1, 1, "g")), frame(px(0, 0, "g")))
`;

async function sheet(art: string, read: (out: ReturnType<typeof packSheet>, r: Renderer) => void) {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    read(packSheet(project.sheets.get("s")!, r, 32), r);
  } finally {
    project.dispose();
  }
}

test("tracksOnly: the merged frames stay out, what its tracks play goes in, and the anim is a list of cues", async () => {
  const art = PARTS + `anim("t", { w: 5, h: 3, pivot: [2, 2], tracks: [{ asset: "spark", at: 100, x: 3, y: 1 }, "body", { asset: "spark", at: 160, x: 4, y: 0 }] })\nsheet("s", ["t"], { tracksOnly: true })\n`;
  await sheet(art, ({ json }) => {
    assert.deepEqual(json.frames.map((f) => f.name), ["spark/0", "spark/1", "body/0", "body/1", "body/2"]);
    const t = json.animations.find((a) => a.name === "t")!;
    assert.deepEqual(t.frames, []);
    assert.equal(t.ms, 240);
    // in px from the merged anim's pivot (2, 2); the body's pivot is the middle of its bottom edge (2.5, 3)
    assert.deepEqual(t.cues, [
      { asset: "spark", at: 100, until: 180, from: 0, repeat: false, order: -1, x: 1, y: -1, with: "body" },
      { asset: "body", at: 0, until: 240, from: 0, repeat: false, order: 0, x: 0.5, y: 1 },
      { asset: "spark", at: 160, until: 240, from: 0, repeat: false, order: 1, x: 2, y: -2, with: "body" },
    ]);
    // the body's own hits stay on its own animation, not again on the merged one
    assert.equal(t.hits, undefined);
    assert.deepEqual(json.animations.find((a) => a.name === "body")!.hits?.map((h) => h.at), [100]);
  });
});

test("a sheet without tracksOnly stays as it was: merged frames and no cues", async () => {
  await sheet(PARTS + `anim("t", { tracks: ["body", { asset: "spark", at: 100, x: 3, y: 1 }] })\nsheet("s", ["t"])\n`, ({ json }) => {
    assert.ok(json.frames.every((f) => f.name.startsWith("t/")));
    assert.equal(json.animations[0].cues, undefined);
    assert.equal(json.animations[0].ms, undefined);
  });
});

test("a track made from a picture is baked as its own row and goes with the body; a late one starts late; grow bakes a larger cell", async () => {
  const art = PARTS + `anim("t", { tracks: [{ asset: "body", as: "r", grow: 1 }, "body", { asset: "body", lag: 50, as: "g", fade: 0.5 }, { asset: "body", as: "g", show: [100, 160] }] })\nsheet("s", ["t"], { tracksOnly: true })\n`;
  await sheet(art, ({ json }) => {
    const t = json.animations.find((a) => a.name === "t")!;
    assert.deepEqual(t.cues!.map((c) => c.asset), ["t#0", "body", "t#2", "t#3"]);
    assert.deepEqual(t.cues!.map((c) => c.made), [true, undefined, true, true]);
    assert.deepEqual(t.cues!.map((c) => c.with), ["body", undefined, "body", "body"]);
    assert.deepEqual(t.cues!.map((c) => [c.at, c.until, c.from]), [[0, 250, 0], [0, 250, 0], [50, 250, 0], [100, 160, 100]]);
    const grown = json.frames.find((f) => f.name === "t#0/0")!;
    assert.deepEqual([grown.w, grown.h], [7, 5]);
    assert.ok(json.animations.some((a) => a.name === "t#2" && a.frames.length === 3));
  });
});

test("a moving track bakes its path, and a looping one says it repeats and where it starts", async () => {
  const art = PARTS + `anim("idle", { w: 2, h: 1, pivot: [0, 0], fps: 10 }, frame(px(0, 0, "k")), frame(px(1, 0, "k")))
anim("t", { w: 20, h: 3, tracks: [{ asset: "body", x: (t) => 2 + t / 40, y: 3 }, { asset: "idle", lag: 30, as: "r", x: 0, y: 0 }] })
sheet("s", ["t"], { tracksOnly: true })\n`;
  await sheet(art, ({ json }) => {
    const [body, idle] = json.animations.find((a) => a.name === "t")!.cues!;
    assert.ok(body.path!.length > 2);
    assert.deepEqual(body.path![0].slice(1), [body.x, body.y]);
    assert.ok(body.path!.every((p, i) => i === 0 || p[0] > body.path![i - 1][0]));
    assert.equal(idle.repeat, true);
    // 30 ms late: at 0 it is 170 ms into its 200
    assert.deepEqual([idle.at, idle.from], [0, 170]);
  });
});

test("played from the sheet alone, every merged frame comes out the same, pixel for pixel", async () => {
  const art = PARTS + `anim("idle", { w: 2, h: 1, pivot: [0, 0], fps: 10 }, frame(px(0, 0, "k")), frame(px(1, 0, "k")))
sprite("still", { w: 2, h: 2 }, rect(0, 0, 2, 2, "g"))
anim("t", { w: 40, h: 12, pivot: [20, 11], tracks: [
  "__STILL__",
  { asset: "body", lag: 60, as: "r", fade: 0.5, x: (t) => 8 + t / 20, y: 8, show: [60, 180] },
  { asset: "body", as: "g", grow: 1, x: (t) => 8 + t / 20, y: 8, show: [60, 160] },
  { asset: "body", x: (t) => 8 + t / 20, y: 8 },
  { asset: "body", as: "r", x: (t) => 8 + t / 20, y: 8, show: [100, 160] },
  { asset: "spark", at: 70, x: 30, y: 2 },
  { asset: "idle", lag: 30, as: "k", x: 2, y: 10 },
  { asset: "idle", at: 40, until: 190, x: 2, y: 2 },
] })
sheet("s", ["t"], { tracksOnly: true })\n`.replace(`"__STILL__"`, `{ asset: "still", x: 36, y: 8 }`);
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    const { image, json } = packSheet(project.sheets.get("s")!, r, 32);
    assert.deepEqual(verifySheet(r, "s", json, encodePng(image, r.colors())), []);
    // and the check can fail: a cue moved a pixel
    const bad = structuredClone(json);
    const t = bad.animations.find((a) => a.name === "t")!;
    t.cues!.find((c) => c.asset === "spark")!.x += 1;
    assert.ok(verifySheet(r, "s", bad, encodePng(image, r.colors())).some((p) => /cues differ/.test(p)));
  } finally {
    project.dispose();
  }
});

test("the same anim as another's track stays merged, and tracksOnly must be true or false", async () => {
  const art = PARTS + `anim("inner", { tracks: ["body", { asset: "spark", at: 50, x: 2, y: 1 }] })\nanim("t", { tracks: ["inner"] })\nsheet("s", ["t", "inner"], { tracksOnly: true })\n`;
  await sheet(art, ({ json }) => {
    assert.ok(json.frames.some((f) => f.name.startsWith("inner/")));
    assert.deepEqual(json.animations.find((a) => a.name === "t")!.cues!.map((c) => c.asset), ["inner"]);
  });
  await assert.rejects(
    sheet(PARTS + `anim("t", { tracks: ["body"] })\nsheet("s", ["t"], { tracksOnly: 1 })\n`, () => 0),
    (e: unknown) => e instanceof DgpxError && /tracksOnly is 1/.test(e.message),
  );
});
