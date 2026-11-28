// An asset in numbers: a scene's placed assets, an effect's frames, or where a pose()'s layers go.
import { describeEffect, describeScene, type EffectReport, type PosePaths, posePaths, type SceneReport } from "../check/describe.ts";
import { tracePixel, type PixelStory } from "../render/trace.ts";
import { withArt } from "./art.ts";
import type { Workspace } from "./workspace.ts";

/** A location relative to the art file's folder, made relative to the work folder. */
export type Where = (loc: string) => string;

export type Described = { kind: "scene"; scene: SceneReport; where: Where } | { kind: "effect"; effect: EffectReport } | { kind: "pose"; paths: PosePaths };

/** A scene() by its place() items, an fx by frame, or the paths of a pose()'s layers. */
export async function describeAsset(ws: Workspace, input: { path: string; asset: string; frame?: number }): Promise<Described> {
  return withArt(ws, input.path, (art): Described => {
    const def = art.project.assets.get(input.asset);
    if (def && def.kind !== "scene") {
      const b = art.renderer.build(input.asset);
      return b.fx ? { kind: "effect", effect: describeEffect(art.renderer, b, input.frame) } : { kind: "pose", paths: posePaths(art.renderer, input.asset, input.frame) };
    }
    return { kind: "scene", scene: describeScene(art.renderer, input.asset, input.frame), where: (loc) => art.loc(loc) ?? loc };
  });
}

/** How one pixel of a frame came to be: every write to it with its source line, then what came after. */
export async function pixelStory(ws: Workspace, input: { path: string; asset: string; x: number; y: number; frame?: number }): Promise<{ story: PixelStory; keys: string[]; where: Where }> {
  return withArt(ws, input.path, (art) => ({
    story: tracePixel(art.project, input.asset, input.frame ?? 0, input.x, input.y),
    keys: art.renderer.keys,
    where: (loc) => art.loc(loc) ?? loc,
  }));
}
