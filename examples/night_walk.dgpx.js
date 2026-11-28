// A scene: the backdrop, the knight walking and two slimes, each placed by its pivot.
// The knight plays by the scene's clock; the red slime is flipped to face him.
format(1)
include("backdrop.dgpx.js")
include("knight_walk.dgpx.js")
include("slime.dgpx.js")

scene("night_walk", { w: 320, h: 180 },
  place("backdrop", 160, 90),
  place("knight_walk", 150, 172),
  place("slime", 196, 172),
  place("slime_red", 104, 174, { flip: "x" }))
