// Image generation through user-set providers (none ship): programs listed in the $DGPX_PROVIDERS file that read a JSON
// request on stdin, write PNGs into outDir and print which on stdout. API keys and models stay in their own environment.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { DgpxError } from "../core/errors.ts";

export const PROVIDERS_ENV = "DGPX_PROVIDERS";
export const PROTOCOL = 1;
/** Seconds a provider may run, unless its entry says otherwise. */
export const TIMEOUT = 300;
/** What a provider may print on stdout; past it the answer is refused. */
const STDOUT_MAX = 1 << 20;
const STDERR_TAIL = 600;

export interface ProviderEntry {
  /** The program and its arguments, run without a shell. */
  run: string[];
  /** Seconds before the run is stopped. */
  timeout?: number;
}

/** What a provider reads on stdin. */
export interface GenRequest {
  protocol: typeof PROTOCOL;
  prompt: string;
  /** The size in art pixels the image is meant for; the provider picks its own image size. */
  width: number;
  height: number;
  count: number;
  seed?: number;
  /** "#rrggbb" colors the drawing should keep to: the art file's palette. */
  palette?: string[];
  /** An absolute path to a PNG to follow (a character, a style); with base, the base's image. */
  reference?: string;
  /**
   * A drawing to edit (dgpx_generate's base): its image (also the reference; clear cells magenta), a same-size mask transparent
   * where it may change and opaque where kept, and the image px per cell.
   */
  base?: { image: string; mask: string; scale: number };
  /** An absolute path to an empty folder for the PNGs. */
  outDir: string;
}

/** One image a provider made, as it reports it on stdout: { "images": [GenImage, ...] }. */
export interface GenImage {
  /** A PNG in outDir, by name. */
  file: string;
  seed?: number;
  model?: string;
  cost?: string;
}

const HINT = `set ${PROVIDERS_ENV} to a JSON file of { "providers": { "<name>": { "run": ["program", "arg", ...] } } }; see examples/providers`;

/** The providers file named in the environment, checked; undefined when the variable is not set. */
export function loadProviders(env: NodeJS.ProcessEnv = process.env): Map<string, ProviderEntry> | undefined {
  const file = env[PROVIDERS_ENV];
  if (!file) return undefined;
  if (!existsSync(file)) throw new DgpxError("provider", `the providers file '${file}' (${PROVIDERS_ENV}) does not exist`, { hint: HINT });
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new DgpxError("provider", `can't read the providers file '${file}': ${(e as Error).message}`, { hint: HINT });
  }
  const list = (raw as { providers?: unknown } | null)?.providers;
  if (typeof list !== "object" || list === null || Array.isArray(list)) throw new DgpxError("provider", `the providers file '${file}' has no "providers" object`, { hint: HINT });
  const out = new Map<string, ProviderEntry>();
  for (const [name, entry] of Object.entries(list)) {
    const e = entry as Partial<ProviderEntry> | null;
    if (!Array.isArray(e?.run) || e.run.length === 0 || !e.run.every((a) => typeof a === "string" && a !== "")) {
      throw new DgpxError("provider", `provider '${name}' in '${file}' has no "run": ["program", ...]`, { hint: HINT });
    }
    if (e.timeout !== undefined && !(typeof e.timeout === "number" && e.timeout > 0)) {
      throw new DgpxError("provider", `provider '${name}' in '${file}' has timeout ${JSON.stringify(e.timeout)}; it is seconds, more than 0`);
    }
    out.set(name, { run: e.run, timeout: e.timeout });
  }
  if (out.size === 0) throw new DgpxError("provider", `the providers file '${file}' lists no providers`, { hint: HINT });
  return out;
}

