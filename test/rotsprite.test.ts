// Turning parts: RotSprite keeps a drawing's keys and leaves no holes; 0 degrees is the drawing and 90 an exact quarter turn;
// stamp's rot and pivot turn a part on a joint, turn() finds the next joint, and dgpx_steps goes on into a turned part at its
// source pixel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import { Raster } from "../src/render/raster.ts";
import { rotSprite } from "../src/render/rotsprite.ts";
import { tracePixel } from "../src/render/trace.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#000000", g: "#80c060", w: "#ffffff", r: "#e05050" })\n`;

function raster(rows: string[]): Raster {
  const r = new Raster(rows[0].length, rows.length);
  rows.forEach((row, y) => [...row].forEach((ch, x) => (r.data[y * r.w + x] = ch === "." ? 0 : Number(ch))));
  return r;
}

async function withRenderer<T>(body: string, use: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}

test("rotSprite: 0 degrees is the drawing as it is; 90 is a quarter turn, exactly", () => {
  const r = raster(["1122", "1.23", "3333", "..31"]);
  const same = rotSprite(r, 0, { x: 2, y: 2 });
  assert.deepEqual([same.img.w, same.img.h, [...same.img.data]], [4, 4, [...r.data]]);
  assert.deepEqual(same.pivot, { x: 2, y: 2 });
  const quarter = rotSprite(r, 90, { x: 2, y: 2 });
  assert.deepEqual([...quarter.img.data], [...r.rot90().data]);
});

test("rotSprite: a turned drawing keeps its keys, has no holes, and keeps about its size", () => {
  // a 12x6 box outlined in 1 round 2, turned 30 degrees
  const rows = Array.from({ length: 6 }, (_, y) => Array.from({ length: 12 }, (_, x) => (x === 0 || y === 0 || x === 11 || y === 5 ? "1" : "2")).join(""));
  const t = rotSprite(raster(rows), 30, { x: 6, y: 3 });
  const keys = new Set(t.img.data);
  assert.deepEqual([...keys].sort(), [0, 1, 2]);
  const drawn = t.img.data.filter((v) => v !== 0).length;
  assert.ok(Math.abs(drawn - 72) <= 8, `${drawn} px`);
  // no clear pixel with drawn pixels on all four sides
  for (let y = 1; y < t.img.h - 1; y++) {
    for (let x = 1; x < t.img.w - 1; x++) {
      if (t.img.get(x, y) !== 0) continue;
      const shut = [t.img.get(x - 1, y), t.img.get(x + 1, y), t.img.get(x, y - 1), t.img.get(x, y + 1)].every((v) => v !== 0);
      assert.ok(!shut, `a hole at (${x}, ${y})`);
    }
  }
  // every drawn pixel knows where it came from, and has its key
  t.img.data.forEach((v, i) => v !== 0 && assert.equal(raster(rows).data[t.from[i]], v));
});

test("stamp rot and pivot: a part turned on its joint; turn() finds where the next joint went", async () => {
  // a 4x1 bar hanging from its left end; turned 90, it hangs down from (2, 1); turn() puts the dot at its far end
  const body = `sprite("_bar", { w: 4, h: 1 }, rect(0, 0, 4, 1, "g"))
sprite("s", { w: 6, h: 7 }, stamp("_bar", 2, 1, { pivot: [0, 0], rot: 90 }), (c) => { const [x, y] = turn([6, 1], [2, 1], 90); c.px(x - 1, y - 1, "r") })`;
  await withRenderer(body, (r) => {
    const f = r.build("s").frames[0];
    const g = r.keys.indexOf("g") + 1;
    const cells = [...f.data].map((v, i) => (v ? [i % f.w, Math.floor(i / f.w), v] : null)).filter((x) => x);
    // turned 90 clockwise about its corner (2, 1), the bar's pixels cover x 1, y 1..4; turn() takes its
    // far corner (6, 1) to (2, 5), so the pixel inside it, (1, 4), is the dot
    assert.deepEqual(cells, [[1, 1, g], [1, 2, g], [1, 3, g], [1, 4, r.keys.indexOf("r") + 1]]);
  });
});

test("stamp rot: a part too big, a rot that isn't a number, a pivot that isn't [x, y]", async () => {
  const body = `sprite("_big", { w: 300, h: 2 }, rect(0, 0, 300, 2, "g"))
