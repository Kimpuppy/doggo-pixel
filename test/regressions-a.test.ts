// Regression tests for fixed bugs, each as it showed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type Approvals, changesSinceApproved, recordApproval } from "../src/check/approved.ts";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { runProvider } from "../src/gen/provider.ts";
import { exportTool, lookTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { gifPlay } from "../src/output/export.ts";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import * as draw from "../src/render/draw.ts";
import { stretchPicture } from "../src/render/pose.ts";
import { Raster } from "../src/render/raster.ts";
import * as tidy from "../src/render/tidy.ts";
import { load, loadError } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", r: "#cc3333", b: "#3355cc" })
`;

async function built<T>(art: string, read: (r: Renderer) => T, files: Record<string, string> = {}): Promise<T> {
  const { project } = await load({ "art.dgpx.js": art, ...files });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const rows = (r: Renderer, f: { w: number; h: number; data: Uint16Array }) => Array.from({ length: f.h }, (_, y) => Array.from(f.data.subarray(y * f.w, y * f.w + f.w), (v) => r.keys[v - 1] ?? ".").join(""));
const fails = async (art: string, asset: string, message: RegExp) => assert.rejects(built(art, (r) => r.build(asset)), (e: unknown) => e instanceof DgpxError && message.test(e.message));

// a dot a step right each frame, 100 ms a frame
const dot = (name: string, opts: string, xs = [0, 1, 2]) => `anim("${name}", { w: 4, h: 1, pivot: [0, 0], fps: 10${opts} }, ${xs.map((x) => `frame(px(${x}, 0, "g"))`).join(", ")})\n`;

test("a track of an anim plays it in its dir: a pingpong there and back, a reverse from its last frame", async () => {
  await built(HEAD + dot("pp", ', dir: "pingpong"') + dot("rev", ', dir: "reverse"') + dot("once", ', dir: "reverse", loop: false') + `anim("a", { tracks: ["pp"] })\nanim("b", { tracks: ["rev"] })\nanim("c", { tracks: ["once", { asset: "pp", until: 800 }] })\nsheet("sa", ["a"], { tracksOnly: true })\nsheet("sb", ["b"], { tracksOnly: true })\nsheet("sc", ["c"], { tracksOnly: true })\n`, (r) => {
    const a = r.build("a");
    assert.deepEqual([a.frames.map((f) => rows(r, f)[0]), a.durations], [["g...", ".g..", "..g.", ".g.."], [100, 100, 100, 100]]);
    const b = r.build("b");
    assert.deepEqual([b.frames.map((f) => rows(r, f)[0]), b.durations], [["..g.", ".g..", "g..."], [100, 100, 100]]);
    // a one-shot played in reverse holds its first frame, where it ends, while the pingpong beside it goes round twice
    const c = r.build("c");
    assert.deepEqual(c.frames.map((f) => rows(r, f)[0]), ["g.g.", ".g..", "g.g.", "gg..", "g...", "gg..", "g.g.", "gg.."]);
    assert.equal(c.durations.reduce((s, d) => s + d, 0), 800);
    // a tracksOnly sheet's cues play back as the frames: what plays a cue plays its asset in its dir too
    for (const s of ["sa", "sb", "sc"]) {
      const { image, json, extra } = packSheet(r.project.sheets.get(s)!, r, 32);
      assert.deepEqual(verifySheet(r, s, json, encodePng(image, [...r.colors(), ...extra])), [], s);
    }
  });
});

test("aura and scan read an anim's picture in its dir", async () => {
  const scan = (name: string, of: string) => `fx("${name}", { w: 4, h: 1, pivot: [0, 0], ms: [100, 100, 100, 100] }, (c) => c.scan("${of}", 0, 0, { keys: "r", rows: 10, ms: 3000, from: "left" }))\n`;
  await built(HEAD + dot("pp", ', dir: "pingpong"') + dot("fw", "", [0, 1, 2, 1]) + scan("s1", "pp") + scan("s2", "fw"), (r) => {
    const [s1, s2] = [r.build("s1"), r.build("s2")];
    const at = (b: typeof s1, ms: number) => {
      let k = 0;
      for (let t = 0; k < b.durations.length - 1 && t + b.durations[k] <= ms; k++) t += b.durations[k];
      return rows(r, b.frames[k])[0];
    };
    // at 300 ms the pingpong is on its way back, on its frame 1, as the anim whose frames are written out there and back
    assert.notEqual(at(s2, 300), at(s2, 0));
    for (const ms of [0, 100, 200, 300]) assert.equal(at(s1, ms), at(s2, ms), `at ${ms} ms`);
  });
});

// a beat whose hit freezes 80 ms, and a streak that plays on through it
const THROUGH = HEAD + `fx("beat", { w: 12, h: 4, pivot: [0, 0], ms: [40, 40, 40, 40], hits: [{ frame: 1, freeze: 80 }] }, (c) => c.px(c.frame, 0, "k"))
anim("streak", { w: 12, h: 4, pivot: [0, 0], loop: false }, ${Array.from({ length: 6 }, (_, k) => `frame({ ms: 40 }, px(${k}, 2, "g"))`).join(", ")})
anim("t", { tracks: ["beat", { asset: "streak", throughFreeze: true }] })
`;

test("a freeze in the frames stays so in a variant of the anim and in an anim it is a track of", async () => {
  await built(THROUGH + `anim("v", { base: "t", swap: { g: "r" } })\nanim("outer", { tracks: ["t"] })\n`, (r) => {
    const t = r.build("t");
    assert.deepEqual(t.hits, [{ frame: 1, at: 40, freeze: 80, baked: true }]);
    for (const name of ["v", "outer"]) {
      const b = r.build(name);
      assert.deepEqual(b.hits, t.hits, name);
      // the GIF doesn't hold the freeze again: the frames' 240 ms and the one-shot's rest
      assert.equal(gifPlay(b).delays.reduce((a, d) => a + d, 0), 240 + 500, name);
    }
  });
});

test("on a tiled canvas the cleanup ops change the px they read across the edge", () => {
  const wrapped = (w: number, h: number, data: number[]) => {
    const r = new Raster(w, h, Uint16Array.from(data));
    r.wrap = { x: true, y: false };
    return r;
  };
  const [a, v, b] = [1, 2, 3];
  const lab = (k: number): [number, number, number] => [k === a ? 0.2 : k === v ? 0.5 : 0.9, 0, 0];
  // unblend: a piece of v on both sides of the tiled edge, between a above and b below, takes the nearer of them (a); it took
  // the px a row up for its other half, at the canvas's top, and was left as an edge piece
  const u = wrapped(4, 3, [a, a, a, a, v, b, b, v, b, b, b, b]);
  assert.equal(tidy.unblend(u, 2, [0, 0, 4, 3], lab), 2);
  assert.deepEqual([...u.data], [a, a, a, a, a, b, b, a, b, b, b, b]);
  // despeck: the same piece is one of 2 px, not two of 1 px: despeck(1) leaves it
  const d = wrapped(4, 5, [a, a, a, a, a, a, a, a, v, a, a, v, a, a, a, a, a, a, a, a]);
  assert.equal(tidy.despeck(d, 1, [0, 0, 4, 5], (k) => (k === a ? 0.5 : 0.55)), 0);
  assert.equal(tidy.despeck(d, 2, [0, 0, 4, 5], (k) => (k === a ? 0.5 : 0.55)), 2);
  // trim: a bump at the left edge whose one neighbour is across it: that neighbour becomes the line, not the px a row up
  const t = wrapped(4, 3, [a, a, a, a, v, 0, 0, a, a, a, a, a]);
  assert.equal(tidy.trimKnob(t, { x: 0, y: 1, kind: "bump", n: [-1, 1] }, () => false, () => b), 2);
  assert.deepEqual([...t.data], [a, a, a, a, 0, 0, 0, b, a, a, a, a]);
});

// a body on two legs (motion.test.ts)
const FIG = `format(1)
pal({ k: "#1a1424", g: "#4c8a44" })
sprite("fig", \`
  .kkk.
  .kkk.
  .k.k.
  .k.k.\`)
split("fig", { base: "fig" }, { body: { rect: [0, 0, 5, 2] }, left: { rect: [0, 2, 2, 2] }, right: { rect: [2, 2, 3, 2] } })
`;

test("expect steady and together read a pingpong's frames as it plays them, never from its last to its first", async () => {
  const sway = (dir: string) =>
    FIG +
    `anim("sway", { w: 7, h: 6${dir} }, ${["{}", "{ left: [1, 0], body: [0, -1] }", "{ left: [2, 0] }"].map((o) => `frame(pose("fig", 3, 3, ${o}))`).join(", ")})\n` +
    `expect("sway", "steady", "left", 1)\nexpect("sway", "together", "left", "body", 1)\n`;
  const told = async (art: string) => {
    const { project } = await load({ "art.dgpx.js": art });
    const report = checkArt(new Renderer(project));
    project.dispose();
    return report.warnings.filter((w) => w.rule === "expect").map((w) => w.message);
  };
  // a loop goes from frame 2 to frame 0: the leg jumps 2 px there, on its own
  assert.deepEqual(await told(sway("")), [
    `expect("sway", "steady"): 'left' moves more than 1 px from one frame to the next: 2->0: 2 px`,
    `expect("sway", "together"): 'left' moves while none of 'body' moves: 2->0: 'left' 2 px (a part moving on its own, as a leg returning while the body holds still)`,
  ]);
  // a pingpong goes back through frame 1
  assert.deepEqual(await told(sway(', dir: "pingpong"')), []);
});

test("a provider that started a program of its own is stopped with it when it runs past its time", async () => {
  // a script that starts node and waits for it: stopping the script alone leaves node running, with the script's pipes, for 12 s
  const dir = mkdtempSync(path.join(tmpdir(), "dgpx-bugs-"));
  const outDir = mkdtempSync(path.join(tmpdir(), "dgpx-bugs-"));
  const wait = `"${process.execPath}" -e "setTimeout(function(){},12000)"`;
  const win = process.platform === "win32";
  const script = path.join(dir, win ? "provider.cmd" : "provider.sh");
  writeFileSync(script, win ? `@${wait}\r\n` : `${wait} &\nwait\n`);
  const began = Date.now();
  await assert.rejects(
    runProvider("fake", { run: win ? ["cmd", "/c", script] : ["sh", script], timeout: 1 }, { protocol: 1, prompt: "a gem", width: 4, height: 4, count: 1, outDir }),
    (e: unknown) => e instanceof DgpxError && /ran past 1 s and was stopped/.test(e.message),
  );
  assert.ok(Date.now() - began < 8_000, `it took ${Date.now() - began} ms`);
  // one that is a node program is stopped as before
  const fake = fileURLToPath(new URL("./fake-provider.ts", import.meta.url));
  await assert.rejects(
    runProvider("fake", { run: [process.execPath, fake, "tree"], timeout: 1 }, { protocol: 1, prompt: "a gem", width: 4, height: 4, count: 1, outDir }),
    (e: unknown) => e instanceof DgpxError && /ran past 1 s and was stopped/.test(e.message),
  );
});

test("a lift's light placed between two px still lights", () => {
  // the four px round (2.5, 2.5) are as near it as each other, and each goes up the ramp, a step or two by the dither
  const r = new Raster(6, 6, new Uint16Array(36).fill(1));
  const lit = draw.lifted(r, new Map([[1, { ramp: [1, 2, 3], pos: 0 }]]), 2.5, 2.5, 2, 2);
  assert.ok(lit);
  assert.ok([r.get(2, 2), r.get(3, 2), r.get(2, 3), r.get(3, 3)].every((v) => v > 1));
  assert.equal(r.get(0, 0), 1);
  // a place on a px lights as before
  const whole = new Raster(5, 5, new Uint16Array(25).fill(1));
  draw.lifted(whole, new Map([[1, { ramp: [1, 2, 3], pos: 0 }]]), 2, 2, 2, 2);
  assert.equal(whole.get(2, 2), 3);
});

test("a stretching part with one row above the elbow repeats that row when the rest drops", () => {
  // column 1: the sleeve's one row (1), then the forearm (rows 2 and 3)
  const src = new Raster(3, 6);
  [[1, 1], [2, 2], [3, 2]].forEach(([y, v]) => src.set(1, y, v));
  const out = stretchPicture(src, { cells: { "1": [1, 1], "2": [1, 1] }, elbow: 2, edge: "left" }, 0, 1);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((y) => out.get(1, y)), [0, 1, 1, 2, 2, 0]);
});

test("a bolt across the edge of a tiled canvas goes on on the other side, core and all", () => {
  const r = new Raster(6, 5);
  r.wrap = { x: true, y: false };
  draw.bolt(r, 2, 2, 9, 2, { seed: 1, jitter: 0, forks: 0, keys: [1] });
  assert.deepEqual([...r.data.subarray(12, 18)], [1, 1, 1, 1, 1, 1]);
  assert.equal(r.clipped, 0);
});

test("an anim of tracks checks its pivot, loop, dir and fps as any anim does", async () => {
  const art = (opts: string) => HEAD + dot("d", "") + `anim("t", { tracks: ["d"], ${opts} })\n`;
  await fails(art('dir: "sideways"'), "t", /^dir is "sideways"; it is "forward", "reverse" or "pingpong"$/);
  await fails(art("loop: 1"), "t", /^loop is 1; it is true or false$/);
  await fails(art("fps: 0"), "t", /^fps is 0; it is a number above 0$/);
  await fails(art("pivot: [1]"), "t", /^pivot is .*; it is "center", "bottom" or \[x, y\]$/);
  await fails(art('pivot: ["a", 2]'), "t", /^pivot is .*; it is "center", "bottom" or \[x, y\]$/);
});

test("an include that failed and was caught doesn't fail the next include", async () => {
  const files = {
    "art.dgpx.js": HEAD + `try { include("bad.dgpx.js") } catch (e) {}\ninclude("good.dgpx.js")\nsprite("a", { w: 1, h: 1 }, px(0, 0, "k"))\n`,
    "bad.dgpx.js": "format(1)\nnope()\n",
    "good.dgpx.js": "format(1)\n",
  };
  const { project } = await load(files);
  assert.ok(project.assets.has("a"));
  project.dispose();
  // one that isn't caught still fails the file with its own error, placed in the file it came from
  const { error } = await loadError({ ...files, "art.dgpx.js": HEAD + `include("good.dgpx.js")\ninclude("bad.dgpx.js")\n` });
  assert.equal(error.code, "name");
  assert.match(error.loc!, /^bad\.dgpx\.js:2:/);
});

test("a sheet's glob that matches only parts (_names) matches no asset, told as the file loads", async () => {
  const art = (member: string) => HEAD + `sprite("_part", { w: 1, h: 1 }, px(0, 0, "k"))\nsprite("a", { w: 1, h: 1 }, px(0, 0, "k"))\nsheet("s", ["${member}"])\n`;
  const { error } = await loadError({ "art.dgpx.js": art("*part") });
  assert.equal(error.code, "sheet");
  assert.match(error.message, /^sheet 's': '\*part' matches no asset$/);
  // a glob that starts with _ asks for the parts
  for (const member of ["_*", "_part", "*"]) (await load({ "art.dgpx.js": art(member) })).project.dispose();
});

test("a look's snapshot that can't be read is taken as no look before, and written again", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-bugs-"));
  writeFileSync(path.join(root, "art.dgpx.js"), HEAD + `sprite("a", { w: 2, h: 2 }, px(0, 0, "k"))\n`);
  const ws = new Workspace(root);
  const look = async () => (await lookTool(ws, { path: "art.dgpx.js", assets: "a" })).text;
  assert.match(await look(), /vs last: first look/);
  const cache = path.join(root, ".dgpx-cache", "look");
  for (const f of readdirSync(cache)) writeFileSync(path.join(cache, f), '{"w":2,"h":');
  assert.match(await look(), /vs last: first look/);
  assert.doesNotMatch(await look(), /vs last: first look/);
});

