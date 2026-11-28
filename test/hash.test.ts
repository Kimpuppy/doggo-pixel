// An asset's hash counts only the keys it draws with: a key added, or keys in another order, leave it; a drawn colour or pixel
// changes it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Renderer } from "../src/render/build.ts";
import { hashBuilt } from "../src/render/hash.ts";
import { load } from "./helpers.ts";

const SHAPE = `anim("a", { w: 4, h: 2, frames: 2 }, (c) => [c.rect(0, 0, 2 + c.frame, 1, "k"), c.px(3, 1, "g")])\n`;

async function hashOf(pal: string, shape = SHAPE): Promise<string> {
  const { project } = await load({ "art.dgpx.js": `format(1)\n${pal}\n${shape}` });
  try {
    const r = new Renderer(project);
    return hashBuilt(r.build("a"), r.keys, r.colors());
  } finally {
    project.dispose();
  }
}

test("hash: only the keys an asset draws with count, by name and colour", async () => {
  const base = await hashOf(`pal({ k: "#000000", g: "#88cc66" })`);
  // a key it doesn't draw with, before or after its own, and its own in another order
  assert.equal(await hashOf(`pal({ k: "#000000", g: "#88cc66", w: "#ffffff" })`), base);
  assert.equal(await hashOf(`pal({ w: "#ffffff", g: "#88cc66", k: "#000000" })`), base);
  // a colour it draws with, a key's name, and a pixel are what it draws
  assert.notEqual(await hashOf(`pal({ k: "#000000", g: "#88cc67" })`), base);
  assert.notEqual(await hashOf(`pal({ q: "#000000", g: "#88cc66" })`, SHAPE.replace(/"k"/g, '"q"')), base);
  assert.notEqual(await hashOf(`pal({ k: "#000000", g: "#88cc66" })`, SHAPE.replace("c.px(3, 1", "c.px(2, 1")), base);
});
