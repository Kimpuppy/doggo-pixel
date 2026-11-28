// The work folder of a command-line run, so scripts call the same tasks as the tools.
import path from "node:path";
import { fwd } from "../core/paths.ts";
import { Workspace } from "./workspace.ts";

/** The work folder for an art file and its path in it: the current folder if the file is inside it, else the file's folder. */
export function workFolderOf(artFile: string, cwd = process.cwd()): { ws: Workspace; path: string } {
  const abs = path.resolve(cwd, artFile);
  const r = path.relative(cwd, abs);
  const inside = r !== "" && !r.startsWith("..") && !path.isAbsolute(r);
  const ws = new Workspace(inside ? cwd : path.dirname(abs));
  return { ws, path: fwd(path.relative(ws.root, abs)) };
}
