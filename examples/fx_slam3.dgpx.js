// A man pulls three stones out of the floor with his mind and slams them down one after another: one hand, the other, then both. The
// last blow breaks them all. Layers: cracks and holes, him, the stones, dust behind and in front, and a violet light.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
include("stone_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ z: "#1c181f", A: "#3c363f", B: "#5a5358", G: "#7c746f", H: "#a1978a", J: "#cabfad" }) // the stones, dark to light
pal({ w: "#ffffff", C: "#f1dcff", V: "#cf8cff", n: "#9a58ea", U: "#6634ad" }) // what holds them, light to dark
pal({ d: "#181522", D: "#231f30", E: "#7a6f8e" }) // the holes and cracks, and raised floor
pal({ t: "#6f6a80", u: "#8f8aa0", v: "#afaac0" }) // strengths of a veil
const [STIR, CHOPS, HEAL, END] = [160, 1360, 2720, 3120]
const WHERE = { x: 28, y: 84 } // where he stands, level with the middle of the holes

// He reaches out and his arm comes up with the stones
const READY = { down: 0.5, shift: -0.5, lean: -2, farHand: [-9, 2], nearHand: [10.5, -6] }
const RAISE = [[0, {}], [STIR, { down: 0.6, chest: 0.3, farHand: [-6, 9], nearHand: [8, 6] }], [320, { down: 1.2, shift: 0.3, lean: 0.6, chest: 0.5, farHand: [-8, 6], nearHand: [11, -2] }],
  [640, { down: 0.8, lean: -0.5, chest: 0.3, farHand: [-8, 5], nearHand: [11, -4] }], [1120, READY], [1280, { ...READY, down: 0.8 }], [CHOPS, { down: 0.2, shift: -1, lean: -3, farHand: [-8, 0], nearHand: [10, -6.5] }]]
moves("_ready", RAISE, { step: 80 })
// Three chops: near hand, far hand, then both with a stride; what is above his hips follows by a step, so its keys come a step early
const FIRST = { down: 2.5, shift: 1.5, lean: 4, chest: 2, farHand: [-8, -3], nearHand: [10, 6], nearFoot: 16 }
const SECOND = { down: 2.8, shift: 1.8, lean: 4.5, chest: 2.2, farHand: [10, 6.5], nearHand: [-8, -2], nearFoot: 16.5 }
const LAST = { down: 4.5, shift: 3, lean: 6.5, chest: 3, farHand: [8, 8], nearHand: [9, 8], nearFoot: 18 }
const CHOPPED = [[0, RAISE[RAISE.length - 1][1]], [40, { shift: -0.3, lean: -1, farHand: [-8, -1], nearHand: [11, -4.5] }], [80, { ...FIRST, down: 1.5, shift: 0.8 }], [120, FIRST], [200, FIRST],
  [280, { down: 1, shift: 0.5, lean: -0.5, chest: 0.6, farHand: [10.5, -5.5], nearHand: [-7, 6], nearFoot: 16 }], [320, { down: 0.5, shift: 0.2, lean: -2, chest: 0.2, farHand: [11.5, -3.5], nearHand: [-8, 4], nearFoot: 16 }],
  [360, { down: 0.8, shift: 0.5, lean: 0.5, chest: 0.5, farHand: [11, 0], nearHand: [-8, 2], nearFoot: 16 }], [400, { ...SECOND, down: 1.5, shift: 1 }], [440, SECOND], [520, SECOND],
  [560, { down: 0.8, shift: 0.2, lean: -1.5, chest: 0.4, farHand: [9, -6], nearHand: [9, -5], nearFoot: 15, nearLift: 2 }], [640, { down: -0.3, shift: -1.5, lean: -4, farHand: [9, -7], nearHand: [10, -6.5], nearFoot: 13, nearLift: 3 }],
  [680, { shift: 0.5, lean: 1, chest: 1, farHand: [11, -1], nearHand: [11.5, -1], nearFoot: 16, nearLift: 2 }], [720, { ...LAST, down: 2.5, shift: 1.5, nearFoot: 17, nearLift: 1 }], [760, LAST], [840, LAST],
  [920, { down: 4, shift: 2.2, lean: 4.5, chest: 2.4, farHand: [8, 8], nearHand: [9, 8], nearFoot: 18 }], [1000, { down: 3.5, shift: 1.2, lean: 2, chest: 1.6, farHand: [5, 8.5], nearHand: [8, 6.5], nearFoot: 17.5 }]]
moves("_chops", CHOPPED, { step: 40 })
const SPENT = 1040
const STAND = [[0, CHOPPED[CHOPPED.length - 1][1]], [240, { down: 1.5, shift: 0.5, lean: 0.5, chest: 0.5, farHand: [-7, 7], nearHand: [7, 7], nearFoot: 16, nearLift: 2 }], [480, {}]]
const STOOD = moves("_stand", STAND, { step: 80 })

// A stone: a mesh of facets toned by facing, cut to size, with the hands that bring it down
const ROCK_CRACKS = [[[-2, -23], [3, -11], [-2, 0], [2, 9]], [[-23, -5], [-10, -3], [-2, 0], [-8, 9], [-6, 21]], [[25, -2], [12, 3], [2, 9], [11, 20]]]
const STONES = [
  { x: 70, hole: 85, high: 42, rip: 320, hit: 1480, size: 0.46, flip: 1, turn: 0, hands: ["near"], breaks: 2280, far: 46, shake: { amp: 2, ms: 200 }, freeze: 40 },
  { x: 100, hole: 85, high: 24, rip: 480, hit: 1800, size: 0.52, flip: -1, turn: 18, hands: ["far"], breaks: 2360, far: 58, shake: { amp: 3, ms: 240 }, freeze: 50 },
  { x: 130, hole: 85, high: 38, rip: 640, hit: 2120, size: 0.58, flip: 1, turn: -14, hands: ["near", "far"], breaks: 2480, far: 84, shake: { amp: 4, ms: 360 }, freeze: 80 },
].map((s, id) => {
  const [dx, dy] = dirOf(s.turn)
  const cut = ([x, y]) => {
    const [a, b] = [x * s.flip * s.size, y * s.size]
    return [a * dx - b * dy, a * dy + b * dx]
  }
  const points = ROCK_POINTS.map((p) => [...cut(p), p[2] * s.size])
  const faces = facetsOf(points)
  const specks = Array.from({ length: 14 }, (_, i) => [...cut([-22 + 44 * hash(i + id * 50, 71), -20 + 40 * hash(i + id * 50, 72)]), hash(i + id * 50, 73) < 0.65 ? "A" : "J"])
  return { ...s, id, points, faces, specks, cracks: ROCK_CRACKS.map((l) => l.map(cut)), rx: 26 * s.size + 1, ry: 3.6, sit: s.hole + 3 - 22 * s.size }
})
const HITS = STONES.map((s) => s.hit)
// Where each stone is: out of the floor, up to its place, wavering, then down faster and faster
function stoneAt(s, t) {
  const bob = (at) => 1.2 * Math.sin(at / 110 + s.id * 2)
  const start = s.sit + 26 * s.size
  if (t < s.rip + 160) return { y: start + (s.sit - 3 - start) * out((t - s.rip) / 160), deg: 3 * Math.sin((t - s.rip) / 40) }
  if (t < s.rip + 480) return { y: s.sit - 3 + (s.high + bob(s.rip + 480) - s.sit + 3) * out((t - s.rip - 160) / 320), deg: -2 * Math.sin((t - s.rip) / 120) }
  const when = Math.min(t, s.hit - 120)
  const held = { y: s.high + bob(when) - 3 * soft((when - s.hit + 240) / 120), deg: -2 * Math.sin((when - s.rip) / 120) - 5 * soft((when - s.hit + 240) / 120) }
  if (t < s.hit - 120) return held
  if (t < s.hit) {
    const u = (t - s.hit + 120) / 120
    return { y: held.y + (s.sit + 1 - held.y) * u ** 2.4, deg: held.deg + 8 * u }
  }
  return { y: s.sit + (t < s.hit + 80 ? 1 : 0), deg: 3 }
}
const rimAt = (s, x) => (Math.abs(x - s.x) < s.rx ? s.hole + s.ry * Math.sqrt(1 - ((x - s.x) / s.rx) ** 2) : 96)
const turned = (s, deg, y) => (p) => {
  const [a, b] = turn([p[0], p[1]], [0, 0], deg)
  return [a + s.x, b + Math.round(y)]
}
function stoneCells(s, y, deg) {
  const place = turned(s, deg, y)
  const at = s.points.map(place)
  const cells = new Map()
  for (const { f, key } of s.faces) tri(cells, at[f[0]], at[f[1]], at[f[2]], key, (x, y) => y < rimAt(s, x))
  for (const [a, b, key] of s.specks) {
    const [p, q] = place([a, b])
    const where = Math.round(q) * 160 + Math.round(p)
    if (cells.has(where)) cells.set(where, key)
  }
  return cells
}
// More cracks with each blow after its own
function stoneCracks(pen, s, t, p) {
  const place = turned(s, p.deg, p.y)
  const stage = Math.max(0, HITS.filter((at) => t >= at).length - s.id)
  s.cracks.slice(0, stage).forEach((line) => {
    for (const [x, y] of along(line.map(place))) if (y < rimAt(s, x)) pen.px(x, y, "z")
  })
}
// What it breaks into: its own facets, sliding apart and down, lying a while
function pieces(s, t) {
  const cells = new Map()
  const p = stoneAt(s, s.breaks)
  const at = s.points.map(turned(s, p.deg, p.y))
  const age = t - s.breaks
  s.faces.forEach(({ f, key }, i) => {
    const seed = s.id * 40 + i
    const gone = 380 + 240 * hash(seed, 5)
    if (age >= gone) return
    const when = Math.max(0, age - 60 * hash(seed, 1))
    const [a, b, c] = f.map((j) => at[j])
    const [mx, my] = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]
    const [ox, oy] = [mx - s.x, my - p.y]
    const long = Math.hypot(ox, oy) || 1
    const floor = s.hole - 2 + 6 * hash(seed, 4)
    const [gx, gy] = [(ox / long) * (3 + 8 * hash(seed, 2)) * (1 - Math.exp(-when / 150)), Math.min(floor - my, 0.0011 * when * when * 0.5)]
    const [rx, ry] = dirOf(Math.min(when, 240) * (hash(seed, 3) - 0.5) * 0.5)
    const size = 1 - seg(age, gone - 200, gone)
    const placed = [a, b, c].map(([x, y]) => {
      const [u, w] = [(x - mx) * size, (y - my) * size]
      return [mx + gx + u * rx - w * ry, my + gy + u * ry + w * rx]
    })
    tri(cells, placed[0], placed[1], placed[2], key)
  })
  return cells
}
// Pebbles each stone takes up: from the floor to an orbit round it. They fall with it, later than it
const PEBBLES = STONES.flatMap((s) => Array.from({ length: 3 }, (_, i) => {
  const seed = s.id * 10 + i
  return { s, seed, x: s.x - 18 + hash(seed, 1) * 36, y: 81 + hash(seed, 2) * 8, at: s.rip + hash(seed, 3) * 240, deg: hash(seed, 4) * 360, r: 19 + hash(seed, 5) * 7, spin: 0.14 + hash(seed, 6) * 0.1, size: 1.5 + hash(seed, 7) * 1.1 }
}))
function pebbles(pen, t, behind) {
  for (const b of PEBBLES) {
    const { s } = b
    if (t < b.at || t >= s.hit) continue
    const when = Math.min(t, s.hit - 120)
    const deg = b.deg + b.spin * when
    const p = stoneAt(s, when)
    const [ox, oy] = [s.x + b.r * Math.cos((deg * Math.PI) / 180), p.y + 0.42 * b.r * Math.sin((deg * Math.PI) / 180)]
    const share = soft((when - b.at) / 360)
    const y = b.y + (oy - b.y) * share + (t > s.hit - 120 ? 0.0042 * (t - s.hit + 120) ** 2 : 0)
    if (Math.sin((deg * Math.PI) / 180) < 0 === behind && y < 87) chunk(pen, b.x + (ox - b.x) * share, y, deg, b.size, b.seed, "V")
  }
}
// What goes from a hand to a stone: the hand as the scene draws it (c.point), none when the rock is drawn alone
function link(pen, t, s, hand) {
  if (!hand) return
  const [hx, hy] = hand
  const p = stoneAt(s, t)
  const [ex, ey] = [s.x - 15, p.y]
  const [mx, my] = [(hx + ex) / 2, Math.min(hy, ey) - 6]
  for (let i = 0; i <= 36; i++) {
    const u = i / 36
    const x = (1 - u) ** 2 * hx + 2 * u * (1 - u) * mx + u * u * ex
    const y = (1 - u) ** 2 * hy + 2 * u * (1 - u) * my + u * u * ey + 1.2 * Math.sin(u * 11 - t / 46) * Math.sin(Math.PI * u)
    const flow = (((u * 4 - t / 160) % 1) + 1) % 1
    if (flow < 0.28) pen.px(Math.round(x), Math.round(y), flow < 0.12 ? "C" : "V")
    else if (i % 2 === 0) pen.px(Math.round(x), Math.round(y), "U")
  }
}
// Which hand holds what at each time: the near one lifts them all, then each chop's own
const handsAt = (t) => {
  if (t < STIR) return []
  if (t < HITS[0] + 80) return ["near"]
  if (t < HITS[1] + 80) return ["far"]
  return t < HITS[2] + 200 ? ["near", "far"] : []
}
const SLABS = STONES.flatMap((s) => [[s, -s.rx - 8, 8, 1], [s, s.rx + 1, 7, -1]])
function slabs(pen, t) {
  SLABS.forEach(([s, x0, w, slope], i) => {
    const age = t - s.hit
    if (age < 0) return
    const h = 6 * s.size * 1.6 * Math.exp(-age / 500) * (1 - seg(t, HEAL - 200, END - 200))
    if (h < 0.6) return
    for (let a = 0; a < w; a++) {
      const edge = (h * (i % 2 ? a : w - a)) / w
      const top = Math.round(s.hole - 1 + (slope * a) / w - edge)
      pen.px(s.x + x0 + a, top - 1, "z")
      pen.px(s.x + x0 + a, top, "E")
      pen.rect(s.x + x0 + a, top + 1, 1, Math.max(1, Math.round(edge)), "D")
    }
  })
}
const RAYS = Array.from({ length: 7 }, (_, i) => [-160 + i * 23 + hash(i, 41) * 8, 12 + hash(i, 42) * 12])

