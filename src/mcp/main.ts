#!/usr/bin/env node
// Entry point: the MCP server over stdio, as an MCP client starts it.
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { endOnChange } from "./reload.ts";
import { answering, createServer } from "./server.ts";

// The work folder: the first argument, else the folder the server starts in.
await createServer(process.argv[2]).connect(new StdioServerTransport());

// DGPX_RELOAD=1: end once idle when the engine's source changes, for a client that starts an ended server again.
if (process.env.DGPX_RELOAD === "1") endOnChange(fileURLToPath(new URL("..", import.meta.url)), answering, () => process.exit(0));
