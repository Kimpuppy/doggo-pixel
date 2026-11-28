// A worker thread of fields.test.ts: one example's check findings, each with its message and the values beside it.
import { checkArt } from "../src/check/check.ts";
import { Renderer } from "../src/render/build.ts";
import { loadArt } from "../src/sandbox/loader.ts";
import type { Finding } from "./fields.test.ts";
import { served } from "./pool.ts";

served<string, Finding[]>(async (file) => {
  const project = await loadArt(file);
  try {
    // without slow-build, which is timed
    const report = checkArt(new Renderer(project), undefined, Infinity);
    return [...report.warnings, ...report.look].map((f) => ({ rule: f.rule, kind: f.kind, message: f.message, values: f.values }));
  } finally {
    project.dispose();
  }
});
