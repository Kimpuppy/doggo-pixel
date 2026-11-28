// A worker thread of the token budget test: what every tool's output on one example comes to, in tokens.
import { SLOW_BUILD_AGAIN, SLOW_BUILD_MS, SLOW_TRACKS_MS, slowAssetWords, slowPaced, slowTracksWords } from "../src/check/check.ts";
import { checkTool, listTool, lookTool, tokens } from "../src/mcp/tools.ts";
import { Workspace } from "../src/mcp/workspace.ts";
import { served } from "./pool.ts";

export interface Budget {
  looks: [asset: string, tokens: number][];
  check: number;
  /** The check minus notRun's reasons (cut first past the budget), plus what slow-build could add for one slow cause, worded longest.
   * What fits leaves LOOK entries and warnings whole. */
  lean: number;
  slow: number;
  more: unknown;
  list: number;
}

// Each call uses the art the workspace keeps for its file, so asking about every asset builds the file once; the text is the same.
// Calls from a fresh load are left to the time budgets and to tools.test.ts and e2e.test.ts.
served<{ root: string; file: string }, Budget>(async ({ root, file }) => {
  const one = new Workspace(root);
  const art = await one.load(file);
  try {
    const looks: Budget["looks"] = [];
    for (const asset of art.project.assets.keys()) {
      const { text } = await lookTool(one, { path: file, assets: asset, frames: "all" });
      looks.push([asset, tokens(text)]);
    }
    // without slow-build: build times grow while other workers run, and one more entry cut fx_veil's report on a busy run
    const report = await checkTool(one, { path: file }, Infinity);
    // what slow-build could add for one slow cause: the longest entry of an asset or a scene, as a build of 99999 ms at pace 99.99,
    // a scene's parts the three longest names; a file whose check leaves no room for it was cut once a build ran slow
    const names = [...art.project.assets.keys()];
    const long = 99_999;
    const paced = slowPaced(long * 100, 99.99);
    const parts = names.map((n) => `'${n}' ${long} ms`).sort((a, b) => b.length - a.length).slice(0, 3).join(", ");
    const entry = (asset: string, message: string) => tokens(JSON.stringify({ rule: "slow-build", asset, at: [], message })) + 1;
    const scenes = names.filter((n) => art.project.assets.get(n)!.opts.tracks !== undefined);
    const slow = Math.max(
      ...names.map((n) => entry(n, slowAssetWords(long, paced, SLOW_BUILD_AGAIN + 1, art.renderer.build(n).frames.length, SLOW_BUILD_MS))),
      ...scenes.map((n) => entry(n, slowTracksWords(long, paced, SLOW_BUILD_AGAIN + 1, SLOW_TRACKS_MS, parts))),
    );
    // with the more that says so, as checkTool gives it
    const lean = tokens(JSON.stringify({ ...report, notRun: report.notRun.map(({ rule }) => ({ rule })), more: { warnings: 0, look: 0, reasons: true } }));
    return { looks, check: tokens(JSON.stringify(report)), lean, slow, more: report.more, list: tokens(await listTool(one, { path: file })) };
  } finally {
    art.release();
    one.free();
  }
});
