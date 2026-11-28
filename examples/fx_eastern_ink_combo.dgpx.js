// Three ink strikes, each its own key press: a thrust into his chest, a rising cut across his belly, and a heavy cut down from over
// his head. Each lays an ink stroke that dries from its far end; the other man goes black at each blow, is lifted by the rising cut and
// steps back from the last.
format(1)
include("eastern_kit.dgpx.js")

const X = { attacker: 60, target: 104 }
const ATTACKER = { x: X.attacker, y: 84 }
const TARGET = { x: X.target, y: 84 }
const LEAD = 240

// One strike. Its tip follows a curve (from, bow, to; straight for a thrust) over `ms` from `at` (his arm starts LAG later) and strikes where
// it crosses the other man's middle (or hitX); `tail`, `press`, `body`, `dot`, `life` shape the stroke, `size` the splash, `hit` the freeze
// and shake, `drops` [big, small] counts, `fly` the direction of what flies off, `follow` lays the stroke as far as his arm's tip has gone
function cutOf(name, { from, bow, to, ms, at, tail = 0, start = 1, press, body, dot, life, size, hit, drops, fly, follow = false, kick = false, hitX = X.target - 1, seed }) {
  const swing = pathOf(Array.from({ length: 81 }, (_, i) => quadAt([from, bow, to], i / 80)))
  const onArc = (p) => {
    const q = swing[Math.round(seg01(p) * (swing.length - 1))]
    return [q.x, q.y]
  }
  const passedAt = (p) => ms * (1 - Math.cbrt(1 - p))
  const hitP = swing.find((q) => q.x >= hitX).s
  const point = onArc(hitP).map(Math.round)
  const way = swing.find((q) => q.s >= hitP)
  const deg = (Math.atan2(way.ty, way.tx) * 180) / Math.PI
  fly ??= deg
  const swingAt = Math.round((at + LAG) / 30) * 30
  const hitAfter = Math.ceil(passedAt(hitP) / 30) * 30
  const hitAt = swingAt + hitAfter
  const hitU = Array.from({ length: 801 }, (_, i) => i / 800).find((u) => quadAt([from, bow, to], u)[0] >= hitX)
  const path = pathOf(Array.from({ length: 61 }, (_, i) => quadAt([from, bow, to], hitU - ((hitU + tail) * i) / 60)))
  const toLay = (t) => {
    if (!follow) return start * (1 - seg01(t / hitAfter)) ** 2
    const p = 1 - (1 - seg01((t + swingAt - at - LAG) / ms)) ** 3
    if (p >= hitP) return 0
    const [x, y] = onArc(p)
    return path.reduce((best, q) => (Math.hypot(q.x - x, q.y - y) < Math.hypot(best.x - x, best.y - y) ? q : best)).s
  }
  const wide = brushWidth(press, body, 0.68)
  const edge = edgeOf(seed + 15, 0.35)
  // The stroke t ms after his arm starts: two paler washes under it; it dries from the blow on, end first and pressed start last
  const strokeOn = (pen, t) => {
    const since = t - hitAfter
    const age = seg(since, 0, life - 30)
    const lay = (late) => ({ from: toLay(t - late), point: "from" })
    if (t >= 40) brushOn(pen, path, { wide: (s) => wide(s) * 2.1 + 2, ...lay(40), dry: 0.15, age, along: 0.7, bleed: 1.5, seed: seed + 8, tone: 4, shift: -press * 0.3 })
    if (t >= 10) brushOn(pen, path, { wide: (s) => wide(s) * 1.4 + 1, ...lay(10), dry: 0.35, age, along: 0.7, seed: seed + 7, tone: 3, shift: -press * 0.15 })
    if (toLay(t) < 0.99) brushOn(pen, path, { wide, ...lay(0), dry: 0.3, age, along: 0.7, bleed: 2 * seg(since, 40, 260) * (1 - seg(age, 0, 0.35)), seed: seed + 5 })
    const pressed = seg01(age * 1.7 - 0.7)
    if (since >= 0 && pressed < 0.9) {
      const steps = Math.floor(pressed * 5)
      const far = Math.ceil(dot * 1.5)
      for (let b = -far; b <= far; b++) {
        for (let a = -far; a <= far; a++) {
          const d = blotDepth(a, b, dot, edge)
          if (d >= 1 || (pressed > 0 && smooth((point[0] + a) * 0.45, (point[1] + b) * 0.45, seed + 21) < pressed * 1.3 - 0.15)) continue
          pen.px(point[0] + a, point[1] + b, paler(d < 0.75 ? "K" : "D", steps))
        }
      }
    }
  }
  // The blow t ms after it lands: ink flung out along the cut, a pool and ring of pale wash, the paper round it darkened briefly
  const arms = [[-50, 10], [-24, 15], [-4, 19], [16, 12], [36, 17], [62, 9], [86, 7], [150, 5]].map(([d, long]) => [d + fly * 0.6, long * size]).concat([[fly + 4, 24 * size], [fly + 16, 18 * size]])
  const washEdge = edgeOf(seed + 12, 0.3)
  const splatOn = (pen, t) => {
    if (t < 0 || t >= 390) return
    const grow = out(seg(t, 0, 60))
    const steps = Math.floor(seg(t, 90, 330) * 6)
    splashOn(pen, point[0], point[1], 1 + 2 * grow * size, arms.map(([d, long]) => [d, long * grow]), paler("K", steps), seed + 11)
    const reach = Math.round(36 * size)
    if (t < 90) for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) if (blotDepth(a, b * 1.25, 36 * size, washEdge) < 1) pen.px(point[0] + a, point[1] + b, "Q")
    if (steps < 4) {
      const r = (4 + 16 * out(seg(t, 0, 150))) * size
      const far = Math.ceil(r * 1.4)
      for (let b = -far; b <= far; b++) {
        for (let a = -far; a <= far; a++) {
          const d = blotDepth(a, b, r, washEdge)
          if (d < 1.15) pen.px(point[0] + a, point[1] + b, paler(d < 0.6 ? "H" : d < 1 ? "J" : "Q", steps))
        }
      }
    }
    const u = seg(t, 20, 340)
    if (u > 0 && u < 1) {
      const r = (6 + 22 * out(u)) * size
      for (let d = 0; d < 360; d += 2) {
        if (hash(Math.floor((d + 20) / 40), seed + 7) < 0.25 + 0.5 * u) continue
        const [dx, dy] = dirOf(d)
        pen.px(point[0] + dx * r, point[1] + dy * r * 0.9, u < 0.4 ? "J" : "Q")
      }
    }
  }
  // All its ink on one track (three veils at once need more keys than a file has): drops, `kick` dust, the stroke and the blow on one pen
  const DROP = { at: hitAfter, from: point, spread: [2, 2], drag: 1.2, gravity: 300, floor: [84, 90], draw: "density", keys: "JGK", marks: [0.2, 0.45, 0.75], rough: 0.12, fade: 0.55 }
  const under = [burst({ ...DROP, seed: seed + 33, n: drops[1], angle: [fly - 75, fly + 30], speed: [50, 170], life: [480, 780], size: [2, 1.3] })]
  if (drops[0]) under.push(burst({ ...DROP, seed: seed + 31, n: drops[0], angle: [fly - 40, fly + 10], speed: [70, 120], life: [600, 860], size: [5, 3.4], flat: 0.8 }))
  if (kick) under.push(burst({ seed: seed + 41, n: 7, at: hitAfter + 60, from: [X.target + 6, 83], spread: [3, 1], angle: [-34, -4], speed: [30, 90], drag: 3, gravity: -8, life: [160, 300], draw: "puff", size: [1, 2], keys: "JQQ" }))
  fx(`${name}_ink`, { ...BOX, ms: times(hitAfter / 30 + 28, 30) }, ...under, (c) => {
    const pen = inkPen()
    strokeOn(pen, c.t)
    splatOn(pen, c.t - hitAfter)
    pen.done(c)
  })
  // finer fast spray carrying the blow's freeze and shake, and a line of paper across his black where the cut went through
  fx(`${name}_spray`, { ...BOX, ms: times(10, 30), hits: [{ frame: 0, ...hit }] },
    burst({ seed: seed + 32, n: Math.round(14 * size), at: 0, from: point, spread: [2, 2], angle: [fly - 107, fly + 23], speed: [90, 210], drag: 3, gravity: 160, life: [120, 280], draw: "dot", keys: "KDG", fade: 0.5 }))
  fx(`${name}_line`, { ...BOX, ms: times(3, 30) }, (c) => {
    if (c.t >= 60) return
    for (const q of swing) if (Math.abs(q.x - X.target) < 8 && q.y > 44 && q.y < 83) c.px(Math.round(q.x), Math.round(q.y), "p")
  })
  const tracks = [
    { asset: "_struck", ...TARGET, show: [hitAt, hitAt + 90], as: [["K", 60], ["DHJ", 30]] },
    { asset: `${name}_ink`, ...SPOT, at: swingAt, veil: WASH },
    { asset: `${name}_spray`, ...SPOT, at: hitAt }, { asset: `${name}_line`, ...SPOT, at: hitAt },
  ]
  return { at, ms, onArc, passedAt, hitAt, tracks }
}

