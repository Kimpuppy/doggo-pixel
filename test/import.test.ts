// dgpx_import and reduce: a scaled-up, spoiled drawing comes back pixel for pixel; the png: part reads back the same; reduce merges
// keys into at most N, one mapping for a whole anim.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DgpxError } from "../src/core/errors.ts";
import { oklabDistance } from "../src/core/oklab.ts";
import { compareWithBase } from "../src/imaging/compare.ts";
import { importImage } from "../src/imaging/import.ts";
import { lattice, measureBlocks } from "../src/imaging/period.ts";
import { shrink } from "../src/imaging/shrink.ts";
import { reduceKeys } from "../src/imaging/reduce.ts";
import { importTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { Raster } from "../src/render/raster.ts";
import { loadArt } from "../src/sandbox/loader.ts";
import { writePng } from "./codecs.ts";
import { load } from "./helpers.ts";

const knight = await loadArt("examples/knight_walk.dgpx.js");
const renderer = new Renderer(knight);
const COLORS = renderer.colors();
const FRAME = renderer.build("knight_walk").frames[0];
knight.dispose();

/** `src` drawn with cells of the given widths and heights, offset, with color noise and blurred edges. */
function spoil(src: Raster, cellW: number[], cellH: number[], o: { off?: number; noise?: number; blur?: boolean; seed?: number } = {}) {
  let seed = o.seed ?? 1;
  const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 16) / 65536;
  const off = o.off ?? 0;
  const xs = [off];
  cellW.forEach((c) => xs.push(xs[xs.length - 1] + c));
  const ys = [off];
  cellH.forEach((c) => ys.push(ys[ys.length - 1] + c));
  const w = xs[xs.length - 1] + off;
  const h = ys[ys.length - 1] + off;
  const cellAt = (cuts: number[], p: number) => cuts.findIndex((c, i) => p >= c && p < cuts[i + 1]);
  const key = (X: number, Y: number) => {
    const cx = cellAt(xs, X);
    const cy = cellAt(ys, Y);
    return cx < 0 || cy < 0 ? 0 : src.get(cx, cy);
  };
  const data = new Uint8Array(w * h * 4);
  for (let Y = 0; Y < h; Y++) {
    for (let X = 0; X < w; X++) {
      const vs = o.blur ? [key(X, Y), key(X - 1, Y), key(X, Y - 1)] : [key(X, Y)];
      const acc = [0, 0, 0, 0];
      for (const v of vs) {
        const c = v ? COLORS[v - 1] : 0;
        acc[0] += c >>> 24;
        acc[1] += (c >>> 16) & 255;
        acc[2] += (c >>> 8) & 255;
        acc[3] += v ? 255 : 0;
      }
      const n = () => (rand() * 2 - 1) * (o.noise ?? 0);
      data.set([acc[0] / vs.length + n(), acc[1] / vs.length + n(), acc[2] / vs.length + n(), acc[3] / vs.length].map((x) => Math.max(0, Math.min(255, Math.round(x)))), (Y * w + X) * 4);
    }
  }
  return { w, h, data };
}

const even = (n: number, size: number) => Array.from({ length: n }, (_, i) => Math.round((i + 1) * size) - Math.round(i * size));

for (const [name, size, o] of [
  ["8x", 8, {}],
  ["8x with noise, blurred edges and a 3 px offset", 8, { noise: 6, blur: true, off: 3 }],
  ["7.5x (a fractional scale) with noise and blur", 7.5, { noise: 6, blur: true }],
  ["5x with noise", 5, { noise: 8, off: 2 }],
  ["12x with blur", 12, { noise: 4, blur: true }],
] as const) {
  test(`import: ${name} comes back pixel for pixel`, () => {
    const res = importImage(spoil(FRAME, even(FRAME.w, size), even(FRAME.h, size), { ...o, seed: 3 }), COLORS)!;
    assert.deepEqual([res.raster.w, res.raster.h], [FRAME.w, FRAME.h]);
    assert.equal(ascii(res.raster, renderer.keys), ascii(FRAME, renderer.keys));
  });
}

