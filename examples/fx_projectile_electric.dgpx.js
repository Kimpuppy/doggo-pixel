// An electric orb: lightning winds in to his palm and an orb forms, crackling; he thrusts it out and it flies across the room,
// strikes the other man's chest and discharges into him in seven weakening pulses; sparks fly and a scorch fades. He rocks back.
format(1)
include("projectile_kit.dgpx.js")
pal({ a: "#1c1240", c: "#3a2a8c", d: "#6248d6", e: "#9a7eff", h: "#c8b8ff", i: "#ece6ff", W: "#ffffff" }) // the lightning, dark to light
pal({ t: "#6f6a80", u: "#8f8aa0" }) // the smoke's steps, as its picture looks alone
pal(LIGHT_KEYS) // the light's steps
const RAMP = "acdehiW"

const FLY = 280
const { HIT, handAt, flightAt, struckPose, play } = shot(FLY, [null, null])
// SHOT_GATHER and FORMED come from the kit
const GROUND = 85
const END = HIT + 1840
const AT = flightAt(HIT) // where it strikes
// his palm (palmPoint) and the flight are the kit's
const chargeAt = (t) => seg(t, SHOT_GATHER, FORMED) ** 0.8
const beatOf = (t) => Math.floor(t / SHOT_STEP)
const ORB_R = 5.5 // in his hand when whole, and in flight

// An orb of radius r: a swirl of light inside a ball, brightest at its middle, its rim turning; it flickers in size
function orbOn(pen, cx, cy, r, t, hot) {
  const rr = r * (0.92 + 0.16 * hash(beatOf(t), 9))
  const reach = Math.ceil(rr) + 1
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      const d = Math.sqrt(x * x + y * y) / rr
      if (d > 1.15) continue
      const ang = Math.atan2(y, x)
      const h = (1 - d * d) * (0.9 + 0.5 * hot) + 0.28 * d * Math.sin(3 * ang + t * 0.022 + d * 3)
      let n = h > 1.05 ? 6 : h > 0.75 ? 5 : h > 0.45 ? 4 : h > 0.18 ? 3 : h > -0.04 ? 2 : 0
      if (n && d > 0.95) n = Math.min(n, 2)
      const turn = (((ang - t * 0.02) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
      if (rr > 2.5 && d > 0.3 && d < 0.62 && turn < 1.1) n = 4
      if (n) pen.px(Math.round(cx) + x, Math.round(cy) + y, RAMP[n])
    }
  }
}
// Arcs leaping off an orb, new each frame, at angles from `from` over `span` radians (all round by default)
function arcsOff(pen, cx, cy, r, t, n, long, from = 0, span = 2 * Math.PI) {
  const beat = beatOf(t)
  for (let i = 0; i < n; i++) {
    const a = from + span * hash(beat, i * 3 + 1)
    const far = r + long * (0.5 + 0.5 * hash(beat, i * 3 + 2))
    zapOn(pen, jag([cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8], [cx + Math.cos(a) * far, cy + Math.sin(a) * far], beat * 7 + i, 0.34, 3), [null, i % 2 ? "d" : null, i % 2 ? "h" : "e"])
  }
}

// Streaks closing in on his palm, more and sooner as it gathers, dark far off and light near
const STREAKS = Array.from({ length: 16 }, (_, i) => {
  const share = i / 16
  const life = 260 - 80 * share
  return { born: SHOT_GATHER + (FORMED - SHOT_GATHER - life) * share ** 0.8, life, from: 14 + 8 * hash(i, 1), angle: Math.PI * (-0.4 + 0.85 * hash(i, 2)), turn: 1.2 + 0.6 * hash(i, 3) }
})
// The go-off from his hand: short spikes forward, a core, and a broken ring
const LEAVE_SPIKES = [[-4, 14], [-34, 8], [28, 9], [-70, 5], [64, 6]]
// Sparks it sheds along its flight, falling
const SHED = Array.from({ length: 14 }, (_, i) => ({ born: LAUNCH + 40 + (FLY - 40) * ((i + hash(i, 70)) / 14), dx: -3 + 6 * hash(i, 71), dy: -3 + 6 * hash(i, 72), life: 140 + 160 * hash(i, 73) }))

