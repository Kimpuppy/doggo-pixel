// A fire tornado. He holds his hand out low and flames start to turn in a ring on the floor; he lifts it and a funnel of fire
// rises, flames winding up round it, tongues licking off its sides, its middle glowing and lighting the room, embers flung up and
// out, smoke rolling off its crown. It leans and sways
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
include("tornado_kit.dgpx.js")
pal({ A: "#fff4c8", B: "#ffd060", C: "#ff8a24", D: "#d84418", E: "#8e2412" }) // the fire, hot to cool
pal({ x: "#57506e", y: "#4a4460", z: "#3c3750" }) // the smoke's steps, as its picture looks alone
pal(LIGHT_KEYS) // the light's steps

// Light: the funnel glows, brightest inside it, its glow spreading round it and over the floor at its foot, flickering; the ring
// of flames on the floor lights the floor as it stirs. Each row's middle and radius are worked out once a frame
const LIGHT_REACH = 34
fx("fire_light", { ...BOX, ms: times(FUNNEL_FX_MS / 80, 80) }, (c) => {
  const t = STIR_AT + c.t
  const stir = stirAt(t)
  const power = (0.25 * stir + 0.45 * risenAt(t)) * (1 - goneAt(t)) ** 2 * (0.92 + 0.08 * Math.sin(t / 37) * Math.sin(t / 61))
  if (power < 0.02) return
  const [low, high] = heightsAt(t)
  const middles = new Array(96).fill(0)
  const radii = new Array(96).fill(0)
  for (let y = 0; y < 96; y++) {
    const up = Math.max(low, Math.min(Math.max(low, high), FUNNEL.ground - y))
    middles[y] = middleAt(up, t)
    radii[y] = t >= RISE_AT ? radiusAt(up, t) : 4 + 8 * stir
  }
  const [top, bottom] = [FUNNEL.ground - Math.max(low, high), FUNNEL.ground - low]
  glowing(c, (x, y) => {
    const over = y < top ? top - y : y > bottom ? (y - bottom) * 0.5 : 0
    const d = Math.max(0, Math.abs(x - middles[y]) - radii[y] * 0.7) + over
    if (d >= LIGHT_REACH) return 0
    const inside = Math.abs(x - middles[y]) < radii[y] && over === 0 ? 0.25 : 0
    return power * ((1 - d / LIGHT_REACH) ** 2 + inside)
  }, 0.14)
})
const LIGHT = lightOf("#ff8a3a")

// Smoke rolling off the rim of its crown and out to the side
const PUFFS = Array.from({ length: 22 }, (_, i) => ({ born: RISE_AT + 300 + (FADE_AT - 300 - RISE_AT) * hash(i, 51), side: hash(i, 52) * 2 - 1, drift: 6 + 10 * hash(i, 53), size: 3 + 3 * hash(i, 54) }))
fx("fire_smoke", { ...BOX, ms: times((FUNNEL_FX_MS + 400) / 40, 40) }, (c) => {
  const t = STIR_AT + c.t
  const pen = canvas()
  for (const p of PUFFS) {
    const age = t - p.born
    if (age < 0 || age > 860) continue
    const share = age / 860
    const high = FUNNEL.high * risenAt(p.born)
    const [cx, cy] = [middleAt(high, p.born) + p.side * (radiusAt(high, p.born) * 0.9 + p.drift * 1.6 * share), FUNNEL.ground - high + 6 - 6 * share]
    const r = p.size * (0.6 + 0.8 * share)
    const thick = (1 - share) * 0.9
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const v = thick * (1 - Math.hypot(x - cx, y - cy) / r) * 1.6 - (ditherAt(x & 255, y & 255) - 0.5) * 0.3
        if (!fits(x, y)) continue
        if (v > 0.6) pen.px(x, y, "z")
        else if (v > 0.35) pen.px(x, y, "y")
        else if (v > 0.12) pen.px(x, y, "x")
      }
    }
  }
  pen.done(c)
})
const SMOKE = { mix: "#241e2c", steps: { x: 0.18, y: 0.32, z: 0.46 } }

