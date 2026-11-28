// A gathering and a bolt, in layers, on stickmen. The gathering closes in on his hands in waves until he thrusts it out; the bolt
// comes down thin, then strikes again and again on one channel.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal({ q: "#941815", r: "#c2261f", R: "#eb3c2b", L: "#f85e47", g: "#f88878", C: "#fde8d2", w: "#ffffff" }) // red, dark to light, for the gathering
pal({ a: "#16204f", c: "#2448a8", d: "#3f7be0", e: "#79b6ff", h: "#b8e0ff", i: "#e6f6ff" }) // blue, dark to light, then w, for the bolt
pal({ t: "#6f6a80", u: "#8f8aa0" }) // strengths of a veil of smoke
pal(LIGHT_KEYS) // of a light
const [RED, BLUE] = ["qrRLgCw", "acdehiw"]
const LEAD = 240 // both motions idle this long first

// ---- The gathering. He sets his feet with both hands before him
const RELEASE = 1280
const FIRE = RELEASE + 80 // his hands come 40 ms after his hips
const CHARGE_X = 62
const HOLD = { shift: -1.5, lean: -2, down: 2.5, nearHand: [9, 0], farHand: [9.5, 5.5], nearFoot: 18 }
const chargeAt = (t) => soft((t - LEAD - 120) / (RELEASE - LEAD - 120))
const trembling = []
for (let t = LEAD + 280, i = 0; t < RELEASE; t += 80, i++) {
  const [p, side] = [chargeAt(t), i % 2 ? 1 : -1]
  trembling.push([t, { ...HOLD, lean: -2 - 1.2 * p, down: 2.5 + 0.8 * p + side * 0.4 * p, shift: -1.5 + side * 0.5 * p, nearHand: [9, side * 0.7 * p], farHand: [9.5, 5.5 - side * 0.7 * p] }])
}
const THRUST = { nearHand: [11.5, 0], farHand: [11.5, 1.5], nearFoot: 20 }
const CHARGE_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)],
  [LEAD + 80, { shift: -0.5, lean: -0.5, down: 1, nearHand: [7, 6], farHand: [3, 8], nearFoot: 16.5, nearLift: 2 }], [LEAD + 200, HOLD], ...trembling,
  [RELEASE, { ...HOLD, shift: -1.5, lean: -3.5, down: 3.5 }], [RELEASE + 40, { ...THRUST, shift: 3, lean: 2, down: 2, nearLift: 1 }], [RELEASE + 120, { ...THRUST, shift: 3.5, lean: 4.5, down: 2 }], [RELEASE + 300, { ...THRUST, shift: 3, lean: 3, down: 2 }],
  [RELEASE + 440, { shift: 2, lean: 2, down: 1.5, nearHand: [8, 6], farHand: [-2, 9], nearFoot: 20 }], [RELEASE + 560, { shift: 0.5, nearHand: [7, 8], farHand: [-5, 9], nearFoot: 18, nearLift: 2.5 }], [RELEASE + 660, { nearFoot: 15 }], [RELEASE + 740, {}]]
