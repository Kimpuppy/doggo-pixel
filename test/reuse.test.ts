// The workspace keeps loaded art between calls: the same art, with what it built, while its files are unchanged; a new one when
// the file or an include changed; a few files at most; art in use stays usable when let go and is freed when its last call is done
// (a freed art throws when it builds a function item).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { KEPT_ARTS, Workspace } from "../src/mcp/workspace.ts";

const art = (key: string) =>
  `format(1)\ninclude("kit.dgpx.js")\nsprite("dot", { w: 2, h: 2 }, px(0, 0, "${key}"))\n` +
  `anim("f", { w: 2, h: 2, frames: 2 }, (c) => c.rect(0, 0, 1, 1, "${key}"))\nanim("g", { w: 2, h: 2, frames: 2 }, (c) => c.rect(1, 1, 1, 1, "${key}"))\n`;
const freed = (a: { renderer: { build(name: string): unknown } }, name: string) => {
  try {
    a.renderer.build(name);
    return false;
  } catch {
    return true;
  }
};

function folder(): { root: string; write: (name: string, text: string) => void } {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-reuse-"));
  const write = (name: string, text: string) => writeFileSync(path.join(root, name), text);
  write("kit.dgpx.js", `format(1)\npal({ k: "#000000", g: "#88cc66" })\n`);
  write("a.dgpx.js", art("k"));
  return { root, write };
}

test("reuse: the same art and its built assets while nothing changed; a new one when the file or what it includes changed", async () => {
  const { root, write } = folder();
  const ws = new Workspace(root);
  try {
    const first = await ws.load("a.dgpx.js");
    const built = first.renderer.build("dot");
    first.release();
    const again = await ws.load("a.dgpx.js");
    assert.equal(again, first);
    assert.equal(again.renderer.build("dot"), built);
    again.release();
    // the file itself, as long as before: told by what it holds
    write("a.dgpx.js", art("g"));
    const changed = await ws.load("a.dgpx.js");
    assert.notEqual(changed, first);
    changed.release();
    // a file it includes
    write("kit.dgpx.js", `format(1)\npal({ k: "#111111", g: "#88cc66" })\n`);
    const kit = await ws.load("a.dgpx.js");
    assert.notEqual(kit, changed);
    kit.release();
  } finally {
    ws.free();
  }
});

test("reuse: a few files at most, none loaded with options of its own, and an art in use stays usable when let go", async () => {
  const { root, write } = folder();
  const ws = new Workspace(root);
  try {
    const names = Array.from({ length: KEPT_ARTS + 1 }, (_, i) => `f${i}.dgpx.js`);
    for (const n of names) write(n, art("k"));
    const firsts = [];
    for (const n of names) {
      const a = await ws.load(n);
      firsts.push(a);
      a.release();
    }
    // the first went when one more than the kept came; the last is still kept
    const oldest = await ws.load(names[0]);
    assert.notEqual(oldest, firsts[0]);
    oldest.release();
    const newest = await ws.load(names[names.length - 1]);
    assert.equal(newest, firsts[firsts.length - 1]);
    newest.release();
    // with options: its own each time
    const own = await ws.load("a.dgpx.js", { timeoutMs: 5000 });
    const other = await ws.load("a.dgpx.js", { timeoutMs: 5000 });
    assert.notEqual(own, other);
    own.release();
    other.release();
    // in use while its file changes: a new one for the next call; the one in use still builds until it is given back, then is freed
    const using = await ws.load("a.dgpx.js");
    write("a.dgpx.js", art("g"));
    const fresh = await ws.load("a.dgpx.js");
    assert.notEqual(fresh, using);
    assert.equal(freed(using, "f"), false);
    using.release();
    assert.equal(freed(using, "g"), true);
    fresh.release();
    assert.equal(freed(fresh, "f"), false);
    // two calls loading the same file at once: the last kept, the other freed when its call is done
    write("b.dgpx.js", art("k"));
    const [one, two] = await Promise.all([ws.load("b.dgpx.js"), ws.load("b.dgpx.js")]);
    assert.notEqual(one, two);
    one.release();
    two.release();
    const kept = await ws.load("b.dgpx.js");
    assert.ok(kept === one || kept === two);
    assert.equal(freed(kept === one ? two : one, "f"), true);
    kept.release();
  } finally {
    ws.free();
  }
});

test("reuse: dgpx_patch keeps the art it built from the edit, for the look after it and the next call", async () => {
  const { patchTool } = await import("../src/mcp/tools.ts");
  const { root } = folder();
  const ws = new Workspace(root);
  try {
    await patchTool(ws, { path: "a.dgpx.js", edits: [{ old: 'px(0, 0, "k")', new: 'px(1, 1, "k")' }] });
    // the next load is the art the patch built, every asset in it already built
    const after = await ws.load("a.dgpx.js");
    assert.deepEqual([...after.renderer.buildMs.keys()].sort(), ["dot", "f", "g"]);
    assert.equal(after.renderer.build("dot").frames[0].get(1, 1) !== 0, true);
    after.release();
    // a file it includes changed since: a new load
    writeFileSync(path.join(root, "kit.dgpx.js"), `format(1)\npal({ k: "#222222", g: "#88cc66" })\n`);
    const fresh = await ws.load("a.dgpx.js");
    assert.notEqual(fresh, after);
    assert.equal(fresh.renderer.buildMs.size, 0);
    fresh.release();
    // an edit that doesn't load is refused, keeps nothing and writes nothing
    await assert.rejects(patchTool(ws, { path: "a.dgpx.js", edits: [{ old: "sprite(", new: "sprit(" }] }));
    const same = await ws.load("a.dgpx.js");
    assert.equal(same, fresh);
    same.release();
  } finally {
    ws.free();
  }
});
