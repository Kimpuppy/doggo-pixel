// Options for rebuilding a hit through pose(): a rod's shape ("turned" or "round"), past and start: "line", shade and light keys on
// a limb's edges, turnAt, seal, and a part turned on a clear margin. The leg notch case is in skeleton.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Raster } from "../src/render/raster.ts";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { rotSpriteOnto } from "../src/render/rotsprite.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)
pal({ k: "#1a1424", b: "#705347", s: "#f9af7e", G: "#f4c66f", W: "#fff3d9", r: "#c2261f" })
`;
// a body on one leg, joints on px middles (x 6.5), 13 px wide for rods up to 5 px; the boot drawn, a clear row under it
// (a picture turned on its whole canvas reads past the canvas's edge as its edge px again)
const FIG = (thigh = "{ width: 1 }", shin = "{ width: 1 }", boot = "") => `sprite("fig", \`
  ....kkkkk....
  ....kGGGk....
  ....kGGGk....
  ....kkkkk....
  ......b......
  ......b......
  ......b......
  ......b......
  ......s......
  ......s......
  ......s......
  ......s......
  .....kkkk....
  .....kWWk....
  .............\`)
split("fig", { base: "fig", line: "k" }, {
  thigh: { rect: [0, 4, 13, 4], attach: "body", joint: [6.5, 4], rod: ${thigh} },
  shin: { rect: [0, 8, 13, 4], attach: "thigh", joint: [6.5, 8], rod: ${shin} },
  boot: { rect: [0, 12, 13, 2], attach: "shin", joint: [6.5, 12]${boot} },
  body: { rect: [0, 0, 13, 4] },
})
`;

async function rows(body: string, asset: string): Promise<string[]> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    const r = new Renderer(project);
    return ascii(r.build(asset).frames[0], r.keys).split("\n");
  } finally {
    project.dispose();
  }
}
const posed = (fig: string, offsets = "") => `${fig}sprite("p", { w: 13, h: 15 }, pose("fig", 6, 7${offsets ? `, ${offsets}` : ""}))\n`;

test("rotSpriteOnto keeps the fractional place: each cell takes the key under its middle there", () => {
  const block = new Raster(2, 2, new Uint16Array([1, 1, 1, 1]));
  const cells = (to: number) => rotSpriteOnto(block, 0, { x: 1, y: 1 }, { x: to, y: to }, 10, 10).map(([i]) => [i % 10, Math.floor(i / 10)]);
  assert.deepEqual(cells(5.4), [[4, 4], [5, 4], [4, 5], [5, 5]]);
  assert.deepEqual(cells(5.6), [[5, 5], [6, 5], [5, 6], [6, 6]]);
});

test("rod shape round: every px within half its width of the bone, the edge taken; the plain capsule leaves the far edge", async () => {
  const round = await rows(posed(FIG('{ width: 4, shape: "round" }', '{ width: 4, shape: "round" }')), "p");
  const plain = await rows(posed(FIG("{ width: 4 }", "{ width: 4 }")), "p");
  // the thigh's bone on x 6.5 (its rows 4, 5 clear of the shin's round end): round takes the px middles 4.5 to 8.5
  // (5 px), the plain capsule leaves one edge (4 px)
  assert.equal(round[5], "...kbbbbbk...");
  assert.equal(plain[5], "....kbbbbk...");
});

test("rod shade and light: its limb's edge away from the light takes shade, toward it light (lit [1, -1]: up and ahead)", async () => {
  const lit = await rows(posed(FIG('{ width: 4, shape: "round", shade: "s", light: "G" }', '{ width: 4, shape: "round", keys: "b", shade: "s", light: "G" }')), "p");
  // the left edge (away from the light ahead) shade, the right edge light, across thigh and shin as one limb
  assert.equal(lit[6], "...ksbbbGk...");
  assert.equal(lit[10], "...ksbbbGk...");
  const behind = await rows(posed(FIG('{ width: 4, shape: "round", shade: "s", light: "G", lit: [-1, 0] }', '{ width: 4, shape: "round", keys: "b", shade: "s", light: "G", lit: [-1, 0] }')), "p");
  assert.equal(behind[6], "...kGbbbsk...");
});

test("rod past and start: \"line\": it runs on past its joint by past[0], flat there, the px just before its joint in the line key", async () => {
  // the thigh kept however little of it shows (sliver: 0), so that what the shin covers is read
  const on = await rows(posed(FIG("{ width: 1, sliver: 0 }", '{ width: 1, past: [2, 0] }')), "p");
  const flat = await rows(posed(FIG("{ width: 1, sliver: 0 }", '{ width: 1, past: [2, 0], start: "line" }')), "p");
  // past: the shin over the thigh's last 2 px (rows 6, 7); start "line": only the row before its joint, in the line key
  assert.deepEqual(on.slice(4, 9).map((s) => s[6]), ["b", "b", "s", "s", "s"]);
  assert.deepEqual(flat.slice(4, 9).map((s) => s[6]), ["b", "b", "b", "k", "s"]);
});

