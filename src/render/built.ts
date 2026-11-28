// Types of a build (build.ts): the built asset and its notes, the frame context, redraw and trace types, and FnOp.
import type { AssetOpts, Color, Loc, OpItem } from "../core/model.ts";
import type { Posed } from "./pose.ts";
import type { Raster } from "./raster.ts";

export interface Built {
  name: string;
  kind: "sprite" | "anim";
  w: number;
  h: number;
  frames: Raster[];
  /** Each frame before outline, outline8 and inline, for the check. A variant's carry its base's outline. */
  bodies: Raster[];
  /** Each frame's duration in ms. */
  durations: number[];
  fps: number;
  /** Pixel-edge coordinates from the top-left: (w/2, h) is the bottom middle. */
  pivot: { x: number; y: number };
  pivotSpec: NonNullable<AssetOpts["pivot"]>;
  loop: boolean;
  dir: NonNullable<AssetOpts["dir"]>;
  /** A scene's place() items, bottom to top. */
  placed?: Placed[];
  /** The axes it wraps along (tile). */
  tile?: "x" | "y" | "xy";
  /** What a game does when these frames start, in frame order. */
  hits?: Hit[];
  /** Frames a game wants by name. */
  marks?: Record<string, { frame: number; at: number }>;
  /** The asset it goes on into when it ends. */
  next?: string;
  /** Where a one-shot leaves the character, [dx, dy] px, x right and y up. */
  move?: [number, number];
  /** Ms a GIF holds a one-shot's last frame (rest); else ONE_SHOT_HOLD_MS. */
  rest?: number;
  /** Px on each side a GIF leaves out (overscan). */
  overscan?: number;
  /** An fx(), or tracks with one in them: dgpx_look times its frames and adds them at 1x. */
  fx?: true;
  /** A figure (figure: true): a body, not an effect, anim or fx. Tracks' endings and feet are read from figures. */
  figure?: true;
  /** Its points by name, one per frame: what a track's avoid keeps off. */
  points?: Record<string, [number, number][]>;
  /** Its function items asked c.point: on an anim's track it is drawn again with the figure there. */
  readsFigures?: true;
  /** Why it reads the figures: a point, a burst's avoid, or only a stamp of such an fx (kept as built alone on a repeating track). */
  readsFiguresBy?: FigureRead;
  /** After joining identical frames: the kept frame each drawn frame went to. */
  keptOf?: number[];
  /** An fx with behind(): each side's frames; frames has the front over the behind. */
  sides?: { behind: Raster[]; front: Raster[] };
  /** Tracks as a game plays them, for a tracksOnly sheet. */
  cues?: { cue: Cue; picture: () => Built }[];
  /** Its own colours with alpha, in place of the palette's: a veil layer in a sheet. */
  colors?: Color[];
  /** The rows tracks and particles land on, against the figure's feet; laid marks an onFloor row. */
  landing?: { feet: number; floors: { asset: string; row: number; to?: number; laid?: true }[] };
  /**
   * How tracks end, for the check: effect tracks still drawing in a one-shot's last frame, assets whose hits are not played,
   * and tracks cut before a one-shot ends with nothing after them.
   */
  ending?: { left: { asset: string; px: number; at: number }[]; lostHits: string[]; cut: { asset: string; at: number; total: number }[] };
  /**
   * Tracks that steadily changed only every second or third frame while track `with` changed every frame, with ms rates and the
   * anim's px change on and off those frames, for the check's track-rate.
   */
  uneven?: { asset: string; with: string; from: number; to: number; every: number; withEvery: number; on: number; off: number }[];
}

/**
 * A track in a sheet's data: its pivot (x, y, path) in px from the anim's pivot, shown from at to until (anim ms), starting from ms
 * into its own frames, repeating or holding its last frame.
 */
export interface Cue {
  asset: string;
  at: number;
  until: number;
  from: number;
  repeat: boolean;
  /** Below 0 behind the body, above 0 in front of it; 0 is the body. */
  order: number;
  x: number;
  y: number;
  /** [ms, x, y] from each of those times on. */
  path?: [number, number, number][];
  /** [ms, length]: its own clock stops that long from each time (a hit's freeze). */
  holds?: [number, number][];
  /** The body it goes with. */
  with?: string;
  /** Made from a picture (as, fade, grow, lag): baked into the sheet, gone when the body is cut. */
  made?: true;
  /** Shown only inside [x, y, w, h] from the anim's pivot, fixed as it moves. */
  clip?: [number, number, number, number];
  /** Shown only from a row down: [ms, row], or per column [ms, [row, ...], x] with x the first column; from the anim's pivot. */
  below?: ([number, number] | [number, number[], number])[];
  /** Px kept clear round named points of the frames showing then, as { head: 7 }. */
  avoid?: Record<string, number>;
  /**
   * A veil over the game's background, under every other cue, in colours with alpha: mix as normal alpha, light as dst + dst x
   * colour, add as dst + colour.
   */
  layer?: "mix" | "light" | "add";
}

/** A frame that lands; `at` is its start in ms, not counting freezes. */
export interface Hit {
  frame: number;
  at: number;
  /** How long everything holds still, ms. */
  freeze: number;
  /** Shake amplitude (px) and length (ms), starting with the freeze. */
  shake?: { amp: number; ms: number };
  /** The freeze is in the frames already (throughFreeze): a GIF doesn't hold it again; a game holds the rest of the screen. */
  baked?: true;
}

