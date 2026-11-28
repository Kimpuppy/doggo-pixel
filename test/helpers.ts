import type { Raster } from "../src/render/raster.ts";
// Loading art files from a virtual folder, recording every read.
import assert from "node:assert/strict";
import path from "node:path";
import { DgpxError } from "../src/core/errors.ts";
import { loadArt, type LoadOptions, type Project } from "../src/sandbox/loader.ts";

export const ROOT = path.resolve("virtual-art").replace(/\\/g, "/");
export const OUTSIDE = path.dirname(ROOT).replace(/\\/g, "/");

/** Files by path relative to ROOT ("../x" lands outside it): text, or bytes for png: parts. */
export function vfs(files: Record<string, string | Uint8Array>) {
  const map = new Map(Object.entries(files).map(([k, v]) => [path.resolve(ROOT, k).replace(/\\/g, "/"), v]));
  const reads: string[] = [];
  const get = (abs: string) => {
    reads.push(abs);
    const v = map.get(abs);
    if (v === undefined) throw new Error(`ENOENT: ${abs}`);
    return v;
  };
  return {
    reads,
    readFile: (abs: string) => String(get(abs)),
    readBinary: (abs: string) => {
      const v = get(abs);
      return typeof v === "string" ? new TextEncoder().encode(v) : v;
    },
  };
}

export async function load(files: Record<string, string | Uint8Array>, options: LoadOptions = {}, entry = "art.dgpx.js"): Promise<{ project: Project; reads: string[] }> {
  const fs = vfs(files);
  const project = await loadArt(`${ROOT}/${entry}`, { readFile: fs.readFile, readBinary: fs.readBinary, ...options });
  return { project, reads: fs.reads };
}

/** The DgpxError loading these files throws, and every path read on the way. */
export async function loadError(files: Record<string, string>, options: LoadOptions = {}): Promise<{ error: DgpxError; reads: string[] }> {
  const fs = vfs(files);
  try {
    const project = await loadArt(`${ROOT}/art.dgpx.js`, { readFile: fs.readFile, ...options });
    project.dispose();
  } catch (e) {
    if (e instanceof DgpxError) return { error: e, reads: fs.reads };
    throw e;
  }
  return assert.fail("expected the load to fail");
}

/** "art.dgpx.js:3:5" and the like. */
export const LOC = /^[\w./-]+:\d+:\d+$/;

/** An anim's frames as drawn, one for each ms given or frame() run, those that came out the same and were joined apart again. */
export const asDrawn = (b: { frames: Raster[]; keptOf?: number[] }): Raster[] => (b.keptOf ? b.keptOf.map((k) => b.frames[k]) : b.frames);
