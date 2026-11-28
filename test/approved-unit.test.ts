// src/check/approved.ts by its own functions: frameChange clusters (via changesSinceApproved), colour, size and frame changes, their
// text, and the check's entries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { approvalsPath, approvedOn, changeText, changesSinceApproved, checkApproved, frameList, readApprovals, recordApproval, type Approval, type Approvals } from "../src/check/approved.ts";
import type { CheckReport } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

const ART = `format(1)
pal({ k: "#1a1424", w: "#f4ecd8", r: "#c03030" })
sprite("pic", \`
  kkkkkkkk
  k......k
  k..ww..k
  k......k
  kkkkkkkk\`)
anim("blink", { w: 2, h: 1, frames: 2 }, (c) => c.px(c.frame, 0, "r"))
`;
const NOW = ["kkkkkkkk", "k......k", "k..ww..k", "k......k", "kkkkkkkk"];
const AT = "2026-11-02T12:00:00.000Z";
const COLORS = { k: "#1a1424", w: "#f4ecd8", r: "#c03030" };

async function renderer() {
  const { project } = await load({ "art.dgpx.js": ART });
  return { project, r: new Renderer(project) };
}
const approval = (frames: Record<string, string[]>, more: Partial<Approval> = {}): Approval => ({ state: "approved", at: AT, w: 8, h: 5, frames, colors: { k: COLORS.k, w: COLORS.w }, ...more });
const approvals = (assets: Record<string, Approval>): Approvals => ({ format: 1, assets });
const emptyReport = (): CheckReport => ({ ok: true, errors: [], warnings: [], look: [], ran: [], notRun: [], measures: {} });

test("approved unit: approvalsPath, frameList and approvedOn", () => {
  assert.equal(approvalsPath("/a/hero.dgpx.js"), "/a/hero.approved.json");
  assert.equal(approvalsPath("/a/hero.DGPX.JS"), "/a/hero.approved.json");
  assert.equal(approvalsPath("/a/kit.js"), "/a/kit.approved.json");
  assert.equal(approvalsPath("/a/notes.txt"), "/a/notes.txt.approved.json");

  assert.equal(frameList([]), "");
  assert.equal(frameList([4]), "4");
  assert.equal(frameList([3, 0, 1, 2, 5]), "0-3,5");
  assert.equal(frameList([0, 2, 4]), "0,2,4");
  assert.equal(frameList([7, 8]), "7-8");
  assert.equal(frameList([10, 9, 2]), "2,9-10");
  // the list given is not sorted in place
  const given = [2, 1];
  frameList(given);
  assert.deepEqual(given, [2, 1]);

  // a day on this computer's clock: noon of a local day is that day everywhere
  assert.equal(approvedOn(new Date(2026, 0, 5, 12).toISOString()), "2026-01-05");
  assert.equal(approvedOn(new Date(2025, 11, 31, 12).toISOString()), "2025-12-31");
});

