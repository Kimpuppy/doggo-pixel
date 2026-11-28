// Kit canvas put(j, code), man() as raster and mask, curve paths, short-frame for shake pieces under 20 ms, outline pivot at [x, y],
// the shake margin mirroring a side, and throughFreeze.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { gifPlay } from "../src/output/export.ts";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", r: "#cc3333", b: "#3355cc" })
`;
const kit = (f: string) => readFileSync(`examples/${f}`, "utf8");
const KITS = { "eastern_kit.dgpx.js": kit("eastern_kit.dgpx.js"), "stickman.dgpx.js": kit("stickman.dgpx.js"), "fx_kit.dgpx.js": kit("fx_kit.dgpx.js") };

async function built<T>(art: string, read: (r: Renderer) => T, files: Record<string, string> = {}): Promise<T> {
  const { project } = await load({ "art.dgpx.js": art, ...files });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const rows = (r: Renderer, f: { w: number; h: number; data: Uint16Array }) => Array.from({ length: f.h }, (_, y) => Array.from(f.data.subarray(y * f.w, y * f.w + f.w), (v) => r.keys[v - 1] ?? ".").join(""));

test("the kit's canvas: px, run and put make one picture, put by a px's index and its key's char code", async () => {
  const art = `format(1)
include("fx_kit.dgpx.js")
pal({ k: "#000000", g: "#88cc66" })
fx("c", { w: 160, h: 96, pivot: [0, 0], ms: [40] }, (c) => {
  const pen = canvas()
  pen.px(1, 1, "k")
  pen.run(3, 5, 2, "g")
  pen.put(4 * 160 + 2, "k".charCodeAt(0))
  pen.done(c)
})
`;
  const lines = await built(art, (r) => rows(r, r.build("c").frames[0]).slice(0, 6).map((l) => l.slice(0, 7)), KITS);
  assert.deepEqual(lines, [".......", ".k.....", "...ggg.", ".......", "..k....", "......."]);
});

test("the ink kit's manRaster and manMask: what man() draws, as keys and as the px it covers", async () => {
  const art = `format(1)
include("eastern_kit.dgpx.js")
const POSE = posed({ farHand: [-4, 12], nearHand: [8, 2], nearFoot: 18 })
fx("drawn", { w: 160, h: 96, pivot: [0, 0], ms: [40] }, (c) => man({ rect: (x, y, w, h, k) => c.rect(x + 50, y + 20, w, h, k), circ: (x, y, r, k) => c.circ(x + 50, y + 20, r, k) }, POSE))
fx("raster", { w: 160, h: 96, pivot: [0, 0], ms: [40] }, (c) => {
  const { codes, list } = manRaster(POSE, [50, 20])
  const pen = canvas()
  for (const j of list) pen.put(j, ["", "k", "M", "S"][codes[j]].charCodeAt(0))
  pen.done(c)
})
fx("mask", { w: 160, h: 96, pivot: [0, 0], ms: [40] }, (c) => {
  const m = manMask(POSE, [50, 20])
  const pen = canvas()
  m.forEach((v, j) => v && pen.put(j, 75))
  pen.done(c)
})
`;
  await built(art, (r) => {
    const [drawn, raster, mask] = ["drawn", "raster", "mask"].map((n) => r.build(n).frames[0].data);
    assert.ok(drawn.some((v) => v !== 0));
    assert.deepEqual([...raster], [...drawn]);
    assert.deepEqual([...mask].map((v) => (v ? 1 : 0)), [...drawn].map((v) => (v ? 1 : 0)));
  }, KITS);
});

test("curvePath: a curve's points even by length; pathAtX: the first point at an x or past it", async () => {
  // a bow that a share of u would crowd at its ends: its points every half px of its length all the same
  const art = `format(1)
