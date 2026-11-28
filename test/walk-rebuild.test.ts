// Options for rebuilding a walk through pose(): rods drawn by rows (shape "rows", even, stripe, cut), a straight reach,
// a picture stretched between its joint and the rest (stretch), and clean-ups where layers' edges meet (yields, seam, strip, thin).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)
pal({ k: "#1a1424", b: "#705347", s: "#f9af7e", e: "#efb79a", G: "#f4c66f", W: "#fff3d9", r: "#c2261f" })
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
// a body on one leg of rods; the leg draws nothing at rest (rods only), 15 px wide
const LEG = (thigh: string, shin: string, extra = "") => `sprite("body", \`
  .....kkkkk.....
  .....kGGGk.....
  .....kkkkk.....\`)
sprite("base", { w: 15, h: 20 }, stamp("body", 7, 1))
split("leg", { base: "base", line: "k" }, {
  body: { rect: [0, 0, 15, 3] },
  thigh: { attach: "body", joint: [7.5, 3], rod: ${thigh} },
  shin: { attach: "thigh", joint: [7.5, 10], rod: ${shin}, bend: [0, 160] },
  ankle: { attach: "shin", joint: [7.5, 16] },${extra}
})
`;
const posed = (fig: string, offsets = "") => `${fig}sprite("p", { w: 15, h: 20 }, pose("leg", 7, 10${offsets ? `, ${offsets}` : ""}))\n`;
const span = (row: string, k: string) => [row.indexOf(k), row.lastIndexOf(k)];

test("rod shape rows: width px across each row, one more once the slant thins it, its last row at its width when nothing rod hangs from it", async () => {
  const up = await rows(posed(LEG('{ width: 3, shape: "rows", keys: "s" }', '{ width: 3, shape: "rows", keys: "b" }')));
  assert.deepEqual(span(up[5], "s"), [6, 8]);
  assert.deepEqual(span(up[13], "b"), [6, 8]);
  // the knee forward: the slanted thigh's rows hold 4 (3 * (1 - cos) > 0.6), the shin's last row 3
  const bent = await rows(posed(LEG('{ width: 3, shape: "rows", keys: "s" }', '{ width: 3, shape: "rows", keys: "b" }'), "{ body: [0, 4], ankle: { reach: [0, 0] } }"));
  const widths = bent.map((r) => r.split("").filter((c) => c === "s").length).filter((n) => n > 0);
  assert.ok(widths.includes(4), bent.join("\n"));
  // standing straight 40 degrees off upright: the shin's rows hold 4, its last row 3 (nothing rod hangs from it)
  const leaning = await rows(posed(LEG('{ width: 3, shape: "rows", keys: "s" }', '{ width: 3, shape: "rows", keys: "b" }'), "{ ankle: { reach: [5, -7], straight: true } }"));
  const shinRows = leaning.filter((r) => r.includes("b")).map((r) => r.split("").filter((c) => c === "b").length);
  assert.deepEqual([Math.max(...shinRows), shinRows[shinRows.length - 1]], [4, 3], leaning.join("\n"));
});

test("rod even, stripe and cut: a limb drawn by rows keeps even side lines, a shade column on one side, nothing above its cut", async () => {
  const fig = LEG('{ width: 3, shape: "rows", keys: "s", past: [2, 0], even: true, stripe: { key: "e", side: "right", from: 0, rows: 3 }, cut: 4 }', '{ width: 3, shape: "rows", keys: "s" }');
  const r = await rows(posed(fig));
  // nothing of the thigh above row 4 (its run past the joint cut), the shade on its right end for rows 3-5 (from its joint row)
  assert.equal(r[3].includes("s") || r[3].includes("e"), false);
  assert.deepEqual([4, 5, 6].map((y) => r[y].replace(/[k.]/g, "")), ["sse", "sse", "sss"]);
  // the cut moves with the limb's top joint: the body down 2, the thigh's first row 6
  const down = await rows(posed(fig, "{ body: [0, 2] }"));
  assert.equal(down[5].includes("s"), false);
  assert.equal(down[6].includes("s") || down[6].includes("e"), true);
  await assert.rejects(load({ "art.dgpx.js": PAL + LEG('{ width: 3, shape: "rows", stripe: { key: "e", side: "up", rows: 3 } }', "{ width: 3 }") }), (e: unknown) => e instanceof DgpxError && /rod of layer 'thigh'.*stripe\?/.test(e.message));
});

