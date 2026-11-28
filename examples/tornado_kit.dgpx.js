// What the tornado examples share: the funnel's shape through its life, the winding bands, a nearer-wins layer, and how he calls
// it up. Includes stickman and fx_kit.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")

// Where it stands, how high it reaches, and its radius at its foot and at its crown
const FUNNEL = { x: 112, ground: 85, high: 76, foot: 3, crown: 24 }
// it starts to stir on the floor; it rises; it has risen; it starts to go; it is gone
const [STIR_AT, RISE_AT, RISEN, FADE_AT, FUNNEL_GONE] = [320, 480, 1040, 2400, 2880]
const FUNNEL_SPIN = 0.011 // radians a ms its bands go round
const TWIST = 0.16 // radians a px its bands wind as they go up
const FUNNEL_TILT = 0.18 // how far below its middle its near side shows (seen a little from above)
const FUNNEL_FX_MS = FUNNEL_GONE - STIR_AT

const risenAt = (t) => soft((t - RISE_AT) / (RISEN - RISE_AT))
const goneAt = (t) => seg(t, FADE_AT, FUNNEL_GONE)
// Its middle at a height: leans and sways more toward its top; its foot wanders a little
function middleAt(up, t) {
  const s = up / FUNNEL.high
  return FUNNEL.x + 2 * Math.sin(t * 0.0021) + 6 * s * Math.sin(t * 0.0032 - s * 2.4) + 3 * s * s
}
// Its radius at a height: narrow at the foot, flaring to the crown, most at the very top; thin as it rises, swells, thins as it
// goes
function radiusAt(up, t) {
  const s = Math.max(0, up) / FUNNEL.high
  return (FUNNEL.foot + (FUNNEL.crown - FUNNEL.foot) * s ** 1.6 + 6 * soft((s - 0.82) / 0.18)) * (0.55 + 0.45 * risenAt(t)) * (1 - 0.55 * goneAt(t))
}
// The heights it covers: from its foot (which lifts off the floor as it goes) up to as high as it has risen
function heightsAt(t) {
  return [FUNNEL.high * 0.55 * goneAt(t) ** 1.2, FUNNEL.high * risenAt(t)]
}
// A band winding round it, at a height: its screen position and nearness (1 in front, -1 behind)
function bandAt(phase, up, t) {
  const a = phase + up * TWIST - t * FUNNEL_SPIN
  const r = radiusAt(up, t)
  const near = Math.sin(a)
  return [middleAt(up, t) + r * Math.cos(a), FUNNEL.ground - up + r * FUNNEL_TILT * near, near]
}
// A point on a ring round it, at a height and an angle, size times its radius out: screen position and nearness
function roundAt(a, up, size, t) {
  const r = radiusAt(up, t) * size
  return [middleAt(up, t) + r * Math.cos(a), FUNNEL.ground - up + r * FUNNEL_TILT * Math.sin(a), Math.sin(a)]
}
// Each screen row it covers: [y, middle, radius, height up]
function rowsOf(t) {
  const [low, high] = heightsAt(t)
  const rows = []
  for (let up = Math.ceil(low); up <= high; up++) rows.push([FUNNEL.ground - up, middleAt(up, t), radiusAt(up, t), up])
  return rows
}

