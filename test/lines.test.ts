// The line-flaw detector finds every flaw planted in the synthetic set, by kind, and reports nothing on the clean drawings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lineFlaws } from "../src/check/lines.ts";
import { Raster } from "../src/render/raster.ts";
import { CASES } from "./synthetic.ts";

const found = (r: Raster) => {
  const f = lineFlaws(r);
  return { lCorner: f.lCorners.length, jaggy: f.jaggies.length };
};

test("the synthetic set has 10 of each kind", () => {
  for (const kind of ["lCorner", "jaggy", "clean"]) assert.equal(CASES.filter((c) => c.kind === kind).length, 10, kind);
});

for (const c of CASES) {
  test(`${c.kind}: ${c.name}`, () => {
    const f = found(c.r);
    if (c.kind === "clean") assert.deepEqual(f, { lCorner: 0, jaggy: 0 });
    else assert.ok(f[c.kind] > 0, `no ${c.kind} found: ${JSON.stringify(f)}`);
  });
}

test("a thin strip inside a filled shape is not a line", () => {
  // skin (1) around an eye (2), inside a head with a rim (3): the skin left of the eye is 1 px wide
  const rows = ["33333", "31113", "31213", "31113", "33333"];
  const r = new Raster(5, 5);
  rows.forEach((row, y) => [...row].forEach((v, x) => r.set(x, y, Number(v))));
  assert.deepEqual(found(r), { lCorner: 0, jaggy: 0 });
});
