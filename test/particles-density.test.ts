// A density lies flat, is lit along its top and dark along its underside, drops lone faint px and sums with the others of its
// join; a shard is a turning polygon that bounces, lies still and melts; a floor can be a span, one row each.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { asDrawn, load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f", d: "#202020" })
`;

async function built<T>(art: string, read: (frames: string[][]) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    return read(asDrawn(r.build("b")).map((f) => ascii(f, r.keys).split(/\r?\n/)));
  } finally {
    project.dispose();
  }
}

async function fails(art: string, message: RegExp) {
  await assert.rejects(built(art, () => 0), (e: unknown) => e instanceof DgpxError && message.test(e.message));
}

const count = (frame: string[], keys: string) => frame.join("").split("").filter((ch) => keys.includes(ch)).length;
const column = (frame: string[], x: number) => frame.map((row) => row[x]).join("");

test("density: flat lies low and wide; lit takes its top, under its underside; a lone faint px is left out", async () => {
  const still = (o: string, ms = "[100, 100]") => `fx("b", { w: 11, h: 11, pivot: [5, 10], ms: ${ms} }, burst({ n: 1, from: [5, 5], life: 600, keys: "gk", draw: "density", ${o} }))\n`;
  // flat 0.5: as wide as round, half as high
  await built(still(`size: [3, 3], marks: [0.3, 0.7]`), (f) => {
    const round = f[1];
    assert.equal(round[5], "...gkkkg...");
    assert.ok(round[3].includes("g"));
    // its thin ends on the middle row are lone px there, and left out
    return built(still(`size: [3, 3], marks: [0.3, 0.7], flat: 0.5`), (g) => assert.deepEqual(g[1].slice(3, 8), ["...........", "....ggg....", "....kkk....", "....ggg....", "..........."]));
  });
  // radius 4, its middle column: 0, .44, .75, .94, 1, .94, .75, .44, 0 from 1 px above its top; past .6 where 2 rows up is .45 thinner
  // it is lit, and in its thickest key where 2 rows down is, under
  await built(still(`size: [4, 4], marks: [0.3, 0.6], lit: "r", under: "d"`), (f) => assert.equal(column(f[1], 5), "..grrkddg.."));
  // coming on, 20 ms in: only its middle is past the first mark, alone, and left out
  await built(still(`size: [3, 3], marks: [0.3, 0.7]`, "[20, 80]"), (f) => assert.equal(count(f[1], "gk"), 0));
});

test("density join: densities of one name sum into one picture; keyed otherwise, it is told", async () => {
  // two still particles 4 px apart, radius 3: halfway each gives .56, past the first mark alone, past the second together
  const two = (o: string, keys = "gk") =>
    `fx("b", { w: 11, h: 11, pivot: [5, 10], ms: [100, 100] }, burst({ n: 1, from: [3, 5], life: 600, keys: "gk", draw: "density", size: [3, 3], marks: [0.4, 0.9], ${o} }), burst({ n: 1, from: [7, 5], life: 600, keys: "${keys}", draw: "density", size: [3, 3], marks: [0.4, 0.9], ${o} }))\n`;
  await built(two(""), (f) => assert.equal(f[1][5][5], "g"));
  await built(two(`join: "dust"`), (f) => assert.equal(f[1][5][5], "k"));
  await fails(two(`join: "dust"`, "gr"), /join 'dust' is keyed otherwise by an earlier density in it/);
});

test("shard: a polygon round its middle, lit on its upper side; it turns, bounces, lies still and melts", async () => {
  const shard = (o: string, ms = "[100, 100]") => `fx("b", { w: 16, h: 16, pivot: [0, 15], ms: ${ms} }, burst({ n: 1, from: [8, 7], life: 2000, keys: "k", draw: "shard", ${o} }))\n`;
  // still: px all round its middle, within its size; lit above the line along it, the key below
  await built(shard(`size: [3, 3], corners: 4, lit: "r"`), (f) => {
    const frame = f[0];
    assert.ok(count(frame, "kr") >= 9, frame.join("/"));
    frame.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") assert.ok(Math.hypot(x - 8, y - 7) <= 3.6, `${x},${y}`); }));
    assert.ok(count(frame, "r") > 0 && count(frame, "k") > 0);
  });
  // turning: the same place, another drawing each frame
  await built(shard(`size: [3, 3], corners: 3, spin: 300`, "[100, 100, 100]"), (f) => assert.notDeepEqual(f[0], f[1]));
  // dropped onto row 13: it bounces, then lies there still, turning no more
  await built(shard(`size: [2, 2], corners: 4, spin: 600, gravity: 600, floor: 13, bounce: 0.3`, "[100, 600, 100, 100]"), (f) => {
    assert.deepEqual(f[2], f[3]);
    assert.ok(f[3].slice(10, 16).some((row) => row.includes("k")) && f[3].slice(0, 9).every((row) => !row.includes("k")));
  });
  // melting after its fade: smaller, then a px
  await built(shard(`size: [3, 0], corners: 5, fade: 0.5`, "[1300, 500, 180, 20]"), (f) => {
    assert.ok(count(f[1], "k") < count(f[0], "k"));
    assert.ok(count(f[2], "k") <= 1);
  });
});

test("floor: [low, high] gives each particle a row of its own within it", async () => {
  const art = `fx("b", { w: 30, h: 16, pivot: [0, 15], ms: [900, 100] }, burst({ n: 12, from: [15, 0], spread: [12, 0], life: 2000, keys: "k", gravity: 900, floor: [9, 13], bounce: 0 }))\n`;
  await built(art, (f) => {
    const rows = f[1].map((row, y) => (row.includes("k") ? y : -1)).filter((y) => y >= 0);
    assert.ok(rows.length > 1 && rows.every((y) => y >= 9 && y <= 13), `${rows}`);
  });
});

test("a particle that flies off the canvas is gone, not told as clipped; an op drawn off it still is", async () => {
  const { checkArt } = await import("../src/check/check.ts");
  const clipped = async (art: string) => {
    const { project } = await load({ "art.dgpx.js": HEAD + art });
    try {
      return checkArt(new Renderer(project), ["b"]).warnings.filter((w) => w.rule === "clipped").length;
    } finally {
      project.dispose();
    }
  };
  assert.equal(await clipped(`fx("b", { w: 8, h: 8, pivot: [0, 0], ms: [100, 100] }, burst({ n: 4, from: [4, 4], angle: 0, speed: 200, life: 300, keys: "k", draw: "shard", size: [2, 2] }))\n`), 0);
  assert.equal(await clipped(`fx("b", { w: 8, h: 8, pivot: [0, 0], ms: [100, 100] }, (c) => c.rect(6, 6, 4, 4, "k"))\n`), 1);
});

test("density and shard options: what they tell when written wrong", async () => {
  const b = (o: string) => `fx("b", { w: 9, h: 9, pivot: [0, 0], ms: [50, 50] }, burst({ n: 1, from: [1, 1], life: 90, keys: "gk", ${o} }))\n`;
  await fails(b(`lit: "r"`), /lit is a density's or a shard's; draw is "dot"/);
  await fails(b(`flat: 0.5`), /flat is a density's; draw is "dot"/);
  await fails(b(`join: "a"`), /join is a density's; draw is "dot"/);
  await fails(b(`spin: 90`), /spin is a shard's; draw is "dot"/);
  await fails(b(`draw: "density", flat: 0`), /flat is 0; it is its rows as a share of its width, above 0/);
  await fails(b(`draw: "density", join: ""`), /join is ""; it is a name the densities summed together share/);
  await fails(b(`draw: "density", lit: "gk"`), /lit is "gk"; it is one palette key/);
  await fails(b(`draw: "shard", corners: 9`), /corners is 9; it is 3 to 8, or \[low, high\] within them/);
  await fails(b(`draw: "shard", corners: 2`), /corners is 2; it is a number of 3 or more, or \[low, high\]/);
  await fails(b(`draw: "shard", stretch: 0.5`), /stretch is 0\.5; it is a number of 1 or more, or \[low, high\]/);
  await fails(b(`draw: "shard", to: [4, 4]`), /to doesn't move a shard/);
  await fails(b(`draw: "shard", floor: [9, 3]`), /floor is an array; it is a number, or \[low, high\]/);
});
