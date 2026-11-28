// The tool schemas an agent carries every turn, as the server lists them: each tool's name, description and input schema must
// match test/golden-schema.json. After an intended change, review what moved, then write it with DGPX_SCHEMA=write node --test
// test/schema.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { PROVIDERS_ENV } from "../src/gen/provider.ts";
import { createServer } from "../src/mcp/server.ts";

const SCHEMA = fileURLToPath(new URL("./golden-schema.json", import.meta.url));

/** A tool as the model carries it. */
interface Carried {
  name: string;
  description: string;
  inputSchema: unknown;
}

/** The tools of a server started with every tool there is (dgpx_generate too), as a client lists them. */
export async function carried(): Promise<Carried[]> {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-schema-"));
  const server = createServer(root, { [PROVIDERS_ENV]: path.join(root, "providers.json") });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "doggo-pixel-test", version: "0.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  try {
    const { tools } = await client.listTools();
    return tools.map((t) => ({ name: t.name, description: t.description ?? "", inputSchema: t.inputSchema }));
  } finally {
    await client.close();
  }
}

/** The characters of the tools as the model carries them: each as JSON of its name, description and input schema. */
export const carriedChars = (tools: Carried[]) => tools.reduce((n, t) => n + JSON.stringify(t).length, 0);

test("the tool schemas are as the snapshot has them", async () => {
  const now = await carried();
  if (process.env.DGPX_SCHEMA === "write") writeFileSync(SCHEMA, JSON.stringify(now, null, 2) + "\n");
  const golden = JSON.parse(readFileSync(SCHEMA, "utf8")) as Carried[];
  assert.deepEqual(now.map((t) => t.name), golden.map((t) => t.name));
  for (const [i, t] of now.entries()) assert.deepEqual(t, golden[i], `${t.name} changed`);
});
