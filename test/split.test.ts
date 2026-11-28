// split(): one picture cut into layers, bottom to top, each an asset of the picture's size: by the nearest seed inside the
// picture, or outright by rect, keys or flood (a later layer wins). Stacked, the layers give the picture back; under: n paints
// each under the layers above without spreading line keys; a pixel no layer takes and a bad selector are errors at the split()
// call.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import type { Raster } from "../src/render/raster.ts";
import { tracePixel } from "../src/render/trace.ts";
import { DgpxError } from "../src/core/errors.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", s: "#f4c8a0", r: "#c03030", b: "#3050c0" })
`;
// a figure: a head (s) on a neck over a body (r), an arm (b) at its side, outlined in k
const FIGURE = `sprite("fig", { pivot: "bottom" }, \`
  ...kkk...
  ..ksssk..
  ..ksssk..
  ...ksk...
  .kkrrrkk.
  kbkrrrk..
  kbkrrrk..
  .kkrrrk..
  ..kkkkk..\`)
`;

async function cut(split: string) {
  const { project } = await load({ "art.dgpx.js": HEAD + FIGURE + split });
  const r = new Renderer(project);
  return { project, r, keys: r.keys };
}

/** The layers stacked bottom to top, as keys. */
function stack(layers: Raster[], keys: string[]): string {
  const out = layers[0].clone();
  for (const l of layers.slice(1)) for (let i = 0; i < l.data.length; i++) if (l.data[i]) out.data[i] = l.data[i];
  return ascii(out, keys);
}

test("split: by the nearest seed inside the picture; each layer an asset of its size and pivot; stacked, the picture", async () => {
  const { project, r, keys } = await cut(`split("fig", { base: "fig" }, { body: [[4, 6]], arm: [[1, 6]], head: [[4, 1]] })\n`);
  try {
    const names = ["fig_body", "fig_arm", "fig_head"];
    const built = names.map((n) => r.build(n));
    assert.deepEqual(built.map((b) => [b.w, b.h, b.pivotSpec]), names.map(() => [9, 9, "bottom"]));
    assert.equal(stack(built.map((b) => b.frames[0]), keys), ascii(r.build("fig").frames[0], keys));
    // the head reaches down its neck to where the body's seed is as near: the cut falls at the narrow neck
    assert.equal(ascii(built[2].frames[0], keys), ["...kkk...", "..ksssk..", "..ksssk..", "...ksk...", ".........", ".........", ".........", ".........", "........."].join("\n"));
    // the arm takes the outline round it, as far as its seed is nearer than the body's
    assert.equal(ascii(built[1].frames[0], keys), [".........", ".........", ".........", ".........", ".kk......", "kbk......", "kbk......", ".kk......", "..k......"].join("\n"));
    assert.deepEqual(r.splitCut("fig").layers.map((l) => [l.name, l.own, l.under]), [["body", 21, 0], ["arm", 11, 0], ["head", 16, 0]]);
    // a pixel of a layer starts from the split, as one of a png: part starts from the png
    assert.equal(tracePixel(project, "fig_arm", 0, 1, 5).start?.from, "split");
  } finally {
    project.dispose();
  }
});

test("split: rect, keys and flood take pixels outright, a later layer winning; the rest by seed", async () => {
  const { project, r, keys } = await cut(
    `split("fig", { base: "fig" }, { all: { rect: [0, 0, 9, 9] }, blue: { keys: "b" }, face: { flood: [4, 1] }, top: { rect: [0, 0, 9, 1] } })\n`,
  );
  try {
    const [all, blue, face, top] = ["all", "blue", "face", "top"].map((l) => ascii(r.build(`fig_${l}`).frames[0], keys).split("\n"));
    assert.deepEqual([blue[5], blue[6]], [".b.......", ".b......."]);
    assert.deepEqual(face.slice(1, 4), ["...sss...", "...sss...", "....s...."]);
    assert.deepEqual([top[0], all[0], all[1]], ["...kkk...", ".........", "..k...k.."]);
  } finally {
    project.dispose();
  }
});

test("split: under paints each layer under the layers above in the color it grows from, never spreading a line key", async () => {
  const { project, r, keys } = await cut(`split("fig", { base: "fig", under: 2, line: "k" }, { body: [[4, 6]], head: [[4, 1]] })\n`);
  try {
    const body = ascii(r.build("fig_body").frames[0], keys).split("\n");
    // under the neck and the chin, 2 px up, in the body's red, not its outline
    assert.deepEqual(body.slice(2, 5), ["...rrr...", "...rrr...", ".kkrrrkk."]);
    assert.deepEqual(r.splitCut("fig").layers.map((l) => [l.name, l.under]), [["body", 6], ["head", 0]]);
    // stacked, still the picture
    assert.equal(stack(["fig_body", "fig_head"].map((n) => r.build(n).frames[0]), keys), ascii(r.build("fig").frames[0], keys));
  } finally {
    project.dispose();
  }
});

test("split: a pixel no layer takes, a seed on a clear pixel, a bad selector and a name taken are errors at the call", async () => {
  const fails = async (split: string, code: string, message: RegExp) => {
    const { project, r } = await cut(split).catch((e: DgpxError) => {
      throw e;
    });
    try {
      assert.throws(
        () => r.build(`fig_${/\{ (\w+):/.exec(split.slice(split.indexOf("}, {")))![1]}`),
        (e: unknown) => e instanceof DgpxError && e.code === code && message.test(e.message) && /art\.dgpx\.js:\d+:\d+/.test(e.loc ?? ""),
      );
    } finally {
      project.dispose();
    }
  };
  await fails(`split("fig", { base: "fig" }, { arm: { keys: "b" } })\n`, "option", /split 'fig': 46 pixels at 0,0-7,8 belong to no layer/);
  await fails(`split("fig", { base: "fig" }, { head: [[0, 0]] })\n`, "option", /layer 'head': seed \(0, 0\) is on a clear pixel/);
  await fails(`split("fig", { base: "fig" }, { head: { rect: [1, 2, 3] } })\n`, "option", /layer 'head': rect is not \[x, y, w, h\]/);
  await fails(`split("fig", { base: "fig" }, { head: { keys: "z" } })\n`, "option", /'z' in keys is not a palette key/);
  await fails(`split("fig", { base: "fig", frame: 2 }, { head: [[4, 1]] })\n`, "option", /frame is 2; 'fig' has frames 0 to 0/);
  // caught as the file loads
  const loading = async (split: string, message: RegExp) =>
    assert.rejects(load({ "art.dgpx.js": HEAD + FIGURE + split }), (e: unknown) => e instanceof DgpxError && message.test(e.message));
  await loading(`split("fig", { base: "fig", png: "a.png" }, { head: [[4, 1]] })\n`, /split 'fig' cuts one picture: give png or base/);
  await loading(`sprite("fig_head", { w: 1, h: 1 })\nsplit("fig", { base: "fig" }, { head: [[4, 1]] })\n`, /split 'fig' makes 'fig_head', which is already defined/);
  await loading(`split("fig", { base: "fig" }, { "2nd": [[4, 1]] })\n`, /layer '2nd' is not a name/);
  await loading(`split("fig", { base: "fog" }, { head: [[4, 1]] })\n`, /split 'fig': base 'fog' is not defined/);
});
