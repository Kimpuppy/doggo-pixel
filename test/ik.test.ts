// Bones and two-joint IK in pose(): a reach places a layer's joint and turns the two jointed layers above it, the bones keeping
// their rest lengths; bend: [least, most] limits a joint's bend and a pose past it is a bend look entry (planted ones only where
// they stand on the ground).
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { ascii } from "../src/render/ascii.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const PAL = `format(1)
pal({ k: "#1a1424", b: "#705347", s: "#f9af7e", G: "#f4c66f" })
`;
// a body on a leg: the thigh hangs from the hip (4.5, 3), the shin from the knee (4.5, 7), the boot from
// the ankle (4.5, 11), its toe to the right; thigh and shin 4 px each
const LEG = (shin = "bend: [0, 150]", boot = "bend: [-35, 25], planted: true") => `sprite("leg", \`
  ..GGGGG..
  ..GGGGG..
  ..GGGGG..
  ....s....
  ....s....
  ....s....
  ....s....
  ....b....
  ....b....
  ....b....
  ....b....
  ....kkk..\`)
split("leg", { base: "leg" }, {
  body: { rect: [0, 0, 9, 3] },
  thigh: { rect: [0, 3, 9, 4], attach: "body", joint: [4.5, 3] },
  shin: { rect: [0, 7, 9, 4], attach: "thigh", joint: [4.5, 7]${shin ? `, ${shin}` : ""} },
  boot: { rect: [0, 11, 9, 1], attach: "shin", joint: [4.5, 11]${boot ? `, ${boot}` : ""} },
})
`;

async function withRenderer<T>(body: string, use: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    return use(new Renderer(project));
  } finally {
    project.dispose();
  }
}

test("reach: the body drops 2 px and the foot stays where it stood; the knee bends the way bend allows, the bones keep their lengths", async () => {
  const body = `${LEG()}sprite("crouch", { w: 9, h: 12 }, pose("leg", 4, 6, { body: [0, 2], boot: { reach: [0, 0] } }))
`;
  await withRenderer(body, (r) => {
    const b = r.build("crouch");
    const note = r.poses.find((n) => n.asset === "crouch")!;
    // hip at (4.5, 5), ankle kept at (4.5, 11): 6 px apart, so each 4 px bone leans 41.4 degrees, the knee forward (right)
    const t = note.turns;
    assert.deepEqual([t.thigh, t.shin, t.boot].map((d) => +(d ?? 0).toFixed(1)), [-41.4, 41.4, 0]);
    const knee = note.bends.find((x) => x.layer === "shin")!;
    assert.deepEqual([+knee.deg.toFixed(1), knee.at.map((v) => +v.toFixed(2))], [82.8, [7.15, 8]]);
    const ankle = note.bends.find((x) => x.layer === "boot")!;
    assert.deepEqual([+ankle.deg.toFixed(1), ankle.at.map((v) => +v.toFixed(2)), ankle.grounded], [-41.4, [4.5, 11], true]);
    // the boot turns 0 in all: its pixels as drawn, where they were
    assert.equal(ascii(b.frames[0], r.keys).split("\n")[11], "....kkk..");
    // the shin leans 41.4 degrees over the flat boot, past its 35: the crouch wants the heel up
    assert.deepEqual(
      checkArt(r, ["crouch"]).look.filter((l) => l.rule === "bend").map((l) => l.message),
      [`frame 0: pose("leg") bends 'boot' -41.4 degrees at its joint (4.5, 11) on 'shin', outside [-35, 25]: bones 41.4 and 0 degrees clockwise from hanging, standing on the ground`],
    );
  });
});

test("reach: turn sets the layer's angle in all, its own turn what the two above leave", async () => {
  const body = `${LEG("bend: [0, 150]", "")}sprite("toe", { w: 9, h: 12 }, pose("leg", 4, 6, { body: [0, 2], boot: { reach: [0, 0], turn: 90 } }))
`;
  await withRenderer(body, (r) => {
    r.build("toe");
    const note = r.poses.find((n) => n.asset === "toe")!;
    assert.equal(+note.turns.boot.toFixed(1), 90);
  });
});

