// A shard can start turned a set way, take an outline of its own (a crystal's point), key its edge px as a rim, and lie
// down on its long side at rest; none of them moves another particle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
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

const shard = (o: string, ms = "[100, 100]") => `fx("b", { w: 16, h: 16, pivot: [0, 15], ms: ${ms} }, burst({ n: 1, from: [8, 7], life: 2000, keys: "k", draw: "shard", size: [1, 1], ${o} }))\n`;
const count = (frame: string[], keys: string) => frame.join("").split("").filter((ch) => keys.includes(ch)).length;
const column = (frame: string[], x: number) => frame.map((row) => row[x]).join("");
const BAR = `corners: [[-3, -0.5], [3, -0.5], [3, 0.5], [-3, 0.5]]`;

test("shard deg: it starts turned that way; an outline is drawn as written, px up to 0.4 past its edges", async () => {
  // a bar 6 long and 1 wide: one row of 7 px laid along it, or one column of them stood up
  await built(shard(`${BAR}, deg: 0`), (f) => {
    assert.equal(f[0][7], ".....kkkkkkk....");
    assert.equal(count(f[0], "k"), 7);
  });
  await built(shard(`${BAR}, deg: 90`), (f) => {
    assert.equal(column(f[0], 8), "....kkkkkkk.....");
    assert.equal(count(f[0], "k"), 7);
  });
  // a point to the right: wide at its back, one px at its point
  await built(shard(`corners: [[-3, -2], [3, 0], [-3, 2]], deg: 0`), (f) => {
    assert.equal(column(f[0], 5).replace(/\./g, "").length, 5);
    assert.equal(column(f[0], 11), ".......k........");
  });
});

test("shard rim: its upper and left edge px take the first key, its lower and right ones the second", async () => {
  await built(shard(`corners: [[-2, -2], [2, -2], [2, 2], [-2, 2]], deg: 0, rim: "rd"`), (f) =>
    assert.deepEqual(f[0].slice(4, 11), ["................", "......rrrrr.....", "......rkkkd.....", "......rkkkd.....", "......rkkkd.....", "......rdddd.....", "................"]),
  );
  // over lit, as lit is over its key
  await built(shard(`corners: [[-2, -2], [2, -2], [2, 2], [-2, 2]], deg: 0, lit: "g", rim: "rd"`), (f) => {
    assert.equal(f[0][6], "......rgggd.....");
    assert.equal(f[0][8], "......rkkkd.....");
  });
});

test("shard deg and outline take the picks they always took: no particle goes elsewhere", async () => {
  // under a px each is one px where it is, landing on a floor of its own: each shard's own picks follow the one before's in one
  // stream, so a deg or an outline that took more or fewer of them would move where the shards after it lie
  const many = (o: string) => `fx("b", { w: 40, h: 40, pivot: [0, 39], ms: [60, 60, 60, 400, 100] }, burst({ seed: 7, n: 8, from: [20, 20], life: 900, keys: "k", draw: "shard", size: [0.5, 0.5], speed: [20, 90], gravity: 300, floor: [22, 36], spin: [-200, 200], ${o} }))\n`;
  const plain = await built(many(""), (f) => f);
  assert.deepEqual(await built(many(`deg: [10, 80], ${BAR}`), (f) => f), plain);
  assert.deepEqual(await built(many(`corners: 7, stretch: 2`), (f) => f), plain);
});

