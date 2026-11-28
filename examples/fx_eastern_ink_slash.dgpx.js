// An ink slash: he cuts down across the other man and the swung tip lays one ink stroke along the cut, dry where it comes in,
// pressed into a dot at the blow; ink flies off, the other man goes black for a moment, and the stroke pales and dries away.
format(1)
include("eastern_kit.dgpx.js")

const X = { attacker: 60, target: 104 }
const ATTACKER = { x: X.attacker, y: 84 }
const TARGET = { x: X.target, y: 84 }

// The cut: the swung tip's path, down across the other man from his raised hand over his head to low past his back, bowed a
// little upward
const ARC = { from: [52, 40], bow: [86, 44], to: [136, 84], ms: 140 }
const SWING = pathOf(Array.from({ length: 81 }, (_, i) => quadAt([ARC.from, ARC.bow, ARC.to], i / 80)))
const onArc = (p) => {
  const q = SWING[Math.round(seg01(p) * (SWING.length - 1))]
  return [q.x, q.y]
}
const passedAt = (p) => ARC.ms * (1 - Math.cbrt(1 - p))
// it strikes where it crosses the middle of his chest
const HIT_P = SWING.find((q) => q.x >= X.target - 1).s
const POINT = onArc(HIT_P).map(Math.round)
const CUT_DEG = (Math.atan2(SWING.find((q) => q.s >= HIT_P).ty, SWING.find((q) => q.s >= HIT_P).tx) * 180) / Math.PI
// The stroke: from behind his raised hand over his head to the blow, laid with the swing; its path runs from the blow back up, so
// it is laid from its end (`from` going down to 0); it ends on POINT itself (HIT_P).
const HIT_U = Array.from({ length: 801 }, (_, i) => i / 800).find((u) => quadAt([ARC.from, ARC.bow, ARC.to], u)[0] >= X.target - 1)
const STROKE = pathOf(Array.from({ length: 61 }, (_, i) => quadAt([ARC.from, ARC.bow, ARC.to], HIT_U - ((HIT_U + 0.25) * i) / 60)))
// How much of it is still to be laid t ms after the swing starts
const toLay = (t) => 0.6 * (1 - seg01(t / HIT_AFTER)) ** 2
// Where the brush is pressed on the blow: a blot of ink with a ragged edge, the stroke's end; it dries last, breaking up and
// going paler
const PRESS_EDGE = edgeOf(15, 0.35)
const WIDE = brushWidth(10.5, 6, 0.68)

// The timing: he draws his hand up and back and the tip reaches the other man at HIT; his arm comes LAG after his hips
const LEAD = 240
const WIND = 180
const SWING_AT = Math.round((LEAD + WIND + LAG) / 30) * 30
const HIT_AFTER = Math.ceil(passedAt(HIT_P) / 30) * 30 // the first frame it has gone through him
const HIT = SWING_AT + HIT_AFTER

// He raises his near hand above and behind his head, sinking back; it goes with the tip as he steps in and follows through low
// before him
const RAISED = { shift: -1.5, lean: -2.5, down: 1.5, nearHand: [-4.5, -10.8], farHand: [6, 6] }
const SWING_KEYS = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((p) => {
  const go = seg01(p * 1.5)
  const [shift, lean, down] = [-1.5 + 6 * go, -2.5 + 7.5 * p, 1.5 + p]
  return [LEAD + WIND + passedAt(p), { shift, lean, down, nearHand: reachToward(shoulderOf(ATTACKER, { shift, lean, down }), onArc(p), 11.6, false), farHand: [6 - 4 * p, 6 + 3 * p], nearFoot: 15 + 7 * go, nearLift: 3 * Math.sin(Math.PI * go) }]
})
const AFTER = LEAD + WIND + ARC.ms
const THROUGH = { shift: 4.5, lean: 5, down: 2.5, nearFoot: 22, farHand: [2, 9] }
const ATTACK_DONE = moves("_slash", [...idleLead(), [LEAD, idleHow(LEAD)], [LEAD + WIND, RAISED], ...SWING_KEYS,
  [AFTER + 70, { ...THROUGH, nearHand: [7, 9] }], [AFTER + 200, { ...THROUGH, shift: 3.5, lean: 2.5, down: 1.5, nearHand: [6, 10] }],
  [AFTER + 320, { shift: 1.5, lean: 0.8, down: 0.5, nearFoot: 18, nearLift: 2.5 }], [AFTER + 400, { nearFoot: 15 }], [AFTER + 480, {}]], { step: 30 })

