// The work folder: every path a tool takes or answers is relative to it and stays inside it.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { DgpxError } from "../core/errors.ts";
import { fwd } from "../core/paths.ts";
import { Renderer } from "../render/build.ts";
import { type LoadOptions, loadArt, type Project } from "../sandbox/loader.ts";

/** An art file loaded for a tool call: give it back with release() when done. */
export interface Art {
  project: Project;
  renderer: Renderer;
  /** Gives it back: a kept art stays, any other is freed. */
  release(): void;
  /** The file, relative to the work folder. */
  file: string;
  /** A location from the art file's folder ("a.dgpx.js:3:5") made relative to the work folder. */
  loc(loc: string | undefined): string | undefined;
  /** The same error with its location relative to the work folder. */
  relocate(e: DgpxError): DgpxError;
}

/** How many art files stay loaded between calls, most recently used. */
export const KEPT_ARTS = 3;

/** A content hash to detect changes; time and size can stay the same on a quick resave. */
const digest = (bytes: Uint8Array) => createHash("sha1").update(bytes).digest("hex");

/** A file's stamp as it is now; "gone" when it can't be read. */
function stamp(file: string): string {
  try {
    return digest(readFileSync(file));
  } catch {
    return "gone";
  }
}

interface Kept {
  art: Art;
  /** Each file the art read, stamped when read, so a save during loading shows as a change. */
  stamps: Map<string, string>;
  /** Calls using it now. */
  uses: number;
  /** No longer kept: freed when its last call is done. */
  dropped: boolean;
}

export class Workspace {
  readonly root: string;
  /** Art files kept between calls, last used last; reused with their built assets while their files are unchanged. */
  private readonly kept = new Map<string, Kept>();

  constructor(root: string) {
    this.root = fwd(path.resolve(root));
  }

  /** The absolute path of `rel`; refused outside the work folder. */
  resolve(rel: string, what = "path"): string {
    const abs = fwd(path.resolve(this.root, rel));
    const r = path.relative(this.root, abs);
    if (r.startsWith("..") || path.isAbsolute(r)) {
      throw new DgpxError("sandbox", `${what} '${rel}' is outside the work folder`, { hint: `paths are relative to ${this.root}` });
    }
    return abs;
  }

  rel(abs: string): string {
    return fwd(path.relative(this.root, abs)) || ".";
  }

  /** Loads an art file, or reuses the kept one if unchanged; give it back with `art.release()`. */
  async load(file: string, options?: LoadOptions): Promise<Art> {
    const abs = this.resolve(file);
    if (!existsSync(abs)) throw new DgpxError("read", `'${file}' does not exist`, { tip: "new-art" });
    // one loaded with its own options is not kept
    if (options === undefined) {
      const had = this.kept.get(abs);
      if (had && [...had.stamps].every(([f, s]) => stamp(f) === s)) {
        this.kept.delete(abs);
        this.kept.set(abs, had);
        had.uses++;
        return had.art;
      }
      if (had) this.drop(abs, had);
    }
    return this.open(abs, options);
  }

  /** Loads an art file from `text` instead of the file (dgpx_patch); call `art.keep()` once the text is written to keep it. */
  async loadText(file: string, text: string): Promise<Art & { keep(): void }> {
    const abs = this.resolve(file);
    if (!existsSync(abs)) throw new DgpxError("read", `'${file}' does not exist`, { tip: "new-art" });
    return this.open(abs, undefined, text) as Promise<Art & { keep(): void }>;
  }

  /** A new art: not kept with options; else kept now, or on keep() when loaded from text. */
  private async open(abs: string, options?: LoadOptions, text?: string): Promise<Art> {
    const dir = path.posix.dirname(this.rel(abs));
    const loc = (l: string | undefined) => (l && dir !== "." && !l.startsWith("<") ? `${dir}/${l}` : l);
    const relocate = (e: DgpxError) => (e.loc ? new DgpxError(e.code, e.message, { loc: loc(e.loc), asset: e.asset, hint: e.hint, tip: e.tip }) : e);
    // stamp every file read, while loading or building (a png)
    const stamps = new Map<string, string>();
    const reads: LoadOptions = {
      readFile: (f) => {
        const bytes = f === abs && text !== undefined ? Buffer.from(text, "utf8") : readFileSync(f);
        stamps.set(f, digest(bytes));
        return bytes.toString("utf8");
      },
      readBinary: (f) => {
        const bytes = new Uint8Array(readFileSync(f));
        stamps.set(f, digest(bytes));
        return bytes;
      },
    };
    let project: Project;
    try {
      project = await loadArt(abs, options ?? reads);
    } catch (e) {
      throw e instanceof DgpxError ? relocate(e) : e;
    }
    const art: Art = { project, renderer: new Renderer(project), file: this.rel(abs), loc, relocate, release: () => project.dispose() };
    if (options !== undefined) return art;
    const kept: Kept = { art, stamps, uses: 1, dropped: false };
    art.release = () => {
      kept.uses--;
      if (kept.dropped && kept.uses === 0) project.dispose();
    };
    const keep = () => {
      // already released and freed
      if (kept.dropped && kept.uses === 0) return;
      // drop an art another call loaded for the same file meanwhile
      const meanwhile = this.kept.get(abs);
      if (meanwhile && meanwhile !== kept) this.drop(abs, meanwhile);
      kept.dropped = false;
      this.kept.delete(abs);
      this.kept.set(abs, kept);
      for (const [name, k] of this.kept) if (this.kept.size > KEPT_ARTS && k !== kept) this.drop(name, k);
    };
    if (text === undefined) {
      keep();
      return art;
    }
    // not kept until keep(); released before that, it is freed
    kept.dropped = true;
    return Object.assign(art, { keep });
  }

  /** Drops every kept art: freed now, or when its calls are done. */
  free(): void {
    for (const [abs, k] of [...this.kept]) this.drop(abs, k);
  }

  /** Stops keeping it: freed now, or when its calls are done. */
  private drop(abs: string, k: Kept): void {
    this.kept.delete(abs);
    k.dropped = true;
    if (k.uses === 0) k.art.project.dispose();
  }
}
