// An anim of tracks can go straight on into another (next), a sheet keeping tracks apart carries it, and its last frame needn't be
// empty; the cues' body is the first figure when the anim has one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
`;
// a body caught in a state, held in it (a loop), and a spark that comes on with the catch
const PARTS = `anim("caught", { w: 5, h: 3, pivot: "bottom", loop: false }, frame({ ms: 100 }, px(1, 1, "k")), frame({ ms: 100 }, px(2, 1, "k")))
anim("held", { w: 5, h: 3, pivot: "bottom", loop: true }, frame({ ms: 80 }, px(2, 1, "k")), frame({ ms: 80 }, px(2, 0, "k")))
fx("spark", { w: 5, h: 3, pivot: "bottom", ms: [100, 100] }, frame(px(0, 0, "g")), frame(px(4, 0, "r")))
`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}

test("next on an anim of tracks: it goes on into the next state; a sheet that keeps tracks apart carries it", async () => {
  const art = PARTS + `anim("on", { next: "loop", tracks: ["caught", "spark"] })
anim("loop", { tracks: ["held"] })
sheet("s", ["on", "loop"], { tracksOnly: true })
`;
  await built(art, (r) => {
    assert.equal(r.build("on").next, "loop");
    const { json } = packSheet(r.project.sheets.get("s")!, r, 32);
    const on = json.animations.find((a) => a.name === "on")!;
    assert.equal(on.next, "loop");
    assert.ok(on.cues!.length === 2);
    assert.equal(json.animations.find((a) => a.name === "loop")!.next, undefined);
  });
});

test("next on an anim of tracks: its last frame goes straight on, so an effect still drawing there isn't left on", async () => {
  const fxLeft = (art: string) => built(PARTS + art, (r) => checkArt(r).warnings.filter((w) => w.rule === "fx-left").length);
  // the spark still draws in the last frame
  assert.equal(await fxLeft(`anim("on", { tracks: ["caught", "spark"] })\n`), 1);
  assert.equal(await fxLeft(`anim("on", { next: "held", tracks: ["caught", "spark"] })\n`), 0);
});

test("next on an anim of tracks: an asset it names, and an end to go on from", async () => {
  const fails = async (art: string, message: RegExp) => {
    const errors = await built(PARTS + art, (r) => checkArt(r).errors.map((e) => e.message));
    assert.ok(errors.some((m) => message.test(m)), errors.join("; "));
  };
  await fails(`anim("on", { next: "nothing", tracks: ["caught"] })\n`, /next is 'nothing', which is not an asset/);
  await fails(`anim("on", { next: 3, tracks: ["caught"] })\n`, /next is 3; it is the name of an asset/);
  await fails(`anim("on", { next: "caught", tracks: ["held"] })\n`, /next is 'caught', but this anim loops \(a track in it repeats\) and has no end to go on from/);
  await fails(`anim("on", { next: "caught", loop: true, tracks: ["caught"] })\n`, /next is 'caught', but this anim loops and has no end to go on from/);
});

test("cues: the body is the first figure, an fx loop too, when the anim has one; without, the first anim that is no effect", async () => {
  const STANDIN = `fx("idle", { w: 5, h: 3, pivot: "bottom", ms: [80, 80], loop: true, figure: true }, frame(px(2, 2, "k")), frame(px(2, 1, "k")))\n`;
  const order = (art: string) => built(PARTS + STANDIN + art + `sheet("s", ["t"], { tracksOnly: true })\n`, (r) => {
    const t = packSheet(r.project.sheets.get("s")!, r, 32).json.animations.find((a) => a.name === "t")!;
    return t.cues!.map((c) => `${c.asset} ${c.order}`);
  });
  // a prop that is an anim before the figure: the figure is the body
  assert.deepEqual(await order(`anim("t", { loop: false, tracks: ["caught", { asset: "idle", until: 200 }, "spark"] })\n`), ["caught -1", "idle 0", "spark 1"]);
  // with no figure marked, the first anim that is no effect, as before
  assert.deepEqual(await order(`anim("t", { loop: false, tracks: ["spark", "caught"] })\n`), ["spark -1", "caught 0"]);
});

test("next: a tracks anim takes it among its options", async () => {
  await assert.rejects(built(PARTS + `anim("on", { tracks: ["caught"], fps: 10, swap: { k: "g" } })\n`, (r) => r.build("on")), (e: unknown) => e instanceof DgpxError && /tracks take w, h, pivot, fps, loop, dir, figure, next, rest and overscan only; got swap/.test(e.message));
});
