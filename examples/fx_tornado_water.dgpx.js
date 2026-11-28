// A water tornado: water turns in a pool as he holds his hand out low; he lifts it and a blue funnel with foam-crested streams
// rises, spray falls, foam churns at its foot; it thins and goes as he lowers his hand.
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
include("tornado_kit.dgpx.js")
pal({ A: "#eaf8ff", B: "#a8def6", C: "#5cb0e6", D: "#2f78c8", E: "#1f4c94" }) // the water: foam to deep
pal({ x: "#3f5f8c", y: "#4a72a8", z: "#5a86c0" }) // the water in it and the pool, as its picture looks alone

// The water in it and the pool at its foot: the column thicker toward its sides, in stripes winding up with it; the pool spreads
// as it stirs and dries as it goes
fx("water_body", { ...BOX, ms: times(FUNNEL_FX_MS / 40, 40) }, (c) => {
  const t = STIR_AT + c.t
  const pen = canvas()
  const stir = stirAt(t, 240)
  // the pool
  const pool = stir * (1 - goneAt(t) ** 0.7)
  if (pool > 0) {
    const [foot, rx] = [middleAt(0, t), 8 + 16 * stir]
    for (let y = FUNNEL.ground - 4; y <= FUNNEL.ground + 6; y++) {
      for (let x = Math.floor(foot - rx); x <= Math.ceil(foot + rx); x++) {
        const d = Math.hypot((x - foot) / rx, (y - FUNNEL.ground - 1) / (rx * 0.28))
        const v = pool * (1.1 - d) * 0.9 - (ditherAt(x, y) - 0.5) * 0.25
        if (v > 0.45) pen.px(x, y, "y")
        else if (v > 0.15) pen.px(x, y, "x")
      }
    }
  }
  if (t >= RISE_AT) funnelBody(pen, t, { ramp: 12, wall: [0.5, 0.5, 2], stripe: [0.7, 0.3], marks: [0.24, 0.44, 0.66] })
  pen.done(c)
})
const WATER = { mix: "#2f6fc0", steps: { x: 0.2, y: 0.36, z: 0.52 } }

// What shows of the water: streams winding up it with foam on their crests, spray off it falling and splashing, foam churning
// round its foot, a fine spray off its crown
const STREAMS = Array.from({ length: 9 }, (_, k) => ({ phase: (k / 9) * 2 * Math.PI + hash(k, 21), size: 0.8 + 0.3 * hash(k, 22), twist: TWIST * (0.85 + 0.3 * hash(k, 23)) }))
const DROPS = Array.from({ length: 70 }, (_, i) => ({ born: RISE_AT + 200 + (FADE_AT - RISE_AT) * hash(i, 41), up: 12 + 58 * hash(i, 42), phase: 2 * Math.PI * hash(i, 43), along: 30 + 40 * hash(i, 44), out: 10 + 25 * hash(i, 45), lift: 10 + 30 * hash(i, 46) }))
// where a drop is, age ms after it left: its turn carries it on and out, and it falls
function dropAt(d, age) {
  const a = d.phase - d.born * FUNNEL_SPIN
  const [x0, y0, near] = roundAt(a, d.up, 1, d.born)
  const s = age / 1000
  return [x0 + (Math.sin(a) * d.along + Math.cos(a) * d.out) * s, y0 - d.lift * s + 170 * s * s, near]
}
fx("water_fx", { ...BOX, ms: times(FUNNEL_FX_MS / 40, 40) }, (c) => {
  const t = STIR_AT + c.t
  const { put, done } = depthLayer()
  const stir = stirAt(t, 240)
  const gone = goneAt(t)
  const high = heightsAt(t)[1]
  // the streams
  windOn(put, STREAMS, t, (k, up, top) => smooth(k * 5 + up * 0.1 - t * 0.003, k * 7, 71) > 0.22 + 0.35 * top,
    (p) => (p[2] > 0.25 ? ["A", "C", "C", "D"] : p[2] > -0.25 ? ["B", "D", "D"] : [null, "E", "E", "E"]))
  // the spray: drops off its sides, falling to the floor, a splash where they land
  for (const d of DROPS) {
    const age = t - d.born
    const [from, to] = heightsAt(d.born)
    if (age < 0 || age > 900 || d.up < from || d.up > to) continue
    const [x, y, near] = dropAt(d, age)
    const floor = FUNNEL.ground + 3 * near
    if (y >= floor) {
      const landed = (() => {
        for (let a = 0; a <= age; a += 20) if (dropAt(d, a)[1] >= floor) return a
        return age
      })()
      if (age - landed < 80) {
        const [lx] = dropAt(d, landed)
        put(lx - 1, floor - 1, "B", 0.9)
        put(lx + 1, floor - 1, "B", 0.9)
        put(lx, floor, "A", 0.9)
      }
      continue
    }
    const [tx, ty] = dropAt(d, Math.max(0, age - 25))
    for (const [px, py] of along([[tx, ty], [x, y]])) put(px, py, "C", near + 0.5)
    put(x, y, "B", near + 0.5)
  }
  // the foam round its foot, churning, and the jets thrown up from it
  if (stir > 0) {
    const rx = (4 + 7 * stir) * (1 - 0.4 * gone)
    const foot = middleAt(0, t)
    const steps = Math.ceil(rx * 7)
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI - t * FUNNEL_SPIN * 0.8
      if (smooth(Math.cos(a) * 2 + 9, Math.sin(a) * 2 + t / 160, 81) < 0.32) continue
      const r = rx * (1 + 0.18 * Math.sin(5 * a + t * 0.011))
      const [x, y] = [foot + r * Math.cos(a), FUNNEL.ground + 1 + r * 0.3 * Math.sin(a) - (Math.sin(7 * a - t * 0.02) > 0.6 ? 1 : 0)]
      if (gone > 0 && ditherAt(Math.round(x) & 255, Math.round(y) & 255) < gone) continue
      put(x, y, Math.sin(4 * a + t * 0.012) > 0 ? "A" : "B", Math.sin(a) * 0.5)
      if (hash(i, Math.floor(t / 80)) < 0.12 && t >= RISE_AT) {
        const tall = 2 + Math.floor(4 * hash(i, Math.floor(t / 80) + 1))
        for (let h = 1; h <= tall; h++) put(x, y - h, h < tall ? "B" : "A", Math.sin(a) * 0.5)
      }
    }
  }
  // the fine spray off its crown
  if (t >= RISEN - 200 && gone < 0.9) {
    for (let i = 0; i < 14; i++) {
      const a = 2 * Math.PI * hash(i, Math.floor(t / 120)) - t * FUNNEL_SPIN
      const up = high - 3 * hash(i, 5)
      const p = roundAt(a, up, 1.05 + 0.25 * hash(i, Math.floor(t / 120) + 3), t)
      if (!(gone > 0 && hash(i, 71) < gone)) put(p[0], p[1] - 1, i % 3 ? "B" : "A", p[2])
    }
  }
  done(c)
})

anim("tornado_water", { ...STAGE, tracks: [...CASTING, { asset: "water_body", ...SPOT, at: STIR_AT, veil: WATER }, { asset: "water_fx", ...SPOT, at: STIR_AT }] })