test("shard lie: at rest it tips onto its long side, its bottom where it was, and melts down there", async () => {
  // a bar stood on its end, dropped 3 px onto row 10: it comes to rest at once, its end on row 13
  const drop = (o: string, ms = "[100, 400, 100]") => `fx("b", { w: 16, h: 16, pivot: [0, 15], ms: ${ms} }, burst({ n: 1, from: [8, 7], life: 2000, keys: "k", draw: "shard", size: [1, 1], ${BAR}, deg: 90, gravity: 600, floor: 10, bounce: 0, ${o} }))\n`;
  await built(drop(""), (f) => assert.equal(column(f[2], 8), ".......kkkkkkk.."));
  await built(drop("lie: true"), (f) => assert.deepEqual(f[2].slice(11, 15), ["................", ".....kkkkkkk....", ".....kkkkkkk....", "................"]));
  // melted under a px, it is one px on the row it lies on, not at its middle
  const melted = (o: string) => drop(`fade: 0.5, size: [1, 0.4], ${o}`, "[1900, 100]");
  await built(melted("lie: true"), (f) => {
    assert.equal(count(f[1], "k"), 1);
    assert.equal(f[1][13][8], "k");
  });
  await built(melted(""), (f) => assert.equal(f[1][10][8], "k"));
  // longer across than along, it lies along the floor all the same: of the two ways level, the one it is lower on
  const across = `fx("b", { w: 16, h: 16, pivot: [0, 15], ms: [100, 400, 100] }, burst({ n: 1, from: [8, 7], life: 2000, keys: "k", draw: "shard", size: [1, 1], corners: [[-0.5, -3], [0.5, -3], [0.5, 3], [-0.5, 3]], deg: 0, gravity: 600, floor: 10, bounce: 0, lie: true }))\n`;
  await built(across, (f) => assert.deepEqual(f[2].slice(11, 15), ["................", ".....kkkkkkk....", ".....kkkkkkk....", "................"]));
  // one of picked corners lies on an edge too, not balanced on a corner
  const picked = `fx("b", { w: 40, h: 40, pivot: [0, 39], ms: [100, 400, 100] }, burst({ seed: 1, n: 1, from: [20, 14], life: 2000, keys: "k", draw: "shard", size: [6, 6], corners: 4, stretch: 2, gravity: 600, floor: 20, bounce: 0, lie: true }))\n`;
  await built(picked, (f) => {
    const drawn = f[2].filter((row) => row.includes("k"));
    assert.ok(drawn[drawn.length - 1].replace(/\./g, "").length >= 6, f[2].join("/"));
  });
  // as it lands and tips over it keeps its light on its upper side, as in the air, not on its higher half
  const landing = `fx("b", { w: 40, h: 40, pivot: [0, 39], ms: [100, 10, 290, 100] }, burst({ n: 1, from: [20, 17], life: 2000, keys: "k", draw: "shard", size: [2, 2], ${BAR}, deg: 60, gravity: 600, floor: 20, bounce: 0, lie: true, lit: "g" }))\n`;
  await built(landing, (f) => {
    const drawn = f[2].filter((row) => row.includes("g") || row.includes("k"));
    assert.ok(drawn.slice(Math.ceil(drawn.length / 2)).some((row) => row.includes("g")), f[2].join("/"));
  });
  // one of picked corners tips to a side within a quarter turn: further, it stood up on its end and went over onto its far side, so
  // it never stands taller than as it landed or as it lies. Its light faces the same way just before and just after it comes to
  // rest (at 58 ms), and lying, it is on top
  const mean = (frame: string[], keys: string, axis: "x" | "y") => {
    let [sum, n] = [0, 0];
    frame.forEach((row, y) => [...row].forEach((ch, x) => { if (keys.includes(ch)) [sum, n] = [sum + (axis === "x" ? x : y), n + 1]; }));
    return n ? sum / n : NaN;
  };
  for (let seed = 1; seed <= 12; seed++) {
    const art = `fx("b", { w: 40, h: 40, pivot: [0, 39], ms: [${new Array(40).fill(5).join(", ")}] }, burst({ seed: ${seed}, n: 1, from: [15, 19], life: 2000, keys: "k", lit: "g", draw: "shard", size: [5, 5], corners: 4, stretch: 2, gravity: 600, floor: 20, bounce: 0, lie: true }))\n`;
    await built(art, (f) => {
      const light = (frame: string[]) => [mean(frame, "g", "x") - mean(frame, "gk", "x"), mean(frame, "g", "y") - mean(frame, "gk", "y")];
      const [before, after] = [light(f[11]), light(f[12])];
      assert.ok(before[0] * after[0] + before[1] * after[1] > 0, `seed ${seed}: ${f[11].join("/")} -> ${f[12].join("/")}`);
      const lying = f[f.length - 1];
      assert.ok(mean(lying, "g", "y") < mean(lying, "k", "y"), `seed ${seed}: ${lying.join("/")}`);
      const tall = (frame: string[]) => frame.filter((row) => /[gk]/.test(row)).length;
      const most = Math.max(...f.slice(12).map(tall));
      assert.ok(most <= Math.max(tall(f[12]), tall(lying)) + 1, `seed ${seed}: ${most} rows tall as it tipped`);
    });
  }
  // stood exactly upright, where two sides are alike, its light does not jump to its other half as it comes to rest
  for (const deg of [90, -90]) {
    const art = `fx("b", { w: 30, h: 20, pivot: [0, 19], ms: [90, 20, 20, 470] }, burst({ n: 1, from: [10, 6], life: 2000, keys: "k", lit: "g", draw: "shard", size: [2, 2], corners: [[-3, -1], [3, -1], [3, 1], [-3, 1]], deg: ${deg}, gravity: 600, floor: 9, bounce: 0, lie: true }))\n`;
    await built(art, (f) => {
      const side = (frame: string[]) => Math.sign(mean(frame, "g", "x") - mean(frame, "gk", "x"));
      assert.equal(side(f[2]), side(f[1]), `deg ${deg}: ${f[1].join("/")} -> ${f[2].join("/")}`);
    });
  }
  // and lit on its upper side, as the one laid along it is, not on its left or right half
  for (const [o, deg] of [[`corners: [[-0.5, -3], [0.5, -3], [0.5, 3], [-0.5, 3]]`, 0], [`corners: [[-0.5, -3], [0.5, -3], [0.5, 3], [-0.5, 3]]`, -20], [BAR, 90]]) {
    const lit = `fx("b", { w: 16, h: 16, pivot: [0, 15], ms: [100, 400, 100] }, burst({ n: 1, from: [8, 7], life: 2000, keys: "k", draw: "shard", size: [1, 1], ${o}, deg: ${deg}, gravity: 600, floor: 10, bounce: 0, lie: true, lit: "g" }))\n`;
    await built(lit, (f) => assert.deepEqual(f[2].slice(12, 14), [".....ggggggg....", ".....kkkkkkk...."], `deg ${deg}: ${f[2].join("/")}`));
  }
});

