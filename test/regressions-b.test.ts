// Regression tests for rarely used paths, each as it showed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { importPart } from "../src/app/import.ts";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import type { AssetDef } from "../src/core/model.ts";
import { runProvider } from "../src/gen/provider.ts";
import { lineageOf } from "../src/imaging/history.ts";
import { createServer } from "../src/mcp/server.ts";
import { importTool, newTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { decodePng, encodeRgbaPng } from "../src/output/png.ts";
import { Renderer } from "../src/render/build.ts";
import * as draw from "../src/render/draw.ts";
import { Raster } from "../src/render/raster.ts";
import { tracePixel } from "../src/render/trace.ts";
import { loadArt } from "../src/sandbox/loader.ts";
import { findImport } from "../src/sandbox/scan.ts";
import { load, loadError } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", r: "#cc3333", b: "#3355cc" })
`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const rows = (r: Renderer, f: { w: number; h: number; data: Uint16Array }) => Array.from({ length: f.h }, (_, y) => Array.from(f.data.subarray(y * f.w, y * f.w + f.w), (v) => r.keys[v - 1] ?? ".").join(""));
const clipped = (r: Renderer) => checkArt(r).warnings.filter((w) => w.rule === "clipped").map((w) => ({ asset: w.asset, loc: w.loc, frames: w.frames }));

test("an art file that throws undefined or null is told as a runtime error, as one that throws a string is", async () => {
  for (const thrown of ["undefined", "null", `"it"`]) {
    const said = `Error: ${thrown.replace(/"/g, "")}`;
    const { error } = await loadError({ "art.dgpx.js": HEAD + `throw ${thrown}\n` });
    assert.deepEqual([error.code, error.message], ["runtime", said], thrown);
    // from a function item, when its frame is drawn
    await assert.rejects(
      built(HEAD + `fx("a", { w: 2, h: 2, pivot: [0, 0], ms: [40, 40] }, (c) => { throw ${thrown} })\n`, (r) => r.build("a")),
      (e: unknown) => e instanceof DgpxError && e.code === "runtime" && e.message === said,
      thrown,
    );
  }
});

test("px a function drew off the canvas are told at their line when the function also gives a burst a from function", async () => {
  // only frame 2 draws off the canvas: the function has run three times by then, and its place is read from a second sandbox that
  // runs it for the first time, where the from function has another number
  const clips = await built(
    HEAD +
      `fx("a", { w: 8, h: 8, pivot: [0, 0], ms: [40, 40, 40] }, (c) => {
  c.burst({ from: () => [4, 4], n: 2, life: 200, keys: "g", speed: 10 })
  if (c.frame === 2) c.px(-1, 0, "g")
})
`,
    clipped,
  );
  assert.equal(clips.length, 1);
  assert.match(clips[0].loc!, /^art\.dgpx\.js:5:/);
});

test("findImport reads a template's ${...} as code, and the template text round it as text", () => {
  // a quote or a backtick in a ${...} ended the template there: what came after was read the wrong way round
  assert.equal(findImport('const t = `${"`"}`\nconst s = "import x"\n'), undefined);
  assert.equal(findImport("const t = `a ${`import x`} b`\n"), undefined);
  assert.equal(findImport("const t = `${ { a: `}` }.a } import x`\n"), undefined);
  // an import() in a ${...} is one
  assert.deepEqual(findImport('const t = `a ${import("fs")} b`\n'), { line: 1, col: 16 });
  assert.deepEqual(findImport("const t = `${`${ import('a') }`}`\n"), { line: 1, col: 18 });
  // as before: text in a template, and code after it
  assert.equal(findImport("const t = `import x ${1} import y`\n"), undefined);
  assert.deepEqual(findImport("const t = `x ${1} y`\nimport z\n"), { line: 2, col: 1 });
});

// a body on two legs
const FIG = `sprite("fig", \`
  .kkk.
  .kkk.
  .k.k.
  .k.k.\`)
split("fig", { base: "fig" }, { body: { rect: [0, 0, 5, 2] }, left: { rect: [0, 2, 2, 2] }, right: { rect: [2, 2, 3, 2] } })
`;

test("what an fx's frames noted (px off the canvas, poses) names its frames as they are once those that came out the same are joined", async () => {
  // four frames drawn, two pictures: the fx has frames 0 and 1, and the px off the canvas is in the second
  const art =
    HEAD +
    FIG +
    `fx("a", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40, 40, 40] }, (c) => {
  c.px(c.frame < 2 ? 0 : 1, 0, "k")
  if (c.frame === 3) c.px(-1, 0, "g")
})
fx("p", { w: 7, h: 6, pivot: [0, 0], ms: [40, 40, 40, 40] }, (c) => c.pose("fig", 3, 3, c.frame < 2 ? {} : { left: [1, 0] }))
`;
  await built(art, (r) => {
    assert.equal(r.build("a").frames.length, 2);
    assert.deepEqual(clipped(r).map((c) => [c.asset, c.frames]), [["a", [1]]]);
    assert.equal(r.build("p").frames.length, 2);
    assert.deepEqual(r.poses.filter((n) => n.asset === "p").map((n) => n.frame), [0, 0, 1, 1]);
  });
});

