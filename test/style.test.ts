// style({ edge }) gives every asset without its own edge the project's; knob lists px out past the line (spur, bump; never a step),
// leaving out the drawing's own; trim() trims only the knobs named; LOOK entries a cleanup op fixes carry fix and come first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { checkTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#1a1424", d: "#2a5c38", g: "#4c8a44", G: "#8ccf63" })
ramps("kdgG")
`;

// a bump on top (3,0), a spur on the right (7,2), a step of fill at the left (0,1), which also opens the line
const KNOBS = `\`
  ...k.....
  gkkgkk...
  .kgggk.k.
  .kgggkkk.
  .kkkkk...\``;
const PLAIN = KNOBS.replace("...k.....", ".........").replace("gkkgkk...", ".kkkkk...");

async function build(art: string) {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  return { project, r: new Renderer(project) };
}

const look = (r: Renderer, name: string, rule: string) => checkArt(r, [name]).look.filter((l) => l.rule === rule);

test("style edge: every asset without an edge of its own reads it; its own edge, none included, wins", async () => {
  const { project, r } = await build(`style({ edge: "k" })
sprite("plain", ${KNOBS})
sprite("own", { edge: "kg" }, ${KNOBS})
sprite("fx", { edge: "none" }, ${KNOBS})
sprite("_part", ${KNOBS})
split("cut", { base: "plain" }, { top: [[3, 0]], rest: [[4, 3]] })
sprite("closed", { after: [close()] }, \`
  .kkk.
  .kgk.
  ..g..
  .....\`)
`);
  try {
    const open = look(r, "plain", "open-outline");
    assert.deepEqual(open.map((l) => [l.at, l.fix]), [[[[0, 1]], "close()"]]);
    assert.match(open[0].message, /where the outline is 'k': a gap in the line/);
    // g may touch the outside where the asset says so; none and parts have no line to read
    assert.deepEqual(look(r, "own", "open-outline"), []);
    assert.deepEqual(checkArt(r, ["fx"]).look.filter((l) => l.rule === "open-outline" || l.rule === "knob"), []);
    assert.deepEqual(look(r, "_part", "knob"), []);
    // a split() layer is cut from one picture: its cut sides are open by design, as a part's
    assert.deepEqual(checkArt(r, ["cut_top", "cut_rest"]).look.filter((l) => l.rule === "open-outline" || l.rule === "knob"), []);
    // close() draws the style's outline key round the g on the edge
    assert.deepEqual(ascii(r.build("closed").frames[0], r.keys).split("\n"), [".kkk.", ".kgk.", ".kgk.", "..k.."]);
    assert.deepEqual(look(r, "closed", "open-outline"), []);
  } finally {
    project.dispose();
  }
});

test("style: once, an object of edge, keys of the palette", async () => {
  const fails = async (art: string, message: RegExp) =>
    assert.rejects(build(art), (e: unknown) => e instanceof DgpxError && message.test(e.message));
  await fails(`style({ edge: "k" })\nstyle({ edge: "k" })`, /style\(\) is called twice; the first is at \S*art\.dgpx\.js:4:\d+/);
  await fails(`style({ outline: "k" })`, /style\(\) has no option 'outline'/);
  await fails(`style("k")`, /style\(\) takes \{ edge \}; got "k"/);
  await fails(`style({ edge: "kx" })`, /style\(\) edge: 'x' is not a palette key/);
  await fails(`style({ edge: 3 })`, /style\(\) edge is 3; it is the keys allowed to touch the clear outside/);
});