/** The provider by name; with no name, the only one there is. */
export function pickProvider(providers: Map<string, ProviderEntry> | undefined, name: string | undefined): [string, ProviderEntry] {
  if (!providers) throw new DgpxError("provider", "no image providers are set up", { hint: HINT });
  if (name === undefined) {
    if (providers.size === 1) return [...providers][0];
    throw new DgpxError("provider", "more than one provider is set up; name one", { hint: `providers: ${[...providers.keys()].join(", ")}` });
  }
  const entry = providers.get(name);
  if (!entry) throw new DgpxError("provider", `'${name}' is not a provider in ${PROVIDERS_ENV}`, { hint: `providers: ${[...providers.keys()].join(", ")}` });
  return [name, entry];
}

/**
 * Stops a provider and the programs it started (kill() alone leaves a launcher's child holding the pipes open).
 * Windows: taskkill ends the tree; elsewhere the detached process group is ended.
 */
function stop(child: ChildProcess): void {
  if (child.pid === undefined) return void child.kill();
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }).on("error", () => child.kill());
    return;
  }
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch {
    child.kill();
  }
}

/** Runs a provider on a request; the images it reports, each checked to be a PNG in outDir. */
export async function runProvider(name: string, entry: ProviderEntry, req: GenRequest): Promise<GenImage[]> {
  const [program, ...args] = entry.run;
  const seconds = entry.timeout ?? TIMEOUT;
  const fail = (message: string, stderr = "") =>
    new DgpxError("provider", `provider '${name}' ${message}`, stderr.trim() ? { hint: `its stderr ends: ${stderr.trim().slice(-STDERR_TAIL)}` } : {});

  const { code, stdout, stderr, timedOut, error } = await new Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean; error?: Error }>((done) => {
    const child = spawn(program, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32" });
    let out = "";
    let err = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      stop(child);
      // a timer counts 2^31 - 1 ms at most; past that it fires at once
    }, Math.min(seconds * 1000, 2 ** 31 - 1));
    child.stdout.setEncoding("utf8").on("data", (d: string) => {
      out += d;
      if (out.length > STDOUT_MAX) stop(child);
    });
    child.stderr.setEncoding("utf8").on("data", (d: string) => {
      err = (err + d).slice(-4 * STDERR_TAIL);
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      done({ code: null, stdout: out, stderr: err, timedOut, error: e });
    });
    child.on("close", (c) => {
      clearTimeout(timer);
      done({ code: c, stdout: out, stderr: err, timedOut });
    });
    // a provider may exit without reading stdin; the closed pipe is not an error
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(req));
  });

  if (error) throw fail(`could not start: ${error.message}`, stderr);
  if (timedOut) throw fail(`ran past ${seconds} s and was stopped`, stderr);
  if (stdout.length > STDOUT_MAX) throw fail(`printed more than ${STDOUT_MAX} characters`, stderr);
  if (code !== 0) throw fail(`exited with code ${code}`, stderr);

  let answer: unknown;
  try {
    answer = JSON.parse(stdout);
  } catch {
    throw fail(`printed no JSON answer on stdout`, stderr);
  }
  const images = (answer as { images?: unknown } | null)?.images;
  if (!Array.isArray(images) || images.length === 0) throw fail(`answered without images`, stderr);
  // only as many as were asked for
  return images.slice(0, req.count).map((raw, i) => {
    const img = raw as Partial<GenImage> | null;
    if (typeof img?.file !== "string") throw fail(`image ${i} has no "file"`);
    const abs = path.resolve(req.outDir, img.file);
    if (path.dirname(abs) !== path.resolve(req.outDir)) throw fail(`image ${i} '${img.file}' is not a file in outDir`);
    if (!/\.png$/i.test(abs) || !existsSync(abs)) throw fail(`image ${i} '${img.file}' is not a PNG it wrote in outDir`);
    return {
      file: path.basename(abs),
      ...(typeof img.seed === "number" ? { seed: img.seed } : {}),
      ...(typeof img.model === "string" ? { model: img.model } : {}),
      ...(typeof img.cost === "string" ? { cost: img.cost } : {}),
    };
  });
}
