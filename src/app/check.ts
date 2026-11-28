// The full check report of an art file, changed approved frames included, with locations relative to the work folder.
// Shortening it for an answer is up to the caller.
import { checkApproved, readApprovals } from "../check/approved.ts";
import { checkArt, type CheckReport } from "../check/check.ts";
import { withArt } from "./art.ts";
import type { Workspace } from "./workspace.ts";

/** `slowMs`: build time over which an asset is reported slow (defaults to the check's own limit). */
export async function checkArtFile(ws: Workspace, input: { path: string; assets?: string[] }, slowMs?: number): Promise<CheckReport> {
  return withArt(ws, input.path, (art) => {
    const r = checkArt(art.renderer, input.assets, slowMs);
    checkApproved(r, art.renderer, readApprovals(ws.resolve(art.file)), input.assets, (loc) => art.loc(loc) ?? loc);
    return { ...r, errors: r.errors.map((e) => ({ ...e, loc: art.loc(e.loc) })), warnings: r.warnings.map((w) => ({ ...w, loc: art.loc(w.loc) })) };
  });
}
