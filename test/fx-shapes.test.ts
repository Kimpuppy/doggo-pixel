// The effect shapes: sweep, trail, glint, arc, bolt, aura, scan and crumble, and what they tell when written wrong.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { stepsTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { asDrawn, load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", r: "#c2261f" })
`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}

const rows = (art: string, name = "s") => built(art, (r) => asDrawn(r.build(name)).map((f) => ascii(f, r.keys).replace(/\r?\n/g, "/")));

async function fails(art: string, message: RegExp) {
  await assert.rejects(built(art, (r) => r.build("s")), (e: unknown) => e instanceof DgpxError && message.test(e.message));
}

// the px of a frame's rows, by what they hold
const cells = (row: string) => row.split("/").flatMap((line, y) => [...line].map((v, x) => ({ x, y, v }))).filter((c) => c.v !== ".");

test("aura: an edge round the picture and never over it, keys going out", async () => {
  const dot = `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))\n`;
  // a length that doesn't vary: the px beside it in the first key, further out in the second
  const [row] = await rows(dot + `fx("s", { w: 11, h: 11, pivot: [5, 5], ms: [40] }, aura("dot", 5, 5, { reach: [4, 4], keys: "gr" }))\n`);
  const found = cells(row);
  assert.ok(found.every((c) => c.x !== 5 || c.y !== 5), "not over the picture");
  assert.equal(found.find((c) => c.x === 6 && c.y === 5)?.v, "g");
  assert.equal(found.find((c) => c.x === 8 && c.y === 5)?.v, "r");
  assert.ok(found.every((c) => c.y < 5 || Math.hypot(c.x - 5, c.y - 5) <= 4), "the edge no further than its reach");
});

test("aura: tongues of different lengths, ending in a point, the same on every build; they change with the time, and speed 0 holds them", async () => {
  const body = `sprite("bar", { w: 40, h: 3, pivot: [0, 2] }, rect(0, 0, 40, 3, "k"))\n`;
  const art = (o: string) => body + `fx("s", { w: 40, h: 24, pivot: [0, 23], ms: [40, 40] }, aura("bar", 0, 23, { reach: [0, 16], keys: "r"${o} }))\n`;
  const [first, second] = await rows(art(""));
  assert.deepEqual(await rows(art("")), [first, second]);
  assert.notEqual(first, second);
  const held = await rows(art(", speed: 0"));
  assert.equal(held[0], held[1]);
  assert.notDeepEqual((await rows(art(", seed: 9")))[0], first);
  // how long it is over each column, and its width just under its longest
  const lines = first.split("/").slice(0, 21);
  const tall = Array.from({ length: 40 }, (_, x) => { const y = lines.findIndex((l) => l[x] === "r"); return y < 0 ? 0 : 21 - y; });
  assert.ok(new Set(tall).size >= 5, `lengths ${tall}`);
  const tip = lines.findIndex((l) => l.includes("r"));
  assert.ok(tip >= 0, "it has tongues");
  assert.ok(lines[tip].replace(/\./g, "").length <= 4, `a point, not a flat top: ${lines[tip]}`);
  const below = lines.slice(tip, tip + 6).map((l) => l.replace(/\./g, "").length);
  assert.ok(below[below.length - 1] > below[0], `wider toward its base: ${below}`);
});

test("aura: up shortens the tongues toward the bottom; lean moves them sideways; a pocket stays clear; no lone px", async () => {
  // a foot on the bottom row beside a tall post
  const foot = `sprite("foot", { w: 30, h: 20, pivot: [0, 19] }, rect(0, 19, 20, 1, "k"), rect(20, 0, 10, 20, "k"))\n`;
  const on = (o: string) => foot + `fx("s", { w: 50, h: 40, pivot: [10, 30], ms: [40] }, aura("foot", 10, 30, { reach: [0, 12], keys: "r"${o} }))\n`;
  const [up] = await rows(on(", up: 1"));
  assert.equal(up.split("/").map((l) => l.slice(0, 20)).join("").replace(/\./g, ""), "", "none over the foot");
  assert.ok(up.split("/").slice(0, 11).join("").includes("r"), "over the post, they still go");

  // leaning left, what is over the post goes further left than what stands straight
  const leftmost = (row: string) => Math.min(...cells(row).filter((c) => c.y < 16).map((c) => c.x));
  const post = `sprite("post", { w: 10, h: 10, pivot: [0, 9] }, rect(0, 0, 10, 10, "k"))\n`;
  const lean = (o: string) => post + `fx("s", { w: 60, h: 30, pivot: [30, 29], ms: [40] }, aura("post", 30, 29, { reach: [8, 12], keys: "r"${o} }))\n`;
  const [straight] = await rows(lean(""));
  const [leaning] = await rows(lean(", lean: -1"));
  assert.ok(leftmost(leaning) < leftmost(straight), `${leftmost(leaning)} against ${leftmost(straight)}`);

  // a pocket: clear between two legs under a body
  const legs = `sprite("legs", { w: 9, h: 9, pivot: [0, 8] }, rect(0, 0, 9, 3, "k"), rect(0, 3, 2, 6, "k"), rect(7, 3, 2, 6, "k"))\n`;
  const [pocket] = await rows(legs + `fx("s", { w: 19, h: 19, pivot: [5, 13], ms: [40] }, aura("legs", 5, 13, { reach: [2, 2], keys: "r" }))\n`);
  const lines = pocket.split("/");
  assert.equal(lines[10].slice(7, 12), ".....", "between the legs");
  assert.equal(lines[10][4], "r", "outside them");

  // a part may come apart and rise, but no px stands alone
  const [far] = await rows(foot + `fx("s", { w: 70, h: 60, pivot: [20, 45], ms: [40] }, aura("foot", 20, 45, { reach: [2, 24], lean: -1.4, keys: "gr" }))\n`);
  const drawn = new Set(cells(far).map((c) => `${c.x},${c.y}`));
  const lone = cells(far).filter((c) => ![-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => (dx || dy) && drawn.has(`${c.x + dx},${c.y + dy}`))));
  assert.deepEqual(lone, []);
});

test("aura: it reads the picture at its own time; a one-shot holds its last frame, a function item changes its reach", async () => {
  const body = `anim("run", { w: 7, h: 3, pivot: [0, 0], loop: false }, frame({ ms: 100 }, px(1, 1, "k")), frame({ ms: 60 }, px(5, 1, "k")))\n`;
  const frames = await rows(body + `fx("s", { w: 7, h: 3, pivot: [0, 0], ms: [50, 50, 100, 100] }, aura("run", 0, 0, { reach: [1, 1], keys: "r" }))\n`);
  const row = (f: string) => f.split("/")[1];
  assert.deepEqual(frames.map(row), ["r.r....", "r.r....", "....r.r", "....r.r"]);
  const grows = await rows(body + `fx("s", { w: 7, h: 3, pivot: [0, 0], ms: [50, 50] }, (c) => c.aura("run", 0, 0, { reach: c.frame ? [1, 1] : [0, 0.5], keys: "r" }))\n`);
  assert.equal(cells(grows[0]).length, 0);
  assert.ok(cells(grows[1]).length > 0);
});

test("aura: its shapes rise, at about its speed; in a loop its last frame leads into its first; power shortens it and moves nothing", async () => {
  const body = `sprite("bar", { w: 60, h: 3, pivot: [0, 2] }, rect(0, 0, 60, 3, "k"))\n`;
  const art = (ms: string, o = "") => body + `fx("s", { w: 60, h: 28, pivot: [0, 27], loop: true, ms: ${ms} }, aura("bar", 0, 27, { reach: [1, 20], keys: "r"${o} }))\n`;
  const frames = await rows(art("Array(12).fill(60)"));
  const changed = (a: string, b: string) => [...a].filter((v, i) => v !== b[i]).length;
  const steps = frames.map((f, i) => changed(f, frames[(i + 1) % frames.length]));
  const seam = steps[steps.length - 1];
  const inner = steps.slice(0, -1).sort((a, b) => a - b);
  assert.ok(seam <= inner[inner.length - 1], `the loop's step ${seam} against ${inner}`);
  // each frame moved up k px matches the next best at a k above 0, near what its speed says: 60 ms at 60 px a second, about 4
  const tops = (f: string) => { const lines = f.split("/"); return Array.from({ length: 60 }, (_, x) => { const y = lines.findIndex((l) => l[x] === "r"); return y < 0 ? 28 : y; }); };
  const match = (a: string, b: string, k: number) => {
    const [la, lb] = [a.split("/"), b.split("/")];
    let [both, either] = [0, 0];
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 60; x++) {
        const [p, q] = [la[y + k]?.[x] === "r", lb[y][x] === "r"];
        if (p && q) both++;
        if (p || q) either++;
      }
    }
    return both / either;
  };
  const best = frames.map((f, i) => { const m = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => match(f, frames[(i + 1) % frames.length], k)); return m.indexOf(Math.max(...m)); });
  const mean = best.reduce((a, b) => a + b, 0) / best.length;
  assert.ok(mean >= 2 && mean <= 6, `moved up by ${best}`);
  // power: the same picture at 1, nothing at 0, and the same tongues in between, only shorter
  const once = (o: string) => body + `fx("s", { w: 60, h: 28, pivot: [0, 27], ms: [40] }, aura("bar", 0, 27, { reach: [1, 20], keys: "r"${o} }))\n`;
  const [whole] = await rows(once(""));
  assert.deepEqual(await rows(once(", power: 1")), [whole]);
  assert.equal(cells((await rows(once(", power: 0")))[0]).length, 0);
  const [half] = await rows(once(", power: 0.5"));
  assert.ok(Math.min(...tops(half)) > Math.min(...tops(whole)), "shorter than at 1");
});

