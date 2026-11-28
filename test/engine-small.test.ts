// Small engine items: a particle's from reads figure points and bursts avoid them, a track names one of two figures, stamped fx
// follow the points, floors go through my and pose(), and the command-line export takes --rgba.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", b: "#3366ff" })
`;
// two stand-ins, their hands at x 3 and x 12 (the second one's moving a px on its second frame), their heads on row 2
const MEN = `fx("left", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[3, 5]], head: [[3, 2]] } }, (c) => c.rect(2, 2, 1, 7, "k"))
fx("right", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[12, 6], [13, 6]], head: [[12, 2], [12, 2]] } }, (c) => c.rect(12, 2, 1, 7, "k"))
`;
const BOTH = `{ asset: "left", until: 200 }, { asset: "right", until: 200 }`;
const scene = (tracks: string) => `anim("t", { loop: false, tracks: [${tracks}] })\n`;
/** Each frame's px of key g (2), as "x,y". */
async function greens(art: string, name = "t"): Promise<string[]> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return new Renderer(project).build(name).frames.map((f) => [...f.data].flatMap((v, n) => (v === 2 ? [`${n % f.w},${Math.floor(n / f.w)}`] : [])).join(" "));
  } finally {
    project.dispose();
  }
}
// one still particle for both frames, from where the function says
const SPARK = (from: string, more = "") => `fx("spark", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, burst({ n: 1, from: ${from}, speed: 0, life: 1000, keys: "g"${more} }))\n`;

test("a particle's from function reads the figures' points as c.point does: by name, at another time; built alone there are none", async () => {
  assert.deepEqual(await greens(MEN + SPARK(`(ms, point) => point("nearHand", ms, "right")`) + scene(`${BOTH}, "spark"`)), ["12,6", "12,6"]);
  assert.deepEqual(await greens(MEN + SPARK(`(ms, point) => point("nearHand", ms, "left")`) + scene(`${BOTH}, "spark"`)), ["3,5", "3,5"]);
  // t unless told is its birth; told, that time of the fx's clock
  assert.deepEqual(await greens(MEN + SPARK(`(ms, point) => point("nearHand", 100, "right")`) + scene(`${BOTH}, "spark"`)), ["13,6", "13,6"]);
  assert.deepEqual(await greens(MEN + SPARK(`(ms, point) => point("nearHand", undefined, "right")`, ", at: 100") + scene(`${BOTH}, "spark"`)), ["", "13,6"]);
  // the last figure before it, as c.point
  assert.deepEqual(await greens(MEN + SPARK(`(ms, point) => point("nearHand")`) + scene(`${BOTH}, "spark"`)), ["12,6", "12,6"]);
  // in the fx's own px: its track placed elsewhere, the particle still starts on the hand
  assert.deepEqual(await greens(MEN + SPARK(`(ms, point) => point("nearHand")`) + `anim("t", { loop: false, w: 16, h: 16, tracks: [${BOTH}, { asset: "spark", x: 2, y: 1 }] })\n`), ["12,6", "12,6"]);
  // where the point isn't there it may give undefined, and the particle isn't born: alone, or no such figure
  assert.deepEqual(await greens(MEN + SPARK(`(ms, point) => point("nearHand")`) + scene(BOTH), "spark"), ["", ""]);
  assert.deepEqual(await greens(MEN + SPARK(`(ms, point) => point("nearHand", ms, "nobody")`) + scene(`${BOTH}, "spark"`)), ["", ""]);
  // undefined without a point read is still a mistake
  await assert.rejects(greens(MEN + SPARK(`(ms, point) => undefined`) + scene(`${BOTH}, "spark"`)), /a particle's from function gave .* at 0 ms; it gives \[x, y\], or undefined only where a point it read isn't there/);
  await assert.rejects(greens(MEN + SPARK(`(ms, point) => point(3)`) + scene(`${BOTH}, "spark"`)), /point\(\) is given 3; it takes a figure's point/);
});

test("an unborn particle still takes its picks: the others come out as they would", async () => {
  // a stream from the left man's hand over 300 ms; those born in its first 100 ms read a figure that isn't there and aren't born
  const MEN3 = MEN.replaceAll("ms: [100, 100]", "ms: [100, 100, 100]").replace("[[12, 6], [13, 6]]", "[[12, 6], [13, 6], [13, 6]]").replace("[[12, 2], [12, 2]]", "[[12, 2], [12, 2], [12, 2]]");
  const STREAM = (from: string) => `fx("stream", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100, 100] }, emit({ rate: 40, at: 0, until: 300, seed: 5, from: ${from}, angle: [0, 90], speed: [10, 30], life: 1000, keys: "g" }))\n`;
  const on = `{ asset: "left", until: 300 }, { asset: "right", until: 300 }, "stream"`;
  const all = (await greens(MEN3 + STREAM(`(ms, point) => point("nearHand", ms, "left")`) + scene(on))).map((f) => f.split(" ").filter(Boolean));
  const some = (await greens(MEN3 + STREAM(`(ms, point) => point("nearHand", ms, ms < 100 ? "nobody" : "left")`) + scene(on))).map((f) => f.split(" ").filter(Boolean));
  // at the end (200 ms on; with none for its first 200 ms its frames there are one): fewer, and each where it is with all of them born
  const [a, b] = [all.at(-1)!, some.at(-1)!];
  assert.ok(b.length && b.length < a.length, `${b.length} of ${a.length}`);
  for (const p of b) assert.ok(a.includes(p), p);
});

test("a burst's avoid keeps its particles off every figure's points of that name; the rest of the fx, and an fx built alone, keep theirs", async () => {
  // a particle at each column of row 2 and a blue line on row 1; the heads are at (3, 2) and (12, 2)
  const ROW = (avoid: string) => `fx("row", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, (c) => c.rect(0, 1, 16, 1, "b"), ...Array.from({ length: 16 }, (_, x) => burst({ n: 1, from: [x, 2], speed: 0, life: 1000, keys: "g"${avoid} })))\n`;
  const kept = "0,2 1,2 5,2 6,2 7,2 8,2 9,2 10,2 14,2 15,2";
  assert.deepEqual(await greens(MEN + ROW(`, avoid: { head: 1.5 }`) + scene(`${BOTH}, "row"`)), [kept, kept]);
  const all = Array.from({ length: 16 }, (_, x) => `${x},2`).join(" ");
  assert.deepEqual(await greens(MEN + ROW(`, avoid: { head: 1.5 }`) + scene(BOTH), "row"), [all, all]);
  // a point it doesn't name keeps nothing off
  assert.deepEqual(await greens(MEN + ROW(`, avoid: { foot: 1.5 }`) + scene(`${BOTH}, "row"`)), [all, all]);
  for (const bad of [`{ head: 0 }`, `{}`, `3`]) {
    await assert.rejects(greens(MEN + ROW(`, avoid: ${bad}`) + scene(`${BOTH}, "row"`)), /avoid is .*; it is \{ point: px \}, as \{ head: 7 \}/, bad);
  }
  // densities of one join share their avoid
  const JOIN = `fx("j", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, burst({ n: 2, from: [4, 4], speed: 0, life: 500, draw: "density", join: "a", keys: "g" }), burst({ n: 2, from: [8, 4], speed: 0, life: 500, draw: "density", join: "a", keys: "g", avoid: { head: 2 } }))\n`;
  await assert.rejects(greens(MEN + JOIN + scene(`${BOTH}, "j"`)), (e: Error & { hint?: string }) => /join 'a' is keyed otherwise by an earlier density in it/.test(e.message) && /lit, under and avoid/.test(e.hint ?? ""));
});

test("a track's name picks one of two figures of one asset; it is a name of its own, given once", async () => {
  const MAN = `fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[3, 5], [4, 5]] } }, (c) => c.rect(2, 2, 1, 7, "k"))\n`;
  const SPECK = (of: string) => `fx("beam", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, (c) => { const p = c.point("nearHand", undefined, ${of}); if (p) c.px(p[0], p[1] + 8, "g") })\n`;
  const two = `{ asset: "man", until: 200, name: "a" }, { asset: "man", until: 200, x: 8, y: 0, name: "b" }`;
  assert.deepEqual(await greens(MAN + SPECK(`"a"`) + scene(`${two}, "beam"`)), ["3,13", "4,13"]);
  assert.deepEqual(await greens(MAN + SPECK(`"b"`) + scene(`${two}, "beam"`)), ["11,13", "12,13"]);
  // by the asset's name: the nearest before, as before
  assert.deepEqual(await greens(MAN + SPECK(`"man"`) + scene(`${two}, "beam"`)), ["11,13", "12,13"]);
  // a particle's from reads it too
  assert.deepEqual(await greens(MAN + SPARK(`(ms, point) => point("nearHand", ms, "a")`) + scene(`${two}, "spark"`)), ["3,5", "3,5"]);
  for (const bad of [`"man"`, `""`, `3`]) {
    await assert.rejects(greens(MAN + SPECK(`"a"`) + scene(`{ asset: "man", name: ${bad} }, "beam"`)), /track 'man': name is .*; it is a name of its own, not an asset's/, bad);
  }
  await assert.rejects(greens(MAN + SPECK(`"a"`) + scene(`{ asset: "man", until: 200, name: "a" }, { asset: "man", until: 200, name: "a" }, "beam"`)), /two tracks are named 'a'/);
});

test("a stamped fx that reads the figures' points is drawn again with them, where and when it lies in the one that stamps it", async () => {
  const MAN = `fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[3, 5], [4, 5]] } }, (c) => c.rect(2, 2, 1, 7, "k"))\n`;
  const GLOW = `fx("glow", { w: 8, h: 8, pivot: [0, 0], ms: [100, 100] }, (c) => { const p = c.point("nearHand"); if (p) c.px(p[0], p[1], "g") })\n`;
  const HOLD = (opts = "") => `fx("holder", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, (c) => c.stamp("glow", 2, 1${opts}))\n`;
  const man = `{ asset: "man", until: 200 }`;
  // on the hand, as the hand moves
  assert.deepEqual(await greens(MAN + GLOW + HOLD() + scene(`${man}, "holder"`)), ["3,5", "4,5"]);
  // the stamping fx placed elsewhere: still on the hand
  assert.deepEqual(await greens(MAN + GLOW + HOLD() + scene(`${man}, { asset: "holder", x: 1, y: 2 }`)), ["3,5", "4,5"]);
  // its frame 1 stamped on every frame: drawn at the stamping frame's time
  assert.deepEqual(await greens(MAN + GLOW + HOLD(`, { frame: 1 }`) + scene(`${man}, "holder"`)), ["3,5", "4,5"]);
  // built alone, nothing, as the stamped one alone
  assert.deepEqual(await greens(MAN + GLOW + HOLD() + scene(man), "holder"), ["", ""]);
  // the points don't flip or turn with it
  await assert.rejects(greens(MAN + GLOW + HOLD(`, { flip: "x" }`) + scene(`${man}, "holder"`)), /'glow' reads the figures' points, and this stamp flips it/);
  await assert.rejects(greens(MAN + GLOW + HOLD(`, { rot: 90 }`) + scene(`${man}, "holder"`)), /'glow' reads the figures' points, and this stamp turns it/);
});

// floors: a stand-in with its feet on row 8, and a mark that lies on its row 2
const FIGURE = `fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true }, (c) => c.rect(4 + c.frame, 2, 2, 7, "k"))
sprite("mark", { w: 8, h: 4, pivot: [0, 0] }, rect(0, 1, 8, 2, "g"), onFloor(2))
`;
async function floors(art: string): Promise<{ row: number; laid?: true }[] | undefined> {
  const { project } = await load({ "art.dgpx.js": HEAD + FIGURE + art });
  try {
    return new Renderer(project).build("t").landing?.floors.map(({ row, laid }) => ({ row, ...(laid ? { laid } : {}) }));
  } finally {
    project.dispose();
  }
}
const ON = (track: string) => `anim("t", { loop: false, tracks: [{ asset: "man", until: 200 }, ${track}] })\n`;

test("my mirrors the floors of the frame as drawn: one in the top half lies in the bottom half too, one in the bottom half is drawn over; after's stay", async () => {
  const M = (y: number, more = "") => `fx("m", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40]${more} }, (c) => c.stamp("mark", 4, ${y}))\n`;
  assert.deepEqual(await floors(M(1) + ON(`"m"`)), [{ row: 3, laid: true }]);
  assert.deepEqual(await floors(M(1, ", my: true") + ON(`"m"`)), [{ row: 3, laid: true }, { row: 12, laid: true }]);
  assert.equal(await floors(M(11, ", my: true") + ON(`"m"`)), undefined);
  assert.deepEqual(await floors(`fx("m", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40], my: true, after: [stamp("mark", 4, 11)] }, (c) => {})\n` + ON(`"m"`)), [{ row: 13, laid: true }]);
  // then flipped with the frames, as before
  assert.deepEqual(await floors(M(1, `, my: true, flip: "y"`) + ON(`"m"`)), [{ row: 12, laid: true }, { row: 3, laid: true }]);
});

test("pose() brings the floors of its split's base where the pose puts it; one that moves from frame to frame is in the air", async () => {
  const SPLIT = `sprite("pic", { w: 8, h: 8, pivot: [0, 0] }, rect(0, 0, 3, 7, "k"), rect(4, 1, 2, 2, "k"), onFloor(6))
