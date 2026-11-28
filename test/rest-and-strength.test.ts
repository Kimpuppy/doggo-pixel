// An anim's rest (how long a GIF holds a one-shot's last frame, 500 ms by default) on anims, fx and anims of tracks; the ink kit's
// brushOn with a NaN width at a point; track-rate (a track changing every other frame beside one changing every frame); a veil's
// strength as a function of time, on a ladder of shares, with half its px late (stagger).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { gifPlay } from "../src/output/export.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", r: "#cc3333" })
`;

async function built<T>(art: string, name: string, read: (b: ReturnType<Renderer["build"]>) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project).build(name));
  } finally {
    project.dispose();
  }
}

async function fails(art: string, name: string, message: RegExp) {
  await assert.rejects(built(art, name, () => 0), (e: unknown) => e instanceof DgpxError && message.test(e.message));
}

const KICK = (opts: string) => `anim("kick", { w: 3, h: 1, loop: false${opts} }, frame({ ms: 100 }, px(0, 0, "k")), frame({ ms: 60 }, px(1, 0, "k")))\n`;
const PUFF = (opts: string) => `fx("puff", { w: 3, h: 1, pivot: [0, 0], ms: [50, 50]${opts} }, (c) => c.px(2, 0, c.frame ? "g" : "r"))\n`;

test("rest: a one-shot's GIF holds its last frame that long, 500 ms when not said, none at 0", async () => {
  await built(KICK(""), "kick", (b) => assert.deepEqual(gifPlay(b).delays, [100, 560]));
  await built(KICK(", rest: 120"), "kick", (b) => {
    assert.equal(b.rest, 120);
    assert.deepEqual(gifPlay(b).delays, [100, 180]);
  });
  await built(KICK(", rest: 0"), "kick", (b) => assert.deepEqual(gifPlay(b).delays, [100, 60]));
  // a variant that plays once keeps it; one written its own takes that
  await built(KICK(", rest: 120") + `anim("kick_red", { base: "kick", swap: { k: "r" } })\n`, "kick_red", (b) => assert.deepEqual(gifPlay(b).delays, [100, 180]));
  await built(KICK(", rest: 120") + `anim("kick_red", { base: "kick", swap: { k: "r" }, rest: 30 })\n`, "kick_red", (b) => assert.deepEqual(gifPlay(b).delays, [100, 90]));
});

test("rest: an fx's empty hold is that long, and left out at 0", async () => {
  await built(PUFF(""), "puff", (b) => assert.deepEqual(gifPlay(b).delays, [50, 50, 500]));
  await built(PUFF(", rest: 200"), "puff", (b) => {
    const { frames, delays } = gifPlay(b);
    assert.deepEqual(delays, [50, 50, 200]);
    assert.ok(frames[2].data.every((v) => v === 0));
  });
  await built(PUFF(", rest: 0"), "puff", (b) => {
    const { frames, delays } = gifPlay(b);
    assert.deepEqual(delays, [50, 50]);
    assert.ok(frames[1].data.some((v) => v !== 0));
  });
  // with a hit played: the hold after the shake's steps
  await built(`fx("hit", { w: 3, h: 1, pivot: [0, 0], ms: [50, 50], rest: 160, hits: [{ frame: 1, shake: { amp: 1, ms: 40 } }] }, (c) => c.px(2, 0, "r"))\n`, "hit", (b) => {
    assert.deepEqual(gifPlay(b).delays, [50, 40, 10, 160]);
  });
});

test("rest: an anim of tracks takes one of its own; a track's own rest stays its own", async () => {
  const BODY = `anim("body", { w: 3, h: 1, pivot: [0, 0], loop: false, rest: 40 }, frame({ ms: 100 }, px(0, 0, "k")), frame({ ms: 100 }, px(1, 0, "k")))\n`;
  await built(BODY + `anim("t", { tracks: ["body"] })\n`, "t", (b) => {
    assert.equal(b.rest, undefined);
    assert.deepEqual(gifPlay(b).delays, [100, 600]);
  });
  await built(BODY + `anim("t", { tracks: ["body"], rest: 250 })\n`, "t", (b) => assert.deepEqual(gifPlay(b).delays, [100, 350]));
});

test("rest: a loop, or what is not whole ms, is told", async () => {
  await fails(`anim("spin", { w: 3, h: 1, rest: 100 }, frame({ ms: 100 }, px(0, 0, "k")), frame({ ms: 100 }, px(1, 0, "k")))\n`, "spin", /rest is 100, but a loop has no last frame to hold/);
  await fails(KICK(", rest: 12.5"), "kick", /rest is 12\.5; it is whole ms, 0 or more/);
  await fails(KICK(', rest: "long"'), "kick", /rest is "long"; it is whole ms/);
  await fails(KICK("") + `anim("t", { tracks: [{ asset: "kick" }], loop: true, rest: 100 })\n`, "t", /rest is 100, but a loop has no last frame to hold/);
});

test("brushOn: a width that is NaN at a point skips that point, and the stroke is still drawn", async () => {
  const kit = (f: string) => readFileSync(`examples/${f}`, "utf8");
  const stroke = (wide: string) => `format(1)
