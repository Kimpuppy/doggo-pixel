// A veil in a tracksOnly sheet also comes as a layer for the game's own background: its steps in colours with alpha, on cues of their
// own that go first. mix: the step's colour, its share as alpha; light: gain x strength x colour (dst + dst x it); a light's shine:
// add x (strength - from) x colour (dst + it). The veil's layer option says how the background answers; it changes no key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { exportArt } from "../src/output/export.ts";
import { decodePng, encodePng } from "../src/output/png.ts";
import { verifyFile, verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Raster } from "../src/render/raster.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", a: "#404040", w: "#ffffff", t: "#111111", u: "#222222", v: "#333333", z: "#00ff00" })
`;
// a wall 4x1 over the left half of a 4x2 canvas's top row; the veil's picture covers the whole canvas, so half of it lies on nothing
const ART = `sprite("wall", { w: 4, h: 2, pivot: [0, 0] }, rect(0, 0, 4, 1, "a"))
anim("glow", { w: 4, h: 2, pivot: [0, 0], loop: false }, frame({ ms: 40 }, rect(0, 0, 4, 2, "t")), frame({ ms: 40 }, rect(0, 0, 2, 2, "u"), rect(2, 0, 2, 2, "v")))
`;
const scene = (veil: string, more = "") => ART + more + `anim("s", { w: 4, h: 2, pivot: [0, 0], tracks: [{ asset: "wall", until: 80 }, { asset: "glow", x: 0, y: 0, veil: ${veil} }] })\nsheet("cues", ["s"], { tracksOnly: true })\n`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toByte = (v: number) => Math.round(255 * (Math.min(1, v) <= 0.0031308 ? Math.min(1, v) * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));
/** A colour #rrggbb in linear light. */
const linear = (hex: string) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

/** The sheet packed and read back: its cues, the layer cells' RGBA per frame (from the PNG), and what reading it back finds wrong. */
const exported = (r: Renderer) => {
  const { image, json, extra } = packSheet(r.project.sheets.get("cues")!, r, 32);
  const png = decodePng(encodePng(image, [...r.colors(), ...extra]));
  const cells = (asset: string) =>
    json.animations.find((a) => a.name === asset)!.frames.map((i) => {
      const f = json.frames[i];
      return Array.from({ length: f.w * f.h }, (_, n) => [...png.data.subarray(((f.y + Math.floor(n / f.w)) * png.w + f.x + (n % f.w)) * 4, ((f.y + Math.floor(n / f.w)) * png.w + f.x + (n % f.w)) * 4 + 4)]);
    });
  return { cues: json.animations.find((a) => a.name === "s")!.cues!, cells, problems: verifySheet(r, "cues", json, encodePng(image, [...r.colors(), ...extra])) };
};

test("a mix veil's layer: the veil's colour with each step's share as alpha, all over its picture, a cue before every other", async () => {
  await built(scene(`{ mix: "#204060", steps: { t: 0.25, u: 0.5, v: 1 } }`), (r) => {
    const { cues, cells, problems } = exported(r);
    assert.deepEqual(problems, []);
    assert.deepEqual(cues.map((c) => [c.asset, c.layer]), [["s#1.layer", "mix"], ["wall", undefined], ["s#1.veil", undefined]]);
    const rgb = [0x20, 0x40, 0x60];
    // the whole 4x2 picture, the half that lies on nothing too
    assert.deepEqual(cells("s#1.layer"), [Array(8).fill([...rgb, 64]), [[...rgb, 128], [...rgb, 128], [...rgb, 255], [...rgb, 255], [...rgb, 128], [...rgb, 128], [...rgb, 255], [...rgb, 255]]]);
  });
  // a background that answers with gain 2: the shares doubled, up to whole
  await built(scene(`{ mix: "#204060", steps: { t: 0.25, u: 0.5, v: 1 }, layer: { gain: 2 } }`), (r) => {
    const { cells, problems } = exported(r);
    assert.deepEqual(problems, []);
    assert.deepEqual(cells("s#1.layer")[0][0], [0x20, 0x40, 0x60, 128]);
    assert.deepEqual(cells("s#1.layer")[1][0], [0x20, 0x40, 0x60, 255]);
  });
});

test("a light veil's layer: gain x strength x colour, and its shine as a layer of its own after it, where a step is past from", async () => {
  const LIGHT = "#ffb070";
  await built(scene(`{ light: "${LIGHT}", steps: { t: 0.1, u: 0.4, v: 2 }, layer: { gain: 2, add: 0.5, from: 0.2 } }`), (r) => {
    const { cues, cells, problems } = exported(r);
    assert.deepEqual(problems, []);
    assert.deepEqual(cues.map((c) => [c.asset, c.layer]), [["s#1.layer", "light"], ["s#1.shine", "add"], ["wall", undefined], ["s#1.veil", undefined]]);
    const c = linear(LIGHT);
    const lit = (s: number) => [...c.map((x) => toByte(2 * s * x)), 255];
    const shine = (s: number) => [...c.map((x) => toByte(0.5 * (s - 0.2) * x)), 255];
    const [layer0, layer1] = cells("s#1.layer");
    assert.deepEqual(layer0, Array(8).fill(lit(0.1)));
    assert.deepEqual(layer1, [lit(0.4), lit(0.4), lit(2), lit(2), lit(0.4), lit(0.4), lit(2), lit(2)]);
    // t (0.1) is not past from: the first frame has no shine, so the shine's cue starts at 40
    assert.deepEqual(cues[1].at, 40);
    assert.deepEqual(cells("s#1.shine"), [[shine(0.4), shine(0.4), shine(2), shine(2), shine(0.4), shine(0.4), shine(2), shine(2)]]);
  });
});

test("the layer option changes no key and no frame; it is checked as by's answers are", async () => {
  const VEIL = `light: "#ffb070", steps: { t: 0.1, u: 0.4, v: 2 }, by: { a: { gain: 3 } }`;
  const plain = await built(scene(`{ ${VEIL} }`), (r) => ({ keys: r.keys.length, frames: r.build("s").frames.map((f) => [...f.data]) }));
  const told = await built(scene(`{ ${VEIL}, layer: { gain: 2, add: 0.5 } }`), (r) => ({ keys: r.keys.length, frames: r.build("s").frames.map((f) => [...f.data]) }));
  assert.deepEqual(told, plain);
  // the same veil with and without it, at once: one set of keys
  const both = await built(ART + `anim("s", { w: 4, h: 2, pivot: [0, 0], tracks: [{ asset: "wall", until: 80 }, { asset: "glow", x: 0, y: 0, veil: { ${VEIL} } }, { asset: "glow", x: 0, y: 0, veil: { ${VEIL}, layer: { gain: 2 } } }] })\n`, (r) => r.keys.length);
  const twice = await built(ART + `anim("s", { w: 4, h: 2, pivot: [0, 0], tracks: [{ asset: "wall", until: 80 }, { asset: "glow", x: 0, y: 0, veil: { ${VEIL} } }, { asset: "glow", x: 0, y: 0, veil: { ${VEIL} } }] })\n`, (r) => r.keys.length);
  assert.equal(both, twice);
  await assert.rejects(built(scene(`{ mix: "#204060", steps: { t: 0.5 }, layer: { add: 1 } }`), (r) => r.build("s")), /layer is .*it is \{ gain \}/);
  await assert.rejects(built(scene(`{ ${VEIL}, layer: { gain: -1 } }`), (r) => r.build("s")), /layer: gain is -1/);
});

test("a layer's order is below every other cue's; a layer that changes nothing is not sent; fx-left sees a veil still lying", async () => {
  await built(scene(`{ light: "#ffb070", steps: { t: 0.1, u: 0.4, v: 2 }, layer: { gain: 2, add: 0.5, from: 0.2 } }`), (r) => {
    const { cues } = exported(r);
    const orders = cues.map((c) => c.order);
    // the light's, then its shine's, both under the wall (the body) and the veil's own cue
    assert.deepEqual(orders.slice(0, 2), [Math.min(...orders.slice(2)) - 2, Math.min(...orders.slice(2)) - 1]);
  });
  for (const veil of [`{ mix: "#204060", steps: { t: 0.25, u: 0.5, v: 1 }, layer: { gain: 0 } }`, `{ light: "#ffb070", steps: { t: 0.1, u: 0.4, v: 2 }, layer: { gain: 0 } }`]) {
    await built(scene(veil), (r) => assert.deepEqual(exported(r).cues.filter((c) => c.layer), [], veil));
  }
  // the veil lies on nothing in its last frame (the wall is gone then): nothing in the merged frame, but its layer is held
  // (fx-left reads effects: the glow as an fx) half of it lies on the wall, half on nothing: 4 px changed, 8 px of layer
  const left = ART + `sprite("half", { w: 4, h: 2, pivot: [0, 0] }, rect(0, 0, 2, 2, "a"))
