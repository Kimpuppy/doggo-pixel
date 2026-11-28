// A worker thread of reportTexts: one example's notes, check report and tool answers, as texts.
import { createHash } from "node:crypto";
import { checkArt } from "../src/check/check.ts";
import { DgpxError } from "../src/core/errors.ts";
import { asciiTool, checkTool, describeTool, listTool, lookTool, stepsTool } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import type { Built } from "../src/render/build.ts";
import { served } from "./pool.ts";
import type { Texts } from "./reports.ts";

/** JSON of a value with its pictures and other typed arrays as hashes of their bytes, and maps and sets as lists. */
const told = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) => {
    if (ArrayBuffer.isView(v)) return `bytes:${createHash("sha256").update(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)).digest("hex").slice(0, 16)}`;
    if (v instanceof Map) return [...v];
    if (v instanceof Set) return [...v];
    return v;
  });

/** What a built asset carries besides the frames golden.json holds. */
const notesOf = (b: Built) => ({
  kind: b.kind,
  fps: b.fps,
  pivotSpec: b.pivotSpec,
  tile: b.tile,
  hits: b.hits,
  marks: b.marks,
  next: b.next,
  move: b.move,
  rest: b.rest,
  fx: b.fx,
  figure: b.figure,
  points: b.points,
  asks: b.readsFigures,
  asksBy: b.readsFiguresBy,
  drawn: b.keptOf,
  landing: b.landing,
  ending: b.ending,
  uneven: b.uneven,
  colors: b.colors,
  cues: b.cues?.map((c) => c.cue),
  sides: b.sides,
  bodies: b.bodies,
  placed: b.placed?.map((p) => ({ asset: p.asset, loc: p.loc, x: p.x, y: p.y, next: p.next, frames: p.frames.map((f) => ({ frame: f.frame, x: f.x, y: f.y, w: f.img.w, h: f.img.h, data: f.img.data })) })),
});

/** A tool's answer, or the error it gives as its code and message. */
async function answer(run: () => Promise<string>): Promise<string> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof DgpxError)) throw e;
    return `error [${e.code}] ${e.message}${e.hint ? ` (${e.hint})` : ""}`;
  }
}

served<{ root: string; file: string }, Texts>(async ({ root, file }) => {
  const ws = new Workspace(root);
  const artFile = `examples/${file}`;
  const out: Texts = {};
  const art = await ws.load(artFile);
  let names: string[];
  let sizes: Map<string, [number, number]>;
  try {
    const { project, renderer } = art;
    // each asset once, in the file that defines it, as golden.json takes them
    names = [...project.assets.values()].filter((a) => a.loc.file === project.entry).map((a) => a.name).sort();
    const built = names.map((n) => renderer.build(n));
    sizes = new Map(built.map((b) => [b.name, [b.w, b.h]]));
    built.forEach((b) => {
      const of = <T extends { asset: string }>(list: readonly T[]) => list.filter((n) => n.asset === b.name);
      out[`notes ${file}:${b.name}`] = told({ built: notesOf(b), poses: of(renderer.poses), turns: of(renderer.turns), fixes: of(renderer.fixes), clips: of(renderer.clips) });
    });
    // without slow-build, which is timed
    out[`check ${file}`] = told(checkArt(renderer, undefined, Infinity));
  } finally {
    art.release();
  }
  out[`list ${file}`] = await answer(() => listTool(ws, { path: artFile }));
  out[`checkfile ${file}`] = await answer(async () => JSON.stringify(await checkTool(ws, { path: artFile }, Infinity)));
  for (const asset of names) {
    const [w, h] = sizes.get(asset)!;
    out[`look ${file}:${asset}`] = await answer(async () => {
      const r = await lookTool(ws, { path: artFile, assets: asset, frames: "all" });
      return `${r.text}\nimages: ${r.images.map((png) => createHash("sha256").update(png).digest("hex").slice(0, 16)).join(" ")}`;
    });
    out[`describe ${file}:${asset}`] = await answer(() => describeTool(ws, { path: artFile, asset: asset }));
    out[`ascii ${file}:${asset}`] = await answer(() => asciiTool(ws, { path: artFile, asset }));
    out[`steps ${file}:${asset}`] = await answer(() => stepsTool(ws, { path: artFile, asset, x: Math.floor(w / 2), y: Math.floor(h / 2) }));
  }
  ws.free();
  return out;
});
