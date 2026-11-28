// A track's veil: it paints no colour; what is beneath goes through a table, a key of its own for each key at each step.
import { test } from "node:test";
import assert from "node:assert/strict";
import { toHex } from "../src/core/color.ts";
import { DgpxError } from "../src/core/errors.ts";
import { exportArt } from "../src/output/export.ts";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { tracePixel } from "../src/render/trace.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", a: "#404040", w: "#ffffff", G: "#ff0000", t: "#111111", u: "#222222", z: "#00ff00" })
`;
// four px to lie on, and a picture over them all
const WALL = `sprite("wall", { w: 4, h: 1, pivot: [0, 0] }, px(0, 0, "k"), px(1, 0, "a"), px(2, 0, "w"), px(3, 0, "G"))
sprite("even", { w: 4, h: 1, pivot: [0, 0] }, rect(0, 0, 4, 1, "t"))
`;
const over = (veil: string, picture = "even") => WALL + `anim("t", { w: 4, h: 1, tracks: ["wall", { asset: "${picture}", at: 0, until: 50, x: 0, y: 0, veil: ${veil} }] })\n`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const shown = (r: Renderer, name = "t", frame = 0, palette?: string) => {
  const colors = r.colors(palette);
  return [...r.build(name).frames[frame].data].map((v) => (v ? toHex(colors[v - 1]) : "clear"));
};
const fails = (art: string, message: RegExp) => assert.rejects(built(art, (r) => r.build("t")), (e: unknown) => e instanceof DgpxError && message.test(e.message));

test("a mix: what is beneath shows through, in keys of its own after the file's; the anim is an effect", async () => {
  await built(over(`{ mix: "#ffffff", steps: { t: 0.5 } }`), (r) => {
    assert.deepEqual(shown(r), ["#bcbcbc", "#c0c0c0", "#ffffff", "#ffbcbc"]);
    assert.equal(r.fileKeys.length, 7);
    assert.equal(r.keys.length, 14);
    assert.equal(new Set(r.keys).size, 14, "each has a name of its own");
    assert.ok(r.keys.every((k) => k.length === 1), "one character each, as a frame's rows need");
    const b = r.build("t");
    assert.ok(b.frames[0].data.every((v) => v > 7 && v <= 14), "each px is a key the veil made");
    assert.equal(b.fx, true);
    assert.equal(r.colors().length, r.keys.length);
  });
});

test("a key's answer: gain scales the mix, and 0 leaves the very key", async () => {
  await built(over(`{ mix: "#ffffff", steps: { t: 0.5 }, by: { G: { gain: 0 }, k: { gain: 0.5 } } }`), (r) => {
    const b = r.build("t");
    assert.equal(b.frames[0].data[3], r.keys.indexOf("G") + 1);
    assert.deepEqual(shown(r).slice(0, 2), ["#898989", "#c0c0c0"]);
  });
});

test("a step can take a colour of its own: it mixes that one in, the other steps the veil's", async () => {
  const UNDER = `sprite("u4", { w: 4, h: 1, pivot: [0, 0] }, rect(0, 0, 4, 1, "u"))
`;
  const own = await built(UNDER + over(`{ mix: "#ffffff", steps: { t: 0.5, u: [0.5, "#000000"] } }`, "u4"), (r) => shown(r));
  const black = await built(UNDER + over(`{ mix: "#000000", steps: { u: 0.5 } }`, "u4"), (r) => shown(r));
  assert.deepEqual(own, black);
  assert.deepEqual(await built(over(`{ mix: "#ffffff", steps: { t: 0.5, u: [0.5, "#000000"] } }`), (r) => shown(r)), ["#bcbcbc", "#c0c0c0", "#ffffff", "#ffbcbc"]);
  // a light's step too
  const lit = await built(UNDER + over(`{ light: "#000000", steps: { u: [1, "#ffffff"] } }`, "u4"), (r) => shown(r));
  assert.deepEqual(lit, await built(UNDER + over(`{ light: "#ffffff", steps: { u: 1 } }`, "u4"), (r) => shown(r)));
});

test("a key its steps don't name is drawn as it is, and nothing beneath stays nothing", async () => {
  const art = `sprite("wall", { w: 3, h: 1, pivot: [0, 0] }, px(0, 0, "k"), px(1, 0, "k"))
