// c.point("nearHand") in an fx gives that point of the figure before it on a track of an anim, at the frame's start (or at t ms of
// its own clock), in the fx's own px. Built alone it is undefined; on a track the fx is drawn again with the figure there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { storyText, tracePixel } from "../src/render/trace.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", t: "#222222", w: "#ffffff" })
`;
// a stand-in whose hand moves a px right each 100 ms frame, marked a figure with its hand
const FIGURE = `fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[6, 5], [7, 5]], head: [[5, 2], [6, 2]] } }, (c) => c.rect(4 + c.frame, 2, 2, 7, "k"))\n`;
// a speck 3 px over the hand, where the hand is: nothing where there is none
const BEAM = (body = `const p = c.point("nearHand"); if (p) c.px(p[0], p[1] - 3, "g")`, opts = "") => `fx("beam", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100]${opts} }, (c) => { ${body} })\n`;
const scene = (track = `"beam"`, more = "") => `anim("t", { loop: false${more}, tracks: [{ asset: "man", until: 200 }, ${track}] })\n`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
/** Where key g is in each frame. */
const greens = (frames: { w: number; data: Iterable<number> }[], g: number) => frames.map((f) => [...f.data].flatMap((v, n) => (v === g ? [[n % f.w, Math.floor(n / f.w)]] : [])));

test("on a track c.point gives the figure's hand on each of its frames; built alone, nothing", async () => {
  const read = await built(FIGURE + BEAM() + scene(), (r) => {
    const key = (k: string) => [..."kgtw"].indexOf(k) + 1;
    return { scene: greens(r.build("t").frames, key("g")), alone: r.build("beam"), durations: r.build("t").durations };
  });
  assert.deepEqual(read.scene, [[[6, 2]], [[7, 2]]]);
  assert.deepEqual(read.durations, [100, 100]);
  // alone it drew nothing; it says it asks
  assert.ok(read.alone.frames.every((f) => f.data.every((v) => v === 0)));
  assert.equal(read.alone.readsFigures, true);
});

test("a placed track gets the point in its own px; c.point(name, t) reads another time; a name no figure has is undefined", async () => {
  const key = (k: string) => [..."kgtw"].indexOf(k) + 1;
  // placed 2 px right and 1 down (pivot [0, 0]): the hand at (6, 5) on the anim is (4, 4) on its canvas, drawn back at (6, 2)
  const placed = await built(FIGURE + BEAM() + scene(`{ asset: "beam", x: 2, y: 1 }`), (r) => greens(r.build("t").frames, key("g")));
  assert.deepEqual(placed, [[[6, 2]], [[7, 2]]]);
  // the hand as it is at 150 ms, on both frames
  const later = await built(FIGURE + BEAM(`const p = c.point("nearHand", 150); if (p) c.px(p[0], p[1] - 3, "g")`) + scene(), (r) => greens(r.build("t").frames, key("g")));
  assert.deepEqual(later, [[[7, 2]], [[7, 2]]]);
  // the head and the hand together, and a point no figure gives
  const both = await built(FIGURE + BEAM(`const [h, n, x] = [c.point("head"), c.point("nearHand"), c.point("tail")]; if (h && n && x === undefined) c.px(n[0] - h[0], n[1] - h[1], "g")`) + scene(), (r) => greens(r.build("t").frames, key("g")));
  assert.deepEqual(both, [[[1, 3]], [[1, 3]]]);
  // before the figure in the list (drawn behind it) it reads the first figure after it; with no figure, nothing
  const before = await built(FIGURE + BEAM() + `anim("t", { loop: false, tracks: ["beam", { asset: "man", until: 200 }] })\n`, (r) => greens(r.build("t").frames, key("g")));
  assert.deepEqual(before, [[[6, 2]], [[7, 2]]]);
  const none = await built(FIGURE + BEAM() + `anim("t", { loop: false, tracks: ["beam"] })\n`, (r) => greens(r.build("t").frames, key("g")));
  assert.deepEqual(none, [[], []]);
  // a figure before it and one after it: the one before
  const OTHER = `fx("other", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[2, 12]] } }, (c) => c.rect(12, 2, 2, 7, "k"))\n`;
  const between = await built(FIGURE + OTHER + BEAM() + `anim("t", { loop: false, tracks: [{ asset: "man", until: 200 }, "beam", { asset: "other", until: 200 }] })\n`, (r) => greens(r.build("t").frames, key("g")));
  assert.deepEqual(between, [[[6, 2]], [[7, 2]]]);
});

test("a tracksOnly sheet gets the track drawn again as a row of its own; a lagged track reads the figure as it was", async () => {
  const key = (k: string) => [..."kgtw"].indexOf(k) + 1;
  const cue = await built(FIGURE + BEAM() + scene(`"beam"`), (r) => {
    const c = r.build("t").cues!.find((q) => q.cue.asset.startsWith("t#"))!;
    return { name: c.cue.asset, frames: greens(c.picture().frames, key("g")), plain: r.build("t").cues!.some((q) => q.cue.asset === "beam") };
  });
  assert.deepEqual(cue, { name: "t#1", frames: [[[6, 2]], [[7, 2]]], plain: false });
  // and the sheet plays back as the merged frames
  const problems = await built(FIGURE + BEAM() + scene() + `sheet("s", ["t"], { tracksOnly: true })
