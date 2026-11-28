// A c.px stays cheap: arguments get a quick look, ops come over as [name, args], and where one was written is read by rerunning
// the function in a second sandbox, only when an error, off-canvas px or a trace needs it: these must still name the line, and the
// drawing must not change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", c: "#ffffff" })
`;
async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const failure = async (art: string) => {
  try {
    await built(art, (r) => r.build("a"));
  } catch (e) {
    if (e instanceof DgpxError) return { message: e.message, loc: e.loc };
    throw e;
  }
  return undefined;
};
const clipped = (r: Renderer) => checkArt(r).warnings.filter((w) => w.rule === "clipped").map((w) => ({ loc: w.loc, message: w.message, frames: w.frames }));
/** The key at (x, y) in each frame of asset a, "." where clear. */
const at = (r: Renderer, x: number, y: number) => r.build("a").frames.map((f) => " kgc"[f.data[y * f.w + x]] ?? ".").join("").replace(/ /g, ".");

test("an op a function drew with a wrong key, or an argument that is no data, is told at the line it was written", async () => {
  const art = (bad: string) => `fx("a", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40] }, (c) => {
  c.px(0, 0, "k")
  if (c.frame === 1) ${bad}
})
`;
  const key = await failure(art(`c.px(1, 1, "Z")`));
  assert.match(key!.message, /^px\(\): argument 3 is "Z", which is not a palette key/);
  assert.match(key!.loc!, /art\.dgpx\.js:5:/);
  const nan = await failure(art(`c.px(0 / 0, 1, "k")`));
  assert.match(nan!.message, /c\.px\(\)\[0\] is NaN; numbers must be finite/);
  assert.match(nan!.loc!, /art\.dgpx\.js:5:/);
});

test("px a function drew off the canvas are told at the line that drew them, once for all its frames", async () => {
  const clips = await built(
    `fx("a", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40] }, (c) => {
  c.px(c.frame, 0, "k")
  c.px(-1, c.frame, "g")
})
`,
    clipped,
  );
  assert.equal(clips.length, 1);
  assert.match(clips[0].loc!, /art\.dgpx\.js:5:/);
  assert.match(clips[0].message, /^2 px drawn outside/);
  assert.deepEqual(clips[0].frames, [0, 1]);
});

test("a function that keeps a count draws as it did: run again elsewhere, its count here doesn't move on", async () => {
  // frame 0 draws off the canvas, so where is read; frame 1 must still draw its k
  const art = `let n = 0
fx("a", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40] }, (c) => {
  n++
  if (n % 2 === 0) c.px(0, 0, "k")
  c.px(-1, 0, "g")
})
`;
  const read = await built(art, (r) => ({ clips: clipped(r), px: at(r, 0, 0) }));
  assert.equal(read.px, ".k");
  // the second sandbox counts from the start too, and draws the same ops: the line
  assert.equal(read.clips.length, 1);
  assert.match(read.clips[0].loc!, /art\.dgpx\.js:7:/);
});

test("run again, a function that draws other ops or args, or fails, is told at the function", async () => {
  // frame 1 draws off the canvas; run again from the start it draws on it: same name, other args, not the line it drew from
  const other = await built(
    `let n = 0
fx("a", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40] }, (c) => {
  n++
  if (n % 2 === 0) c.px(-1, 0, "k")
  else c.px(0, 0, "k")
})
`,
    (r) => ({ clips: clipped(r), px: at(r, 0, 0) }),
  );
  assert.equal(other.px, "k.");
  assert.equal(other.clips.length, 1);
  assert.match(other.clips[0].loc!, /art\.dgpx\.js:4:/);
  // it throws when run again there: told at the function, not a failed build
  const fails = await built(
    `let runs = 0
fx("a", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40] }, (c) => {
  runs++
  if (runs === 1 && c.frame === 1) throw new Error("not twice")
  c.px(c.frame === 1 ? -1 : 0, 0, "k")
})
`,
    (r) => ({ errors: checkArt(r).errors.length, clips: clipped(r) }),
  );
  assert.equal(fails.errors, 0);
  assert.equal(fails.clips.length, 1);
  assert.match(fails.clips[0].loc!, /art\.dgpx\.js:4:/);
});

test("with nothing wrong, a stamp's swap and reline and restrict don't run the function again", async () => {
  const { project } = await load({
    "art.dgpx.js":
      HEAD +
      `sprite("s", { w: 2, h: 1 }, rect(0, 0, 2, 1, "k"))
fx("a", { w: 8, h: 8, pivot: [0, 0], ms: [40, 40] }, (c) => {
  c.stamp("s", 3, 2, { swap: { k: "g" } })
  c.stamp("s", 4, 5, { rot: 30, reline: "k" })
  c.restrict([0, 0, 8, 8], "kgc")
  c.px(c.frame, 7, "c")
})
`,
  });
  try {
    let runs = 0;
    const locate = project.locate.bind(project);
    project.locate = (...a: Parameters<typeof locate>) => (runs++, locate(...a));
    const r = new Renderer(project);
    r.build("a");
    assert.deepEqual(r.clips, []);
    assert.equal(runs, 0);
  } finally {
    project.dispose();
  }
});