sprite("marks", { w: 3, h: 1, pivot: [0, 0] }, px(0, 0, "t"), px(1, 0, "z"), px(2, 0, "t"))
anim("t", { w: 3, h: 1, tracks: ["wall", { asset: "marks", at: 0, until: 50, x: 0, y: 0, veil: { mix: "#ffffff", steps: { t: 0.5 } } }] })\n`;
  await built(art, (r) => assert.deepEqual(shown(r), ["#bcbcbc", "#00ff00", "clear"]));
});

test("a light: each key by its gain, with add from its strength from up; what doesn't answer stays", async () => {
  await built(over(`{ light: "#ffffff", steps: { t: 1 }, by: { G: { gain: 0 } } }`), (r) => {
    // a is 0.0513 in linear light, and doubles; black stays black, white can't go up
    assert.deepEqual(shown(r), ["#000000", "#5a5a5a", "#ffffff", "#ff0000"]);
    assert.equal(r.build("t").frames[0].data[3], r.keys.indexOf("G") + 1);
  });
  const art = WALL + `sprite("two", { w: 2, h: 1, pivot: [0, 0] }, px(0, 0, "t"), px(1, 0, "u"))
anim("t", { w: 4, h: 1, tracks: ["wall", { asset: "two", at: 0, until: 50, x: 0, y: 0, veil: { light: "#ffffff", steps: { t: 0.25, u: 0.75 }, by: { ka: { gain: 0, add: 0.5, from: 0.5 } } } }] })\n`;
  await built(art, (r) => {
    // below from it gives nothing back; at 0.75 it gives 0.5 x 0.25 on top of its own
    assert.deepEqual(shown(r).slice(0, 2), ["#000000", "#757575"]);
  });
});

test("palettes(): a veil's keys work their colours out from that palette", async () => {
  const art = `palettes({ night: { k: "#000000", a: "#000000", w: "#ffffff", G: "#0000ff", t: "#111111", u: "#222222", z: "#00ff00" } })\n` + over(`{ mix: "#ffffff", steps: { t: 0.5 } }`);
  await built(art, (r) => {
    assert.deepEqual(shown(r, "t", 0, "night"), ["#bcbcbc", "#bcbcbc", "#ffffff", "#bcbcff"]);
    assert.deepEqual(shown(r), ["#bcbcbc", "#c0c0c0", "#ffffff", "#ffbcbc"]);
    const index = r.build("t").frames[0].data;
    assert.notEqual(index[0], index[1], "the same keys in every palette");
  });
});

test("in one anim a veil lies on what an earlier one made; from another anim it says so", async () => {
  const two = WALL + `anim("t", { w: 4, h: 1, tracks: ["wall",
    { asset: "even", at: 0, until: 50, x: 0, y: 0, veil: { mix: "#ffffff", steps: { t: 0.5 } } },
    { asset: "even", at: 0, until: 50, x: 0, y: 0, veil: { mix: "#000000", steps: { t: 0.5 } } }] })\n`;
  await built(two, (r) => assert.deepEqual(shown(r).slice(0, 1), ["#898989"]));
  const nested = WALL + `anim("inner", { w: 4, h: 1, tracks: ["wall", { asset: "even", at: 0, until: 50, x: 0, y: 0, veil: { mix: "#ffffff", steps: { t: 0.5 } } }] })