sprite("_p", { w: 2, h: 2 }, px(0, 0, "g"))
sprite("a", { w: 4, h: 4 }, stamp("_big", 0, 0, { rot: 10 }))
sprite("b", { w: 4, h: 4 }, stamp("_p", 0, 0, { rot: "x" }))
sprite("c", { w: 4, h: 4 }, stamp("_p", 0, 0, { pivot: 3 }))`;
  await withRenderer(body, (r) => {
    assert.throws(() => r.build("a"), (e) => e instanceof DgpxError && /rot: '_big' is 300x2; parts up to 256 px a side are turned/.test(e.message));
    assert.throws(() => r.build("b"), (e) => e instanceof DgpxError && /rot is "x"; it is degrees, clockwise/.test(e.message));
    assert.throws(() => r.build("c"), (e) => e instanceof DgpxError && /pivot is 3; it is \[x, y\] in '_p'/.test(e.message));
  });
});

test("dgpx_steps: a pixel of a turned part goes on into the part, at the pixel it was turned from", async () => {
  const body = `sprite("_bar", { w: 4, h: 1 }, px(0, 0, "g"), px(1, 0, "g"), px(2, 0, "w"), px(3, 0, "r"))
sprite("s", { w: 6, h: 7 }, stamp("_bar", 2, 1, { pivot: [0, 0], rot: 90 }))`;
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    // the bar's red end, turned to (1, 4)
    const s = tracePixel(project, "s", 0, 1, 4);
    assert.deepEqual(s.writes[0].stamp, { name: "_bar", frame: 0, x: 3, y: 0 });
    assert.equal(s.next?.writes[0].what, 'px(3, 0, "r")');
  } finally {
    project.dispose();
  }
});

test("stamp reline: a turned outlined part gets an even outline again; its new outline pixels are the stamp's", async () => {
  // a 12x4 bar outlined in k round w and g, turned 120 degrees (near flat, where a thin turn goes uneven)
  const body = `sprite("_blade", { w: 12, h: 4 }, rect(0, 0, 12, 4, "k"), rect(1, 1, 10, 1, "w"), rect(1, 2, 10, 1, "g"))
sprite("plain", { w: 24, h: 24 }, stamp("_blade", 12, 12, { pivot: [6, 2], rot: 120 }))
sprite("relined", { w: 24, h: 24 }, stamp("_blade", 12, 12, { pivot: [6, 2], rot: 120, reline: "k" }))`;
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    const r = new Renderer(project);
    const k = r.keys.indexOf("k") + 1;
    // pixels of other keys on the edge (next to clear): the outline's gaps
    const gaps = (f: Raster) =>
      [...f.data].filter((v, i) => v !== 0 && v !== k && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => f.get((i % f.w) + dx, Math.floor(i / f.w) + dy) === 0)).length;
    const [plain, relined] = [r.build("plain").frames[0], r.build("relined").frames[0]];
    assert.equal(gaps(relined), 0);
    assert.ok(gaps(plain) >= gaps(relined));
    // the fill keeps its keys
    assert.deepEqual([...new Set(relined.data)].sort(), [0, k, r.keys.indexOf("w") + 1, r.keys.indexOf("g") + 1].sort());
    // an outline pixel reline drew: the stamp wrote it, from no pixel of the part
    const at = [...relined.data].findIndex((v, i) => v === k);
    const s = tracePixel(project, "relined", 0, at % relined.w, Math.floor(at / relined.w));
    // an op's description is cut at 60 characters
    assert.ok(s.writes[0].what.startsWith('stamp("_blade", 12, 12, {"pivot":[6,2],"rot":120'), s.writes[0].what);
    assert.equal(s.writes[0].stamp, undefined);
  } finally {
    project.dispose();
  }
});

test("cleanSlope and cleanAngle: the nearest even slope about as long, the nearest clean turn", async () => {
  const { cleanSlope, cleanAngle } = await import("../src/render/draw.ts");
  // 10:6 (31 degrees) is nearest 2:1 (26.6), about 11.7 long: five stairs of 2, from 0 to 9 by 0 to 4;
  // 10:4 (21.8) is nearest 3:1 (18.4): three stairs of 3
  assert.deepEqual(cleanSlope(10, 6), [9, 4]);
  assert.deepEqual(cleanSlope(10, 4), [8, 2]);
  assert.deepEqual(cleanSlope(-3, -30), [0, -30]);
  assert.deepEqual(cleanSlope(7, -6), [6, -6]);
  assert.deepEqual(cleanSlope(0, 0), [0, 0]);
  assert.equal(cleanAngle(30).toFixed(2), "26.57");
  assert.equal(cleanAngle(40), 45);
  assert.equal(cleanAngle(-20).toFixed(2), "-18.43");
  assert.equal(cleanAngle(400), 405);
});

test("band: lines side by side on an even slope, the middle one through the start; tip closes the end", async () => {
  // from (2, 2) toward (12, 8): snapped to five stairs of 2:1, to (11, 6); across a flat band, top to bottom: k w g k
  const body = `sprite("b", { w: 18, h: 12 }, band(2, 2, 12, 8, "kwgk", { tip: true }))