`, (r) => {
    const { image, json } = packSheet(r.project.sheets.get("s")!, r, 32);
    return verifySheet(r, "s", json, encodePng(image, r.colors()));
  });
  assert.deepEqual(problems, []);
  // lag 100: at 100 ms it shows its first frame, made with the hand at 0 ms
  const lagged = await built(FIGURE + BEAM() + scene(`{ asset: "beam", lag: 100 }`), (r) => greens(r.build("t").frames, key("g")));
  assert.deepEqual(lagged, [[], [[6, 2]], [[7, 2]]]);
});

test("an fx that asks c.point plays once on a track; c.point takes a name and a time", async () => {
  await assert.rejects(
    built(FIGURE + BEAM(undefined, ", loop: true") + `anim("t", { tracks: [{ asset: "man", until: 400 }, { asset: "beam", until: 400 }] })\n`, (r) => r.build("t")),
    /track 'beam' repeats it, and it asks c\.point: the figure is somewhere else each time round/,
  );
  for (const [said, shown] of [["c.point()", `c.point() is given nothing; it takes a figure's point`], ["c.point(3)", `c.point() is given 3; it takes`], [`c.point("nearHand", "x")`, `c.point("nearHand", t) is given "x" for t; it is ms of the fx's own clock`]]) {
    await assert.rejects(
      built(FIGURE + BEAM(`${said}`) + scene(), (r) => r.build("t")),
      (e: Error) => e.message.includes(shown),
      said,
    );
  }
});

test("the check reads an fx that asks c.point as drawn on its first track, not as it draws alone", async () => {
  const dupes = (art: string) => built(art, (r) => checkArt(r).warnings.filter((w) => w.rule === "duplicate-frame").map((w) => w.asset));
  // alone its two frames are both empty: all the same. On the track the speck moves with the hand
  assert.deepEqual(await dupes(FIGURE + BEAM()), ["beam"]);
  assert.deepEqual(await dupes(FIGURE + BEAM() + scene()), []);
  // what it clips is told once: a px off the canvas on each frame, drawn alone and again
  const clipped = await built(FIGURE + BEAM(`c.px(-1, 0, "g"); const p = c.point("nearHand"); if (p) c.px(p[0], p[1] - 3, "g")`) + scene(), (r) => checkArt(r).warnings.filter((w) => w.rule === "clipped" && w.asset === "beam").map((w) => w.message));
  assert.equal(clipped.length, 1);
  assert.match(clipped[0], /^2 px drawn outside/);
});

test("a base: variant is drawn again on its base drawn again; the check reads the first anim of the file, with that drawing's notes", async () => {
  const key = (k: string) => [..."kgtw"].indexOf(k) + 1;
  const variant = await built(FIGURE + BEAM() + `fx("white", { base: "beam", swap: { g: "w" } })\n` + scene(`"white"`), (r) => ({ px: greens(r.build("t").frames, key("w")), readsFigures: r.build("white").readsFigures }));
  assert.deepEqual(variant, { px: [[[6, 2]], [[7, 2]]], readsFigures: true });
  // two anims, the hand moving in the first and still in the second: the check reads the first, whatever was built before or asked
  const STILL = `fx("still", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[6, 5]] } }, (c) => c.rect(4, 2, 2, 7, "k"))\n`;
  const art = FIGURE + STILL + BEAM() + scene() + `anim("u", { loop: false, tracks: [{ asset: "still", until: 200 }, "beam"] })\n`;
  const dupes = (r: Renderer, only?: string[]) => checkArt(r, only).warnings.filter((w) => w.rule === "duplicate-frame" && w.asset === "beam").length;
  assert.deepEqual(await built(art, (r) => [dupes(r), (r.build("u"), dupes(r)), dupes(r, ["beam"])]), [0, 0, 0]);
  assert.equal(await built(art, (r) => (r.build("u"), dupes(r, ["beam"]))), 0);
  // a turn it makes only with the figure is told, from the notes of that drawing
  const SPEAR = `sprite("spear", { w: 7, h: 1 }, rect(0, 0, 7, 1, "w"))\n`;
  const turned = await built(FIGURE + SPEAR + BEAM(`const p = c.point("nearHand"); if (p) c.stamp("spear", p[0], p[1], { rot: 30 })`) + scene(), (r) => checkArt(r).look.filter((l) => l.rule === "turn").map((l) => l.asset));
  assert.ok(turned.includes("beam"), JSON.stringify(turned));
});

test("dgpx_steps tells a px of a track drawn again as that track's, without going into the fx built alone", async () => {
  const { project } = await load({ "art.dgpx.js": HEAD + FIGURE + BEAM() + scene() });
  try {
    const story = storyText(tracePixel(project, "t", 1, 7, 2), new Renderer(project).keys).join("\n");
    assert.match(story, /track 'beam' frame 1, drawn again with its figure \(c\.point\) wrote 'g'/);
    assert.doesNotMatch(story, /beam frame 1 at/);
  } finally {
    project.dispose();
  }
});
