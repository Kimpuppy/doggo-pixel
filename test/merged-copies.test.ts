// Helpers shared across the engine, on inputs where one use could differ from another (ties, top-bit colours, points
// off the px grid, each caller of the sandbox's "run and read"). The values are pinned.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { colorOf, rgbaOf, rgbAt, rgbOf, toLinear } from "../src/core/color.ts";
import { DgpxError } from "../src/core/errors.ts";
import { labDistance, nearestLab, oklab, oklabDistance } from "../src/core/oklab.ts";
import { importImage } from "../src/imaging/import.ts";
import { reduceKeys } from "../src/imaging/reduce.ts";
import { decodePng, encodePng, encodeRgbaPng } from "../src/output/png.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { eachKeptOff } from "../src/render/build-util.ts";
import * as draw from "../src/render/draw.ts";
import { Raster } from "../src/render/raster.ts";
import { rotSprite, rotSpriteOnto } from "../src/render/rotsprite.ts";
import * as tidy from "../src/render/tidy.ts";
import { asDrawn, load } from "./helpers.ts";

const sha = (v: unknown) => createHash("sha1").update(JSON.stringify(v)).digest("hex").slice(0, 16);
const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
`;

// ---- the sandbox's "run, dump the error, read the JSON", one case for each caller

/** What building `name` throws, as plain data. */
async function failure(art: string, name: string) {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    new Renderer(project).build(name);
    return "built";
  } catch (e) {
    if (!(e instanceof DgpxError)) throw e;
    return JSON.parse(JSON.stringify(e.toJSON()));
  } finally {
    project.dispose();
  }
}

const BODY = `anim("mover", { w: 1, h: 1, pivot: [0, 0], frames: 2, fps: 5, loop: false }, px(0, 0, "k"))\n`;
const ROOM = `sprite("room", { w: 4, h: 2 }, rect(0, 0, 4, 2, "g"))\nsprite("dark", { w: 4, h: 2 }, rect(0, 0, 4, 2, "k"))\n`;
const FIELD = `anim("bg", { w: 6, h: 6, pivot: [0, 0], loop: false }, frame({ ms: 80 }, rect(0, 0, 6, 6, "g")), frame({ ms: 80 }, rect(0, 0, 6, 6, "k")))\nfx("field", { w: 6, h: 6, pivot: [0, 0], ms: [80, 80] }, (c) => c.rect(0, 0, 6, 6, "g"))\n`;

test("what an art file's function throws comes out the same from each of the sandbox's calls", async () => {
  const cases: [string, string, string, object][] = [
    ["callFunction (a function item)", `fx("a", { w: 2, h: 2, pivot: [0, 0], ms: [40, 40] }, (c) => { throw new Error("item") })\n`, "a", { code: "runtime", message: "Error: item", loc: "art.dgpx.js:3:78" }],
    [
      "callFunction (a name not defined)",
      `fx("a", { w: 2, h: 2, pivot: [0, 0], ms: [40, 40] }, (c) => rectt(0, 0, 1, 1, "k"))\n`,
      "a",
      { code: "name", message: "'rectt' is not defined", loc: "art.dgpx.js:3:61", hint: "did you mean rect()?" },
    ],
    [
      "pathValues (a track's x)",
      BODY + `anim("t", { w: 8, h: 1, tracks: [{ asset: "mover", x: (t) => { throw new Error("path") }, y: 0 }] })\n`,
      "t",
      { code: "runtime", message: "Error: path", loc: "art.dgpx.js:4:79" },
    ],
    [
      "strengthValues (a veil's strength)",
      ROOM + `anim("t", { tracks: ["room", { asset: "dark", until: 400, veil: { mix: "#000000", steps: { k: 0.5 }, strength: (t) => { throw new TypeError("strength") } } }] })\n`,
      "t",
      { code: "runtime", message: "TypeError: strength", loc: "art.dgpx.js:5:140" },
    ],
    [
      "columnValues (a track's below of the column)",
      FIELD + `anim("t", { tracks: ["bg", { asset: "field", as: "r", below: (t, T, x) => { throw new RangeError("columns") } }] })\n`,
      "t",
      { code: "runtime", message: "RangeError: columns", loc: "art.dgpx.js:5:97" },
    ],
    [
      "pointsAt (a particle's from)",
      `fx("b", { w: 8, h: 4, pivot: [0, 0], ms: [100, 100] }, burst({ n: 2, from: (t, point, i) => { throw new Error("from") }, life: 500, keys: "k" }))\n`,
      "b",
      { code: "runtime", message: "Error: from", loc: "art.dgpx.js:3:110" },
    ],
    [
      "pointsAt (a particle's to)",
      `fx("b", { w: 8, h: 4, pivot: [0, 0], ms: [100, 100] }, burst({ n: 1, from: [2, 2], arrive: 200, life: 300, keys: "k", to: (t) => undefinedName + 1 }))\n`,
      "b",
      { code: "name", message: "'undefinedName' is not defined", loc: "art.dgpx.js:3:130" },
    ],
  ];
  for (const [what, art, name, error] of cases) assert.deepEqual(await failure(art, name), error, what);
});

test("each of the sandbox's calls answers with what the art file's function gave", async () => {
  const art =
    BODY +
    ROOM +
    FIELD +
    `fx("a", { w: 3, h: 1, pivot: [0, 0], ms: [40, 40] }, (c) => c.px(c.frame, 0, "r"))