test("bend: a shin leaning out of a planted flat boot and a knee turned back are told; a lifted boot isn't", async () => {
  // the body 4 px back: the leg stretched straight from (0.5, 4) toward the ankle, 8.06 px off, so its end stops 0.06 px short (a half
  // pixel is let through), its shin at -29.7 degrees over the flat boot
  const body = `${LEG()}anim("lean", { w: 9, h: 12, frames: 3 },
  frame(pose("leg", 4, 6, { body: [-4, 1], boot: { reach: [0, 0] } })),
  frame(pose("leg", 4, 6, { body: [-4, 1], boot: { reach: [0, -3] } })),
  frame(pose("leg", 4, 6, { shin: [0, 0, -20] })))
`;
  await withRenderer(body, (r) => {
    const look = checkArt(r, ["lean"]).look.filter((l) => l.rule === "bend");
    assert.deepEqual(
      look.map((l) => [l.frames, l.message, l.at]),
      [
        [[0], `frame 0: pose("leg") bends 'boot' 29.7 degrees at its joint (4.5, 10.9) on 'shin', outside [-35, 25]: bones -29.7 and 0 degrees clockwise from hanging, standing on the ground`, [[4, 10]]],
        [[2], `frame 2: pose("leg") bends 'shin' -20 degrees at its joint (4.5, 7) on 'thigh', outside [0, 150]: bones 0 and -20 degrees clockwise from hanging`, [[4, 7]]],
      ],
    );
  });
});

test("reach: what it tells when it can't be done or is written wrong", async () => {
  const pose = (offsets: string, leg = LEG()) => `${leg}sprite("p", { w: 9, h: 12 }, pose("leg", 4, 6, ${offsets}))\n`;
  const fails = async (body: string, message: RegExp, hint?: string) =>
    withRenderer(body, (r) => assert.throws(() => r.build("p"), (e: unknown) => e instanceof DgpxError && message.test(e.message) && (hint === undefined || e.hint === hint)));
  await fails(pose(`{ body: [0, -3], boot: { reach: [0, 2] } }`), /'boot' can't reach \[0, 2\]: its joint would be 13\.0 px from 'thigh''s joint \(4\.5, 0\), and 'thigh' and 'shin' reach 8\.0 px \(4\.0 and 4\.0\)/, "reach nearer, or move what they hang from toward it");
  await fails(pose(`{ body: [0, 2], boot: { reach: [0, 0] } }`, LEG("", "")), /'boot' reaches, but 'shin' is straight at rest/, "give split 'leg' layer 'shin' bend: [least, most] degrees, clockwise from straight (a right-facing knee bends forward: [0, 150])");
  await fails(pose(`{ thigh: [0, 0, 10], boot: { reach: [0, 0] } }`), /'thigh' is turned by the reach of 'boot', and the pose turns or moves it too/);
  await fails(pose(`{ boot: { reach: ["a", 0] } }`), /'boot' is \{"reach":\["a",0\]\}; it is \{ reach: \[dx, dy\], turn\? \}/);
  await fails(pose(`{ shin: { reach: [0, 0] } }`), /'shin' reaches, but a reach turns the two layers above it about their joints/);
  const loads = async (leg: string, message: RegExp) => assert.rejects(load({ "art.dgpx.js": PAL + leg }), (e: unknown) => e instanceof DgpxError && message.test(e.message));
  await loads(LEG("bend: [10, 0]"), /bend of layer 'shin' is \[10,0\]; it is \[least, most\] degrees/);
  await loads(LEG("bend: [0, 150]", "planted: true"), /planted of layer 'boot' is true with no bend/);
  await loads(LEG("bend: [0, 150]").replace(`body: { rect: [0, 0, 9, 3] },`, `body: { rect: [0, 0, 9, 3], bend: [0, 90] },`), /layer 'body' has bend, the angle at its joint from the bone it hangs from, but has no joint/);
});
