// Small character checks and options: expect("shows"), the line-clump look entry, bend: "oneway", and a split's close: false.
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

async function withRenderer<T>(body: string, use: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}

test("shows: a part moved behind the body is told, frame by frame, under the share asked", async () => {
  const body = `sprite("pic", \`
  kkk....
  kGk.rr.
  kkk.rr.\`)
split("pic", { base: "pic" }, { arm: { rect: [4, 1, 2, 2] }, body: { rect: [0, 0, 3, 3] } })
anim("a", { w: 7, h: 3, frames: 2, loop: false }, frame(pose("pic", 3, 1)), frame(pose("pic", 3, 1, { arm: [-3, 0] })))
expect("a", "shows", "arm")
expect("a", "shows", "arm", 2)
`;
  await withRenderer(body, (r) => {
    const w = checkArt(r, ["a"]).warnings.filter((x) => x.rule === "expect");
    assert.deepEqual(
      w.map((x) => [x.message, x.frames]),
      [
        [`expect("a", "shows"): less than 25% shows: 'arm' 0% in frame 1 (a part all but hidden reads as gone)`, [1]],
        [`expect("a", "shows"): takes a layer or a list of layers and the least share of each that shows, above 0 and 1 at most (0.25)`, undefined],
      ],
    );
  });
});

test("line pass: front to back, so a rod behind whose fill the front one's line covered draws no second line beside it", async () => {
  const body = `sprite("two", \`
  .kkkkk.
  .kGGGk.
  .kkkkk.
  ...bs..
  ...bs..
  ...bs..
  ...bs..
  ...bs..
  .......\`)
split("two", { base: "two", line: "k" }, {
  back: { rect: [3, 3, 1, 5], attach: "body", joint: [3.5, 3], tip: [3.5, 8], rod: { width: 1 } },
  front: { rect: [4, 3, 1, 5], attach: "body", joint: [4.5, 3], tip: [4.5, 8], rod: { width: 1 } },
  body: { rect: [0, 0, 7, 3] },
})
sprite("p", { w: 7, h: 9 }, pose("two", 3, 4))
`;
  await withRenderer(body, (r) => {
    // the back rod's one column is under the front one's line: no line of its own beside it (it was "..kksk.")
    assert.equal(ascii(r.build("p").frames[0], r.keys).split("\n")[4], "...ksk.");
    assert.deepEqual(checkArt(r, ["p"]).look.filter((l) => l.rule === "line-clump"), []);
  });
});

// a body on one leg: thigh and shin hang from (5.5, 4) and the knee, the boot from the ankle (5.5, 12)
const FIG = (opts: string, knee: string, shin: string) => `sprite("fig", \`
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
split("fig", { base: "fig", line: "k"${opts} }, {
  thigh: { rect: [0, 4, 11, 4], attach: "body", joint: [5.5, 4], rod: { width: 3, keys: "b" } },
  shin: { rect: [0, 8, 11, 4], attach: "thigh", joint: ${knee}, rod: { width: 3, keys: "s" }${shin} },
  boot: { rect: [0, 12, 11, 2], attach: "shin", joint: [5.5, 12] },
  body: { rect: [0, 0, 11, 4] },
})
`;

test('bend "oneway": the side the joint bends at rest, all the way round; a joint straight at rest has to be told', async () => {
  // the knee a column forward at rest: thigh -14 degrees, shin 14, bent 28.1 to the plus side: [0, 180]; turned 40 back, -11.9
  const body = `${FIG("", "[6.5, 8]", ', bend: "oneway"')}sprite("p", { w: 11, h: 14 }, pose("fig", 5, 7, { shin: [0, 0, -40] }))
sprite("q", { w: 11, h: 14 }, pose("fig", 5, 7, { body: [0, 2], boot: { reach: [0, 0] } }))
`;
  await withRenderer(body, (r) => {
    const look = checkArt(r, ["p", "q"]).look.filter((l) => l.rule === "bend");
    assert.deepEqual(look.map((l) => l.asset), ["p"]);
    assert.match(look[0].message, /bends 'shin' -11\.9 degrees at its joint .* outside \[0, 180\]/);
    // the reach bends the knee forward, the side "oneway" allows
    assert.ok(r.poses.find((n) => n.asset === "q")!.bends[0].deg > 0);
  });
  await assert.rejects(load({ "art.dgpx.js": PAL + FIG("", "[5.5, 8]", ', bend: "oneway"') }), (e: unknown) => e instanceof DgpxError && /layer 'shin' has bend "oneway", the side it bends at rest, but it is straight at rest \(0\.0 degrees\)/.test(e.message));
});

test("line-clump: a cell the line pass closed between lines only touches no fill, and is told", async () => {
  const body = FIG("", "[5.5, 8]", "") + `sprite("p", { w: 11, h: 14 }, pose("fig", 5, 7, { thigh: [0, 0, -30], shin: [0, 0, 60] }))\n`;
  await withRenderer(body, (r) => {
    const look = checkArt(r, ["p"]).look.filter((l) => l.rule === "line-clump");
    assert.deepEqual(look.map((l) => [l.message, l.at]), [[`frame 0: pose("fig") draws 1 line px touching no fill on any side: a line on a line where parts meet`, [[4, 7]]]]);
  });
});

test("close: false leaves a clear cell held on three sides by one limb open", async () => {
  const pose = `sprite("p", { w: 11, h: 14 }, pose("fig", 5, 7, { thigh: [0, 0, -30], shin: [0, 0, 60] }))\n`;
  const row = async (opts: string) => withRenderer(FIG(opts, "[5.5, 8]", "") + pose, (r) => ascii(r.build("p").frames[0], r.keys).split("\n")[7]);
  assert.equal(await row(""), "....kksssk.");
  assert.equal(await row(", close: false"), ".....ksssk.");
  await assert.rejects(load({ "art.dgpx.js": PAL + FIG(", close: 1", "[5.5, 8]", "") }), (e: unknown) => e instanceof DgpxError && /split 'fig': close is 1; it is true .* or false/.test(e.message));
});
