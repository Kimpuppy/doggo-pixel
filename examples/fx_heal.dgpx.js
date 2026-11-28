// A heal, in layers: a circle on the floor, a pillar of light, motes and rays rising behind and before him, and a landing. He
// opens his arms as bands pass over him; then a star at his chest, the circle going out, and the light dying away.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ w: "#ffffff" })
pal({ A: "#0e5236", B: "#178048", C: "#2cb566", D: "#62e088", E: "#a6f7b4", F: "#e4ffe8" }) // the effect, dark to light, then w
const RAMP = "ABCDEFw"
const OPEN = 160 // the circle opens
const RISE = 280 // the light comes up
const LAND = 1400 // it lands
const CIRCLE = 24 // how wide the circle gets
const TALL = 78 // how high the light gets

// he eases into it, opens his arms and looks up; held as it lands; then he lets them down
const MEND_KEYS = [[0, idleHow(0)], [80, idleHow(80)], [OPEN, idleHow(OPEN)],
  [360, { down: 0.8, nearHand: [7, 8.5], farHand: [-7, 8.5] }],
  [720, { down: 0, shift: 0.2, lean: -1, nearHand: [9.5, 3], farHand: [-9.5, 3] }],
  [1120, { down: -0.6, shift: 0.5, lean: -2.2, chest: -0.3, nearHand: [10.5, -1.5], farHand: [-10.5, -1.5] }],
  [LAND, { down: -0.8, shift: 0.9, lean: -3.4, chest: -0.7, nearHand: [10.5, -4], farHand: [-10.5, -4] }],
  [LAND + 200, { down: -0.5, shift: 0.6, lean: -2.2, chest: -0.3, nearHand: [10.5, -2], farHand: [-10.5, -2] }],
  [LAND + 460, { down: 0.6, lean: 0, nearHand: [8, 6], farHand: [-8, 6] }],
  [LAND + 660, {}]]
const MEND_DONE = moves("_mend", MEND_KEYS)
const mendPose = motion(MEND_KEYS)
const TOTAL = Math.max(MEND_DONE, LAND + 680) + 40