// a figure whose head is a px at (4, 2) and then (5, 2), and a pose whose left leg drops 2 px in its second frame
const MAN = `anim("man", { w: 9, h: 9, pivot: [4, 8], loop: false, figure: true, points: { head: [[4, 2], [5, 2]], hand: [[6, 5]] } }, frame({ ms: 100 }, px(4, 2, "k")), frame({ ms: 100 }, px(5, 2, "k")))\n`;
const STEP = `sprite("legs", \`
.........
.........
.........
.........
....r....
....r....
..r...r..
..r...r..
..r...r..\`)
split("legs", { base: "legs" }, { body: { rect: [0, 0, 9, 6] }, left: { rect: [0, 6, 4, 3] }, right: { rect: [4, 6, 5, 3] } })
anim("step", { w: 9, h: 9, pivot: [4, 8], loop: false }, frame({ ms: 100 }, pose("legs", 4, 4)), frame({ ms: 100 }, pose("legs", 4, 4, { left: [0, 2] })))
`;

test("an fx drawn again with a figure: its notes name its joined frames, and what it built on the way keeps its notes", async () => {
  // drawn again on the track it draws off the canvas in the last of its four frames, the second of the two it has
  const off = HEAD + MAN + `fx("f", { w: 9, h: 9, pivot: [4, 8], ms: [50, 50, 50, 50] }, (c) => { const p = c.point("head"); c.px(c.frame < 2 ? 0 : 1, 0, "g"); if (p && c.frame === 3) c.px(-1, 0, "g") })
anim("s", { w: 9, h: 9, pivot: [4, 8], loop: false, tracks: ["man", "f"] })
`;
  assert.deepEqual((await built(off, clipped)).map((c) => [c.asset, c.frames]), [["f", [1]]]);
  // it stamps an anim of poses only where it has a point: that anim is built for the first time while the fx is drawn again
  const first = HEAD + STEP + MAN + `fx("f", { w: 9, h: 9, pivot: [4, 8], ms: [100, 100] }, (c) => { const p = c.point("head"); if (p) c.stamp("step", 4, 8) })
anim("s", { w: 9, h: 9, pivot: [4, 8], loop: false, tracks: ["man", "f"] })
`;
  await built(first, (r) => {
    r.build("s");
    assert.deepEqual(r.poses.filter((n) => n.asset === "step").map((n) => n.frame), [0, 1]);
  });
});

const FAKE = fileURLToPath(new URL("./fake-provider.ts", import.meta.url));
const request = (count = 1) => ({ protocol: 1 as const, prompt: "a gem", width: 4, height: 4, count, outDir: mkdtempSync(path.join(tmpdir(), "dgpx-bugs-")) });

test("a provider whose timeout is longer than a timer can count runs, and is not stopped at once", async () => {
  // 3,000,000 s is over 2^31 ms: the timer fired after 1 ms
  const images = await runProvider("fake", { run: [process.execPath, FAKE, "ok"], timeout: 3_000_000 }, request());
  assert.deepEqual(images.map((i) => i.file), ["1.png"]);
});

test("of a provider's images, as many as were asked for are taken", async () => {
  const images = await runProvider("fake", { run: [process.execPath, FAKE, "many"] }, request(2));
  assert.deepEqual(images.map((i) => i.file), ["1.png", "2.png"]);
});

