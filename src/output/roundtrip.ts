// An export's last check: each written file, read back from disk, must match the art file built afresh,
// pixel for pixel, with the same pivots, times, fps, loop and dir.
import { colorOf, rgbOf } from "../core/color.ts";
import type { Values } from "../core/values.ts";
import type { Built, Cue, Renderer } from "../render/build.ts";
import type { Raster } from "../render/raster.ts";
import { gifPlay, strip, type Target, compactColors } from "./export.ts";
import { centiseconds, mergeRepeats } from "./gif.ts";
import { decodePng, type Rgba } from "./png.ts";
import { aseComposite, readAseprite, readGif } from "./read.ts";
import { framePoints, packSheet, type SheetJson, sheetPlan } from "./sheet.ts";

const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

/** One difference between a written file and the art file: kind, message and values (plain names read back, want... built). */
export interface Problem {
  kind: string;
  message: string;
  values?: Values;
}
const problem = (kind: string, message: string, values?: Values): Problem => (values ? { kind, message, values } : { kind, message });

/** What a game draws from a sheet's cues at t ms on b's canvas: a color per pixel, 0 clear. */
function playCues(json: SheetJson, cues: Cue[], t: number, b: Built, image: { w: number; data: Uint8Array }): number[] {
  const out = new Array<number>(b.w * b.h).fill(0);
  // each cue showing at t: its cell and top-left on b's canvas
  const shown = cues.map((c) => {
    // veil layers belong to the game's background, not the merged frames
    if (t < c.at || t >= c.until || c.layer) return undefined;
    const cells = json.frames.filter((f) => f.name === c.asset || f.name.startsWith(`${c.asset}/`));
    const own = json.animations.find((a) => a.name === c.asset);
    const forward = own ? own.frames.map((i) => json.frames[i]) : cells;
    // in its dir, as the track played it
    const frames = own?.dir === "reverse" ? [...forward].reverse() : own?.dir === "pingpong" ? [...forward, ...forward.slice(1, -1).reverse()] : forward;
    // its own clock: wraps if it repeats, else holds the last frame
    const length = frames.reduce((s, f) => s + f.ms, 0);
    let r = t - c.at + c.from;
    // the clock stops through its holds
    for (const [h, ms] of c.holds ?? []) if (h < t) r -= Math.min(ms, t - h);
    if (c.repeat) r %= length;
    let cell = frames[frames.length - 1];
    for (const f of frames) {
      if (r < f.ms) {
        cell = f;
        break;
      }
      r -= f.ms;
    }
    const moved = c.path?.filter((p) => p[0] <= t).at(-1);
    const [x, y] = moved ? [moved[1], moved[2]] : [c.x, c.y];
    return { c, cell, left: Math.round(b.pivot.x + x - cell.pivot.x * cell.w), top: Math.round(b.pivot.y + y - (1 - cell.pivot.y) * cell.h) };
  });
  // the figures' points on b's canvas, for avoid cues; read-back pivots round to a millionth px so edge points stay on the edge
  const clean = (v: number) => Math.round(v * 1e6) / 1e6;
  const points = shown.flatMap((s) =>
    s?.cell.points ? Object.entries(s.cell.points).map(([name, [x, y]]) => ({ name, x: s.left + clean(s.cell.pivot.x * s.cell.w) + x, y: s.top + clean((1 - s.cell.pivot.y) * s.cell.h) - y })) : [],
  );
  for (const s of shown) {
    if (!s) continue;
    const { c, cell, left, top } = s;
    const near = c.avoid ? points.filter((p) => c.avoid![p.name] !== undefined) : [];
    // clip: the canvas area it shows in, from the anim's pivot
    const clip = c.clip && [b.pivot.x + c.clip[0], b.pivot.y + c.clip[1], c.clip[2], c.clip[3]];
    // below: the row it shows from at t, or one row per column
    const cut = c.below?.filter((q) => q[0] <= t).at(-1);
    const fromAt = (px: number) => {
      if (!cut) return -Infinity;
      if (typeof cut[1] === "number") return b.pivot.y + cut[1];
      const row = cut[1][Math.round(px - (b.pivot.x + cut[2]!))];
      return row === undefined ? -Infinity : b.pivot.y + row;
    };
    for (let cy = 0; cy < cell.h; cy++) {
      for (let cx = 0; cx < cell.w; cx++) {
        const [px, py] = [left + cx, top + cy];
        if (px < 0 || py < 0 || px >= b.w || py >= b.h) continue;
        if (clip && (px < clip[0] || py < clip[1] || px >= clip[0] + clip[2] || py >= clip[1] + clip[3])) continue;
        if (py < fromAt(px)) continue;
        if (near.some((p) => (px - p.x) ** 2 + (py - p.y) ** 2 <= c.avoid![p.name] ** 2)) continue;
        const o = ((cell.y + cy) * image.w + cell.x + cx) * 4;
        if (image.data[o + 3] === 0) continue;
        out[py * b.w + px] = colorOf(image.data[o], image.data[o + 1], image.data[o + 2]);
      }
    }
  }
  return out;
}

