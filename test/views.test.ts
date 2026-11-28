// dgpx_look's views: a PNG as path (before any import), vs: source (the image a part was cut from, cell by cell), another asset or
// a PNG of the same size (marks), at:x,y (cells ringed, with the line that draws each).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DgpxError } from "../src/core/errors.ts";
import { importTool, lookTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { decodePng, encodeRgbaPng } from "../src/output/png.ts";

const ART = `format(1)
pal({ k: "#1a1424", g: "#4c8a44", G: "#8ccf63" })
sprite("a", { w: 8, h: 8 }, rect(1, 1, 6, 6, "k"), rect(2, 2, 4, 4, "g"))
sprite("b", { w: 8, h: 8 }, rect(1, 1, 6, 6, "k"), rect(2, 2, 4, 4, "g"), px(3, 3, "G"), px(4, 3, "G"))
`;

/** A checkered 16x16 of g and G, every cell 4 px: blocks to measure. */
function checker(): { w: number; h: number; data: Uint8Array } {
  const [w, h] = [64, 64];
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const on = (Math.floor(x / 4) * 7 + Math.floor(y / 4) * 3) % 5 < 2;
      data.set(on ? [0x4c, 0x8a, 0x44, 255] : [0x8c, 0xcf, 0x63, 255], (y * w + x) * 4);
    }
  }
  return { w, h, data };
}

function folder() {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-views-"));
  mkdirSync(path.join(root, "art"));
  writeFileSync(path.join(root, "art/a.dgpx.js"), ART);
  const c = checker();
  writeFileSync(path.join(root, "art/big.png"), encodeRgbaPng(c.w, c.h, c.data));
  return { root, ws: new Workspace(root) };
}

test("a PNG as path: the image itself, its size, colors and the blocks it holds", async () => {
  const { ws } = folder();
  const r = await lookTool(ws, { path: "art/big.png", assets: "x" });
  assert.equal(r.images.length, 1);
  assert.equal(r.text, "art/big.png: 64x64 image, 2 colors; blocks 4.00 px, about 16x16 cells; image at 16x");
  const png = decodePng(r.images[0]);
  assert.deepEqual([png.w, png.h], [1024, 1024]);
});

test("vs an asset, or a PNG of the same size: the frames as marks, what changed and where", async () => {
  const { root, ws } = folder();
  const r = await lookTool(ws, { path: "art/a.dgpx.js", assets: "b", vs: "a" });
  assert.equal(r.images.length, 2);
  assert.match(r.text, /^vs a: frame 0: 2 px changed, 0 erased, 0 new in 3,3-4,3; the image after this asset's marks it/m);
  // the frame of a drawn as a PNG: a is the same, b differs where it does
  const flat = new Uint8Array(8 * 8 * 4);
  const keys: Record<string, number[]> = { k: [0x1a, 0x14, 0x24], g: [0x4c, 0x8a, 0x44] };
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const key = x >= 2 && x < 6 && y >= 2 && y < 6 ? "g" : x >= 1 && x < 7 && y >= 1 && y < 7 ? "k" : "";
    if (key) flat.set([...keys[key], 255], (y * 8 + x) * 4);
  }
  writeFileSync(path.join(root, "art/flat.png"), encodeRgbaPng(8, 8, flat));
  assert.match((await lookTool(ws, { path: "art/a.dgpx.js", assets: "a", vs: "png:art/flat.png" })).text, /^vs art\/flat\.png: frame 0: the same;/m);
  assert.match((await lookTool(ws, { path: "art/a.dgpx.js", assets: "b", vs: "png:art/flat.png" })).text, /^vs art\/flat\.png: frame 0: 2 px changed/m);
  // a bigger PNG is laid under the cells
  assert.match((await lookTool(ws, { path: "art/a.dgpx.js", assets: "a", vs: "png:art/big.png" })).text, /^vs art\/big\.png: 64x64 cut evenly into this asset's 8x8 cells/m);
});

test("vs at: the cells ringed, each with its key and the line that draws it now", async () => {
  const { ws } = folder();
  const r = await lookTool(ws, { path: "art/a.dgpx.js", assets: "b", vs: "at:3,3 0,0" });
  assert.equal(r.images.length, 2);
  assert.match(r.text, /^ {2}3,3: 'G', drawn by art\/a\.dgpx\.js:4:\d+ px\(3, 3, "G"\)$/m);
  assert.match(r.text, /^ {2}0,0: clear$/m);
});

test("vs source: the image an imported part was cut from, each cell from its own cut", async () => {
  const { root, ws } = folder();
  await importTool(ws, { image: "art/big.png", path: "art/a.dgpx.js", out: "art/part.png", cells: [16, 16] });
  writeFileSync(path.join(root, "art/a.dgpx.js"), ART + 'sprite("part", { png: "part.png" })\n');
  const r = await lookTool(ws, { path: "art/a.dgpx.js", assets: "part", vs: "source" });
  assert.equal(r.images.length, 2);
  assert.match(r.text, /^vs source: art\/big\.png as cut into 16x16 cells, each drawn from its own cut at 16x/m);
  const view = decodePng(r.images[1]);
  assert.deepEqual([view.w, view.h], [256, 256]);
});

test("vs: what it can't be set against says so", async () => {
  const { ws } = folder();
  const fails = async (vs: string, message: RegExp) =>
    assert.rejects(lookTool(ws, { path: "art/a.dgpx.js", assets: "a", vs }), (e: unknown) => e instanceof DgpxError && message.test(e.message));
  await fails("at:9,0", /vs at: 9,0 is outside 'a' \(8x8\)/);
  await fails("at:x", /vs "at:x" is not "at:x,y x,y \.\.\."/);
  await fails("source", /vs "source": 'a' starts from no part whose history keeps the cuts of its import/);
  await fails("png:art/nope.png", /vs png: 'art\/nope\.png' is no PNG in the work folder/);
  await fails("what?", /vs "what\?" is not "last", "source", "bones", an asset\[#frame\], "png:path" or "at:x,y \.\.\."/);
});
