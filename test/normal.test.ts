// Normal maps: the exact distance transform, a flat island's dome, OpenGL against DirectX, painted lightness as relief, islands
// kept apart, the files an export writes (laid out like the png and the sheet), and that an fx and a scene write none.
import { test } from "node:test";
import assert from "node:assert/strict";
import { exportArt } from "../src/output/export.ts";
import { distance, normalMap } from "../src/output/normal.ts";
import { decodePng } from "../src/output/png.ts";
import { Renderer } from "../src/render/build.ts";
import { Raster } from "../src/render/raster.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#1a1424", g: "#8ccf63", G: "#4c8a44", w: "#f4ecd8", r: "#e8705a" })\n`;
const COLORS = [0x1a1424ff, 0x8ccf63ff, 0x4c8a44ff, 0xf4ecd8ff];

function square(w: number, h: number, v: number, x = 0, y = 0, into = new Raster(w, h)): Raster {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) into.set(x + i, y + j, v);
  return into;
}

/** The normal at (x, y) as [r, g, b, a]. */
const at = (n: Uint8Array, w: number, x: number, y: number) => [...n.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)];

test("normal: the distance transform is exact (against brute force, on random masks)", () => {
  let s = 7;
  for (let trial = 0; trial < 40; trial++) {
    const [w, h] = [3 + (trial % 9), 3 + ((trial * 5) % 8)];
    const inside = new Uint8Array(w * h);
    for (let i = 0; i < inside.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      inside[i] = s % 4 !== 0 && i % w !== 0 ? 1 : 0;
    }
    const d = distance(inside, w, h);
    for (let i = 0; i < inside.length; i++) {
      let best = Infinity;
      for (let j = 0; j < inside.length; j++) if (!inside[j]) best = Math.min(best, Math.hypot((i % w) - (j % w), Math.floor(i / w) - Math.floor(j / w)));
      assert.ok(Math.abs(d[i] - (inside[i] ? best : 0)) < 1e-9, `trial ${trial} pixel ${i}`);
    }
  }
});

test("normal: a flat square is a dome; its middle faces out, its edges lean away; clear is (128, 128, 255) at alpha 0", () => {
  const r = square(9, 9, 2).pad(1);
  const n = normalMap(r, COLORS);
  assert.deepEqual(at(n, 11, 0, 0), [128, 128, 255, 0]);
  assert.deepEqual(at(n, 11, 5, 5), [128, 128, 255, 255]);
  const [left, right, top, bottom] = [at(n, 11, 1, 5), at(n, 11, 9, 5), at(n, 11, 5, 1), at(n, 11, 5, 9)];
  assert.ok(left[0] < 128 && right[0] > 128, "red: left edge faces left, right edge right");
  assert.ok(top[1] > 128 && bottom[1] < 128, "green (OpenGL): the top edge faces up");
  // mirror images: 127.5 + v and 127.5 - v round to bytes that sum to 255 (256 at a half)
  assert.ok(Math.abs(left[0] + right[0] - 255) <= 1);
  // DirectX differs only in green, flipped
  const dx = normalMap(r, COLORS, "directx");
  for (let i = 0; i < n.length; i += 4) {
    assert.deepEqual([dx[i], dx[i + 2], dx[i + 3]], [n[i], n[i + 2], n[i + 3]]);
    assert.ok(Math.abs(dx[i + 1] - (255 - n[i + 1])) <= 1);
  }
});

test("normal: painted lightness is relief; one color all over is not", () => {
  // a wide strip, dark on the left and light on the right: the step between leans the dark side's edge away
  const r = square(20, 7, 3).pad(1);
  square(10, 7, 4, 11, 1, r);
  const n = normalMap(r, COLORS);
  const flat = normalMap(square(20, 7, 3).pad(1), COLORS);
  // at the step, the light side rises: its normal leans left (red under 128)
  assert.ok(at(n, 22, 10, 4)[0] < 120, `step ${at(n, 22, 10, 4)}`);
  assert.deepEqual(at(flat, 22, 10, 4).slice(0, 3), [128, 128, 255]);
});

test("normal: islands are apart; one beside another has the normals it has alone", () => {
  const alone = square(5, 5, 2).pad(2);
  const both = square(5, 5, 2).pad(2);
  // the second square starts one clear column past the first (8-connected, they would touch at 7)
  square(4, 3, 4, 8, 2, both);
  const a = normalMap(alone, COLORS);
  const c = normalMap(both, COLORS);
  for (let y = 0; y < 9; y++) for (let x = 0; x < 7; x++) assert.deepEqual(at(c, both.w, x, y), at(a, alone.w, x, y), `(${x}, ${y})`);
});

test("export normal: assets/<name>.normal.png like the png strip, <sheet>.normal.png like the sheet", async () => {
  const body = PAL + `sprite("a", { w: 4, h: 4 }, rect(0, 0, 4, 4, "g"))\nanim("b", { w: 3, h: 3, fps: 5 }, rect(0, 0, 3, 3, "g"), frame(), frame(px(1, 1, "w")))\nsheet("s", ["a", "b"], { pad: 1 })\n`;
  const { project } = await load({ "art.dgpx.js": body });
  try {
    const r = new Renderer(project);
    const files = exportArt(r, { targets: ["sheet", "normal"] });
    assert.deepEqual(files.map((f) => f.path), ["assets/a.normal.png", "assets/b.normal.png", "s.png", "s.dgpxsheet.json", "s.normal.png"]);
    const strip = decodePng(files[1].bytes);
    assert.deepEqual([strip.w, strip.h], [6, 3]);
    const sheet = decodePng(files[4].bytes);
    const json = JSON.parse(new TextDecoder().decode(files[3].bytes));
    assert.deepEqual([sheet.w, sheet.h], [json.size.w, json.size.h]);
    // b's second frame in the sheet is the same normals as in its strip
    const cell = json.frames.find((f: { name: string }) => f.name === "b/1");
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 3; x++) {
        const s = ((cell.y + y) * sheet.w + cell.x + x) * 4;
        const t = (y * strip.w + 3 + x) * 4;
        assert.deepEqual([...sheet.data.subarray(s, s + 4)], [...strip.data.subarray(t, t + 4)]);
      }
    }
    assert.ok(exportArt(r, { targets: ["normal"], normal: "directx" })[0].bytes.length > 0);
  } finally {
    project.dispose();
  }
});

test("normal: an fx, a scene and tracks get none; a sprite and an anim do, and a sheet's cells are drawn whatever they are", async () => {
  const art = PAL + `sprite("a", { w: 3, h: 3 }, rect(0, 0, 3, 3, "g"))
anim("b", { w: 3, h: 3 }, frame({ ms: 40 }, rect(0, 0, 3, 3, "g")), frame({ ms: 40 }, rect(0, 0, 2, 2, "g")))
fx("f", { w: 3, h: 3, pivot: [1, 2], ms: [40, 40] }, (c) => c.px(c.frame, 0, "r"))
scene("s", { w: 6, h: 6 }, place("a", 3, 5))
anim("t", { w: 3, h: 3, pivot: [1, 2], tracks: ["a", { asset: "f", x: 1, y: 2 }] })
anim("u", { w: 3, h: 3, pivot: [1, 2], tracks: ["a", { asset: "b", x: 1, y: 2 }] })
sheet("all", ["f"])
`;
  const { project } = await load({ "art.dgpx.js": art });
  try {
    const r = new Renderer(project);
    assert.deepEqual(exportArt(r, { targets: ["normal"] }).map((f) => f.path), ["assets/a.normal.png", "assets/b.normal.png", "all.normal.png"]);
    // asked for by name, it is still left out, and the other targets are not
    assert.deepEqual(exportArt(r, { targets: ["normal", "png"], only: ["f"] }).map((f) => f.path), ["assets/f.png"]);
  } finally {
    project.dispose();
  }
});