const CHARGE_DONE = moves("_charge", CHARGE_KEYS)
// where his hands meet as the scene draws them (point: c.point, or a particle's from or to function's own)
const meetOf = (point, t) => {
  const [near, far] = [point("nearHand", t), point("farHand", t)]
  return near && far && [(near[0] + far[0]) / 2, (near[1] + far[1]) / 2]
}
// streaks closing in, as engine particles: born round where his hands meet and drawn in to them (a to that reads them), turning a
// little, dark far off and light near, a head and 6 px behind it.
const CLOSING = { from: (t, point) => meetOf(point, t), to: (t, point) => meetOf(point, t), ring: [16, 34], angle: [-100, 180], speed: 0, curl: 0.25, draw: "streak", long: 6, keys: "rrrrrrrrrRRRRRRRLLLLLLCCC", fade: 0.7, avoid: { head: 7 } }
const WAVES = [560, 800, 1010, 1180]
const FIRE_SPIKES = [[-6, 34], [-30, 16], [24, 18], [84, 14], [176, 10], [262, 15], [-62, 9], [54, 10]]
const gathering = (ramp) => (c) => {
  const t = c.t
  const met = meetOf(c.point, Math.min(t, FIRE))
  if (t > FIRE + 320 || !met) return
  if (t < FIRE) {
    const [cx, cy] = met
    const charge = chargeAt(t)
    let swell = 0
    for (const w of WAVES) {
      const u = (t - w) / 200
      if (u >= 1) swell = Math.max(swell, 1 - seg01((u - 1) * 200 / 120))
      if (u < 0 || u >= 1) continue
      const r = 30 * (1 - u * u) + 3
      for (let d = 0; d < 360; d += 4) {
        if (hash(Math.floor((d + w) / 40), w) < 0.3) continue
        const a = (d * Math.PI) / 180
        c.px(Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a) * 0.85), ramp[u < 0.4 ? 1 : u < 0.75 ? 2 : 4])
      }
    }
    if (charge > 0.45) {
      const seed = Math.floor(t / 80)
      for (let i = 0; i < 3; i++) {
        const a = 2 * Math.PI * hash(seed, i)
        const long = 5 + 12 * charge * hash(seed, i + 9)
        zapOn(c, jag([cx, cy], [cx + long * Math.cos(a), cy + long * Math.sin(a)], seed * 7 + i, 0.3, 3), [null, null, ramp[3 + (i % 2)]])
      }
    }
    const r = 1.5 + 5.5 * charge + 2 * swell + 0.5 * Math.sin(t * 0.04)
    const reach = Math.ceil(r) + 1
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        const d = Math.hypot(x, y) / r
        if (d > 1.15) continue
        const h = (1 - d * d) * (0.8 + 0.9 * charge + 0.5 * swell) + 0.25 * d * Math.sin(3 * Math.atan2(y, x) + t * 0.018 + d * 3)
        const n = h > 1.05 ? 6 : h > 0.72 ? 5 : h > 0.42 ? 4 : h > 0.15 ? 3 : h > -0.05 ? 2 : 0
        if (n) c.px(Math.round(cx) + x, Math.round(cy) + y, ramp[n])
      }
    }
    return
  }
  // it goes off forward: a core and long spikes, gone fast, and arcs of a ring
  const [cx, cy] = met
  const u = seg(t, FIRE, FIRE + 200)
  const size = out(u * 3.2) * (1 - seg(u, 0.45, 1))
  for (const [deg, long] of FIRE_SPIKES) {
    const [dx, dy] = dirOf(deg)
    const end = long * size
    for (let s = 0; s < end; s++) {
      const share = s / end
      const half = Math.max(1, Math.round((1 - share) * 2))
      c.rect(Math.round(cx + dx * s), Math.round(cy + dy * s - half / 2), half, half, ramp[share < 0.4 ? 6 : share < 0.7 ? 5 : 3])
    }
  }
  const core = (1 - seg(u, 0, 0.55)) * 9
  if (core > 1) {
    c.circ(Math.round(cx), Math.round(cy), core, ramp[4])
    c.circ(Math.round(cx), Math.round(cy), core * 0.72, ramp[6])
  }
  const v = seg(t, FIRE, FIRE + 300)
  if (v < 1) {
    const r = 6 + 26 * out(v)
    for (let d = 0; d < 360; d += 2) {
      if (hash(Math.floor((d + 14) / 46), 3) < 0.25 + 0.45 * v) continue
      const a = (d * Math.PI) / 180
      c.px(Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a) * 0.9), ramp[v < 0.3 ? 6 : v < 0.55 ? 4 : v < 0.8 ? 3 : 2])
    }
  }
}
const gatherLight = (c) => {
  const t = c.t
  const met = meetOf(c.point, Math.min(t, FIRE))
  if (!met) return
  const [cx, cy] = met
  const fired = t >= FIRE
  const beat = 1 + 0.12 * Math.sin(t * 0.03)
  const power = fired ? 1.1 * Math.exp(-(t - FIRE) / 110) * (1 - seg(t, FIRE + 240, FIRE + 400)) : (0.08 + 0.62 * chargeAt(t)) * beat
  const reach = fired ? 86 : 24 + 34 * chargeAt(t)
  c.lights([[cx, cy, power, reach]], { ...LIGHT_STEPS, falloff: 1.3 })
}
fx("gather_light", { ...BOX, ms: Array(Math.ceil((FIRE + 400) / 40)).fill(40) }, gatherLight)
const GATHER_MS = Array(Math.ceil((FIRE + 320) / 40)).fill(40)
const CHARGE_TOTAL = CHARGE_DONE + 240
fx("gather_fx", { ...BOX, ms: GATHER_MS, hits: [{ frame: FIRE / 40, shake: { amp: 2, ms: 200 } }] }, emit({ seed: 82, ...CLOSING, rate: [140, 100], at: LEAD + 60, until: 620, life: [280, 320] }),
  emit({ seed: 83, ...CLOSING, ring: [12, 22], rate: [100, 90], at: 620, until: 720, life: [280, 320] }),
  gathering(RED),
  burst({ seed: 81, n: 16, at: FIRE, from: (t, point) => meetOf(point, t), spread: [2, 2], angle: [-40, 40], speed: [70, 150], drag: 4.5, gravity: 50, life: [120, 300], draw: "streak", keys: "wCgLR" }))
