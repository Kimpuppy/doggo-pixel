// A worker thread of allPixels: one art file's images compared with the kept ones, or kept.
import { comparePixels, keepPixels, type PixelItem } from "./pixels.ts";
import { served } from "./pool.ts";

served<{ item: PixelItem; keep: boolean }, { differs: string[]; images: number }>(async ({ item, keep }) => (keep ? { differs: [], images: await keepPixels(item) } : { differs: await comparePixels(item), images: 0 }));
