// What checkArt's rules read (check.ts), passed to each as one object.
import type { Built, PoseNote, Renderer, TurnNote } from "../../render/build.ts";
import type { CheckReport, Rule } from "../check.ts";

export interface CheckContext {
  renderer: Renderer;
  project: Renderer["project"];
  /** The assets asked for (all of the file's when none). */
  names: string[];
  report: CheckReport;
  /** The assets built; an fx reading figure points is the one drawn on its first track. */
  built: Built[];
  /** Notes a rule as ran when it applies, else as not run for the reason; returns whether it applies. */
  ran: (rule: Rule, applies: boolean, reason: string) => boolean;
  poseNotes: PoseNote[];
  turnNotes: TurnNote[];
}
