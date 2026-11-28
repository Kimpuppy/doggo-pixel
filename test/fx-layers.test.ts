// One fx with two sides: behind() says what goes behind the body, and a track's only plays each side round it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { tracePixel } from "../src/render/trace.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
sprite("post", { w: 5, h: 3, pivot: [2, 2] }, rect(2, 0, 1, 3, "k"))
`;
const BOX = `{ w: 5, h: 3, pivot: [2, 2], ms: [50, 50] }`;
const ROUND = `anim("t", { tracks: [{ asset: "f", only: "behind" }, "post", { asset: "f", only: "front" }] })\n`;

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

async function fails(art: string, message: RegExp) {
  await assert.rejects(built(art, "t", () => 0), (e: unknown) => e instanceof DgpxError && message.test(e.message));
}

test("behind: its side goes behind the body and the rest over it; a track without only draws both", async () => {
  const fx = `fx("f", ${BOX}, behind(rect(1, 1, 3, 1, "g")), px(3, 2, "r"))\n`;
  await built(fx + ROUND, "t", (b, r) => assert.equal(rows(b, r)[0], "..k../.gkg./..kr."));
  await built(fx, "f", (b, r) => assert.equal(rows(b, r)[0], "...../.ggg./...r."));
  // the merged frames have the front over it, wherever behind() is in the list
  await built(`fx("f", ${BOX}, px(1, 1, "r"), behind(px(1, 1, "g"), px(2, 1, "g")))\n`, "f", (b, r) => assert.equal(rows(b, r)[0], "...../.rg../....."));
  // an fx without it has no sides
  await built(`fx("f", ${BOX}, px(1, 1, "r"))\n`, "f", (b) => assert.equal(b.sides, undefined));
});

test("behind with above: what is above that row goes behind and the rest stays in front", async () => {
  const fx = `fx("f", ${BOX}, behind({ above: 1 }, rect(0, 0, 5, 3, "g")))\n`;
  await built(fx + ROUND, "t", (b, r) => assert.equal(rows(b, r)[0], "ggkgg/ggggg/ggggg"));
  await built(fx, "f", (b, r) => assert.equal(rows(b, r)[0], "ggggg/ggggg/ggggg"));
});

test("behind: a function item runs on the fx's clock, and a fade stays on its own side", async () => {
  await built(`fx("f", ${BOX}, behind((c) => c.px(c.frame, 0, "g")))\n`, "f", (b, r) => assert.deepEqual(rows(b, r), ["g..../...../.....", ".g.../...../....."]));
  const full = `rect(0, 0, 5, 3, "g")`;
  await built(`fx("f", ${BOX}, behind(${full}), rect(0, 0, 5, 3, "r"), fade(1))\n`, "f", (b, r) => assert.equal(rows(b, r)[0], "ggggg/ggggg/ggggg"));
  await built(`fx("f", ${BOX}, behind(${full}, fade(1)), rect(0, 0, 5, 3, "r"))\n`, "f", (b, r) => assert.equal(rows(b, r)[0], "rrrrr/rrrrr/rrrrr"));
  // inside a frame()
  await built(`fx("f", ${BOX}, frame(behind(px(0, 0, "g"))), frame(px(1, 1, "r")))\n`, "f", (b, r) => assert.deepEqual(rows(b, r), ["g..../...../.....", "...../.r.../....."]));
});

test("only goes with the track's other options, and the check counts what behind() draws off the canvas", async () => {
  const fx = `fx("f", ${BOX}, behind(px(1, 1, "g")), px(3, 1, "r"))\n`;
  await built(fx + `anim("t", { tracks: [{ asset: "f", only: "behind", as: "k" }] })\n`, "t", (b, r) => assert.equal(rows(b, r)[0], "...../.k.../....."));
  await built(fx + `anim("t", { tracks: [{ asset: "f", only: "front", show: [50, 100] }] })\n`, "t", (b, r) => assert.deepEqual(rows(b, r), ["...../...../.....", "...../...r./....."]));
  const { project } = await load({ "art.dgpx.js": HEAD + `fx("f", ${BOX}, behind(px(9, 1, "g")), px(1, 1, "r"))\n` });
  try {
    assert.ok(checkArt(new Renderer(project)).warnings.some((w) => w.rule === "clipped" && w.asset === "f"));
  } finally {
    project.dispose();
  }
});

test("tracksOnly: each side goes in as frames of its own, on either side of the body", async () => {
  const body = `anim("body", { w: 5, h: 3, pivot: [2, 2], loop: false }, frame({ ms: 50 }, rect(2, 0, 1, 3, "k")), frame({ ms: 50 }, rect(3, 0, 1, 3, "k")))\n`;
  const art = body + `fx("f", ${BOX}, behind(px(1, 1, "g")), px(3, 2, "r"))\nanim("t", { tracks: [{ asset: "f", only: "behind" }, "body", { asset: "f", only: "front" }] })\nsheet("s", ["t"], { tracksOnly: true })\n`;
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    const { json, image } = packSheet(project.sheets.get("s")!, r, 32);
    const cues = json.animations.find((a) => a.name === "t")!.cues!;
    assert.deepEqual(cues.map((c) => [c.asset, c.order, c.made]), [["t#0", -1, true], ["body", 0, undefined], ["t#2", 1, true]]);
    assert.deepEqual(verifySheet(r, "s", json, encodePng(image, r.colors())), []);
  } finally {
    project.dispose();
  }
});

test("dgpx_steps: a pixel tells what drew it behind, and the write that shows is the front's when both drew there", async () => {
  const { project } = await load({ "art.dgpx.js": HEAD + `fx("f", ${BOX}, px(1, 1, "r"), behind(px(1, 1, "g"), px(2, 1, "g")))\n` });
  try {
    const both = tracePixel(project, "f", 0, 1, 1);
    assert.equal(both.writes.length, 2);
    assert.equal(both.writes[both.shown!].value, both.value);
    assert.equal(both.shown, 0);
    const alone = tracePixel(project, "f", 0, 2, 1);
    assert.equal(alone.writes.length, 1);
    assert.equal(alone.shown, 0);
  } finally {
    project.dispose();
  }
});

test("behind and only: what they refuse", async () => {
  await fails(`sprite("t", { w: 5, h: 3 }, behind(px(0, 0, "g")))\n`, /behind\(\) goes in an fx\(\); here it is in sprite\(\) 't'/);
  await fails(`anim("t", { w: 5, h: 3, frames: 2 }, frame(behind(px(0, 0, "g"))))\n`, /behind\(\) goes in an fx\(\); here it is in anim\(\) 't'/);
  await fails(`fx("t", { w: 5, h: 3, pivot: [2, 2], ms: [50], after: [behind(px(0, 0, "g"))] }, px(1, 1, "r"))\n`, /here it is in an after: list/);
  await fails(`fx("t", ${BOX}, behind(frame(px(0, 0, "g"))))\n`, /frame\(\) belongs in an anim\(\); here it is in a behind\(\)/);
  await fails(`fx("t", ${BOX}, behind({ above: 1.5 }, px(0, 0, "g")))\n`, /above is 1\.5; it is a row/);
  await fails(`fx("t", ${BOX}, behind({ below: 1 }, px(0, 0, "g")))\n`, /behind\(\) has no option 'below'/);
  await fails(`fx("t", { ...${BOX}, flip: "x" }, behind(px(0, 0, "g")))\n`, /would change only the merged ones/);
  await fails(`fx("f", ${BOX}, px(1, 1, "r"))\nanim("t", { tracks: [{ asset: "f", only: "front" }] })\n`, /has no behind\(\) in it/);
  await fails(`fx("f", ${BOX}, behind(px(1, 1, "r")))\nanim("t", { tracks: [{ asset: "f", only: "back" }] })\n`, /only is "back"; it is "behind" or "front"/);
});
