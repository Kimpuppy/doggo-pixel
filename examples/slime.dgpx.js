// A slime: half a grid mirrored, the right side shaded after the mirror, an outline, and a red one made by swapping keys.
format(1)
use("palette.hex")
ramps("kdGg", "kNRr")

// The highlight goes in after the mirror, so there is one, on the lit side.
sprite("slime", { mx: true, after: [shade([5, 0, 3, 6]), px(1, 2, "w")], outline: "k", pivot: "bottom" }, `
  ...g
  .ggg
  gggg
  ggkg
  gggg
  GGGG`)

sprite("slime_red", { base: "slime", swap: { g: "r", G: "R", d: "N" } })