test("rod shape turned: drawn upright and sampled at its exact joint, not at the joint rounded to a whole px", async () => {
  const at = (dx: number) => rows(posed(FIG('{ width: 3, shape: "turned" }'), `{ thigh: [${dx}, 0] }`), "p");
  // the joint at 6.5 + dx: px middles within 1.5 of it, read off the upright drawing (5 to 7 at 6.9, 6 to 8 at 7.1)
  assert.equal((await at(0))[5], "....kbbbk....");
  assert.equal((await at(0.4))[5], "....kbbbk....");
  assert.equal((await at(0.6))[5], ".....kbbbk...");
});

// the px the pose draws where `want` has one (the boot lies over the leg, nothing over it)
async function drawsAsTurned(boot: string, offsets: string, want: (bootPicture: Raster) => [number, number, number][]) {
  const { project } = await load({ "art.dgpx.js": PAL + posed(FIG("{ width: 1 }", "{ width: 1 }", boot), offsets) });
  try {
    const r = new Renderer(project);
    const got = r.build("p").frames[0];
    const cells = want(r.build("fig_boot").frames[0]);
    return cells.length > 0 && cells.every(([i, v]) => got.data[i] === v);
  } finally {
    project.dispose();
  }
}

test("turnAt: a turned picture turns in place about that point, then moves as its joint moves; else about its joint", async () => {
  // the boot turned 60 with the body 1 px right: about its top px's middle (6.5, 12.5) with turnAt, else about its
  // joint (6.5, 12), each the picture turned on its whole canvas (cut tight, a part's edge px read the clear beyond them)
  const moved = "{ body: [1, 0], boot: [0, 0, 60] }";
  const about = (x: number, y: number) => (b: Raster) => rotSpriteOnto(b, 60, { x, y }, { x: x + 1, y }, 13, 15);
  assert.ok(await drawsAsTurned(", turnAt: [6.5, 12.5]", moved, about(6.5, 12.5)));
  assert.ok(await drawsAsTurned("", moved, about(6.5, 12)));
  assert.ok(!(await drawsAsTurned("", moved, about(6.5, 12.5))));
  await assert.rejects(load({ "art.dgpx.js": PAL + FIG("{ width: 1 }", "{ width: 1 }", ", turnAt: [6.5]") }), (e: unknown) => e instanceof DgpxError && /turnAt of layer 'boot' is \[6\.5\]; it is \[x, y\] in the picture/.test(e.message));
  await assert.rejects(load({ "art.dgpx.js": PAL + FIG("{ width: 1 }, turnAt: [6.5, 6.5]") }), (e: unknown) => e instanceof DgpxError && /layer 'thigh' has turnAt, but it is a rod/.test(e.message));
});

test("seal: a clear px beside one of the layer's px of another key takes the seal's first key; its own outline keys don't spread", async () => {
  const blob = `sprite("blob", \`
  .....
  .kWW.
  .....\`)
split("b", { base: "blob", line: "k" }, { body: { rect: [0, 0, 5, 3], seal: "k" } })
sprite("p", { w: 5, h: 3 }, pose("b", 2, 1))
`;
  assert.deepEqual(await rows(blob, "p"), ["..kk.", ".kWWk", "..kk."]);
  await assert.rejects(load({ "art.dgpx.js": PAL + blob.replace('seal: "k"', 'seal: "kz"') }), (e: unknown) => e instanceof DgpxError && /seal of layer 'body' is "kz"; it is the palette keys of its outline/.test(e.message));
});

test("rod options told when written wrong: shape, past, start, shade, light, lit", async () => {
  for (const [rod, re] of [
    ['{ width: 1, shape: "square" }', /it is \{ width, keys\?, open\?, sliver\?, past\?, start\?, shape\?, shade\?, light\?, lit\?, bits\?, even\?, stripe\?, cut\?, hem\? \}/],
    ['{ width: 1, shade: "z" }', /shade and light \(a key each/],
    ["{ width: 1, lit: [1] }", /lit: \[dx, dy\]/],
  ] as const) {
    await assert.rejects(load({ "art.dgpx.js": PAL + FIG(rod) }), (e: unknown) => e instanceof DgpxError && re.test(e.message), rod);
  }
});
