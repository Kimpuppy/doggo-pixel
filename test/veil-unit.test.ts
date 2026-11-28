// src/render/veil.ts by its own functions: what readVeil takes and how it refuses, the ladder of a timed veil,
// the colour of a key beneath a veil, the colours of a sheet's veil layer, and veiled() on rasters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Raster } from "../src/render/raster.ts";
import { ANSWER, LADDER_GAP, LADDER_LEAST, LADDER_RATIO, LEVEL_ID, layerColor, levelOf, readVeil, shineColor, veilColor, veiled, type Veil } from "../src/render/veil.ts";

const isKey = (k: string) => "abck".includes(k);
const read = (raw: unknown) => readVeil(raw, isKey);
const veil = (raw: unknown): Veil => {
  const v = read(raw);
  assert.equal(typeof v, "object", String(v));
  return v as Veil;
};

test("readVeil: what is wrong with the option, in the words that follow 'veil '", () => {
  const whole = "it is { mix or light, steps, by, layer, strength, stagger }";
  assert.equal(read(undefined), `is nothing; ${whole}`);
  assert.equal(read("fog"), `is "fog"; ${whole}`);
  assert.equal(read([1]), `is [1]; ${whole}`);
  assert.equal(read({ mix: "#fff", steps: { a: 1 }, colour: 1 }), `is {"mix":"#fff","steps":{"a":1},"colour":1}; ${whole}`);
  const one = "takes one of mix (the colour it mixes in) and light (the colour of its light)";
  assert.equal(read({ steps: { a: 1 } }), one);
  assert.equal(read({ mix: "#fff", light: "#fff", steps: { a: 1 } }), one);
  assert.equal(read({ mix: "red", steps: { a: 1 } }), 'mix is "red"; it is a colour, "#rrggbb"');
  assert.equal(read({ light: 7, steps: { a: 1 } }), 'light is 7; it is a colour, "#rrggbb"');

  const steps = "it is { key: strength }, what each key of its picture means";
  assert.equal(read({ mix: "#fff" }), `steps is nothing; ${steps}`);
  assert.equal(read({ mix: "#fff", steps: {} }), `steps is {}; ${steps}`);
  assert.equal(read({ mix: "#fff", steps: [1] }), `steps is [1]; ${steps}`);
  assert.equal(read({ mix: "#fff", steps: { z: 1 } }), "steps: 'z' is not a palette key");
  const share = 'it is the share mixed in, above 0, up to 1, or [that, "#rrggbb"] for a colour of its own';
  const strong = 'it is how strong the light is, above 0, or [that, "#rrggbb"] for a colour of its own';
  assert.equal(read({ mix: "#fff", steps: { a: 1.5 } }), `steps: 'a' is 1.5; ${share}`);
  assert.equal(read({ mix: "#fff", steps: { a: 0 } }), `steps: 'a' is 0; ${share}`);
  assert.equal(read({ mix: "#fff", steps: { a: "1" } }), `steps: 'a' is "1"; ${share}`);
  assert.equal(read({ light: "#fff", steps: { a: -1 } }), `steps: 'a' is -1; ${strong}`);
  assert.equal(read({ light: "#fff", steps: { a: [1, "blue"] } }), `steps: 'a' is [1,"blue"]; ${strong}`);
  assert.equal(read({ light: "#fff", steps: { a: [1, "#00f", 2] } }), `steps: 'a' is [1,"#00f",2]; ${strong}`);
  // a light may be stronger than 1, a mix not
  assert.equal(typeof read({ light: "#fff", steps: { a: 1.5 } }), "object");

  assert.equal(read({ mix: "#fff", steps: { a: 1 }, by: 3 }), "by is 3; it is { keys: { gain } }, how the keys beneath answer");
  assert.equal(read({ light: "#fff", steps: { a: 1 }, by: [] }), "by is []; it is { keys: { gain, add, from } }, how the keys beneath answer");
  assert.equal(read({ mix: "#fff", steps: { a: 1 }, by: { b: { add: 1 } } }), 'by: "b" is {"add":1}; it is { gain }');
  assert.equal(read({ light: "#fff", steps: { a: 1 }, by: { b: 2 } }), 'by: "b" is 2; it is { gain, add, from }');
  assert.equal(read({ light: "#fff", steps: { a: 1 }, by: { b: { gain: -1 } } }), 'by: "b": gain is -1; it is a number, 0 or more');
  assert.equal(read({ light: "#fff", steps: { a: 1 }, by: { bz: { gain: 1 } } }), `by: 'z' in "bz" is not a palette key`);
  assert.equal(read({ light: "#fff", steps: { a: 1 }, by: { bc: { gain: 1 }, kb: { gain: 2 } } }), "by: 'b' is named twice");
  assert.equal(read({ mix: "#fff", steps: { a: 1 }, layer: { add: 1 } }), 'layer is {"add":1}; it is { gain }');
  assert.equal(read({ light: "#fff", steps: { a: 1 }, layer: { from: "x" } }), 'layer: from is "x"; it is a number, 0 or more');

  const fn = "it is a function (t, T) => 0 to 1, how strong it is at the track's ms t and the anim's T";
  assert.equal(read({ mix: "#fff", steps: { a: 1 }, strength: 0.5 }), `strength is 0.5; ${fn}`);
  assert.equal(read({ mix: "#fff", steps: { a: 1 }, strength: { fn: 1.5 } }), `strength is {"fn":1.5}; ${fn}`);
  assert.equal(read({ mix: "#fff", steps: { a: 1 }, strength: { fn: 1, id: 2 } }), `strength is {"fn":1,"id":2}; ${fn}`);
  assert.equal(read({ mix: "#fff", steps: { a: 1 }, stagger: 40 }), "stagger goes with strength: it is how late half its px take it");
  const late = "it is whole ms, above 0, that half its px take its strength late";
  assert.equal(read({ mix: "#fff", steps: { a: 1 }, strength: { fn: 0 }, stagger: 0 }), `stagger is 0; ${late}`);
  assert.equal(read({ mix: "#fff", steps: { a: 1 }, strength: { fn: 0 }, stagger: 1.5 }), `stagger is 1.5; ${late}`);
  assert.equal(
    read({ mix: "#fff", steps: { a: [1, "#f00"] }, strength: { fn: 0 } }),
    "with strength, steps take the veil's colour: a step of its own colour has no place on the ladder of shares",
  );
});

