// One man draws the life out of another: it lifts off the other's limbs into his chest and runs to the hand; the other pales and sinks, then it snaps.
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ q: "#7a1518", r: "#b5201f", R: "#e23a2c", L: "#f8604a", g: "#fb9484", C: "#fde4d8", w: "#ffffff" }) // his life, dark to light
pal({ a: "#e8d2c4", c: "#c4b5ac", d: "#9d9690", e: "#7c7a78", h: "#86847f", i: "#6f6e6b", j: "#5b5b5a", m: "#4b4b4b" }) // what is left of a man's colour: skin, then far limbs, full to empty
pal({ t: "#7a3440", u: "#a83a3c" }) // strengths of the glow round the stream
const [LINK, DRAIN, CUT, POWER] = [560, 640, 2320, 2480]
const END = POWER + 480
const [CASTER, TARGET] = [{ x: 32, y: 84 }, { x: 120, y: 84 }]
const GLOWS = "12345678qrRLgCwtuacdehijm"

// He holds out his hand and hauls as on a heavier rope; at the snap he takes his fist to his chest
const DRAINER_KEYS = [...idleLead(), [320, { shift: -0.5, lean: -1, down: 1, nearHand: [6, 0], farHand: [-6, 8], nearFoot: 17, nearLift: 1.5 }], [480, { shift: 0.5, lean: 0.5, down: 1.5, nearHand: [11.6, -2], farHand: [-7, 6], nearFoot: 19 }], [LINK, { shift: 0, lean: -0.5, down: 1.6, nearHand: [11.6, -1.5], farHand: [-7, 6], nearFoot: 19 }],
  [DRAIN, { shift: -0.5, lean: -1.5, down: 2.2, nearHand: [11.4, -2.5], farHand: [-7, 5], nearFoot: 19 }], [1200, { shift: -1, lean: -2.5, down: 2.6, nearHand: [11, -2], farHand: [-7.5, 5], nearFoot: 19 }], [1800, { shift: -1.5, lean: -3.5, down: 3, nearHand: [10.5, -1.5], farHand: [-8, 5], nearFoot: 19 }], [CUT, { shift: -2, lean: -4.5, down: 3.2, nearHand: [9.5, -1], farHand: [-8, 5], nearFoot: 19 }],
  [CUT + 80, { shift: -0.5, lean: -1, down: 2.4, nearHand: [4, 3], farHand: [-3, 7], nearFoot: 19 }], [POWER, { shift: 0.5, lean: -1.5, down: 0.8, nearHand: [7, 3], farHand: [-7, 3], nearFoot: 19 }], [POWER + 120, { shift: 1, lean: -0.5, down: 0.2, nearHand: [10, 2], farHand: [-10, 2], nearFoot: 19 }], [POWER + 280, { shift: 1, lean: -0.5, down: 0.3, nearHand: [9.5, 3], farHand: [-9.5, 3], nearFoot: 19 }],
  [POWER + 520, { shift: 0, lean: -0.5, down: 0.8, nearHand: [7, 8], farHand: [-7, 8], nearFoot: 19 }], [POWER + 720, { lean: 0, down: 0.6, nearFoot: 17, nearLift: 2 }], [POWER + 840, { nearFoot: 15 }], [POWER + 960, {}]]
const DRAINER_DONE = moves("_drainer", DRAINER_KEYS)

// It lifts him onto his toes, arms left behind; he sinks as it goes out of him, drops at the snap, then gets up
const FROM = 320
const fromHim = (t) => t - FROM
const DRAINED_KEYS = [[0, idleHow(FROM)], [fromHim(LINK) - 40, { lean: -1.5, nearHand: [6, 7], farHand: [2, 8.5] }], [fromHim(DRAIN), { shift: 5, lean: -8, air: 3.5, nearHand: [-1.5, 11.5], farHand: [-4, 11], nearFoot: 14, farFoot: 9 }], [fromHim(1220), { shift: 4.6, lean: -7.5, air: 3.6, nearHand: [-1, 11.5], farHand: [-3.5, 11], nearFoot: 14, farFoot: 9 }],
  [fromHim(1820), { shift: 2.6, lean: -4.5, air: 2, down: 0.3, nearHand: [-0.5, 11.5], farHand: [-3, 11], nearFoot: 14, farFoot: 9 }], [fromHim(CUT), { shift: 0.5, lean: 0.5, down: 2, chest: 0.6, nearHand: [0, 11], farHand: [-2.5, 11], nearFoot: 14, farFoot: 8 }],
  [fromHim(CUT) + 120, { shift: 0, lean: 3, down: 6, chest: 1.2, nearHand: [0, 11], farHand: [-1, 11], nearFoot: 16, nearLift: 1.5, farFoot: 3, farLift: 1 }], [fromHim(CUT) + 320, { shift: 0, lean: 6, down: 9, chest: 1.4, nearHand: [2, 11], farHand: [1, 11], nearFoot: 18, farFoot: -0.5 }], [fromHim(CUT) + 560, { shift: 0, lean: 5.5, down: 8.8, chest: 1.4, nearHand: [2.5, 11], farHand: [1, 11], nearFoot: 18, farFoot: -0.5 }],
  [fromHim(CUT) + 860, { shift: 0, lean: 3, down: 5, chest: 0.8, nearHand: [3, 10.5], farHand: [-1, 10.5], nearFoot: 17, farFoot: 2.5, farLift: 1.5 }], [fromHim(CUT) + 1120, { lean: 1, down: 1.8, nearFoot: 16, farFoot: 6 }], [fromHim(CUT) + 1280, {}]]
