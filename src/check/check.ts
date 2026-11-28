// The check: warnings, LOOK entries, and which rules ran or had nothing to run on (notRun).
import { DgpxError, type ErrorInfo } from "../core/errors.ts";
import type { Values } from "../core/values.ts";
import { type Built, type Redrawn, Renderer } from "../render/build.ts";
import { type Measures } from "./measure.ts";
import { sheetMembers } from "../output/sheet.ts";
import type { CheckContext } from "./rules/context.ts";
import { rampGapRule } from "./rules/palette.ts";
import { duplicateFrameRule, fxTailRule, loopSeamRule, shortFrameRule } from "./rules/frames.ts";
import { floorLineRule, trackRules } from "./rules/tracks.ts";
import { clippedRule, pivotGroundRule } from "./rules/canvas.ts";
import { bendRules, expectRule, revealedRules, turnRule } from "./rules/pose.ts";
import { seamRule } from "./rules/tile.ts";
import { LOOK_AT_MAX, lineRules } from "./rules/lines.ts";
import { SLOW_BUILD_AGAIN, SLOW_BUILD_MS, slowBuildRule } from "./slow.ts";

// Rule limits re-exported from the files that use them.
export { RAMP_GAP_MIN } from "../core/oklab.ts";
export { BANDING_LOOK, NOISE_LOOK, OUTLINE_SHARE } from "./rules/lines.ts";
export { LOOK_AT_MAX };
export { FX_TAIL_SHARE, LOOP_SEAM_MIN, LOOP_SEAM_TIMES } from "./rules/frames.ts";
export { FLOOR_LINE_APART } from "./rules/tracks.ts";
export { SLOW_BUILD_MS, SLOW_BUILD_AGAIN };
export { machinePace, REFERENCE_MS, SLOW_TRACKS_MS, slowAssetWords, slowPaced, slowTracksWords } from "./slow.ts";

export type Rule = "ramp-gap" | "duplicate-frame" | "short-frame" | "pivot-ground" | "clipped" | "l-corner" | "jaggy" | "banding" | "noise" | "pivot-clear" | "open-outline" | "knob" | "approved" | "revealed" | "detached" | "bend" | "rod" | "line-clump" | "turn" | "seam" | "expect" | "fx-tail" | "loop-seam" | "floor-line" | "slow-build" | "fx-left" | "lost-hits" | "cut-track" | "track-rate";

export interface Warning {
  rule: Rule;
  message: string;
  asset?: string;
  frames?: number[];
  loc?: string;
  /** Which of its rule's findings it is, where the rule words more than one. */
  kind?: string;
  /** What the message states, by name (core/values.ts). */
  values?: Values;
}

export interface LookFinding {
  rule: Rule;
  asset: string;
  message: string;
  frames: number[];
  at: [number, number][];
  /** Positions left out of `at` by capFinding. */
  more?: number;
  /** Its count when it lists no positions (banding: pairs). */
  count?: number;
  /** The art file line that fixes it, when a cleanup op does; without one the entry is judged by eye. */
  fix?: string;
  /** Which of its rule's findings it is, where the rule words more than one. */
  kind?: string;
  /** What the message states, by name (core/values.ts). */
  values?: Values;
}

/** A finding without kind and values, for a size-limited answer. */
export function wordsOnly<T extends { kind?: string; values?: Values }>(found: T): Omit<T, "kind" | "values"> {
  const { kind: _kind, values: _values, ...words } = found;
  return words;
}

export interface CheckReport {
  /** No warnings and no errors. */
  ok: boolean;
  /** Assets that failed to build; the rest are checked without them. */
  errors: ErrorInfo[];
  warnings: Warning[];
  look: LookFinding[];
  ran: Rule[];
  notRun: { rule: Rule; reason: string }[];
  /** Frame 0 of each asset checked, with its line flaws over all frames (not for a pure variant). */
  measures: Record<string, Measures & { lCorners?: number; jaggies?: number; openEdges?: number }>;
}

/** A LOOK entry cut to `max` positions, the rest counted in `more`. */
export function capFinding<T extends { at: [number, number][]; more?: number }>(found: T, max = LOOK_AT_MAX): T {
  if (found.at.length <= max) return found;
  // `more` goes right after `at` in the output
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(found)) {
    if (key === "more") continue;
    out[key] = key === "at" ? found.at.slice(0, max) : value;
    if (key === "at") out.more = found.at.length - max;
  }
  return out as T;
}