const MOTES = Array.from({ length: 64 }, (_, i) => ({
  born: RISE + 40 + (LAND + 200 - RISE) * hash(i, 1),
  life: 520 + 520 * hash(i, 2),
  angle: 2 * Math.PI * hash(i, 3),
  reach: 7 + 15 * hash(i, 4),
  speed: 0.045 + 0.04 * hash(i, 5),
  big: hash(i, 6) < 0.5,
}))
const RAYS = Array.from({ length: 12 }, (_, i) => ({
  born: RISE + (LAND - RISE - 100) * (i + hash(i, 11)) / 12,
  x: 80 + (hash(i, 12) - 0.5) * 30,
  long: 5 + 6 * hash(i, 13),
  speed: 0.1 + 0.06 * hash(i, 14),
  near: hash(i, 15) < 0.5,
}))
const circleSize = (t) => CIRCLE * out((t - OPEN) / 320)
const circleLeft = (t) => 1 - seg(t, LAND + 60, LAND + 420)
function circle(c) {
  const t = c.t
  if (t < OPEN) return
  const left = circleLeft(t)
  if (left > 0) {
    const r = circleSize(t) * (1 + 0.08 * (1 - left))
    floorRing(c, 80, 85, r, r * 0.27, RAMP[left > 0.5 ? 4 : left > 0.25 ? 2 : 1])
    floorRing(c, 80, 85, r * 0.68, r * 0.68 * 0.27, RAMP[left > 0.5 ? 3 : 1], 0.6, t * 0.09)
    if (left > 0.4) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 2 * Math.PI + t * 0.0014
        const [x, y] = [Math.round(80 + r * Math.cos(a)), Math.round(85 + r * 0.27 * Math.sin(a))]
        c.rect(x, y - 2, 1, 3, RAMP[5])
      }
    }
  }
  // as it lands the circle goes out as a wave
  const u = seg(t, LAND, LAND + 340)
  if (u > 0 && u < 1) {
    const r = CIRCLE + 40 * out(u)
    floorRing(c, 80, 85, r, Math.min(9, r * 0.27), RAMP[u < 0.3 ? 6 : u < 0.6 ? 4 : 2], u < 0.3 ? 1 : 1.1 - u)
  }
}
const columnTop = (t) => 86 - TALL * out((t - RISE) / 420)
function pillar(c) {
  const t = c.t
  if (t < RISE) return
  const going = seg(t, LAND + 60, LAND + 340)
  if (going >= 1) return
  const top = columnTop(t)
  const swell = t >= LAND ? 1 + 1.2 * Math.exp(-(t - LAND) / 90) : 1
  for (let y = Math.max(1, Math.ceil(top)); y <= 85; y++) {
    const h = (86 - y) / TALL
    const beat = 1 + 0.2 * noise(y / 6 + 40, (t - (86 - y) * 3) / 2400, 12, 4)
    const half = 3.4 * (1 - 0.72 * h) * beat * swell * (1 - going) * soft((y - top + 1) / 12)
    if (half < 0.4) continue
    c.rect(Math.round(80 - half), y, Math.round(2 * half) + 1, 1, RAMP[3 + (y % 2 && half < 1.2 ? 1 : 0)])
    if (half > 1) c.rect(Math.round(80 - half + 1), y, Math.round(2 * half) - 1, 1, RAMP[5])
    if (half > 2.1) c.rect(Math.round(80 - half + 2), y, Math.round(2 * half) - 3, 1, RAMP[6])
  }
}
function motes(c, near) {
  const t = c.t
  for (let i = 0; i < MOTES.length; i++) {
    const m = MOTES[i]
    const u = (t - m.born) / m.life
    if (u <= 0 || u >= 1) continue
    const a = m.angle + (t - m.born) * 0.0028
    if (Math.sin(a) > 0 !== near) continue
    const x = Math.round(80 + m.reach * (1 - 0.25 * u) * Math.cos(a))
    const y = Math.round(85 + m.reach * 0.27 * Math.sin(a) - m.speed * (t - m.born))
    const key = RAMP[u < 0.55 ? 5 : u < 0.8 ? 4 : 2]
    if (y < 2) continue
    c.px(x, y, key)
    if (m.big && u < 0.8 && hash(i, Math.floor(t / 80)) < 0.55) {
      c.px(x, y, RAMP[6])
      c.px(x - 1, y, key)
      c.px(x + 1, y, key)
      c.px(x, y - 1, key)
      c.px(x, y + 1, key)
    }
  }
}
function rays(c, near) {
  const t = c.t
  for (const r of RAYS) {
    if (r.near !== near) continue
    const age = t - r.born
    const u = age / 420
    if (u <= 0 || u >= 1) continue
    const head = 84 - r.speed * age
    c.line(Math.round(r.x), Math.round(head), Math.round(r.x), Math.round(head + r.long * (1 - 0.5 * u)), RAMP[u < 0.4 ? 4 : u < 0.7 ? 3 : 2])
  }
}
// where it lands: his chest
const CHEST_AT = (t) => {
  const { neck } = mendPose(t)
  return [80 - 28 + neck[0], 84 - 55 + neck[1] + 2]
}
function star(c) {
  const u = seg(c.t, LAND, LAND + 240)
  if (u <= 0 || u >= 1) return
  const [x, y] = CHEST_AT(LAND)
  const size = Math.sin(Math.PI * out(u * 1.2) ** 0.8)
  const long = Math.round(26 * size)
  const short = Math.round(8 * size)
  if (long < 2) return
  c.rect(x - long, y, long * 2 + 1, 1, RAMP[5])
  c.rect(x, y - long, 1, long * 2 + 1, RAMP[5])
  c.rect(x - long / 2, y - 1, long + 1, 3, RAMP[4])
  c.rect(x - 1, y - long / 2, 3, long + 1, RAMP[4])
  for (let i = 1; i <= short; i++) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.px(x + a * i, y + b * i, RAMP[4])
  c.circ(x, y, 4 * size, RAMP[6])
}
// the light: a column with a grain that runs up it, a wide glow, the floor round the circle, and a flash as it lands.
const WIDE = Array.from({ length: 160 * 96 }, (_, k) => Math.max(0, 1 - Math.hypot((k % 160) - 80, (Math.floor(k / 160) - 66) * 0.8) / 70) ** 1.3)
const BLOOM = (() => {
  const [sx, sy] = CHEST_AT(LAND)
  return Array.from({ length: 160 * 96 }, (_, k) => Math.max(0, 1 - Math.hypot((k % 160) - sx, Math.floor(k / 160) - sy) / 76) ** 1.4)
})()
// The column's grain is the kit's noise() at (x + 64) / 3 with 8 cells and seed 1
const GRAIN_I = Array.from({ length: 160 }, (_, x) => Math.floor((x + 64) / 3))
const GRAIN_U = Array.from({ length: 160 }, (_, x) => soft((x + 64) / 3 - GRAIN_I[x]))
const GRAIN_H = Array.from({ length: 8 * 80 }, (_, k) => hash((k % 80) + 131, Math.floor(k / 80) + 977))
const lightAt = (t) => {
  const grown = out((t - RISE) / 420)
  const gone = 1 - seg(t, LAND + 100, LAND + 620)
  const top = columnTop(t)
  const power = (1 + 0.06 * Math.sin(t * 0.013)) * gone
  const flash = t >= LAND ? 1.1 * Math.exp(-(t - LAND) / 130) : 0
  const opening = soft((t - OPEN + 40) / 240)
  const ring = circleSize(t) + 8
  const glow = 0.26 * power * grown
  const lit = 0.7 * opening * gone
  // asked for a row at a time: what a row shares is worked out as it starts
  let row = -1
  let width = 0
  let rowPower = 0
  let rowSoft = 0
  let w = 0
  let b0 = 0
  let b1 = 0
  return (x, y) => {
    if (y !== row) {
      row = y
      const h = (86 - y) / TALL
      width = 21 * (1 - 0.3 * h)
      rowPower = Math.max(0, 1 - h) ** 0.45
      rowSoft = soft((y - top) / 16)
      const tau = ((t - (86 - y) * 3) / 2400) * 8
      const j = Math.floor(tau)
      w = soft(tau - j)
      b0 = (((j % 8) + 8) % 8) * 80
      b1 = ((((j + 1) % 8) + 8) % 8) * 80
    }
    let v = 0
    const across = Math.abs(x - 80) / width
    if (across < 1 && y <= 88 && y >= top) {
      const i = GRAIN_I[x]
      const u = GRAIN_U[x]
      const h00 = GRAIN_H[b0 + i]
      const h01 = GRAIN_H[b1 + i]
      const p = h00 + (GRAIN_H[b0 + i + 1] - h00) * u
      const q = h01 + (GRAIN_H[b1 + i + 1] - h01) * u
      const grain = 0.35 + 0.9 * (p + (q - p) * w)
      v = (1 - across ** 4) * grain * rowPower * rowSoft * power
    }
    const wide = glow * WIDE[y * 160 + x]
    if (wide > v) v = wide
    if (y >= 80) {
      const floor = lit * Math.max(0, 1 - Math.hypot((x - 80) / ring, (y - 85) / 7))
      if (floor > v) v = floor
    }
    return flash ? v + flash * BLOOM[y * 160 + x] : v + 0
  }
}
const LIGHT_LATER = Math.ceil((LAND + 660 - OPEN) / 40)
fx("heal_light", { ...BOX, ms: [OPEN, ...Array(LIGHT_LATER).fill(40)] }, (c) => glowing(c, lightAt(c.t)))
const FX_LATER = Math.ceil((LAND + 680 - OPEN) / 40)
fx("heal_fx", { ...BOX, ms: [OPEN, ...Array(FX_LATER).fill(40)] },
  behind({ above: 85 }, (c) => circle(c)),
  behind((c) => { pillar(c); rays(c, false); motes(c, false) }),
  scan("_mend", 80, 84, { keys: RAMP.slice(2, 6), rows: 22, ms: 420, at: 560, rim: RAMP[4] }),
  scan("_mend", 80, 84, { keys: RAMP.slice(2, 6), rows: 22, ms: 420, at: 980, rim: RAMP[4] }),
  (c) => { rays(c, true); motes(c, true); star(c) },
  burst({ seed: 21, n: 16, at: LAND, from: CHEST_AT(LAND), spread: [2, 2], angle: [-180, 180], speed: [30, 90], drag: 3, gravity: -30, life: [260, 560], draw: "cross", keys: RAMP[6] + RAMP[5] + RAMP[4] + RAMP[3] }))
anim("heal", { ...STAGE, tracks: ["room", { asset: "heal_fx", ...SPOT, only: "behind" },
  { asset: "_mend", ...SPOT, until: MEND_DONE }, { asset: "_idle", ...SPOT, at: MEND_DONE, until: TOTAL },
  { asset: "_mend", ...SPOT, as: RAMP[6], show: [LAND, LAND + 40] }, { asset: "_mend", ...SPOT, as: RAMP[4], show: [LAND + 40, LAND + 80] },
  { asset: "heal_light", ...SPOT, veil: lightOf("#9cf7b4", RAMP) }, { asset: "heal_fx", ...SPOT, only: "front" }] })
