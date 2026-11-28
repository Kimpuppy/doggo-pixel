// hits and marks: what a game does around a frame, carried to the sheet and played in the GIF; tracks with a time and a place.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { exportTool, lookTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { gifPlay } from "../src/output/export.ts";
import { readGif } from "../src/output/read.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
`;
// three frames of 100, 60 and 40 ms, a pixel in a different place on each
const KICK = `anim("kick", { w: 4, h: 2, loop: false, hits: [{ frame: 1, freeze: 80, shake: { amp: 2, ms: 100 } }], marks: { cancel: 2 } },
  frame({ ms: 100 }, px(0, 0, "k")), frame({ ms: 60 }, px(1, 0, "k")), frame({ ms: 40 }, px(2, 0, "k")))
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

async function fails(art: string, name: string, message: RegExp) {
  await assert.rejects(built(art, name, () => 0), (e: unknown) => e instanceof DgpxError && message.test(e.message));
}

const rows = (b: ReturnType<Renderer["build"]>, r: Renderer) => b.frames.map((f) => ascii(f, r.keys).replace(/\r?\n/g, "/"));

test("hits and marks: the frame's start time is worked out; a variant keeps them; a bad one is told", async () => {
  await built(KICK + `anim("kick_red", { base: "kick", swap: { k: "r" } })\n`, "kick_red", (b) => {
    assert.deepEqual(b.hits, [{ frame: 1, at: 100, freeze: 80, shake: { amp: 2, ms: 100 } }]);
    assert.deepEqual(b.marks, { cancel: { frame: 2, at: 160 } });
  });
  const two = `frame({ ms: 50 }), frame({ ms: 50 })`;
  await fails(`anim("a", { w: 1, h: 1, hits: [{ frame: 2, freeze: 10 }] }, ${two})\n`, "a", /a hit's frame is 2; the frames are 0 to 1/);
  await fails(`anim("a", { w: 1, h: 1, hits: [{ frame: 1 }] }, ${two})\n`, "a", /the hit on frame 1 neither freezes nor shakes/);
  await fails(`anim("a", { w: 1, h: 1, hits: [{ frame: 1, freeze: 10 }, { frame: 1, freeze: 20 }] }, ${two})\n`, "a", /two hits on frame 1/);
  await fails(`anim("a", { w: 1, h: 1, hits: [{ frame: 1, shake: { amp: 0, ms: 10 } }] }, ${two})\n`, "a", /a shake's amp is 0/);
  await fails(`anim("a", { w: 1, h: 1, hits: [{ frame: 1, stun: 10 }] }, ${two})\n`, "a", /a hit has no 'stun'/);
  await fails(`anim("a", { w: 1, h: 1, marks: { cancel: 9 } }, ${two})\n`, "a", /mark 'cancel' is 9; the frames are 0 to 1/);
  await fails(`anim("a", { w: 1, h: 1, dir: "pingpong", marks: { cancel: 1 } }, ${two})\n`, "a", /hits and marks read the frames forward/);
});

test("the sheet carries hits and marks and checks them; an anim without them stays as it was", async () => {
  const art = KICK + `anim("plain", { w: 4, h: 2 }, frame(px(0, 0, "k")), frame(px(1, 1, "k")))\nsheet("s", ["kick", "plain"])\n`;
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    const { json } = packSheet(project.sheets.get("s")!, r, 32);
    assert.deepEqual(json.animations[0].hits, [{ frame: 1, at: 100, freeze: 80, shake: { amp: 2, ms: 100 } }]);
    assert.deepEqual(json.animations[0].marks, { cancel: { frame: 2, at: 160 } });
    assert.deepEqual(Object.keys(json.animations[1]), ["name", "frames", "fps", "loop", "dir"]);
  } finally {
    project.dispose();
  }
});

test("a GIF plays the hits: the freeze lengthens the frame, the shake throws the picture on the clock that doesn't stop", async () => {
  await built(KICK, "kick", (b) => {
    const { frames, delays } = gifPlay(b);
    // 100 ms, then frame 1 for 60 + 80 ms with the shake's 100 ms in 40 ms steps, then frame 2 and its hold
    assert.deepEqual(delays, [100, 40, 40, 20, 40, 540]);
    assert.ok(frames.every((f) => f.w === 8 && f.h === 6), "2 px more a side");
    const where = frames.map((f) => {
      const i = f.data.findIndex((v) => v !== 0);
      return [i % f.w, Math.floor(i / f.w)];
    });
    // the pixel is at 3 with the margin: 2 px right, then 1 px left (the fade), 1 px up, and still
    assert.deepEqual(where, [[2, 2], [5, 2], [2, 2], [3, 1], [3, 2], [4, 2]]);
  });
  // a freeze alone keeps the size and only adds time
  await built(`anim("a", { w: 2, h: 1, hits: [{ frame: 0, freeze: 30 }] }, frame({ ms: 50 }, px(0, 0, "k")), frame({ ms: 50 }, px(1, 0, "k")))\n`, "a", (b) => {
    const { frames, delays } = gifPlay(b);
    assert.deepEqual(delays, [80, 50]);
    assert.equal(frames[0], b.frames[0]);
  });
});

test("an effect is over when it ends: a plain track of a one-shot fx is gone then, where a one-shot anim holds; its GIF holds nothing", async () => {
  const BODY = `anim("body", { w: 3, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 100 }, px(0, 0, "k")), frame({ ms: 100 }, px(1, 0, "k")))\n`;
  const PUFF = `fx("puff", { w: 3, h: 1, pivot: [0, 0], ms: [50, 50] }, (c) => c.px(2, 0, c.frame ? "g" : "r"))\n`;
  await built(BODY + PUFF + `anim("t", { tracks: ["body", "puff"] })\n`, "t", (b, r) => {
    assert.deepEqual(b.durations, [50, 50, 100]);
    assert.deepEqual(rows(b, r), ["k.r", "k.g", ".k."]);
  });
  // on both sides of a body too
  await built(BODY + `fx("round", { w: 3, h: 1, pivot: [0, 0], ms: [50, 50] }, behind((c) => c.px(2, 0, "g")))\n` + `anim("t", { tracks: [{ asset: "round", only: "behind" }, "body"] })\n`, "t", (b, r) => {
    assert.deepEqual(rows(b, r), ["k.g", ".k."]);
    assert.deepEqual(b.durations, [100, 100]);
  });
  await built(BODY + `anim("spark", { w: 3, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 50 }, px(2, 0, "r")), frame({ ms: 50 }, px(2, 0, "g")))\nanim("t", { tracks: ["body", "spark"] })\n`, "t", (b, r) => {
    assert.deepEqual(rows(b, r), ["k.r", "k.g", ".kg"]);
  });
  // its own GIF: what it draws, then an empty hold; a last frame that is empty already is the hold
  await built(PUFF, "puff", (b) => {
    const { frames, delays } = gifPlay(b);
    assert.deepEqual(delays, [50, 50, 500]);
    assert.ok(frames[2].data.every((v) => v === 0));
  });
  await built(`fx("gone", { w: 3, h: 1, pivot: [0, 0], ms: [50, 50] }, (c) => { if (!c.frame) c.px(2, 0, "r") })\n`, "gone", (b) => {
    assert.deepEqual(gifPlay(b).delays, [50, 550]);
  });
  await built(`fx("hit", { w: 3, h: 1, pivot: [0, 0], ms: [50, 50], hits: [{ frame: 1, shake: { amp: 1, ms: 40 } }] }, (c) => c.px(2, 0, "r"))\n`, "hit", (b) => {
    const { frames, delays } = gifPlay(b);
    assert.deepEqual(delays, [50, 40, 10, 500]);
    assert.ok(frames.every((f) => f.w === 5 && f.h === 3));
    assert.ok(frames[3].data.every((v) => v === 0));
  });
  // a scene with an effect in it keeps its body in the hold, and goes on holding it as a track of another
  await built(BODY + PUFF + `anim("t", { tracks: ["body", "puff"] })\nanim("u", { tracks: ["t"] })\n`, "t", (b, r) => {
    const { frames, delays } = gifPlay(b);
    assert.deepEqual(delays, [50, 50, 600]);
    assert.equal(ascii(frames[2], r.keys).trim(), ".k.");
    assert.deepEqual(rows(r.build("u"), r), rows(b, r));
  });
  // a plain anim keeps its last frame in the hold
  await built(BODY, "body", (b) => assert.deepEqual(gifPlay(b).delays, [100, 600]));
});

test("dgpx_export writes and verifies a GIF that plays hits, and a sheet with them; dgpx_look tells them", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-hits-"));
  writeFileSync(path.join(root, "art.dgpx.js"), HEAD + KICK + `sheet("s", ["kick"])\n`);
  const ws = new Workspace(root);
  const out = await exportTool(ws, { path: "art.dgpx.js", targets: ["gif", "share", "sheet"], outDir: "out" });
  assert.deepEqual(out.errors ?? [], []);
  const g = readGif(readFileSync(path.join(root, "out/assets/kick.gif")));
  assert.deepEqual([g.w, g.h], [8, 6]);
  assert.deepEqual(g.frames.map((f) => f.delayCs), [10, 4, 4, 2, 4, 54]);
  const json = JSON.parse(readFileSync(path.join(root, "out/s.dgpxsheet.json"), "utf8"));
  assert.equal(json.animations[0].hits[0].freeze, 80);
  // the check on read-back sees a sheet whose hits no longer match
  const { project } = await load({ "art.dgpx.js": HEAD + KICK + `sheet("s", ["kick"])\n` });
  try {
    json.animations[0].hits[0].freeze = 10;
    assert.ok(verifySheet(new Renderer(project), "s", json, readFileSync(path.join(root, "out/s.png"))).some((p) => /hits/.test(p)));
  } finally {
    project.dispose();
  }
  const { text } = await lookTool(ws, { path: "art.dgpx.js", assets: "kick" });
  assert.match(text, /hits: frame 1 at 100 ms, freeze 80 ms, shake 2 px 100 ms/);
  assert.match(text, /marks: cancel frame 2/);
});

