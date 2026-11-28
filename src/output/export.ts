// What a build writes, as bytes by path (relative to the output folder):
//   png    assets/<name>.png        an asset at 1x; an anim as a strip of its frames
//   gif    assets/<name>.gif        an anim, looping (a one-shot holds its last frame 500 ms first), without its overscan
//   sheet  <sheet>.png + <sheet>.dgpxsheet.json
//   share  share/<name>.png|.gif    the same N times bigger, nearest neighbour, at most 4096 px long
//   aseprite  assets/<name>.aseprite  an asset with its frames, tag, palette keys and outline layer
//   normal assets/<name>.normal.png, <sheet>.normal.png   laid out like the png and sheet; none for an fx or scene
// Parts (names starting with _) only when asked for by name. write.ts writes the files.
import { rgbaOf } from "../core/color.ts";
import { DgpxError, didYouMean } from "../core/errors.ts";
import type { Color } from "../core/model.ts";
import type { Told } from "../core/values.ts";
import type { Built, Renderer } from "../render/build.ts";
import { Raster, scale, strip } from "../render/raster.ts";
import { cycle } from "../render/timing.ts";
import { encodeAseprite } from "./aseprite.ts";
import { centiseconds, encodeGif, mergeRepeats } from "./gif.ts";
import { type NormalFormat, NORMAL_FORMATS, normalMap } from "./normal.ts";
import { encodePng, encodeRgbaPng } from "./png.ts";
import { packSheet } from "./sheet.ts";

export type Target = "png" | "gif" | "sheet" | "share" | "aseprite" | "normal";
export const TARGETS: Target[] = ["png", "gif", "sheet", "share", "aseprite", "normal"];

export interface ExportOptions {
  targets: Target[];
  /** Only these assets and sheets; default: every non-part asset and every sheet. */
  only?: string[];
  /** The scale of share/ copies. */
  share?: number;
  /** Pixels per unit for sheets without their own ppu. */
  ppu?: number;
  /** A palette from palettes() (default: the file's own); indices stay, colors change. */
  palette?: string;
  /** The normal maps' green: up (opengl, the default) or down (directx). */
  normal?: NormalFormat;
  /** PNGs as RGBA, not indexed. */
  rgba?: boolean;
}

export interface OutFile {
  path: string;
  bytes: Uint8Array;
  /** Its asset or sheet, and the target that wrote it. */
  asset: string;
  target: Target;
  /** Set when the file differs from what was asked (smaller share scale, GIF times). */
  note?: string;
  /** The note's parts in order, with values: share-scale, gif-hits, gif-times. */
  noted?: Told[];
}

/** How long a GIF holds a one-shot's last frame, unless the anim sets rest. */
export const ONE_SHOT_HOLD_MS = 500;
/** A share copy's longest side; its scale is lowered to fit. */
export const SHARE_MAX = 4096;

export { scale, strip } from "../render/raster.ts";

/** A w x h normal map with each frame's normals at its place. */
function normals(w: number, h: number, placed: { r: Raster; x: number; y: number; colors?: Color[] }[], colors: Color[], format: NormalFormat): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) out.set([128, 128, 255, 0], i * 4);
  for (const { r, x, y, colors: own } of placed) {
    const n = normalMap(r, own ?? colors, format);
    for (let row = 0; row < r.h; row++) out.set(n.subarray(row * r.w * 4, (row + 1) * r.w * 4), ((y + row) * w + x) * 4);
  }
  return out;
}

/** Frames in playing order for a GIF: reverse backwards, pingpong there and back. */
export function playOrder(b: Built): number[] {
  return cycle(b).order;
}

/** Pictures reindexed to only the colours they use, in key order, and those colours. used: the kept key indices. */
export function compactColors(pics: Raster[], colors: Color[]): { pics: Raster[]; colors: Color[]; used: number[] } {
  const seen = new Set<number>();
  for (const p of pics) for (const v of p.data) if (v !== 0) seen.add(v);
  const used = [...seen].sort((a, c) => a - c);
  const local = new Map(used.map((v, i) => [v, i + 1]));
  return { pics: pics.map((p) => p.map((v) => (v === 0 ? 0 : local.get(v)!))), colors: used.map((v) => colors[v - 1]), used };
}