test("a PNG without an alpha channel whose tRNS names one colour reads that colour as clear", () => {
  const chunk = (name: string, data: number[]) => {
    const body = Buffer.from([...Buffer.from(name, "latin1"), ...data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  // 2x1, 8 bits a sample: type 2 (r, g, b) or 0 (grey), the row's filter byte first
  const png = (type: number, row: number[], trns: number[]) =>
    new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", [0, 0, 0, 2, 0, 0, 0, 1, 8, type, 0, 0, 0]), chunk("tRNS", trns), chunk("IDAT", [...deflateSync(Buffer.from([0, ...row]))]), chunk("IEND", [])]));
  // magenta is the clear colour, each sample two bytes in the chunk
  assert.deepEqual([...decodePng(png(2, [255, 0, 255, 10, 20, 30], [0, 255, 0, 0, 0, 255])).data], [255, 0, 255, 0, 10, 20, 30, 255]);
  assert.deepEqual([...decodePng(png(0, [7, 200], [0, 7])).data], [7, 7, 7, 0, 200, 200, 200, 255]);
});

// a part beside an art file, with its history; the asset that starts from it, as lineageOf reads it
const part = (history: unknown, rgba: number[], w: number, h: number) => {
  const dir = mkdtempSync(path.join(tmpdir(), "dgpx-bugs-"));
  writeFileSync(path.join(dir, "part.png"), encodeRgbaPng(w, h, Uint8Array.from(rgba)));
  writeFileSync(path.join(dir, "part.history.json"), JSON.stringify(history));
  return { opts: { png: "part.png" }, items: [], loc: { file: path.join(dir, "art.dgpx.js"), line: 1, col: 1 } } as unknown as AssetDef;
};
const COLORS = [0xffcc33ff, 0x000000ff];
const imported = { at: "2026-11-22T00:00:00.000Z", method: "grid", size: [3, 1] };
const FACE_FACE_K = [255, 204, 51, 255, 255, 204, 51, 255, 0, 0, 0, 255];

test("a part's history that lacks what an import writes is no history, not a failure", () => {
  for (const history of [{ format: 1, keys: ["..."] }, { format: 1, keys: ["..."], imported: null }, { format: 1, keys: ["..."], imported: { at: "2026-11-22T00:00:00.000Z" } }, { format: 1, keys: [1], imported }]) {
    assert.equal(lineageOf(part(history, FACE_FACE_K, 3, 1), COLORS, ["\u{1F600}", "k"], (abs) => abs), undefined, JSON.stringify(history));
  }
});

test("a part's pixels are compared with its imported keys key by key, a key past the basic plane too", () => {
  const same = lineageOf(part({ format: 1, image: "gen/a.png", imported, keys: ["\u{1F600}\u{1F600}k"] }, FACE_FACE_K, 3, 1), COLORS, ["\u{1F600}", "k"], (abs) => abs)!;
  assert.deepEqual([same.edited, same.cells, same.editedAt], [0, 3, undefined]);
  const one = lineageOf(part({ format: 1, image: "gen/a.png", imported, keys: ["\u{1F600}k."] }, FACE_FACE_K, 3, 1), COLORS, ["\u{1F600}", "k"], (abs) => abs)!;
  assert.deepEqual([one.edited, one.cells, one.editedAt], [2, 2, [1, 0, 2, 0]]);
  // keys of fewer rows than the size they were imported at: every px of a missing row counts as changed
  const short = lineageOf(part({ format: 1, image: "gen/a.png", imported: { ...imported, size: [3, 2] }, keys: ["\u{1F600}\u{1F600}k"] }, [...FACE_FACE_K, ...FACE_FACE_K], 3, 2), COLORS, ["\u{1F600}", "k"], (abs) => abs)!;
  assert.deepEqual([short.edited, short.editedAt], [3, [0, 1, 2, 1]]);
});

test("a new art file that doesn't load is not left behind", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-bugs-"));
  const ws = new Workspace(root);
  // the template names its asset after the file, and "1up" is no asset name: the file was written, failed to load, and stayed
  const refused = (e: unknown) => e instanceof DgpxError && /needs a name of letters/.test(e.message);
  await assert.rejects(newTool(ws, { path: "1up.dgpx.js", template: "sprite" }), refused);
  assert.equal(existsSync(path.join(root, "1up.dgpx.js")), false);
  // so the same call again says the same, not that the file exists
  await assert.rejects(newTool(ws, { path: "1up.dgpx.js", template: "sprite" }), refused);
});

test("a link in the art file's folder that leads out of it is not followed", async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-bugs-"));
  const [art, outside] = [path.join(root, "art"), path.join(root, "outside")];
  mkdirSync(art);
  mkdirSync(outside);
  writeFileSync(path.join(outside, "kit.dgpx.js"), "format(1)\n");
  writeFileSync(path.join(outside, "pal.hex"), "000000 k black\n");
  mkdirSync(path.join(art, "kits"));
  writeFileSync(path.join(art, "kits", "kit.dgpx.js"), "format(1)\n");
  try {
    // a junction on Windows, which needs no rights; a symbolic link elsewhere
    symlinkSync(outside, path.join(art, "link"), "junction");
    symlinkSync(path.join(art, "kits"), path.join(art, "near"), "junction");
  } catch {
    return t.skip("links can't be made here");
  }
  const loading = async (body: string) => {
    writeFileSync(path.join(art, "art.dgpx.js"), `format(1)\n${body}\n`);
    (await loadArt(path.join(art, "art.dgpx.js"))).dispose();
  };
  const outsideOf = (e: unknown) => e instanceof DgpxError && e.code === "sandbox" && /outside the art file's folder/.test(e.message);
  await assert.rejects(loading(`pal({ k: "#000000" })\ninclude("link/kit.dgpx.js")`), outsideOf);
  await assert.rejects(loading(`use("link/pal.hex")`), outsideOf);
  // a link to a place inside the folder is read
  await loading(`pal({ k: "#000000" })\ninclude("near/kit.dgpx.js")`);
});

test("a cuff on a layer drawn from its drawing for the angle cuts the limb as on the layer the pose turns", async () => {
  // a leg of turned rods and a boot on a pixel-less ankle; the boot's drawings for 30 and -30 degrees are the engine's own turns of it
  const leg = (boot: string, deg: number) => `format(1)
pal({ k: "#1a1424", b: "#705347", s: "#f9af7e", G: "#f4c66f", C: "#353433" })
sprite("body", \`
  .....kkkkk.....
  .....kGGGk.....
  .....kkkkk.....\`)
sprite("base", { w: 15, h: 22 }, stamp("body", 7, 1))
sprite("bootpic", { w: 15, h: 22 }, rect(6, 17, 5, 1, "k"), rect(6, 18, 1, 3, "k"), rect(7, 18, 4, 2, "C"), rect(11, 18, 1, 3, "k"), rect(6, 21, 6, 1, "k"), rect(7, 20, 4, 1, "C"))
sprite("boot30", { w: 15, h: 22, pivot: [0, 0] }, stamp("bootpic", 8, 17, { pivot: [8.5, 17], rot: 30 }))
sprite("bootm30", { w: 15, h: 22, pivot: [0, 0] }, stamp("bootpic", 8, 17, { pivot: [8.5, 17], rot: -30 }))
split("leg", { base: "base", line: "k" }, {
  body: { rect: [0, 0, 15, 3] },
  thigh: { attach: "body", joint: [7.5, 7], rod: { width: 3, shape: "turned", keys: "s" } },
  shin: { attach: "thigh", joint: [7.5, 12], rod: { width: 3, shape: "turned", keys: "b", past: [0, 1] }, bend: [0, 160] },
  ankle: { attach: "shin", joint: [7.5, 17] },
  boot: { picture: "bootpic", attach: "ankle", joint: [8.5, 17]${boot} },
})
sprite("p", { w: 15, h: 22 }, pose("leg", 7, 11, { boot: [0, 0, ${deg}] }))
`;
  const posed = (boot: string, deg: number) => built(leg(boot, deg), (r) => rows(r, r.build("p").frames[0]));
  const [CUFF, DRAWN] = [", cuff: [[6, 17], [11, 17]]", ', angles: [[30, "boot30"], [-30, "bootm30"], 0]'];
  for (const deg of [-30, 30]) {
    assert.deepEqual(await posed(DRAWN, deg), await posed("", deg), `${deg} degrees`);
    // the cuff took the drawing, turned already, and turned it again to find the boot's px: the shin was cut by a boot that isn't there
    assert.deepEqual(await posed(DRAWN + CUFF, deg), await posed(CUFF, deg), `${deg} degrees, with a cuff`);
    assert.notDeepEqual(await posed(CUFF, deg), await posed("", deg));
  }
});

test("a clear cell held by line px that are no layer's stays open", async () => {
  // the patch, moved away, leaves its place closed by the line key where the body's fill is beside it: those px are no layer's, and
  // the clear cell they hold on three sides was closed as the last layer's
  const art = `format(1)
pal({ k: "#000000", G: "#88cc66", b: "#3355cc", w: "#ffffff" })
sprite("two", \`
  ..........
  .kkkkkkk..
  .kGGGGGk..
  .kGGwwGk..
  .kGGw.....
  .kGGwwGk..
  .kkkkkkk..
  ...b......
  ...b......\`)
split("two", { base: "two", line: "k" }, {
  leg: { rect: [3, 7, 1, 2], attach: "body", joint: [3.5, 7], tip: [3.5, 9], rod: { width: 1, sliver: 0 } },
  body: { rect: [0, 0, 10, 7] },
  patch: { keys: "w", gap: "line", attach: "body" },
})
sprite("p", { w: 10, h: 9 }, pose("two", 5, 4, { patch: [0, -20] }))
`;
  await built(art, (r) => assert.deepEqual(rows(r, r.build("p").frames[0]).slice(3, 6), [".kGGkkGk..", ".kGGk.....", ".kGGkkGk.."]));
});

test("a track pinned to a figure that follows a layer goes where the figure is drawn", async () => {
  const art = HEAD + STEP + MAN + `sprite("dot", { w: 1, h: 1, pivot: [0, 0] }, px(0, 0, "g"))
anim("s", { w: 9, h: 9, pivot: [4, 8], loop: false, tracks: ["step", { asset: "man", follow: "left" }, { asset: "dot", pin: "head" }] })
`;
  await built(art, (r) => {
    const [f0, f1] = r.build("s").frames.map((f) => rows(r, f));
    assert.equal(f0[2], "....g....");
    // the leg he follows is 2 px down, and his head with it, at (5, 4): the dot is on it, not where his head would be without the leg
    assert.equal(f1[2], ".........");
    assert.equal(f1[4], "....rg...");
  });
});

test("a stamp with no frame of an fx whose frames were joined takes the frame it drew then, not the joined one of that number", async () => {
  // x draws k at 0, 0, 1, 1: two frames once joined. Stamped on each of four frames it is at 0, 0, 1, 1 there too
  const art = HEAD + `fx("x", { w: 4, h: 1, pivot: [0, 0], ms: [40, 40, 40, 40] }, (c) => c.px(c.frame < 2 ? 0 : 1, 0, "k"))
fx("y", { w: 4, h: 1, pivot: [0, 0], ms: [40, 40, 40, 40] }, (c) => { c.stamp("x", 0, 0); c.px(3, 0, c.frame % 2 ? "g" : "r") })
anim("z", { w: 4, h: 1, pivot: [0, 0], frames: 6 }, (c) => { c.stamp("x", 0, 0) })
fx("named", { w: 4, h: 1, pivot: [0, 0], ms: [40, 40] }, (c) => { c.stamp("x", 0, 0, { frame: 1 }); c.px(3, 0, c.frame % 2 ? "g" : "r") })
`;
  await built(art, (r) => {
    assert.deepEqual(r.build("x").frames.map((f) => rows(r, f)[0]), ["k...", ".k.."]);
    assert.deepEqual(r.build("y").frames.map((f) => rows(r, f)[0]), ["k..r", "k..g", ".k.r", ".k.g"]);
    // past its four frames it starts over
    assert.deepEqual(r.build("z").frames.map((f) => rows(r, f)[0]), ["k...", "k...", ".k..", ".k..", "k...", "k..."]);
    // a frame that is named is one of the frames it has, as before
    assert.deepEqual(r.build("named").frames.map((f) => rows(r, f)[0]), [".k.r", ".k.g"]);
  });
});

test("a fade over a large drawing doesn't run out of stack", () => {
  const r = new Raster(512, 512, new Uint16Array(512 * 512).fill(1));
  draw.fade(r, 0.5, [0, 0, 512, 512], "left");
  const gone = r.data.reduce((n, v) => n + (v === 0 ? 1 : 0), 0);
  assert.ok(gone > 512 * 512 * 0.4 && gone < 512 * 512 * 0.6, `${gone} px gone`);
  // the left edge went first
  assert.equal(r.get(0, 0), 0);
  assert.equal(r.get(511, 0), 1);
});

test("a px drawn in front and then behind() in the same key shows the write in front", async () => {
  const art = HEAD + `fx("a", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40] },
  px(0, 0, "k"), px(2, 2, "r"),
  behind(px(0, 0, "k"), px(1, 1, "g"), px(2, 2, "r")),
  px(2, 2, "_"),
  (c) => c.px(3, c.frame, "g"))
`;
  const { project } = await load({ "art.dgpx.js": art });
  try {
    const front = tracePixel(project, "a", 0, 0, 0);
    assert.deepEqual([front.writes.length, front.shown], [2, 0]);
    // what only behind() draws shows its write there, and where the front was erased after, the one behind shows through
    const behind = tracePixel(project, "a", 0, 1, 1);
    assert.deepEqual([behind.writes.length, behind.shown], [1, 0]);
    const through = tracePixel(project, "a", 0, 2, 2);
    assert.deepEqual([through.value, through.writes.length, through.shown], [3, 3, 1]);
  } finally {
    project.dispose();
  }
});

// What was decided on the places left for a decision, by its letters

test("a rod's start { keys, keep } on a rod not turned is refused at load, with the way out", async () => {
  const fig = (rod: string) => `${HEAD}sprite("fig", \`
  .kk.
  .kk.
  kbbk
  kbbk
  .kk.
  .kk.\`)
split("sp", { base: "fig", line: "k" }, { a: { seeds: [[1, 1]], joint: [2, 2], tip: [2, 4], rod: { width: 2, ${rod} } } })
`;
  for (const [rod, hint] of [
    [`start: { keys: "kb" }`, `give the rod shape: "turned", or start: "line" (flat at its joint)`],
    [`start: { keys: "kb" }, shape: "round"`, `give the rod shape: "turned", or start: "line" (flat at its joint)`],
    // rows draws no start at all
    [`start: { keys: "kb" }, shape: "rows"`, `give the rod shape: "turned", or leave start out`],
  ]) {
    const { error } = await loadError({ "art.dgpx.js": fig(rod) });
    assert.deepEqual([error.code, error.hint], ["option", hint], rod);
  }
  (await load({ "art.dgpx.js": fig(`start: { keys: "kb" }, shape: "turned"`) })).project.dispose();
  (await load({ "art.dgpx.js": fig(`start: "line", shape: "round"`) })).project.dispose();
});

test("yields on a turned layer moves its rect to where the rect's centre lands, upright", async () => {
  // a lid over a post (the post stacked first): the lid gives way over the post in the rect's columns
  const art = (yields: string, lid: string) => `format(1)
pal({ r: "#cc3333", b: "#3355cc" })
sprite("fig", \`
  .rrrrrr.
  ........
  ...bb...
  ...bb...
  ...bb...\`)
split("fig", { base: "fig" }, { post: { rect: [0, 2, 8, 3] }, lid: { rect: [0, 0, 8, 2], joint: [4, 0.5]${yields} } })
sprite("p", { w: 8, h: 5 }, pose("fig", 4, 2, { lid: ${lid} }))
`;
  const Y = `, yields: { rect: [3, 0, 2, 1], to: ["post"] }`;
  const lidRow = (yields: string, lid: string) => built(art(yields, lid), (r) => rows(r, r.build("p").frames[0])[2]);
  // moved only, as before: the rect moves with it
  assert.equal(await lidRow("", "[0, 2]"), ".rrrrrr.");
  assert.equal(await lidRow(Y, "[0, 2]"), ".rrbbrr.");
  // turned half round about its joint, the rect's middle, and moved: the lid lies where it did, and so does the rect (its (0, 0)
  // landed 8 px right and 3 down, off the canvas)
  assert.equal(await lidRow("", "[0, 2, 180]"), ".rrrrrr.");
  assert.equal(await lidRow(Y, "[0, 2, 180]"), ".rrbbrr.");
});

test("an import into an art file whose palette has no colours is refused before anything is written", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-bugs-"));
  // 4x4 cells of 4 px, red and blue halves
  const rgba = Array.from({ length: 16 * 16 }, (_, i) => (i % 16 < 8 ? [200, 30, 30, 255] : [30, 30, 200, 255])).flat();
  writeFileSync(path.join(root, "in.png"), encodeRgbaPng(16, 16, Uint8Array.from(rgba)));
  for (const body of ["format(1)\n", "format(1)\npal({})\n"]) {
    writeFileSync(path.join(root, "art.dgpx.js"), body);
    await assert.rejects(
      importPart(new Workspace(root), { image: "in.png", path: "art.dgpx.js", out: "part.png", pixel: 4 }),
      (e: unknown) => e instanceof DgpxError && e.code === "palette" && e.message === "'art.dgpx.js' has no colors in its palette to fit the image to" && e.hint === `give it a palette first, as pal({ k: "#1a1424" }) or use("palette.hex")`,
      JSON.stringify(body),
    );
    assert.equal(existsSync(path.join(root, "part.png")), false);
    assert.equal(existsSync(path.join(root, "part.history.json")), false);
  }
});