const DRAINED_DONE = moves("_drained", DRAINED_KEYS, { face: -1, chestFirst: true })
const drainedPose = motion(DRAINED_KEYS, { face: -1, chestFirst: true })
const TOTAL = Math.max(DRAINER_DONE, FROM + DRAINED_DONE) + 160
// Where the scene draws them (c.point, by figure name): the drained man's chest, the other's hand and chest; none when drawn alone
const THEM = ["_idle_left", "_drained"]
const HIM = ["_drainer", "_idle"]
const placesOf = (c) => {
  if (!c.point("chest", c.t, THEM) || !c.point("chest", c.t, HIM)) return undefined
  // read once per t: the stream reads them for every px. heads: both men's, that the motes keep off
  return {
    chest: once((t) => c.point("chest", t, THEM)),
    hand: once((t) => c.point("nearHand", t, HIM)),
    heart: once((t) => c.point("chest", t, HIM)),
    heads: once((t) => [c.point("head", t, THEM), c.point("head", t, HIM)].filter(Boolean)),
  }
}

// The stream: a line from his chest to the hand, sagging up in the middle, three strands winding round it; s runs chest to hand
const onStream = (at, t, s, j) => {
  const [a, b] = [at.chest(t), at.hand(t)]
  const wave = Math.sin(Math.PI * s) ** 0.7 * (j === 0 ? 2 : 4.5) * Math.sin(s * (9 + j * 3) - t * 0.016 + j * 2.1)
  return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s - (9 + 2 * Math.sin(t * 0.004)) * Math.sin(Math.PI * s) + wave]
}
// It shoots from the hand to his chest; at the snap its near end runs into the hand last
const shownFrom = (t) => (t < DRAIN ? 1 - seg(t, LINK, DRAIN) : seg(t, CUT, CUT + 160))
const stream = (pen, t, at) => {
  if (t < LINK || t >= CUT + 160) return
  const from = shownFrom(t)
  for (const j of [1, 2]) for (let n = 0; n <= 110; n++) {
    const s = n / 110
    if (s < from) continue
    const [x, y] = onStream(at, t, s, j)
    pen.px(Math.round(x), Math.round(y), s < 0.5 ? "q" : "r")
  }
  for (let n = 0; n <= 110; n++) {
    const s = n / 110
    if (s < from) continue
    const [x, y] = onStream(at, t, s, 0)
    discOn(pen, x, y, 1 + 0.5 * s, s < 0.35 ? "r" : "R")
  }
  for (let n = 0; n <= 110; n++) {
    const s = n / 110
    if (s < from) continue
    const [x, y] = onStream(at, t, s, 0)
    pen.px(Math.round(x), Math.round(y), s < 0.35 ? "R" : s < 0.75 ? "L" : "g")
  }
}
// Beads along it, quicker and bigger near the hand, closer together as it goes on
const BEADS = []
for (let at = DRAIN - 40, i = 0; at < CUT; i++) {
  BEADS.push({ at, j: i % 3 })
  at += 110 - 50 * seg(at, DRAIN, CUT)
}
const beads = (pen, t, at) => {
  for (const b of BEADS) {
    const u = (t - b.at) / 440
    if (u <= 0 || u >= 1) continue
    const s = u ** 1.6
    if (s < shownFrom(t)) continue
    const [x, y] = onStream(at, t, s, b.j)
    const r = 1.2 + 1.8 * s
    discOn(pen, x, y, r, "L")
    discOn(pen, x, y, r * 0.6, s > 0.5 ? "w" : "C")
  }
}
// Motes that drift up off the stream
const MOTES = Array.from({ length: 34 }, (_, i) => ({ at: DRAIN + i * 48, s: hash(i, 1), j: i % 3, life: 240 + 280 * hash(i, 2), up: 0.012 + 0.02 * hash(i, 3), x: (hash(i, 4) - 0.5) * 0.02 }))
const motes = (pen, t, at) => {
  for (const m of MOTES) {
    const age = t - m.at
    if (age < 0 || age >= m.life) continue
    const [x, y] = onStream(at, m.at, m.s, m.j)
    const [mx, my] = [Math.round(x + m.x * age), Math.round(y - m.up * age)]
    if (!inHeads(at.heads(t), mx, my)) pen.px(mx, my, "gLRrq"[Math.floor((age / m.life) * 5)])
  }
}
// Specks of light lift off his limbs and arc into his chest, as engine particles: a white head on a pink tail 3 px long that shortens as it fades, none on a face;
// listed before drain_fx's function so they go under the stream. Where the ith is born lifts off at t: a point along one of his limbs, by i
const liftOff = (t, point, i) => {
  const n = 11 + i
  const p = drainedPose(fromHim(t))
  const limbs = [[p.near.hand, p.near.elbow, p.near.shoulder], [p.far.hand, p.far.elbow, p.far.shoulder], [p.near.ankle, p.near.knee, p.hip], [p.far.ankle, p.far.knee, p.hip], [p.hip, chestOf(p)]]
  const cells = along(limbs[(n * 3) % 5].map((q) => inRoomAt(TARGET, q)))
  return cells[Math.floor((0.2 + 0.6 * hash(n, 61)) * (cells.length - 1))]
}
const SPECKS = { seed: 61, rate: 17, at: DRAIN, until: CUT - 500, from: liftOff, to: (t, point) => point("chest", t, THEM), angle: [-160, -20], speed: [25, 45], drag: 3, life: [380, 500], draw: "streak", long: 3, keys: "w", tail: "ggC", fade: 0.7, avoid: { head: 6.5 } }
// A hot place on his chest and on the hand that grows as it fills
const ends = (pen, t, at) => {
  if (t < LINK) return
  if (t < CUT) {
    const [x, y] = at.chest(t)
    const r = 2.4 + 0.8 * Math.sin(t * 0.03)
    discOn(pen, x, y, r + 1, "R")
    discOn(pen, x, y, r, "L")
    discOn(pen, x, y, r * 0.5, "C")
  }
  if (t < CUT + 160) {
    const [x, y] = at.hand(t)
    const fill = seg(t, DRAIN, CUT)
    const r = 1.8 + 2.6 * fill + 0.5 * Math.sin(t * 0.05)
    discOn(pen, x, y, r + 1, "R")
    discOn(pen, x, y, r, "L")
    discOn(pen, x, y, r * 0.55, "w")
  }
}
// When he takes it in: a ring out from him, a ring on the floor, sparks going up
const taken = (pen, t, at) => {
  const age = t - POWER
  if (age < 0 || age >= 420) return
  const [x, y] = at.heart(t)
  const v = age / 360
  if (v < 1) {
    const r = 6 + 28 * out(v)
    for (let deg = 0; deg < 360; deg += 2) {
      if (hash(Math.floor((deg + 10) / 40), 5) < 0.2 + 0.5 * v) continue
      const [dx, dy] = dirOf(deg)
      pen.px(Math.round(x + dx * r), Math.round(y + dy * r * 0.9), "CgLRrq"[Math.floor(v * 6)])
    }
  }
  const w = age / 420
  const r = 6 + 24 * out(w)
  floorRing(pen, CASTER.x + 2, 85, r, Math.min(6, r * 0.2), "gLRrq"[Math.floor(w * 5)], 1.05 - w, 30)
}
fx("drain_fx", { ...BOX, ms: [LINK, ...times((END - LINK) / 40, 40)] }, emit(SPECKS), (c) => {
  const t = c.t
  if (t < LINK) return
  c.scan("_drainer", CASTER.x, CASTER.y, { keys: "rLC", rows: 7, ms: 240, at: 1200, from: "right" })
  c.scan("_drainer", CASTER.x, CASTER.y, { keys: "rLC", rows: 7, ms: 240, at: 1700, from: "right" })
  c.scan("_drainer", CASTER.x, CASTER.y, { keys: "rLC", rows: 7, ms: 240, at: 2120, from: "right" })
  const pen = canvas()
  const at = placesOf(c)
  if (at) {
    motes(pen, t, at)
    stream(pen, t, at)
    ends(pen, t, at)
    beads(pen, t, at)
    taken(pen, t, at)
  }
  pen.done(c)
},
  burst({ seed: 3, n: 12, at: POWER, from: inRoomAt(CASTER, [34, 24]), spread: [4, 8], angle: [-130, -50], speed: [40, 110], drag: 2, life: [240, 480], draw: "streak", keys: "CgLRr", fade: 0.5 }),
  burst({ seed: 4, n: 8, at: CUT, from: [80, 52], spread: [14, 6], angle: [-140, -40], speed: [20, 60], gravity: 60, life: [220, 420], draw: "dot", keys: "gLRr", fade: 0.6 }))
