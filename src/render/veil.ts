// A veil: a track that sends the keys beneath it through a table instead of painting. Each picture key is a step of strength, and
// each key beneath gets its own key per step, so frames stay palette keys; palettes() recolours veil keys too.
import { colorOf, parseHex, rgbOf, toLinear } from "../core/color.ts";
import type { Color } from "../core/model.ts";
import { Raster } from "./raster.ts";

type Rgb = [number, number, number];

/** How one key answers a veil: gain scales the mix or the light; add is light it gives back, from strength from up. */
export interface VeilAnswer {
  gain: number;
  add: number;
  from: number;
}

export interface Veil {
  /** The option as written: equal veils share their keys. */
  id: string;
  kind: "mix" | "light";
  /** In linear light. */
  color: Rgb;
  /** Each with the colour it mixes in or lights with, in linear light: its own, or the veil's. */
  steps: [key: string, strength: number, color: Rgb][];
  by: Map<string, VeilAnswer>;
  /** How a game's own background answers it, in a sheet's layer for it: ANSWER unless said. */
  layer: VeilAnswer;
  /**
   * strength: (t, T) => 0 to 1 at the track's ms t, by function id; each px takes the ladder level nearest its step's share x it.
   * stagger: ms the odd squares of a fixed canvas checker lag behind.
   */
  strength?: { fn: number };
  stagger?: number;
  /** With strength, the ladder: each level's id (past every palette index), share and colour. */
  levels?: [id: number, strength: number, color: Rgb][];
}

/**
 * A changing veil's ladder of shares: its steps' shares, plus below the strongest each LADDER_RATIO of the one above down to
 * LADDER_LEAST, skipping those within LADDER_GAP of a step (in log). Keys are made per level, not per frame.
 */
export const LADDER_RATIO = 0.78;
export const LADDER_LEAST = 0.004;
export const LADDER_GAP = 0.1;
/** The first level's id: past every palette and veil index, within a raster's 16 bits. */
export const LEVEL_ID = 0xf000;

/** The level of a veil's ladder nearest a share, in log; none below LADDER_LEAST. */
export function levelOf(levels: NonNullable<Veil["levels"]>, share: number): number | undefined {
  if (!(share >= LADDER_LEAST)) return undefined;
  let best = 0;
  for (let n = 1; n < levels.length; n++) if (Math.abs(Math.log(share / levels[n][1])) < Math.abs(Math.log(share / levels[best][1]))) best = n;
  return levels[best][0];
}

/** The answer of a key a veil's by does not name. */
export const ANSWER: VeilAnswer = { gain: 1, add: 0, from: 0 };

const FIELDS = ["mix", "light", "steps", "by", "layer", "strength", "stagger"];
const said = (v: unknown) => JSON.stringify(v) ?? "nothing";
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const linearOf = (color: Color): Rgb => rgbOf(color).map((c) => toLinear(c / 255)) as Rgb;
/** A channel in linear light (cut to 0 to 1) as an sRGB byte. */
const toByte = (v: number) => Math.round(toSrgb(Math.max(0, Math.min(1, v))) * 255);

/** The veil a track's option describes, or what is wrong with it, to follow "veil ". */
export function readVeil(raw: unknown, isKey: (key: string) => boolean): Veil | string {
  if (!isRecord(raw) || Object.keys(raw).some((k) => !FIELDS.includes(k))) return `is ${said(raw)}; it is { mix or light, steps, by, layer, strength, stagger }`;
  if ((raw.mix === undefined) === (raw.light === undefined)) return "takes one of mix (the colour it mixes in) and light (the colour of its light)";
  const kind = raw.mix !== undefined ? "mix" : "light";
  const color = typeof raw[kind] === "string" ? parseHex(raw[kind]) : undefined;
  if (color === undefined) return `${kind} is ${said(raw[kind])}; it is a colour, "#rrggbb"`;

  if (!isRecord(raw.steps) || !Object.keys(raw.steps).length) return `steps is ${said(raw.steps)}; it is { key: strength }, what each key of its picture means`;
  const steps: Veil["steps"] = [];
  for (const [key, step] of Object.entries(raw.steps)) {
    if (!isKey(key)) return `steps: '${key}' is not a palette key`;
    // a step can take a colour of its own: [strength, "#rrggbb"]
    const [strength, own] = Array.isArray(step) && step.length === 2 ? step : [step, undefined];
    const stepColor = own === undefined ? color : typeof own === "string" ? parseHex(own) : undefined;
    const valid = typeof strength === "number" && strength > 0 && Number.isFinite(strength) && (kind === "light" || strength <= 1);
    if (!valid || stepColor === undefined || (Array.isArray(step) && step.length !== 2)) {
      return `steps: '${key}' is ${said(step)}; it is ${kind === "mix" ? "the share mixed in, above 0, up to 1" : "how strong the light is, above 0"}, or [that, "#rrggbb"] for a colour of its own`;
    }
    steps.push([key, strength, linearOf(stepColor)]);
  }

  const by = new Map<string, VeilAnswer>();
  const fields = kind === "mix" ? ["gain"] : ["gain", "add", "from"];
  /** What is wrong with an answer, after what it answers for; undefined when it is right. */
  const wrong = (answer: unknown, what: string) => {
    if (!isRecord(answer) || Object.keys(answer).some((k) => !fields.includes(k))) return `${what} is ${said(answer)}; it is { ${fields.join(", ")} }`;
    for (const field of fields) {
      const v = answer[field];
      if (v !== undefined && !(typeof v === "number" && v >= 0 && Number.isFinite(v))) return `${what}: ${field} is ${said(v)}; it is a number, 0 or more`;
    }
    return undefined;
  };
  if (raw.by !== undefined && !isRecord(raw.by)) return `by is ${said(raw.by)}; it is { keys: { gain${kind === "light" ? ", add, from" : ""} } }, how the keys beneath answer`;
  for (const [keys, answer] of Object.entries(raw.by ?? {})) {
    const why = wrong(answer, `by: "${keys}"`);
    if (why) return why;
    for (const key of keys) {
      if (!isKey(key)) return `by: '${key}' in "${keys}" is not a palette key`;
      if (by.has(key)) return `by: '${key}' is named twice`;
      by.set(key, { ...ANSWER, ...(answer as object) });
    }
  }
  // layer: how a game's own background answers; it changes no key, so veils differing only here share keys
  const why = raw.layer === undefined ? undefined : wrong(raw.layer, "layer");
  if (why) return why;
  // strength: a function of the track's time, kept by id in the sandbox; veils differing only in it or stagger share keys
  const fn = isRecord(raw.strength) && Object.keys(raw.strength).length === 1 && Number.isInteger(raw.strength.fn) ? (raw.strength.fn as number) : undefined;
  if (raw.strength !== undefined && fn === undefined) return `strength is ${said(raw.strength)}; it is a function (t, T) => 0 to 1, how strong it is at the track's ms t and the anim's T`;
  if (raw.stagger !== undefined && raw.strength === undefined) return "stagger goes with strength: it is how late half its px take it";
  if (raw.stagger !== undefined && !(Number.isInteger(raw.stagger) && (raw.stagger as number) > 0)) return `stagger is ${said(raw.stagger)}; it is whole ms, above 0, that half its px take its strength late`;
  if (fn !== undefined && raw.steps && Object.values(raw.steps as object).some((st) => Array.isArray(st))) return "with strength, steps take the veil's colour: a step of its own colour has no place on the ladder of shares";
  const { layer, strength: _strength, stagger, ...keyed } = raw;
  const timed = fn === undefined ? {} : { strength: { fn }, ...(stagger !== undefined ? { stagger: stagger as number } : {}), levels: ladder(steps, linearOf(color)) };
  return { id: JSON.stringify(keyed), kind, color: linearOf(color), steps, by, layer: { ...ANSWER, ...(layer as object | undefined) }, ...timed };
}