anim("t", { w: 4, h: 1, tracks: ["inner", { asset: "even", at: 0, until: 50, x: 0, y: 0, veil: { mix: "#000000", steps: { t: 0.5 } } }] })\n`;
  await fails(nested, /its veil lies on a key it has no place for/);
});

test("an index never depends on what was built first", async () => {
  const art = over(`{ mix: "#ffffff", steps: { t: 0.5 } }`) + `anim("t2", { w: 4, h: 1, tracks: ["wall", { asset: "even", at: 0, until: 50, x: 0, y: 0, veil: { light: "#ff8000", steps: { t: 0.5 } } }] })\n`;
  const order = async (names: string[]) => built(art, (r) => Object.fromEntries(names.map((n) => [n, [...r.build(n).frames[0].data]])));
  assert.deepEqual(await order(["t", "t2"]), await order(["t2", "t"]));
});

test("any fx can be its picture: a burst in its keys lets what is behind show", async () => {
  const art = WALL + `fx("smoke", { w: 4, h: 1, pivot: [0, 0], ms: [40, 40] }, burst({ n: 1, from: [1, 0], speed: 0, life: [70, 70], draw: "dot", keys: "t" }))
anim("t", { w: 4, h: 1, tracks: ["wall", { asset: "smoke", x: 0, y: 0, veil: { mix: "#ffffff", steps: { t: 0.5 } } }] })\n`;
  await built(art, (r) => assert.deepEqual(shown(r), ["#000000", "#c0c0c0", "#ffffff", "#ff0000"]));
});

test("dgpx_steps: a veiled pixel tells what the veil made of it", async () => {
  const { project } = await load({ "art.dgpx.js": HEAD + over(`{ mix: "#ffffff", steps: { t: 0.5 } }`) });
  try {
    const story = tracePixel(project, "t", 0, 1, 0);
    assert.equal(story.value, new Renderer(project).build("t").frames[0].data[1]);
    assert.equal(story.writes.at(-1)!.value, story.value);
  } finally {
    project.dispose();
  }
});

test("written out: a picture stays indexed however many keys veils made, as it holds the ones it uses", async () => {
  // 40 veils: more than 255 keys in all
  const art = WALL + `for (let i = 0; i < 40; i++) anim("t" + i, { w: 4, h: 1, tracks: ["wall", { asset: "even", at: 0, until: 50, x: 0, y: 0, veil: { mix: "#ffffff", steps: { t: (i + 1) / 50 } } }] })\n`;
  await built(art, (r) => {
    assert.equal(r.keys.length, 7 + 40 * 7);
    const files = exportArt(r, { targets: ["png"], only: ["wall", "t0"] });
    const colourType = (name: string) => files.find((f) => f.path === `assets/${name}.png`)!.bytes[25];
    assert.equal(colourType("wall"), 3, "indexed");
    // a veil's own keys too: its few colours, not all 287
    assert.equal(colourType("t0"), 3, "indexed");
  });
  const small = over(`{ mix: "#ffffff", steps: { t: 0.5 } }`);
  await built(small, (r) => {
    const files = exportArt(r, { targets: ["png"], only: ["t"] });
    assert.equal(files[0].bytes[25], 3, "indexed while the palette holds them all");
  });
});

test("in a tracksOnly sheet a veil is only what it changed; played back, it is the merged frames", async () => {
  const art = WALL + `anim("body", { w: 4, h: 1, pivot: [0, 0], loop: false }, frame({ ms: 60 }, rect(0, 0, 4, 1, "a")), frame({ ms: 60 }, rect(1, 0, 3, 1, "w")))
