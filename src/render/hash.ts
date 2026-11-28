// A built asset's fingerprint: size, timing, pivot and pixels. Equal hashes mean the same output on any platform.
import { createHash } from "node:crypto";
import type { Built } from "./build.ts";

/** Only the keys the asset draws with count, by name and colour, so added or reordered palette keys leave the hash alone. */
export function hashBuilt(b: Built, keys: string[], colors: number[]): string {
  const used = [...new Set(b.frames.flatMap((f) => [...new Set(f.data)]))].filter((v) => v !== 0);
  const named = used.map((v) => ({ v, key: keys[v - 1] ?? `#${v}`, color: colors[v - 1] ?? 0 })).sort((a, z) => (a.key < z.key ? -1 : a.key > z.key ? 1 : a.color - z.color));
  const place = new Map(named.map((n, i) => [n.v, i + 1]));
  const h = createHash("sha256");
  h.update(JSON.stringify({ w: b.w, h: b.h, durations: b.durations, pivot: b.pivot, loop: b.loop, dir: b.dir, keys: named.map((n) => [n.key, n.color]) }));
  for (const f of b.frames) {
    const out = new Uint16Array(f.data.length);
    for (let i = 0; i < f.data.length; i++) out[i] = f.data[i] ? place.get(f.data[i])! : 0;
    h.update(new Uint8Array(out.buffer));
  }
  return h.digest("hex").slice(0, 16);
}