fx("glowfx", { w: 4, h: 2, pivot: [0, 0], ms: [40, 40] }, (c) => (c.t < 40 ? c.rect(0, 0, 4, 2, "t") : c.rect(0, 0, 4, 2, "u")))
anim("end", { w: 4, h: 2, pivot: [0, 0], loop: false, tracks: [{ asset: "half", until: 80 }, { asset: "glowfx", x: 0, y: 0, veil: { mix: "#204060", steps: { t: 0.25, u: 0.5 } } }] })\n`;
  await built(left, (r) => assert.deepEqual(r.build("end").ending?.left?.map((l) => [l.asset, l.px]), [["glowfx", 8]]));
});

test("exported with its normal map, a sheet with layers reads back right, and the PNG keeps each layer colour's alpha", async () => {
  await built(scene(`{ mix: "#204060", steps: { t: 0.25, u: 0.5, v: 1 } }`), (r) => {
    const files = exportArt(r, { targets: ["sheet", "normal"], only: ["cues"] });
    const byPath = new Map(files.map((f) => [f.path, f.bytes]));
    for (const f of files) assert.deepEqual(verifyFile(r, f, f.bytes, (p) => byPath.get(p), {}), [], f.path);
    const png = decodePng(byPath.get("cues.png")!);
    const alphas = new Set<number>();
    for (let i = 3; i < png.data.length; i += 4) alphas.add(png.data[i]);
    assert.deepEqual([...alphas].sort((x, y) => x - y), [0, 64, 128, 255]);
  });
  // colours that are all whole stay as they were: only clear in tRNS
  const r = new Raster(2, 1);
  r.set(0, 0, 1);
  const bytes = encodePng(r, [0xff0000ff, 0x00ff00ff]);
  assert.equal(Buffer.from(bytes).indexOf("tRNS") > 0, true);
  assert.deepEqual([...decodePng(bytes).data], [255, 0, 0, 255, 0, 0, 0, 0]);
  // over 255 colours the PNG is RGBA, and a colour's alpha goes in it too
  const many = Array.from({ length: 300 }, (_, i) => ((i << 8) | 0xff) >>> 0);
  many[299] = 0x12345680;
  const wide = new Raster(2, 1);
  wide.set(0, 0, 300);
  wide.set(1, 0, 1);
  assert.deepEqual([...decodePng(encodePng(wide, many)).data], [0x12, 0x34, 0x56, 0x80, 0, 0, 0, 255]);
});
