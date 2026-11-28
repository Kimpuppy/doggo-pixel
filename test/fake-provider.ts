// A provider for the tests, run as a program like any dgpx_generate provider: argv[2] picks the mode, argv[3] (optional) is a file
// to write the request it read into. "ok": a 4x4 pattern in the request's palette (or its own), 8 image px a cell, once per count.
// "echo": the reference back. "edit": the reference with four cells changed: (2,2) and (3,2) in the palette's second color, (1,1)
// magenta (clear), (0,0) in the first. "drift": the reference 4 lighter per channel, magenta aside. "many": as "ok" with two
// images more than asked.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseHex } from "../src/core/color.ts";
import { decodePng, encodeRgbaPng } from "../src/output/png.ts";
import { PATTERN } from "./fake-pattern.ts";

const CELL = 8;

const [mode = "ok", log] = process.argv.slice(2);
if (mode === "silent") process.exit(0);
const req = JSON.parse(readFileSync(0, "utf8"));
if (log) writeFileSync(log, JSON.stringify(req));

if (mode === "fail") {
  console.error("the model is down today");
  process.exit(3);
}
if (mode === "slow") await new Promise((r) => setTimeout(r, 10_000));
// "tree": it starts a program of its own, which holds its pipes, and waits
if (mode === "tree") {
  spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)"], { stdio: "inherit" });
  await new Promise((r) => setTimeout(r, 20_000));
}
if (mode === "nojson") {
  console.log("done!");
  process.exit(0);
}
if (mode === "outside") {
  console.log(JSON.stringify({ images: [{ file: "../elsewhere.png" }] }));
  process.exit(0);
}

if (mode === "echo" || mode === "edit" || mode === "drift") {
  const ref = decodePng(new Uint8Array(readFileSync(req.reference)));
  const s = ref.w / req.width;
  const paint = (cx: number, cy: number, hex: string) => {
    const c = parseHex(hex)!;
    for (let y = cy * s; y < (cy + 1) * s; y++) for (let x = cx * s; x < (cx + 1) * s; x++) ref.data.set([c >>> 24, (c >>> 16) & 0xff, (c >>> 8) & 0xff, 0xff], (y * ref.w + x) * 4);
  };
  if (mode === "edit") {
    paint(2, 2, req.palette[1]);
    paint(3, 2, req.palette[1]);
    paint(1, 1, "#ff00ff");
    paint(0, 0, req.palette[0]);
  }
  if (mode === "drift") {
    for (let o = 0; o < ref.data.length; o += 4) {
      if (ref.data[o] === 255 && ref.data[o + 1] === 0 && ref.data[o + 2] === 255) continue;
      for (let k = 0; k < 3; k++) ref.data[o + k] = Math.min(255, ref.data[o + k] + 4);
    }
  }
  const images = [];
  for (let n = 0; n < req.count; n++) {
    writeFileSync(path.join(req.outDir, `${n + 1}.png`), encodeRgbaPng(ref.w, ref.h, ref.data));
    images.push({ file: `${n + 1}.png` });
  }
  console.log(JSON.stringify({ images }));
  process.exit(0);
}

const colors = (req.palette ?? ["#000000", "#808080", "#ffffff"]).map((h: string) => parseHex(h)!);
const w = PATTERN[0].length * CELL;
const h = PATTERN.length * CELL;
const images = [];
for (let n = 0; n < req.count + (mode === "many" ? 2 : 0); n++) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = colors[PATTERN[Math.floor(y / CELL)][Math.floor(x / CELL)]];
      rgba.set([c >>> 24, (c >>> 16) & 0xff, (c >>> 8) & 0xff, 0xff], (y * w + x) * 4);
    }
  }
  const file = `${n + 1}.png`;
  writeFileSync(path.join(req.outDir, file), mode === "notpng" ? "not a png" : encodeRgbaPng(w, h, rgba));
  images.push({ file, seed: (req.seed ?? 0) + n, model: "fake-1", cost: "$0" });
}
console.log(JSON.stringify({ images }));