fx("stream_glow", { ...BOX, ms: [LINK + 40, ...times((CUT + 200 - LINK - 40) / 40, 40)] }, (c) => {
  const at = placesOf(c)
  if (c.t < LINK || !at) return
  const pen = canvas()
  const from = shownFrom(c.t)
  for (const [r, key] of [[3.6, "t"], [2.2, "u"]]) for (let n = 0; n <= 70; n += 2) {
    const s = n / 70
    if (s >= from && from < 1) discOn(pen, ...onStream(at, c.t, s, 0), r, key)
  }
  pen.done(c)
})
const GLOW = { mix: "#e23a2c", steps: { t: 0.16, u: 0.32 }, by: { "12345678qrRLgCwtuacdehijmkMS": { gain: 0 } } }
// A dashed ring on the floor under him, turning, while it lasts
fx("drain_under", { ...BOX, ms: [LINK + 40, ...times((CUT + 160 - LINK - 40) / 40, 40)] }, (c) => {
  if (c.t < LINK) return
  const size = seg(c.t, LINK, DRAIN) * (1 - seg(c.t, CUT, CUT + 160))
  const r = 16 * size
  if (r > 2) {
    floorRing(c, TARGET.x, 85, r, r * 0.24, "R", 0.6, c.t * 0.12)
    floorRing(c, TARGET.x, 85, r * 0.65, r * 0.16, "r", 0.5, -c.t * 0.2)
  }
})
// What comes up off him when he is full, behind him
fx("power_fx", { ...BOX, ms: [POWER, ...times(16, 40)] }, (c) => {
  const left = 1 - seg(c.t, POWER, POWER + 680)
  if (c.t >= POWER && left > 0.05) c.aura("_drainer", CASTER.x, CASTER.y, { reach: [2, 9], keys: "CgLRrq", up: 0.5, power: left, speed: 60, seed: 5 })
})
// A red light from both ends and a flash when he takes it in
fx("drain_light", { ...BOX, ms: [LINK + 40, ...times((POWER + 400 - LINK - 40) / 40, 40)] }, (c) => {
  const at = placesOf(c)
  if (c.t < LINK || !at) return
  const lights = []
  if (c.t < CUT) lights.push([...at.chest(c.t), 0.5, 30])
  if (c.t < POWER) lights.push([...at.hand(c.t), 0.35 + 0.35 * seg(c.t, DRAIN, CUT), 34])
  if (c.t >= POWER) lights.push([...at.heart(c.t), 1.1 * Math.exp(-(c.t - POWER) / 110) * (1 - seg(c.t, POWER + 240, POWER + 400)), 70])
  c.lights(lights, { ...FEW_STEPS, falloff: 1.3 })
})