// What gathers and flies
fx("volt_fx", { ...BOX, ms: times((HIT + 80) / SHOT_STEP, SHOT_STEP) }, (c) => {
  const t = c.t
  const pen = canvas()
  if (t >= SHOT_GATHER && t < LAUNCH && palmPoint(c, t)) {
    const [px, py] = palmPoint(c, t)
    const charge = chargeAt(t)
    for (const s of STREAKS) {
      const u = (t - s.born) / s.life
      if (u <= 0 || u >= 1) continue
      const at = (v) => [px + s.from * (1 - v) ** 1.6 * Math.cos(s.angle + s.turn * v * v), py + s.from * (1 - v) ** 1.6 * Math.sin(s.angle + s.turn * v * v) * 0.85]
      const cells = along([at(Math.max(0, u - 0.22 * (1 - u))), at(u)])
      cells.forEach(([x, y], k) => pen.px(x, y, RAMP[k === cells.length - 1 ? (u > 0.6 ? 6 : 5) : u < 0.4 ? 3 : 4]))
    }
    pen.px(Math.round(px), Math.round(py), "W")
    const since = t - FORMED
    const r = 1 + (ORB_R - 1) * charge + (since < 0 ? 0 : since < 40 ? 1.2 : since < 80 ? 0.6 : 0.3 * Math.sin(since / 50) ** 2)
    if (charge > 0.35) arcsOff(pen, px, py, r, t, since >= 0 ? 4 : 3, 4 + 6 * charge, -0.45 * Math.PI, 0.9 * Math.PI)
    orbOn(pen, px, py, r, t, charge)
    if (since >= 0 && since < 80) {
      const u = since / 80
      const ring = 8 + 6 * u
      for (let d = 0; d < 360; d += 6) {
        if (hash(Math.floor((d + 11) / 40), 13) < 0.25 + 0.4 * u) continue
        const a = (d * Math.PI) / 180
        pen.px(Math.round(px + ring * Math.cos(a)), Math.round(py + ring * Math.sin(a) * 0.9), RAMP[u < 0.5 ? 6 : 4])
      }
    }
  }
  // the go-off from his hand, three frames
  if (t >= LAUNCH && t < LAUNCH + 120 && palmPoint(c, LAUNCH)) {
    const [px, py] = palmPoint(c, LAUNCH)
    const u = (t - LAUNCH) / 120
    const size = out(u * 3) * (1 - seg01((u - 0.4) / 0.6))
    for (const [deg, long] of LEAVE_SPIKES) {
      const [dx, dy] = dirOf(deg)
      for (let s = 2; s < long * size + 2; s++) pen.px(Math.round(px + 2 + dx * s), Math.round(py + dy * s), RAMP[s < 4 ? 6 : s < 7 ? 5 : 3])
    }
    const r = 4 + 9 * out(u)
    for (let d = 0; d < 360; d += 6) {
      if (hash(Math.floor((d + 20) / 48), 5) < 0.3 + 0.5 * u) continue
      const a = (d * Math.PI) / 180
      pen.px(Math.round(px + 2 + r * Math.cos(a)), Math.round(py + r * Math.sin(a) * 0.9), RAMP[u < 0.4 ? 5 : 3])
    }
  }
  // sparks shed along its flight, falling
  for (const s of SHED) {
    const age = t - s.born
    if (age < 0 || age >= s.life || Math.floor(age / 40) % 3 === 2) continue
    const [x0, y0] = flightAt(s.born)
    pen.px(Math.round(x0 - 4 + s.dx), Math.round(y0 + s.dy + age * 0.04), RAMP[age < s.life / 2 ? 5 : 3])
  }
  // in flight: a jagged afterglow, arcs off the orb, and the orb itself
  if (t >= LAUNCH && t < HIT) {
    const [x, y] = flightAt(t)
    if (t - LAUNCH >= 80) {
      const pts = jag(flightAt(Math.max(LAUNCH + 40, t - 120)), [x - 5, y], beatOf(t) * 13, 0.3, 4)
      const cells = along(pts)
      cells.forEach(([cx0, cy0], k) => {
        const near = k / Math.max(1, cells.length - 1)
        if (near > 0.6) {
          pen.px(cx0, cy0 - 1, "e")
          pen.px(cx0, cy0, "i")
        } else pen.px(cx0, cy0, near > 0.3 ? "e" : "d")
      })
    }
    arcsOff(pen, x, y, ORB_R, t, 3, 8)
    orbOn(pen, x, y, ORB_R, t, 1)
  }
  pen.done(c)
})

