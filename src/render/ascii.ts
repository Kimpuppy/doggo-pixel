// A raster as text: one palette key per pixel, "." for clear. What dgpx_ascii will print.
import type { Raster } from "./raster.ts";

export function ascii(r: Raster, keys: string[]): string {
  const rows: string[] = [];
  for (let y = 0; y < r.h; y++) {
    let row = "";
    for (let x = 0; x < r.w; x++) {
      const v = r.get(x, y);
      row += v === 0 ? "." : keys[v - 1];
    }
    rows.push(row);
  }
  return rows.join("\n");
}