test("shard lie: what it leaves starts where it lies; lying still, it shows no face-on flash", async () => {
  // lying along rows 12 and 13, its middle on 12.5: its dot on row 13; left on its end, on its middle's row 10
  const left = (o: string) => `fx("b", { w: 16, h: 16, pivot: [0, 15], ms: [601, 100] }, burst({ n: 1, from: [8, 7], life: 600, keys: "k", draw: "shard", size: [1, 1], ${BAR}, deg: 90, gravity: 600, floor: 10, bounce: 0, then: { n: 1, life: 300, keys: "r", draw: "dot" }, ${o} }))\n`;
  await built(left("lie: true"), (f) => assert.equal(f[1][13][8], "r"));
  await built(left(""), (f) => assert.equal(f[1][10][8], "r"));
  // held still, not lying, turned 180 or more: its middle row is in its key, as its sine there is 1e-16, not 0, and decides nothing
  for (const deg of [180, 360, -180]) {
    const still = `fx("b", { w: 16, h: 16, pivot: [0, 15], ms: [100, 100] }, burst({ n: 1, from: [8, 10], life: 2000, keys: "k", draw: "shard", size: [3, 3], corners: [[-1, -0.5], [1, -0.5], [1, 0.5], [-1, 0.5]], deg: ${deg}, lit: "g" }))\n`;
    await built(still, (f) => assert.equal(f[0][10], ".....kkkkkkk....", `deg ${deg}: ${f[0].join("/")}`));
  }
  // tumbling as it lands, each comes to rest at its own turn, its middle on row 10: lying, only its upper side is lit, so its middle
  // row is in its key even if it came to rest face on, when all of it would be lit; turned 180 or more, the same
  for (const deg of [0, 180, 360, -180]) {
    for (let seed = 1; seed <= 12; seed++) {
      const art = `fx("b", { w: 16, h: 16, pivot: [0, 15], ms: [600, 100] }, burst({ seed: ${seed}, n: 1, from: [8, 7], life: 2000, keys: "k", draw: "shard", size: [3, 3], corners: [[-1, -0.5], [1, -0.5], [1, 0.5], [-1, 0.5]], tumble: 2, deg: ${deg}, gravity: 600, floor: 10, bounce: 0, lie: true, lit: "g" }))\n`;
      await built(art, (f) => assert.equal(f[1][10], ".....kkkkkkk....", `deg ${deg}, seed ${seed}: ${f[1].join("/")}`));
    }
  }
});

