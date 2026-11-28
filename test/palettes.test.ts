// palettes() recolors every asset for the same keys (an export or a look picks one); swap's ramp entry swaps a ramp for another.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { exportArt } from "../src/output/export.ts";
import { decodePng } from "../src/output/png.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { readGif } from "./codecs.ts";
import { load, loadError } from "./helpers.ts";

const HEAD = `format(1)\npal({ k: "#000000", n: "#203060", B: "#3050a0", b: "#5080e0", N: "#600020", R: "#a03040", r: "#e06070" })\nramps("knBb", "kNRr")\n`;
const NIGHT = "000000 k\n101830 n\n182850 B\n284070 b\n300010 N\n501820 R\n703038 r\n";

async function renderer(body: string, files: Record<string, string> = {}) {
  const { project } = await load({ "art.dgpx.js": HEAD + body, ...files });
  return { r: new Renderer(project), dispose: () => project.dispose() };
}

const rgb = (png: Uint8Array, x: number, y: number) => {
  const img = decodePng(png);
  const o = (y * img.w + x) * 4;
  return [...img.data.subarray(o, o + 4)];
};

test("palettes(): a .hex file or an object, each recoloring the same keys", async () => {
  const { r, dispose } = await renderer(`palettes({ night: "night.hex", red: { k: "#000", n: "#400", B: "#800", b: "#c00", N: "#200", R: "#600", r: "#a00" } })\nsprite("s", { w: 2, h: 1 }, px(0, 0, "b"), px(1, 0, "k"))\n`, { "night.hex": NIGHT });
  try {
    assert.deepEqual([...r.project.palettes.keys()], ["night", "red"]);
    const b = r.keys.indexOf("b");
    assert.deepEqual([r.colors()[b], r.colors("night")[b], r.colors("red")[b]], [0x5080e0ff, 0x284070ff, 0xcc0000ff]);
  } finally {
    dispose();
  }
});