anim("charge", { ...STAGE, tracks: ["room", { asset: "_charge", x: CHARGE_X, y: 84, until: CHARGE_DONE }, { asset: "_idle", x: CHARGE_X, y: 84, at: CHARGE_DONE, until: CHARGE_TOTAL }, { asset: "gather_light", ...SPOT, veil: lightOf("#ff7a5c") }, { asset: "gather_fx", ...SPOT }] })

// ---- The bolt. He raises his arm, charged, and brings it down: a thin leader, then the full stroke on the target, then fainter
// strokes on the same channel, then it breaks up. The room flashes with each stroke.
const CAST_X = 44
const TARGET_X = 112
const STRIKE = 640 // the leader starts, as his hand comes down
const STROKES = [[STRIKE + 80, 1], [STRIKE + 160, 0.35], [STRIKE + 240, 0.8], [STRIKE + 320, 0.3], [STRIKE + 400, 0.5], [STRIKE + 480, 0.2]]
const HIT = STRIKE + 80
const CAST_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)],
  [LEAD + 80, { shift: -0.5, lean: -1, down: 1, nearHand: [7, 2], farHand: [-7, 8] }], [LEAD + 180, { shift: -1, lean: -2, down: 1, nearHand: [2, -11.5], farHand: [-8, 7] }], [LEAD + 300, { shift: -1, lean: -2.5, down: 0.5, nearHand: [2, -11.5], farHand: [-8, 7] }],
  [STRIKE - 80, { shift: 0, lean: -1, down: 1, nearHand: [8, -8], farHand: [-8, 6], nearFoot: 17, nearLift: 2 }], [STRIKE - 40, { shift: 2.5, lean: 3, down: 2.5, nearHand: [10.5, 1], farHand: [-9, 3], nearFoot: 19 }], [STRIKE + 40, { shift: 3, lean: 4.5, down: 3.5, nearHand: [10, 3], farHand: [-9, 3], nearFoot: 19 }], [STRIKE + 180, { shift: 3, lean: 3, down: 2.5, nearHand: [11, -2], farHand: [-9, 4], nearFoot: 19 }], [STRIKE + 300, { shift: 2.5, lean: 2.5, down: 2, nearHand: [11, -1], farHand: [-9, 5], nearFoot: 19 }],
  [STRIKE + 460, { shift: 1.5, lean: 1, down: 1, nearHand: [8, 7], farHand: [-7, 8], nearFoot: 19 }], [STRIKE + 560, { shift: 0.5, nearFoot: 17, nearLift: 2.5, nearHand: [7, 9] }], [STRIKE + 640, {}]]