test("the import tool and the server answer an art file whose palette has no colours with the palette error, and write nothing", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-bugs-"));
  const rgba = Array.from({ length: 16 * 16 }, (_, i) => (i % 16 < 8 ? [200, 30, 30, 255] : [30, 30, 200, 255])).flat();
  writeFileSync(path.join(root, "in.png"), encodeRgbaPng(16, 16, Uint8Array.from(rgba)));
  const said = JSON.stringify({ error: { code: "palette", message: "'art.dgpx.js' has no colors in its palette to fit the image to", hint: `give it a palette first, as pal({ k: "#1a1424" }) or use("palette.hex")` } });
  const input = { image: "in.png", path: "art.dgpx.js", out: "part.png", pixel: 4 };
  for (const body of ["format(1)\n", "format(1)\npal({})\n"]) {
    writeFileSync(path.join(root, "art.dgpx.js"), body);
    const ws = new Workspace(root);
    try {
      await assert.rejects(importTool(ws, input), (e: unknown) => e instanceof DgpxError && JSON.stringify({ error: e.toJSON() }) === said, JSON.stringify(body));
    } finally {
      ws.free();
    }
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "doggo-pixel-test", version: "0.0.0" });
    await Promise.all([createServer(root, {}).connect(serverSide), client.connect(clientSide)]);
    try {
      const r = await client.callTool({ name: "dgpx_import", arguments: input });
      assert.deepEqual([r.isError, r.content], [true, [{ type: "text", text: said }]], JSON.stringify(body));
    } finally {
      await client.close();
    }
    assert.equal(existsSync(path.join(root, "part.png")), false);
    assert.equal(existsSync(path.join(root, "part.history.json")), false);
  }
});

