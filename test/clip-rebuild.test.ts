// Options for rebuilding clips through pose(): exact, a rod's keys, pieces, and a layer hung below a pixel-less joint.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { rotSpriteOnto } from "../src/render/rotsprite.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)
pal({ k: "#1a1424", b: "#705347", s: "#f9af7e", G: "#f4c66f", W: "#fff3d9", r: "#c2261f", d: "#d08b76" })
`;
// a body on one leg, joints on px middles (x 6.5), the boot drawn with a clear row under it
const FIG = (shin = "{ width: 1 }", boot = "") => `sprite("fig", \`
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
  thigh: { rect: [0, 4, 13, 4], attach: "body", joint: [6.5, 4], rod: { width: 1 } },
  shin: { rect: [0, 8, 13, 4], attach: "thigh", joint: [6.5, 8], rod: ${shin} },
  boot: { rect: [0, 12, 13, 2], attach: "shin", joint: [6.5, 12]${boot} },
  body: { rect: [0, 0, 13, 4] },
})
`;

async function withRenderer<T>(body: string, use: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const rows = (body: string, asset = "p") => withRenderer(body, (r) => ascii(r.build(asset).frames[0], r.keys).split("\n"));
const posed = (fig: string, offsets = "") => `${fig}sprite("p", { w: 13, h: 15 }, pose("fig", 6, 7${offsets ? `, ${offsets}` : ""}))\n`;

test("exact: a turned drawing is sampled at its exact place, the fraction of its move kept; else it moves by whole px", async () => {
  // the boot turned 30 about its top px's middle with the body moved a fraction: exact samples it there, else at the move rounded
  const drawn = (exact: boolean) =>
    withRenderer(posed(FIG("{ width: 1 }", `, turnAt: [6.5, 12.5]${exact ? ", exact: true" : ""}`), "{ body: [0.4, 0.3], boot: [0, 0, 30] }"), (r) => {
      const got = r.build("p").frames[0];
      const at = (dx: number, dy: number) => rotSpriteOnto(r.build("fig_boot").frames[0], 30, { x: 6.5, y: 12.5 }, { x: 6.5 + dx, y: 12.5 + dy }, 13, 15);
      return { fine: at(0.4, 0.3).every(([i, v]) => got.data[i] === v), whole: at(0, 0).every(([i, v]) => got.data[i] === v) };
    });
  assert.deepEqual(await drawn(true), { fine: true, whole: false });
  assert.deepEqual(await drawn(false), { fine: false, whole: true });
  await assert.rejects(load({ "art.dgpx.js": PAL + FIG("{ width: 1 }", ", exact: 1") }), (e: unknown) => e instanceof DgpxError && /exact of layer 'boot' is 1; it is true or false/.test(e.message));
});

test("a pose's keys for a rod: its keys across it in that pose, beside a reach that turns it", async () => {
  const wide = FIG("{ width: 3, keys: \"dss\" }");
  assert.equal((await rows(posed(wide)))[9], "....kdssk....");
  assert.equal((await rows(posed(wide, "{ shin: { keys: \"sss\" } }")))[9], "....ksssk....");
  // the reach turns the shin (the knee bending forward), and the pose still gives it its keys
  const bent = wide.replace('rod: { width: 3, keys: "dss" } },', 'rod: { width: 3, keys: "dss" }, bend: [0, 150] },');
  assert.equal((await rows(posed(bent, "{ body: [0, 1], boot: { reach: [0, 0] } }"))).join("").includes("d"), true);
  assert.equal((await rows(posed(bent, "{ body: [0, 1], boot: { reach: [0, 0] }, shin: { keys: \"sss\" } }"))).join("").includes("d"), false);
  await assert.rejects(load({ "art.dgpx.js": PAL + posed(FIG(), "{ body: { keys: \"G\" } }") }).then(({ project }) => new Renderer(project).build("p")), (e: unknown) => e instanceof DgpxError && /'body' takes keys "G", but it is not a rod/.test(e.message));
  await assert.rejects(load({ "art.dgpx.js": PAL + posed(wide, "{ shin: { keys: \"zz\" } }") }).then(({ project }) => new Renderer(project).build("p")), (e: unknown) => e instanceof DgpxError && /'shin' takes keys "zz"; they are palette keys across the rod/.test(e.message));
});

// a bar behind two posts: what shows of it past them is its pieces (8-way), the posts' rows being what lies over it
const BAR = (pieces: string) => `sprite("bars", \`
  ...........
  ..r.....G..
  kkrkkkkkGkk
  kbrbbbbbGbk
  kkrkkkkkGkk
  ..r.....G..
  ...........\`)
split("bars", { base: "bars", line: "k" }, {
  bar: { keys: "kb", pieces: ${pieces} },
  left: { keys: "r" },
  right: { keys: "G" },
})
sprite("p", { w: 11, h: 7 }, pose("bars", 5, 3))
`;

test("pieces: what shows of a layer between two sets of layers on a row goes, and pieces of size px or fewer but the largest", async () => {
  // between the posts: the bar's middle goes (what lies under it, nothing, shows); the two ends stay, too big for size 1
  assert.deepEqual((await rows(BAR('{ size: 1, between: [["left"], ["right"]] }'))).slice(2, 5), ["kkr.....Gkk", "kbr.....Gbk", "kkr.....Gkk"]);
  // no between: the middle is the largest piece and stays; the ends (6 px each) go at size 6, but not one touching keep
  assert.deepEqual((await rows(BAR("{ size: 6 }"))).slice(2, 5), ["..rkkkkkG..", "..rbbbbbG..", "..rkkkkkG.."]);
  assert.deepEqual((await rows(BAR('{ size: 6, keep: ["right"] }'))).slice(2, 5), ["..rkkkkkGkk", "..rbbbbbGbk", "..rkkkkkGkk"]);
  await assert.rejects(load({ "art.dgpx.js": PAL + BAR('{ size: 0 }') }), (e: unknown) => e instanceof DgpxError && /pieces of layer 'bar' is \{"size":0\}; it is \{ size, keep\?, between\?, lowLeft\? \}/.test(e.message));
  await assert.rejects(load({ "art.dgpx.js": PAL + BAR('{ size: 2, between: [["left"]] }') }), (e: unknown) => e instanceof DgpxError && /pieces of layer 'bar'/.test(e.message));
});

test("pieces: where the layer's fill is left beside the clear by what went, it takes the line key", async () => {
  // the left post on one row only: the bar goes between the posts on that row, and its fill under the gap turns to the line key
  const art = `sprite("bars", \`
  ........G..
  kkkkkkkkGkk
  kbrbbbbbGbk
  kbbbbbbbGbk
  kkkkkkkkGkk
  ........G..\`)
split("bars", { base: "bars", line: "k" }, {
  bar: { keys: "kb", pieces: { size: 1, between: [["left"], ["right"]] } },
  left: { keys: "r" },
  right: { keys: "G" },
})
sprite("p", { w: 11, h: 6 }, pose("bars", 5, 3))
`;
  assert.deepEqual((await rows(art)).slice(1, 5), ["kkkkkkkkGkk", "kbr.....Gbk", "kbbkkkkkGbk", "kkkkkkkkGkk"]);
});

test("a layer hung at a joint below a pixel-less one closes its notches with the rod's limb", async () => {
  // the boot hangs on a pixel-less ankle on the shin: the clear cell its drawing holds on three sides closes as the leg's notch
  const notched = FIG().replace("  .....kkkk....\n  .....kWWk....", "  .....kkkk....\n  .....k.Wk....").replace(
    'boot: { rect: [0, 12, 13, 2], attach: "shin", joint: [6.5, 12] },',
    'ankle: { attach: "shin", joint: [6.5, 12] },\n  boot: { rect: [0, 12, 13, 2], attach: "ankle", joint: [6.5, 12] },',
  );
  assert.equal((await rows(posed(notched)))[13], ".....kkWk....");
});

test("rod bits: a limb's pieces of bits fill px or fewer after the lines go, piece by piece, unless touching what hangs from it", async () => {
  // a wide body over the knee leaves a 2 px piece of the thigh showing above it, apart from the rest of the leg
  const art = `sprite("leg", \`
  .......b.....
  ....kkkkkkk..
  ....kGGGGGk..
  ....kkkkkkk..
  .......b.....
  .......s.....
  .......s.....
  .......s.....
  ......kkk....
  ......kWk....\`)
split("leg", { base: "leg", line: "k" }, {
  thigh: { rect: [0, 0, 13, 1], joint: [7.5, 0], rod: { width: 1, sliver: 0, BITS } },
  shin: { rect: [0, 4, 13, 4], attach: "thigh", joint: [7.5, 4], rod: { width: 1, sliver: 0 } },
  boot: { rect: [0, 8, 13, 2], attach: "shin", joint: [7.5, 8] },
  body: { rect: [0, 1, 13, 3] },
})
sprite("p", { w: 13, h: 10 }, pose("leg", 6, 5))
`;
  // without bits the thigh's top px shows above the body, lined; with bits: 2 it goes (1 fill px), the leg below kept
  const top = async (bits: string) => (await rows(art.replace("BITS", bits)))[0];
  assert.equal(await top("bits: 2"), ".............");
  assert.equal((await top("sliver: 0")).includes("b"), true);
  await assert.rejects(load({ "art.dgpx.js": PAL + art.replace("BITS", "bits: 0") }), (e: unknown) => e instanceof DgpxError && /rod of layer 'thigh'.*bits\?, even\?/.test(e.message));
});
