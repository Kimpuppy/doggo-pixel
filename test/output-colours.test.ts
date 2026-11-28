// Written files hold only the colours their pictures use; rgba: true writes RGBA PNGs; a GIF of over 255 colours gives each frame
// its own table; a shaking GIF lends a framed picture's edge px to its margin.
import { test } from "node:test";
import assert from "node:assert/strict";
import { exportArt } from "../src/output/export.ts";
import { readGif } from "../src/output/read.ts";
import { verifyFile } from "../src/output/roundtrip.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#000000", g: "#8ccf63", G: "#3a6b2b", w: "#ffffff", r: "#c2261f" })\n`;
async function withRenderer<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
/** A PNG's colour type and how many entries its palette has (none: 0). */
function pngFacts(bytes: Uint8Array): { type: number; entries: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 8;
  let type = -1;
  let entries = 0;
  while (at < bytes.length) {
    const len = view.getUint32(at);
    const name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (name === "IHDR") type = bytes[at + 8 + 9];
    if (name === "PLTE") entries = len / 3;
    at += 12 + len;
  }
  return { type, entries };
}
const checked = (r: Renderer, f: { path: string; asset: string; target: "png" | "gif" | "sheet" | "share" | "aseprite" | "normal"; bytes: Uint8Array }, files: { path: string; bytes: Uint8Array }[]) =>
  verifyFile(r, f, f.bytes, (p) => files.find((x) => x.path === p)?.bytes, {});

test("a PNG holds the colours its picture uses, clear and two here; rgba: true writes RGBA; both read back", async () => {
  await withRenderer(PAL + `sprite("a", { w: 2, h: 1 }, px(0, 0, "g"), px(1, 0, "r"))\n`, (r) => {
    const [png] = exportArt(r, { targets: ["png"] });
    assert.deepEqual(pngFacts(png.bytes), { type: 3, entries: 3 });
    assert.deepEqual(checked(r, png, [png]), []);
    const [rgba] = exportArt(r, { targets: ["png"], rgba: true });
    assert.deepEqual(pngFacts(rgba.bytes), { type: 6, entries: 0 });
    assert.deepEqual(checked(r, rgba, [rgba]), []);
  });
});

// 300 keys, each frame drawing 150 of them
const MANY = `format(1)\nconst P = {}\nfor (let i = 0; i < 300; i++) P[String.fromCodePoint(0x4e00 + i)] = "#" + (i * 50000 + 4096).toString(16).padStart(6, "0").slice(0, 6)\npal(P)\nconst K = Object.keys(P)\n`;

test("a GIF of 300 colours, 150 a frame, gives each frame its own table and reads back; one of 300 in a frame is told", async () => {
  await withRenderer(MANY + `anim("many", { w: 15, h: 10, fps: 10 }, (c) => K.slice(c.frame * 150, c.frame * 150 + 150).forEach((k, i) => c.px(i % 15, Math.floor(i / 15), k)), frame(), frame())\n`, (r) => {
    const [gif] = exportArt(r, { targets: ["gif"] });
    const g = readGif(gif.bytes);
    assert.equal(g.colors.length, 0);
    assert.ok(g.frames.every((f) => f.colors.length >= 151 && f.colors.length <= 256));
    assert.deepEqual(checked(r, gif, [gif]), []);
  });
  await assert.rejects(
    withRenderer(MANY + `anim("full", { w: 30, h: 10, fps: 10 }, (c) => K.forEach((k, i) => c.px(i % 30, Math.floor(i / 30), c.frame ? K[0] : k)), frame(), frame())\n`, (r) => exportArt(r, { targets: ["gif"] })),
    /'full' has a frame of 300 colors; a GIF frame holds 255 and clear/,
  );
});

test("a GIF that shakes lends a picture drawn to all its edges its edge px; one with clear on its edge keeps the margin clear, though it touches the edge", async () => {
  const HIT = `hits: [{ frame: 1, shake: { amp: 2, ms: 80 } }]`;
  const margin = (art: string) =>
    withRenderer(PAL + art, (r) => {
      const g = readGif(exportArt(r, { targets: ["gif"] })[0].bytes);
      // the first frame, before the shake: its 2 px margin round a 4x4 picture
      const seen = g.shown[0];
      return [g.w, g.h, seen.filter((v, i) => i % g.w < 2 || i % g.w >= g.w - 2 || i < 2 * g.w || i >= (g.h - 2) * g.w).every((v) => v !== 0), seen.filter((v, i) => i % g.w < 2).every((v) => v === 0)];
    });
  assert.deepEqual(await margin(`anim("room", { w: 4, h: 4, fps: 10, ${HIT} }, frame(rect(0, 0, 4, 4, "g")), frame(rect(0, 0, 4, 4, "r")))\n`), [8, 8, true, false]);
  assert.deepEqual(await margin(`anim("spark", { w: 4, h: 4, fps: 10, ${HIT} }, frame(rect(0, 1, 2, 2, "g")), frame(rect(0, 1, 2, 2, "r")))\n`), [8, 8, false, true]);
});

// from the margin sheets: stretched, the edge drew ice and a burst out as bars; mirrored whole, a burst came again under the floor
test("a shaking GIF's margin mirrors the picture across its edge; a colour rare along that side (a flash) isn't drawn again past it", async () => {
  // 30 frames of a room, its left column g and the next r; on frame 20 a white flash fills the top half of the left column, and the
  // screen shakes. A flash over nearly all of a side's band is the room changing and mirrors; here it is under that.
  const ROOM = `anim("room", { w: 4, h: 4, frames: 30, fps: 30, hits: [{ frame: 20, shake: { amp: 2, ms: 80 } }] }, (c) => { c.rect(0, 0, 4, 4, "k"); c.rect(0, 0, 1, 4, "g"); if (c.frame === 20) c.rect(0, 0, 1, 2, "w"); c.rect(1, 0, 1, 4, "r") })\n`;
  await withRenderer(PAL + ROOM, (r) => {
    const g = readGif(exportArt(r, { targets: ["gif"] })[0].bytes);
    const [G, R, W] = ["8ccf63", "c2261f", "ffffff"].map((hex) => 1 + parseInt(hex, 16));
    // before the shake, a row through the middle: r and g mirrored in the 2 px margin, then the picture's g and r
    assert.deepEqual(g.shown[0].slice(4 * g.w, 4 * g.w + 4), [R, G, G, R]);
    // the flash: its 2 px in the picture, none past the edge, on every frame
    assert.ok(g.shown.some((f) => f.includes(W)));
    assert.ok(g.shown.every((f) => f.filter((v) => v === W).length <= 2));
  });
});

// a veil's keys in a scene's layer that another covers: the frames show none of them
test("a scene's .aseprite names and colours a veil's keys that only a covered layer holds, and reads back", async () => {
  const VEILED = `format(1)\npal({ k: "#000000", a: "#404040", w: "#ffffff", G: "#ff0000", t: "#111111", z: "#00ff00" })
