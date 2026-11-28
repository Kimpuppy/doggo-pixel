// A man pulls a great rock out of the floor with his mind, holds it up and slams it back down, in layers: cracks and the hole, him, the
// rock in a wavering band with pebbles round it, dust behind and in front of it, and a violet light.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
include("stone_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ z: "#1c181f", A: "#3c363f", B: "#5a5358", G: "#7c746f", H: "#a1978a", J: "#cabfad" }) // the rock, dark to light
pal({ w: "#ffffff", C: "#f1dcff", V: "#cf8cff", n: "#9a58ea", U: "#6634ad" }) // what holds it, light to dark
pal({ d: "#181522", D: "#231f30", E: "#7a6f8e" }) // the hole and its cracks, and raised floor
pal({ t: "#6f6a80", u: "#8f8aa0", v: "#afaac0" }) // strengths of a veil
const [STIR, RIP, UP, HELD, SLAM, HIT, BREAK, END] = [240, 480, 1040, 1440, 1840, 2000, 2640, 3680]
const HEAL = BREAK + 480 // the floor starts to go back
const [CX, SIT, HIGH] = [106, 65, 30]
const [HOLE_Y, HOLE_RX, HOLE_RY] = [85, 25, 5]
const WHERE = { x: 36, y: 84 } // where he stands: on the same line as the middle of the hole
const ROCK_MS = [STIR, ...times(20, 80), ...times(12, 40), ...times(17, 80)]

// He reaches out, his arm comes up with the rock, he draws himself up with his front foot lifted, and brings it all down
const TOP = { down: -0.3, shift: -1.5, lean: -4, farHand: [-8, -1], nearHand: [10, -6.5], nearFoot: 13, nearLift: 3 }
const RAISE = [[0, {}], [STIR, { down: 0.6, chest: 0.3, farHand: [-6, 9], nearHand: [8, 6] }],
  [RIP, { down: 1.5, shift: 0.5, lean: 1, chest: 0.6, farHand: [-8, 6], nearHand: [11, -2] }],
  [UP, { down: 1, lean: -1, chest: 0.4, farHand: [-9, 4], nearHand: [11, -4.5] }],
  [HELD, { down: 0.5, shift: -0.5, lean: -2.5, farHand: [-9, 2], nearHand: [10.5, -6] }],
  [1680, { down: 0.8, shift: -0.5, lean: -2.5, farHand: [-9, 2], nearHand: [10.5, -6] }], [SLAM, TOP]]
moves("_raise", RAISE, { step: 80 })
const LOW = { down: 4.5, shift: 3, lean: 6.5, chest: 3, farHand: [-8, -5], nearHand: [9, 8], nearFoot: 18 }
const SWING = [[0, TOP], [40, { shift: -0.5, lean: -1, farHand: [-8, -2], nearHand: [11, -5], nearFoot: 15, nearLift: 3 }],
  [80, { down: 2, shift: 1.5, lean: 3, chest: 1.5, farHand: [-9, -3], nearHand: [11.5, -1], nearFoot: 17, nearLift: 1 }],
  [120, { down: 3.5, shift: 2.5, lean: 6.5, chest: 3, farHand: [-8, -5], nearHand: [9, 7], nearFoot: 18 }],
  [160, LOW], [240, LOW], [320, { down: 4, shift: 2.2, lean: 4.5, chest: 2.4, farHand: [-8.5, -4], nearHand: [8, 6.5], nearFoot: 18 }],
  [400, { down: 3.5, shift: 1.2, lean: 2, chest: 1.6, farHand: [-9, -1], nearHand: [6.5, 4], nearFoot: 17.5 }],
  [480, { down: 3, shift: 1, lean: 1.5, chest: 1.2, farHand: [-8, 3], nearHand: [7, 5], nearFoot: 17.5 }]]
moves("_swing", SWING, { step: 40 })
const SWUNG = 560
const STAND = [[0, SWING[SWING.length - 1][1]], [240, { down: 1.5, shift: 0.5, lean: 0.5, chest: 0.5, farHand: [-7, 7], nearHand: [7, 7], nearFoot: 16, nearLift: 2 }], [480, {}]]
const STOOD = moves("_stand", STAND, { step: 80 })

// The rock: a mesh of facets that keep their tones as it turns. Where it is at each time, and how far it leans
const [POINTS, FACES] = [ROCK_POINTS, facetsOf(ROCK_POINTS)]
const SPECKS = Array.from({ length: 44 }, (_, i) => [-22 + 44 * hash(i, 71), -20 + 40 * hash(i, 72), hash(i, 73) < 0.65 ? "A" : "J"])
function rockAt(t) {
  if (t < UP) {
    const u = seg(t, RIP, UP) * 3
    const i = Math.min(2, Math.floor(u))
    const done = (i + out((u - i) / 0.7)) / 3
    return { y: SIT + 40 - 44 * done, deg: 3 * Math.sin(u * 2.4) }
  }
  if (t < HELD) return { y: SIT - 4 + (HIGH - SIT + 4) * out((t - UP) / (HELD - UP)), deg: -2 * Math.sin((t - UP) / 120) }
  const hover = 1.4 * Math.sin((t - HELD) / 110)
  const pull = -5 * soft((t - (SLAM - 240)) / 240)
  if (t < SLAM) return { y: HIGH + hover + pull, deg: -2 * Math.sin((t - UP) / 120) - 6 * soft((t - (SLAM - 240)) / 240) }
  if (t < HIT) {
    const from = HIGH + 1.4 * Math.sin((SLAM - HELD) / 110) - 5
    return { y: from + (SIT + 2 - from) * ((t - SLAM) / (HIT - SLAM)) ** 2.6, deg: -6 + 10 * ((t - SLAM) / (HIT - SLAM)) }
  }
  return { y: SIT + 2 - (t < HIT + 80 ? 0 : 1), deg: 4 }
}
const rimAt = (x) => (Math.abs(x - CX) < HOLE_RX ? HOLE_Y + HOLE_RY * Math.sqrt(1 - ((x - CX) / HOLE_RX) ** 2) : 96)
const turned = (deg) => POINTS.map(([x, y]) => turn([x, y], [0, 0], deg))
function rockCells(y, deg) {
  const [x0, y0] = [CX, Math.round(y)]
  const at = turned(deg).map(([a, b]) => [a + x0, b + y0])
  const cells = new Map()
  for (const { f, key } of FACES) tri(cells, at[f[0]], at[f[1]], at[f[2]], key, (x, y) => y < rimAt(x))
  const [dx, dy] = dirOf(deg)
  for (const [x, y, key] of SPECKS) {
    const where = Math.round(x * dy + y * dx + y0) * 160 + Math.round(x * dx - y * dy + x0)
    if (cells.has(where)) cells.set(where, key)
  }
  return cells
}
// Its cracks, in its own place: more with each blow
const CRACKS_ON_IT = [[[-2, -23], [3, -11], [-2, 0], [2, 9]], [[22, -12], [10, -6], [3, -11]], [[-23, -5], [-10, -3], [-2, 0], [-8, 9], [-6, 21]], [[2, 9], [12, 13], [11, 20]], [[25, -2], [12, 3], [2, 9]]]
const CRACK_TIMES = [HIT, HIT + 40, HIT + 320, BREAK - 160, BREAK - 80]
function rockCracks(pen, t, p) {
  const [dx, dy] = dirOf(p.deg)
  CRACKS_ON_IT.forEach((line, i) => {
    if (t < CRACK_TIMES[i]) return
    const cells = along(line.map(([x, y]) => [x * dx - y * dy + CX, x * dy + y * dx + Math.round(p.y)]))
    for (const [x, y] of cells) if (y < rimAt(x)) pen.px(x, y, "z")
  })
}

// What it breaks into: its own facets, sliding apart and down, lying a while
const BROKEN = FACES.map(({ key }, i) => ({ key, wait: 100 * hash(i, 1), far: 5 + 13 * hash(i, 2), turn: (hash(i, 3) - 0.5) * 0.5, floor: 87 + 7 * hash(i, 4), gone: 620 + 340 * hash(i, 5) }))
function pieces(t) {
  const cells = new Map()
  const p = rockAt(BREAK)
  const at = turned(p.deg).map(([a, b]) => [a + CX, b + Math.round(p.y)])
  FACES.forEach(({ f }, i) => {
    const s = BROKEN[i]
    const age = t - BREAK
    if (age >= s.gone) return
    const when = Math.max(0, age - s.wait)
    const [a, b, c] = f.map((j) => at[j])
    const [mx, my] = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]
    const [ox, oy] = [mx - CX, my - p.y]
    const long = Math.hypot(ox, oy) || 1
    const [gx, gy] = [(ox / long) * s.far * (1 - Math.exp(-when / 180)), Math.min(s.floor - my, 0.0011 * when * when * 0.5)]
    const landed = my + gy >= s.floor
    const [rx, ry] = dirOf((Math.min(when, landed ? 300 : when) * s.turn))
    const size = 1 - seg(age, s.gone - 280, s.gone)
    const placed = [a, b, c].map(([x, y]) => {
      const [u, w] = [(x - mx) * size, (y - my) * size]
      return [mx + gx + u * rx - w * ry, my + gy + u * ry + w * rx]
    })
    tri(cells, placed[0], placed[1], placed[2], s.key)
  })
  return cells
}

