// scene() and place(): what a scene may hold, where placed assets land and in which order, the scene's clock, what the check, exports
// and dgpx_steps make of it; dgpx_describe: hidden shares, edge contrast, motion and loop cuts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkArt } from "../src/check/check.ts";
import { describeScene, sceneText } from "../src/check/describe.ts";
import { DgpxError } from "../src/core/errors.ts";
import { describeTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { exportArt } from "../src/output/export.ts";
import { Renderer } from "../src/render/build.ts";
import { tracePixel } from "../src/render/trace.ts";
import { aseComposite, readAseprite, readGif } from "./codecs.ts";
import { load, loadError } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#1a1424", g: "#8ccf63", G: "#4c8a44", w: "#f4ecd8", r: "#e8705a", s: "#8ccf64" })\n`;
// a 3-frame anim at 10 fps (0, 1, 2 mark x 0, 1, 2), a 2-frame one, a 1x1 dot and a 4x2 ground
const PARTS = `anim("a", { w: 3, h: 1, fps: 10, pivot: [0, 0] }, frame(px(0, 0, "w")), frame(px(1, 0, "w")), frame(px(2, 0, "w")))
anim("b", { w: 1, h: 1, fps: 10, pivot: [0, 0] }, frame(px(0, 0, "r")), frame(px(0, 0, "k")))
sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "r"))
sprite("ground", { w: 4, h: 2, pivot: "bottom" }, rect(0, 0, 4, 2, "g"))
`;

async function withScene<T>(body: string, use: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": PAL + PARTS + body });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}

/** Which of a's frames shows on each scene frame: the x of its w pixel. */
const aFrames = (r: Renderer, scene: string, y = 0) => r.build(scene).frames.map((f) => [0, 1, 2].find((x) => f.get(x, y) === r.keys.indexOf("w") + 1));

test("scene: holds place() items only; place() is only for scenes; a scene needs w and h", async () => {
  const notPlace = await loadError({ "art.dgpx.js": PAL + PARTS + `scene("s", { w: 4, h: 4 }, px(0, 0, "g"))\n` });
  assert.match(notPlace.error.message, /scene 's' holds place\(\) items; got px\(\)/);
  const outside = await loadError({ "art.dgpx.js": PAL + PARTS + `sprite("x", { w: 4, h: 4 }, place("dot", 0, 0))\n` });
  assert.match(outside.error.message, /place\(\) belongs in a scene\(\)/);
  const unknown = await loadError({ "art.dgpx.js": PAL + PARTS + `scene("s", { w: 4, h: 4 }, place("dto", 0, 0))\n` });
  assert.equal(unknown.error.hint, "did you mean 'dot'?");
  const opt = await loadError({ "art.dgpx.js": PAL + PARTS + `scene("s", { w: 4, h: 4, outline: "k" }, place("dot", 0, 0))\n` });
  assert.match(opt.error.message, /scene 's' has no option 'outline'/);
  await withScene(`scene("s", {}, place("dot", 0, 0))\nscene("t", { w: 4, h: 4 }, place("dot", 0, 0, { ofset: 2 }))\n`, (r) => {
    assert.throws(() => r.build("s"), (e) => e instanceof DgpxError && e.hint === "a scene takes w and h");
    assert.throws(() => r.build("t"), (e) => e instanceof DgpxError && /place\(\): has no option 'ofset'/.test(e.message) && e.hint === "did you mean 'offset'?");
  });
});

test("scene: each asset's pivot on (x, y), later ones on top; flip and swap as in stamp", async () => {
  const body = `scene("s", { w: 6, h: 3 }, place("ground", 3, 3), place("dot", 1, 1), place("dot", 4, 1, { swap: { r: "w" } }), place("a", 3, 0, { frame: 0, flip: "x" }))\n`;
  await withScene(body, (r) => {
    const b = r.build("s");
    assert.equal(b.kind, "sprite");
    const k = (c: string) => r.keys.indexOf(c) + 1;
    // ground (4x2, bottom pivot) at x 1-4, y 1-2; the dots over it; a's frame 0 flipped, and its pivot
    // with it ([0, 0] becomes [3, 0]): its w, at its left end, lands at x 2
    assert.deepEqual([...b.frames[0].data], [0, 0, k("w"), 0, 0, 0, 0, k("r"), k("g"), k("g"), k("w"), 0, 0, k("g"), k("g"), k("g"), k("g"), 0]);
    assert.deepEqual(b.placed!.map((p) => [p.asset, p.x, p.y]), [["ground", 3, 3], ["dot", 1, 1], ["dot", 4, 1], ["a", 3, 0]]);
  });
});

test("scene clock: fps and frames by default from the placed anims; offset, frame, one-shot and pingpong", async () => {
  const body = `scene("plain", { w: 3, h: 1 }, place("a", 0, 0))
scene("late", { w: 3, h: 1 }, place("a", 0, 0, { offset: 100 }))
scene("held", { w: 3, h: 1, frames: 3 }, place("a", 0, 0, { frame: 2 }))
scene("slow", { w: 3, h: 1, fps: 5, frames: 3 }, place("a", 0, 0))
scene("fast", { w: 3, h: 1, fps: 20 }, place("a", 0, 0))
anim("once", { base: "a", loop: false })
anim("pp", { base: "a", dir: "pingpong" })
scene("s_once", { w: 3, h: 1, frames: 5 }, place("once", 0, 0))
scene("s_pp", { w: 3, h: 1 }, place("pp", 0, 0))
`;
  await withScene(body, (r) => {
    assert.deepEqual([r.build("plain").fps, r.build("plain").durations], [10, [100, 100, 100]]);
    assert.deepEqual(aFrames(r, "plain"), [0, 1, 2]);
    assert.deepEqual(aFrames(r, "late"), [1, 2, 0]);
    assert.deepEqual(aFrames(r, "held"), [2, 2, 2]);
    assert.deepEqual(aFrames(r, "slow"), [0, 2, 1]);
    assert.deepEqual(aFrames(r, "fast"), [0, 0, 1, 1, 2, 2]);
    assert.deepEqual(aFrames(r, "s_once"), [0, 1, 2, 2, 2]);
    assert.deepEqual(aFrames(r, "s_pp"), [0, 1, 2, 1]);
  });
});

test("scene: the check reads no look rules on it and no stutter in its still frames; its assets are checked", async () => {
  const body = `sprite("lshape", { w: 6, h: 6 }, line(0, 0, 0, 5, "k"), line(0, 5, 5, 5, "k"), px(1, 4, "k"))\nscene("s", { w: 8, h: 8, frames: 3 }, place("lshape", 4, 4), place("dot", 0, 0))\n`;
  await withScene(body, (r) => {
    const report = checkArt(r);
    assert.equal(report.look.filter((l) => l.asset === "s").length, 0);
    assert.equal(report.warnings.filter((w) => w.asset === "s").length, 0);
    assert.ok(report.look.some((l) => l.asset === "lshape"));
  });
});

test("scene exports: a GIF when it moves; .aseprite with a layer per place(), named by asset", async () => {
  const body = `scene("s", { w: 4, h: 2 }, place("ground", 2, 2), place("a", 0, 0), place("dot", 3, 1), place("dot", 0, 1))\n`;
  await withScene(body, (r) => {
    const files = exportArt(r, { targets: ["gif", "aseprite"], only: ["s"] });
    assert.deepEqual(files.map((f) => f.path), ["assets/s.gif", "assets/s.aseprite"]);
    assert.equal(readGif(files[0].bytes).frames.length, 3);
    const a = readAseprite(files[1].bytes);
    assert.deepEqual(a.layers.map((l) => l.name), ["ground", "a", "dot", "dot 2"]);
    // its palette holds the keys it uses, each named: back to the build's keys
    const asKeys = (px: number[][]) => px.map((f) => f.map((v) => (v === 0 ? 0 : r.keys.indexOf(a.palette[v].name!) + 1)));
    assert.deepEqual(asKeys(aseComposite(a)), r.build("s").frames.map((f) => [...f.data]));
    // hide all but the ground: the ground alone
    assert.deepEqual(asKeys(aseComposite(a, ["a", "dot", "dot 2"]))[0], [...r.build("ground").frames[0].data]);
  });
});

test("dgpx_steps: a scene's pixel goes on into the placed asset, at the frame the clock showed", async () => {
  const body = `scene("s", { w: 3, h: 1 }, place("dot", 2, 0), place("a", 0, 0))\n`;
  const { project } = await load({ "art.dgpx.js": PAL + PARTS + body });
  try {
    const s = tracePixel(project, "s", 2, 2, 0);
    assert.deepEqual(s.writes.map((w) => w.what), ['place("dot", 2, 0)', 'place("a", 0, 0)']);
    assert.deepEqual(s.writes[1].stamp, { name: "a", frame: 2, x: 2, y: 0 });
    assert.equal(s.next?.writes[0].what, 'px(2, 0, "w")');
  } finally {
    project.dispose();
  }
});

test("describe: hidden shares and by what, edge contrast against what is behind, motion, the loop's cut", async () => {
  // the ground behind; a 's' dot almost the ground's color; a 'k' dot that stands out; a over part of the ground
  const body = `sprite("wide", { w: 6, h: 3, pivot: [0, 0] }, rect(0, 0, 6, 3, "g"))
sprite("dot_s", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "s"))
sprite("dot_k", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "k"))
scene("s", { w: 6, h: 3 }, place("wide", 0, 0), place("dot_s", 1, 1), place("dot_k", 4, 1), place("a", 0, 2), place("b", 5, 0))
`;
  await withScene(body, (r) => {
    const d = describeScene(r, "s");
    const by = (n: string) => d.placed.find((p) => p.asset === n)!;
    assert.deepEqual(d.frames, [0, 1, 2]);
    // wide: 18 px; 2 dots, a's one pixel and b's one pixel over it, every frame
    assert.equal(by("wide").hidden, 4 / 18);
    assert.deepEqual(by("wide").behind.map((x) => x.asset).sort(), ["a", "b", "dot_k", "dot_s"]);
    assert.equal(by("wide").edge, undefined);
    assert.ok(by("dot_s").edge!.low === 1 && by("dot_s").edge!.median < 0.01);
    assert.ok(by("dot_k").edge!.low === 0 && by("dot_k").edge!.median > 0.3);
    assert.deepEqual([by("a").frames, by("a").box, by("a").change, by("a").loopCut], [[0, 1, 2], [0, 2, 3, 1], 2, undefined]);
    assert.deepEqual(by("dot_k").change, 0);
    // b has 2 frames in a 3-frame loop: 0 1 0, then the loop goes to 0 where b would go on to 1
    assert.deepEqual(by("b").loopCut, { from: 0, to: 0, expected: 1 });
    const text = sceneText(d).join("\n");
    assert.match(text, /^s: scene 6x3, 5 placed, bottom to top; 3 frames at 10 fps, a 300 ms loop\n/);
    assert.match(text, /dot_s .*edge vs behind: median 0\.00, 100% under 0\.1 \(least 0\.00 vs 'g' at /);
    assert.match(text, /b .*the loop cuts it: frame 0 then 0, not 1/);
    assert.match(text, /a .*frames 0-2; .*moves: 2 px change a frame/);
    assert.match(describeScene(r, "s", 1) && sceneText(describeScene(r, "s", 1)).join("\n"), /frame 1$/m);
    assert.throws(() => describeScene(r, "wide"), (e) => e instanceof DgpxError && /'wide' is not a scene/.test(e.message));
    assert.throws(() => describeScene(r, "s", 3), (e) => e instanceof DgpxError && e.hint === "frames 0 to 2");
  });
});

test("dgpx_describe: the example scene, with locations relative to the work folder", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-describe-"));
  cpSync("examples", path.join(root, "examples"), { recursive: true });
  const text = await describeTool(new Workspace(root), { path: "examples/night_walk.dgpx.js", asset: "night_walk" });
  assert.match(text, /^night_walk: scene 320x180, 4 placed, bottom to top; 4 frames at 6 fps, a 668 ms loop\n/);
  assert.match(text, /\nknight_walk \(examples\/night_walk\.dgpx\.js:10:\d+\) pivot 150,172; box \d+,\d+ \d+x\d+; frames 0-3; edge vs behind: median/);
  // the reference's token budget for an answer of this kind (2.5 characters a token)
  assert.ok(text.length / 2.5 <= 400, `${text.length} chars`);
});
