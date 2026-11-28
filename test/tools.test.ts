// The dgpx_* tools as plain functions on a work folder made for each test: what they answer, the
// paths they refuse, the error shape, and the failures that leave the other assets alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DgpxError } from "../src/core/errors.ts";
import { decodePng } from "../src/output/png.ts";
import { asciiTool, checkTool, exportTool, listTool, lookTool, newTool, tokens } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";

/** A fresh work folder with these files (and the example palette as art/palette.hex). */
function folder(files: Record<string, string> = {}): Workspace {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-"));
  mkdirSync(path.join(root, "art"));
  cpSync("examples/palette.hex", path.join(root, "art/palette.hex"));
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
    writeFileSync(path.join(root, p), text);
  }
  return new Workspace(root);
}

async function fails(run: Promise<unknown>): Promise<DgpxError> {
  try {
    await run;
  } catch (e) {
    if (e instanceof DgpxError) return e;
    throw e;
  }
  assert.fail("no error");
}

const HEAD = `format(1)\nuse("palette.hex")\n`;

test("dgpx_new: each template makes a file that checks clean; an existing file is refused", async () => {
  const ws = folder();
  assert.deepEqual(await newTool(ws, { path: "art/slime.dgpx.js", template: "sprite" }), { path: "art/slime.dgpx.js", assets: ["slime"] });
  assert.deepEqual((await newTool(ws, { path: "art/hop.dgpx.js", template: "anim", palette: "art/palette.hex" })).assets, ["hop"]);
  assert.deepEqual((await newTool(ws, { path: "art/set.dgpx.js", template: "sheet" })).assets, ["set_idle", "set_bounce"]);
  for (const f of ["slime", "hop", "set"]) {
    const r = await checkTool(ws, { path: `art/${f}.dgpx.js` });
    assert.deepEqual([r.ok, r.warnings], [true, []], f);
  }
  assert.match(readFileSync(path.join(ws.root, "art/hop.dgpx.js"), "utf8"), /use\("palette.hex"\)/);
  assert.match((await fails(newTool(ws, { path: "art/slime.dgpx.js", template: "sprite" }))).message, /already exists/);
  assert.match((await fails(newTool(ws, { path: "other/x.dgpx.js", template: "sprite", palette: "art/palette.hex" }))).message, /outside the art file's folder/);
  assert.match((await fails(newTool(ws, { path: "../x.dgpx.js", template: "sprite" }))).message, /outside the work folder/);
});

test("dgpx_list: a line range and the comment above for each definition", async () => {
  const src = `${HEAD}\n// The hero.\n// More about it.\nsprite("hero", { w: 4, h: 4 },\n  rect(0, 0, 4, 4, "b"))\n\nconst KEYS = "bB"\nfor (const k of KEYS) sprite("dot_" + k, px(0, 0, k)) // made in a loop\n`;
  const ws = folder({ "art/a.dgpx.js": src });
  assert.equal(
    await listTool(ws, { path: "art/a.dgpx.js" }),
    [
      "art/a.dgpx.js: 3 assets (0 parts), 0 sheets, 21 palette keys, 0 ramps",
      "1       format",
      "2       use palette.hex",
      "6-7     sprite hero  // The hero.",
      "9       const KEYS",
      "10      sprite dot_b (made by code)  // made in a loop",
    ].join("\n"),
  );
});

test("dgpx_list: constants with no comment go on the line before, unless its comment is of its line only; a long comment is cut at a word; fx is a definition, also written in a block", async () => {
  const long = "A comment whose first line runs on far past what a list of the file needs to show of it, word after word";
  const src = `${HEAD}// The sizes.\nconst W = 4\nconst H = 4\nlet n = 0\n// ${long}\nconst SPEED = 2\nconst far = (x) =>\n  x * 2\nfunction pick() {}\nconst AFTER = 1\nfx("puff", { w: W, h: H, pivot: [2, 4], ms: [40] }, px(0, 0, "b"))\nconst LAST = 1 // of this line only\nconst NEXT = 2\nconst THEN = 3\n{\n  const IN = 1\n  sprite("boxed", { w: 2, h: 2 }, px(0, 0, "b"))\n}\n`;
  const ws = folder({ "art/a.dgpx.js": src });
  assert.equal(
    await listTool(ws, { path: "art/a.dgpx.js" }),
    [
      "art/a.dgpx.js: 2 assets (0 parts), 0 sheets, 21 palette keys, 0 ramps",
      "1       format",
      "2       use palette.hex",
      "4-6     const W, H, let n  // The sizes.",
      "8-10    const SPEED, far  // A comment whose first line runs on far past what a list of the file needs to ...",
      "11      function pick",
      "12      const AFTER",
      "13      fx puff",
      // a comment at the end of a line speaks of that line: what follows starts a line of its own
      "14      const LAST  // of this line only",
      // a range runs up to the next definition: here over the block's first lines
      "15-18   const NEXT, THEN",
      // written out in a block, indented: named as written, not made by code
      "19-20   sprite boxed",
    ].join("\n"),
  );
});

test("dgpx_ascii: keys with x/y ticks, a region, and a refusal past 96x96", async () => {
  const ws = folder({ "art/a.dgpx.js": `${HEAD}sprite("s", { w: 12, h: 3 }, px(0, 0, "k"), px(11, 2, "w"))\nsprite("big", { w: 100, h: 4 }, px(0, 0, "k"))\n` });
  assert.equal(
    await asciiTool(ws, { path: "art/a.dgpx.js", asset: "s" }),
    ["s frame 0 of 1, 12x3; keys k w; . is clear", "  0         1 ", "  012345678901", "0 k...........", "1 ............", "2 ...........w"].join("\n"),
  );
  assert.equal(await asciiTool(ws, { path: "art/a.dgpx.js", asset: "s", region: [10, 1, 5, 5] }), ["s frame 0 of 1, region 10,1 2x2 of 12x3; keys w; . is clear", "  1 ", "  01", "1 ..", "2 .w"].join("\n"));
  const e = await fails(asciiTool(ws, { path: "art/a.dgpx.js", asset: "big" }));
  assert.equal(e.hint, "give a region [x, y, w, h]");
});

test("dgpx_look: a PNG within 1024 px, its scale and region, and what changed since the last look", async () => {
  const ws = folder({ "art/a.dgpx.js": `${HEAD}anim("a", { w: 8, h: 8, frames: 2 }, (c) => { c.rect(0, 0, 8, 8, "b"); c.px(c.frame, 0, "w") })\nsprite("wide", { w: 1000, h: 10 }, rect(0, 0, 1000, 10, "b"))\n` });
  const first = await lookTool(ws, { path: "art/a.dgpx.js", assets: "a", frames: "all" });
  const png = decodePng(first.images[0]);
  assert.deepEqual([png.w, png.h], [8 * 16 * 2 + 4, 8 * 16]);
  assert.match(first.text, /^a: anim 8x8, 2 frames, 8 fps, loop forward, pivot "center" at 4,4\nimage: frames 0,1 at 16x; grid 1 px, blue every 8 px\nvs last: first look\n/);

  writeFileSync(path.join(ws.root, "art/a.dgpx.js"), `${HEAD}anim("a", { w: 8, h: 8, frames: 2 }, (c) => { c.rect(0, 0, 8, 8, "b"); c.px(c.frame, 0, "w"); c.px(5, 6, "k") })\n`);
  const second = await lookTool(ws, { path: "art/a.dgpx.js", assets: "a", region: [4, 4, 4, 4], scale: 2 });
  assert.deepEqual([decodePng(second.images[0]).w, decodePng(second.images[0]).h], [8, 8]);
  assert.match(second.text, /image: frame 0 at 2x, region 4,4 4x4\nvs last: 2 px changed in 5,6 1x1 \(frames 0,1\)/);
  assert.ok(existsSync(path.join(ws.root, ".dgpx-cache/look")));
});

test("dgpx_look: wide assets wrap or scale down; bad frames, regions and vs are option errors", async () => {
  const ws = folder({ "art/a.dgpx.js": `${HEAD}sprite("wide", { w: 1000, h: 10 }, rect(0, 0, 1000, 10, "b"))\nanim("a", { w: 4, h: 4, frames: 2 }, (c) => { c.px(c.frame, 0, "w") })\n` });
  const wide = await lookTool(ws, { path: "art/a.dgpx.js", assets: "wide", scale: 4 });
  assert.match(wide.text, /at 1x; scale 4 came down to 1 to stay within 1024 px/);
  for (const [input, message] of [
    [{ frames: "2" }, /frames "2" is not/],
    [{ frames: "1-0" }, /frames "1-0" is not/],
    [{ region: [9, 9, 2, 2] }, /region 9,9,2,2 is outside the 4x4 asset/],
    [{ vs: "git:HEAD" }, /needs git/],
  ] as const) {
    const e = await fails(lookTool(ws, { path: "art/a.dgpx.js", assets: "a", ...input } as Parameters<typeof lookTool>[1]));
    assert.equal(e.code, "option");
    assert.match(e.message, message);
  }
  const e = await fails(lookTool(ws, { path: "art/a.dgpx.js", assets: "aa" }));
  assert.deepEqual([e.code, e.hint], ["asset", "did you mean 'a'?"]);
});

test("dgpx_look: all of an anim too long for the picture is some of it and the last, told; a list of the same is refused; runs are short in the text", async () => {
  const art = (key: string) => `${HEAD}anim("long", { w: 160, h: 96, frames: 70 }, (c) => { c.px(c.frame, 0, "${key}") })\nanim("big", { w: 1024, h: 1024, frames: 2 }, (c) => { c.px(c.frame, 0, "b") })\n`;
  const ws = folder({ "art/a.dgpx.js": art("b") });
  const all = await lookTool(ws, { path: "art/a.dgpx.js", assets: "long", frames: "all" });
  assert.match(all.text, /\nimage: 1 frame in 2 and the last, as all 70 are over 1024 px, at 1x, 6 a row\n/);
  // 0, 2 ... 68 and 69: 36 frames in 6 rows of 6
  const png = decodePng(all.images[0]);
  assert.deepEqual([png.w, png.h], [6 * 160 + 5 * 4, 6 * 96 + 5 * 4]);

  const asked = await fails(lookTool(ws, { path: "art/a.dgpx.js", assets: "long", frames: "0-69" }));
  assert.match(asked.message, /more than dgpx_look shows/);
  // when even its first and last don't fit, there is nothing to leave out
  const big = await fails(lookTool(ws, { path: "art/a.dgpx.js", assets: "big", frames: "all" }));
  assert.match(big.message, /more than dgpx_look shows/);

  const some = await lookTool(ws, { path: "art/a.dgpx.js", assets: "long", frames: "5,0-9,20,30,31" });
  assert.match(some.text, /\nimage: frames 5,0-4,6-9,20,30,31 at /);
  writeFileSync(path.join(ws.root, "art/a.dgpx.js"), art("k"));
  const again = await lookTool(ws, { path: "art/a.dgpx.js", assets: "long", frames: "0" });
  assert.match(again.text, /\nvs last: 70 px changed in 0,0 70x1 \(frames 0-69\)/);
});

test("dgpx_check: locations relative to the work folder; a failing asset is an error, the rest are checked", async () => {
  const ws = folder({ "art/a.dgpx.js": `${HEAD}sprite("ok", { w: 4, h: 4 },\n  rect(2, 2, 4, 4, "b"))\nsprite("broken", { w: 4, h: 4 }, px(0, 0, "?"))\n` });
  const r = await checkTool(ws, { path: "art/a.dgpx.js" });
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map((e) => [e.code, e.asset, e.loc]), [["op", "broken", "art/a.dgpx.js:5:36"]]);
  assert.deepEqual(r.warnings.map((w) => [w.rule, w.asset, w.loc]), [["clipped", "ok", "art/a.dgpx.js:4:7"]]);
  assert.equal(r.more, undefined);
});

