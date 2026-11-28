// Records frames as approved or tentative in the approvals file beside the art file, or drops them (draft).
// The check then warns when an approved frame changes.
import { writeFileSync } from "node:fs";
import { type Approvals, type ApprovalState, approvalsPath, readApprovals, recordApproval } from "../check/approved.ts";
import { DgpxError } from "../core/errors.ts";
import type { Lineage } from "../imaging/history.ts";
import { parseFrames, withArt } from "./art.ts";
import { madeOf } from "./lineage.ts";
import type { Workspace } from "./workspace.ts";

/** What an approval did to one asset. */
export type ApprovedAsset =
  | { name: string; did: "nothing" }
  /** Frames dropped; `left` stay as `state`. */
  | { name: string; did: "dropped"; frames: number[]; left: number[]; state: ApprovalState }
  /** Frames recorded as `state`; `recorded`: all its frames now in it, of `count`; `otherSize`: other-size frames dropped. */
  | { name: string; did: "recorded"; frames: number[]; state: ApprovalState; recorded: number[]; count: number; otherSize: number; made?: Lineage };

export interface ApproveResult {
  assets: ApprovedAsset[];
  /** The approvals file, relative to the work folder. */
  file: string;
}

export async function approveFrames(ws: Workspace, input: { path: string; assets: string | string[]; frames?: string; state?: ApprovalState | "draft" }): Promise<ApproveResult> {
  const state = input.state ?? "approved";
  const names = Array.isArray(input.assets) ? input.assets : [input.assets];
  return withArt(ws, input.path, (art) => {
    const artAbs = ws.resolve(art.file);
    const approvals: Approvals = readApprovals(artAbs) ?? { format: 1, assets: {} };
    const assets: ApprovedAsset[] = [];
    for (const name of names) {
      if (!art.project.assets.has(name)) throw new DgpxError("option", `'${name}' is not an asset of the art file`, { hint: `assets: ${[...art.project.assets.keys()].join(" ")}` });
      const count = art.renderer.build(name).frames.length;
      const frames = parseFrames(input.frames ?? "all", count, name);
      const prev = approvals.assets[name];
      if (state === "draft") {
        if (!prev) {
          assets.push({ name, did: "nothing" });
          continue;
        }
        for (const f of frames) delete prev.frames[f];
        if (!Object.keys(prev.frames).length) delete approvals.assets[name];
        assets.push({ name, did: "dropped", frames, left: Object.keys(prev.frames).map(Number), state: prev.state });
        continue;
      }
      const { approval, dropped } = recordApproval(art.renderer, name, frames, state, prev);
      // how it was made, kept with the approval as words only
      const { made } = madeOf(ws, art, name);
      if (made) {
        const { fixes: _, ...words } = made;
        approval.made = words;
      }
      approvals.assets[name] = approval;
      assets.push({ name, did: "recorded", frames, state, recorded: Object.keys(approval.frames).map(Number), count, otherSize: dropped, ...(made ? { made } : {}) });
    }
    const file = approvalsPath(artAbs);
    approvals.assets = Object.fromEntries(Object.entries(approvals.assets).sort((a, b) => a[0].localeCompare(b[0])));
    writeFileSync(file, JSON.stringify(approvals, null, 2) + "\n");
    return { assets, file: ws.rel(file) };
  });
}
