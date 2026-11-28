// What the loader's validate() says when a file trips each of its checks after every file has run. Each row is an art file, the
// error's code and its message.
import { test } from "node:test";
import assert from "node:assert/strict";
import { load, loadError } from "./helpers.ts";

const BASE = `format(1)
pal({ k: "#1a1424", b: "#5a8ad8", B: "#3a5aa8" })
sprite("fig", { w: 4, h: 6 }, \`
  .kk.
  .kk.
  kbbk
  kbbk
  .kk.
  .kk.\`)
`;
/** A split of fig with these layers (and options). */
const S = (layers: string, opts = "") => `${BASE}split("sp", { base: "fig"${opts} }, { ${layers} })\n`;
const A = `seeds: [[1, 1]]`;

const ROWS: [string, string, string][] = [
  // palettes
  [`${BASE}palettes({ night: { k: "#000000" } })\n`, "palette", `palette 'night' has no b B`],
  [`${BASE}palettes({ night: { k: "#000000", b: "#111111", B: "#222222", z: "#333333" } })\n`, "palette", `palette 'night' has keys the palette doesn't: z`],
  // ramps
  [`${BASE}ramps("kBz")\n`, "ramp", `ramps("kBz"): 'z' is not a palette key`],
  [`${BASE}ramps("kbk")\n`, "ramp", `ramps("kbk"): 'k' is in it twice`],
  [`${BASE}ramps("kBb", "bBk")\n`, "ramp", `'B' is in ramps "kBb" and "bBk"; only a ramp's end (an outline) can be shared`],
  // assets: grids, stamp and place, pose, base
  [`${BASE}sprite("g", "kz")\n`, "grid", `'z' at row 1, column 2 of a grid is not a palette key`],
  [`${BASE}sprite("s", { w: 4, h: 4 }, stamp("nope", 0, 0))\n`, "asset", `stamp() of 'nope', which is not defined`],
  [`${BASE}scene("sc", { w: 4, h: 4 }, place("nope", 0, 0))\n`, "asset", `place() of 'nope', which is not defined`],
  [`${BASE}sprite("x", { w: 9, h: 9 }, pose("fug", 4, 4))\n`, "asset", `pose() of 'fug', which is not a split()`],
  [`${BASE}sprite("v", { base: "nope" })\n`, "asset", `base 'nope' is not defined`],
  // expects
  [`${BASE}expect("fig", "cross")\n`, "asset", `expect("fig", "cross"): it is a sprite, not an anim`],
  [`${BASE}expect("nope", "cross")\n`, "asset", `expect("nope", "cross"): no such asset`],
  // style
  [`${BASE}style({ edge: 3 })\n`, "option", `style() edge is 3; it is the keys allowed to touch the clear outside ("k", "kcC"), "selout" or "none"`],
  [`${BASE}style({ edge: "" })\n`, "option", `style() edge is ""; it is the keys allowed to touch the clear outside ("k", "kcC"), "selout" or "none"`],
  [`${BASE}style({ edge: "kx" })\n`, "option", `style() edge: 'x' is not a palette key`],
  // splits
  [S(`a: [[1, 1]]`, `, close: 1`), "option", `split 'sp': close is 1; it is true (a clear cell held on 3 sides by one limb after the rods' lines is closed, the default) or false`],
  [`${BASE}split("sp", { base: "nope" }, { a: [[1, 1]] })\n`, "asset", `split 'sp': base 'nope' is not defined`],
  [S(`a: { ${A}, attach: "zz" }`), "asset", `split 'sp': layer 'a' attaches to "zz", which is not another of its layers`],
  // layers
  [S(`a: { ${A}, attach: "b" }, b: { seeds: [[1, 4]], attach: "a" }`), "cycle", `split 'sp': a -> b -> a: layers attach in a loop`],
  [S(`a: { ${A}, beneath: "nope" }`), "asset", `split 'sp': beneath of layer 'a' is "nope", which is not an asset`],
  [S(`a: { ${A}, joint: [1] }`), "option", `split 'sp': joint of layer 'a' is [1]; it is [x, y] in the picture, at pixel edges (the point it turns about)`],
  [S(`a: { ${A}, gap: "x" }`), "option", `split 'sp': gap of layer 'a' is "x"; it is "line" (the gap it leaves closed by the line key), or left out (the under-paint shows)`],
  [S(`a: { ${A}, bend: [10, 5] }`), "option", `split 'sp': bend of layer 'a' is [10,5]; it is [least, most] degrees, -180 to 180, clockwise from straight on the bone it hangs from (a right-facing knee that bends forward only: [0, 150]), or "oneway" (only to the side it bends at rest)`],
  [S(`a: { ${A}, bend: [0, 90] }`), "option", `split 'sp': layer 'a' has bend, the angle at its joint from the bone it hangs from, but has no joint`],
  [S(`a: { ${A}, joint: [2, 2], bend: [0, 90] }`), "option", `split 'sp': layer 'a' has bend, the angle at its joint from the bone it hangs from, but hangs from nothing`],
  [S(`t: { seeds: [[1, 0]] }, a: { ${A}, joint: [2, 2], attach: "t", bend: [0, 90] }`), "option", `split 'sp': layer 'a' has bend, the angle at its joint from the bone it hangs from, but 't' has no joint`],
  [
    S(`t: { seeds: [[1, 0]], joint: [2, 0] }, a: { ${A}, joint: [2, 2], attach: "t", bend: [0, 90] }, c: { seeds: [[1, 4]], joint: [2, 4], attach: "a" }, d: { seeds: [[2, 4]], joint: [1, 4], attach: "a" }`),
    "option",
    `split 'sp': layer 'a' has bend, but 'c' and 'd' hang from it at joints, so its bone has no one end`,
  ],
  [S(`t: { seeds: [[1, 0]], joint: [2, 0] }, a: { ${A}, joint: [2, 2], attach: "t", bend: "oneway" }`), "option", `split 'sp': layer 'a' has bend "oneway", the side it bends at rest, but it is straight at rest (0.0 degrees)`],
  [S(`a: { ${A}, planted: true }`), "option", `split 'sp': planted of layer 'a' is true with no bend; it is true or px, beside bend: the bend is checked only where the layer stands on the ground, within that many px of its lowest row at rest (true: 1)`],
  [S(`a: { ${A}, tip: [1] }`), "option", `split 'sp': tip of layer 'a' is [1]; it is [x, y] in the picture: where its bone ends (a toe, a fingertip, a tail's end)`],
  [S(`a: { ${A}, tip: [1, 1] }`), "option", `split 'sp': layer 'a' has a tip, but no joint for its bone to start at`],
  [S(`a: { ${A}, joint: [2, 2], tip: [2, 4] }, c: { seeds: [[1, 4]], joint: [2, 4], attach: "a" }`), "option", `split 'sp': layer 'a' has a tip, but 'c' hangs from it at a joint, which ends its bone`],
  [S(`a: { ${A}, turnAt: "x" }`), "option", `split 'sp': turnAt of layer 'a' is "x"; it is [x, y] in the picture: the point its drawing turns about in place when turned (a px's middle, x.5, keeps that px where it is)`],
  [S(`a: { ${A}, turnAt: [1, 1] }`), "option", `split 'sp': layer 'a' has turnAt, but no joint: it turns only with what it hangs from`],
  [S(`a: { ${A}, joint: [2, 2], turnAt: [1, 1], rod: { width: 2 } }`), "option", `split 'sp': layer 'a' has turnAt, but it is a rod, drawn along its bone, not turned`],
  // layers: clean-ups
  [S(`a: { ${A}, strays: 1 }`), "option", `split 'sp': strays of layer 'a' is 1; it is true: at the end, its px in a line key with one opaque neighbour or none (4-way) go`],
  [S(`a: { ${A}, rim: "x" }`), "option", `split 'sp': rim of layer 'a' is "x"; it is true: at the end, its fill px beside the clear take the line key`],
  [S(`a: { ${A}, specks: 1 }`), "option", `split 'sp': specks of layer 'a' is 1; it is { key, size, keys }: at the end, its px of key in pieces (8-way) of size px or fewer (1 or more) each take the commonest of keys round it, else keys' first`],
  [S(`a: { ${A}, cuff: 1 }`), "option", `split 'sp': cuff of layer 'a' is 1; it is [[x0, y0], [x1, y1]] on a layer drawn from its picture: two points at pixel edges in it, the edge the limb of rods it hangs from ends on when it is turned (a boot's cuff top)`],
  [S(`a: { ${A}, knobs: 1 }`), "option", `split 'sp': knobs of layer 'a' is 1; it is true: after the lines, spurs and one-px bumps on the lines drawn for it go (a bump's px becomes the line), right-angle corners of those lines go, and bumps on its own line go`],
  [
    S(`a: { ${A}, pieces: { size: 0 } }`),
    "option",
    `split 'sp': pieces of layer 'a' is {"size":0}; it is { size, keep?, between?, lowLeft? }: of what shows of it, px on a row between a px of between[0]'s layers to their left and of between[1]'s to their right are left out (a far limb seen between the near ones; lowLeft: { below, layers } beside between: on rows under the lowest px of below, layers count on the left too), and each piece cut apart by what lies over it but the largest, of size px or fewer (1 or more), unless touching a layer in keep (the arm it hangs on); keep and each of between are lists of its split's layers`,
  ],
  [S(`a: { ${A}, yields: {} }`), "option", `split 'sp': yields of layer 'a' is {}; it is { rect: [x, y, w, h], to: [layers] }: within rect, in each column where one of to's layers lies under its bottom row, it gives way (its px there left out)`],
  [S(`a: { ${A}, seam: [] }`), "option", `split 'sp': seam of layer 'a' is []; it is [{ with: [layers], beside?: "fill" or "line", key?, line? }]: its line px (line's keys, else the split's) beside one of with's layers' fill (or line) on one side and its own fill on the other take key, or that fill's key`],
  [S(`a: { ${A}, thin: [] }`), "option", `split 'sp': thin of layer 'a' is []; it is [{ with: [layers], line? }]: its line px between one of with's layers' line and the clear are left out`],
  [S(`a: { ${A}, strip: [] }`), "option", `split 'sp': strip of layer 'a' is []; it is [{ with: [layers], line? }]: its line px beside one of with's layers' line, with none of its own beyond, takes its fill from the row above or below and the px beyond becomes its line`],
  [
    S(`a: { ${A}, stretch: {} }`),
    "option",
    `split 'sp': stretch of layer 'a' is {}; it is { cells, elbow, edge }: cells per row its x range { "25": [26, 28], ... } (the part that stretches, a sleeve above the elbow, and the elbow row's, which reads its line there), elbow the first row moved whole, edge "left" or "right", the side whose line shows`,
  ],
  [S(`a: { ${A}, stretch: { cells: { "2": [1, 2] }, elbow: 2, edge: "left" }, rod: { width: 2 } }`), "option", `split 'sp': layer 'a' has stretch, but it is a rod`],
  [S(`a: { ${A}, exact: 1 }`), "option", `split 'sp': exact of layer 'a' is 1; it is true or false: true samples its drawing, when turned, at its exact place (the fraction of its move kept), as a rod is drawn`],
  [S(`a: { ${A}, seal: "z" }`), "option", `split 'sp': seal of layer 'a' is "z"; it is the palette keys of its outline, like "kc": a clear px beside one of its px of another key takes the first`],
  [S(`a: { ${A}, seal: "k", rod: { width: 2 } }`), "option", `split 'sp': layer 'a' has seal, but it is a rod, outlined by the line pass`],
  // layers: picture, rods, angles
  [S(`a: { ${A}, picture: "nope" }`), "asset", `split 'sp': picture of layer 'a' is "nope", which is not an asset`],
  [
    S(`a: { ${A}, rod: { width: 0 } }`),
    "option",
    `split 'sp': rod of layer 'a' is {"width":0}; it is { width, keys?, open?, sliver?, past?, start?, shape?, shade?, light?, lit?, bits?, even?, stripe?, cut?, hem? }: width 1 to 32 px square to its bone, keys the palette keys across it from its left as it hangs (else the layer's own, read across it), open px round its joint left unlined on what it hangs from, sliver: showing that many px or fewer it is left out (3; 0 never), past: [px before its joint, px past its end] (minus: short), start: "line" (flat at its joint, the px just before it in the line key) or { keys, keep? } (its run past its joint in rows of those keys, the first keep kept after the turn), shape: "turned" (drawn upright and turned by RotSprite at its joint), "round" (every px within width / 2, its limb's notches filled) or "rows" (width px across each row, columns past 45 degrees), shade and light (a key each for its limb's edges away from and toward the light), lit: [dx, dy] (where the light comes from, [1, -1]), bits: px (its limb's pieces, after the lines, of that many fill px or fewer touching nothing hung from it, left out), even: true (its limb's one-row notches filled and bumps pulled in), stripe: { key, side, from?, rows } (key at that side's end of its rows from its joint row plus from to the next joint or rows below its joint) cut: row (its limb's px above that row, moved as the limb moves, left out) and hem: row (its run past its joint above that row left out)`,
  ],
  [S(`a: { ${A}, rod: { width: 2 } }`), "option", `split 'sp': layer 'a' is a rod, drawn along its bone from its joint to that of the layer hanging from it (or its tip), but it has no joint`],
  [
    S(`a: { ${A}, joint: [2, 2], rod: { width: 2 } }, c: { seeds: [[1, 4]], joint: [2, 4], attach: "a" }, d: { seeds: [[2, 4]], joint: [1, 4], attach: "a" }`),
    "option",
    `split 'sp': layer 'a' is a rod, drawn along its bone from its joint to that of the layer hanging from it (or its tip), but 'c' and 'd' hang from it at joints`,
  ],
  [S(`a: { ${A}, joint: [2, 2], rod: { width: 2 } }`), "option", `split 'sp': layer 'a' is a rod, drawn along its bone from its joint to that of the layer hanging from it (or its tip), but no layer hangs from it at a joint and it has no tip`],
  [S(`a: { ${A}, joint: [2, 2], tip: [2, 4], rod: { width: 2 } }`), "option", `split 'sp': layer 'a' is a rod, drawn fill only and outlined after the stack, but the split has no line key`],
  // start { keys, keep } is drawn by shape "turned" only, and refused on any other
  [S(`a: { ${A}, joint: [2, 2], tip: [2, 4], rod: { width: 2, start: { keys: "k" } } }`, `, line: "k"`), "option", `split 'sp': layer 'a' has rod start {"keys":"k"}, rows of keys past its joint, but only shape "turned" draws them, and its rod is drawn square to its bone (no shape)`],
  [S(`a: { ${A}, joint: [2, 2], tip: [2, 4], rod: { width: 2, start: { keys: "kb", keep: 1 }, shape: "round" } }`, `, line: "k"`), "option", `split 'sp': layer 'a' has rod start {"keys":"kb","keep":1}, rows of keys past its joint, but only shape "turned" draws them, and its rod is "round"`],
  [S(`a: { ${A}, joint: [2, 2], tip: [2, 4], rod: { width: 2, start: { keys: "k" }, shape: "rows" } }`, `, line: "k"`), "option", `split 'sp': layer 'a' has rod start {"keys":"k"}, rows of keys past its joint, but only shape "turned" draws them, and its rod is "rows"`],
  [
    S(`a: { ${A}, angles: [] }`),
    "option",
    `split 'sp': angles of layer 'a' is []; it is a list of the angles its drawing was checked at, each degrees (turned by RotSprite) or [degrees, asset, [x, y]?] (a drawing of the layer turned that far, the split's size, about its joint or about [x, y]): its angle in all in a pose goes to the nearest`,
  ],
  [S(`a: { ${A}, joint: [2, 2], angles: [[10, "nope"]] }`), "asset", `split 'sp': angles of layer 'a': "nope" is not an asset`],
  [S(`a: { ${A}, angles: [10] }`), "option", `split 'sp': layer 'a' has angles but no joint to turn about`],
  // sheets
  [`${BASE}sheet("sh", ["nope"])\n`, "sheet", `sheet 'sh': 'nope' matches no asset`],
];