sprite("free", { w: 18, h: 12 }, band(2, 2, 12, 8, "kwgk", { snap: false }))`;
  await withRenderer(body, (r) => {
    const f = r.build("b").frames[0];
    const key = (x: number, y: number) => (f.get(x, y) ? r.keys[f.get(x, y) - 1] : ".");
    assert.deepEqual([key(2, 1), key(2, 2), key(2, 3), key(2, 4)], ["k", "w", "g", "k"]);
    assert.deepEqual([key(11, 5), key(11, 6), key(11, 7), key(11, 8)], ["k", "w", "g", "k"]);
    // the tip: the first key past the end, over the inner lines
    assert.deepEqual([key(12, 6), key(12, 7)], ["k", "k"]);
    // the white line's row at each x: it steps down every 2 pixels, evenly, to the end
    const rows = Array.from({ length: 10 }, (_, i) => [...Array(f.h).keys()].find((y) => key(2 + i, y) === "w"));
    const runs = rows.reduce<number[]>((acc, y, i) => (i && y === rows[i - 1] ? (acc[acc.length - 1]++, acc) : [...acc, 1]), []);
    assert.deepEqual(runs, [2, 2, 2, 2, 2]);
    // snap: false keeps the end as given
    assert.equal(r.build("free").frames[0].get(12, 8), r.keys.indexOf("w") + 1);
  });
});

test("stamp snap: rot turns by the nearest clean angle; reline tidies spurs and clumps away", async () => {
  // a 14x8 outlined box: snap turns 30 to 26.57; an oval's turned outline has no spur and no 2x2 clump on its edge
  const body = `sprite("_box", { w: 14, h: 8 }, rect(0, 0, 14, 8, "k"), rect(1, 1, 12, 6, "g"))
sprite("_oval", { w: 18, h: 22 }, ellipse(8, 10, 8, 10, "k"), ellipse(8, 10, 7, 9, "w"), ellipse(8, 10, 5, 7, "g"))
sprite("snapped", { w: 30, h: 30 }, stamp("_box", 15, 15, { pivot: [7, 4], rot: 30, snap: true }))
sprite("exact", { w: 30, h: 30 }, stamp("_box", 15, 15, { pivot: [7, 4], rot: 26.56505117707799 }))
sprite("oval", { w: 40, h: 40 }, stamp("_oval", 20, 20, { pivot: [9, 11], rot: 60, snap: true, reline: "k" }))`;
  await withRenderer(body, (r) => {
    assert.deepEqual([...r.build("snapped").frames[0].data], [...r.build("exact").frames[0].data]);
    const f = r.build("oval").frames[0];
    const k = r.keys.indexOf("k") + 1;
    const clear = (x: number, y: number) => f.get(x, y) === 0;
    for (let y = 0; y < f.h; y++) {
      for (let x = 0; x < f.w; x++) {
        if (f.get(x, y) !== k) continue;
        const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => clear(x + dx, y + dy)).length;
        // a spur hung on the outline goes; one against the fill stays, or the fill would touch the clear
        const onFill = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !clear(x + dx, y + dy) && f.get(x + dx, y + dy) !== k);
        assert.ok(open < 3 || onFill, `a spur at (${x}, ${y})`);
        if (!open) continue;
        const touchesFill = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !clear(x + dx, y + dy) && f.get(x + dx, y + dy) !== k);
        const clump = [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([cx, cy]) => [[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) => f.get(x + cx + dx, y + cy + dy) === k));
        assert.ok(touchesFill || !clump, `a clump at (${x}, ${y})`);
      }
    }
  });
});
