// A scene as text (dgpx_describe): per place(), where it is, how much is hidden, edge contrast, motion and the loop's cut.
import { DgpxError } from "../core/errors.ts";
import type { Built, Renderer } from "../render/build.ts";
import { oklabDistance } from "../core/oklab.ts";
import { N4 } from "../core/regions.ts";

/** Edge pixels closer than this (OKLab) to what is behind them blend in with it. */
export const CONTRAST_LOW = 0.1;
/** Placements listed one by one; the rest are counted. */
const LISTED_MAX = 12;

export interface PlacedReport {
  asset: string;
  loc: string;
  pivot: [number, number];
  /** Around its pixels on the frames read: x, y, w, h; none when it draws nothing there. */
  box?: [number, number, number, number];
  /** The asset's frame on each scene frame read. */
  frames: number[];
  /** Share of its pixels covered by later placements, and by which (average px a frame). */
  hidden: number;
  behind: { asset: string; pixels: number }[];
  /** Its edge against the pixels just outside it that something earlier drew. */
  edge?: { median: number; low: number; worst: { at: [number, number]; key: string; d: number } };
  /** Its box's vertical travel and average px changed a frame. */
  bob: number;
  change: number;
  /** The scene loops from its last frame to frame 0: the anim jumps from `from` to `to`, not on. */
  loopCut?: { from: number; to: number; expected: number };
}

