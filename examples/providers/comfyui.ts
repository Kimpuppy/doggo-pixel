// An example provider for dgpx_generate: a ComfyUI server, local or remote. Not part of doggo-pixel; copy and change it, and name
// it in your providers file: { "providers": { "comfy": { "run": ["node", "<path>/comfyui.ts"] } } }.
// It reads COMFYUI_WORKFLOW (a workflow saved with ComfyUI's "Export (API)") and COMFYUI_URL (default http://127.0.0.1:8188)
// from its environment. The model, LoRAs and sampler come from the workflow; these strings in it are filled in for each run:
//   {{prompt}}                 the request's prompt, also inside a longer text ("pixel art, {{prompt}}")
//   {{seed}} {{width}} {{height}}   numbers: the seed, and an image size with a long side of 1024
//   {{reference}} {{mask}}     the reference (or base) image and the base's mask, uploaded to the server
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const req = JSON.parse(readFileSync(0, "utf8"));
const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};
const file = process.env.COMFYUI_WORKFLOW ?? fail("set COMFYUI_WORKFLOW to a workflow saved with ComfyUI's Export (API)");
const url = (process.env.COMFYUI_URL ?? "http://127.0.0.1:8188").replace(/\/+$/, "");
const workflow = readFileSync(file, "utf8");
if (!workflow.includes("{{prompt}}")) fail(`the workflow '${file}' has no {{prompt}} to fill in`);
for (const [key, given] of [["reference", req.reference], ["mask", req.base]] as const) {
  if (workflow.includes(`{{${key}}}`) && !given) fail(`the workflow uses {{${key}}}, but the request has no ${key === "mask" ? "base" : "reference or base"}`);
}
const model = `comfyui:${path.basename(file)}`;

async function call(route: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url + route, init);
  } catch (e) {
    return fail(`can't reach ComfyUI at ${url}: ${(e as Error).message}`);
  }
  if (!res.ok) fail(`ComfyUI answered ${res.status} to ${route}: ${await res.text()}`);
  return res;
}

/** Uploads a PNG to the server's input folder; the name a LoadImage node takes. */
async function upload(png: string): Promise<string> {
  const form = new FormData();
  form.append("image", new Blob([readFileSync(png)], { type: "image/png" }), path.basename(png));
  form.append("overwrite", "true");
  const { name, subfolder } = (await (await call("/upload/image", { method: "POST", body: form })).json()) as { name: string; subfolder?: string };
  return subfolder ? `${subfolder}/${name}` : name;
}

/** The workflow with its {{key}}s filled in: a string that is only one becomes the value itself (a number stays a number). */
function fill(node: unknown, values: Record<string, string | number>): unknown {
  if (typeof node === "string") {
    const whole = /^\{\{(\w+)\}\}$/.exec(node);
    if (whole && whole[1] in values) return values[whole[1]];
    return node.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
  }
  if (Array.isArray(node)) return node.map((n) => fill(n, values));
  if (node && typeof node === "object") return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, fill(v, values)]));
  return node;
}

// the model draws big; dgpx_import snaps it to the grid: long side 1024, both sides whole steps of 64
const long = Math.max(req.width, req.height);
const side = (n: number) => Math.max(64, Math.round((1024 * n) / long / 64) * 64);
const values: Record<string, string | number> = { prompt: req.prompt, width: side(req.width), height: side(req.height) };
if (req.reference && workflow.includes("{{reference}}")) values.reference = await upload(req.reference);
if (req.base && workflow.includes("{{mask}}")) values.mask = await upload(req.base.mask);

type Saved = { filename: string; subfolder: string; type: string };
type Entry = { status?: { status_str?: string; messages?: [string, { exception_message?: string; node_type?: string }][] }; outputs?: Record<string, { images?: Saved[] }> };

// one run per seed until there are as many images as asked (a batch workflow makes several per run)
const client_id = randomUUID();
const first = req.seed ?? Math.floor(Math.random() * 2 ** 32);
const images: { file: string; seed: number; model: string }[] = [];
for (let run = 0; images.length < req.count; run++) {
  const seed = first + run;
  const prompt = fill(JSON.parse(workflow), { ...values, seed });
  const { prompt_id } = (await (await call("/prompt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, client_id }) })).json()) as { prompt_id: string };
  // a run is in the history once it has finished, well or not
  let entry: Entry | undefined;
  while (!(entry = ((await (await call(`/history/${prompt_id}`)).json()) as Record<string, Entry>)[prompt_id])) await new Promise((r) => setTimeout(r, 1000));
  if (entry.status?.status_str === "error") {
    const err = entry.status.messages?.find(([kind]) => kind === "execution_error")?.[1];
    fail(`the workflow failed${err ? ` in ${err.node_type}: ${err.exception_message}` : ""}`);
  }
  const made = Object.values(entry.outputs ?? {}).flatMap((o) => o.images ?? []);
  const saved = made.some((m) => m.type === "output") ? made.filter((m) => m.type === "output") : made;
  if (saved.length === 0) fail("the workflow ran without an image; end it in a SaveImage node");
  for (const s of saved.slice(0, req.count - images.length)) {
    const png = new Uint8Array(await (await call(`/view?${new URLSearchParams({ filename: s.filename, subfolder: s.subfolder, type: s.type })}`)).arrayBuffer());
    const name = `${images.length + 1}.png`;
    writeFileSync(path.join(req.outDir, name), png);
    images.push({ file: name, seed, model });
  }
}
console.log(JSON.stringify({ images }));