test("an approved frame is compared key by key, a key past the basic plane too", async () => {
  const art = (last: string) => `format(1)\npal({ "\u{1F600}": "#ffcc33", k: "#000000", g: "#88cc66" })\nsprite("a", { w: 3, h: 1 }, px(0, 0, "\u{1F600}"), px(1, 0, "\u{1F600}"), px(2, 0, "${last}"))\n`;
  const approval = await built(art("k"), (r) => recordApproval(r, "a", [0], "approved").approval);
  assert.deepEqual(approval.frames, { "0": ["\u{1F600}\u{1F600}k"] });
  const changes = await built(art("g"), (r) => changesSinceApproved(r, { assets: { a: approval } } as unknown as Approvals));
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].frames.map((f) => [f.frame, f.changed, f.clusters.map((c) => c.at)]), [[0, 1, [[2, 0]]]]);
});

test("a file another art file exported into the folder is written over with a note of whose it was", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-bugs-"));
  const art = (key: string) => HEAD + `sprite("hero", { w: 2, h: 2 }, px(0, 0, "${key}"))\nanim("blink", { w: 2, h: 2 }, frame(px(0, 0, "${key}")), frame(px(1, 1, "${key}")))\n`;
  writeFileSync(path.join(root, "a.dgpx.js"), art("k"));
  writeFileSync(path.join(root, "b.dgpx.js"), art("g"));
  const ws = new Workspace(root);
  const out = async (file: string) => (await exportTool(ws, { path: file, targets: ["png", "gif"], outDir: "out" })).warnings;
  // the folder is new, and then a's own: nothing to tell
  assert.deepEqual(await out("a.dgpx.js"), []);
  assert.deepEqual(await out("a.dgpx.js"), []);
  // b writes the same names: a's files are gone under them, which was done without a word
  const told = await out("b.dgpx.js");
  assert.equal(told.length, 1);
  assert.equal(told[0].path, "out");
  assert.match(told[0].message, /^\d+ files art file 'a\.dgpx\.js' exported here were written over: .*hero\.png.*: both art files export these names into this folder$/);
  // they are b's now, until a exports again
  assert.deepEqual(await out("b.dgpx.js"), []);
  assert.match((await out("a.dgpx.js"))[0].message, /art file 'b\.dgpx\.js' exported here/);
});
