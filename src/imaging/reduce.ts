// Fewer keys by merging close ones: pixel-weighted k-medoids in OKLab, so results stay palette keys.
// Deterministic: farthest-first seeds from the most used key, ties to the lower index.
import { labDistance, oklab } from "../core/oklab.ts";
import type { Color } from "../core/model.ts";

const ROUNDS = 15;

/** From pixel counts per index, a map from each index to the one it merges into, at most `k` distinct; colors[i - 1] is i's. */
export function reduceKeys(counts: Map<number, number>, colors: Color[], k: number): Map<number, number> {
  const used = [...counts.keys()].filter((v) => v !== 0).sort((a, b) => a - b);
  const map = new Map(used.map((v) => [v, v]));
  if (used.length <= k) return map;

  const lab = new Map(used.map((v) => [v, oklab(colors[v - 1])]));
  const dist = (a: number, b: number) => labDistance(lab.get(a)!, lab.get(b)!);
  const weight = (v: number) => counts.get(v)!;

  // farthest-first seeds, the first the most used
  const centers = [used.reduce((best, v) => (weight(v) > weight(best) ? v : best), used[0])];
  while (centers.length < k) {
    let pick = -1;
    let far = -1;
    for (const v of used) {
      if (centers.includes(v)) continue;
      const d = Math.min(...centers.map((c) => dist(v, c)));
      if (d > far) [pick, far] = [v, d];
    }
    centers.push(pick);
  }

  const assign = () => new Map(used.map((v) => [v, centers.reduce((best, c) => (dist(v, c) < dist(v, best) ? c : best), centers[0])]));
  let owner = assign();
  for (let round = 0; round < ROUNDS; round++) {
    let moved = false;
    centers.forEach((c, i) => {
      const members = used.filter((v) => owner.get(v) === c);
      // the member closest to the cluster's pixels in total
      const cost = (m: number) => members.reduce((s, v) => s + weight(v) * dist(v, m), 0);
      const best = members.reduce((b, m) => (cost(m) < cost(b) ? m : b), c);
      if (best !== c) {
        centers[i] = best;
        moved = true;
      }
    });
    if (!moved) break;
    owner = assign();
  }
  for (const v of used) map.set(v, owner.get(v)!);
  return map;
}
