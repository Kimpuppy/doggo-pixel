// The examples must come out exactly as the snapshot says. After a change meant to move pixels, check the output, then `npm run golden`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { EXAMPLES, GOLDEN, hashExamples } from "./examples.ts";

test("every example asset matches its snapshot", async () => {
  const golden = JSON.parse(readFileSync(GOLDEN, "utf8")) as Record<string, string>;
  const now = await hashExamples();
  assert.deepEqual(Object.keys(now), Object.keys(golden), "the examples' assets changed: run npm run golden after checking them");
  const moved = Object.keys(now).filter((k) => now[k] !== golden[k]);
  assert.deepEqual(moved, [], `these assets render differently: ${moved.join(", ")}`);
});

// Line ends reaching the art: a palette file (backdrop) and a file that includes others (night_walk). The language makes line ends
// LF in multi-line strings, and this shows the sandbox does. fx_hit and fx_ring stand for the effects, built twice in one process,
// which a cache kept between builds would change.
const SAMPLE = ["backdrop.dgpx.js", "night_walk.dgpx.js", "fx_hit.dgpx.js", "fx_ring.dgpx.js"];

test("a sample of the examples with CRLF line endings (as Git on Windows may write them), built a second time, gives the same hashes", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "dgpx-crlf-"));
  cpSync(EXAMPLES, dir, { recursive: true });
  const files = readdirSync(dir);
  for (const name of SAMPLE) assert.ok(files.includes(name), `${name} is gone: choose another that does what it did`);
  const sample = [...SAMPLE];
  for (const f of files.filter((f) => f.endsWith(".dgpx.js") || f.endsWith(".hex"))) {
    const text = readFileSync(path.join(dir, f), "utf8");
    assert.ok(!text.includes("\r"), `${f} already has CR`);
    if (f.endsWith(".dgpx.js") && /`[^`]*\n[^`]*`/.test(text) && !sample.includes(f)) sample.push(f);
    writeFileSync(path.join(dir, f), text.replace(/\n/g, "\r\n"));
  }
  const golden = JSON.parse(readFileSync(GOLDEN, "utf8")) as Record<string, string>;
  const expected = Object.fromEntries(Object.entries(golden).filter(([k]) => sample.some((f) => k.startsWith(`asset ${f}:`) || k.startsWith(`file ${f}:`))));
  assert.ok(Object.keys(expected).length > 0, "no snapshot for the sample");
  const inSample = (f: string) => sample.includes(f);
  await hashExamples(dir, inSample, { here: true });
  assert.deepEqual(await hashExamples(dir, inSample, { here: true }), expected);
});
