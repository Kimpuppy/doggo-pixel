// Runs a .dgpx.js art file and its includes in a QuickJS (WASM) sandbox and returns what it defines.
// The host reads files for it, only inside the entry file's folder. Errors are DgpxErrors with file:line:col.
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { getQuickJS, type QuickJSContext, type QuickJSHandle, type QuickJSRuntime } from "quickjs-emscripten";
import { parseHex } from "../core/color.ts";
import { DgpxError, didYouMean, type ErrorCode } from "../core/errors.ts";
import type { AltPalette, AssetDef, ExpectDef, Loc, PaletteEntry, Ramp, SheetDef, SplitDef, StyleDef } from "../core/model.ts";
import { findImport } from "./scan.ts";
import { fwd } from "../core/paths.ts";
import { validate } from "./validate.ts";

const PRELUDE_FILE = "<dgpx-prelude>";
const PRELUDE = readFileSync(new URL("./prelude.js", import.meta.url), "utf8");

/** Names an agent might reach for that the sandbox doesn't have. */
const HOST_NAMES = new Set(["require", "process", "fetch", "module", "exports", "Deno", "Bun", "XMLHttpRequest", "WebSocket", "Buffer", "__dirname", "__filename"]);
/**
 * The prelude's names (dsl and OPS), for taken and mistyped names. Kept by hand; order breaks did-you-mean ties.
 * test/loader.test.ts checks it against the sandbox.
 */
export const DSL_NAMES = ["format", "pal", "use", "palettes", "ramps", "include", "sprite", "anim", "fx", "scene", "place", "frame", "behind", "sheet", "split", "expect", "style", "rng", "turn", "seg", "cycle", "fitCycle", "ease", "px", "rect", "line", "band", "circ", "ring", "ellipse", "poly", "fill", "text", "grid", "stamp", "pose", "shade", "light", "close", "despeck", "unblend", "restrict", "bridge", "uniform", "mirror", "trim", "fade", "sweep", "trail", "glint", "lights", "bolt", "arc", "burst", "emit", "aura", "scan", "crumble", "onFloor"];

export interface LoadOptions {
  /** Reads a file by absolute path (forward slashes); tests pass a virtual one. */
  readFile?: (abs: string) => string;
  /** The same for binary files (png: parts). */
  readBinary?: (abs: string) => Uint8Array;
  /** How long the art file may run before it is stopped. */
  timeoutMs?: number;
  /** The sandbox's memory limit. */
  memoryBytes?: number;
}

export interface Project {
  /** The entry file's folder: nothing outside it is read. */
  root: string;
  entry: string;
  /** Every file read, entry first. */
  files: string[];
  palette: Map<string, PaletteEntry>;
  /** Other palettes for the same keys, by name. */
  palettes: Map<string, AltPalette>;
  ramps: Ramp[];
  assets: Map<string, AssetDef>;
  sheets: Map<string, SheetDef>;
  splits: Map<string, SplitDef>;
  expects: ExpectDef[];
  style?: StyleDef;
  /** "art.dgpx.js:3:5" for a location, relative to root. */
  where(loc: Loc): string;
  /**
   * Runs a function item with a frame's clock: its ops as [name, args], whether it asked c.point, and with `located` each op's
   * loc (a stack read per op).
   */
  callFunction(id: number, ctx: FunctionContext, located?: boolean): { ops: [string, unknown[]][]; asked: boolean; locs?: Loc[] };
  /** Reruns function item `id` for its ops' locs in a second sandbox, so state outside the function doesn't affect the build. */
  locate(id: number, ctx: FunctionContext): { ops: [string, unknown[]][]; locs: Loc[] };
  /** A track's x or y function for each of its first n ms (anim ms from `from`), in whole px. */
  pathValues(id: number, n: number, from?: number): number[];
  /** A veil's strength function for each of the track's first n ms (anim ms from `from`), 0 to 1. */
  strengthValues(id: number, n: number, from: number): number[];
  /** A track's below function (t, T, x) every `step` ms of its first n, per column of w, in whole rows. */
  columnValues(id: number, n: number, from: number, w: number, step: number): number[][];
  /**
   * A particle's from (or to) function at each ms: its points (null: not born), and whether it read a figure's point.
   * On an anim track, figure gives the figures' table and the fx canvas's place at each ms.
   */
  pointsAt(id: number, times: number[], figure?: { table: NonNullable<FunctionContext["figure"]>; at: [number, number][] }, what?: "from" | "to"): { at: ([number, number] | null)[]; asked: boolean };
  /** A file next to the art file that names it (png: parts), never outside root. */
  readBinary(target: string, from: Loc): Uint8Array;
  /** Frees the sandbox (it holds the function items until then). */
  dispose(): void;
  /** The same texts rerun in a fresh sandbox, with no state kept between builds, for the check's timing; dispose of it after. */
  reload(): Project;
}