test("readVeil: a veil's colour and steps in linear light, its answers filled in, its id without layer, strength and stagger", () => {
  const v = veil({ mix: "#ff0000", steps: { a: 1, b: [0.5, "#000"] }, by: { ck: { gain: 2 } }, layer: { gain: 0.5 } });
  assert.equal(v.kind, "mix");
  assert.deepEqual(v.color, [1, 0, 0]);
  assert.deepEqual(v.steps, [
    ["a", 1, [1, 0, 0]],
    ["b", 0.5, [0, 0, 0]],
  ]);
  assert.deepEqual([...v.by], [
    ["c", { gain: 2, add: 0, from: 0 }],
    ["k", { gain: 2, add: 0, from: 0 }],
  ]);
  assert.deepEqual(v.layer, { gain: 0.5, add: 0, from: 0 });
  assert.equal(v.id, '{"mix":"#ff0000","steps":{"a":1,"b":[0.5,"#000"]},"by":{"ck":{"gain":2}}}');
  assert.deepEqual([v.strength, v.stagger, v.levels], [undefined, undefined, undefined]);

  // a mid grey: sRGB 0x80 in linear light
  const grey = veil({ light: "808080", steps: { a: 2 } });
  assert.equal(grey.kind, "light");
  assert.ok(Math.abs(grey.color[0] - 0.2158605) < 1e-6, String(grey.color[0]));
  assert.deepEqual(grey.layer, ANSWER);
  assert.equal(grey.by.size, 0);

  // layer, strength and stagger change no key: the id is the same with and without them
  const plain = veil({ light: "#fff", steps: { a: 1 } });
  const timed = veil({ light: "#fff", steps: { a: 1 }, layer: { add: 1 }, strength: { fn: 3 }, stagger: 40 });
  assert.equal(timed.id, plain.id);
  assert.deepEqual([timed.strength, timed.stagger], [{ fn: 3 }, 40]);
  assert.equal(veil({ light: "#fff", steps: { a: 1 }, strength: { fn: 3 } }).stagger, undefined);
});

