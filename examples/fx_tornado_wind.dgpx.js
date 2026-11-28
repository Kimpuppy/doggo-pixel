// A wind tornado: dust turns as he holds his hand out low; he lifts it and a funnel of air rises, pale streaks winding up it,
// dust and grit going round, the floor's air drawn in; it thins and goes as he lowers his hand.
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
include("tornado_kit.dgpx.js")
pal({ A: "#eef8f6", B: "#c4e2df", C: "#92bcbc", D: "#6a9298" }) // the air's streaks and the dust, light to dark
pal({ x: "#9fb8b6", y: "#b8d0ce", z: "#d2e6e4" }) // the air in it, as its picture looks alone

// The air in it: faint, thicker toward its sides, in stripes winding up with its bands
fx("wind_body", { ...BOX, ms: times(FUNNEL_FX_MS / 40, 40) }, (c) => {
  const t = STIR_AT + c.t
  if (t < RISE_AT) return
  const pen = canvas()
  // thinning out over its top 14 px, raggedly, so that it spreads rather than ends
  funnelBody(pen, t, { ramp: 14, wall: [0.3, 0.7, 3], stripe: [0.65, 0.35], marks: [0.24, 0.42, 0.62] })
  pen.done(c)
})
const AIR = { mix: "#d8eeec", steps: { x: 0.1, y: 0.18, z: 0.28 } }

// The dust it tears off the floor: a skirt turning round its foot and dust drawn up into its lowest part, dark enough to show
// where it meets the floor
pal({ t: "#6f6a80", u: "#8f8aa0", v: "#afaac0" }) // strengths of the dust, as its picture looks alone
fx("wind_dust", { ...BOX, ms: times(FUNNEL_FX_MS / 40, 40) }, (c) => {
  const t = STIR_AT + c.t
  const stir = soft((t - STIR_AT) / (RISEN - STIR_AT))
  const gone = goneAt(t)
  const strength = stir * (1 - gone ** 0.7)
  if (strength < 0.05) return
  const foot = middleAt(0, t)
  const [rx, high] = [12 + 18 * stir, 6 + 12 * stir]
  const pen = canvas()
  const [x0, x1] = [Math.floor(foot - rx - 8), Math.ceil(foot + rx + 8)]
  for (let y = FUNNEL.ground - 30; y <= FUNNEL.ground + 3; y++) {
    const up = FUNNEL.ground - y
    const dy = (y - (FUNNEL.ground - 2)) / (y < FUNNEL.ground - 2 ? high : 3)
    const rag = 0.5 * (smooth(t * 0.01, y * 0.5, 96) - 0.5) // its top torn, so that it does not stand as a smooth mound
    const middle = middleAt(Math.max(0, up), t)
    const sleeve = radiusAt(Math.max(0, up), t) + 3
    const lifted = up > 0 ? Math.max(0, 1 - up / 28) : 0
    for (let x = x0; x <= x1; x++) {
      const dx = (x - foot) / rx
      const side = Math.abs(x - middle) / sleeve
      const round = dx * dx + dy * dy
      if (round > 1.55 && !(lifted > 0 && side < 1)) continue
      const q = round + (y < FUNNEL.ground - 2 ? rag + 0.6 * (smooth(x * 0.3 - t * 0.012, y * 0.3, 97) - 0.5) : 0)
      const way = y > FUNNEL.ground - 3 ? 1 : -1
      const n = smooth(x * 0.24 + way * t * 0.014, y * 0.4 + t * 0.003, 95)
      let v = q < 1 ? strength * (1 - q) * 2.2 * (0.4 + 0.9 * n) : 0
      if (lifted > 0 && side < 1) v = Math.max(v, strength * lifted * (1 - side * side) * 1.4 * (0.3 + n))
      if (v > 0.95) pen.px(x, y, "v")
      else if (v > 0.6) pen.px(x, y, "u")
      else if (v > 0.32) pen.px(x, y, "t")
    }
  }
  pen.done(c)
})
// strong enough to show on the floor
const DUST = { mix: "#c6bccb", steps: { t: 0.3, u: 0.5, v: 0.7 } }