test("validate(): each check after the files ran fails with its code and message, as before it was moved", async () => {
  const wrong: string[] = [];
  for (const [i, [art, code, message]] of ROWS.entries()) {
    const { error } = await loadError({ "art.dgpx.js": art });
    if (error.code !== code || error.message !== message) wrong.push(`row ${i}: expected ${code} | ${message}\n  got ${error.code} | ${error.message}`);
  }
  assert.deepEqual(wrong, []);
  assert.equal(ROWS.length, 63);
});

// The palette keys inside a split layer's options: each option with a value in place of V, and the values it takes and refuses. A refused
// option says so in its own words, which start the same way for every fault of it.
const C = `c: { seeds: [[1, 4]] }`;
const ROD = (rod: string) => S(`a: { ${A}, joint: [2, 2], tip: [2, 4], rod: { width: 2, ${rod} } }`, `, line: "k"`);
const SEVERAL = { takes: [`"k"`, `"kb"`, `"bBk"`], refuses: [`"kz"`, `"z"`, `""`, `3`, `["k"]`] };
const ONE = { takes: [`"k"`, `"B"`], refuses: [`"z"`, `"kb"`, `""`, `3`] };
/** Each row: the option, an art file with `given` ("key: V, " or nothing) in it, what it takes, and whether it may be left out. */
const KEYED: [option: string, name: string, art: (given: string) => string, kind: typeof ONE, leftOut: boolean][] = [
  ["specks", "key", (g) => S(`a: { ${A}, specks: { ${g}size: 1, keys: "b" } }`), ONE, false],
  ["specks", "keys", (g) => S(`a: { ${A}, specks: { ${g}key: "k", size: 1 } }`), SEVERAL, false],
  ["seam", "key", (g) => S(`a: { ${A}, seam: [{ ${g}with: ["c"] }] }, ${C}`), ONE, true],
  ["seam", "line", (g) => S(`a: { ${A}, seam: [{ ${g}with: ["c"] }] }, ${C}`), SEVERAL, true],
  ["thin", "line", (g) => S(`a: { ${A}, thin: [{ ${g}with: ["c"] }] }, ${C}`), SEVERAL, true],
  ["strip", "line", (g) => S(`a: { ${A}, strip: [{ ${g}with: ["c"] }] }, ${C}`), SEVERAL, true],
  ["rod", "keys", (g) => ROD(g), SEVERAL, true],
  ["rod", "shade", (g) => ROD(g), ONE, true],
  ["rod", "light", (g) => ROD(g), ONE, true],
  ["rod", "key", (g) => ROD(`stripe: { ${g}side: "left" }`), ONE, false],
  ["rod", "keys", (g) => ROD(`start: { ${g}keep: 1 }, shape: "turned"`), SEVERAL, false],
];