test("aura: what it tells when written wrong", async () => {
  const body = `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))\n`;
  const one = (o: string, name = '"dot"') => body + `fx("s", { w: 3, h: 3, pivot: [0, 0], ms: [40] }, aura(${name}, 1, 1, { ${o} }))\n`;
  await fails(one('reach: [1, 2], keys: "r"', '"dt"'), /'dt' is not defined/);
  await fails(one('reach: [1, 2], keys: "r"', "3"), /name \(argument 1\) is 3/);
  await fails(one('keys: "r"'), /reach is/);
  await fails(one('reach: [3, 2], keys: "r"'), /reach is an array; it is \[low, high\]/);
  await fails(one('reach: [0, 0], keys: "r"'), /reach is an array; it is \[low, high\]/);
  await fails(one('reach: [1, 2], keys: "z"'), /'z' in "z" is not a palette key/);
  await fails(one('reach: [1, 2], keys: "r", up: 2'), /up is 2/);
  await fails(one('reach: [1, 2], keys: "r", lean: "left"'), /lean is/);
  await fails(one('reach: [1, 2], keys: "r", power: 2'), /power is 2/);
  await fails(one('reach: [1, 2], keys: "r", speed: -1'), /speed is -1/);
  await fails(one('reach: [1, 2], keys: "r", seed: 0.5'), /seed is 0.5/);
  await fails(one('reach: [1, 2], keys: "r", wide: 1'), /has no option 'wide'/);
});

