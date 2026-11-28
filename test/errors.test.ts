// Error locations: every art-file mistake comes back with file:line:col, the asset if any, and a hint where a name was close.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LOC, loadError } from "./helpers.ts";

const P = `pal({ k: "#1a1424", b: "#5a8ad8", B: "#3a5aa8" })`;

interface Case {
  what: string;
  files: Record<string, string>;
  code: string;
  line?: number;
  asset?: string;
  hint?: RegExp;
  message?: RegExp;
}

const cases: Case[] = [
  { what: "a syntax error", files: { "art.dgpx.js": `format(1)\n${P}\nsprite("a", "k"\n` }, code: "syntax" },
  { what: "a DSL call before format(1)", files: { "art.dgpx.js": `${P}\nformat(1)\n` }, code: "format", line: 1, hint: /format\(1\)/ },
  { what: "a file that never calls format(1)", files: { "art.dgpx.js": `// nothing yet\n` }, code: "format", line: 1 },
  { what: "an unknown format", files: { "art.dgpx.js": `format(2)\n` }, code: "format", line: 1, message: /format\(1\)/ },
  { what: "a misspelled DSL function", files: { "art.dgpx.js": `format(1)\n${P}\nsprit("a", "k")\n` }, code: "name", line: 3, hint: /did you mean sprite\(\)\?/ },
  { what: "a reserved palette key", files: { "art.dgpx.js": `format(1)\npal({ ".": "#000000" })\n` }, code: "palette", line: 2, message: /reserved/ },
  { what: "a color that is not a color", files: { "art.dgpx.js": `format(1)\npal({ k: "#12" })\n` }, code: "palette", line: 2, hint: /#1a1424/ },
  { what: "a ramp with a key not in the palette", files: { "art.dgpx.js": `format(1)\n${P}\nramps("kBz")\n` }, code: "ramp", line: 3, hint: /palette keys: k b B/ },
  { what: "a key in the middle of two ramps", files: { "art.dgpx.js": `format(1)\n${P}\nramps("kBb", "bBk")\n` }, code: "ramp", line: 3, message: /only a ramp's end/ },
  {
    what: "an asset defined twice",
    files: { "art.dgpx.js": `format(1)\n${P}\nsprite("a", "k")\nsprite("a", "b")\n` },
    code: "asset",
    line: 4,
    asset: "a",
    message: /already defined at .*art\.dgpx\.js:3:/,
  },
  {
    what: "a misspelled option",
    files: { "art.dgpx.js": `format(1)\n${P}\nsprite("a", { outlin: "k" }, "b")\n` },
    code: "option",
    line: 3,
    asset: "a",
    hint: /did you mean 'outline'\?/,
  },
  {
    what: "a grid with a key not in the palette",
    files: { "art.dgpx.js": `format(1)\n${P}\nsprite("a", \`\n  kb\n  kz\`)\n` },
    code: "grid",
    line: 3,
    asset: "a",
    message: /'z' at row 2, column 2/,
  },
  {
    what: "a base that is not defined",
    files: { "art.dgpx.js": `format(1)\n${P}\nsprite("slime", "b")\nsprite("slime_red", { base: "slim" })\n` },
    code: "asset",
    line: 4,
    asset: "slime_red",
    hint: /did you mean 'slime'\?/,
  },
  { what: "a stamp of an undefined asset", files: { "art.dgpx.js": `format(1)\n${P}\nsprite("_eye", "k")\nsprite("a", stamp("_eyes", 0, 0))\n` }, code: "asset", line: 4, hint: /'_eye'/ },
  { what: "frame() in a sprite", files: { "art.dgpx.js": `format(1)\n${P}\nsprite("a", frame("k"))\n` }, code: "item", line: 3, asset: "a" },
  { what: "an include that is not there", files: { "art.dgpx.js": `format(1)\ninclude("parts.dgpx.js")\n` }, code: "include", line: 2 },
  {
    what: "an error inside an included file",
    files: { "art.dgpx.js": `format(1)\ninclude("parts.dgpx.js")\n`, "parts.dgpx.js": `format(1)\npal({ k: 5 })\n` },
    code: "palette",
    message: /a color is/,
  },
  { what: "a sheet member that matches nothing", files: { "art.dgpx.js": `format(1)\n${P}\nsprite("slime", "b")\nsheet("s", ["slim"])\n` }, code: "sheet", line: 4, hint: /'slime'/ },
];

for (const c of cases) {
  test(`error: ${c.what}`, async () => {
    const { error } = await loadError(c.files);
    const shown = error.format();
    assert.equal(error.code, c.code, shown);
    assert.match(error.loc ?? "", LOC, shown);
    if (c.line !== undefined) assert.equal(Number(error.loc!.split(":")[1]), c.line, shown);
    if (c.asset !== undefined) assert.equal(error.asset, c.asset, shown);
    if (c.hint) assert.match(error.hint ?? "", c.hint, shown);
    if (c.message) assert.match(error.message, c.message, shown);
  });
}

test("an error inside an included file points into that file", async () => {
  const { error } = await loadError({ "art.dgpx.js": `format(1)\ninclude("parts.dgpx.js")\n`, "parts.dgpx.js": `format(1)\n\npal({ k: 5 })\n` });
  assert.match(error.loc ?? "", /^parts\.dgpx\.js:3:\d+$/, error.format());
});
