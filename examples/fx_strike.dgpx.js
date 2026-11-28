// A swing and its hit, in layers, between two stickmen. The swing is what a tip leaves as it passes: a px is worked out from when
// the tip passed it, hottest at the outer edge and just behind the tip, thin at first and thinning as it cools.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal({ q: "#941815", r: "#c2261f", R: "#eb3c2b", L: "#f85e47", g: "#f88878", C: "#fde8d2", w: "#ffffff" }) // red, dark to light
pal({ t: "#6f6a80", u: "#8f8aa0" }) // strengths of the smear, and of the dust his feet kick up
pal({ "1": "#2a1a12", "2": "#3a2418", "3": "#5a3820", "4": "#7a4c28", "5": "#9a6030", "6": "#ba7438" }) // strengths of the light
const RAMP = "qrRLgCw"

// The swing: an ellipse from the shoulder, its tip going from `from` to `to` in ms, fast at first
const ARC = { center: [73, 62], rx: 30, ry: 25, from: -80, to: 76, ms: 170, life: 230, thick: 0.42 }
const COS = Math.cos((-8 * Math.PI) / 180)
const SIN = Math.sin((-8 * Math.PI) / 180)
const onArc = (p) => {
  const a = ((ARC.from + (ARC.to - ARC.from) * p) * Math.PI) / 180
  const [u, v] = [Math.cos(a) * ARC.rx, Math.sin(a) * ARC.ry]
  return [ARC.center[0] + u * COS - v * SIN, ARC.center[1] + u * SIN + v * COS]
}
const tipAt = (t) => 1 - (1 - seg01(t / ARC.ms)) ** 2 // how far along it is, t ms after it set off
const passedAt = (p) => ARC.ms * (1 - Math.sqrt(1 - p)) // when it passes p
const MARKS = [0.1, 0.18, 0.3, 0.5, 0.76, 1.08, 1.42]
function swingFrame(c) {
  const rows = []
  for (let y = 0; y < BOX.h; y++) {
    let row = ""
    for (let x = 0; x < BOX.w; x++) {
      let key = "."
      const [dx, dy] = [x - ARC.center[0], y - ARC.center[1]]
      const [u, v] = [(dx * COS + dy * SIN) / ARC.rx, (-dx * SIN + dy * COS) / ARC.ry]
      const r = Math.hypot(u, v)
      if (r < 1.03 && r > 0.3) {
        const p = ((Math.atan2(v, u) * 180) / Math.PI - ARC.from) / (ARC.to - ARC.from)
        if (p >= 0 && p <= 1) {
          const age = c.t - passedAt(p)
          const left = 1 - age / (ARC.life * (1 - 0.45 * Math.max(0, 1 - Math.abs(p - HIT_P) / 0.18)))
          if (age >= 0 && left > 0) {
            const width = ARC.thick * (0.25 + 0.75 * p) * left ** 0.7 * Math.min(1, (age + 8) / 26) * Math.min(1, 0.08 + (1 - p) / 0.16)
            const across = (1.02 - r) / width
            if (across < 1) {
              const h = (1.5 - 1.05 * across) * (0.3 + 0.9 * left) + 0.55 * (smooth(r * 26, p * 3, 1) - 0.5) * (1.2 - left)
              let n = 0
              while (n < 7 && h > MARKS[n]) n++
              if (n) key = RAMP[n - 1]
            } else if (across < 1.9 && left > 0.2) key = left > 0.6 ? "u" : "t"
          }
        }
      }
      row += key
    }
    rows.push(row)
  }
  c.grid(0, 0, rows.join("\n"))
}

// The timing. Each stands in his Idle first, the attacker draws back, and the tip reaches the target at HIT. His arm comes LAG
// after his hips, so the swing starts that much after the keys that time it
const LEAD = 240
const WIND = 120
const HIT_P = 0.5
const POINT = onArc(HIT_P).map(Math.round)
const SWING_AT = Math.round((LEAD + WIND + LAG) / 30) * 30
const HIT_AFTER = Math.round(passedAt(HIT_P) / 30) * 30
const HIT = SWING_AT + HIT_AFTER
const X = { attacker: 68, target: 106 }

// The attacker's swing. The attacker draws back, his hips sink and go back; his hips and near foot go in as his arm goes with the
// tip; he follows through and steps back to stand
const SWING_KEYS = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((p) => {
  const go = seg01(p * 1.6)
  const [shift, lean, down] = [-1.5 + 6 * go, -3 + 8 * p, 2 - 0.5 * p]
  return [LEAD + WIND + passedAt(p), { shift, lean, down, nearHand: reachToward(shoulderOf({ x: X.attacker, y: 84 }, { shift, lean, down }), onArc(p), 11.6, false), farHand: [6 - 15 * p, 6 + p], nearFoot: 15 + 7 * go, nearLift: 3 * Math.sin(Math.PI * go) }]
})
const AFTER = LEAD + WIND + ARC.ms
const THROUGH = { shift: 4.5, lean: 5, down: 2, nearFoot: 22, farHand: [-9, 7] }
const ATTACK_DONE = moves("_attack", [...idleLead(), [LEAD, idleHow(LEAD)], [LEAD + WIND, { shift: -1.5, lean: -3, down: 2, nearHand: [-9, -7], farHand: [6, 6] }], ...SWING_KEYS,
  [AFTER + 70, { ...THROUGH, nearHand: [3, 11] }], [AFTER + 180, { ...THROUGH, shift: 3.5, lean: 2.5, down: 1.5, nearHand: [6, 9] }], [AFTER + 290, { shift: 1.5, lean: 0.8, down: 0.5, nearFoot: 18, nearLift: 2.5 }], [AFTER + 370, { nearFoot: 15 }], [AFTER + 450, {}]], { step: 30 })