// His colours go a step at a time and come back the same way
const STEPS = ["kha", "kic", "kjd", "kme"]
const BACK = POWER + 360
const onGrid = (t) => Math.round(t / 40) * 40
const paleTracks = STEPS.flatMap((as, i) => {
  const goes = onGrid(DRAIN + ((CUT - DRAIN) * (i + 0.5)) / 4)
  const next = onGrid(DRAIN + ((CUT - DRAIN) * (i + 1.5)) / 4)
  const [backFrom, backTo] = [onGrid(BACK + (640 * (3 - i)) / 4), onGrid(BACK + (640 * (4 - i)) / 4)]
  const spans = i === 3 ? [[goes, backTo]] : [[goes, next], [backFrom, backTo]]
  return spans.map((show) => ({ asset: "_drained", ...TARGET, at: FROM, as, show }))
})
anim("drain", { ...STAGE, tracks: ["room", { asset: "stream_glow", ...SPOT, veil: GLOW }, { asset: "drain_under", ...SPOT },
  { asset: "power_fx", ...SPOT },
  { asset: "_idle_left", ...TARGET, until: FROM }, { asset: "_drained", ...TARGET, at: FROM, until: FROM + DRAINED_DONE }, { asset: "_idle_left", ...TARGET, at: FROM + DRAINED_DONE, until: TOTAL }, ...paleTracks,
  { asset: "_drainer", ...CASTER, as: "R", grow: 1, show: [1200, POWER + 80] }, { asset: "_drainer", ...CASTER, until: DRAINER_DONE }, { asset: "_idle", ...CASTER, at: DRAINER_DONE, until: TOTAL },
  { asset: "_drainer", ...CASTER, show: [POWER, POWER + 200], as: [["w", 40], ["qRg", 160]] },
  { asset: "drain_light", ...SPOT, veil: fewLightOf("#ff6a50", GLOWS) }, { asset: "drain_fx", ...SPOT }] })