// C (4): a palette key past the basic plane drawn by each split option that takes one key, set up as in the option's own test with
// the key last in the palette: once of two UTF-16 units, once "Z"
const FACE = "\u{1F600}";
/** Frame 0 of p in an art whose palette's last key is `key` (#ffcc33): its px, that key's index, its rows. */
const drawnWith = (pal: string, body: (key: string) => string, key: string) =>
  built(`format(1)\npal({ ${pal}, "${key}": "#ffcc33" })\n${body(key)}`, (r) => {
    const f = r.build("p").frames[0];
    return { data: Array.from(f.data), at: r.index.get(key)!, rows: rows(r, f) };
  });
const PAL7 = `k: "#1a1424", b: "#705347", s: "#f9af7e", e: "#efb79a", G: "#f4c66f", W: "#fff3d9", r: "#c2261f", q: "#941815"`;
// A picture with a one-px speck (row 3) in the key
const SPECKS = (specks: string) => (key: string) => `sprite("pic", \`
  .........
  .kkkkkk..
  .kGGGGk.k
  .kG${key}GGk..
  .kGGGGG..
  .kGGGGk..
  .kGGGGGk.
  .kGGGGk..
  .kkkkkk..\`)
split("t", { base: "pic", line: "k" }, { all: { rect: [0, 0, 9, 9]${specks.replace("KEY", key)} } })
sprite("p", { w: 9, h: 9 }, pose("t", 4, 4))
`;
// Two posts side by side, the back one's line beside the front one's
const SEAM = (key: string) => `sprite("two", \`
  ...........
  .kskkbbbk..
  .kskkbbbk..
  .kskkbbbk..
  ...........\`)
split("t", { base: "two", line: "k" }, {
  back: { rect: [4, 0, 7, 5], seam: [{ with: ["front"], beside: "line", key: "${key}" }] },
  front: { rect: [0, 0, 4, 5] },
})
sprite("p", { w: 11, h: 5 }, pose("t", 5, 2))
`;
// A body on one leg of round rods, shade and light on its limb's edges
const LIT = (thigh: string, shin: string) => (key: string) => `sprite("fig", \`
  ....kkkkk....
  ....kGGGk....
  ....kGGGk....
  ....kkkkk....
  ......b......
  ......b......
  ......b......
  ......b......
  ......s......
  ......s......
  ......s......
  ......s......
  .....kkkk....
  .....kWWk....
  .............\`)
split("fig", { base: "fig", line: "k" }, {
  thigh: { rect: [0, 4, 13, 4], attach: "body", joint: [6.5, 4], rod: ${thigh.replace("KEY", key)} },
  shin: { rect: [0, 8, 13, 4], attach: "thigh", joint: [6.5, 8], rod: ${shin.replace("KEY", key)} },
  boot: { rect: [0, 12, 13, 2], attach: "shin", joint: [6.5, 12] },
  body: { rect: [0, 0, 13, 4] },
})
sprite("p", { w: 13, h: 15 }, pose("fig", 6, 7))
`;
// A turned thigh with a stripe; a thigh drawn by rows with a stripe
const TURNED = (key: string) => `sprite("body", \`
  .....kkkkk.....
  .....kGGGk.....
  .....kkkkk.....\`)
sprite("base", { w: 15, h: 22 }, stamp("body", 7, 1))
split("leg", { base: "base", line: "k" }, {
  body: { rect: [0, 0, 15, 3] },
  thigh: { attach: "body", joint: [7.5, 7], rod: { width: 4, shape: "turned", keys: "s", stripe: { key: "${key}", side: "right" }, past: [3, -1], start: { keys: "kqr" } } },
  shin: { attach: "thigh", joint: [7.5, 12], rod: { width: 3, shape: "turned", keys: "b", past: [0, 1] }, bend: [0, 160] },
  ankle: { attach: "shin", joint: [7.5, 17] },
})
sprite("p", { w: 15, h: 22 }, pose("leg", 7, 11))
`;
const ROWS = (key: string) => `sprite("body", \`
  .....kkkkk.....
  .....kGGGk.....
  .....kkkkk.....\`)
sprite("base", { w: 15, h: 20 }, stamp("body", 7, 1))
split("leg", { base: "base", line: "k" }, {
  body: { rect: [0, 0, 15, 3] },
  thigh: { attach: "body", joint: [7.5, 3], rod: { width: 3, shape: "rows", keys: "s", past: [2, 0], even: true, stripe: { key: "${key}", side: "right", from: 0, rows: 3 }, cut: 4 } },
  shin: { attach: "thigh", joint: [7.5, 10], rod: { width: 3, shape: "rows", keys: "s" }, bend: [0, 160] },
  ankle: { attach: "shin", joint: [7.5, 16] },
})
sprite("p", { w: 15, h: 20 }, pose("leg", 7, 10))
`;

