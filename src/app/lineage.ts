// How an asset was made: where its imported part came from, what was fixed since, and the cleanup ops its build ran.
import { frameList } from "../check/approved.ts";
import { type Lineage, lineageOf } from "../imaging/history.ts";
import type { Renderer } from "../render/build.ts";
import type { Art, Workspace } from "./workspace.ts";

/** The cleanup ops an asset's build ran (built already), each with the pixels it changed over its frames. */
export function cleanupDone(renderer: Renderer, name: string): string[] {
  const by = new Map<string, { changed: number; frames: number[] }>();
  for (const f of renderer.fixes.filter((x) => x.asset === name)) {
    const s = by.get(f.op) ?? { changed: 0, frames: [] };
    s.changed += f.changed;
    if (!s.frames.includes(f.frame)) s.frames.push(f.frame);
    by.set(f.op, s);
  }
  return [...by].map(([op, s]) => `${op} ${s.changed} px${s.frames.length > 1 ? ` over frames ${frameList(s.frames)}` : ""}`);
}

/** An asset's lineage with its cleanup ops (no lineage without an imported part), and those ops. */
export function madeOf(ws: Workspace, art: Art, name: string): { made?: Lineage; cleaned: string[] } {
  const cleaned = cleanupDone(art.renderer, name);
  const made = lineageOf(art.project.assets.get(name)!, art.renderer.colors(), art.renderer.keys, (abs) => ws.rel(abs));
  if (made && cleaned.length) made.cleanup = cleaned;
  return { made, cleaned };
}
