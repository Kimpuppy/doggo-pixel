// What the engine says of every example besides its pixels, as hashes: each asset's notes, the check's report and every tool's
// answer. test/golden-reports.json is the snapshot (golden.json holds only frames and exported files).
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inWorkers } from "./pool.ts";

/** Workers of a snapshot test that runs beside the timed ones. */
export const SIDE_WORKERS = 3;

export const REPORTS = fileURLToPath(new URL("./golden-reports.json", import.meta.url));

/** One example's texts by what they are: "notes <file>:<asset>", "check <file>", "look <file>:<asset>" and so on. */
export type Texts = Record<string, string>;

const short = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);

/**
 * The texts of every example, on a copy of the examples in a fresh work folder (a look there is a first look). `dump` also writes
 * each text under that folder. `from`: the folder of examples to copy.
 */
export async function reportTexts(dump?: string, from = "examples"): Promise<Texts> {
  const root = mkdtempSync(path.join(tmpdir(), "dgpx-reports-"));
  cpSync(from, path.join(root, "examples"), { recursive: true });
  const files = readdirSync(from).filter((f) => f.endsWith(".dgpx.js")).sort();
  const parts = await inWorkers<{ root: string; file: string }, Texts>(new URL("./reports-worker.ts", import.meta.url), files.map((file) => ({ root, file })), SIDE_WORKERS);
  const all: Texts = Object.assign({}, ...parts);
  if (dump) {
    for (const [key, text] of Object.entries(all)) {
      const file = path.join(dump, `${key.replace(/[^A-Za-z0-9._-]/g, "_")}.txt`);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  }
  return all;
}

export const hashTexts = (texts: Texts): Record<string, string> => Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, short(v)]));