test("import: uneven cells (7, 8 or 9 px each) still cut on their edges", () => {
  let s = 9;
  const pick = () => 7 + (((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 16) % 3);
  const res = importImage(spoil(FRAME, Array.from({ length: FRAME.w }, pick), Array.from({ length: FRAME.h }, pick), { noise: 6 }), COLORS)!;
  assert.equal(ascii(res.raster, renderer.keys), ascii(FRAME, renderer.keys));
});

test("import: like a generated image (9.3 px cells, every edge a pixel off, blur, noise, a white ground)", () => {
  let s = 4;
  const rand = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 16) / 65536;
  const cuts = (n: number) => Array.from({ length: n + 1 }, (_, i) => Math.round(i * 9.3 + (i > 0 && i < n ? Math.round(rand() * 2 - 1) : 0)));
  const widths = (c: number[]) => c.slice(1).map((v, i) => v - c[i]);
  // the drawing on white, so that clear reads as a key the palette has (w)
  const white = renderer.keys.indexOf("w") + 1;
  const onWhite = FRAME.map((v) => (v === 0 ? white : v));
  const img = spoil(onWhite, widths(cuts(FRAME.w)), widths(cuts(FRAME.h)), { noise: 10, blur: true, seed: 4 });
  const res = importImage(img, COLORS)!;
  assert.ok(Math.abs(res.x.step - 9.3) < 0.2, `step ${res.x.step}`);
  assert.equal(ascii(res.raster, renderer.keys), ascii(onWhite, renderer.keys));
});

test("import background: the ground key joining the border is cleared, a key inside it stays", () => {
  const white = renderer.keys.indexOf("w") + 1;
  // on white, with a white pixel in the middle of the body that doesn't join the ground
  const onWhite = FRAME.map((v) => (v === 0 ? white : v));
  onWhite.set(16, 20, white);
  const img = spoil(onWhite, even(FRAME.w, 8), even(FRAME.h, 8), { noise: 4 });
  const auto = importImage(img, COLORS, { background: true })!;
  assert.equal(auto.background?.key, white);
  // the clear pixels the border reaches go; a hole the drawing closes in (between arm and body) stays white
  const want = onWhite.clone();
  const todo = [...Array(want.w).keys()].flatMap((x) => [[x, 0], [x, want.h - 1]]).concat([...Array(want.h).keys()].flatMap((y) => [[0, y], [want.w - 1, y]]));
  while (todo.length) {
    const [x, y] = todo.pop()!;
    if (want.get(x, y) !== white || x < 0 || y < 0 || x >= want.w || y >= want.h) continue;
    want.set(x, y, 0);
    todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  assert.equal(want.get(11, 16), white);
  assert.equal(ascii(auto.raster, renderer.keys), ascii(want, renderer.keys));
  assert.equal(auto.background?.cleared, [...want.data].filter((v) => v === 0).length);
  // white is close to the knight's light keys, so the white it closes in is kept and counted, not cleared
  assert.equal(auto.background?.pockets, 0);
  assert.equal(auto.background?.kept?.cells, [...want.data].filter((v) => v === white).length);
  // given as a key that isn't the ground: nothing of it joins the border, nothing goes; the drawing
  // uses it, so its pockets stay
  const k = renderer.keys.indexOf("y") + 1;
  const given = importImage(img, COLORS, { background: k })!.background!;
  assert.deepEqual([given.key, given.cleared, given.pockets, given.kept!.pockets], [k, 0, 0, 2]);
});

test("import background: on a ground the drawing doesn't use (magenta), the pockets it closes in go too", () => {
  // a body in an outline on magenta, with a 2x2 magenta pocket inside the body
  const colors = [...COLORS, 0xff00ffff];
  const M = colors.length;
  const [k, b] = ["k", "b"].map((c) => renderer.keys.indexOf(c) + 1);
  const r = FRAME.map(() => M).clone();
  for (let y = 4; y < 20; y++) for (let x = 4; x < 20; x++) r.set(x, y, x === 4 || y === 4 || x === 19 || y === 19 ? k : b);
  for (const [x, y] of [[10, 10], [11, 10], [10, 11], [11, 11]]) r.set(x, y, M);
  const img = { w: r.w * 8, h: r.h * 8, data: new Uint8Array(r.w * 8 * r.h * 8 * 4) };
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const c = colors[r.get(Math.floor(x / 8), Math.floor(y / 8)) - 1];
    img.data.set([c >>> 24, (c >>> 16) & 255, (c >>> 8) & 255, 255], (y * img.w + x) * 4);
  }
  // few edges: no block size can be measured, so the asked size (as a generation record gives it) cuts
  const res = importImage(img, colors, { background: true, cells: [r.w, r.h] })!;
  assert.equal(res.diagnosis.method, "asked");
  assert.equal(res.background!.key, M);
  assert.equal(res.background!.pockets, 1);
  assert.equal(res.background!.kept, undefined);
  assert.equal(res.raster.get(10, 10), 0);
  assert.equal([...res.raster.data].filter((v) => v === M).length, 0);
});

