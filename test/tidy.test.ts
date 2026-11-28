// The edge rule (keys, selout, none) and the cleanup ops (close, despeck, bridge, uniform, mirror), each limited to its region.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

// green dark to light, and a blue; k is the outline at the dark end of both
const HEAD = `format(1)
pal({ k: "#1a1424", d: "#2a5c38", g: "#4c8a44", G: "#8ccf63", H: "#80c25a", b: "#3050c0", B: "#5a8ad8", W: "#f4ecd8" })
ramps("kdgG", "kbB")
`;

async function build(art: string) {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  const r = new Renderer(project);
  const rows = (name: string) => ascii(r.build(name).frames[0], r.keys).split("\n");
  return { project, r, rows };
}

const open = (r: Renderer, name: string) => checkArt(r, [name]).look.filter((l) => l.rule === "open-outline");

test("edge: keys allowed on the outside, selout and none, as open-outline reads them", async () => {
  const { project, r } = await build(`sprite("keys", { edge: "kd" }, \`
  .kkkk.
  kggggd
  kggggk
  .kkkk.\`)
sprite("auto", \`
  .kkkk.
  kggggd
  kggggk
  .kkkk.\`)
sprite("sel", { edge: "selout" }, \`
  .dddd.
  dGGGGG
  dGGGGg
  .dddd.\`)
sprite("fx", { edge: "none" }, \`
  .GGGG.
  GGGGGG\`)
`);
  try {
    // d may touch the outside here; without edge the one outline key is k, and d is a gap
    assert.deepEqual(open(r, "keys"), []);
    assert.match(open(r, "auto")[0].message, /^1 edge pixel of other keys touch the clear background where the outline is 'k'/);
    // selout: d and g are darker than the G behind them; the G at the end of row 1 is a fill tone
    const sel = open(r, "sel");
    assert.deepEqual(sel.map((l) => l.at), [[[5, 1]]]);
    assert.match(sel[0].message, /in a fill tone touch the clear background where the outline is selout/);
    assert.deepEqual(open(r, "fx"), []);
  } finally {
    project.dispose();
  }
  await assert.rejects(
    (async () => {
      const { project: p, r: bad } = await build(`sprite("x", { edge: "kz" }, "k")\n`);
      try {
        bad.build("x");
      } finally {
        p.dispose();
      }
    })(),
    (e: unknown) => e instanceof DgpxError && /edge is "z", which is not a palette key/.test(e.message),
  );
});

test("selout: outline draws each pixel a step darker than what it outlines; inline darkens the edge", async () => {
  const { project, rows } = await build(`sprite("out", { outline: "selout" }, \`
  GG
  BB\`)
sprite("in", { inline: "selout" }, \`
  GGG
  GGG
  GGG\`)
`);
  try {
    assert.deepEqual(rows("out"), [".gg.", "gGGg", "bBBb", ".bb."]);
    assert.deepEqual(rows("in"), ["ggg", "gGg", "ggg"]);
  } finally {
    project.dispose();
  }
});

test("close: a fill pixel on the edge gets the outline beside it, only in its region, never clearing", async () => {
  const { project, r, rows } = await build(`sprite("gap", { w: 6, h: 4, edge: "k", after: [close()] }, \`
  .kkk..
  kggg..
  kgggk.
  .kkk..\`)
sprite("half", { w: 6, h: 4, edge: "k", after: [close([0, 2, 6, 2])] }, \`
  .kkk..
  kggg..
  kgggk.
  .kkk..\`)
sprite("sel", { w: 5, h: 3, edge: "selout", after: [close()] }, \`
  .....
  .GGd.
  .....\`)
sprite("none", { w: 2, h: 2, after: [close()] }, "gg")
`);
  try {
    // the open right side of row 1 gets k; outside its region (rows 2-3) close() leaves it open
    assert.deepEqual(rows("gap"), [".kkk..", "kgggk.", "kgggk.", ".kkk.."]);
    assert.deepEqual(rows("half"), [".kkk..", "kggg..", "kgggk.", ".kkk.."]);
    // selout: round the G a step darker (g); the d at the end is a step darker already
    assert.deepEqual(rows("sel"), [".gg..", "gGGd.", ".gg.."]);
    assert.deepEqual(
      r.fixes.filter((f) => f.asset === "gap").map((f) => [f.op, f.changed]),
      [["close()", 1]],
    );
    assert.throws(() => r.build("none"), (e: unknown) => e instanceof DgpxError && /'none' has no edge: close\(\) draws the outline its edge asks for/.test(e.message));
  } finally {
    project.dispose();
  }
});

