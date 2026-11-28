// Colors as 0xRRGGBBAA numbers.
import type { Color } from "./model.ts";

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** "#rgb", "#rrggbb" or "rrggbb" as an opaque color; undefined for anything else. */
export function parseHex(text: string): Color | undefined {
  const m = HEX.exec(text.trim());
  if (!m) return undefined;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return ((parseInt(h, 16) << 8) | 0xff) >>> 0;
}

export function toHex(color: Color): string {
  return "#" + (color >>> 8).toString(16).padStart(6, "0");
}

/** A color's red, green and blue, each 0 to 255. */
export function rgbOf(color: Color): [number, number, number] {
  return [color >>> 24, (color >>> 16) & 0xff, (color >>> 8) & 0xff];
}

/** A color's red, green, blue and alpha, each 0 to 255. */
export function rgbaOf(color: Color): [number, number, number, number] {
  return [color >>> 24, (color >>> 16) & 0xff, (color >>> 8) & 0xff, color & 0xff];
}

/** The color of red, green, blue and alpha, each a whole number 0 to 255; opaque when no alpha is given. */
export function colorOf(r: number, g: number, b: number, a = 0xff): Color {
  return ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
}

/** The px at byte `o` of RGBA data as 0xRRGGBB (no alpha). */
export function rgbAt(data: ArrayLike<number>, o: number): number {
  return (data[o] << 16) | (data[o + 1] << 8) | data[o + 2];
}

/** An sRGB channel (0 to 1) in linear light. */
export const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