// Pebbles it takes up with it: from the floor to an orbit round it, in front and behind. They fall with it, later than it
const PEBBLES = Array.from({ length: 11 }, (_, i) => ({ x: CX - 36 + hash(i, 1) * 72, y: 81 + hash(i, 2) * 8, at: RIP + hash(i, 3) * 620, deg: hash(i, 4) * 360, r: 31 + hash(i, 5) * 9, spin: 0.1 + hash(i, 6) * 0.1, size: 1 + Math.floor(hash(i, 7) * 2.6) }))
function pebbleAt(s, t) {
  const when = Math.min(t, SLAM)
  const deg = s.deg + s.spin * when
  const p = rockAt(when)
  const [ox, oy] = [CX + s.r * Math.cos((deg * Math.PI) / 180), p.y + 0.42 * s.r * Math.sin((deg * Math.PI) / 180)]
  const share = soft((when - s.at) / 520)
  const fall = t > SLAM ? 0.0034 * (t - SLAM) ** 2 : 0
  return { x: s.x + (ox - s.x) * share, y: s.y + (oy - s.y) * share + fall, behind: Math.sin((deg * Math.PI) / 180) < 0 }
}
function pebbles(pen, t, behind) {
  if (t >= HIT || t < RIP) return
  for (const s of PEBBLES) {
    if (t < s.at) continue
    const p = pebbleAt(s, t)
    if (p.behind !== behind || p.y > 87) continue
    chunk(pen, p.x, p.y, s.deg + t * 0.1, 1.4 + s.size * 0.7, s.deg, "V")
  }
}
// What goes from his hand to it: a line with points of light that run along it.
function link(pen, t, hand) {
  if (!hand) return
  const [hx, hy] = hand
  const p = rockAt(t)
  const [ex, ey] = [CX - 22, p.y]
  const [mx, my] = [(hx + ex) / 2, Math.min(hy, ey) - 8]
  for (let i = 0; i <= 44; i++) {
    const u = i / 44
    const x = (1 - u) ** 2 * hx + 2 * u * (1 - u) * mx + u * u * ex
    const y = (1 - u) ** 2 * hy + 2 * u * (1 - u) * my + u * u * ey + 1.6 * Math.sin(u * 11 - t / 46) * Math.sin(Math.PI * u)
    const flow = (((u * 5 - t / 200) % 1) + 1) % 1
    if (flow < 0.24) pen.px(Math.round(x), Math.round(y), flow < 0.1 ? "C" : "V")
    else if (i % 2 === 0) pen.px(Math.round(x), Math.round(y), "U")
  }
}

