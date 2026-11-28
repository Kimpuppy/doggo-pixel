// A track with pin: "nearHand" puts its pivot on that point of the last figure before it that shows, x and y px off it when given; where
// no figure shows it isn't drawn; a sheet that keeps tracks apart gets its path.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { ascii } from "../src/render/ascii.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { asDrawn, load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44" })
`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const rows = (r: Renderer, name: string) => asDrawn(r.build(name)).map((f) => ascii(f, r.keys).split(/\r?\n/));
const where = (frame: string[], key: string) => frame.flatMap((row, y) => [...row].map((ch, x) => (ch === key ? `${x},${y}` : ""))).filter(Boolean);

// a figure 9x9, its hand at (2, 6) and then (6, 3), drawn there; a glow 3x3 of two frames (one alone holds still and makes the
// anim no longer), g at its pivot in its middle
const MAN = `anim("man", { w: 9, h: 9, pivot: [0, 0], loop: false, figure: true, points: { nearHand: [[2, 6], [6, 3]] } }, frame({ ms: 100 }, px(2, 6, "k")), frame({ ms: 100 }, px(6, 3, "k")))\n`;
const GLOW = `fx("glow", { w: 3, h: 3, pivot: [1, 1], ms: [100, 100] }, (c) => { c.px(1, 1, "g"); if (c.frame) c.px(0, 0, "k") })\n`;

test("pin: the track's pivot is on the figure's point on each frame, of any size, x and y px off it when given", async () => {
  await built(MAN + GLOW + `anim("s", { w: 9, h: 9, loop: false, tracks: ["man", { asset: "glow", pin: "nearHand" }] })\n`, (r) => {
    const [first, second] = rows(r, "s");
    assert.deepEqual(where(first, "g"), ["2,6"]);
    assert.deepEqual(where(second, "g"), ["6,3"]);
  });
  await built(MAN + GLOW + `anim("s", { w: 9, h: 9, loop: false, tracks: ["man", { asset: "glow", pin: { point: "nearHand", x: 1, y: -1 } }] })\n`, (r) => assert.deepEqual(where(rows(r, "s")[0], "g"), ["3,5"]));
  // the figure placed: the point goes where it goes
  await built(MAN + GLOW + `anim("s", { w: 12, h: 9, pivot: [0, 0], loop: false, tracks: [{ asset: "man", x: 3, y: 0 }, { asset: "glow", pin: "nearHand" }] })\n`, (r) => assert.deepEqual(where(rows(r, "s")[1], "g"), ["9,3"]));
});

test("pin: with no figure showing that point before it, it isn't drawn", async () => {
  const art = MAN + GLOW + `anim("s", { w: 9, h: 9, loop: false, tracks: [{ asset: "man", until: 100 }, { asset: "glow", pin: "nearHand" }, { asset: "glow", pin: "farHand" }] })\n`;
  await built(art, (r) => {
    const frames = rows(r, "s");
    assert.deepEqual(where(frames[0], "g"), ["2,6"]);
    assert.deepEqual(where(frames[frames.length - 1], "g"), []);
  });
});

test("pin: what it tells when written wrong", async () => {
  const errors = (tracks: string) => built(MAN + GLOW + `anim("s", { w: 9, h: 9, loop: false, tracks: [${tracks}] })\n`, (r) => checkArt(r).errors.map((e) => e.message));
  for (const bad of [`3`, `""`, `{ x: 1 }`, `{ point: "nearHand", z: 1 }`, `{ point: "nearHand", x: "1" }`]) {
    assert.match((await errors(`"man", { asset: "glow", pin: ${bad} }`))[0], /pin is .*; it is a figure's point, "nearHand", or \{ point, x, y \}, x and y px off it/);
  }
  assert.match((await errors(`"man", { asset: "glow", pin: "nearHand", x: 1, y: 1 }`))[0], /track 'glow': pin places it, and x and y too/);
});

test("pin: a sheet that keeps tracks apart gives the pinned track a path along the point", async () => {
  const art = MAN + GLOW + `anim("s", { w: 9, h: 9, pivot: [0, 0], loop: false, tracks: ["man", { asset: "glow", pin: "nearHand" }] })\nsheet("cues", ["s"], { tracksOnly: true })\n`;
  await built(art, (r) => {
    const s = packSheet(r.project.sheets.get("cues")!, r, 32).json.animations.find((a) => a.name === "s")!;
    const glow = s.cues!.find((c) => c.asset === "glow")!;
    assert.deepEqual([glow.x, glow.y], [2, 6]);
    assert.deepEqual(glow.path, [[0, 2, 6], [100, 6, 3]]);
  });
});
