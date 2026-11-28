// What the tools answer where no test held the exact text: tool-naming errors, check, export and patch answers, a look at a PNG,
// a part's story, an approval's answer. Every answer here must stay byte for byte, as test/pinned-answers.json holds them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { DgpxError } from "../src/core/errors.ts";
import { createServer } from "../src/mcp/server.ts";
import type { ExportResult } from "../src/app/export.ts";
import { approveTool, checkTool, describeTool, exportTool, exportWords, importTool, lookTool, patchTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { encodeRgbaPng } from "../src/output/png.ts";

const ART = `format(1)
pal({ k: "#1a1424", d: "#2a5c38", g: "#4c8a44", G: "#8ccf63" })
ramps("kdgG")
style({ edge: "k" })
sprite("ok", \`
  .kkkkk...
  .kgggk...
  .kgggk...
  .kkkkk...\`)
sprite("empty", { after: [trim()] }, \`
  ...k.....
  gkkgkk...
  .kgggk.k.
  .kgggkkk.
  .kkkkk...\`)
sprite("wide", { w: 200, h: 2, edge: "none" }, rect(0, 0, 200, 2, "g"))
anim("blink", { w: 6, h: 6, loop: false, edge: "none", hits: [{ frame: 1, freeze: 35, shake: { amp: 2, ms: 80 } }] }, frame({ ms: 35 }, rect(1, 1, 4, 4, "g")), frame({ ms: 35 }, rect(1, 1, 4, 4, "G")), frame({ ms: 100 }))
fx("spark", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40] }, (c) => c.px(c.frame, 0, "G"))
anim("long", { w: 160, h: 96, frames: 70, edge: "none" }, (c) => { c.px(c.frame, 0, "g") })
sprite("part", { png: "cut.png" })
sheet("s", ["ok"])
`;

/** A 12x8 image of a few colours in blocks of 3 px, clear where x + y is a multiple of 5: no steady block size. */
function blocky(): Uint8Array {
  const [w, h] = [12, 8];
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((x + y) % 5 === 0) continue;
      const k = (Math.floor(x / 3) + 2 * Math.floor(y / 3)) % 4;
      data.set([40 + 60 * k, 200 - 50 * k, 30 + 20 * k, 255], (y * w + x) * 4);
    }
  }
  return encodeRgbaPng(w, h, data);
}

/** The part art/cut.png: k g over g clear, and its history as an import that fixed things would write it. */
function part(root: string): void {
  const rgba = { k: [0x1a, 0x14, 0x24, 255], g: [0x4c, 0x8a, 0x44, 255], ".": [0, 0, 0, 0] } as Record<string, number[]>;
  writeFileSync(path.join(root, "art/cut.png"), encodeRgbaPng(2, 2, Uint8Array.from([..."kgg."].flatMap((ch) => rgba[ch]))));
  const history = {
    format: 1,
    image: "gen/a-1.png",
    generated: { provider: "fake", model: "m1", prompt: "p" },
    imported: { at: new Date(2026, 10, 2, 12).toISOString(), method: "measured", size: [2, 2], shrunkFrom: [12, 8], dotsKept: [[1, 1], [0, 1]], groundCleared: 7, baseKeys: 1, baseMaterials: 2, reducedTo: 6 },
    base: { kept: 3, drawn: 4, apart: 1 },
    keys: ["kk", "g."],
  };
  writeFileSync(path.join(root, "art/cut.history.json"), JSON.stringify(history, null, 2) + "\n");
}

function folder(): { root: string; ws: Workspace } {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-pin-"));
  mkdirSync(path.join(root, "art"));
  writeFileSync(path.join(root, "art/a.dgpx.js"), ART);
  writeFileSync(path.join(root, "art/b.dgpx.js"), ART.replace('sheet("s", ["ok"])\n', ""));
  writeFileSync(path.join(root, "art/note.txt"), "not an image");
  writeFileSync(path.join(root, "art/blocky.png"), blocky());
  writeFileSync(path.join(root, "art/huge.png"), encodeRgbaPng(4097, 1, new Uint8Array(4097 * 4)));
  part(root);
  return { root, ws: new Workspace(root) };
}

/** The error a tool gives, as the server would answer it. */
async function failure(run: Promise<unknown>): Promise<string> {
  try {
    await run;
  } catch (e) {
    if (e instanceof DgpxError) return JSON.stringify({ error: e.toJSON() });
    throw e;
  }
  return assert.fail("no error");
}

/** Days and times as they are written, made the same on every day. */
const undated = (text: string) => text.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "<time>").replace(/\d{4}-\d\d-\d\d/g, "<day>");