test("dgpx_check: the same flaw on several assets is one entry, with how many on each; asked for one, it lists that one", async () => {
  const stairs = (n: number) => `sprite("s${n}", { w: 40, h: 40 }, (c) => { for (let i = 0; i < 38; i++) { c.px(i, i, "b"); c.px(i + 1, i, "b") } })`;
  const ws = folder({ "art/a.dgpx.js": HEAD + Array.from({ length: 13 }, (_, i) => stairs(i)).join("\n") });
  const r = await checkTool(ws, { path: "art/a.dgpx.js" });
  assert.equal(r.more, undefined);
  const corners = r.look.filter((l) => l.rule === "l-corner");
  assert.equal(corners.length, 1);
  const [one] = corners;
  assert.equal(one.asset, "s0");
  assert.equal(Object.keys(one.also!).length, 10);
  assert.equal(one.also!.s1, one.at.length + one.more!);
  assert.equal(one.alsoMore, 2);
  const alone = await checkTool(ws, { path: "art/a.dgpx.js", assets: ["s12"] });
  assert.deepEqual(alone.look.filter((l) => l.rule === "l-corner").map((l) => [l.asset, l.also]), [["s12", undefined]]);
  assert.ok(alone.look[0].at.length > 0);
});

test("dgpx_check: past its token budget, LOOK entries are cut and counted", async () => {
  // a pivot over clear pixels says where on each asset: entries that stay apart
  const off = (n: number) => `sprite("s${n}", { w: 8, h: 8, pivot: [1, 1] }, rect(4, 4, 2, 2, "b"))`;
  const ws = folder({ "art/a.dgpx.js": HEAD + Array.from({ length: 30 }, (_, i) => off(i)).join("\n") });
  const r = await checkTool(ws, { path: "art/a.dgpx.js" });
  assert.ok(r.more && r.more.look > 0);
  assert.equal(r.look.length + r.more.look, 30);
  assert.ok(tokens(JSON.stringify(r)) <= 1000);
});

