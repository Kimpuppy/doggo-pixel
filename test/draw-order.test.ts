// An fx's items draw in the order given: particles before its function go under it; a kit pen's done() grid leaves clear px clear.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66" })
`;
async function frame0(items: string): Promise<number[]> {
  const { project } = await load({ "art.dgpx.js": HEAD + `fx("s", { w: 8, h: 8, pivot: [0, 0], ms: [100] }, ${items})\n` });
  try {
    return [...new Renderer(project).build("s").frames[0].data];
  } finally {
    project.dispose();
  }
}
// one still particle at 4,4, and one on 0,0 the function doesn't cover
const SPARKS = `burst({ n: 1, from: [4, 4], speed: 0, life: 200, keys: "g" }), burst({ n: 1, seed: 2, from: [0, 0], speed: 0, life: 200, keys: "g" })`;

test("particles put before an fx's function go under what it draws, and show where it draws nothing", async () => {
  const square = `(c) => c.rect(2, 2, 5, 5, "k")`;
  const [after, before] = [await frame0(`${square}, ${SPARKS}`), await frame0(`${SPARKS}, ${square}`)];
  // on the square: the particle after it, the square after the particles
  assert.equal(after[4 * 8 + 4], 2);
  assert.equal(before[4 * 8 + 4], 1);
  // off it, the particle either way
  assert.equal(after[0], 2);
  assert.equal(before[0], 2);
  // a grid's "." leaves what is under it, as a kit pen's done() writes one
  const grid = `(c) => c.grid(0, 0, "........\\n........\\n..kkkkk.\\n..kkkkk.\\n..kkkkk.\\n..kkkkk.\\n..kkkkk.\\n........")`;
  const viaGrid = await frame0(`${SPARKS}, ${grid}`);
  assert.equal(viaGrid[4 * 8 + 4], 1);
  assert.equal(viaGrid[0], 2);
});
