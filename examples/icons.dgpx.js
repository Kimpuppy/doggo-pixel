// Shapes, a blink patched frame by frame, text, and color variants, packed into one sheet.
format(1)
use("palette.hex")
ramps("kLly", "knBb", "kNRr")

sprite("coin", { w: 11, h: 11, pivot: "bottom" },
  circ(5, 5, 5, "L"),
  circ(5, 5, 4, "y"),
  ring(5, 5, 4, "l"),
  line(4, 3, 4, 7, "w"),
  px(6, 3, "w"))

sprite("gem", { w: 9, h: 11, outline: "k" },
  poly([4, 0, 8, 4, 4, 10, 0, 4], "B"),
  poly([4, 1, 7, 4, 4, 4], "b"),
  px(3, 3, "w"),
  shade([5, 5, 4, 6]))
sprite("gem_red", { base: "gem", swap: { n: "N", B: "R", b: "r" } })

// Open for 900 ms, then half shut, then shut; pingpong plays it back open.
anim("eye", { fps: 8, dir: "pingpong", outline: "k" }, `
  .www.
  wwnww
  .www.`,
  frame({ ms: 900 }),
  frame(grid(0, 0, "_____"), grid(0, 1, "wkkkw")),
  frame(rect(0, 0, 5, 3, "_"), grid(0, 1, "kkkkk")))

sprite("label", { w: 19, h: 5 }, text(0, 0, "DGPX!", "y"))

sheet("icons", ["coin", "gem*", "eye", "label"], { pad: 1 })