test("a palette key past the basic plane draws in a split's specks, seam, and a rod's shade, light and stripe, as a key of one unit does", async () => {
  /** [option, body, rows that show what it drew (by row number, with K for the key), whether the key is left in the frame] */
  const cases: [string, (key: string) => string, Record<number, string>, boolean][] = [
    ["specks key", SPECKS(`, specks: { key: "KEY", size: 2, keys: "G" }`), { 3: ".kGGGGk.." }, false],
    ["seam key", SEAM, { 2: ".kskKbbbk.." }, true],
    ["rod shade", LIT(`{ width: 4, shape: "round", shade: "KEY", light: "G" }`, `{ width: 4, shape: "round", keys: "b", shade: "KEY", light: "G" }`), { 6: "...kKbbbGk...", 10: "...kKbbbGk..." }, true],
    ["rod light", LIT(`{ width: 4, shape: "round", shade: "s", light: "KEY" }`, `{ width: 4, shape: "round", keys: "b", shade: "s", light: "KEY" }`), { 6: "...ksbbbKk...", 10: "...ksbbbKk..." }, true],
    ["turned stripe", TURNED, {}, true],
    ["rows stripe", ROWS, {}, true],
  ];
  for (const [option, body, shown, left] of cases) {
    const [face, plain] = [await drawnWith(PAL7, body, FACE), await drawnWith(PAL7, body, "Z")];
    // the same px, the key at the same index in both
    assert.equal(face.at, plain.at, option);
    assert.deepEqual(face.data, plain.data, option);
    assert.equal(face.data.includes(face.at), left, option);
    for (const [y, row] of Object.entries(shown)) assert.equal(face.rows[+y], row.replace("K", FACE), `${option}, row ${y}`);
  }
  // without specks, the speck is there in the key; the stripes on the ends of their rows as in their own tests
  assert.equal((await drawnWith(PAL7, SPECKS(""), FACE)).rows[3], `.kG${FACE}GGk..`);
  const turned = (await drawnWith(PAL7, TURNED, FACE)).rows;
  for (const y of [7, 8, 9]) assert.ok(turned[y].replace(/[.k]/g, "").endsWith(FACE), turned[y]);
  const byRows = (await drawnWith(PAL7, ROWS, FACE)).rows;
  assert.deepEqual([4, 5, 6].map((y) => byRows[y].replace(/[k.]/g, "")), [`ss${FACE}`, `ss${FACE}`, "sss"]);
});

