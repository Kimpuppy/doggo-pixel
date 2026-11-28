// A track's fadeOn: "canvas" lays the fade's dither on the canvas (two copies an odd px apart thin out the same px);
// duplicate-frame and pivot-clear leave an anim that draws nothing and goes out only in tracksOnly sheets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", r: "#cc3333" })
sprite("blk", { w: 8, h: 4, pivot: [0, 0] }, rect(0, 0, 8, 4, "g"))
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

const copies = (on: string, x2: number) =>
  `anim("t", { w: 16, h: 4, tracks: [{ asset: "blk", x: 2, y: 0, until: 80, fade: 0.5${on} }, { asset: "blk", x: ${x2}, y: 0, until: 80, fade: 0.5${on} }] })\n`;
/** How many of the px where both copies lie (x from 3 to 9) are drawn. */
const overlap = (b: ReturnType<Renderer["build"]>) => {
  let n = 0;
  for (let y = 0; y < 4; y++) for (let x = 3; x < 10; x++) if (b.frames[0].data[y * 16 + x] !== 0) n++;
  return n;
};

test("fadeOn: canvas lays the fade's dither on the canvas, so two copies an odd px apart thin out the same px", async () => {
  // by the picture's own dither each fills the other's gaps: all 28 px where they overlap are drawn; on the canvas, half of them
  assert.equal(await built(copies("", 3), "t", overlap), 28);
  assert.equal(await built(copies(', fadeOn: "canvas"', 3), "t", overlap), 14);
  assert.equal(await built(copies(', fadeOn: "picture"', 3), "t", overlap), 28);
  // at a place 4 px apart the two dithers agree, so a copy there comes out as before
  const one = (on: string) => `anim("t", { w: 16, h: 4, tracks: [{ asset: "blk", x: 4, y: 0, until: 80, fade: 0.5${on} }] })\n`;
  const frames = (b: ReturnType<Renderer["build"]>) => b.frames.map((f) => [...f.data]);
  assert.deepEqual(await built(one(', fadeOn: "canvas"'), "t", frames), await built(one(""), "t", frames));
  // an as step's own fade follows it too
  const stepped = (on: string) => `anim("t", { w: 16, h: 4, tracks: [{ asset: "blk", x: 2, y: 0, until: 80, as: [["r", 80, 0.5]]${on} }, { asset: "blk", x: 3, y: 0, until: 80, as: [["r", 80, 0.5]]${on} }] })\n`;
  assert.equal(await built(stepped(""), "t", overlap), 28);
  assert.equal(await built(stepped(', fadeOn: "canvas"'), "t", overlap), 14);
});

test("fadeOn: a tracksOnly sheet bakes it as it was drawn where the track first was", async () => {
  await built(`anim("t", { w: 16, h: 4, tracks: [{ asset: "blk", x: 3, y: 0, until: 80, fade: 0.5, fadeOn: "canvas" }] })\n`, "t", (b) => {
    const made = b.cues!.find((c) => c.cue.made)!;
    const baked = made.picture().frames[0];
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) assert.equal(baked.data[y * 8 + x], b.frames[0].data[y * 16 + x + 3], `${x},${y}`);
  });
});

test("fadeOn: what is neither picture nor canvas is told", async () => {
  const { project } = await load({ "art.dgpx.js": HEAD + `anim("t", { w: 16, h: 4, tracks: [{ asset: "blk", x: 2, y: 0, until: 80, fade: 0.5, fadeOn: "edge" }] })\n` });
  try {
    assert.throws(() => new Renderer(project).build("t"), (e: unknown) => e instanceof DgpxError && /fadeOn is "edge"; it is "picture" .* or "canvas"/.test(e.message));
  } finally {
    project.dispose();
  }
});

test("an anim of tracks that draws nothing and is in tracksOnly sheets only: duplicate-frame and pivot-clear leave it be", async () => {
  // a veil over nothing, and a plain track that draws nothing but keeps its two frames apart with a hit
  const CLIP = `fx("pulse", { w: 16, h: 4, pivot: [8, 2], ms: [40, 40] }, (c) => c.rect(c.frame * 2, 0, 4, 4, "k"))
fx("beat", { w: 16, h: 4, pivot: [8, 2], ms: [40, 40], hits: [{ frame: 1, freeze: 40 }] }, (c) => {})
anim("v", { w: 16, h: 4, pivot: [8, 2], tracks: [{ asset: "pulse", veil: { mix: "#000000", steps: { k: 0.5 } } }, "beat"] })
`;
  const told = async (sheets: string) => {
    const { project } = await load({ "art.dgpx.js": HEAD + CLIP + sheets });
    try {
      const r = checkArt(new Renderer(project));
      return [...r.warnings, ...r.look].filter((e) => e.asset === "v" && (e.rule === "duplicate-frame" || e.rule === "pivot-clear")).map((e) => e.rule).sort();
    } finally {
      project.dispose();
    }
  };
  assert.deepEqual(await told(`sheet("layers", ["v"], { tracksOnly: true })\n`), []);
  // in a sheet of frames too, or in none: told as before
  assert.deepEqual(await told(`sheet("layers", ["v"], { tracksOnly: true })\nsheet("cells", ["v"])\n`), ["duplicate-frame", "pivot-clear"]);
  assert.deepEqual(await told(""), ["duplicate-frame", "pivot-clear"]);
});