test("validate(): the palette keys in a split layer's options: what each takes and refuses", async () => {
  const wrong: string[] = [];
  const loads = async (art: string) => {
    try {
      (await load({ "art.dgpx.js": art })).project.dispose();
      return "loads";
    } catch (e) {
      return (e as Error).message;
    }
  };
  for (const [i, [option, name, art, kind, leftOut]] of KEYED.entries()) {
    const refused = `split 'sp': ${option} of layer 'a' is `;
    for (const v of kind.takes) {
      const got = await loads(art(`${name}: ${v}, `));
      if (got !== "loads") wrong.push(`row ${i} (${option}) with ${name}: ${v}: expected it to load\n  got ${got}`);
    }
    for (const v of kind.refuses) {
      const got = await loads(art(`${name}: ${v}, `));
      if (!got.startsWith(refused)) wrong.push(`row ${i} (${option}) with ${name}: ${v}: expected ${refused}...\n  got ${got}`);
    }
    // left out, a key that needn't be there is fine; one that must be is refused
    const got = await loads(art(""));
    if (leftOut ? got !== "loads" : !got.startsWith(refused)) wrong.push(`row ${i} (${option}) with no ${name}: expected ${leftOut ? "it to load" : `${refused}...`}\n  got ${got}`);
  }
  // seal, the option itself: a string of keys
  for (const v of SEVERAL.takes) if ((await loads(S(`a: { ${A}, seal: ${v} }`))) !== "loads") wrong.push(`seal: ${v}: expected it to load`);
  for (const v of SEVERAL.refuses) if (!(await loads(S(`a: { ${A}, seal: ${v} }`))).startsWith(`split 'sp': seal of layer 'a' is `)) wrong.push(`seal: ${v}: expected it refused`);
  assert.deepEqual(wrong, []);
});

