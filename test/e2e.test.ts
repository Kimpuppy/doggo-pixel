// A whole job over the stdio server as an agent would run it: a 32x32 knight walking in 4 frames, 2 color variants and a sheet,
// made with the tools and a file write only, then the exported sheet is read back and compared with the art file pixel for pixel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { verifySheet } from "../src/output/roundtrip.ts";
import type { SheetJson } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { loadArt } from "../src/sandbox/loader.ts";

const MAIN = fileURLToPath(new URL("../src/mcp/main.ts", import.meta.url));

/** The knight example on a 30x30 canvas (32x32 with its outline), with a second variant and a sheet. */
function knight(): string {
  let src = readFileSync("examples/knight_walk.dgpx.js", "utf8");
  src = src.replace("w: 30, h: 29,", "w: 30, h: 30,");
  for (const [from, to] of [[", 23 + ", ", 24 + "], [", 15 + y", ", 16 + y"], [", 17 + y", ", 18 + y"], [", 6 + y", ", 7 + y"]]) src = src.replaceAll(from, to);
  return `${src}anim("knight_walk_green", { base: "knight_walk", swap: { b: "g", B: "G", n: "d" } })\n\nsheet("knights", ["knight_walk*"], { pad: 1 })\n`;
}

test("scripted: from dgpx_new to a sheet that reads back the same as the art file", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-e2e-"));
  writeFileSync(path.join(root, "palette.hex"), readFileSync("examples/palette.hex"));
  const client = new Client({ name: "doggo-pixel-e2e", version: "0.0.0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [MAIN, root] }));
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    const parts = r.content as { type: string; text?: string }[];
    assert.ok(!r.isError, `${name}: ${parts[0].text}`);
    return parts.filter((p) => p.type === "text").map((p) => p.text!).join("\n");
  };
  try {
    assert.match(await call("dgpx_help", { term: "start" }), /^Workflow: dgpx_new/);
    assert.deepEqual(JSON.parse(await call("dgpx_new", { path: "knight.dgpx.js", template: "anim", palette: "palette.hex" })).assets, ["knight"]);
    // the agent's Edit: the file's whole text replaced
    writeFileSync(path.join(root, "knight.dgpx.js"), knight());

    const look = await call("dgpx_look", { path: "knight.dgpx.js", assets: ["knight_walk", "knight_walk_red", "knight_walk_green"], frames: "all" });
    assert.match(look, /^knight_walk: anim 32x32, 4 frames, 6 fps, loop forward, pivot "bottom" at 16,32$/m);
    const check = JSON.parse(await call("dgpx_check", { path: "knight.dgpx.js" }));
    // every asset stands on a bottom pivot or is a part, so pivot-clear has nothing to read
    assert.deepEqual([check.ok, check.errors, check.warnings, check.notRun], [true, [], [], [{ rule: "fx-tail", reason: "no fx of 2 frames or more plays once, forward" }, { rule: "fx-left", reason: "no anim of tracks plays once, forward, with an effect in it" }, { rule: "lost-hits", reason: "no anim is made of tracks" }, { rule: "cut-track", reason: "no anim of tracks plays once, forward" }, { rule: "track-rate", reason: "no anim is made of tracks" }, { rule: "floor-line", reason: "no tracks with a figure and an fx whose particles have a floor or that says onFloor" }, { rule: "expect", reason: "no expect() on the assets checked" }, { rule: "revealed", reason: "no pose() moves a layer" }, { rule: "detached", reason: "no pose() moves a split with attached layers" }, { rule: "bend", reason: "no pose() moves a split with a layer that has bend" }, { rule: "rod", reason: "no pose() moves a split with a rod" }, { rule: "line-clump", reason: "no pose() moves a split with a rod" }, { rule: "turn", reason: "nothing is turned but by quarter turns" }, { rule: "seam", reason: "no asset repeats (tile)" }, { rule: "pivot-clear", reason: 'no asset but parts has a pivot other than "bottom"' }, { rule: "approved", reason: "nothing approved (dgpx_approve)" }]]);

    const out = JSON.parse(await call("dgpx_export", { path: "knight.dgpx.js", assets: ["knights"], targets: ["sheet"], outDir: "out" }));
    assert.deepEqual(out.files.map((f: { path: string }) => f.path), ["out/knights.png", "out/knights.dgpxsheet.json"]);
    assert.deepEqual([out.warnings, out.errors], [[], []]);

    const json = JSON.parse(readFileSync(path.join(root, "out/knights.dgpxsheet.json"), "utf8")) as SheetJson;
    assert.deepEqual([json.frames.length, json.animations.map((a) => a.name), json.ppu], [12, ["knight_walk", "knight_walk_red", "knight_walk_green"], 32]);
    const project = await loadArt(path.join(root, "knight.dgpx.js"));
    try {
      assert.deepEqual(verifySheet(new Renderer(project), "knights", json, readFileSync(path.join(root, "out/knights.png"))), []);
    } finally {
      project.dispose();
    }
  } finally {
    await client.close();
  }
});
