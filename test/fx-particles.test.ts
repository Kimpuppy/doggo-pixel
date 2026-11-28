// burst() and emit(): particles written as numbers, the same on every build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { asDrawn, load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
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

async function fails(art: string, message: RegExp) {
  await assert.rejects(built(art, "b", () => 0), (e: unknown) => e instanceof DgpxError && message.test(e.message));
}

const rows = (b: ReturnType<Renderer["build"]>, r: Renderer) => asDrawn(b).map((f) => ascii(f, r.keys).replace(/\r?\n/g, "/"));
/** Where the k pixel is in a frame. */
const where = (text: string) => {
  const lines = text.split("/");
  const y = lines.findIndex((l) => /[^.]/.test(l));
  return y < 0 ? undefined : [lines[y].search(/[^.]/), y];
};

test("burst: one particle moves at its speed along its angle and is gone when its life ends", async () => {
  const art = (o: string) => `fx("b", { w: 12, h: 12, pivot: [0, 0], ms: [100, 100, 100] }, burst({ n: 1, from: [1, 5], life: 150, keys: "k", ${o} }))\n`;
  await built(art(`angle: 0, speed: 20`), "b", (b, r) => assert.deepEqual(rows(b, r).map(where), [[1, 5], [3, 5], undefined]));
  // 90 is down
  await built(art(`angle: 90, speed: 20`), "b", (b, r) => assert.deepEqual(rows(b, r).map(where).slice(0, 2), [[1, 5], [1, 7]]));
  // at: not there before it
  await built(art(`angle: 0, speed: 20, at: 100`), "b", (b, r) => assert.deepEqual(rows(b, r).map(where), [undefined, [1, 5], [3, 5]]));
});

test("burst: gravity pulls down, drag slows it, a floor stops it and a bounce sends it back up", async () => {
  const at = async (o: string, ms: number) =>
    built(`fx("b", { w: 80, h: 80, pivot: [0, 0], ms: [${ms}, 100] }, frame(), frame(burst({ n: 1, from: [10, 10], life: 900, keys: "k", ${o} })))\n`, "b", (b, r) => where(rows(b, r)[1])!);
  assert.deepEqual(await at(`gravity: 100`, 400), [10, 18]); // 100/2 * 0.4^2 = 8 px
  const free = (await at(`angle: 0, speed: 100`, 500))[0];
  const dragged = (await at(`angle: 0, speed: 100, drag: 3`, 500))[0];
  assert.equal(free, 60);
  assert.ok(dragged < free - 15 && dragged > 10, String(dragged));
  assert.equal((await at(`gravity: 400, floor: 15`, 800))[1], 15);
  const back = (await at(`gravity: 400, floor: 15, bounce: 0.5`, 230))[1];
  assert.ok(back < 15, String(back));
});

test("the same on every build, whatever the frame times; another seed differs; a changed value doesn't reshuffle the others", async () => {
  const art = (o: string) => `fx("b", { w: 40, h: 40, pivot: [20, 20], ms: [50, 50, 50] }, burst({ n: 12, from: [20, 20], speed: [30, 90], life: [200, 300], keys: "krg", ${o} }))\n`;
  const a = await built(art(""), "b", rows);
  assert.deepEqual(await built(art(""), "b", rows), a);
  assert.notDeepEqual(await built(art("seed: 5"), "b", rows), a);
  // the frames at the same time come out alike, cut differently
  const even = await built(`fx("b", { w: 40, h: 40, pivot: [20, 20], seed: 7, ms: [50, 50] }, burst({ n: 12, from: [20, 20], speed: [30, 90], life: 300, keys: "k", seed: 9 }))\n`, "b", rows);
  const uneven = await built(`fx("b", { w: 40, h: 40, pivot: [20, 20], seed: 7, ms: [20, 30, 50] }, burst({ n: 12, from: [20, 20], speed: [30, 90], life: 300, keys: "k", seed: 9 }))\n`, "b", rows);
  assert.equal(even[1], uneven[2]);
  // the angles picked stay when only gravity changes: at 0 ms nothing has moved either way
  const still = await built(art("gravity: 500"), "b", rows);
  assert.equal(still[0], a[0]);
});