/** What a function item sees as `c`, besides the drawing methods. */
export interface FunctionContext {
  frame: number;
  frames: number;
  /** frame / frames, 0 up to (not including) 1. */
  phase: number;
  /** Milliseconds from the start of the animation to this frame. */
  t: number;
  w: number;
  h: number;
  seed: number;
  /**
   * On an anim track, for c.point: the earlier figure's points, [from, to, { name: [x, y] }] in its own ms and the anim's px,
   * and where this canvas lies on the anim's.
   */
  figure?: [number, number, Record<string, [number, number]>][];
  at?: [number, number];
}

interface VmError {
  name?: string;
  message?: string;
  stack?: string;
  dgpx?: boolean;
  code?: string;
  loc?: Loc | null;
  asset?: string;
  hint?: string;
  suggest?: { name: string; from: string[] };
  /** A name declared in two files: the place in the other. */
  clash?: string;
}

/** The taken name from a pre-run error (no place): a redeclaration (const, let, class) or "cannot define variable" (function). */
const takenName = (e: VmError): RegExpExecArray | null =>
  (e.name === "SyntaxError" && /^redeclaration of '(.+)'$/.exec(e.message ?? "")) || (e.name === "TypeError" && /^cannot define variable '(.+)'$/.exec(e.message ?? "")) || null;

/** Where a file declares a name at its top level, for an error that doesn't say. */
function declaredAt(file: string, src: string, name: string): Loc | undefined {
  const lines = src.split("\n");
  const word = name.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
  const declared = new RegExp(`^(?:const|let|var|function\\*?|class)\\b[^=]*?(?<![\\w$])${word}(?![\\w$])`);
  const line = lines.findIndex((l) => declared.test(l));
  return line < 0 ? undefined : { file, line: line + 1, col: lines[line].indexOf(name) + 1 };
}
let quickjs: ReturnType<typeof getQuickJS> | undefined;
let loaded: Awaited<ReturnType<typeof getQuickJS>> | undefined;

export async function loadArt(entry: string, options: LoadOptions = {}): Promise<Project> {
  loaded = await (quickjs ??= getQuickJS());
  return loadWith(loaded, entry, options);
}

/** Synchronous loadArt once QuickJS is loaded, for a check's fixed reference job. */
export function loadArtNow(entry: string, options: LoadOptions = {}): Project {
  if (!loaded) throw new Error("QuickJS isn't loaded yet: load an art file first");
  return loadWith(loaded, entry, options);
}

