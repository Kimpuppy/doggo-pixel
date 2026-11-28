// dgpx_generate: providers come only from a given file ($DGPX_PROVIDERS), run as a program by the protocol; what one makes is kept
// with a record and imports like any image. test/fake-provider.ts stands in, so no test calls a real service.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { DgpxError } from "../src/core/errors.ts";
import { loadProviders, pickProvider, PROVIDERS_ENV, type ProviderEntry } from "../src/gen/provider.ts";
import { SCHEMA_BUDGET, schemaTokens, TOOL_SCHEMA_BUDGET } from "../src/mcp/budget.ts";
import { generateTool, importTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { decodePng } from "../src/output/png.ts";
import { PATTERN } from "./fake-pattern.ts";

const FAKE = fileURLToPath(new URL("./fake-provider.ts", import.meta.url));
const MAIN = fileURLToPath(new URL("../src/mcp/main.ts", import.meta.url));
const fake = (...args: string[]): ProviderEntry => ({ run: [process.execPath, FAKE, ...args] });
const one = (entry: ProviderEntry) => new Map([["fake", entry]]);

function workFolder(): { root: string; ws: Workspace } {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-gen-test-"));
  writeFileSync(path.join(root, "art.dgpx.js"), 'format(1)\npal({ k: "#1a1424", w: "#f4ecd8", r: "#c03030" })\n');
  return { root, ws: new Workspace(root) };
}

async function rejects(run: () => Promise<unknown>, code: string, message: RegExp): Promise<DgpxError> {
  try {
    await run();
  } catch (e) {
    assert.ok(e instanceof DgpxError, String(e));
    assert.equal(e.code, code);
    assert.match(e.message, message);
    return e;
  }
  assert.fail("did not throw");
}

test("a provider's images are kept under gen/ with a record, and import back to the palette pixel for pixel", async () => {
  const { root, ws } = workFolder();
  const log = path.join(root, "request.json");
  const r = await generateTool(ws, { prompt: "a gem", w: 4, h: 4, count: 2, seed: 7, path: "art.dgpx.js" }, one(fake("ok", log)));

  // what the provider read: the protocol, the size, the art file's palette, an empty folder it no longer has
  const req = JSON.parse(readFileSync(log, "utf8"));
  assert.deepEqual([req.protocol, req.prompt, req.width, req.height, req.count, req.seed], [1, "a gem", 4, 4, 2, 7]);
  assert.deepEqual(req.palette, ["#1a1424", "#f4ecd8", "#c03030"]);
  assert.ok(path.isAbsolute(req.outDir) && !existsSync(req.outDir), "the provider's folder is gone");

  const files = readdirSync(path.join(root, "gen")).sort();
  assert.equal(files.length, 4);
  assert.match(files[0], /^\d{8}-\d{6}-fake-1\.json$/);
  const record = JSON.parse(readFileSync(path.join(root, "gen", files[0]), "utf8"));
  assert.deepEqual([record.provider, record.model, record.seed, record.cost, record.prompt, record.art], ["fake", "fake-1", 7, "$0", "a gem", "art.dgpx.js"]);
  assert.equal(r.images.length, 2);
  assert.match(r.text, /^gen\/\d{8}-\d{6}-fake-1\.png: 32x32 \(fake-1, seed 7, \$0\)$/m);
  assert.match(r.text, /Next: dgpx_import image: <one of them> path: art\.dgpx\.js/);

  const png = files.find((f) => f.endsWith("-1.png"))!;
  await importTool(ws, { image: `gen/${png}`, path: "art.dgpx.js", out: "gem.png" });
  const part = decodePng(new Uint8Array(readFileSync(path.join(root, "gem.png"))));
  const palette = [0x1a1424, 0xf4ecd8, 0xc03030];
  const got = PATTERN.map((row, y) => row.map((_, x) => palette.indexOf((part.data[(y * 4 + x) * 4] << 16) | (part.data[(y * 4 + x) * 4 + 1] << 8) | part.data[(y * 4 + x) * 4 + 2])));
  assert.deepEqual(got, PATTERN);
});

test("a second run beside the first keeps both", async () => {
  const { root, ws } = workFolder();
  await generateTool(ws, { prompt: "a", w: 4, h: 4 }, one(fake()));
  await generateTool(ws, { prompt: "a", w: 4, h: 4 }, one(fake()));
  assert.equal(readdirSync(path.join(root, "gen")).filter((f) => f.endsWith(".png")).length, 2);
});

test("with no providers file there is no provider; the file is read and checked", async () => {
  const { ws } = workFolder();
  const e = await rejects(() => generateTool(ws, { prompt: "a", w: 4, h: 4 }, undefined), "provider", /no image providers are set up/);
  assert.match(e.hint!, /DGPX_PROVIDERS/);
  assert.equal(loadProviders({}), undefined);

  const dir = mkdtempSync(path.join(tmpdir(), "dgpx-providers-"));
  const file = (text: string) => {
    const p = path.join(dir, `p${Math.random().toString(36).slice(2)}.json`);
    writeFileSync(p, text);
    return { [PROVIDERS_ENV]: p };
  };
  assert.throws(() => loadProviders({ [PROVIDERS_ENV]: path.join(dir, "none.json") }), /does not exist/);
  assert.throws(() => loadProviders(file("{ not json")), /can't read the providers file/);
  assert.throws(() => loadProviders(file('{ "providers": {} }')), /lists no providers/);
  assert.throws(() => loadProviders(file('{ "providers": { "a": { "run": "node x.ts" } } }')), /provider 'a' .* has no "run"/);
  assert.throws(() => loadProviders(file('{ "providers": { "a": { "run": ["node"], "timeout": -1 } } }')), /timeout -1/);
  const two = loadProviders(file('{ "providers": { "a": { "run": ["node", "a.ts"] }, "b": { "run": ["node", "b.ts"], "timeout": 60 } } }'))!;
  assert.deepEqual([...two.keys()], ["a", "b"]);
  assert.deepEqual(pickProvider(two, "b"), ["b", { run: ["node", "b.ts"], timeout: 60 }]);
  assert.throws(() => pickProvider(two, undefined), (err: DgpxError) => /name one/.test(err.message) && /a, b/.test(err.hint!));
  assert.throws(() => pickProvider(two, "c"), /'c' is not a provider/);
});

test("a provider that fails, strays from outDir, answers no JSON, writes no PNG or runs too long is refused", async () => {
  const { ws } = workFolder();
  const input = { prompt: "a", w: 4, h: 4 };
  const failed = await rejects(() => generateTool(ws, input, one(fake("fail"))), "provider", /exited with code 3/);
  assert.match(failed.hint!, /the model is down today/);
  await rejects(() => generateTool(ws, input, one(fake("outside"))), "provider", /is not a file in outDir/);
  await rejects(() => generateTool(ws, input, one(fake("nojson"))), "provider", /printed no JSON answer/);
  await rejects(() => generateTool(ws, input, one(fake("silent"))), "provider", /printed no JSON answer/);
  await rejects(() => generateTool(ws, input, one(fake("notpng"))), "provider", /which is not a PNG/);
  await rejects(() => generateTool(ws, input, one({ ...fake("slow"), timeout: 0.5 })), "provider", /ran past 0.5 s and was stopped/);
  await rejects(() => generateTool(ws, input, one({ run: [path.join(tmpdir(), "no-such-program-dgpx")] })), "provider", /could not start/);
});

test("the request is checked before a provider runs", async () => {
  const { root, ws } = workFolder();
  const log = path.join(root, "request.json");
  const p = one(fake("ok", log));
  await rejects(() => generateTool(ws, { prompt: " ", w: 4, h: 4 }, p), "option", /prompt is empty/);
  await rejects(() => generateTool(ws, { prompt: "a", w: 0, h: 4 }, p), "option", /w is 0/);
  await rejects(() => generateTool(ws, { prompt: "a", w: 4, h: 4, count: 5 }, p), "option", /count is 5; it is 1 to 4/);
  await rejects(() => generateTool(ws, { prompt: "a", w: 4, h: 4, reference: "none.png" }, p), "read", /does not exist/);
  await rejects(() => generateTool(ws, { prompt: "a", w: 4, h: 4, out: "../x" }, p), "sandbox", /outside the work folder/);
  assert.ok(!existsSync(log), "the provider never ran");
});

test("the server lists dgpx_generate only when DGPX_PROVIDERS is set, within its share of the schema budget", async () => {
  const { root } = workFolder();
  const providers = path.join(root, "providers.json");
  writeFileSync(providers, JSON.stringify({ providers: { fake: fake() } }));
  const client = new Client({ name: "doggo-pixel-test", version: "0.0.0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [MAIN, root], env: { ...process.env, [PROVIDERS_ENV]: providers } as Record<string, string> }));
  try {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    assert.deepEqual(names.slice(-3), ["dgpx_import", "dgpx_generate", "dgpx_patch"]);
    const generate = tools.find((t) => t.name === "dgpx_generate")!;
    assert.ok(schemaTokens([generate]) <= TOOL_SCHEMA_BUDGET, `${schemaTokens([generate])} tokens`);
    assert.ok(schemaTokens(tools) <= SCHEMA_BUDGET, `${schemaTokens(tools)} tokens`);

    const r = await client.callTool({ name: "dgpx_generate", arguments: { prompt: "a gem", w: 4, h: 4 } });
    const [image, text] = r.content as { type: string; mimeType?: string; text?: string }[];
    assert.deepEqual([image.type, image.mimeType, text.type], ["image", "image/png", "text"]);
    assert.match(text.text!, /^gen\/.*-fake-1\.png: 32x32/);
  } finally {
    await client.close();
  }
});

const GEM = `sprite("gem", \`
  .kkkk.
  kwwwwk
  kwrrwk
  kwrrwk
  kwwwwk
  .kkkk.\`)
`;

test("base: the frame goes as the only reference, in whole blocks on magenta, and dgpx_import scores what the part kept", async () => {
  const { root, ws } = workFolder();
  writeFileSync(path.join(root, "art.dgpx.js"), readFileSync(path.join(root, "art.dgpx.js"), "utf8") + GEM);
  const log = path.join(root, "request.json");
  const r = await generateTool(ws, { prompt: "the gem, cut", path: "art.dgpx.js", base: "gem" }, one(fake("edit", log)));

  // the request: the base's size, its palette, and the base itself as the reference, 256x on magenta
  const req = JSON.parse(readFileSync(log, "utf8"));
  assert.deepEqual([req.width, req.height], [6, 6]);
  const ref = decodePng(new Uint8Array(readFileSync(req.reference)));
  assert.deepEqual([ref.w, ref.h], [1536, 1536]);
  const at = (x: number, y: number) => [...ref.data.subarray((y * ref.w + x) * 4, (y * ref.w + x) * 4 + 3)];
  assert.deepEqual([at(10, 10), at(256 + 10, 256 + 10), at(2 * 256 + 10, 2 * 256 + 10)], [[255, 0, 255], [0xf4, 0xec, 0xd8], [0xc0, 0x30, 0x30]]);
  assert.match(r.text, /^base gem#0 \(6x6\) sent as gen\/\d{8}-\d{6}-fake-base\.png, 256x, clear cells magenta; its mask gen\/\d{8}-\d{6}-fake-mask\.png opens the clear cells and 2 around them$/m);
  // and as the base to edit, the same image with its mask and scale
  assert.deepEqual([req.base.image, req.base.scale], [req.reference, 256]);
  assert.match(r.text, /out: <part>\.png; it reads the magenta ground as clear and compares the part with the base$/);
  assert.doesNotMatch(r.text, /background: true/);

  const png = /^(gen\/\S+-1\.png):/m.exec(r.text)![1];
  const record = JSON.parse(readFileSync(path.join(root, png.replace(/\.png$/, ".json")), "utf8"));
  assert.deepEqual([record.width, record.height, record.base.asset, record.base.frame, record.base.scale], [6, 6, "gem", 0, 256]);
  assert.ok(existsSync(path.join(root, record.base.cells)), "the 1x base is kept");

  // the part, cut to the base's 6x6 and compared: one cell drawn in a clear corner, two changed and one
  // erased in a cluster touching it
  const imp = await importTool(ws, { image: png, path: "art.dgpx.js", out: "cut.png", background: true });
  assert.match(imp.text, /\ncompared with the base gem#0: kept 29 of the 32 cells it drew \(91%\); drew 1 where it was clear; changed 2 and erased 1: 3 next to that new drawing \(covering or joining it\), 0 apart$/m);

  // the same base given back untouched keeps everything
  const echo = await generateTool(ws, { prompt: "the gem", path: "art.dgpx.js", base: "gem#0" }, one(fake("echo")));
  const png2 = /^(gen\/\S+-1\.png):/m.exec(echo.text)![1];
  const same = await importTool(ws, { image: png2, path: "art.dgpx.js", out: "same.png", background: true });
  assert.match(same.text, /\ncompared with the base gem#0: kept 32 of the 32 cells it drew \(100%\); drew 0 where it was clear; changed 0 and erased 0$/m);

  // colors drifting a little bring the base's r nearest to R, a key the same color to the eye: r is kept
  writeFileSync(path.join(root, "twin.dgpx.js"), 'format(1)\npal({ k: "#1a1424", w: "#f4ecd8", r: "#c03030", R: "#c43434" })\n' + GEM);
  const drift = await generateTool(ws, { prompt: "the gem", path: "twin.dgpx.js", base: "gem" }, one(fake("drift")));
  const png3 = /^(gen\/\S+-1\.png):/m.exec(drift.text)![1];
  const twin = await importTool(ws, { image: png3, path: "twin.dgpx.js", out: "twin.png" });
  assert.match(twin.text, /\n4 cells kept the base's key: the image's nearest there reads as the same color \(under 0\.05 apart in OKLab\)\ncompared with the base gem#0: kept 32 of the 32 cells it drew \(100%\)/);
});

test("base: the mask is the image's size, transparent over the clear cells and 2 around them, opaque elsewhere", async () => {
  const { root, ws } = workFolder();
  writeFileSync(path.join(root, "art.dgpx.js"), readFileSync(path.join(root, "art.dgpx.js"), "utf8") + 'sprite("bar", `\n  kkkkkkk.`)\n');
  const log = path.join(root, "request.json");
  await generateTool(ws, { prompt: "a longer bar", path: "art.dgpx.js", base: "bar" }, one(fake("echo", log)));
  const req = JSON.parse(readFileSync(log, "utf8"));
  assert.equal(req.base.scale, 192);
  const mask = decodePng(new Uint8Array(readFileSync(req.base.mask)));
  assert.deepEqual([mask.w, mask.h], [8 * 192, 192]);
  const alpha = (cx: number) => mask.data[(96 * mask.w + cx * 192 + 96) * 4 + 3];
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(alpha), [255, 255, 255, 255, 255, 0, 0, 0]);
});

test("base: refused without path, with a reference, with another size, or naming what isn't there", async () => {
  const { root, ws } = workFolder();
  writeFileSync(path.join(root, "art.dgpx.js"), readFileSync(path.join(root, "art.dgpx.js"), "utf8") + GEM);
  writeFileSync(path.join(root, "ref.png"), readFileSync(path.join(root, "art.dgpx.js")));
  const run = (input: Partial<Parameters<typeof generateTool>[1]>) => generateTool(ws, { prompt: "p", ...input }, one(fake("echo")));
  await rejects(() => run({ base: "gem" }), "option", /base 'gem' needs path/);
  await rejects(() => run({ path: "art.dgpx.js", base: "gem", reference: "ref.png" }), "option", /base and reference together/);
  await rejects(() => run({ path: "art.dgpx.js", base: "gem", w: 8 }), "option", /w is 8, but base 'gem' is 6x6/);
  await rejects(() => run({ path: "art.dgpx.js", base: "ruby" }), "option", /base 'ruby' is not an asset/);
  await rejects(() => run({ path: "art.dgpx.js", base: "gem#3" }), "option", /'gem' has 1 frame/);
  await rejects(() => run({ path: "art.dgpx.js" }), "option", /w is undefined/);
});
