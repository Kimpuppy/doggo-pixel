// A png: part read as palette indices.
import { colorOf } from "../core/color.ts";
import { DgpxError } from "../core/errors.ts";
import type { Loc } from "../core/model.ts";
import { decodePng, type Rgba } from "../output/png.ts";
import type { Renderer } from "./build.ts";
import { describeValue } from "./build-util.ts";
import { Raster } from "./raster.ts";

/**
 * A png: part as palette indices; every pixel is clear (alpha 0) or exactly a palette color.
 * `target` is the path written at `from`, for `owner` (an asset or a split).
 */
export function pngPicture(renderer: Renderer, target: unknown, from: Loc, owner: string): Raster {
  const at = renderer.where(from);
  if (typeof target !== "string" || !/\.png$/i.test(target)) {
    throw new DgpxError("option", `png is ${describeValue(target)}; it is the path of a .png file`, { loc: at, asset: owner });
  }
  let img: Rgba;
  try {
    img = decodePng(renderer.project.readBinary(target, from));
  } catch (e) {
    if (e instanceof DgpxError) throw new DgpxError(e.code, e.message, { loc: e.loc, asset: owner, hint: e.hint, tip: e.tip });
    throw new DgpxError("option", `png '${target}': ${(e as Error).message}`, { loc: at, asset: owner });
  }
  const byColor = new Map<number, number>();
  renderer.fileKeys.forEach((k, i) => {
    const c = renderer.project.palette.get(k)!.color;
    if (!byColor.has(c)) byColor.set(c, i + 1);
  });
  const r = new Raster(img.w, img.h);
  for (let i = 0; i < img.w * img.h; i++) {
    const [red, green, blue, alpha] = img.data.subarray(i * 4, i * 4 + 4);
    if (alpha === 0) continue;
    const x = i % img.w;
    const y = Math.floor(i / img.w);
    const hex = "#" + [red, green, blue].map((n) => n.toString(16).padStart(2, "0")).join("");
    if (alpha !== 255) {
      throw new DgpxError("option", `png '${target}': pixel (${x}, ${y}) is part clear (alpha ${alpha}); a pixel is clear or opaque`, { loc: at, asset: owner });
    }
    const v = byColor.get(colorOf(red, green, blue));
    if (v === undefined) {
      throw new DgpxError("option", `png '${target}': pixel (${x}, ${y}) is ${hex}, which is not a palette color`, {
        loc: at,
        asset: owner,
        hint: "draw it with the project's palette, or add the color with pal()",
      });
    }
    r.data[i] = v;
  }
  return r;
}
