// Qinggong, a lightness skill: he springs off a flat ring of wind, steps on the air three times on a rising arc, turns tucked at the top
// and dives, his heel driven onto the other man's shoulder in a white core and sky-blue burst; he rebounds and lands lightly in a puff of
// paper dust while the other man drops to his knees and gets up. On the paper room.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
// Sky blue, apart from the palm's jade and the leaves' green: white, light sky, sky, deep sky, the navy rim, and sky at three shares for fades
const SKY = "#45aef0"
pal({ z: "#f4fbff", c: "#a2dcff", e: SKY, i: "#2276cc", a: "#122c64", u: onPaper(SKY, 0.6), t: onPaper(SKY, 0.38), m: onPaper(SKY, 0.2) })

const STEP = 30
const TARGET = { x: 114, y: 84 }
// The timing. He runs in until CROUCH, springs at SPRING, presses the air at STEPS, tops out at APEX, turns at TURN_C (faces back from
// FACED, the other man at TURN_T); his heel lands at HIT, held FREEZE ms; he lands at LAND
const CROUCH = 960
const SPRING = 1320
const STEPS = [1560, 1980, 2400]
const APEX = 2730
const TURN_C = 2790
const FACED = 2850
const TURN_T = 2850
const HIT = 3150
const FREEZE = 210
const LAND = 3660