test("unblend: a blur pixel between two areas takes the nearer; one lighter than both, or on the edge, stays", async () => {
  const { project, r, rows } = await build(`sprite("u", { w: 7, h: 4, after: [unblend(1)] }, \`
  dddGGGG
  ddgGGGG
  ddWGGGG
  dddGGGg\`)
`);
  try {
    // g between d and G is nearer d; W is lighter than all round it (a glint); the g in the corner touches the outside
    assert.deepEqual(rows("u"), ["dddGGGG", "dddGGGG", "ddWGGGG", "dddGGGg"]);
    assert.deepEqual(r.fixes.map((f) => [f.op, f.changed]), [["unblend(1)", 1]]);
  } finally {
    project.dispose();
  }
});

test("despeck: a fleck in a patch of a near tone merges; a contrasting one, one on the edge or between two keys stays", async () => {
  const { project, rows } = await build(`sprite("s", { w: 8, h: 6, after: [despeck(1)] }, \`
  ......d.
  .GGGGG..
  .GHGWG..
  .GGGGGG.
  .GbGGBB.
  .GGGGGG.\`)
`);
  try {
    // H (close to G) and the stray d go; W (much lighter) and b (between G and B) stay
    assert.deepEqual(rows("s"), ["........", ".GGGGG..", ".GGGWG..", ".GGGGGG.", ".GbGGBB.", ".GGGGGG."]);
  } finally {
    project.dispose();
  }
});

test("bridge, uniform and mirror: drawn gaps of a line join, rows take their most used key, a half flips over", async () => {
  const { project, rows } = await build(`sprite("br", { w: 8, h: 3, after: [bridge("k", 2)] }, \`
  kgkggkgg
  k..k.ggk
  kgggk...\`)
sprite("un", { w: 5, h: 2, after: [uniform([0, 0, 5, 2], "rows")] }, \`
  ggdgg
  B.bBB\`)
sprite("mi", { w: 5, h: 2, after: [mirror([0, 0, 5, 2], "x")] }, \`
  kgB..
  dGG.W\`)
`);
  try {
    // row 0: a 1 px and a 2 px drawn gap close; row 1: gaps with clear in them stay; row 2: 3 px is more than n
    assert.deepEqual(rows("br")[0], "kkkkkkgg");
    assert.equal(rows("br")[1], "k..k.ggk");
    assert.deepEqual(rows("un"), ["ggggg", "B.BBB"]);
    assert.deepEqual(rows("mi"), ["kgBgk", "dGGGd"]);
  } finally {
    project.dispose();
  }
});

test("each cleanup op leaves a note of the pixels it changed, for dgpx_look and a part's history", async () => {
  const { project, r } = await build(`sprite("t", { w: 4, h: 4, edge: "k", after: [close(), despeck(1)] }, rect(1, 1, 2, 2, "g"), px(3, 3, "d"))\n`);
  try {
    r.build("t");
    assert.deepEqual(
      r.fixes.map((f) => [f.op, f.changed]),
      [["close()", 8], ["despeck(1)", 0]],
    );
  } finally {
    project.dispose();
  }
});

