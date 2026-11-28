// Skeleton assembly in pose(): a rod layer is drawn by rule along its bone at a fixed width, fill only; after the stack the rods
// are outlined once (never on a part in front, never between rods of one limb; a clear cell held by one limb is closed, one held
// by two parts left open); a rod showing 3 px or fewer is left out; a layer's picture is its whole drawing; angles snap to those
// its drawing was checked at.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)
pal({ k: "#1a1424", b: "#705347", s: "#f9af7e", G: "#f4c66f", W: "#fff3d9", r: "#c2261f" })
`;
// a body on one leg: thigh and shin rods 1 px wide (joints on pixel middles), a drawn boot, the body in front
const FIG = (shin = "", extra = "", boot = "") => `sprite("fig", \`
  ...kkkkk...
  ...kGGGk...
  ...kGGGk...
  ...kkkkk...
  .....b.....
  .....b.....
  .....b.....
  .....b.....
  .....s.....
  .....s.....
  .....s.....
  .....s.....
  ....kkkk...
  ....kWWk...\`)
split("fig", { base: "fig", line: "k" }, {
  thigh: { rect: [0, 4, 11, 4], attach: "body", joint: [5.5, 4], rod: { width: 1 } },
  shin: { rect: [0, 8, 11, 4], attach: "thigh", joint: [5.5, 8], rod: { width: 1${shin} }, bend: [0, 150] },
  boot: { rect: [0, 12, 11, 2], attach: "shin", joint: [5.5, 12]${boot} },
  body: { rect: [0, 0, 11, 4] },${extra}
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

test("rods: drawn along their bones in the keys read off the picture, outlined once: on the clear, not on the body in front, not between thigh and shin", async () => {
  const body = `${FIG()}sprite("rest", { w: 11, h: 14 }, pose("fig", 5, 7))
sprite("crouch", { w: 11, h: 14 }, pose("fig", 5, 7, { body: [0, 2], boot: { reach: [0, 0] } }))
`;
  await withRenderer(body, (r) => {
    const text = (a: string) => ascii(r.build(a).frames[0], r.keys).split("\n");
    assert.deepEqual(text("rest").slice(3), ["...kkkkk...", "....kbk....", "....kbk....", "....kbk....", "....kbk....", "....ksk....", "....ksk....", "....ksk....", "....ksk....", "....kkkk...", "....kWWk..."]);
    // the knee forward, thigh and shin one outline round it, the boot where it stood
    assert.deepEqual(text("crouch").slice(5), ["...kkkkk...", "....kbbk...", ".....kbk...", "......kbk..", "......ksk..", ".....ksk...", "....kssk...", "....kkkk...", "....kWWk..."]);
    const note = r.poses.find((n) => n.asset === "crouch")!;
    assert.deepEqual(note.rods.map((x) => [x.layer, x.width, x.cells, x.shown, x.dropped]), [["thigh", 1, 4, 4, false], ["shin", 1, 4, 4, false]]);
    assert.deepEqual(note.joints.map((j) => [j.layer, j.parent ?? null]), [["thigh", null], ["shin", "thigh"], ["boot", "shin"]]);
  });
});

test("rods: one showing 3 px or fewer is left out and told; what lies behind it shows", async () => {
  // a plate in front over the shin's top three rows: one shin px would show
  const plate = `
  plate: { rect: [3, 8, 5, 3], keys: "r" },`;
  const body = FIG(', keys: "s"', plate).replace(".....s.....\n  .....s.....\n  .....s.....\n  .....s.....", "...rrrrr...\n  ...rrrrr...\n  ...rrrrr...\n  .....s.....") + `sprite("p", { w: 11, h: 14 }, pose("fig", 5, 7, { body: [0, 0] }))
`;
  await withRenderer(body, (r) => {
    r.build("p");
    assert.deepEqual(r.poses.find((n) => n.asset === "p")!.rods.map((x) => [x.layer, x.shown, x.dropped]), [["thigh", 4, false], ["shin", 1, true]]);
    const look = checkArt(r, ["p"]).look.filter((l) => l.rule === "rod");
    assert.deepEqual(look.map((l) => l.message), [`frame 0: pose("fig") leaves out rod 'shin': 1 of its 4 px showed, a sliver, so what lies behind it shows instead`]);
  });
});

test("picture: a layer draws its whole drawing, the part hidden at rest too, and takes the pixels it matches without a seed", async () => {
  const body = `sprite("duo", \`
  .......
  .kkkkk.
  .kGGGk.
  .kGGGk.
  .kkkkk.
  ..r....
  ..r....\`)
sprite("arm_full", \`
  .......
  .......
  ..r....
  ..r....
  ..r....
  ..r....
  ..r....\`)
split("duo", { base: "duo" }, { arm: { picture: "arm_full" }, body: { rect: [0, 0, 7, 5] } })
sprite("out", { w: 7, h: 7 }, pose("duo", 3, 3, { arm: [-2, 0] }))
`;
  await withRenderer(body, (r) => {
    assert.deepEqual(ascii(r.build("out").frames[0], r.keys).split("\n").map((row) => row[0]), [".", ".", "r", "r", "r", "r", "r"]);
  });
});

