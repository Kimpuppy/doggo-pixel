import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkArt } from "../src/check/check.ts";
import { help, SECTIONS } from "../src/mcp/help.ts";
import { TECHNIQUES } from "../src/mcp/techniques.ts";
import { Renderer } from "../src/render/build.ts";
import { load } from "./helpers.ts";

test("no term prints the index with a token size per section", () => {
  const text = help();
  assert.match(text, /^doggo-pixel reference/);
  assert.match(text, /status \(~\d+ tokens\)/);
  assert.match(text, /sizes \(~\d+ tokens\)/);
});

test("a term prints its section, by name or substring", () => {
  assert.match(help("status"), /in development/);
  assert.match(help("STAT"), /in development/);
  assert.match(help("stamp"), /^px\(x, y, key\)/);
  assert.match(help("size"), /1024 px at most/);
});

test("an unknown term lists the sections instead", () => {
  assert.match(help("skeleton"), /No section matches "skeleton"\. Sections: start, file, assets, ops, functions, sheets, scenes, split, motion, timing, effects, check, cleanup, approve, export, steps, patch, import, generate, views, sizes, techniques, status/);
});

test("every section but start and status has three examples; the drawing ones build and check clean", async () => {
  for (const s of SECTIONS) if (s.name !== "start" && s.name !== "status") assert.equal(s.examples.length, 3, s.name);
  const examples = SECTIONS.flatMap((s) => s.examples.map((e) => ({ ...e, section: s.name })));
  // a tool's input or answer is JSON, after a comment at the end
  for (const e of examples.filter((e) => e.kind === "call" || e.kind === "answer")) {
    assert.doesNotThrow(() => JSON.parse(e.code.replace(/\s*\/\/[^"\n]*$/, "")), `${e.section}: ${e.code}`);
  }
  // the drawing ones, in one file: the parts they stamp first, items each in a sprite of their own
  const body = examples
    .map((e, i) =>
      e.kind === "file" ? e.code.replace(/^(format\(1\)|use\("palette\.hex"\))\n/gm, "") : e.kind === "items" ? `sprite("example_${i}", { w: 16, h: 16 },\n${e.code}\n)` : "",
    )
    .join("\n");
  const head = `format(1)\nuse("palette.hex")\nsprite("_head", { w: 4, h: 4 }, rect(0, 0, 4, 4, "s"))\nsprite("_body", { w: 4, h: 4, pivot: "bottom" }, rect(0, 0, 4, 4, "B"))\n`;
  const palette = readFileSync("examples/palette.hex", "utf8");
  // the night.hex the examples name: the same keys at half the brightness
  const night = palette.replace(/^([0-9a-f]{6})/gim, (hex) => hex.match(/../g)!.map((c) => (parseInt(c, 16) >> 1).toString(16).padStart(2, "0")).join(""));
  const { project } = await load({ "art.dgpx.js": head + body, "palette.hex": palette, "night.hex": night });
  try {
    const report = checkArt(new Renderer(project));
    assert.deepEqual([report.errors, report.warnings], [[], []]);
    assert.deepEqual([project.assets.size, project.sheets.size], [35, 3]);
  } finally {
    project.dispose();
  }
});

test("techniques: each says when, how and the case behind it; found by name or word; listed by group", () => {
  const sectionWords = new Set(SECTIONS.flatMap((s) => [s.name, ...s.terms.map((t) => t.toLowerCase())]));
  const names = TECHNIQUES.map((t) => t.name);
  assert.equal(new Set(names).size, names.length, "names are unique");
  const list = help("techniques");
  for (const t of TECHNIQUES) {
    assert.match(t.name, /^[a-z]+(-[a-z]+)*$/, t.name);
    assert.ok(!sectionWords.has(t.name), `${t.name} is a section's name or term`);
    assert.ok(t.when && t.how && t.evidence, t.name);
    assert.ok(help(t.name).startsWith(`${t.name} (${t.group}): ${t.when}\n`), t.name);
    assert.ok(list.includes(`${t.name} (${t.when})`), `${t.name} in the list`);
  }
  // a word of a technique finds it when no section defines that word; the index points to them
  assert.match(help("stairs"), /^even-slopes \(draw\)/);
  // a word a section defines prints the section, and names the techniques that go by it too
  assert.match(help("joint"), /\nTechniques: joint-cut \(turning a limb at a joint\)$/);
  assert.match(help(), /A technique by name prints alone \(~\d+ tokens at most\): the techniques section lists them\.$/);
});
