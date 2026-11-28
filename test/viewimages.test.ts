// The pictures dgpx_look makes, from small pictures made here: frames side by side (look.ts) and the other views (views.ts), each as a
// hash of its PNG. DGPX_VIEWS=print node --test test/viewimages.test.ts prints the hashes as they are now.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { Rgba } from "../src/output/png.ts";
import { lookFits, lookImage } from "../src/app/look.ts";
import { bonesView, cutsView, marks, pngFacts, pngView, pointsView, viewScale } from "../src/app/views.ts";
import { Raster } from "../src/render/raster.ts";

const sha = (bytes: Uint8Array | undefined) => (bytes ? createHash("sha256").update(bytes).digest("hex").slice(0, 16) : "none");

/** A w x h image of a few colours in blocks of 3 px, clear where x + y is a multiple of 5. */
function image(w: number, h: number): Rgba {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((x + y) % 5 === 0) continue;
      const k = (Math.floor(x / 3) + 2 * Math.floor(y / 3)) % 4;
      data.set([40 + 60 * k, 200 - 50 * k, 30 + 20 * k, 255], (y * w + x) * 4);
    }
  }
  return { w, h, data };
}

/** A w x h picture on keys 1 to 3, clear where x + y + shift is a multiple of 4. */
function picture(w: number, h: number, shift: number): Raster {
  const r = new Raster(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x + y + shift) % 4) r.set(x, y, 1 + ((x * 2 + y + shift) % 3));
  return r;
}

const COLORS = [0x1a1424ff, 0x5a8ad8ff, 0xf4ecd8ff];
const colorOf = (r: Raster) => (x: number, y: number) => (r.get(x, y) ? COLORS[r.get(x, y) - 1] : 0);

/** Every picture by a name, as its PNG's hash and what else its maker says. */
function views(): Record<string, string> {
  const frames = [picture(6, 4, 0), picture(6, 4, 1), picture(6, 4, 2)];
  const all: [number, number, number, number] = [0, 0, 6, 4];
  const look = (name: string, made: ReturnType<typeof lookImage>) => [name, made ? `${sha(made.png)} ${made.w}x${made.h} at ${made.scale}, ${made.cols} a row${made.row ? ", 1x below" : ""}${made.note ? `, ${made.note}` : ""}` : "none"] as const;
  const small = image(12, 8);
  const wide = image(1100, 4);
  const m = marks(6, 4, (i) => frames[0].data[i], (i) => frames[1].data[i]);
  return Object.fromEntries([
    look("look", lookImage(frames, COLORS, all)),
    look("look scale 4", lookImage(frames, COLORS, all, { scale: 4 })),
    look("look scale 400", lookImage(frames, COLORS, all, { scale: 400 })),
    look("look region", lookImage(frames, COLORS, [1, 1, 4, 2])),
    look("look grey", lookImage(frames, COLORS, all, { grey: true })),
    look("look on a colour", lookImage(frames, COLORS, all, { on: { color: 0x204060ff } })),
    look("look on pictures", lookImage(frames.slice(0, 2), COLORS, all, { on: { pics: [frames[2], frames[2]], dx: 1, dy: 0 } })),
    look("look timed", lookImage(frames, COLORS, all, { times: [0, 80, 1240] })),
    look("look too big", lookImage([new Raster(2000, 4)], COLORS, [0, 0, 2000, 4])),
    ["fits", [lookFits(3, all, undefined, false), lookFits(400, [0, 0, 64, 64], undefined, true), lookFits(1, [0, 0, 2000, 4], undefined, false)].join(" ")],
    ["png", `${sha(pngView(small).png)} ${pngView(small).scale}`],
    ["png wide", `${sha(pngView(wide).png)} ${pngView(wide).scale}`],
    ["png facts", pngFacts(small)],
    ["cuts", sha(cutsView(small, [0, 3, 6, 9, 12], [0, 4, 8], 8))],
    ["marks", `${sha(new Uint8Array(m.data.buffer))} ${m.changed} ${m.erased} ${m.added} ${m.box?.join(",")}`],
    ["points", sha(pointsView(6, 4, colorOf(frames[0]), [[1, 1], [5, 3]], 8))],
    ["points small", sha(pointsView(6, 4, colorOf(frames[0]), [[0, 0]], 2))],
    ["bones", sha(bonesView(6, 4, [colorOf(frames[0]), colorOf(frames[1])], [{ bones: [[1, 1, 4, 3, false], [0, 0, 2, 2, true]], joints: [[1, 1], [4, 3]] }, { bones: [], joints: [[2.5, 1.5]] }], 8))],
    ["scales", [viewScale(64, 64), viewScale(2000, 10), viewScale(100, 50), viewScale(1, 1)].join(" ")],
  ]);
}

const KEPT: Record<string, string> = {
  look: "96b173d95cc02993 296x64 at 16, 3 a row",
  "look scale 4": "2fca8b1fb6911300 80x16 at 4, 3 a row",
  "look scale 400": "5f5b51e7586939cb 1024x684 at 85, 2 a row, scale 400 came down to 85 to stay within 1024 px",
  "look region": "3d5196dbad7a3aaf 200x32 at 16, 3 a row",
  "look grey": "d44abc0e810654e7 296x64 at 16, 3 a row",
  "look on a colour": "38eb6a90a8a205ef 296x64 at 16, 3 a row",
  "look on pictures": "3bb78075a776ffeb 196x64 at 16, 2 a row",
  "look timed": "30f5d8868cf24ac2 296x86 at 16, 3 a row, 1x below",
  "look too big": "none",
  fits: "true false false",
  png: "246a3475d3a503c8 16x",
  "png wide": "0efc35dae2adc916 1 px in 2",
  "png facts": "12x8 image, 4 colors, 20% clear; no steady block size (across, edges at only 5 block positions (8 needed)): give the import cells",
  cuts: "58bac1d80e692f2c",
  marks: "18a1da916f39ad97 12 6 6 0,0,5,3",
  points: "da95dd431267625b",
  "points small": "df26b3c257519334",
  bones: "1d10122f9350d288",
  scales: "16 1 10 16",
};

test("the pictures a look makes are byte for byte as they were", () => {
  const now = views();
  if (process.env.DGPX_VIEWS === "print") console.log(JSON.stringify(now, null, 2));
  assert.deepEqual(now, KEPT);
});