// What flies when it lands: big pieces that turn and bounce
const CHUNKS = Array.from({ length: 20 }, (_, i) => {
  const deg = -172 + hash(i, 31) * 164
  const [dx, dy] = dirOf(deg)
  const speed = 70 + 170 * hash(i, 32)
  return { x: CX + dx * 20, y: 81 + dy * 3, vx: dx * speed, vy: dy * speed * 0.95 - 30, floor: 81 + 8 * hash(i, 33), size: 1.4 + 3.6 * hash(i, 34), seed: i + 70, deg: hash(i, 36) * 360, turn: (hash(i, 37) - 0.5) * 1000, gone: 620 + 520 * hash(i, 38) }
})
// Slabs of the floor at the hole's edge: they stand up as it comes out and again as it lands, and sink
const SLABS = [[-40, 83, 9, 2], [-33, 87, 8, 2], [-27, 80, 7, 1], [26, 80, 7, -1], [29, 85, 10, -2], [37, 82, 8, -2], [-14, 89, 10, 1], [6, 89, 11, -1]]
const slabHigh = (t, i) => {
  const up = (at, ms, top) => (t < at ? 0 : top * Math.exp(-(t - at) / ms))
  return up(RIP, 300, 3) + up(HIT + 20 * (i % 3), 900, 8) * (1 - seg(t, HEAL, END - 200))
}
function slabs(pen, t) {
  SLABS.forEach(([x0, y, w, slope], i) => {
    const h = slabHigh(t, i)
    if (h < 0.6) return
    for (let a = 0; a < w; a++) {
      const edge = (h * (i % 2 ? a : w - a)) / w
      const top = Math.round(y + (slope * a) / w - edge)
      pen.rect(CX + x0 + a, top - 1, 1, 1, "z")
      pen.px(CX + x0 + a, top, "E")
      pen.rect(CX + x0 + a, top + 1, 1, Math.max(1, Math.round(edge)), "D")
    }
  })
}
// A ring along the floor
const shock = (pen, t, at, ms, far, keys) => {
  const age = t - at
  if (age < 0 || age >= ms) return
  const rx = 24 + (far - 24) * out(age / ms)
  floorRing(pen, CX, HOLE_Y, rx, Math.min(6.4, 2.5 + rx * 0.05), keys[Math.floor((age / ms) * keys.length)], age < 80 ? 1 : 0.8 - (age / ms) * 0.5)
}
const RAYS = Array.from({ length: 9 }, (_, i) => [-170 + i * 20 + hash(i, 41) * 8, 16 + hash(i, 42) * 18])

