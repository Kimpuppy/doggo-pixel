// fx(): defaults and frame times; fade() in Bayer order; the clock helpers; the fx-tail and loop-seam rules;
// dgpx_look and dgpx_describe output.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { describeTool, lookTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { decodePng } from "../src/output/png.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}

const rows = (art: string, name: string) => built(art, (r) => r.build(name).frames.map((f) => ascii(f, r.keys).replace(/\r?\n/g, "/")));

async function fails(art: string, name: string, message: RegExp) {
  await assert.rejects(built(art, (r) => r.build(name)), (e: unknown) => e instanceof DgpxError && message.test(e.message));
}

async function looked(art: string, input: Record<string, unknown>) {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-fx-"));
  writeFileSync(path.join(root, "art.dgpx.js"), HEAD + art);
  const r = await lookTool(new Workspace(root), { path: "art.dgpx.js", ...input } as Parameters<typeof lookTool>[1]);
  return { text: r.text, img: decodePng(r.images[0]) };
}

const color = (img: ReturnType<typeof decodePng>, x: number, y: number) => [...img.data.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 3)];

test("fx: plays once, no edge whatever style() says, ms gives the frames and their times, the pivot is stated", async () => {
  const art = `style({ edge: "k" })\nfx("spark", { w: 3, h: 3, pivot: [1, 2], ms: [40, 60.4] }, (c) => c.px(c.frame, 0, "r"))\n`;
  await built(art, (r) => {
    const b = r.build("spark");
    assert.deepEqual([b.kind, b.loop, b.fx, b.durations, b.pivot], ["anim", false, true, [40, 60], { x: 1, y: 2 }]);
    assert.equal(r.edgeRule(r.project.assets.get("spark")!), "none");
  });
  // a frame's own ms or hold still wins over the list
  await built(`fx("a", { w: 1, h: 1, pivot: [0, 0], fps: 10, ms: [40, 60] }, frame({ ms: 5 }), frame({ hold: 2 }))\n`, (r) => assert.deepEqual(r.build("a").durations, [5, 200]));
  await fails(`fx("a", { w: 1, h: 1 })\n`, "a", /an fx states its pivot/);
  await fails(`fx("a", { w: 1, h: 1, pivot: [0, 0], ms: [40, 0] })\n`, "a", /ms is an array; it is a list of 2 frame times/);
  await fails(`fx("a", { w: 1, h: 1, pivot: [0, 0], frames: 3, ms: [40] })\n`, "a", /a list of 3 frame times/);
  await assert.rejects(built(`fx("a", { w: 1, h: 1, pivot: [0, 0], tracks: [] })\n`, () => 0), /fx 'a' has no option 'tracks'/);
  // a variant with a base takes its pivot, and an fx looping is told so
  await built(`fx("a", { w: 1, h: 1, pivot: [0, 0], ms: [10, 10, 10] })\nfx("b", { base: "a", loop: true })\n`, (r) => assert.deepEqual([r.build("b").loop, r.build("b").pivot], [true, { x: 0, y: 0 }]));
});

