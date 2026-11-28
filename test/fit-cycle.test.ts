// fitCycle() (the whole-cycle fit): picks each frame's choice at least cost over the whole run,
// weighing steps between neighbours, round the loop if asked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)
pal({ k: "#1a1424" })
const ANG = [-120, -90, -60, -30, 0, 30, 60, 90, 120]
const REF = [0, 120, 0, 120]
const near = (a, b) => (Math.abs(a - b) <= 60 ? 0 : Infinity)
`;
// each frame a row, the chosen angle's place in ANG marked
const DRAW = `sprite("s", { w: 9, h: 4 }, ...pick.map((a, f) => px(ANG.indexOf(a), f, "k")))\n`;

async function rows(body: string): Promise<string[]> {
  const { project } = await load({ "art.dgpx.js": PAL + body + DRAW });
  try {
    const r = new Renderer(project);
    return ascii(r.build("s").frames[0], r.keys).split("\n");
  } finally {
    project.dispose();
  }
}

test("fitCycle: each frame alone would swing 120 degrees a frame; the run takes the cheapest within 60 a frame, round the loop", async () => {
  // squared distance from each frame's reference: 30, 90, 30, 90 (3600 in all) beats 0, 60, 0, 60 (7200)
  const pick = `const pick = fitCycle(REF.map(() => ANG), { cost: (a, f) => (a - REF[f]) ** 2, apart: near, loop: true })\n`;
  assert.deepEqual(await rows(pick), [".....k...", ".......k.", ".....k...", ".......k."]);
  // a step cost instead of a limit: holding still is cheapest, so it stays near the middle
  const smooth = `const pick = fitCycle(REF.map(() => ANG), { cost: (a, f) => Math.abs(a - REF[f]), apart: (a, b) => 3 * Math.abs(a - b) })\n`;
  assert.deepEqual(await rows(smooth), ["....k....", "....k....", "....k....", "....k...."]);
});

test("fitCycle: what it tells when no run goes through or it is called wrong", async () => {
  const fails = async (body: string, message: RegExp) => assert.rejects(load({ "art.dgpx.js": PAL + body }), (e: unknown) => e instanceof DgpxError && message.test(e.message));
  await fails(`fitCycle([[0], [120]], { apart: near })\n`, /fitCycle\(\): no run goes through all 2 frames: apart\(a, b\) is Infinity for every way on somewhere/);
  // keep 1: only each frame's cheapest, 0 and 120, which are too far apart
  await fails(`fitCycle(REF.map(() => ANG), { cost: (a, f) => Math.abs(a - REF[f]), apart: near, keep: 1 })\n`, /no run goes through all 4 frames/);
  await fails(`fitCycle([], {})\n`, /takes a list of frames, each a list of choices/);
  await fails(`fitCycle([[0]], { cost: () => "a" })\n`, /fitCycle\(\): cost\(choice, 0\) gave "a"; it gives a number/);
  await fails(`fitCycle([[0]], { steps: 2 })\n`, /cost\(choice, frame\) and apart\(a, b\) are functions giving numbers, loop true or false, keep a whole number from 1; got steps/);
});
