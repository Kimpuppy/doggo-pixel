// findImport by itself: where it finds an import in an art file's source and what it reads past. Its known misses and false alarms
// (a method named import, a quote inside a template's ${...}, import{ without a space) are not held here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findImport } from "../src/sandbox/scan.ts";

test("findImport: an import statement or a dynamic import, with its line and column", () => {
  assert.deepEqual(findImport(`format(1)\nimport fs from "fs"\n`), { line: 2, col: 1 });
  assert.deepEqual(findImport(`format(1)\nconst fs = import("fs")\n`), { line: 2, col: 12 });
  assert.deepEqual(findImport(`import.meta.url`), { line: 1, col: 1 });
  assert.deepEqual(findImport(`  import\tx from "y"`), { line: 1, col: 3 });
});

test("findImport: none in a string, a template, a comment, or a longer name", () => {
  assert.equal(findImport(`format(1)\nconst s = "import x"\nconst t = 'import("fs")'\n`), undefined);
  assert.equal(findImport("const t = `import x\nfrom y`\n"), undefined);
  assert.equal(findImport(`// import("fs") would fail\n/* import x from "y"\n   import z */\nsprite("a", "k")\n`), undefined);
  assert.equal(findImport(`const imported = 1, reimport = 2, importer = 3, $import = 4\n`), undefined);
  assert.equal(findImport(`const s = "a \\" import x"\n`), undefined);
  assert.equal(findImport(""), undefined);
});

test("findImport: the first one, counted past the lines of what it skipped", () => {
  assert.deepEqual(findImport(`/* a\n   b */\nconst s = \`x\ny\`\n  import("a")\nimport("b")\n`), { line: 5, col: 3 });
});
