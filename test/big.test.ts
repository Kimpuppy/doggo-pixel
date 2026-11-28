// Big art: canvas and share limits, and the paths that broke on big drawings and palettes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { capFinding, checkArt, LOOK_AT_MAX } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { exportArt } from "../src/output/export.ts";
import { encodeGif } from "../src/output/gif.ts";
import { Renderer } from "../src/render/build.ts";
import { Raster } from "../src/render/raster.ts";
import { readGif } from "./codecs.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#1a1424", g: "#8ccf63", G: "#4c8a44", w: "#f4ecd8" })\n`;
/** 300 keys, one character each. */
const PAL300 = `format(1)\nconst P = {}\nfor (let i = 0; i < 300; i++) P[String.fromCodePoint(0x4e00 + i)] = "#" + (i * 50000).toString(16).padStart(6, "0").slice(0, 6)\npal(P)\nconst K = Object.keys(P)\n`;

async function withRenderer<T>(body: string, use: (r: Renderer) => T, head = PAL): Promise<T> {
  const { project } = await load({ "art.dgpx.js": head + body });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}

/** Width and height from a PNG's header. */
const pngSize = (bytes: Uint8Array) => {
  const v = new DataView(bytes.buffer, bytes.byteOffset);
  return [v.getUint32(16), v.getUint32(20)];
};

test("GIF: a big noisy frame encodes (its data is pushed, not spread) and reads back", () => {
  const r = new Raster(512, 512);
  let s = 7;
  for (let i = 0; i < r.data.length; i++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    r.data[i] = (s >>> 16) % 201;
  }
  const colors = Array.from({ length: 200 }, (_, i) => ((i << 24) | 0xff) >>> 0);
  const gif = readGif(encodeGif([r], [100], colors));
  assert.deepEqual(gif.frames[0].indices, [...r.data]);
});

test("GIF: past 255 keys, an anim's GIF carries only the keys it uses", async () => {
  const body = `anim("a", { w: 3, h: 1, frames: 2 }, (c) => { c.px(0, 0, K[299]); c.px(1, 0, K[c.frame ? 5 : 150]) })\n`;
  const gif = await withRenderer(body, (r) => readGif(exportArt(r, { targets: ["gif"] })[0].bytes), PAL300);
  // keys 5, 150 and 299 in key order, after clear; the screen in their colours, each 1 + 0xrrggbb
  const rgb = (i: number) => (i * 50000) & 0xffffff;
  assert.deepEqual(gif.colors.slice(1).map(([r, g, b]) => (r << 16) | (g << 8) | b), [5, 150, 299].map(rgb));
  assert.deepEqual(gif.shown, [[1 + rgb(299), 1 + rgb(150), 0], [1 + rgb(299), 1 + rgb(5), 0]]);
});

test("GIF: an anim with a frame of more than 255 colors is a palette error that names it", async () => {
  const body = `anim("many", { w: 30, h: 10, frames: 2 }, (c) => K.forEach((k, i) => c.px(i % 30, Math.floor(i / 30), k)))\n`;
  const error = await withRenderer(body, (r) => {
    try {
      exportArt(r, { targets: ["png", "gif"] });
    } catch (e) {
      return e;
    }
  }, PAL300);
  assert.ok(error instanceof DgpxError);
  assert.equal(error.code, "palette");
  assert.equal(error.asset, "many");
  assert.match(error.message, /'many' has a frame of 300 colors; a GIF frame holds 255 and clear/);
});

test("size: a canvas is 1024 px at most; past that the hint says to draw in pieces", async () => {
  await withRenderer(`sprite("ok", { w: 1024, h: 16 }, px(0, 0, "g"))\n`, (r) => assert.equal(r.build("ok").w, 1024));
  const error = await withRenderer(`sprite("wide", { w: 1025, h: 16 }, px(0, 0, "g"))\n`, (r) => {
    try {
      r.build("wide");
    } catch (e) {
      return e;
    }
  });
  assert.ok(error instanceof DgpxError);
  assert.equal(error.code, "size");
  assert.match(error.message, /from 1 to 1024/);
  assert.match(error.hint!, /in pieces/);
});

test("share: the scale comes down so a copy is 4096 px at most, with a note", async () => {
  const body = `sprite("big", { w: 1024, h: 512 }, rect(0, 0, 1024, 512, "g"))\nanim("strip", { w: 600, h: 10, frames: 2 }, (c) => { c.px(c.frame, 0, "w") })\n`;
  const files = await withRenderer(body, (r) => exportArt(r, { targets: ["share"], share: 8 }));
  assert.deepEqual(files.map((f) => [f.path, f.note]), [
    ["share/big.png", "at 4x: 8x would be 8192x4096, over 4096 px"],
    // the png is a strip of both frames (1200 px wide), the gif one frame (600 px)
    ["share/strip.png", "at 3x: 8x would be 9600x80, over 4096 px"],
    ["share/strip.gif", "at 6x: 8x would be 4800x80, over 4096 px"],
  ]);
  assert.deepEqual(pngSize(files[0].bytes), [4096, 2048]);
  assert.deepEqual(pngSize(files[1].bytes), [3600, 30]);
  const gif = readGif(files[2].bytes);
  assert.deepEqual([gif.w, gif.h], [3600, 60]);
  // asked within the limit: no note
  const small = await withRenderer(body, (r) => exportArt(r, { targets: ["share"], share: 2 }));
  assert.deepEqual(small.map((f) => f.note), [undefined, undefined, undefined]);
});

test("check: a LOOK has every position; an answer lists 10 and counts the rest", async () => {
  // a 4-connected staircase: an L-corner at every step
  const body = `sprite("stairs", { w: 60, h: 60 }, (c) => { for (let i = 0; i < 58; i++) { c.px(i, i, "g"); c.px(i + 1, i, "g") } })\n`;
  const report = await withRenderer(body, (r) => checkArt(r));
  const all = report.look.find((l) => l.rule === "l-corner")!;
  const total = report.measures.stairs.lCorners!;
  assert.ok(total > LOOK_AT_MAX);
  assert.deepEqual([all.at.length, all.more], [total, undefined]);
  const look = capFinding(all);
  assert.equal(look.at.length, LOOK_AT_MAX);
  assert.equal(look.more, total - LOOK_AT_MAX);
  assert.match(look.message, new RegExp(`^${total} L-corners`));
});

test("locations stay right for ops repeated in a loop (each stack is read once)", async () => {
  const body = `sprite("s", { w: 4, h: 4 }, (c) => {\n  for (let i = 0; i < 3; i++) {\n    c.px(i, 0, "g")\n    c.px(i + 2, 3, "g")\n  }\n})\nsprite("bad", { w: 4, h: 4 }, (c) => {\n  for (let i = 0; i < 3; i++) {\n    c.px(i, 0, "g")\n    if (i === 2) c.px(0, 1, "nope")\n  }\n})\n`;
  const { clips, error } = await withRenderer(body, (r) => {
    r.build("s");
    try {
      r.build("bad");
    } catch (e) {
      return { clips: r.clips, error: e as DgpxError };
    }
    return { clips: r.clips, error: undefined };
  });
  // line 1 is format(1), line 2 pal(): the loop's second op is on line 6
  assert.deepEqual(clips.map((c) => [c.loc.replace(/^.*art\.dgpx\.js/, ""), c.pixels]), [[":6:9", 1]]);
  assert.ok(error instanceof DgpxError);
  assert.match(error.loc!, /art\.dgpx\.js:12:\d+$/);
});