test("readVeil: a timed veil's ladder has its steps' shares and, below the strongest, each LADDER_RATIO of the one above", () => {
  const v = veil({ mix: "#fff", steps: { a: 1, b: 0.5, c: 1 }, strength: { fn: 0 } });
  const levels = v.levels!;
  assert.deepEqual(levels.map(([id]) => id), levels.map((_, n) => LEVEL_ID + n));
  const shares = levels.map(([, s]) => s);
  assert.deepEqual([...shares].sort((a, z) => z - a), shares);
  assert.ok(shares.includes(1) && shares.includes(0.5));
  assert.equal(shares.filter((s) => s === 1).length, 1);
  assert.ok(shares.every((s) => s >= LADDER_LEAST));
  // 0.78 and 0.6084 are on it; 0.78^3 = 0.4746 is within LADDER_GAP of the step at 0.5 (in log) and left out
  assert.deepEqual(shares.slice(0, 4), [1, LADDER_RATIO, LADDER_RATIO * LADDER_RATIO, 0.5]);
  assert.ok(Math.abs(Math.log(LADDER_RATIO ** 3 / 0.5)) <= LADDER_GAP);
  assert.equal(shares.length, 23);
  for (const [, , color] of levels) assert.deepEqual(color, [1, 1, 1]);
});

test("levelOf: the level nearest a share in log, the first of two as near, none below LADDER_LEAST", () => {
  const levels: NonNullable<Veil["levels"]> = [
    [LEVEL_ID, 1, [1, 1, 1]],
    [LEVEL_ID + 1, 0.25, [1, 1, 1]],
    [LEVEL_ID + 2, 0.01, [1, 1, 1]],
  ];
  assert.equal(levelOf(levels, 1), LEVEL_ID);
  assert.equal(levelOf(levels, 5), LEVEL_ID);
  assert.equal(levelOf(levels, 0.4), LEVEL_ID + 1);
  // 0.5 is as far from 1 as from 0.25 in log: the earlier level stays
  assert.equal(levelOf(levels, 0.5), LEVEL_ID);
  assert.equal(levelOf(levels, 0.6), LEVEL_ID);
  assert.equal(levelOf(levels, LADDER_LEAST), LEVEL_ID + 2);
  assert.equal(levelOf(levels, LADDER_LEAST * 0.99), undefined);
  assert.equal(levelOf(levels, 0), undefined);
  assert.equal(levelOf(levels, NaN), undefined);
});

test("veilColor: a mix goes toward the veil's colour by strength times gain, a light scales and adds, both cut to a byte", () => {
  const mix = veil({ mix: "#ff0000", steps: { a: 1 } });
  assert.equal(veilColor(0x000000ff, mix, 1, ANSWER), 0xff0000ff);
  assert.equal(veilColor(0x0000ffff, mix, 0, ANSWER), 0x0000ffff);
  // half way in linear light: 0.5 is sRGB 188
  assert.equal(veilColor(0x000000ff, mix, 0.5, ANSWER), 0xbc0000ff);
  // gain 2 at half strength is the whole way, and never past it
  assert.equal(veilColor(0x000000ff, mix, 0.5, { gain: 2, add: 0, from: 0 }), 0xff0000ff);
  assert.equal(veilColor(0x000000ff, mix, 1, { gain: 5, add: 0, from: 0 }), 0xff0000ff);
  assert.equal(veilColor(0x204060ff, mix, 1, { gain: 0, add: 0, from: 0 }), 0x204060ff);
  // a step's own colour takes the veil's place
  assert.equal(veilColor(0x000000ff, mix, 1, ANSWER, [0, 0, 1]), 0x0000ffff);
  // alpha of the key beneath is not read: the result is opaque
  assert.equal(veilColor(0x00000000, mix, 1, ANSWER), 0xff0000ff);

  const light = veil({ light: "#ffffff", steps: { a: 1 } });
  // black stays black under a light with no add; white stays white (cut at 1)
  assert.equal(veilColor(0x000000ff, light, 1, ANSWER), 0x000000ff);
  assert.equal(veilColor(0xffffffff, light, 3, ANSWER), 0xffffffff);
  // strength 1 doubles the linear value: 0x80 (0.2159) to 0.4317, sRGB 176
  assert.equal(veilColor(0x808080ff, light, 1, ANSWER), 0xb0b0b0ff);
  assert.equal(veilColor(0x808080ff, light, 1, { gain: 0, add: 0, from: 0 }), 0x808080ff);
  // add gives light back from `from` up: black under strength 1.5, add 1, from 1 gets 0.5 linear
  assert.equal(veilColor(0x000000ff, light, 1.5, { gain: 1, add: 1, from: 1 }), 0xbcbcbcff);
  assert.equal(veilColor(0x000000ff, light, 1, { gain: 1, add: 1, from: 1 }), 0x000000ff);
  assert.equal(veilColor(0x000000ff, light, 0.5, { gain: 1, add: 1, from: 1 }), 0x000000ff);
});

