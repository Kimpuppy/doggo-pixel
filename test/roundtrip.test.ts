// The sheet read back: an untouched export passes, and one pixel, a pivot, a frame time or a loop
// flag changed after the export is each found.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodePng } from "../src/output/png.ts";
import { verifySheet } from "../src/output/roundtrip.ts";
import { packSheet } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { loadArt } from "../src/sandbox/loader.ts";

test("verifySheet: the icons sheet round-trips; each change made after the export is reported", async () => {
  const project = await loadArt("examples/icons.dgpx.js");
  try {
    const r = new Renderer(project);
    const colors = r.keys.map((k) => project.palette.get(k)!.color);
    const { image, json } = packSheet(project.sheets.get("icons")!, r, 32);
    assert.deepEqual(verifySheet(r, "icons", json, encodePng(image, colors)), []);

    const moved = image.clone();
    const coin = json.frames[0];
    moved.set(coin.x + 5, coin.y + 5, 0);
    assert.deepEqual(verifySheet(r, "icons", json, encodePng(moved, colors)), ["coin: 1 px differ from the asset's frame 0"]);

    const edited = structuredClone(json);
    edited.frames[0].pivot.y = 0.5;
    edited.frames[1].ms = 100;
    edited.animations[0].loop = false;
    assert.deepEqual(verifySheet(r, "icons", edited, encodePng(image, colors)), [
      "coin: pivot 0.5,0.5; the asset's is 0.5,0",
      "gem: 100 ms; the asset's frame lasts 125 ms",
      "animation 'eye': fps 8, loop false, dir pingpong; the asset has 8, true, pingpong",
    ]);
  } finally {
    project.dispose();
  }
});
