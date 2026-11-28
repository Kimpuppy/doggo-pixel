// Where a png: part came from (<part>.history.json from dgpx_import): its source image and generation record, the import's own
// fixes, the base kept, and its keys as imported, so later hand edits can be told apart.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { rgbAt } from "../core/color.ts";
import type { AssetDef, Color } from "../core/model.ts";
import { decodePng } from "../output/png.ts";
import { CLEANUP_OPS } from "../render/tidy.ts";

export interface PartHistory {
  format: 1;
  /** The image the part was cut from, relative to the work folder. */
  image: string;
  /** The generation record beside that image (dgpx_generate's .json), when there was one. */
  generated?: { provider: string; model?: string; seed?: number; prompt: string; base?: string; at?: string };
  imported: {
    at: string;
    /** How the cuts were made (the import's diagnosis), and the part's size. */
    method: string;
    size: [number, number];
    /** What the import changed on its own. */
    shrunkFrom?: [number, number];
    /** The cells of the small dots the shrink kept against their material's vote. */
    dotsKept?: [number, number][];
    groundCleared?: number;
    baseKeys?: number;
    baseMaterials?: number;
    /** Where the cells were cut in the image (px), when not shrunk after. */
    cuts?: { x: number[]; y: number[] };
    reducedTo?: number;
  };
  /** How much of what the base drew the generator kept, when it was generated on one. */
  base?: { kept: number; drawn: number; apart: number };
  /** The part's keys as imported: rows, "." clear. */
  keys: string[];
}

/** A part's story, as an asset made from it shows it. */
export interface Lineage {
  /** The part and the image it was cut from, relative to the work folder. */
  part: string;
  image: string;
  provider?: string;
  model?: string;
  imported: string;
  /** The engine's own fixes at import, in words. */
  engine: string[];
  /** The import record's numbers behind those words (dotsKept: how many); none when nothing was fixed. Not kept in approvals. */
  fixes?: { shrunkFrom?: [number, number]; dotsKept?: number; groundCleared?: number; baseKeys?: number; baseMaterials?: number; reducedTo?: number };
  base?: PartHistory["base"];
  /** Pixels of the part changed since it was imported, of `cells` drawn then, and where. */
  edited: number;
  cells: number;
  editedAt?: [number, number, number, number];
  /** The part's size now, when it isn't the imported one (pixels can't be compared then). */
  resized?: [number, number];
  /** Ops the asset draws over the part in the art file (its items and after:), cleanup ops aside. */
  over: number;
  /** The cleanup ops the art file runs on it (close, despeck, ...) and the pixels each changed, when built. */
  cleanup?: string[];
}

/** Where a part's history is kept: beside it, <part>.history.json. */
export function historyPath(partAbs: string): string {
  return partAbs.replace(/\.png$/i, "") + ".history.json";
}

export function writeHistory(partAbs: string, h: PartHistory): void {
  writeFileSync(historyPath(partAbs), JSON.stringify(h, null, 2) + "\n");
}

/** A part's history; none when it has none, or one that can't be read. */
export function readHistory(partAbs: string): PartHistory | undefined {
  const file = historyPath(partAbs);
  if (!existsSync(file)) return undefined;
  try {
    const h = JSON.parse(readFileSync(file, "utf8")) as PartHistory;
    // what lineageOf needs: an imported record and keys as rows
    const i = h?.imported as PartHistory["imported"] | null | undefined;
    const whole = typeof i === "object" && i !== null && typeof i.at === "string" && Array.isArray(i.size) && i.size.length === 2;
    return h?.format === 1 && Array.isArray(h.keys) && h.keys.every((row) => typeof row === "string") && whole ? h : undefined;
  } catch {
    return undefined;
  }
}