// The other man: struck in the chest, his chest goes back first, his knees give and his back foot steps back, then he comes back
// to stand
const TARGET_DONE = moves("_cut", [...idleLead(), [LEAD, idleHow(LEAD)], [HIT, idleHow(HIT)],
  [HIT + 40, { lean: -5, shift: -1.5, down: 1, nearHand: [7, 3], farHand: [5, 4] }],
  [HIT + 130, { lean: -6, shift: -2.5, down: 3, nearHand: [8, 1], farHand: [6, 2], farFoot: 6.5, farLift: 1.5 }],
  [HIT + 300, { lean: -3, shift: -2.5, down: 3.5, nearHand: [7, 6], farHand: [4, 8], farFoot: 6 }],
  [HIT + 480, { lean: -1, shift: -1, down: 1.5, nearHand: [6, 9], farFoot: 7 }], [HIT + 640, {}]], { step: 30, chestFirst: true, face: -1 })

// The stroke from the swing on, on its own clock: it dries from its end, a step paler at a time, pressed start last, with two
// wider, paler wash strokes under it (a shift below 0 is toward the floor)
const STROKE_MS = 660
fx("slash_ink", { ...BOX, ms: times((HIT_AFTER + STROKE_MS) / 30, 30) }, (c) => {
  const pen = inkPen()
  const since = c.t - HIT_AFTER
  // its end starts to dry soon after the blow, its start not until half way
  const age = seg(since, 0, STROKE_MS - 30)
  const lay = (late) => ({ from: toLay(c.t - late), point: "from" })
  if (c.t >= 40) brushOn(pen, STROKE, { wide: (s) => WIDE(s) * 2.1 + 2, ...lay(40), dry: 0.15, age, along: 0.7, bleed: 1.5, seed: 8, tone: 4, shift: -3.2 })
  if (c.t >= 10) brushOn(pen, STROKE, { wide: (s) => WIDE(s) * 1.4 + 1, ...lay(10), dry: 0.35, age, along: 0.7, seed: 7, tone: 3, shift: -1.6 })
  brushOn(pen, STROKE, { wide: WIDE, ...lay(0), dry: 0.3, age, along: 0.7, bleed: 2 * seg(since, 40, 260) * (1 - seg(age, 0, 0.35)), seed: 5 })
  // the pressed blot, as old as the stroke's start, once the tip is there
  const pressed = seg01(age * 1.7 - 0.7)
  if (since >= 0 && pressed < 0.9) {
    const steps = Math.floor(pressed * 5)
    for (let b = -9; b <= 9; b++) {
      for (let a = -9; a <= 9; a++) {
        const d = blotDepth(a, b, 6, PRESS_EDGE)
        if (d >= 1 || (pressed > 0 && smooth((POINT[0] + a) * 0.45, (POINT[1] + b) * 0.45, 21) < pressed * 1.3 - 0.15)) continue
        pen.px(POINT[0] + a, POINT[1] + b, paler(d < 0.75 ? "K" : "D", steps))
      }
    }
  }
  pen.done(c)
})

// The blow: ink flung from his chest, mostly along the stroke's way, and a ring of the palest wash spreading and breaking up
const WASH_EDGE = edgeOf(12, 0.3)
// two of them long, on the way the cut went, past him toward the floor
const ARMS = [[-50, 10],[-24, 15], [-4, 19], [16, 12], [36, 17], [62, 9], [86, 7], [-82, 7], [150, 5]].map(([deg, long]) => [deg + CUT_DEG * 0.6, long]).concat([[CUT_DEG + 4, 24], [CUT_DEG + 16, 18]])
fx("splat_ink", { ...BOX, ms: times(13, 30) }, (c) => {
  const pen = inkPen()
  const grow = out(seg(c.t, 0, 60))
  const steps = Math.floor(seg(c.t, 90, 330) * 6)
  splashOn(pen, POINT[0], POINT[1], 1 + 2 * grow, ARMS.map(([deg, long]) => [deg, long * grow]), paler("K", steps), 11)
  // at the blow the paper round it darkens for a moment by the palest wash, wide, as a flash lights a room
  if (c.t < 90) {
    for (let b = -30; b <= 30; b++) for (let a = -40; a <= 40; a++) if (blotDepth(a, b * 1.25, 36, WASH_EDGE) < 1) pen.px(POINT[0] + a, POINT[1] + b, "Q")
  }
  // a pool of wash behind it, spreading and drying away: darker in the middle, the palest at its edge
  const wash = seg(c.t, 0, 150)
  if (steps < 4) {
    const r = 4 + 16 * out(wash)
    for (let b = -26; b <= 26; b++) {
      for (let a = -26; a <= 26; a++) {
        const d = blotDepth(a, b, r, WASH_EDGE)
        if (d < 1.15) pen.px(POINT[0] + a, POINT[1] + b, paler(d < 0.45 ? "G" : d < 0.8 ? "H" : d < 1 ? "J" : "Q", steps))
      }
    }
  }
  // a ring of wash runs out on the floor under him, two rows thick on its near half
  const f = seg(c.t, 30, 390)
  if (f > 0 && f < 1) {
    pen.onFloor(85)
    const rx = 6 + 28 * out(f)
    for (let deg = 0; deg < 360; deg += 1.5) {
      if (hash(Math.floor((deg + 7) / 30), 13) < 0.15 + 0.6 * f) continue
      const [dx, dy] = dirOf(deg)
      const key = f < 0.35 ? "H" : f < 0.7 ? "J" : "Q"
      pen.px(X.target + dx * rx, 85 + dy * rx * 0.24, key)
      if (dy > 0.2) pen.px(X.target + dx * rx, 86 + dy * rx * 0.24, key)
    }
  }
  const u = seg(c.t, 20, 340)
  if (u > 0 && u < 1) {
    const r = 6 + 22 * out(u)
    for (let deg = 0; deg < 360; deg += 2) {
      if (hash(Math.floor((deg + 20) / 40), 7) < 0.25 + 0.5 * u) continue
      const [dx, dy] = dirOf(deg)
      pen.px(POINT[0] + dx * r, POINT[1] + dy * r * 0.9, u < 0.4 ? "J" : "Q")
    }
  }
  pen.done(c)
})

