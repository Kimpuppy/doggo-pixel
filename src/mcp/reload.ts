// Watches the engine's source (DGPX_RELOAD=1): on a change the server ends once idle, for the client to start it again with the new code.
import { type FSWatcher, watch } from "node:fs";

/** Quiet time before the server ends, so a multi-file save lands in one go. */
export const QUIET_MS = 500;
/** How often a busy server rechecks whether its calls are done. */
const BUSY_RETRY_MS = 100;
/** Source files whose change means new code. */
const SOURCE = /\.(ts|mts|js|json)$/;

/** Calls `end` after a source change in `dir`, `quietMs` of quiet and `busy()` at 0. Returns a function that stops watching. */
export function endOnChange(dir: string, busy: () => number, end: () => void, quietMs = QUIET_MS): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watcher: FSWatcher | undefined;
  const stop = () => {
    if (timer) clearTimeout(timer);
    watcher?.close();
  };
  const tryEnd = () => {
    if (busy() > 0) {
      timer = setTimeout(tryEnd, BUSY_RETRY_MS);
      return;
    }
    stop();
    end();
  };
  watcher = watch(dir, { recursive: true }, (_event, name) => {
    if (!name || !SOURCE.test(String(name))) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(tryEnd, quietMs);
  });
  return stop;
}