include("eastern_kit.dgpx.js")
fx("stroke", { w: 160, h: 96, pivot: [80, 96], ms: [40] }, (c) => {
  const pen = inkPen()
  brushOn(pen, pathOf([[20, 40], [100, 40]]), { wide: ${wide} })
  pen.done(c)
})
`;
  const drawn = async (wide: string) => {
    const { project } = await load({ "art.dgpx.js": stroke(wide), "eastern_kit.dgpx.js": kit("eastern_kit.dgpx.js"), "stickman.dgpx.js": kit("stickman.dgpx.js"), "fx_kit.dgpx.js": kit("fx_kit.dgpx.js") });
    try {
      return new Renderer(project).build("stroke").frames[0].data.filter((v) => v !== 0).length;
    } finally {
      project.dispose();
    }
  };
  const whole = await drawn("() => 3");
  assert.ok(whole > 100, `${whole} px`);
  // NaN only at its very end (s = 1): all but that last point, as with a width of 0 there
  assert.equal(await drawn("(s) => (s >= 1 ? NaN : 3)"), await drawn("(s) => (s >= 1 ? 0 : 3)"));
});

test("track-rate: a big track changing every 80 ms beside a body changing every 40 ms, long and swinging, is told with both and when", async () => {
  // the body moves 1 px a frame (2 px change); the block changes its 400 px on each of its frames
  const BODY = `anim("body", { w: 24, h: 22, frames: 20, fps: 25, loop: false, pivot: [0, 0] }, (c) => c.px(c.frame, 0, "k"))
`;
  const BLOCK = (ms: number[], side = 20, more = "") => `fx("block", { w: 24, h: 22, pivot: [0, 0], ms: ${JSON.stringify(ms)}${more} }, (c) => c.rect(0, 2, ${side}, ${side}, c.frame % 2 ? "g" : "r"))
`;
  const scene = `anim("t", { tracks: ["body", "block"] })
`;
  const looks = async (art: string) => {
    const { project } = await load({ "art.dgpx.js": HEAD + art });
    try {
      const r = new Renderer(project);
      return { uneven: r.build("t").uneven, look: checkArt(r).look.filter((l) => l.rule === "track-rate").map((l) => l.message) };
    } finally {
      project.dispose();
    }
  };
  const told = await looks(BODY + BLOCK(Array(10).fill(80)) + scene);
  assert.deepEqual(told.uneven, [{ asset: "block", with: "body", from: 80, to: 720, every: 80, withEvery: 40, on: 402, off: 2 }]);
  assert.deepEqual(told.look, ["track 'block' changes every 80 ms (80-720 ms) beside 'body' every 40 ms, the anim 402 px on its changes against 2 between: it reads choppy; unless meant, give it shorter frames"]);
  // two that change together are one entry
  const twice = await looks(BODY + BLOCK(Array(10).fill(80)) + `anim("t", { tracks: ["body", "block", { asset: "block", name: "again" }] })
`);
  assert.equal(twice.uneven?.length, 2);
  assert.deepEqual(twice.look, ["tracks 'block', 'block' change every 80 ms (80-720 ms) beside 'body' every 40 ms, the anim 402 px on its changes against 2 between: it reads choppy; unless meant, give it shorter frames"]);
  // as often as the body; only seven rests; small (a 3 px block: 11 px against 2); holding still; a loop with a beat of its own: not told
  for (const art of [BLOCK(Array(20).fill(40)), BLOCK(Array(8).fill(80)), BLOCK(Array(10).fill(80), 3), BLOCK([800]), BLOCK(Array(10).fill(80), 20, ", loop: true")]) {
    const quiet = await looks(BODY + art + scene);
    assert.deepEqual([quiet.uneven, quiet.look], [undefined, []], art);
  }
  // nor when nothing beside it changes on every frame: two blocks every 80 ms, 40 ms apart
  const apart = await looks(BLOCK(Array(10).fill(80)) + `fx("other", { w: 24, h: 22, pivot: [0, 0], ms: [40, ...Array(9).fill(80), 40] }, (c) => c.rect(21, 2, 3, 20, c.frame % 2 ? "g" : "r"))