test("keys go by life, the fade thins each particle by itself, and every shape draws", async () => {
  const art = (o: string, ms = "[60, 60, 60, 60]") => `fx("b", { w: 21, h: 21, pivot: [10, 10], ms: ${ms} }, burst({ n: 1, from: [10, 10], life: 240, ${o} }))\n`;
  await built(art(`keys: "krg"`), "b", (b, r) => assert.deepEqual(rows(b, r).map((t) => t.replace(/[./]/g, "")), ["k", "k", "r", "g"]));
  // a puff thins by itself: another born later stays whole
  const two = `fx("b", { w: 41, h: 21, pivot: [0, 0], ms: [100, 100] }, burst({ n: 1, from: [10, 10], life: 150, draw: "puff", size: [3, 3], keys: "k", fade: 0.1 }), burst({ n: 1, from: [30, 10], at: 100, life: 150, draw: "puff", size: [3, 3], keys: "r", fade: 0.1 }))\n`;
  await built(two, "b", (b, r) => {
    const [early, late] = [rows(b, r)[0].replace(/[^k]/g, "").length, rows(b, r)[1].replace(/[^k]/g, "").length];
    assert.ok(late < early && late > 0, `${early} ${late}`);
    assert.ok(rows(b, r)[1].replace(/[^r]/g, "").length === early, "the later one is whole");
  });
  for (const draw of ["dot", "streak", "cross", "puff", "chunk"]) {
    await built(`fx("b", { w: 41, h: 41, pivot: [20, 20], ms: [60, 60] }, burst({ n: 4, from: [20, 20], speed: [100, 200], life: 300, keys: "k", draw: "${draw}" }))\n`, "b", (b, r) => assert.match(rows(b, r)[1], /k/, draw));
  }
  // the particles born together fan out over the angle: no quarter is left empty, whatever the seed
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    await built(`fx("b", { w: 41, h: 41, pivot: [20, 20], ms: [100, 100] }, burst({ seed: ${seed}, n: 8, from: [20, 20], angle: [0, 360], speed: 100, life: 300, keys: "k" }))\n`, "b", (b, r) => {
      const lines = rows(b, r)[1].split("/");
      const quarter = (test: (x: number, y: number) => boolean) => lines.flatMap((l, y) => [...l].flatMap((ch, x) => (ch === "k" && test(x - 20, y - 20) ? [1] : []))).length;
      for (const n of [quarter((x, y) => x >= 0 && y >= 0), quarter((x, y) => x <= 0 && y >= 0), quarter((x, y) => x <= 0 && y <= 0), quarter((x, y) => x >= 0 && y <= 0)]) assert.ok(n > 0, `seed ${seed}`);
    });
  }
  // how each goes: a streak gets shorter and stays whole, a dot goes all at once and stays gone
  await built(`fx("b", { w: 41, h: 3, pivot: [0, 0], ms: [60, 60, 60, 60] }, burst({ n: 1, from: [0, 1], angle: 0, speed: 100, life: 240, keys: "k", draw: "streak", fade: 0.25 }))\n`, "b", (b, r) => {
    const runs = rows(b, r).map((t) => t.split("/")[1].match(/k+/g)!);
    assert.deepEqual(runs.map((m) => m.length), [1, 1, 1, 1]);
    assert.ok(runs[3][0].length < runs[1][0].length, runs.join());
  });
  await built(`fx("b", { w: 41, h: 41, pivot: [0, 0], ms: [20, 20, 20, 20, 20, 20, 20, 20, 20, 20] }, burst({ n: 40, from: [20, 20], speed: [50, 150], life: 200, keys: "k", fade: 0.1 }))\n`, "b", (b, r) => {
    const n = rows(b, r).map((t) => t.replace(/[^k]/g, "").length);
    assert.ok(n[9] < n[1] && n[9] > 0, n.join());
  });
  // a puff's underside: a row below it in its own key; it is a puff's
  await built(`fx("b", { w: 9, h: 7, pivot: [0, 0], ms: [100, 100] }, burst({ n: 1, from: [4, 3], speed: 0, life: 200, draw: "puff", size: [1, 1], under: "r", keys: "k" }))\n`, "b", (b, r) => {
    assert.equal(rows(b, r)[0], "........./........./....k..../..kkkkk../..rrkrr../....r..../.........");
  });
  await fails(`fx("b", { w: 9, h: 9, pivot: [0, 0], ms: [50, 50] }, burst({ n: 1, from: [1, 1], life: 90, keys: "k", under: "r" }))\n`, /under is a puff's/);
  // a streak has no tail behind where it began
  await built(`fx("b", { w: 21, h: 3, pivot: [0, 0], ms: [100, 100] }, burst({ n: 1, from: [5, 1], angle: 0, speed: 100, life: 300, keys: "k", draw: "streak" }))\n`, "b", (b, r) => assert.equal(rows(b, r)[0].replace(/[^k]/g, "").length, 1));
  // a streak is as long as it moves in 30 ms
  await built(`fx("b", { w: 21, h: 3, pivot: [0, 0], ms: [100, 100] }, burst({ n: 1, from: [0, 1], angle: 0, speed: 100, life: 300, keys: "k", draw: "streak" }))\n`, "b", (b, r) => {
    assert.equal(rows(b, r)[1].split("/")[1].replace(/\./g, "").length, 4);
  });
});