const POST = `sprite("post", { w: 3, h: 10, pivot: [1, 9] }, rect(0, 0, 3, 10, "k"))\n`;
const scanned = (o: string, ms = "Array(6).fill(40)") => rows(POST + `fx("s", { w: 7, h: 12, pivot: [3, 10], ms: ${ms} }, scan("post", 3, 10, { keys: "gr", rows: 6, ms: 200, ${o} }))\n`);

test("scan: a band on the picture's px only, from the bottom unless told, gone before it starts and after it ends", async () => {
  const frames = await scanned("");
  assert.deepEqual(cells(frames[0]), [], "not there yet");
  const rowsOf = (f: string) => [...new Set(cells(f).map((c) => c.y))];
  assert.ok(frames.every((f) => cells(f).every((c) => c.x >= 2 && c.x <= 4 && c.y >= 1 && c.y <= 10)), "on the picture only");
  // it climbs: each frame's top row above or at the last's; a dark px takes the dark key, and at its head the next one up
  const tops = frames.slice(1, 5).map((f) => Math.min(...rowsOf(f)));
  assert.deepEqual([...tops].sort((a, b) => b - a), tops);
  assert.ok(tops[3] < tops[0]);
  const head = cells(frames[2]).filter((c) => c.y === tops[1]);
  assert.ok(head.length > 0 && head.every((c) => c.v === "r"), "lighter at its head");
  assert.ok(cells(frames[2]).some((c) => c.v === "g"), "its own level behind that");
  // from the top it comes the other way
  const down = await scanned('from: "top"');
  assert.ok(Math.max(...rowsOf(down[1])) < Math.max(...rowsOf(down[3])));
  // at holds it back; it has left before the end
  assert.deepEqual(cells((await scanned("at: 100"))[2]), [], "not yet at 80 ms");
  const late = await scanned("", "Array(7).fill(40)");
  assert.deepEqual(cells(late[5]), [], "it took 200 ms, and this is 200");
});