test("layerColor, shineColor: a step as a colour a game draws over its own background, none for a step that changes nothing", () => {
  const mix = veil({ mix: "#ff0000", steps: { a: 1 }, layer: { gain: 0.5 } });
  // mix: the step's colour, its share times gain as alpha
  assert.equal(layerColor(mix, 1, [1, 0, 0]), 0xff000080);
  assert.equal(layerColor(mix, 0.5, [0, 0, 1]), 0x0000ff40);
  assert.equal(layerColor(mix, 4, [1, 0, 0]), 0xff0000ff);
  assert.equal(layerColor(mix, 0.001, [1, 0, 0]), undefined);
  assert.equal(layerColor(veil({ mix: "#f00", steps: { a: 1 }, layer: { gain: 0 } }), 1, [1, 0, 0]), undefined);
  assert.equal(shineColor(mix, 1, [1, 0, 0]), undefined);

  const light = veil({ light: "#ffffff", steps: { a: 1 }, layer: { gain: 0.5, add: 1, from: 1 } });
  // light: gain times strength times colour, cut at 1, opaque
  assert.equal(layerColor(light, 1, [1, 1, 1]), 0xbcbcbcff);
  assert.equal(layerColor(light, 4, [1, 0, 1]), 0xff00ffff);
  assert.equal(layerColor(light, 1, [0, 0, 0]), undefined);
  assert.equal(layerColor(veil({ light: "#fff", steps: { a: 1 }, layer: { gain: 0 } }), 1, [1, 1, 1]), undefined);
  // shine: the add above `from`, none at or under it, none without add
  assert.equal(shineColor(light, 1.5, [1, 1, 1]), 0xbcbcbcff);
  assert.equal(shineColor(light, 1, [1, 1, 1]), undefined);
  assert.equal(shineColor(light, 1.5, [0, 0, 0]), undefined);
  assert.equal(shineColor(veil({ light: "#fff", steps: { a: 1 } }), 2, [1, 1, 1]), undefined);
});

test("veiled: a step's px sends the key beneath through its table, any other px is drawn as it is; what changed comes back", () => {
  const under = () => new Raster(4, 2, Uint16Array.from([1, 2, 0, 3, 1, 1, 1, 1]));
  const steps = new Map([[9, new Map([[1, 5], [2, 2]])]]);
  const gap = (): never => {
    throw new Error("gap");
  };

  // step px over keys 1 and 2 and over nothing; a plain px (7) over key 1
  const r = under();
  const picture = new Raster(3, 2, Uint16Array.from([9, 9, 9, 7, 0, 0]));
  const changed = veiled(r, picture, 0, 0, steps, gap)!;
  assert.deepEqual([...r.data], [5, 2, 0, 3, 7, 1, 1, 1]);
  // the key that maps to itself and the px over nothing changed nothing
  assert.deepEqual([...changed.data], [5, 0, 0, 0, 7, 0, 0, 0]);
  assert.deepEqual([changed.w, changed.h, r.clipped], [4, 2, 0]);

  // a key beneath with no place in the table calls gap
  assert.throws(() => veiled(under(), new Raster(1, 1, Uint16Array.from([9])), 3, 0, steps, gap), /^Error: gap$/);

  // off the canvas: a step's px is counted clipped once; a plain px is clipped by set() and changes nothing
  const off = under();
  assert.equal(veiled(off, new Raster(2, 1, Uint16Array.from([9, 9])), -1, 0, steps, gap)!.data[0], 5);
  assert.equal(off.clipped, 1);
  const plain = under();
  assert.equal(veiled(plain, new Raster(1, 1, Uint16Array.from([7])), -1, 0, steps, gap), undefined);
  assert.equal(plain.clipped, 1);

  // nothing changed: no canvas comes back
  assert.equal(veiled(under(), new Raster(1, 1, Uint16Array.from([9])), 1, 0, steps, gap), undefined);
  assert.equal(veiled(under(), new Raster(1, 1), 0, 0, steps, gap), undefined);
});