test("dgpx_look: a hit after a freeze says when it is seen", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-hits-"));
  writeFileSync(path.join(root, "art.dgpx.js"), HEAD + `anim("two", { w: 4, h: 2, loop: false, hits: [{ frame: 1, freeze: 80 }, { frame: 2, freeze: 40 }, { frame: 3, shake: { amp: 1, ms: 40 } }] }, frame({ ms: 100 }, px(0, 0, "k")), frame({ ms: 60 }, px(1, 0, "k")), frame({ ms: 60 }, px(2, 0, "k")), frame({ ms: 60 }, px(3, 0, "k")))\n`);
  const { text } = await lookTool(new Workspace(root), { path: "art.dgpx.js", assets: "two" });
  assert.match(text, /hits: frame 1 at 100 ms, freeze 80 ms; frame 2 at 160 ms \(seen at 240 ms\), freeze 40 ms; frame 3 at 220 ms \(seen at 340 ms\), shake 1 px 40 ms/);
});

test("next: an fx that goes on into a loop needn't fade; it is told, goes in the sheet, and has to be there", async () => {
  const LOOP = `fx("round", { w: 2, h: 2, pivot: [0, 0], loop: true, ms: [40, 40, 40] }, (c) => c.px(c.frame, 0, "k"))\n`;
  const IN = (more: string) => `fx("in", { w: 2, h: 2, pivot: [0, 0], ms: [40, 40]${more} }, (c) => c.rect(0, 0, 2, 1 + c.frame, "k"))\n`;
  const tails = async (art: string) => {
    const { project } = await load({ "art.dgpx.js": HEAD + art });
    try {
      return checkArt(new Renderer(project), ["in"]).warnings.filter((w) => w.rule === "fx-tail").length;
    } finally {
      project.dispose();
    }
  };
  assert.equal(await tails(LOOP + IN("")), 1);
  assert.equal(await tails(LOOP + IN(`, next: "round"`)), 0);
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-next-"));
  writeFileSync(path.join(root, "art.dgpx.js"), HEAD + LOOP + IN(`, next: "round"`) + `sheet("s", ["in", "round"])\n`);
  const ws = new Workspace(root);
  const { text } = await lookTool(ws, { path: "art.dgpx.js", assets: "in" });
  assert.match(text, /\nnext: round\n/);
  const out = await exportTool(ws, { path: "art.dgpx.js", targets: ["sheet"], outDir: "out" });
  assert.deepEqual(out.errors ?? [], []);
  const json = JSON.parse(readFileSync(path.join(root, "out/s.dgpxsheet.json"), "utf8"));
  assert.deepEqual(json.animations.map((a: { name: string; next?: string }) => [a.name, a.next]), [["in", "round"], ["round", undefined]]);
  await fails(LOOP + IN(`, next: "rond"`), "in", /next is 'rond', which is not an asset/);
  await fails(LOOP + IN(`, next: 3`), "in", /next is 3; it is the name of an asset/);
  await fails(LOOP + `fx("in", { w: 2, h: 2, pivot: [0, 0], loop: true, ms: [40, 40], next: "round" }, (c) => c.px(c.frame, 0, "k"))\n`, "in", /a loop has no end to go on from/);
  // an anim of tracks takes next too, but not one that loops because a track in it repeats
  await fails(LOOP + `anim("in", { w: 2, h: 2, next: "round", tracks: ["round"] })\n`, "in", /next is 'round', but this anim loops \(a track in it repeats\) and has no end to go on from/);
});