test("fade: Bayer order, palette keys kept, in a region, from a side or a point; a bad one is told", async () => {
  const solid = `rect(0, 0, 4, 4, "r")`;
  const at = async (args: string) => (await rows(`sprite("s", { w: 4, h: 4 }, ${solid}, ${args})\n`, "s"))[0];
  assert.equal(await at("fade(0)"), "rrrr/rrrr/rrrr/rrrr");
  assert.equal(await at("fade(1)"), "..../..../..../....");
  assert.equal(await at("fade(0.5)"), ".r.r/r.r./.r.r/r.r.");
  assert.equal(await at("fade(0.25)"), ".r.r/rrrr/.r.r/rrrr");
  // the first pixels to go are the matrix's lowest: 0 at (0,0), 1 at (2,2)
  assert.equal(await at("fade(0.1)"), ".rrr/rrrr/rr.r/rrrr");
  assert.equal(await at('fade(1, { region: [0, 0, 2, 4] })'), "..rr/..rr/..rr/..rr");
  // from a side: the far side stays until the front reaches it
  assert.equal(await at('fade(0.5, { from: "left" })'), "...r/..rr/...r/..rr");
  const left = await at('fade(0.4, { from: "left" })');
  const count = (s: string, col: number) => s.split("/").filter((row) => row[col] === ".").length;
  assert.ok(count(left, 0) > count(left, 3), left);
  const right = await at('fade(0.4, { from: "right" })');
  assert.ok(count(right, 3) > count(right, 0), right);
  const point = await at("fade(0.3, { from: [0, 0] })");
  assert.equal(point[0], ".", point);
  assert.equal(await at('fade(1, { from: "top" })'), "..../..../..../....");
  // a fade in a function item, and its steps traced like any op
  assert.deepEqual(await rows(`sprite("s", { w: 2, h: 1 }, (c) => { c.rect(0, 0, 2, 1, "g"); c.fade(1, { region: [1, 0, 1, 1] }) })\n`, "s"), ["g."]);

  await fails(`sprite("s", { w: 1, h: 1 }, fade(2))\n`, "s", /amount \(argument 1\) is 2/);
  await fails(`sprite("s", { w: 1, h: 1 }, fade(1, { form: "left" }))\n`, "s", /has no option 'form'/);
  await fails(`sprite("s", { w: 1, h: 1 }, fade(1, { from: "up" }))\n`, "s", /from is "up"/);
  await fails(`sprite("s", { w: 1, h: 1 }, fade(1, { region: [0, 0, 1] }))\n`, "s", /region is an array/);
});

test("seg and ease: a stretch of the clock from 0 to 1, held outside; the same pixels on every build", async () => {
  const art = `fx("a", { w: 3, h: 1, pivot: [0, 0], ms: [50, 50, 50] }, (c) => {
    const u = seg(c.t, 25, 75)
    c.px(Math.round(ease.out(u) * 2), 0, "k")
    if (c.frame === 2) c.px(Math.round(ease.in(0.5) * 4), 0, "r")
  })\n`;
  assert.deepEqual(await rows(art, "a"), ["k..", "..k", ".rk"]);
  assert.deepEqual(await rows(art, "a"), await rows(art, "a"));
  await built(`sprite("s", { w: 1, h: 1 }, (c) => { if (seg(5, 5, 5) !== 1 || seg(4, 5, 5) !== 0) c.px(0, 0, "k") })\n`, (r) => assert.equal(r.build("s").frames[0].get(0, 0), 0));
  await fails(`sprite("s", { w: 1, h: 1 }, (c) => seg(c.nothing, 0, 1))\n`, "s", /seg\(t, a, b\) takes three numbers/);
});