// Drops off the blow: blobs of ink that fly on, fall and spot the floor, then pale and dry away; the spray is drawn plain and
// carries the blow's freeze and shake
const DROP = { at: 0, from: POINT, spread: [2, 2], drag: 1.2, gravity: 300, floor: [84, 90], draw: "density", keys: "JGK", marks: [0.2, 0.45, 0.75], rough: 0.12, fade: 0.55 }
fx("drops_ink", { ...BOX, ms: times(28, 30) },
  burst({ ...DROP, seed: 31, n: 3, angle: [CUT_DEG - 40, CUT_DEG + 10], speed: [70, 120], life: [600, 860], size: [5, 3.4], flat: 0.8 }),
  burst({ ...DROP, seed: 33, n: 12, angle: [CUT_DEG - 75, CUT_DEG + 30], speed: [50, 170], life: [480, 780], size: [2, 1.3] }))
// Where the cut went through him: a line of the paper itself across his black for a moment, so he reads as cut through
fx("cut_line", { ...BOX, ms: times(3, 30) }, (c) => {
  if (c.t >= 60) return
  for (const q of SWING) if (Math.abs(q.x - X.target) < 8 && q.y > 44) c.px(Math.round(q.x), Math.round(q.y), "p")
})
fx("spray_ink", { ...BOX, ms: times(10, 30), hits: [{ frame: 0, freeze: 60, shake: { amp: 2, ms: 160 } }] },
  burst({ seed: 32, n: 14, at: 0, from: POINT, spread: [2, 2], angle: [-75, 55], speed: [90, 210], drag: 3, gravity: 160, life: [120, 280], draw: "dot", keys: "KDG", fade: 0.5 }))
// the dust his feet kick up as they slide back, in the palest wash
fx("kick_ink", { ...BOX, ms: times(16, 30) },
  burst({ seed: 41, n: 7, at: 60, from: [X.target + 6, 83], spread: [3, 1], angle: [-34, -4], speed: [30, 90], drag: 3, gravity: -8, life: [160, 300], draw: "puff", size: [1, 2], keys: "JQQ" }))

const TOTAL = Math.max(ATTACK_DONE, TARGET_DONE, HIT + 28 * 30) + 200
anim("ink_slash", { ...STAGE, tracks: ["paper",
  { asset: "_cut", ...TARGET, until: TARGET_DONE }, { asset: "_idle_left", ...TARGET, at: TARGET_DONE, until: TOTAL },
  { asset: "_cut", ...TARGET, show: [HIT, HIT + 90], as: [["K", 60], ["DHJ", 30]] },
  { asset: "_slash", ...ATTACKER, until: ATTACK_DONE }, { asset: "_idle", ...ATTACKER, at: ATTACK_DONE, until: TOTAL },
  { asset: "kick_ink", ...SPOT, at: HIT, veil: WASH },
  { asset: "slash_ink", ...SPOT, at: SWING_AT, veil: WASH },
  { asset: "splat_ink", ...SPOT, at: HIT, veil: WASH },
  { asset: "drops_ink", ...SPOT, at: HIT, veil: WASH },
  { asset: "spray_ink", ...SPOT, at: HIT }, { asset: "cut_line", ...SPOT, at: HIT },
] })
