// The visiting order of the connected-region searches whose output shows it (a pose's specks and new holes, an approval cluster's
// px), and the pose searches whose order no output shows. Each pin was seen to fail with that order changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { changesSinceApproved, type Approval } from "../src/check/approved.ts";
import { connected, N4, N8, N8_ROWS } from "../src/core/regions.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

async function withRenderer<T>(art: string, use: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": art });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}

test("regions pin: a pose's specks piece is rewritten in the order found, a later cell counting an earlier one's new key", async () => {
  // the white piece (3,3)-(4,3): (3,3) alone has G 3, b 2 round it and takes G; (4,3) then has G 3 (with (3,3)), b 3 and takes G,
  // the first of keys on a tie. Rewritten the other way round, (4,3) first would take b (G 2, b 3)
  const art = `format(1)
pal({ k: "#1a1424", b: "#705347", e: "#efb79a", G: "#f4c66f", W: "#fff3d9" })
sprite("pic", \`
  ........
  .kkkkkk.
  .kGGbbk.
  .kGWWbk.
  .kbeeGk.
  .kkkkkk.
  ........\`)
split("t", { base: "pic", line: "k" }, { all: { rect: [0, 0, 8, 7], specks: { key: "W", size: 2, keys: "Gb" } } })
sprite("p", { w: 8, h: 7 }, pose("t", 4, 3))
`;
  const rows = await withRenderer(art, (r) => ascii(r.build("p").frames[0], r.keys).split("\n"));
  assert.deepEqual(rows, ["........", ".kkkkkk.", ".kGGbbk.", ".kGGGbk.", ".kbeeGk.", ".kkkkkk.", "........"]);
});

test("regions pin: a pose's new hole of several cells, branching, is listed in the order found", async () => {
  // the lid 1 px right closes the cup's opening at (3,1): the clear inside, a row with a stem down, is closed in now and open at rest
  const art = `format(1)
pal({ k: "#1a1424" })
sprite("cup", \`
  ..k....
  kkk.kkk
  k.....k
  kkk.kkk
  ..k.k..
  ..kkk..\`)
split("cup", { base: "cup" }, { walls: { rect: [0, 1, 7, 5] }, lid: { rect: [0, 0, 7, 1] } })
sprite("p", { w: 7, h: 6 }, pose("cup", 3, 3, { lid: [1, 0] }))
`;
  const holes = await withRenderer(art, (r) => {
    assert.equal(ascii(r.build("p").frames[0], r.keys).split("\n")[0], "...k...");
    return r.poses.find((n) => n.asset === "p")!.holes;
  });
  // last in first out, 4-way in the order right, left, down, up: the opening, the middle, the stem, then left, then right
  assert.deepEqual(holes, [[3, 1], [3, 2], [3, 3], [3, 4], [2, 2], [1, 2], [4, 2], [5, 2]]);
});

test("regions pin: an approval cluster's at is the first px drawn now that the search meets", async () => {
  const art = `format(1)
pal({ k: "#1a1424", w: "#f4ecd8", r: "#c03030" })
sprite("pic", \`
  kkkkkkkk
  k......k
  k..ww..k
  k......k
  kkkkkkkk\`)
`;
  // one cluster: (1,1) was w and is clear now, (0,2) was clear and is k now, (2,2) was r and is clear now, (3,2) was clear and is
  // w now. From (1,1) the search takes (2,2) before (0,2), and from (2,2) meets (3,2), drawn now, first
  const was = ["kkkkkkkk", "kw.....k", "..r.w..k", "k......k", "kkkkkkkk"];
  const approval: Approval = { state: "approved", at: "2026-11-02T12:00:00.000Z", w: 8, h: 5, frames: { "0": was }, colors: { k: "#1a1424", w: "#f4ecd8" } };
  const clusters = await withRenderer(art, (r) => changesSinceApproved(r, { format: 1, assets: { pic: approval } })[0].frames[0].clusters);
  assert.deepEqual(clusters, [{ x0: 0, y0: 1, x1: 3, y1: 2, cells: 4, at: [3, 2] }]);
});

// a grid of rows, "#" joining, "." not; cells as [x, y]
const grid = (rows: string[]) => ({ w: rows[0].length, h: rows.length, on: (j: number) => rows[Math.floor(j / rows[0].length)][j % rows[0].length] === "#" });
const xy = (w: number, cells: number[]) => cells.map((j) => [j % w, Math.floor(j / w)]);

test("regions: the shared tables and the order connected() gives a branching piece in, for N4, N8 and N8_ROWS", () => {
  assert.deepEqual(N4, [[1, 0], [-1, 0], [0, 1], [0, -1]]);
  assert.deepEqual(N8, [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]);
  const rows: [number, number][] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) rows.push([dx, dy]);
  assert.deepEqual(N8_ROWS, rows);

  // a cross with a corner cell off its right arm
  const g = grid([".#...", "###..", ".##.#", "...#."]);
  const from = (ways: typeof N4) => xy(g.w, connected(1, g, ways, new Uint8Array(g.w * g.h), g.on));
  // 4-way: the corner cells (3,3), (4,2) are not joined; last in first out, right, left, down, up
  assert.deepEqual(from(N4), [[1, 0], [1, 1], [1, 2], [2, 2], [0, 1], [2, 1]]);
  // 8-way as the table: down left (0,1) found last from (1,0), so taken first; (2,2) then reaches (3,3), which reaches (4,2)
  assert.deepEqual(from(N8), [[1, 0], [0, 1], [1, 2], [2, 2], [3, 3], [4, 2], [2, 1], [1, 1]]);
  // 8-way row by row
  assert.deepEqual(from(N8_ROWS), [[1, 0], [2, 1], [2, 2], [3, 3], [4, 2], [1, 2], [1, 1], [0, 1]]);
});

