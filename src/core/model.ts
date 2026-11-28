// What an art file defines, as plain data for the renderer.

/** Where something was written, as an absolute path with forward slashes. */
export interface Loc {
  file: string;
  line: number;
  col: number;
}

/** 0xRRGGBBAA, unsigned. Palette colors are always opaque. */
export type Color = number;

export interface PaletteEntry {
  color: Color;
  /** The pal() call, or the palette file's line. */
  loc: Loc;
}

/** Another palette for the same keys, from palettes(): what an export or a look can color with. */
export interface AltPalette {
  name: string;
  colors: Map<string, Color>;
  loc: Loc;
}

export interface Ramp {
  /** Palette keys, dark to light. */
  keys: string;
  loc: Loc;
}

export interface GridItem {
  kind: "grid";
  text: string;
  /** The call that took the grid; a template literal has no location of its own. */
  loc: Loc;
}

export interface OpItem {
  kind: "op";
  name: string;
  args: unknown[];
  loc: Loc;
}

/** A function item, kept in the sandbox; `id` indexes the sandbox's function table. */
export interface FnItem {
  kind: "fn";
  id: number;
  loc: Loc;
}

export interface FrameItem {
  kind: "frame";
  opts: FrameOpts;
  items: Item[];
  loc: Loc;
}

/** behind() in an fx: what its items draw goes behind the body, or with above only what is above that row. */
export interface BehindItem {
  kind: "behind";
  above?: number;
  items: Item[];
  loc: Loc;
}

export type Item = GridItem | OpItem | FnItem | FrameItem | BehindItem;

export interface FrameOpts {
  ms?: number;
  hold?: number;
}

export interface AssetOpts {
  base?: string;
  w?: number;
  h?: number;
  mx?: boolean | "c";
  my?: boolean | "c";
  after?: Item[];
  swap?: Record<string, string | string[] | string[][]>;
  /** At most this many keys: close ones merge (after after:, before swap). */
  reduce?: number;
  flip?: "x" | "y" | "xy";
  rot?: 90 | 180 | 270;
  outline?: string;
  outline8?: string;
  inline?: string;
  pivot?: "center" | "bottom" | [number, number];
  seed?: number;
  png?: string;
  /** What touches the clear outside: the keys allowed there ("kcC", the first the outline key), "selout" or "none". */
  edge?: string;
  /** A layer of a split(): the asset starts from it (only split() makes these). */
  split?: { of: string; layer: string };
  frames?: number;
  fps?: number;
  loop?: boolean;
  dir?: "forward" | "reverse" | "pingpong";
  /** Anims (or sprites) played together, each on its own clock, merged into this anim's frames. */
  tracks?: unknown;
  /** What a game does around a frame: stop the clock (ms) and throw the picture (px, ms). */
  hits?: unknown;
  /** Frames a game wants by name (a cancel point, a settle frame): carried to the sheet, never read here. */
  marks?: unknown;
  /** The asset a one-shot goes straight on into when it ends: carried to the sheet; it needn't fade. */
  next?: unknown;
  /** Where a one-shot leaves the character, [dx, dy] px, x right and y up: carried to the sheet, never read here. */
  move?: unknown;
  /** How long a GIF holds a one-shot's last frame, whole ms, 0 for none (default 500). GIF only. */
  rest?: unknown;
  /** Px on each side a GIF leaves out, whole, 0 for none: its shake slides into them, so it doesn't grow. GIF only. */
  overscan?: unknown;
  /** A body, not an effect, even if made with fx(): a scene's ending and feet are read from it. */
  figure?: unknown;
  /** A figure's points by name ({ head: [[x, y], ...] }), one per frame or one for all: tracks can keep off them. */
  points?: unknown;
  /** The axes it repeats along (a background layer, a floor tile): drawing past an edge comes in on the other side. */
  tile?: "x" | "y" | "xy";
  /** Made by fx(): an effect, which plays once, has no edge and states its pivot. */
  fx?: boolean;
  /** An fx()'s frame times in ms, one a frame; it also gives the frame count. */
  ms?: unknown;
}

/** expect(asset, rule, ...args): what an anim drawn with pose() must keep over all its frames. */
export interface ExpectDef {
  asset: string;
  rule: "cross" | "ground" | "steady" | "together" | "shows";
  args: unknown[];
  loc: Loc;
}

/** style(opts): the project's own rules, for every asset that sets none of its own (edge). */
export interface StyleDef {
  opts: { edge?: unknown };
  loc: Loc;
}