const ROCK_MS = [STIR, ...times(15, 80), ...times(26, 40), ...times(9, 80)]
fx("rock_fx", { ...BOX, ms: ROCK_MS, hits: [{ frame: frameOf(ROCK_MS, STIR), shake: { amp: 1, ms: 160 } }, ...STONES.map((s) => ({ frame: frameOf(ROCK_MS, s.hit), freeze: s.freeze, shake: s.shake })), { frame: frameOf(ROCK_MS, STONES[2].breaks), shake: { amp: 1, ms: 120 } }] }, (c) => {
  const t = c.t
  const pen = canvas()
  pebbles(pen, t, true)
  for (const s of STONES) {
    if (t < s.rip) continue
    if (t >= s.breaks) {
      const cells = pieces(s, t)
      around(cells, 1, (x, y) => pen.px(x, y, "z"))
      put(pen, cells)
      continue
    }
    const [held, flash] = [t < s.hit, t >= s.hit && t < s.hit + 40]
    // only the stone being lifted or the next to fall glows; the others wait dimmed
    const focus = t < s.rip + 480 || s.id === STONES.findIndex((o) => t < o.hit)
    const p = stoneAt(s, t)
    const cells = stoneCells(s, p.y, p.deg)
    if (t >= s.hit - 120 && t < s.hit) {
      for (let i = 0; i < 4; i++) {
        const x = s.x - 12 + Math.floor(hash(i + s.id * 20, 51) * 24)
        const long = 5 + hash(i + s.id * 20, 52) * 12 * ((t - s.hit + 160) / 160)
        pen.rect(x, Math.round(p.y - 8 - long), 1, Math.round(long), hash(i + s.id * 20, 53) < 0.4 ? "n" : "U")
      }
    }
    if (held && focus) around(cells, 2, (x, y) => {
      if (y < rimAt(s, x) && smooth(x * 0.4, y * 0.4 - t / 60, 22 + s.id) < 0.5) pen.px(x, y, "n")
    })
    around(cells, 1, (x, y) => {
      if (y < rimAt(s, x)) pen.px(x, y, flash ? "C" : held ? (focus ? "V" : "U") : "z")
    })
    put(pen, cells)
    if (!flash) stoneCracks(pen, s, t, p)
  }
  pebbles(pen, t, false)
  // his hands, and what goes from them to a stone: as it comes up, and from his wind-up until it lands
  for (const s of STONES) {
    if (t >= s.rip && t < s.rip + 480) link(pen, t, s, c.point("nearHand"))
    if (t >= s.hit - 200 && t < s.hit - 40) for (const side of s.hands) link(pen, t, s, c.point(`${side}Hand`))
  }
  slabs(pen, t)
  for (const s of STONES) {
    if (t < s.hit || t >= s.hit + 80) continue
    for (const [deg, long] of RAYS) spike(pen, s.x + Math.cos((deg * Math.PI) / 180) * s.rx * 0.8, s.hole - 3 + Math.sin((deg * Math.PI) / 180) * 3, deg, long * s.size * 1.7 * (1 + (t - s.hit) / 80), "wCV")
  }
  pen.done(c)
},
  ...STONES.flatMap((s) => [
    burst({ seed: 60 + s.id, n: Math.round(16 * s.size), at: s.hit - 20, from: [s.x, s.hole - 5], spread: [s.rx * 0.7, 2], angle: [-175, -5], speed: [70, 170], drag: 3, gravity: 90, life: [100, 300], draw: "streak", keys: "wCVn", fade: 0.5 }),
    burst({ seed: 70 + s.id, n: Math.round(20 * s.size), at: s.hit - 20, from: [s.x, s.hole - 5], spread: [s.rx * 0.7, 2], angle: [-160, -20], speed: [40, 130], drag: 0.6, gravity: 480, floor: 87, bounce: 0.3, life: [300, 620], draw: "chunk", keys: "HGB" }),
    burst({ seed: 80 + s.id, n: 5, at: s.rip - 20, from: [s.x, s.hole - 3], spread: [8, 1], angle: [-150, -30], speed: [30, 90], gravity: 460, floor: 87, bounce: 0.3, life: [180, 360], draw: "chunk", keys: "HB" }),
    burst({ seed: 90 + s.id, n: 8, at: s.breaks - 20, from: [s.x, s.sit], spread: [s.rx * 0.6, 8], angle: [-170, -10], speed: [16, 56], gravity: 420, floor: 87, bounce: 0.3, life: [260, 520], draw: "chunk", keys: "HGB" }),
  ]))