include("eastern_kit.dgpx.js")
fx("p", { w: 160, h: 96, pivot: [0, 0], ms: [40] }, (c) => {
  const path = curvePath((u) => [10 + 120 * u * u, 20 + 60 * u])
  const gaps = path.slice(1).map((p, k) => Math.hypot(p.x - path[k].x, p.y - path[k].y))
  if (Math.max(...gaps) - Math.min(...gaps) > 0.05) throw new Error("uneven: " + Math.min(...gaps) + " to " + Math.max(...gaps))
  const hit = pathAtX(path, 70)
  if (pathAtX(path, 200) !== undefined) throw new Error("it never gets to 200")
  c.px(Math.round(hit.x), Math.round(hit.y), "K")
  c.px(Math.round(hit.s * 100), 0, "K")
})
`;
  await built(art, (r) => {
    const f = r.build("p").frames[0];
    const on = [...f.data.keys()].filter((i) => f.data[i] !== 0).map((i) => [i % f.w, Math.floor(i / f.w)]);
    // u = 1/sqrt(2) reaches x 70: y 62.4; and that share of the length along
    assert.deepEqual(on.find(([, y]) => y > 0), [70, 62]);
    const share = on.find(([, y]) => y === 0)![0] / 100;
    assert.ok(share > 0.5 && share < 0.7, `${share}`);
  }, KITS);
});

test("short-frame: a piece a shake's 40 ms throws cut under 20 ms in the GIF is a look entry, with its frames", async () => {
  const art = (freeze: number) => HEAD + `fx("hit", { w: 8, h: 8, pivot: [4, 4], ms: [30, 30, 30, 30, 30], hits: [{ frame: 1, freeze: ${freeze}, shake: { amp: 1, ms: 120 } }] }, (c) => c.px(c.frame, 3, "k"))\n`;
  const told = (freeze: number) => built(art(freeze), (r) => checkArt(r).look.filter((l) => l.rule === "short-frame").map((l) => [l.frames, l.message]));
  const [[frames, message]] = await told(60);
  // frame 1 lasts 30 + 60 ms from 30: the throws from 30, 70 and 110 leave it 10 ms at its end
  assert.deepEqual(frames, [1]);
  assert.match(message as string, /a shake's 40 ms throws leave a piece of frame 1 under 20 ms in its GIF.*20 ms steps/);
  // a freeze and frames in 20 ms steps: no piece under 20
  const steps = HEAD + `fx("hit", { w: 8, h: 8, pivot: [4, 4], ms: [40, 40, 40, 40], hits: [{ frame: 1, freeze: 60, shake: { amp: 1, ms: 120 } }] }, (c) => c.px(c.frame, 3, "k"))\n`;
  assert.deepEqual(await built(steps, (r) => checkArt(r).look.filter((l) => l.rule === "short-frame")), []);
  // no warning either: the GIF plays it
  assert.equal(await built(art(60), (r) => checkArt(r).warnings.filter((w) => w.rule === "short-frame").length), 0);
});

test("an outline moves a pivot given at [x, y] with the drawing, and what is built on it takes it so", async () => {
  const art = HEAD + `sprite("dot", { w: 6, h: 6, pivot: [2, 5], outline: "k" }, px(2, 2, "g"))