test("restrict: in a rect or an asset's pixels this frame, other keys take the nearest allowed; small gaps stay open", async () => {
  const { project, r, rows } = await build(`sprite("thigh", { w: 5, h: 3, after: [restrict([0, 0, 3, 3], "kdg")] }, \`
  kGGBk
  kgGBk
  kdgBk\`)
sprite("box", { w: 5, h: 3 }, rect(3, 0, 1, 3, "W"))
sprite("masked", { w: 5, h: 3, after: [restrict("box", "kdg")] }, \`
  kGGBk
  kgGBk
  kdgBk\`)
sprite("ring", { w: 5, h: 5, edge: "k", after: [close()] }, \`
  .kkk.
  kg.gk
  kgggk
  kgggk
  .kkk.\`)
sprite("wrong", { w: 4, h: 3, after: [restrict("box", "k")] }, "k")
`);
  try {
    // G (the light green) and B outside the allowed greens take the nearest of them; outside the rect nothing changes
    assert.deepEqual(rows("thigh"), ["kggBk", "kggBk", "kdgBk"]);
    // the box's pixels (column 3) are the region: there B goes, G in columns 1-2 stays
    assert.equal(rows("masked")[0][3], "g");
    assert.equal(rows("masked")[0].slice(1, 3), "GG");
    // the 1 px gap the ring closes in stays clear
    assert.equal(rows("ring")[1], "kg.gk");
    assert.throws(() => r.build("wrong"), (e: unknown) => e instanceof DgpxError && /region 'box' is 5x3; as a region it is this canvas's size, 4x3/.test(e.message));
    // and open-outline doesn't count what touches only such a gap
    const { project: p2, r: r2 } = await build(`sprite("cup", { edge: "k" }, \`
  kkkkk
  kg.gk
  kgggk
  kkkkk\`)
`);
    try {
      assert.deepEqual(open(r2, "cup"), []);
    } finally {
      p2.dispose();
    }
  } finally {
    project.dispose();
  }
});

// The same functions on bare rasters, including how ties are broken.
import { Raster } from "../src/render/raster.ts";
import * as tidy from "../src/render/tidy.ts";

/** A raster from rows of digits, "." clear. */
const grid = (...rows: string[]) => new Raster(rows[0].length, rows.length, Uint16Array.from([...rows.join("")].map((ch) => (ch === "." ? 0 : Number(ch)))));
const rowsOf = (r: Raster) => Array.from({ length: r.h }, (_, y) => [...r.data.subarray(y * r.w, (y + 1) * r.w)].map((v) => (v ? String(v) : ".")).join(""));
// two ramps, dark to light: 1 2 3 and 4 5; 7, 8 and 9 have none
const RAMPS = [
  [1, 2, 3],
  [4, 5],
];
const rampOf: tidy.RampOf = (v) => {
  const ramp = RAMPS.find((r) => r.includes(v));
  return ramp && { ramp, pos: ramp.indexOf(v) };
};
const KEYS: tidy.EdgeRule = { keys: new Set([1, 4]), line: 1 };
const SELOUT: tidy.EdgeRule = { selout: true };

test("tidy unit: darker, onEdge and lineTest read a key's place in its ramp", () => {
  assert.deepEqual([3, 2, 1, 5, 4, 9].map((v) => tidy.darker(v, rampOf)), [2, 1, 1, 4, 4, 9]);

  const r = grid("32.", "35.", "9..");
  // keys: only what the rule names
  assert.deepEqual([tidy.onEdge(r, 0, 0, KEYS, rampOf), tidy.onEdge(grid("1"), 0, 0, KEYS, rampOf), tidy.onEdge(grid("4"), 0, 0, KEYS, rampOf)], [false, true, true]);
  // selout: on the edge when a lighter key of its ramp is beside it, or when it is a ramp's dark end
  assert.equal(tidy.onEdge(r, 1, 0, SELOUT, rampOf), true);
  assert.equal(tidy.onEdge(r, 0, 0, SELOUT, rampOf), false);
  assert.equal(tidy.onEdge(r, 1, 1, SELOUT, rampOf), true);
  assert.equal(tidy.onEdge(r, 0, 2, SELOUT, rampOf), true);
  assert.equal(tidy.onEdge(grid("13"), 0, 0, SELOUT, rampOf), true);

  const keyLine = tidy.lineTest(grid("14"), KEYS, rampOf);
  assert.deepEqual([keyLine(0, 0), keyLine(1, 0), keyLine(5, 5)], [true, false, false]);
  const line = tidy.lineTest(r, SELOUT, rampOf);
  // the darker of two of a ramp is the line, the dark end always, a key with no ramp never, the lighter not
  assert.deepEqual([line(1, 0), line(0, 0), line(1, 1), line(0, 2), line(2, 0)], [true, false, false, false, false]);
  assert.equal(tidy.lineTest(grid("1"), SELOUT, rampOf)(0, 0), true);
});

test("tidy unit: seloutOutline takes the first drawn neighbour (right, left, below, above); seloutInline darkens the edge, not a tiled one", () => {
  assert.deepEqual(rowsOf(tidy.seloutOutline(grid("3"), false, rampOf)), [".2.", "232", ".2."]);
  assert.deepEqual(rowsOf(tidy.seloutOutline(grid("3"), true, rampOf)), ["222", "232", "222"]);
  // the clear px between a 3 and a 5 outlines the one to its right
  assert.deepEqual(rowsOf(tidy.seloutOutline(grid("3.5"), false, rampOf)), [".2.4.", "23454", ".2.4."]);
  // below before above
  assert.deepEqual(rowsOf(tidy.seloutOutline(grid("3", ".", "5"), false, rampOf))[2], ".4.");

  assert.deepEqual(rowsOf(tidy.seloutInline(grid("333", "333", "333"), rampOf)), ["222", "232", "222"]);
  assert.deepEqual(rowsOf(tidy.seloutInline(grid("3333", "33.3", "3333", "3333"), rampOf)), ["2222", "22.2", "2322", "2222"]);
  const tiled = grid("333", "333", "333");
  tiled.wrap = { x: true, y: false };
  assert.deepEqual(rowsOf(tidy.seloutInline(tiled, rampOf)), ["222", "333", "222"]);
});

test("tidy unit: smallGaps marks closed-in clear pieces of GAP_KEEP px or fewer, joined 4-way only", () => {
  const r = grid("11111111", "1.11..11", "11.1..11", "1111111.", "11111111");
  const gaps = tidy.smallGaps(r);
  const marked = Array.from({ length: r.h }, (_, y) => [...gaps.subarray(y * r.w, (y + 1) * r.w)].join(""));
  // two single px that touch only at a corner are two gaps; the piece of four is too big; the one on the border is open
  assert.deepEqual(marked, ["00000000", "01000000", "00100000", "00000000", "00000000"]);
  assert.equal(tidy.GAP_KEEP, 3);
  assert.deepEqual([...tidy.smallGaps(grid("111", "1.1", "1.1", "1.1", "111"))].join(""), "000010010010000");
});

test("tidy unit: close adds the outline beside a fill px on the edge: the rule's line, or a step darker; small gaps stay", () => {
  // keys: 3 is fill, 1 the line; the clear px beside the 1 stays, those beside a 3 get the line
  const r = grid(".....", ".133.", ".....");
  assert.equal(tidy.close(r, [0, 0, 5, 3], KEYS, rampOf), 5);
  assert.deepEqual(rowsOf(r), ["..11.", ".1331", "..11."]);
  // only in its region
  const part = grid(".....", ".133.", ".....");
  assert.equal(tidy.close(part, [0, 0, 3, 1], KEYS, rampOf), 1);
  assert.deepEqual(rowsOf(part), ["..1..", ".133.", "....."]);
  // selout: a px with none of its ramp beside it can't be told wrong, so nothing is added round a 3 beside a 5
  assert.equal(tidy.close(grid(".....", ".35..", "....."), [0, 0, 5, 3], SELOUT, rampOf), 0);
  // two 3s side by side are fill on the edge: each clear px beside them takes a step darker
  const s = grid(".....", ".33..", ".....");
  assert.equal(tidy.close(s, [0, 0, 5, 3], SELOUT, rampOf), 6);
  assert.deepEqual(rowsOf(s), [".22..", "2332.", ".22.."]);
  // between two fills it takes the first wrong px beside it: the one to its right
  const between = grid("33.55");
  assert.equal(tidy.close(between, [0, 0, 5, 1], SELOUT, rampOf), 1);
  assert.deepEqual(rowsOf(between), ["33455"]);
  // a gap the drawing closes in stays clear; the drawing's outside is closed
  const g = grid("333", "3.3", "333");
  assert.equal(tidy.close(g, [0, 0, 3, 3], KEYS, rampOf), 0);
  assert.deepEqual(rowsOf(g), ["333", "3.3", "333"]);
});

test("tidy unit: despeck merges a near fleck off the edge, lets a lone one go, and follows a piece across a tiled edge", () => {
  const light = (v: number) => [0, 0.1, 0.2, 0.3, 0.9, 0.95][v] ?? 0.5;
  // a 3 in a patch of 2s is near in lightness and merges; a 4 is not and stays
  const r = grid("22222", "23242", "22222");
  assert.equal(tidy.despeck(r, 1, [0, 0, 5, 3], light), 1);
  assert.deepEqual(rowsOf(r), ["22222", "22242", "22222"]);
  // a piece bigger than n, or not wholly in the region, stays
  const two = grid("22222", "23322", "22222");
  assert.equal(tidy.despeck(two, 1, [0, 0, 5, 3], light), 0);
  assert.equal(tidy.despeck(two, 2, [0, 0, 2, 3], light), 0);
  assert.equal(tidy.despeck(two, 2, [0, 0, 5, 3], light), 2);
  // on the silhouette's edge it stays; with nothing drawn round it, it goes
  const edge = grid("2322", "2222");
  assert.equal(tidy.despeck(edge, 1, [0, 0, 4, 2], light), 0);
  const lone = grid("...", ".3.", "...");
  assert.equal(tidy.despeck(lone, 1, [0, 0, 3, 3], light), 1);
  assert.deepEqual(rowsOf(lone), ["...", "...", "..."]);
  // fewer than SPECK_RING of the px round it in one key: stays; exactly that share: merges
  const mixed = grid("212", "132", "222");
  assert.equal(tidy.despeck(mixed, 1, [0, 0, 3, 3], light), 0);
  const most = grid("212", "232", "222");
  assert.equal(tidy.despeck(most, 1, [0, 0, 3, 3], light), 1);
  assert.equal(most.get(1, 1), 2);
  // tiled along x: the 3s at both ends of a row are one piece of two, and the ring is read across the edge
  const tiled = grid("2222", "3223", "2222");
  tiled.wrap = { x: true, y: false };
  const before = tiled.clone();
  assert.equal(tidy.despeck(tiled, 1, [0, 0, 4, 3], light), 0);
  assert.ok(tiled.equals(before));
});

test("tidy unit: unblend and restrict take the nearest key; of two as near, unblend the lower key and restrict the first allowed", () => {
  // lightness on the first axis, in values a float holds exactly: 2 is between 1 and 3, as far from both
  const lab = (v: number): [number, number, number] => [[0, 0.25, 0.5, 0.75, 0.625, 0.5625][v] ?? 0, 0, 0];
  const tie = grid("11333", "11233", "11333");
  assert.equal(tidy.unblend(tie, 1, [0, 0, 5, 3], lab), 1);
  assert.equal(tie.get(2, 1), 1);
  // 5 (0.5625) between 2 (0.5) and 3 (0.75) is nearer 2
  const near = grid("22333", "22533", "22333");
  assert.equal(tidy.unblend(near, 1, [0, 0, 5, 3], lab), 1);
  assert.equal(near.get(2, 1), 2);
  // lighter than every key round it: stays; round one key only: stays
  assert.equal(tidy.unblend(grid("11222", "11322", "11222"), 1, [0, 0, 5, 3], lab), 0);
  assert.equal(tidy.unblend(grid("333", "353", "333"), 1, [0, 0, 3, 3], lab), 0);

  // restrict: 2 is as far from 1 as from 3; the first of the allowed keys wins, in the order given
  const a = grid("222");
  assert.equal(tidy.restrict(a, () => true, [3, 1], lab), 3);
  assert.deepEqual(rowsOf(a), ["333"]);
  const b = grid("2.2");
  assert.equal(tidy.restrict(b, (i) => i === 0, [1, 3], lab), 1);
  assert.deepEqual(rowsOf(b), ["1.2"]);
  // an allowed key stays, a nearer allowed key is taken
  const c = grid("153");
  assert.equal(tidy.restrict(c, () => true, [1, 3], lab), 1);
  assert.deepEqual(rowsOf(c), ["133"]);
});

test("tidy unit: bridge joins drawn gaps of n px or fewer on rows and columns of the region, off the canvas or not", () => {
  const r = grid("1221", "2..2", "2222", "1221");
  // row 0 and row 3 have a gap of 2; columns 0 and 3 have a gap of 2 drawn; n = 1 joins none
  assert.equal(tidy.bridge(r.clone(), 1, 1, [0, 0, 4, 4]), 0);
  const joined = r.clone();
  assert.equal(tidy.bridge(joined, 1, 2, [0, 0, 4, 4]), 8);
  assert.deepEqual(rowsOf(joined), ["1111", "1..1", "1221", "1111"]);
  // a gap with a clear px in it is not a line's gap
  assert.equal(tidy.bridge(grid("12.21"), 1, 3, [0, 0, 5, 1]), 0);
  // a region that starts off the canvas reads the px on it
  const off = grid("121");
  assert.equal(tidy.bridge(off, 1, 1, [-2, -1, 7, 3]), 1);
  assert.deepEqual(rowsOf(off), ["111"]);
  // only rows and columns of the region
  const part = grid("121", "121");
  assert.equal(tidy.bridge(part, 1, 1, [0, 1, 3, 1]), 1);
  assert.deepEqual(rowsOf(part), ["121", "111"]);
});

test("tidy unit: uniform takes the most used key of a row or column, the lower key of two as often; mirror flips the first half over", () => {
  const rows = grid("2232", "3.32", "23..");
  assert.equal(tidy.uniform(rows, [0, 0, 4, 3], "rows"), 3);
  // row 0: 2 three times; row 1: 3 twice; row 2: one 2 and one 3, the lower key
  assert.deepEqual(rowsOf(rows), ["2222", "3.33", "22.."]);
  const cols = grid("23", "33", "2.");
  assert.equal(tidy.uniform(cols, [0, 0, 2, 3], "cols"), 1);
  assert.deepEqual(rowsOf(cols), ["23", "23", "2."]);
  const part = grid("23", "32");
  assert.equal(tidy.uniform(part, [0, 1, 5, 1], "rows"), 1);
  assert.deepEqual(rowsOf(part), ["23", "22"]);

  // x: the left half over the right, the middle column of an odd width kept; clear px are copied too
  const mx = grid("12345", ".2345");
  assert.equal(tidy.mirror(mx, [0, 0, 5, 2], "x"), 4);
  assert.deepEqual(rowsOf(mx), ["12321", ".232."]);
  const my = grid("12", "34", "56");
  assert.equal(tidy.mirror(my, [0, 0, 2, 3], "y"), 2);
  assert.deepEqual(rowsOf(my), ["12", "34", "12"]);
  // a region past the canvas: what would land off it is left out
  const past = grid("123");
  assert.equal(tidy.mirror(past, [1, 0, 4, 1], "x"), 0);
  assert.deepEqual(rowsOf(past), ["123"]);
  // the op's writes go through set: a watched px sees them
  const seen: number[] = [];
  const watched = grid("12");
  watched.watch = { x: 1, y: 0, seen: (v) => seen.push(v) };
  tidy.mirror(watched, [0, 0, 2, 1], "x");
  assert.deepEqual(seen, [1]);
});

test("tidy unit: knobAt names a spur, a bump and a step; knobs lists them row by row; trimKnob takes one off", () => {
  // key 1 is the line: a 1 on the line is a spur, a 3 on it a bump
  const r = grid(".1..3...", "11111111", "33333333", "33333333");
  const isLine = tidy.lineTest(r, KEYS, rampOf);
  assert.deepEqual(tidy.knobAt(r, 1, 0, isLine), { x: 1, y: 0, kind: "spur", n: [1, 1] });
  assert.deepEqual(tidy.knobAt(r, 4, 0, isLine), { x: 4, y: 0, kind: "bump", n: [4, 1] });
  // not a knob: clear, or with two drawn neighbours
  assert.equal(tidy.knobAt(r, 0, 0, isLine), undefined);
  assert.equal(tidy.knobAt(r, 0, 1, isLine), undefined);
  assert.deepEqual(tidy.knobs(r, isLine).map((k) => [k.x, k.y, k.kind]), [
    [1, 0, "spur"],
    [4, 0, "bump"],
  ]);
  // a step: the px it hangs from has the line on one side across only
  const slant = grid("3...", "13..", "313.");
  const slantLine = tidy.lineTest(slant, KEYS, rampOf);
  assert.deepEqual(tidy.knobAt(slant, 0, 0, slantLine), { x: 0, y: 0, kind: "step", n: [0, 1] });

  // a spur goes; a bump goes and what it sat on, the line already, stays
  const lineFor = (v: number) => v + 6;
  assert.equal(tidy.trimKnob(r, tidy.knobAt(r, 1, 0, isLine)!, isLine, lineFor), 1);
  assert.equal(tidy.trimKnob(r, tidy.knobAt(r, 4, 0, isLine)!, isLine, lineFor), 1);
  assert.deepEqual(rowsOf(r)[0], "........");
  assert.deepEqual(rowsOf(r)[1], "11111111");
  // a bump on a px that is not the line: that px becomes the line of its key
  const fill = grid(".3.", "131", "333");
  const fillLine = (x: number, y: number) => fill.get(x, y) === 1;
  const bump = tidy.knobAt(fill, 1, 0, fillLine)!;
  assert.deepEqual([bump.kind, bump.n], ["bump", [1, 1]]);
  assert.equal(tidy.trimKnob(fill, bump, fillLine, lineFor), 2);
  assert.deepEqual(rowsOf(fill), ["...", "191", "333"]);
});

test("tidy unit: regionOf is [x, y, w, h] in whole numbers, the canvas when not given", () => {
  const r = new Raster(7, 5);
  assert.deepEqual(tidy.regionOf(undefined, r), [0, 0, 7, 5]);
  assert.deepEqual(tidy.regionOf([1, 2, 3, 4], r), [1, 2, 3, 4]);
  assert.deepEqual(tidy.regionOf([-1, 0, 30, 4], r), [-1, 0, 30, 4]);
  for (const bad of [[1, 2, 3], [1, 2, 3, 4.5], "all", null, { x: 0 }, [1, 2, 3, "4"]]) assert.equal(tidy.regionOf(bad, r), undefined);
  assert.deepEqual(tidy.CLEANUP_OPS, ["close", "despeck", "unblend", "restrict", "bridge", "uniform", "mirror", "trim"]);
});