// The burst and the discharge: a star and a ring where it strikes; then pulses of current through him, fewer and fainter as it
// spends itself
// [ms after it strikes, how strong]
const PULSES = [[40, 1], [160, 0.75], [320, 0.55], [520, 0.42], [760, 0.3], [1040, 0.2], [1360, 0.12]]
const DISCHARGE = 1480
const pulseAt = (age) => {
  for (let i = PULSES.length - 1; i >= 0; i--) if (age >= PULSES[i][0]) return { i, power: PULSES[i][1], since: age - PULSES[i][0] }
  return undefined
}
const BURST_SPIKES = [[-150, 16], [-110, 12], [-60, 18], [-20, 14], [20, 16], [70, 10], [130, 12], [180, 14]]
fx("volt_hit", { ...BOX, ms: times((DISCHARGE + 40) / SHOT_STEP, SHOT_STEP), hits: [{ frame: 0, freeze: 40, shake: { amp: 3, ms: 240 } }, { frame: 4, shake: { amp: 1, ms: 80 } }] }, (c) => {
  const t = c.t
  if (t >= DISCHARGE) return
  const pen = canvas()
  const beat = beatOf(t)
  const pulse = pulseAt(t)
  // the burst where it strikes: a big star and a broken ring at his chest, then the star shrinks
  if (t < 120) {
    const size = t < 40 ? 1 : t < 80 ? 0.6 : 0.3
    for (const [deg, long] of BURST_SPIKES) {
      const [dx, dy] = dirOf(deg)
      const end = long * size * 1.2
      for (let s = 0; s < end; s++) {
        const share = s / end
        const half = Math.max(1, Math.round((1 - share) * 2.5))
        for (let k = 0; k < half; k++) pen.px(Math.round(AT[0] + dx * s), Math.round(AT[1] + dy * s - half / 2 + k), RAMP[share < 0.4 ? 6 : share < 0.7 ? 5 : 3])
      }
    }
    if (t < 40) {
      for (let d = 0; d < 360; d += 5) {
        if (hash(Math.floor((d + 9) / 45), 7) < 0.3) continue
        const a = (d * Math.PI) / 180
        pen.px(Math.round(AT[0] + 11 * Math.cos(a)), Math.round(AT[1] + 11 * Math.sin(a) * 0.9), "h")
      }
      orbOn(pen, AT[0], AT[1], 6, t, 1)
    }
  }
  // between the pulses small sparks crawl over him and at his feet, fewer as it dies away
  if (t >= 120 && t < DISCHARGE && (!pulse || pulse.since >= 120)) {
    const p = struckPose(HIT + t)
    const spots = [p.near.hand, p.far.hand, p.near.knee, p.far.knee, p.near.ankle, p.far.ankle, p.hip, p.near.shoulder]
    const n = t < DISCHARGE * 0.5 ? 3 : t < DISCHARGE * 0.8 ? 2 : 1
    for (let i = 0; i < n; i++) {
      const [sx, sy] = inRoomAt({ x: TARGET_X, y: 84 }, spots[Math.floor(hash(beat, 60 + i) * spots.length)])
      const a = 2 * Math.PI * hash(beat, 70 + i)
      const long = 2 + 2 * hash(beat, 80 + i)
      zapOn(pen, jag([sx, sy], [sx + Math.cos(a) * long, sy + Math.sin(a) * long], beat * 5 + i, 0.3, 2), [null, null, i ? "e" : "i"])
    }
  }
  // the arcs of this pulse: two or three thick ones with a white core edged violet; none over him on the flash frame
  if (pulse && pulse.since < 120) {
    const p = struckPose(HIT + t)
    const at = (q) => inRoomAt({ x: TARGET_X, y: 84 }, q)
    const strong = pulse.power * (pulse.since < 40 ? 1 : pulse.since < 80 ? 0.5 : 0.25)
    const flashing = pulse.since < 40 && pulse.power >= 0.6
    const keys = strong > 0.5 ? [null, "e", "W"] : strong > 0.25 ? [null, "d", "i"] : [null, null, "e"]
    const lines = [[at(p.near.shoulder), at(p.near.hand)], [at(p.hip), at(p.far.ankle)], [at(p.neck), at(p.near.knee)]].slice(0, strong > 0.5 ? 3 : strong > 0.25 ? 2 : 1)
    if (!flashing) lines.forEach(([a, b], i) => zapOn(pen, jag(a, b, beat * 11 + i, 0.35, 3), keys))
    const from = at(pulse.i % 2 ? p.near.hand : p.neck)
    const ang = -Math.PI / 2 + (hash(beat, 41) - 0.5) * 2.4
    zapOn(pen, jag(from, [from[0] + Math.cos(ang) * (8 + 8 * strong), from[1] + Math.sin(ang) * (8 + 8 * strong)], beat * 17, 0.38, 3), keys)
    for (let i = 0; i < 2 + Math.round(2 * strong); i++) {
      const side = i % 2 ? 1 : -1
      const long = (8 + 14 * hash(beat, i + 20)) * (0.4 + 0.6 * strong)
      const f = [TARGET_X + side * 3, 84]
      zapOn(pen, jag(f, [f[0] + side * long, 85 + 3 * hash(beat, i + 27)], beat * 3 + i, 0.24, 3), [null, null, strong > 0.4 ? "i" : "e"])
    }
  }
  pen.done(c)
})
// the two strong pulses flash him as one flat shape, white then pale violet; the weaker ones don't
const FLASHES = PULSES.filter(([, power]) => power >= 0.6).map(([at, power]) => ({ asset: "_struck", x: TARGET_X, y: 84, as: power >= 0.9 ? "W" : "h", show: [HIT + at, HIT + at + 40] }))

