// Options for rebuilding clips: a turned rod's run past its joint drawn in rows of keys and cut at a
// hem, its stripe on each upright row's end, a reach via a given middle joint, a pose setting a rod's past, start and hem, and
// clean-ups after the lines (knobs, strays, rim, specks, a boot's cuff the limb ends on).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)
pal({ k: "#1a1424", b: "#705347", s: "#f9af7e", e: "#efb79a", G: "#f4c66f", W: "#fff3d9", r: "#c2261f", q: "#941815", C: "#353433" })
`;
async function withRenderer<T>(body: string, use: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}
const rows = (body: string, asset = "p") => withRenderer(body, (r) => ascii(r.build(asset).frames[0], r.keys).split("\n"));
const fails = (body: string, re: RegExp) =>
  assert.rejects(
    load({ "art.dgpx.js": PAL + body }).then(({ project }) => {
      try {
        new Renderer(project).build("p");
      } finally {
        project.dispose();
      }
    }),
    (e: unknown) => e instanceof DgpxError && re.test(e.message),
  );
// a body on a leg of turned rods (thigh, shin) and a pixel-less ankle; the thigh's joint 4 rows under the body
const FIG = (thigh: string, extra = "", pre = "") => `sprite("body", \`
  .....kkkkk.....
  .....kGGGk.....
  .....kkkkk.....\`)
sprite("base", { w: 15, h: 22 }, stamp("body", 7, 1))
${pre}
split("leg", { base: "base", line: "k" }, {
  body: { rect: [0, 0, 15, 3] },
  thigh: { attach: "body", joint: [7.5, 7], rod: ${thigh} },
  shin: { attach: "thigh", joint: [7.5, 12], rod: { width: 3, shape: "turned", keys: "b", past: [0, 1] }, bend: [0, 160] },
  ankle: { attach: "shin", joint: [7.5, 17] },${extra}
})
`;
const posed = (fig: string, o = "") => `${fig}sprite("p", { w: 15, h: 22 }, pose("leg", 7, 11${o ? `, ${o}` : ""}))\n`;
const THIGH = '{ width: 4, shape: "turned", keys: "s", stripe: { key: "e", side: "right" }, past: [3, -1], start: { keys: "kqr" } }';
const has = (rs: string[], k: string) => rs.some((r) => r.includes(k));

test("rod start { keys, keep } and hem: the run past its joint in rows of keys, turned with it, its first keep rows kept, cut at a hem", async () => {
  // the run up into the shorts: the hem line next to the joint, a row of q, the reds beyond
  const all = await rows(posed(FIG(THIGH)));
  assert.ok(has(all.slice(0, 7), "r") && has(all.slice(0, 7), "q"), all.join("\n"));
  assert.equal(all[6].slice(4, 10), "kkkkkk");
  // keep: 1 keeps the hem line only; hem: 7 leaves out the run above row 7
  assert.equal(has(await rows(posed(FIG(THIGH.replace('keys: "kqr" }', 'keys: "kqr", keep: 1 }')))), "r"), false);
  const cut = await rows(posed(FIG(THIGH.replace('start: { keys: "kqr" } }', 'start: { keys: "kqr" }, hem: 7 }'))));
  assert.equal(has(cut, "r") || has(cut, "q"), false, cut.join("\n"));
  await fails(posed(FIG(THIGH.replace('start: { keys: "kqr" }', 'start: { keys: "kZ" }'))), /rod of layer 'thigh'/);
  await fails(posed(FIG(THIGH.replace('start: { keys: "kqr" }', 'start: { keys: "kqr" }, hem: "x"'))), /rod of layer 'thigh'.*hem\?/);
});

test("turned stripe: the key on the end of each upright row but the start's; hidden in a pose, turned all the same in the rod's key", async () => {
  const lit = await rows(posed(FIG(THIGH)));
  // the thigh's rows from its joint: its fill then the stripe then the line
  for (const y of [7, 8, 9]) assert.match(lit[y], /se?k/, lit.join("\n"));
  for (const y of [7, 8, 9]) assert.equal(lit[y].replace(/[.k]/g, "").endsWith("e"), true, lit[y]);
  const off = await rows(posed(FIG(THIGH), "{ thigh: { stripe: false } }"));
  assert.equal(has(off, "e"), false);
  // its outline as with it
  assert.deepEqual(off.map((r) => r.replace(/[^.]/g, "#")), lit.map((r) => r.replace(/[^.]/g, "#")));
  await fails(posed(FIG('{ width: 4, shape: "turned", keys: "s" }'), "{ thigh: { stripe: false } }"), /stripe false/);
});

test("pose past, start and hem: a rod's run past its ends, its start and its hem set for one pose", async () => {
  // no start, no run up: a round end at the joint, the stripe on its rows too
  const up = await rows(posed(FIG(THIGH), "{ thigh: { past: [0, -1], start: false, hem: false } }"));
  assert.equal(has(up, "r") || has(up, "q"), false);
  assert.match(up[5], /sek/, up.join("\n"));
  await fails(posed(FIG(THIGH), '{ thigh: { start: "round" } }'), /has start "round"/);
  await fails(posed(FIG(THIGH), "{ thigh: { hem: true } }"), /has hem true/);
  await fails(posed(FIG(THIGH), "{ body: { past: [0, 0] } }"), /'body' takes past, start or hem, but it is not a rod/);
});

test("reach via: the middle joint on its rest place moved by via, the rods aimed through it, bending either way", async () => {
  const joints = (o: string) =>
    withRenderer(posed(FIG('{ width: 3, shape: "turned", keys: "s" }'), o), (r) => {
      r.build("p");
      const note = r.poses.find((n) => n.asset === "p")!;
      return Object.fromEntries(note.joints.map((j) => [j.layer, j.at.map((v) => +v.toFixed(3))]));
    });
  // the knee 1 px forward, the ankle 3 back and 2 up: both where given
  const fwd = await joints("{ ankle: { reach: [-3, -2], via: [1, 0] } }");
  assert.deepEqual([fwd.shin, fwd.ankle], [[8.5, 12], [4.5, 15]]);
  // a knee bent back (behind the line from hip to ankle, past bend [0, 160]); a plain reach keeps the leg nearly straight
  const back = await joints("{ ankle: { reach: [-2, -0.2], via: [-1.5, 0] } }");
  assert.deepEqual(back.shin, [6, 12]);
  const plain = await joints("{ ankle: { reach: [-2, -0.2] } }");
  assert.ok(plain.shin[0] > 6.4, String(plain.shin));
  await fails(posed(FIG('{ width: 3, shape: "turned", keys: "s" }'), "{ ankle: { via: [1, 0] } }"), /ankle/);
  await fails(posed(FIG('{ width: 3, shape: "turned", keys: "s" }'), "{ ankle: { reach: [0, 0], straight: true, via: [1, 0] } }"), /has via \[1,0\]/);
});

// a picture with a bump on its own line (row 6), a lone line px (row 2), a fill px beside the clear (row 4), a one-px white speck
const PIC = (opts: string) => `sprite("pic", \`
  .........
  .kkkkkk..
  .kGGGGk.k
  .kGWGGk..
  .kGGGGG..
  .kGGGGk..
  .kGGGGGk.
  .kGGGGk..
  .kkkkkk..\`)
split("t", { base: "pic", line: "k" }, { all: { rect: [0, 0, 9, 9]${opts} } })
sprite("p", { w: 9, h: 9 }, pose("t", 4, 4))
`;

test("knobs, strays, rim and specks: the layer's knobs trimmed after the lines, then its strays, rim and specks", async () => {
  const plain = await rows(PIC(""));
  assert.deepEqual([plain[2], plain[3], plain[4], plain[6]], [".kGGGGk.k", ".kGWGGk..", ".kGGGGG..", ".kGGGGGk."]);
  // a bump on its own line: the line px goes, the fill px it stuck out from becomes the line
  assert.equal((await rows(PIC(", knobs: true")))[6], ".kGGGGk..");
  // strays: line px with one opaque neighbour or none go (the lone one, the bump)
  const st = await rows(PIC(", strays: true"));
  assert.deepEqual([st[2], st[6]], [".kGGGGk..", ".kGGGGG.."]);
  // rim: fill beside the clear takes the line
  assert.equal((await rows(PIC(", rim: true")))[4], ".kGGGGk..");
  // specks: a white piece of 2 px or fewer takes the commonest of G round it
  assert.equal((await rows(PIC(', specks: { key: "W", size: 2, keys: "G" }')))[3], ".kGGGGk..");
  await fails(PIC(', specks: { key: "W", size: 0, keys: "G" }'), /specks of layer 'all'/);
  await fails(PIC(', knobs: "yes"'), /knobs of layer 'all'/);
  await fails(PIC(", strays: 1"), /strays of layer 'all'/);
  await fails(PIC(', specks: { key: "W", size: 2, keys: "Z" }'), /specks of layer 'all'/);
});

test("cuff: a turned boot's limb ends on its cuff's top edge, the px past it gone, the gap before it filled from the row", async () => {
  const BOOT = `sprite("bootpic", { w: 15, h: 22 }, rect(6, 17, 5, 1, "k"), rect(6, 18, 1, 3, "k"), rect(7, 18, 4, 2, "C"), rect(11, 18, 1, 3, "k"), rect(6, 21, 6, 1, "k"), rect(7, 20, 4, 1, "C"))`;
  const leg = (cuff: string, deg: number) =>
    rows(posed(FIG('{ width: 3, shape: "turned", keys: "s" }', `\n  boot: { picture: "bootpic", attach: "ankle", joint: [8.5, 17], turnAt: [8.5, 17.5]${cuff} },`, BOOT), `{ boot: [0, 0, ${deg}] }`));
  const C = ", cuff: [[6, 17], [11, 17]]";
  // toe down (-30): the shin's px past the cuff's edge go
  const [down, downCut] = [await leg("", -30), await leg(C, -30)];
  assert.equal(down[18].includes("b"), true, down.join("\n"));
  assert.equal(downCut[18].includes("b"), false, downCut.join("\n"));
  // heel down (30): the gap between the shin and the raised cuff side takes the shin
  const count = (r: string) => r.split("").filter((c) => c === "b").length;
  const [up, upCut] = [await leg("", 30), await leg(C, 30)];
  assert.ok(count(upCut[16]) > count(up[16]), upCut.join("\n"));
  // as drawn (not turned), nothing changes
  assert.deepEqual(await leg(C, 0), await leg("", 0));
  await fails(posed(FIG('{ width: 3, shape: "turned", keys: "s" }', `\n  boot: { picture: "bootpic", attach: "ankle", joint: [8.5, 17], cuff: [[6, 17]] },`, BOOT)), /cuff of layer 'boot'/);
});

test("pieces lowLeft: under the lowest row of a layer, more layers bound the left of what is left out between", async () => {
  // a far bar behind (b) seen between a near post (s, row 3) or a hand (G, row 5) and a far post (e); a band (k) on top
  const art = (lowLeft: string) => `sprite("pic", \`
  kkkkkkkkkkk
  kkkkkkkkkkk
  ...........
  sbbbbbbbbbe
  ...........
  Gbbbbbbbbbe
  ...........\`)
split("t", { base: "pic", line: "k" }, {
  back: { rect: [1, 3, 9, 3], pieces: { size: 1, between: [["near"], ["far"]]${lowLeft} } },
  near: { rect: [0, 3, 1, 1] },
  far: { rect: [10, 3, 1, 3] },
  hand: { rect: [0, 5, 1, 1] },
  band: { rect: [0, 0, 11, 2] },
})
sprite("p", { w: 11, h: 7 }, pose("t", 5, 3))
`;
  const plain = await rows(art(""));
  // row 3 goes (between the posts); row 5 stays, inked where its fill is left beside the clear
  assert.deepEqual([plain[3], plain[5]], ["s.........e", "Gkkkkkkkkke"], plain.join("\n"));
  const low = await rows(art(', lowLeft: { below: "band", layers: ["hand"] }'));
  assert.equal(low[5], "G.........e", low.join("\n"));
  await fails(art(', lowLeft: { below: "nope", layers: ["hand"] }'), /pieces of layer 'back'/);
  await fails(art("").replace('between: [["near"], ["far"]]', 'lowLeft: { below: "band", layers: ["hand"] }'), /pieces of layer 'back'/);
});