test("emit: a rate of [from, to] goes from one to the other along its span", async () => {
  const art = (rate: string) => `fx("b", { w: 40, h: 40, pivot: [0, 0], ms: [99, 1, 99, 1] }, emit({ seed: 2, rate: ${rate}, until: 200, from: [20, 20], ring: 15, life: 100, keys: "k" }))\n`;
  const count = (text: string) => [...text].filter((ch) => ch === "k").length;
  // the frame at 99 ms shows those born in its first half; the frame at 199 those of its second
  await built(art("[20, 180]"), "b", (b, r) => {
    const text = rows(b, r);
    assert.ok(count(text[3]) > 2 * count(text[1]), `more late than early: ${count(text[1])}, ${count(text[3])}`);
  });
  await built(art("[180, 20]"), "b", (b, r) => {
    const text = rows(b, r);
    assert.ok(count(text[1]) > 2 * count(text[3]), `more early than late: ${count(text[1])}, ${count(text[3])}`);
  });
});

test("emit: particles at a rate, for its span; a one-shot's stop, a loop's come round without a seam", async () => {
  const shot = `fx("b", { w: 41, h: 41, pivot: [20, 20], ms: [100, 100, 100, 100] }, emit({ rate: 40, until: 200, from: [20, 40], angle: -90, speed: 100, life: 100, keys: "k" }))\n`;
  await built(shot, "b", (b, r) => {
    const n = rows(b, r).map((t) => t.replace(/[^k]/g, "").length);
    assert.ok(n[1] > 0 && n[2] > 0);
    assert.equal(n[3], 0);
  });
  // a loop: what is alive at its end carries on at its start; the one-shot has nothing yet at 0
  const art = (loop: boolean) => `fx("l", { w: 41, h: 41, pivot: [20, 20], loop: ${loop}, ms: [100, 100, 100, 100] }, emit({ rate: 20, from: [20, 40], angle: -90, speed: 50, life: 300, keys: "k", seed: 3 }))\n`;
  const [looped, plain] = [await built(art(true), "l", rows), await built(art(false), "l", rows)];
  assert.doesNotMatch(plain[0], /k/);
  assert.match(looped[0], /k/);
  // the loop's last frame holds all the one-shot's at that time, and it adds none it shouldn't: births are the same
  const dots = (t: string) => t.replace(/[^k]/g, "").length;
  assert.ok(dots(looped[3]) >= dots(plain[3]));
});

test("an art file's own function burst still stands, and c.burst is the op", async () => {
  const mine = `function burst(n) { return n + 1 }\nsprite("b", { w: 3, h: 1 }, px(burst(1), 0, "k"))\n`;
  await built(mine, "b", (b, r) => assert.equal(rows(b, r)[0], "..k"));
  const both = `function burst(n) { return n + 1 }\nfx("b", { w: 3, h: 1, pivot: [0, 0], ms: [50, 50] }, (c) => c.burst({ n: 1, from: [burst(1), 0], life: 90, keys: "k" }))\n`;
  await built(both, "b", (b, r) => assert.equal(rows(b, r)[0], "..k"));
});

