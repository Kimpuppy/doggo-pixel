// Puts dgpx_* tool names into errors and reasons. The core never names tools (other callers have none); an error's tip key maps
// here to the hint or message the tools' answer gives.
import type { CheckReport } from "../check/check.ts";
import { DgpxError } from "../core/errors.ts";

/** The core's message with its last `from` replaced by `to`. */
const named = (from: string, to: string) => (message: string) => {
  const at = message.lastIndexOf(from);
  return at < 0 ? message : message.slice(0, at) + to + message.slice(at + from.length);
};

/** Per tip: the hint it adds, or how it rewrites the message. */
const TIPS: Record<string, { hint?: string; message?: (core: string) => string }> = {
  "new-art": { hint: "dgpx_new makes an art file" },
  "describe-scene": { hint: "dgpx_describe reads a scene(); dgpx_look shows any asset" },
  "describe-pose": { hint: "dgpx_describe reads a scene() or an anim drawn with pose(); dgpx_look shows any asset" },
  "import-png": { hint: "dgpx_import reads PNG images; save the image as PNG first" },
  "import-cuts": { hint: "dgpx_import keeps them beside the part it writes (<part>.history.json)" },
  "import-size": { message: named("; an import reads ", "; dgpx_import reads ") },
  "look-size": { message: named(" is more than a look shows (", " is more than dgpx_look shows (") },
  "trim-knobs": { message: named("(the check's knob entry lists them)", "(dgpx_check's knob entry lists them)") },
};

/** The known tips; a test checks every core tip is one. */
export const TIP_KEYS = Object.keys(TIPS);

/** An error's fields in the tools' words, tip removed. */
export function toolWordsOf<T extends { message: string; hint?: string; tip?: string }>(info: T): Omit<T, "tip"> {
  if (info.tip === undefined) return info;
  const { tip, ...rest } = info;
  const words = TIPS[tip];
  if (!words) return rest;
  // keeps the field order of the answer
  return { ...rest, ...(words.message ? { message: words.message(info.message) } : {}), ...(words.hint !== undefined && info.hint === undefined ? { hint: words.hint } : {}) };
}

/** An error in the tools' words. */
export function toolWords(e: DgpxError): DgpxError {
  if (e.tip === undefined) return e;
  const w = toolWordsOf({ message: e.message, hint: e.hint, tip: e.tip });
  return new DgpxError(e.code, w.message, { loc: e.loc, asset: e.asset, hint: w.hint });
}

/** A task's result, or its error in the tools' words. */
export async function inToolWords<T>(task: Promise<T>): Promise<T> {
  try {
    return await task;
  } catch (e) {
    throw e instanceof DgpxError ? toolWords(e) : e;
  }
}

/** Why a rule did not run, in the tools' words. */
export function reasonWords<T extends { rule: string; reason?: string }>(notRun: T): T {
  return notRun.rule === "approved" && notRun.reason === "nothing approved" ? { ...notRun, reason: "nothing approved (dgpx_approve)" } : notRun;
}

/** A check report with its errors and reasons in the tools' words. */
export function reportWords(r: CheckReport): CheckReport {
  return { ...r, errors: r.errors.map((e) => toolWordsOf(e)), notRun: r.notRun.map((n) => reasonWords(n)) };
}

/** A look's facts on a PNG before import, in the tools' words. */
export function factsWords(facts: string): string {
  const core = "): give the import cells";
  return facts.endsWith(core) ? `${facts.slice(0, -core.length)}): give dgpx_import cells` : facts;
}