test("import: colors far from every key come back as suggestions, grouped, with the key they became", () => {
  // the knight drawn in its own colors, read against a palette without its helmet gray
  const M = renderer.keys.indexOf("M");
  const without = COLORS.map((c, i) => (i === M ? 0x404040ff : c));
  const res = importImage(spoil(FRAME, even(FRAME.w, 8), even(FRAME.h, 8), { noise: 3 }), without)!;
  assert.equal(res.missing.length >= 1, true);
  const gray = res.missing[0];
  const [r, g, b] = [gray.color >>> 24, (gray.color >>> 16) & 255, (gray.color >>> 8) & 255];
  const [R, G, B] = [COLORS[M] >>> 24, (COLORS[M] >>> 16) & 255, (COLORS[M] >>> 8) & 255];
  assert.ok(Math.abs(r - R) + Math.abs(g - G) + Math.abs(b - B) <= 9, `suggested #${gray.color.toString(16)}`);
  assert.ok(gray.distance > 0.1 && gray.share > 0.01);
  assert.deepEqual(importImage(spoil(FRAME, even(FRAME.w, 8), even(FRAME.h, 8), { noise: 3 }), COLORS)!.missing, []);
});

test("import: a given pixel size, a key limit, and no grid to find", () => {
  const img = spoil(FRAME, even(FRAME.w, 6), even(FRAME.h, 6));
  assert.equal(ascii(importImage(img, COLORS, { pixel: 6 })!.raster, renderer.keys), ascii(FRAME, renderer.keys));
  const few = importImage(img, COLORS, { maxKeys: 4 })!.raster;
  assert.equal(new Set([...few.data].filter((v) => v !== 0)).size, 4);
  const flat = { w: 40, h: 40, data: new Uint8Array(40 * 40 * 4).fill(200) };
  assert.equal(importImage(flat, COLORS), undefined);
});

test("reduceKeys: at most k keys, each merged into a key it is close to; fewer used, no change", () => {
  const colors = [0x000000ff, 0x101010ff, 0xffffffff, 0xf0f0f0ff, 0xff0000ff];
  const counts = new Map([[1, 10], [2, 3], [3, 8], [4, 2], [5, 5]]);
  assert.deepEqual([...reduceKeys(counts, colors, 3)], [[1, 1], [2, 1], [3, 3], [4, 3], [5, 5]]);
  assert.deepEqual([...reduceKeys(counts, colors, 9)], [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]]);
  assert.deepEqual(reduceKeys(counts, colors, 3), reduceKeys(counts, colors, 3));
});

test("reduce: an asset's keys merge into N, one mapping for every frame of an anim, swap after it", async () => {
  const head = `format(1)\npal({ k: "#000000", K: "#101010", w: "#ffffff", W: "#f0f0f0", r: "#ff0000" })\n`;
  const body = `anim("a", { w: 5, h: 1, frames: 2, reduce: 3 }, (c) => { c.grid(0, 0, c.frame ? "kKwWr" : "KkWwr") })
anim("b", { base: "a", reduce: 3, swap: { k: "r" } })
sprite("bad", { w: 1, h: 1, reduce: 0 }, px(0, 0, "k"))
`;
  const { project } = await load({ "art.dgpx.js": head + body });
  try {
    const r = new Renderer(project);
    const text = (n: string, f: number) => ascii(r.build(n).frames[f], r.keys);
    // three centers: k (first of the most used), then the farthest from it, w, then r; K joins k, W joins w
    assert.deepEqual([text("a", 0), text("a", 1)], ["kkwwr", "kkwwr"]);
    assert.equal(text("b", 0), "rrwwr");
    assert.throws(() => r.build("bad"), (e) => e instanceof DgpxError && e.code === "option" && /reduce is 0/.test(e.message));
  } finally {
    project.dispose();
  }
});

