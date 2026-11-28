// tile: an asset that repeats draws past an edge of its repeat axes onto the other side (a fill too), its inline reads the
// other side there, an outline isn't allowed; the seam look entry tells a repeat broken where copies meet, or a cut.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkArt } from "../src/check/check.ts";
import { tileSeamFlaws } from "../src/check/tileSeam.ts";
import { DgpxError } from "../src/core/errors.ts";
import { lookTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { Raster } from "../src/render/raster.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#1a1424", g: "#4c8a44", G: "#8ccf63" })\n`;

async function withRenderer<T>(body: string, use: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const rows = (r: Renderer, name: string) => ascii(r.build(name).frames[0], r.keys).split("\n");

test('tile "x": drawing past the left or right edge comes in on the other side, a fill too; past the bottom it is lost', async () => {
  const body = `sprite("band", { w: 8, h: 4, tile: "x" }, rect(6, 1, 4, 2, "g"), rect(0, 3, 2, 2, "k"))
sprite("room", { w: 6, h: 1, tile: "x" }, px(2, 0, "k"), px(3, 0, "k"), fill(0, 0, "g"))
sprite("flat", { w: 6, h: 1 }, px(2, 0, "k"), px(3, 0, "k"), fill(0, 0, "g"))
`;
  await withRenderer(body, (r) => {
    assert.deepEqual(rows(r, "band"), ["........", "gg....gg", "gg....gg", "kk......"]);
    // the rect's 2 px below the canvas: lost (y doesn't repeat); its 4 px past the right edge aren't
    assert.deepEqual(checkArt(r, ["band"]).warnings.filter((w) => w.rule === "clipped").map((w) => w.message), ["2 px drawn outside the 8x4 canvas were lost"]);
    // the fill goes round the edge to the other side of the wall
    assert.deepEqual([rows(r, "room"), rows(r, "flat")], [["ggkkgg"], ["ggkk.."]]);
  });
});

test("tile: inline reads the other side across a repeated edge; outline, a quarter turn and a wrong value are errors", async () => {
  const body = `sprite("strip", { w: 4, h: 3, tile: "x", inline: "k" }, rect(0, 0, 4, 3, "g"))
sprite("plain", { w: 4, h: 3, inline: "k" }, rect(0, 0, 4, 3, "g"))
sprite("ringed", { w: 4, h: 3, tile: "x", outline: "k" }, rect(0, 0, 4, 3, "g"))
sprite("turned", { w: 4, h: 3, tile: "x", rot: 90 }, rect(0, 0, 4, 3, "g"))
sprite("odd", { w: 4, h: 3, tile: "z" }, rect(0, 0, 4, 3, "g"))
`;
  await withRenderer(body, (r) => {
    assert.deepEqual([rows(r, "strip")[1], rows(r, "plain")[1]], ["gggg", "kggk"]);
    assert.throws(() => r.build("ringed"), (e: unknown) => e instanceof DgpxError && /tile and outline\/outline8 don't go together/.test(e.message));
    assert.throws(() => r.build("turned"), (e: unknown) => e instanceof DgpxError && /tile and rot 90 don't go together/.test(e.message));
    assert.throws(() => r.build("odd"), (e: unknown) => e instanceof DgpxError && /tile is "z"; it is "x", "y" or "xy"/.test(e.message));
  });
});

test("seam: a row repeating every 4 px inside but not across the seam, with the width's nearest multiples; a whole repeat passes", async () => {
  // a post every 4 px: 18 wide breaks the repeat at the seam, 16 wide keeps it
  const posts = (w: number) => `sprite("p${w}", { w: ${w}, h: 2, tile: "x" }, rect(0, 0, ${w}, 2, "g"), ...[0, 4, 8, 12, 16].map((x) => rect(x, 0, 1, 2, "k")))\n`;
  await withRenderer(posts(18) + posts(16), (r) => {
    const seam = checkArt(r, ["p18", "p16"]).look.filter((l) => l.rule === "seam");
    assert.deepEqual(
      seam.map((l) => [l.asset, l.at, l.message]),
      [["p18", [[0, 0]], 'tile "x": rows 0-1 repeat every 4 px inside but not across the seam: the width 18 is no multiple of 4 (16 or 20 is)']],
    );
  });
});

test("seam: where nothing repeats, two sides that differ more than any neighbouring columns inside are a cut", () => {
  // the left half one key, the right half another: inside they differ at one column of 199, and at the seam
  const r = new Raster(200, 6);
  for (let y = 0; y < 6; y++) for (let x = 0; x < 200; x++) r.set(x, y, x < 100 ? 1 : 2);
  assert.deepEqual(tileSeamFlaws(r, "x").map((s) => [s.kind, s.runs]), [["jump", [[0, 5]]]]);
  // three bands across, read down for tile "y": the same seam, along columns
  const t = new Raster(6, 200);
  for (let y = 0; y < 200; y++) for (let x = 0; x < 6; x++) t.set(x, y, y < 100 ? 1 : 2);
  assert.deepEqual(tileSeamFlaws(t, "y").map((s) => [s.axis, s.kind]), [["y", "jump"]]);
  assert.deepEqual(tileSeamFlaws(t, "x"), []);
});

test("dgpx_look on a tiled asset: one more image, the frame repeated, and where its copies meet", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-tile-"));
  writeFileSync(path.join(root, "art.dgpx.js"), PAL + `sprite("floor", { w: 16, h: 4, tile: "x" }, rect(0, 0, 16, 4, "g"), ...[0, 4, 8, 12].map((x) => rect(x, 1, 1, 2, "k")))\n`);
  const r = await lookTool(new Workspace(root), { path: "art.dgpx.js", assets: "floor" });
  assert.equal(r.images.length, 2);
  assert.match(r.text, /^tile "x": the last image is frame 0 repeated 3 across \(copies meet at x 16, 32\); seam: no repeat broken across it, no cut/m);
});