test("reach straight: both rods in one line to the place, the knee at its share of the way at rest, as long as that makes them", async () => {
  await withRenderer(posed(LEG('{ width: 1, keys: "s" }', '{ width: 1, keys: "s" }'), "{ ankle: { reach: [3, 2], straight: true } }"), (r) => {
    r.build("p");
    const note = r.poses.find((n) => n.asset === "p")!;
    const at = (l: string) => note.joints.find((j) => j.layer === l)!.at;
    const [hip, knee, ankle] = [at("thigh"), at("shin"), at("ankle")];
    // the ankle on the place, the knee on the line at 7 / 13 of the way
    assert.deepEqual(ankle.map((v) => +v.toFixed(3)), [10.5, 18]);
    const share = Math.hypot(knee[0] - hip[0], knee[1] - hip[1]) / Math.hypot(ankle[0] - hip[0], ankle[1] - hip[1]);
    assert.ok(Math.abs(share - 7 / 13) < 1e-6, String(share));
    const cross = (knee[0] - hip[0]) * (ankle[1] - hip[1]) - (knee[1] - hip[1]) * (ankle[0] - hip[0]);
    assert.ok(Math.abs(cross) < 1e-6);
  });
  await assert.rejects(load({ "art.dgpx.js": PAL + posed(LEG('{ width: 1, keys: "s" }', '{ width: 1, keys: "s" }'), "{ ankle: { straight: true } }") }).then(({ project }) => new Renderer(project).build("p")), (e: unknown) => e instanceof DgpxError);
});

test("stretch: the part above the elbow is redrawn between the joint and the rest of it, which the pose moves", async () => {
  // a 1 px sleeve column (rows 1-3) over a hand (rows 4-5); the hand moved 2 right: the sleeve leans in steps, its top kept
  const art = `sprite("arm", \`
  ..........
  ...s......
  ...s......
  ...s......
  ..rrr.....
  ..rrr.....\`)
split("a", { base: "arm", line: "k" }, { arm: { keys: "sr", stretch: { cells: { "1": [3, 3], "2": [3, 3], "3": [3, 3], "4": [2, 4] }, elbow: 4, edge: "left" } } })
sprite("p", { w: 10, h: 6 }, pose("a", 5, 3, { arm: { stretch: [2, 0] } }))
sprite("q", { w: 10, h: 7 }, pose("a", 5, 3, { arm: { stretch: [0, 1] } }))
`;
  const p = await rows(art);
  assert.equal(p[1].indexOf("s"), 3);
  assert.deepEqual([p[4], p[5]], ["....rrr...", "....rrr..."]);
  assert.ok(p[3].indexOf("s") > 3);
  // dropped a row: a sleeve row repeated, the hand a row down
  const q = await rows(art, "q");
  assert.deepEqual(q.filter((r) => r.includes("s")).length, 4);
  await assert.rejects(load({ "art.dgpx.js": PAL + art.replace('"edge": "left"', '"edge": "up"').replace("edge: \"left\"", "edge: \"up\"") }), (e: unknown) => e instanceof DgpxError && /stretch of layer 'arm'/.test(e.message));
});

test("yields: within its rect, a layer gives way in each column where a given layer lies under the rect's bottom row", async () => {
  // a tab over the thigh: the columns the thigh holds under the tab's bottom row show it
  const fig = LEG('{ width: 3, shape: "rows", keys: "s", past: [2, 0] }', '{ width: 1, keys: "b" }').replace("body: { rect: [0, 0, 15, 3] },", "body: { rect: [0, 0, 15, 3], yields: { rect: [5, 1, 5, 2], to: [\"thigh\"] } },");
  const r = await rows(posed(fig));
  assert.equal(r[2].slice(5, 10).replace(/k/g, "").includes("s"), true);
  assert.equal(r[0], ".....kkkkk.....");
});

test("seam, strip and thin: a line between another layer and the layer's own fill becomes one, a limb behind keeps a fill px, a doubled edge goes", async () => {
  // two posts side by side, the back one (b) right of the front one (s), each outlined by the picture itself
  const art = (opts: string) => `sprite("two", \`
  ...........
  .kskkbbbk..
  .kskkbbbk..
  .kskkbbbk..
  ...........\`)
split("t", { base: "two", line: "k" }, {
  back: { rect: [4, 0, 7, 5]${opts} },
  front: { rect: [0, 0, 4, 5] },
})
sprite("p", { w: 11, h: 5 }, pose("t", 5, 2))
`;
  // the back's line beside the front's line and its own fill takes that fill (rows with something above and below)
  assert.equal((await rows(art(', seam: [{ with: ["front"], beside: "line" }]')))[2], ".kskbbbbk..");
  await assert.rejects(load({ "art.dgpx.js": PAL + art(', seam: [{ with: ["nope"] }]') }), (e: unknown) => e instanceof DgpxError && /seam of layer 'back'/.test(e.message));
  await assert.rejects(load({ "art.dgpx.js": PAL + art(', strip: [{ with: ["front"], line: "z" }]') }), (e: unknown) => e instanceof DgpxError && /strip of layer 'back'/.test(e.message));
  await assert.rejects(load({ "art.dgpx.js": PAL + art(", thin: [{}]") }), (e: unknown) => e instanceof DgpxError && /thin of layer 'back'/.test(e.message));
});
