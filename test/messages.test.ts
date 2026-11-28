// Messages: veils that ran a file out of keys are named, an error in an included file says where it was called from, and an anim
// of tracks with an fx in it has no L-corners.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

test("veils that run the file out of keys: told so, with the anims and tracks that made the most", async () => {
  // 90 keys under two light veils of 8 steps that show together: 98 x 8, then 818 x 8, past 6400
  const room = Array.from({ length: 90 }, (_, i) => String.fromCharCode(0x3400 + i));
  const art = `format(1)
pal({ ${room.map((k, i) => `"${k}": "#${(0x101010 + i * 0x010203).toString(16).padStart(6, "0")}"`).join(", ")} })
pal({ "1": "#2a1a12", "2": "#3a2418", "3": "#5a3820", "4": "#7a4c28", "5": "#9a6030", "6": "#ba7438", "7": "#da8840", "8": "#f0a050" })
sprite("room", { w: 90, h: 1, pivot: [0, 0] }, "${room.join("")}")
fx("glow_a", { w: 90, h: 1, pivot: [0, 0], ms: [40, 40] }, (c) => c.rect(0, 0, 90, 1, "5678"[c.frame]))
fx("glow_b", { w: 90, h: 1, pivot: [0, 0], ms: [40, 40] }, (c) => c.rect(0, 0, 90, 1, "3456"[c.frame]))
const LIGHT = { light: "#ffb878", steps: { 1: 0.05, 2: 0.1, 3: 0.17, 4: 0.26, 5: 0.37, 6: 0.5, 7: 0.65, 8: 0.84 } }
anim("lit", { w: 90, h: 1, pivot: [0, 0], tracks: ["room", { asset: "glow_a", veil: LIGHT }, { asset: "glow_b", veil: { ...LIGHT, light: "#ffd0a0" } }] })
`;
  const { project } = await load({ "art.dgpx.js": art });
  try {
    assert.throws(() => new Renderer(project).build("lit"), (e: unknown) => {
      assert.ok(e instanceof DgpxError);
      assert.match(e.message, /the file's veils made all the 6400 keys they can and wanted more; the most: anim 'lit' track 'glow_b' \d+ \(\+\d+ it had no room for\), anim 'lit' track 'glow_a' 784/);
      assert.match(e.hint ?? "", /lie on what the others made, and the keys multiply/);
      return true;
    });
  } finally {
    project.dispose();
  }
});

test("an error in an included file says where that file was called from", async () => {
  const files = { "art.dgpx.js": `format(1)\ninclude("kit.dgpx.js")\nconst n = frames(2.5)\n`, "kit.dgpx.js": `format(1)\nfunction frames(n) {\n  if (!Number.isInteger(n)) throw new Error("frames(" + n + "): a whole number")\n  return n\n}\n` };
  await assert.rejects(load(files), (e: DgpxError) => {
    assert.equal(e.code, "runtime");
    assert.match(e.message, /^Error: frames\(2\.5\): a whole number \(called from art\.dgpx\.js:3:\d+\)$/);
    assert.match(e.loc ?? "", /^kit\.dgpx\.js:3:\d+$/);
    return true;
  });
  // in the file itself, no "called from"
  await assert.rejects(load({ "art.dgpx.js": `format(1)\nthrow new Error("here")\n` }), (e: DgpxError) => !/called from/.test(e.message));
});

test("l-corner: an anim of tracks with an fx in it is read as an fx; one without is read as before", async () => {
  // a step on a 1 px line where it could go diagonally: three across, then three across a row down from its end
  const elbow = `c.rect(1, 1, 3, 1, "k"); c.rect(3, 2, 3, 1, "k")`;
  const art = (kind: string) => `format(1)
pal({ k: "#000000", g: "#88cc66" })
sprite("floor", { w: 8, h: 6, pivot: [0, 0] }, px(7, 5, "g"))
${kind === "fx" ? `fx("bend", { w: 8, h: 6, pivot: [0, 0], ms: [40, 40] }, (c) => { ${elbow} })` : `anim("bend", { w: 8, h: 6, pivot: [0, 0], frames: 2 }, (c) => { ${elbow} })`}
anim("s", { w: 8, h: 6, pivot: [0, 0], tracks: ["floor", "bend"] })
`;
  const corners = async (kind: string) => {
    const { project } = await load({ "art.dgpx.js": art(kind) });
    try {
      return checkArt(new Renderer(project), ["s"]).look.filter((l) => l.rule === "l-corner").length;
    } finally {
      project.dispose();
    }
  };
  assert.equal(await corners("fx"), 0);
  assert.equal(await corners("anim"), 1);
});