// Under him and them: cracks, holes, floor rings, where each will land, and the flying pieces
const LINES = STONES.flatMap((s) => {
  const seed = s.id * 8
  const short = 10 + 14 * s.size
  return [[[s.x - s.rx * 0.5, s.hole - 1], [s.x - s.rx - short * 0.4, s.hole + 1], s.rip, seed + 3], [[s.x + s.rx * 0.5, s.hole], [s.x + s.rx + short * 0.4, s.hole - 1], s.rip, seed + 4],
    [[s.x - s.rx, s.hole], [s.x - s.rx - short * 1.6, s.hole + 3], s.hit, seed + 5], [[s.x + s.rx, s.hole - 1], [s.x + s.rx + short * 1.6, s.hole - 3], s.hit, seed + 6],
    [[s.x - s.rx * 0.7, 78], [s.x - s.rx - short * 0.5, 78 - short * 0.9], s.hit, seed + 7], [[s.x + s.rx * 0.6, 78], [s.x + s.rx * 0.8 + short * 0.4, 78 - short * 1.1], s.hit + 40, seed + 8]]
    .map(([a, b, at, line]) => ({ at, line, cells: along(jag(a, b, line, 0.22, 4)) }))
})
const CHUNKS = STONES.flatMap((s) => Array.from({ length: Math.round(16 * s.size) }, (_, i) => {
  const seed = s.id * 30 + i
  const [dx, dy] = dirOf(-170 + hash(seed, 31) * 160)
  const speed = 50 + 150 * hash(seed, 32)
  return { s, seed: seed + 100, x: s.x + dx * s.rx, y: s.hole - 3 + dy * 3, vx: dx * speed * 0.8, vy: dy * speed - 20, floor: 81 + 8 * hash(seed, 33), size: 1.2 + 2.6 * hash(seed, 34) * s.size * 1.5, deg: hash(seed, 36) * 360, turn: (hash(seed, 37) - 0.5) * 1000, gone: 460 + 400 * hash(seed, 38) }
}))
fx("ground_fx", { ...BOX, ms: [320, ...times(6, 80), 480, 80, ...times(26, 40), ...times(7, 80), 160] }, (c) => {
  const t = c.t
  const pen = canvas()
  const fade = seg(t, HEAL, END - 160)
  for (const { at, line, cells } of LINES) {
    if (t < at) continue
    const n = Math.floor(cells.length * out((t - at) / 120) * (1 - fade))
    for (let i = 0; i < n; i++) pen.px(cells[i][0], cells[i][1], "d")
    if (t - at < 160) for (let i = 0; i < n; i++) if (hash(line, i >> 1) < 0.7) pen.px(cells[i][0], cells[i][1], t - at < 80 ? "C" : "V")
  }
  for (const s of STONES) {
    if (t < s.rip - 80 || fade >= 1) continue
    const grown = out((t - s.rip + 80) / 280)
    const [rx, ry] = [(4 + (s.rx - 4) * grown) * (1 - fade), s.ry * (0.5 + 0.5 * grown) * (1 - fade)]
    for (let y = 78; y < 96; y++) for (let x = Math.floor(s.x - s.rx - 1); x <= s.x + s.rx + 1; x++) {
      const d = ((x - s.x) / rx) ** 2 + ((y - s.hole) / ry) ** 2
      if (d < 1) pen.px(x, y, d < 0.5 && y > s.hole - 1 ? "D" : "d")
    }
    if (t >= s.hit - 200 && t < s.hit) floorRing(pen, s.x, s.hole, s.rx + 8 - 8 * seg(t, s.hit - 200, s.hit), s.ry + 1, "V", 0.6, t / 3)
    const age = t - s.hit
    const ms = 240 + s.far * 2
    if (age >= 0 && age < ms) {
      const rxw = s.rx + (s.far - s.rx) * out(age / ms)
      floorRing(pen, s.x, s.hole, rxw, Math.min(95 - s.hole, 2.5 + rxw * 0.05), "wCVn"[Math.floor((age / ms) * 4)], age < 80 ? 1 : 0.8 - (age / ms) * 0.5)
    }
  }
  for (const b of CHUNKS) {
    const age = t - b.s.hit + 20
    if (age < 0 || age >= b.gone) continue
    const [x, y, deg] = flown(b, age)
    chunk(pen, x, y, deg, Math.max(1, b.size * (1 - seg(age, b.gone - 200, b.gone))), b.seed)
  }
  pen.done(c)
})

