// A palm wind: he draws his palm back with the air turning in round it and thrusts it out; a gust of wind waves and streaming lines
// strikes the other man, parts round him and pushes him back, his feet sliding. Nothing solid in it. On the paper room, in ink.
format(1)
include("eastern_kit.dgpx.js")
// The wind's colour: the ink its veil mixes toward at full strength, and the two keys of the struck man's shade; the floor dust stays grey
const WIND_INKS = { grey: "#100f12", jade: "#145e54", brightJade: "#23907c", lightJade: "#22c3a0", indigo: "#1c3570", ochre: "#6e4510" }
const WIND_INK = WIND_INKS.lightJade
// The kit's palest share is 0.24, so that lightJade's palest step stands off the paper
const WIND = { ...WASH, mix: WIND_INK, steps: { ...WASH.steps, Q: 0.24 } }
pal(WIND_INK === WIND_INKS.grey ? { v: "#a59d90", u: "#cbc2b0" } : { v: onPaper(WIND_INK, 0.32), u: onPaper(WIND_INK, 0.17) }) // the struck shade

const CASTER = { x: 48, y: 84 }
const TARGET = { x: 110, y: 84 }
const SLIDE = 12 // how far he is pushed back, px

// The timing. Palm drawn back by DRAWN, thrust at THRUST; the wind leaves at RELEASE, its front goes SPEED px a ms and strikes at HIT
const LEAD = 240
const DRAWN = 560
const THRUST = 780
const RELEASE = THRUST + 40
const SPEED = 0.15
const HIT = RELEASE + 230