/** One place() of a scene. */
export interface Placed {
  asset: string;
  loc: string;
  /** Where its pivot is. */
  x: number;
  y: number;
  /** Per scene frame: the asset's frame and its pixels with their top-left. */
  frames: { frame: number; img: Raster; x: number; y: number }[];
  /** The frame it would show after the scene's last. */
  next: number;
}

export interface Ctx {
  asset: string;
  frame: number;
  frames: number;
  t: number;
  w: number;
  h: number;
  seed: number;
  /** Total ms of all frames, and whether it loops. */
  total: number;
  loops: boolean;
  /** An fx with behind(): what goes behind on this frame. */
  behind?: Raster;
  /** When drawn again on an anim's track: the figure there, for c.point. */
  figures?: FigureSource;
  /** Its floors ("row" or "low,high"), its base's and its stamps', in its rows as drawn. */
  ground?: { floors: Set<string>; laid: Set<string>; stamps: Map<string, Map<number, Set<string>>> };
}

/** Why an asset reads the figures' points, weakest first. */
export type FigureRead = "stamp" | "avoid" | "point";
export const FIGURE_READS: FigureRead[] = ["stamp", "avoid", "point"];

/** An fx that asks c.point drawn again on a track, and the notes that drawing made of it. */
export interface Redrawn {
  built: Built;
  poses: PoseNote[];
  turns: TurnNote[];
  fixes: { asset: string; frame: number; op: string; changed: number }[];
  /** That drawing's floors; another figure gives others. */
  floors: Set<string>;
  laid: Set<string>;
}

/**
 * A figure's points for c.point: [from, to, { name: [x, y] }] in fx ms and anim px, and where the fx's canvas lies on the anim's
 * at each fx ms.
 */
export interface FigureSource {
  table: [number, number, Record<string, [number, number]>][];
  at: (t: number) => [number, number];
  /** Every figure's points at an fx ms, in anim px, for a burst's avoid. */
  points?: (t: number) => { name: string; x: number; y: number }[];
}

/** A pixel to watch while one frame is drawn (dgpx_steps): its place for the items (before mx/my) and after them. */
export interface TraceRequest {
  asset: string;
  frame: number;
  items: [number, number];
  after: [number, number];
  events: TraceEvent[];
}

export type TraceEvent =
  | { kind: "start"; from: "base" | "png" | "split" | "blank"; value: number }
  | { kind: "write"; stage: "items" | "after"; loc: string; what: string; value: number; detail?: string; stamp?: { name: string; frame: number; x: number; y: number }; /** drawn by behind(), under the front */ behind?: true }
  | { kind: "reduce" | "swap"; from: number; to: number };

/** The op being drawn: what a watched write names. */
export interface Current {
  loc: Loc;
  what: string;
  detail?: string;
  stamp?: { name: string; frame: number; x: number; y: number };
}

/**
 * An op a function item drew. Its source location is found only when needed, by running the function again (Project.locate);
 * if that run differs or fails, the location is the function's.
 */
export class FnOp implements OpItem {
  readonly kind = "op" as const;
  readonly name: string;
  readonly args: unknown[];
  private readonly k: number;
  private readonly located: () => Loc[];
  private readonly fn: Loc;
  constructor(name: string, args: unknown[], k: number, located: () => Loc[], fn: Loc) {
    this.name = name;
    this.args = args;
    this.k = k;
    this.located = located;
    this.fn = fn;
  }
  get loc(): Loc {
    return this.located()[this.k] ?? this.fn;
  }
}

/** Pixels an op (or a grid) drew outside its canvas, by where it was written. */
export interface Clip {
  asset: string;
  loc: string;
  pixels: number;
  frames: number[];
  /** A track placed off the canvas, which can say it means to. */
  track?: true;
}

/**
 * A pose() in a frame, in the asset's coordinates before its flip, turn and outline: what it revealed, holes it closed, and
 * attached layers left not touching their parent.
 */
export interface PoseNote {
  asset: string;
  frame: number;
  split: string;
  /** Where the split's picture went (its top-left), and each layer's offset in all. */
  at: [number, number];
  offsets: Record<string, [number, number]>;
  moved: string[];
  revealed: [number, number][];
  holes: [number, number][];
  detached: { layer: string; parent: string }[];
  /** Whether any layer of the split is attached to another. */
  attached: boolean;
  /** Each turned layer's total angle (its own plus its parents'). */
  turns: Record<string, number>;
  /** Where each layer's pixels went in the split's picture: middle x, lowest row, and its rest box's corners moved (for expect()). */
  places: Record<string, { cx: number; bottom: number; corners: [number, number][] }>;
  /** Each bend layer as posed: joint angle, bones, joint px, range, planted, grounded (pose.ts). */
  bends: Posed["bends"];
  /** Each rod as posed and each joint, in the asset's px (pose.ts). */
  rods: Posed["rods"];
  joints: Posed["joints"];
  /** What each layer drew and showed, and the line pass's cells touching no fill, in the asset's px (pose.ts). */
  seen: Posed["seen"];
  clumps: Posed["clumps"];
}

/** A part turned by RotSprite in a frame, and what it lost (turnloss.ts), in the asset's coordinates before its flip/turn/outline. */
export interface TurnNote {
  asset: string;
  frame: number;
  /** The stamped or placed asset, or the split of a pose() and its layer. */
  part: string;
  layer?: string;
  /** The angle asked for, and the one turned (snap takes the nearest clean angle). */
  asked: number;
  deg: number;
  dots: { key: string; at: [number, number] }[];
  sections: { key: string; size: number; pieces: number; at: [number, number] }[];
  apart: [string, string][];
  /** 4 px across or less: a line, better drawn at the angle (band()). */
  thin: boolean;
}