test("scan: each px takes the key for how light it is; its tail thins; rim goes just outside it; it reads the picture at its own time", async () => {
  const two = `pal({ w: "#ffffff" })\nsprite("two", { w: 2, h: 12, pivot: [0, 11] }, rect(0, 0, 1, 12, "k"), rect(1, 0, 1, 12, "w"))\n`;
  const [, , , both] = await rows(two + `fx("s", { w: 2, h: 12, pivot: [0, 11], ms: [50, 50, 50, 50] }, scan("two", 0, 11, { keys: "gr", rows: 12, ms: 200 }))\n`);
  const shown = cells(both).filter((c) => c.y >= 6 && c.y <= 8);
  assert.ok(shown.filter((c) => c.x === 0).every((c) => c.v === "g"), `the dark side: ${both}`);
  assert.ok(shown.filter((c) => c.x === 1).every((c) => c.v === "r"), `the light side: ${both}`);

  const body = `sprite("wall", { w: 12, h: 24, pivot: [0, 23] }, rect(0, 0, 12, 24, "k"))\n`;
  const [, , row] = await rows(body + `fx("s", { w: 12, h: 24, pivot: [0, 23], ms: [60, 60, 60] }, scan("wall", 0, 23, { keys: "gr", rows: 12, ms: 180 }))\n`);
  const by = cells(row);
  const count = (y0: number, y1: number) => by.filter((c) => c.y >= y0 && c.y <= y1).length;
  const lit = by.map((c) => c.y);
  const head = Math.min(...lit);
  assert.equal(count(head, head), 12, "whole at its head");
  const last = Math.max(...lit);
  assert.ok(count(last, last) < 12, "thin at its tail");

  const dot = `sprite("dot", { w: 3, h: 3, pivot: [1, 1] }, rect(1, 1, 1, 1, "k"))\n`;
  const [, rimmed] = await rows(dot + `fx("s", { w: 5, h: 5, pivot: [2, 2], ms: [50, 50, 50] }, scan("dot", 2, 2, { keys: "g", rows: 4, ms: 150, rim: "r" }))\n`);
  assert.equal(rimmed.split("/")[0], ".....", "beside its head only");
  assert.ok(cells(rimmed).some((c) => c.v === "r"), "a rim");
  assert.ok(cells(rimmed).every((c) => c.v !== "r" || c.x !== 2 || c.y !== 2), "outside the picture");

  const run = `anim("run", { w: 7, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 100 }, px(1, 0, "k")), frame({ ms: 100 }, px(5, 0, "k")))\n`;
  const moved = await rows(run + `fx("s", { w: 7, h: 1, pivot: [0, 0], ms: [50, 50, 50, 50] }, scan("run", 0, 0, { keys: "g", rows: 4, ms: 200 }))\n`);
  assert.deepEqual(moved.slice(1, 3).map((f) => cells(f).map((c) => c.x)), [[1], [5]]);
});

test("scan: what it tells when written wrong", async () => {
  const body = `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))\n`;
  const one = (o: string, name = '"dot"') => body + `fx("s", { w: 3, h: 3, pivot: [0, 0], ms: [40] }, scan(${name}, 1, 1, { ${o} }))\n`;
  const OK = 'keys: "r", rows: 2, ms: 100';
  await fails(one(OK, '"dt"'), /'dt' is not defined/);
  await fails(one(OK, "3"), /name \(argument 1\) is 3/);
  await fails(one('rows: 2, ms: 100'), /keys/);
  await fails(one('keys: "z", rows: 2, ms: 100'), /'z' in "z" is not a palette key/);
  await fails(one('keys: "r", rows: 0, ms: 100'), /rows is 0/);
  await fails(one('keys: "r", rows: 2'), /ms/);
  await fails(one('keys: "r", rows: 2, ms: 0'), /ms is 0/);
  await fails(one(OK + ", at: -1"), /at is -1/);
  await fails(one(OK + ', from: "up"'), /from is "up"/);
  await fails(one(OK + ', rim: "rk"'), /rim is "rk"; it is one palette key/);
  await fails(one(OK + ", wide: 1"), /has no option 'wide'/);
});