// The three strikes, each lighter than the next: a thrust from his fist into the other man's middle, a rising cut into his belly, and a
// cut down across his chest from over his head. Each dot is gone before the next stroke.
const THRUST = cutOf("thrust", { from: [68, 64], bow: [104, 64], to: [140, 64], ms: 160, at: LEAD + 150, press: 6.5, body: 3.5, dot: 3.5, life: 360, size: 0.55, hit: { freeze: 40, shake: { amp: 1, ms: 100 } }, drops: [0, 6], seed: 100 })
const RISING = cutOf("rising", { from: [74, 70], bow: [88, 94], to: [116, 40], ms: 170, at: THRUST.hitAt + 240, press: 7.5, body: 4.5, dot: 4, life: 330, size: 0.7, hit: { freeze: 50, shake: { amp: 2, ms: 120 } }, drops: [0, 8], fly: 10, follow: true, hitX: X.target - 4, seed: 200 })
const DOWN = cutOf("down", { from: [52, 40], bow: [84, 44], to: [134, 90], ms: 140, at: RISING.hitAt + 300, tail: 0.25, start: 0.6, press: 10.5, body: 6, dot: 6, life: 660, size: 1, hit: { freeze: 80, shake: { amp: 3, ms: 200 } }, drops: [3, 12], kick: true, seed: 300 })