// What shows of the fire: flames winding up it, hot in front and dark red behind, breaking up over its top
const FLAMES = Array.from({ length: 9 }, (_, k) => ({ phase: (k / 9) * 2 * Math.PI + hash(k, 21), size: 0.8 + 0.3 * hash(k, 22), twist: TWIST * (0.85 + 0.3 * hash(k, 23)) }))
const EMBERS = Array.from({ length: 60 }, (_, i) => ({ born: RISE_AT + (FADE_AT + 200 - RISE_AT) * hash(i, 41), up: 6 + 64 * hash(i, 42), phase: 2 * Math.PI * hash(i, 43), along: 20 + 30 * hash(i, 44), out: 10 + 20 * hash(i, 45), rise: 20 + 30 * hash(i, 46), life: 360 + 360 * hash(i, 47) }))
// the fire's texture once, as a table it rises through: columns across it (sloped up with its height), rows up the screen
const [TEX_COLS, TEX_ROWS] = [112, 184]
const FIRE_TEX = Array.from({ length: TEX_COLS * TEX_ROWS }, (_, i) => smooth(((i % TEX_COLS) - 28) / 2.5, Math.floor(i / TEX_COLS) / 2.2, 93))
const cooling = (share) => (share < 0.2 ? "A" : share < 0.45 ? "B" : share < 0.75 ? "C" : "D")
fx("fire_fx", { ...BOX, ms: times(FUNNEL_FX_MS / 40, 40) }, (c) => {
  const t = STIR_AT + c.t
  const { put, done } = depthLayer()
  const stir = stirAt(t)
  const gone = goneAt(t)
  const high = heightsAt(t)[1]
  const beat = Math.floor(t / 40)
  // the fire in it: flames licking upward through it, thicker toward its sides, behind its bands in front
  if (t >= RISE_AT) {
    const rising = Math.floor(t * 0.0264)
    for (const [y, middle, r, up] of rowsOf(t)) {
      if (up > high - 4) continue
      const row = Math.min(TEX_ROWS - 1, y + rising) * TEX_COLS
      const slope = 28 + Math.round(up * 0.75)
      for (let x = Math.floor(middle - r); x <= Math.ceil(middle + r); x++) {
        const side = Math.abs(x - middle) / Math.max(1, r)
        if (side > 1) continue
        const v = FIRE_TEX[row + Math.max(0, Math.min(TEX_COLS - 1, Math.round(x - middle) + slope))] * (0.75 + 0.35 * side) - gone * 0.6
        if (v > 0.66) put(x, y, "C", -0.3)
        else if (v > 0.54) put(x, y, "D", -0.3)
        else if (v > 0.47 && (x + y) % 2 === 0) put(x, y, "E", -0.3)
      }
    }
  }
  // the flames winding up it
  windOn(put, FLAMES, t, (k, up, top) => smooth(k * 5 + up * 0.14 - t * 0.005, k * 7, 91) > 0.22 + 0.35 * top, (p, up) => {
    const hot = up > high * 0.6 ? "B" : "A"
    return p[2] > 0.25 ? [hot, hot, "C", "D"] : p[2] > -0.25 ? [null, "C", "C", "D"] : [null, p[2] > -0.7 ? "D" : "E", "E", "E"]
  })
  // the tongues off its sides, each a few px out and up, flickering
  if (t >= RISE_AT) {
    for (const [y, middle, r, up] of rowsOf(t)) {
      if (up % 3 !== 0 || up > high - 3) continue
      for (const way of [-1, 1]) {
        const long = Math.floor(5 * hash(up * 2 + (way > 0 ? 1 : 0), beat) ** 2)
        if (long < 1 || (gone > 0 && hash(up, beat + 7) < gone)) continue
        for (let s = 0; s < long; s++) put(middle + way * (r + s), y - s * 0.6, s < long / 2 ? "C" : "D", 0.2)
      }
    }
  }
  // the embers: off its sides along its turn, rising, cooling
  for (const e of EMBERS) {
    const age = t - e.born
    const [from, to] = heightsAt(e.born)
    if (age < 0 || age > e.life || e.up < from || e.up > to) continue
    const a = e.phase - e.born * FUNNEL_SPIN
    const [x0, y0, near] = roundAt(a, e.up, 1, e.born)
    const s = age / 1000
    const [x, y] = [x0 + (Math.sin(a) * e.along + Math.cos(a) * e.out) * s + 3 * Math.sin(age / 90 + e.phase), y0 - e.rise * s - 10 * s * s]
    if (hash(beat, Math.round(e.up * 10)) < 0.15 && age > e.life * 0.6) continue
    put(x, y, cooling(age / e.life), near + 0.5)
  }
  // the ring of flames on the floor, turning, each a small tongue up
  if (stir > 0) {
    const rx = (4 + 9 * stir) * (1 - 0.4 * gone)
    const foot = middleAt(0, t)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 2 * Math.PI - t * FUNNEL_SPIN * 0.8
      const [x, y] = [foot + rx * Math.cos(a), FUNNEL.ground + 1 + rx * 0.3 * Math.sin(a)]
      if (gone > 0 && hash(i, 33) < gone) continue
      const tall = 1 + Math.floor(4 * hash(i, beat) * stir)
      for (let h = 0; h < tall; h++) put(x, y - h, h === 0 ? "B" : h < tall - 1 ? "C" : "D", Math.sin(a) * 0.5)
    }
  }
  done(c)
})

anim("tornado_fire", { ...STAGE, tracks: [...CASTING, { asset: "fire_light", ...SPOT, at: STIR_AT, veil: LIGHT }, { asset: "fire_smoke", ...SPOT, at: STIR_AT, veil: SMOKE }, { asset: "fire_fx", ...SPOT, at: STIR_AT }] })
