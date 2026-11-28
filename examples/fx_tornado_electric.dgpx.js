// An electric tornado. He holds his hand out low and sparks crackle in a ring on the floor; he lifts it and a dark storm funnel rises, violet streaks winding up it, lightning arcs and now and then a bolt to the floor with a flash.
// It leans and sways; as he lowers his hand its foot lifts off the floor, it thins and goes.
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
include("tornado_kit.dgpx.js")
pal({ A: "#fbf6ff", B: "#d6c4ff", C: "#a786ff", D: "#7452e0", E: "#4c34a8" }) // the lightning and the storm, light to dark
pal({ x: "#3a3256", y: "#30284a", z: "#26203e" }) // the storm in it, as its picture looks alone
pal(LIGHT_KEYS) // the light's steps

// The arcs at a time, the same for the light and what is drawn: [from, to, nearness, a bolt to the floor]; a few each beat across it, now and then one into the air or a bolt beside its foot
const BEAT = 40
function arcsAt(t) {
  const [low, high] = heightsAt(t)
  if (t < RISE_AT + 120 || high - low < 8) return []
  const beat = Math.floor(t / BEAT)
  const arcs = []
  const many = Math.floor((2 + 3 * hash(beat, 1)) * (1 - goneAt(t) * 0.6))
  for (let i = 0; i < many; i++) {
    const up = low + 4 + (high - low - 8) * hash(beat, i * 5 + 2)
    const reach = (hash(beat, i * 5 + 3) - 0.5) * 24
    const a = 2 * Math.PI * hash(beat, i * 5 + 4)
    const from = roundAt(a, up, 1, t)
    const out = hash(beat, i * 5 + 5) < 0.2
    const to = out ? [from[0] + (from[0] > middleAt(up, t) ? 1 : -1) * (8 + 10 * hash(beat, i * 5 + 6)), from[1] + reach * 0.4, from[2]] : roundAt(a + 1.2 + 2 * hash(beat, i * 5 + 6), Math.max(low, Math.min(high, up + reach)), 1, t)
    arcs.push([from, to, (from[2] + to[2]) / 2, false])
  }
  // a bolt to the floor every five beats while it stands, lasting two beats in the same place
  const bolt = Math.floor(beat / 5)
  if (beat % 5 < 2 && goneAt(t) < 0.5 && t >= RISEN - 200) {
    const way = hash(bolt, 9) < 0.5 ? -1 : 1
    const up = low + 10 + 14 * hash(bolt, 10)
    const from = roundAt(way > 0 ? 0 : Math.PI, up, 1, t)
    arcs.push([from, [middleAt(0, t) + way * (12 + 12 * hash(bolt, 11)), FUNNEL.ground + 2, 0.6], 0.6, true])
  }
  return arcs
}

// The storm in it: dark, thicker toward its sides, in stripes that wind up with it, thinning raggedly over its top
fx("storm_body", { ...BOX, ms: times(FUNNEL_FX_MS / 40, 40) }, (c) => {
  const t = STIR_AT + c.t
  if (t < RISE_AT) return
  const pen = canvas()
  funnelBody(pen, t, { ramp: 12, wall: [0.5, 0.5, 2], stripe: [0.7, 0.3], marks: [0.24, 0.44, 0.66] })
  pen.done(c)
})
const STORM = { mix: "#1e1438", steps: { x: 0.25, y: 0.4, z: 0.55 } }

// Light: a faint glow round it while it stands, and a flash where each arc is, brighter for a bolt
fx("storm_light", { ...BOX, ms: times(FUNNEL_FX_MS / 40, 40) }, (c) => {
  const t = STIR_AT + c.t
  if (goneAt(t) > 0.8) return
  // a bolt each its own light; the arcs across it one light, brighter the more there are
  const lights = []
  const across = []
  for (const [from, to, , bolt] of arcsAt(t)) {
    const [x, y] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
    if (bolt) lights.push([x, y, 0.62, 60])
    else across.push([x, y])
  }
  if (across.length) lights.push([across.reduce((s, p) => s + p[0], 0) / across.length, across.reduce((s, p) => s + p[1], 0) / across.length, 0.2 + 0.03 * across.length, 30])
  const stand = 0.1 * risenAt(t) * (1 - goneAt(t)) ** 2
  if (stand > 0.02) lights.push([middleAt(FUNNEL.high / 2, t), FUNNEL.ground - FUNNEL.high / 2, stand, 40])
  if (!lights.length) return
  c.lights(lights, { ...LIGHT_STEPS, band: 0.14, falloff: 2 })
})
const LIGHT = lightOf("#b39cff")