test("angles: a layer's angle in all goes to the nearest it was checked at", async () => {
  const body = `${FIG("", "", ", angles: [0, 90]")}sprite("a", { w: 11, h: 14 }, pose("fig", 5, 7, { body: [0, 2], boot: { reach: [0, 0], turn: 30 } }))
sprite("b", { w: 11, h: 14 }, pose("fig", 5, 7, { boot: [0, 0, 60] }))
`;
  await withRenderer(body, (r) => {
    r.build("a");
    r.build("b");
    assert.equal(r.poses.find((n) => n.asset === "a")!.turns.boot, undefined);
    assert.equal(r.poses.find((n) => n.asset === "b")!.turns.boot, 90);
  });
});

test("rods, pictures and angles: what they tell when written wrong", async () => {
  const loads = async (art: string, message: RegExp) => assert.rejects(load({ "art.dgpx.js": PAL + art }), (e: unknown) => e instanceof DgpxError && message.test(e.message));
  await loads(FIG().replace('{ base: "fig", line: "k" }', '{ base: "fig" }'), /layer 'thigh' is a rod, drawn fill only and outlined after the stack, but the split has no line key/);
  await loads(FIG().replace('joint: [5.5, 12] }', "}"), /layer 'shin' is a rod, drawn along its bone from its joint to that of the layer hanging from it \(or its tip\), but no layer hangs from it at a joint and it has no tip/);
  await loads(FIG().replace("rod: { width: 1 } },\n  shin", "rod: { width: 0 } },\n  shin"), /rod of layer 'thigh' is \{"width":0\}; it is \{ width, keys\?, open\?, sliver\?, past\?, start\?, shape\?, shade\?, light\?, lit\?, bits\?, even\?, stripe\?, cut\?, hem\? \}/);
  await loads(FIG().replace("rect: [0, 0, 11, 4] }", 'rect: [0, 0, 11, 4], picture: "nope" }'), /picture of layer 'body' is "nope", which is not an asset/);
  await loads(FIG().replace("rect: [0, 0, 11, 4] }", "rect: [0, 0, 11, 4], angles: [0] }"), /layer 'body' has angles but no joint to turn about/);
  const body = `${FIG().replace("rect: [0, 0, 11, 4] }", 'rect: [0, 0, 11, 4], picture: "small" }')}sprite("small", { w: 2, h: 2 }, px(0, 0, "G"))
sprite("p", { w: 11, h: 14 }, pose("fig", 5, 7))
`;
  await withRenderer(body, (r) => assert.throws(() => r.build("p"), (e: unknown) => e instanceof DgpxError && /picture of layer 'body' is 'small', 2x2; it is the split's size, 11x14/.test(e.message)));
});

test("a pose's picture: the layer drawn from another drawing, moved by by; the top layer a reach turns may move", async () => {
  const body = `sprite("duo", \`
  .......
  .kkkkk.
  .kGGGk.
  .kGGGk.
  .kkkkk.
  ..r....
  ..r....\`)
sprite("arm_alt", \`
  .......
  .......
  .......
  .......
  .......
  ..b....
  ..b....\`)
split("duo", { base: "duo" }, { arm: { rect: [0, 5, 7, 2] }, body: { rect: [0, 0, 7, 5] } })
sprite("alt", { w: 7, h: 7 }, pose("duo", 3, 3, { arm: { picture: "arm_alt", by: [1, 0] } }))
${FIG()}sprite("hips", { w: 11, h: 14 }, pose("fig", 5, 7, { thigh: [1, 0], boot: { reach: [0, 0] } }))
`;
  await withRenderer(body, (r) => {
    assert.deepEqual(ascii(r.build("alt").frames[0], r.keys).split("\n").slice(5), ["...b...", "...b..."]);
    r.build("hips");
    const at = r.poses.find((n) => n.asset === "hips")!.joints.find((j) => j.layer === "thigh")!.at;
    // the hip moved 1 px with the thigh, the foot still reached
    assert.deepEqual(at, [6.5, 4]);
  });
});

test("bones view: the frames faded side by side, a rod's bone green, joints red", async () => {
  const { bonesView } = await import("../src/mcp/views.ts");
  const { decodePng } = await import("../src/output/png.ts");
  const png = decodePng(bonesView(4, 4, [() => 0, () => 0], [{ bones: [[0.5, 0.5, 0.5, 3.5, true]], joints: [[2.5, 2.5]] }, { bones: [], joints: [] }], 4));
  assert.deepEqual([png.w, png.h], [(4 * 2 + 1) * 4, 16]);
  const px = (x: number, y: number) => [...png.data.slice((y * png.w + x) * 4, (y * png.w + x) * 4 + 3)];
  assert.deepEqual(px(10, 10), [0xe0, 0x30, 0x30]);
  assert.deepEqual(px(2, 8), [0x2c, 0xb8, 0x4a]);
});

test("angles: an angle drawn as its own drawing is drawn as it is, the point it was turned about where the layer's turn puts it", async () => {
  // the boot turned 90 degrees by hand about [6.5, 12], a column right of its joint (5.5, 12): the turn about the joint puts that
  // point at (5.5, 13), so the drawing moves 1 left and 1 down
  const boot90 = `sprite("boot90", \`
  ...........
  ...........
  ...........
  ...........
  ...........
  ...........
  ...........
  ...........
  ...........
  ...........
  ...........
  ...........
  ......kk...
  ......kW...\`)
`;
  const body = `${FIG("", "", ', angles: [0, [90, "boot90", [6.5, 12]]]')}${boot90}sprite("p", { w: 11, h: 14 }, pose("fig", 5, 7, { boot: [0, 0, 80] }))
sprite("q", { w: 11, h: 14 }, pose("fig", 5, 7, { boot: [0, 0, 20] }))
`;
  await withRenderer(body, (r) => {
    const rows = ascii(r.build("p").frames[0], r.keys).split("\n");
    // its top row moved to row 13 (its second row off the frame); the shin's end is outlined where the boot left it, and
    // the cell held by the shin's lines and the boot hanging from it is closed as the leg's notch
    assert.deepEqual(rows.slice(12), [".....kk....", ".....kk...."]);
    assert.equal(r.poses.find((n) => n.asset === "p")!.turns.boot, 90);
    // nearer 0: the layer's own drawing, not turned
    assert.deepEqual(ascii(r.build("q").frames[0], r.keys).split("\n").slice(12), ["....kkkk...", "....kWWk..."]);
  });
  await assert.rejects(load({ "art.dgpx.js": PAL + FIG("", "", ', angles: [0, [90, "nope"]]') }), (e: unknown) => e instanceof DgpxError && /angles of layer 'boot': "nope" is not an asset/.test(e.message));
  await assert.rejects(load({ "art.dgpx.js": PAL + FIG("", "", ", angles: [0, [90]]") }), (e: unknown) => e instanceof DgpxError && /angles of layer 'boot' is \[0,\[90\]\]; it is a list of the angles its drawing was checked at/.test(e.message));
});

test("options for what was tuned on one character: a rod's sliver, how far a planted layer may stand off, and a bone's tip", async () => {
  // the plate over the shin's top three rows leaves 1 px of it showing: sliver 0 keeps it
  const plate = `
  plate: { rect: [3, 8, 5, 3], keys: "r" },`;
  const plated = (shin: string) => FIG(shin, plate).replace(".....s.....\n  .....s.....\n  .....s.....\n  .....s.....", "...rrrrr...\n  ...rrrrr...\n  ...rrrrr...\n  .....s.....");
  await withRenderer(`${plated(', keys: "s", sliver: 0')}sprite("p", { w: 11, h: 14 }, pose("fig", 5, 7))\n`, (r) => {
    r.build("p");
    assert.deepEqual(r.poses.find((n) => n.asset === "p")!.rods.find((x) => x.layer === "shin")!.dropped, false);
  });
  // the boot lifted 1 px: planted (1 px) still counts it on the ground, planted: 0 doesn't
  for (const [planted, grounded] of [["true", true], ["0", false]] as const) {
    const body = `${FIG("", "", `, bend: [-35, 25], planted: ${planted}`)}sprite("p", { w: 11, h: 14 }, pose("fig", 5, 7, { boot: { reach: [0, -1] } }))\n`;
    await withRenderer(body, (r) => {
      r.build("p");
      assert.equal(r.poses.find((n) => n.asset === "p")!.bends.find((b) => b.layer === "boot")!.grounded, grounded, `planted ${planted}`);
    });
  }
  // a tip: the boot's bone runs to its toe, so the ankle bends 90 degrees at rest instead of 0; a rod ends at its tip
  const toe = `${FIG("", "", ", bend: [-180, 180], tip: [7.5, 12]")}sprite("p", { w: 11, h: 14 }, pose("fig", 5, 7))\n`;
  await withRenderer(toe, (r) => {
    r.build("p");
    assert.equal(r.poses.find((n) => n.asset === "p")!.bends.find((b) => b.layer === "boot")!.deg, -90);
  });
  const tail = FIG().replace('boot: { rect: [0, 12, 11, 2], attach: "shin", joint: [5.5, 12] },', "").replace("....kkkk...\n  ....kWWk...", "...........\n  ...........").replace("rod: { width: 1 }, bend: [0, 150] },", "rod: { width: 1 }, bend: [0, 150], tip: [5.5, 12] },");
  await withRenderer(`${tail}sprite("p", { w: 11, h: 14 }, pose("fig", 5, 7))\n`, (r) => {
    r.build("p");
    assert.deepEqual(r.poses.find((n) => n.asset === "p")!.rods.find((x) => x.layer === "shin")!.to, [5.5, 12]);
  });
  const loads = async (art: string, message: RegExp) => assert.rejects(load({ "art.dgpx.js": PAL + art }), (e: unknown) => e instanceof DgpxError && message.test(e.message));
  await loads(FIG("", "", ", bend: [-35, 25], planted: -1"), /planted of layer 'boot' is -1; it is true or px, beside bend/);
  await loads(FIG("", "", ", tip: [5]"), /tip of layer 'boot' is \[5\]; it is \[x, y\] in the picture/);
  await loads(FIG().replace("rod: { width: 1 } },\n  shin", "rod: { width: 1 }, tip: [5.5, 8] },\n  shin"), /layer 'thigh' has a tip, but 'shin' hangs from it at a joint, which ends its bone/);
  await loads(FIG(", sliver: -1"), /rod of layer 'shin' is \{"width":1,"sliver":-1\}; it is \{ width, keys\?, open\?, sliver\?, past\?, start\?, shape\?, shade\?, light\?, lit\?, bits\?, even\?, stripe\?, cut\?, hem\? \}/);
});