/** A split layer's selectors: what it takes of the picture. */
export interface SplitLayer {
  name: string;
  /** Points: the opaque pixels nearest one of them (inside the picture) go to this layer. */
  seeds?: unknown;
  /** [x, y, w, h], or a list of them. */
  rect?: unknown;
  /** Keys, as a string: every pixel of them. */
  keys?: unknown;
  /** [x, y], or a list of them: the region of one key joined to each (4-way). */
  flood?: unknown;
  /** The layer it moves with in a pose(): its offset is added to that layer's. */
  attach?: unknown;
  /** An asset drawn beneath it at its rest place, moving with its parent: shown when it moves away. */
  beneath?: unknown;
  /** [x, y] at pixel edges in the picture: the point it turns about in a pose() (a shoulder, a knee). */
  joint?: unknown;
  /** "line": the gap it leaves when moved shows no under-paint and is closed by the split's line key beside the fill. */
  gap?: unknown;
  /** [least, most] degrees clockwise it may bend at its joint from its parent's bone; past it a pose is a bend look entry. */
  bend?: unknown;
  /** true or px: its bend is checked only within that many px of its lowest row at rest (true: 1). */
  planted?: unknown;
  /** [x, y] in the picture: where its bone ends when no jointed layer hangs from it; else it runs straight down. */
  tip?: unknown;
  /** [x, y] in the picture: the point its drawing turns about instead of its joint; it still moves with its joint. */
  turnAt?: unknown;
  /** Keys of its outline, like "kc": after a turn, a clear px beside its px of another key takes the first. */
  seal?: unknown;
  /** true: a turned drawing is sampled at its exact, fractional place, as a rod is; else it moves by whole px. */
  exact?: unknown;
  /** { size, keep?, between?, lowLeft? }: what shows of it past what lies over it: px between between[0]'s layers and between[1]'s on a row, and pieces cut apart by what lies over it, each but the largest of size px or fewer and touching none of keep's layers, are left out. */
  pieces?: unknown;
  /** { cells, elbow, edge }: its part above the elbow (x range per row) redrawn from its joint to the rest, moved by stretch. */
  stretch?: unknown;
  /** { rect, to }: within rect, in each column where one of to's layers lies under its bottom row, its px there are left out. */
  yields?: unknown;
  /** [{ with, beside?, key? }]: its line px between one of with's layers (their fill, or line) and its own fill take key or that fill. */
  seam?: unknown;
  /** [{ with, line? }]: its line px beside one of with's lines with none of its own beyond takes its fill from the row above or below, the px beyond its line. */
  strip?: unknown;
  /** [{ with, line? }]: its line px between one of with's lines and the clear are left out. */
  thin?: unknown;
  /** true: knobs (spurs, 1 px bumps, right-angle corners) at its edge are trimmed after the lines. */
  knobs?: unknown;
  /** true: its line px with one opaque neighbour or none go, at the end. */
  strays?: unknown;
  /** true: its fill px beside the clear take the line key, at the end. */
  rim?: unknown;
  /** { key, size, keys }: its px of key in pieces of size px or fewer each take the commonest of keys round it, at the end. */
  specks?: unknown;
  /** [[x0, y0], [x1, y1]]: the edge of its picture where the rod limb it hangs from ends when turned. */
  cuff?: unknown;
  /** An asset of the split's size: the layer's whole drawing, hidden parts included; it takes the picture's pixels it matches. */
  picture?: unknown;
  /**
   * { width, keys?, open?, sliver?, past?, start?, shape?, shade?, light?, lit?, bits?, even?, stripe?, cut?, hem? }: in a pose
   * it is drawn by rule along its bone at a fixed width, fill only, outlined once after the stack. Left out when sliver px or
   * fewer show (3); its limb's fill pieces of bits px or fewer go after the lines.
   */
  rod?: unknown;
  /** Degrees: its total angle in a pose snaps to the nearest of these. */
  angles?: unknown;
}

/**
 * split(): one picture cut into layers, bottom to top, each an asset <name>_<layer> of its size. under: n paints each layer up to
 * n px under those above (line keys aren't spread), so a part moved a little shows no hole.
 */
export interface SplitDef {
  name: string;
  opts: { png?: string; base?: string; frame?: number; under?: number; line?: string; pivot?: AssetOpts["pivot"]; close?: boolean };
  layers: SplitLayer[];
  loc: Loc;
}

export interface AssetDef {
  /** A scene's items are place() ops only; it has w, h, fps and frames of its own and no other option. */
  kind: "sprite" | "anim" | "scene";
  name: string;
  opts: AssetOpts;
  items: Item[];
  loc: Loc;
}

export interface SheetOpts {
  pad?: number;
  cols?: number;
  ppu?: number;
  tracksOnly?: boolean;
}

export interface SheetDef {
  name: string;
  /** Asset names, or globs with `*`. */
  members: string[];
  opts: SheetOpts;
  loc: Loc;
}