test("dgpx_import: writes a png: part the art file reads back the same, and refuses what it shouldn't write", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-import-"));
  cpSync("examples", path.join(root, "art"), { recursive: true });
  mkdirSync(path.join(root, "in"));
  const img = spoil(FRAME, even(FRAME.w, 8), even(FRAME.h, 8), { noise: 5, blur: true });
  const rows = Array.from({ length: img.h }, (_, y) => [...img.data.subarray(y * img.w * 4, (y + 1) * img.w * 4)]);
  writeFileSync(path.join(root, "in/knight.png"), writePng({ w: img.w, h: img.h, type: 6, rows }));
  const ws = new Workspace(root);

  const r = await importTool(ws, { image: "in/knight.png", path: "art/knight_walk.dgpx.js", out: "art/imported.png" });
  assert.equal(r.images.length, 1);
  assert.match(
    r.text,
    /^art\/imported\.png: 256x248 image -> 32x31 cells of 8 px \(the block size measured; the grid fits 100% \/ 100% of the gaps between edges\)\nblocks measured: 8\.\d\d px \(repeat [\d.]+, \d+x the median\) across, 8\.\d\d px \(repeat [\d.]+, \d+x the median\) down; steady at 8\.\d\d px\nkeys: \d+ \(/,
  );
  assert.match(r.text, /use it: sprite\("imported", \{ png: "imported\.png" \}\)$/);

  // the generation record beside the image gives the size asked for
  writeFileSync(path.join(root, "in/knight.json"), JSON.stringify({ provider: "fake", prompt: "a knight", width: 32, height: 31 }));
  const asked = await importTool(ws, { image: "in/knight.png", path: "art/knight_walk.dgpx.js", out: "art/asked.png" });
  assert.match(asked.text, /\nasked 32x31 \(the record in\/knight\.json\): the cut holds 32x31, 1\.00 \/ 1\.00x\n/);
  const given = await importTool(ws, { image: "in/knight.png", path: "art/knight_walk.dgpx.js", out: "art/given.png", cells: [16, 16] });
  assert.match(
    given.text,
    /\nasked 16x16 \(given\): the cut holds 32x31, 2\.00 \/ 1\.94x\nshrunk to 16x16: each cell the material covering most of it \(ramps\), 'k' kept on the silhouette, (no small dot kept|\d+ small dots? kept \(eyes, rivets; or the image's grain\) at [\d, ]+: dgpx_look vs "at:[\d, ]+" marks them)\nthe image holds 32x31 cells, 2\.00x the asked 16x16: shrunk to it/,
  );

  writeFileSync(path.join(root, "art/check.dgpx.js"), `format(1)\nuse("palette.hex")\nsprite("imported", { png: "imported.png" })\n`);
  const back = await loadArt(path.join(root, "art/check.dgpx.js"));
  try {
    const rr = new Renderer(back);
    assert.equal(ascii(rr.build("imported").frames[0], rr.keys), ascii(FRAME, renderer.keys));
  } finally {
    back.dispose();
  }

  const fails = async (input: Partial<Parameters<typeof importTool>[1]>) => {
    try {
      await importTool(ws, { image: "in/knight.png", path: "art/knight_walk.dgpx.js", out: "art/x.png", ...input });
    } catch (e) {
      if (e instanceof DgpxError) return e;
      throw e;
    }
    assert.fail("no error");
  };
  assert.match((await fails({ out: "art/imported.png" })).message, /already exists/);
  assert.match((await fails({ out: "in/x.png" })).message, /outside the art file's folder/);
  assert.match((await fails({ out: "../x.png" })).message, /outside the work folder/);
  assert.match((await fails({ image: "in/none.png" })).message, /does not exist/);
  assert.match((await fails({ background: "?" })).message, /background '\?' is not a palette key/);
  assert.match((await fails({ cells: [0, 4] })).message, /cells is \[0,4\]/);
  // at 1x there are no blocks to take a fixed size from, and no record asks one
  const flat = spoil(FRAME, even(FRAME.w, 1), even(FRAME.h, 1));
  writeFileSync(path.join(root, "in/flat.png"), writePng({ w: flat.w, h: flat.h, type: 6, rows: Array.from({ length: flat.h }, (_, y) => [...flat.data.subarray(y * flat.w * 4, (y + 1) * flat.w * 4)]) }));
  assert.match((await fails({ image: "in/flat.png", fixed: true })).message, /fixed needs a cell size/);
  assert.ok(!existsSync(path.join(root, "art/x.png")));
  await importTool(ws, { image: "in/knight.png", path: "art/knight_walk.dgpx.js", out: "art/imported.png", overwrite: true, maxKeys: 6 });
});

test("blocks: a scaled drawing's block size stands out; at 1x or as noise, none does", () => {
  const b = measureBlocks(spoil(FRAME, even(FRAME.w, 8), even(FRAME.h, 8), { noise: 5, blur: true }))!;
  assert.ok(b.steady && Math.abs(b.step - 8) < 0.1, `step ${b.step}`);
  assert.equal(measureBlocks(spoil(FRAME, even(FRAME.w, 1), even(FRAME.h, 1)))!.steady, false);
  let s = 7;
  const noise = { w: 200, h: 200, data: new Uint8Array(200 * 200 * 4).map((_, i) => (i % 4 === 3 ? 255 : (s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 24)) };
  const n = measureBlocks(noise)!;
  assert.equal(n.steady, false);
  assert.match(n.why!, /stands out [\d.]+x over the median|edges at only \d+ block positions/);
});

test("import: the asked size; about the blocks, cut to it exactly; denser, shrunk to it; sparser, kept", () => {
  const img = spoil(FRAME, even(FRAME.w, 8), even(FRAME.h, 8), { noise: 5 });
  const same = importImage(img, COLORS, { cells: [FRAME.w, FRAME.h] })!;
  assert.equal(same.diagnosis.method, "asked");
  assert.deepEqual(same.diagnosis.asked?.ratio, [1, 1]);
  assert.deepEqual(same.diagnosis.warnings, []);
  assert.equal(ascii(same.raster, renderer.keys), ascii(FRAME, renderer.keys));
  const dense = importImage(img, COLORS, { cells: [16, 16] })!;
  assert.deepEqual([dense.raster.w, dense.raster.h, ...dense.diagnosis.shrunk!.from], [16, 16, 32, 31]);
  assert.match(dense.diagnosis.warnings.join("\n"), /32x31 cells, 2\.00x the asked 16x16: shrunk to it, which loses one-cell details/);
  const sparse = importImage(img, COLORS, { cells: [64, 62] })!;
  assert.deepEqual([sparse.raster.w, sparse.raster.h], [32, 31]);
  assert.match(sparse.diagnosis.warnings.join("\n"), /fewer cells than asked \(32x31 for 64x62\): .* kept at its own size, not enlarged/);
});

/** A raster scaled up by f, each cell taking the cell its center falls in. */
const scaled = (r: Raster, f: number) => {
  const out = new (r.constructor as typeof Raster)(Math.round(r.w * f), Math.round(r.h * f));
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) out.set(x, y, r.get(Math.min(r.w - 1, Math.floor((x + 0.5) / f)), Math.min(r.h - 1, Math.floor((y + 0.5) / f))));
  return out;
};

test("shrink: a drawing at 2x comes back exactly; at 1.75x its outline stays closed and a one-cell eye stays", () => {
  assert.equal(ascii(shrink(scaled(FRAME, 2), FRAME.w, FRAME.h, COLORS).raster, renderer.keys), ascii(FRAME, renderer.keys));
  // a white face in a black outline, a black one-cell eye in the middle
  const [k, w] = ["k", "w"].map((c) => renderer.keys.indexOf(c) + 1);
  const r = new (FRAME.constructor as typeof Raster)(12, 12);
  for (let y = 1; y < 11; y++) for (let x = 1; x < 11; x++) r.set(x, y, x === 1 || y === 1 || x === 10 || y === 10 ? k : w);
  r.set(5, 5, k);
  const s = shrink(scaled(r, 1.75), 12, 12, COLORS);
  assert.equal(s.outline, k);
  assert.equal(s.raster.get(5, 5), k, "the eye");
  for (let i = 1; i < 11; i++) assert.deepEqual([s.raster.get(i, 1), s.raster.get(i, 10), s.raster.get(1, i), s.raster.get(10, i)], [k, k, k, k], `outline at ${i}`);
});

test("import: a picture already at 1x is a cell per pixel; a smaller asked size shrinks it; a shrink tells the dots it kept by their cells", () => {
  // the knight's frame at 1x: no steady blocks, 15 colors, most runs 1 px long
  const one = importImage(spoil(FRAME, even(FRAME.w, 1), even(FRAME.h, 1)), COLORS)!;
  assert.deepEqual([one.diagnosis.method, one.raster.w, one.raster.h], ["pixels", FRAME.w, FRAME.h]);
  assert.equal(ascii(one.raster, renderer.keys), ascii(FRAME, renderer.keys));
  assert.ok(one.diagnosis.onePx!.colors === 15 && one.diagnosis.onePx!.runs > 0.5, JSON.stringify(one.diagnosis.onePx));
  const half = importImage(spoil(FRAME, even(FRAME.w, 1), even(FRAME.h, 1)), COLORS, { cells: [16, 16] })!;
  assert.deepEqual([half.diagnosis.method, half.diagnosis.shrunk?.from, half.raster.w], ["pixels", [FRAME.w, FRAME.h], 16]);
  // a white face in a black outline with a one-cell eye, shrunk to half: the eye kept against the face's vote
  const [k, w] = ["k", "w"].map((c) => renderer.keys.indexOf(c) + 1);
  const face = new Raster(12, 12);
  for (let y = 1; y < 11; y++) for (let x = 1; x < 11; x++) face.set(x, y, x === 1 || y === 1 || x === 10 || y === 10 ? k : w);
  face.set(5, 5, k);
  assert.deepEqual(shrink(face, 6, 6, COLORS).dots, [[2, 2]]);
});

test("shrink: a piece of more than 4 cells keeps no dot, its far end neither", () => {
  // a light line of n cells on a dark ground, 24x24 shrunk to 6x6: 4 cells at most are a dot, a longer line is none
  const dots = (n: number) => {
    const src = new Raster(24, 24);
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) src.set(x, y, 1);
    for (let x = 8; x < 8 + n; x++) src.set(x, 10, 2);
    return shrink(src, 6, 6, [0x202020, 0xf0f0f0]).dots;
  };
  for (const n of [3, 4]) assert.deepEqual(dots(n), [[2, 2]], `a line of ${n} cells`);
  for (const n of [5, 6, 7, 8, 9, 12]) assert.deepEqual(dots(n), [], `a line of ${n} cells`);
});

test("import: blocks that wander still cut on their edges; fixed cuts exactly the asked cells and warns of the drift", () => {
  // 10 px cells with one longer cell in the middle: the second half sits off the first's lattice
  const widths = (n: number, long: number) => Array.from({ length: n }, (_, i) => (i === Math.floor(n / 2) ? long : 10));
  // 3 px off: each cut moves onto its edge, and the drawing comes back pixel for pixel
  const wander = spoil(FRAME, widths(FRAME.w, 13), widths(FRAME.h, 13), { noise: 4, seed: 5 });
  const follow = importImage(wander, COLORS)!;
  assert.equal(follow.diagnosis.method, "measured");
  assert.equal(ascii(follow.raster, renderer.keys), ascii(FRAME, renderer.keys));
  // 6 px off: one lattice through both halves misses each by about 3 px, 30% of a cell
  const drift = spoil(FRAME, widths(FRAME.w, 16), widths(FRAME.h, 16), { noise: 4, seed: 5 });
  const fixed = importImage(drift, COLORS, { cells: [FRAME.w, FRAME.h], fixed: true })!;
  assert.equal(fixed.diagnosis.method, "fixed");
  assert.deepEqual([fixed.raster.w, fixed.raster.h], [FRAME.w, FRAME.h]);
  assert.match(fixed.diagnosis.warnings.join("\n"), /the edges drift up to [\d.]+ px across \(\d+% of a [\d.]+ px cell\) from one lattice between regions: fixed cuts break thin lines there/);
  // the 3 px wander keeps within a quarter of a cell from the lattice: nothing to warn of
  assert.deepEqual(importImage(wander, COLORS, { cells: [FRAME.w, FRAME.h], fixed: true })!.diagnosis.warnings, []);
});

test("lattice: fixed steps from a phase; exactly n cells when asked, a part cell kept from half a step", () => {
  assert.deepEqual(lattice(40, 10, 0), [0, 10, 20, 30, 40]);
  assert.deepEqual(lattice(44, 10, 2), [0, 12, 22, 32, 44]);
  assert.deepEqual(lattice(46, 10, 6), [0, 6, 16, 26, 36, 46]);
  assert.deepEqual(lattice(45, 9, 3, 5), [0, 12, 21, 30, 39, 45]);
});

test("import: blocks of 4 and 5 px (4.35 on average), blurred, cut to exactly the asked cells, pixel for pixel", () => {
  const img = spoil(FRAME, even(FRAME.w, 4.35), even(FRAME.h, 4.35), { noise: 6, blur: true, seed: 8 });
  const res = importImage(img, COLORS, { cells: [FRAME.w, FRAME.h] })!;
  assert.equal(res.diagnosis.method, "asked");
  assert.equal(ascii(res.raster, renderer.keys), ascii(FRAME, renderer.keys));
});

test("import background: a border mostly clear already has no ground to clear, so the outline stays", () => {
  const img = spoil(FRAME, even(FRAME.w, 8), even(FRAME.h, 8), { noise: 4 });
  const res = importImage(img, COLORS, { background: true })!;
  assert.deepEqual(res.background, { key: 0, cleared: 0, pockets: 0 });
  assert.equal(ascii(res.raster, renderer.keys), ascii(FRAME, renderer.keys));
});

test("import base: a key the same color to the eye as the base's there becomes the base's; one apart stays", () => {
  // the palette with a twin of the frame's most used key, 4 lighter in each channel
  const counts = new Map<number, number>();
  for (const v of FRAME.data) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  const key = [...counts].sort((a, b) => b[1] - a[1])[0][0];
  const c = COLORS[key - 1];
  const twinColor = ((Math.min(255, (c >>> 24) + 4) << 24) | (Math.min(255, ((c >>> 16) & 255) + 4) << 16) | (Math.min(255, ((c >>> 8) & 255) + 4) << 8) | 0xff) >>> 0;
  const colors = [...COLORS, twinColor];
  const twin = colors.length;
  assert.ok(oklabDistance(c, twinColor) < 0.05);
  // the base drew the twin where the frame has the key, and a key far from it in one of those cells
  const base = FRAME.map((v) => (v === key ? twin : v));
  const at = FRAME.data.indexOf(key);
  const other = key === 1 ? 2 : 1;
  assert.ok(oklabDistance(c, COLORS[other - 1]) >= 0.05);
  base.data[at] = other;
  // the frame in its own colors exactly (noise could land a cell on the twin itself)
  const img = spoil(FRAME, even(FRAME.w, 8), even(FRAME.h, 8));
  const res = importImage(img, colors, { base })!;
  assert.equal(res.preferred, counts.get(key)! - 1);
  const want = base.map((v) => v);
  want.data[at] = key;
  assert.deepEqual([...res.raster.data], [...want.data]);
  // without the base, the frame's own key
  const own = importImage(img, colors)!;
  assert.equal(own.preferred, undefined);
  assert.equal(own.raster.data[at], key);
});

test("compare: changes next to what was drawn where the base was clear are told from those apart", () => {
  // the base: a 6x4 block on a 10x6 canvas, clear on its left
  const base = new Raster(10, 6);
  for (let y = 1; y < 5; y++) for (let x = 3; x < 9; x++) base.set(x, y, 1);
  const result = base.map((v) => v);
  result.set(1, 2, 2); // drawn where the base was clear
  result.set(2, 2, 2);
  result.set(3, 2, 2); // covering the base next to it
  result.set(3, 3, 0); // erased next to it
  result.set(7, 1, 3); // changed apart
  result.set(8, 1, 3);
  result.set(8, 4, 0); // erased apart
  const c = compareWithBase(result, base);
  assert.deepEqual([c.drawn, c.kept, c.changed, c.erased, c.added, c.joined, c.apart], [24, 19, 3, 2, 2, 2, 3]);
  assert.deepEqual(c.apartAt, [{ x0: 7, y0: 1, x1: 8, y1: 1, cells: 2 }, { x0: 8, y0: 4, x1: 8, y1: 4, cells: 1 }]);
});

test("import base: a cell a little nearer another material's key keeps the base's material; one far from it changes; near ties are ambiguous", () => {
  // two materials: greens g G (ramp 1) and blues b B (ramp 2); a 3x1 base of g g g
  const colors = [0x1a1424ff, 0x4c8a44ff, 0x8ccf63ff, 0x3a7a8aff, 0x3050c0ff].map((c) => c >>> 0);
  const ramps = [[1, 2, 3], [1, 4, 5]];
  const base = new Raster(3, 1, new Uint16Array([2, 2, 2]));
  // cell 0 just nearer the teal (#3a7a8a, another material) than g; cell 1 a clear blue; cell 2 g itself
  const cells = [0x42816bff, 0x3050c0ff, 0x4c8a44ff].map((c) => c >>> 0);
  const S = 8;
  const data = new Uint8Array(3 * S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < 3 * S; x++) {
    const c = cells[Math.floor(x / S)];
    data.set([c >>> 24, (c >>> 16) & 255, (c >>> 8) & 255, 255], (y * 3 * S + x) * 4);
  }
  const res = importImage({ w: 3 * S, h: S, data }, colors, { cells: [3, 1], ramps, base })!;
  assert.deepEqual([...res.raster.data], [2, 5, 2]);
  assert.equal(res.materials, 1);
  // without the base, cell 0 is the teal, and about as near g: ambiguous
  const own = importImage({ w: 3 * S, h: S, data }, colors, { cells: [3, 1], ramps })!;
  assert.deepEqual([...own.raster.data], [4, 5, 2]);
  assert.equal(own.ambiguous?.cells, 1);
});

test("import: an image under 10 px a side has no blocks to measure, and its import ends", () => {
  // noise 8 and 9 px a side: no axis is long enough to measure a period on. Its block size came out as 0 / 0, called steady, and
  // the cuts walked by it never ended, which stopped the server. The blocks are asked first: were they steady again,
  // this fails before the import is tried
  for (const n of [8, 9]) {
    let s = 7;
    const noise = { w: n, h: n, data: new Uint8Array(n * n * 4).map((_, i) => (i % 4 === 3 ? 255 : (s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 24)) };
    const b = measureBlocks(noise)!;
    assert.equal(b.steady, false);
    assert.match(b.why!, /too few pixels to measure blocks on/);
    const made = importImage(noise, COLORS);
    assert.ok(made === undefined || (made.raster.w >= 1 && made.raster.h >= 1));
  }
  // a small drawing already at 1x: a cell per pixel, as a bigger one is
  const [k, w] = ["k", "w"].map((c) => renderer.keys.indexOf(c) + 1);
  const icon = new Raster(8, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 3) icon.set(x, y, (x * y) % 2 ? k : w);
  const one = importImage(spoil(icon, even(8, 1), even(8, 1)), COLORS)!;
  assert.deepEqual([one.diagnosis.method, one.raster.w, one.raster.h], ["pixels", 8, 8]);
  assert.equal(ascii(one.raster, renderer.keys), ascii(icon, renderer.keys));
});

test("import: more cells asked for than the image has px gives a cell a px, told as fewer cells than asked", () => {
  // noise 8 px a side, 16x16 cells asked for: the cuts for 16 cells in 8 px came out below 0
  let s = 7;
  const noise = { w: 8, h: 8, data: new Uint8Array(8 * 8 * 4).map((_, i) => (i % 4 === 3 ? 255 : (s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 24)) };
  for (const fixed of [false, true]) {
    const made = importImage(noise, COLORS, { cells: [16, 16], fixed })!;
    for (const cuts of [made.x.cuts, made.y.cuts]) assert.deepEqual(cuts, [0, 1, 2, 3, 4, 5, 6, 7, 8], `fixed ${fixed}`);
    assert.deepEqual([made.raster.w, made.raster.h], [8, 8]);
    assert.ok(made.diagnosis.warnings.some((w) => /the image holds fewer cells than asked \(8x8 for 16x16\)/.test(w)), made.diagnosis.warnings.join("\n"));
  }
});

test("import: with maxKeys a base gives a cell only a key that was kept", () => {
  // two reds a base would tell apart and a blue; all red but four blue px, kept to one key
  const colors = [0xcc3333ff, 0xcc3636ff, 0x3355ccff];
  const img = { w: 8, h: 8, data: new Uint8Array(8 * 8 * 4) };
  for (let i = 0; i < 64; i++) img.data.set(i % 16 === 5 ? [0x33, 0x55, 0xcc, 255] : [0xcc, 0x33, 0x33, 255], i * 4);
  const every = { cuts: [0, 1, 2, 3, 4, 5, 6, 7, 8], step: 1, fit: 1 };
  const base = new Raster(8, 8);
  for (let x = 0; x < 8; x++) base.set(x, 0, 2);
  const options = { grid: { x: every, y: every }, base };
  // without maxKeys the base's red comes back where the base has it, as before
  assert.deepEqual([...new Set(importImage(img, colors, options)!.raster.data)].sort(), [1, 2, 3]);
  const made = importImage(img, colors, { ...options, maxKeys: 1 })!;
  assert.deepEqual([...new Set(made.raster.data)], [1]);
  // a base's key that is one of those kept is still taken
  const two = importImage(img, [0xcc3333ff, 0x3355ccff, 0x3355cfff], { ...options, maxKeys: 2, base: (() => { const b = new Raster(8, 8); b.set(5, 0, 3); return b; })() })!;
  assert.ok(new Set(two.raster.data).size <= 2);
});