split("pic_s", { base: "pic" }, { arm: { rect: [4, 1, 2, 2] }, body: { rect: [0, 0, 3, 7] } })
`;
  // its top on row 5: the base's row 6 is row 11; a layer's move doesn't lift it
  assert.deepEqual(await floors(SPLIT + `fx("p", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40] }, (c) => c.pose("pic_s", 4, 5, { arm: [0, -1] }))\n` + ON(`"p"`)), [{ row: 11, laid: true }]);
  assert.equal(await floors(SPLIT + `fx("p", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40] }, (c) => c.pose("pic_s", 4, 5 + c.frame, {}))\n` + ON(`"p"`)), undefined);
});

test("a stamped fx drawn again shows its frame at that frame's time, though its frames come out the same otherwise and join", async () => {
  // the hand rests on its first two frames: drawn again the glow joins them, built alone (nothing drawn) it doesn't
  const MAN = `fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100, 100, 100], loop: true, figure: true, points: { nearHand: [[3, 5], [3, 5], [4, 5], [5, 5]] } }, (c) => c.rect(2, 2, 1, 7, "k"))\n`;
  const GLOW = `fx("glow", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100, 100, 100] }, (c) => { const p = c.point("nearHand"); if (p) c.px(p[0], p[1], "g") })\n`;
  const HOLD = `fx("holder", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100, 100, 100] }, (c) => c.stamp("glow", 0, 0))\n`;
  const man = `{ asset: "man", until: 400 }`;
  assert.deepEqual(await greens(MAN + GLOW + HOLD + scene(`${man}, "holder"`)), await greens(MAN + GLOW + scene(`${man}, "glow"`)));
});

test("a stamp of an fx that reads the figures keeps its picture built alone on a track that repeats it; a looping burst's avoid can't repeat", async () => {
  const MAN = `fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[3, 5]], head: [[3, 2]] } }, (c) => c.rect(2, 2, 1, 7, "k"))\n`;
  const GLOW = `fx("glow", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, (c) => { const p = c.point("nearHand"); if (p) c.px(p[0], p[1], "g") })\n`;
  const AURA = `anim("aura", { w: 16, h: 16, pivot: [0, 0], frames: 2, fps: 10, loop: true }, (c) => c.stamp("glow", 0, 0))\n`;
  assert.deepEqual(await greens(MAN + GLOW + AURA + `anim("t", { tracks: [{ asset: "man" }, "aura"] })\n`), ["", ""]);
  const EMBERS = `anim("embers", { w: 16, h: 16, pivot: [0, 0], frames: 2, fps: 10, loop: true }, emit({ rate: 20, from: [8, 8], speed: 10, life: 300, keys: "g", avoid: { head: 3 } }))\n`;
  await assert.rejects(greens(MAN + EMBERS + `anim("t", { tracks: [{ asset: "man" }, "embers"] })\n`), /track 'embers' repeats it, and its particles keep off the figures \(avoid\)/);
});

test("a join's avoid is the same whatever its keys' order; a stamp that doesn't turn (rot: 360) isn't told it turns", async () => {
  const JOIN = `fx("j", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, burst({ n: 2, from: [4, 4], speed: 0, life: 500, draw: "density", join: "a", keys: "g", avoid: { head: 2, nearHand: 1 } }), burst({ n: 2, from: [8, 4], speed: 0, life: 500, draw: "density", join: "a", keys: "g", avoid: { nearHand: 1, head: 2 } }))\n`;
  await greens(MEN + JOIN + scene(`${BOTH}, "j"`));
  const MAN = `fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true, points: { nearHand: [[3, 5]] } }, (c) => c.rect(2, 2, 1, 7, "k"))\n`;
  const GLOW = `fx("glow", { w: 8, h: 8, pivot: [0, 0], ms: [100, 100] }, (c) => { const p = c.point("nearHand"); if (p) c.px(p[0], p[1], "g") })\n`;
  const HOLD = `fx("holder", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100] }, (c) => c.stamp("glow", 2, 1, { rot: 360 }))\n`;
  assert.deepEqual(await greens(MAN + GLOW + HOLD + scene(`{ asset: "man", until: 200 }, "holder"`)), ["3,5", "3,5"]);
});

test("the command-line export takes --rgba: PNGs as RGBA", () => {
  const out = mkdtempSync(path.join(tmpdir(), "dgpx-rgba-"));
  try {
    const run = (dir: string, ...more: string[]) => execFileSync(process.execPath, ["scripts/export.ts", "examples/icons.dgpx.js", path.join(out, dir), "--only", "coin", ...more], { encoding: "utf8" });
    run("a");
    run("b", "--rgba");
    // byte 25 of a PNG: its colour type, 3 indexed and 6 RGBA
    assert.equal(readFileSync(path.join(out, "a/assets/coin.png"))[25], 3);
    assert.equal(readFileSync(path.join(out, "b/assets/coin.png"))[25], 6);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