test("cycle: which time round and how far through, k times a loop from a phase; any time folds into the loop", async () => {
  // each case that comes out as it should lights its px
  const cases = [
    "[cycle(250, 1000), [0, 0.25]]", // once a loop: how far through it
    "[cycle(1250, 1000), [0, 0.25]]", // past the loop's end, folded back in
    "[cycle(-250, 1000), [0, 0.75]]", // before its start too
    "[cycle(600, 1000, 3), [1, 0.8]]", // three times round: the second time, most of the way
    "[cycle(900, 1000, 3, 0.5), [0, 0.2]]", // half a round in, the third round runs over the end into the first
  ];
  const art = `sprite("s", { w: ${cases.length}, h: 1 }, (c) => {
    const ok = [${cases.join(", ")}].map(([[n, u], [m, v]]) => n === m && Math.abs(u - v) < 1e-9)
    ok.forEach((o, i) => { if (o) c.px(i, 0, "k") })
  })\n`;
  assert.deepEqual(await rows(art, "s"), ["k".repeat(cases.length)]);
  await fails(`sprite("s", { w: 1, h: 1 }, (c) => cycle(10, 100, 1.5))\n`, "s", /cycle\(\): k is 1\.5; it is how many times round a loop, a whole number from 1/);
  await fails(`sprite("s", { w: 1, h: 1 }, (c) => cycle(10, 0))\n`, "s", /cycle\(\): loop is 0; it is the loop's length in ms, more than 0/);
  await fails(`sprite("s", { w: 1, h: 1 }, (c) => cycle(c.nothing, 100))\n`, "s", /cycle\(t, loop, k, phase\) takes numbers/);
});

test("fx-tail: a last frame with much of the fullest frame still drawn is told; a faded one and a loop are not", async () => {
  const report = (art: string) => built(art, (r) => checkArt(r));
  const drop = `fx("a", { w: 8, h: 2, pivot: [0, 0], ms: [40, 40] }, rect(0, 0, 8, 2, "r"), frame(), frame(rect(0, 0, 4, 2, "_")))\n`;
  const told = await report(drop);
  assert.equal(told.ok, false);
  assert.deepEqual(told.warnings.map((w) => [w.rule, w.asset, w.frames]), [["fx-tail", "a", [1]]]);
  assert.match(told.warnings[0].message, /still draws 8 px, 50% of its fullest \(16 px\)/);

  const faded = `fx("a", { w: 8, h: 2, pivot: [0, 0], ms: [40, 40] }, rect(0, 0, 8, 2, "r"), frame(), frame(fade(0.9)))\n`;
  assert.deepEqual((await report(faded)).warnings, []);
  const empty = `fx("a", { w: 8, h: 2, pivot: [0, 0], ms: [40, 40] }, frame(rect(0, 0, 8, 2, "r")), frame())\n`;
  assert.deepEqual((await report(empty)).warnings, []);
  const looping = `fx("a", { w: 8, h: 2, pivot: [0, 0], ms: [40, 40], loop: true }, rect(0, 0, 8, 2, "r"), frame(), frame(fade(0.1)))\n`;
  assert.deepEqual((await report(looping)).warnings, []);
  // an anim is no fx
  assert.deepEqual((await report(`anim("a", { w: 8, h: 2, loop: false }, rect(0, 0, 8, 2, "r"), frame(), frame(px(0, 0, "k")))\n`)).warnings, []);
  // the pivot of an fx is a place, not a thing it draws on
  const clear = await report(`fx("a", { w: 8, h: 2, pivot: [7, 1], ms: [40, 40] }, frame(px(0, 0, "r")), frame())\n`);
  assert.deepEqual(clear.look.filter((l) => l.rule === "pivot-clear"), []);
});

test("loop-seam: a loop's last step well over its usual one is a LOOK entry, and never a warning", async () => {
  const report = (art: string) => built(art, (r) => checkArt(r));
  // a block growing a row a frame, then back to one row all at once
  const moves = `anim("a", { w: 12, h: 12, frames: 6, fps: 10 }, (c) => c.rect(0, 0, 12, c.frame + 1, "r"))\n`;
  const r = await report(moves);
  const seam = r.look.filter((l) => l.rule === "loop-seam");
  assert.deepEqual(seam.map((l) => [l.asset, l.frames]), [["a", [5, 0]]]);
  assert.match(seam[0].message, /from frame 5 to 0 changes 60 px; a step usually changes 12/);
  assert.equal(r.warnings.filter((w) => w.rule === "loop-seam").length, 0);
  // two poses in turn: the seam is as big as the steps inside the loop, and no jump of its own
  const poses = `anim("a", { w: 8, h: 2, frames: 6, fps: 10 }, (c) => c.rect(0, 0, 8, 2, [0, 1, 2].includes(c.frame) ? "r" : "k"), (c) => c.px(c.frame, 0, "g"))
`;
  assert.deepEqual((await report(poses)).look.filter((l) => l.rule === "loop-seam"), []);
  // an even loop, a pingpong and a one-shot have no such step
  const even = `anim("a", { w: 4, h: 1, frames: 4, fps: 10 }, (c) => c.px(c.frame, 0, "r"))\n`;
  assert.deepEqual((await report(even)).look.filter((l) => l.rule === "loop-seam"), []);
  const ping = moves.replace("fps: 10", 'fps: 10, dir: "pingpong"');
  assert.deepEqual((await report(ping)).look.filter((l) => l.rule === "loop-seam"), []);
  const once = moves.replace("fps: 10", "fps: 10, loop: false");
  assert.deepEqual((await report(once)).look.filter((l) => l.rule === "loop-seam"), []);
});

test("an fx has no l-corner or banding entries; the same drawing as a sprite has, and a file of only effects says why they did not run", async () => {
  const CORNER = `line(0, 0, 3, 0, "g"), line(3, 1, 7, 1, "g")`;
  const BANDS = Array.from({ length: 10 }, (_, y) => `rect(0, ${y}, 10, 1, "${y % 2 ? "r" : "g"}")`).join(", ");
  const check = (art: string) => built(art, (r) => checkArt(r));
  const asSprite = await check(`sprite("a", { w: 12, h: 12 }, ${CORNER})\nsprite("b", { w: 10, h: 10 }, ${BANDS})\n`);
  assert.ok(asSprite.look.some((l) => l.rule === "l-corner" && l.asset === "a"), "the sprite's corner");
  assert.ok(asSprite.look.some((l) => l.rule === "banding" && l.asset === "b"), "the sprite's bands");
  const FX = (name: string, items: string) => `fx("${name}", { w: 12, h: 12, pivot: [0, 0], ms: [40, 40] }, ${items}, (c) => c.fade(c.frame * 0.8))\n`;
  const asFx = await check(FX("a", CORNER) + FX("b", BANDS));
  assert.deepEqual(asFx.look.filter((l) => l.rule === "l-corner" || l.rule === "banding"), []);
  for (const rule of ["l-corner", "banding"]) assert.match(asFx.notRun.find((n) => n.rule === rule)!.reason, /fx\(\) assets are left out/);
  assert.ok(asFx.ran.includes("noise"), "the other rules still read it");
});

test("dgpx_look on: a color or an asset under the frames, pivot on pivot at the same time; a wrong one is told", async () => {
  const art = `sprite("dot", { w: 2, h: 1 }, px(0, 0, "r"))
anim("bg", { w: 4, h: 4, pivot: [1, 1], loop: false }, frame({ ms: 100 }, rect(0, 0, 4, 4, "g")), frame({ ms: 100 }, rect(0, 0, 4, 4, "k")))
anim("mover", { w: 2, h: 2, pivot: [0, 0], loop: false }, frame({ ms: 100 }, px(0, 0, "r")), frame({ ms: 100 }, px(1, 1, "r")))
`;
  const red = [0xc2, 0x26, 0x1f];
  const onColor = await looked(art, { assets: "dot", on: "#102030", scale: 2 });
  assert.deepEqual([color(onColor.img, 0, 0), color(onColor.img, 2, 0)], [red, [0x10, 0x20, 0x30]]);
  assert.match(onColor.text, /; on #102030/);

  // the bg's pivot is one pixel in, so the mover's frame covers the bg's (1,1) to (2,2); frame 1 is bg's frame 1
  const onAsset = await looked(art, { assets: "mover", frames: "1", on: "bg", scale: 1 });
  assert.deepEqual([color(onAsset.img, 0, 0), color(onAsset.img, 1, 1)], [[0x1a, 0x14, 0x24], red]);
  const first = await looked(art, { assets: "mover", frames: "0", on: "bg", scale: 1 });
  assert.deepEqual([color(first.img, 0, 0), color(first.img, 1, 1)], [red, [0x4c, 0x8a, 0x44]]);

  await assert.rejects(looked(art, { assets: "dot", on: "gb" }), /on "gb" is neither "#rrggbb" nor an asset/);
});

test("dgpx_look of an fx: each frame's start over it and the frames at 1x below; of an anim with one as a track too", async () => {
  const fx = `fx("a", { w: 4, h: 2, pivot: [0, 0], ms: [40, 60] }, rect(0, 0, 4, 2, "r"), frame(), frame(fade(0.9)))\n`;
  const scale = 4;
  const { img, text } = await looked(fx, { assets: "a", frames: "all", scale });
  // two frames side by side (4 px wide + a gap of 4), a band of 14 for the times, then the 1x row after a gap
  assert.equal(img.w, 2 * 4 * scale + 4);
  assert.equal(img.h, 14 + 2 * scale + 4 + 2);
  assert.match(text, /over each frame its start in ms, below them at 1x/);
  // white digits in the band over the second frame ("40"), the 1x frame under the first: red
  const second = 4 * scale + 4;
  const white = Array.from({ length: 10 }, (_, y) => color(img, second, 2 + y)).filter((c) => c.join() === "255,255,255");
  assert.ok(white.length > 0);
  assert.deepEqual(color(img, 0, 14 + 2 * scale + 4), [0xc2, 0x26, 0x1f]);

  // a scale of 1 has no row of its own to add
  const small = await looked(fx, { assets: "a", frames: "all", scale: 1 });
  assert.equal(small.img.h, 14 + 2);
  assert.doesNotMatch(small.text, /below them at 1x/);

  // many big frames keep their size and go without the row
  const many = await looked(`fx("m", { w: 112, h: 64, pivot: [0, 0], ms: [${Array(22).fill(10).join(",")}] }, (c) => c.px(c.frame, 0, "r"))
`, { assets: "m", frames: "all" });
  assert.match(many.text, /at 2x, 4 a row/);
  assert.doesNotMatch(many.text, /below them at 1x/);

  const merged = await looked(fx + `sprite("body", { w: 4, h: 2 }, px(0, 0, "k"))\nanim("both", { tracks: ["body", { asset: "a", at: 0, x: 0, y: 0 }] })\n`, { assets: "both", frames: "all", scale: 4 });
  assert.match(merged.text, /over each frame its start/);
  // a plain anim's picture has neither
  const plain = await looked(`anim("p", { w: 4, h: 2, frames: 2 }, (c) => c.px(c.frame, 0, "r"))\n`, { assets: "p", frames: "all", scale: 4 });
  assert.equal(plain.img.h, 2 * 4);
});

test("dgpx_describe of an fx: start, time, px drawn, box and keys by frame, and its fullest", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-fx-"));
  writeFileSync(path.join(root, "art.dgpx.js"), HEAD + `fx("a", { w: 6, h: 3, pivot: [0, 0], ms: [40, 60, 20] }, frame(px(1, 1, "r")), frame(rect(0, 0, 3, 2, "k"), px(0, 0, "r")), frame())\nanim("still", { w: 1, h: 1, frames: 2 }, (c) => c.px(0, 0, c.frame ? "r" : "k"))\n`);
  const ws = new Workspace(root);
  assert.deepEqual((await describeTool(ws, { path: "art.dgpx.js", asset: "a" })).split("\n"), [
    "a: 3 frames, 120 ms, once; each frame: start (ms it lasts), px drawn, box, keys by use",
    "  f0 0 (40): 1 px, box 1,1 1x1, r",
    "  f1 40 (60): 6 px, box 0,0 3x2, kr",
    "  f2 100 (20): nothing drawn",
    "  fullest: f1 at 40 ms, 6 px",
  ]);
  assert.deepEqual((await describeTool(ws, { path: "art.dgpx.js", asset: "a", frame: 0 })).split("\n").slice(1), ["  f0 0 (40): 1 px, box 1,1 1x1, r"]);
  await assert.rejects(describeTool(ws, { path: "art.dgpx.js", asset: "a", frame: 3 }), /frame 3 is not a frame of 'a'/);
  // an anim that is no fx is read as before
  await assert.rejects(describeTool(ws, { path: "art.dgpx.js", asset: "still" }), /no frame of it draws a pose\(\)/);
});
