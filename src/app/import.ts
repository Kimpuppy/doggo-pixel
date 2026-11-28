// Imports an image as a png: part on an art file's palette, with its history file beside it and the findings as data.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { rgbAt } from "../core/color.ts";
import { DgpxError } from "../core/errors.ts";
import type { Color } from "../core/model.ts";
import { fwd } from "../core/paths.ts";
import { type Compared, compareWithBase } from "../imaging/compare.ts";
import { historyPath, type PartHistory, writeHistory } from "../imaging/history.ts";
import { importImage } from "../imaging/import.ts";
import { decodePng, encodePng } from "../output/png.ts";
import { ascii } from "../render/ascii.ts";
import { Raster } from "../render/raster.ts";
import { withArt } from "./art.ts";
import { lookImage } from "./look.ts";
import type { Workspace } from "./workspace.ts";

/** The largest image side an import reads, in px. */
export const IMPORT_MAX = 4096;
/** The ground sent under a base's clear cells: magenta, which no drawing uses. */
export const BASE_GROUND = 0xff00ffff;

export interface ImportedPart {
  /** The part's path from the work folder and from the art file, and a sprite name for it. */
  out: string;
  fromArt: string;
  name: string;
  /** The image's size, and what the import made of it. */
  image: [number, number];
  result: NonNullable<ReturnType<typeof importImage>>;
  /** The cells the cut holds, before any shrink. */
  cut: [number, number];
  /** Where the asked size came from: given, or the record beside the image; none if no size was asked. */
  cellsFrom?: { given: true } | { record: string };
  /** The art's own keys, those the part uses, and whether the art has ramps (a shrink votes by them). */
  keys: string[];
  used: string[];
  ramps: boolean;
  /**
   * The base it was generated on. skipped: the background guess was dropped; gone: the kept base is missing; size: the base's,
   * with `compared` when the part matches it.
   */
  base?: { name: string; skipped: boolean; gone?: string; size?: [number, number]; compared?: Compared };
  /** The part's history file, relative to the work folder. */
  history: string;
  /** The part scaled to look at. */
  png?: Uint8Array;
}

