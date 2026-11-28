// Images from a configured provider, kept in the work folder with a .json record (provider, model, seed, cost, prompt) for import.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { rgbOf, toHex } from "../core/color.ts";
import { DgpxError } from "../core/errors.ts";
import { fwd } from "../core/paths.ts";
import { type GenRequest, loadProviders, pickProvider, PROTOCOL, type ProviderEntry, runProvider } from "../gen/provider.ts";
import { decodePng, encodePng, encodeRgbaPng, type Rgba } from "../output/png.ts";
import type { Raster } from "../render/raster.ts";
import { withArt } from "./art.ts";
import { BASE_GROUND } from "./import.ts";
import type { Art, Workspace } from "./workspace.ts";

/** Max preview side in px; the files keep the full images. */
const GEN_PREVIEW = 512;
export const GEN_COUNT_MAX = 4;
/** A base's long side in px, about, after scaling up by whole blocks. */
const BASE_SIDE = 1536;
/** A base's mask opens its clear cells and those within this many 8-way steps, where a new part joins the drawing. */
export const MASK_AROUND = 2;

/** The frame a base names ("asset" or "asset#frame") and where it comes from. */
function baseFrame(art: Art, name: string): { asset: string; frame: number; raster: Raster } {
  const m = /^([^#]+)(?:#(\d+))?$/.exec(name);
  if (!m) throw new DgpxError("option", `base '${name}' is not "asset" or "asset#frame"`);
  const [asset, frame] = [m[1], Number(m[2] ?? 0)];
  if (!art.project.assets.has(asset)) throw new DgpxError("option", `base '${asset}' is not an asset of the art file`, { hint: `assets: ${[...art.project.assets.keys()].join(" ")}` });
  const frames = art.renderer.build(asset).frames;
  if (frame >= frames.length) throw new DgpxError("option", `base '${name}': '${asset}' has ${frames.length} frame${frames.length === 1 ? "" : "s"}`);
  return { asset, frame, raster: frames[frame] };
}

/** A copy that fits GEN_PREVIEW, nearest pixel (whole steps, so a pixel grid stays even). */
function preview(img: Rgba): Uint8Array {
  const step = Math.ceil(Math.max(img.w, img.h) / GEN_PREVIEW);
  if (step <= 1) return encodeRgbaPng(img.w, img.h, img.data);
  const w = Math.floor(img.w / step);
  const h = Math.floor(img.h / step);
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.set(img.data.subarray(((y * step) * img.w + x * step) * 4, ((y * step) * img.w + x * step) * 4 + 4), (y * w + x) * 4);
  return encodeRgbaPng(w, h, out);
}

export interface Generated {
  /** The size and image count asked for, and the art file whose palette was sent. */
  size: [number, number];
  asked: number;
  art?: string;
  /** The base sent as the only reference: its frame, the image and mask files, and their scale. */
  base?: { asset: string; frame: number; image: string; mask: string; scale: number };
  /** Each kept image: file, size, the provider's details, and a preview. */
  images: { file: string; w: number; h: number; model?: string; seed?: number; cost?: string; preview: Uint8Array }[];
}

export async function generateImages(
  ws: Workspace,
  input: { prompt: string; w?: number; h?: number; provider?: string; count?: number; seed?: number; path?: string; base?: string; reference?: string; out?: string },
  providers: Map<string, ProviderEntry> | undefined = loadProviders(),
): Promise<Generated> {
  const [name, entry] = pickProvider(providers, input.provider);
  if (!input.prompt.trim()) throw new DgpxError("option", "prompt is empty");
  const count = input.count ?? 1;
  if (!(Number.isInteger(count) && count >= 1 && count <= GEN_COUNT_MAX)) throw new DgpxError("option", `count is ${count}; it is 1 to ${GEN_COUNT_MAX}`);
  if (input.seed !== undefined && !Number.isInteger(input.seed)) throw new DgpxError("option", `seed is ${input.seed}; it is a whole number`);
  const outAbs = ws.resolve(input.out ?? "gen", "out");
  let reference: string | undefined;
  if (input.reference !== undefined) {
    if (input.base !== undefined) throw new DgpxError("option", "base and reference together: the base is the reference", { hint: "a second reference image breaks the grid the base keeps; give one of them" });
    reference = ws.resolve(input.reference, "reference");
    if (!existsSync(reference)) throw new DgpxError("read", `'${input.reference}' does not exist`);
    if (!/\.png$/i.test(reference)) throw new DgpxError("option", `reference '${input.reference}' is not a PNG`);
  }
  if (input.base !== undefined && input.path === undefined) throw new DgpxError("option", `base '${input.base}' needs path: the art file it is an asset of`);
  const { palette, base } = input.path === undefined ? { palette: undefined, base: undefined } : await withArt(ws, input.path, (art) => ({ palette: art.renderer.colors().slice(0, art.renderer.fileKeys.length), base: input.base === undefined ? undefined : baseFrame(art, input.base) }));
  const [w, h] = base ? [base.raster.w, base.raster.h] : [input.w, input.h];
  for (const [k, v, given] of [["w", w, input.w], ["h", h, input.h]] as const) {
    if (!(Number.isInteger(v) && v! >= 1 && v! <= 1024)) throw new DgpxError("option", `${k} is ${v}; it is the drawing's size in pixels, 1 to 1024`);
    if (base && given !== undefined && given !== v) throw new DgpxError("option", `${k} is ${given}, but base '${input.base}' is ${w}x${h}`, { hint: "leave w and h out: the base gives them" });
  }

  mkdirSync(outAbs, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const stem0 = `${stamp}-${name.replace(/[^A-Za-z0-9_-]/g, "_")}`;
  // the base scaled up by whole blocks, clear cells magenta; also kept at 1x to compare imports with.
  // Its mask is transparent over the clear cells and those near them
  let baseRecord: Record<string, unknown> | undefined;
  let baseReq: GenRequest["base"];
  if (base) {
    const scale = Math.max(1, Math.floor(BASE_SIDE / Math.max(w!, h!)));
    const open = new Uint8Array(w! * h!);
    for (let y = 0; y < h!; y++) {
      for (let x = 0; x < w!; x++) {
        if (base.raster.get(x, y) !== 0) continue;
        for (let oy = Math.max(0, y - MASK_AROUND); oy <= Math.min(h! - 1, y + MASK_AROUND); oy++) {
          for (let ox = Math.max(0, x - MASK_AROUND); ox <= Math.min(w! - 1, x + MASK_AROUND); ox++) open[oy * w! + ox] = 1;
        }
      }
    }
    const big = new Uint8Array(w! * scale * h! * scale * 4);
    const mask = new Uint8Array(big.length);
    for (let y = 0; y < h! * scale; y++) {
      for (let x = 0; x < w! * scale; x++) {
        const [cx, cy] = [Math.floor(x / scale), Math.floor(y / scale)];
        const v = base.raster.get(cx, cy);
        const c = v === 0 ? BASE_GROUND : palette![v - 1];
        big.set([...rgbOf(c), 0xff], (y * w! * scale + x) * 4);
        mask[(y * w! * scale + x) * 4 + 3] = open[cy * w! + cx] ? 0 : 0xff;
      }
    }
    const [bigAbs, maskAbs, oneAbs] = ["base", "mask", "base1x"].map((s) => path.join(outAbs, `${stem0}-${s}.png`));
    writeFileSync(bigAbs, encodeRgbaPng(w! * scale, h! * scale, big));
    writeFileSync(maskAbs, encodeRgbaPng(w! * scale, h! * scale, mask));
    writeFileSync(oneAbs, encodePng(base.raster, palette!));
    reference = bigAbs;
    baseReq = { image: bigAbs, mask: maskAbs, scale };
    baseRecord = { art: input.path, asset: base.asset, frame: base.frame, scale, image: ws.rel(bigAbs), mask: ws.rel(maskAbs), cells: ws.rel(oneAbs) };
  }

  const tmp = mkdtempSync(path.join(tmpdir(), "dgpx-gen-"));
  try {
    const req: GenRequest = {
      protocol: PROTOCOL,
      prompt: input.prompt,
      width: w!,
      height: h!,
      count,
      ...(input.seed !== undefined ? { seed: input.seed } : {}),
      ...(palette ? { palette: palette.map(toHex) } : {}),
      ...(reference ? { reference } : {}),
      ...(baseReq ? { base: baseReq } : {}),
      outDir: fwd(tmp),
    };
    const made = await runProvider(name, entry, req);

    const images: Generated["images"] = [];
    made.forEach((m, i) => {
      const bytes = new Uint8Array(readFileSync(path.join(tmp, m.file)));
      let img: Rgba;
      try {
        img = decodePng(bytes);
      } catch (e) {
        throw new DgpxError("provider", `provider '${name}' wrote '${m.file}', which is not a PNG: ${(e as Error).message}`);
      }
      let stem = `${stem0}-${i + 1}`;
      for (let n = 2; existsSync(path.join(outAbs, `${stem}.png`)); n++) stem = `${stem0}-${i + 1}-${n}`;
      writeFileSync(path.join(outAbs, `${stem}.png`), bytes);
      const record = {
        provider: name,
        ...(m.model ? { model: m.model } : {}),
        ...(m.seed !== undefined ? { seed: m.seed } : {}),
        ...(m.cost ? { cost: m.cost } : {}),
        prompt: input.prompt,
        width: w,
        height: h,
        ...(input.path ? { art: input.path } : {}),
        ...(input.reference ? { reference: input.reference } : {}),
        ...(baseRecord ? { base: baseRecord } : {}),
        created: new Date().toISOString(),
      };
      writeFileSync(path.join(outAbs, `${stem}.json`), JSON.stringify(record, null, 2) + "\n");
      images.push({ file: ws.rel(path.join(outAbs, `${stem}.png`)), w: img.w, h: img.h, ...(m.model ? { model: m.model } : {}), ...(m.seed !== undefined ? { seed: m.seed } : {}), ...(m.cost ? { cost: m.cost } : {}), preview: preview(img) });
    });
    return {
      size: [w!, h!],
      asked: count,
      ...(input.path ? { art: input.path } : {}),
      ...(base && baseRecord ? { base: { asset: base.asset, frame: base.frame, image: baseRecord.image as string, mask: baseRecord.mask as string, scale: baseRecord.scale as number } } : {}),
      images,
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
