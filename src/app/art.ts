// Shared by the tasks: an art file loaded for one task, and parsing the frames and region asked for.
// Errors are DgpxErrors with locations relative to the work folder.
import { DgpxError } from "../core/errors.ts";
import type { Built } from "../render/build.ts";
import type { LoadOptions } from "../sandbox/loader.ts";
import type { Region } from "./look.ts";
import type { Art, Workspace } from "./workspace.ts";

export async function withArt<T>(ws: Workspace, file: string, use: (art: Art) => T | Promise<T>, options?: LoadOptions): Promise<T> {
  const art = await ws.load(file, options);
  try {
    return await use(art);
  } catch (e) {
    throw e instanceof DgpxError ? art.relocate(e) : e;
  } finally {
    art.release();
  }
}

/** The region asked for, cut to the asset; the whole asset when none is. */
export function checkRegion(region: unknown, w: number, h: number): Region {
  if (region === undefined) return [0, 0, w, h];
  if (!Array.isArray(region) || region.length !== 4 || !region.every((n) => Number.isInteger(n))) {
    throw new DgpxError("option", "region is [x, y, w, h] in whole pixels");
  }
  const [x, y, rw, rh] = region as number[];
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(w, x + rw);
  const y1 = Math.min(h, y + rh);
  if (rw < 1 || rh < 1 || x1 <= x0 || y1 <= y0) throw new DgpxError("option", `region ${region.join(",")} is outside the ${w}x${h} asset`);
  return [x0, y0, x1 - x0, y1 - y0];
}

export function frameOf(b: Built, frame: number): number {
  if (!Number.isInteger(frame) || frame < 0 || frame >= b.frames.length) {
    throw new DgpxError("option", `frame ${frame} is not a frame of '${b.name}'`, { asset: b.name, hint: `frames 0 to ${b.frames.length - 1}` });
  }
  return frame;
}

/** The frames a spec names: "all", "0", "0,2" or "0-3", within n frames. */
export function parseFrames(spec: string, n: number, name: string): number[] {
  if (spec === "all") return Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  for (const part of spec.split(",")) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
    const a = m ? Number(m[1]) : NaN;
    const b = m?.[2] !== undefined ? Number(m[2]) : a;
    if (!m || b < a || b >= n) throw new DgpxError("option", `frames "${spec}" is not "all", "0", "0,2" or "0-3" within frames 0 to ${n - 1}`, { asset: name });
    for (let i = a; i <= b; i++) if (!out.includes(i)) out.push(i);
  }
  return out;
}
