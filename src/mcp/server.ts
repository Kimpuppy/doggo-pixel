// The doggo-pixel MCP server without a transport (dgpx_generate only when $DGPX_PROVIDERS is set). Paths are relative to the
// work folder; a failure answers { error: { code, message, loc, asset, hint } }.
import { McpServer, type ToolCallback } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type CallToolResult, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { DgpxError } from "../core/errors.ts";
import { TARGETS } from "../output/export.ts";
import { type NormalFormat, NORMAL_FORMATS } from "../output/normal.ts";
import { help } from "./help.ts";
import { toolWords } from "./hints.ts";
import { PROVIDERS_ENV, loadProviders } from "../gen/provider.ts";
import { approveTool, asciiTool, checkTool, describeTool, exportTool, GEN_COUNT_MAX, generateTool, importTool, listTool, lookTool, newTool, patchTool, stepsTool } from "./tools.ts";
import { Workspace } from "../app/workspace.ts";

export const VERSION = "0.1.0";

const text = (t: string): CallToolResult => ({ content: [{ type: "text", text: t }] });
/** How often dgpx_generate sends a progress notice while waiting. */
const PROGRESS_MS = 10_000;
const json = (v: unknown): CallToolResult => text(JSON.stringify(v));
/** An answer of images followed by text. */
const pictured = (r: { images: Uint8Array[]; text: string }): CallToolResult => ({
  content: [...r.images.map((png) => ({ type: "image" as const, data: Buffer.from(png).toString("base64"), mimeType: "image/png" })), { type: "text", text: r.text }],
});

/** Calls in progress; a reload waits for them. */
let busy = 0;
export const answering = () => busy;

/** Runs a tool; a DgpxError becomes the error answer instead of a thrown exception. */
async function answer(run: () => Promise<CallToolResult>): Promise<CallToolResult> {
  busy++;
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof DgpxError)) throw e;
    return { isError: true, content: [{ type: "text", text: JSON.stringify({ error: toolWords(e).toJSON() }) }] };
  } finally {
    busy--;
  }
}

const file = z.string().describe("Art file (.dgpx.js) in the work folder");
const palette = z.string().optional().describe("From palettes(); default: the file's own");
// real ranges: a bare int() would carry +-2^53 in every schema
const px = z.number().int().min(-4096).max(4096);
const frameNo = z.number().int().min(0).max(9999);
const region = z.tuple([px, px, px, px]).describe("[x, y, w, h]");

/** A tool as the tool list gives it to an agent. */
interface Carried {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint: true };
}