/** An anim's frames on the colours they use; each GIF frame holds 255 colours and clear at most. */
function gifColors(b: Built, colors: Color[]): { frames: Raster[]; colors: Color[] } {
  const u = compactColors(b.frames, colors);
  const most = Math.max(...u.pics.map((f) => new Set(f.data).size - (f.data.includes(0) ? 1 : 0)));
  if (most > 255) {
    throw new DgpxError("palette", `'${b.name}' has a frame of ${most} colors; a GIF frame holds 255 and clear`, { asset: b.name, hint: "export it as png or in a sheet, or draw it with fewer keys" });
  }
  return { frames: u.pics, colors: u.colors };
}

/** A note when GIF times differ from the drawn ones: a frame off by over a tenth of its time, or a loop of another length. */
function gifTimeNote(frames: Raster[], delays: number[]): { note: string; told: Told } | undefined {
  const ms = mergeRepeats(frames, delays).map((m) => m.ms);
  const cs = centiseconds(ms);
  const stored = new Map<number, Set<number>>();
  ms.forEach((m, i) => {
    if (Math.abs(cs[i] * 10 - m) * 10 > m) stored.set(m, (stored.get(m) ?? new Set()).add(cs[i] * 10));
  });
  const drawn = ms.reduce((a, m) => a + m, 0);
  const loop = cs.reduce((a, c) => a + c, 0) * 10;
  if (!stored.size && loop === drawn) return undefined;
  const off = [...stored].map(([m, to]) => `${m} ms as ${[...to].join("/")}`).join(", ");
  // [drawn ms, stored ms] for each changed time
  const pairs = [...stored].flatMap(([m, to]) => [...to].map((t) => [m, t]));
  return {
    note: `GIF times go in 10 ms steps, 20 at least (browsers play shorter as 100): ${off ? `frames of ${off}; ` : ""}the loop is ${loop === drawn ? `${drawn} ms as drawn` : `${loop} ms, not ${drawn}`}. The .aseprite file and sheets keep the drawn times`,
    told: { kind: "gif-times", values: { ms: pairs.map((p) => p[0]), stored: pairs.map((p) => p[1]), loop, drawn } },
  };
}

/** A GIF shake's step in ms, and its directions in turn. */
const SHAKE_STEP_MS = 40;
const SHAKE_WAYS = [[1, 0], [-1, 0], [0, -1], [0, 1]];

/** px a GIF grows on each side to fit its biggest shake. */
export const shakeMargin = (b: Built) => Math.max(0, ...(b.hits ?? []).map((h) => h.shake?.amp ?? 0));

/** px a GIF is bigger than its anim on each side: its biggest shake, or with an overscan that many less than none. */
export const gifEdge = (b: Built) => (b.overscan ? -b.overscan : shakeMargin(b));

/**
 * A GIF's frames and times: play order, a one-shot's hold (empty for an fx), and hits. A freeze lengthens its frame; a shake starts
 * with it, fades from amp to 1 px, and cuts the frames it crosses into steps. of: each frame's source, -1 for an fx's empty hold.
 * With an overscan the frames are the picture inside it, and a shake slides the picture under that window.
 */
