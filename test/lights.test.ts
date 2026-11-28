// lights(): round lights drawn by the engine, the strongest at each px keyed by the marks it passes, dithered by band; the same as
// an art file's sandbox loop, nothing past every light's reach, and the errors when written wrong.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const HEAD = `format(1)
pal({ "1": "#222222", "2": "#555555", "3": "#888888" })
const L = [[5.5, 4, 0.9, 6], [10, 6.3, 0.5, 4], [14, 2, 0, 3]]
`;

async function built<T>(art: string, read: (r: Renderer) => T): Promise<T> {
  const { project } = await load({ "art.dgpx.js": HEAD + art });
  try {
    return read(new Renderer(project));
  } finally {
    project.dispose();
  }
}

test("lights: the same picture as the loop an art file would write, with band, falloff and squash", async () => {
  const art = `const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const MARKS = [0.1, 0.3, 0.6]
fx("op", { w: 16, h: 12, pivot: [8, 12], ms: [40] }, (c) => c.lights(L, { keys: "123", marks: MARKS, band: 0.2, falloff: 1.3, squash: 1.2 }))
fx("hand", { w: 16, h: 12, pivot: [8, 12], ms: [40] }, (c) => {
  const rows = []
  for (let y = 0; y < 12; y++) {
    let row = ""
    for (let x = 0; x < 16; x++) {
      let most = 0
      for (const l of L) {
        const d = Math.hypot(x - l[0], (y - l[1]) * 1.2)
        if (d < l[3]) most = Math.max(most, l[2] * (1 - d / l[3]) ** 1.3)
      }
      const nudge = ((ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.2
      let n = 0
      while (n < 3 && most > MARKS[n] + nudge) n++
      row += n ? "123"[n - 1] : "."
    }
    rows.push(row)
  }
  c.grid(0, 0, rows.join("\\n"))
})
`;
  const [op, hand, lit] = await built(art, (r) => {
    const [a, b] = [r.build("op").frames[0], r.build("hand").frames[0]];
    return [a, b, [...a.data].filter((v) => v !== 0).length];
  });
  assert.deepEqual([...op.data], [...hand.data]);
  // all three keys show
  assert.equal(new Set(op.data).size, 4);
  assert.ok(lit > 40, `${lit} px lit`);
});

test("lights: nothing is drawn past every light's reach, even where band takes a mark under 0; no lights draw nothing", async () => {
  const far = await built(`fx("s", { w: 30, h: 12, pivot: [15, 12], ms: [40] }, (c) => c.lights([[4, 4, 1, 3]], { keys: "1", marks: [0.01], band: 0.5 }))\n`, (r) => r.build("s").frames[0]);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 30; x++) if (Math.hypot(x - 4, y - 4) >= 3) assert.equal(far.get(x, y), 0, `${x},${y}`);
  const none = await built(`fx("s", { w: 8, h: 8, pivot: [4, 8], ms: [40] }, (c) => c.lights([], { keys: "1", marks: [0.1] }))\n`, (r) => r.build("s").frames[0]);
  assert.ok(none.data.every((v) => v === 0));
});

test("lights: a light's fifth number is its own falloff, in place of the option's", async () => {
  const art = `fx("own", { w: 16, h: 12, pivot: [8, 12], ms: [40] }, (c) => c.lights([[5.5, 4, 0.9, 6, 2], [10, 6.3, 0.5, 4]], { keys: "123", marks: [0.1, 0.3, 0.6], falloff: 1.3 }))
fx("apart", { w: 16, h: 12, pivot: [8, 12], ms: [40] }, (c) => {
  c.lights([[10, 6.3, 0.5, 4]], { keys: "123", marks: [0.1, 0.3, 0.6], falloff: 1.3 })
  c.lights([[5.5, 4, 0.9, 6]], { keys: "123", marks: [0.1, 0.3, 0.6], falloff: 2 })
})
`;
  // the two lights don't overlap, so drawing each with its own falloff gives the same picture
  const [own, apart] = await built(art, (r) => [r.build("own").frames[0], r.build("apart").frames[0]]);
  assert.deepEqual([...own.data], [...apart.data]);
  assert.ok(own.data.some((v) => v !== 0));
});

test("lights: what it tells when written wrong", async () => {
  const fails = async (call: string, message: RegExp) => {
    await assert.rejects(built(`fx("s", { w: 8, h: 8, pivot: [4, 8], ms: [40] }, (c) => ${call})\n`, (r) => r.build("s")), (e: unknown) => e instanceof DgpxError && message.test(e.message), call);
  };
  await fails(`c.lights(L[0], { keys: "1", marks: [0.1] })`, /light 1 is 5\.5; it is \[x, y, power, reach\], four numbers/);
  await fails(`c.lights("L", { keys: "1", marks: [0.1] })`, /the lights \(argument 1\) are "L"; they are a list of \[x, y, power, reach\]/);
  await fails(`c.lights([[1, 1, 1, 0]], { keys: "1", marks: [0.1] })`, /light 1 reaches 0; its reach is more than 0/);
  await fails(`c.lights([[1, 1, 1, 3, 0]], { keys: "1", marks: [0.1] })`, /light 1's falloff is 0; it is more than 0/);
  await fails(`c.lights([[1, 1, 1, 3, 2, 1]], { keys: "1", marks: [0.1] })`, /light 1 is an array; it is \[x, y, power, reach\], four numbers, and its own falloff if it has one/);
  await fails(`c.lights(L, { keys: "12", marks: [0.1] })`, /marks is an array; it is 2 numbers going up, one for each key, weakest first/);
  await fails(`c.lights(L, { keys: "12", marks: [0.3, 0.1] })`, /marks is .*; it is 2 numbers going up/);
  await fails(`c.lights(L, { keys: "1", marks: [0.1], falloff: 0 })`, /falloff is 0; it is more than 0/);
  await fails(`c.lights(L, { keys: "1", marks: [0.1], band: -1 })`, /band is -1; it can't be negative/);
  await fails(`c.lights(L, { keys: "1", marks: [0.1], reach: 3 })`, /has no option 'reach'/);
  await fails(`c.lights(L, { marks: [0.1] })`, /keys is nothing; it is palette keys/);
});
