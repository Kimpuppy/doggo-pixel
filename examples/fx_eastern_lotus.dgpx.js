// A lotus heal: a lotus blooms on the floor under his feet, its petals open and warm light and gold motes lift; at the heal a light
// climbs him in three steps, petals lift off and he straightens; then the petals fall and the pad fades. On the paper room.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ a: "#fbf0dc", c: "#f3d2cc", e: "#dfaaa6", i: "#8a5a2e" }) // the petals: cream, pale pink, its shade, the outline
pal({ g: "#b4be94", h: "#869a6c", x: "#5a6b44" }) // the pad, light to dark
pal({ t: "#a8701a", v: "#dca22a", z: "#fff0b8" }) // gold: motes and twinkles, dark to light

const HIM = { x: 80, y: 84 }
const CX = HIM.x
const FY = 85 // the floor row the lotus lies on
const SQUASH = 0.28 // the floor seen from a little above: a circle on it is an ellipse this flat

// The timing (ms): pad spreads PAD, petals rise closed RISE, open one by one OPEN, heal HEAL, fall flat FALL, nothing left GONE
const LEAD = 240
const PAD = 420 // the pad spreads under his feet
const RISE = 600 // the petals rise, closed round his ankles
const OPEN = 720 // they open, one by one
const HEAL = 1320 // the heal: a rise of light up him
const FALL = 2100 // the petals fall open flat, one by one
const GONE = 2820 // nothing is left