test("sweep: thick at the head, thin at the tail; eat, thin and holes take from it; a bad one is told", async () => {
  const swing = (more = "") => `sprite("s", { w: 24, h: 24 }, sweep({ center: [12, 12], radii: 10, from: 180, to: 360, width: 5, keys: "rg", dark: 0${more} }))\n`;
  await built(swing(), (r) => {
    const f = r.build("s").frames[0];
    // from the left over the top to the right: nothing in the lower half
    assert.equal(f.data.subarray(24 * 14).filter((v) => v !== 0).length, 0);
    const across = (x: number) => Array.from({ length: 12 }, (_, y) => f.get(x, y)).filter((v) => v !== 0).length;
    assert.ok(across(18) > across(6), `${across(18)} on the head's side, ${across(6)} on the tail's`);
    // the outer edge in the first key
    assert.equal(f.get(12, 2), r.keys.indexOf("r") + 1);
  });
  const area = (art: string) => built(art, (r) => r.build("s").frames[0].data.filter((v) => v !== 0).length);
  const whole = await area(swing());
  assert.ok((await area(swing(", eat: 0.5"))) < whole);
  assert.ok((await area(swing(", thin: 0.5"))) < whole);
  assert.ok((await area(swing(", holes: 1"))) < whole);
  const one = (more: string) => `sprite("s", { w: 1, h: 1 }, sweep({ center: [0, 0], radii: 5, from: 0, to: 10, width: 2, keys: "r"${more} }))\n`;
  await fails(one(", to: 0"), /from and to are both 0/);
  await fails(one(", radii: 0"), /radii is 0/);
  await fails(one(', keys: "z"'), /'z' in "z" is not a palette key/);
  await fails(one(", eat: 1"), /eat is 1/);
  await fails(one(", tail: 1"), /has no option 'tail'/);
});

test("trail: 1 px at the tail, its width at the head, keys from the middle out; a slope stays one line", async () => {
  assert.deepEqual(await rows(`sprite("s", { w: 6, h: 1 }, trail([[0, 0], [5, 0]], { width: 1, keys: "r" }))\n`), ["rrrrrr"]);
  assert.deepEqual(await rows(`sprite("s", { w: 5, h: 5 }, trail([[0, 0], [4, 4]], { width: 1, keys: "r" }))\n`), ["r..../.r.../..r../...r./....r"]);
  const lines = (await rows(`sprite("s", { w: 9, h: 5 }, trail([[0, 2], [7, 2]], { width: 5, keys: "gr" }))\n`))[0].split("/");
  assert.deepEqual([lines[2][0], lines[2][7], lines[0][0], lines[0][7]], ["g", "g", ".", "r"]);
  // dark: further along the keys in the half toward the tail
  assert.deepEqual(await rows(`sprite("s", { w: 6, h: 1 }, trail([[0, 0], [5, 0]], { width: 1, keys: "gr", dark: 1 }))\n`), ["rrgggg"]);
  await fails(`sprite("s", { w: 1, h: 1 }, trail([[0, 0]], { width: 1, keys: "r" }))\n`, /2 or more, tail first/);
  await fails(`sprite("s", { w: 1, h: 1 }, trail([[0, 0], [1, 1]], { width: 0, keys: "r" }))\n`, /width is 0/);
});

test("glint: a cross with keys from the middle out", async () => {
  assert.deepEqual(await rows(`sprite("s", { w: 5, h: 5 }, glint(2, 2, 2, "kgr"))\n`), ["..r../..g../rgkgr/..g../..r.."]);
  assert.deepEqual(await rows(`sprite("s", { w: 1, h: 1 }, glint(0, 0, 0, "kr"))\n`), ["k"]);
});