export function gifPlay(b: Built, pics: Raster[] = b.frames): { frames: Raster[]; delays: number[]; of: number[] } {
  const order = playOrder(b);
  const delays = order.map((i) => b.durations[i]);
  const last = pics[order[order.length - 1]];
  // the anim's rest replaces the hold; 0 drops an fx's empty hold
  const rest = b.rest ?? ONE_SHOT_HOLD_MS;
  const emptied = !b.loop && b.fx === true && !b.cues && last.data.some((v) => v !== 0) && rest > 0;
  if (!b.loop && !emptied) delays[delays.length - 1] += rest;
  const over = b.overscan ?? 0;
  // the picture thrown (dx, dy), seen through the window inside its overscan
  const inside = (pic: Raster, dx: number, dy: number) => {
    const out = new Raster(pic.w - 2 * over, pic.h - 2 * over);
    for (let y = 0; y < out.h; y++) {
      const from = (y + over - dy) * pic.w + over - dx;
      out.data.set(pic.data.subarray(from, from + out.w), y * out.w);
    }
    return out;
  };
  if (!b.hits) {
    const frames = order.map((i) => (over ? inside(pics[i], 0, 0) : pics[i]));
    const of = [...order];
    if (emptied) {
      frames.push(new Raster(last.w - 2 * over, last.h - 2 * over));
      delays.push(rest);
      of.push(-1);
    }
    return { frames, delays, of };
  }
  const margin = shakeMargin(b);
  const edge = gifEdge(b);
  // a picture drawn to all its edges (a room) fills the margin with itself mirrored, so no clear band shows as it shakes;
  // stretching edge px drew bars. With clear on its edge the margin stays clear
  const mirrored = (v: number, n: number) => Math.min(n - 1, Math.max(0, v < 0 ? -v - 1 : v >= n ? 2 * n - v - 1 : v));
  // a colour rare on a side over the anim (a burst, a flash) would mirror into a separate blob, so the margin takes the
  // room's last common colour there instead
  const [w, h] = [pics[0].w, pics[0].h];
  // sides: top, bottom, left, right
  const sideOf = (px: number, py: number) => (py < 0 ? 0 : py >= h ? 1 : px < 0 ? 2 : 3);
  // the band: px within twice the margin of an edge, with the nearest side
  const band: [number, number][] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const near = [y, h - 1 - y, x, w - 1 - x];
      const least = Math.min(...near);
      if (least < 2 * margin) band.push([y * w + x, near.indexOf(least)]);
    }
  }
  // each colour's share of each side's band over the frames
  const shares = [0, 1, 2, 3].map(() => new Map<number, number>());
  const sizes = [0, 0, 0, 0];
  for (const [, k] of band) sizes[k] += pics.length;
  for (const p of pics) for (const [i, k] of band) shares[k].set(p.data[i], (shares[k].get(p.data[i]) ?? 0) + 1);
  const common = (side: number, v: number) => (shares[side].get(v) ?? 0) >= RARE_SHARE * sizes[side];
  // each band px's last common room colour, starting from the first frame played
  const room = new Map(band.map(([i]) => [i, pics[order[0]].data[i]]));
  const framed = (pic: Raster) => {
    for (let x = 0; x < pic.w; x++) if (!pic.data[x] || !pic.data[(pic.h - 1) * pic.w + x]) return false;
    for (let y = 0; y < pic.h; y++) if (!pic.data[y * pic.w] || !pic.data[y * pic.w + pic.w - 1]) return false;
    return true;
  };
  const at = (pic: Raster, dx: number, dy: number) => {
    // an overscan as deep as the biggest shake shows only drawn px
    if (over >= margin) return over ? inside(pic, dx, dy) : pic;
    const out = new Raster(pic.w + 2 * edge, pic.h + 2 * edge);
    if (!framed(pic)) {
      out.blit(pic, edge + dx, edge + dy);
      return out;
    }
    // a side whose band is over WHOLE_SHARE rare colours changed as a whole (the room darkened or lit): it mirrors as drawn,
    // else a dark room got a light band and broken corners
    const rare = [0, 0, 0, 0];
    for (const [i, k] of band) if (!common(k, pic.data[i])) rare[k]++;
    const whole = rare.map((n, k) => n > WHOLE_SHARE * (sizes[k] / pics.length));
    for (const [i, k] of band) if (whole[k] || common(k, pic.data[i])) room.set(i, pic.data[i]);
    for (let y = 0; y < out.h; y++) {
      const py = y - edge - dy;
      const sy = mirrored(py, h);
      for (let x = 0; x < out.w; x++) {
        const px = x - edge - dx;
        const sx = mirrored(px, w);
        const v = pic.data[sy * w + sx];
        const side = sideOf(px, py);
        out.data[y * out.w + x] = (px === sx && py === sy) || whole[side] || common(side, v) ? v : (room.get(sy * w + sx) ?? v);
      }
    }
    return out;
  };
  const frames: Raster[] = [];
  const times: number[] = [];
  const of: number[] = [];
  let clock = 0;
  let shake: { from: number; amp: number; ms: number } | undefined;
  order.forEach((f, i) => {
    const hit = b.hits!.find((h) => h.frame === f);
    if (hit?.shake) shake = { from: clock, ...hit.shake };
    // a freeze already in the frames (throughFreeze) isn't held again
    const hold = delays[i] + (hit && !hit.baked ? hit.freeze : 0);
    for (let done = 0; done < hold; ) {
      const t = clock + done;
      if (shake && t < shake.from + shake.ms) {
        const step = Math.floor((t - shake.from) / SHAKE_STEP_MS);
        const amp = Math.max(1, Math.round(shake.amp * (1 - (step * SHAKE_STEP_MS) / shake.ms)));
        const [wx, wy] = SHAKE_WAYS[step % SHAKE_WAYS.length];
        const lasts = Math.min(hold - done, shake.from + (step + 1) * SHAKE_STEP_MS - t, shake.from + shake.ms - t);
        frames.push(at(pics[f], wx * amp, wy * amp));
        times.push(lasts);
        of.push(f);
        done += lasts;
      } else {
        frames.push(at(pics[f], 0, 0));
        times.push(hold - done);
        of.push(f);
        done = hold;
      }
    }
    clock += hold;
  });
  if (emptied) {
    frames.push(at(new Raster(last.w, last.h), 0, 0));
    times.push(rest);
    of.push(-1);
  }
  return { frames, delays: times, of };
}

