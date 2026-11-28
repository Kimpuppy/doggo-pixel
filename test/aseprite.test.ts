// .aseprite export read back with the test reader: every example's frames, the palette named by keys, a tag per anim,
// the outline on its own layer, RGBA past 255 keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { exportArt } from "../src/output/export.ts";
import { Renderer } from "../src/render/build.ts";
import { loadArt } from "../src/sandbox/loader.ts";
import { aseComposite, readAseprite } from "./codecs.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#1a1424", g: "#8ccf63", G: "#4c8a44", w: "#f4ecd8", r: "#e8705a" })\n`;

async function withRenderer<T>(body: string, use: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": body });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}

/** A file's composite as the build's keys: its palette holds the keys it uses, each named. */
const asKeys = (a: ReturnType<typeof readAseprite>, keys: string[], px: number[][]) => px.map((f) => f.map((v) => (v === 0 ? 0 : keys.indexOf(a.palette[v].name!) + 1)));

test("aseprite: every example asset reads back frame for frame, with its durations", async () => {
  for (const file of ["examples/slime.dgpx.js", "examples/knight_walk.dgpx.js", "examples/icons.dgpx.js", "examples/backdrop.dgpx.js"]) {
    const project = await loadArt(file);
    try {
      const r = new Renderer(project);
      for (const f of exportArt(r, { targets: ["aseprite"] })) {
        const b = r.build(f.path.replace(/^assets\/|\.aseprite$/g, ""));
        const a = readAseprite(f.bytes);
        assert.deepEqual([a.w, a.h, a.depth, a.transparent], [b.w, b.h, 8, 0], f.path);
        assert.deepEqual(asKeys(a, r.keys, aseComposite(a)), b.frames.map((fr) => [...fr.data]), f.path);
        assert.deepEqual(a.frames.map((fr) => fr.ms), b.durations, f.path);
      }
    } finally {
      project.dispose();
    }
  }
});

test("aseprite: the palette is the keys the asset uses, in key order, named, after a clear entry 0", async () => {
  const a = await withRenderer(PAL + `sprite("a", { w: 2, h: 1 }, px(0, 0, "g"), px(1, 0, "r"))\n`, (r) => readAseprite(exportArt(r, { targets: ["aseprite"] })[0].bytes));
  assert.deepEqual(a.palette.map((p) => p.name), [undefined, "g", "r"]);
  assert.deepEqual(a.palette[0].rgba, [0, 0, 0, 0]);
  assert.deepEqual(a.palette[1].rgba, [0x8c, 0xcf, 0x63, 255]);
  assert.deepEqual(a.layers.map((l) => [l.name, l.flags]), [["drawing", 3]]);
  // a sprite has no tag; the cel is cropped to its pixels
  assert.deepEqual(a.tags, []);
  assert.deepEqual(a.frames[0].cels.map((c) => [c.x, c.y, c.w, c.h]), [[0, 0, 2, 1]]);
});

test("aseprite: an anim is one tag with its direction; a one-shot repeats once", async () => {
  const body = PAL + `anim("pp", { fps: 10, dir: "pingpong" }, "g", frame(), frame(px(0, 0, "w")))\nanim("once", { fps: 10, loop: false, dir: "reverse" }, "g", frame(), frame())\n`;
  const tags = await withRenderer(body, (r) => exportArt(r, { targets: ["aseprite"] }).map((f) => readAseprite(f.bytes).tags));
  assert.deepEqual(tags, [[{ from: 0, to: 1, dir: 2, repeat: 0, name: "pp" }], [{ from: 0, to: 1, dir: 1, repeat: 1, name: "once" }]]);
});

test("aseprite: what outline and inline changed is a layer above the drawing; hidden, the drawing is as drawn", async () => {
  const body = PAL + `sprite("o", { w: 3, h: 3, outline: "k", inline: "G" }, rect(0, 0, 3, 3, "g"))\n`;
  await withRenderer(body, (r) => {
    const a = readAseprite(exportArt(r, { targets: ["aseprite"] })[0].bytes);
    const b = r.build("o");
    assert.deepEqual(a.layers.map((l) => l.name), ["drawing", "outline"]);
    assert.deepEqual(asKeys(a, r.keys, aseComposite(a)), [[...b.frames[0].data]]);
    assert.deepEqual(asKeys(a, r.keys, aseComposite(a, ["outline"])), [[...b.bodies[0].pad(1).data]]);
  });
});

test("aseprite: past 255 keys the file is RGBA with the same pixels", async () => {
  const head = `format(1)\nconst P = {}\nfor (let i = 0; i < 300; i++) P[String.fromCodePoint(0x4e00 + i)] = "#" + (i * 50000).toString(16).padStart(6, "0").slice(0, 6)\npal(P)\nconst K = Object.keys(P)\n`;
  const body = head + `sprite("many", { w: 30, h: 10 }, (c) => K.forEach((k, i) => c.px(i % 30, Math.floor(i / 30), k)))\n`;
  await withRenderer(body, (r) => {
    const a = readAseprite(exportArt(r, { targets: ["aseprite"] })[0].bytes);
    const colors = r.colors();
    assert.equal(a.depth, 32);
    assert.equal(a.palette.length, 301);
    assert.deepEqual(aseComposite(a), [[...r.build("many").frames[0].data].map((v) => (v === 0 ? 0 : (colors[v - 1] | 0xff) >>> 0))]);
  });
});