{
  // He raises his near palm upright before his chest and holds it (not up at his chin, where it would be a hand to his face); at the heal
  // his chest lifts and his far hand opens, then he lowers it into his Idle
  const RAISE = { down: 0.8, lean: 0.3, nearHand: [6, -1], farHand: [-2, 10], nearFoot: 14, farFoot: 8 }
  const LIFTED = { down: 0, chest: -0.8, lean: -0.2, nearHand: [6, -2], farHand: [-5, 8], nearFoot: 14, farFoot: 8 }
  const HEAL_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [480, RAISE], [HEAL - 30, RAISE], [HEAL + 150, LIFTED], [FALL - 60, LIFTED],
    [FALL + 240, { ...RAISE, down: 0.5, nearHand: [6, 2] }], [GONE - 240, { down: 0.2, nearHand: [6, 9], farHand: [-6, 10] }], [GONE, {}]]
  const HEAL_DONE = moves("_heal", HEAL_KEYS, { step: 30 })
  // his Idle after it on the same 30 ms steps as the lotus (the kit's 80 ms steps would leave 10 ms frames)
  loops("_idle_30", IDLE_MS, 30, idleHow)

  // The petals: an outer ring of eight, wide open, and an inner ring of six, more upright and outlined in pale pink. Each has a place
  // round him (deg, 90 nearest us), how far out, how long and wide, how far it opens, when it opens and falls
  const OUTER = Array.from({ length: 8 }, (_, k) => ({ deg: 22.5 + 45 * k, r: 10, long: 16, wide: 5, open: 55, at: OPEN + 50 * ((k + 6) % 8), fall: FALL + 50 * ((k + 6) % 8) }))
  const INNER = Array.from({ length: 6 }, (_, k) => ({ deg: 30 + 60 * k, r: 5.5, long: 12, wide: 3.6, open: 26, line: "e", at: OPEN + 170 + 60 * k, fall: FALL + 70 + 50 * k }))
  const near = (p) => Math.sin((p.deg * Math.PI) / 180)
  const BACK = [...OUTER, ...INNER].filter((p) => near(p) < 0).sort((p, q) => near(p) - near(q))
  const FRONT = [...INNER.filter((p) => near(p) >= 0).sort((p, q) => near(p) - near(q)), ...OUTER.filter((p) => near(p) >= 0).sort((p, q) => near(p) - near(q))]
  // how far it leans out from upright, in degrees: closed, open, then falling outward; at the heal it opens once more and its heart lights gold
  const swellAt = (t) => {
    const u = seg(t, HEAL, HEAL + 480)
    return (u < 0.3 ? soft(u / 0.3) : 1 - soft((u - 0.3) / 0.7)) + 0.45 * Math.sin(Math.PI * seg(t, HEAL + 560, HEAL + 900))
  }
  const leanAt = (p, t) => {
    if (t < p.at) return -6
    if (t < p.fall) return -6 + (p.open + 6) * soft(seg(t, p.at, p.at + 240)) + (p.line ? 8 : 15) * swellAt(t)
    return p.open + (78 - p.open) * soft(seg(t, p.fall, p.fall + 220))
  }
  // One petal at t: a teardrop round its axis, outlined, cream at its foot and pale pink to its tip, narrower from the side; falling, it goes to dots
  const axisOf = (p, t) => {
    const grow = out(seg(t, RISE, RISE + 150))
    const thin = seg(t, p.fall + 40, p.fall + 220)
    if (grow <= 0 || thin >= 1) return null
    const a = (leanAt(p, t) * Math.PI) / 180
    const th = (p.deg * Math.PI) / 180
    const [cs, sn] = [Math.cos(th), Math.sin(th)]
    const [bx, by] = [CX + p.r * cs, FY + p.r * SQUASH * sn]
    const long = p.long * grow
    const [tx, ty] = [bx + cs * Math.sin(a) * long, by - Math.cos(a) * long + 0.14 * sn * Math.sin(a) * long]
    const len = Math.hypot(tx - bx, ty - by) || 1
    return { bx, by, tx, ty, len, ux: (tx - bx) / len, uy: (ty - by) / len, wide: p.wide * (0.55 + 0.45 * Math.abs(sn)) * grow, thin }
  }
  const halfAt = (wide, s) => wide * Math.sin(Math.PI * (0.15 + 0.85 * s)) ** 0.8
  const petalOn = (pen, p, t) => {
    const axis = axisOf(p, t)
    if (!axis) return
    const { bx, by, tx, ty, len, ux, uy, wide, thin } = axis
    const lit = t < p.fall ? swellAt(t) : 0
    const litTo = p.line ? 0.75 * lit : lit > 0.5 ? 0.3 : 0
    const [x0, x1] = [Math.floor(Math.min(bx, tx) - wide - 1), Math.ceil(Math.max(bx, tx) + wide + 1)]
    const [y0, y1] = [Math.floor(Math.min(by, ty) - wide - 1), Math.ceil(Math.max(by, ty) + wide + 1)]
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const [rx, ry] = [x - bx, y - by]
        const u = rx * ux + ry * uy
        if (u < 0 || u > len) continue
        const v = Math.abs(ry * ux - rx * uy)
        const s = u / len
        const w = halfAt(wide, s)
        if (v > w) continue
        if (thin > 0 && hash(x + 400, y + 400) < thin) continue
        const edge = v > w - 1 || u > len - 1
        if (!edge && s < litTo) { pen.px(x, y, p.line && s < litTo - 0.45 ? "v" : "z"); continue }
        pen.px(x, y, edge ? p.line || "i" : s < 0.45 ? (v < 0.5 && s > 0.15 ? "c" : "a") : s < 0.8 ? "c" : "e")
      }
    }
  }
  // The pad: a round leaf flat on the floor, spreading from his feet, edge a little waved, darker to its rim with veins; it draws back at the
  // last. Two rings go out over the floor round it, as on water, as it opens and at the heal
  const padOn = (pen, t) => {
    const spread = out(seg(t, PAD, PAD + 220))
    const fade = seg(t, FALL + 150, FALL + 550)
    if (spread <= 0 || fade >= 1) return
    const rx = 21 * spread * (1 - out(fade))
    const ry = rx * SQUASH
    if (rx < 1) return
    for (let y = Math.floor(FY - ry - 1); y <= Math.ceil(FY + ry + 1); y++) {
      for (let x = Math.floor(CX - rx - 2); x <= Math.ceil(CX + rx + 2); x++) {
        const [dx, dy] = [(x - CX) / rx, (y - FY - 0.5) / ry]
        const turn = Math.atan2(dy, dx)
        const d = (dx * dx + dy * dy) / (1 + 0.06 * Math.sin(5 * turn)) ** 2
        if (d > 1) continue
        const vein = d > 0.12 && d < 0.7 && Math.abs(((turn * 180) / Math.PI + 382.5) % 45 - 22.5) < 4 / Math.max(0.3, Math.sqrt(d) * 4)
        pen.px(x, y, d > 0.78 ? "x" : d > 0.55 || vein ? "h" : "g")
      }
    }
  }
  const ripplesOn = (pen, t) => {
    for (const at of [OPEN, HEAL]) {
      const u = seg(t, at, at + 520)
      if (u <= 0 || u >= 1) continue
      const rx = 22 + 6 * out(u)
      for (let deg = 0; deg < 360; deg += 1.5) {
        if (u > 0.5 && Math.floor(deg / 10) % 2) continue
        const a = (deg * Math.PI) / 180
        pen.px(Math.round(CX + rx * Math.cos(a)), Math.round(FY + 0.5 + rx * SQUASH * Math.sin(a)), u < 0.45 ? "h" : "g")
      }
    }
  }
  const MS = times((GONE - PAD) / 30, 30)
  fx("lotus_back", { ...BOX, ms: MS }, (c) => {
    const t = PAD + c.t
    const pen = canvas()
    pen.onFloor(FY)
    ripplesOn(pen, t)
    padOn(pen, t)
    for (const p of BACK) petalOn(pen, p, t)
    pen.done(c)
  })
  fx("lotus_front", { ...BOX, ms: MS }, (c) => {
    const t = PAD + c.t
    const pen = canvas()
    pen.onFloor(FY)
    for (const p of FRONT) petalOn(pen, p, t)
    pen.done(c)
  })

  // At the heal the flower's own petals lift off round him, small and pink, each at its own time, height and speed, no higher than his
  // head, and go in dots. [ms after the heal, x off his middle, how high, how far out, how long, sway's phase]
  const FLOATS = [[20, -12, 38, -10, 520, 0.3], [60, 14, 20, 8, 560, 2.1], [130, -19, 7, -9, 520, 2.6], [150, 19, 40, 11, 680, 1.2],
    [240, -13, 22, -12, 600, 4.7], [300, 15, 12, 6, 480, 3.3], [350, -16, 31, -8, 620, 1.6]]
  fx("lotus_float", { ...BOX, ms: times(990 / 30, 30) }, (c) => {
    const pen = canvas()
    for (const [late, x0, rise, drift, life, phase] of FLOATS) {
      const u = (c.t - late) / life
      if (u < 0 || u >= 1) continue
      const side = Math.sign(x0)
      const [x, y] = [CX + x0 + drift * out(u) + 1.2 * Math.sin(6 * u + phase), 80 - rise * out(u)]
      const tilt = side * (0.35 + 0.4 * u) + 0.45 * Math.sin(5 * u + phase)
      const [ux, uy] = [Math.sin(tilt), -Math.cos(tilt)]
      const long = 8.5
      const wide = 3.2 * (0.6 + 0.4 * Math.abs(Math.cos(4 * u + phase)))
      const gone = seg(u, 0.55, 1)
      for (let b = Math.floor(y - long - 1); b <= Math.ceil(y + long + 1); b++) for (let a = Math.floor(x - long - 1); a <= Math.ceil(x + long + 1); a++) {
        const [rx, ry] = [a - x, b - y]
        const along = rx * ux + ry * uy
        if (along < 0 || along > long) continue
        const w = halfAt(wide, along / long)
        const across = Math.abs(ry * ux - rx * uy)
        if (across > w || (gone > 0 && hash(a + 700, b + 700) < gone)) continue
        const outer = (ry * ux - rx * uy) * side < 0
        pen.px(a, b, (across > w - 1 && outer) || along > long - 1 ? "i" : across < 0.7 && along / long < 0.6 ? "c" : "e")
      }
    }
    pen.done(c)
  })

  // Motes of gold rising from among the petals while it is open; at the heal a rush thrown out from his chest and shoulders; and as the petals go
  fx("lotus_motes", { ...BOX, ms: times((GONE + 600 - PAD) / 30, 30) },
    burst({ seed: 12, n: 24, at: HEAL + 360 - PAD, from: (t, point, i) => [CX - 9 + 18 * rand(i, 6), 61 + 8 * rand(i, 7)], angle: [-170, -10], speed: [25, 85], drag: 2.4, gravity: 2, sway: 1,
      life: [420, 680], draw: "dot", keys: "vvt", fade: 0.5 }),
    emit({ seed: 10, rate: 42, at: OPEN + 150 - PAD, until: FALL + 200 - PAD, from: (t, point, i) => {
      const a = rand(i, 1) * 2 * Math.PI
      const r = 6 + 10 * rand(i, 2)
      return [CX + r * Math.cos(a), FY - 3 - 6 * rand(i, 3) + r * SQUASH * Math.sin(a)]
    }, angle: [-100, -80], speed: [12, 26], drag: 0.6, gravity: -8, sway: 1.5, life: [520, 900], draw: "dot", keys: "vvt", fade: 0.5 }),
    emit({ seed: 11, rate: 66, at: FALL + 200 - PAD, until: FALL + 520 - PAD, from: (t, point, i) => {
      const a = rand(i, 4) * 2 * Math.PI
      const r = 10 + 10 * rand(i, 5)
      return [CX + r * Math.cos(a), FY - 1 + r * SQUASH * Math.sin(a)]
    }, angle: [-110, -70], speed: [14, 26], drag: 0.8, gravity: -10, sway: 1.2, life: [260, 440], draw: "dot", keys: "vt", fade: 0.5 }))

  // The heal on him: points of gold twinkling on his body as the band of light goes up him, each a small cross that grows and goes
  const BAND_MS = 510
  const bandY = (t) => 84 - 54 * seg(t, 0, BAND_MS) // the band of light from his feet to over his head, at t from HEAL
  const TWINKLES = [[79, 76], [83, 68], [78, 71], [77, 62], [82, 57], [71, 61]].map(([x, y]) => [((84 - y) / 54) * BAND_MS, x, y])
  // and the band's ends either side of him, a short arc of gold each, up to his shoulders
  fx("heal_fx", { ...BOX, ms: times(600 / 30, 30) }, (c) => {
    const pen = canvas()
    if (c.t < BAND_MS && bandY(c.t) > 58) {
      const y = bandY(c.t)
      for (let deg = 0; deg < 360; deg += 4) {
        const a = (deg * Math.PI) / 180
        if (Math.abs(Math.cos(a)) < 0.8) continue
        pen.px(Math.round(CX + 11 * Math.cos(a)), Math.round(y + 2.4 * Math.sin(a)), Math.sin(a) > 0 ? "v" : "t")
      }
    }
    for (const [late, x, y] of TWINKLES) {
      const u = (c.t - late) / 180
      if (u < 0 || u >= 1) continue
      const arm = Math.round(2.5 * Math.sin(Math.PI * u))
      for (let k = 1; k <= arm; k++) for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) pen.px(x + dx, y + dy, k === arm && arm > 1 ? "t" : "v")
      pen.px(x, y, u < 0.7 ? "z" : "v")
    }
    pen.done(c)
  })

  // Its light: warm off the lotus, more as it opens and most at the heal, flat along the floor; after the heal a soft glow on him
  fx("lotus_light", { ...BOX, ms: MS }, (c) => {
    const t = PAD + c.t
    const lights = []
    const p = (0.3 * out(seg(t, PAD, PAD + 220)) + 0.35 * seg(t, OPEN, OPEN + 600) + (t >= HEAL ? 0.45 * Math.exp(-(t - HEAL) / 260) : 0)) * (1 - seg(t, FALL, FALL + 500))
    if (p > 0.02) lights.push([CX, 82, p, 30])
    const stay = seg(t, HEAL + 300, HEAL + 500) * (1 - seg(t, FALL - 100, FALL + 200))
    if (stay > 0) lights.push([CX, 64, stay * (0.32 + 0.08 * Math.sin((t - HEAL) / 140)), 20])
    if (lights.length) c.lights(lights, { ...FEW_STEPS, falloff: 1.3, squash: 1.8 })
  })
  // The heal: a 5 px band goes up him from feet to shoulders, his lines gold in it; it thins under his chin, where the light spreads over his chest
  fx("heal_scan", { ...BOX, ms: [HEAL, ...times(10, 30)] }, scan("_heal", HIM.x, HIM.y, { keys: "tvz", rows: 5, ms: BAND_MS, at: HEAL }), (c) => {
    const u = seg(c.t, HEAL + 210, HEAL + 270)
    if (u > 0) c.fade(0.3 + 0.6 * u)
  })
  // and a warm light climbing him from the flower, in three steps (feet, waist, chest), each on as the band reaches it, then going down in
  // two steps; flatter than round so it stays off his head. [ms after the heal, ms it holds, share, lights as [x, row, power, reach]]
  const CLIMB = [[0, 480, 0.62, [[0, 76, 1.2, 17]]], [150, 0, 0, [[-3, 70, 1.3, 18], [4, 71, 1.2, 16]]],
    [300, 0, 0, [[-14, 66, 1, 9], [-8, 65, 1.25, 10], [-2, 64, 1.4, 10], [4, 65, 1.3, 10], [9, 66, 0.95, 8]]]]
  fx("heal_band", { ...BOX, ms: times(630 / 30, 30) }, (c) => {
    const lights = []
    CLIMB.forEach(([late, until, rest, list], k) => {
      const on = c.t - late
      const held = (k + 1 < CLIMB.length ? CLIMB[k + 1][0] : CLIMB[k][0] + 120) - late
      const end = until ? until - late : held
      const fall = (f) => (f < 60 ? 0.55 : f < 120 ? 0.25 : 0)
      const share = on < 0 ? 0 : on < held ? (on < 30 ? 0.6 : 1) : on < end ? rest : (until ? rest : 1) * fall(on - end)
      for (const [dx, y, power, reach] of list) if (power * share > 0.02) lights.push([CX + dx, y, power * share, reach])
    })
    if (lights.length) c.lights(lights, { ...FEW_STEPS, falloff: 1.2, squash: 1.3 })
  })
  // its glow lights the paper yellow, him a little; the lotus and the gold keep their own colours
  const GLOW = paperLightOf("#ffd860", "aceghxtvz")
  const BAND = { ...GLOW, light: "#ffc840" }

  const TOTAL = Math.max(HEAL_DONE, GONE + 600) + 120
  anim("lotus", { ...STAGE, tracks: ["paper",
    { asset: "lotus_back", ...SPOT, at: PAD },
    { asset: "_heal", ...HIM, until: HEAL_DONE }, { asset: "_idle_30", ...HIM, at: HEAL_DONE, until: TOTAL },
    { asset: "heal_scan", ...SPOT }, { asset: "lotus_front", ...SPOT, at: PAD },
    { asset: "lotus_light", ...SPOT, at: PAD, veil: GLOW }, { asset: "heal_band", ...SPOT, at: HEAL, veil: BAND },
    { asset: "heal_fx", ...SPOT, at: HEAL }, { asset: "lotus_float", ...SPOT, at: HEAL }, { asset: "lotus_motes", ...SPOT, at: PAD },
  ] })
}
