// The server ends for new code once a source file in its folder changes and stays quiet, and only when no call is being answered.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { endOnChange } from "../src/mcp/reload.ts";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

test("reload: a changed source file ends it once quiet; art, output and a busy call don't", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "dgpx-reload-"));
  mkdirSync(path.join(dir, "render"));
  let busy = 0;
  let ended = 0;
  const stop = endOnChange(dir, () => busy, () => ended++, 60);
  try {
    // what isn't the engine's source changes nothing
    writeFileSync(path.join(dir, "notes.txt"), "x");
    writeFileSync(path.join(dir, "out.png"), "x");
    await wait(250);
    assert.equal(ended, 0);
    // a source file, in a folder below, while a call is being answered: it waits
    busy = 1;
    writeFileSync(path.join(dir, "render", "draw.ts"), "export {}\n");
    await wait(250);
    assert.equal(ended, 0);
    // the call done, it ends, and only once however many files changed
    writeFileSync(path.join(dir, "render", "more.ts"), "export {}\n");
    busy = 0;
    await wait(300);
    assert.equal(ended, 1);
    writeFileSync(path.join(dir, "render", "draw.ts"), "export const a = 1\n");
    await wait(250);
    assert.equal(ended, 1);
  } finally {
    stop();
  }
});
