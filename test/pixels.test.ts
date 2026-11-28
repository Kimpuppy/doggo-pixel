// Every output image, pixel by pixel, against test/pixels/. After an intended change, review what moved,
// then keep the new images with node scripts/update-golden.ts pixels.
import { test } from "node:test";
import assert from "node:assert/strict";
import { allPixels } from "./pixels.ts";

test("every asset of the examples is pixel for pixel the image kept for it", async () => {
  const { differs } = await allPixels();
  assert.deepEqual(differs.slice(0, 40), [], `${differs.length} assets differ from their kept images`);
});