export async function importPart(
  ws: Workspace,
  input: { image: string; path: string; out: string; pixel?: number; cells?: number[]; fixed?: boolean; maxKeys?: number; alpha?: number; background?: boolean | string; overwrite?: boolean },
): Promise<ImportedPart> {
  const imageAbs = ws.resolve(input.image, "image");
  const outAbs = ws.resolve(input.out, "out");
  if (!existsSync(imageAbs)) throw new DgpxError("read", `'${input.image}' does not exist`);
  if (!/\.png$/i.test(input.image)) throw new DgpxError("option", `'${input.image}' is not a PNG`, { tip: "import-png" });
  if (!/\.png$/i.test(input.out)) throw new DgpxError("option", `out '${input.out}' does not end in .png`);
  if (existsSync(outAbs) && !input.overwrite) throw new DgpxError("option", `'${input.out}' already exists`, { hint: "give another out, or overwrite: true" });
  if (input.pixel !== undefined && !(input.pixel >= 2)) throw new DgpxError("option", `pixel is ${input.pixel}; a cell is 2 image pixels or more`);
  if (input.maxKeys !== undefined && !(Number.isInteger(input.maxKeys) && input.maxKeys >= 1)) throw new DgpxError("option", `maxKeys is ${input.maxKeys}; it is how many keys to keep, 1 or more`);
  if (input.alpha !== undefined && !(input.alpha >= 1 && input.alpha <= 255)) throw new DgpxError("option", `alpha is ${input.alpha}; it is 1 to 255`);
  if (input.cells !== undefined && !(input.cells.length === 2 && input.cells.every((n) => Number.isInteger(n) && n >= 1 && n <= 1024))) {
    throw new DgpxError("option", `cells is ${JSON.stringify(input.cells)}; it is [across, down], whole cells from 1 to 1024`);
  }
  // the size asked for: given, or from dgpx_generate's .json record beside the image
  let cells = input.cells as [number, number] | undefined;
  let cellsFrom = cells ? "given" : "";
  // the record's base, compared with the part; the record also goes into the history
  let baseOf: { name: string; cells: string } | undefined;
  let generated: PartHistory["generated"];
  const recordAbs = imageAbs.replace(/\.png$/i, ".json");
  if (existsSync(recordAbs)) {
    try {
      const rec = JSON.parse(readFileSync(recordAbs, "utf8"));
      if (!cells && Number.isInteger(rec.width) && Number.isInteger(rec.height) && rec.width >= 1 && rec.height >= 1) {
        cells = [rec.width, rec.height];
        cellsFrom = `the record ${ws.rel(recordAbs)}`;
      }
      if (typeof rec.base?.cells === "string") baseOf = { name: `${rec.base.asset}#${rec.base.frame}`, cells: rec.base.cells };
      if (typeof rec.provider === "string" && typeof rec.prompt === "string") {
        generated = {
          provider: rec.provider,
          ...(typeof rec.model === "string" ? { model: rec.model } : {}),
          ...(Number.isInteger(rec.seed) ? { seed: rec.seed } : {}),
          prompt: rec.prompt,
          ...(baseOf ? { base: baseOf.name } : {}),
          ...(typeof rec.created === "string" ? { at: rec.created } : {}),
        };
      }
    } catch {
      // not a record of ours: no size asked
    }
  }

  let img: { w: number; h: number; data: Uint8Array };
  try {
    img = decodePng(new Uint8Array(readFileSync(imageAbs)));
  } catch (e) {
    throw new DgpxError("read", `can't read '${input.image}' as a PNG: ${(e as Error).message}`);
  }
  if (img.w > IMPORT_MAX || img.h > IMPORT_MAX) throw new DgpxError("size", `'${input.image}' is ${img.w}x${img.h}; an import reads ${IMPORT_MAX} px at most on each side`, { tip: "import-size" });

  return withArt(ws, input.path, (art) => {
    // the part must sit where the art file can read it as png:
    const artDir = path.dirname(ws.resolve(art.file));
    const fromArt = fwd(path.relative(artDir, outAbs));
    if (fromArt.startsWith("..")) throw new DgpxError("sandbox", `out '${input.out}' is outside the art file's folder`, { hint: "an art file reads png: parts only inside its own folder" });
    const keys = art.renderer.fileKeys;
    const colors = art.renderer.colors().slice(0, keys.length);
    // with no colours every cell would take a missing key 1
    if (!keys.length) throw new DgpxError("palette", `'${input.path}' has no colors in its palette to fit the image to`, { hint: `give it a palette first, as pal({ k: "#1a1424" }) or use("palette.hex")` });
    let background: true | number | undefined;
    if (input.background === true) background = true;
    else if (typeof input.background === "string") {
      background = keys.indexOf(input.background) + 1;
      if (!background) throw new DgpxError("option", `background '${input.background}' is not a palette key`, { hint: `palette keys: ${keys.join(" ")}` });
    }
    // the palette's ramps, as indices: a shrink votes by material first
    const ramps = art.project.ramps.map((r) => [...r.keys].map((k) => keys.indexOf(k) + 1).filter((v) => v > 0));
    // a part generated on a base has its magenta ground read as clear, so background: true is skipped (a key still clears);
    // where its key matches the base's color, the base's key is kept
    const ground = baseOf ? { groundColor: BASE_GROUND } : {};
    const guessSkipped = baseOf !== undefined && background === true;
    const base = baseOf && baseKeys(ws, baseOf, colors);
    const res = importImage(img, colors, {
      pixel: input.pixel,
      ...(cells ? { cells } : {}),
      fixed: input.fixed,
      ramps,
      maxKeys: input.maxKeys,
      alphaMin: input.alpha,
      background: guessSkipped ? undefined : background,
      ...ground,
      ...(base instanceof Raster ? { base } : {}),
    });
    if (!res) {
      if (input.fixed) throw new DgpxError("grid", `fixed needs a cell size, and '${input.image}' has no steady block size to take one from`, { hint: "give cells (the size asked for) or pixel" });
      throw new DgpxError("grid", `found no pixel grid in '${input.image}'`, { hint: "give pixel: the size of one cell in image pixels" });
    }
    const { raster, diagnosis: d } = res;
    if (raster.w > 1024 || raster.h > 1024) throw new DgpxError("size", `the grid found is ${raster.w}x${raster.h} cells, more than a canvas holds (1024)`, { hint: "give pixel: the size of one cell in image pixels" });
    mkdirSync(path.dirname(outAbs), { recursive: true });
    writeFileSync(outAbs, encodePng(raster, colors));

    const used = [...new Set(raster.data)].filter((v) => v !== 0).sort((a, b) => a - b).map((v) => art.renderer.keys[v - 1]);
    const name = path.basename(outAbs, path.extname(outAbs)).replace(/[^A-Za-z0-9_]/g, "_");
    const [cutW, cutH] = d.shrunk?.from ?? [raster.w, raster.h];
    const s = d.shrunk;
    const compared = base instanceof Raster && base.w === raster.w && base.h === raster.h ? compareWithBase(raster, base) : undefined;
    // the history: source, what the import changed, current keys
    writeHistory(outAbs, {
      format: 1,
      image: ws.rel(imageAbs),
      ...(generated ? { generated } : {}),
      imported: {
        at: new Date().toISOString(),
        method: d.method,
        size: [raster.w, raster.h],
        ...(s ? { shrunkFrom: s.from, ...(s.dots.length ? { dotsKept: s.dots } : {}) } : {}),
        ...(res.background?.cleared ? { groundCleared: res.background.cleared } : {}),
        ...(res.preferred ? { baseKeys: res.preferred } : {}),
        ...(res.materials ? { baseMaterials: res.materials } : {}),
        ...(s ? {} : { cuts: { x: res.x.cuts, y: res.y.cuts } }),
        ...(input.maxKeys !== undefined ? { reducedTo: input.maxKeys } : {}),
      },
      ...(compared ? { base: { kept: compared.kept, drawn: compared.drawn, apart: compared.apart } } : {}),
      keys: ascii(raster, keys).split("\n"),
    });
    const image = lookImage([raster], colors, [0, 0, raster.w, raster.h]);
    return {
      out: ws.rel(outAbs),
      fromArt,
      name,
      image: [img.w, img.h],
      result: res,
      cut: [cutW, cutH],
      ...(cells ? { cellsFrom: cellsFrom === "given" ? { given: true as const } : { record: ws.rel(recordAbs) } } : {}),
      keys,
      used,
      ramps: ramps.length > 0,
      ...(baseOf ? { base: { name: baseOf.name, skipped: guessSkipped, ...(base instanceof Raster ? { size: [base.w, base.h] as [number, number], ...(compared ? { compared } : {}) } : { gone: baseOf.cells }) } } : {}),
      history: ws.rel(historyPath(outAbs)),
      ...(image ? { png: image.png } : {}),
    };
  });
}

/** The kept 1x base as palette keys, or none when gone; a color no longer in the palette gets a key past it (changed). */
function baseKeys(ws: Workspace, base: { name: string; cells: string }, colors: Color[]): Raster | undefined {
  const abs = ws.resolve(base.cells, "base");
  if (!existsSync(abs)) return undefined;
  const png = decodePng(new Uint8Array(readFileSync(abs)));
  // not as a png: part is read (pngPicture): under half alpha is clear, and of two keys of one color the later
  const keyOf = new Map(colors.map((c, i) => [c >>> 8, i + 1]));
  const keys = new Raster(png.w, png.h);
  for (let i = 0; i < png.w * png.h; i++) {
    const o = i * 4;
    if (png.data[o + 3] < 128) continue;
    keys.data[i] = keyOf.get(rgbAt(png.data, o)) ?? 0xffff;
  }
  return keys;
}