/** The synchronous part of loadArt, so a project can reload itself. */
function loadWith(module: Awaited<ReturnType<typeof getQuickJS>>, entry: string, options: LoadOptions): Project {
  const readDisk = options.readFile ?? ((abs: string) => readFileSync(abs, "utf8"));
  // every text read, kept for reload()
  const texts = new Map<string, string>();
  const readFile = (abs: string) => {
    const text = readDisk(abs);
    texts.set(abs, text);
    return text;
  };
  const timeoutMs = options.timeoutMs ?? 10_000;
  const entryAbs = fwd(path.resolve(entry));
  const root = fwd(path.dirname(entryAbs));

  const rel = (abs: string) => fwd(path.relative(root, abs)) || path.basename(abs);
  const where = (loc: Loc) => `${loc.file === PRELUDE_FILE ? loc.file : rel(loc.file)}:${loc.line}:${loc.col}`;
  // the real path with links followed; none if missing (virtual or not yet written)
  const real = (p: string): string | undefined => {
    try {
      return realpathSync(p);
    } catch {
      return undefined;
    }
  };
  const realRoot = real(root);
  const inside = (abs: string) => {
    const r = path.relative(root, abs);
    if (r === "" || r.startsWith("..") || path.isAbsolute(r)) return false;
    // a link may lead out of the folder, so the real path must be inside too
    const at = real(abs);
    if (realRoot === undefined || at === undefined) return true;
    const led = path.relative(realRoot, at);
    return !led.startsWith("..") && !path.isAbsolute(led);
  };

  const rt: QuickJSRuntime = module.newRuntime();
  rt.setMemoryLimit(options.memoryBytes ?? 256 * 1024 * 1024);
  // locate()'s second sandbox, made on first use
  let shadow: Project | undefined;
  // figure tables already put in the sandbox, by source table
  const tables = new WeakMap<object, number>();
  let nextTable = 0;
  // reset for the load and each function item call
  let deadline = Date.now() + timeoutMs;
  rt.setInterruptHandler(() => Date.now() > deadline);
  const vm: QuickJSContext = rt.newContext();
  const dispose = () => {
    shadow?.dispose();
    shadow = undefined;
    vm.dispose();
    rt.dispose();
  };

  const files: string[] = [];
  const sources = new Map<string, string>();
  const stack: string[] = [];
  /** An included file's error, kept with its own location while the include() call unwinds. */
  let nested: DgpxError | undefined;

  const reply = (value: unknown) => vm.newString(JSON.stringify(value));
  const refuse = (code: ErrorCode, message: string, hint?: string) => reply({ err: { code, message, hint } });
  const resolveFrom = (target: string, fromFile: string) => fwd(path.resolve(path.dirname(fromFile), target));

  /** A location from a VM error: its own, or the first stack frame in an art file. */
  const vmLoc = (e: VmError): string | undefined => {
    if (e.loc) return where(e.loc);
    for (const raw of String(e.stack ?? "").split("\n")) {
      const m = /\((.*):(\d+):(\d+)\)$/.exec(raw.trim()) ?? /^at (.*):(\d+):(\d+)$/.exec(raw.trim());
      if (m && m[1] !== PRELUDE_FILE) return where({ file: m[1], line: +m[2], col: +m[3] });
    }
    return undefined;
  };
  /** The call site in another file, for an error inside a kit's helper whose bad value came from the caller. */
  const calledFrom = (e: VmError): string | undefined => {
    const frames = String(e.stack ?? "")
      .split("\n")
      .map((raw) => /\((.*):(\d+):(\d+)\)$/.exec(raw.trim()) ?? /^at (.*):(\d+):(\d+)$/.exec(raw.trim()))
      .filter((m): m is RegExpExecArray => m !== null && m[1] !== PRELUDE_FILE);
    const other = frames.find((m) => m[1] !== frames[0]?.[1]);
    return other && !e.loc ? where({ file: other[1], line: +other[2], col: +other[3] }) : undefined;
  };

  /** What an art file threw, as an object even for `throw undefined` or `throw null`. */
  const thrown = (e: VmError | null | undefined): VmError => e ?? { message: String(e) };

  const toError = (given: VmError): DgpxError => {
    const e = thrown(given);
    if (e.dgpx && e.code === "nested" && nested) return nested;
    const loc = vmLoc(e);
    if (e.dgpx) {
      const close = e.suggest && didYouMean(e.suggest.name, e.suggest.from);
      return new DgpxError(e.code as ErrorCode, e.message ?? "", { loc, asset: e.asset, hint: e.hint ?? (close && `did you mean '${close}'?`) });
    }
    const message = e.message ?? String(e);
    const twice = takenName(e);
    if (twice) {
      const taken = DSL_NAMES.includes(twice[1]) ? `it is one of the art file's own functions` : `${e.clash ?? "another art file"} declares it too`;
      return new DgpxError("syntax", `'${twice[1]}' can't be declared here: ${taken}`, { loc, hint: "give yours another name" });
    }
    if (e.name === "SyntaxError") return new DgpxError("syntax", message, { loc });
    const ref = e.name === "ReferenceError" ? /^'(.+)' is not defined$/.exec(message) : null;
    if (ref && HOST_NAMES.has(ref[1])) {
      return new DgpxError("sandbox", `'${ref[1]}' is not available in art files: they have no file, network or process access`, { loc });
    }
    if (ref) {
      const close = didYouMean(ref[1], DSL_NAMES);
      return new DgpxError("name", message, { loc, hint: close && `did you mean ${close}()?` });
    }
    if (e.name === "InternalError" && message === "interrupted") {
      return new DgpxError("timeout", `the art file ran longer than ${timeoutMs} ms`, { loc, hint: "look for a loop that never ends" });
    }
    if (/out of memory/i.test(message)) return new DgpxError("memory", "the art file ran out of memory", { loc });
    const from = calledFrom(e);
    return new DgpxError("runtime", `${e.name ?? "Error"}: ${message}${from ? ` (called from ${from})` : ""}`, { loc });
  };

  /** Runs a prelude call and returns its handle for the caller to dispose; a throw becomes the art file's error. */
  const evaluate = (code: string): QuickJSHandle => {
    const result = vm.evalCode(code, PRELUDE_FILE);
    if (result.error) {
      const e = vm.dump(result.error) as VmError;
      result.error.dispose();
      throw toError(e);
    }
    return result.value;
  };

  /** A prelude call's JSON answer, parsed. */
  const answer = <T>(code: string): T => {
    const value = evaluate(code);
    const json = vm.dump(value) as string;
    value.dispose();
    return JSON.parse(json) as T;
  };

  /** Runs one art file in the sandbox; null when it ran, else the VM error. */
  const run = (abs: string, src: string): VmError | null => {
    const at = findImport(src);
    if (at) {
      throw new DgpxError("sandbox", "import is not available in art files: they have no module loader", {
        loc: `${rel(abs)}:${at.line}:${at.col}`,
        hint: 'use include("other.dgpx.js") for another art file',
      });
    }
    files.push(abs);
    sources.set(abs, src);
    stack.push(abs);
    try {
      const result = vm.evalCode(src, abs, { type: "global" });
      if (result.error) {
        const e = thrown(vm.dump(result.error) as VmError);
        result.error.dispose();
        // a pre-run error with no place; it surfaces in the included file, so point at the other declaration
        const twice = takenName(e);
        if (twice) {
          const own = declaredAt(abs, src, twice[1]);
          const other = [...sources].filter(([file]) => file !== abs).map(([file, text]) => declaredAt(file, text, twice[1])).find(Boolean);
          e.loc = other ?? own ?? e.loc;
          if (other && own) e.clash = where(own);
        }
        return e;
      }
      result.value.dispose();
      if (!vm.dump(vm.unwrapResult(vm.evalCode(`__dgpx.hasFormat(${JSON.stringify(abs)})`, PRELUDE_FILE)))) {
        throw new DgpxError("format", "the file never calls format(1)", { loc: `${rel(abs)}:1:1`, hint: "put format(1) on the first line" });
      }
      return null;
    } finally {
      stack.pop();
    }
  };

  const hostFns: Record<string, (...args: QuickJSHandle[]) => QuickJSHandle> = {
    readPalette: (pathH, fromH) => {
      const abs = resolveFrom(vm.getString(pathH), vm.getString(fromH));
      if (!inside(abs)) return refuse("sandbox", `use() can't read '${vm.getString(pathH)}': it is outside the art file's folder`);
      let text: string;
      try {
        text = readFile(abs);
      } catch {
        return refuse("palette", `can't read palette file '${rel(abs)}'`);
      }
      files.push(abs);
      const entries: { key: string; hex: string; line: number }[] = [];
      const lines = text.split(/\r?\n/);
      for (let n = 0; n < lines.length; n++) {
        const t = lines[n].trim();
        if (t === "" || t.startsWith(";") || t.startsWith("//")) continue;
        const [hex, key] = t.split(/\s+/);
        if (parseHex(hex) === undefined) return refuse("palette", `${rel(abs)}:${n + 1}: '${hex}' is not a color`, "a line is: rrggbb key description");
        if (key === undefined) return refuse("palette", `${rel(abs)}:${n + 1}: color ${hex} has no key`, "a line is: rrggbb key description");
        entries.push({ key, hex, line: n + 1 });
      }
      return reply({ ok: { file: abs, entries } });
    },

    include: (pathH, fromH) => {
      const target = vm.getString(pathH);
      const abs = resolveFrom(target, vm.getString(fromH));
      if (!inside(abs)) return refuse("sandbox", `include() can't read '${target}': it is outside the art file's folder`);
      if (stack.includes(abs)) return refuse("include", `include cycle: ${[...stack, abs].map(rel).join(" -> ")}`);
      if (files.includes(abs)) return reply({ ok: true });
      let src: string;
      try {
        src = readFile(abs);
      } catch {
        return refuse("include", `can't read '${rel(abs)}'`, "the path is relative to the file that includes it");
      }
      // this include's own error, not one caught from an earlier include
      let failed: DgpxError | undefined;
      try {
        const e = run(abs, src);
        if (e) failed = toError(e);
      } catch (err) {
        if (!(err instanceof DgpxError)) throw err;
        failed = err;
      }
      nested = failed;
      return failed ? reply({ err: "nested" }) : reply({ ok: true });
    },
  };

  try {
    const hostObj = vm.newObject();
    for (const [name, fn] of Object.entries(hostFns)) {
      const h = vm.newFunction(name, fn);
      vm.setProp(hostObj, name, h);
      h.dispose();
    }
    vm.setProp(vm.global, "__dgpxHost", hostObj);
    hostObj.dispose();
    vm.unwrapResult(vm.evalCode(PRELUDE, PRELUDE_FILE, { type: "global" })).dispose();

    let src: string;
    try {
      src = readFile(entryAbs);
    } catch {
      throw new DgpxError("read", `can't read '${entry}'`);
    }
    const e = run(entryAbs, src);
    if (e) throw toError(e);

    const data = JSON.parse(vm.dump(vm.unwrapResult(vm.evalCode("__dgpx.export()", PRELUDE_FILE))) as string) as {
      pal: { key: string; hex: string; loc: Loc }[];
      palettes: { name: string; entries: { key: string; hex: string; loc: Loc }[]; loc: Loc }[];
      ramps: Ramp[];
      assets: AssetDef[];
      sheets: SheetDef[];
      splits: SplitDef[];
      expects: ExpectDef[];
      style?: StyleDef;
    };
    // send each figure table once and refer to it by number; per-frame sending is slow
    const tableOf = (figure: object): number => {
      let table = tables.get(figure);
      if (table !== undefined) return table;
      table = nextTable++;
      tables.set(figure, table);
      evaluate(`__dgpx.figures(${table}, ${JSON.stringify(JSON.stringify(figure))})`).dispose();
      return table;
    };
    const project: Project = {
      root,
      entry: entryAbs,
      files,
      palette: new Map(data.pal.map((p) => [p.key, { color: parseHex(p.hex)!, loc: p.loc }])),
      palettes: new Map(data.palettes.map((p) => [p.name, { name: p.name, colors: new Map(p.entries.map((e) => [e.key, parseHex(e.hex)!])), loc: p.loc }])),
      ramps: data.ramps,
      assets: new Map(data.assets.map((a) => [a.name, a])),
      sheets: new Map(data.sheets.map((s) => [s.name, s])),
      splits: new Map(data.splits.map((s) => [s.name, s])),
      expects: data.expects,
      ...(data.style ? { style: data.style } : {}),
      where,
      callFunction(id, ctx, located = false) {
        deadline = Date.now() + timeoutMs;
        const { figure, ...rest } = ctx;
        const table = figure && tableOf(figure);
        const sent = table === undefined ? rest : { ...rest, table };
        return answer<{ ops: [string, unknown[]][]; asked: boolean; locs?: Loc[] }>(`__dgpx.call(${id}, ${JSON.stringify(JSON.stringify(sent))}, ${located})`);
      },
      pathValues(id, n, from = 0) {
        deadline = Date.now() + timeoutMs;
        return answer<number[]>(`__dgpx.path(${id}, ${n}, ${from})`);
      },
      strengthValues(id, n, from) {
        deadline = Date.now() + timeoutMs;
        return answer<number[]>(`__dgpx.strength(${id}, ${n}, ${from})`);
      },
      columnValues(id, n, from, w, step) {
        deadline = Date.now() + timeoutMs;
        return answer<number[][]>(`__dgpx.columns(${id}, ${n}, ${from}, ${w}, ${step})`);
      },
      pointsAt(id, times, figure, what = "from") {
        deadline = Date.now() + timeoutMs;
        const ctx = figure ? JSON.stringify(JSON.stringify({ table: tableOf(figure.table), at: figure.at })) : "undefined";
        return answer<{ at: ([number, number] | null)[]; asked: boolean }>(`__dgpx.points(${id}, ${JSON.stringify(JSON.stringify(times))}, ${ctx}, ${JSON.stringify(what)})`);
      },
      readBinary(target, from) {
        const abs = resolveFrom(target, from.file);
        if (!inside(abs)) throw new DgpxError("sandbox", `png '${target}' is outside the art file's folder`, { loc: where(from) });
        try {
          const bytes = (options.readBinary ?? ((p: string) => new Uint8Array(readFileSync(p))))(abs);
          if (!files.includes(abs)) files.push(abs);
          return bytes;
        } catch {
          throw new DgpxError("read", `can't read '${rel(abs)}'`, { loc: where(from), hint: "the path is relative to the art file that names it" });
        }
      },
      locate(id, ctx) {
        shadow ??= loadWith(module, entryAbs, { ...options, readFile: (abs) => texts.get(abs) ?? readDisk(abs) });
        const { ops, locs } = shadow.callFunction(id, ctx, true);
        return { ops, locs: locs ?? [] };
      },
      dispose,
      reload: () => loadWith(module, entryAbs, { ...options, readFile: (abs) => texts.get(abs) ?? readDisk(abs) }),
    };
    validate(project);
    return project;
  } catch (err) {
    dispose();
    throw err;
  }
}