const CAST_DONE = moves("_cast", CAST_KEYS)
const castPose = motion(CAST_KEYS)
// he locks up, jolted with each stroke; then he sags, and comes back
const JOLT = (side, p) => ({ lean: -1.5 + side * 1.2 * p, shift: side * 0.8 * p, down: 0.5, nearHand: [9, -3 + side], farHand: [-9, -3 - side] })
const SHOCK_KEYS = [...idleLead(), [HIT - 40, idleHow(HIT - 40)], [HIT, { lean: -1.5 }], [HIT + 40, { ...JOLT(1, 1), lean: -4.5 }], [HIT + 80, JOLT(-1, 1)], [HIT + 120, JOLT(1, 1)], [HIT + 160, JOLT(-1, 1)], [HIT + 200, JOLT(1, 0.9)], [HIT + 240, JOLT(-1, 0.9)], [HIT + 280, JOLT(1, 0.7)], [HIT + 320, JOLT(-1, 0.7)], [HIT + 360, JOLT(1, 0.5)], [HIT + 400, JOLT(-1, 0.4)],
  [HIT + 500, { lean: 2, down: 4.5, chest: 1, nearHand: [6, 8], farHand: [-5, 9] }], [HIT + 720, { lean: 3.5, down: 6.5, chest: 2.5, nearHand: [5, 9], farHand: [-4, 9] }], [HIT + 980, { lean: 1.5, down: 3.5, chest: 1, nearHand: [6, 10], farHand: [-6, 10] }], [HIT + 1180, {}]]