test("approved unit: readApprovals is none without a file and a read error for one that is not approvals", () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-approved-unit-"));
  const art = path.join(root, "a.dgpx.js");
  assert.equal(readApprovals(art), undefined);
  const kept = approvals({ pic: approval({ "0": NOW }) });
  writeFileSync(path.join(root, "a.approved.json"), JSON.stringify(kept));
  assert.deepEqual(readApprovals(art), kept);
  for (const [text, why] of [
    ["{", /^can't read the approvals 'a\.approved\.json': /],
    ['{"format":2,"assets":{}}', /^can't read the approvals 'a\.approved\.json': it is not \{ "format": 1, "assets": \{\.\.\.\} \}$/],
    ['{"format":1,"assets":null}', /it is not \{ "format": 1/],
    ["null", /it is not \{ "format": 1/],
  ] as const) {
    writeFileSync(path.join(root, "a.approved.json"), text);
    assert.throws(
      () => readApprovals(art),
      (e) => e instanceof DgpxError && e.code === "read" && why.test(e.message) && e.hint === "fix it, or move it away and approve again",
    );
  }
});

test("approved unit: a changed frame's px in clusters joined 8-way, the biggest first, each with a px drawn now when it has one", async () => {
  const { project, r } = await renderer();
  try {
    // the same rows: no change at all
    assert.deepEqual(changesSinceApproved(r, approvals({ pic: approval({ "0": NOW }) })), []);

    // six px differ: (1,1), (2,2) were w, now clear; (3,2), (4,2) were clear, now w; (5,3) was r, now clear; (7,0) was clear, now k
    const was = ["kkkkkkk.", "kw.....k", "k.w....k", "k....r.k", "kkkkkkkk"];
    const [change] = changesSinceApproved(r, approvals({ pic: approval({ "0": was }) }));
    assert.deepEqual([change.asset, change.gone, change.size, change.colors], ["pic", undefined, undefined, []]);
    assert.equal(change.frames.length, 1);
    const f = change.frames[0];
    assert.deepEqual([f.frame, f.gone, f.changed], [0, undefined, 6]);
    // (2,2), (3,2), (4,2) and (5,3) join through corners and sides: with (1,1) they are one cluster of five
    assert.deepEqual(f.clusters, [
      { x0: 1, y0: 1, x1: 5, y1: 3, cells: 5, at: [3, 2] },
      { x0: 7, y0: 0, x1: 7, y1: 0, cells: 1, at: [7, 0] },
    ]);

    // clusters of the same size: the upper first, then the one further left; a cluster with no px drawn now keeps its first px
    const ties = ["kkkkkkkk", "k.r..r.k", "k..ww..k", "kr.....k", "kkkkkkkk"];
    const tied = changesSinceApproved(r, approvals({ pic: approval({ "0": ties }) }))[0].frames[0];
    assert.deepEqual(
      tied.clusters.map((c) => [c.cells, c.x0, c.y0, c.at]),
      [
        [1, 2, 1, [2, 1]],
        [1, 5, 1, [5, 1]],
        [1, 1, 3, [1, 3]],
      ],
    );
    assert.equal(tied.changed, 3);

    // only: other assets are left out
    assert.deepEqual(changesSinceApproved(r, approvals({ pic: approval({ "0": was }) }), ["blink"]), []);
    assert.equal(changesSinceApproved(r, approvals({ pic: approval({ "0": was }) }), ["pic"]).length, 1);
  } finally {
    project.dispose();
  }
});

test("approved unit: gone assets and frames, another size, changed and lost colours", async () => {
  const { project, r } = await renderer();
  try {
    const blink = approval({ "0": ["r."], "1": [".r"], "4": [".."] }, { w: 2, h: 1, colors: { r: "#c03030" } });
    const all = changesSinceApproved(
      r,
      approvals({
        old: approval({ "0": NOW }),
        blink,
        pic: approval({ "0": NOW }, { w: 8, h: 6, colors: { k: "#000000", w: COLORS.w, z: "#123456" } }),
      }),
    );
    assert.deepEqual(all.map((c) => c.asset), ["old", "blink", "pic"]);
    assert.deepEqual([all[0].gone, all[0].frames, all[0].colors], [true, [], []]);
    // frames 0 and 1 are as approved; frame 4 is no longer there
    assert.deepEqual(all[1].frames, [{ frame: 4, gone: true, changed: 0, clusters: [] }]);
    assert.deepEqual([all[1].size, all[1].colors], [undefined, []]);
    // another size: frames are not compared; a key's colour changed, a key the palette lost has no `to`
    assert.deepEqual([all[2].size, all[2].frames], [[8, 5], []]);
    assert.deepEqual(all[2].colors, [
      { key: "k", from: "#000000", to: "#1a1424" },
      { key: "z", from: "#123456" },
    ]);

    // their text, with `where` making a location readable
    const day = approvedOn(AT);
    assert.equal(changeText(all[0], r), `'old' (approved ${day}) is no longer in the file`);
    assert.equal(changeText(all[1], r), `'blink' changed since approved ${day}: frame 4 is gone`);
    assert.equal(changeText(all[2], r), `'pic' changed since approved ${day}: it is 8x5 now, 8x6 when approved; colors: 'k' #000000 -> #1a1424, 'z' #123456 -> gone`);
    assert.equal(changeText({ ...all[0], approval: { ...all[0].approval, state: "tentative" } }, r), `'old' (tentative ${day}) is no longer in the file`);
  } finally {
    project.dispose();
  }
});

test("approved unit: changeText tells the three biggest clusters, what draws each now or that it was erased, and that there are more", async () => {
  const { project, r } = await renderer();
  try {
    // four clusters apart: (1,1) w erased, (3,2)-(4,2) clear drawn, (6,1) r erased, (6,3) r erased
    const was = ["kkkkkkkk", "kw....rk", "k......k", "k.....rk", "kkkkkkkk"];
    const [c] = changesSinceApproved(r, approvals({ pic: approval({ "0": was }) }));
    assert.deepEqual(c.frames[0].clusters.map((k) => k.cells), [2, 1, 1, 1]);
    const text = changeText(c, r, (loc) => `<${loc.split("/").pop()}>`);
    assert.match(
      text,
      /^'pic' changed since approved \d{4}-\d\d-\d\d: frame 0: 5 px changed, 2 at 3,2-4,2 \(drawn by <art\.dgpx\.js:3:7> grid\); 1 at 1,1-1,1 \(erased\); 1 at 6,1-6,1 \(erased\); more elsewhere$/,
    );
    // three clusters or fewer: nothing more to tell of
    const few = changesSinceApproved(r, approvals({ pic: approval({ "0": ["kkkkkkkk", "kw....rk", "k..ww..k", "k......k", "kkkkkkkk"] }) }))[0];
    assert.match(changeText(few, r), /: frame 0: 2 px changed, 1 at 1,1-1,1 \(erased\); 1 at 6,1-6,1 \(erased\)$/);
  } finally {
    project.dispose();
  }
});

test("approved unit: checkApproved warns of an approved asset's change, lists a tentative one's under LOOK, and says when it did not run", async () => {
  const { project, r } = await renderer();
  try {
    const none = emptyReport();
    checkApproved(none, r, undefined);
    assert.deepEqual([none.ran, none.notRun, none.ok], [[], [{ rule: "approved", reason: "nothing approved" }], true]);
    const other = emptyReport();
    checkApproved(other, r, approvals({ pic: approval({ "0": NOW }) }), ["blink"]);
    assert.deepEqual(other.notRun, [{ rule: "approved", reason: "nothing approved" }]);

    const same = emptyReport();
    checkApproved(same, r, approvals({ pic: approval({ "0": NOW }) }));
    assert.deepEqual([same.ran, same.notRun, same.warnings, same.look, same.ok], [["approved"], [], [], [], true]);

    const was = ["kkkkkkkk", "kw....rk", "k......k", "k.....rk", "kkkkkkkk"];
    const changed = emptyReport();
    checkApproved(changed, r, approvals({ pic: approval({ "0": was }), old: approval({ "0": NOW }) }), undefined, () => "here");
    assert.equal(changed.ok, false);
    assert.deepEqual(changed.warnings.map((w) => [w.rule, w.asset, w.frames]), [
      ["approved", "pic", [0]],
      ["approved", "old", undefined],
    ]);
    assert.match(changed.warnings[0].message, /2 at 3,2-4,2 \(drawn by here grid\)/);
    assert.ok(!("frames" in changed.warnings[1]));

    // tentative: a LOOK entry with the three biggest clusters' px, and the report stays ok
    const tentative = emptyReport();
    checkApproved(tentative, r, approvals({ pic: approval({ "0": was }, { state: "tentative" }) }));
    assert.deepEqual([tentative.ok, tentative.warnings], [true, []]);
    assert.deepEqual(tentative.look.map((l) => [l.rule, l.asset, l.frames, l.at]), [["approved", "pic", [0], [[3, 2], [1, 1], [6, 1]]]]);
    // warnings already there keep the report not ok
    const before = { ...emptyReport(), warnings: [{ rule: "approved" as const, asset: "x", message: "m" }] };
    checkApproved(before, r, approvals({ pic: approval({ "0": NOW }) }));
    assert.equal(before.ok, false);
  } finally {
    project.dispose();
  }
});

test("approved unit: recordApproval keeps an approval's other frames at the same size, drops them at another, and the colours used", async () => {
  const { project, r } = await renderer();
  try {
    const first = recordApproval(r, "blink", [1], "tentative");
    assert.deepEqual([first.dropped, first.approval.state, first.approval.w, first.approval.h], [0, "tentative", 2, 1]);
    assert.deepEqual([first.approval.frames, first.approval.colors], [{ "1": [".r"] }, { r: "#c03030" }]);
    assert.match(first.approval.at, /^\d{4}-\d\d-\d\dT/);
    // frame 0 added: frame 1 kept, in order
    const second = recordApproval(r, "blink", [0], "approved", { ...first.approval, frames: { "5": ["rr"], "1": ["kk"] } });
    assert.deepEqual([second.dropped, Object.keys(second.approval.frames), second.approval.frames["1"]], [0, ["0", "1", "5"], ["kk"]]);
    assert.deepEqual(second.approval.colors, { k: "#1a1424", r: "#c03030" });
    // another size before: its frames are dropped and counted
    const third = recordApproval(r, "blink", [0], "approved", { ...first.approval, w: 3, frames: { "1": ["..."], "2": ["..."] } });
    assert.deepEqual([third.dropped, third.approval.frames], [2, { "0": ["r."] }]);
  } finally {
    project.dispose();
  }
});
