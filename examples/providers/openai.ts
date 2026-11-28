// Example provider for dgpx_generate: OpenAI's image API. Not part of doggo-pixel; copy it and name it in your providers file:
// { "providers": { "gpt": { "run": ["node", "<path>/openai.ts"] } } }.
// Reads OPENAI_API_KEY and OPENAI_IMAGE_MODEL (default gpt-image-2) from its environment.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const req = JSON.parse(readFileSync(0, "utf8"));
const key = process.env.OPENAI_API_KEY;
if (!key) {
  console.error("set OPENAI_API_KEY in the environment the MCP server runs in");
  process.exit(1);
}
const model = process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-2";

// the model draws big and smooth, so ask for what dgpx_import can snap to a grid; a base goes to the edits endpoint with its mask
const prompt = [
  req.prompt,
  req.base
    ? `Edit the attached image, an exact ${req.width}x${req.height} pixel grid shown at ${req.base.scale}x: draw only where the mask is open, keep every other pixel as it is, and keep the flat magenta (#FF00FF) background.`
    : "",
  `Pixel art meant for a ${req.width}x${req.height} pixel sprite: large hard square pixels, no anti-aliasing, a clean dark outline, one plain flat background color.`,
  req.palette ? `Use only these colors: ${req.palette.join(", ")}.` : "",
]
  .filter(Boolean)
  .join(" ");
const size = req.width === req.height ? "1024x1024" : req.width > req.height ? "1536x1024" : "1024x1536";

let res: Response;
if (req.reference) {
  // a reference image goes to the edits endpoint
  const form = new FormData();
  form.append("model", model);
  form.append("prompt", prompt);
  form.append("n", String(req.count));
  form.append("size", size);
  form.append("image", new Blob([readFileSync(req.reference)], { type: "image/png" }), path.basename(req.reference));
  // transparent where the image may change
  if (req.base) form.append("mask", new Blob([readFileSync(req.base.mask)], { type: "image/png" }), path.basename(req.base.mask));
  res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
} else {
  res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt, n: req.count, size, output_format: "png" }),
  });
}
if (!res.ok) {
  console.error(`OpenAI answered ${res.status}: ${await res.text()}`);
  process.exit(1);
}
const body = (await res.json()) as { data?: { b64_json?: string }[] };
const images = (body.data ?? []).flatMap((d, i) => {
  if (!d.b64_json) return [];
  const file = `${i + 1}.png`;
  writeFileSync(path.join(req.outDir, file), Buffer.from(d.b64_json, "base64"));
  return [{ file, model }];
});
console.log(JSON.stringify({ images }));
