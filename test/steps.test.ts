// dgpx_steps: a pixel's story through every pipeline stage, on small files, one test per way a pixel comes to be: drawn over,
// mirrored, shaded after, swapped, reduced, outlined, stamped from a part (flipped), taken from a base, turned or flipped with the
// asset.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DgpxError } from "../src/core/errors.ts";
import { stepsTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { Renderer } from "../src/render/build.ts";
import { type PixelStory, storyText, tracePixel } from "../src/render/trace.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)\npal({ k: "#000000", d: "#303030", g: "#80c060", G: "#408030", w: "#ffffff", r: "#e05050", R: "#802020" })\nramps("kGg", "kRr")\n`;

async function story(body: string, asset: string, x: number, y: number, frame = 0): Promise<{ s: PixelStory; text: string }> {
  const { project } = await load({ "art.dgpx.js": HEAD + body });
  try {
    const s = tracePixel(project, asset, frame, x, y);
    return { s, text: storyText(s, new Renderer(project).keys).join("\n") };
  } finally {
    project.dispose();
  }
}

const what = (s: PixelStory) => s.writes.map((w) => [w.loc.replace(/^.*art\.dgpx\.js/, ""), w.what, w.value]);

test("steps: every write in order, the last shows; a grid names its row and column", async () => {
  const { s, text } = await story(`sprite("a", { w: 4, h: 3 },\n  "gggg\\ngGgg\\ngggg",\n  rect(0, 1, 2, 1, "w"),\n  px(1, 1, "r"))\n`, "a", 1, 1);
  // a grid string's place is the call that took it
  assert.deepEqual(what(s).map(([loc, w]) => [loc, w]), [[":4:7", "grid"], [":6:7", 'rect(0, 1, 2, 1, "w")'], [":7:5", 'px(1, 1, "r")']]);
  assert.equal(s.shown, 2);
  assert.match(text, /^a frame 0 at \(1, 1\) shows 'r'\n  art\.dgpx\.js:4:7 grid row 2, column 2 wrote 'G'\n/);
  assert.match(text, /px\(1, 1, "r"\) wrote 'r'  <- shows$/);
});

test("steps: a pixel mx copies is traced to its source; after: draws on top of the copy", async () => {
  const body = `sprite("m", { w: 4, h: 1, mx: true, after: [shade([3, 0, 1, 1])] }, px(0, 0, "g"))\n`;
  const { s, text } = await story(body, "m", 3, 0);
  assert.deepEqual([s.drawn, s.source], [[3, 0], [0, 0]]);
  // g is index 3, G (a shade down its ramp kGg) 4
  assert.deepEqual(s.writes.map((w) => [w.stage, w.value]), [["items", 3], ["after", 4]]);
  assert.match(text, /mirrored from \(0, 0\)/);
  assert.match(text, /shade\(\[3,0,1,1\]\) \(after:\) wrote 'G'  <- shows/);
});

test("steps: swap and reduce after the drawing; an outline's pixel says so", async () => {
  const body = `sprite("a", { w: 3, h: 1, outline: "k" }, px(1, 0, "g"))\nsprite("b", { base: "a", swap: { g: "r" } })\nsprite("c", { w: 2, h: 1, reduce: 1 }, px(0, 0, "g"), px(1, 0, "G"))\n`;
  // the 3x1 drawing sits at (1, 1) in its 5x3 frame: (1, 1) is its clear corner, (2, 0) the ring above the g
  const outline = await story(body, "a", 2, 0);
  assert.deepEqual(outline.s.later, [{ kind: "outline", from: 0, to: 1 }]);
  assert.equal(outline.s.drawn, undefined);
  assert.equal((await story(body, "a", 1, 1)).s.writes.length, 0);
  const swapped = await story(body, "b", 2, 1);
  assert.deepEqual(swapped.s.later, [{ kind: "swap", from: 3, to: 6 }]);
  assert.equal(swapped.s.next?.asset, "a");
  assert.match(swapped.text, /starts as 'g' from the base\n  nothing draws here: it is the base's\n  then swap 'g' -> 'r'\n  a frame 0 at \(2, 1\) shows 'g'/);
  const reduced = await story(body, "c", 1, 0);
  assert.deepEqual(reduced.s.later.map((l) => l.kind), ["reduce"]);
});

test("steps: a stamped pixel continues into the part, at the part's own coordinates (before the stamp's flip)", async () => {
  // a flipped stamp flips its pivot too: [0, 0] becomes [3, 0], so stamping at x 4 covers x 1 to 3
  const body = `sprite("_p", { w: 3, h: 1, pivot: [0, 0] }, px(0, 0, "w"), px(2, 0, "r"))\nsprite("s", { w: 5, h: 1 }, stamp("_p", 4, 0, { flip: "x" }))\n`;
  const { s, text } = await story(body, "s", 1, 0);
  assert.deepEqual(s.writes[0].stamp, { name: "_p", frame: 0, x: 2, y: 0 });
  assert.equal(s.next?.value, 6);
  assert.match(text, /from _p at \(2, 0\)  <- shows\n  _p frame 0 at \(2, 0\) shows 'r'\n    art\.dgpx\.js:4:\d+ px\(2, 0, "r"\) wrote 'r'  <- shows/);
});

test("steps: a turned and flipped asset maps the frame's pixel back to where it was drawn", async () => {
  // drawn 3 wide and 2 high, flipped across x, then turned a quarter (flip runs before rot)
  const body = `sprite("t", { w: 3, h: 2, flip: "x", rot: 90 }, px(0, 0, "r"))\n`;
  const { project } = await load({ "art.dgpx.js": HEAD + body });
  try {
    const frame = new Renderer(project).build("t").frames[0];
    const at = [...frame.data].indexOf(6);
    const s = tracePixel(project, "t", 0, at % frame.w, Math.floor(at / frame.w));
    assert.deepEqual(s.drawn, [0, 0]);
    assert.equal(s.writes[0].what, 'px(0, 0, "r")');
  } finally {
    project.dispose();
  }
});

test("steps: function items name the op they ran; a frame() patch is one more write", async () => {
  const body = `anim("a", { w: 2, h: 1, frames: 2 }, (c) => { c.px(0, 0, "g") }, frame(), frame(px(0, 0, "w")))\n`;
  assert.deepEqual(what((await story(body, "a", 0, 0, 0)).s).map(([, w]) => w), ['px(0, 0, "g")']);
  assert.deepEqual(what((await story(body, "a", 0, 0, 1)).s).map(([, w]) => w), ['px(0, 0, "g")', 'px(0, 0, "w")']);
});

test("steps: a pixel outside the frame, or a frame the asset hasn't, is an option error", async () => {
  const { project } = await load({ "art.dgpx.js": HEAD + `sprite("a", { w: 2, h: 2 }, px(0, 0, "g"))\n` });
  try {
    assert.throws(() => tracePixel(project, "a", 0, 2, 0), (e) => e instanceof DgpxError && /\(2, 0\) is not in 'a' \(2x2\)/.test(e.message));
    assert.throws(() => tracePixel(project, "a", 1, 0, 0), (e) => e instanceof DgpxError && e.hint === "frames 0 to 0");
  } finally {
    project.dispose();
  }
});

test("dgpx_steps: on an example, with locations relative to the work folder", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-steps-"));
  cpSync("examples", path.join(root, "examples"), { recursive: true });
  const text = await stepsTool(new Workspace(root), { path: "examples/knight_walk.dgpx.js", asset: "knight_walk_red", x: 16, y: 9 });
  assert.match(text, /^knight_walk_red frame 0 at \(16, 9\) shows 'm'\n/);
  assert.match(text, /examples\/knight_walk\.dgpx\.js:\d+:\d+ stamp\("_head", 10, 6\) wrote 'm', from _head at \(5, 2\)  <- shows/);
  assert.match(text, /_head frame 0 at \(5, 2\) shows 'm'\n\s+examples\/knight_walk\.dgpx\.js:\d+:\d+ grid row 3, column 6 wrote 'm'  <- shows$/);
});

test("a merged frame of tracks goes on into the track that drew the pixel, and a pose() into its split's layer", async () => {
  const body = `sprite("fig", \`
  .k.
  kgk
  .k.\`)
split("fig", { base: "fig" }, { all: { rect: [0, 0, 3, 3] } })
anim("body", { w: 3, h: 3 }, frame({ ms: 100 }, pose("fig", 1, 1)), frame({ ms: 100 }, pose("fig", 1, 1, { all: [0, 1] })))
sprite("dot", { w: 3, h: 3 }, px(1, 0, "r"))
anim("both", { tracks: ["body", { asset: "dot", follow: "all" }] })
`;
  // frame 0: the body's pose drew it, from the split's layer fig_all, which has it from the split
  const a = await story(body, "both", 1, 1);
  assert.deepEqual([a.s.writes.map((w) => w.what), a.s.next?.asset, a.s.next?.next?.asset, a.s.next?.next?.start?.from], [["track 'body' frame 0"], "body", "fig_all", "split"]);
  // frame 1: the body moved down 1, and the dot with it, over the body's outline
  const b = await story(body, "both", 1, 1, 1);
  assert.deepEqual(b.s.writes.map((w) => [w.what, w.stamp]), [
    ["track 'body' frame 1", { name: "body", frame: 1, x: 1, y: 1 }],
    ["track 'dot' frame 0, following 'all' by 0,1", { name: "dot", frame: 0, x: 1, y: 0 }],
  ]);
  assert.match(b.text, /track 'dot' frame 0, following 'all' by 0,1 wrote 'r', from dot at \(1, 0\)  <- shows/);
});