/** pace: how slow the machine is against its usual pace (machinePace()), worked out when a build may be slow unless given. */
/** Track anims that draw nothing in their frames and are only in tracksOnly sheets. */
function layersOnlyAnims(project: Renderer["project"], built: Built[]): Set<string> {
  const names = [...project.assets.keys()];
  const sheets = new Map<string, { only: boolean; other: boolean }>();
  for (const s of project.sheets.values()) {
    let members: string[];
    try {
      members = sheetMembers(s, names, s.name);
    } catch {
      continue; // a member that matches nothing is told by the export
    }
    for (const m of members) {
      const e = sheets.get(m) ?? { only: false, other: false };
      if (s.opts.tracksOnly) e.only = true;
      else e.other = true;
      sheets.set(m, e);
    }
  }
  const empty = (b: Built) => b.frames.every((f) => f.data.every((v) => v === 0));
  return new Set(built.filter((b) => b.kind === "anim" && b.cues && sheets.get(b.name)?.only && !sheets.get(b.name)?.other && empty(b)).map((b) => b.name));
}

export function checkArt(renderer: Renderer, only?: string[], slowMs = SLOW_BUILD_MS, again = SLOW_BUILD_AGAIN, pace?: number): CheckReport {
  const project = renderer.project;
  const names = only ?? [...project.assets.keys()];
  const report: CheckReport = { ok: true, errors: [], warnings: [], look: [], ran: [], notRun: [], measures: {} };
  const built: Built[] = [];
  for (const n of names) {
    try {
      built.push(renderer.build(n));
    } catch (e) {
      if (!(e instanceof DgpxError)) throw e;
      report.errors.push(e.toJSON());
    }
  }
  // an fx reading c.point is checked as drawn on the first track it is on, where its figures exist
  const redrawn = new Map<string, Redrawn>();
  const withTracks = [...project.assets.values()].filter((a) => Array.isArray(a.opts.tracks));
  built.forEach((b, i) => {
    if (!b.readsFigures) return;
    const on = withTracks.find((a) => (a.opts.tracks as unknown[]).some((t) => t === b.name || (typeof t === "object" && t !== null && (t as { asset?: unknown }).asset === b.name)));
    if (!on) return;
    try {
      renderer.build(on.name);
    } catch (e) {
      if (!(e instanceof DgpxError)) throw e;
      return;
    }
    const drawn = renderer.redrawnOn.get(b.name)?.get(on.name);
    if (!drawn) return;
    redrawn.set(b.name, drawn);
    built[i] = drawn.built;
  });
  const notes = <T extends { asset: string }>(all: T[], of: (d: Redrawn) => T[]) => [...all.filter((n) => !redrawn.has(n.asset)), ...[...redrawn.values()].flatMap(of)];
  const poseNotes = notes(renderer.poses, (d) => d.poses);
  const turnNotes = notes(renderer.turns, (d) => d.turns);
  const ran = (rule: Rule, applies: boolean, reason: string) => {
    if (applies) report.ran.push(rule);
    else report.notRun.push({ rule, reason });
    return applies;
  };
  const c: CheckContext = { renderer, project, names, report, built, ran, poseNotes, turnNotes };

  slowBuildRule(c, slowMs, again, pace);

  rampGapRule(c);

  // tracksOnly-only anims never draw a frame in a sheet, so duplicate-frame and pivot-clear skip them
  const layersOnly = layersOnlyAnims(project, built);

  // the anims duplicate-frame and short-frame read: 2 frames or more, no scene
  const anims = built.filter((b) => b.kind === "anim" && b.frames.length >= 2 && !b.placed);
  duplicateFrameRule(c, anims, layersOnly);

  fxTailRule(c);

  trackRules(c);

  loopSeamRule(c);

  shortFrameRule(c, anims);

  floorLineRule(c);

  pivotGroundRule(c);

  clippedRule(c);

  expectRule(c);

  revealedRules(c);

  bendRules(c);

  turnRule(c);

  seamRule(c);

  lineRules(c, layersOnly);

  report.ok = report.warnings.length === 0 && report.errors.length === 0;
  return report;
}
