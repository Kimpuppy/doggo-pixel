// A shock from a stamp, in layers: spikes, a dome of light, floor waves, cracks, dust and stones. One fx with its two sides as tracks,
// his body between; a wave is cut at its floor row so its far half goes behind his legs.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ w: "#ffffff" })
pal({ q: "#941815", r: "#c2261f", R: "#eb3c2b", L: "#f85e47", g: "#f88878", C: "#fde8d2" }) // the effect, dark to light, then w
pal({ d: "#1e1a2c" })
pal({ t: "#6f6a80", u: "#8f8aa0", v: "#afaac0" }) // strengths of the dust
const RAMP = "qrRLgCw"
const AT = 320 // his foot lands (ms)
const GROUND = 85
// His weight goes onto his far foot, his near knee comes up, and he stamps
const STOMP_KEYS = [[0, {}], [100, { shift: -2, lean: -1, down: 0.5, nearHand: [7, 8], farHand: [-7, 8] }], [220, { shift: -3, lean: -2, nearFoot: 16, nearLift: 7, nearHand: [8, 4], farHand: [-8, 5] }], [280, { shift: -2, lean: -2, nearFoot: 16, nearLift: 8, nearHand: [8, 3], farHand: [-8, 4] }], [320, { shift: 1, lean: 1, down: 3.5, nearFoot: 19, nearHand: [7, 9], farHand: [-7, 9] }], [380, { shift: 1, lean: 2, down: 4.5, nearFoot: 19, nearHand: [8, 7], farHand: [-8, 7] }], [520, { shift: 0.5, lean: 1, down: 2.5, nearFoot: 19 }], [660, { down: 0.8, nearFoot: 19 }], [740, { nearFoot: 17, nearLift: 2 }], [820, {}]]
const STAMPED = moves("_stomp", STOMP_KEYS)
const FOOT = [85, 84] // about where his near foot lands; what goes out goes from here

const CROWN = [[-84, 42], [-100, 40], [-62, 36], [-120, 34], [-42, 28], [-140, 28], [-24, 20], [-158, 20], [-10, 12], [-171, 13]]
function crown(c, age) {
  const size = out(age / 50) * (1 - seg(age, 60, 170))
  for (const [deg, long] of CROWN) {
    const l = long * size
    if (l >= 2) spike(c, FOOT[0], FOOT[1], deg, l, [RAMP[6], RAMP[5], RAMP[4], RAMP[3]])
  }
}
// A wave, hot at its head: rings behind the head, darker and thinner
function wave(c, age, reach, ms, seed) {
  const u = age / ms
  if (u <= 0 || u >= 1) return
  const r = 6 + reach * out(u)
  const flat = (x) => Math.min(9, x * 0.24)
  const gap = seg(u, 0.35, 1)
  const steps = Math.ceil(2 * Math.PI * r)
  const head = RAMP[u < 0.22 ? 6 : u < 0.45 ? 5 : u < 0.7 ? 4 : 3]
  const rows = [[0, head], [-2.5, RAMP[u < 0.45 ? 4 : 3]], [-5.5, RAMP[u < 0.7 ? 2 : 1]]]
  rows.forEach(([back, key], row) => {
    if (u > 0.62 && row > 0) return
    const rx = r + back
    if (rx <= 2) return
    for (let i = 0; i < steps; i++) {
      const deg = (i / steps) * 360
      if (hash(Math.floor((deg + seed * 7) / 22), seed) < gap) continue
      const a = (deg * Math.PI) / 180
      const [x, y] = [Math.round(FOOT[0] + rx * Math.cos(a)), Math.round(GROUND + flat(rx) * Math.sin(a))]
      if (x < 0 || x > 159) continue
      c.px(x, y, key)
      if (row === 0 && Math.sin(a) > 0.1 && u < 0.55) c.px(x, y + 1, key)
    }
  })
}
// The dome: an arc over him, swelling, and broken as it goes
function dome(c, age) {
  const u = age / 240
  if (u <= 0 || u >= 1) return
  const rx = 8 + 44 * out(u)
  const ry = rx * 0.82
  const steps = Math.ceil(Math.PI * rx * 1.3)
  for (let i = 0; i <= steps; i++) {
    const deg = 180 + (i / steps) * 180
    if (hash(Math.floor(deg / 14), 8) < seg(u, 0.25, 1)) continue
    const a = (deg * Math.PI) / 180
    const [x, y] = [Math.round(FOOT[0] + rx * Math.cos(a)), Math.round(GROUND + ry * Math.sin(a))]
    c.px(x, y, RAMP[u < 0.3 ? 6 : u < 0.6 ? 4 : 3])
    if (u < 0.55) c.px(x, y + 1, RAMP[u < 0.3 ? 4 : 2])
  }
}
const CRACKS = [[-46, 90, 3], [-30, 93, 5], [-16, 90, 9], [14, 90, 2], [30, 94, 6], [46, 90, 4], [-58, 87, 7], [58, 87, 8]].map(([dx, y, seed]) => jag([FOOT[0], 87], [FOOT[0] + dx, y], seed, 0.1, 3).map(([x, v]) => [x, Math.max(86, Math.min(94, v))]))
function cracks(c, age) {
  if (age < 0 || age > 780) return
  const key = age < 280 ? RAMP[3] : age < 420 ? RAMP[1] : "d"
  const grown = out(age / 90)
  const left = 1 - seg(age, 500, 780)
  CRACKS.forEach((pts, i) => {
    const n = Math.ceil(pts.length * grown * left)
    for (let k = 1; k < n; k++) c.line(Math.round(pts[k - 1][0]), Math.round(pts[k - 1][1]), Math.round(pts[k][0]), Math.round(pts[k][1]), key)
  })
}
const FX_MS = [AT, ...Array(11).fill(40), 80, ...Array(6).fill(40)]
const DUST_MS = [AT, ...Array(22).fill(40)]
const DUST_MIX = { mix: "#a89a88", steps: { t: 0.25, u: 0.42, v: 0.62 } }
fx("ring_fx", { ...BOX, ms: FX_MS },
  behind((c) => { if (c.t >= AT) { crown(c, c.t - AT + 40); dome(c, c.t - AT + 40) } }),
  behind({ above: GROUND }, (c) => { if (c.t >= AT) { wave(c, c.t - AT + 40, 74, 520, 1); wave(c, c.t - AT - 50, 50, 460, 2) } }),
  (c) => {
    if (c.t < AT) return
    const age = c.t - AT + 40
    cracks(c, age)
    if (age < 110) {
      c.ellipse(FOOT[0], GROUND, 13 * out(age / 40), 3, RAMP[age < 50 ? 5 : 3])
      c.ellipse(FOOT[0], GROUND, 8 * out(age / 40), 2, RAMP[6])
    }
  })