test("to: it is there by the end of its life, faster and faster; speed and gravity bend the way there", async () => {
  const art = (o: string) => `fx("b", { w: 12, h: 20, pivot: [0, 0], ms: [25, 25, 25, 24, 1] }, burst({ n: 1, from: [1, 5], to: [9, 5], life: 100, keys: "k", ${o} }))\n`;
  await built(art(""), "b", (b, r) => assert.deepEqual(rows(b, r).map(where), [[1, 5], [2, 5], [4, 5], [6, 5], [9, 5]]));
  await built(art("gravity: 2000"), "b", (b, r) => {
    const at = rows(b, r).map(where) as number[][];
    assert.ok(at[2][1] > 5, "it falls on the way");
    assert.deepEqual(at[4], [9, 5]);
  });
  await built(art("angle: -90, speed: 200"), "b", (b, r) => {
    const at = rows(b, r).map(where) as number[][];
    assert.ok(at[1][1] < 5, "it goes up first");
    assert.deepEqual(at[4], [9, 5]);
  });
  // curl: off the straight line on the way, and there at the end
  await built(art("curl: 0.5"), "b", (b, r) => {
    const at = rows(b, r).map(where) as number[][];
    assert.notEqual(at[2][1], 5, "it comes in on a curve");
    assert.deepEqual(at[4], [9, 5]);
  });
  // arrive: each starts its own life before that, so they end together
  const arrive = `fx("b", { w: 41, h: 41, pivot: [0, 0], ms: [40, 80, 79, 1] }, burst({ n: 12, seed: 1, from: [20, 20], ring: 15, to: [20, 20], life: [60, 150], arrive: 200, keys: "k" }))\n`;
  await built(arrive, "b", (b, r) => {
    const text = rows(b, r);
    const count = (t: string) => [...t].filter((ch) => ch === "k").length;
    assert.equal(count(text[1]), 0, "none yet at 40 ms: the longest starts at 50");
    assert.ok(count(text[2]) > 0 && count(text[2]) < 12, "those with longer lives have started by 120 ms");
    assert.equal(count(text[3]), 1, "all at to");
    assert.deepEqual(where(text[3]), [20, 20]);
  });
});

test("ring: born that far from from, along its angle; with to it closes in from all round", async () => {
  const one = (o: string) => `fx("b", { w: 12, h: 12, pivot: [0, 0], ms: [50] }, burst({ n: 1, from: [5, 5], life: 90, keys: "k", ring: 3, ${o} }))\n`;
  await built(one("angle: 0"), "b", (b, r) => assert.deepEqual(where(rows(b, r)[0]), [8, 5]));
  await built(one("angle: 90"), "b", (b, r) => assert.deepEqual(where(rows(b, r)[0]), [5, 8]));
  const art = `fx("b", { w: 21, h: 21, pivot: [0, 0], ms: [50, 49, 1] }, burst({ n: 8, seed: 2, from: [10, 10], ring: [8, 8], to: [10, 10], life: 100, keys: "k" }))\n`;
  await built(art, "b", (b, r) => {
    const cells = (text: string) => text.split("/").flatMap((l, y) => [...l].flatMap((ch, x) => (ch === "k" ? [[x, y]] : [])));
    const [first, , last] = rows(b, r).map(cells);
    assert.equal(first.length, 8);
    for (const [x, y] of first) assert.ok(Math.abs(Math.hypot(x - 10, y - 10) - 8) <= 1, `${x},${y} is on the ring`);
    // a share of them on each side: they fan out, in no clump
    assert.equal(first.filter(([x]) => x < 10).length, 4);
    assert.deepEqual(last, [[10, 10]]);
  });
});