test("palettes(): a missing key, a key the palette doesn't have, a bad name or value are palette errors", async () => {
  // [body, night.hex, message, line of the call]
  const cases: [string, string, RegExp, number][] = [
    [`palettes({ night: { k: "#000" } })`, NIGHT, /palette 'night' has no n B b N R r/, 4],
    [`palettes({ night: "night.hex" })`, NIGHT + "ff00ff q\n", /palette 'night' has keys the palette doesn't: q/, 4],
    [`palettes({ "2x": "night.hex" })`, NIGHT, /'2x' is not a palette name/, 4],
    [`palettes({ night: "night.png" })`, NIGHT, /palette 'night' is "night.png"; give a .hex file or \{ key: "#rrggbb" \}/, 4],
    [`palettes({ night: "night.hex" })\npalettes({ night: "night.hex" })`, NIGHT, /palette 'night' is defined twice/, 5],
  ];
  for (const [body, night, message, line] of cases) {
    const { error } = await loadError({ "art.dgpx.js": HEAD + body + "\n", "night.hex": night });
    assert.equal(error.code, "palette", body);
    assert.match(error.message, message, body);
    assert.match(error.loc!, new RegExp(`art\\.dgpx\\.js:${line}:\\d+$`), body);
  }
});

test("export with a palette: same indices, the palette's colors, in PNG, GIF and sheet; an unknown name is named", async () => {
  const body = `palettes({ night: "night.hex" })\nanim("a", { w: 2, h: 1, frames: 2 }, (c) => { c.px(c.frame, 0, "b") })\nsheet("s", ["a"])\n`;
  const { r, dispose } = await renderer(body, { "night.hex": NIGHT });
  try {
    const day = exportArt(r, { targets: ["png", "gif", "sheet"] });
    const night = exportArt(r, { targets: ["png", "gif", "sheet"], palette: "night" });
    assert.deepEqual(day.map((f) => f.path), night.map((f) => f.path));
    const png = (files: typeof day, p: string) => files.find((f) => f.path === p)!.bytes;
    assert.deepEqual(rgb(png(day, "assets/a.png"), 0, 0), [0x50, 0x80, 0xe0, 255]);
    assert.deepEqual(rgb(png(night, "assets/a.png"), 0, 0), [0x28, 0x40, 0x70, 255]);
    assert.deepEqual(rgb(png(night, "s.png"), 0, 0), [0x28, 0x40, 0x70, 255]);
    const [dayGif, nightGif] = [readGif(png(day, "assets/a.gif")), readGif(png(night, "assets/a.gif"))];
    assert.deepEqual(nightGif.frames.map((f) => [f.rect, f.indices]), dayGif.frames.map((f) => [f.rect, f.indices]));
    // the one key it uses, after clear
    assert.deepEqual([dayGif.colors[1], nightGif.colors[1]], [[0x50, 0x80, 0xe0], [0x28, 0x40, 0x70]]);

    assert.throws(
      () => exportArt(r, { targets: ["png"], palette: "nigth" }),
      (e) => e instanceof DgpxError && e.code === "palette" && /'nigth' is not a palette from palettes\(\)/.test(e.message) && e.hint === "did you mean 'night'?",
    );
    assert.throws(() => exportArt(r, { targets: ["png"], palette: "dusk" }), (e) => e instanceof DgpxError && e.hint === "palettes: night");
  } finally {
    dispose();
  }
});

test("ramp-gap reads every palette: a ramp spread in one can be squeezed in another", async () => {
  const squeezed = NIGHT.replace("182850 B", "1a2a52 B").replace("101830 n", "192950 n");
  const { r, dispose } = await renderer(`palettes({ night: "night.hex" })\nsprite("s", { w: 1, h: 1 }, px(0, 0, "b"))\n`, { "night.hex": squeezed });
  try {
    const warnings = checkArt(r).warnings.filter((w) => w.rule === "ramp-gap");
    assert.equal(warnings.length, 1);
    assert.match(warnings[0].message, /^'n' and 'B' in ramp "knBb" are 0\.0\d\d apart in OKLab in palette 'night'/);
  } finally {
    dispose();
  }
});

test("swap ramp: a ramp for another, step by step, in an asset's swap and in stamp's", async () => {
  const body = `sprite("_g", { w: 4, h: 1 }, "knBb")
sprite("by_ramp", { base: "_g", swap: { ramp: ["knBb", "kNRr"] } })
sprite("by_keys", { base: "_g", swap: { n: "N", B: "R", b: "r" } })
sprite("pairs", { base: "_g", swap: { ramp: [["knBb", "kNRr"]], k: "b" } })
sprite("stamped", { w: 4, h: 1 }, stamp("_g", 0, 0, { swap: { ramp: ["knBb", "kNRr"] } }))
`;
  const { r, dispose } = await renderer(body.replace(/stamp\("_g", 0, 0/, 'stamp("_g", 2, 0'));
  try {
    const text = (n: string) => ascii(r.build(n).frames[0], r.keys);
    assert.equal(text("by_ramp"), "kNRr");
    assert.equal(text("by_keys"), "kNRr");
    assert.equal(text("pairs"), "bNRr");
    assert.equal(text("stamped"), "kNRr");
  } finally {
    dispose();
  }
});

test("swap ramp errors: not a ramp (with the closest), steps that don't match, a malformed entry", async () => {
  const { r, dispose } = await renderer(`ramps("kSs")\nsprite("_g", { w: 1, h: 1 }, px(0, 0, "b"))
sprite("typo", { base: "_g", swap: { ramp: ["knBb", "kNRR"] } })
sprite("short", { base: "_g", swap: { ramp: ["knBb", "kSs"] } })
sprite("bad", { base: "_g", swap: { ramp: "knBb" } })
`.replace(`ramps("kSs")`, `pal({ S: "#806040", s: "#e0b090" })\nramps("kSs")`));
  try {
    const err = (n: string) => {
      try {
        r.build(n);
      } catch (e) {
        if (e instanceof DgpxError) return e;
        throw e;
      }
      assert.fail(`${n} built`);
    };
    assert.deepEqual([err("typo").code, err("typo").message, err("typo").hint], ["option", 'swap ramp "kNRR" is not a ramp from ramps()', 'did you mean "kNRr"?']);
    assert.match(err("short").message, /swap ramp "knBb" has 4 steps and "kSs" 3; a ramp swaps for one as long/);
    assert.match(err("bad").message, /swap ramp is "knBb"; it is \["knBb", "kNRr"\], or a list of such pairs/);
  } finally {
    dispose();
  }
});