test("arc: the part of a ring asked for, either way round; only what is on the arc can run off the canvas", async () => {
  const ring = (await rows(`sprite("s", { w: 9, h: 9 }, ring(4, 4, 4, "r"))\n`))[0];
  const half = async (a0: number, a1: number) => (await rows(`sprite("s", { w: 9, h: 9 }, arc(4, 4, 4, 4, ${a0}, ${a1}, "r"))\n`))[0];
  const [top, bottom] = [await half(180, 360), await half(0, 180)];
  assert.deepEqual(top.split("/").slice(0, 4), ring.split("/").slice(0, 4));
  assert.equal(top.split("/")[8], ".........");
  assert.deepEqual(bottom.split("/").slice(5), ring.split("/").slice(5));
  assert.equal(bottom.split("/")[0], ".........");
  assert.equal(await half(360, 180), top);
  assert.equal(await half(0, 360), ring);
  const clips = (a0: number, a1: number) => built(`sprite("s", { w: 9, h: 5 }, arc(4, 4, 4, 4, ${a0}, ${a1}, "r"))\n`, (r) => checkArt(r).warnings.filter((w) => w.rule === "clipped").length);
  assert.equal(await clips(180, 360), 0);
  assert.equal(await clips(0, 180), 1);
});

test("bolt: from point to point, the same for a seed, a new shape each frame without one; glow and forks in their keys", async () => {
  const free = `fx("b", { w: 30, h: 20, pivot: [0, 0], ms: [40, 40] }, bolt(1, 10, 28, 10, { keys: "k", jitter: 4 }))\n`;
  const [f0, f1] = await rows(free, "b");
  assert.notEqual(f0, f1);
  assert.deepEqual(await rows(free, "b"), [f0, f1]);
  assert.deepEqual([f0.split("/")[10][1], f0.split("/")[10][28]], ["k", "k"]);
  const [s0, s1] = await rows(free.replace("jitter: 4", "jitter: 4, seed: 7"), "b");
  assert.equal(s0, s1);
  assert.deepEqual(await rows(`sprite("s", { w: 8, h: 1 }, bolt(0, 0, 7, 0, { keys: "k", jitter: 0 }))\n`), ["kkkkkkkk"]);
  assert.deepEqual(await rows(`sprite("s", { w: 8, h: 3 }, bolt(0, 1, 7, 1, { keys: "kg", jitter: 0 }))\n`), ["gggggggg/kkkkkkkk/gggggggg"]);
  const count = (s: string, k: string) => [...s].filter((c) => c === k).length;
  const forked = (await rows(`sprite("s", { w: 40, h: 40 }, bolt(1, 20, 38, 20, { keys: "kr", jitter: 2, seed: 3, forks: 2 }))\n`))[0];
  const plain = (await rows(`sprite("s", { w: 40, h: 40 }, bolt(1, 20, 38, 20, { keys: "kr", jitter: 2, seed: 3 }))\n`))[0];
  assert.ok(count(forked, "r") > count(plain, "r"));
  await fails(`sprite("s", { w: 1, h: 1 }, bolt(0, 0, 1, 1, { keys: "k", forks: 1.5 }))\n`, /forks is 1\.5/);
  await fails(`sprite("s", { w: 1, h: 1 }, bolt(0, 0, 1, 1, { keys: "k", jitter: -1 }))\n`, /jitter is -1/);
  await fails(`sprite("s", { w: 1, h: 1 }, bolt(0, 0, 1, 1, {}))\n`, /keys is nothing/);
});

test("a shape's pixels are traced to its line like any op's", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-fx-"));
  writeFileSync(path.join(root, "art.dgpx.js"), HEAD + `sprite("s", { w: 5, h: 5 }, glint(2, 2, 2, "kgr"))\n`);
  assert.match(await stepsTool(new Workspace(root), { path: "art.dgpx.js", asset: "s", x: 2, y: 2 }), /glint\(/);
});

