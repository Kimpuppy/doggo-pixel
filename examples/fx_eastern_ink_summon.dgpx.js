// A dragon drawn with a brush: he lays its body in the air in one stroke from its head to its dry tail, then its horn, jaw, fins
// and whiskers; its eye stays empty until he dots it, and then it lives. It sways, rears, flies up and round and dives head first
// into the floor, pouring itself in; the splash throws drops and a mist of wash, a pool spreads, and the ink dries away.
format(1)
include("eastern_kit.dgpx.js")

const STEP = 40
const CASTER = { x: 24, y: 84 }
// He raises his hand from RAISE; the body is laid from DRAW to DRAWN, then the head's parts and the fins one after another until
// DONE; he dots its eye at EYE; it lives, sways and rears
const [RAISE, DRAW, DRAWN, DONE, EYE, CHARGE] = [240, 440, 920, 1240, 1360, 1760]
const FLY = 560 // from setting off to its head reaching the floor, faster and faster
const HIT = CHARGE + FLY
const POUR = 320
// its snout is 12 px ahead of its head and touches the floor a frame before the head does: the floor answers from then
const TOUCH = HIT - STEP

// Its way: a line through these points, the body as drawn (tail to head)
function spline(pts, per = 10) {
  const outPts = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]]
    for (let k = 0; k < per; k++) {
      const u = k / per
      const [a, b, c, d] = [-0.5 * u ** 3 + u * u - 0.5 * u, 1.5 * u ** 3 - 2.5 * u * u + 1, -1.5 * u ** 3 + 2 * u * u + 0.5 * u, 0.5 * u ** 3 - 0.5 * u * u]
      outPts.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]])
    }
  }
  outPts.push(pts[pts.length - 1])
  return outPts
}
const BODY_PTS = [[40, 20], [46, 34], [56, 46], [70, 50], [82, 42], [86, 28], [92, 21], [100, 16], [110, 14]]
const FLIGHT_PTS = [[120, 14], [130, 18], [136, 30], [134, 48], [129, 66], [125, 84], [124, 100], [124, 260]]
const WAY = pathOf(spline([...BODY_PTS, ...FLIGHT_PTS]))
const SPACING = WAY[0].long / (WAY.length - 1) // px between its points
// where its head is as drawn, the point of its way nearest the last of the body's points: the body is all of the way before it
const HEAD_I = WAY.reduce((best, q, i) => (Math.hypot(q.x - 110, q.y - 14) < Math.hypot(WAY[best].x - 110, WAY[best].y - 14) ? i : best), 0)
const BODY_LONG = HEAD_I * SPACING
const FLOOR_ROW = 85
const FLOOR_I = WAY.findIndex((q, i) => i > HEAD_I && q.y >= FLOOR_ROW)
const DIVE = (FLOOR_I - HEAD_I) * SPACING // from its head as drawn to the floor
const IMPACT = [Math.round(WAY[FLOOR_I].x), FLOOR_ROW]
// how far along the way its head has gone at t: still until CHARGE, faster and faster to the floor
const headAt = (t) => (t < HIT ? BODY_LONG + DIVE * seg(t, CHARGE, HIT) ** 1.7 : BODY_LONG + DIVE + (BODY_LONG + 6) * seg(t, HIT, HIT + POUR))

// How far it sways from its way, at t: none as drawn
const swayAt = (t) => 3.4 * seg(t, EYE, EYE + 160) * (1 - 0.4 * seg(t, CHARGE, CHARGE + 200))
// It rears before it goes: its front lifts and draws back, and drops as it sets off
const rearAt = (t) => 6 * soft(seg(t, EYE + 120, CHARGE - 40)) * (1 - seg(t, CHARGE - 40, CHARGE + 80))
// Its body at t, from its head (s 0) to its tail (1), as a path for brushOn: each point where it is on its way, swayed and reared
function bodyAt(t) {
  const head = Math.round(headAt(t) / SPACING)
  const n = HEAD_I
  const sway = swayAt(t)
  const rear = rearAt(t)
  const path = []
  for (let k = 0; k <= n; k++) {
    const q = WAY[Math.max(0, head - k)]
    const s = k / n
    const off = sway * Math.sin((2 * Math.PI * k * SPACING) / 46 - t * 0.012) * Math.min(1, s * 6)
    const lift = rear * (1 - soft(s / 0.4))
    path.push({ x: q.x - q.ty * off - lift * 0.4, y: q.y + q.tx * off - lift, s, tx: -q.tx, ty: -q.ty, long: BODY_LONG })
  }
  return path
}
// Its width from its head: a narrow neck behind its head, so that the head reads apart from it, its chest thickest
const WIDE = (s) => (s < 0.2 ? 6 + 7 * soft(s / 0.2) : 13 - 3 * seg01((s - 0.2) / 0.3)) * (1 - seg01((s - 0.55) / 0.45)) ** 0.6