async function answers(): Promise<Record<string, string>> {
  const { root, ws } = folder();
  const A = "art/a.dgpx.js";
  const out: Record<string, string> = {};
  out["check: no file"] = await failure(checkTool(ws, { path: "art/none.dgpx.js" }));
  out["patch: no file"] = await failure(patchTool(ws, { path: "art/none.dgpx.js", edits: [{ old: "a", new: "b" }] }));
  out["import: not a PNG"] = await failure(importTool(ws, { image: "art/note.txt", path: A, out: "art/p.png" }));
  out["import: too big"] = await failure(importTool(ws, { image: "art/huge.png", path: A, out: "art/p.png" }));
  out["look: vs source, no history"] = await failure(lookTool(ws, { path: A, assets: "ok", vs: "source" }));
  out["look: too big"] = await failure(lookTool(ws, { path: A, assets: "long", frames: "0-69" }));
  out["look: trim()"] = await failure(lookTool(ws, { path: A, assets: "empty" }));
  out["describe: no pose"] = await failure(describeTool(ws, { path: A, asset: "ok" }));
  out["look: a PNG"] = (await lookTool(ws, { path: "art/blocky.png", assets: [] })).text;
  out["check"] = JSON.stringify(await checkTool(ws, { path: A }, Infinity));
  // another art file's files under the same names, and a file no list names, in the folder first
  await exportTool(ws, { path: "art/b.dgpx.js", assets: ["ok"], targets: ["png"], outDir: "out" });
  writeFileSync(path.join(root, "out/stray.txt"), "left here");
  out["export"] = JSON.stringify(await exportTool(ws, { path: A, assets: ["ok", "empty", "wide", "blink", "spark", "s"], targets: ["png", "gif", "share", "normal", "sheet"], outDir: "out", share: 32 }));
  out["patch"] = (await patchTool(ws, { path: A, edits: [{ old: '"#8ccf63"', new: '"#8ccf64"' }] })).text;
  out["look: a part's story"] = undated((await lookTool(ws, { path: A, assets: "part" })).text);
  out["approve: a part's story"] = undated(await approveTool(ws, { path: A, assets: "part" }));
  out["approved file"] = undated(readFileSync(path.join(root, "art/a.approved.json"), "utf8"));

  // the server's own error answer
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const server = createServer(root, {});
  const client = new Client({ name: "doggo-pixel-pin", version: "0.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  try {
    const text = async (name: string, args: Record<string, unknown>) => {
      const r = await client.callTool({ name, arguments: args });
      return `${r.isError ? "error " : ""}${(r.content as { type: string; text?: string }[]).filter((p) => p.type === "text").map((p) => p.text).join("\n")}`;
    };
    out["server: no file"] = await text("dgpx_list", { path: "art/none.dgpx.js" });
    out["server: too big"] = await text("dgpx_look", { path: A, assets: "long", frames: "0-69" });
    out["server: describe"] = await text("dgpx_describe", { path: A, asset: "ok" });
    out["server: check"] = await text("dgpx_check", { path: "art/b.dgpx.js", assets: ["ok", "empty"] });
  } finally {
    await client.close();
  }
  ws.free();
  return out;
}

const KEPT = fileURLToPath(new URL("./pinned-answers.json", import.meta.url));

test("the tools' answers that name tools or carry notes are byte for byte as they were", async () => {
  const now = await answers();
  if (process.env.DGPX_PIN === "write") writeFileSync(KEPT, JSON.stringify(now, null, 2) + "\n");
  assert.deepEqual(now, JSON.parse(readFileSync(KEPT, "utf8")));
});

test("an export answer with a verify error gives the error's words, without its kind and values", () => {
  // no export gives a verify error on demand (it verifies what it has just written), so the result is made up and worded as the tool words it
  const result: ExportResult = {
    files: [{ path: "out/assets/a.png", bytes: 10, sha256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", was: "new" }],
    written: { new: 1, changed: 0, same: 0 },
    list: "out/dgpx-export.json",
    warnings: [{ path: "out", message: "1 file no export list names, left as they are: x.png", noted: [{ kind: "unlisted", values: { files: 1, paths: ["x.png"] } }] }],
    errors: [{ code: "verify", message: "out/assets/a.png doesn't read back as written: 3 px differ", asset: "a", kind: "pixels", values: { px: 3 } }],
  };
  assert.equal(
    JSON.stringify(exportWords(result)),
    `{"files":[{"path":"out/assets/a.png","bytes":10,"sha256":"0123456789ab"}],"written":{"new":1,"changed":0,"same":0},"list":"out/dgpx-export.json","warnings":[{"path":"out","message":"1 file no export list names, left as they are: x.png"}],"errors":[{"code":"verify","message":"out/assets/a.png doesn't read back as written: 3 px differ","asset":"a"}]}`,
  );
});