test("dgpx_export: files under outDir, relative to the work folder; one failing asset leaves the others", async () => {
  const ws = folder({ "art/a.dgpx.js": `${HEAD}sprite("a", { w: 1, h: 1 }, px(0, 0, "b"))\nsprite("b", { w: 600, h: 2 }, px(0, 0, "?"))\nsprite("big", { w: 1024, h: 8 }, px(0, 0, "b"))\n` });
  const r = await exportTool(ws, { path: "art/a.dgpx.js", targets: ["png", "share"], outDir: "out", share: 8 });
  assert.deepEqual(r.files.map((f) => f.path), ["out/assets/a.png", "out/share/a.png", "out/assets/big.png", "out/share/big.png"]);
  assert.ok(r.files.every((f) => existsSync(path.join(ws.root, f.path)) && /^[0-9a-f]{12}$/.test(f.sha256)));
  assert.deepEqual(r.errors.map((e) => [e.code, e.asset]), [["op", "b"]]);
  assert.deepEqual(r.warnings, [{ path: "out/share/big.png", message: "at 4x: 8x would be 8192x64, over 4096 px" }]);
  assert.match((await fails(exportTool(ws, { path: "art/a.dgpx.js", targets: ["png"], outDir: "../x" }))).message, /outDir '..\/x' is outside the work folder/);
  assert.match((await fails(exportTool(ws, { path: "art/a.dgpx.js", targets: ["svg" as "png"], outDir: "out" }))).message, /'svg' is not an export target/);
});

test("a missing file and a path outside the work folder are refused before anything runs", async () => {
  const ws = folder();
  assert.match((await fails(checkTool(ws, { path: "art/none.dgpx.js" }))).message, /'art\/none.dgpx.js' does not exist/);
  assert.equal((await fails(listTool(ws, { path: "../../etc/x.dgpx.js" }))).code, "sandbox");
});