// The rock with all that goes with it
fx("rock_fx", { ...BOX, ms: ROCK_MS, hits: [{ frame: frameOf(ROCK_MS, STIR), shake: { amp: 1, ms: 200 } }, { frame: frameOf(ROCK_MS, RIP), shake: { amp: 1, ms: 160 } }, { frame: frameOf(ROCK_MS, RIP + 160), shake: { amp: 2, ms: 160 } }, { frame: frameOf(ROCK_MS, RIP + 320), shake: { amp: 2, ms: 200 } }, { frame: frameOf(ROCK_MS, HIT), freeze: 90, shake: { amp: 5, ms: 420 } }, { frame: frameOf(ROCK_MS, BREAK), shake: { amp: 2, ms: 160 } }] }, (c) => {
  const t = c.t
  const pen = canvas()
  const [held, flash] = [t >= RIP && t < HIT, t >= HIT && t < HIT + 40]
  if (held || t >= HIT) {
    pebbles(pen, t, true)
    if (t < BREAK) {
      const p = rockAt(t)
      const cells = rockCells(p.y, p.deg)
      if (t >= SLAM && t < HIT) {
        for (const [back, key] of [[60, "U"], [40, "n"], [20, "V"]]) put(pen, rockCells(rockAt(t - back).y, rockAt(t - back).deg), key)
        for (let i = 0; i < 12; i++) {
          const x = CX - 21 + Math.floor(hash(i, 51) * 43)
          const long = 8 + hash(i, 52) * 26 * ((t - SLAM + 40) / 160)
          pen.rect(x, Math.round(p.y - 14 - long), 1, Math.round(long), hash(i, 53) < 0.4 ? "C" : "n")
        }
      }
      if (held) {
        const power = t < HELD ? seg(t, RIP, HELD) : 1
        around(cells, 3, (x, y) => {
          if (y < rimAt(x) && smooth(x * 0.3, y * 0.3 + t / 70, 21) < 0.3 + 0.25 * power) pen.px(x, y, "U")
        })
        around(cells, 2, (x, y) => {
          if (y < rimAt(x) && smooth(x * 0.4, y * 0.4 - t / 60, 22) < 0.35 + 0.3 * power) pen.px(x, y, "n")
        })
      }
      around(cells, 1, (x, y) => {
        if (y < rimAt(x)) pen.px(x, y, flash ? "C" : held ? "V" : "z")
      })
      put(pen, cells, flash ? "w" : undefined)
      if (!flash) rockCracks(pen, t, p)
    } else {
      const cells = pieces(t)
      around(cells, 1, (x, y) => pen.px(x, y, "z"))
      put(pen, cells)
    }
    pebbles(pen, t, false)
  }
  if (t >= RIP && t < SLAM + 80) link(pen, t, c.point("nearHand"))
  slabs(pen, t)
  // the blow itself: rays out from under it, rings along the floor, big pieces
  if (t >= HIT && t < HIT + 120) for (const [deg, long] of RAYS) spike(pen, CX + Math.cos((deg * Math.PI) / 180) * 18, 83 + Math.sin((deg * Math.PI) / 180) * 6, deg, long * (1 + (t - HIT) / 80), "wCV")
  pen.done(c)
},
  burst({ seed: 61, n: 24, at: HIT - 20, from: [CX, 79], spread: [20, 3], angle: [-175, -5], speed: [90, 210], drag: 3, gravity: 90, life: [120, 360], draw: "streak", keys: "wCVn", fade: 0.5 }),
  burst({ seed: 62, n: 26, at: HIT - 20, from: [CX, 79], spread: [22, 3], angle: [-160, -20], speed: [50, 170], drag: 0.6, gravity: 480, floor: 87, bounce: 0.3, life: [360, 800], draw: "chunk", keys: "HGB" }),
  burst({ seed: 63, n: 14, at: BREAK - 20, from: [CX, 61], spread: [18, 18], angle: [-170, -10], speed: [20, 70], gravity: 420, floor: 87, bounce: 0.3, life: [320, 720], draw: "chunk", keys: "HGB" }),
  burst({ seed: 64, n: 8, at: UP + 40, from: [CX, 77], spread: [14, 1], angle: [70, 110], speed: [4, 20], gravity: 480, floor: 85, life: [200, 340], draw: "chunk", keys: "BA" }),
  burst({ seed: 65, n: 8, at: UP + 160, from: [CX, 66], spread: [14, 1], angle: [70, 110], speed: [4, 20], gravity: 480, floor: 85, life: [240, 420], draw: "chunk", keys: "BA" }),
  burst({ seed: 66, n: 6, at: RIP - 20, from: [CX, 81], spread: [14, 2], angle: [-150, -30], speed: [30, 90], gravity: 460, floor: 87, bounce: 0.3, life: [200, 420], draw: "chunk", keys: "HB" }),
  burst({ seed: 67, n: 6, at: RIP + 160, from: [CX, 81], spread: [16, 2], angle: [-150, -30], speed: [40, 100], gravity: 460, floor: 87, bounce: 0.3, life: [200, 420], draw: "chunk", keys: "HB" }),
  burst({ seed: 68, n: 8, at: RIP + 320, from: [CX, 81], spread: [18, 2], angle: [-150, -30], speed: [50, 120], gravity: 460, floor: 87, bounce: 0.3, life: [200, 480], draw: "chunk", keys: "HB" }))