test("regions: connected() marks what it finds, joins by the cell reached from, wraps a tiled grid, and gives none from a seen start", () => {
  const g = grid(["##.#", "....", "#..."]);
  const seen = new Uint8Array(g.w * g.h);
  // plain bounds: (3,0) is not next to (0,0); the start is in the piece and marked whatever joins says
  assert.deepEqual(xy(g.w, connected(0, g, N4, seen, g.on)), [[0, 0], [1, 0]]);
  assert.deepEqual([...seen], [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(connected(1, g, N4, seen, g.on), []);
  assert.deepEqual(connected(2, g, N4, new Uint8Array(12), () => false), [2]);
  // a tiled grid: across the left edge to (3,0), across the top to (0,2)
  const tiled = { ...g, wrap: { x: true, y: true } };
  assert.deepEqual(xy(g.w, connected(0, tiled, N4, new Uint8Array(12), g.on)), [[0, 0], [0, 2], [3, 0], [1, 0]]);
  assert.deepEqual(xy(g.w, connected(0, { ...g, wrap: { x: true, y: false } }, N4, new Uint8Array(12), g.on)), [[0, 0], [3, 0], [1, 0]]);
  // joins(j, i): a neighbour joins by the cell it was reached from (a run of values each 1 more than the last)
  const v = [1, 2, 3, 9, 4, 5];
  assert.deepEqual(connected(0, { w: 6, h: 1 }, N4, new Uint8Array(6), (j, i) => v[j] === v[i] + 1), [0, 1, 2]);
});

// The two pose searches that were queues until a clean-up: a limb's bits and a layer's pieces. Their order shows in what they join.
// A limb's line px joined into its pieces.
const PAL7 = `format(1)
pal({ k: "#1a1424", b: "#705347", s: "#f9af7e", G: "#f4c66f", W: "#fff3d9", r: "#c2261f" })
`;
const poseRows = (art: string) => withRenderer(PAL7 + art, (r) => ascii(r.build("p").frames[0], r.keys).split("\n"));
// a bar behind two posts, as in an earlier test
const BARS = (grid: string, h: number, pieces: string) => `sprite("bars", \`${grid}\`)
split("bars", { base: "bars", line: "k" }, {
  bar: { keys: "kb", pieces: ${pieces} },
  left: { keys: "r" },
  right: { keys: "G" },
})
sprite("p", { w: 11, h: ${h} }, pose("bars", 5, ${Math.floor(h / 2)}))
`;
// a leg behind a wide body, as in an earlier test: the thigh shows 1 px above the body, the shin below it down to the boot
const LEG = (thigh: string) => `sprite("leg", \`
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
  thigh: { rect: [0, 0, 13, 1], joint: [7.5, 0], rod: { ${thigh} } },
  shin: { rect: [0, 4, 13, 4], attach: "thigh", joint: [7.5, 4], rod: { width: 1, sliver: 0 } },
  boot: { rect: [0, 8, 13, 2], attach: "shin", joint: [7.5, 8] },
  body: { rect: [0, 1, 13, 3] },
})
sprite("p", { w: 13, h: 10 }, pose("leg", 6, 5))
`;

test("regions pin: a layer's pieces join 8-way: an end that meets the middle only at a corner stays with it", async () => {
  // the left end (4 px) meets the bar's px under the left post at a corner: one piece with the middle, the largest, which stays;
  // the right end (6 px) goes at size 6. Joined 4-way, the left end would be a piece of its own and go too
  const grid = `
  ...........
  ..r.....G..
  kkrkkkkkGkk
  kbrbbbbbGbk
  rrkkkkkkGkk
  ..r.....G..
  ...........`;
  assert.deepEqual((await poseRows(BARS(grid, 7, "{ size: 6 }"))).slice(2, 5), ["kkrkkkkkG..", "kbrbbbbbG..", "rrkkkkkkG.."]);
});

test("regions pin: a layer's pieces are cut apart by its px already left out", async () => {
  // between the posts the bar's row goes first; the two px under it are then a piece each (1 px), not one piece joined through
  // what went (7 px, the largest): at size 2 both go, and the left end, the right end staying as the largest of what is left
  const grid = `
  ...........
  kbrbbbbbGbk
  ...b...b...
  ...........`;
  assert.deepEqual(await poseRows(BARS(grid, 4, '{ size: 2, between: [["left"], ["right"]] }')), ["...........", "..r.....Gkk", "...........", "..........."]);
});

test("regions pin: a limb's bits: a piece touching what hangs from the limb stays, however small", async () => {
  // at bits: 9 the thigh's px above the body goes; the shin's 4 px are a piece no larger, and stay, as they touch the boot
  assert.deepEqual(await poseRows(LEG("width: 1, sliver: 0, bits: 9")), [".............", "....kkkkkkk..", "....kGGGGGk..", "....kkkkkkk..", "......ksk....", "......ksk....", "......ksk....", "......ksk....", "......kkk....", "......kWk...."]);
});

test("regions pin: a limb's bits count a piece's fill px, not its px in the line key", async () => {
  // a thigh 3 px wide, its keys across it k b k: the piece above the body is 3 px with 1 of fill, and goes at bits: 1; all of
  // fill (b b b), it is 3 px of fill and stays at bits: 2
  assert.equal((await poseRows(LEG('width: 3, keys: "kbk", sliver: 0, bits: 1')))[0], ".............");
  assert.equal((await poseRows(LEG("width: 3, sliver: 0, bits: 2")))[0], ".....kbbbk...");
});

test("regions pin: a limb's bits join 8-way: two px of a thigh that meet at a corner are one piece", async () => {
  // a thigh 2 px wide behind a patch on (8, 0) and a body with a hole at (8, 1): it shows at (7, 0) and (8, 1), corner to corner.
  // One piece of 2 px, it stays at bits: 1 and goes at bits: 2. Joined 4-way, they would be two pieces of 1 px and go at bits: 1
  const art = (bits: number) => `sprite("leg", \`
  .......br....
  ....kkkk.kk..
  ....kGGGGGk..
  ....kkkkkkk..
  .......bb....
  .......ss....
  .......ss....
  .......ss....
  ......kkkk...
  ......kWWk...\`)
split("leg", { base: "leg", line: "k" }, {
  thigh: { rect: [7, 0, 1, 1], joint: [8, 0], rod: { width: 2, keys: "bb", sliver: 0, bits: ${bits} } },
  shin: { rect: [0, 4, 13, 4], attach: "thigh", joint: [8, 4], rod: { width: 2, sliver: 0 } },
  boot: { rect: [0, 8, 13, 2], attach: "shin", joint: [8, 8] },
  body: { rect: [0, 1, 13, 3] },
  patch: { rect: [8, 0, 1, 1] },
})
sprite("p", { w: 13, h: 10 }, pose("leg", 6, 5))
`;
  assert.deepEqual((await poseRows(art(1))).slice(0, 2), ["......kbr....", "....kkkkbkk.."]);
  assert.deepEqual((await poseRows(art(2))).slice(0, 2), ["........r....", "....kkkk.kk.."]);
});

test("regions pin: a limb's bits keep to the limb: two limbs side by side are a piece each", async () => {
  // two rods with the line key at their sides, touching: each shows 2 px of fill. At bits: 2 each is small enough and both go; at
  // bits: 1 both stay. Joined across the limbs, they would be one piece of 4 px of fill and stay at bits: 2
  const art = (bits: number) => `sprite("twin", \`
  .....kbkkbk..
  .............\`)
split("twin", { base: "twin", line: "k" }, {
  a: { rect: [5, 0, 3, 1], joint: [6.5, 0], rod: { width: 3, keys: "kbk", sliver: 0, bits: ${bits} } },
  aEnd: { attach: "a", joint: [6.5, 1] },
  b: { rect: [8, 0, 3, 1], joint: [9.5, 0], rod: { width: 3, keys: "kbk", sliver: 0, bits: ${bits} } },
  bEnd: { attach: "b", joint: [9.5, 1] },
})
sprite("p", { w: 13, h: 2 }, pose("twin", 6, 1))
`;
  assert.deepEqual(await poseRows(art(2)), [".............", "............."]);
  assert.deepEqual(await poseRows(art(1)), [".....kbkkbk..", ".....kbkkbk.."]);
});
