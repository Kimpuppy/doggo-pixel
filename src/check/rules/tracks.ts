// checkArt's rules on anims of tracks (check.ts): how they end (fx-left, lost-hits, cut-track), track-rate, floor-line.
import type { CheckContext } from "./context.ts";

/** Particles landing more than this many px off the feet read as on another ground. */
export const FLOOR_LINE_APART = 4;

export function trackRules(c: CheckContext): void {
  const { built, report, ran } = c;
  // fx-left: a one-shot's track still drawing or changing keys in the last frame, which a GIF and a game hold.
  // lost-hits: an asset with hits played only by picture-changing tracks, so its freeze and shake never play.
  // cut-track (look): a track gone before a one-shot ends with nothing starting then
  const trackAnims = built.filter((b) => b.cues);
  const shotTrackAnims = trackAnims.filter((b) => !b.loop && b.dir === "forward");
  if (ran("fx-left", shotTrackAnims.some((b) => b.fx), "no anim of tracks plays once, forward, with an effect in it")) {
    for (const b of shotTrackAnims) {
      for (const l of b.ending?.left ?? []) {
        report.warnings.push({ rule: "fx-left", asset: b.name, frames: [b.frames.length - 1], message: `track '${l.asset}' still draws or changes ${l.px} px in the last frame (from ${l.at} ms), which a GIF and a game hold after it: let the anim run a frame past it (a track of what stays, to a later until) or let the effect end empty`, values: { track: l.asset, px: l.px, ms: l.at } });
      }
    }
  }
  if (ran("lost-hits", trackAnims.length > 0, "no anim is made of tracks")) {
    for (const b of trackAnims) {
      for (const asset of b.ending?.lostHits ?? []) {
        report.warnings.push({ rule: "lost-hits", asset: b.name, message: `'${asset}' has hits, and its tracks here all change its picture (only, veil, as, fade, grow, lag or show), which bring no hits: its freeze and shake are not played; add a plain track of it, or put the hits on an fx that plays plain`, values: { track: asset } });
      }
    }
  }
  if (ran("cut-track", shotTrackAnims.length > 0, "no anim of tracks plays once, forward")) {
    for (const b of shotTrackAnims) {
      for (const c of b.ending?.cut ?? []) {
        const before = c.total - c.at;
        report.look.push({ rule: "cut-track", asset: b.name, frames: [], at: [], message: `track '${c.asset}' is gone from ${c.at} ms, ${before} ms before the anim ends, and no track starts then: what it drew is missing at the end; unless meant, run it to the end or start what follows at ${c.at} ms`, values: { track: c.asset, ms: c.at, before } });
      }
    }
  }

  // track-rate (look): a track changing every second or third frame beside one changing every frame reads choppy
  if (ran("track-rate", trackAnims.length > 0, "no anim is made of tracks")) {
    for (const b of trackAnims) {
      // tracks that change together are one entry
      const together = new Map<string, NonNullable<typeof b.uneven>>();
      for (const u of b.uneven ?? []) {
        const same = `${u.with}|${u.from}|${u.to}|${u.every}|${u.withEvery}|${u.on}|${u.off}`;
        together.set(same, [...(together.get(same) ?? []), u]);
      }
      for (const [u, ...more] of together.values()) {
        const names = [u, ...more].map((v) => v.asset);
        const tracks = names.map((v) => `'${v}'`).join(", ");
        report.look.push({ rule: "track-rate", asset: b.name, frames: [], at: [], message: `track${more.length ? "s" : ""} ${tracks} change${more.length ? "" : "s"} every ${u.every} ms (${u.from}-${u.to} ms) beside '${u.with}' every ${u.withEvery} ms, the anim ${u.on} px on its changes against ${u.off} between: it reads choppy; unless meant, give it shorter frames`, values: { tracks: names, every: u.every, from: u.from, to: u.to, with: u.with, withEvery: u.withEvery, on: u.on, off: u.off } });
      }
    }
  }
}

export function floorLineRule(c: CheckContext): void {
  const { built, report, ran } = c;
  // floor-line (look): particle floors against the feet of the figures they play with
  const landed = built.filter((b) => b.landing);
  if (ran("floor-line", landed.length > 0, "no tracks with a figure and an fx whose particles have a floor or that says onFloor")) {
    for (const b of landed) {
      const { feet } = b.landing!;
      // floors are compared to a tenth of a row
      const row = (v: number) => Math.round(v * 10) / 10;
      const told = b.landing!.floors.map((f) => ({ ...f, row: row(f.row), to: f.to === undefined || row(f.to) === row(f.row) ? undefined : row(f.to) }));
      const floors = [...new Map(told.map((f) => [`${f.asset}@${f.row}@${f.to ?? ""}`, f])).values()];
      // a span is off only when the feet are off all of it
      const off = floors.filter((f) => feet < f.row - FLOOR_LINE_APART || feet > (f.to ?? f.row) + FLOOR_LINE_APART);
      if (!off.length) continue;
      const told4 = off.slice(0, 4);
      const rows = told4.map((f) => `${f.to === undefined ? `row ${f.row}` : `rows ${f.row} to ${f.to}`} ('${f.asset}')`).join(", ");
      // what an asset said it lies on (onFloor) is no particle's landing
      const laid = off.some((f) => f.laid);
      const what = laid ? "particles land or drawings lie (onFloor)" : "particles land";
      const more = off.length - 4;
      report.look.push({ rule: "floor-line", asset: b.name, frames: [], at: [], message: `the feet are on row ${feet}, and ${what} on ${rows}${off.length > 4 ? `, ${more} more` : ""}: over ${FLOOR_LINE_APART} px off the feet reads as another ground; move the floor, unless it is meant`, values: { feet, rows: told4.map((f) => f.row), assets: told4.map((f) => f.asset), laid, max: FLOOR_LINE_APART, ...(more > 0 ? { more } : {}) } });
    }
  }
}
