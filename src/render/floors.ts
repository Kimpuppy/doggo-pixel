// The floors an asset's drawing lies on, by row: noted as drawn, then mirrored and moved with its frames.
import type { Renderer } from "./build.ts";
import type { Ctx } from "./built.ts";
import type * as particles from "./particles.ts";

/** Floors ("row" or "low,high") after my mirrors the top half down: top ones doubled, bottom ones dropped, middle ones kept. */
export function mirroredFloors(floors: Iterable<string>, h: number): string[] {
  const half = Math.floor(h / 2);
  return [...floors].flatMap((rows) => {
    const span = rows.split(",").map(Number);
    if (span.every((r) => r < half)) return [rows, span.map((r) => h - 1 - r).reverse().join(",")];
    return span.every((r) => r >= h - half) ? [] : [rows];
  });
}

/** A floor moved with an asset's flip, rot and outline; none after a quarter turn. */
export function movedFloor(rows: string, h: number, o: { flip?: unknown; rot?: unknown; outline?: unknown; outline8?: unknown }): string | undefined {
  let span = rows.split(",").map(Number);
  const mirror = () => (span = span.map((r) => h - 1 - r).reverse());
  if (typeof o.flip === "string" && o.flip.includes("y")) mirror();
  if (o.rot === 90 || o.rot === 270) return undefined;
  if (o.rot === 180) mirror();
  const grown = (o.outline !== undefined ? 1 : 0) + (o.outline8 !== undefined ? 1 : 0);
  return span.map((r) => r + grown).join(",");
}

/** Notes a floor the asset being drawn lies on, "row" or "low,high"; laid: said by onFloor. */
export function noteFloor(renderer: Renderer, c: Ctx, floor: particles.Range, laid = false): void {
  const rows = Array.isArray(floor) ? floor.join(",") : `${floor}`;
  if (laid) renderer.saysOnFloor.add(c.asset);
  if (c.ground) (laid ? c.ground.laid : c.ground.floors).add(rows);
  else addFloor(laid ? renderer.laid : renderer.floors, c.asset, rows);
}

export function addFloor(into: Map<string, Set<string>>, asset: string, rows: string): void {
  const had = into.get(asset);
  if (had) had.add(rows);
  else into.set(asset, new Set([rows]));
}
