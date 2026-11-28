// How one pixel of a built frame came to be (dgpx_steps): traced back through outline, rot, flip and mx/my, every write to it with
// its source location, what came after, and the same story for a stamp or base it came from.
import { DgpxError } from "../core/errors.ts";
import type { Project } from "../sandbox/loader.ts";
import { Renderer, type TraceEvent } from "./build.ts";

type Write = Extract<TraceEvent, { kind: "write" }>;

export interface PixelStory {
  asset: string;
  frame: number;
  x: number;
  y: number;
  /** The key index the frame shows there; 0 is clear. */
  value: number;
  /** Where the pixel is in the drawing (before outline, flip and rot), and where mx/my copy it from. */
  drawn?: [number, number];
  source?: [number, number];
  start?: { from: "base" | "png" | "split" | "blank"; value: number };
  writes: Write[];
  /** The write whose value shows (the last one), when there is one. */
  shown?: number;
  /** What came after the drawing: reduce, swap, then an outline or inline. */
  later: { kind: "reduce" | "swap" | "outline" | "inline"; from: number; to: number }[];
  /** The stamped asset or the base the shown value came from. */
  next?: PixelStory;
}

const MAX_DEPTH = 4;

export function tracePixel(project: Project, asset: string, frame: number, x: number, y: number, depth = 0): PixelStory {
  const built = new Renderer(project).build(asset);
  if (!Number.isInteger(frame) || frame < 0 || frame >= built.frames.length) {
    throw new DgpxError("option", `frame ${frame} is not a frame of '${asset}'`, { asset, hint: `frames 0 to ${built.frames.length - 1}` });
  }
  const final = built.frames[frame];
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= final.w || y >= final.h) {
    throw new DgpxError("option", `(${x}, ${y}) is not in '${asset}' (${final.w}x${final.h})`, { asset });
  }
  const story: PixelStory = { asset, frame, x, y, value: final.get(x, y), writes: [], later: [] };
  const o = project.assets.get(asset)!.opts;

  // back through the outlines: each grows the canvas by one on every side
  const pad = (o.outline !== undefined ? 1 : 0) + (o.outline8 !== undefined ? 1 : 0);
  const body = built.bodies[frame];
  let [bx, by] = [x - pad, y - pad];
  const inBody = bx >= 0 && by >= 0 && bx < body.w && by < body.h;
  const bodyValue = inBody ? body.get(bx, by) : 0;
  const outlined = bodyValue !== story.value ? [{ kind: bodyValue === 0 ? ("outline" as const) : ("inline" as const), from: bodyValue, to: story.value }] : [];
  if (!inBody) return { ...story, later: outlined };

  // back through rot (a quarter turn clockwise each) and flip, to the drawing's canvas
  let [w, h] = [body.w, body.h];
  for (let q = 0; q < (o.rot ?? 0) / 90; q++) {
    [bx, by] = [by, w - 1 - bx];
    [w, h] = [h, w];
  }
  if (o.flip?.includes("y")) by = h - 1 - by;
  if (o.flip?.includes("x")) bx = w - 1 - bx;
  story.drawn = [bx, by];

  // mx/my copy the left (top) half onto the right (bottom): the items drew a copied pixel at its source
  let [sx, sy] = [bx, by];
  if (o.mx && bx >= w - Math.floor(w / 2)) sx = w - 1 - bx;
  if (o.my && by >= h - Math.floor(h / 2)) sy = h - 1 - by;
  story.source = [sx, sy];

  const r = new Renderer(project);
  // the frame as drawn: the first of those joined into it
  const drawn = built.keptOf?.indexOf(frame) ?? frame;
  r.trace = { asset, frame: drawn, items: [sx, sy], after: [bx, by], events: [] };
  r.build(asset);
  for (const e of r.trace.events) {
    if (e.kind === "start") story.start = { from: e.from, value: e.value };
    else if (e.kind === "write") {
      // one op can set a pixel twice (a circle's spans overlap): that is one write
      const last = story.writes[story.writes.length - 1];
      if (!(last && last.loc === e.loc && last.what === e.what && last.value === e.value && last.stage === e.stage)) story.writes.push(e);
    } else story.later.push(e);
  }
  story.later.push(...outlined);
  // the last write after the mirror shows; failing that, the last write the mirror copied
  const after = story.writes.map((w, i) => [w, i] as const).filter(([w]) => w.stage === "after");
  // behind() draws under the front: the front's last write shows unless it erased; else the last behind() with the shown value,
  // else the last write with it
  const front = story.writes.findLastIndex((w) => !w.behind);
  const under = story.writes.findLastIndex((w) => w.behind && w.value === story.value);
  const last = !built.sides ? story.writes.length - 1 : front >= 0 && story.writes[front].value !== 0 ? front : under >= 0 ? under : story.writes.map((w) => w.value).lastIndexOf(story.value);
  story.shown = after.length ? after[after.length - 1][1] : last >= 0 ? last : undefined;

  if (depth < MAX_DEPTH) {
    const shown = story.shown === undefined ? undefined : story.writes[story.shown];
    if (shown?.stamp) story.next = tracePixel(project, shown.stamp.name, shown.stamp.frame, shown.stamp.x, shown.stamp.y, depth + 1);
    else if (!shown && story.start?.from === "base" && o.base !== undefined) {
      const base = new Renderer(project).build(o.base);
      // the base's frame, counted as drawn (frame is the joined one when frames were joined)
      story.next = tracePixel(project, o.base, drawn % base.frames.length, sx, sy, depth + 1);
    }
  }
  return story;
}