// Under him and it: cracks across the floor and up the wall, and the hole
const LINES = [[[CX - 12, 83], [CX - 34, 85], STIR, 3], [[CX + 12, 84], [CX + 36, 82], STIR, 4], [[CX - 6, 88], [CX - 20, 91], RIP, 5], [[CX + 8, 88], [CX + 22, 91], RIP, 6],
  [[CX - 30, 84], [CX - 62, 88], HIT, 7], [[CX + 30, 83], [CX + 50, 81], HIT, 8], [[CX - 26, 81], [CX - 48, 80], HIT + 40, 9], [[CX + 26, 87], [CX + 50, 90], HIT + 40, 10],
  [[CX - 18, 78], [CX - 36, 44], HIT, 11], [[CX + 19, 78], [CX + 34, 36], HIT, 12], [[CX - 36, 78], [CX - 52, 56], HIT + 40, 13], [[CX + 8, 78], [CX + 2, 54], HIT + 80, 14]]
  .map(([a, b, at, seed]) => ({ at, seed, cells: along(jag(a, b, seed, 0.22, 4)) }))
fx("ground_fx", { ...BOX, ms: [320, ...times(6, 80), 960, 80, ...times(12, 40), ...times(15, 80), 160] }, (c) => {
  const t = c.t
  const pen = canvas()
  const fade = seg(t, HEAL, END - 200)
  for (const { at, seed, cells } of LINES) {
    if (t < at) continue
    const n = Math.floor(cells.length * out((t - at) / 160) * (1 - fade))
    for (let i = 0; i < n; i++) pen.px(cells[i][0], cells[i][1], "d")
    if (t - at < 200) for (let i = 0; i < n; i += 1) if (hash(seed, i >> 1) < 0.7) pen.px(cells[i][0], cells[i][1], t - at < 80 ? "C" : "V")
  }
  if (t >= RIP - 80 && fade < 1) {
    const grown = out((t - RIP + 80) / 480)
    const [rx, ry] = [(6 + (HOLE_RX - 6) * grown) * (1 - fade), HOLE_RY * (0.5 + 0.5 * grown) * (1 - fade)]
    for (let y = 78; y < 96; y++) for (let x = CX - 30; x <= CX + 30; x++) {
      const d = ((x - CX) / rx) ** 2 + ((y - HOLE_Y) / ry) ** 2
      if (d < 1) pen.px(x, y, d < 0.5 && y > HOLE_Y - 1 ? "D" : "d")
    }
  }
  shock(pen, t, HIT, 400, 116, "wCVn")
  shock(pen, t, HIT + 80, 480, 90, "Vn")
  if (t >= HIT) {
    const age = t - HIT + 20
    for (const s of CHUNKS) {
      if (age >= s.gone) continue
      const [x, y, deg] = flown(s, age)
      chunk(pen, x, y, deg, Math.max(1, s.size * (1 - seg(age, s.gone - 240, s.gone))), s.seed)
    }
  }
  // it marks where it will land, just as it starts to come down
  if (t >= SLAM - 80 && t < HIT) floorRing(pen, CX, HOLE_Y, HOLE_RX + 12 - 12 * seg(t, SLAM - 80, HIT), HOLE_RY + 2, "V", 0.6, t / 3)
  pen.done(c)
})