// Stones and sparks, over him, and the shake: a plain track, as a track with only brings no hits
fx("ring_sparks", { ...BOX, ms: [AT, ...Array(18).fill(40)], hits: [{ frame: 1, shake: { amp: 3, ms: 240 } }] },
  burst({ seed: 41, n: 14, at: AT - 40, from: [FOOT[0], GROUND - 1], spread: [8, 1], angle: [-155, -25], speed: [70, 190], drag: 1, gravity: 340, floor: 87, bounce: 0.3, life: [320, 760], draw: "chunk", keys: "bl" }),
  burst({ seed: 42, n: 18, at: AT - 40, from: [FOOT[0], GROUND - 1], spread: [6, 1], angle: [-165, -15], speed: [90, 230], drag: 3, gravity: 200, life: [160, 400], draw: "streak", keys: RAMP[6] + RAMP[5] + RAMP[4] + RAMP[3] }))
anim("ring", { ...STAGE, tracks: ["room", { asset: "ring_dust", ...SPOT, veil: DUST_MIX }, { asset: "ring_fx", ...SPOT, only: "behind" },
  { asset: "_stomp", ...SPOT, until: STAMPED }, { asset: "_idle", ...SPOT, at: STAMPED, until: AT + (DUST_MS.length - 1) * 40 },
  { asset: "ring_light", ...SPOT, veil: fewLightOf("#ff7a5c", RAMP) }, { asset: "ring_fx", ...SPOT, only: "front" }, { asset: "ring_sparks", ...SPOT }] })
// The dust rolling out with the wave, as one density: fast along the floor both ways, a few thrown up over the stamp, all thinning together
const DUST = { join: "dust", draw: "density", keys: "tu", marks: [0.3, 0.6], lit: "v", rough: 0.35, drag: 3.5, at: AT, life: [520, 780], fade: 0.4 }
// Along the floor, each way in three bands of speed, so that the dust stays one band from his foot out.
const ROLLING = { ...DUST, flat: 0.75, gravity: -21, n: 4 }
const ROLL_BANDS = [[[16, 80], [10, 16]], [[60, 150], [9, 14]], [[120, 210], [9, 13]]]
fx("ring_dust", { ...BOX, ms: DUST_MS },
  ...ROLL_BANDS.flatMap(([speed, end], i) => [
    burst({ ...ROLLING, seed: 61 + i, from: [FOOT[0] + 3, GROUND - 3], angle: [-8, 0], speed, size: [4, end] }),
    burst({ ...ROLLING, seed: 71 + i, from: [FOOT[0] - 3, GROUND - 3], angle: [180, 188], speed, size: [4, end] }),
  ]),
  burst({ ...DUST, seed: 81, n: 6, from: [FOOT[0], GROUND - 4], angle: [-165, -15], speed: [22, 48], gravity: -26, size: [3, [7, 12]] }),
  burst({ ...DUST, seed: 82, n: 3, at: AT + 40, from: [FOOT[0], GROUND - 3], spread: [8, 0], angle: [-100, -80], speed: [0, 10], flat: 0.7, gravity: -7, size: [4, 11], life: 720, fade: 0.42 }))
// the light: a flash low on the floor, and what the wave and dome throw on the wall
fx("ring_light", { ...BOX, ms: [AT, ...Array(12).fill(40)] }, (c) => {
  if (c.t < AT) return
  const age = c.t - AT + 40
  const power = 1.15 * Math.exp(-age / 150) * (1 - seg(age, 340, 520))
  const r = 6 + 62 * out(age / 480)
  const domeLeft = 1 - seg(age, 0, 240)
  const rd = 8 + 44 * out(age / 240)
  glowingFew(c, (x, y) => {
    const low = Math.max(0, 1 - Math.hypot(x - FOOT[0], (y - GROUND) * 1.5) / 92) ** 1.4
    const front = Math.max(0, 1 - Math.abs(Math.abs(x - FOOT[0]) - r) / 22) * Math.max(0, 1 - (GROUND - y) / 34) * Math.max(0, 1 - age / 460) * 0.6
    const d = Math.hypot((x - FOOT[0]) / rd, (y - GROUND) / (rd * 0.82))
    const inside = y <= GROUND && d < 1 ? domeLeft * (0.3 + 0.7 * d ** 3) * 0.7 : 0
    return power * low + front + inside
  })
})