// What shows of the wind: dashed streaks winding up it, wisps just outside, dust and grit going round and up, a dust ring on the
// floor, the floor's air drawn in
const BANDS = Array.from({ length: 10 }, (_, k) => ({ phase: (k / 10) * 2 * Math.PI + hash(k, 21), size: 0.78 + 0.36 * hash(k, 22), twist: TWIST * (0.8 + 0.4 * hash(k, 23)) }))
const WISPS = Array.from({ length: 12 }, (_, i) => ({ phase: 2 * Math.PI * hash(i, 31), up: 70 * hash(i, 32), rise: 8 + 10 * hash(i, 33), size: 1.2 + 0.3 * hash(i, 34), long: 0.6 + 0.6 * hash(i, 35) }))
const GRIT = Array.from({ length: 26 }, (_, i) => ({ phase: 2 * Math.PI * hash(i, 1), up: 70 * hash(i, 2), rise: 14 + 18 * hash(i, 3), big: hash(i, 4) < 0.45 }))
const DRAWN = Array.from({ length: 10 }, (_, i) => ({ side: i % 2 ? 1 : -1, row: 79 + 9 * hash(i, 11), lift: hash(i, 12) < 0.3 ? 10 + 20 * hash(i, 13) : 0, at: 380 * hash(i, 14) }))
// a point at an angle round it and a height, its radius times size: [x, y, near]
fx("wind_fx", { ...BOX, ms: times(FUNNEL_FX_MS / 40, 40) }, (c) => {
  const t = STIR_AT + c.t
  const { put, done } = depthLayer()
  const stir = stirAt(t)
  const gone = goneAt(t)
  const [low, high] = heightsAt(t)
  // the streaks
  windOn(put, BANDS, t, (k, up, top) => smooth(k * 7 + up * 0.12 - t * 0.004, k * 3, 61) > 0.32 + 0.3 * top,
    (p) => (p[2] > 0.3 ? ["A", "A", "A", "B"] : p[2] > -0.2 ? ["B", "B", "C"] : [null, "C", "C", "D"]))
  // the wisps: short arcs just outside it, rising slowly and going round faster than its bands
  for (const w of WISPS) {
    const up = (w.up + (w.rise * (t - STIR_AT)) / 1000) % (FUNNEL.high * 0.95)
    if (up < low + 4 || up > high - 2 || (gone > 0 && hash(Math.round(up), 99) < gone)) continue
    const from = w.phase - t * FUNNEL_SPIN * 1.4
    let prev = null
    for (let s = 0; s <= w.long; s += 0.08) {
      const p = roundAt(from + s, up + s * 3, w.size, t)
      if (prev) for (const [x, y] of along([prev, p])) put(x, y, p[2] > 0 ? "B" : "C", p[2] + 0.1)
      prev = p
    }
  }
  // the grit, going round and up; what reaches the top starts again near the foot
  for (const g of GRIT) {
    const up = (g.up + (g.rise * (t - STIR_AT)) / 1000) % (FUNNEL.high * 0.9)
    if (up < low || up > high) continue
    const a = g.phase - t * FUNNEL_SPIN * 1.3
    const r = radiusAt(up, t) + 1.5
    const [x, y, near] = [middleAt(up, t) + r * Math.cos(a), FUNNEL.ground - up + r * FUNNEL_TILT * Math.sin(a), Math.sin(a)]
    if (gone > 0 && hash(Math.round(up), 77) < gone) continue
    put(x, y, near > 0 ? "C" : "D", near)
    if (g.big) {
      put(x + 1, y, "D", near)
      put(x, y + 1, "D", near)
      put(x + 1, y + 1, "D", near)
    }
  }
  // the ring of dust on the floor, turning, wider as it stirs
  if (stir > 0) {
    const rx = (4 + 9 * stir) * (1 - 0.4 * gone)
    const foot = middleAt(0, t)
    const steps = Math.ceil(rx * 7)
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI - t * FUNNEL_SPIN * 0.8
      if (Math.sin(3 * a + t * 0.01) < -0.2) continue
      const [x, y] = [foot + rx * Math.cos(a), FUNNEL.ground + 1 + rx * 0.3 * Math.sin(a)]
      if (gone > 0 && ditherAt(Math.round(x) & 255, Math.round(y) & 255) < gone) continue
      put(x, y, Math.sin(a) > 0 ? "B" : "C", Math.sin(a) * 0.5)
      if (Math.sin(a) > 0.5 && i % 3 === 0) put(x, y - 1, "C", 0.4)
    }
  }
  // the floor's air drawn in: short streaks sliding in toward its foot, a few higher up
  if (stir > 0 && gone < 0.8) {
    for (const d of DRAWN) {
      const u = ((t - STIR_AT + d.at) % 520) / 520
      const far = 44 * (1 - u) + 6
      const x = middleAt(0, t) + d.side * far
      const y = d.row - d.lift * (1 - u)
      const long = 3 + 3 * u
      for (let s = 0; s < long; s++) put(x + d.side * s, y, u < 0.5 ? "C" : "B", -0.5)
    }
  }
  done(c)
})

anim("tornado_wind", { ...STAGE, tracks: [...CASTING, { asset: "wind_body", ...SPOT, at: STIR_AT, veil: AIR }, { asset: "wind_dust", ...SPOT, at: STIR_AT, veil: DUST }, { asset: "wind_fx", ...SPOT, at: STIR_AT }] })