/** The ladder of a veil whose strength changes: see LADDER_RATIO. */
function ladder(steps: Veil["steps"], color: Rgb): NonNullable<Veil["levels"]> {
  const shares = [...new Set(steps.map(([, s]) => s))];
  const top = Math.max(...shares);
  const all = [...shares];
  for (let v = top * LADDER_RATIO; v >= LADDER_LEAST; v *= LADDER_RATIO) if (shares.every((g) => Math.abs(Math.log(v / g)) > LADDER_GAP)) all.push(v);
  return all.sort((a, z) => z - a).map((v, n) => [LEVEL_ID + n, v, color]);
}

/** The colour of a key beneath a veil, at a step of its strength, mixing in or lighting with that step's colour. */
export function veilColor(under: Color, veil: Veil, strength: number, answer: VeilAnswer, color: Rgb = veil.color): Color {
  const [r, g, b] = linearOf(under).map((v, i) => {
    const c = color[i];
    if (veil.kind === "mix") return v + (c - v) * Math.min(1, strength * answer.gain);
    return v * (1 + answer.gain * strength * c) + c * answer.add * Math.max(0, strength - answer.from);
  });
  return colorOf(toByte(r), toByte(g), toByte(b));
}

/**
 * A veil step as a colour a game draws over its own background, per the layer answer: mix is the step's colour at share times gain
 * alpha; light is gain * strength * colour (cut at 1), drawn as dst + dst x it. None when it changes nothing.
 */
export function layerColor(veil: Veil, strength: number, color: Rgb): Color | undefined {
  const { gain } = veil.layer;
  const [r, g, b] = veil.kind === "mix" ? color.map(toByte) : color.map((c) => toByte(gain * strength * c));
  const alpha = veil.kind === "mix" ? Math.round(Math.min(1, strength * gain) * 255) : 255;
  if (alpha === 0 || (veil.kind === "light" && !(r || g || b))) return undefined;
  return colorOf(r, g, b, alpha);
}

/** A light step's shine for a game's background, drawn as dst + it, after its light: veilColor's add; none where it has none. */
export function shineColor(veil: Veil, strength: number, color: Rgb): Color | undefined {
  const { add, from } = veil.layer;
  if (veil.kind !== "light" || add <= 0 || strength <= from) return undefined;
  const [r, g, b] = color.map((c) => toByte(c * add * (strength - from)));
  return r || g || b ? colorOf(r, g, b) : undefined;
}

/**
 * Lays a picture over what is drawn: a step px sends the key beneath through its table (clear stays), any other px draws as is.
 * Returns the changed pixels as a canvas (undefined when none); gap is called for a key missing from the table.
 */
export function veiled(r: Raster, picture: Raster, dx: number, dy: number, steps: Map<number, Map<number, number>>, gap: () => never): Raster | undefined {
  let changed: Raster | undefined;
  for (let y = 0; y < picture.h; y++) {
    for (let x = 0; x < picture.w; x++) {
      const v = picture.data[y * picture.w + x];
      if (v === 0) continue;
      const [cx, cy] = [x + dx, y + dy];
      const table = steps.get(v);
      if (table && r.index(cx, cy) < 0) {
        r.clipped++;
        continue;
      }
      const under = r.get(cx, cy);
      if (table && under === 0) continue;
      const to = table ? (table.get(under) ?? gap()) : v;
      if (to === under) continue;
      r.set(cx, cy, to);
      // a px off the canvas changes nothing
      if (r.index(cx, cy) >= 0) (changed ??= new Raster(r.w, r.h)).set(cx, cy, to);
    }
  }
  return changed;
}
