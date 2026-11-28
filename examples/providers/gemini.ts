// Example provider for dgpx_generate: Gemini's image models through the Interactions API. Not part of doggo-pixel; copy it and name it
// in your providers file: { "providers": { "gemini": { "run": ["node", "<path>/gemini.ts"] } } }.
// Reads GEMINI_API_KEY and GEMINI_IMAGE_MODEL (default gemini-nano-banana-2.1) from its environment.
// The image is read from a "model_output" step and from "outputs".
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const req = JSON.parse(readFileSync(0, "utf8"));
const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error("set GEMINI_API_KEY in the environment the MCP server runs in");
  process.exit(1);
}
const model = process.env.GEMINI_IMAGE_MODEL ?? "gemini-nano-banana-2.1";

// the model draws big and smooth, so ask for what dgpx_import can snap to a grid; a base is a drawing to edit (also the reference)
const prompt = [
  req.prompt,
  req.base
    ? `Edit the attached image, an exact ${req.width}x${req.height} pixel grid shown at ${req.base.scale}x: draw only in its magenta area and where the new part covers or joins the drawing right next to it, keep every other pixel as it is, and keep the flat magenta (#FF00FF) background.`
    : "",
  `Pixel art meant for a ${req.width}x${req.height} pixel sprite: large hard square pixels, no anti-aliasing, a clean dark outline, one plain flat background color.`,
  req.palette ? `Use only these colors: ${req.palette.join(", ")}.` : "",
]
  .filter(Boolean)
  .join(" ");
const ratio = req.width === req.height ? "1:1" : req.width > req.height ? "4:3" : "3:4";
const input: unknown[] = [{ type: "text", text: prompt }];
if (req.reference) input.push({ type: "image", mime_type: "image/png", data: readFileSync(req.reference).toString("base64") });

type Block = { type?: string; data?: string };
const imagesIn = (v: { steps?: { type?: string; content?: Block[] }[]; outputs?: Block[] }): string[] =>
  [...(v.steps ?? []).filter((s) => s.type === "model_output").flatMap((s) => s.content ?? []), ...(v.outputs ?? [])]
    .filter((b) => b.type === "image" && b.data)
    .map((b) => b.data!);

// one image per interaction
const images: { file: string; model: string }[] = [];
for (let i = 0; i < req.count; i++) {
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ model, input, response_format: { type: "image", mime_type: "image/png", aspect_ratio: ratio } }),
  });
  if (!res.ok) {
    console.error(`Gemini answered ${res.status}: ${await res.text()}`);
    process.exit(1);
  }
  const data = imagesIn(await res.json()).at(-1);
  if (!data) {
    console.error("Gemini answered without an image");
    process.exit(1);
  }
  const file = `${i + 1}.png`;
  writeFileSync(path.join(req.outDir, file), Buffer.from(data, "base64"));
  images.push({ file, model });
}
console.log(JSON.stringify({ images }));