// A violet light that follows what he holds, and a great flash as it lands
fx("mind_light", { ...BOX, ms: [560, ...times(16, 80), ...times(12, 40), ...times(2, 80), 1200] }, (c) => {
  const t = c.t
  if (t < RIP) return
  const age = t - HIT
  const held = t < HIT ? 0.46 * seg(t, RIP, HELD) : 0
  const flash = t >= HIT ? 1.2 * Math.exp(-age / 150) * (1 - seg(age, 300, 480)) : 0
  const p = rockAt(t)
  c.lights([[CX, p.y, held, 46, 1.4], [CX, 79, flash, 90, 1.2]], { ...FEW_STEPS, squash: 0.9 })
})
// Dust from the blow, along the floor and up, and from the break
const DUST = { draw: "puff", keys: "vut", fade: 0.6 }
fx("dust_back", { ...BOX, ms: [720, ...times(7, 80), 720, ...times(8, 40), ...times(8, 80), 720] },
  burst({ ...DUST, seed: 83, n: 16, at: HIT - 20, from: [CX, 69], spread: [28, 8], angle: [-140, -40], speed: [24, 80], drag: 2, gravity: -10, life: [500, 1000], size: [3, 9] }),
  burst({ ...DUST, seed: 85, n: 8, at: RIP + 200, from: [CX, 79], spread: [22, 1], angle: [-170, -10], speed: [10, 30], drag: 2, gravity: -6, life: [320, 620], size: [2, 5] }))
