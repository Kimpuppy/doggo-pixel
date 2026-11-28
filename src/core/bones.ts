// A split's bones at rest, from its joints alone, for bend checks and pose solving.
import type { SplitDef } from "./model.ts";

/** A bone's angle, degrees clockwise from hanging straight down (y down): a right-facing figure's limb swung back is plus. */
export const hang = ([x, y]: [number, number]) => (Math.atan2(-x, y) * 180) / Math.PI;
/** An angle in (-180, 180]. */
export const norm = (deg: number) => {
  const d = ((((deg + 180) % 360) + 360) % 360) - 180;
  return d === -180 ? 180 : d;
};

/**
 * A layer's bend at its joint at rest, degrees clockwise from its parent's bone. Its own bone runs to its single child's joint,
 * else its tip, else straight down. Undefined when it or its parent has no joint.
 */
export function restBend(def: Pick<SplitDef, "layers">, layer: string): number | undefined {
  const l = def.layers.find((x) => x.name === layer);
  const up = l && def.layers.find((x) => x.name === l.attach);
  if (!l || !up || l.joint === undefined || up.joint === undefined) return undefined;
  const [J, P] = [l.joint as [number, number], up.joint as [number, number]];
  const kid = def.layers.find((x) => x.attach === l.name && x.joint !== undefined);
  const E = (kid?.joint ?? l.tip ?? [J[0], J[1] + 1]) as [number, number];
  return norm(hang([E[0] - J[0], E[1] - J[1]]) - hang([J[0] - P[0], J[1] - P[1]]));
}

/** A layer's bend as a range: [least, most] as given, or for "oneway" all the way round on the side it bends at rest. */
export function bendRange(def: Pick<SplitDef, "layers">, layer: string): [number, number] | undefined {
  const b = def.layers.find((x) => x.name === layer)?.bend;
  if (b !== "oneway") return b as [number, number] | undefined;
  return (restBend(def, layer) ?? 0) > 0 ? [0, 180] : [-180, 0];
}
