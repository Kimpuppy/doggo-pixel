// Per-item work spread over worker threads, so a test of every example doesn't run them one after another.
// Each item goes to a worker script that answers with served() below.
import { availableParallelism, freemem } from "node:os";
import { parentPort, Worker } from "node:worker_threads";

/**
 * What a worker may take building an example, generously: its sandbox (256 MB at most) and its frames.
 * At 1.4 GB free a full run stopped on VirtualAlloc and heap errors, so low memory means fewer workers.
 */
const WORKER_BYTES = 768 * 2 ** 20;

/** How many workers for n items: a core each but one, 8 at most, as many as free memory holds at WORKER_BYTES each, 1 at least. */
export function workersFor(n: number, free = freemem(), cores = availableParallelism()): number {
  return Math.max(1, Math.min(cores - 1, 8, n, Math.floor(free / WORKER_BYTES)));
}

/**
 * What the script at `script` answers for each item, in order. `most`: at most that many workers, for a test that runs beside others
 * and need not be fast.
 */
export async function inWorkers<T, R>(script: URL, items: T[], most = Infinity): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = () =>
    new Promise<void>((resolve, reject) => {
      const w = new Worker(script);
      const give = () => {
        if (next < items.length) {
          const i = next++;
          w.postMessage({ i, item: items[i] });
        } else void w.terminate().then(() => resolve());
      };
      w.on("message", ({ i, result }: { i: number; result: R }) => {
        results[i] = result;
        give();
      });
      w.on("error", reject);
      give();
    });
  const size = Math.min(workersFor(items.length), most);
  await Promise.all(Array.from({ length: size }, worker));
  return results;
}

/** In a worker script: answers each item with what work makes of it. */
export function served<T, R>(work: (item: T) => Promise<R>): void {
  parentPort!.on("message", ({ i, item }: { i: number; item: T }) => {
    void work(item).then((result) => parentPort!.postMessage({ i, result }));
  });
}