anim("path", { w: 8, h: 1, tracks: [{ asset: "mover", x: (t) => t / 100, y: 0 }] })
anim("veil", { tracks: ["room", { asset: "dark", until: 400, veil: { mix: "#000000", steps: { k: 0.5 }, strength: (t) => t / 400 } }] })
anim("cols", { tracks: ["bg", { asset: "field", as: "r", below: (t, T, x) => 6 - x - Math.floor(t / 80) }] })
fx("from", { w: 8, h: 2, pivot: [0, 0], ms: [100, 100] }, burst({ n: 3, from: (t, point, i) => [1 + i * 3, 1], speed: 0, life: 5000, keys: "k" }))
`;
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    const rows = (name: string) => asDrawn(r.build(name)).map((f) => ascii(f, r.keys).split(/\r?\n/).join("/"));
    assert.deepEqual(rows("a"), ["r..", ".r."]);
    assert.deepEqual(rows("path"), ["k.......", ".k......", "..k.....", "..k.....", "...k....", "....k..."]);
    assert.equal(sha([r.build("veil").frames.map((f) => [...f.data]), r.build("veil").durations]), VEIL_SHA);
    assert.deepEqual(rows("cols"), ["gggggg/gggggr/ggggrr/gggrrr/ggrrrr/grrrrr", "kkkkkr/kkkkrr/kkkrrr/kkrrrr/krrrrr/rrrrrr"]);
    assert.deepEqual(rows("from"), ["......../.k..k..k", "......../.k..k..k"]);
  } finally {
    project.dispose();
  }
});
const VEIL_SHA = "e6f5a479219a88e7";

// ---- colours as bytes, the nearest key

test("OKLab values and distances, and the keys a reduce keeps", () => {
  assert.deepEqual(oklab(0xc03030ff), [0.535214635005306, 0.16295465059761283, 0.07879390995959595]);
  assert.equal(oklabDistance(0xc03030ff, 0x1a1424ff), 0.37501200030715776);
  assert.equal(oklabDistance(0xff8000ff, 0x0080ffff), 0.40576582435743763);
  assert.equal(oklabDistance(0x808080ff, 0x808080ff), 0);
  // alpha is not read
  assert.deepEqual(oklab(0xc0303000), oklab(0xc03030ff));
  // five greys and two reds, to three keys
  const greys = [0x101010ff, 0x202020ff, 0x303030ff, 0x808080ff, 0x909090ff, 0xc03030ff, 0xc83838ff];
  assert.deepEqual([...reduceKeys(new Map(greys.map((_, i) => [i + 1, 10 - i])), greys, 3)], [[1, 2], [2, 2], [3, 2], [4, 4], [5, 4], [6, 6], [7, 6]]);
});

// 4x3 cells of 8 px, each one flat colour; the palette has a colour twice (keys 2 and 4), and the image two colours far from all
const PALETTE = [0x1a1424ff, 0xf4ecd8ff, 0xc03030ff, 0xf4ecd8ff, 0x3050c0ff];
const CELLS = [
  [0x1a1424, 0xf4ecd8, 0xc03030, 0x3050c0],
  [0xf0e8d0, 0x20d020, 0x20d020, 0xc83434],
  [0x1a1424, 0x3458c8, 0x7a4c8c, 0x1a1424],
];
function picture(cells: number[][], size: number) {
  const [w, h] = [cells[0].length * size, cells.length * size];
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = cells[Math.floor(y / size)][Math.floor(x / size)];
      data.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], (y * w + x) * 4);
    }
  }
  return { w, h, data };
}

test("an import takes each cell's nearest key, the first of two keys of one colour, and tells the colours the palette lacks", () => {
  const res = importImage(picture(CELLS, 8), PALETTE, { ramps: [[1, 3], [1, 5, 2]] })!;
  // the cream cells take key 2, not key 4 of the same colour; the green ones are nearest the cream
  assert.deepEqual([...res.raster.data], [1, 2, 3, 5, 2, 2, 2, 3, 1, 5, 5, 1]);
  assert.deepEqual(res.missing, [
    { color: 0x20d020ff, share: 0.16666666666666666, nearest: 2, distance: 0.30178340966652967 },
    { color: 0x7a4c8cff, share: 0.08333333333333333, nearest: 5, distance: 0.13646215449790966 },
  ]);
  assert.deepEqual(res.ambiguous, { cells: 4, at: [{ x0: 0, y0: 0, x1: 2, y1: 1, cells: 4 }] });
  assert.deepEqual(res.error, { mean: 0.0664035858741651, max: 0.30178341269493103 });

  // with a base: the purple cell, about as near a key of the base's material, takes it
  const base = new Raster(4, 3, Uint16Array.from([1, 2, 3, 5, 2, 3, 5, 5, 1, 3, 3, 1]));
  const withBase = importImage(picture(CELLS, 8), PALETTE, { base, ramps: [[1, 3], [1, 5, 2]] })!;
  assert.deepEqual([...withBase.raster.data], [1, 2, 3, 5, 2, 2, 2, 3, 1, 5, 3, 1]);
  assert.deepEqual([withBase.preferred, withBase.materials], [0, 1]);
});

test("colours with the top bit set come through a PNG as they are, indexed and in RGBA, and a png: part reads back as keys", async () => {
  // red 0xf4 and 0xff set the sign bit of a colour held as 32 bits
  const colors = [0xf4ecd8ff, 0xff0080ff, 0x00000080, 0x80ff0001];
  const r = new Raster(3, 2, Uint16Array.from([1, 2, 0, 3, 4, 1]));
  const rgba = [0xf4, 0xec, 0xd8, 0xff, 0xff, 0x00, 0x80, 0xff, 0, 0, 0, 0, 0, 0, 0, 0x80, 0x80, 0xff, 0x00, 0x01, 0xf4, 0xec, 0xd8, 0xff];
  const indexed = decodePng(encodePng(r, colors));
  assert.deepEqual([indexed.w, indexed.h, [...indexed.data]], [3, 2, rgba]);
  // over 255 colours a PNG is written in RGBA: the same px
  const many = [...colors, ...Array.from({ length: 300 }, (_, i) => ((i << 8) | 0xff) >>> 0)];
  assert.deepEqual([...decodePng(encodePng(r, many)).data], rgba);
  assert.deepEqual([...decodePng(encodeRgbaPng(3, 2, Uint8Array.from(rgba))).data], rgba);

  // a part drawn in the palette's colours: each px its key, clear where alpha is 0
  const part = encodeRgbaPng(3, 1, Uint8Array.from([0xf4, 0xec, 0xd8, 255, 0xff, 0x00, 0x80, 255, 9, 9, 9, 0]));
  const art = `format(1)\npal({ w: "#f4ecd8", p: "#ff0080", q: "#f4ecd8" })\nsprite("part", { png: "part.png" })\n`;
  const { project } = await load({ "art.dgpx.js": art, "part.png": part });
  try {
    const rr = new Renderer(project);
    // two keys of one colour: the first
    assert.equal(ascii(rr.build("part").frames[0], rr.keys), "wp.");
  } finally {
    project.dispose();
  }
  // a colour the palette lacks, and a px part clear, are refused
  for (const [px, why] of [
    [[0xf4, 0xec, 0xd9, 255], /pixel \(0, 0\) is #f4ecd9, which is not a palette color/],
    [[0xf4, 0xec, 0xd8, 254], /pixel \(0, 0\) is part clear \(alpha 254\)/],
  ] as const) {
    const bad = await load({ "art.dgpx.js": art, "part.png": encodeRgbaPng(1, 1, Uint8Array.from(px)) });
    try {
      assert.throws(() => new Renderer(bad.project).build("part"), (e) => e instanceof DgpxError && e.code === "option" && why.test(e.message));
    } finally {
      bad.project.dispose();
    }
  }
});

// ---- outlines, RotSprite's sampling

/** A raster from rows of digits, "." clear. */
const grid = (...rows: string[]) => new Raster(rows[0].length, rows.length, Uint16Array.from([...rows.join("")].map((ch) => (ch === "." ? 0 : Number(ch)))));
const rowsOf = (r: Raster) => Array.from({ length: r.h }, (_, y) => [...r.data.subarray(y * r.w, (y + 1) * r.w)].map((v) => (v ? String(v) : ".")).join(""));
const RAMPS = [
  [1, 2, 3],
  [4, 5],
];
const rampOf: tidy.RampOf = (v) => {
  const ramp = RAMPS.find((r) => r.includes(v));
  return ramp && { ramp, pos: ramp.indexOf(v) };
};

test("outline and inline in a key, and the selout ones, pick the same px; they differ only in the key each takes", () => {
  assert.deepEqual(rowsOf(draw.outline(grid("3"), 9, false)), [".9.", "939", ".9."]);
  assert.deepEqual(rowsOf(draw.outline(grid("3"), 9, true)), ["999", "939", "999"]);
  assert.deepEqual(rowsOf(draw.outline(grid("3.5", "...", "..3"), 9, false)), [".9.9.", "93959", ".9.9.", "..939", "...9."]);
  assert.deepEqual(rowsOf(draw.inline(grid("333", "333", "333"), 9)), ["999", "939", "999"]);
  assert.deepEqual(rowsOf(draw.inline(grid("3333", "33.3", "3333", "3333"), 9)), ["9999", "99.9", "9399", "9999"]);
  // a drawing, a hole in it, a part touching at a corner, a px on the border
  const shapes = [grid("3"), grid("33.5", "3..5", "..35"), grid("3333", "3..3", "3333"), grid(".....", ".353.", ".5.5.", ".353.", "....."), grid("3.3", ".3.", "3.3"), grid("....", "....")];
  for (const shape of shapes) {
    for (const diagonals of [false, true]) {
      const [plain, selout] = [draw.outline(shape, 9, diagonals), tidy.seloutOutline(shape, diagonals, rampOf)];
      assert.deepEqual([plain.w, plain.h], [shape.w + 2, shape.h + 2]);
      // the same px drawn, the drawing itself kept in both
      assert.deepEqual([...plain.data].map((v) => v !== 0), [...selout.data].map((v) => v !== 0));
      const padded = shape.pad(1);
      plain.data.forEach((v, i) => assert.equal(v, padded.data[i] || (v ? 9 : 0)));
      selout.data.forEach((v, i) => padded.data[i] && assert.equal(v, padded.data[i]));
    }
    for (const wrap of [undefined, { x: true, y: false }, { x: false, y: true }, { x: true, y: true }]) {
      const tiled = shape.clone();
      tiled.wrap = wrap;
      // with a darker key for every key (v + 10), the px the selout one darkens show: they are the px inline takes
      const [plain, selout] = [draw.inline(tiled, 9), tidy.seloutInline(tiled, (v) => ({ ramp: [v + 10, v], pos: 1 }))];
      plain.data.forEach((v, i) => {
        const own = tiled.data[i];
        assert.deepEqual([v, selout.data[i]], v === 9 ? [9, own + 10] : [own, own]);
      });
    }
  }
  // a tiled axis's edge is no edge for inline; an outline pads the drawing and reads no px across an edge
  const tiled = grid("333", "333", "333");
  tiled.wrap = { x: true, y: false };
  assert.deepEqual(rowsOf(draw.inline(tiled, 9)), ["999", "333", "999"]);
  const wrapped = grid("3..", "...", "...");
  wrapped.wrap = { x: true, y: true };
  assert.deepEqual(rowsOf(draw.outline(wrapped, 9, false)), [".9...", "939..", ".9...", ".....", "....."]);
  // neither changes the drawing given
  const given = grid("33", "33");
  draw.outline(given, 9, true);
  draw.inline(given, 9);
  assert.deepEqual(rowsOf(given), ["33", "33"]);
});

test("RotSprite's two samplings, a drawing turned into a picture of its own and onto a place off the px grid", () => {
  const src = new Raster(5, 4, Uint16Array.from([1, 1, 2, 0, 0, 1, 3, 2, 2, 0, 0, 3, 3, 2, 4, 0, 0, 4, 4, 4]));
  const pins: [number, string, string, number, number, number][] = [
    [30, "8c77f983a519368e", "5730ef38565408ab", 7, 6, 13],
    [45, "cd9ffe908dce4979", "b067485c3075d66c", 7, 8, 14],
    [200, "e127767589390b51", "bfc39d3c386b9700", 7, 6, 15],
    [333.3, "1277aa3e47b7b4ae", "e5bda040c9afcb14", 7, 6, 14],
  ];
  for (const [deg, turned, onto, w, h, cells] of pins) {
    const t = rotSprite(src, deg, { x: 2.5, y: 2 });
    const o = rotSpriteOnto(src, deg, { x: 2.5, y: 2 }, { x: 6.25, y: 5.5 }, 12, 11);
    assert.deepEqual([t.img.w, t.img.h, o.length], [w, h, cells], String(deg));
    assert.equal(sha([t.img.w, t.img.h, [...t.img.data], t.pivot, [...t.from]]), turned, String(deg));
    assert.equal(sha(o), onto, String(deg));
    // each px came from a px of its key
    t.img.data.forEach((v, i) => v !== 0 && assert.equal(src.data[t.from[i]], v));
    for (const [, v, from] of o) assert.equal(src.data[from], v);
  }
  // laid with its pivot on the same place in a picture as big as the turned one: the same px as the turned picture
  const t = rotSprite(src, 30, { x: 2.5, y: 2 });
  const same = rotSpriteOnto(src, 30, { x: 2.5, y: 2 }, t.pivot, t.img.w, t.img.h);
  const laid = new Raster(t.img.w, t.img.h);
  const from = new Int32Array(t.img.w * t.img.h).fill(-1);
  for (const [i, v, f] of same) [laid.data[i], from[i]] = [v, f];
  assert.deepEqual([[...laid.data], [...from]], [[...t.img.data], [...t.from]]);
});

// ---- keeping off a figure's point

test("a track's avoid and a burst's avoid leave the same px clear round a point off the px grid, placed or not", async () => {
  const MAN = `anim("man", { w: 9, h: 9, pivot: [0, 0], loop: false, figure: true, points: { head: [[4.5, 2.5], [0.25, 7.75]], hand: [[7, 6]] } }, frame({ ms: 100 }, px(4, 2, "k")), frame({ ms: 100 }, px(0, 7, "k")))\n`;
  const FLD = `fx("field", { w: 9, h: 9, pivot: [0, 0], ms: [200] }, rect(0, 0, 9, 9, "g"))\n`;
  const DOTS = `fx("dots", { w: 9, h: 9, pivot: [0, 0], ms: [100, 100] }, ...Array.from({ length: 81 }, (_, i) => burst({ n: 1, from: [i % 9, Math.floor(i / 9)], speed: 0, life: 1000, keys: "g", avoid: { head: 2.5, hand: 1 } })))\n`;
  const frames = async (art: string) => {
    const { project } = await load({ "art.dgpx.js": `format(1)\npal({ k: "#1a1424", g: "#4c8a44" })\n` + art });
    try {
      const r = new Renderer(project);
      return asDrawn(r.build("s")).map((f) => ascii(f, r.keys).split(/\r?\n/));
    } finally {
      project.dispose();
    }
  };
  const plain = [
    ["ggggggggg", "ggg....gg", "ggg.k..gg", "ggg....gg", "ggg....gg", "ggggggg.g", "gggggg...", "ggggggg.g", "ggggggggg"],
    ["ggggggggg", "ggggggggg", "ggggggggg", "ggggggggg", "ggggggggg", "ggggggg.g", "...ggg...", "k..gggg.g", "...gggggg"],
  ];
  const placed = [
    [".ggggggggg..", ".ggggggggg..", ".gggg....g..", ".gggg.k..g..", ".gggg....g..", ".gggg....g..", ".gggggggg...", ".ggggggg....", ".gggggggg...", "............"],
    [".ggggggggg..", ".ggggggggg..", ".ggggggggg..", ".ggggggggg..", ".ggggggggg..", ".ggggggggg..", ".gggggggg...", ".....ggg....", "..k..gggg...", "............"],
  ];
  assert.deepEqual(await frames(MAN + FLD + `anim("s", { w: 9, h: 9, loop: false, tracks: ["man", { asset: "field", avoid: { head: 2.5, hand: 1 } }] })\n`), plain);
  assert.deepEqual(await frames(MAN + DOTS + `anim("s", { w: 9, h: 9, loop: false, tracks: ["man", "dots"] })\n`), plain);
  assert.deepEqual(await frames(MAN + FLD + `anim("s", { w: 12, h: 10, pivot: [0, 0], loop: false, tracks: [{ asset: "man", x: 2, y: 1 }, { asset: "field", x: 1, y: 0, avoid: { head: 2.5, hand: 1 } }] })\n`), placed);
  assert.deepEqual(await frames(MAN + DOTS + `anim("s", { w: 12, h: 10, pivot: [0, 0], loop: false, tracks: [{ asset: "man", x: 2, y: 1 }, { asset: "dots", x: 1, y: 0 }] })\n`), placed);
});

// ---- the shared functions themselves

test("colours as bytes and back (core/color.ts)", () => {
  assert.deepEqual(rgbOf(0xf4ecd8ff), [0xf4, 0xec, 0xd8]);
  assert.deepEqual(rgbOf(0x00000000), [0, 0, 0]);
  assert.deepEqual(rgbaOf(0xff008001), [0xff, 0x00, 0x80, 0x01]);
  // the top bit set: still an unsigned number
  assert.equal(colorOf(0xff, 0x00, 0x80), 0xff0080ff);
  assert.equal(colorOf(0xf4, 0xec, 0xd8, 0x80), 0xf4ecd880);
  assert.equal(colorOf(0, 0, 0, 0), 0);
  for (const c of [0xf4ecd8ff, 0x1a142400, 0xffffffff, 0x80000001]) assert.equal(colorOf(...rgbaOf(c)), c);
  assert.equal(rgbAt(Uint8Array.from([9, 9, 9, 9, 0xf4, 0xec, 0xd8, 0x00]), 4), 0xf4ecd8);
  assert.equal(rgbAt([0xff, 0xff, 0xff, 0], 0), 0xffffff);
  assert.deepEqual([toLinear(0), toLinear(1), toLinear(0.04045), toLinear(0.5)], [0, 1, 0.04045 / 12.92, ((0.5 + 0.055) / 1.055) ** 2.4]);
});

test("the nearest OKLab colour (core/oklab.ts)", () => {
  const labs: [number, number, number][] = [
    [0.5, 0, 0],
    [0.25, 0, 0],
    [0.75, 0, 0],
    [0.25, 0, 0],
  ];
  assert.equal(labDistance([1, 2, 3], [1, 2, 3]), 0);
  assert.equal(labDistance([0, 3, 0], [4, 0, 0]), 5);
  assert.deepEqual(nearestLab([0.5, 0, 0], labs), [1, 0]);
  // as near two of them: the first
  assert.deepEqual(nearestLab([0.25, 0, 0], labs), [2, 0]);
  assert.deepEqual(nearestLab([0.375, 0, 0], labs), [1, 0.125]);
  // ok is asked with the index + 1
  assert.deepEqual(nearestLab([0.25, 0, 0], labs, (n) => n !== 2), [4, 0]);
  assert.deepEqual(nearestLab([0.5, 0, 0], labs, (n) => n === 3), [3, 0.25]);
  assert.deepEqual(nearestLab([0.5, 0, 0], labs, () => false), [0, Infinity]);
  assert.deepEqual(nearestLab([0.5, 0, 0], []), [0, Infinity]);
});

test("outlineBy and inlineBy hand keyFor the key to work from (draw.ts)", () => {
  // an outline px is given its first drawn neighbour: right, left, below, above, then the corners
  assert.deepEqual(rowsOf(draw.outlineBy(grid("3.5"), false, (from) => from + 1)), [".4.6.", "43656", ".4.6."]);
  assert.deepEqual(rowsOf(draw.outlineBy(grid("3", ".", "5"), false, (from) => from + 1))[2], ".6.");
  assert.deepEqual(rowsOf(draw.outlineBy(grid("3"), true, (from) => from + 1)), ["444", "434", "444"]);
  // an inline px is given its own key
  assert.deepEqual(rowsOf(draw.inlineBy(grid("333", "353", "333"), (own) => own + 1)), ["444", "454", "444"]);
  assert.deepEqual(rowsOf(draw.inlineBy(grid("3333", "3553", "3553", "3333"), (own) => own + 1)), ["4444", "4554", "4554", "4444"]);
});

test("eachKeptOff visits the px within reach, the same whether the picture's place or the point is moved (build-util.ts)", () => {
  const seen = (w: number, h: number, dx: number, dy: number, avoid: Record<string, number>, points: { name: string; x: number; y: number }[]) => {
    const out: string[] = [];
    eachKeptOff(w, h, dx, dy, avoid, points, (x, y) => out.push(`${x},${y}`));
    return out;
  };
  // a px is measured by its own coordinates: reach 1 round (2, 2) is a plus, reach 1.5 the 3x3 round it, row by row
  assert.deepEqual(seen(6, 6, 0, 0, { head: 1 }, [{ name: "head", x: 2, y: 2 }]), ["2,1", "1,2", "2,2", "3,2", "2,3"]);
  assert.deepEqual(seen(6, 6, 0, 0, { head: 1.5 }, [{ name: "head", x: 2, y: 2 }]), ["1,1", "2,1", "3,1", "1,2", "2,2", "3,2", "1,3", "2,3", "3,3"]);
  // cut to the picture; a point it does not name is left out; two points in the order given
  assert.deepEqual(seen(2, 2, 0, 0, { head: 1 }, [{ name: "hand", x: 0, y: 0 }, { name: "head", x: 0, y: 0 }]), ["0,0", "1,0", "0,1"]);
  assert.deepEqual(seen(3, 1, 0, 0, { a: 0.5, b: 0.5 }, [{ name: "b", x: 2, y: 0 }, { name: "a", x: 0, y: 0 }]), ["2,0", "0,0"]);
  assert.deepEqual(seen(4, 4, 0, 0, { head: 2 }, [{ name: "head", x: 40, y: 40 }]), []);
  // the picture laid at (3, 2) with the point where it is, and the picture at (0, 0) with the point moved back: the same px
  for (const [px, py, reach] of [[5.5, 4.25, 2.5], [3, 2, 1], [7.75, 6.5, 3.2], [4.1, 3.3, 1.7]]) {
    assert.deepEqual(seen(8, 7, 3, 2, { p: reach }, [{ name: "p", x: px, y: py }]), seen(8, 7, 0, 0, { p: reach }, [{ name: "p", x: px - 3, y: py - 2 }]), `${px},${py}`);
  }
});
