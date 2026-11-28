// dgpx_approve: recorded frames stay the reference; dgpx_check warns where and what an approved one changes, dgpx_look marks it,
// and the command line check fails on it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { approveTool, checkTool, lookTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";

const ART = `format(1)
pal({ k: "#1a1424", w: "#f4ecd8", r: "#c03030" })
sprite("_gem", { w: 2, h: 2 }, rect(0, 0, 2, 2, "r"))
sprite("box", { w: 8, h: 8 }, rect(1, 1, 6, 6, "k"), rect(2, 2, 4, 4, "w"), stamp("_gem", 3, 3))
anim("blink", { w: 6, h: 6, frames: 2 }, (c) => [c.rect(0, 0, 6, 6, "k"), c.rect(1, 1, 4, 4, c.frame ? "r" : "w")])
`;

function workFolder() {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-approve-"));
  mkdirSync(path.join(root, "art"));
  const file = path.join(root, "art/a.dgpx.js");
  writeFileSync(file, ART);
  const edit = (from: string, to: string) => writeFileSync(file, readFileSync(file, "utf8").replace(from, to));
  return { root, ws: new Workspace(root), edit };
}

test("approve: recorded beside the art file; a change is a warning that says where and what draws it now", async () => {
  const { root, ws, edit } = workFolder();
  const said = await approveTool(ws, { path: "art/a.dgpx.js", assets: ["box", "blink"] });
  assert.match(said, /^box: frames 0 recorded as approved; approved now: frames 0 \(of 1\)$/m);
  assert.match(said, /^blink: frames 0-1 recorded as approved; approved now: frames 0-1 \(of 2\)$/m);
  assert.match(said, /^kept in art\/a\.approved\.json:/m);
  const kept = JSON.parse(readFileSync(path.join(root, "art/a.approved.json"), "utf8"));
  assert.deepEqual(kept.assets.blink.frames["1"], ["kkkkkk", "krrrrk", "krrrrk", "krrrrk", "krrrrk", "kkkkkk"]);
  assert.deepEqual(kept.assets.box.colors, { k: "#1a1424", w: "#f4ecd8", r: "#c03030" });

  // nothing changed yet: the rule ran and found nothing
  const clean = await checkTool(ws, { path: "art/a.dgpx.js" });
  assert.deepEqual([clean.ok, clean.warnings, clean.ran.includes("approved")], [true, [], true]);
  assert.match((await lookTool(ws, { path: "art/a.dgpx.js", assets: "box" })).text, /^vs approved: frames 0 as approved \d{4}-\d\d-\d\d$/m);

  // the gem stamped a pixel to the right: two columns of two changed, each told by what draws it now
  edit('stamp("_gem", 3, 3)', 'stamp("_gem", 4, 3)');
  const moved = await checkTool(ws, { path: "art/a.dgpx.js" });
  assert.equal(moved.ok, false);
  assert.equal(moved.warnings.length, 1);
  const w = moved.warnings[0];
  assert.deepEqual([w.rule, w.asset, w.frames], ["approved", "box", [0]]);
  assert.match(
    w.message,
    /^'box' changed since approved \d{4}-\d\d-\d\d: frame 0: 4 px changed, 2 at 2,2-2,3 \(drawn by art\/a\.dgpx\.js:4:58 rect\(2, 2, 4, 4, "w"\)\); 2 at 4,2-4,3 \(drawn by art\/a\.dgpx\.js:4:82 stamp\("_gem", 4, 3\)\)$/,
  );

  // dgpx_look says the same and marks it in a second image
  const look = await lookTool(ws, { path: "art/a.dgpx.js", assets: "box" });
  assert.equal(look.images.length, 2);
  assert.match(look.text, /^vs approved: 'box' changed since .*; the image after this asset's marks it: red changed, blue erased, green new, gray the same \(frames 0\)$/m);

  // a color of the palette changed: every approved asset using it says so
  edit("#f4ecd8", "#f0e8d0");
  const recolored = await checkTool(ws, { path: "art/a.dgpx.js" });
  assert.deepEqual(recolored.warnings.map((x) => x.asset), ["blink", "box"]);
  assert.match(recolored.warnings[0].message, /: colors: 'w' #f4ecd8 -> #f0e8d0$/);

  // the command line check is a regression check: it fails on it
  const cli = spawnSync(process.execPath, ["scripts/check.ts", path.join(root, "art/a.dgpx.js")], { encoding: "utf8" });
  assert.equal(cli.status, 1);
  assert.match(cli.stdout, /^WARN \[approved\] box frames 0: 'box' changed since/m);
});

test("approve: a tentative asset's change is a LOOK entry; draft drops frames, then the asset; gone and resized are told", async () => {
  const { root, ws, edit } = workFolder();
  await approveTool(ws, { path: "art/a.dgpx.js", assets: "blink", state: "tentative" });
  edit('c.frame ? "r" : "w"', 'c.frame ? "k" : "w"');
  const r = await checkTool(ws, { path: "art/a.dgpx.js" });
  assert.deepEqual([r.ok, r.warnings], [true, []]);
  assert.deepEqual(
    r.look.map((l) => [l.rule, l.asset]),
    [["approved", "blink"]],
  );
  assert.match(r.look[0].message, /^'blink' changed since tentative \d{4}-\d\d-\d\d: frame 1: 16 px changed, 16 at 1,1-4,4 \(drawn by art\/a\.dgpx\.js:5:\d+ rect\(1, 1, 4, 4, "k"\)\)$/);

  // draft: frame 1 first, then the rest; the asset's entry goes with its last frame
  assert.match(await approveTool(ws, { path: "art/a.dgpx.js", assets: "blink", frames: "1", state: "draft" }), /^blink: frames 1 dropped; frames 0 stay tentative$/m);
  assert.match(await approveTool(ws, { path: "art/a.dgpx.js", assets: "blink", state: "draft" }), /^blink: frames 0-1 dropped; nothing of it is approved now$/m);
  assert.deepEqual(JSON.parse(readFileSync(path.join(root, "art/a.approved.json"), "utf8")).assets, {});
  assert.ok(existsSync(path.join(root, "art/a.approved.json")));
  const none = await checkTool(ws, { path: "art/a.dgpx.js" });
  assert.deepEqual(none.notRun.find((n) => n.rule === "approved"), { rule: "approved", reason: "nothing approved (dgpx_approve)" });

  // an approved asset made bigger, another taken out of the file
  await approveTool(ws, { path: "art/a.dgpx.js", assets: ["box", "blink"] });
  edit('sprite("box", { w: 8, h: 8 }', 'sprite("box", { w: 9, h: 8 }');
  edit('anim("blink"', 'anim("blinked"');
  const after = await checkTool(ws, { path: "art/a.dgpx.js" });
  assert.deepEqual(
    after.warnings.map((x) => x.message.replace(/\d{4}-\d\d-\d\d/, "<day>")),
    ["'blink' (approved <day>) is no longer in the file", "'box' changed since approved <day>: it is 9x8 now, 8x8 when approved"],
  );
});