// a body that plays once in 2 frames, and a spark of 2 frames
const BODY = `anim("body", { w: 6, h: 2, loop: false, hits: [{ frame: 1, freeze: 50 }], marks: { settle: 1 } }, frame({ ms: 100 }, px(0, 1, "k")), frame({ ms: 100 }, px(1, 1, "k")))
anim("spark", { w: 2, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 60 }, px(0, 0, "r")), frame({ ms: 60 }, px(1, 0, "g")))
`;

test("a timed track starts at its time and is gone at its end; a one-shot body holds its last frame; the anim runs till the last ends", async () => {
  await built(BODY + `anim("t", { tracks: ["body", { asset: "spark", at: 150, x: 2, y: 0 }] })\n`, "t", (b, r) => {
    // cuts at 0, 100 (the body), 150, 210 (the spark), 270 (its end)
    assert.deepEqual(b.durations, [100, 50, 60, 60]);
    assert.equal(b.loop, false);
    assert.deepEqual(rows(b, r), ["....../k.....", "....../.k....", "..r.../.k....", "...g../.k...."]);
    // the body's hit and mark come along at their time
    assert.deepEqual(b.hits, [{ frame: 1, at: 100, freeze: 50 }]);
    assert.deepEqual(b.marks, { settle: { frame: 1, at: 100 } });
  });
  // until cuts it short; on a looping anim, it repeats till then
  await built(BODY + `anim("t", { tracks: ["body", { asset: "spark", at: 0, until: 90, x: 0, y: 0 }] })\n`, "t", (b) => assert.deepEqual(b.durations, [60, 30, 10, 100]));
  await built(
    BODY + `anim("flame", { w: 1, h: 1, pivot: [0, 0] }, frame({ ms: 30 }, px(0, 0, "r")), frame({ ms: 30 }, px(0, 0, "g")))\nanim("t", { tracks: ["body", { asset: "flame", at: 0, until: 100, x: 5, y: 0 }] })\n`,
    "t",
    (b, r) => {
      assert.deepEqual(b.durations, [30, 30, 30, 10, 100]);
      assert.deepEqual(rows(b, r).map((f) => f[5]), ["r", "g", "r", "g", "."]);
    },
  );
  // a sprite shows from at to until
  await built(BODY + `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "r"))\nanim("t", { tracks: ["body", { asset: "dot", at: 20, until: 40, x: 3, y: 0 }] })\n`, "t", (b, r) => {
    assert.deepEqual(b.durations, [20, 20, 60, 100]);
    assert.deepEqual(rows(b, r).map((f) => f[3]), [".", "r", ".", "."]);
  });
});