export interface SceneReport {
  name: string;
  w: number;
  h: number;
  frames: number[];
  fps: number;
  loopMs: number;
  placed: PlacedReport[];
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export function describeScene(renderer: Renderer, name: string, frame?: number): SceneReport {
  const b: Built = renderer.build(name);
  if (!b.placed) {
    throw new DgpxError("asset", `'${name}' is not a scene`, { asset: name, tip: "describe-scene" });
  }
  if (frame !== undefined && !(Number.isInteger(frame) && frame >= 0 && frame < b.frames.length)) {
    throw new DgpxError("option", `frame ${frame} is not a frame of '${name}'`, { asset: name, hint: `frames 0 to ${b.frames.length - 1}` });
  }
  const read = frame === undefined ? b.frames.map((_, i) => i) : [frame];
  const colors = renderer.colors();
  const n = b.placed.length;
  const reports: PlacedReport[] = b.placed.map((p) => ({ asset: p.asset, loc: p.loc, pivot: [p.x, p.y], frames: read.map((f) => p.frames[f].frame), hidden: 0, behind: [], bob: 0, change: 0 }));
  const total = new Array<number>(n).fill(0);
  const covered = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const edges: { d: number; at: [number, number]; key: string }[][] = Array.from({ length: n }, () => []);

  for (const f of read) {
    // which placement shows at each pixel, and which drew there before it
    const owner = new Int16Array(b.w * b.h).fill(-1);
    const under: Int16Array[] = [];
    b.placed.forEach((p, i) => {
      under.push(owner.slice());
      const { img, x, y } = p.frames[f];
      for (let iy = 0; iy < img.h; iy++) {
        for (let ix = 0; ix < img.w; ix++) {
          const [sx, sy] = [x + ix, y + iy];
          if (img.data[iy * img.w + ix] === 0 || sx < 0 || sy < 0 || sx >= b.w || sy >= b.h) continue;
          total[i]++;
          const at = sy * b.w + sx;
          if (owner[at] >= 0) covered[owner[at]][i]++;
          owner[at] = i;
        }
      }
    });
    const final = b.frames[f];
    b.placed.forEach((p, i) => {
      const { img, x, y } = p.frames[f];
      const mine = (sx: number, sy: number) => {
        const [ix, iy] = [sx - x, sy - y];
        return ix >= 0 && iy >= 0 && ix < img.w && iy < img.h && img.data[iy * img.w + ix] !== 0;
      };
      for (let iy = 0; iy < img.h; iy++) {
        for (let ix = 0; ix < img.w; ix++) {
          const [sx, sy] = [x + ix, y + iy];
          if (img.data[iy * img.w + ix] === 0 || sx < 0 || sy < 0 || sx >= b.w || sy >= b.h || owner[sy * b.w + sx] !== i) continue;
          for (const [dx, dy] of N4) {
            const [qx, qy] = [sx + dx, sy + dy];
            if (qx < 0 || qy < 0 || qx >= b.w || qy >= b.h || mine(qx, qy)) continue;
            // what is behind it there: the pixel an earlier placement left showing
            const q = qy * b.w + qx;
            if (under[i][q] < 0 || owner[q] !== under[i][q] || final.data[q] === 0) continue;
            edges[i].push({ d: oklabDistance(colors[final.data[sy * b.w + sx] - 1], colors[final.data[q] - 1]), at: [qx, qy], key: renderer.keys[final.data[q] - 1] });
          }
        }
      }
    });
  }

  b.placed.forEach((p, i) => {
    const r = reports[i];
    const boxes = read.map((f) => {
      const { img, x, y } = p.frames[f];
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let iy = 0; iy < img.h; iy++) {
        for (let ix = 0; ix < img.w; ix++) {
          if (img.data[iy * img.w + ix] === 0) continue;
          [x0, y0, x1, y1] = [Math.min(x0, x + ix), Math.min(y0, y + iy), Math.max(x1, x + ix), Math.max(y1, y + iy)];
        }
      }
      return x1 < x0 ? undefined : [x0, y0, x1, y1];
    });
    const drawn = boxes.filter((v) => v !== undefined);
    if (drawn.length) {
      const [x0, y0] = [Math.min(...drawn.map((v) => v[0])), Math.min(...drawn.map((v) => v[1]))];
      const [x1, y1] = [Math.max(...drawn.map((v) => v[2])), Math.max(...drawn.map((v) => v[3]))];
      r.box = [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
      r.bob = Math.max(...drawn.map((v) => v[1])) - Math.min(...drawn.map((v) => v[1]));
    }
    const hiddenBy = covered[i].reduce((a, c) => a + c, 0);
    r.hidden = total[i] ? hiddenBy / total[i] : 0;
    r.behind = covered[i]
      .map((pixels, j) => ({ asset: b.placed![j].asset, pixels: Math.round(pixels / read.length) }))
      .filter((x) => x.pixels > 0)
      .sort((x, y) => y.pixels - x.pixels);
    if (edges[i].length) {
      const worst = edges[i].reduce((w, e) => (e.d < w.d ? e : w));
      r.edge = { median: median(edges[i].map((e) => e.d)), low: edges[i].filter((e) => e.d < CONTRAST_LOW).length / edges[i].length, worst };
    }
    // pixels that differ between one frame of it and the next, in the scene's place
    let changed = 0;
    for (let k = 1; k < read.length; k++) {
      const [a, c] = [p.frames[read[k - 1]], p.frames[read[k]]];
      const xs = [Math.min(a.x, c.x), Math.max(a.x + a.img.w, c.x + c.img.w)];
      const ys = [Math.min(a.y, c.y), Math.max(a.y + a.img.h, c.y + c.img.h)];
      for (let y = ys[0]; y < ys[1]; y++) for (let x = xs[0]; x < xs[1]; x++) if (a.img.get(x - a.x, y - a.y) !== c.img.get(x - c.x, y - c.y)) changed++;
    }
    r.change = read.length > 1 ? Math.round(changed / (read.length - 1)) : 0;
    // the loop: after the last scene frame comes frame 0; the anim should go on to what it shows next
    const [first, last] = [p.frames[0].frame, p.frames[p.frames.length - 1].frame];
    if (frame === undefined && b.frames.length > 1 && p.next !== first) r.loopCut = { from: last, to: first, expected: p.next };
  });

  return { name, w: b.w, h: b.h, frames: read, fps: b.fps, loopMs: b.durations.reduce((a, c) => a + c, 0), placed: reports };
}

/** One frame of an effect in numbers. */
export interface EffectFrame {
  frame: number;
  /** When it starts and how long it lasts, ms. */
  start: number;
  ms: number;
  /** The px it draws, their box [x, y, w, h] when it draws any, and its keys from the most used. */
  px: number;
  box?: [number, number, number, number];
  keys: string;
}

/** An fx's frames in numbers, for dgpx_describe. */
export interface EffectReport {
  name: string;
  total: number;
  loop: boolean;
  frames: EffectFrame[];
  /** The first frame with the most px: its start (ms) and px. */
  fullest: { frame: number; at: number; px: number };
  /** The one frame asked for, when one was. */
  only?: number;
}

export function describeEffect(renderer: Renderer, b: Built, frame?: number): EffectReport {
  if (frame !== undefined && !(Number.isInteger(frame) && frame >= 0 && frame < b.frames.length)) {
    throw new DgpxError("option", `frame ${frame} is not a frame of '${b.name}'`, { asset: b.name, hint: `frames 0 to ${b.frames.length - 1}` });
  }
  let start = 0;
  let peak = { f: 0, px: -1, at: 0 };
  const frames = b.frames.map((f, i): EffectFrame => {
    const uses = new Map<number, number>();
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    f.data.forEach((v, p) => {
      if (v === 0) return;
      uses.set(v, (uses.get(v) ?? 0) + 1);
      const [x, y] = [p % f.w, Math.floor(p / f.w)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    });
    const px = [...uses.values()].reduce((a, c) => a + c, 0);
    if (px > peak.px) peak = { f: i, px, at: start };
    const keys = [...uses].sort((a, c) => c[1] - a[1]).map(([v]) => renderer.keys[v - 1]).join("");
    const told: EffectFrame = { frame: i, start, ms: b.durations[i], px, ...(px ? { box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1] as [number, number, number, number] } : {}), keys };
    start += b.durations[i];
    return told;
  });
  return { name: b.name, total: b.durations.reduce((a, c) => a + c, 0), loop: b.loop, frames, fullest: { frame: peak.f, at: peak.at, px: peak.px }, ...(frame !== undefined ? { only: frame } : {}) };
}

export function effectText(e: EffectReport): string[] {
  const lines = [`${e.name}: ${e.frames.length} frame${e.frames.length === 1 ? "" : "s"}, ${e.total} ms, ${e.loop ? "loop" : "once"}; each frame: start (ms it lasts), px drawn, box, keys by use`];
  for (const f of e.frames) {
    if (e.only === undefined || e.only === f.frame) lines.push(`  f${f.frame} ${f.start} (${f.ms}): ${f.box ? `${f.px} px, box ${f.box[0]},${f.box[1]} ${f.box[2]}x${f.box[3]}, ${f.keys}` : "nothing drawn"}`);
  }
  if (e.only === undefined) lines.push(`  fullest: f${e.fullest.frame} at ${e.fullest.at} ms, ${e.fullest.px} px`);
  return lines;
}

/** Where a split's layers go in an asset drawn with pose(): each layer's offset in each frame, and its angle when turned. */
export interface PosePaths {
  name: string;
  frames: number;
  splits: {
    split: string;
    /** The frames told of (all or the one asked), and those that pose this split. */
    told: number[];
    drawn: number[];
    /** For each layer, a cell for each frame told of: none where the frame doesn't pose the split. */
    layers: { layer: string; cells: ({ offset: [number, number]; turn?: number } | undefined)[] }[];
  }[];
}

/** Per split of a pose() asset, each layer's offset in each frame (including its parents'): the paths expect() reads. */
export function posePaths(renderer: Renderer, name: string, frame?: number): PosePaths {
  const b = renderer.build(name);
  if (frame !== undefined && !(Number.isInteger(frame) && frame >= 0 && frame < b.frames.length)) {
    throw new DgpxError("option", `frame ${frame} is not a frame of '${name}'`, { asset: name, hint: `frames 0 to ${b.frames.length - 1}` });
  }
  const frames = frame === undefined ? b.frames.map((_, f) => f) : [frame];
  const notes = renderer.poses.filter((n) => n.asset === name && frames.includes(n.frame));
  if (!notes.length) {
    throw new DgpxError("asset", `'${name}' is not a scene, and no frame of it draws a pose()`, { asset: name, tip: "describe-pose" });
  }
  return {
    name,
    frames: b.frames.length,
    splits: [...new Set(notes.map((n) => n.split))].map((split) => {
      const at = frames.map((f) => notes.find((n) => n.frame === f && n.split === split));
      return {
        split,
        told: frames,
        drawn: frames.filter((_, i) => at[i]),
        layers: Object.keys(at.find((n) => n)!.offsets).map((layer) => ({
          layer,
          cells: at.map((n) => (n ? { offset: n.offsets[layer], ...(n.turns[layer] !== undefined ? { turn: n.turns[layer] } : {}) } : undefined)),
        })),
      };
    }),
  };
}

/** The layers never moved come in one line. `frameList` writes a list of frames ("0-3,5"). */
export function posePathsText(p: PosePaths, frameList: (frames: number[]) => string): string[] {
  const out: string[] = [];
  for (const s of p.splits) {
    out.push(`${p.name}: ${p.frames} frame${p.frames === 1 ? "" : "s"}; pose("${s.split}") in frame${s.drawn.length === 1 ? "" : "s"} ${frameList(s.drawn)}; each layer's offset by frame (dx,dy; r degrees when turned; - where it isn't posed)`);
    const still: string[] = [];
    for (const { layer, cells } of s.layers) {
      const told = cells.map((c) => (c ? c.offset.join(",") + (c.turn !== undefined ? ` r${+c.turn.toFixed(2)}` : "") : "-"));
      if (told.every((t) => t === "0,0" || t === "-")) still.push(layer);
      else out.push(`  ${layer}: ${told.join(" | ")}`);
    }
    if (still.length) out.push(`  still: ${still.join(", ")}`);
  }
  return out;
}

/** Runs of frames shortened: 0 1 2 3 0 1 2 3 -> "0-3 x2"; else the list, at most 12. */
function framesText(frames: number[]): string {
  if (new Set(frames).size === 1) return `frame ${frames[0]}`;
  const again = frames.findIndex((v, i) => i > 0 && v === frames[0]);
  const run = again > 0 ? again : frames.length;
  if ( frames.every((v, i) => v === frames[i % run]) && frames.slice(0, run).every((v, i) => v === frames[0] + i)) {
    return `frames ${frames[0]}-${frames[run - 1]}${frames.length > run ? ` x${(frames.length / run).toFixed(frames.length % run ? 1 : 0)}` : ""}`;
  }
  return `frames ${frames.slice(0, 12).join(" ")}${frames.length > 12 ? " ..." : ""}`;
}

export function sceneText(s: SceneReport, where = (loc: string) => loc): string[] {
  const lines = [
    `${s.name}: scene ${s.w}x${s.h}, ${s.placed.length} placed, bottom to top; ${s.frames.length === 1 ? `frame ${s.frames[0]}` : `${s.frames.length} frames at ${s.fps} fps, a ${s.loopMs} ms loop`}`,
  ];
  for (const p of s.placed.slice(0, LISTED_MAX)) {
    const parts = [`${p.asset} (${where(p.loc)}) pivot ${p.pivot.join(",")}`];
    parts.push(p.box ? `box ${p.box[0]},${p.box[1]} ${p.box[2]}x${p.box[3]}` : "draws nothing in the scene");
    parts.push(framesText(p.frames));
    if (p.hidden > 0) parts.push(`${Math.round(p.hidden * 100)}% hidden (${p.behind.slice(0, 2).map((x) => `${x.pixels} px a frame by ${x.asset}`).join(", ")})`);
    if (p.edge) {
      const w = p.edge.worst;
      parts.push(`edge vs behind: median ${p.edge.median.toFixed(2)}, ${Math.round(p.edge.low * 100)}% under ${CONTRAST_LOW} (least ${w.d.toFixed(2)} vs '${w.key}' at ${w.at.join(",")})`);
    } else parts.push("nothing behind it");
    if (s.frames.length > 1) parts.push(p.change || p.bob ? `moves: ${p.change} px change a frame${p.bob ? `, box bobs ${p.bob} px` : ""}` : "still");
    if (p.loopCut) parts.push(`the loop cuts it: frame ${p.loopCut.from} then ${p.loopCut.to}, not ${p.loopCut.expected} (give the scene frames, or the anim's own length)`);
    lines.push(parts.join("; "));
  }
  if (s.placed.length > LISTED_MAX) lines.push(`(+${s.placed.length - LISTED_MAX} placed, not listed)`);
  return lines;
}