// F: the frames of an fx whose frames that came out the same were joined (k at 0, 0, 1, 1: two frames), read on each of four frames
const JOINED = `fx("m", { w: 4, h: 2, pivot: [0, 0], ms: [40, 40, 40, 40] }, (c) => c.px(c.frame < 2 ? 0 : 1, 1, "k"))\n`;

test("restrict() to the px of an fx whose frames were joined takes the frame it drew then", async () => {
  const art = HEAD + JOINED + `anim("y", { w: 4, h: 2, pivot: [0, 0], frames: 4 }, rect(0, 0, 4, 2, "r"), restrict("m", "k"))\n`;
  await built(art, (r) => {
    assert.equal(r.build("m").frames.length, 2);
    assert.deepEqual(r.build("y").frames.map((f) => rows(r, f)[1]), ["krrr", "krrr", "rkrr", "rkrr"]);
  });
});

// a split whose lower layer has the fx beneath it, moved off the canvas so that what is beneath shows
const BENEATH = `sprite("fig", \`
  bbbb
  rrrr\`)
split("fig", { base: "fig" }, { body: { rect: [0, 0, 4, 1] }, a: { rect: [0, 1, 4, 1], attach: "body", beneath: "m" } })
anim("y", { w: 4, h: 2, pivot: [0, 0], frames: 4 }, pose("fig", 2, 1, { a: [0, 5] }))
`;