// His arm through a strike: his hand goes toward the tip at `reach` from his shoulder (full reach for a cut), his body per bodyAt
const swingKeys = (cut, bodyAt, reach = () => 11.6) => [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((p) => {
  const b = bodyAt(p, seg01(p * 1.5))
  return [cut.at + cut.passedAt(p), { ...b, nearHand: reachToward(shoulderOf(ATTACKER, b), cut.onArc(p), reach(p), false) }]
})

// He draws his fist to his chest and drives it out; it drops low as he sinks, then rises over his head for the cut down; far hand stays low
const DRAWN = { shift: -1.5, lean: -2, down: 1.5, nearHand: [-3, 3], farHand: [6, 4] }
const LOW = { shift: 1.5, lean: 1.5, down: 4, nearFoot: 18, nearHand: [-6, 10], farHand: [5, 6] }
const RAISED = { shift: 1.5, lean: -2.5, down: 1.5, nearFoot: 20, nearHand: [-4.5, -10.8], farHand: [6, 6] }
const THROUGH = { shift: 4.5, lean: 5, down: 2.5, nearFoot: 24, farHand: [2, 9] }
const DONE_AT = DOWN.at + DOWN.ms
const ATTACK_DONE = moves("_combo", [...idleLead(), [LEAD, idleHow(LEAD)], [THRUST.at, DRAWN],
  ...swingKeys(THRUST, (p, go) => ({ shift: -1.5 + 4.5 * go, lean: -2 + 5.5 * go, down: 1.5 + 0.5 * p, nearFoot: 15 + 4 * go, nearLift: 2.5 * Math.sin(Math.PI * go), farHand: [6 - 3 * go, 4 + 4 * go] }), (p) => 4.2 + 7.4 * seg01(p * 1.4)),
  [THRUST.at + THRUST.ms + 60, { shift: 3, lean: 3.5, down: 2, nearFoot: 19, nearHand: [11.4, 1], farHand: [3, 8] }],
  [RISING.at, LOW],
  ...swingKeys(RISING, (p, go) => ({ shift: 1.5 + 2 * go, lean: 1.5 + 1.5 * p, down: 4 - 3.5 * p, nearFoot: 18 + 2 * go, nearLift: 2 * Math.sin(Math.PI * go), farHand: [5 - 3 * p, 6 - 2 * p] })),
  [RISING.at + RISING.ms + 60, { shift: 3, lean: 2.5, down: 0.5, nearFoot: 20, nearHand: [6, -10], farHand: [2, 5] }],
  [DOWN.at, RAISED],
  ...swingKeys(DOWN, (p, go) => ({ shift: 1.5 + 3 * go, lean: -2.5 + 7.5 * p, down: 1.5 + p, nearFoot: 20 + 4 * go, nearLift: 3 * Math.sin(Math.PI * go), farHand: [6 - 4 * p, 6 + 3 * p] })),
  [DONE_AT + 70, { ...THROUGH, nearHand: [7, 9] }], [DONE_AT + 200, { ...THROUGH, shift: 3.5, lean: 2.5, down: 1.5, nearHand: [6, 10] }],
  [DONE_AT + 320, { shift: 1.5, lean: 0.8, down: 0.5, nearFoot: 19, nearLift: 2.5 }], [DONE_AT + 400, { nearFoot: 15 }], [DONE_AT + 480, {}]], { step: 30 })

// The other man: chest back from the thrust; lifted by the rising cut, landing with knees giving; the last puts him on his heels
const [H1, H2, H3] = [THRUST.hitAt, RISING.hitAt, DOWN.hitAt]
const TARGET_DONE = moves("_struck", [...idleLead(), [LEAD, idleHow(LEAD)], [H1, idleHow(H1)],
  [H1 + 40, { lean: -4, shift: -1, down: 0.5, nearHand: [7, 5], farHand: [5, 6] }], [H1 + 150, { lean: -2.5, shift: -1, down: 1, nearHand: [7, 7], farHand: [5, 8] }],
  [H2, { lean: -1.5, shift: -0.5, down: 0.8, nearHand: [6.5, 8], farHand: [5, 9] }],
  [H2 + 40, { lean: -6, shift: -1.5, down: -1, air: 1.5, nearHand: [7, 1], farHand: [5, 2] }], [H2 + 120, { lean: -5, shift: -2, down: 0, air: 2, nearHand: [7, 2], farHand: [5, 3] }],
  [H2 + 220, { lean: -3, shift: -2, down: 2.5, nearHand: [7, 6], farHand: [5, 7] }], [H3, { lean: -2, shift: -1.5, down: 1.5, nearHand: [6.5, 8], farHand: [5, 8] }],
  [H3 + 40, { lean: -6, shift: -2.5, down: 2, nearHand: [8, 2], farHand: [6, 3] }], [H3 + 130, { lean: -7, shift: -3.5, down: 3.5, nearHand: [8, 1], farHand: [6, 2], farFoot: 5.5, farLift: 1.5 }],
  [H3 + 300, { lean: -3, shift: -3, down: 3.5, nearHand: [7, 6], farHand: [4, 8], farFoot: 5 }], [H3 + 480, { lean: -1, shift: -1.5, down: 1.5, nearHand: [6, 9], farFoot: 6.5 }],
  [H3 + 640, {}]], { step: 30, chestFirst: true, face: -1 })

const TOTAL = Math.max(ATTACK_DONE, TARGET_DONE, H3 + 28 * 30) + 200
anim("ink_combo", { ...STAGE, tracks: ["paper",
  { asset: "_struck", ...TARGET, until: TARGET_DONE }, { asset: "_idle_left", ...TARGET, at: TARGET_DONE, until: TOTAL },
  ...THRUST.tracks,
  { asset: "_combo", ...ATTACKER, until: ATTACK_DONE }, { asset: "_idle", ...ATTACKER, at: ATTACK_DONE, until: TOTAL },
  ...RISING.tracks, ...DOWN.tracks,
] })