const BLOCK = 'sprite("block", { w: 10, h: 6, pivot: [0, 0] }, rect(0, 0, 10, 6, "g"))\n';
// times 0, 40, 440, 840, on a canvas the pieces can't leave; a life of 1 ms shows what is left of the picture alone
const CRUMBLE = (o: string) => BLOCK + `fx("s", { w: 60, h: 40, pivot: [0, 0], ms: [40, 400, 400, 400] }, crumble("block", 30, 20, { ${o} }))\n`;
const LEFT_ONLY = "life: [1, 1], rough: 0, clump: 1";

test("crumble: the whole picture until the front starts, in its own keys at its pivot, and nothing by until", async () => {
  const frames = await rows(CRUMBLE("at: 100, ms: 400, until: 840"));
  const first = cells(frames[0]);
  assert.equal(first.length, 60);
  assert.ok(first.every((c) => c.v === "g" && c.x >= 30 && c.x < 40 && c.y >= 20 && c.y < 26));
  assert.equal(cells(frames[3]).length, 0);
});

test("crumble: the front starts on the side it is told, or at an angle", async () => {
  const left = cells((await rows(CRUMBLE(`ms: 800, from: "left", ${LEFT_ONLY}`)))[2]);
  assert.ok(left.length > 0 && left.every((c) => c.x >= 34), "at 440 of 800 the left is gone");
  const right = cells((await rows(CRUMBLE(`ms: 800, from: "right", ${LEFT_ONLY}`)))[2]);
  assert.ok(right.length > 0 && right.every((c) => c.x <= 35), "the right is gone");
  const top = cells((await rows(CRUMBLE(`ms: 800, ${LEFT_ONLY}`)))[2]);
  assert.ok(top.length > 0 && top.every((c) => c.y >= 22), "from the top unless told");
  const down = cells((await rows(CRUMBLE(`ms: 800, from: 90, ${LEFT_ONLY}`)))[2]);
  assert.ok(down.length > 0 && down.every((c) => c.y <= 23), "90 is the bottom");
});

test("crumble: a px turns to ash by its lightness, then glows in rim, and a clump leaves together", async () => {
  // g is a middle grey in lightness: of two keys dark to light it takes the second
  const ash = await rows(CRUMBLE('at: 5000, ms: 400, grey: 6000, ash: "kr"'));
  assert.ok(cells(ash[0]).every((c) => c.v === "r"));
  const rim = await rows(CRUMBLE('at: 400, ms: 1, rough: 0, heat: 1000, rim: "kr"'));
  assert.ok(cells(rim[0]).every((c) => c.v === "r"), "past half way through its heat, the second of two");
  // a clump goes when its first px does: as one big clump nearly all has gone at 40 of 400, a px at a time hardly any has
  const made = (clump: number) => BLOCK + `fx("s", { w: 60, h: 40, pivot: [0, 0], ms: [40, 40] }, crumble("block", 30, 20, { ms: 400, rough: 0, clump: ${clump}, life: [1, 1] }))\n`;
  assert.ok(cells((await rows(made(64)))[1]).length < 5);
  assert.ok(cells((await rows(made(1)))[1]).length > 40);
});

test("crumble: its last frame unless told, the same on every build, another seed another way", async () => {
  const two = 'anim("a", { w: 4, h: 2, pivot: [0, 0] }, frame({ ms: 40 }, rect(0, 0, 4, 2, "g")), frame({ ms: 40 }, rect(0, 0, 2, 2, "g")))\n';
  const made = (o: string) => two + `fx("s", { w: 20, h: 20, pivot: [0, 0], ms: [40] }, crumble("a", 8, 8, { at: 1000, ms: 100, ${o} }))\n`;
  assert.equal(cells((await rows(made("")))[0]).length, 4);
  assert.equal(cells((await rows(made("frame: 0")))[0]).length, 8);
  const once = await rows(CRUMBLE("ms: 400, seed: 3"));
  assert.deepEqual(once, await rows(CRUMBLE("ms: 400, seed: 3")));
  assert.notDeepEqual(once, await rows(CRUMBLE("ms: 400, seed: 4")));
});

