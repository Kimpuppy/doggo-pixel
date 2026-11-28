// A whole art file loads into plain data: palette, ramps, assets, items and sheets, each with its location.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFINES } from "../src/app/list.ts";
import type { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import { DSL_NAMES, type Project } from "../src/sandbox/loader.ts";
import { load, loadError } from "./helpers.ts";

const PALETTE = ["1a1424 k outline", "5a8ad8 b cloth light", "3a5aa8 B cloth", "f2c8a0 s skin", "c88a68 S skin shade", ""].join("\n");

const ART = `format(1)
use("palette.hex")
pal({ r: "#e8705a" })
ramps("kBb", "kSs")
include("parts.dgpx.js")
sprite("slime", { mx: true, outline: "k", pivot: "bottom" }, \`
  ..bb
  .bBB\`)
anim("slime_walk", { base: "slime", frames: 2, fps: 6 },
  frame(),
  frame({ ms: 200 }, grid(0, 0, "r")),
  (c) => {})
sprite("slime_red", { base: "slime", swap: { b: "r" } })
sheet("slimes", ["slime*"], { pad: 1 })
`;

const PARTS = `format(1)
sprite("_eye", "kk")
`;

test("a file with a palette file, an include, sprites, an anim and a sheet loads", async () => {
  const { project, reads } = await load({ "art.dgpx.js": ART, "palette.hex": PALETTE, "parts.dgpx.js": PARTS });
  try {
    assert.deepEqual([...project.palette.keys()], ["k", "b", "B", "s", "S", "r"]);
    assert.equal(project.palette.get("b")!.color, 0x5a8ad8ff);
    assert.equal(project.where(project.palette.get("b")!.loc), "palette.hex:2:1");
    assert.equal(project.palette.get("r")!.color, 0xe8705aff);
    assert.deepEqual(project.ramps.map((r) => r.keys), ["kBb", "kSs"]);

    assert.deepEqual([...project.assets.keys()], ["_eye", "slime", "slime_walk", "slime_red"]);
    const slime = project.assets.get("slime")!;
    assert.match(project.where(slime.loc), /^art\.dgpx\.js:6:\d+$/);
    assert.deepEqual(slime.opts, { mx: true, outline: "k", pivot: "bottom" });
    assert.equal(slime.items[0].kind, "grid");
    assert.match(project.where(project.assets.get("_eye")!.loc), /^parts\.dgpx\.js:2:\d+$/);

    const walk = project.assets.get("slime_walk")!;
    assert.deepEqual(walk.items.map((i) => i.kind), ["frame", "frame", "fn"]);
    const second = walk.items[1];
    assert.ok(second.kind === "frame");
    assert.deepEqual(second.opts, { ms: 200 });
    assert.equal(second.items[0].kind, "op");
    assert.match(project.where(second.items[0].loc), /^art\.dgpx\.js:11:\d+$/);

    assert.deepEqual(project.sheets.get("slimes")!.members, ["slime*"]);
    assert.deepEqual(project.files.map((f) => f.slice(project.root.length + 1)), ["art.dgpx.js", "palette.hex", "parts.dgpx.js"]);
    assert.ok(reads.every((r) => r.startsWith(project.root + "/")));
  } finally {
    project.dispose();
  }
});

test("rng(seed) gives the same numbers on every load", async () => {
  const src = `format(1)\npal({ k: "#000" })\nconst r = rng(7)\nsprite("a", { seed: Math.floor(r() * 1e6) }, "k")\n`;
  const seeds: unknown[] = [];
  for (let n = 0; n < 2; n++) {
    const { project } = await load({ "art.dgpx.js": src });
    seeds.push(project.assets.get("a")!.opts.seed);
    project.dispose();
  }
  assert.equal(seeds[0], seeds[1]);
  assert.equal(typeof seeds[0], "number");
});

test("an outline key can end two ramps", async () => {
  const src = `format(1)\npal({ k: "#000", b: "#00f", B: "#008", s: "#fca", S: "#c86" })\nramps("kBb", "kSs")\n`;
  const { project } = await load({ "art.dgpx.js": src });
  assert.equal(project.ramps.length, 2);
  project.dispose();
});

test("a palette file with CRLF line ends: a key with nothing after it comes out clean, and blank lines and comments are skipped", async () => {
  const { project } = await load({
    "art.dgpx.js": 'format(1)\nuse("plain.hex")\nsprite("a", { w: 1, h: 1 }, px(0, 0, "x"))\n',
    "plain.hex": "; two colours\r\n\r\n1a1424 k\r\nffffff x\r\n",
  });
  try {
    assert.deepEqual([...project.palette.keys()], ["k", "x"]);
    assert.equal(project.where(project.palette.get("x")!.loc), "plain.hex:4:1");
  } finally {
    project.dispose();
  }
});

test("a name taken by the art file's own functions or by an include says where and what", async () => {
  await assert.rejects(load({ "art.dgpx.js": `format(1)\npal({ k: "#000" })\nconst shade = 1\n` }), (e: DgpxError) => {
    assert.equal(e.code, "syntax");
    assert.match(e.message, /'shade' can't be declared here: it is one of the art file's own functions/);
    assert.equal(e.loc, "art.dgpx.js:3:7");
    assert.match(e.hint ?? "", /another name/);
    return true;
  });
  // a function on one of them fails before the file runs too, in another error: told the same way, with its place
  await assert.rejects(load({ "art.dgpx.js": `format(1)\npal({ k: "#000" })\nfunction sheet(a) {\n  return a\n}\n` }), (e: DgpxError) => {
    assert.equal(e.code, "syntax");
    assert.match(e.message, /'sheet' can't be declared here: it is one of the art file's own functions/);
    assert.equal(e.loc, "art.dgpx.js:3:10");
    assert.match(e.hint ?? "", /another name/);
    return true;
  });
  await assert.rejects(load({ "art.dgpx.js": `format(1)\ninclude("kit.dgpx.js")\nconst [a, mine] = [1, 2]\n`, "kit.dgpx.js": `format(1)\nconst mine = 1\n` }), (e: DgpxError) => {
    assert.match(e.message, /'mine' can't be declared here: kit\.dgpx\.js:2:7 declares it too/);
    assert.equal(e.loc, "art.dgpx.js:3:11");
    return true;
  });
});

test("a grid's empty line between rows is a row of nothing; empty lines before the first row and after the last are left out", async () => {
  const { project } = await load({ "art.dgpx.js": `format(1)\npal({ g: "#8c6" })\nsprite("s", "\\n  g.\\n\\n  .g\\n\\n")\nanim("a", { w: 2, h: 3, frames: 1 }, (c) => c.grid(0, 0, ["g.", "", ".g"].join("\\n")))\n` });
  try {
    const r = new Renderer(project);
    for (const name of ["s", "a"]) {
      const b = r.build(name);
      assert.deepEqual([b.w, b.h], [2, 3], name);
      const lit = [0, 1, 2].map((y) => [0, 1].map((x) => (b.frames[0].get(x, y) ? 1 : 0)).join(""));
      assert.deepEqual(lit, ["10", "00", "01"], name);
    }
  } finally {
    project.dispose();
  }
});

test("reload: the same files in a new sandbox, from the text read the first time, with nothing a build left behind", async () => {
  const { project, reads } = await load({ "art.dgpx.js": `format(1)\ninclude("kit.dgpx.js")\nconst seen = []\nanim("a", { w: 4, h: 1, frames: 1 }, (c) => c.px(seen.push(1) - 1, 0, "g"))\n`, "kit.dgpx.js": `format(1)\npal({ g: "#8c6" })\n` });
  try {
    const at = (p: Project) => {
      const f = new Renderer(p).build("a").frames[0];
      return [0, 1, 2, 3].findIndex((x) => f.get(x, 0) !== 0);
    };
    assert.equal(at(project), 0);
    // a new renderer on the same sandbox: what the file kept is still there
    assert.equal(at(project), 1);
    const before = reads.length;
    const fresh = project.reload();
    try {
      assert.equal(at(fresh), 0);
      assert.equal(reads.length, before);
    } finally {
      fresh.dispose();
    }
  } finally {
    project.dispose();
  }
});

test("the art file's own names: the loader's list of them is what the sandbox defines, and what dgpx_list reads as definitions is among them", async () => {
  // read inside the sandbox: what the prelude puts on the global object is not writable, as nothing else there is (__dgpx is the host's)
  const probe = `format(1)
throw new Error(JSON.stringify(Object.getOwnPropertyNames(globalThis).filter((n) => {
  const d = Object.getOwnPropertyDescriptor(globalThis, n)
  return n !== "__dgpx" && d.writable === false && ["function", "object"].includes(typeof d.value)
})))
`;
  const { error } = await loadError({ "art.dgpx.js": probe });
  assert.equal(error.code, "runtime");
  const defined: string[] = JSON.parse(error.message.replace(/^Error: /, ""));
  // the same names, each once; their order is the loader's own, as the first of two as near a mistyped name is the one hinted
  assert.deepEqual([...DSL_NAMES].sort(), [...defined].sort());
  assert.equal(new Set(DSL_NAMES).size, DSL_NAMES.length);
  // the calls dgpx_list reads as definitions, from its pattern: some of them, not all (it leaves out expect and style)
  const listed = /^\^\(([^)]+)\)/.exec(DEFINES.source)![1].split("|");
  assert.deepEqual(listed, ["format", "pal", "use", "palettes", "ramps", "include", "sprite", "anim", "fx", "scene", "sheet", "split"]);
  assert.deepEqual(listed.filter((n) => !DSL_NAMES.includes(n)), []);
});