// Violet light round what he holds, and a flash from each blow, wider each time
fx("mind_light", { ...BOX, ms: [400, ...times(12, 80), ...times(26, 40), 80, END - 2480] }, (c) => {
  const t = c.t
  const on = []
  for (const s of STONES) {
    if (t < s.rip) continue
    const p = stoneAt(s, t)
    if (t < s.hit) on.push([s.x, p.y, 0.3 * seg(t, s.rip, s.rip + 480), 26])
    else if (t < s.hit + 360) on.push([s.x, 79, (0.5 + s.id * 0.3) * Math.exp(-(t - s.hit) / 120) * (1 - seg(t - s.hit, 200, 360)), 40 + s.id * 8])
  }
  c.lights(on, { ...FEW_STEPS, falloff: 1.3, squash: 0.9 })
})
// Dust from each blow: what rises goes behind the stones, what rolls along the floor in front; no dithered fade, faintest key last
const DUST = { draw: "puff", keys: "vut" }
fx("dust_back", { ...BOX, ms: [1480, ...times(23, 40), ...times(6, 80), 240] }, ...STONES.map((s) => burst({ ...DUST, seed: 110 + s.id, n: Math.round(14 * s.size), at: s.hit - 20, from: [s.x - s.id * 2, s.hole - 12], spread: [s.rx - s.id * 3, 6], angle: s.id === 2 ? [-130, -80] : [-140, -40], speed: [20, 60], drag: 2, gravity: -10, life: [400, 760], size: [2, 7] })))
fx("dust_fx", { ...BOX, ms: [1480, ...times(23, 40), ...times(9, 80)] }, ...STONES.flatMap((s) => [
  burst({ ...DUST, seed: 120 + s.id, n: Math.round(12 * s.size), at: s.hit - 20, from: [s.x - s.rx, 83], spread: [4, 1], angle: [172, 190], speed: [30, 90], drag: 2.4, gravity: -5, life: [320, 680], size: [2, 5] }),
  burst({ ...DUST, seed: 130 + s.id, n: Math.round(10 * s.size), at: s.hit - 20, from: [s.x + s.rx - (s.id === 2 ? 3 : 0), 83], spread: [3, 1], angle: [-10, 8], speed: s.id === 2 ? [4, 12] : [10, 60], drag: 2.4, gravity: -5, life: [320, 680], size: s.id === 2 ? [2, 3] : [2, 4] }),
  burst({ ...DUST, seed: 140 + s.id, n: 7, at: s.breaks - 20, from: [s.x, s.hole - 6], spread: [s.rx * 0.8, 4], angle: [-180, 180], speed: [6, 22], drag: 2, gravity: -5, life: [300, 560], size: [2, 5] }),
]))

