// Our deflate: its output inflates back exactly (with Node's zlib) for edge cases and data past the 32 KB window; same input, same
// bytes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { zlibDeflate } from "../src/output/deflate.ts";

function noise(n: number, values: number, seed: number): Uint8Array {
  let s = seed;
  return new Uint8Array(n).map(() => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 16) % values);
}

const CASES: [string, Uint8Array][] = [
  ["empty", new Uint8Array(0)],
  ["one byte", Uint8Array.of(200)],
  ["two bytes, too short to match", Uint8Array.of(1, 1)],
  ["every byte value", Uint8Array.from({ length: 256 }, (_, i) => i)],
  ["a run longer than one match (258)", new Uint8Array(1000).fill(9)],
  ["rows that repeat 40000 bytes apart, past the window", (() => {
    const row = noise(40000, 256, 1);
    const out = new Uint8Array(120000);
    out.set(row, 0);
    out.set(row, 40000);
    out.set(row, 80000);
    return out;
  })()],
  ["a repeat exactly 32768 back", (() => {
    const out = noise(70000, 256, 2);
    out.copyWithin(32768, 0, 300);
    return out;
  })()],
  ["noise of 14 keys", noise(200000, 14, 3)],
  ["noise of 256 values (no matches to find)", noise(50000, 256, 4)],
];

for (const [name, data] of CASES) {
  test(`deflate round-trips: ${name}`, () => {
    const packed = zlibDeflate(data);
    assert.deepEqual([packed[0], packed[1]], [0x78, 0x9c]);
    assert.deepEqual(new Uint8Array(inflateSync(packed)), data);
  });
}

test("deflate is the same bytes every time, and packs runs", () => {
  const data = noise(100000, 6, 5);
  assert.deepEqual(zlibDeflate(data), zlibDeflate(data));
  assert.ok(zlibDeflate(new Uint8Array(100000).fill(1)).length < 1000);
});
