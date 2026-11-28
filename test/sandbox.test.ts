// The sandbox: an art file has no file, network or process access, no clock, no unseeded randomness and reads nothing outside its
// folder; each attempt fails with a sandbox error.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LOC, OUTSIDE, ROOT, loadError } from "./helpers.ts";

const cases: [string, string][] = [
  ["require", `format(1)\nconst fs = require("fs")\n`],
  ["import()", `format(1)\nconst fs = import("fs")\n`],
  ["process", `format(1)\nconst home = process.env.HOME\n`],
  ["fetch", `format(1)\nfetch("https://example.com")\n`],
  ["Math.random", `format(1)\nconst x = Math.random()\n`],
  ["Date", `format(1)\nconst now = new Date()\n`],
  ["include outside the folder", `format(1)\ninclude("../outside.dgpx.js")\n`],
  ["use outside the folder", `format(1)\nuse("../outside.hex")\n`],
];

for (const [what, src] of cases) {
  test(`blocked: ${what}`, async () => {
    const { error, reads } = await loadError({
      "art.dgpx.js": src,
      "../outside.dgpx.js": `format(1)\nsprite("x", "k")\n`,
      "../outside.hex": "000000 k\n",
    });
    assert.equal(error.code, "sandbox", error.format());
    assert.match(error.loc ?? "", /^art\.dgpx\.js:2:\d+$/, error.format());
    assert.ok(
      reads.every((r) => r.startsWith(ROOT + "/")),
      `read outside the folder: ${reads.filter((r) => !r.startsWith(ROOT + "/")).join(", ")}`,
    );
    assert.ok(!reads.some((r) => r.startsWith(OUTSIDE + "/outside")));
  });
}

test("a loop that never ends is stopped", async () => {
  const { error } = await loadError({ "art.dgpx.js": `format(1)\nwhile (true) {}\n` }, { timeoutMs: 200 });
  assert.equal(error.code, "timeout");
  assert.match(error.loc ?? "", LOC);
});

test("a grid or a comment that says import is not an import", async () => {
  const { error } = await loadError({ "art.dgpx.js": `format(1)\n// import("fs") would fail\nconst s = "import x"\nsprite("a", "z")\n` });
  assert.equal(error.code, "grid", error.format());
});