// The target. his chest goes back first, his arms left in front of him; his knees give, and he comes back, a little past where he
// stood. He is white, then red, then himself
const TARGET_DONE = moves("_target", [...idleLead(), [LEAD, idleHow(LEAD)], [HIT, idleHow(HIT)], [HIT + 50, { lean: -4, shift: -1, down: 1, nearHand: [8, 2], farHand: [5, 4] }], [HIT + 120, { lean: -6, shift: -2, down: 2.5, nearHand: [9, -2], farHand: [7, 0] }], [HIT + 240, { lean: -4, shift: -2, down: 3.5, nearHand: [8, 3], farHand: [3, 7] }], [HIT + 380, { lean: -2, shift: -1, down: 2, nearHand: [7, 7], farHand: [-3, 9] }], [HIT + 520, { lean: 0.8, down: 1 }], [HIT + 680, {}]], { step: 30, chestFirst: true, face: -1 })

// The hit. a core and uneven spikes, gone fast; arcs of a ring running out; sparks, most going the way the blow went
const SPIKES = [[-14, 16], [76, 10], [166, 12], [256, 9], [31, 5], [121, 5], [211, 6], [301, 4]]
function starFrame(c) {
  const u = seg(c.t, 0, 170)
  if (u >= 1) return
  const size = out(u * 3.2) * (1 - seg(u, 0.4, 1))
  for (const [deg, long] of SPIKES) {
    const [dx, dy] = dirOf(deg)
    const end = long * size
    for (let s = 0; s < end; s++) {
      const share = s / end
      const key = share < 0.4 ? RAMP[6] : share < 0.7 ? RAMP[5] : RAMP[3]
      const half = (1 - share) * 1.2
      c.rect(Math.round(POINT[0] + dx * s - half / 2), Math.round(POINT[1] + dy * s - half / 2), Math.max(1, Math.round(half)), Math.max(1, Math.round(half)), key)
    }
  }
  const core = (1 - seg(u, 0, 0.55)) * 5.5
  if (core > 1) {
    c.circ(POINT[0], POINT[1], core, RAMP[4])
    c.circ(POINT[0], POINT[1], core * 0.72, RAMP[6])
  }
}
function ringOut(c) {
  const u = seg(c.t, 10, 210)
  if (u <= 0 || u >= 1) return
  const [rx, thick] = [5 + 15 * out(u), u < 0.5 ? 2 : 1]
  const key = u < 0.3 ? RAMP[6] : u < 0.55 ? RAMP[4] : u < 0.8 ? RAMP[3] : RAMP[2]
  for (let deg = 0; deg < 360; deg += 2) {
    if (hash(Math.floor((deg + 14) / 52), 3) < 0.28 + 0.4 * u) continue
    const a = (deg * Math.PI) / 180
    for (let w = 0; w < thick; w++) c.px(Math.round(POINT[0] + Math.cos(a) * (rx - w)), Math.round(POINT[1] + Math.sin(a) * (rx - w) * 0.9), key)
  }
}
// Embers off the swing's upper end as it cools.
const COOLING = [0.08, 0.18, 0.28].map((p, i) => burst({ seed: 90 + i, n: 3, at: Math.round(passedAt(p) + ARC.life * 0.55), from: onArc(p), spread: [3, 3], angle: [40, 140], speed: [6, 22], drag: 2, gravity: 40, life: [260, 460], draw: "dot", keys: "gLR" }))
// Sparks off the tip along its way, and those of the hit. They carry its freeze and shake, as a veil's track brings no hits
const OFF_THE_TIP = [0.2, 0.35, 0.65, 0.8, 0.92].map((p, i) => {
  const a = ARC.from + (ARC.to - ARC.from) * p
  return burst({ seed: 60 + i, n: 2 + i, at: Math.round(passedAt(p)), from: onArc(p), spread: [2, 2], angle: [a + 50, a + 110], speed: [35, 80], drag: 5, life: [90, 240], draw: "streak", keys: "CgLR" })
})
fx("tip_fx", { ...BOX, ms: [...Array(14).fill(30), 60, 30, 90, ...Array(5).fill(60)], hits: [{ frame: HIT_AFTER / 30, freeze: 70, shake: { amp: 2, ms: 180 } }] }, ...OFF_THE_TIP, ...COOLING,
  // white and pale only, and fewer, so that none flies red through his head or lands as dark red drops on the floor
  burst({ seed: 71, n: 9, at: HIT_AFTER, from: POINT, spread: [2, 2], angle: [-48, 48], speed: [60, 105], drag: 5, gravity: 80, life: [100, 220], draw: "streak", keys: "wwC" }),
  burst({ seed: 72, n: 8, at: HIT_AFTER, from: POINT, spread: [2, 2], angle: [100, 260], speed: [40, 100], drag: 5, gravity: 80, life: [100, 220], draw: "streak", keys: "wCg" }),
  burst({ seed: 73, n: 9, at: HIT_AFTER, from: POINT, spread: [4, 4], angle: [-150, -10], speed: [20, 60], drag: 1.6, gravity: 170, floor: 85, bounce: 0.3, life: [260, 440], draw: "dot", keys: "wCC" }))