/** What differs between the exported sheet and the art file (colored with `palette`); empty when it round-trips. */
export function verifySheet(renderer: Renderer, sheetName: string, json: SheetJson, png: Uint8Array, palette?: string): string[] {
  return sheetProblems(renderer, sheetName, json, png, palette).map((p) => p.message);
}

/** verifySheet's problems with kinds and values. */
export function sheetProblems(renderer: Renderer, sheetName: string, json: SheetJson, png: Uint8Array, palette?: string): Problem[] {
  const project = renderer.project;
  const colors = renderer.colors(palette);
  const sheet = project.sheets.get(sheetName);
  if (!sheet) return [problem("no-sheet", `the art file has no sheet '${sheetName}'`, { sheet: sheetName })];
  const problems: Problem[] = [];
  const told = (kind: string, message: string, values?: Values) => problems.push(problem(kind, message, values));
  const image = decodePng(png);
  if (json.version !== 1) told("version", `version is ${json.version}, not 1`, { version: json.version });
  if (image.w !== json.size.w || image.h !== json.size.h) told("size", `the PNG is ${image.w}x${image.h}; the JSON says ${json.size.w}x${json.size.h}`, { w: image.w, h: image.h, jsonW: json.size.w, jsonH: json.size.h });
  if (!(json.ppu > 0)) told("ppu", `ppu is ${json.ppu}`, { ppu: json.ppu });

  const { rows: members, played } = sheetPlan(sheet, renderer, project.where(sheet.loc));
  const expected = members.flatMap((b) => b.frames.map((_, f) => ({ b, f, name: b.kind === "anim" ? `${b.name}/${f}` : b.name })));
  const names = json.frames.map((f) => f.name);
  if (names.join() !== expected.map((e) => e.name).join()) told("frame-names", `frames are ${names.join(", ")}; the art file has ${expected.map((e) => e.name).join(", ")}`, { names, wantNames: expected.map((e) => e.name) });

  for (const e of expected) {
    const cell = json.frames.find((f) => f.name === e.name);
    if (!cell) continue;
    const { b, f } = e;
    if (cell.w !== b.w || cell.h !== b.h) {
      told("cell-size", `${e.name}: the cell is ${cell.w}x${cell.h}; the asset is ${b.w}x${b.h}`, { cell: e.name, w: cell.w, h: cell.h, wantW: b.w, wantH: b.h });
      continue;
    }
    if (!close(cell.pivot.x, b.pivot.x / b.w) || !close(cell.pivot.y, 1 - b.pivot.y / b.h)) {
      told("pivot", `${e.name}: pivot ${cell.pivot.x},${cell.pivot.y}; the asset's is ${b.pivot.x / b.w},${1 - b.pivot.y / b.h}`, { cell: e.name, x: cell.pivot.x, y: cell.pivot.y, wantX: b.pivot.x / b.w, wantY: 1 - b.pivot.y / b.h });
    }
    if (cell.ms !== b.durations[f]) told("ms", `${e.name}: ${cell.ms} ms; the asset's frame lasts ${b.durations[f]} ms`, { cell: e.name, ms: cell.ms, wantMs: b.durations[f] });
    const points = framePoints(b, f);
    if (JSON.stringify(cell.points) !== JSON.stringify(points)) told("points", `${e.name}: points ${JSON.stringify(cell.points) ?? "none"}; the figure's are ${JSON.stringify(points) ?? "none"}`, { cell: e.name });
    let wrong = 0;
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const o = ((cell.y + y) * image.w + cell.x + x) * 4;
        const v = b.frames[f].get(x, y);
        // a veil's layer has its own colours, with alpha
        const color = v === 0 ? undefined : (b.colors ?? colors)[v - 1];
        const got = image.data.subarray(o, o + 4);
        const same = color === undefined ? got[3] === 0 : got[3] === (color & 0xff) && got[0] === color >>> 24 && got[1] === ((color >>> 16) & 0xff) && got[2] === ((color >>> 8) & 0xff);
        if (!same) wrong++;
      }
    }
    if (wrong) told("pixels", `${e.name}: ${wrong} px differ from the asset's frame ${f}`, { cell: e.name, px: wrong, frame: f });
  }

  const anims = members.filter((b) => b.kind === "anim");
  for (const b of anims) {
    const a = json.animations.find((x) => x.name === b.name);
    if (!a) {
      told("anim-missing", `animation '${b.name}' is missing`, { asset: b.name });
      continue;
    }
    const at = a.frames.map((i) => json.frames[i]?.name);
    if (at.join() !== b.frames.map((_, f) => `${b.name}/${f}`).join()) told("anim-frames", `animation '${b.name}' points at ${at.join(", ")}`, { asset: b.name });
    if (a.fps !== b.fps || a.loop !== b.loop || a.dir !== b.dir) told("anim-play", `animation '${b.name}': fps ${a.fps}, loop ${a.loop}, dir ${a.dir}; the asset has ${b.fps}, ${b.loop}, ${b.dir}`, { asset: b.name, fps: a.fps, loop: a.loop, dir: a.dir, wantFps: b.fps, wantLoop: b.loop, wantDir: b.dir });
    if (JSON.stringify(a.hits) !== JSON.stringify(b.hits)) told("anim-hits", `animation '${b.name}': hits ${JSON.stringify(a.hits)}; the asset has ${JSON.stringify(b.hits)}`, { asset: b.name });
    if (JSON.stringify(a.marks) !== JSON.stringify(b.marks)) told("anim-marks", `animation '${b.name}': marks ${JSON.stringify(a.marks)}; the asset has ${JSON.stringify(b.marks)}`, { asset: b.name });
    if (a.next !== b.next) told("anim-next", `animation '${b.name}': next ${a.next}; the asset has ${b.next}`, { asset: b.name });
    if (JSON.stringify(a.move) !== JSON.stringify(b.move)) told("anim-move", `animation '${b.name}': move ${JSON.stringify(a.move)}; the asset has ${JSON.stringify(b.move)}`, { asset: b.name });
  }
  if (json.animations.length !== anims.length + played.length) told("anim-count", `${json.animations.length} animations; the art file's sheet has ${anims.length + played.length}`, { animations: json.animations.length, wantAnimations: anims.length + played.length });

  // an anim kept as tracks must play from the sheet as its merged frames
  for (const b of played) {
    const a = json.animations.find((x) => x.name === b.name);
    if (!a?.cues) {
      told("cues-missing", `animation '${b.name}' has no cues`, { asset: b.name });
      continue;
    }
    if (JSON.stringify(a.cues) !== JSON.stringify(b.cues!.map((c) => c.cue))) told("cues", `animation '${b.name}': its cues differ from the art file's`, { asset: b.name });
    const total = b.durations.reduce((s, d) => s + d, 0);
    if (a.ms !== total) told("anim-ms", `animation '${b.name}': ${a.ms} ms; the tracks last ${total} ms`, { asset: b.name, ...(a.ms === undefined ? {} : { ms: a.ms }), wantMs: total });
    let t = 0;
    b.frames.forEach((merged, k) => {
      const got = playCues(json, a.cues!, t, b, image);
      let wrong = 0;
      for (let i = 0; i < merged.data.length; i++) {
        const v = merged.data[i];
        if (got[i] !== (v === 0 ? 0 : (colors[v - 1] | 0xff) >>> 0)) wrong++;
      }
      if (wrong) told("cue-pixels", `animation '${b.name}': at ${t} ms, played from its cues, ${wrong} px differ from the merged frame ${k}`, { asset: b.name, ms: t, px: wrong, frame: k });
      t += b.durations[k];
    });
  }
  return problems;
}