/** The story of an asset's png: part, when it has a history; `colors` and `keys` are the palette's. */
export function lineageOf(asset: AssetDef, colors: Color[], keys: string[], rel: (abs: string) => string): Lineage | undefined {
  if (typeof asset.opts.png !== "string") return undefined;
  const partAbs = path.resolve(path.dirname(asset.loc.file), asset.opts.png);
  const h = readHistory(partAbs);
  if (!h) return undefined;
  const i = h.imported;
  const engine = [
    ...(i.shrunkFrom ? [`shrunk from ${i.shrunkFrom.join("x")}${i.dotsKept ? ` (${i.dotsKept.length} small dot${i.dotsKept.length === 1 ? "" : "s"} kept)` : ""}`] : []),
    ...(i.groundCleared ? [`${i.groundCleared} ground cells cleared`] : []),
    ...(i.baseKeys ? [`${i.baseKeys} cell${i.baseKeys === 1 ? "" : "s"} took the base's key`] : []),
    ...(i.baseMaterials ? [`${i.baseMaterials} cell${i.baseMaterials === 1 ? "" : "s"} took the base's material`] : []),
    ...(i.reducedTo ? [`keys reduced to ${i.reducedTo}`] : []),
  ];
  const fixes: NonNullable<Lineage["fixes"]> = {
    ...(i.shrunkFrom ? { shrunkFrom: i.shrunkFrom, ...(i.dotsKept ? { dotsKept: i.dotsKept.length } : {}) } : {}),
    ...(i.groundCleared ? { groundCleared: i.groundCleared } : {}),
    ...(i.baseKeys ? { baseKeys: i.baseKeys } : {}),
    ...(i.baseMaterials ? { baseMaterials: i.baseMaterials } : {}),
    ...(i.reducedTo ? { reducedTo: i.reducedTo } : {}),
  };
  // split by code point: a key past the basic plane is two string units
  const rows = h.keys.map((row) => [...row]);
  const cells = rows.flat().filter((k) => k !== ".").length;
  const lineage: Lineage = {
    part: rel(partAbs),
    image: h.image,
    ...(h.generated ? { provider: h.generated.provider, ...(h.generated.model ? { model: h.generated.model } : {}) } : {}),
    imported: i.at,
    engine,
    ...(engine.length ? { fixes } : {}),
    ...(h.base ? { base: h.base } : {}),
    edited: 0,
    cells,
    over: [...asset.items, ...(asset.opts.after ?? [])].filter((i) => !(i.kind === "op" && CLEANUP_OPS.includes(i.name))).length,
  };
  if (!existsSync(partAbs)) return lineage;
  const png = decodePng(new Uint8Array(readFileSync(partAbs)));
  if (png.w !== i.size[0] || png.h !== i.size[1]) return { ...lineage, resized: [png.w, png.h] };
  // not as a png: part is read (pngPicture): only alpha 0 is clear, a color the palette lacks is "?", and of two keys of one color the later
  const keyOf = new Map(colors.map((c, k) => [c >>> 8, keys[k]]));
  let box: [number, number, number, number] | undefined;
  for (let y = 0; y < png.h; y++) {
    for (let x = 0; x < png.w; x++) {
      const o = (y * png.w + x) * 4;
      const now = png.data[o + 3] === 0 ? "." : (keyOf.get(rgbAt(png.data, o)) ?? "?");
      if (now === rows[y]?.[x]) continue;
      lineage.edited++;
      box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
    }
  }
  return box ? { ...lineage, editedAt: box } : lineage;
}

/** n of `of` as a percentage; some but under half a percent is "<1%". */
export function percentText(n: number, of: number): string {
  const p = of ? Math.round((n / of) * 100) : 0;
  return n && !p ? "<1%" : `${p}%`;
}

/** The day a date was, on this computer's clock: YYYY-MM-DD. */
function day(at: string): string {
  const d = new Date(at);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

/** A part's story in one line: made by, imported, the engine's fixes, the base kept, hand edits since, ops over it. */
export function lineageText(l: Lineage): string {
  const by = l.provider ? ` by ${l.provider}${l.model ? ` (${l.model})` : ""}` : " (no generation record)";
  const engine = [...l.engine, ...(l.cleanup ?? [])].join(", ") || "nothing";
  const base = l.base ? `; the generator kept ${percentText(l.base.kept, l.base.drawn)} of the base` : "";
  const hand = l.resized
    ? `the part is ${l.resized.join("x")} now, edited past comparing`
    : l.edited
      ? `${l.edited} px (${percentText(l.edited, l.cells)} of ${l.cells}) at ${l.editedAt![0]},${l.editedAt![1]}-${l.editedAt![2]},${l.editedAt![3]}`
      : "none";
  return `made: ${l.part} from ${l.image}${by}, imported ${day(l.imported)}; fixed by the engine: ${engine}${base}; edited by hand since: ${hand}; ${l.over} op${l.over === 1 ? "" : "s"} draw${l.over === 1 ? "s" : ""} over it in the art file`;
}
