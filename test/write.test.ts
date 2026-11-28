// Export into a folder kept in order: GIF times rounded to where each frame ends (the loop keeps its length), with a warning when
// they read otherwise; dgpx-export.json lists what was written; files of assets the art file no longer has are moved out, never
// deleted; every file is read back and checked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { exportTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { exportArt, type OutFile } from "../src/output/export.ts";
import { centiseconds } from "../src/output/gif.ts";
import { encodeRgbaPng } from "../src/output/png.ts";
import { verifyFile } from "../src/output/roundtrip.ts";
import { LIST_FILE } from "../src/output/write.ts";
import { Renderer } from "../src/render/build.ts";
import { readGif } from "./codecs.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)\npal({ k: "#1a1424", g: "#8ccf63", G: "#4c8a44" })\npalettes({ dusk: { k: "#000000", g: "#406080", G: "#203040" } })\n`;
const BLINK = (name: string, ms = "") => `anim("${name}", { w: 4, h: 4 }, frame(${ms}rect(0, 0, 4, 4, "k")), frame(${ms}rect(1, 1, 2, 2, "g")), frame(${ms}rect(0, 0, 4, 4, "G")), frame(${ms}px(0, 0, "g")))\n`;

function folder(art: string) {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-write-"));
  mkdirSync(path.join(root, "art"));
  writeFileSync(path.join(root, "art/a.dgpx.js"), PAL + art);
  return { root, ws: new Workspace(root) };
}
const list = (root: string, out = "out") => JSON.parse(readFileSync(path.join(root, out, LIST_FILE), "utf8")).files as { path: string; art: string; asset: string; target: string }[];

test("centiseconds: each frame ends where its drawn time ends, rounded; 20 ms at least", () => {
  assert.deepEqual(centiseconds([35, 35, 35, 35]), [4, 3, 4, 3]);
  assert.equal(centiseconds(Array(8).fill(125)).reduce((a, c) => a + c), 100);
  // a 10 ms frame is held 20 ms: the loop gets longer, and the next frame doesn't make up for it below 20
  assert.deepEqual(centiseconds([10, 30]), [2, 2]);
  assert.deepEqual(centiseconds([10, 10, 10]), [2, 2, 2]);
});

test("GIF times: a warning when a frame is off by more than a tenth or the loop changes; 125 ms frames pass", async () => {
  const { ws } = folder(BLINK("fast", "{ ms: 35 }, ") + BLINK("tick", "{ ms: 10 }, ") + BLINK("plain"));
  const r = await exportTool(ws, { path: "art/a.dgpx.js", targets: ["gif"], outDir: "out" });
  assert.deepEqual(r.errors, []);
  const note = (name: string) => r.warnings.find((w) => w.path === `out/assets/${name}.gif`)?.message;
  assert.equal(note("fast"), "GIF times go in 10 ms steps, 20 at least (browsers play shorter as 100): frames of 35 ms as 40/30; the loop is 140 ms as drawn. The .aseprite file and sheets keep the drawn times");
  assert.match(note("tick")!, /frames of 10 ms as 20; the loop is 80 ms, not 40\./);
  assert.equal(note("plain"), undefined);
  const gif = readGif(new Uint8Array(readFileSync(path.join(ws.root, "out/assets/fast.gif"))));
  assert.deepEqual(gif.frames.map((f) => f.delayCs), [4, 3, 4, 3]);
});

test("GIF times: told once, on the assets/ GIF, when the share/ GIF is written with it; on the share/ GIF alone", async () => {
  const { ws } = folder(BLINK("fast", "{ ms: 35 }, "));
  const both = await exportTool(ws, { path: "art/a.dgpx.js", targets: ["gif", "share"], outDir: "both" });
  assert.deepEqual(both.warnings.map((w) => w.path), ["both/assets/fast.gif"]);
  const share = await exportTool(ws, { path: "art/a.dgpx.js", targets: ["share"], outDir: "share" });
  assert.deepEqual(share.warnings.map((w) => w.path), ["share/share/fast.gif"]);
  assert.match(share.warnings[0].message, /^GIF times go in 10 ms steps/);
});

test("dgpx-export.json: what each export wrote; new, changed or the same; a partial export keeps the rest", async () => {
  const { root, ws } = folder(`sprite("a", { w: 2, h: 2 }, px(0, 0, "g"))\nsprite("b", { w: 2, h: 2 }, px(1, 1, "G"))\n`);
  const first = await exportTool(ws, { path: "art/a.dgpx.js", targets: ["png", "aseprite"], outDir: "out" });
  assert.deepEqual([first.list, first.written, first.errors], ["out/dgpx-export.json", { new: 4, changed: 0, same: 0 }, []]);
  assert.deepEqual(
    list(root).map((e) => [e.path, e.art, e.asset, e.target]),
    [
      ["assets/a.aseprite", "art/a.dgpx.js", "a", "aseprite"],
      ["assets/a.png", "art/a.dgpx.js", "a", "png"],
      ["assets/b.aseprite", "art/a.dgpx.js", "b", "aseprite"],
      ["assets/b.png", "art/a.dgpx.js", "b", "png"],
    ],
  );
  writeFileSync(path.join(root, "art/a.dgpx.js"), PAL + `sprite("a", { w: 2, h: 2 }, px(0, 0, "g"))\nsprite("b", { w: 2, h: 2 }, px(0, 1, "G"))\n`);
  const second = await exportTool(ws, { path: "art/a.dgpx.js", targets: ["png", "aseprite"], outDir: "out" });
  assert.deepEqual(second.written, { new: 0, changed: 2, same: 2 });
  // only b's png this time: a's files and b's .aseprite stay listed
  await exportTool(ws, { path: "art/a.dgpx.js", assets: ["b"], targets: ["png"], outDir: "out" });
  assert.equal(list(root).length, 4);
});