/**
 * How a written file differs from the art file built afresh; empty when it matches. Checks pixels, GIF frames over two loops
 * and times, .aseprite frames, palette, tag and layers, normal-map coverage, and sheets (`read` gives sibling files).
 */
export function verifyFile(
  renderer: Renderer,
  file: { path: string; asset: string; target: Target },
  bytes: Uint8Array,
  read: (path: string) => Uint8Array | undefined,
  options: { palette?: string; ppu?: number },
): string[] {
  return fileProblems(renderer, file, bytes, read, options).map((p) => p.message);
}

/** verifyFile's problems with kinds and values. */
export function fileProblems(
  renderer: Renderer,
  file: { path: string; asset: string; target: Target },
  bytes: Uint8Array,
  read: (path: string) => Uint8Array | undefined,
  options: { palette?: string; ppu?: number },
): Problem[] {
  const colors = renderer.colors(options.palette);
  const rgb = (v: number) => rgbOf(colors[v - 1]);
  /** Pixels of an n-times image that differ from the picture. */
  const differ = (pic: Raster, img: Rgba, n: number) => {
    let wrong = 0;
    for (let y = 0; y < img.h; y++) {
      for (let x = 0; x < img.w; x++) {
        const v = pic.get(Math.floor(x / n), Math.floor(y / n));
        const o = (y * img.w + x) * 4;
        const c = img.data.subarray(o, o + 4);
        if (v === 0 ? c[3] !== 0 : c[3] !== 255 || rgb(v).some((k, i) => k !== c[i])) wrong++;
      }
    }
    return wrong;
  };
  const size = (img: { w: number; h: number }, pic: { w: number; h: number }) => {
    const n = img.w / pic.w;
    return Number.isInteger(n) && n >= 1 && img.h === pic.h * n ? n : 0;
  };
  try {
    if (file.target === "sheet") {
      if (!file.path.endsWith(".dgpxsheet.json")) return [];
      const png = read(file.path.replace(/\.dgpxsheet\.json$/, ".png"));
      return png ? sheetProblems(renderer, file.asset, JSON.parse(new TextDecoder().decode(bytes)) as SheetJson, png, options.palette) : [problem("png-missing", "its PNG was not written")];
    }
    const sheet = file.target === "normal" && !file.path.startsWith("assets/");
    const b = sheet ? undefined : renderer.build(file.asset);
    const pic = b ? strip(b) : packSheet(renderer.project.sheets.get(file.asset)!, renderer, options.ppu ?? 32).image;

    if (file.target === "normal") {
      const img = decodePng(bytes);
      if (img.w !== pic.w || img.h !== pic.h) return [problem("size", `${img.w}x${img.h}; the picture is ${pic.w}x${pic.h}`, { w: img.w, h: img.h, wantW: pic.w, wantH: pic.h })];
      let wrong = 0;
      for (let i = 0; i < pic.w * pic.h; i++) if ((pic.data[i] !== 0) !== (img.data[i * 4 + 3] !== 0)) wrong++;
      return wrong ? [problem("pixels", `${wrong} px drawn where the picture is clear, or clear where it is drawn`, { px: wrong })] : [];
    }
    if (file.path.endsWith(".png")) {
      const img = decodePng(bytes);
      const n = size(img, pic);
      if (!n) return [problem("size", `${img.w}x${img.h}; the picture is ${pic.w}x${pic.h}${file.target === "share" ? " (times a whole scale)" : ""}`, { w: img.w, h: img.h, wantW: pic.w, wantH: pic.h })];
      const wrong = differ(pic, img, n);
      return wrong ? [problem("pixels", `${wrong} px differ from the picture`, { px: wrong })] : [];
    }
    if (file.path.endsWith(".gif")) {
      const g = readGif(bytes);
      const play = gifPlay(b!);
      const n = size(g, play.frames[0]);
      if (!n) return [problem("size", `${g.w}x${g.h}; the asset is ${b!.w}x${b!.h}`, { w: g.w, h: g.h, wantW: b!.w, wantH: b!.h })];
      const merged = mergeRepeats(play.frames, play.delays);
      if (g.frames.length !== merged.length) return [problem("frames", `${g.frames.length} frames; the asset plays ${merged.length} that differ from the one before`, { frames: g.frames.length, wantFrames: merged.length })];
      const cs = centiseconds(merged.map((m) => m.ms));
      const problems: Problem[] = [];
      if (!g.loops) problems.push(problem("no-loop", "it doesn't loop"));
      const shown = (seen: number[]): Rgba => {
        const data = new Uint8Array(g.w * g.h * 4);
        seen.forEach((v, i) => v !== 0 && data.set([((v - 1) >> 16) & 0xff, ((v - 1) >> 8) & 0xff, (v - 1) & 0xff, 255], i * 4));
        return { w: g.w, h: g.h, data };
      };
      merged.forEach((m, i) => {
        const first = differ(m.frame, shown(g.shown[i]), n);
        const again = differ(m.frame, shown(g.again[i]), n);
        if (first || again) problems.push(problem("pixels", `frame ${i}: ${Math.max(first, again)} px differ ${first ? "" : "the second time round "}from the asset's`, { frame: i, px: Math.max(first, again), secondRound: !first }));
        if (g.frames[i].delayCs !== cs[i]) problems.push(problem("ms", `frame ${i}: ${g.frames[i].delayCs * 10} ms; it is ${cs[i] * 10}`, { frame: i, ms: g.frames[i].delayCs * 10, wantMs: cs[i] * 10 }));
      });
      return problems;
    }
    if (file.target === "aseprite") {
      const a = readAseprite(bytes);
      if (a.w !== b!.w || a.h !== b!.h || a.frames.length !== b!.frames.length) return [problem("size", `${a.w}x${a.h}, ${a.frames.length} frames; the asset is ${b!.w}x${b!.h}, ${b!.frames.length}`, { w: a.w, h: a.h, frames: a.frames.length, wantW: b!.w, wantH: b!.h, wantFrames: b!.frames.length })];
      const problems: Problem[] = [];
      a.frames.forEach((f, i) => f.ms !== b!.durations[i] && problems.push(problem("ms", `frame ${i}: ${f.ms} ms; it lasts ${b!.durations[i]}`, { frame: i, ms: f.ms, wantMs: b!.durations[i] })));
      const keys = renderer.keys;
      // the exported palette: colours used, in key order, named by key; none in RGBA
      const { used } = compactColors([...b!.frames, ...b!.bodies, ...(b!.placed ?? []).flatMap((p) => p.frames.map((f) => f.img))], colors);
      const local = new Map(used.map((v, i) => [v, i + 1]));
      const listed = a.depth !== 8 ? [] : used;
      const pal = listed.findIndex((v, i) => {
        const e = a.palette[i + 1];
        return !e || e.rgba.join() !== [...rgb(v), 255].join() || e.name !== keys[v - 1];
      });
      if (pal >= 0) problems.push(problem("palette", `palette entry ${pal + 1} is not '${keys[listed[pal] - 1]}' ${colors[listed[pal] - 1].toString(16).padStart(8, "0").slice(0, 6)}`, { entry: pal + 1, key: keys[listed[pal] - 1] }));
      const want = (v: number) => (v === 0 ? 0 : a.depth === 8 ? local.get(v)! : ((colors[v - 1] | 0xff) >>> 0));
      aseComposite(a).forEach((px, f) => {
        const wrong = px.filter((v, i) => v !== want(b!.frames[f].data[i])).length;
        if (wrong) problems.push(problem("pixels", `frame ${f}: ${wrong} px differ from the asset's`, { frame: f, px: wrong }));
      });
      const tag = a.tags[0];
      if (b!.kind === "anim" && (a.tags.length !== 1 || tag.name !== b!.name || tag.from !== 0 || tag.to !== b!.frames.length - 1)) problems.push(problem("tag", `its tag is not '${b!.name}' over frames 0-${b!.frames.length - 1}`, { asset: b!.name, frames: [0, b!.frames.length - 1] }));
      return problems;
    }
    return [];
  } catch (e) {
    return [problem("unreadable", `it doesn't read back: ${e instanceof Error ? e.message : String(e)}`)];
  }
}