{
  const DEG = Math.PI / 180
  // the scene ends when the other man has stood up (a one-shot track is gone after its last frame)
  const TOTAL = HIT + 1500
  const angGap = (a, b) => Math.abs(wrapDeg(b - a))

  // The pen's ranks (the kit's keyRankedPen): where two meet the earlier in DRAW_ORDER is drawn, so a white core lies inside its navy rim
  const DRAW_ORDER = "zceiautmHJQ"
  const RANK = new Int8Array(128)
  for (let n = 0; n < DRAW_ORDER.length; n++) RANK[DRAW_ORDER.charCodeAt(n)] = DRAW_ORDER.length - n
  const PALER = { z: "c", c: "e", e: "u", i: "u", u: "t", t: "m", m: "" }

  // man() drawn anywhere in the room, cut at its edges: rect(x0, y0, x1, y1, key) on whole px
  const roomOf = (fill, ox, oy) => {
    const rect = (x, y, w, h, k) => {
      const x0 = Math.max(0, x + ox)
      const y0 = Math.max(0, y + oy)
      const x1 = Math.min(160, x + ox + w)
      const y1 = Math.min(96, y + oy + h)
      if (x1 > x0 && y1 > y0) fill(x0, y0, x1, y1, k)
    }
    return { rect, circ: (cx, cy, r, k) => {
      const half = discHalves(r)
      for (let dy = -r; dy <= r; dy++) rect(cx - half[Math.abs(dy)], cy + dy, 2 * half[Math.abs(dy)] + 1, 1, k)
    } }
  }

  // The caster: runs in on strides every 90 ms, crouches, pushes off; each air step is a running stride (the reaching leg bends deep as he
  // lands, the other stretched back) and he rises out of it; at the top he tucks and turns to face back
  const RUN_A = { down: 2, lean: 4, shift: 1, nearFoot: 21, farFoot: 4, farLift: 2, nearHand: [-5, 7], farHand: [7, 4] }
  const RUN_B = { down: 1.5, lean: 4, shift: 1, nearFoot: 5, farFoot: 20, nearLift: 2, nearHand: [7, 4], farHand: [1, 9] }
  const CROUCHED = { down: 5, lean: 3.5, nearFoot: 18, farFoot: 7, nearHand: [-6, 6], farHand: [5, 7] }
  const LOW = { down: 6.5, lean: 4.5, shift: 0.5, nearFoot: 18, farFoot: 7, nearHand: [-7, 4], farHand: [4, 6] }
  const PUSH = { down: 0, lean: 5, shift: 2, nearFoot: 13, farFoot: 9, farLift: 4, nearHand: [7, -5], farHand: [5, -4] }
  const RISE_A = { lean: 3, nearFoot: 15, nearLift: 6, farFoot: 13, farLift: 7, nearHand: [6, -2], farHand: [4, -1] }
  const REACH_N = { down: 1.5, lean: 4, shift: 0.5, nearFoot: 16, nearLift: 2, farFoot: 4, farLift: 4, nearHand: [-4, 6], farHand: [5, 5] }
  const LAND_N = { down: 3.5, lean: 4.5, shift: 0.5, nearFoot: 15.5, farFoot: 2, farLift: 2, nearHand: [-6, 5], farHand: [6, 4] }
  const PRESS_N = { down: 4, lean: 5, shift: 0.5, nearFoot: 13.5, farFoot: 2, farLift: 2.5, nearHand: [-6.5, 4], farHand: [6.5, 3] }
  const OFF_N = { lean: 3.5, nearFoot: 7, nearLift: 2, farFoot: 16, farLift: 8, nearHand: [6, 4], farHand: [2, 8] }
  const REACH_F = { down: 1.5, lean: 4, shift: 0.5, farFoot: 16, farLift: 2, nearFoot: 4, nearLift: 4, nearHand: [5, 5], farHand: [3, 8] }
  const LAND_F = { down: 3.5, lean: 4.5, shift: 0.5, farFoot: 15.5, nearFoot: 2, nearLift: 2, nearHand: [7, 5], farHand: [2, 8] }
  const PRESS_F = { down: 4, lean: 5, shift: 0.5, farFoot: 13.5, nearFoot: 2, nearLift: 2.5, nearHand: [7.5, 4], farHand: [2, 8.5] }
  const OFF_F = { lean: 3.5, farFoot: 7, farLift: 2, nearFoot: 16, nearLift: 8, nearHand: [-5, 6], farHand: [5, 5] }
  const RISE_HIGH = { lean: 1, nearFoot: 14, nearLift: 9, farFoot: 13, farLift: 10, nearHand: [6, -4], farHand: [5, -3] }
  // The turn, tilted and tucked: his body tips toward the far side (head forward 27, then 41 degrees), knees up; turned, he lies back the same way
  const TILT_IN = { lean: 5, nearFoot: 16.5, nearLift: 10, farFoot: 14.5, farLift: 10, nearHand: [4, 7], farHand: [2, 8] }
  const TILTED = { lean: 8, nearFoot: 17, nearLift: 11, farFoot: 15, farLift: 10.5, nearHand: [5, 6], farHand: [3, 7.5] }
  const TILTED_BACK = { lean: -9, nearFoot: 17, nearLift: 11, farFoot: 14.5, farLift: 10, nearHand: [3, 7], farHand: [4, 6] }
  const strides = []
  for (let t = 0, k = 0; t <= 840; t += 90, k++) strides.push([t, k % 2 ? RUN_B : RUN_A])
  const stepKeys = (at, reach, land, press, after) => [[at - 60, reach], [at, land], [at + 60, press], [at + 180, after]]
  const KEYS_R = [...strides, [CROUCH, CROUCHED], [SPRING - 60, LOW], [SPRING, PUSH], [SPRING + 120, RISE_A],
    ...stepKeys(STEPS[0], REACH_N, LAND_N, PRESS_N, OFF_N), ...stepKeys(STEPS[1], REACH_F, LAND_F, PRESS_F, OFF_F),
    ...stepKeys(STEPS[2], REACH_N, LAND_N, PRESS_N, RISE_HIGH), [APEX, TILT_IN], [TURN_C, TILTED], [FACED, { ...TILTED, lean: 8.5 }]]
  // Turned: he draws his near knee up and holds it as he drops; in the last frames he drives the leg down on a slant, heel first, onto the
  // shoulder, then rebounds up and back, touches down, sinks softly and stands
  const CHAMBER = { lean: -2.5, nearFoot: 18, nearLift: 12, farFoot: 10, farLift: 8, nearHand: [-8, 0], farHand: [4, 7] }
  const STRIKE = { lean: -8, nearFoot: 21, nearLift: 4, farFoot: 9, farLift: 9, nearHand: [-4, 9], farHand: [5, -2] }
  const KEYS_L = [[FACED, TILTED_BACK], [TURN_C + 180, { ...CHAMBER, lean: -5 }], [HIT - 90, { ...CHAMBER, lean: -4.5, nearLift: 13 }],
    [HIT - 45, { ...STRIKE, lean: -6.5, nearFoot: 20, nearLift: 8 }], [HIT, STRIKE],
    [HIT + 60, { lean: -5, nearFoot: 17, nearLift: 8, farFoot: 9, farLift: 8, nearHand: [-4, 9], farHand: [5, 0] }],
    [HIT + 180, { lean: -1, nearFoot: 14, nearLift: 8, farFoot: 10, farLift: 7, nearHand: [-4, 7], farHand: [5, 1] }],
    [LAND - 90, { lean: 0.5, nearFoot: 15, nearLift: 3, farFoot: 9, farLift: 4, nearHand: [-6, 4], farHand: [6, 3] }],
    [LAND, { down: 1.5, lean: 1, nearFoot: 15, farFoot: 9, nearHand: [-6, 5], farHand: [6, 4] }],
    [LAND + 120, { down: 3.5, lean: 2, nearFoot: 16, farFoot: 8, nearHand: [-5, 6], farHand: [5, 6] }],
    [LAND + 420, { down: 1.5, lean: 0.5, nearHand: [6, 8], farHand: [-4, 10] }], [LAND + 750, { farHand: [-4, 10] }]]
  const goingRight = motion(KEYS_R)
  const goingLeft = motion(KEYS_L, { face: -1 })
  const casterPose = (t) => {
    if (t < FACED) return goingRight(t)
    const p = goingLeft(t)
    if (t < HIT - STEP || t > HIT + STEP) return p
    const { knee, ankle } = p.near
    const d = Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1]) || 1
    return { ...p, near: { ...p.near, toe: [Math.round(ankle[0] + (2.5 * (ankle[0] - knee[0])) / d), Math.round(ankle[1] + (2.5 * (ankle[1] - knee[1])) / d)] } }
  }

  // The other man: looks up as he comes over and turns where he stands (his head stays put); braces, is struck on the shoulder, drops to his
  // knees and gets up. His hips follow his chest 40 ms late, so their keys come 40 ms early
  const LOOK = { lean: -2.8, down: 0.5, nearFoot: 15, farFoot: 9, nearHand: [5.5, 8], farHand: [-5, 9] }
  const FLIP = { lean: -2, down: 0.5, nearFoot: 15, farFoot: 9, nearHand: [5, 8.5], farHand: [-5, 8.5] }
  const BRACED = { lean: -2.2, down: 1, nearFoot: 15, farFoot: 9, nearHand: [6, 3], farHand: [-3, 9] }
  const KNEES = { down: 5.5, chest: 2.5, lean: 2, shift: 4, nearFoot: 10, farFoot: 6, nearHand: [4, 5], farHand: [3, 6] }
  const KEYS_A = [...Array.from({ length: 25 }, (_, k) => [k * 80, idleHow(k * 80)]), [2160, { lean: -1.5, nearHand: [6, 9], farHand: [-5, 9.5] }],
    [2460, LOOK], [TURN_T - 60, FLIP], [TURN_T, FLIP]]
  const KEYS_B = [[TURN_T, FLIP], [TURN_T + 150, { lean: -3, down: 0.6, nearFoot: 15, farFoot: 9, nearHand: [6, 6], farHand: [-4, 9] }],
    [HIT - 70, BRACED], [HIT - 40, { ...BRACED, down: 4, shift: -1.5 }], [HIT - 30, { ...BRACED, down: 4.2, shift: -1.5 }],
    [HIT, { down: 4.5, chest: 3.5, lean: -0.5, shift: -1.5, nearFoot: 15, farFoot: 9, nearHand: [7, 4], farHand: [2, 6] }],
    [HIT + 150, KNEES], [HIT + 300, { ...KNEES, down: 5.8, chest: 2.8 }], [HIT + 1100, { ...KNEES, down: 5.2 }],
    [HIT + 1350, { down: 1.2, chest: 0.4, nearHand: [6, 8] }], [TOTAL, {}]].map(([t, p]) => [t - TURN_T, p])
  moves("_qg_look", KEYS_A, { step: STEP, face: -1 })
  moves("_qg_struck", KEYS_B, { step: STEP, chestFirst: true })
  const lookAt = motion(KEYS_A, { face: -1 })
  const struckAt = motion(KEYS_B, { chestFirst: true })
  const targetAt = (t) => (t < TURN_T ? lookAt(t) : struckAt(t - TURN_T))

  // Where his heel lands: on top of the other man's near shoulder beside his neck, the ankle out far enough that the leg all but clears his head
  const SHOULDER = inRoomAt(TARGET, targetAt(HIT).near.shoulder)
  const HEAD = inRoomAt(TARGET, targetAt(HIT).head)
  const ANKLE = goingLeft(HIT).near.ankle
  const XH = SHOULDER[0] + 8 + 28 - ANKLE[0]
  const HH = 29 + ANKLE[1] - SHOULDER[1] + 7

  const LAND_X = 153
  // His way through the room: x his hips, h how high off the floor; each step he comes down a little onto the air and presses it
  const xAt = numberCurve([[0, -24], [690, 30], [900, 39], [CROUCH, 41], [SPRING - 60, 42], [SPRING, 43], [STEPS[0], 55], [STEPS[0] + 60, 57],
    [STEPS[1], 72], [STEPS[1] + 60, 74], [STEPS[2], 83], [STEPS[2] + 60, 85], [APEX, 111], [TURN_C, 115], [TURN_T, 119], [HIT - 180, XH + 5], [HIT - 30, XH + 3],
    [HIT, XH], [HIT + 30, XH + 2.5], [HIT + 90, XH + 6], [HIT + 180, XH + 9], [LAND, LAND_X], [LAND + 60, LAND_X + 0.4]])
  const DROP_FROM = 40.5
  const rising = numberCurve([[0, 0], [SPRING, 0], [SPRING + 180, 17.5], [STEPS[0], 16], [STEPS[0] + 60, 15], [STEPS[0] + 270, 27.5], [STEPS[1], 26],
    [STEPS[1] + 60, 25], [STEPS[1] + 270, 40.5], [STEPS[2], 39], [STEPS[2] + 60, 38.5], [APEX, 41], [TURN_T, 41.5], [HIT - 180, DROP_FROM]])
  const after = numberCurve([[HIT, HH], [HIT + 30, HH + 2.5], [HIT + 90, HH + 6], [HIT + 180, HH + 7.5], [LAND, 0], [LAND + 60, 0]])
  const hAt = (t) => (t < HIT - 180 ? rising(t) : t < HIT ? DROP_FROM - (DROP_FROM - HH) * ((t - HIT + 180) / 180) ** 2 : after(t))
  const offsetAt = (t) => [Math.round(xAt(t)) - 28, Math.round(84 - hAt(t)) - 55]
  const SOLES = STEPS.map((at, k) => {
    const [ox, oy] = offsetAt(at)
    const leg = k === 1 ? casterPose(at).far : casterPose(at).near
    return [leg.ankle[0] + ox + 1, leg.toe[1] + oy + 2]
  })
  // the dark tip of his heel on the shoulder: the outline 2 px on from the toe down the line of his leg
  const P = (() => {
    const [ox, oy] = offsetAt(HIT)
    const { ankle, toe } = casterPose(HIT).near
    const d = Math.hypot(toe[0] - ankle[0], toe[1] - ankle[1]) || 1
    return [Math.round(toe[0] + ox + (2 * (toe[0] - ankle[0])) / d), Math.round(toe[1] + oy + (2 * (toe[1] - ankle[1])) / d)]
  })()

  // Part of a flat ellipse round (x, y), from a0 to a1 degrees (0 right, 90 down: its front), 1 or 2 px thick inward, with a px of `rim` outside
  const ellArc = (pen, x, y, rx, ry, a0, a1, key, wide = 1, rim = "", inner = key) => {
    const n = Math.max(6, Math.ceil((a1 - a0) * DEG * rx * 1.6))
    for (let s = 0; s <= n; s++) {
      const a = (a0 + ((a1 - a0) * s) / n) * DEG
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const px = x + rx * ca
      const py = y + ry * sa
      const side = Math.abs(ca) > 0.75
      const ix = side ? -Math.sign(ca) : 0
      const iy = side ? 0 : -Math.sign(sa)
      pen.px(px, py, key)
      if (wide > 1) pen.px(px + ix, py + iy, inner)
      if (rim) pen.px(px - ix, py - iy, rim)
    }
  }
  // A wisp: a short curl from (x, y) going `way`, `long` px, bending `bend` px to its right, head in `key`, tail a step paler
  const wispOn = (pen, x, y, way, long, bend, key, from = 0) => {
    const [ux, uy] = dirOf(way)
    for (let v = from; v <= 1; v += 0.5 / Math.max(2, long)) {
      const s = bend * v * v
      pen.px(x + ux * long * v - uy * s, y + uy * long * v + ux * s, v > 0.6 ? key : PALER[key])
    }
  }
  // A flat open ellipse: front 2 px thick, `top` above `key`, a px of `rim` outside; the back only short stubs round its ends
  const ellipseOn = (pen, x, y, rx, ry, [key, top, rim]) => {
    ellArc(pen, x, y, rx, ry, 8, 172, key, 2, rim, top)
    ellArc(pen, x, y, rx, ry, 188, 218, top, 1, rim)
    ellArc(pen, x, y, rx, ry, 322, 352, top, 1, rim)
  }

  // A step's ripple: a thin open ring 1 px wide under his sole, from the width of his foot out to `wide` as it fades, with a short tick each side
  const RIPPLE_LIFE = 330
  const RIPPLE_KEYS = ["e", "e", "e", "e", "e", "u", "u", "u", "t", "t", "m"]
  const rippleOn = (into, cx, cy, age, wide, t) => {
    if (age < 0 || age >= RIPPLE_LIFE) return
    const [hx, hy] = inRoomAt(TARGET, targetAt(t).head)
    const pen = { px: (a, b, key) => (Math.hypot(a - hx, b - hy) < 9 ? 0 : into.px(a, b, key)) }
    const k = Math.floor(age / STEP)
    const u = age / RIPPLE_LIFE
    const x = cx - 0.01 * age
    const y = cy + 0.016 * age
    const rx = 3.5 + (wide / 2 - 3.5) * out(u)
    const ry = Math.max(1, 0.3 * rx)
    const key = RIPPLE_KEYS[k]
    for (const [a0, a1] of rx < 6 ? [[22, 158]] : [[22, 158], [200, 248], [292, 340]]) ellArc(pen, x, y, rx, ry, a0, a1, key)
    if (age >= STEP) {
      const w = seg(age, STEP, RIPPLE_LIFE)
      const wk = w < 0.5 ? "e" : w < 0.8 ? "u" : "t"
      for (const s of [-1, 1]) for (let d = 0; d < (w < 0.6 ? 3 : 2); d++) pen.px(x + s * (rx + 2 + d), y, d ? PALER[wk] : wk)
    }
  }
  // A flat ring of wind on the floor round his feet as he springs: light sky with white on top and a sky rim, gone before his crouch's echo
  const FLOOR_LIFE = 120
  const FLOOR_KEYS = [["c", "z", "e"], ["c", "z", "u"], ["u", "c", ""], ["t", "u", ""]]
  const floorRingOn = (pen, x, age, from, to) => {
    if (age < 0 || age >= FLOOR_LIFE) return
    const rx = from / 2 + ((to - from) / 2) * out(age / FLOOR_LIFE)
    ellipseOn(pen, x, 85, rx, 0.24 * rx, FLOOR_KEYS[Math.floor(age / STEP)])
  }
  // A small puff of paper dust at his feet as he lands: round puffs going out either side and up, more on his front
  const PUFF_LIFE = 270
  const PUFFS = [[-1, 8, 3, 4], [-1, 13, 2, 4], [1, 5, 2, 0.4]]
  const puffOn = (c, x, age) => {
    if (age < 0 || age >= PUFF_LIFE) return
    const u = out(age / PUFF_LIFE)
    for (const [s, from, r0, go] of PUFFS) {
      const r = Math.round(r0 * (1 - (age / PUFF_LIFE) ** 1.5))
      const px = Math.round(x + s * (from + go * u))
      const py = Math.round(84 - r - 1.5 * u)
      if (r < 1) continue
      c.circ(px, py, r, "o")
      if (r > 1) c.circ(px, py, r - 1, "p")
      else c.rect(px, py, 1, 1, "p")
    }
  }
  // Dust kicked up round the other man's knees as they hit the floor: a flat open ring in ink greys going out
  const KNEE_X = (() => {
    const p = targetAt(HIT + 150)
    return inRoomAt(TARGET, [(p.near.knee[0] + p.far.knee[0]) / 2, 0])[0]
  })()
  const DUST_LIFE = 330
  const dustRingOn = (back, front, t) => {
    const age = t - HIT - 150
    if (age < 0 || age >= DUST_LIFE) return
    const k = Math.floor(age / STEP)
    const rx = 5 + 11 * out(age / DUST_LIFE)
    const light = k < 5 ? "J" : "Q"
    ellArc(front, KNEE_X, 85, rx, 0.3 * rx, 10, 170, k < 5 ? "H" : k < 8 ? "J" : "Q", k < 7 ? 2 : 1, "", light)
    ellArc(back, KNEE_X, 85, rx, 0.3 * rx, 195, 250, light)
    ellArc(back, KNEE_X, 85, rx, 0.3 * rx, 290, 345, light)
  }

  // Where he is drawn at t, 1 there and 0 elsewhere; with trunk true, body and legs only
  const shapeOf = (t, trunk = false) => manMask(casterPose(t), offsetAt(t), trunk ? { head: false, arms: false } : {})
  // Afterimages, under both men: his body and legs a frame back through the last of the dive, and one echo of his crouched legs at the spring
  const ECHO_GAP = 2
  const SPRING_ECHO = ["u", "u", "t", "m"]
  const grow = (into, m, r) => {
    for (let j = 0; j < m.length; j++) {
      if (!m[j]) continue
      const [x, y] = [j % 160, (j / 160) | 0]
      for (let b = Math.max(0, y - r); b <= Math.min(95, y + r); b++) into.fill(1, b * 160 + Math.max(0, x - r), b * 160 + Math.min(159, x + r) + 1)
    }
  }
  // the dive's echoes: only on its last frames, each born at one of DIVE_BIRTHS, his body and legs as they were a frame before; pale sky,
  // gone after 60 ms, none on the blow's frame; cut DIVE_GAP px of paper off him
  const DIVE_BIRTHS = [HIT - 2 * STEP, HIT - STEP]
  const DIVE_ECHO_KEYS = "ut"
  const DIVE_GAP = 1
  const diveEchoesOn = (pen, t) => {
    if (t >= HIT) return
    let taken = null
    for (const born of DIVE_BIRTHS) {
      const key = t < born ? "" : DIVE_ECHO_KEYS[Math.floor((t - born) / STEP)]
      if (!key) continue
      if (!taken) {
        taken = new Uint8Array(160 * 96)
        grow(taken, shapeOf(t), DIVE_GAP)
      }
      const was = shapeOf(born - STEP, true)
      for (let j = 0; j < was.length; j++) if (was[j] && !taken[j]) pen.put(j, key.charCodeAt(0))
    }
  }
  const CROUCH_AT = SPRING - 60
  const crouchLegs = (() => {
    const m = new Uint8Array(160 * 96)
    const [ox, oy] = offsetAt(CROUCH_AT)
    const { rect } = roomOf((x0, y0, x1, y1) => {
      for (let b = y0; b < y1; b++) m.fill(1, b * 160 + x0, b * 160 + x1)
    }, ox, oy)
    const lines = linesOf(posed({ ...LOW, down: 3, nearFoot: 19, farFoot: 4.5 }))
    for (const [cells, key] of [lines[1], lines[3]]) stroke({ rect }, cells, key)
    return m
  })()
  const springEchoOn = (pen, t) => {
    const k = Math.floor((t - SPRING - 120) / STEP)
    if (k < 0 || k >= SPRING_ECHO.length) return
    const taken = new Uint8Array(160 * 96)
    grow(taken, shapeOf(t), ECHO_GAP)
    for (let j = 0; j < crouchLegs.length; j++) if (crouchLegs[j] && !taken[j]) pen.put(j, SPRING_ECHO[k].charCodeAt(0))
  }
  const ghostsOn = (pen, t) => {
    springEchoOn(pen, t)
    diveEchoesOn(pen, t)
  }

  // The blow. On its frame, held by the freeze: a white core 6 px across with a navy rim and thick wedges all round, the one toward his head
  // short. Then, behind both men: a sky-blue burst of seven arms and two open arcs (to 25 px on his front, shorter and lower behind); in
  // front, wisps and sparks. Behind him it is in the deeper skies, no white, so his cream body stands out
  const TO_HEAD = Math.atan2(HEAD[1] - P[1], HEAD[0] - P[0]) / DEG
  const overHead = (a, len) => {
    const [ux, uy] = dirOf(a)
    const along = Math.max(0, Math.min(len, (HEAD[0] - P[0]) * ux + (HEAD[1] - P[1]) * uy))
    return Math.hypot(P[0] + ux * along - HEAD[0], P[1] + uy * along - HEAD[1]) < 6
  }
  const WEDGES = [[-150, 11], [-105, 10], [-60, 10], [-15, 12], [30, 12], [75, 10], [120, 11], [165, 12]].map(([a, len]) => [a, angGap(a, TO_HEAD) < 30 || overHead(a, len) ? 5 : len])
  const wedgeKeys = (keys) => (v) => keys[v < 0.35 ? 0 : v < 0.6 ? 1 : v < 0.85 ? 2 : 3]
  const RIMMED = { rim: 0.9, rimKey: "a" }
  const coreOn = (pen, x, y, r) => {
    const far = Math.ceil(r + 2)
    for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) {
      const d = Math.hypot(dx, dy)
      if (d <= r + 1.2) pen.px(x + dx, y + dy, d <= r - 0.4 ? "z" : d <= r + 0.3 ? "c" : "a")
    }
  }
  const STAR_ARMS = [[-150, 20], [178, 25], [145, 19], [112, 26], [78, 17], [40, 23], [8, 21]]
  const STAR = (() => {
    const cells = []
    const seen = new Map()
    const add = (a, b, f, e, key) => {
      if (!fits(a, b)) return
      const j = b * 160 + a
      if (seen.has(j)) {
        const n = seen.get(j)
        if (f < cells[n].f) Object.assign(cells[n], { f, e })
        if (RANK[key.charCodeAt(0)] > RANK[cells[n].code]) cells[n].code = key.charCodeAt(0)
        return
      }
      seen.set(j, cells.length)
      cells.push({ j, f, e, code: key.charCodeAt(0) })
    }
    for (const [way, reach] of STAR_ARMS) {
      const [tx, ty] = dirOf(way)
      for (let d = 0; d <= reach; d += 0.5) {
        const hw = Math.max(0.4, 3.2 * (1 - d / reach) ** 0.9)
        for (let w = -hw; w <= hw; w += 0.5) {
          const key = Math.abs(w) > hw - 0.8 ? "a" : Math.abs(w) < 0.5 && d < 0.75 * reach ? "c" : "e"
          add(Math.round(P[0] + tx * d - ty * w), Math.round(P[1] + ty * d + tx * w), d / reach, Math.abs(w) / hw, key)
        }
      }
    }
    return cells
  })()
  const STAR_REACH = [0, 0.6, 1, 1, 0.65, 0.3]
  // two open arcs, a long one on his front side and a shorter, lower one on his back, each as far out as its share of the reach
  const ARCS = [[26, 76, 1], [138, 38, 0.62]]
  const ARC_R = [0, 10, 14, 17.5, 20, 22, 23.5, 24.5, 25]
  const arcsOn = (pen, reach, wide, key, inner, rim, mids) => {
    for (const [mid, span, share] of mids) {
      const r = reach * share
      const steps = Math.max(4, Math.ceil(span * DEG * r * 1.6))
      for (let s = 0; s <= steps; s++) {
        const [cx, cy] = dirOf(mid - span / 2 + (span * s) / steps)
        for (let w = 0; w < wide + (rim ? 1 : 0); w++) {
          const x = P[0] + cx * (r + 1 - w)
          const y = P[1] + cy * (r + 1 - w)
          if (y > 86 || Math.hypot(x - HEAD[0], y - HEAD[1]) < 8) continue
          pen.px(x, y, rim && w === 0 ? rim : w === wide - (rim ? 0 : 1) ? inner : key)
        }
      }
    }
  }
  const blowBehind = (pen, t) => {
    const age = t - HIT
    if (age < STEP || age >= 300) return
    const k = Math.floor(age / STEP)
    if (k < 4) for (const [a, len] of WEDGES) wedgeOn(pen, P[0], P[1], a, len * [1, 1.3, 1.5, 1.6][k], 1.6 - 0.4 * k, [0, 0.4, 0.65, 0.85][k], wedgeKeys("ceei"), RIMMED)
    if (k < STAR_REACH.length) {
      const grow = STAR_REACH[k]
      const coreTo = k === STAR_REACH.length - 1 ? -0.26 : -1
      for (const s of STAR) {
        if (s.f <= 0) {
          if (s.f >= coreTo) pen.put(s.j, s.code)
          continue
        }
        const left = grow - s.f
        if (left < 0 || (left < 0.12 && s.e > left / 0.12)) continue
        pen.put(s.j, s.code)
      }
    }
    if (k < ARC_R.length) {
      const key = ["", "e", "e", "e", "e", "e", "u", "t", "m"][k]
      arcsOn(pen, ARC_R[k], k < 6 ? 2 : 1, key, k < 4 ? "c" : key, k < 5 ? "a" : k < 7 ? "i" : "", ARCS)
    }
  }
  const WISPS = [-160, 170, 132, 58, 14]
  const blowFront = (pen, t) => {
    const age = t - HIT
    if (age < 0 || age >= 420) return
    const k = Math.floor(age / STEP)
    if (k === 0) {
      const caster = shapeOf(HIT)
      const under = { px: (x, y, key) => (caster[Math.round(y) * 160 + Math.round(x)] ? 0 : pen.px(x, y, key)) }
      for (const [a, len] of WEDGES) wedgeOn(under, P[0], P[1], a, len, 1.8, 0, wedgeKeys("zcei"), RIMMED)
      coreOn(under, P[0], P[1], 2.8)
      return
    }
    if (k >= 2) {
      const w = seg(age, 60, 420)
      WISPS.forEach((way, n) => {
        const [ux, uy] = dirOf(way)
        const r = 11 + 16 * out(w) + (n % 2) * 3
        const x = P[0] + ux * r
        const y = P[1] + uy * r
        if (y < 86 && Math.hypot(x - HEAD[0], y - HEAD[1]) > 9) wispOn(pen, x, y, way + (n % 2 ? 25 : -25), 6 - 2 * w, n % 2 ? 2.5 : -2.5, w < 0.4 ? "e" : w < 0.7 ? "u" : "t", 0.6 * w)
      })
    }
  }

  // The turn: one open streak trailing from his feet on the way they swung round, an arc just out past his toes, thick at his feet, thin behind
  const STREAK_KEYS = [["e", "u"], ["e", "u"], ["u", "t"], ["t", "m"]]
  const STREAK_SPAN = [80, 62, 42, 24]
  const turnOn = (pen, t) => {
    const k = Math.floor((t - FACED) / STEP)
    if (k < 0 || k >= STREAK_KEYS.length) return
    const [ox, oy] = offsetAt(t)
    const p = casterPose(t)
    const [mx, my] = [p.waist[0] + ox, p.waist[1] + oy]
    const [tx, ty] = [p.near.toe[0] + ox - mx, p.near.toe[1] + oy - my]
    const lead = Math.atan2(ty, tx) / DEG - 6
    const r = Math.hypot(tx, ty) + 2
    const [key, pale] = STREAK_KEYS[k]
    const span = STREAK_SPAN[k]
    for (let a = lead - span; a <= lead; a += 1.5) {
      const v = (a - lead + span) / span
      const [ux, uy] = dirOf(a)
      pen.px(mx + ux * r, my + uy * r, v < 0.45 ? pale : key)
      if (v > 0.55 && k < 2) pen.px(mx + ux * (r - 1), my + uy * (r - 1), key)
    }
  }

  const N = TOTAL / STEP
  // Under both men: his afterimages, the blow's burst and arcs, the back of the dust ring
  fx("qg_ghosts", { ...BOX, ms: times(N, STEP) }, (c) => {
    const pen = keyRankedPen(RANK)
    ghostsOn(pen, c.t)
    blowBehind(pen, c.t)
    dustRingOn(pen, { px: () => 0 }, c.t)
    pen.done(c)
  })
  // What lies behind him: the steps' ripples, the ring on the floor where he springs, the puff where he lands
  fx("qg_back", { ...BOX, ms: times(N, STEP) }, (c) => {
    const pen = keyRankedPen(RANK)
    STEPS.forEach((at, k) => rippleOn(pen, SOLES[k][0], SOLES[k][1], c.t - at, [30, 30, 26][k], c.t))
    floorRingOn(pen, xAt(SPRING) + 1, c.t - SPRING, 22, 36)
    pen.done(c)
    puffOn(c, xAt(LAND) - 1, c.t - LAND)
  })
  const casterFrames = []
  for (let t = 0; t < TOTAL; t += STEP) {
    const said = shapeOf(t).includes(1) ? offsetAt(t).join() + drawnAs(casterPose(t)) : "off"
    const last = casterFrames[casterFrames.length - 1]
    if (last && last.said === said) last.ms += STEP
    else casterFrames.push({ t, said, ms: STEP })
  }
  anim("qg_caster", { ...BOX, loop: false, figure: true }, ...casterFrames.map(({ t, ms }) => frame({ ms }, (c) => {
    const [ox, oy] = offsetAt(t)
    man(roomOf((x0, y0, x1, y1, k) => c.rect(x0, y0, x1 - x0, y1 - y0, k), ox, oy), casterPose(t))
  })))
  fx("qg_front", { ...BOX, ms: times(N, STEP), hits: [{ frame: HIT / STEP, freeze: FREEZE, shake: { amp: 2, ms: 150 } }] }, (c) => {
    const pen = keyRankedPen(RANK)
    turnOn(pen, c.t)
    blowFront(pen, c.t)
    dustRingOn({ px: () => 0 }, pen, c.t)
    pen.done(c)
  })
  // sparks off the blow, out and down, white to sky to pale; grey dust off the floor where he springs, where his knees come down and where he lands
  const dust = (seed, at, x, n) => [-1, 1].map((s) => burst({ seed: seed + s, n, at, from: [x + 2 * s, 84], spread: [0, 2], angle: s < 0 ? [-170, -140] : [-40, -10], speed: [20, 55], drag: 2, gravity: 140, floor: [84, 86], life: [260, 420], draw: "dot", keys: "o", fade: 0.5 }))
  fx("qg_sparks", { ...BOX, ms: times(N, STEP) },
    burst({ seed: 31, n: 12, at: HIT + STEP, from: P, spread: [1, 3], angle: [-25, 200], speed: [100, 220], drag: 3, gravity: 160, life: [180, 340], draw: "streak", keys: "zce", fade: 0.5 }),
    ...dust(41, SPRING, xAt(SPRING), 4), ...dust(45, HIT + 150, KNEE_X, 3), ...dust(51, LAND, xAt(LAND), 3))
  // Its light on the paper, a light veil the paper answers and the men a little: under his feet, a short one at each step, the blow's the
  // biggest (none at the landing); none reaching the room's edges (the GIF's margin for the shake takes no veil)
  const keep = (lights, squash) => lights.map(([x, y, p, r, f]) => [x, y, p, Math.min(r, x - 6, 154 - x, (y - 6) * squash, (90 - y) * squash), ...(f ? [f] : [])]).filter((l) => l[2] > 0.02 && l[3] > 3)
  fx("qg_light", { ...BOX, ms: times(N, STEP) }, (c) => {
    const t = c.t
    const lights = []
    if (t >= CROUCH && t < SPRING + 90) lights.push([xAt(t) + 1, 80, t < SPRING ? 0.12 + 0.3 * seg(t, CROUCH, SPRING) : 0.5, 10])
    STEPS.forEach((at, k) => {
      const age = t - at
      if (age >= 0 && age < 150) lights.push([SOLES[k][0], SOLES[k][1], [0.75, 0.5, 0.32, 0.18, 0.08][Math.floor(age / STEP)], 12])
    })
    const age = t - HIT
    if (age >= 0 && age < 240) lights.push([P[0], P[1], [0.9, 1.2, 1, 0.75, 0.5, 0.28, 0.14, 0.06][Math.floor(age / STEP)], 20, 1.6])
    const kept = keep(lights, 1.2)
    if (kept.length) c.lights(kept, { ...FEW_STEPS, falloff: 1.3, squash: 1.2 })
  })
  const GLOW = { light: "#78c6ff", steps: { 1: 0.08, 2: 0.2, 3: 0.4, 4: 0.66 }, by: { pon: { gain: 1.3, add: 0.25, from: 0.2 }, S: { gain: 0.15 }, M: { gain: 0.4 }, k: { gain: 0.1 }, [DRAW_ORDER]: { gain: 0 } } }

  // He keeps his own colours on the struck frame
  anim("qinggong", { ...STAGE, tracks: ["paper",
    { asset: "qg_ghosts", ...SPOT },
    { asset: "_qg_look", ...TARGET, until: TURN_T }, { asset: "_qg_struck", ...TARGET, at: TURN_T, until: TOTAL },
    { asset: "qg_back", ...SPOT }, { asset: "qg_caster", ...SPOT }, { asset: "qg_front", ...SPOT }, { asset: "qg_sparks", ...SPOT },
    { asset: "qg_light", ...SPOT, veil: GLOW },
  ] })
}