// What shows of the storm: violet streaks winding up it in dashes, its rim, the arcs (a white core in a lilac glow), the bolts, wider, with sparks where they strike, and sparks round its foot
const STREAKS = Array.from({ length: 9 }, (_, k) => ({ phase: (k / 9) * 2 * Math.PI + hash(k, 21), size: 0.8 + 0.3 * hash(k, 22), twist: TWIST * (0.85 + 0.3 * hash(k, 23)) }))
fx("storm_fx", { ...BOX, ms: times(FUNNEL_FX_MS / 40, 40) }, (c) => {
  const t = STIR_AT + c.t
  const { put, done } = depthLayer()
  const stir = stirAt(t)
  const gone = goneAt(t)
  const high = heightsAt(t)[1]
  const beat = Math.floor(t / BEAT)
  // no lighter than C, so that the arcs, white in lilac, stand out from them
  windOn(put, STREAKS, t, (k, up, top) => smooth(k * 7 + up * 0.12 - t * 0.004, k * 3, 61) > 0.3 + 0.3 * top,
    (p) => (p[2] > 0.3 ? ["C", "C", "C", "D"] : p[2] > -0.2 ? [null, "D", "D", "E"] : [null, "E", "E", "E"]))
  // its rim on each side, lit violet in dashes, so that its dark shape shows against the wall; brighter on a beat with a bolt
  const lit = arcsAt(t).some((arc) => arc[3])
  if (t >= RISE_AT) {
    for (const [y, middle, r, up] of rowsOf(t)) {
      if (up > high - 6 || (gone > 0 && hash(up, 41) < gone)) continue
      for (const way of [-1, 1]) {
        if (smooth(up * 0.25 - t * 0.004, way * 5 + 9, 47) < 0.36) continue
        put(middle + way * r, y, lit ? "C" : "D", -0.05)
      }
    }
  }
  arcsAt(t).forEach(([from, to, near, bolt], i) => {
    const pts = jag(from, to, beat * 17 + i, bolt ? 0.3 : 0.38, bolt ? 5 : 4)
    for (let j = 1; j < pts.length; j++) {
      for (const [x, y] of along([pts[j - 1], pts[j]])) {
        put(x, y, near > -0.3 || bolt ? "A" : "B", near + 2)
        put(x + 1, y, "B", near + 1.5)
        put(x, y + 1, bolt ? "B" : "C", near + 1.5)
        if (bolt) put(x - 1, y, "B", near + 1.5)
      }
    }
    if (bolt) for (let s = 0; s < 6; s++) put(to[0] + (hash(beat, s) - 0.5) * 8, to[1] - 3 * hash(beat, s + 9), s % 2 ? "A" : "B", 2.5)
  })
  if (stir > 0) {
    const rx = (4 + 9 * stir) * (1 - 0.4 * gone)
    const foot = middleAt(0, t)
    for (let i = 0; i < 16; i++) {
      if (hash(i, beat) < 0.45 || (gone > 0 && hash(i, 33) < gone)) continue
      const a = (i / 16) * 2 * Math.PI - t * FUNNEL_SPIN * 0.8
      const [x, y] = [foot + rx * Math.cos(a), FUNNEL.ground + 1 + rx * 0.3 * Math.sin(a)]
      put(x, y, "A", Math.sin(a) * 0.5)
      put(x + (hash(i, beat + 1) < 0.5 ? 1 : -1), y - 1, "C", Math.sin(a) * 0.5)
    }
  }
  done(c)
})

anim("tornado_electric", { ...STAGE, tracks: [...CASTING, { asset: "storm_body", ...SPOT, at: STIR_AT, veil: STORM }, { asset: "storm_light", ...SPOT, at: STIR_AT, veil: LIGHT }, { asset: "storm_fx", ...SPOT, at: STIR_AT }] })
