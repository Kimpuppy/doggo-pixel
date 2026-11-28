// The output images before and after a change: every asset of every example, as the png export writes it,
// kept in test/pixels/ and compared with what the asset builds to now. Where golden.json says a hash moved, this says which pixels.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { exportArt } from "../src/output/export.ts";
import { decodePng } from "../src/output/png.ts";
import { Renderer } from "../src/render/build.ts";
import { loadArt } from "../src/sandbox/loader.ts";
import { inWorkers } from "./pool.ts";
import { SIDE_WORKERS } from "./reports.ts";

export const PIXELS = fileURLToPath(new URL("./pixels/", import.meta.url));
const EXAMPLES = fileURLToPath(new URL("../examples/", import.meta.url));

/** An art file, and the folder under test/pixels/ that holds its assets' images. */
export interface PixelItem {
  dir: string;
  file: string;
  kept: string;
}

/** Every art file whose images are kept: the examples. */
export function pixelItems(): PixelItem[] {
  const stem = (file: string) => file.slice(0, -".dgpx.js".length);
  return readdirSync(EXAMPLES).filter((f) => f.endsWith(".dgpx.js")).sort().map((file) => ({ dir: EXAMPLES, file, kept: path.join(PIXELS, "examples", stem(file)) }));
}

/** Each asset an art file defines itself, with its image as the png export writes it. */
async function imagesOf(item: PixelItem): Promise<{ name: string; frames: number; bytes: Uint8Array }[]> {
  const project = await loadArt(path.join(item.dir, item.file));
  try {
    const r = new Renderer(project);
    const own = [...project.assets.values()].filter((a) => a.loc.file === project.entry).map((a) => a.name).sort();
    return own.map((name) => ({ name, frames: r.build(name).frames.length, bytes: exportArt(r, { targets: ["png"], only: [name] })[0].bytes }));
  } finally {
    project.dispose();
  }
}

/** Writes an art file's images as the ones to compare with from now on; returns how many. */
export async function keepPixels(item: PixelItem): Promise<number> {
  const images = await imagesOf(item);
  rmSync(item.kept, { recursive: true, force: true });
  mkdirSync(item.kept, { recursive: true });
  for (const { name, bytes } of images) writeFileSync(path.join(item.kept, `${name}.png`), bytes);
  return images.length;
}

const hex = (d: Uint8Array, o: number) => (d[o + 3] === 0 ? "clear" : `#${[d[o], d[o + 1], d[o + 2], d[o + 3]].map((v) => v.toString(16).padStart(2, "0")).join("")}`);

/** What differs between an art file's kept images and what it builds to now, one line an asset; none when every pixel is the same. */
export async function comparePixels(item: PixelItem): Promise<string[]> {
  const images = await imagesOf(item);
  const out: string[] = [];
  const kept = existsSync(item.kept) ? readdirSync(item.kept).filter((f) => f.endsWith(".png")) : [];
  for (const f of kept) if (!images.some((i) => `${i.name}.png` === f)) out.push(`${item.file} ${f.slice(0, -4)}: kept, but no longer an asset`);
  for (const { name, frames, bytes } of images) {
    const file = path.join(item.kept, `${name}.png`);
    if (!existsSync(file)) {
      out.push(`${item.file} ${name}: no kept image`);
      continue;
    }
    const [was, now] = [decodePng(new Uint8Array(readFileSync(file))), decodePng(bytes)];
    if (was.w !== now.w || was.h !== now.h) {
      out.push(`${item.file} ${name}: ${was.w}x${was.h} before, ${now.w}x${now.h} now`);
      continue;
    }
    let count = 0;
    let first = -1;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
    for (let i = 0; i < now.w * now.h; i++) {
      const o = i * 4;
      // clear is clear whatever colour lies under it
      const same = was.data[o + 3] === 0 && now.data[o + 3] === 0 ? true : was.data[o] === now.data[o] && was.data[o + 1] === now.data[o + 1] && was.data[o + 2] === now.data[o + 2] && was.data[o + 3] === now.data[o + 3];
      if (same) continue;
      count++;
      if (first < 0) first = i;
      const [x, y] = [i % now.w, Math.floor(i / now.w)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    if (!count) continue;
    // the frames lie side by side, each as wide as the asset
    const fw = now.w / frames;
    const [fx, fy] = [first % now.w, Math.floor(first / now.w)];
    out.push(
      `${item.file} ${name}: ${count} px differ, frames ${Math.floor(x0 / fw)} to ${Math.floor(x1 / fw)}, rows ${y0} to ${y1}; the first in frame ${Math.floor(fx / fw)} at ${fx % fw},${fy}: ${hex(was.data, first * 4)} before, ${hex(now.data, first * 4)} now`,
    );
  }
  return out;
}

/** comparePixels (or keepPixels, with keep) for every art file, in worker threads: the lines of what differs (or how many images were kept). */
export async function allPixels(keep = false): Promise<{ differs: string[]; images: number }> {
  const answers = await inWorkers<{ item: PixelItem; keep: boolean }, { differs: string[]; images: number }>(new URL("./pixels-worker.ts", import.meta.url), pixelItems().map((item) => ({ item, keep })), SIDE_WORKERS);
  return { differs: answers.flatMap((a) => a.differs), images: answers.reduce((n, a) => n + a.images, 0) };
}