// Its head's parts, from where its head is and the way it faces with `up` to its top: [when it is drawn, points from the head as
// [along, up], width at its start, at its end, tone]
const PART_MS = 60
const PARTS = [
  [DRAWN, [[1, 3.5], [-4, 7], [-10, 9]], 2.6, 0.5, 0],
  [DRAWN + 60, [[5, -2.4], [8, -3.6], [11.5, -4.6]], 2.6, 1, 0],
  [DONE - 100, [[12.5, 0.4], [10, -4], [4, -7.5], [-4, -7.5]], 1.3, 0.4, 2],
  [DONE - 60, [[12.5, 2], [11, 6.5], [6, 9.5], [-2, 10.5]], 1.3, 0.4, 2],
]
// its skull and its snout, as [along, up, half its length, half its height] round the middle of each, ahead of the neck; the eye
const SKULL = [[4, 0.6, 6.2, 4.3], [10, 1, 3.6, 2.3], [5, 3.4, 2.4, 1.6]]
const EYE_AT = [5.6, 1.8]
// Fins down its back at these shares of its length, each laid after the jaw
const FINS = [0.14, 0.22, 0.3, 0.38, 0.46, 0.54, 0.62, 0.7]
const FIN_AT = (i) => DRAWN + 120 + i * 20

