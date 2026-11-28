// A knight walking in four frames, assembled from parts: the parts are drawn once and stamped at
// offsets per frame; the whole figure is outlined once per frame.
format(1)
use("palette.hex")
ramps("knBb")

// Parts stamp by their top-left corner: pivot [0, 0].
sprite("_head", { pivot: [0, 0] }, `
  ..mmmmmM..
  .mmwmmmMM.
  mmmmmmmMMM
  mmmmmmmMMM
  MMMMyyMMMK
  MsssssssSM
  MsskssksSM
  MssssssSSM
  .MssssSSM.`)

// The torso's left half, mirrored; then its right side shaded (light from the left).
sprite("_torso", { mx: true, pivot: [0, 0], after: [shade([6, 1, 2, 4]), shade([6, 6, 2, 2])] }, `
  ...S
  bbbb
  bbbb
  bbbb
  bbbb
  LLLy
  bBBB
  BBBB
  nnn.`)

sprite("_arm_l", { pivot: [0, 0] }, "b\nb\nb\ns")
sprite("_arm_r", { pivot: [0, 0] }, "B\nB\nB\nS")
// A leg is a row taller than it shows: the torso covers the top, so a raised leg leaves no gap.
sprite("_leg_l", { pivot: [0, 0] }, ".hHH\n.hHH\n.hHH\n.lLL\nllLL")
sprite("_leg_r", { pivot: [0, 0] }, "hHH.\nhHH.\nhHH.\nlLL.\nllLL")

// contact, passing, contact (other side), passing. One foot stays on the ground (offset 1, the
// bottom row) in every frame; the body sinks a pixel as the other leg passes under it.
const BODY = [0, 1, 0, 1]
const LEG_L = [1, 1, -1, 0]
const LEG_R = [-1, 0, 1, 1]
const ARM_L = [-1, 0, 1, 0]
const ARM_R = [1, 0, -1, 0]

anim("knight_walk", { w: 30, h: 29, frames: 4, fps: 6, outline: "k", pivot: "bottom" }, (c) => {
  const f = c.frame
  const y = BODY[f]
  c.stamp("_leg_l", 10, 23 + LEG_L[f])
  c.stamp("_leg_r", 16, 23 + LEG_R[f])
  c.stamp("_torso", 11, 15 + y)
  c.stamp("_arm_l", 9, 17 + y + ARM_L[f])
  c.stamp("_arm_r", 20, 17 + y + ARM_R[f])
  c.stamp("_head", 10, 6 + y)
})

anim("knight_walk_red", { base: "knight_walk", swap: { b: "r", B: "R", n: "N" } })