// Sparks out of where it struck, falling and bouncing on the floor
fx("volt_sparks", { ...BOX, ms: times(1600 / SHOT_STEP, SHOT_STEP) },
  burst({ seed: 92, n: 12, from: AT, spread: [3, 3], angle: [-170, -70], speed: [60, 150], drag: 2, gravity: 200, floor: GROUND, bounce: 0.3, life: [400, 1100], draw: "dot", keys: "WiheW" }),
  // those going forward slower, as the room's edge is near on that side
  burst({ seed: 94, n: 6, from: AT, spread: [3, 3], angle: [-70, -15], speed: [30, 70], drag: 2, gravity: 200, floor: GROUND, bounce: 0.3, life: [400, 900], draw: "dot", keys: "WiheW" }),
  burst({ seed: 93, n: 10, from: [TARGET_X, 83], spread: [4, 1], angle: [-160, -20], speed: [30, 90], drag: 2, gravity: 220, floor: GROUND, bounce: 0.3, life: [300, 800], draw: "dot", keys: "ihed" }))

// A scorch on the floor under him that fades, in the smoke's keys.
const SCORCH_MS = 1840
fx("volt_scorch", { ...BOX, ms: times(SCORCH_MS / SHOT_STEP, SHOT_STEP) }, (c) => {
  c.onFloor(GROUND)
  c.ellipse(TARGET_X, GROUND, 12 + 2 * out(c.t / 200), 3, "t")
  c.ellipse(TARGET_X, GROUND, 6 + out(c.t / 200), 2, "u")
  c.fade(seg(c.t, 1000, SCORCH_MS - 80))
})
// the scorch's dark step is enough to show on the floor
const SMOKE = { mix: "#16121e", steps: { t: 0.2, u: 0.5 } }

// Light: violet at his palm as it gathers, a flash as it goes off, one with it in flight, a flash where it strikes and a flicker
// with each pulse
fx("volt_light", { ...BOX, ms: times(END / SHOT_STEP, SHOT_STEP) }, (c) => {
  const t = c.t
  let light = null
  // as bright in his hand as in flight, so it doesn't dim as it leaves
  if (t >= SHOT_GATHER && t < LAUNCH) light = palmPoint(c, t) && [...palmPoint(c, t), (0.1 + 0.38 * chargeAt(t)) * (1 + 0.12 * Math.sin(t * 0.05)) + (t >= FORMED ? 0.3 * Math.exp(-(t - FORMED) / 70) : 0), 22 + 26 * chargeAt(t)]
  else if (t >= LAUNCH && t < LAUNCH + 80) light = palmPoint(c, LAUNCH) && [...palmPoint(c, LAUNCH), 0.7, 50]
  else if (t >= LAUNCH + 80 && t < HIT) light = [...flightAt(t), 0.46 + 0.08 * hash(beatOf(t), 5), 48]
  else if (t >= HIT && t < HIT + DISCHARGE + 200) {
    const age = t - HIT
    const pulse = pulseAt(age)
    const base = 1.05 * Math.exp(-age / 160)
    const flick = pulse && pulse.since < 80 && age < DISCHARGE ? (0.15 + 0.8 * pulse.power) * (pulse.since < 40 ? 1 : 0.5) : 0
    light = [AT[0], AT[1], Math.max(base, flick) * (1 - seg01((age - DISCHARGE) / 200)), 110]
  }
  if (!light || light[2] < 0.02) return
  c.lights([light], { ...LIGHT_STEPS, band: 0.14, falloff: 1.4, squash: 1.1 })
})
const LIGHT = { ...lightOf("#b8a2ff"), by: { fbl: { gain: 2.2, add: 0.4, from: 0.12 }, S: { gain: 0.35 }, M: { gain: 1.4, add: 0.2, from: 0.3 }, k: { gain: 0.2 }, [RAMP]: { gain: 0 } } }

play("electric_orb", [...FLASHES, { asset: "volt_light", ...SPOT, veil: LIGHT }, { asset: "volt_scorch", ...SPOT, at: HIT, veil: SMOKE }, { asset: "volt_fx", ...SPOT },
  { asset: "volt_hit", ...SPOT, at: HIT }, { asset: "volt_sparks", ...SPOT, at: HIT }], { end: END })
