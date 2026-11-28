// A png: part's history: dgpx_import records where it came from and what the import changed; dgpx_look adds the hand edits since,
// dgpx_approve keeps it with the approval, and scripts/history.ts sums it up over the approved assets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ProviderEntry } from "../src/gen/provider.ts";
import { approveTool, generateTool, importTool, lookTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { decodePng, encodeRgbaPng } from "../src/output/png.ts";

const FAKE = fileURLToPath(new URL("./fake-provider.ts", import.meta.url));
const fake = (...args: string[]): ProviderEntry => ({ run: [process.execPath, FAKE, ...args] });

const ART = `format(1)
pal({ k: "#1a1424", w: "#f4ecd8", r: "#c03030" })
sprite("gem", \`
  .kkkk.
  kwwwwk
  kwrrwk
  kwrrwk
  kwwwwk
  .kkkk.\`)
`;

test("history: the part's source and the import's own changes are kept; hand edits since are told, approved with it, summed up", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-history-"));
  const art = path.join(root, "art.dgpx.js");
  writeFileSync(art, ART);
  const ws = new Workspace(root);

  // generated on the gem (four cells changed, one of them erased, one drawn where it was clear), imported
  const gen = await generateTool(ws, { prompt: "the gem, cut", path: "art.dgpx.js", base: "gem" }, new Map([["fake", fake("edit")]]));
  const image = /^(gen\/\S+-1\.png):/m.exec(gen.text)![1];
  const imp = await importTool(ws, { image, path: "art.dgpx.js", out: "cut.png" });
  assert.match(imp.text, /^history: cut\.history\.json \(where the part came from/m);
  const h = JSON.parse(readFileSync(path.join(root, "cut.history.json"), "utf8"));
  assert.deepEqual(
    [h.image, h.generated.provider, h.generated.prompt, h.generated.base, h.imported.size, h.base],
    [image, "fake", "the gem, cut", "gem#0", [6, 6], { kept: 29, drawn: 32, apart: 0 }],
  );
  assert.deepEqual(h.keys, ["kkkkk.", "k.wwwk", "kwwwwk", "kwrrwk", "kwwwwk", ".kkkk."]);

  // an asset made from the part tells its story
  writeFileSync(art, readFileSync(art, "utf8") + 'sprite("cutgem", { png: "cut.png" })\n');
  const made = (text: string) => text.split("\n").find((l) => l.startsWith("made: "));
  assert.match(
    made((await lookTool(ws, { path: "art.dgpx.js", assets: "cutgem" })).text)!,
    /^made: cut\.png from gen\/\S+-1\.png by fake, imported \d{4}-\d\d-\d\d; fixed by the engine: nothing; the generator kept 91% of the base; edited by hand since: none; 0 ops draw over it in the art file$/,
  );

  // one cell of the part repainted by hand
  const png = decodePng(new Uint8Array(readFileSync(path.join(root, "cut.png"))));
  png.data.set([0xc0, 0x30, 0x30, 0xff], (2 * 6 + 2) * 4);
  writeFileSync(path.join(root, "cut.png"), encodeRgbaPng(6, 6, png.data));
  assert.match(made((await lookTool(ws, { path: "art.dgpx.js", assets: "cutgem" })).text)!, /; edited by hand since: 1 px \(3% of 32\) at 2,2-2,2;/);

  // approved with its story, and summed up
  assert.match(await approveTool(ws, { path: "art.dgpx.js", assets: "cutgem" }), /^ {2}made: cut\.png .*edited by hand since: 1 px/m);
  const approval = JSON.parse(readFileSync(path.join(root, "art.approved.json"), "utf8")).assets.cutgem;
  assert.deepEqual([approval.made.provider, approval.made.edited, approval.made.cells], ["fake", 1, 32]);
  const cli = spawnSync(process.execPath, ["scripts/history.ts", art], { encoding: "utf8" });
  assert.equal(cli.status, 0);
  assert.match(cli.stdout, /^cutgem\s+approved\s+\d{4}-\d\d-\d\d\s+fake\s+none\s+91%\s+1 px \(3%\)\s+0$/m);
  assert.match(cli.stdout, /of those, edited by hand after import: 1 \(1 px, 3% of their cells\)/);
});

// The same module by its own functions: lineageOf on parts and histories written here, the one-line story.
import { historyPath, lineageOf, lineageText, percentText, readHistory, writeHistory, type Lineage, type PartHistory } from "../src/imaging/history.ts";
import type { AssetDef, Item } from "../src/core/model.ts";
import { mkdirSync } from "node:fs";

const U_KEYS = ["k", "w", "r"];
const U_COLORS = [0x1a1424ff, 0xf4ecd8ff, 0xc03030ff];
/** A part of 3x2: k w r over r . k, as its history keeps it. */
const U_ROWS = ["kwr", "r.k"];
const U_RGBA = (rows: string[], odd: Record<string, number[]> = {}) => {
  const rgba = { k: [0x1a, 0x14, 0x24, 255], w: [0xf4, 0xec, 0xd8, 255], r: [0xc0, 0x30, 0x30, 255], ".": [0, 0, 0, 0], ...odd } as Record<string, number[]>;
  return Uint8Array.from(rows.flatMap((row) => [...row].flatMap((ch) => rgba[ch])));
};
const U_HISTORY = (more: Partial<PartHistory> = {}, imported: Partial<PartHistory["imported"]> = {}): PartHistory => ({
  format: 1,
  image: "gen/a-1.png",
  imported: { at: new Date(2026, 10, 2, 12).toISOString(), method: "grid", size: [3, 2], ...imported },
  keys: U_ROWS,
  ...more,
});
const U_LOC = (root: string) => ({ file: path.join(root, "art.dgpx.js").replace(/\\/g, "/"), line: 1, col: 1 });
function partFolder() {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-history-unit-"));
  const part = path.join(root, "parts", "cut.png");
  const asset = (items: Item[] = [], after?: Item[]): AssetDef => ({ kind: "sprite", name: "cut", opts: { png: "parts/cut.png", ...(after ? { after } : {}) }, items, loc: U_LOC(root) });
  const rel = (abs: string) => path.relative(root, abs).replace(/\\/g, "/");
  const story = (a = asset()) => lineageOf(a, U_COLORS, U_KEYS, rel);
  return { root, part, asset, story };
}

test("history unit: historyPath, and readHistory takes only what an import writes", () => {
  assert.equal(historyPath("/a/cut.png"), "/a/cut.history.json");
  assert.equal(historyPath("/a/cut.PNG"), "/a/cut.history.json");
  assert.equal(historyPath("/a/cut"), "/a/cut.history.json");

  const { root, part } = partFolder();
  mkdirSync(path.dirname(part));
  assert.equal(readHistory(part), undefined);
  writeHistory(part, U_HISTORY());
  assert.equal(readFileSync(path.join(root, "parts", "cut.history.json"), "utf8"), JSON.stringify(U_HISTORY(), null, 2) + "\n");
  assert.deepEqual(readHistory(part), U_HISTORY());
  const file = historyPath(part);
  for (const bad of [
    "{",
    "null",
    JSON.stringify({ ...U_HISTORY(), format: 2 }),
    JSON.stringify({ ...U_HISTORY(), keys: "kwr" }),
    JSON.stringify({ ...U_HISTORY(), keys: ["kwr", 3] }),
    JSON.stringify({ ...U_HISTORY(), imported: undefined }),
    JSON.stringify({ ...U_HISTORY(), imported: null }),
    JSON.stringify({ ...U_HISTORY(), imported: { at: 5, method: "grid", size: [3, 2] } }),
    JSON.stringify({ ...U_HISTORY(), imported: { at: "x", method: "grid", size: [3] } }),
  ]) {
    writeFileSync(file, bad);
    assert.equal(readHistory(part), undefined, bad);
  }
});

test("history unit: lineageOf is none without a png: part or a history, and counts the part's px that differ from its imported keys", () => {
  const { root, part, asset, story } = partFolder();
  mkdirSync(path.dirname(part));
  assert.equal(lineageOf({ ...asset(), opts: {} }, U_COLORS, U_KEYS, String), undefined);
  assert.equal(story(), undefined);

  // a history and no part: the story without edits
  writeHistory(part, U_HISTORY());
  const bare: Lineage = { part: "parts/cut.png", image: "gen/a-1.png", imported: U_HISTORY().imported.at, engine: [], edited: 0, cells: 5, over: 0 };
  assert.deepEqual(story(), bare);

  // the part as imported: nothing edited, no box
  writeFileSync(part, encodeRgbaPng(3, 2, U_RGBA(U_ROWS)));
  assert.deepEqual(story(), bare);

  // (2,0) repainted in another key, (0,1) erased, (1,1) drawn in a colour the palette does not have: three px, their box
  writeFileSync(part, encodeRgbaPng(3, 2, U_RGBA(["kwk", ".xk"], { x: [1, 2, 3, 255] })));
  assert.deepEqual(story(), { ...bare, edited: 3, editedAt: [0, 0, 2, 1] });
  // a px of a palette colour that is not opaque is still that key; one fully clear is clear whatever its colour
  writeFileSync(part, encodeRgbaPng(3, 2, U_RGBA(["kwr", "rck"], { w: [0xf4, 0xec, 0xd8, 1], c: [0xc0, 0x30, 0x30, 0] })));
  assert.deepEqual(story(), bare);
  // one px: its box is that px
  writeFileSync(part, encodeRgbaPng(3, 2, U_RGBA(["kwr", "r.w"])));
  assert.deepEqual(story(), { ...bare, edited: 1, editedAt: [2, 1, 2, 1] });

  // another size now: not compared
  writeFileSync(part, encodeRgbaPng(2, 2, U_RGBA(["kw", "r."])));
  assert.deepEqual(story(), { ...bare, resized: [2, 2] });

  // the asset's file decides where the part is: the same asset written in another folder has no history
  assert.equal(lineageOf({ ...asset(), loc: U_LOC(path.join(root, "elsewhere")) }, U_COLORS, U_KEYS, String), undefined);
});

test("history unit: lineageOf tells the generator, the import's own fixes in words, the base kept and the ops drawn over the part", () => {
  const { part, asset, story } = partFolder();
  mkdirSync(path.dirname(part));
  const loc = asset().loc;
  const op = (name: string): Item => ({ kind: "op", name, args: [], loc });

  writeHistory(
    part,
    U_HISTORY(
      { generated: { provider: "fake", model: "m1", prompt: "p" }, base: { kept: 3, drawn: 4, apart: 1 } },
      { shrunkFrom: [12, 8], dotsKept: [[1, 1]], groundCleared: 7, baseKeys: 1, baseMaterials: 2, reducedTo: 6 },
    ),
  );
  const told = story(asset([op("rect"), op("close"), { kind: "grid", text: "k", loc }, { kind: "fn", id: 0, loc }], [op("despeck"), op("px")]))!;
  assert.deepEqual(
    [told.provider, told.model, told.base, told.over],
    ["fake", "m1", { kept: 3, drawn: 4, apart: 1 }, 4],
  );
  assert.deepEqual(told.engine, ["shrunk from 12x8 (1 small dot kept)", "7 ground cells cleared", "1 cell took the base's key", "2 cells took the base's material", "keys reduced to 6"]);

  // the other numbers of the same words; a generator with no model; nothing told for what is 0 or not there
  writeHistory(part, U_HISTORY({ generated: { provider: "fake", prompt: "p" } }, { shrunkFrom: [6, 4], dotsKept: [[0, 0], [1, 1]], groundCleared: 0, baseKeys: 2, baseMaterials: 1 }));
  const plural = story()!;
  assert.deepEqual(plural.engine, ["shrunk from 6x4 (2 small dots kept)", "2 cells took the base's key", "1 cell took the base's material"]);
  assert.deepEqual([plural.provider, "model" in plural, "base" in plural], ["fake", false, false]);
  writeHistory(part, U_HISTORY({}, { shrunkFrom: [6, 4] }));
  assert.deepEqual([story()!.engine, "provider" in story()!], [["shrunk from 6x4"], false]);

  // keys past the basic plane are read key by key
  writeHistory(part, U_HISTORY({ keys: ["k\u{1F600}r", "r.k"] }));
  assert.equal(story()!.cells, 5);
});

test("history unit: percentText and the one-line story", () => {
  assert.deepEqual(
    [percentText(0, 10), percentText(5, 10), percentText(1, 3), percentText(1, 200), percentText(1, 201), percentText(1, 1000), percentText(0, 0), percentText(3, 0), percentText(10, 10)],
    ["0%", "50%", "33%", "1%", "<1%", "<1%", "0%", "<1%", "100%"],
  );

  const at = new Date(2026, 10, 2, 12).toISOString();
  const l: Lineage = { part: "cut.png", image: "gen/a-1.png", imported: at, engine: [], edited: 0, cells: 32, over: 0 };
  assert.equal(
    lineageText(l),
    "made: cut.png from gen/a-1.png (no generation record), imported 2026-11-02; fixed by the engine: nothing; edited by hand since: none; 0 ops draw over it in the art file",
  );
  assert.equal(
    lineageText({ ...l, provider: "fake", model: "m1", engine: ["shrunk from 12x8"], cleanup: ["close 3 px"], base: { kept: 1, drawn: 300, apart: 0 }, edited: 4, editedAt: [1, 2, 3, 4], over: 1 }),
    "made: cut.png from gen/a-1.png by fake (m1), imported 2026-11-02; fixed by the engine: shrunk from 12x8, close 3 px; the generator kept <1% of the base; edited by hand since: 4 px (13% of 32) at 1,2-3,4; 1 op draws over it in the art file",
  );
  assert.equal(
    lineageText({ ...l, provider: "fake", cleanup: ["close 3 px"], resized: [7, 5], edited: 9, over: 2 }),
    "made: cut.png from gen/a-1.png by fake, imported 2026-11-02; fixed by the engine: close 3 px; edited by hand since: the part is 7x5 now, edited past comparing; 2 ops draw over it in the art file",
  );
});