test("a looping body runs in whole loops past a timed track, and a function moves a track along its path", async () => {
  const loop = `anim("idle", { w: 6, h: 2 }, frame({ ms: 100 }, px(0, 1, "k")), frame({ ms: 100 }, px(1, 1, "k")))\n`;
  await built(loop + BODY + `anim("t", { tracks: ["idle", { asset: "spark", at: 150, x: 2, y: 0 }] })\n`, "t", (b) => {
    assert.equal(b.durations.reduce((a, d) => a + d, 0), 400);
    assert.equal(b.loop, true);
  });
  await built(BODY + `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "r"))\nanim("t", { tracks: ["body", { asset: "dot", at: 0, until: 100, x: (t) => t / 20, y: (t) => (t < 50 ? 0 : 1) }] })\n`, "t", (b, r) => {
    // it moves every 40 ms, not at each whole pixel: frames of 1 to 8 ms can't play
    assert.deepEqual(b.durations, [40, 40, 20, 100]);
    assert.deepEqual(rows(b, r)[0], "r...../k.....");
    assert.deepEqual(rows(b, r)[1], "..r.../k.....");
    assert.deepEqual(rows(b, r)[2], "....../k...r.");
  });
  // its moves leave no stretch under 20 ms beside the frames already there
  await built(BODY + `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "r"))\nanim("t", { tracks: ["body", { asset: "dot", at: 30, until: 200, x: (t) => t / 10, y: 0 }] })\n`, "t", (b) => {
    assert.ok(Math.min(...b.durations) >= 20, b.durations.join());
  });
  await fails(BODY + `anim("t", { tracks: ["body", { asset: "spark", at: 0, x: (t) => "far", y: 0 }] })\n`, "t", /x, y or below function gave "far" at 0 ms/);
});