/** A colour under this share of a side's band over the anim is rare, and the shake margin doesn't mirror it. */
const RARE_SHARE = 0.05;
/** Over this share of a side's band rare in one frame, that side changed as a whole and mirrors as drawn. */
const WHOLE_SHARE = 0.9;

function gif(b: Built, colors: Color[], n = 1): { bytes: Uint8Array; note?: string; noted?: Told[] } {
  const g = gifColors(b, colors);
  const { frames, delays } = gifPlay(b, g.frames);
  const bytes = encodeGif(n === 1 ? frames : frames.map((f) => scale(f, n)), delays, g.colors);
  const margin = Math.max(0, gifEdge(b));
  const played = b.hits ? `the GIF plays the hits${margin ? `, ${margin} px bigger a side for the shake` : ""}; sheets, PNGs and .aseprite files keep the frames as drawn` : undefined;
  const times = gifTimeNote(frames, delays);
  const note = [played, times?.note].filter(Boolean).join("; ") || undefined;
  const noted: Told[] = [...(played ? [margin ? { kind: "gif-hits", values: { margin } } : { kind: "gif-hits" }] : []), ...(times ? [times.told] : [])];
  return note ? { bytes, note, noted } : { bytes };
}

/** Whether it gets a normal map: not an fx (light or veil strengths) or a scene (baked assets). */
export function hasNormal(renderer: Renderer, name: string): boolean {
  const b = renderer.build(name);
  return !b.fx && !b.cues && renderer.project.assets.get(name)?.kind !== "scene";
}

