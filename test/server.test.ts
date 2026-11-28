// The server as an MCP client runs it: a child process over stdio, in a work folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SCHEMA_BUDGET, schemaTokens, TOOL_SCHEMA_BUDGET, TOOL_SCHEMA_MEAN } from "../src/mcp/budget.ts";

const MAIN = fileURLToPath(new URL("../src/mcp/main.ts", import.meta.url));

test("the stdio server lists its twelve tools within the schema budget, and answers them", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-server-"));
  cpSync("examples", path.join(root, "examples"), { recursive: true });
  const client = new Client({ name: "doggo-pixel-test", version: "0.0.0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [MAIN, root] }));
  try {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name), ["dgpx_help", "dgpx_new", "dgpx_list", "dgpx_look", "dgpx_ascii", "dgpx_steps", "dgpx_describe", "dgpx_check", "dgpx_approve", "dgpx_export", "dgpx_import", "dgpx_patch"]);
    // the token budget: the schemas an agent carries in every turn
    assert.ok(schemaTokens(tools) <= SCHEMA_BUDGET, `${schemaTokens(tools)} tokens`);
    for (const t of tools) assert.ok(schemaTokens([t]) <= TOOL_SCHEMA_BUDGET, `${t.name}: ${schemaTokens([t])} tokens`);
    const mean = schemaTokens(tools) / tools.length;
    assert.ok(mean >= TOOL_SCHEMA_MEAN[0] && mean <= TOOL_SCHEMA_MEAN[1], `${mean.toFixed(0)} tokens a tool`);

    const help = await client.callTool({ name: "dgpx_help", arguments: {} });
    assert.match((help.content as { text: string }[])[0].text, /^doggo-pixel reference/);

    const look = await client.callTool({ name: "dgpx_look", arguments: { path: "examples/icons.dgpx.js", assets: "coin" } });
    const [image, text] = look.content as { type: string; mimeType?: string; data?: string; text?: string }[];
    assert.deepEqual([image.type, image.mimeType, text.type], ["image", "image/png", "text"]);
    assert.ok(Buffer.from(image.data!, "base64").subarray(1, 4).toString() === "PNG");
    assert.match(text.text!, /^coin: sprite 11x11/);

    const bad = await client.callTool({ name: "dgpx_check", arguments: { path: "examples/nope.dgpx.js" } });
    assert.equal(bad.isError, true);
    assert.deepEqual(JSON.parse((bad.content as { text: string }[])[0].text).error.code, "read");
  } finally {
    await client.close();
  }
});