// Where its head is at t and the way it faces, as at(along, up)
function headFrame(h) {
  const [dx, dy] = [-h.tx, -h.ty]
  const [ux, uy] = dx >= 0 ? [dy, -dx] : [-dy, dx]
  return { dx, dy, at: (a, b) => [h.x + dx * a + ux * b, h.y + dy * a + uy * b] }
}
// The dragon at t on an ink pen: a pale wash where it has flown, its body as far as the brush has laid it with a wash under it
// and a paler belly, its head and parts while its head is out of the floor, its fins, and its eye, empty until he dots it.
function dragonOn(pen, t) {
  if (t < DRAW) return
  const whole = bodyAt(t)
  const body = whole.filter((p) => p.y < FLOOR_ROW)
  const laid = soft(seg(t, DRAW, DRAWN))
  const { at } = headFrame(whole[0])
  const headOut = whole[0].y < FLOOR_ROW + 14
  const above = { px: (x, y, key, through) => y < FLOOR_ROW - 0.5 && pen.px(x, y, key, through) }
  // its eye is left empty, a hole of 3 by 3 px in all of it, until he dots it
  const [ex, ey] = at(...EYE_AT).map(Math.round)
  if (ey < FLOOR_ROW) pen.hole(ex, ey, 1.5)
  // where it has flown, the way behind its tail, a pale wash in broken strands, gone first where it passed first
  const tail = headAt(t) - BODY_LONG
  if (tail > 2) {
    const trail = []
    for (let u = tail; u > Math.max(0, tail - 34); u -= SPACING) {
      const q = WAY[Math.round(u / SPACING)]
      if (q.y < FLOOR_ROW) trail.push({ x: q.x, y: q.y, s: (tail - u) / 34, tx: -q.tx, ty: -q.ty, long: 34 })
    }
    if (trail.length > 1) brushOn(pen, trail, { wide: (s) => 3.5 * (1 - s), dry: 0.05, age: seg(t, HIT - 120, HIT + 160), along: 0.8, seed: 29, tone: 4 })
  }
  if (body.length) {
    // once its head has gone in, the stroke starts where it comes out of the floor
    const from = Math.max(0.001, body[0].s)
    brushOn(pen, body, { wide: (s) => WIDE(s) * 1.35 + 2, head: laid, from, dry: 0.7, seed: 19, tone: 4 })
    const high = body.filter((p) => p.y < FLOOR_ROW - 3)
    const low = body.filter((p) => p.y >= FLOOR_ROW - 3)
    if (high.length) brushOn(pen, high, { wide: WIDE, head: laid, from: Math.max(0.001, high[0].s), dry: 0.45, belly: 0.4, bleed: t < DONE ? 1.5 * seg(t, DRAW + 100, DRAWN) : 0, seed: 9 })
    if (low.length > 1) brushOn(pen, low, { wide: WIDE, head: laid, from: Math.max(0.001, low[0].s), dry: 0.45, seed: 9, tone: 2 })
  }
  if (headOut) {
    for (const [ca, cb, ha, hb] of SKULL) {
      for (let b = -hb; b <= hb; b += 0.5) {
        for (let a = -ha; a <= ha; a += 0.5) if ((a / ha) ** 2 + (b / hb) ** 2 <= 1) above.px(...at(ca + a, cb + b), "K")
      }
    }
    if (t >= EYE) above.px(ex, ey, "K", true)
    for (const [when, pts, from, to, tone] of PARTS) {
      if (t < when) continue
      const path = pathOf(pts.map(([a, b]) => at(a, b)))
      brushOn(above, path, { wide: (s) => from + (to - from) * s, head: seg(t, when, when + PART_MS), dry: 0.7, seed: 30 + when, tone })
    }
  }
  for (const [i, share] of FINS.entries()) {
    if (t < FIN_AT(i)) continue
    const p = whole[Math.round(share * (whole.length - 1))]
    if (p.s > laid || p.y >= FLOOR_ROW - 1) continue
    const [nx, ny] = -p.tx >= 0 ? [-p.ty, p.tx] : [p.ty, -p.tx]
    const w = WIDE(p.s) / 2
    const root = [p.x + nx * w, p.y + ny * w]
    const tip = [root[0] + nx * 4 + p.tx * 3.5, root[1] + ny * 4 + p.ty * 3.5]
    brushOn(pen, pathOf([root, tip]), { wide: (s) => 2.6 * (1 - s), head: seg(t, FIN_AT(i), FIN_AT(i) + 60), dry: 1, seed: 50 + i })
  }
}