export function exportArt(renderer: Renderer, options: ExportOptions): OutFile[] {
  const project = renderer.project;
  const colors = renderer.colors(options.palette);
  // a picture without veil-made keys uses only the file's keys, so it stays indexed
  const own = colors.slice(0, renderer.fileKeys.length);
  const colorsOf = (...frames: Raster[]) => (frames.some((f) => f.data.some((v) => v > own.length)) ? colors : own);
  for (const t of options.targets) {
    if (!TARGETS.includes(t)) throw new DgpxError("option", `'${t}' is not an export target`, { hint: `targets: ${TARGETS.join(", ")}` });
  }
  const format = options.normal ?? "opengl";
  if (!NORMAL_FORMATS.includes(format)) throw new DgpxError("option", `normal is '${format}'`, { hint: `normal: ${NORMAL_FORMATS.join(", ")}` });
  const share = options.share ?? 4;
  if (!Number.isInteger(share) || share < 1 || share > 32) throw new DgpxError("option", `share is ${share}; it is a whole scale from 1 to 32`);

  const known = [...project.assets.keys(), ...project.sheets.keys()];
  for (const name of options.only ?? []) {
    if (!known.includes(name)) {
      const close = didYouMean(name, known);
      throw new DgpxError("asset", `'${name}' is not an asset or a sheet`, { hint: close && `did you mean '${close}'?` });
    }
  }
  const wanted = (name: string, part: boolean) => (options.only ? options.only.includes(name) : !part);
  const assets = [...project.assets.keys()].filter((n) => wanted(n, n.startsWith("_")));
  const sheets = [...project.sheets.keys()].filter((n) => wanted(n, false));

  const files: OutFile[] = [];
  const add = (p: string, bytes: Uint8Array, asset: string, target: Target, note?: string, noted?: Told[]) => {
    if (files.some((f) => f.path === p)) throw new DgpxError("asset", `two outputs would both be written to ${p}`);
    files.push(note ? { path: p, bytes, asset, target, note, ...(noted?.length ? { noted } : {}) } : { path: p, bytes, asset, target });
  };
  /** The share scale for a w x h image, with a note if lowered. */
  const fit = (w: number, h: number): [number, string?, Told?] => {
    const n = Math.max(1, Math.min(share, Math.floor(SHARE_MAX / Math.max(w, h))));
    return n === share ? [n] : [n, `at ${n}x: ${share}x would be ${w * share}x${h * share}, over ${SHARE_MAX} px`, { kind: "share-scale", values: { scale: n, asked: share, w: w * share, h: h * share, max: SHARE_MAX } }];
  };
  const has = (t: Target) => options.targets.includes(t);

  /** A PNG on the colours it uses: indexed (RGBA past 255), or RGBA if asked. */
  const png = (r: Raster, cs: Color[]) => {
    if (!options.rgba) {
      const u = compactColors([r], cs);
      return encodePng(u.pics[0], u.colors);
    }
    const data = new Uint8Array(r.w * r.h * 4);
    r.data.forEach((v, i) => {
      if (v !== 0) data.set(rgbaOf(cs[v - 1]), i * 4);
    });
    return encodeRgbaPng(r.w, r.h, data);
  };
  /** An .aseprite file on the colours it uses, named by key. */
  const aseprite = (b: Built, cs: Color[]) => {
    const { used } = compactColors([...b.frames, ...b.bodies, ...(b.placed ?? []).flatMap((p) => p.frames.map((f) => f.img))], cs);
    const local = new Map(used.map((v, i) => [v, i + 1]));
    const on = (r: Raster) => r.map((v) => (v === 0 ? 0 : local.get(v)!));
    const placed = b.placed?.map((p) => ({ ...p, frames: p.frames.map((f) => ({ ...f, img: on(f.img) })) }));
    return encodeAseprite({ ...b, frames: b.frames.map(on), bodies: b.bodies.map(on), ...(placed ? { placed } : {}) }, used.map((v) => cs[v - 1]), used.map((v) => renderer.keys[v - 1]));
  };
  for (const name of assets) {
    const b = renderer.build(name);
    const shown = colorsOf(...b.frames);
    if (has("png")) add(`assets/${name}.png`, png(strip(b), shown), name, "png");
    if (has("gif") && b.kind === "anim") {
      const g = gif(b, shown);
      add(`assets/${name}.gif`, g.bytes, name, "gif", g.note, g.noted);
    }
    // all colours: hidden layers may hold veil-made keys the frames don't show
    if (has("aseprite")) add(`assets/${name}.aseprite`, aseprite(b, colors), name, "aseprite");
    if (has("normal") && hasNormal(renderer, name)) {
      const placed = b.frames.map((r, i) => ({ r, x: i * b.w, y: 0 }));
      add(`assets/${name}.normal.png`, encodeRgbaPng(b.w * b.frames.length, b.h, normals(b.w * b.frames.length, b.h, placed, colors, format)), name, "normal");
    }
    if (has("share")) {
      const s = strip(b);
      const [n, note, told] = fit(s.w, s.h);
      add(`share/${name}.png`, png(n === 1 ? s : scale(s, n), shown), name, "share", note, told && [told]);
      if (b.kind === "anim") {
        const [m, scaleNote, scaleTold] = fit(b.w + 2 * gifEdge(b), b.h + 2 * gifEdge(b));
        const g = gif(b, shown, m);
        // the time note goes on the assets/ GIF when both are written
        add(`share/${name}.gif`, g.bytes, name, "share", [scaleNote, has("gif") ? undefined : g.note].filter(Boolean).join("; ") || undefined, [...(scaleTold ? [scaleTold] : []), ...(has("gif") ? [] : (g.noted ?? []))]);
      }
    }
  }
  if (has("sheet") || has("normal")) {
    for (const name of sheets) {
      const { image, json, cells, extra } = packSheet(project.sheets.get(name)!, renderer, options.ppu ?? 32);
      if (has("sheet")) {
        // veil layer colours after the whole palette
        add(`${name}.png`, png(image, extra.length ? [...colors, ...extra] : colorsOf(image)), name, "sheet");
        add(`${name}.dgpxsheet.json`, new TextEncoder().encode(JSON.stringify(json, null, 2) + "\n"), name, "sheet");
      }
      if (has("normal")) {
        const placed = cells.map((c) => ({ r: c.b.frames[c.f], x: c.x, y: c.y, colors: c.b.colors }));
        add(`${name}.normal.png`, encodeRgbaPng(image.w, image.h, normals(image.w, image.h, placed, colors, format)), name, "normal");
      }
    }
  }
  return files;
}