// Light. it follows the tip, flashes with the hit, and dies fast.
function glowFrame(c) {
  const swinging = c.t < HIT_AFTER
  const [lx, ly] = swinging ? onArc(tipAt(c.t)) : POINT
  const power = swinging ? 0.5 : 1.05 * Math.exp(-(c.t - HIT_AFTER) / 110) * (1 - seg(c.t, HIT_AFTER + 240, HIT_AFTER + 330))
  const reach = swinging ? 24 : 56
  c.lights([[lx, ly, power, reach]], { keys: "123456", marks: [0.06, 0.12, 0.2, 0.3, 0.44, 0.62], band: 0.1, falloff: 1.2 })
}
const FIRELIT = { light: "#ffb878", steps: { 1: 0.06, 2: 0.12, 3: 0.2, 4: 0.3, 5: 0.44, 6: 0.62 }, by: { fbl: { gain: 2.4, add: 0.4, from: 0.12 }, S: { gain: 0.5 }, M: { gain: 1.6 }, k: { gain: 0.25 } } }
const SMEAR = { mix: "#16121c", steps: { t: 0.16, u: 0.34 } }

fx("light_fx", { ...BOX, ms: Array(Math.ceil((HIT_AFTER + 330) / 30)).fill(30) }, glowFrame)
fx("swing_fx", { ...BOX, ms: Array(Math.ceil((ARC.ms + ARC.life) / 30)).fill(30) }, swingFrame)
fx("ring_fx", { ...BOX, ms: Array(8).fill(30) }, ringOut)
fx("star_fx", { ...BOX, ms: Array(7).fill(30) }, starFrame)

// What the blow leaves on the floor. a ring on the floor under him, and the dust his feet kick up as they slide back
fx("floor_fx", { ...BOX, ms: Array(14).fill(30) }, (c) => {
  const u = seg(c.t, 0, 330)
  if (u >= 1) return
  const r = 6 + 24 * out(u)
  // it ends light (dark red dashes on the floor would be drops of blood)
  floorRing(c, X.target, 85, r, Math.min(6, r * 0.22), "wCCgg"[Math.floor(u * 5)], 1.05 - u, 25)
})
// small and quick (bigger and longer, the last puff would stand behind him as a rock)
const KICK = { draw: "puff", keys: "uut", drag: 3, gravity: -8, at: 60 }
fx("kick_fx", { ...BOX, ms: Array(18).fill(30) },
  burst({ ...KICK, seed: 81, n: 9, from: [X.target + 6, 83], spread: [3, 1], angle: [-34, -2], speed: [30, 100], life: [160, 300], size: [1, 2] }),
  burst({ ...KICK, seed: 82, n: 4, from: [X.target - 4, 83], spread: [2, 1], angle: [-40, -10], speed: [16, 40], life: [140, 260], size: [1, 2] }))
const TOTAL = Math.max(ATTACK_DONE, TARGET_DONE) + 240
const ATTACKER = { x: X.attacker, y: 84 }
const TARGET = { x: X.target, y: 84 }
anim("strike", { ...STAGE, tracks: ["room",
  { asset: "_target", ...TARGET, until: TARGET_DONE }, { asset: "_idle_left", ...TARGET, at: TARGET_DONE, until: TOTAL },
  { asset: "_target", ...TARGET, show: [HIT, HIT + 120], as: [["w", 60], ["RgC", 60]] },
  { asset: "_attack", ...ATTACKER, until: ATTACK_DONE }, { asset: "_idle", ...ATTACKER, at: ATTACK_DONE, until: TOTAL },
  { asset: "light_fx", ...SPOT, at: SWING_AT, veil: FIRELIT }, { asset: "swing_fx", ...SPOT, at: SWING_AT, veil: SMEAR },
  { asset: "floor_fx", ...SPOT, at: HIT }, { asset: "kick_fx", ...SPOT, at: HIT, veil: { mix: "#a79bb0", steps: { t: 0.2, u: 0.36 } } },
  { asset: "ring_fx", ...SPOT, at: HIT }, { asset: "tip_fx", ...SPOT, at: SWING_AT }, { asset: "star_fx", ...SPOT, at: HIT },
] })
