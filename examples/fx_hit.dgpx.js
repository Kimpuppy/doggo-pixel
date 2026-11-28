// A hit: one man punches another: particles, the blow's stop and shake, and the light it throws. Forward is +x.
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
pal({ k: "#141312", q: "#941815", r: "#c2261f", R: "#eb3c2b", L: "#f85e47", w: "#ffffff" }) // the effects, dark to light
pal({ t: "#6f6a80", u: "#8f8aa0" }) // strengths of the dust his feet kick up

// The hit spark: a star at the point of impact, rimmed dark so it shows on him as he flashes white, shock arcs along the blow,
// fanned streaks and a few bouncing chunks
const STAR = [[0, 15], [-38, 10], [38, 9], [-88, 8], [86, 7], [-140, 6], [142, 6], [180, 5]]
const STAR_SIZE = [1, 1.1, 0.7, 0.35]
function star(c, size) {
  // rim a px wider all round first, then the body: white at the root, red at the tips
  for (const rim of [true, false]) {
    for (const [deg, long] of STAR) {
      const [dx, dy] = dirOf(deg)
      const end = long * size
      for (let s = 0; s < end; s++) {
        const share = s / end
        const half = Math.max(0, Math.round((1 - share) * 2.2)) + (rim ? 1 : 0)
        const key = rim ? "q" : share < 0.45 ? "w" : share < 0.75 ? "L" : "R"
        c.rect(Math.round(10 + dx * s) - half, Math.round(40 + dy * s) - half, 2 * half + 1, 2 * half + 1, key)
      }
    }
  }
}
function shock(c, t, late, grow) {
  const u = seg(t, late, late + 200)
  if (u <= 0 || u >= 1) return
  const r = 7 + grow * out(u)
  const key = u < 0.25 ? "w" : u < 0.5 ? "L" : u < 0.75 ? "R" : "q"
  for (let deg = -56; deg <= 56; deg += 2) {
    if (u > 0.5 && hash(Math.floor((deg + 60) / 14), late) < (u - 0.5) * 1.4) continue // it breaks up as it goes
    const a = (deg * Math.PI) / 180
    for (let w = 0; w < (u < 0.4 ? 2 : 1); w++) c.px(Math.round(10 + Math.cos(a) * (r - w)), Math.round(40 + Math.sin(a) * (r - w) * 1.05), key)
  }
}
fx("hit_spark", { w: 72, h: 64, pivot: [10, 40], ms: [40, 40, 40, 40, 40, 40, 80, 80, 80], hits: [{ frame: 0, freeze: 60, shake: { amp: 2, ms: 160 } }] },
  burst({ seed: 3, n: 11, from: [10, 40], angle: [-70, 50], speed: [180, 380], life: [130, 280], gravity: 150, drag: 5, draw: "streak", keys: "wLRr", fade: 0.5 }),
  burst({ seed: 4, n: 3, from: [10, 40], angle: [-40, 20], speed: [70, 130], life: [380, 480], gravity: 500, floor: 62, bounce: 0.4, draw: "chunk", keys: "LRRr", fade: 0.8 }),
  (c) => {
    shock(c, c.t, 0, 17)
    shock(c, c.t, 60, 12)
    if (c.frame < STAR_SIZE.length) star(c, STAR_SIZE[c.frame])
    if (c.frame < 2) c.circ(10, 40, 3 - c.frame, "w")
  })

// embers rising in a loop, wandering as they go
fx("embers", { w: 40, h: 64, pivot: [20, 60], loop: true, ms: [60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60] },
  emit({ seed: 8, rate: 26, from: [20, 58], spread: [7, 1], angle: [-100, -80], speed: [45, 90], life: [420, 720], sway: 2, draw: "dot", keys: "wLLRr", fade: 0.75 }))

// The light's ramps: each key goes one step to its own warm key, so the drawing stays (a file's ramps only get paler).
pal({ e: "#c9a58f", F: "#653c51", E: "#4a2f3a", D: "#7a5a66" })
const WARM = ["Me", "fF", "bE", "lD"]