// Thin, so that the stones show through it
const DUST_VEIL = { mix: "#a79bb0", steps: { t: 0.1, u: 0.2, v: 0.34 } }
// The light at each hand that holds a stone, pinned to it in the scene (c.point); the far one is out while that hand is within 7 px of his head
const glowOf = (side) => (c) => {
  if (!handsAt(c.t).includes(side)) return
  if (side === "far") {
    const [hand, head] = [c.point("farHand"), c.point("head")]
    if (!hand || !head || Math.hypot(hand[0] - head[0], hand[1] - head[1]) < 7) return
  }
  const pen = canvas()
  handGlow(pen, [8, 8], c.t, c.t < CHOPS ? seg(c.t, STIR, 800) : 1)
  pen.done(c)
}
fx("near_glow", { w: 17, h: 17, pivot: [8, 8], ms: ROCK_MS }, glowOf("near"))
fx("far_glow", { w: 17, h: 17, pivot: [8, 8], ms: ROCK_MS }, glowOf("far"))
anim("slam3", { ...STAGE, tracks: ["room", { asset: "mind_light", ...SPOT, veil: fewLightOf("#b77cff") }, { asset: "ground_fx", ...SPOT },
  { asset: "_ready", ...WHERE, until: CHOPS }, { asset: "_chops", ...WHERE, at: CHOPS, until: CHOPS + SPENT }, { asset: "_stand", ...WHERE, at: CHOPS + SPENT, until: CHOPS + SPENT + STOOD }, { asset: "_idle", ...WHERE, at: CHOPS + SPENT + STOOD, until: END + 80 },
  { asset: "dust_back", ...SPOT, veil: DUST_VEIL }, { asset: "rock_fx", ...SPOT }, { asset: "far_glow", pin: "farHand" }, { asset: "near_glow", pin: "nearHand" }, { asset: "dust_fx", ...SPOT, veil: DUST_VEIL }] })