/** The story as lines, for an agent: newest asset first, each level indented under the one it fed. */
export function storyText(s: PixelStory, keys: string[], where = (loc: string) => loc, indent = ""): string[] {
  const k = (v: number) => (v === 0 ? "clear" : `'${keys[v - 1]}'`);
  const lines = [`${indent}${s.asset} frame ${s.frame} at (${s.x}, ${s.y}) shows ${k(s.value)}`];
  const at = (p?: [number, number]) => (p ? `(${p[0]}, ${p[1]})` : "");
  if (s.drawn && (s.drawn[0] !== s.x || s.drawn[1] !== s.y)) lines.push(`${indent}  drawn at ${at(s.drawn)}`);
  if (s.source && s.drawn && (s.source[0] !== s.drawn[0] || s.source[1] !== s.drawn[1])) lines.push(`${indent}  mirrored from ${at(s.source)}`);
  if (s.start && s.start.from !== "blank") lines.push(`${indent}  starts as ${k(s.start.value)} from the ${s.start.from}`);
  const shownWrites = s.writes.length > 8 ? s.writes.slice(-8) : s.writes;
  if (s.writes.length > 8) lines.push(`${indent}  (${s.writes.length - 8} earlier writes)`);
  shownWrites.forEach((w, i) => {
    const index = s.writes.length - shownWrites.length + i;
    const mark = index === s.shown ? "  <- shows" : "";
    const via = w.stamp ? `, from ${w.stamp.name} at (${w.stamp.x}, ${w.stamp.y})` : "";
    lines.push(`${indent}  ${where(w.loc)} ${w.what}${w.detail ? ` ${w.detail}` : ""}${w.stage === "after" ? " (after:)" : ""} wrote ${k(w.value)}${via}${mark}`);
  });
  if (s.drawn && !s.writes.length) lines.push(`${indent}  nothing draws here${s.start?.from === "blank" ? "" : `: it is the ${s.start?.from}'s`}`);
  for (const l of s.later) lines.push(`${indent}  then ${l.kind} ${k(l.from)} -> ${k(l.to)}`);
  if (s.next) lines.push(...storyText(s.next, keys, where, `${indent}  `));
  return lines;
}