test("a layer's beneath that is an fx whose frames were joined shows the frame it drew then", async () => {
  await built(HEAD + JOINED + BENEATH, (r) => assert.deepEqual(r.build("y").frames.map((f) => rows(r, f)[1]), ["k...", "k...", ".k..", ".k.."]));
});

test("a px drawn from beneath goes on into the frame of it that was drawn there", async () => {
  const { project } = await load({ "art.dgpx.js": HEAD + JOINED + BENEATH });
  try {
    const story = tracePixel(project, "y", 2, 1, 1);
    assert.deepEqual([story.next?.asset, story.next?.frame, story.next?.value], ["m", 1, 1]);
  } finally {
    project.dispose();
  }
});

test("a px an fx whose frames were joined takes from its base goes on into the base's frame it was drawn on", async () => {
  // v draws nothing: its frames are b's, k, k, g, g, joined into two; its frame 1 was drawn on b's frame 2
  const art = HEAD + `anim("b", { w: 2, h: 1, pivot: [0, 0], frames: 4 }, (c) => c.px(0, 0, c.frame < 2 ? "k" : "g"))
fx("v", { base: "b" })
`;
  const { project } = await load({ "art.dgpx.js": art });
  try {
    const story = tracePixel(project, "v", 1, 0, 0);
    assert.deepEqual([story.value, story.start?.from, story.next?.asset, story.next?.frame, story.next?.value], [2, "base", "b", 2, 2]);
  } finally {
    project.dispose();
  }
});