// he draws back and punches, hips first; the spark starts as his arm is out, then he returns to his Idle
const OUT = { shift: 5, lean: 4, down: 1, nearHand: [11.5, 1], farHand: [-9, 4], nearFoot: 22 }
const BACK = moves("_punch", [[0, {}], [80, { shift: -2, lean: -3, down: 1.5, nearHand: [-5, 6], farHand: [-2, 10] }], [100, { shift: 0, lean: -2, down: 1.5, nearHand: [-1, 8], nearFoot: 17, nearLift: 2 }], [120, { ...OUT, shift: 4, lean: 1, nearHand: [7, 3], nearFoot: 21, nearLift: 1 }], [170, { ...OUT, shift: 5.5, lean: 5 }], [270, { ...OUT, shift: 4, lean: 2.5, nearHand: [8, 5], farHand: [-8, 6] }], [380, { shift: 1.5, lean: 1, nearHand: [7, 8], nearFoot: 18, nearLift: 2 }], [480, { nearFoot: 15 }], [560, {}]])
const [ATTACKER, TARGET] = [{ x: 62, y: 84 }, { x: 88, y: 84 }]
const [LEAD, CONTACT] = [240, 160]
const HIT = LEAD + CONTACT
// the one he hits: chest back first, then head, arms out in front; back foot steps away, hips sink, then he comes up
const TOOK = moves("_took", [[0, idleHow(HIT)], [40, { lean: 0.5, shift: -2.5, down: 1, nearHand: [8, 1], farHand: [6, 3], farFoot: 7, farLift: 2 }], [100, { lean: -7, shift: -3.5, down: 1.5, nearHand: [10, -4], farHand: [8, -2], farFoot: 4, farLift: 2.5 }], [160, { lean: -8, shift: -4, down: 2, nearHand: [10, -4], farHand: [8, -2], farFoot: 3 }], [240, { lean: -7, shift: -5, down: 3, nearHand: [9, -3], farHand: [7.5, -1], nearFoot: 13, farFoot: 3 }], [360, { lean: -3, shift: -4.5, down: 4, chest: 0.5, nearHand: [7, 5], farHand: [3, 8], nearFoot: 12, farFoot: 3 }], [500, { lean: 0.5, shift: -3, down: 2.5, nearHand: [5, 9], farHand: [-3, 10], nearFoot: 13, farFoot: 4 }], [620, { shift: -1.5, down: 1, nearFoot: 14, farFoot: 6, farLift: 2 }], [740, {}]], { face: -1, chestFirst: true })
// a ring on the floor under him
fx("hit_ring", { ...BOX, ms: times(9, 40) }, (c) => {
  const u = seg(c.t, 0, 320)
  if (u < 1) {
    const r = 6 + 26 * out(u)
    floorRing(c, TARGET.x, 85, r, Math.min(6, r * 0.22), "wLRrq"[Math.floor(u * 5)], 1.05 - u, 25)
  }
})
// the dust his feet kick up as they slide back, mostly off his back foot
const KICK = { draw: "puff", keys: "uut", drag: 3, gravity: -8, at: 40 }
fx("hit_dust", { ...BOX, ms: times(14, 40) },
  burst({ ...KICK, seed: 21, n: 9, from: [TARGET.x + 7, 83], spread: [3, 1], angle: [-34, -2], speed: [30, 100], life: [160, 300], size: [1, 2] }),
  burst({ ...KICK, seed: 22, n: 4, from: [TARGET.x - 3, 83], spread: [2, 1], angle: [-40, -10], speed: [16, 40], life: [140, 260], size: [1, 2] }))
const DUST = { mix: "#a79bb0", steps: { t: 0.2, u: 0.36 } }
const SPARK = { asset: "hit_spark", at: HIT, x: ATTACKER.x + 23, y: 61 }
const TOTAL = HIT + TOOK + 160
const SCENE = (spark) => ({ ...STAGE, tracks: ["room",
  { asset: "_idle_left", ...TARGET, until: HIT }, { asset: "_took", ...TARGET, at: HIT, until: HIT + TOOK }, { asset: "_idle_left", ...TARGET, at: HIT + TOOK, until: TOTAL },
  { asset: "_took", ...TARGET, at: HIT, as: [["w", 40], ["RLw", 80]] },
  { asset: "_idle", ...ATTACKER, until: LEAD }, { asset: "_punch", ...ATTACKER, at: LEAD, until: LEAD + BACK }, { asset: "_idle", ...ATTACKER, at: LEAD + BACK, until: TOTAL },
  { asset: "hit_ring", ...SPOT, at: HIT }, { asset: "hit_dust", ...SPOT, at: HIT, veil: DUST }, spark] })
anim("hit_dark", SCENE(SPARK))
anim("hit_lit", SCENE({ ...SPARK, lift: { r: 46, steps: 2, ms: 320, ramps: WARM } }))
