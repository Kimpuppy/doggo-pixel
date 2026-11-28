// Outputs: PNG written and read back, GIF decoded frame by frame, the sheet's layout and JSON,
// png: parts, and what an export writes where.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { exportArt } from "../src/output/export.ts";
import { encodeGif } from "../src/output/gif.ts";
import { decodePng, encodePng } from "../src/output/png.ts";
import { packSheet } from "../src/output/sheet.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { Raster } from "../src/render/raster.ts";
import { readGif, writePng } from "./codecs.ts";
import { loadArt } from "../src/sandbox/loader.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#1a1424", g: "#8ccf63", G: "#4c8a44", w: "#f4ecd8", r: "#e8705a" })\n`;
const RGB: Record<string, number[]> = { k: [0x1a, 0x14, 0x24], g: [0x8c, 0xcf, 0x63], G: [0x4c, 0x8a, 0x44], w: [0xf4, 0xec, 0xd8], r: [0xe8, 0x70, 0x5a] };

async function renderer(files: Record<string, string | Uint8Array>) {
  const { project } = await load(files);
  return { r: new Renderer(project), dispose: () => project.dispose() };
}

/** A deterministic noisy raster, to push GIF codes past 4096 and back through a clear code. */
function noise(w: number, h: number, colors: number, seed: number): Raster {
  const r = new Raster(w, h);
  let s = seed;
  for (let i = 0; i < r.data.length; i++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    r.data[i] = (s >>> 16) % (colors + 1);
  }
  return r;
}
/** What a GIF reader shows for a raster drawn with these colours: each px 1 + its 0xrrggbb, 0 clear. */
const shows = (px: ArrayLike<number>, colors: number[]) => Array.from(px, (v) => (v === 0 ? 0 : 1 + (colors[v - 1] >>> 8)));

test("PNG: indexed, the whole palette in key order with index 0 clear, read back pixel for pixel", async () => {
  const { r, dispose } = await renderer({ "art.dgpx.js": PAL + `sprite("a", { outline: "k" }, "gw\\nGr")\n` });
  try {
    const b = r.build("a");
    const colors = r.keys.map((k) => r.project.palette.get(k)!.color);
    const bytes = encodePng(b.frames[0], colors);
    assert.equal(bytes[25], 3, "color type 3 (indexed)");
    const img = decodePng(bytes);
    const text = ascii(b.frames[0], r.keys);
    [...text.replace(/\n/g, "")].forEach((ch, i) => {
      const px = [...img.data.subarray(i * 4, i * 4 + 4)];
      assert.deepEqual(px, ch === "." ? [0, 0, 0, 0] : [...RGB[ch], 255], `pixel ${i} (${ch})`);
    });
  } finally {
    dispose();
  }
});

test("PNG: more than 255 keys falls back to RGBA", () => {
  const colors = Array.from({ length: 300 }, (_, i) => ((i << 8) | 0xff) >>> 0);
  const r = new Raster(2, 1, Uint16Array.of(0, 300));
  const bytes = encodePng(r, colors);
  assert.equal(bytes[25], 6, "color type 6 (RGBA)");
  assert.deepEqual([...decodePng(bytes).data], [0, 0, 0, 0, 0, 1, 0x2b, 0xff]);
});

test("PNG reader: every row filter, RGB, gray + alpha, 4-bit indexed with tRNS; interlaced refused", () => {
  const rgba = [
    [10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 0],
    [15, 25, 35, 255, 45, 55, 65, 128, 75, 85, 95, 255],
    [200, 100, 50, 255, 1, 2, 3, 255, 250, 251, 252, 255],
    [0, 0, 0, 0, 9, 9, 9, 255, 30, 60, 90, 255],
    [5, 6, 7, 255, 8, 9, 10, 255, 11, 12, 13, 255],
  ];
  const img = decodePng(writePng({ w: 3, h: 5, type: 6, rows: rgba, filters: [0, 1, 2, 3, 4] }));
  assert.deepEqual([...img.data], rgba.flat());
  assert.deepEqual([...decodePng(writePng({ w: 2, h: 1, type: 2, rows: [[1, 2, 3, 4, 5, 6]] })).data], [1, 2, 3, 255, 4, 5, 6, 255]);
  assert.deepEqual([...decodePng(writePng({ w: 1, h: 1, type: 4, rows: [[77, 0]] })).data], [77, 77, 77, 0]);
  const indexed = decodePng(writePng({ w: 3, h: 1, type: 3, depth: 4, rows: [[0x12, 0x00]], palette: [9, 9, 9, 1, 2, 3, 4, 5, 6], trns: [0] }));
  assert.deepEqual([...indexed.data], [1, 2, 3, 255, 4, 5, 6, 255, 9, 9, 9, 0]);
  assert.throws(() => decodePng(writePng({ w: 1, h: 1, type: 6, rows: [[0, 0, 0, 0]], interlace: true })), /interlaced/);
});

test("GIF: decodes to the same colours, delays in hundredths, transparent 0, loops", () => {
  const frames = [noise(128, 128, 20, 1), noise(128, 128, 20, 2)];
  const colors = Array.from({ length: 20 }, (_, i) => (((i * 12) << 24) | 0xff) >>> 0);
  const gif = readGif(encodeGif(frames, [167, 40], colors));
  assert.deepEqual([gif.w, gif.h, gif.loops, gif.colors.length], [128, 128, true, 32]);
  assert.deepEqual(gif.frames.map((f) => [f.delayCs, f.transparent, f.disposal]), [[17, 0, 2], [4, 0, 2]]);
  frames.forEach((f, i) => assert.deepEqual(gif.shown[i], shows(f.data, colors), `frame ${i}`));
});

/** A w x h raster from rows of digits (0 is clear). */
const raster = (rows: string[]) => {
  const r = new Raster(rows[0].length, rows.length);
  rows.forEach((row, y) => [...row].forEach((ch, x) => r.set(x, y, Number(ch))));
  return r;
};

test("GIF: repeated frames merge, and a frame stores only what changed", () => {
  const a = raster(["1111", "1111", "1111"]);
  const b = raster(["1111", "1121", "1111"]);
  const RG = [0xff0000ff, 0x00ff00ff];
  const gif = readGif(encodeGif([a, a, b, b, b], [100, 100, 100, 100, 100], RG));
  assert.deepEqual(gif.frames.map((f) => [f.rect, f.delayCs, f.disposal]), [[[0, 0, 4, 3], 20, 1], [[2, 1, 1, 1], 30, 1]]);
  assert.deepEqual(gif.shown, [shows(a.data, RG), shows(b.data, RG)]);
});

test("GIF: a pixel turning clear restores the frame before (or, outside it, clears the canvas)", () => {
  // inside: frame 1 drew the 2, frame 2 clears it again (restoring frame 1 already shows frame 2: a 1x1 area)
  const a = raster(["1100", "0000"]);
  const b = raster(["1120", "0000"]);
  const RG = [0xff0000ff, 0x00ff00ff];
  const inside = readGif(encodeGif([a, b, a], [100, 100, 100], RG));
  assert.deepEqual(inside.frames.map((f) => [f.rect, f.disposal]), [[[0, 0, 2, 1], 1], [[2, 0, 1, 1], 2], [[0, 0, 1, 1], 1]]);
  assert.deepEqual(inside.shown, [shows(a.data, RG), shows(b.data, RG), shows(a.data, RG)]);
  assert.deepEqual(inside.again, inside.shown);
  // outside: the 1s left on the canvas by frame 0 go clear in frame 2, not in frame 1's area
  const c = raster(["0000", "0022"]);
  const outside = readGif(encodeGif([a, raster(["1100", "0022"]), c], [100, 100, 100], RG));
  assert.deepEqual(outside.frames.map((f) => [f.rect, f.disposal]), [[[0, 0, 2, 1], 1], [[0, 0, 4, 2], 2], [[2, 1, 2, 1], 2]]);
  assert.deepEqual(outside.shown, [shows(a.data, RG), shows([1, 1, 0, 0, 0, 0, 2, 2], RG), shows(c.data, RG)]);
  assert.deepEqual(outside.again, outside.shown);
});

test("GIF: every example anim reads back frame for frame, the loop back to frame 0 included", async () => {
  for (const file of ["examples/knight_walk.dgpx.js", "examples/icons.dgpx.js"]) {
    const project = await loadArt(file);
    try {
      const r = new Renderer(project);
      for (const file of exportArt(r, { targets: ["gif"] })) {
        const b = r.build(file.path.replace(/^assets\/|\.gif$/g, ""));
        const order = b.dir === "pingpong" ? [...b.frames.keys(), ...[...b.frames.keys()].slice(1, -1).reverse()] : [...b.frames.keys()];
        const gif = readGif(file.bytes);
        const expected = order.map((i) => shows(b.frames[i].data, r.colors())).filter((f, i, all) => i === 0 || f.join() !== all[i - 1].join());
        assert.deepEqual(gif.shown, expected, file.path);
        assert.deepEqual(gif.again, expected, `${file.path}, second time round`);
      }
    } finally {
      project.dispose();
    }
  }
});

test("export: a one-shot GIF holds its last frame, a pingpong plays back, parts stay out", async () => {
  const body = `sprite("_p", "g")\nanim("once", { fps: 10, loop: false }, "g", frame(), frame(px(0, 0, "w")))\nanim("pp", { fps: 10, dir: "pingpong" }, "g", frame(), frame(px(0, 0, "w")), frame(px(0, 0, "r")))\n`;
  const { r, dispose } = await renderer({ "art.dgpx.js": PAL + body });
  try {
    const files = exportArt(r, { targets: ["png", "gif"] });
    assert.deepEqual(files.map((f) => f.path), ["assets/once.png", "assets/once.gif", "assets/pp.png", "assets/pp.gif"]);
    const once = readGif(files[1].bytes);
    assert.deepEqual(once.frames.map((f) => f.delayCs), [10, 60]);
    const pp = readGif(files[3].bytes);
    // its first px each frame, in the colours of g, w, r and w again
    const [g, w, red] = ["g", "w", "r"].map((k) => 1 + ((RGB[k][0] << 16) | (RGB[k][1] << 8) | RGB[k][2]));
    assert.deepEqual(pp.shown.map((s) => s[0]), [g, w, red, w]);
    assert.deepEqual(exportArt(r, { targets: ["png"], only: ["_p"] }).map((f) => f.path), ["assets/_p.png"]);
  } finally {
    dispose();
  }
});

test("sheet: a row per asset, wrapped by cols, pad between, pivots from the bottom-left, ppu", async () => {
  const body = `sprite("a", { pivot: "bottom" }, "gg\\ngg")\nanim("b", { fps: 5 }, "g", frame(), frame(), frame())\nsheet("s", ["a", "b"], { pad: 1, cols: 2, ppu: 16 })\n`;
  const { r, dispose } = await renderer({ "art.dgpx.js": PAL + body });
  try {
    const { image, json } = packSheet(r.project.sheets.get("s")!, r, 32);
    assert.deepEqual([image.w, image.h], [3, 6]);
    assert.deepEqual(
      json.frames.map((f) => [f.name, f.x, f.y, f.w, f.h, f.pivot.x, f.pivot.y, f.ms]),
      [["a", 0, 0, 2, 2, 0.5, 0, 125], ["b/0", 0, 3, 1, 1, 0.5, 0.5, 200], ["b/1", 2, 3, 1, 1, 0.5, 0.5, 200], ["b/2", 0, 5, 1, 1, 0.5, 0.5, 200]],
    );
    assert.deepEqual(json.animations, [{ name: "b", frames: [1, 2, 3], fps: 5, loop: true, dir: "forward" }]);
    assert.deepEqual([json.version, json.image, json.ppu], [1, "s.png", 16]);
  } finally {
    dispose();
  }
});

function pngOf(rows: string[], alpha: Record<string, number> = {}): Uint8Array {
  const px = (ch: string) => (ch === "." ? [0, 0, 0, 0] : ch === "?" ? [1, 2, 3, 255] : [...RGB[ch], alpha[ch] ?? 255]);
  return writePng({ w: rows[0].length, h: rows.length, type: 6, rows: rows.map((row) => [...row].flatMap(px)) });
}

test("png: parts come in as palette keys, so swap works on them", async () => {
  const { r, dispose } = await renderer({ "art.dgpx.js": PAL + `sprite("a", { png: "a.png", swap: { g: "r" } })\n`, "a.png": pngOf(["gw", ".G"]) });
  try {
    assert.equal(ascii(r.build("a").frames[0], r.keys), "rw\n.G");
  } finally {
    dispose();
  }
});

async function pngError(files: Record<string, string | Uint8Array>): Promise<DgpxError> {
  const { r, dispose } = await renderer(files);
  try {
    r.build("a");
  } catch (e) {
    if (e instanceof DgpxError) return e;
    throw e;
  } finally {
    dispose();
  }
  return assert.fail("expected the build to fail");
}

test("png: errors name the pixel and the color, and the folder rule holds", async () => {
  const off = await pngError({ "art.dgpx.js": PAL + `sprite("a", { png: "a.png" })\n`, "a.png": pngOf(["g?"]) });
  assert.match(off.message, /pixel \(1, 0\) is #010203, which is not a palette color/);
  assert.equal(off.asset, "a");
  const half = await pngError({ "art.dgpx.js": PAL + `sprite("a", { png: "a.png" })\n`, "a.png": pngOf(["g"], { g: 128 }) });
  assert.match(half.message, /part clear \(alpha 128\)/);
  const outside = await pngError({ "art.dgpx.js": PAL + `sprite("a", { png: "../a.png" })\n`, "../a.png": pngOf(["g"]) });
  assert.equal(outside.code, "sandbox");
  const both = await pngError({ "art.dgpx.js": PAL + `sprite("b", "g")\nsprite("a", { png: "a.png", base: "b" })\n`, "a.png": pngOf(["g"]) });
  assert.match(both.message, /use one/);
});
