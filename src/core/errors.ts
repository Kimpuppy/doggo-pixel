// Errors an art file can cause: what went wrong, where (file:line:col), in which asset, and a hint.

export type ErrorCode =
  | "syntax"
  | "format"
  | "name"
  | "sandbox"
  | "timeout"
  | "memory"
  | "palette"
  | "ramp"
  | "grid"
  | "asset"
  | "option"
  | "item"
  | "include"
  | "read"
  | "sheet"
  | "op"
  | "size"
  | "cycle"
  | "provider"
  | "runtime"
  | "verify";

export interface ErrorInfo {
  code: ErrorCode;
  message: string;
  /** "art.dgpx.js:3:5", relative to the entry file's folder. */
  loc?: string;
  asset?: string;
  hint?: string;
  /** Set only on an error that has one (see DgpxError.tip). */
  tip?: string;
}

export class DgpxError extends Error {
  readonly code: ErrorCode;
  readonly loc?: string;
  readonly asset?: string;
  readonly hint?: string;
  /** A short key ("new-art") a caller turns into its own tip, e.g. naming a dgpx_* tool (src/mcp/hints.ts). */
  readonly tip?: string;

  constructor(code: ErrorCode, message: string, extra: { loc?: string; asset?: string; hint?: string; tip?: string } = {}) {
    super(message);
    this.name = "DgpxError";
    this.code = code;
    this.loc = extra.loc;
    this.asset = extra.asset;
    this.hint = extra.hint;
    this.tip = extra.tip;
  }

  toJSON(): ErrorInfo {
    return { code: this.code, message: this.message, loc: this.loc, asset: this.asset, hint: this.hint, ...(this.tip === undefined ? {} : { tip: this.tip }) };
  }

  /** One line for a person or an agent: "art.dgpx.js:3:5 [palette] ... (asset 'x'). hint" */
  format(): string {
    const where = this.loc ? `${this.loc} ` : "";
    const asset = this.asset ? ` (asset '${this.asset}')` : "";
    const hint = this.hint ? ` ${this.hint}` : "";
    return `${where}[${this.code}] ${this.message}${asset}.${hint}`;
  }
}

/** Edit distance with a swap of two neighboring letters as one edit ("haed" is one from "head"). */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** The closest candidate within a third of the name's length (at least one edit), if any. */
export function didYouMean(name: string, candidates: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestDistance = Math.max(1, Math.floor(name.length / 3)) + 1;
  for (const c of candidates) {
    const d = distance(name.toLowerCase(), c.toLowerCase());
    if (d < bestDistance) {
      best = c;
      bestDistance = d;
    }
  }
  return best;
}
