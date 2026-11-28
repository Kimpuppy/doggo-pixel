// Builds are timed by this thread's CPU time and judged at the machine's usual pace, worked out from a fixed job when a build may
// be slow; a machine twice as slow lets through what takes twice as long, and says so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt, machinePace } from "../src/check/check.ts";
import { cpuNow, Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const ART = `format(1)
pal({ k: "#000000", g: "#88cc66" })
anim("p", { w: 4, h: 4, frames: 2, fps: 25, loop: false }, (c) => c.px(c.frame, 0, "g"))
anim("s", { tracks: ["p"] })
`;

test("slow-build: at the machine's usual pace, as a fixed job runs now; told with the CPU time when the pace is off", async () => {
  const { project } = await load({ "art.dgpx.js": ART });
  try {
    const r = new Renderer(project);
    r.build("s");
    const slow = (pace: number) => checkArt(r, ["s"], 100, 0, pace).look.filter((l) => l.rule === "slow-build").map((l) => l.message);
    r.buildMs.set("p", 150);
    r.buildMs.set("s", 10);
    // on a machine twice as slow now, 150 ms of CPU is 75 at its usual pace
    assert.deepEqual(slow(2), []);
    r.buildMs.set("p", 250);
    const told = slow(2);
    assert.equal(told.length, 1);
    assert.match(told[0], /^builds in 125 ms by itself at the machine's usual pace \(250 ms of CPU now, while a fixed job takes 2\.00 times its usual time\), the least of 1 build \(2 frames, about 63 ms a frame\), over 100 ms: /);
    // at its usual pace, no note
    assert.match(slow(1)[0], /^builds in 250 ms by itself, the least of 1 build/);
  } finally {
    project.dispose();
  }
});

test("machinePace: a fixed job's CPU time over its usual time, worked out once and kept a while", async () => {
  // QuickJS is there once an art file was loaded
  const { project } = await load({ "art.dgpx.js": ART });
  project.dispose();
  const pace = machinePace();
  assert.ok(Number.isFinite(pace) && pace > 0.1 && pace < 20, `${pace}`);
  const start = cpuNow();
  assert.equal(machinePace(), pace);
  // kept: no second job, so hardly any CPU
  assert.ok(cpuNow() - start < 50);
});