test("knob: spurs and bumps, not steps; one frame lists all, an anim leaves out what most frames have", async () => {
  const { project, r } = await build(`style({ edge: "k" })
sprite("one", ${KNOBS})
anim("run", { frames: 3 }, frame(${PLAIN}), frame(${KNOBS}), frame(${PLAIN}))
`);
  try {
    const one = look(r, "one", "knob");
    assert.deepEqual(one.map((l) => [l.at, l.fix]), [[[[3, 0], [7, 2]], "trim([x, y], ...) in its frame"]]);
    assert.match(one[0].message, /^2 knobs out past the line \(spur: line on line, bump: off a straight line\): bump 3,0, spur 7,2; unless meant/);
    // the spur is in every frame: the drawing's own; the bump only in frame 1
    const run = look(r, "run", "knob");
    assert.deepEqual(run.map((l) => [l.at, l.frames]), [[[[3, 0]], [1]]]);
    assert.match(run[0].message, /no other frame has: f1 bump 3,0;/);
  } finally {
    project.dispose();
  }
});

test("knob: without an edge, the one key on most of the edge is the line", async () => {
  const { project, r } = await build(`sprite("auto", ${KNOBS})`);
  try {
    assert.deepEqual(look(r, "auto", "knob").map((l) => l.at), [[[3, 0], [7, 2]]]);
    assert.equal(look(r, "auto", "open-outline")[0].fix, 'edge: "k", then close()');
  } finally {
    project.dispose();
  }
});

test("trim: a spur goes, a bump goes and flattens the line; a step or no knob is refused", async () => {
  const { project, r } = await build(`style({ edge: "k" })
sprite("t", { after: [trim([3, 0], [7, 2])] }, ${KNOBS})
sprite("step", { after: [trim([0, 1])] }, ${KNOBS})
sprite("none", { after: [trim([4, 2])] }, ${KNOBS})
sprite("empty", { after: [trim()] }, ${KNOBS})
sprite("fx", { edge: "none", after: [trim([3, 0])] }, ${KNOBS})
`);
  try {
    assert.deepEqual(ascii(r.build("t").frames[0], r.keys).split("\n"), [".........", "gkkkkk...", ".kgggk...", ".kgggkkk.", ".kkkkk..."]);
    assert.deepEqual(r.fixes.map((f) => [f.op, f.changed]), [["trim([3,0], [7,2])", 3]]);
    // what the trimmed spur leaves sticking out is a knob of its own, for the next look
    assert.match(look(r, "t", "knob")[0].message, /: spur 7,3;/);
    const fails = (name: string, message: RegExp) => assert.throws(() => r.build(name), (e: unknown) => e instanceof DgpxError && message.test(e.message));
    fails("step", /0,1 is a step of a slanted line, not a knob: trimming it cuts into the shape/);
    fails("none", /4,2 is no knob now: a knob is an opaque pixel with one opaque neighbour/);
    fails("empty", /trim\(\) takes the knobs to trim: \[x, y\], \.\.\./);
    fails("fx", /'fx' has edge: "none": trim\(\) draws the outline its edge asks for/);
  } finally {
    project.dispose();
  }
});

test("knob and trim with selout: the line is a step darker than the fill beside it", async () => {
  const { project, r } = await build(`style({ edge: "selout" })
sprite("sel", \`
  ...d.....
  .ddGdd...
  .dGGGd...
  .ddddd...\`)
sprite("t", { base: "sel", after: [trim([3, 0])] })
`);
  try {
    assert.match(look(r, "sel", "knob")[0].message, /: bump 3,0;/);
    // the G under the bump becomes a step darker (g), as close() outlines a G
    assert.deepEqual(ascii(r.build("t").frames[0], r.keys).split("\n").slice(0, 2), [".........", ".ddgdd..."]);
  } finally {
    project.dispose();
  }
});

test("dgpx_check: fix candidates first, then entries for reference", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-style-"));
  mkdirSync(path.join(root, "art"));
  writeFileSync(path.join(root, "art/a.dgpx.js"), `${HEAD}style({ edge: "k" })\nsprite("one", ${KNOBS})\n`);
  const out = await checkTool(new Workspace(root), { path: "art/a.dgpx.js" });
  // l-corner is found before open-outline and knob, and has no fix
  assert.deepEqual(
    out.look.map((l) => [l.rule, l.fix !== undefined]),
    [
      ["open-outline", true],
      ["knob", true],
      ["l-corner", false],
    ],
  );
});