sprite("wall", { w: 4, h: 1, pivot: [0, 0] }, px(0, 0, "k"), px(1, 0, "a"), px(2, 0, "w"), px(3, 0, "G"))
sprite("even", { w: 4, h: 1, pivot: [0, 0] }, rect(0, 0, 4, 1, "t"))
anim("t", { w: 4, h: 1, pivot: [0, 0], tracks: ["wall", { asset: "even", at: 0, until: 50, x: 0, y: 0, veil: { mix: "#ffffff", steps: { t: 0.5 } } }] })
sprite("lid", { w: 4, h: 1, pivot: [0, 0] }, rect(0, 0, 4, 1, "z"))
scene("s", { w: 4, h: 1 }, place("t", 0, 0), place("lid", 0, 0))
`;
  await withRenderer(VEILED, (r) => {
    const [ase] = exportArt(r, { targets: ["aseprite"], only: ["s"] });
    assert.deepEqual(checked(r, ase, [ase]), []);
  });
});

test("the GIF reader fails on an index past its frame's color table, so a read-back can't pass on it", async () => {
  const { encodeGif } = await import("../src/output/gif.ts");
  const { Raster } = await import("../src/render/raster.ts");
  const r = new Raster(2, 1);
  r.data.set([1, 3]);
  assert.throws(() => readGif(encodeGif([r], [100], [0xff0000ff])), /a frame uses index 3, past its 2-entry color table/);
});