{
  // He sinks and draws his palm back to his hip; thrusts it straight out at shoulder height with a long step; holds, draws the foot back
  const DRAW_BACK = { down: 2.5, lean: -2, shift: -1.5, nearFoot: 17, farFoot: 5, nearHand: [-4, 5], farHand: [6, 2] }
  const PUSH = { down: 2.5, lean: 3, shift: 3, nearFoot: 23, farFoot: 6, nearHand: [11.6, -1], farHand: [-5, 5] }
  const CASTER_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [DRAWN, DRAW_BACK], [THRUST - 70, { ...DRAW_BACK, down: 3, lean: -2.6, shift: -2, nearHand: [-5, 4] }],
    [THRUST, PUSH], [THRUST + 300, { ...PUSH, down: 2.2, nearHand: [11.6, -0.6] }], [THRUST + 520, { down: 1.4, lean: 1.2, shift: 1.5, nearFoot: 21, farFoot: 7, nearHand: [8, 5] }],
    [THRUST + 700, { down: 0.8, shift: 0.5, nearFoot: 17, farFoot: 8, nearLift: 1.5 }], [THRUST + 860, {}]]
  const CASTER_DONE = moves("_push", CASTER_KEYS, { step: 30 })
  const casterAt = motion(CASTER_KEYS)
  const handAt = (t) => inRoomAt(CASTER, casterAt(t).near.hand)
  const PALM = handAt(RELEASE + 20)

  // The other man: struck in the chest, goes back with arms up, feet sliding; stops, rocks forward and stands where he was pushed to
  const BACK = { shift: -SLIDE, farFoot: 8 - SLIDE, nearFoot: 15 - SLIDE }
  const TARGET_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [HIT - 30, idleHow(HIT - 30)],
    [HIT, { lean: -6.5, shift: -2, down: 1.2, farFoot: 8 - 1, nearFoot: 15 - 1, nearHand: [7, -4], farHand: [6, -2] }],
    [HIT + 60, { lean: -6.5, shift: -4.5, down: 1.8, farFoot: 8 - 4, nearFoot: 15 - 4.2, nearHand: [7, -4], farHand: [6, -2] }],
    [HIT + 180, { lean: -5.5, shift: -SLIDE * 0.6, down: 2.4, farFoot: 8 - SLIDE * 0.55, nearFoot: 15 - SLIDE * 0.62, nearHand: [7, -3], farHand: [6, -1] }],
    [HIT + 360, { lean: 1.5, shift: -SLIDE - 0.5, down: 3, farFoot: 8 - SLIDE, nearFoot: 15 - SLIDE, nearHand: [6, 4], farHand: [4, 6] }],
    [HIT + 600, { ...BACK, lean: 0.5, down: 1.2, nearHand: [6, 8] }], [HIT + 840, BACK]]
  const TARGET_DONE = moves("_pushed", TARGET_KEYS, { step: 30, chestFirst: true, face: -1 })
  const targetAt = motion(TARGET_KEYS, { face: -1, chestFirst: true })
  const frontOf = (t) => inRoomAt(TARGET, targetAt(t).waist)[0] - 4
  const footAt = (t, side) => inRoomAt(TARGET, targetAt(t)[side].ankle)
  const TOTAL = Math.max(CASTER_DONE, TARGET_DONE, HIT + 760) + 120

  const frontAt = (t) => PALM[0] + 3 + SPEED * (t - RELEASE)

  // As he draws back, five lines of wind curve in to his palm, each laid from its far end
  const GATHER = [[155, 31, 0.35], [205, 33, -0.3], [125, 27, 0.4], [182, 32, 0.28], [235, 29, -0.35]]
  const gatherOn = (pen, t) => {
    GATHER.forEach(([deg, far, bend], k) => {
      const age = t - (DRAWN - 150 + k * 40)
      if (age < 0 || age >= 230) return
      const [x, y] = handAt(t)
      const [dx, dy] = dirOf(deg)
      const a = [x + dx * far, y + dy * far * 0.8]
      const mid = [(a[0] + x) / 2 - dy * far * bend, (a[1] + y) / 2 + dx * far * bend]
      const path = pathOf(Array.from({ length: 13 }, (_, i) => quadAt([a, mid, [x, y]], i / 12)))
      brushOn(pen, path, { wide: brushWidth(0.8, 2.2, 0.7), head: seg(age, 0, 150), from: seg(age, 70, 230), point: "head", dry: 0.5, seed: 70 + k, tone: k % 2 ? 2 : 1 })
    })
  }

  // The waves of wind: dry brush arcs bowed forward, thin at the tips, with a paler wash along their backs; later ones paler and taller
  const WAVES = [{ late: 0, wide: 2, tone: 1, bow: 0.45, dy: 0, tall: 1 }, { late: 45, wide: 1.8, tone: 2, bow: 0.58, dy: -1.5, tall: 0.76 },
    { late: 125, wide: 1.7, tone: 2, bow: 0.36, dy: 1, tall: 1.12 }, { late: 170, wide: 1.3, tone: 3, bow: 0.62, dy: -0.5, tall: 0.68 }]
  const arcOf = (cx, cy, h, bow, from, to) => {
    const pts = []
    for (let i = 0; i <= 16; i++) {
      const f = (from + ((to - from) * i) / 16) * (Math.PI / 2)
      pts.push([cx - bow * (1 - Math.cos(f)), cy + h * Math.sin(f)])
    }
    return pathOf(pts)
  }
  const wavesOn = (pen, t) => {
    WAVES.forEach(({ late, wide, tone, bow: bent, dy, tall }, i) => {
      const age = t - RELEASE - late
      if (age < 0) return
      const cx = PALM[0] + 3 + SPEED * age
      const h = (5 + 13 * out(age / 300)) * tall
      const bow = 1.5 + h * bent
      const cy = PALM[1] + 0.5 + dy
      const stop = frontOf(t)
      const k = tone + (age < 40 ? 2 : 0)
      if (cx < stop) {
        const path = arcOf(cx, cy, h, bow, -1, 1)
        const full = (s) => wide * Math.sin(Math.PI * s) ** 0.8
        brushOn(pen, path, { wide: (s) => full(s) * 2.4, dry: 0.3, seed: 30 + i, tone: k + 3, shift: 1.8 })
        brushOn(pen, path, { wide: full, dry: 0.3, seed: 20 + i, tone: k })
        return
      }
      // at him it stops and dries at once, still bowed; what goes on round him is the wash round his back and the strands
      const gone = seg(cx - stop, 0, 8)
      if (gone >= 1) return
      const pressed = 1 - seg(cx - stop, 0, 4)
      brushOn(pen, arcOf(stop, cy, h * (1 + 0.3 * pressed), bow * (1 - 0.6 * pressed), -1, 1), { wide: (s) => (wide + pressed) * Math.sin(Math.PI * s) ** 0.8, dry: 0.35, age: (0.35 + gone * 0.55) * (1 - 0.6 * pressed), seed: 20 + i, tone: k })
    })
  }

  // Lines of wind between the waves: three short, nearly level strokes, faster than the waves, drying at the front one
  const PUSHES = [[-3.5, 25, 4, 12], [3, 75, 6, 14], [-7, 135, 8, 10]]
  const pushesOn = (pen, t) => {
    PUSHES.forEach(([dy, born, ahead, long], i) => {
      const age = t - RELEASE - born
      if (age < 0) return
      const head = PALM[0] + ahead + SPEED * 1.45 * age
      const front = Math.min(frontAt(t), frontOf(t) - 3)
      const dry = seg(head - front, -4, 10)
      if (dry >= 1) return
      const top = Math.min(head, front + 2)
      const tail = Math.max(PALM[0] + ahead, top - long)
      if (tail >= top - 2) return
      const pts = []
      for (let x = tail; x <= top; x += 1) pts.push([x, PALM[1] + dy + 1.2 * Math.sin(x / 6 + i * 2)])
      brushOn(pen, pathOf(pts), { wide: brushWidth(0.4, 1.05, 0.55), dry: 0.55, age: dry * 0.85, seed: 60 + i, tone: 3 })
    })
  }

  // Strands of wind tearing on past him as it strikes: short strokes along gently wavy ways, high ones up over his head, low ones along the
  // floor, drying from their tails. [way out at him, born ms after the hit, start px, length, tone, width, wave, bend]
  const STRANDS = [[-11, 0, -2, 20, 2, 1.5, 1.1, -0.12], [10, 10, -2, 22, 2, 1.5, 1, 0.08], [-15, 40, 0, 24, 3, 1.4, 1.3, -0.06], [14, 55, 0, 20, 3, 1.4, 1.2, 0.1],
    [-8, 90, 2, 16, 3, 1.2, 1, -0.15], [8, 110, 2, 18, 3, 1.2, 0.9, 0.07]]
    .map(([out0, born, ahead, long, tone, width, wave, bend], i) => ({ out0, born, ahead, long, tone, wide: brushWidth(0.5, width, 0.6), wave, bend, phase: rand(i, 3) * 6.3,
      from: frontOf(HIT + born) + ahead }))
  const strandY = ({ out0, wave, bend, phase, from }, x) => {
    const go = x - from
    const y = PALM[1] + out0 + wave * Math.sin(go / 8 + phase) + bend * Math.max(0, go) ** 1.3
    return Math.min(80, y)
  }
  const strandsOn = (pen, t) => {
    STRANDS.forEach((st, i) => {
      const age = t - HIT - st.born
      if (age < 0) return
      const from = st.from
      const head = from + SPEED * 1.2 * age
      const end = 150
      const tail = Math.max(from, head - st.long * (1 + age / 300))
      const top = Math.min(head, end)
      if (tail >= top - 2) return
      const pts = []
      for (let x = tail; x <= top; x += 1) pts.push([x, strandY(st, x)])
      const dry = Math.max(seg(head - end, 0, 30), seg(age, 160, 420))
      if (dry >= 1) return
      brushOn(pen, pathOf(pts), { wide: st.wide, dry: 0.45, age: dry * 0.85, seed: 50 + i, tone: st.tone })
    })
  }

  // The body of the gust: a pale wash in patches from his palm out to the first wave, drying from its palm side once it has gone out
  const bodyOn = (pen, t) => {
    const age = t - RELEASE
    if (age < 30) return
    const front = PALM[0] + 3 + SPEED * age
    const stop = frontOf(t)
    const back = PALM[0] + 4 + Math.max(0, SPEED * (age - 160))
    const reach = Math.min(front - 2, stop - 1)
    const fade = seg(t, HIT, HIT + 200)
    if (back >= reach || fade >= 1) return
    for (let x = Math.ceil(back); x <= reach; x++) {
      const go = (x - PALM[0]) / Math.max(1, front - PALM[0])
      const h = (5 + 13 * out(((x - PALM[0] - 3) / SPEED) / 300)) * (0.35 + 0.55 * go)
      for (let y = Math.round(PALM[1] - h); y <= PALM[1] + h; y++) {
        const n = 0.6 * smooth(x * 0.18 - age * 0.02, y * 0.3, 93) + 0.4 * smooth(x * 0.5, y * 0.5, 94)
        const edge = Math.abs(y - PALM[1]) / Math.max(1, h)
        if (n < 0.32 + 0.4 * edge + fade * 0.5) continue
        pen.px(x, y, n > 0.56 && edge < 0.5 ? "H" : n > 0.44 ? "J" : "Q")
      }
    }
  }

  // Where each wave meets him it breaks and parts round him, up past his face and down past his legs: two strokes laid back from where
  // it struck; the first is the strike frame, later ones smaller. [wave, up, down]
  const contactOf = (late) => {
    for (let t = RELEASE + late; t < HIT + 600; t += 5) if (PALM[0] + 3 + SPEED * (t - RELEASE - late) >= frontOf(t)) return t
    return Infinity
  }
  const PEELS = [[0, 1, 0.9], [1, 0.45, 0.6], [2, 0.8, 0.35], [3, 0.35, 0.3]].map(([i, up, down]) => ({ i, up, down, at: i ? contactOf(WAVES[i].late) : HIT }))
  const peelsOn = (pen, t) => {
    PEELS.forEach(({ i, up, down, at }) => {
      const age = t - at
      if (age < 0 || age >= 260) return
      const { dy, tone } = WAVES[i]
      const fx = frontOf(at) - 1
      const cy = PALM[1] + 0.5 + dy
      const u = out(age / 150)
      const laid = 0.7 + 0.3 * seg(age, 0, 90)
      const dried = seg(age, 70, 230)
      const ways = [[up, -1, 20, 16, 2.6], [down, 1, 20, 9, 2]]
      ways.forEach(([m, side, rise, back, wide], k) => {
        const a = [fx, cy + side * 2]
        const b = [fx - 4, cy + side * rise * 0.75 * m]
        const c = [fx + 6 + (back + 14 * u) * m, Math.min(83, cy + side * (rise + 2 + 4 * u) * m)]
        const path = pathOf(Array.from({ length: 13 }, (_, j) => quadAt([a, b, c], j / 12)))
        brushOn(pen, path, { wide: (s) => 0.5 + wide * m * Math.sin(Math.PI * Math.min(1, 0.25 + s)) ** 0.8, head: laid, from: dried * 0.6, point: "from", dry: 0.35, age: seg(age, 90, 250) * 0.85, seed: 100 + i * 2 + k, tone: tone + k * (i ? 1 : 0) })
      })
    })
  }

  // As it strikes him the air tears on past: a wide pale wash round his back, torn in three, and torn strokes out of his back that curl and
  // dry from him; a step darker on the strike frame. [px from his palm's height, px from his back, way (deg), curl, length, width, tone]
  const TORN = [[-19, -3, -8, -38, 24, 1.3, 2], [-8, 1, -6, -32, 13, 1.6, 1], [5, 0, 8, 32, 22, 1.4, 2], [14, -2, 12, 45, 10, 1.1, 3]]
  const WASH_TORN = [[0, 0.34], [0.42, 0.66], [0.76, 0.95]]
  const impactOn = (pen, t) => {
    const age = t - HIT
    if (age < 0 || age >= 260) return
    const contact = age < 30 ? 1 : 0
    const back = frontOf(t) + 9
    const h = 20 + 12 * out(age / 150)
    const wash = (s) => (9 + 2 * contact) * Math.sin(Math.PI * s ** 1.36) ** 0.7
    const washPath = arcOf(back + 8 + age * 0.06, PALM[1], h, 6 + age * 0.05, -1, 1)
    if (age < 90) WASH_TORN.forEach(([from, head], j) => brushOn(pen, washPath, { wide: wash, from, head, dry: 0.3, age: seg(age, 20, 90) * 0.85, seed: 88 + j * 5, tone: 4 - contact }))
    TORN.forEach(([dy, dx, deg, curl, long, wide, tone], i) => {
      const reach = long * (0.5 + 0.5 * out(age / 100))
      const pts = []
      let [x, y] = [back + dx + age * 0.05, PALM[1] + dy]
      for (let d = 0; d <= reach; d += 1) {
        pts.push([x, Math.min(82, y + 0.5 * Math.sin(d / 4 + i * 1.7))])
        const [ux, uy] = dirOf(deg + curl * (d / long) ** 1.5)
        x += ux
        y += uy
      }
      if (pts.length < 2) return
      brushOn(pen, pathOf(pts), { wide: brushWidth(wide, wide, 0.5), from: seg(age, 60 + i * 15, 220), point: "from", dry: 0.45, age: seg(age, 120, 260) * 0.85, seed: 110 + i, tone: Math.max(1, tone - contact) })
    })
  }

  // As it leaves his palm the air is pressed flat before it: a tall, narrow bowed wash, dark at its front, swelling into the first wave
  const pressOn = (pen, t) => {
    const age = t - RELEASE
    if (age < 0 || age >= 90) return
    const x = PALM[0] + 3 + age * 0.05
    const h = 8 + 5 * out(age / 60)
    const bow = 1.2 + h * 0.12
    const lean = 2.5
    const path = pathOf(Array.from({ length: 17 }, (_, i) => {
      const f = (-1 + i / 8) * (Math.PI / 2)
      return [x - bow * (1 - Math.cos(f)) - lean * Math.sin(f), PALM[1] + 0.5 + h * Math.sin(f)]
    }))
    const fade = seg(age, 30, 90) * 0.85
    brushOn(pen, path, { wide: (s) => 3.4 * Math.sin(Math.PI * s) ** 0.6, dry: 0.3, age: fade, seed: 41, tone: age < 30 ? 1 : 2 })
    brushOn(pen, path, { wide: (s) => 3.6 * Math.sin(Math.PI * s) ** 0.6, dry: 0.4, age: fade, seed: 42, tone: 3, shift: -2.6 })
    for (const [end, deg, long] of [[-1, -32, 8], [1, 24, 6]]) {
      const [x0, y0] = [x - bow - end * lean, PALM[1] + 0.5 + end * h]
      const [dx, dy] = dirOf(deg)
      const grow = 0.4 + 0.6 * out(age / 45)
      brushOn(pen, pathOf([[x0, y0], [x0 + dx * long * grow, y0 + dy * long * grow]]), { wide: brushWidth(1.6, 1.6, 0.4), dry: 0.4, age: fade, seed: 44 + end, tone: 2 })
    }
  }

  const WIND_FROM = DRAWN - 170
  fx("palm_wind", { ...BOX, ms: times((HIT + 780 - WIND_FROM) / 30, 30) },
    burst({ seed: 61, n: 10, at: HIT - WIND_FROM, from: [TARGET.x - 2, PALM[1]], spread: [2, 7], angle: [-25, 25], speed: [90, 170], drag: 2.5, gravity: 30, life: [180, 320], draw: "dot", keys: "HJQ", fade: 0.5 }),
    (c) => {
      const t = WIND_FROM + c.t
      const pen = inkPen()
      gatherOn(pen, t)
      pressOn(pen, t)
      bodyOn(pen, t)
      wavesOn(pen, t)
      peelsOn(pen, t)
      pushesOn(pen, t)
      impactOn(pen, t)
      strandsOn(pen, t)
      pen.done(c)
    })

  // The strike and the dust, as flat marks swept along the floor: off his foot as he steps in, under the gust, under the other man's feet.
  // [born, x, row, speed (px a ms), length]
  const STEP = inRoomAt(CASTER, casterAt(THRUST + 40).near.ankle)
  const DUSTS = [
    ...[-0.04, -0.025, 0.03, 0.045].map((vx, i) => [THRUST + 10, STEP[0] + (vx < 0 ? -1 : 3), 84 - (i % 2), vx, 3]),
    ...Array.from({ length: 9 }, (_, i) => { const born = RELEASE + 40 + i * 20; return [born, frontAt(born) - 5 + rand(i, 21) * 4, 82 + (i % 3), 0.07, 3 + rand(i, 22) * 3] }),
    ...Array.from({ length: 9 }, (_, i) => { const born = HIT + i * 40; return [born, footAt(born, i % 2 ? "near" : "far")[0] + 3, 84 + (i % 2), 0.05, 3 + rand(i, 23) * 2] }),
    ...Array.from({ length: 5 }, (_, i) => [HIT + 80 + i * 25, 128 + i * 4, 82 + (i % 3), 0.09, 4 + rand(i, 24) * 2]),
  ]
  const DUST_LIFE = 280
  // Thick bands of dust thrown back along the floor: off the caster's back foot and the other man's heels, kept off his boot as he slides.
  // [born, x, way, length, height, whose foot]
  const BACK_FOOT = inRoomAt(CASTER, casterAt(THRUST).far.ankle)
  const BANDS = [[RELEASE - 20, BACK_FOOT[0] - 3, -1, 16, 4], [HIT, footAt(HIT, "near")[0] + 4, 1, 22, 3, "near"], [HIT + 30, footAt(HIT, "far")[0] + 4, 1, 15, 2, "far"]]
  const bandsOn = (pen, t) => BANDS.forEach(([born, x0, way, long, tall, side], i) => {
    const age = t - born
    if (age < 0 || age >= 340) return
    const u = age / 340
    const tail = side ? Math.max(x0, footAt(Math.min(t, HIT + 360), side)[0] + 4) : x0
    const head = x0 + way * (long * out(age / 160) + age * 0.03)
    const len = Math.abs(head - tail)
    for (let a = 0; a <= len; a++) {
      const f = a / Math.max(1, len)
      const h = Math.round(tall * (1 - 0.5 * u) * Math.sin(Math.PI * Math.min(1, 0.2 + 0.85 * f)))
      const x = Math.round(tail + way * a)
      for (let k = 0; k < Math.max(1, h); k++) {
        if (hash(x * 3 + i * 11, 84 - k) < u * 0.75 + k * 0.08) continue
        pen.px(x, 84 - k, k < 2 ? (u < 0.4 ? "H" : u < 0.7 ? "J" : "Q") : u < 0.6 ? "J" : "Q")
      }
    }
  })
  // Where the other man's feet slid: two dry marks along the floor, drying away
  const scuffOn = (pen, t) => {
    const dry = seg(t, HIT + 400, HIT + 740)
    if (t < HIT || dry >= 1) return
    for (const [side, row] of [["far", 84], ["near", 85]]) {
      const x0 = Math.round(footAt(HIT, side)[0])
      const x1 = Math.round(footAt(Math.min(t, HIT + 360), side)[0]) - 3
      for (let x = x0; x <= x1; x++) if (hash(x * 5 + row, row) >= dry * 1.1 + 0.08) pen.px(x, row, dry < 0.3 ? "H" : "J")
    }
  }
  fx("palm_dust", { ...BOX, ms: times((HIT + 720 - THRUST) / 30, 30), hits: [{ frame: (HIT - THRUST) / 30, freeze: 60, shake: { amp: 2, ms: 160 } }] }, (c) => {
    const t = THRUST + c.t
    const pen = canvas()
    pen.onFloor(85)
    scuffOn(pen, t)
    bandsOn(pen, t)
    DUSTS.forEach(([born, x0, row, vx, long], i) => {
      const age = t - born
      if (age < 0 || age >= DUST_LIFE) return
      const u = age / DUST_LIFE
      const x = x0 + vx * age
      const len = long * (1 + age / 300)
      const key = u < 0.45 ? "J" : "Q"
      for (let a = 0; a <= len; a++) {
        const px = Math.round(vx >= 0 ? x - a : x + a)
        if (hash(px + i * 7, row) < u * 0.7) continue
        pen.px(px, row, key)
        if (u < 0.35 && a > len * 0.3 && a < len * 0.8) pen.px(px, row - 1, "Q")
      }
    })
    pen.done(c)
  })

  anim("palm", { ...STAGE, tracks: ["paper",
    { asset: "palm_wind", ...SPOT, at: WIND_FROM, veil: WIND },
    // as it strikes, a dotted grey shade of him behind him, toward the wind, so he keeps his outline
    { asset: "_pushed", x: TARGET.x - 2, y: TARGET.y, show: [HIT, HIT + 90], as: [["v", 60], ["u", 30]], fade: 0.5 },
    { asset: "_pushed", ...TARGET, until: TARGET_DONE }, { asset: "_idle_left", x: TARGET.x + SLIDE, y: TARGET.y, at: TARGET_DONE, until: TOTAL },
    { asset: "_push", ...CASTER, until: CASTER_DONE }, { asset: "_idle", ...CASTER, at: CASTER_DONE, until: TOTAL },
    { asset: "palm_dust", ...SPOT, at: THRUST },
  ] })
}
