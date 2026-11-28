// A worker thread of hashExamples: the hashes of one example at a time.
import { hashExample } from "./examples.ts";
import { served } from "./pool.ts";

served<{ dir: string; file: string }, Record<string, string>>(({ dir, file }) => hashExample(dir, file));