test("an asset the art file no longer has: its files move out of the folder; another art file's stay", async () => {
  const { root, ws } = folder(`sprite("old", { w: 2, h: 2 }, px(0, 0, "g"))\n`);
  writeFileSync(path.join(root, "art/other.dgpx.js"), PAL + `sprite("old", { w: 2, h: 2 }, px(1, 0, "g"))\nsprite("x", { w: 2, h: 2 }, px(1, 0, "g"))\n`);
  await exportTool(ws, { path: "art/a.dgpx.js", targets: ["png"], outDir: "out" });
  await exportTool(ws, { path: "art/other.dgpx.js", assets: ["x"], targets: ["png"], outDir: "out" });
  writeFileSync(path.join(root, "art/a.dgpx.js"), PAL + `sprite("new", { w: 2, h: 2 }, px(0, 0, "g"))\n`);
  writeFileSync(path.join(root, "out/notes.txt"), "mine");
  const r = await exportTool(ws, { path: "art/a.dgpx.js", targets: ["png"], outDir: "out" });
  assert.equal(r.moved?.length, 1);
  assert.equal(r.moved![0].from, "out/assets/old.png");
  assert.match(r.moved![0].to, /^\.dgpx-cache\/old-exports\/[\dT-]+Z\/out\/assets\/old\.png$/);
  assert.ok(existsSync(path.join(root, r.moved![0].to)) && !existsSync(path.join(root, "out/assets/old.png")));
  assert.deepEqual(
    list(root).map((e) => [e.path, e.art]),
    [
      ["assets/new.png", "art/a.dgpx.js"],
      ["assets/x.png", "art/other.dgpx.js"],
    ],
  );
  // a file no list names is left as it is, and told
  assert.deepEqual(r.warnings, [{ path: "out", message: "1 file no export list names, left as they are: notes.txt" }]);
  assert.equal(readFileSync(path.join(root, "out/notes.txt"), "utf8"), "mine");
});

test("every target reads back right, with another palette too", async () => {
  const { ws } = folder(
    `${BLINK("walk")}sprite("dot", { w: 3, h: 3, outline: "k" }, px(1, 1, "g"))\nscene("room", { w: 6, h: 6 }, place("walk", 3, 5), place("dot", 4, 2))\nsheet("all", ["walk", "dot"], { pad: 1 })\n`,
  );
  const targets = ["png", "gif", "sheet", "share", "aseprite", "normal"] as const;
  for (const palette of [undefined, "dusk"]) {
    const r = await exportTool(ws, { path: "art/a.dgpx.js", targets: [...targets], outDir: palette ?? "out", ...(palette ? { palette } : {}) });
    assert.deepEqual(r.errors, [], palette ?? "own palette");
    assert.equal(r.files.length, 18); // the scene has no normal map, and the answer says so
    assert.ok(r.warnings.some((w) => w.message === "no normal map for an fx or a scene: room"), palette ?? "own palette");
  }
});

test("verifyFile: a file that doesn't read back as the art file builds it says what differs", async () => {
  const { project } = await load({ "art.dgpx.js": PAL + BLINK("walk", "{ ms: 35 }, ") + `sheet("s", ["walk"])\n` });
  try {
    const r = new Renderer(project);
    const files = exportArt(r, { targets: ["png", "gif", "aseprite", "normal", "sheet", "share"] });
    const byPath = new Map(files.map((f) => [f.path, f.bytes]));
    const check = (f: OutFile, bytes: Uint8Array) => verifyFile(r, f, bytes, (p) => byPath.get(p), {});
    const file = (p: string) => files.find((f) => f.path === p)!;
    for (const f of files) assert.deepEqual(check(f, f.bytes), [], f.path);
    // a pixel of the strip, a GIF's time, an .aseprite frame's time, a sheet's frame time, broken bytes
    const poked = (p: string, poke: (bytes: Uint8Array) => void) => {
      const b = file(p).bytes.slice();
      poke(b);
      return b;
    };
    assert.match(check(file("assets/walk.png"), new Uint8Array([1, 2, 3]))[0], /^it doesn't read back: /);
    const gif = file("assets/walk.gif").bytes.slice();
    const at = gif.findIndex((v, i) => v === 0x21 && gif[i + 1] === 0xf9);
    gif[at + 4] = 9;
    assert.deepEqual(check(file("assets/walk.gif"), gif), ["frame 0: 90 ms; it is 40"]);
    const ase = poked("assets/walk.aseprite", (b) => (b[128 + 8] = 99));
    assert.deepEqual(check(file("assets/walk.aseprite"), ase), ["frame 0: 99 ms; it lasts 35"]);
    const json = JSON.parse(new TextDecoder().decode(file("s.dgpxsheet.json").bytes));
    json.frames[0].ms = 50;
    assert.deepEqual(check(file("s.dgpxsheet.json"), new TextEncoder().encode(JSON.stringify(json))), ["walk/0: 50 ms; the asset's frame lasts 35 ms"]);
    // a normal map drawn all over: the walk's frames are clear in 27 of their 64 px
    assert.deepEqual(check(file("assets/walk.normal.png"), encodeRgbaPng(16, 4, new Uint8Array(16 * 4 * 4).fill(255))), ["27 px drawn where the picture is clear, or clear where it is drawn"]);
  } finally {
    project.dispose();
  }
});
