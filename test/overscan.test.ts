// An anim's overscan (px on each side its GIF leaves out): on drawn anims and anims of tracks, with and without a shake.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { exportArt, gifPlay } from "../src/output/export.ts";
import { decodePng } from "../src/output/png.ts";
import { readGif } from "../src/output/read.ts";
import { Renderer } from "../src/render/build.ts";
import type { Raster } from "../src/render/raster.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ k: "#000000", g: "#88cc66", r: "#cc3333" })
`;
// r's index in a frame
const R = 3;

async function rendered<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}

async function fails(art: string, name: string, message: RegExp) {
  await assert.rejects(rendered(art, (r) => r.build(name)), (e: unknown) => e instanceof DgpxError && message.test(e.message));
}

/** Where a frame's red px are, as "x,y". */
const reds = (f: Raster) => [...f.data].flatMap((v, i) => (v === R ? [`${i % f.w},${Math.floor(i / f.w)}`] : []));

// a 6x4 room, green to its edges, with one red px at (2, 1) on its first frame
const ROOM = (opts: string) => `anim("room", { w: 6, h: 4, loop: false${opts} }, frame({ ms: 160 }, rect(0, 0, 6, 4, "g"), px(2, 1, "r")), frame({ ms: 100 }, rect(0, 0, 6, 4, "g")))\n`;

test("overscan: a GIF's frames are the picture inside it; the frames as drawn stay whole", async () => {
  await rendered(ROOM(", overscan: 1"), (r) => {
    const b = r.build("room");
    assert.deepEqual([b.w, b.h, b.frames[0].w, b.frames[0].h], [6, 4, 6, 4]);
    const { frames, delays } = gifPlay(b);
    assert.deepEqual(frames.map((f) => [f.w, f.h]), [[4, 2], [4, 2]]);
    // (2, 1) of the picture is (1, 0) of the window
    assert.deepEqual(reds(frames[0]), ["1,0"]);
    assert.deepEqual(delays, [160, 600]);
  });
  await rendered(ROOM(", overscan: 0"), (r) => assert.deepEqual(gifPlay(r.build("room")).frames.map((f) => [f.w, f.h]), [[6, 4], [6, 4]]));
});

test("overscan: a shake slides the picture under the window, which doesn't grow", async () => {
  await rendered(ROOM(", overscan: 1, hits: [{ frame: 0, shake: { amp: 1, ms: 160 } }]"), (r) => {
    const { frames, delays } = gifPlay(r.build("room"));
    assert.deepEqual(delays, [40, 40, 40, 40, 600]);
    assert.ok(frames.every((f) => f.w === 4 && f.h === 2));
    // thrown right, left, up (out of the window) and down
    assert.deepEqual(frames.slice(0, 4).map(reds), [["2,0"], ["0,0"], [], ["1,1"]]);
    assert.ok(frames.every((f) => f.data.every((v) => v !== 0)));
  });
});

test("overscan: a shake bigger than it mirrors the room past the picture's edge, as a GIF without one does", async () => {
  await rendered(ROOM(", overscan: 1, hits: [{ frame: 0, shake: { amp: 2, ms: 80 } }]"), (r) => {
    const { frames } = gifPlay(r.build("room"));
    assert.ok(frames.every((f) => f.w === 4 && f.h === 2));
    // thrown 2 right: the window's first column is past the picture
    assert.deepEqual(reds(frames[0]), ["3,0"]);
    assert.ok(frames[0].data.every((v) => v !== 0));
  });
});

test("overscan: an anim of tracks takes one of its own; a track's own stays its own", async () => {
  const TRACKED = (opts: string) => ROOM(", overscan: 1") + `anim("scene", { tracks: ["room"]${opts} })\n`;
  await rendered(TRACKED(""), (r) => {
    assert.equal(r.build("scene").overscan, undefined);
    assert.deepEqual([gifPlay(r.build("scene")).frames[0].w, gifPlay(r.build("scene")).frames[0].h], [6, 4]);
  });
  await rendered(TRACKED(", overscan: 1"), (r) => assert.deepEqual(reds(gifPlay(r.build("scene")).frames[0]), ["1,0"]));
});

test("overscan: the GIF and its share copy are smaller; the PNG is not, and the note tells of no margin", async () => {
  await rendered(ROOM(", overscan: 1, hits: [{ frame: 0, shake: { amp: 1, ms: 160 } }]"), (r) => {
    const files = exportArt(r, { targets: ["png", "gif", "share"], share: 3 });
    const by = (p: string) => files.find((f) => f.path === p)!;
    const gif = readGif(by("assets/room.gif").bytes);
    assert.deepEqual([gif.w, gif.h], [4, 2]);
    const shared = readGif(by("share/room.gif").bytes);
    assert.deepEqual([shared.w, shared.h], [12, 6]);
    const png = decodePng(by("assets/room.png").bytes);
    assert.deepEqual([png.w, png.h], [12, 4]);
    assert.match(by("assets/room.gif").note!, /^the GIF plays the hits; sheets/);
    assert.deepEqual(by("assets/room.gif").noted![0], { kind: "gif-hits" });
  });
});

test("overscan: what is not whole px, or leaves no picture, is told", async () => {
  await fails(ROOM(", overscan: 1.5"), "room", /overscan is 1\.5; it is whole px, 0 or more/);
  await fails(ROOM(", overscan: -1"), "room", /overscan is -1; it is whole px/);
  await fails(ROOM(", overscan: 2"), "room", /overscan is 2, which leaves nothing of a 6x4 picture/);
  await fails(ROOM("") + `anim("scene", { tracks: ["room"], overscan: 2 })\n`, "scene", /overscan is 2, which leaves nothing of a 6x4 picture/);
  await fails(`sprite("s", { w: 6, h: 4, overscan: 1 }, rect(0, 0, 6, 4, "g"))\n`, "s", /overscan/);
});