test("then: what one leaves when it ends, from where it ended, under the particles", async () => {
  const art = `fx("b", { w: 20, h: 20, pivot: [0, 0], ms: [50, 50, 50, 50] }, burst({ n: 1, from: [1, 5], angle: 0, speed: 40, life: 100, keys: "k", then: { angle: 90, speed: 40, life: 100, keys: "g" } }))\n`;
  await built(art, "b", (b, r) => {
    const text = rows(b, r);
    assert.deepEqual(text.map(where), [[1, 5], [3, 5], [5, 5], [5, 7]]);
    assert.ok(text[1].includes("k") && !text[1].includes("g"));
    assert.ok(text[2].includes("g") && !text[2].includes("k"));
  });
  // a share of them, and n from each, fanned out; the particles' own paths stay as they were
  const count = (text: string, key: string) => [...text].filter((ch) => ch === key).length;
  const many = (then: string) => `fx("b", { w: 64, h: 64, pivot: [0, 0], ms: [50, 50, 100] }, burst({ n: 40, seed: 3, from: [32, 32], speed: 100, life: 100, keys: "k"${then} }))\n`;
  const plain = await built(many(""), "b", rows);
  const all = await built(many(", then: { life: 100, keys: \"g\" }"), "b", rows);
  const half = await built(many(", then: { share: 0.5, life: 100, keys: \"g\" }"), "b", rows);
  assert.equal(all[1], plain[1]);
  assert.ok(count(all[2], "g") >= 30, all[2]);
  assert.ok(count(half[2], "g") > 5 && count(half[2], "g") < count(all[2], "g") - 5, half[2]);
  const three = `fx("b", { w: 41, h: 41, pivot: [0, 0], ms: [100, 50, 50] }, burst({ n: 1, from: [20, 20], life: 100, keys: "k", then: { n: 3, speed: 200, life: 100, keys: "g" } }))\n`;
  await built(three, "b", (b, r) => assert.equal(count(rows(b, r)[2], "g"), 3));
  // share is exact, and evenly among them; carry keeps the particle's motion going
  const ringed = `fx("b", { w: 64, h: 64, pivot: [0, 0], ms: [100, 50] }, burst({ n: 16, seed: 3, from: [32, 32], ring: 20, life: 100, keys: "k", then: { share: 0.45, life: 100, keys: "g" } }))\n`;
  await built(ringed, "b", (b, r) => assert.equal(count(rows(b, r)[1], "g"), 7));
  const going = (carry: string) => `fx("b", { w: 20, h: 9, pivot: [0, 0], ms: [100, 50, 50] }, burst({ n: 1, from: [1, 4], angle: 0, speed: 40, life: 100, keys: "k", then: { ${carry} life: 200, keys: "g" } }))\n`;
  await built(going(""), "b", (b, r) => assert.deepEqual(rows(b, r).map(where).slice(1), [[5, 4], [5, 4]]));
  await built(going("carry: 1,"), "b", (b, r) => assert.deepEqual(rows(b, r).map(where).slice(1), [[5, 4], [7, 4]]));
  // two born apart on one px: the second is still over what the first left, and then what they left shows
  const under = `fx("b", { w: 9, h: 9, pivot: [0, 0], ms: [150, 60, 50] }, emit({ seed: 1, rate: 20, at: 0, until: 100, from: [4, 4], life: 100, keys: "k", then: { life: 300, keys: "g" } }))\n`;
  await built(under, "b", (b, r) => {
    const text = rows(b, r);
    assert.ok(text[1].includes("k") && !text[1].includes("g"), text[1]);
    assert.ok(text[2].includes("g") && !text[2].includes("k"), text[2]);
  });
  // in a loop, what is alive past the end shows at the start
  const loop = `fx("b", { w: 20, h: 9, pivot: [0, 0], loop: true, ms: [50, 50, 50, 50] }, burst({ n: 1, from: [5, 4], angle: 0, speed: 20, life: 150, keys: "k", then: { life: 100, keys: "g" } }))\n`;
  await built(loop, "b", (b, r) => assert.ok(rows(b, r)[0].includes("g")));
});

