// QuickJS (WASM) is the art files' sandbox: it loads, runs code and starts with none of the host's globals.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getQuickJS } from "quickjs-emscripten";

test("QuickJS evaluates code with no host globals", async () => {
  const QuickJS = await getQuickJS();
  const vm = QuickJS.newContext();
  try {
    const run = (code: string) => {
      const handle = vm.unwrapResult(vm.evalCode(code));
      const value = vm.dump(handle);
      handle.dispose();
      return value;
    };
    assert.equal(run("1 + 2"), 3);
    assert.deepEqual(run("[typeof require, typeof process, typeof fetch, typeof globalThis.Deno]"), [
      "undefined",
      "undefined",
      "undefined",
      "undefined",
    ]);
  } finally {
    vm.dispose();
  }
});