anim("t", { tracks: ["block", "other"] })
`);
  assert.deepEqual([apart.uneven, apart.look], [undefined, []]);
});

test("veil strength: a function of time dims or lights a veil on every frame it changes, on a ladder of shares that keeps the keys few", async () => {
  const ROOM = `sprite("room", { w: 4, h: 2 }, rect(0, 0, 4, 2, "g"))
sprite("dark", { w: 4, h: 2 }, rect(0, 0, 4, 2, "k"))
`;
  const scene = (veil: string) => `anim("t", { tracks: ["room", { asset: "dark", until: 400, veil: { mix: "#000000", steps: { k: 0.5 }${veil} } }] })
`;
  const { project } = await load({ "art.dgpx.js": HEAD + ROOM + scene(", strength: (t) => t / 400") });
  try {
    const r = new Renderer(project);
    const b = r.build("t");
    // a level for each share of the ladder from 0.5 down (each 0.78 of the one above, to 0.004): 20 keys for each key that can be beneath
    assert.equal(r.keys.length - r.fileKeys.length, 20 * r.fileKeys.length);
    // a frame where the level changes, on the 40 ms steps; none at 0, where it is 0
    assert.ok(b.durations.every((d) => d % 40 === 0), String(b.durations));
    assert.ok(b.frames.length >= 8, String(b.frames.length));
    const colors = r.colors();
    const light = (v: number) => (v === 0 ? -1 : ((colors[v - 1] >>> 24) & 0xff) + ((colors[v - 1] >>> 16) & 0xff) + ((colors[v - 1] >>> 8) & 0xff));
    const lights = b.frames.map((f) => light(f.data[0]));
    assert.equal(lights[0], light(r.fileKeys.indexOf("g") + 1));
    for (let k = 1; k < lights.length; k++) assert.ok(lights[k] < lights[k - 1], `frame ${k}: ${lights}`);
    // every px the same on each frame without stagger
    assert.ok(b.frames.every((f) => f.data.every((v) => v === f.data[0])));
  } finally {
    project.dispose();
  }
  // stagger: the odd squares of the canvas take it 40 ms late, so a frame shows the two levels in a checker
  const late = await load({ "art.dgpx.js": HEAD + ROOM + scene(", strength: (t) => t / 400, stagger: 40") });
  try {
    const b = new Renderer(late.project).build("t");
    const checkered = b.frames.filter((f) => f.data[0] !== f.data[1] && f.data[0] === f.data[2] && f.data[1] === f.data[4] && f.data[0] === f.data[5]);
    assert.ok(checkered.length >= 5, `${checkered.length} of ${b.frames.length}`);
  } finally {
    late.project.dispose();
  }
});

test("veil strength: what isn't a function from 0 to 1, a stagger without it, a step of its own colour with it, is told", async () => {
  const ROOM = `sprite("room", { w: 4, h: 2 }, rect(0, 0, 4, 2, "g"))
sprite("dark", { w: 4, h: 2 }, rect(0, 0, 4, 2, "k"))
`;
  const scene = (veil: string) => ROOM + `anim("t", { tracks: ["room", { asset: "dark", until: 400, veil: { mix: "#000000", ${veil} } }] })
`;
  await fails(scene("steps: { k: 0.5 }, strength: 0.5"), "t", /strength is 0\.5; it is a function \(t, T\) => 0 to 1/);
  await fails(scene("steps: { k: 0.5 }, strength: (t) => t / 100"), "t", /a veil's strength function gave 1\.01 at 101 ms; it gives a number from 0 to 1/);
  await fails(scene("steps: { k: 0.5 }, stagger: 40"), "t", /stagger goes with strength/);
  await fails(scene("steps: { k: 0.5 }, strength: (t) => 1, stagger: 0"), "t", /stagger is 0; it is whole ms, above 0/);
  await fails(scene('steps: { k: [0.5, "#ff0000"] }, strength: (t) => 1'), "t", /with strength, steps take the veil's colour/);
});