// A palette key past the basic plane (two UTF-16 units, one code point) is one key in these options too, as
// in the palette; two of them, or it and another, are two keys where one is taken
test("validate(): a palette key past the basic plane is taken by each option of a split layer that takes keys", async () => {
  const FACE = "\u{1F600}";
  const art = (given: string) => given.replace(BASE.slice(0, BASE.indexOf("sprite")), `format(1)\npal({ k: "#1a1424", b: "#5a8ad8", B: "#3a5aa8", "${FACE}": "#ffcc33" })\n`);
  const loads = async (file: string) => {
    try {
      (await load({ "art.dgpx.js": file })).project.dispose();
      return "loads";
    } catch (e) {
      return (e as Error).message;
    }
  };
  const wrong: string[] = [];
  for (const [i, [option, name, file, kind]] of KEYED.entries()) {
    const got = await loads(art(file(`${name}: "${FACE}", `)));
    if (got !== "loads") wrong.push(`row ${i} (${option}) with ${name}: "${FACE}": expected it to load\n  got ${got}`);
    if (kind !== ONE) continue;
    for (const two of [`${FACE}${FACE}`, `k${FACE}`]) {
      const refused = await loads(art(file(`${name}: "${two}", `)));
      if (!refused.startsWith(`split 'sp': ${option} of layer 'a' is `)) wrong.push(`row ${i} (${option}) with ${name}: "${two}": expected it refused\n  got ${refused}`);
    }
  }
  assert.deepEqual(wrong, []);
});