const SHOCK_DONE = moves("_shock", SHOCK_KEYS, { face: -1, chestFirst: true })
const BOLT_TOTAL = Math.max(SHOCK_DONE, CAST_DONE) + 240
// the channel: from the top of the room to his head
const TOP = [TARGET_X + 14, 1]
const HEAD = [TARGET_X - 2, 50]
const channel = (fine) => jag(TOP, HEAD, 5, 0.26, 5, fine)
// the branches of a stroke: from a point on it, away and down
const branches = (pts, fine) => [[0.3, 1], [0.48, -1], [0.66, 1], [0.8, -1]].map(([share, side], i) => {
  const from = pts[Math.floor(share * (pts.length - 1))]
  const long = 12 + 12 * hash(fine, i)
  return jag(from, [from[0] + side * long, from[1] + long * (0.5 + 0.5 * hash(fine, i + 5))], fine * 3 + i, 0.3, 3)
})
const strokeAt = (t) => {
  for (let i = STROKES.length - 1; i >= 0; i--) if (t >= STROKES[i][0]) return { index: i, power: STROKES[i][1], age: t - STROKES[i][0] }
  return undefined
}
const bolting = (ramp) => (c) => {
  const t = c.t
  // his raised hand crackles
  if (t >= LEAD + 120 && t < STRIKE - 40) {
    const p = castPose(t)
    const [hx, hy] = [CAST_X - 28 + p.near.hand[0], 84 - 55 + p.near.hand[1]]
    const seed = Math.floor(t / 40)
    for (let i = 0; i < 3; i++) {
      const a = 2 * Math.PI * hash(seed, i)
      zapOn(c, jag([hx, hy], [hx + 8 * Math.cos(a), hy + 8 * Math.sin(a)], seed * 5 + i, 0.3, 2), [null, null, ramp[3 + (i % 3)]])
    }
    c.circ(hx, hy, 1.5, ramp[5])
  }
  // the leader comes down in steps
  if (t >= STRIKE && t < HIT) {
    const pts = channel(1)
    const share = (t - STRIKE + 40) / 80
    zapOn(c, pts.slice(0, Math.ceil(pts.length * share)), [null, ramp[1], ramp[3]])
  }
  const stroke = strokeAt(t)
  if (!stroke || t >= STRIKE + 640) return
  const pts = channel(stroke.index + 2)
  if (t >= STRIKE + 560) {
    pts.forEach((p, i) => {
      if (i > 0 && hash(i >> 2, 11) > 0.55 && t < STRIKE + 600) c.line(Math.round(pts[i - 1][0]), Math.round(pts[i - 1][1]), Math.round(p[0]), Math.round(p[1]), ramp[1])
    })
    return
  }
  if (stroke.power >= 0.7) {
    for (const b of branches(pts, stroke.index + 2)) zapOn(c, b, [null, ramp[2], ramp[4]])
    zapOn(c, pts, [ramp[2], ramp[4], ramp[6]])
  } else if (stroke.power >= 0.45) {
    for (const b of branches(pts, stroke.index + 2).slice(0, 2)) zapOn(c, b, [null, null, ramp[3]])
    zapOn(c, pts, [null, ramp[3], ramp[6]])
  } else {
    zapOn(c, pts, [null, null, ramp[2]])
  }
  // arcs along the floor from his feet
  if (t < HIT + 320) {
    const seed = Math.floor(t / 40)
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1
      const long = (10 + 14 * hash(seed, i)) * (1 - seg(t, HIT + 120, HIT + 320) * 0.7)
      const from = [TARGET_X + side * 3, 83]
      zapOn(c, jag(from, [from[0] + side * long, 84 + 4 * hash(seed, i + 7)], seed * 3 + i, 0.22, 3), [null, null, ramp[stroke.power > 0.6 ? 5 : 3]])
    }
  }
}
// where the channel runs, row by row, for the light
const rowsOf = (pts) => {
  const rows = new Array(BOX.h).fill(HEAD[0])
  for (const [x, y] of along(pts)) if (y >= 0 && y < BOX.h) rows[y] = x
  // smoothed, or the light shows the channel's corners as bands
  return rows.map((_, y) => {
    const near = rows.slice(Math.max(0, y - 12), y + 13)
    return near.reduce((sum, x) => sum + x, 0) / near.length
  })
}
const CHANNEL_ROWS = rowsOf(channel(2))
const boltLight = (c) => {
  const stroke = strokeAt(c.t)
  const leader = c.t >= STRIKE && c.t < HIT
  const power = (leader ? 0.2 + (c.t - STRIKE) / 400 : stroke ? stroke.power * (1.2 - stroke.age / 200) : 0) * (1 - seg(c.t, STRIKE + 480, STRIKE + 560))
  glowing(c, (x, y) => power * (0.16 + 0.84 * Math.max(0, 1 - Math.abs(x - CHANNEL_ROWS[y]) / 66) ** 1.5))
}
fx("bolt_light", { ...BOX, ms: [STRIKE, ...Array(Math.ceil(600 / 40)).fill(40)] }, boltLight)
// a scorch that stays a while, and smoke rising off him
fx("scorch", { ...BOX, ms: [...Array(30).fill(40)] }, (c) => {
  c.onFloor(85)
  c.ellipse(TARGET_X, 85, 13 + 2 * out(c.t / 200), 3, "t")
  c.ellipse(TARGET_X, 85, 7 + out(c.t / 200), 2, "u")
  c.fade(seg(c.t, 500, 1160))
}, emit({ seed: 91, rate: 12, at: 40, until: 760, from: [TARGET_X, 60], spread: [4, 8], angle: [-100, -80], speed: [10, 18], sway: 2, life: [300, 560], draw: "puff", size: [1, 3], keys: "ut", fade: 0.6 }))
fx("bolt_fx", { ...BOX, ms: [LEAD + 120, ...Array(Math.ceil((STRIKE + 640 - LEAD - 120) / 40)).fill(40)], hits: [{ frame: 1 + (HIT - LEAD - 120) / 40, shake: { amp: 3, ms: 240 } }] }, bolting(BLUE),
  burst({ seed: 92, n: 18, at: HIT, from: [TARGET_X, 80], spread: [4, 2], angle: [-165, -15], speed: [40, 130], drag: 2, gravity: 180, floor: 85, bounce: 0.3, life: [200, 520], draw: "dot", keys: "wihed" }))
const FLASHES = STROKES.flatMap(([t, power]) => [{ asset: "_shock", x: TARGET_X, y: 84, as: power >= 0.45 ? "w" : BLUE[3], show: [t, t + 40] }, { asset: "_shock", x: TARGET_X, y: 84, as: BLUE[power >= 0.45 ? 4 : 2], show: [t + 40, t + 80] }])
anim("bolt", { ...STAGE, tracks: ["room", { asset: "scorch", ...SPOT, at: HIT, veil: { mix: "#1a1620", steps: { t: 0.25, u: 0.5 } } },
    { asset: "_shock", x: TARGET_X, y: 84, until: SHOCK_DONE }, { asset: "_idle_left", x: TARGET_X, y: 84, at: SHOCK_DONE, until: BOLT_TOTAL }, ...FLASHES,
    { asset: "_cast", x: CAST_X, y: 84, until: CAST_DONE }, { asset: "_idle", x: CAST_X, y: 84, at: CAST_DONE, until: BOLT_TOTAL },
    { asset: "bolt_light", ...SPOT, veil: lightOf("#9cc8ff") }, { asset: "bolt_fx", ...SPOT }] })