test("crumble: what it tells when written wrong", async () => {
  await fails(CRUMBLE(""), /ms is nothing/);
  await fails(CRUMBLE("ms: 0"), /ms is 0/);
  await fails(CRUMBLE('ms: 9, from: "up"'), /from is "up"/);
  await fails(CRUMBLE("ms: 9, frame: 4"), /frame is 4; 'block' has frames 0 to 0/);
  await fails(CRUMBLE("ms: 9, clump: 0"), /clump is 0/);
  await fails(CRUMBLE("ms: 9, hold: [5, 1]"), /hold is/);
  await fails(CRUMBLE('ms: 9, ash: "?"'), /'\?' in "\?" is not a palette key/);
  await fails(CRUMBLE('ms: 9, embers: { share: 2, keys: "r" }'), /embers.share is 2/);
  await fails(CRUMBLE("ms: 9, cracks: { from: 3 }"), /cracks.from is 3/);
  await fails(CRUMBLE("ms: 9, wiind: [1, 2]"), /has no option 'wiind'/);
  await fails('fx("s", { w: 9, h: 9, pivot: [0, 0], ms: [40] }, crumble("nope", 0, 0, { ms: 9 }))\n', /'nope' is not defined/);
});

test("stamp, aura, scan and crumble: an asset that is no name or not defined is told the same way, and before the asset is built", async () => {
  const told = (art: string) =>
    built(art, (r) => {
      try {
        r.build("s");
      } catch (e) {
        if (e instanceof DgpxError) return [e.code, e.message, e.hint];
        throw e;
      }
      return ["built"];
    });
  // dot is fine; bad fails when it is built
  const body = `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))\nsprite("bad", { w: 1, h: 1, flip: "z" }, px(0, 0, "k"))\n`;
  const calls: Record<string, (name: string, x?: string, more?: string) => string> = {
    stamp: (n, x = "1", more = "") => `c.stamp(${n}, ${x}, 1${more && `, { ${more} }`})`,
    aura: (n, x = "1", more = "") => `c.aura(${n}, ${x}, 1, { reach: [1, 2], keys: "r"${more && `, ${more}`} })`,
    scan: (n, x = "1", more = "") => `c.scan(${n}, ${x}, 1, { keys: "r", rows: 2, ms: 100${more && `, ${more}`} })`,
    crumble: (n, x = "1", more = "") => `c.crumble(${n}, ${x}, 1, { ms: 9${more && `, ${more}`} })`,
  };
  const flip = ["option", 'flip is "z"; it is "x", "y" or "xy"', undefined];
  for (const [op, call] of Object.entries(calls)) {
    const art = (...given: [string, string?, string?]) => body + `fx("s", { w: 3, h: 3, pivot: [0, 0], ms: [40] }, (c) => ${call(...given)})\n`;
    assert.deepEqual(await told(art("3")), ["op", `${op}(): name (argument 1) is 3; it is an asset's name`, undefined], op);
    assert.deepEqual(await told(art('"dt"')), ["op", `${op}(): 'dt' is not defined`, "did you mean 'dot'?"], op);
    assert.deepEqual(await told(art('"zzzz"')), ["op", `${op}(): 'zzzz' is not defined`, undefined], op);
    // its name comes before its place
    assert.deepEqual(await told(art('"dt"', '"a"')), ["op", `${op}(): 'dt' is not defined`, "did you mean 'dot'?"], op);
    assert.deepEqual(await told(art('"dot"', '"a"')), ["op", `${op}(): x (argument 2) is "a"; it is a number`, undefined], op);
    assert.deepEqual(await told(art('"bad"')), flip, op);
  }
  // a stamp reads its place and its options before it builds its asset; the others build it first
  const art = (op: string, ...given: [string, string?, string?]) => body + `fx("s", { w: 3, h: 3, pivot: [0, 0], ms: [40] }, (c) => ${calls[op](...given)})\n`;
  assert.deepEqual(await told(art("stamp", '"bad"', '"a"')), ["op", 'stamp(): x (argument 2) is "a"; it is a number', undefined]);
  assert.deepEqual(await told(art("stamp", '"bad"', "1", "nope: 1")), ["op", "stamp(): has no option 'nope'", undefined]);
  for (const op of ["aura", "scan", "crumble"]) assert.deepEqual(await told(art(op, '"bad"', '"a"')), flip, op);
  // crumble's frame is checked once its asset is built, before its place
  assert.deepEqual(await told(art("crumble", '"dot"', '"a"', "frame: 4")), ["op", "crumble(): frame is 4; 'dot' has frames 0 to 0", undefined]);
});
