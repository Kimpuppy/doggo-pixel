// Each finding, note and problem carries the values its message states as fields; every field is held to its message.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { exportArtFile } from "../src/app/export.ts";
import { checkApproved, recordApproval } from "../src/check/approved.ts";
import { checkArt, type CheckReport, wordsOnly } from "../src/check/check.ts";
import type { AssetDef } from "../src/core/model.ts";
import type { Told, Values } from "../src/core/values.ts";
import { lineageOf, writeHistory } from "../src/imaging/history.ts";
import { checkTool, exportTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { exportArt, type OutFile } from "../src/output/export.ts";
import { encodePng, encodeRgbaPng } from "../src/output/png.ts";
import { fileProblems, type Problem, sheetProblems, verifyFile, verifySheet } from "../src/output/roundtrip.ts";
import { packSheet, type SheetJson } from "../src/output/sheet.ts";
import { Renderer } from "../src/render/build.ts";
import { loadArt } from "../src/sandbox/loader.ts";
import { load } from "./helpers.ts";
import { inWorkers } from "./pool.ts";
import { SIDE_WORKERS } from "./reports.ts";

/** A finding as this test reads it: under which rule (or kind of note or problem), its message, and the values beside it. */
export interface Finding {
  rule: string;
  kind?: string;
  message: string;
  values?: Values;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const tenth = (v: number) => String(+v.toFixed(1));
const round = (v: number) => String(Math.round(v));

/** How a message writes a number, where it is not the number as it is: by "rule.name", or "rule/kind.name" for one kind of a rule. */
const FORMATS: Record<string, (v: number) => string> = {
  "ramp-gap.gap": (v) => v.toFixed(3),
  "fx-tail.share": pct,
  "noise.lone": pct,
  "banding.per1000": (v) => v.toFixed(1),
  "seam/jump.share": pct,
  "bend.deg": tenth,
  "bend.bones": tenth,
  "turn.deg": (v) => `${+v.toFixed(2)}°`,
  "expect/shows.min": pct,
  "expect/shows.shares": pct,
  "slow-build.ms": round,
  "slow-build.cpu": round,
  "slow-build.pace": (v) => v.toFixed(2),
  "slow-build.partMs": round,
};
/** Values a message says in words, or leaves to the rule's reason: not looked for. */
const IN_WORDS = new Set(["expect/cross.min", "expect/together.min"]);
/** Lists a message cuts short: how many of them it writes. */
const SHOWN: Record<string, number> = { "short-frame/shake-pieces.frameNos": 6 };

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whether a number as written stands in the text as a number of its own: no digit before it, none after it. */
const hasNumber = (text: string, written: string) => new RegExp(`(?<![\\d.])${escaped(written)}(?!\\d|\\.\\d)`).test(text);

/** What of a finding's values its message does not state as written; none when the fields and the words agree. */
function unstated(f: Finding): string[] {
  const out: string[] = [];
  for (const [name, value] of Object.entries(f.values ?? {})) {
    const key = [`${f.rule}/${f.kind}.${name}`, `${f.rule}.${name}`].find((k) => k in FORMATS || IN_WORDS.has(k) || k in SHOWN) ?? `${f.rule}.${name}`;
    if (IN_WORDS.has(key) || typeof value === "boolean") continue;
    const all = Array.isArray(value) ? value : [value];
    for (const v of all.slice(0, SHOWN[key] ?? all.length)) {
      const ok = typeof v === "number" ? hasNumber(f.message, (FORMATS[key] ?? String)(v)) : f.message.includes(v);
      if (!ok) out.push(`${f.rule}${f.kind ? `/${f.kind}` : ""}.${name} = ${JSON.stringify(v)} is not in: ${f.message}`);
    }
  }
  return out;
}

const findingsOf = (r: CheckReport): Finding[] => [...r.warnings, ...r.look].map((f) => ({ rule: f.rule, kind: f.kind, message: f.message, values: f.values }));
const told = (found: Finding[]) => [...new Set(found.filter((f) => f.values).map((f) => `${f.rule}${f.kind ? `/${f.kind}` : ""}`))].sort();

test("every example's check findings state their values in their messages", async () => {
  const files = readdirSync("examples").filter((f) => f.endsWith(".dgpx.js")).sort().map((f) => path.join("examples", f));
  const found = (await inWorkers<string, Finding[]>(new URL("./fields-worker.ts", import.meta.url), files, SIDE_WORKERS)).flat();
  assert.deepEqual(found.flatMap(unstated), []);
  // the rules the examples meet, each with values on every finding
  assert.deepEqual(told(found), ["banding", "jaggy", "knob", "l-corner", "noise", "open-outline/keys", "pivot-clear", "short-frame/shake-pieces", "track-rate"]);
  assert.equal(found.filter((f) => !f.values).length, 0, "an example's finding has no values");
});

const PAL = `format(1)
pal({ k: "#1a1424", d: "#1c1626", g: "#4c8a44", G: "#8ccf63", w: "#ffffff", b: "#705347", s: "#f9af7e" })
palettes({ dusk: { k: "#404040", d: "#414141", g: "#406080", G: "#203040", w: "#eeeeee", b: "#555555", s: "#999999" } })
ramps("kdgG")
`;

/** A report of the made-up art's assets (all of them when none are named). */
async function report(body: string, only?: string[], slow: [number, number, number] = [Infinity, 0, 1]): Promise<CheckReport> {
  const { project } = await load({ "art.dgpx.js": PAL + body });
  try {
    return checkArt(new Renderer(project), only, ...slow);
  } finally {
    project.dispose();
  }
}

// a body on two legs, as test/motion.test.ts has it; an arm that goes behind the body, as test/character-checks.test.ts
const FIG = `sprite("fig", \`
  .kkk.
  .kkk.
  .k.k.
  .k.k.\`)
split("fig", { base: "fig" }, { body: { rect: [0, 0, 5, 2] }, left: { rect: [0, 2, 2, 2] }, right: { rect: [2, 2, 3, 2] } })
sprite("pic", \`
  kkk....
  kGk.gg.
  kkk.gg.\`)
split("pic", { base: "pic" }, { arm: { rect: [4, 1, 2, 2] }, body: { rect: [0, 0, 3, 3] } })
sprite("pair", \`
  kkk..
  kGk..
  kkk..
  ..b..
  ..b..
  ..b..\`)
split("pair", { base: "pair" }, { body: { rect: [0, 0, 5, 3] }, leg: { rect: [0, 3, 5, 3], attach: "body", joint: [2.5, 3] } })
`;
const posed = (name: string, split: string, at: string, opts: string, ...offsets: string[]) => `anim("${name}", { ${opts} }, ${offsets.map((o) => `frame(pose("${split}", ${at}, ${o}))`).join(", ")})\n`;

test("made-up check cases: the rules the examples don't meet state their values in their messages", async () => {
  const found: Finding[] = [];
  // the file's ramp squeezed, in its palette and in another; frames alike; an effect cut off; a loop's jump; short frames; drawing lost
  found.push(
    ...findingsOf(
      await report(`anim("same", { w: 4, h: 4, frames: 3 }, rect(0, 0, 2, 2, "g"))
anim("stutter", { w: 4, h: 4 }, frame(px(0, 0, "g")), frame(px(0, 0, "g")), frame(px(1, 1, "g")), frame(px(0, 0, "g")))
fx("cut", { w: 8, h: 2, pivot: [0, 0], ms: [40, 40] }, (c) => c.rect(0, 0, 8 - c.frame * 2, 2, "g"))
anim("jump", { w: 12, h: 4, frames: 4 }, (c) => [c.rect(c.frame, 0, 4, 4, "g")])
anim("short", { w: 4, h: 4 }, frame({ ms: 5 }, px(0, 0, "g")), frame({ ms: 100 }, px(1, 0, "g")), frame({ ms: 8 }, px(2, 0, "g")))
sprite("lost", { w: 4, h: 4 }, rect(2, 2, 4, 4, "g"))
sprite("posts", { w: 18, h: 2, tile: "x" }, rect(0, 0, 18, 2, "g"), ...[0, 4, 8, 12, 16].map((x) => rect(x, 0, 1, 2, "k")))
sprite("halves", { w: 200, h: 6, tile: "x" }, rect(0, 0, 100, 6, "g"), rect(100, 0, 100, 6, "w"))
`),
    ),
  );
  // how tracks end, and a floor off the feet (the art of test/ending.test.ts and test/on-floor.test.ts)
  const parts = `anim("body", { w: 8, h: 8, frames: 3, fps: 25, loop: false }, (c) => [c.rect(0, 0, 2, 2 + c.frame, "k")])
anim("long", { w: 8, h: 8, frames: 5, fps: 25, loop: false }, (c) => [c.rect(6, 0, 1, 1 + c.frame, "k")])
fx("boom", { w: 8, h: 8, pivot: [4, 8], ms: [40, 40], hits: [{ frame: 0, shake: { amp: 1, ms: 40 } }] }, (c) => c.rect(4, 4, 2, c.frame ? 1 : 2, "g"))
fx("man", { w: 16, h: 16, pivot: [0, 0], ms: [100, 100], loop: true, figure: true }, (c) => c.rect(4 + c.frame, 2, 2, 7, "k"))
fx("ring", { w: 16, h: 16, pivot: [0, 0], ms: [40, 40] }, (c) => { c.onFloor(13); c.ellipse(8, 13, 4, 1, "g") })
anim("left", { tracks: ["boom"] })
anim("hits", { tracks: ["body", { asset: "boom", as: "w" }] })
anim("gone", { tracks: [{ asset: "body", until: 80 }, "long"] })
anim("floor", { loop: false, tracks: [{ asset: "man", until: 200 }, "ring"] })
`;
  found.push(...findingsOf(await report(parts, ["left", "hits", "gone", "floor"])));
  // what expect() holds an anim to, and what a pose() shows that the rest pose hides
  const poses =
    FIG +
    posed("shuffle", "fig", "2, 2", "w: 5, h: 4", "{}", "{ left: [1, 0] }") +
    posed("hop", "fig", "2, 2", "w: 5, h: 4", "{}", "{ left: [0, -1], right: [0, -1] }", "{ body: [0, -2] }") +
    `anim("mixed", { w: 5, h: 4 }, frame(pose("fig", 2, 2)), frame(px(0, 0, "k")))\n` +
    posed("hidden", "pic", "3, 1", "w: 7, h: 3, frames: 2, loop: false", "", "{ arm: [-3, 0] }").replace(', ))', "))") +
    posed("alone", "pair", "3, 4", "w: 7, h: 9, frames: 3, loop: false", "{ leg: [0, 0, 90] }", "{ leg: [0, 0, 45] }", "{}") +
    `expect("shuffle", "cross", "left", "right")
expect("hop", "ground", ["left", "right"])
expect("hop", "steady", "body", 1)
expect("mixed", "steady", "body")
expect("hidden", "shows", "arm")
expect("hidden", "shows", "arm", 2)
expect("alone", "together", "leg", "body")
`;
  found.push(...findingsOf(await report(poses, ["shuffle", "hop", "mixed", "hidden", "alone"])));
  // an asset over the limit by itself, at another pace than the machine's usual: every build is over -1 ms
  found.push(...findingsOf(await report(`sprite("slow", { w: 4, h: 4 }, rect(0, 0, 4, 4, "g"))\nsprite("slower", { w: 4, h: 4 }, rect(0, 0, 4, 4, "k"))\n`, undefined, [-1, 0, 2])).filter((f) => f.rule === "slow-build"));

  assert.deepEqual(found.flatMap(unstated), []);
  for (const want of [
    "ramp-gap",
    "duplicate-frame/all-same",
    "duplicate-frame/in-a-row",
    "fx-tail",
    "loop-seam",
    "short-frame/frames",
    "clipped",
    "seam/rhythm",
    "seam/jump",
    "fx-left",
    "lost-hits",
    "cut-track",
    "floor-line",
    "expect/cross",
    "expect/ground",
    "expect/steady",
    "expect/no-pose",
    "expect/shows",
    "expect/args",
    "expect/together",
    "turn",
    "slow-build/asset",
  ]) {
    assert.ok(told(found).includes(want), `no ${want} finding with values among ${told(found).join(", ")}`);
  }
  // the palette a squeezed ramp is in, and what slow-build adds at another pace
  assert.ok(found.some((f) => f.rule === "ramp-gap" && f.values?.palette === "dusk") && found.some((f) => f.rule === "ramp-gap" && !("palette" in f.values!)));
  assert.ok(found.some((f) => f.rule === "slow-build" && f.values?.pace === 2 && typeof f.values.first === "string"));
  // a finding by its words alone is the finding of before
  const some = found.find((f) => f.rule === "fx-tail")!;
  assert.deepEqual(wordsOnly(some), { rule: "fx-tail", message: some.message });
});

// figures of the pose tests: a head over a body with an arm (test/pose.test.ts), a body on one leg of rods 3 px wide
// (test/character-checks.test.ts) and 1 px wide with a plate over the shin (test/skeleton.test.ts)
const POSE_PAL = `format(1)
pal({ k: "#1a1424", s: "#f4c8a0", r: "#c03030", b: "#3050c0", n: "#e09070", G: "#f4c66f", W: "#fff3d9" })
`;
const HEADED = `sprite("fig", \`
  ...kkk...
  ..ksssk..
  ..ksssk..
  ...ksk...
  .kkrrrkk.
  kbkrrrk..
  kbkrrrk..
  .kkrrrk..
  ..kkkkk..\`)
split("fig", { base: "fig", under: 2, line: "k" }, { body: [[4, 6]], arm: { seeds: [[1, 6]], attach: "body" }, head: { seeds: [[4, 1]], attach: "body", beneath: "neck" } })
sprite("neck", { w: 9, h: 9 }, grid(3, 3, "knk"))
split("bare", { base: "fig" }, { body: [[4, 6]], arm: { seeds: [[1, 6]], attach: "body" } })
anim("lifted", { w: 9, h: 9, frames: 2 }, frame(pose("fig", 4, 4, { head: [0, -1] })), frame(pose("fig", 4, 4, { head: [0, -2] })))
anim("off", { w: 9, h: 9, frames: 2 }, frame(pose("bare", 4, 4, { arm: [-1, 0] })), frame(pose("fig", 4, 4, { arm: [-1, 0] })))
`;
const LEGGED = (name: string, shinRows: string, thigh: string, shin: string, extra: string) => `sprite("${name}", \`
  ...kkkkk...
  ...kGGGk...
  ...kGGGk...
  ...kkkkk...
  .....b.....
  .....b.....
  .....b.....
  .....b.....
${shinRows}
  ....kkkk...
  ....kWWk...\`)
split("${name}", { base: "${name}", line: "k" }, {
  thigh: { rect: [0, 4, 11, 4], attach: "body", joint: [5.5, 4], rod: ${thigh} },
  shin: { rect: [0, 8, 11, 4], attach: "thigh", joint: ${shin} },
  boot: { rect: [0, 12, 11, 2], attach: "shin", joint: [5.5, 12] },
  body: { rect: [0, 0, 11, 4] },${extra}
})
`;
const SHIN = "  .....s.....\n  .....s.....\n  .....s.....\n  .....s.....";
const POSED =
  HEADED +
  LEGGED("oneway", SHIN, `{ width: 3, keys: "b" }`, `[6.5, 8], rod: { width: 3, keys: "s" }, bend: "oneway"`, "") +
  LEGGED("wide", SHIN, `{ width: 3, keys: "b" }`, `[5.5, 8], rod: { width: 3, keys: "s" }`, "") +
  LEGGED("plated", "  ...rrrrr...\n  ...rrrrr...\n  ...rrrrr...\n  .....s.....", `{ width: 1 }`, `[5.5, 8], rod: { width: 1, keys: "s" }, bend: [0, 150]`, `\n  plate: { rect: [3, 8, 5, 3], keys: "r" },`) +
  `sprite("back", { w: 11, h: 14 }, pose("oneway", 5, 7, { shin: [0, 0, -40] }))
sprite("clump", { w: 11, h: 14 }, pose("wide", 5, 7, { thigh: [0, 0, -30], shin: [0, 0, 60] }))
sprite("sliver", { w: 11, h: 14 }, pose("plated", 5, 7, { body: [0, 0] }))
`;

test("made-up pose cases: what a pose() shows, leaves floating, bends, leaves out and turns states its values in its message", async () => {
  const { project } = await load({ "art.dgpx.js": POSE_PAL + POSED });
  try {
    const found = findingsOf(checkArt(new Renderer(project), ["lifted", "off", "back", "clump", "sliver"], Infinity));
    assert.deepEqual(found.flatMap(unstated), []);
    for (const want of ["revealed", "detached", "bend", "rod", "line-clump", "turn"]) assert.ok(told(found).includes(want), `no ${want} finding with values among ${told(found).join(", ")}`);
    const bend = found.find((f) => f.rule === "bend")!;
    assert.deepEqual([bend.values!.layer, bend.values!.parent, bend.values!.min, bend.values!.max, tenth(bend.values!.deg as number)], ["shin", "thigh", 0, 180, "-11.9"]);
    assert.deepEqual(found.find((f) => f.rule === "rod")!.values, { frame: 0, split: "plated", layer: "shin", shown: 1, px: 4 });
  } finally {
    project.dispose();
  }
});

test("approved: a change's values are the day, the state and the px of each frame its message tells", async () => {
  const art = (key: string) => `sprite("pic", { w: 6, h: 4 }, rect(1, 1, 3, 2, "${key}"))\nanim("blink", { w: 4, h: 4 }, frame(px(0, 0, "${key}")), frame(px(1, 1, "g")))\n`;
  const before = await load({ "art.dgpx.js": PAL + art("g") });
  const r0 = new Renderer(before.project);
  const assets = { pic: recordApproval(r0, "pic", [0], "approved").approval, blink: recordApproval(r0, "blink", [0, 1], "tentative").approval, old: recordApproval(r0, "pic", [0], "approved").approval };
  before.project.dispose();
  const after = await load({ "art.dgpx.js": PAL + art("k") });
  try {
    const r: CheckReport = { ok: true, errors: [], warnings: [], look: [], ran: [], notRun: [], measures: {} };
    checkApproved(r, new Renderer(after.project), { format: 1, assets });
    const found = findingsOf(r);
    assert.deepEqual(found.flatMap(unstated), []);
    assert.deepEqual(told(found), ["approved/changed", "approved/gone"]);
    const pic = r.warnings.find((w) => w.asset === "pic")!;
    assert.deepEqual([pic.values!.state, pic.values!.frameNos, pic.values!.px], ["approved", [0], [6]]);
    assert.deepEqual(r.look.map((l) => [l.asset, l.values!.state, l.values!.frameNos, l.values!.px]), [["blink", "tentative", [0], [1]]]);
  } finally {
    after.project.dispose();
  }
});

/** Whether each part of a note states its values in the note, as the check's findings do. */
const notedIn = (note: string, noted: Told[] | undefined) => (noted ?? []).flatMap((n) => unstated({ rule: n.kind, message: note, values: n.values }));

const EXPORTED = `sprite("ok", { w: 4, h: 4 }, rect(0, 0, 4, 4, "g"))
sprite("wide", { w: 200, h: 2 }, rect(0, 0, 200, 2, "g"))
anim("blink", { w: 6, h: 6, loop: false, hits: [{ frame: 1, freeze: 35, shake: { amp: 2, ms: 80 } }] }, frame({ ms: 35 }, rect(1, 1, 4, 4, "g")), frame({ ms: 35 }, rect(1, 1, 4, 4, "G")), frame({ ms: 100 }))
anim("walk", { w: 4, h: 4 }, frame({ ms: 35 }, rect(0, 0, 4, 4, "k")), frame({ ms: 35 }, rect(1, 1, 2, 2, "g")), frame({ ms: 35 }, rect(0, 0, 4, 4, "G")), frame({ ms: 35 }, px(0, 0, "g")))
fx("spark", { w: 4, h: 4, pivot: [0, 0], ms: [40, 40] }, (c) => c.px(c.frame, 0, "G"))
sheet("s", ["ok", "walk"])
`;

test("export: each part of a file's note is told with its values, and the folder's warnings with theirs; the tool's answer has the words alone", async () => {
  const { project } = await load({ "art.dgpx.js": PAL + EXPORTED });
  try {
    const files = exportArt(new Renderer(project), { targets: ["png", "gif", "share"], share: 32 });
    const noted = files.filter((f) => f.note);
    assert.deepEqual(noted.flatMap((f) => notedIn(f.note!, f.noted)), []);
    assert.deepEqual(
      noted.map((f) => [f.path, f.noted?.map((n) => n.kind)]),
      [
        ["share/wide.png", ["share-scale"]],
        ["assets/blink.gif", ["gif-hits", "gif-times"]],
        ["assets/walk.gif", ["gif-times"]],
      ],
    );
    const by = (p: string) => files.find((f) => f.path === p)!.noted!;
    assert.deepEqual(by("share/wide.png")[0].values, { scale: 20, asked: 32, w: 6400, h: 64, max: 4096 });
    assert.deepEqual(by("assets/blink.gif"), [{ kind: "gif-hits", values: { margin: 2 } }, { kind: "gif-times", values: { ms: [35], stored: [40], loop: 710, drawn: 705 } }]);
    assert.deepEqual(by("assets/walk.gif")[0].values, { ms: [35, 35], stored: [40, 30], loop: 140, drawn: 140 });
    // a file with no note has no parts
    assert.ok(files.filter((f) => !f.note).every((f) => f.noted === undefined));
    // the share GIF alone tells the times too, after its scale
    const alone = exportArt(new Renderer(project), { targets: ["share"], share: 32, only: ["blink"] }).find((f) => f.path === "share/blink.gif")!;
    assert.deepEqual(alone.noted!.map((n) => n.kind), ["gif-hits", "gif-times"]);
    assert.deepEqual(notedIn(alone.note!, alone.noted), []);
  } finally {
    project.dispose();
  }

  // through the task: the folder's warnings, each one part; and the tool's answer of the same export, the words alone
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-fields-"));
  mkdirSync(path.join(root, "art"));
  writeFileSync(path.join(root, "art/a.dgpx.js"), PAL + EXPORTED);
  writeFileSync(path.join(root, "art/b.dgpx.js"), PAL + EXPORTED);
  const ws = new Workspace(root);
  await exportArtFile(ws, { path: "art/b.dgpx.js", assets: ["ok"], targets: ["png"], outDir: "out" });
  writeFileSync(path.join(root, "out/stray.txt"), "left here");
  const input = { path: "art/a.dgpx.js", targets: ["png", "gif", "share", "normal"] as OutFile["target"][], outDir: "out", share: 32 };
  const r = await exportArtFile(ws, input);
  assert.deepEqual(r.warnings.flatMap((w) => notedIn(w.message, w.noted)), []);
  assert.deepEqual(r.warnings.map((w) => w.noted?.map((n) => n.kind).join("+")), ["share-scale", "gif-hits+gif-times", "gif-times", "no-normal", "unlisted", "taken"]);
  assert.deepEqual(r.warnings.at(-1)!.noted![0].values, { art: "art/b.dgpx.js", files: 1, paths: ["assets/ok.png"] });
  const answer = await exportTool(ws, input);
  assert.deepEqual(answer.warnings.map((w) => Object.keys(w)), answer.warnings.map(() => ["path", "message"]));
  // (the second export takes no file over: the first did)
  assert.deepEqual(answer.warnings.map((w) => w.message), r.warnings.slice(0, -1).map((w) => w.message));
  ws.free();
});

/** Whether each problem states its values in its message. */
const problemsIn = (problems: Problem[]) => problems.flatMap((p) => unstated({ rule: p.kind, message: p.message, values: p.values }));

test("verify: each problem of a written file has its kind and values, and verifyFile and verifySheet give the same messages in the same order", async () => {
  const { project } = await load({ "art.dgpx.js": PAL + EXPORTED });
  try {
    const r = new Renderer(project);
    const files = exportArt(r, { targets: ["png", "gif", "aseprite", "normal", "sheet", "share"], only: ["walk", "ok", "s"] });
    const byPath = new Map(files.map((f) => [f.path, f.bytes]));
    const file = (p: string) => files.find((f) => f.path === p)!;
    const both = (f: OutFile, bytes: Uint8Array) => {
      const problems = fileProblems(r, f, bytes, (p) => byPath.get(p), {});
      assert.deepEqual(verifyFile(r, f, bytes, (p) => byPath.get(p), {}), problems.map((p) => p.message), f.path);
      return problems;
    };
    for (const f of files) assert.deepEqual(both(f, f.bytes), [], f.path);

    const found: Problem[] = [];
    found.push(...both(file("assets/walk.png"), new Uint8Array([1, 2, 3])));
    const gif = file("assets/walk.gif").bytes.slice();
    const at = gif.findIndex((v, i) => v === 0x21 && gif[i + 1] === 0xf9);
    gif[at + 4] = 9;
    found.push(...both(file("assets/walk.gif"), gif));
    const ase = file("assets/walk.aseprite").bytes.slice();
    ase[128 + 8] = 99;
    found.push(...both(file("assets/walk.aseprite"), ase));
    found.push(...both(file("assets/walk.normal.png"), encodeRgbaPng(16, 4, new Uint8Array(16 * 4 * 4).fill(255))));
    found.push(...both(file("assets/ok.png"), encodeRgbaPng(5, 4, new Uint8Array(5 * 4 * 4))));
    found.push(...both(file("assets/ok.png"), encodeRgbaPng(4, 4, new Uint8Array(4 * 4 * 4))));
    const json = JSON.parse(new TextDecoder().decode(file("s.dgpxsheet.json").bytes));
    json.frames[0].pivot.y = 0.25;
    json.frames[1].ms = 50;
    json.animations[0].loop = false;
    json.ppu = 0;
    found.push(...both(file("s.dgpxsheet.json"), new TextEncoder().encode(JSON.stringify(json))));
    assert.deepEqual(problemsIn(found), []);
    assert.deepEqual(
      found.map((p) => [p.kind, p.values]),
      [
        ["unreadable", undefined],
        ["ms", { frame: 0, ms: 90, wantMs: 40 }],
        ["ms", { frame: 0, ms: 99, wantMs: 35 }],
        ["pixels", { px: 27 }],
        ["size", { w: 5, h: 4, wantW: 4, wantH: 4 }],
        ["pixels", { px: 16 }],
        ["ppu", { ppu: 0 }],
        ["pivot", { cell: "ok", x: 0.5, y: 0.25, wantX: 0.5, wantY: 0.5 }],
        ["ms", { cell: "walk/0", ms: 50, wantMs: 35 }],
        ["anim-play", { asset: "walk", fps: 8, loop: false, dir: "forward", wantFps: 8, wantLoop: true, wantDir: "forward" }],
      ],
    );

    // the sheet by itself: a pixel moved, a sheet the art file hasn't got
    const { image, json: packed } = packSheet(project.sheets.get("s")!, r, 32);
    const colors = r.colors();
    const moved = image.clone();
    moved.set(packed.frames[0].x + 1, packed.frames[0].y + 1, 0);
    for (const [name, png] of [["s", encodePng(moved, colors)], ["none", encodePng(image, colors)]] as const) {
      const problems = sheetProblems(r, name, packed, png);
      assert.deepEqual(verifySheet(r, name, packed, png), problems.map((p) => p.message));
      assert.deepEqual(problemsIn(problems), []);
      assert.deepEqual(problems.map((p) => [p.kind, p.values]), name === "s" ? [["pixels", { cell: "ok", px: 1, frame: 0 }]] : [["no-sheet", { sheet: "none" }]]);
    }
  } finally {
    project.dispose();
  }
});

// the export's art, with walk2 (walk's size, times and keys, other px) and a scene kept as cues in a sheet of its own (the parts
// of test/fx-cues.test.ts)
const VERIFIED =
  EXPORTED +
  `anim("walk2", { w: 4, h: 4 }, frame({ ms: 35 }, rect(0, 0, 4, 4, "k")), frame({ ms: 35 }, rect(0, 0, 2, 2, "g")), frame({ ms: 35 }, rect(0, 0, 4, 4, "G")), frame({ ms: 35 }, px(1, 1, "g")))
anim("tbody", { w: 5, h: 3, pivot: "bottom", loop: false }, frame({ ms: 100 }, px(1, 1, "k")), frame({ ms: 60 }, px(2, 1, "k")), frame({ ms: 40 }, px(3, 1, "k")))
fx("tspark", { w: 3, h: 3, pivot: [1, 1], ms: [40, 40] }, frame(px(1, 1, "g")), frame(px(0, 0, "g")))
anim("t", { w: 5, h: 3, pivot: [2, 2], tracks: [{ asset: "tspark", at: 100, x: 3, y: 1 }, "tbody"] })
sheet("cut", ["t"], { tracksOnly: true })
`;

test("verify kinds: each kind of problem a written file can have states its values in its message", async () => {
  const { project } = await load({ "art.dgpx.js": PAL + VERIFIED });
  try {
    const r = new Renderer(project);
    const files = exportArt(r, { targets: ["png", "gif", "aseprite", "normal", "sheet", "share"], only: ["walk", "walk2", "blink", "spark", "s", "cut"] });
    const byPath = new Map(files.map((f) => [f.path, f.bytes]));
    const file = (p: string) => files.find((f) => f.path === p)!;
    const found: Problem[] = [];
    /** The problems of a file read back as `bytes`; verifyFile gives their messages. */
    const read = (p: string, bytes: Uint8Array, others: (q: string) => Uint8Array | undefined = (q) => byPath.get(q)) => {
      const problems = fileProblems(r, file(p), bytes, others, {});
      assert.deepEqual(verifyFile(r, file(p), bytes, others, {}), problems.map((x) => x.message), p);
      found.push(...problems);
      return problems.map((x) => x.kind);
    };
    for (const f of files) assert.deepEqual(read(f.path, f.bytes), [], f.path);
    /** A sheet's JSON as `edit` leaves it, read back. */
    const sheet = (name: string, edit: (j: SheetJson) => void) => {
      const j = JSON.parse(new TextDecoder().decode(file(`${name}.dgpxsheet.json`).bytes)) as SheetJson;
      edit(j);
      return read(`${name}.dgpxsheet.json`, new TextEncoder().encode(JSON.stringify(j)));
    };
    const walk = (j: SheetJson) => j.animations.find((a) => a.name === "walk")!;
    assert.deepEqual(sheet("s", (j) => ((j as { version: number }).version = 2)), ["version"]);
    assert.deepEqual(sheet("s", (j) => (j.size.w += 1)), ["size"]);
    assert.deepEqual(sheet("s", (j) => (j.frames[0].name = "nope")), ["frame-names"]);
    assert.deepEqual(sheet("s", (j) => (j.frames[0].w = 3)), ["cell-size"]);
    assert.deepEqual(sheet("s", (j) => (j.frames[0].points = { hand: [1, 2] })), ["points"]);
    assert.deepEqual(sheet("s", (j) => (j.animations = [])), ["anim-missing", "anim-count"]);
    assert.deepEqual(sheet("s", (j) => walk(j).frames.reverse()), ["anim-frames"]);
    assert.deepEqual(sheet("s", (j) => (walk(j).hits = [{ at: 0, freeze: 10 }] as SheetJson["animations"][number]["hits"])), ["anim-hits"]);
    assert.deepEqual(sheet("s", (j) => (walk(j).marks = { step: { frame: 0, at: 0 } })), ["anim-marks"]);
    assert.deepEqual(sheet("s", (j) => (walk(j).next = "ok")), ["anim-next"]);
    assert.deepEqual(sheet("s", (j) => (walk(j).move = [0, 1])), ["anim-move"]);
    assert.deepEqual(sheet("s", (j) => j.animations.push({ ...walk(j), name: "extra" })), ["anim-count"]);
    const t = (j: SheetJson) => j.animations.find((a) => a.name === "t")!;
    assert.deepEqual(sheet("cut", (j) => delete t(j).cues), ["cues-missing"]);
    assert.deepEqual(sheet("cut", (j) => (t(j).ms = 999)), ["anim-ms"]);
    assert.deepEqual(sheet("cut", (j) => (t(j).cues![0].x += 1)), ["cues", "cue-pixels", "cue-pixels", "cue-pixels"]);
    // a sheet whose PNG was not written
    assert.deepEqual(read("s.dgpxsheet.json", file("s.dgpxsheet.json").bytes, () => undefined), ["png-missing"]);
    // a normal map and a share copy of other sizes
    assert.deepEqual(read("assets/walk.normal.png", encodeRgbaPng(3, 4, new Uint8Array(3 * 4 * 4))), ["size"]);
    assert.deepEqual(read("share/walk.png", encodeRgbaPng(5, 4, new Uint8Array(5 * 4 * 4))), ["size"]);
    // GIFs: of another size, of fewer frames, not looping, with other px
    assert.deepEqual(read("assets/walk.gif", file("assets/blink.gif").bytes), ["size"]);
    assert.deepEqual(read("assets/walk.gif", file("assets/spark.gif").bytes), ["frames"]);
    const gif = file("assets/walk.gif").bytes.slice();
    gif[new TextDecoder("latin1").decode(gif).indexOf("NETSCAPE")] = 0x4d;
    assert.deepEqual(read("assets/walk.gif", gif), ["no-loop"]);
    assert.deepEqual(read("assets/walk.gif", file("assets/walk2.gif").bytes), ["pixels", "pixels"]);
    // a GIF right the first time round its loop and not the second: its frame 1 kept where it was restored to clear, so the next
    // time frame 0 is drawn on what it left (and frame 2 on it the first time too)
    const kept = file("assets/spark.gif").bytes.slice();
    const controls = [...kept.keys()].filter((i) => kept[i] === 0x21 && kept[i + 1] === 0xf9 && kept[i + 2] === 0x04);
    kept[controls[1] + 3] = (1 << 2) | 1;
    assert.deepEqual(read("assets/spark.gif", kept), ["pixels", "pixels"]);
    assert.deepEqual(found.slice(-2).map((p) => [p.message, p.values]), [
      ["frame 0: 1 px differ the second time round from the asset's", { frame: 0, px: 1, secondRound: true }],
      ["frame 2: 1 px differ from the asset's", { frame: 2, px: 1, secondRound: false }],
    ]);
    // .aseprite: another width, a palette colour changed, another anim's frames and tag
    const wide = file("assets/walk.aseprite").bytes.slice();
    wide[8] = 5;
    assert.deepEqual(read("assets/walk.aseprite", wide), ["size"]);
    const recoloured = file("assets/walk.aseprite").bytes.slice();
    const g = [0x4c, 0x8a, 0x44, 0xff];
    const at = recoloured.findIndex((_, i) => g.every((v, k) => recoloured[i + k] === v));
    recoloured[at] = 0x4d;
    assert.deepEqual(read("assets/walk.aseprite", recoloured), ["palette"]);
    assert.deepEqual(read("assets/walk.aseprite", file("assets/walk2.aseprite").bytes), ["pixels", "pixels", "tag"]);

    assert.deepEqual(problemsIn(found), []);
    assert.deepEqual(found.find((p) => p.kind === "tag")!.values, { asset: "walk", frames: [0, 3] });
    // the kinds met here (unreadable, no-sheet, ppu, pivot, ms and anim-play: the test before), each with values where its message
    // states any
    const kinds = [...new Set(found.map((p) => p.kind))].sort();
    assert.deepEqual(kinds, [
      "anim-count", "anim-frames", "anim-hits", "anim-marks", "anim-missing", "anim-move", "anim-ms", "anim-next", "cell-size", "cue-pixels", "cues", "cues-missing",
      "frame-names", "frames", "no-loop", "palette", "pixels", "png-missing", "points", "size", "tag", "version",
    ]);
    assert.ok(found.filter((p) => !["no-loop", "png-missing"].includes(p.kind)).every((p) => p.values), "a problem with no values");
  } finally {
    project.dispose();
  }
});

test("slow-build: a scene over the limit with all it uses states its values in its message, at the usual pace and at another", async () => {
  // five parts, each under the limit by itself, the scene over four times it with them (test/slow-build.test.ts sets the times)
  const parts = [0, 1, 2, 3, 4].map((i) => `anim("p${i}", { w: 4, h: 4, frames: 2, fps: 25, loop: false }, (c) => c.px(c.frame, ${i % 4}, "g"))\n`).join("");
  const { project } = await load({ "art.dgpx.js": PAL + parts + `anim("s", { tracks: ["p0", "p1", "p2", "p3", "p4"] })\n` });
  try {
    const r = new Renderer(project);
    r.build("s");
    const scene = (each: number, pace: number) => {
      for (let i = 0; i < 5; i++) r.buildMs.set(`p${i}`, each - i);
      r.buildMs.set("s", 10);
      return findingsOf(checkArt(r, ["s"], 100, 0, pace)).filter((f) => f.rule === "slow-build");
    };
    const usual = scene(90, 1);
    assert.deepEqual(usual.map((f) => f.kind), ["tracks"]);
    assert.deepEqual(usual[0].values, { ms: 450, builds: 1, max: 400, parts: ["p0", "p1", "p2"], partMs: [90, 89, 88] });
    // twice as slow now: 190 ms of CPU a part is 95 at the usual pace
    const slower = scene(190, 2);
    assert.deepEqual(slower.map((f) => f.kind), ["tracks"]);
    assert.deepEqual(slower[0].values, { ms: 475, builds: 1, max: 400, cpu: 950, pace: 2, parts: ["p0", "p1", "p2"], partMs: [95, 94.5, 94] });
    assert.deepEqual([...usual, ...slower].flatMap(unstated), []);
  } finally {
    project.dispose();
  }
});

test("lineage: the engine's fixes are told in words and by the numbers the words are made from; none when it fixed nothing", () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-fields-part-"));
  const part = path.join(root, "cut.png");
  const asset: AssetDef = { kind: "sprite", name: "cut", opts: { png: "cut.png" }, items: [], loc: { file: path.join(root, "art.dgpx.js").replace(/\\/g, "/"), line: 1, col: 1 } };
  const story = () => lineageOf(asset, [0x1a1424ff], ["k"], (abs) => path.relative(root, abs))!;
  const imported = { at: new Date(2026, 10, 2, 12).toISOString(), method: "grid", size: [1, 1] as [number, number] };
  writeHistory(part, { format: 1, image: "gen/a-1.png", imported: { ...imported, shrunkFrom: [12, 8], dotsKept: [[1, 1], [0, 0], [2, 2]], groundCleared: 7, baseKeys: 4, baseMaterials: 5, reducedTo: 6 }, keys: ["k"] });
  const all = story();
  assert.deepEqual(all.fixes, { shrunkFrom: [12, 8], dotsKept: 3, groundCleared: 7, baseKeys: 4, baseMaterials: 5, reducedTo: 6 });
  // each number is in the words, in the order of the words
  const words = all.engine.join(", ");
  const numbers = [all.fixes!.shrunkFrom!.join("x"), ...[all.fixes!.dotsKept, all.fixes!.groundCleared, all.fixes!.baseKeys, all.fixes!.baseMaterials, all.fixes!.reducedTo].map(String)];
  let from = 0;
  for (const n of numbers) {
    const at = words.indexOf(n, from);
    assert.ok(at >= 0 && hasNumber(words.slice(from), n), `${n} is not in: ${words}`);
    from = at + n.length;
  }
  // what the words leave out is left out of the numbers
  writeHistory(part, { format: 1, image: "gen/a-1.png", imported: { ...imported, shrunkFrom: [6, 4], groundCleared: 0, baseKeys: 2 }, keys: ["k"] });
  assert.deepEqual([story().engine, story().fixes], [["shrunk from 6x4", "2 cells took the base's key"], { shrunkFrom: [6, 4], baseKeys: 2 }]);
  writeHistory(part, { format: 1, image: "gen/a-1.png", imported, keys: ["k"] });
  assert.deepEqual([story().engine, "fixes" in story()], [[], false]);
});

test("the check tool's answer gives each finding by its words alone", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-fields-check-"));
  writeFileSync(path.join(root, "a.dgpx.js"), `${PAL}fx("cut", { w: 8, h: 2, pivot: [0, 0], ms: [40, 40] }, (c) => c.rect(0, 0, 8 - c.frame * 2, 2, "g"))\nsprite("ring", { w: 5, h: 5 }, rect(0, 0, 5, 1, "g"), rect(0, 4, 5, 1, "g"), rect(0, 0, 1, 5, "g"), rect(4, 0, 1, 5, "g"))\n`);
  const ws = new Workspace(root);
  const answer = await checkTool(ws, { path: "a.dgpx.js" }, Infinity);
  ws.free();
  const project = await loadArt(path.join(root, "a.dgpx.js"));
  try {
    const whole = checkArt(new Renderer(project), undefined, Infinity);
    assert.ok(whole.warnings.length >= 2 && whole.warnings.every((w) => w.values) && whole.look.length >= 1 && whole.look.every((l) => l.values));
    assert.deepEqual(answer.warnings.map((w) => w.message), whole.warnings.map((w) => w.message));
    for (const f of [...answer.warnings, ...answer.look]) assert.ok(!("values" in f) && !("kind" in f), f.message);
  } finally {
    project.dispose();
  }
});