/** A schema with fixed-length integer tuples ([x, y, w, h]) as one item schema and a length, a third the size. */
function shorter(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(shorter);
  if (v === null || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  const items = o.items;
  const fixed = Array.isArray(items) && items.length > 1 && o.minItems === items.length && o.maxItems === items.length && items.every((i) => (i as { type?: unknown }).type === "integer");
  return Object.fromEntries(
    Object.entries(o)
      .filter(([k]) => !(fixed && k === "additionalItems"))
      .map(([k, x]) => [k, fixed && k === "items" ? { type: "integer" } : shorter(x)]),
  );
}

/** A tool's listed input schema, without "$schema" and shortened; calls are still checked against the full schema. */
function carriedSchema(shape: z.ZodRawShape): Record<string, unknown> {
  const { $schema: _, ...schema } = z.toJSONSchema(z.object(shape), { target: "draft-7", io: "input" }) as Record<string, unknown>;
  return shorter(schema) as Record<string, unknown>;
}

export function createServer(root = process.cwd(), env: NodeJS.ProcessEnv = process.env): McpServer {
  const ws = new Workspace(root);
  const server = new McpServer({ name: "doggo-pixel", version: VERSION });
  const carried: Carried[] = [];
  /** Registers a tool and keeps its listed form. */
  const tool = <Args extends z.ZodRawShape>(name: string, config: { description: string; inputSchema: Args; annotations?: { readOnlyHint: true } }, run: ToolCallback<Args>) => {
    carried.push({ name, description: config.description, inputSchema: carriedSchema(config.inputSchema), ...(config.annotations ? { annotations: config.annotations } : {}) });
    server.registerTool(name, config, run);
  };

  tool(
    "dgpx_help",
    {
      description: "The reference, a section at a time. No term: the index with sizes. Start with 'start'.",
      inputSchema: { term: z.string().optional().describe("A section, op or option") },
      annotations: { readOnlyHint: true },
    },
    async ({ term }) => text(help(term)),
  );

  tool(
    "dgpx_new",
    {
      description: "Make an art file from a template. Fails if the file exists.",
      inputSchema: {
        path: file,
        template: z.enum(["sprite", "anim", "sheet"]),
        palette: z.string().optional().describe(".hex palette in the art file's folder; default: a small built-in one"),
      },
    },
    async (input) => answer(async () => json(await newTool(ws, input))),
  );

  tool(
    "dgpx_list",
    {
      description: "Map of an art file: each definition's line range and its comment's first line; constants with no comment share the line before.",
      inputSchema: { path: file },
      annotations: { readOnlyHint: true },
    },
    async (input) => answer(async () => text(await listTool(ws, input))),
  );

  tool(
    "dgpx_look",
    {
      description:
        "Render assets: a scaled PNG (1024 px at most) and size, frames, changes since the last look, warnings, measures.",
      inputSchema: {
        path: file,
        assets: z.union([z.string(), z.array(z.string())]),
        frames: z.string().optional().describe('"0" (default), "0,2", "0-3" or "all"'),
        region: region.optional(),
        scale: z.number().int().min(1).max(1024).optional().describe("Default: the biggest that fits"),
        grey: z.boolean().optional().describe("Lightness only, to judge values"),
        vs: z.string().optional().describe("last (default), source, bones, asset[#f], png:path, at:x,y ..."),
        on: z.string().optional().describe("Under it: #rrggbb, or an asset, pivot on pivot"),
        palette,
      },
    },
    async (input) => answer(async () => pictured(await lookTool(ws, input))),
  );

  tool(
    "dgpx_ascii",
    {
      description: "One frame as palette keys with x/y ticks (96x96 at most).",
      inputSchema: { path: file, asset: z.string(), frame: frameNo.optional(), region: region.optional() },
      annotations: { readOnlyHint: true },
    },
    async (input) => answer(async () => text(await asciiTool(ws, input))),
  );

  tool(
    "dgpx_steps",
    {
      description: "Which ops wrote one pixel (file:line:col), which shows, then swap/reduce/outline; follows stamps, bases, scenes.",
      inputSchema: {
        path: file,
        asset: z.string(),
        x: px.describe("As dgpx_look shows the frame"),
        y: px,
        frame: frameNo.optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (input) => answer(async () => text(await stepsTool(ws, input))),
  );

  tool(
    "dgpx_describe",
    {
      description: "A scene() as text: per place() its box, share hidden, edge contrast with what is behind, motion, loop cuts; a pose() anim's layer paths; or an fx's px, box and keys by frame.",
      inputSchema: {
        path: file,
        asset: z.string(),
        frame: frameNo.optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (input) => answer(async () => text(await describeTool(ws, input))),
  );

  tool(
    "dgpx_check",
    {
      description: "Check the file: ok, errors, warnings, LOOK entries to read, rules that ran and notRun.",
      inputSchema: { path: file, assets: z.array(z.string()).optional() },
      annotations: { readOnlyHint: true },
    },
    async (input) => answer(async () => json(await checkTool(ws, input))),
  );

  tool(
    "dgpx_approve",
    {
      description: "Approve frames; dgpx_check and dgpx_look report later changes.",
      inputSchema: {
        path: file,
        assets: z.union([z.string(), z.array(z.string())]),
        frames: z.string().optional().describe('Default "all"'),
        state: z.enum(["approved", "tentative", "draft"]).optional(),
      },
    },
    async (input) => answer(async () => text(await approveTool(ws, input))),
  );

  tool(
    "dgpx_export",
    {
      description: "Write the targets' files under outDir. Default: all assets but parts, all sheets.",
      inputSchema: {
        path: file,
        assets: z.array(z.string()).optional().describe("Assets or sheets"),
        targets: z.array(z.enum(TARGETS as [string, ...string[]])).min(1),
        outDir: z.string().describe("Relative to the work folder"),
        share: z.number().int().min(1).max(32).optional().describe("Scale of share copies (4)"),
        ppu: z.number().positive().optional().describe("Sheets' pixels per unit (32)"),
        palette,
        normal: z.enum(NORMAL_FORMATS as [NormalFormat, ...NormalFormat[]]).optional().describe("Normal maps: opengl (default) or directx"),
        rgba: z.boolean().optional().describe("PNGs as RGBA"),
      },
    },
    async (input) => answer(async () => json(await exportTool(ws, { ...input, targets: input.targets as (typeof TARGETS)[number][] }))),
  );

  tool(
    "dgpx_import",
    {
      description:
        "A scaled-up or generated pixel image (PNG) into a png: part on the art's palette.",
      inputSchema: {
        image: z.string().describe("PNG in the work folder"),
        path: file.describe("Art file whose palette to fit"),
        out: z.string().describe("PNG part, in the art file's folder"),
        pixel: z.number().min(2).optional().describe("Cell size in image px"),
        cells: z.array(z.number()).optional().describe("Asked [w, h]"),
        fixed: z.boolean().optional().describe("Fixed steps"),
        maxKeys: z.number().int().min(1).max(4096).optional().describe("At most this many keys"),
        alpha: z.number().int().min(1).max(255).optional().describe("Drawn from alpha (128)"),
        background: z.union([z.boolean(), z.string()]).optional().describe("Clear the ground: true or its key"),
        overwrite: z.boolean().optional(),
      },
    },
    async (input) => answer(async () => pictured(await importTool(ws, input))),
  );

  // only with providers set up, so no one else carries its schema
  if (env[PROVIDERS_ENV]) {
    tool(
      "dgpx_generate",
      {
        description: "Images from your providers ($DGPX_PROVIDERS), kept under out with a .json record, for dgpx_import.",
        inputSchema: {
          prompt: z.string(),
          w: z.number().int().min(1).max(1024).optional().describe("Drawing size in pixels"),
          h: z.number().int().min(1).max(1024).optional(),
          provider: z.string().optional().describe("Default: the only one"),
          count: z.number().int().min(1).max(GEN_COUNT_MAX).optional(),
          seed: z.number().int().optional(),
          path: file.optional().describe("Its palette goes to the provider"),
          base: z.string().optional().describe("Asset[#frame] of path to edit"),
          reference: z.string().optional().describe("PNG to follow"),
          out: z.string().optional().describe("Folder (gen)"),
        },
      },
      async (input, extra) =>
        answer(async () => {
          // a provider takes a minute or two: send progress if the client asked for it
          const token = extra._meta?.progressToken;
          const started = Date.now();
          const tick =
            token === undefined
              ? undefined
              : setInterval(() => {
                  const seconds = Math.round((Date.now() - started) / 1000);
                  extra.sendNotification({ method: "notifications/progress", params: { progressToken: token, progress: seconds, message: `waiting for the provider, ${seconds} s` } }).catch(() => {});
                }, PROGRESS_MS);
          try {
            return pictured(await generateTool(ws, input, loadProviders(env)));
          } finally {
            if (tick) clearInterval(tick);
          }
        }),
    );
  }

  tool(
    "dgpx_patch",
    {
      description: "Replace exact text in an art file; kept only if it still loads. Lists build errors, or shows asset.",
      inputSchema: {
        path: file,
        edits: z.array(z.object({ old: z.string(), new: z.string() })).min(1),
        asset: z.string().optional().describe("Shown after, as dgpx_look"),
      },
    },
    async (input) => answer(async () => pictured(await patchTool(ws, input))),
  );

  // list the carried schemas instead of the SDK's own
  server.server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: carried }));
  return server;
}
