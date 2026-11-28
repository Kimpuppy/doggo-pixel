// One frame of an asset as palette keys, a character a pixel.
import { ascii } from "../render/ascii.ts";
import { checkRegion, frameOf, withArt } from "./art.ts";
import type { Region } from "./look.ts";
import type { Workspace } from "./workspace.ts";

export interface KeyGrid {
  name: string;
  frame: number;
  frames: number;
  /** The part shown, [x, y, w, h], and the asset's size. */
  region: Region;
  size: [number, number];
  /** A string a row, a key a pixel, "." where it is clear. */
  rows: string[];
  /** The keys in it, in order. */
  used: string[];
}

export async function keyGrid(ws: Workspace, input: { path: string; asset: string; frame?: number; region?: Region }): Promise<KeyGrid> {
  return withArt(ws, input.path, (art) => {
    const b = art.renderer.build(input.asset);
    const f = frameOf(b, input.frame ?? 0);
    const [x0, y0, w, h] = checkRegion(input.region, b.w, b.h);
    const rows = ascii(b.frames[f], art.renderer.keys).split("\n").slice(y0, y0 + h).map((r) => [...r].slice(x0, x0 + w).join(""));
    const used = [...new Set(rows.join(""))].filter((ch) => ch !== ".").sort();
    return { name: b.name, frame: f, frames: b.frames.length, region: [x0, y0, w, h], size: [b.w, b.h], rows, used };
  });
}