test("floor-line: a floor worked out to any number is judged to a tenth of a row, as it is told", async () => {
  const check = async (body: string) => {
    const { project } = await load({ "art.dgpx.js": HEAD + body });
    try {
      return checkArt(new Renderer(project)).look.filter((l) => l.rule === "floor-line");
    } finally {
      project.dispose();
    }
  };
  // feet on row 8; up to 4 px off is near enough
  const scene = (floor: number) =>
    `anim("man", { w: 12, h: 12, pivot: [0, 0], fps: 10, loop: false }, frame(rect(4, 2, 2, 7, "k")), frame(rect(5, 2, 2, 7, "k")))
fx("bits", { w: 12, h: 12, pivot: [0, 0], ms: [40, 40] }, burst({ n: 2, from: [6, 2], life: 60, floor: ${floor}, keys: "g", draw: "dot" }))
anim("t", { tracks: ["man", "bits"] })\n`;
  assert.deepEqual(await check(scene(12.04)), []);
  assert.match((await check(scene(12.06)))[0].message, /particles land on row 12\.1 \('bits'\)/);
  // floors alike to a tenth are told once; spans from one row are told apart
  const two = (a: string, b: string) =>
    `anim("man", { w: 12, h: 12, pivot: [0, 0], fps: 10, loop: false }, frame(rect(4, 2, 2, 7, "k")), frame(rect(5, 2, 2, 7, "k")))
fx("bits", { w: 12, h: 12, pivot: [0, 0], ms: [40, 40] }, burst({ n: 2, from: [6, 2], life: 60, floor: ${a}, keys: "g", draw: "dot" }), burst({ n: 2, from: [6, 2], life: 60, floor: ${b}, keys: "g", draw: "dot" }))
anim("t", { tracks: ["man", "bits"] })\n`;
  assert.match((await check(two("20.04", "20.02")))[0].message, /particles land on row 20 \('bits'\): over/);
  assert.match((await check(two("[2, 3]", "[2, 10]")))[0].message, /particles land on rows 2 to 3 \('bits'\): over/);
  // a span whose ends round alike is that one row
  assert.match((await check(two("20", "[20.01, 20.04]")))[0].message, /particles land on row 20 \('bits'\): over/);
});

test("shard deg, outline and rim: what they tell when written wrong", async () => {
  const b = (o: string) => `fx("b", { w: 9, h: 9, pivot: [0, 0], ms: [50, 50] }, burst({ n: 1, from: [1, 1], life: 90, keys: "gk", ${o} }))\n`;
  await fails(b(`deg: 90`), /deg is a shard's; draw is "dot"/);
  await fails(b(`rim: "rd"`), /rim is a shard's; draw is "dot"/);
  await fails(b(`lie: true`), /lie is a shard's; draw is "dot"/);
  await fails(b(`draw: "shard", lie: 1, floor: 8`), /lie is 1; it is true or false/);
  await fails(b(`draw: "shard", lie: true`), /lie is how a shard lies on its floor, and there is no floor/);
  await fails(b(`draw: "shard", rim: "r"`), /rim is "r"; it is two palette keys/);
  await fails(b(`draw: "shard", rim: "rx"`), /'x' in "rx" is not a palette key/);
  await fails(b(`draw: "shard", deg: [90, 0]`), /deg is an array; it is a number, or \[low, high\]/);
  await fails(b(`draw: "shard", corners: [[0, 0], [1, 0]]`), /it is 3 to 8 corners round its middle, \[low, high\], or 3 to 8 \[along, across\] points going round it/);
  // a notch, and a star: its corners all turn one way, but it goes round twice
  await fails(b(`draw: "shard", corners: [[-2, -2], [2, -2], [0, 0], [2, 2], [-2, 2]]`), /its points don't go round a convex shape once/);
  const star = [0, 2, 4, 1, 3].map((i) => [Math.cos((i * 2 * Math.PI) / 5), Math.sin((i * 2 * Math.PI) / 5)]);
  await fails(b(`draw: "shard", corners: ${JSON.stringify(star)}`), /its points don't go round a convex shape once/);
});
