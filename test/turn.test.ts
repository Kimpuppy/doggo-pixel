// Turning parts: a quarter turn moves pixels exactly wherever the pivot is; any other angle is RotSprite's and
// leaves a turn look entry with what it surely lost (dots, sections, materials apart) and what to try; pose() turns a layer about
// its joint, what attaches to it turning with it; expect() reads where turned layers went.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { Raster } from "../src/render/raster.ts";
import { turnLoss } from "../src/render/turnloss.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)
pal({ k: "#1a1424", c: "#30282e", C: "#4b4147", s: "#f9af7e", W: "#fff3d9", b: "#705347", G: "#f4c66f" })
ramps("kcC", "ksW", "kbG")
`;
// a shield: a light face with a white dot, a gold band, a dark face with a skin dot
const SHIELD = `sprite("_shield", \`
  kkkkkkkkk
  kCCCCCCCk
  kCWCCCCCk
  kCCCCCCCk
  kGGGGGGGk
  kcccccccc
  kcccsccck
  kcccccccc
  kkkkkkkkk\`)
`;
// an arm hanging from its shoulder (5, 2), a hand attached to it
const STICK = `sprite("stick", \`
  .......
  .......
  .....b.
  .....b.
  .....b.
  .....W.
  .......\`)
split("stick", { base: "stick" }, { arm: { rect: [5, 2, 1, 3], joint: [5, 2] }, hand: { rect: [5, 5, 1, 1], attach: "arm" } })
`;

async function withRenderer<T>(body: string, use: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}

const rows = (s: string[]) => {
  const r = new Raster(s[0].length, s.length);
  s.forEach((row, y) => [...row].forEach((ch, x) => (r.data[y * r.w + x] = ch === "." ? 0 : Number(ch))));
  return r;
};

test("stamp rot 90 about a pivot off the grid moves every pixel; a quarter turn leaves no turn note", async () => {
  // a 3x2 part turned about its middle (1.5, 1): its bottom row comes to the left column
  const body = `sprite("_p", \`
  csW
  bGk\`)
sprite("s", { w: 6, h: 6 }, stamp("_p", 3, 3, { rot: 90 }))
`;
  await withRenderer(body, (r) => {
    assert.equal(ascii(r.build("s").frames[0], r.keys), ["......", "......", "..bc..", "..Gs..", "..kW..", "......"].join("\n"));
    assert.deepEqual(r.turns, []);
  });
});

test("turnLoss: a dot no pixel comes from, a section in pieces, materials apart, a thin part", () => {
  // keys 1 c, 2 G, 3 s, 4 W, each its own material; W a light dot in the dark c
  const lum = (k: number) => [0, 0.3, 0.7, 0.6, 0.95][k];
  const mat = (k: number) => k;
  const src = rows(["11111", "14111", "11111", "22222", "33333"]);
  // the turn (here none) took the dot's pixel and the band's middle from the c above
  const img = src.clone();
  const from = Int32Array.from(src.data, (_, i) => i);
  for (const i of [6, 17]) [img.data[i], from[i]] = [1, 0];
  const a = turnLoss(src, { img, pivot: { x: 0, y: 0 }, from }, 0, { x: 0, y: 0 }, mat, lum, new Set());
  assert.deepEqual(a, { dots: [{ key: 4, at: [1, 1] }], sections: [{ key: 2, size: 5, pieces: 2, at: [2, 3] }], apart: [], thin: false });
  // c beside s; turned, a new pixel (from no source pixel) comes between them everywhere
  const b = turnLoss(rows(["13", "13"]), { img: rows(["123", "123"]), pivot: { x: 0, y: 0 }, from: Int32Array.from([0, -1, 1, 2, -1, 3]) }, 0, { x: 0, y: 0 }, mat, lum, new Set());
  assert.deepEqual(b, { dots: [], sections: [], apart: [[1, 3]], thin: true });
});

test("the turn look: a part turned by RotSprite, what it lost and what to try, one entry over the frames", async () => {
  const body = `${SHIELD}anim("t", { w: 20, h: 20, frames: 2 }, stamp("_shield", 10, 10, { rot: 10 }))
sprite("q", { w: 20, h: 20 }, stamp("_shield", 10, 10, { rot: 270 }), stamp("_shield", 10, 10, { rot: 30, snap: true }))
`;
  await withRenderer(body, (r) => {
    const look = checkArt(r, ["t", "q"]).look.filter((l) => l.rule === "turn");
    assert.deepEqual(look.map((l) => [l.asset, l.frames]), [["t", [0, 1]], ["q", [0]]]);
    assert.deepEqual(look[0].at, [[8, 8]]);
    assert.equal(
      look[0].message,
      "'_shield' turned 10° by RotSprite: 1 dot lost (W); a small shape gone round or clumped isn't counted: look at it. To try: a quarter turn (90, 180, 270) moves its pixels exactly; 18.43 is the nearest clean angle (straight edges on even slopes, snap: true); keep small details (eyes, emblems) parts of their own, moved and not turned",
    );
    // the quarter turn left no entry; the snapped one is told by the angle it turned
    assert.match(look[1].message, /^'_shield' turned 26\.57° \(rot 30, snapped\) by RotSprite: /);
    assert.doesNotMatch(look[1].message, /nearest clean angle/);
  });
});

test("pose: [dx, dy, degrees] turns a layer about its joint, what attaches to it with it; a quarter turn is exact", async () => {
  const body = `${STICK}anim("swing", { w: 7, h: 7, frames: 3 }, frame(pose("stick", 3, 3)), frame(pose("stick", 3, 3, { arm: [0, 0, 90] })), frame(pose("stick", 3, 3, { arm: [1, 0, 90] })))
`;
  await withRenderer(body, (r) => {
    const f = r.build("swing").frames.map((x) => ascii(x, r.keys).split("\n")[2]);
    // the arm swung up from hanging to pointing left, the hand at its end; then 1 px right
    assert.deepEqual(f, [".....b.", ".Wbbb..", "..Wbbb."]);
    const note = r.poses.find((n) => n.asset === "swing" && n.frame === 1)!;
    assert.deepEqual([note.turns, note.moved, note.offsets], [{ arm: 90, hand: 90 }, ["arm 0,0 r90", "hand 0,0 r90"], { arm: [0, 0], hand: [0, 0] }]);
    assert.deepEqual([note.places.arm.cx, note.places.arm.bottom, note.places.hand.cx], [3, 2, 1]);
    assert.deepEqual(r.turns, []);
  });
});

test("pose: a layer turned without a joint, a joint that isn't [x, y], a track following a turned layer", async () => {
  await assert.rejects(
    load({ "art.dgpx.js": PAL + STICK.replace("joint: [5, 2]", "joint: 5") }),
    (e: unknown) => e instanceof DgpxError && /split 'stick': joint of layer 'arm' is 5; it is \[x, y\] in the picture/.test(e.message),
  );
  const body = `${STICK}sprite("a", { w: 7, h: 7 }, pose("stick", 3, 3, { hand: [0, 0, 30] }))
anim("swing", { w: 7, h: 7, frames: 2 }, frame(pose("stick", 3, 3)), frame(pose("stick", 3, 3, { arm: [0, 0, 90] })))
sprite("dot", { w: 7, h: 7 }, px(0, 0, "c"))
anim("both", { tracks: ["swing", { asset: "dot", follow: "arm" }] })
`;
  await withRenderer(body, (r) => {
    assert.throws(
      () => r.build("a"),
      (e: unknown) => e instanceof DgpxError && /'hand' turns 30 degrees but has no joint to turn about/.test(e.message) && e.hint === "give split 'stick' layer 'hand' joint: [x, y], at pixel edges in the picture; it meets 'arm' round [5.5, 5]",
    );
    assert.throws(() => r.build("both"), (e: unknown) => e instanceof DgpxError && /track 'dot' follows 'arm', which a pose\(\) turns at 125 ms/.test(e.message));
  });
});

test("pose: the joint a hint gives an arm beside its body is the upper end of where they meet, not their middle", async () => {
  // an arm 2 px wide down the body's whole left side: they meet from y 1.5 to 5.5
  const body = `sprite("duo", \`
  ..kkk
  bbkck
  bbkck
  bbkck
  bbkck
  bbkkk\`)
split("duo", { base: "duo" }, { body: { rect: [2, 0, 3, 6] }, arm: { rect: [0, 1, 2, 5], attach: "body" } })
sprite("d", { w: 5, h: 6 }, pose("duo", 2, 3, { arm: [0, 0, 20] }))
`;
  await withRenderer(body, (r) => {
    assert.throws(
      () => r.build("d"),
      (e: unknown) => e instanceof DgpxError && e.hint === "give split 'duo' layer 'arm' joint: [x, y], at pixel edges in the picture; it lies beside 'body' from y 1.5 to 5.5: its upper end, where it hangs from (a shoulder, a hip), is round [2, 2]",
    );
  });
});

test("expect() reads where a turned layer went: off the ground, and a jump of its far end", async () => {
  const body = `${STICK}anim("swing", { w: 7, h: 7, frames: 2 }, frame(pose("stick", 3, 3)), frame(pose("stick", 3, 3, { arm: [0, 0, 90] })))
expect("swing", "ground", ["hand"])
expect("swing", "steady", "hand", 2)
`;
  await withRenderer(body, (r) => {
    const w = checkArt(r, ["swing"]).warnings.filter((x) => x.rule === "expect");
    assert.deepEqual(
      w.map((x) => [x.frames, x.message]),
      [
        [[1], `expect("swing", "ground"): in frame 1 none of 'hand' stands on the ground row (5)`],
        [[0, 1], `expect("swing", "steady"): 'hand' moves more than 2 px from one frame to the next: 0->1: 5 px, 1->0: 5 px`],
      ],
    );
  });
});