sprite("dot8", { w: 6, h: 6, pivot: [2, 5], outline: "k", outline8: "r" }, px(2, 2, "g"))
sprite("plain", { w: 6, h: 6, pivot: [2, 5] }, px(2, 2, "g"))
sprite("recolour", { base: "dot", swap: { g: "b" } })
anim("blink", { w: 8, h: 8, loop: false }, frame({ ms: 40 }, px(0, 0, "g")), frame({ ms: 40 }, px(1, 0, "g")))
anim("t", { tracks: ["dot", "blink"] })
`;
  await built(art, (r) => {
    assert.deepEqual(r.build("dot").pivot, { x: 3, y: 6 });
    assert.deepEqual(r.build("dot8").pivot, { x: 4, y: 7 });
    assert.deepEqual(r.build("plain").pivot, { x: 2, y: 5 });
    assert.deepEqual(r.build("recolour").pivot, { x: 3, y: 6 });
    assert.deepEqual(r.build("t").pivot, { x: 3, y: 6 });
  });
});

test("a shake margin mirrors a side that changed as a whole in a frame, and still keeps a passing colour off it", async () => {
  // a room of g; at frame 2 of 24 all of it r (a flash of the room: under 5% of the anim, a rare colour), at frame 8 a blob of b at its
  // right edge, rare too and a part of the side only
  const art = HEAD + `fx("room", { w: 20, h: 10, pivot: [10, 5], ms: new Array(24).fill(20), hits: [{ frame: 1, shake: { amp: 2, ms: 400 } }] }, (c) => {
  c.rect(0, 0, 20, 10, c.frame === 2 ? "r" : "g")
  if (c.frame === 8) c.rect(18, 4, 2, 2, "b")
})
`;
  await built(art, (r) => {
    const b = r.build("room");
    const { frames, of } = gifPlay(b);
    const g = r.keys.indexOf("g") + 1;
    const red = r.keys.indexOf("r") + 1;
    // every px of a frame played from frame 2, the margin too, is the room's red: none of the green it was before
    for (const f of frames.filter((_, i) => of[i] === 2)) assert.ok(f.data.every((v) => v === red), "the flashed room's margin");
    // frame 8's blob is not mirrored past the edge: only its own 4 px are blue, the margin keeps the room's green
    const blue = r.keys.indexOf("b") + 1;
    for (const f of frames.filter((_, i) => of[i] === 8)) assert.equal(f.data.filter((v) => v === blue).length, 4);
    assert.ok(frames.filter((_, i) => of[i] === 0).every((f) => f.data.every((v) => v === g)));
  });
});

// throughFreeze: a beat whose hit freezes 80 ms, and a streak that changes every 40 ms
const BEAT = HEAD + `fx("beat", { w: 12, h: 4, pivot: [0, 0], ms: [40, 40, 40, 40], hits: [{ frame: 1, freeze: 80 }] }, (c) => c.px(c.frame, 0, "k"))
anim("streak", { w: 12, h: 4, pivot: [0, 0], loop: false }, ${Array.from({ length: 6 }, (_, k) => `frame({ ms: 40 }, px(${k}, 2, "g"))`).join(", ")})
`;
const scene = (through: string) => BEAT + `anim("t", { tracks: ["beat", { asset: "streak"${through} }] })\nsheet("s", ["t"], { tracksOnly: true })\n`;

test("throughFreeze: the freeze is in the frames, the other tracks holding for it while that one plays on", async () => {
  await built(scene(", throughFreeze: true"), (r) => {
    const b = r.build("t");
    const at = (ms: number) => {
      let k = 0;
      for (let t = 0; k < b.durations.length - 1 && t + b.durations[k] <= ms; k++) t += b.durations[k];
      return rows(r, b.frames[k]);
    };
    // the beat's frame 1 from 40 to 160 ms (40 of its own and the 80 ms freeze), its frame 2 from 160; the streak a step each 40 ms
    assert.deepEqual(at(40).slice(0, 3), [".k..........", "............", ".g.........."]);
    assert.deepEqual(at(120).slice(0, 3), [".k..........", "............", "...g........"]);
    assert.deepEqual(at(160).slice(0, 3), ["..k.........", "............", "....g......."]);
    assert.equal(b.durations.reduce((a, d) => a + d, 0), 240);
    assert.deepEqual(b.hits, [{ frame: 1, at: 40, freeze: 80, baked: true }]);
    // the GIF doesn't hold it again: 240 ms and the one-shot's rest
    assert.equal(gifPlay(b).delays.reduce((a, d) => a + d, 0), 240 + 500);
    // in a tracksOnly sheet the beat's clock stands still through it, and the sheet plays back as the frames
    const { image, json, extra } = packSheet(r.project.sheets.get("s")!, r, 32);
    const cues = json.animations.find((a) => a.name === "t")!.cues!;
    assert.deepEqual(cues.find((c) => c.asset === "beat")!.holds, [[40, 80]]);
    assert.equal(cues.find((c) => c.asset === "streak")!.holds, undefined);
    assert.deepEqual(verifySheet(r, "s", json, encodePng(image, [...r.colors(), ...extra])), []);
  });
  // without it, as before: the frames on one clock, the GIF holding the freeze
  await built(scene(""), (r) => {
    const b = r.build("t");
    assert.equal(b.durations.reduce((a, d) => a + d, 0), 240);
    assert.deepEqual(b.hits, [{ frame: 1, at: 40, freeze: 80 }]);
    assert.equal(gifPlay(b).delays.reduce((a, d) => a + d, 0), 240 + 80 + 500);
  });
});

test("throughFreeze: what is wrong with it is told", async () => {
  const fails = async (art: string, message: RegExp) => assert.rejects(built(art, (r) => r.build("t")), (e: unknown) => e instanceof DgpxError && message.test(e.message));
  await fails(BEAT + `anim("t", { tracks: ["streak", { asset: "beat", throughFreeze: true }] })\n`, /track 'beat' plays on through the hits' freezes \(throughFreeze\), and its asset's hits freeze/);
  await fails(BEAT + `anim("t", { tracks: ["beat", { asset: "streak", throughFreeze: 1 }] })\n`, /throughFreeze is 1; it is true, or left out/);
});