test("what burst and emit tell when written wrong", async () => {
  const b = (o: string) => `fx("b", { w: 9, h: 9, pivot: [0, 0], ms: [50, 50] }, burst({ ${o} }))\n`;
  const ok = `n: 1, from: [1, 1], life: 90, keys: "k"`;
  await fails(b(`from: [1, 1], life: 90, keys: "k"`), /n is nothing/);
  await fails(b(`n: 1.5, from: [1, 1], life: 90, keys: "k"`), /n is 1\.5/);
  await fails(b(`n: 9999, from: [1, 1], life: 90, keys: "k"`), /from 1 to 512/);
  await fails(b(`n: 1, life: 90, keys: "k"`), /from is nothing/);
  await fails(b(`n: 1, from: [1, 1], keys: "k"`), /life is nothing/);
  await fails(b(`n: 1, from: [1, 1], life: 90`), /keys is nothing/);
  await fails(b(`${ok}, draw: "smoke"`), /draw is "smoke"/);
  await fails(b(`${ok}, size: [1, 2]`), /size is a puff's/);
  await fails(b(`${ok}, speed: [9, 2]`), /speed is an array/);
  await fails(b(`${ok}, speed: -1`), /speed is -1/);
  await fails(b(`${ok}, fade: 1`), /fade is 1/);
  await fails(b(`${ok}, bounce: 2`), /bounce is 2/);
  await fails(b(`${ok}, drag: -1`), /drag is -1/);
  await fails(b(`${ok}, seed: 1.5`), /seed is 1\.5/);
  await fails(b(`${ok}, rate: 3`), /has no option 'rate'/);
  await fails(b(`${ok}, to: [1]`), /to is an array; it is \[x, y\]/);
  await fails(b(`${ok}, ring: -1`), /ring is -1/);
  await fails(b(`${ok}, curl: 90`), /curl turns it round to, and there is no to/);
  await fails(b(`${ok}, arrive: 90`), /arrive is when they reach to, and there is no to/);
  await fails(b(`${ok}, to: [1, 1], arrive: 90, at: 9`), /arrive and at both say when/);
  await fails(b(`${ok}, to: [1, 1], arrive: -1`), /arrive is -1/);
  await fails(b(`${ok}, then: { life: 9, keys: "k", carry: -1 }`), /then\.carry is -1/);
  await fails(b(`${ok}, then: 3`), /then is 3/);
  await fails(b(`${ok}, then: { keys: "k" }`), /then\.life is nothing/);
  await fails(b(`${ok}, then: { life: 9 }`), /then\.keys is nothing/);
  await fails(b(`${ok}, then: { life: 9, keys: "k", speed: -1 }`), /then\.speed is -1/);
  await fails(b(`${ok}, then: { life: 9, keys: "k", from: [0, 0] }`), /then has no option 'from'/);
  await fails(b(`${ok}, then: { life: 9, keys: "k", then: {} }`), /then has no option 'then'/);
  await fails(b(`${ok}, then: { life: 9, keys: "k", share: 2 }`), /then\.share is 2/);
  await fails(b(`${ok}, then: { life: 9, keys: "k", n: 1.5 }`), /then\.n is 1\.5/);
  await fails(b(`n: 100, from: [1, 1], life: 90, keys: "k", then: { life: 9, keys: "k", n: 6 }`), /then makes 600 particles; at most 512/);
  const e = (o: string) => `fx("b", { w: 9, h: 9, pivot: [0, 0], ms: [50, 50] }, emit({ from: [1, 1], life: 90, keys: "k", ${o} }))\n`;
  await fails(e(`rate: 0`), /rate is 0/);
  await fails(e(`rate: [0, 0]`), /rate is an array/);
  await fails(e(`rate: [5]`), /rate is an array/);
  await fails(e(`rate: 9, until: 0`), /until is 0/);
  await fails(e(`rate: 99999`), /at most 512/);
  await fails(e(`rate: 9, n: 3`), /has no option 'n'/);
});

test("density: particles summed into one picture, cut by marks; coming on at birth, thinning from the edge in over the fade", async () => {
  // still particles of radius 3: at the middle 1 each, 1 - (d / 3)^2 off it
  // frames at 0 (born), 40 (coming on), 200 (full), 400 and 460 ms (over its fade, from 300 ms)
  const one = (o: string) => `fx("b", { w: 11, h: 11, pivot: [5, 10], ms: [40, 160, 200, 60, 100] },burst({ from: [5, 5], life: 600, keys: "gk", draw: "density", size: [3, 3], marks: [0.3, 0.7], fade: 0.5, ${o} }))\n`;
  await built(one(`n: 1`), "b", (b, r) => {
    const [birth, rising, full, fading, late] = rows(b, r);
    // nothing at its birth; while it comes on, thin
    assert.equal(birth, "/".repeat(10).replace(/\//g, ".".repeat(11) + "/") + ".".repeat(11));
    assert.notEqual(rising, birth);
    assert.ok(!rising.includes("k"));
    // full: the middle and the px round it thick, 2 px off thin (1 - 4/9), 3 px off nothing
    const line = full.split("/")[5];
    assert.equal(line, "...gkkkg...");
    // over its fade it thins from the edge in: fewer px each frame, and the thick ones go before the thin
    const count = (t: string, k: string) => [...t].filter((ch) => ch === k).length;
    assert.ok(count(fading, "g") + count(fading, "k") < count(full, "g") + count(full, "k"));
    assert.ok(count(late, "k") === 0 && count(late, "g") > 0);
  });
  // two in one place add up: thick out to 2 px off
  await built(one(`n: 2`), "b", (b, r) => assert.equal(rows(b, r)[2].split("/")[5], "...kkkkk..."));
  // the default marks share out what one particle alone reaches; rough's noise only changes where the density is thin
  await built(`fx("b", { w: 11, h: 11, pivot: [5, 10], ms: [100, 100] }, burst({ n: 1, from: [5, 5], life: 600, keys: "gk", draw: "density", size: [3, 3] }))\n`, "b", (b, r) => assert.equal(rows(b, r)[1].split("/")[5], "...gkkkg..."));
});

test("from: a function of the ms a particle is born at gives where it starts", async () => {
  // still dots, each born where the function says at its birth: along the row, in the order they are born
  const art = `fx("b", { w: 40, h: 5, pivot: [0, 0], ms: [1000, 100] }, emit({ rate: 20, until: 1000, from: (t) => [t / 30, 2], life: 5000, keys: "k" }))\n`;
  await built(art, "b", (b, r) => {
    const last = rows(b, r)[1].split("/");
    assert.equal(last.filter((l) => l.includes("k")).length, 1);
    const xs = [...last[2]].map((ch, x) => (ch === "k" ? x : -1)).filter((x) => x >= 0);
    assert.ok(xs.length >= 15 && xs[0] <= 2 && xs[xs.length - 1] >= 30, `${xs}`);
  });
  // in a function item too
  await built(`fx("b", { w: 40, h: 5, pivot: [0, 0], ms: [1000, 100] }, (c) => c.emit({ rate: 20, until: 1000, from: (t) => [t / 30, 3], life: 5000, keys: "k", seed: 1 }))\n`, "b", (b, r) => assert.ok(rows(b, r)[1].split("/")[3].includes("k")));
  await fails(`fx("b", { w: 9, h: 9, pivot: [0, 0], ms: [50, 50] }, emit({ rate: 20, from: (t) => t, life: 90, keys: "k" }))\n`, /a particle's from function gave \d+ at \d+ ms; it gives \[x, y\]/);
});

test("density and from: what they tell when written wrong", async () => {
  const b = (o: string) => `fx("b", { w: 9, h: 9, pivot: [0, 0], ms: [50, 50] }, burst({ n: 1, from: [1, 1], life: 90, keys: "gk", ${o} }))\n`;
  await fails(b(`marks: [0.2, 0.5]`), /marks is a density's; draw is "dot"/);
  await fails(b(`rough: 0.2`), /rough is a density's; draw is "dot"/);
  await fails(b(`under: "k"`), /under is a puff's or a density's; draw is "dot"/);
  await fails(b(`draw: "density", marks: [0.2]`), /marks is an array; it is 2 numbers above 0 going up, one for each key, weakest first/);
  await fails(b(`draw: "density", marks: [0.5, 0.2]`), /marks is an array; it is 2 numbers above 0 going up/);
  await fails(b(`draw: "density", rough: -1`), /rough is -1; it can't be negative/);
  await fails(b(`then: { life: 9, keys: "k", draw: "density" }`), /then\.draw is "density"; what a particle leaves is drawn one by one/);
  await fails(b(`from: 3`), /from is 3; it is \[x, y\], or a function of the ms a particle is born at that gives \[x, y\]/);
});