anim("t", { tracks: ["body", { asset: "even", at: 30, x: 0, y: 0, veil: { mix: "#ffffff", steps: { t: 0.5 } } }] })
sheet("s", ["t"], { tracksOnly: true })\n`;
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    const r = new Renderer(project);
    const { image, json, extra } = packSheet(project.sheets.get("s")!, r, 32);
    const t = json.animations.find((a) => a.name === "t")!;
    // its layer for a game's background goes first
    assert.deepEqual(t.cues!.map((c) => c.asset), ["t#1.layer", "body", "t#1.veil"]);
    assert.equal(t.cues![2].made, true);
    assert.deepEqual(verifySheet(r, "s", json, encodePng(image, [...r.colors(), ...extra])), []);
  } finally {
    project.dispose();
  }
});

test("the same veil on tracks in turn makes no keys of its own keys; on tracks at the same time it does, and they stack", async () => {
  const VEIL = `{ mix: "#ffffff", steps: { t: 0.5 } }`
  const tracks = (...spans: [number, number][]) => WALL + `anim("t", { w: 4, h: 1, tracks: ["wall", ${spans.map(([at, until]) => `{ asset: "even", at: ${at}, until: ${until}, x: 0, y: 0, veil: ${VEIL} }`).join(", ")}] })\n`;
  const count = (art: string) => built(art, (r) => r.keys.length);
  const once = await count(tracks([0, 50]));
  assert.equal(await count(tracks([0, 50], [50, 100], [100, 150])), once);
  assert.ok((await count(tracks([0, 100], [50, 150]))) > once);
  // a track without an end is taken to go on
  assert.ok((await count(WALL + `anim("t", { w: 4, h: 1, tracks: ["wall", { asset: "even", at: 0, x: 0, y: 0, veil: ${VEIL} }, { asset: "even", at: 50, until: 100, x: 0, y: 0, veil: ${VEIL} }] })\n`)) > once);
  // in turn: each shows what is beneath as one pass; together: a second pass on the first
  const colours = (art: string) => built(art, (r) => {
    const b = r.build("t");
    const c = r.colors();
    return b.frames.map((f) => toHex(c[f.data[0] - 1]));
  });
  const inTurn = await colours(tracks([0, 50], [50, 100]));
  assert.deepEqual([inTurn[0], inTurn[0]], inTurn.slice(0, 2));
  const together = await colours(tracks([0, 100], [50, 100]));
  assert.notEqual(together[0], together[1]);
});

test("a veil says what is wrong with it", async () => {
  const bad = (veil: string, message: RegExp) => fails(over(veil), message);
  await bad(`{ steps: { t: 0.5 } }`, /takes one of mix/);
  await bad(`{ mix: "#ffffff", light: "#ffffff", steps: { t: 0.5 } }`, /takes one of mix/);
  await bad(`{ mix: "red", steps: { t: 0.5 } }`, /mix is "red"/);
  await bad(`{ mix: "#ffffff" }`, /steps is nothing/);
  await bad(`{ mix: "#ffffff", steps: {} }`, /steps is \{\}/);
  await bad(`{ mix: "#ffffff", steps: { q: 0.5 } }`, /steps: 'q' is not a palette key/);
  await bad(`{ mix: "#ffffff", steps: { t: 0 } }`, /the share mixed in/);
  await bad(`{ mix: "#ffffff", steps: { t: 1.5 } }`, /the share mixed in/);
  await bad(`{ light: "#ffffff", steps: { t: -1 } }`, /how strong the light is/);
  await bad(`{ mix: "#ffffff", steps: { t: [0.5] } }`, /steps: 't' is \[0\.5\]; .* or \[that, "#rrggbb"\]/);
  await bad(`{ mix: "#ffffff", steps: { t: [0.5, "red"] } }`, /steps: 't' is \[0\.5,"red"\]/);
  await bad(`{ mix: "#ffffff", steps: { t: [2, "#000000"] } }`, /the share mixed in/);
  await bad(`{ mix: "#ffffff", steps: { t: 0.5 }, by: "k" }`, /by is "k"/);
  await bad(`{ mix: "#ffffff", steps: { t: 0.5 }, by: { k: 1 } }`, /by: "k" is 1/);
  await bad(`{ mix: "#ffffff", steps: { t: 0.5 }, by: { k: { add: 1 } } }`, /it is \{ gain \}/);
  await bad(`{ light: "#ffffff", steps: { t: 0.5 }, by: { k: { gain: -1 } } }`, /gain is -1/);
  await bad(`{ mix: "#ffffff", steps: { t: 0.5 }, by: { q: { gain: 1 } } }`, /'q' in "q" is not a palette key/);
  await bad(`{ mix: "#ffffff", steps: { t: 0.5 }, by: { k: { gain: 1 }, ka: { gain: 1 } } }`, /'k' is named twice/);
  await bad(`{ mix: "#ffffff", steps: { t: 0.5 }, glow: 1 }`, /it is \{ mix or light, steps, by, layer, strength, stagger \}/);
});