// A layer where the nearer wins and the later wins a tie; nearness runs -1 behind to 1 in front, more for what is drawn over all
const depthLayer = () => ranked(true)
// A stretch of band from a to b, as thick as its keys: a key per row from the one above its line down (null for none)
function strand(put, a, b, keys, near) {
  // within a px the end is next to the start
  if (Math.abs(b[0] - a[0]) <= 1 && Math.abs(b[1] - a[1]) <= 1) return strandAt(put, Math.round(b[0]), Math.round(b[1]), keys, near)
  const cells = along([a, b])
  for (let c = 0; c < cells.length; c++) strandAt(put, cells[c][0], cells[c][1], keys, near)
}
function strandAt(put, x, y, keys, near) {
  for (let i = 0; i < keys.length; i++) if (keys[i]) put(x, y + i - 1, keys[i], i === 1 ? near : near - 0.01)
}
// How far it has stirred at t, eased: from STIR_AT to `extra` ms past RISE_AT
const stirAt = (t, extra = 200) => soft((t - STIR_AT) / (RISE_AT - STIR_AT + extra))
// Its body on a pen, row by row: thicker toward its sides by `wall` [base, gain, power] of how far out a px is, in stripes
// winding with its bands by `stripe` [base, gain]
function funnelBody(pen, t, { ramp, wall, stripe, marks, keys = "xyz" }) {
  const [w0, w1, w2] = wall
  const [s0, s1] = stripe
  const [m0, m1, m2] = marks
  const [k0, k1, k2] = keys
  const strength = 1 - goneAt(t)
  const high = heightsAt(t)[1]
  for (const [y, middle, r, up] of rowsOf(t)) {
    const top = seg01((up - (high - ramp)) / ramp)
    for (let x = Math.floor(middle - r); x <= Math.ceil(middle + r); x++) {
      const side = (x - middle) / Math.max(1, r)
      if (Math.abs(side) > 1) continue
      const a = Math.asin(side) + up * TWIST - t * FUNNEL_SPIN
      const v = strength * (w0 + w1 * Math.abs(side) ** w2) * (s0 + s1 * Math.sin(3 * a)) * (1 - top * (0.6 + 0.8 * smooth(x / 3, t / 200, 63))) - (ditherAt(x, y) - 0.5) * 0.18
      if (v > m2) pen.px(x, y, k2)
      else if (v > m1) pen.px(x, y, k1)
      else if (v > m0) pen.px(x, y, k0)
    }
  }
}
// Bands winding up it, each { phase, twist, size } of its radius; shownAt(k, up, top) says where one shows, keysAt(p, up) gives
// its keys
function windOn(put, list, t, shownAt, keysAt) {
  const gone = goneAt(t)
  const [low, high] = heightsAt(t)
  list.forEach((band, k) => {
    let prev = null
    for (let up = low; up <= high; up += 0.5) {
      const p = roundAt(band.phase + up * band.twist - t * FUNNEL_SPIN, up, band.size, t)
      const top = seg01((up - (high - 10)) / 10)
      const shown = shownAt(k, up, top)
      if (prev && shown && !(gone > 0 && ditherAt(Math.round(p[0]) & 255, Math.round(p[1]) & 255) < gone)) strand(put, prev, p, keysAt(p, up), p[2])
      prev = p
    }
  })
}

// How he calls it up: he steps out, holds his near hand low toward where it stirs, lifts it as it rises, then lowers it and steps
// back
const CAST_AT = { x: 40, y: 84 }
// near arm almost straight, down and out toward where it stirs, below his waist (points at the floor)
const FUNNEL_LOW = { down: 1.5, lean: 1.5, shift: 1, nearFoot: 18, farFoot: 8, nearHand: [8.5, 8], farHand: [6, 4] }
const FUNNEL_HELD = { down: 1, shift: 0.5, nearFoot: 18, farFoot: 8, nearHand: [9.5, -6], farHand: [7, 1] }
const CAST_KEYS = [[0, idleHow(0)], [160, idleHow(160)],
  [STIR_AT, { down: 1, lean: 1, shift: 0.5, nearFoot: 16.5, nearLift: 2.5, nearHand: [7.5, 8.5], farHand: [6, 5] }],
  [RISE_AT - LAG, FUNNEL_LOW], [RISEN, FUNNEL_HELD],
  [RISEN + 300, { ...FUNNEL_HELD, nearHand: [9, -7] }], [RISEN + 600, { ...FUNNEL_HELD, nearHand: [10, -5] }], [RISEN + 900, { ...FUNNEL_HELD, nearHand: [9, -7] }], [RISEN + 1200, FUNNEL_HELD],
  [FADE_AT + 200, { ...FUNNEL_LOW, down: 1.2, lean: 0.5, nearHand: [8, 3], farHand: [6, 5] }],
  [FUNNEL_GONE + 80, { down: 0.8, shift: 0.3, nearFoot: 16.5, nearLift: 2.5, farFoot: 8, nearHand: [6.5, 8], farHand: [2, 9] }],
  [FUNNEL_GONE + 280, {}]]
const FUNNEL_CAST = held(FUNNEL_GONE + 280 + LAG + 40, 40, motion(CAST_KEYS))
fx("_conjure", { ...MAN_BOX, ms: FUNNEL_CAST.map((f) => f.ms), next: "_idle", figure: true, points: pointsOf(FUNNEL_CAST.map((f) => f.pose)) }, (c) => man(c, FUNNEL_CAST[c.frame].pose))
const CAST_FOR = FUNNEL_CAST.slice(0, -1).reduce((sum, f) => sum + f.ms, 0)
const SCENE_END = Math.max(CAST_FOR, FUNNEL_GONE) + 80
// the room, him calling it up and then his Idle, for a scene's tracks to go on from
const CASTING = ["room", { asset: "_conjure", ...CAST_AT, until: CAST_FOR }, { asset: "_idle", ...CAST_AT, at: CAST_FOR, until: SCENE_END }]