// The scene, in a block: its names are its own, and dgpx_list stays within its budget
{
  const EYE_SPOT = headFrame(bodyAt(EYE)[0]).at(...EYE_AT).map(Math.round)
  const BURST_EDGE = edgeOf(61, 0.3)
  // As he dots it, ink bursts round its head, darkest in its middle, going paler from its edge in over three frames
  function eyeOn(pen, t) {
    if (t >= EYE && t < EYE + 160) {
      const r = 6 + 8 * out(seg(t, EYE, EYE + 60))
      const steps = Math.floor(seg(t, EYE + 40, EYE + 160) * 3)
      for (let b = -16; b <= 16; b++) {
        for (let a = -16; a <= 16; a++) {
          const d = blotDepth(a, b, r, BURST_EDGE)
          if (d < 1) pen.px(EYE_SPOT[0] + a, EYE_SPOT[1] + b, paler(d < 0.4 ? "D" : d < 0.7 ? "G" : "H", steps + (d >= 0.7 ? 1 : 0)))
        }
      }
    }
    const u = seg(t, EYE + 40, EYE + 440)
    if (u > 0 && u < 1) {
      const r = 5 + 20 * out(u)
      for (let deg = 0; deg < 360; deg += 2) {
        if (hash(Math.floor(deg / 40), 5) < 0.1 + 0.6 * u) continue
        const [cx, cy] = dirOf(deg)
        pen.px(EYE_SPOT[0] + cx * r, EYE_SPOT[1] + cy * r, u < 0.35 ? "H" : u < 0.7 ? "J" : "Q")
      }
    }
  }

  // What it leaves where it dives: a splash flung up as its head goes in and splashing on while it pours in, a pool spreading on
  // the floor with no rim, darkest in its middle, rings of wash running out
  const CROWN = [[-152, 15, -14], [-128, 24, -12], [-104, 30, -6], [-80, 28, 6], [-56, 22, 12], [-32, 14, 14]].map(([deg, long, bend]) => {
    const [ax, ay] = dirOf(deg)
    const [bx, by] = dirOf(deg + bend)
    return pathOf([IMPACT, [IMPACT[0] + ax * long * 0.5, IMPACT[1] - 1 + ay * long * 0.5], [IMPACT[0] + bx * long, IMPACT[1] - 1 + by * long]])
  })
  const POOL_EDGE = edgeOf(71, 0.25)
  function diveOn(pen, t) {
    const since = t - TOUCH
    if (since < 0) return
    const dry = Math.floor(seg(since, POUR + 190, POUR + 790) * 6)
    const r = 5 + 22 * out(seg(since, 0, POUR + 240))
    pen.onFloor(FLOOR_ROW)
    for (let b = -Math.ceil(r * 0.45); b <= Math.ceil(r * 0.45); b++) {
      for (let a = -Math.ceil(r * 1.5); a <= Math.ceil(r * 1.5); a++) {
        const d = blotDepth(a, b / 0.32, r, POOL_EDGE)
        const key = d < 0.45 ? "D" : d < 0.72 ? "G" : d < 0.9 ? "H" : d < 1.04 ? "J" : d < 1.18 ? "Q" : ""
        if (key) pen.px(IMPACT[0] + a, IMPACT[1] + b, paler(key, dry))
      }
    }
    const up = out(seg(since, 30, 170))
    for (const [i, arm] of CROWN.entries()) brushOn(pen, arm, { wide: (s) => 4 * (1 - s) ** 0.8 + 0.5, head: up, dry: 0.45, age: seg(since, 160, 380), along: 0.6, seed: 90 + i })
    if (since > 0 && since < POUR + STEP) {
      const f = Math.floor(since / STEP)
      splashOn(pen, IMPACT[0], IMPACT[1] - 1, 2.5, [0, 1, 2, 3, 4].map((k) => [-160 + 140 * hash(f, k), 7 + 9 * hash(k, f + 3)]), "G", 80 + f)
    }
    for (const [k, start] of [0, 160].entries()) {
      const u = seg(since, start, start + 480)
      if (u <= 0 || u >= 1) continue
      const rx = 14 + 50 * out(u)
      const key = u < 0.35 ? "H" : u < 0.7 ? "J" : "Q"
      for (let deg = 0; deg < 360; deg += 1) {
        if (hash(Math.floor((deg + 13 * k) / 30), 9 + k) < 0.15 + 0.6 * u) continue
        const [cx, cy] = dirOf(deg)
        pen.px(IMPACT[0] + cx * rx, IMPACT[1] + cy * rx * 0.24, key)
        if (cy > 0.2) pen.px(IMPACT[0] + cx * rx, IMPACT[1] + 1 + cy * rx * 0.24, key)
      }
    }
  }

  const TOTAL = HIT + POUR + 1000
  fx("dragon_ink", { ...BOX, ms: times(TOTAL / STEP, STEP) }, (c) => {
    const pen = inkPen()
    diveOn(pen, c.t)
    dragonOn(pen, c.t)
    eyeOn(pen, c.t)
    pen.done(c)
  })
  // Drops thrown up from the splash and off it as it pours in, falling to spot the floor and drying away
  fx("dive_drops", { ...BOX, ms: times(TOTAL / STEP, STEP) },
    burst({ seed: 81, n: 26, at: TOUCH, from: IMPACT, spread: [4, 1], angle: [-168, -12], speed: [80, 220], drag: 1, gravity: 320, floor: [84, 90], life: [560, 940], draw: "density", size: [3.4, 2.2], keys: "JGK", marks: [0.2, 0.45, 0.75], rough: 0.12, fade: 0.5 }),
    burst({ seed: 84, n: 12, at: HIT + 160, from: IMPACT, spread: [4, 1], angle: [-160, -20], speed: [60, 160], drag: 1, gravity: 320, floor: [84, 90], life: [500, 800], draw: "density", size: [2.8, 1.8], keys: "JGK", marks: [0.2, 0.45, 0.75], rough: 0.12, fade: 0.5 }),
    burst({ seed: 82, n: 16, at: HIT + 60, from: [IMPACT[0], IMPACT[1] - 5], spread: [10, 3], angle: [-130, -50], speed: [8, 42], drag: 1.5, gravity: -14, life: [720, 1100], draw: "density", size: [4, 9], keys: "QJ", marks: [0.32, 0.66], lit: "Q", rough: 0.4, fade: 0.55 }))
  // Fine spray off the splash, drawn plain: it carries the dive's freeze and shake, as a veil's track brings no hits
  fx("dive_spray", { ...BOX, ms: times(TOTAL / STEP, STEP), hits: [{ frame: HIT / STEP, freeze: 60, shake: { amp: 2, ms: 260 } }] },
    burst({ seed: 83, n: 34, at: TOUCH, from: IMPACT, spread: [4, 1], angle: [-170, -10], speed: [90, 240], drag: 3, gravity: 200, life: [140, 340], draw: "dot", keys: "KDG", fade: 0.5 }),
    emit({ seed: 85, rate: 60, at: HIT + 40, until: HIT + POUR, from: IMPACT, spread: [3, 1], angle: [-160, -20], speed: [70, 180], drag: 3, gravity: 220, life: [120, 260], draw: "dot", keys: "KDG", fade: 0.5 }))

  // He raises his near hand toward where its head will be and points it along as the brush lays the body, so that it reads as his
  // drawing
  const shoulder = [CASTER.x + 2.5, 59]
  const pointAt = ([x, y], reach = 11.5) => {
    const a = Math.atan2(y - shoulder[1], x - shoulder[0])
    return [Math.cos(a) * reach, Math.sin(a) * reach]
  }
  const STANCE = { down: 1, lean: 1, shift: 0.5, nearFoot: 18, farFoot: 8, farHand: [5, 7] }
  const brushPoint = (t) => {
    const body = bodyAt(DRAWN)
    return body[Math.round(soft(seg(t, DRAW, DRAWN)) * (body.length - 1))]
  }
  const CAST_KEYS = [...idleLead(), [RAISE, idleHow(RAISE)],
    [DRAW - 40, { ...STANCE, nearHand: pointAt([110, 14]) }],
    ...[0, 1, 2, 3, 4, 5, 6].map((k) => {
      const t = DRAW + ((DRAWN - DRAW) * k) / 6
      const p = brushPoint(t)
      return [t, { ...STANCE, nearHand: pointAt([p.x, p.y]) }]
    }),
    [DONE, { ...STANCE, nearHand: pointAt([100, 20], 10) }],
    [EYE - 60, { ...STANCE, lean: 0, nearHand: [5, -3] }], [EYE, { ...STANCE, lean: 2, shift: 1, nearHand: pointAt(EYE_SPOT) }],
    [CHARGE - 40, { ...STANCE, lean: 1.5, shift: 1, nearHand: pointAt(EYE_SPOT, 11) }],
    [CHARGE + 200, { ...STANCE, lean: 3, shift: 2, nearFoot: 20, nearHand: pointAt(IMPACT) }],
    [HIT + 80, { ...STANCE, lean: -1.5, shift: 0.5, down: 2, nearFoot: 20, nearHand: pointAt(IMPACT, 10.5) }],
    [HIT + POUR + 120, { down: 0.8, shift: 0.3, nearFoot: 17, nearLift: 2, nearHand: [7, 7], farHand: [3, 9] }], [HIT + POUR + 320, {}]]
  const CAST_DONE = moves("_caster", CAST_KEYS)

  anim("ink_summon", { ...STAGE, tracks: ["paper",
    { asset: "_caster", ...CASTER, until: CAST_DONE }, { asset: "_idle", ...CASTER, at: CAST_DONE, until: TOTAL },
    { asset: "dragon_ink", ...SPOT, veil: WASH }, { asset: "dive_drops", ...SPOT, veil: WASH }, { asset: "dive_spray", ...SPOT },
  ] })
}