fx("dust_fx", { ...BOX, ms: [HIT, ...times(8, 40), ...times(14, 80), 240] },
  burst({ ...DUST, seed: 81, n: 12, at: HIT - 20, from: [CX - 26, 82], spread: [6, 1], angle: [172, 190], speed: [50, 150], drag: 2.2, gravity: -5, life: [420, 900], size: [2, 5] }),
  burst({ ...DUST, seed: 82, n: 10, at: HIT - 20, from: [CX + 26, 82], spread: [4, 1], angle: [-10, 8], speed: [14, 40], drag: 2.2, gravity: -5, life: [420, 900], size: [2, 5] }),
  burst({ ...DUST, seed: 84, n: 14, at: BREAK - 20, from: [CX, 75], spread: [20, 8], angle: [-180, 180], speed: [8, 28], drag: 2, gravity: -5, life: [400, 800], size: [2, 6] }))

const DUST_VEIL = { mix: "#a79bb0", steps: { t: 0.14, u: 0.28, v: 0.44 } }
// the light at his hand, pinned to it in the scene: on the hand as each frame draws it. On the rock's frames
fx("hand_glow", { w: 17, h: 17, pivot: [8, 8], ms: ROCK_MS }, (c) => {
  const t = c.t
  const power = t >= STIR && t < SLAM + 80 ? seg(t, STIR, HELD) : t >= SLAM + 80 && t < HIT + 200 ? 1 - seg(t, HIT, HIT + 200) : -1
  if (power < 0) return
  const pen = canvas()
  handGlow(pen, [8, 8], t, power)
  pen.done(c)
})
anim("slam", { ...STAGE, tracks: ["room", { asset: "mind_light", ...SPOT, veil: fewLightOf("#b77cff") }, { asset: "ground_fx", ...SPOT },
  { asset: "_raise", ...WHERE, until: SLAM }, { asset: "_swing", ...WHERE, at: SLAM, until: SLAM + SWUNG }, { asset: "_stand", ...WHERE, at: SLAM + SWUNG, until: SLAM + SWUNG + STOOD }, { asset: "_idle", ...WHERE, at: SLAM + SWUNG + STOOD, until: END + 80 },
  { asset: "dust_back", ...SPOT, veil: DUST_VEIL }, { asset: "rock_fx", ...SPOT }, { asset: "hand_glow", pin: "nearHand" }, { asset: "dust_fx", ...SPOT, veil: DUST_VEIL }] })