test("placed tracks: any size, the canvas from w and h, the first track's pivot, and running off the canvas is told", async () => {
  const body = `sprite("man", { w: 2, h: 2, pivot: "bottom" }, rect(0, 0, 2, 2, "k"))\nanim("swing", { w: 3, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 50 }, px(0, 0, "r")), frame({ ms: 50 }, px(2, 0, "r")))\n`;
  await built(body + `anim("t", { w: 8, h: 4, tracks: [{ asset: "man", x: 2, y: 4 }, { asset: "swing", at: 0, x: 6, y: 0 }] })\n`, "t", (b, r) => {
    assert.deepEqual([b.w, b.h], [8, 4]);
    assert.deepEqual(b.pivot, { x: 2, y: 4 });
    assert.equal(rows(b, r)[0], "......r./......../.kk...../.kk.....");
    const told = checkArt(r, ["t"]).warnings.filter((w) => w.rule === "clipped");
    assert.equal(told.length, 1);
    assert.equal(told[0].frames?.join(), "1");
  });
  await fails(body + `anim("t", { tracks: ["man", { asset: "swing" }] })\n`, "t", /track 'swing' is 3x1; the tracks are one size, 2x2/);
  await fails(body + `anim("t", { tracks: ["swing", { asset: "man", x: 1 }] })\n`, "t", /x and y go together/);
  await fails(body + `anim("t", { tracks: ["swing", { asset: "man", at: -1, x: 1, y: 1 }] })\n`, "t", /at is -1/);
  await fails(body + `anim("t", { tracks: ["swing", { asset: "man", at: 40, until: 40, x: 1, y: 1 }] })\n`, "t", /until is 40; it is whole ms, after it starts/);
  await fails(body + `anim("t", { hits: [{ frame: 0, freeze: 10 }], tracks: ["swing"] })\n`, "t", /tracks take w, h, pivot, fps, loop, dir, figure, next, rest and overscan only; got hits/);
});
