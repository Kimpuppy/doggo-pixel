// Vines come out of the floor, coil round a man's bones and lift him, bloom, wither and let him drop, in layers; moss and dirt on the floor, light from the flowers, dust where he lands.
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ g: "#12301e", G: "#256b38", h: "#3f9a45", H: "#86d65a", j: "#e0f79a" }) // living: edge, shade, body, lit, its new tip
pal({ n: "#2c2e14", N: "#5f6a26", m: "#8f9a30", L: "#c8c94e" }) // turning
pal({ o: "#2a1c10", O: "#4f3820", p: "#7a5a2e", P: "#a88a4a" }) // dry
pal({ q: "#7a1f4a", R: "#c73e72", r: "#ff7aa2", e: "#ffd84a", w: "#fff8d0" }) // a flower
pal({ d: "#1f1a28", D: "#4a3626", E: "#6e5236" }) // the floor's cracks and dirt
pal({ t: "#6f6a80", u: "#8f8aa0", v: "#afaac0" }) // strengths of a veil
{
  const [START, LIFT, LIFTED, BLOOM, WITHER, DROP, LAND, END] = [160, 1680, 2080, 2080, 2560, 3040, 3200, 3920]
  const FROM_FIRST = [320, ...times(34, 80), ...times(8, 40)] // from when the first shoot shows until his fall has ended

  // He looks down, tries to lift a foot, throws up his arms as it climbs; then he is lifted
  const LOOKING = { down: 1.5, shift: -1, lean: 5, chest: 2, farHand: [-7, 7], nearHand: [8, 7] }
  const TIGHT = { farFoot: 11.5, nearFoot: 13, farHand: [-3.5, 10], nearHand: [3.5, 10] }
  const UP = { ...TIGHT, air: 12 }
  const SLACK = { ...UP, farHand: [-5, 9], nearHand: [5, 9] }
  // In the air his chest and hips go opposite ways and his feet swing with his hips
  const twist = (by) => ({ ...UP, shift: -by / 3, lean: by, farFoot: TIGHT.farFoot - by / 3, nearFoot: TIGHT.nearFoot - by / 3, farHand: [-4 + by / 2, 10], nearHand: [4 + by / 2, 10] })
  const BOUND = [[0, {}], [160, { down: 0.5, chest: 0.3 }], [320, LOOKING], [400, LOOKING],
    [560, { down: 1, shift: -1, lean: -1, nearFoot: 14, nearLift: 5, farHand: [-9, 3], nearHand: [10, 2] }],
    [720, { down: 2.5, shift: 0.5, lean: 2, farHand: [-9, -2], nearHand: [10, -3] }],
    [1040, { down: 1.5, lean: -1.5, chest: 0.5, farFoot: 9.5, nearFoot: 14, farHand: [-9, -4], nearHand: [10, -6] }],
    [1360, { down: 0.5, lean: -0.5, farFoot: 11, nearFoot: 13.5, farHand: [-7, 4], nearHand: [7, 3] }],
    [1600, TIGHT], [LIFT, TIGHT], [LIFTED, UP],
    [2240, twist(3)], [2400, twist(-3)], [2560, twist(2.4)], [2720, twist(-1.4)], [2880, UP], [DROP, SLACK]]
  moves("_bound", BOUND, { step: 80 })
  // He falls with his arms up, lands low, then stands
  const FALL = [[0, SLACK], [40, { ...SLACK, air: 11 }], [80, { ...SLACK, air: 9, farFoot: 10, nearFoot: 14, farHand: [-7, 2], nearHand: [7, 1] }], [120, { air: 5.5, farFoot: 9, nearFoot: 15, farHand: [-9, -1], nearHand: [9, -2] }],
    [160, { down: 2, farFoot: 8, nearFoot: 15, farHand: [-9, -1], nearHand: [9, -2] }], [200, { down: 5, shift: 0.5, lean: 2, chest: 1, farHand: [-8, 4], nearHand: [9, 4] }], [240, { down: 6, shift: 0.5, lean: 3, chest: 2, farHand: [-7, 8], nearHand: [8, 8] }]]
  const LOW = { down: 5.5, shift: 0.5, lean: 3, chest: 2, farHand: [-7, 8], nearHand: [8, 8] }
  const RISE = [[0, { down: 6, shift: 0.5, lean: 3, chest: 2, farHand: [-7, 8], nearHand: [8, 8] }], [160, LOW], [400, { down: 1.5, lean: 0.5, chest: 0.3 }], [560, {}]]
  const STOOD = 240
  moves("_fall", FALL, { step: 40 })
  const RISEN = moves("_rise", RISE, { step: 80 })
  const [bound, fallen, risen] = [motion(BOUND), motion(FALL), motion(RISE)]
  const poseAt = (t) => (t < DROP ? bound(t) : t < DROP + STOOD ? fallen(t - DROP) : risen(t - DROP - STOOD))

  // Lines. A smooth one through points, and one evenly spaced; whatever else a point holds goes along
  function smoothed(points) {
    const out = []
    const at = (i) => points[Math.max(0, Math.min(points.length - 1, i))]
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b, p, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
      const n = Math.max(2, Math.ceil(Math.hypot(p[0] - b[0], p[1] - b[1]) * 2))
      for (let j = 0; j < n; j++) {
        const u = j / n
        out.push(b.map((v, k) => 0.5 * (2 * v + (p[k] - a[k]) * u + (2 * a[k] - 5 * v + 4 * p[k] - q[k]) * u * u + (3 * v - a[k] - 3 * p[k] + q[k]) * u * u * u)))
      }
    }
    out.push(points[points.length - 1])
    return out
  }
  function evenly(line, step = 0.5) {
    const out = [line[0]]
    let need = step
    for (let i = 1; i < line.length; i++) {
      const [p, q] = [line[i - 1], line[i]]
      const long = Math.hypot(q[0] - p[0], q[1] - p[1])
      let at = need
      while (at <= long) {
        out.push(p.map((v, k) => v + ((q[k] - v) * at) / long))
        at += step
      }
      need = at - long
    }
    return out
  }
  // A coil round an axis of points [x, y, radius, thickness]; the front of a turn sits lower than its back
  function coil(axis, pitch, phase) {
    const line = evenly(smoothed(axis), 0.25)
    return line.map((p, i) => {
      const [a, b] = [line[Math.max(0, i - 8)], line[Math.min(line.length - 1, i + 8)]]
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [tx, ty] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
      const angle = phase + (2 * Math.PI * i * 0.25) / pitch
      const [side, depth] = [Math.sin(angle) * p[2], Math.cos(angle)]
      return [p[0] - ty * side - tx * 1.4 * depth, p[1] + tx * side - ty * 1.4 * depth, depth, p[3]]
    })
  }
  function curled(line, way) {
    const [p, q] = [line[line.length - 3], line[line.length - 1]]
    let [x, y, deg] = [q[0], q[1], (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI]
    const out = []
    for (let s = 0; s < 16; s += 0.5) {
      const r = 4.2 - 0.2 * s
      deg += (way * 0.5 * 180) / (Math.PI * Math.max(1, r))
      const [dx, dy] = dirOf(deg)
      x += dx * 0.5
      y += dy * 0.5
      out.push([x, y, q[2], q[3]])
    }
    return line.concat(out)
  }

  // Those that climb him: a rope from the floor turning a fixed number of times, then a coil he shows through
  const THIN = 0.7
  const CLIMBERS = [
    { at: 240, ms: 640, phase: Math.PI, pitch: 12, root: [77, 84, 1.5, 1.3], axis: (b) => [[...b.far.ankle, 2.5, THIN], [...b.far.knee, 3.2, THIN], [...b.hip, 3.2, THIN]] },
    { at: 240, ms: 640, phase: 0, pitch: 12, root: [86, 85, 1.5, 1.3], axis: (b) => [[...b.near.ankle, 2.5, THIN], [...b.near.knee, 3.2, THIN], [...b.hip, 3.2, THIN]] },
    { at: 960, ms: 640, phase: Math.PI, pitch: 9, axis: (b) => [[...b.hip, 4, 1], [...b.waist, 7, 1], [...b.neck, 6.5, 1]] },
  ]
  // What lifts him: a trunk behind his legs, from the floor up to his hips
  const TRUNK = { at: LIFT - 80, ms: 360, trunk: true, axis: (b) => [[81, 85, -1, 3.4], [82, 79, -1, 2.6], [79, (79 + b.hip[1]) / 2, -1, 2.2], [...b.hip, -1, 1.4]] }
  // Those that stand by themselves: points, thickness, which way their tip curls, and a flower or not. leaves are [share, side, length]
  const ARCHES = [
    { at: 480, ms: 800, base: 2.4, front: false, sag: 7, points: [[60, 81], [48, 62], [50, 38], [62, 20], [78, 13]], way: 1, flowerAt: BLOOM, leaves: [[0.26, -1, 8], [0.4, 1, 8], [0.54, -1, 9], [0.68, 1, 8], [0.8, -1, 7]] },
    { at: 640, ms: 720, base: 2.3, front: false, sag: 6, points: [[107, 81], [120, 64], [116, 46], [124, 32], [114, 22]], way: -1, flowerAt: BLOOM + 80, leaves: [[0.26, 1, 8], [0.42, -1, 8], [0.58, 1, 8], [0.72, -1, 7]] },
    { at: 720, ms: 480, base: 1.5, front: false, sag: 4, points: [[32, 81], [26, 70], [31, 62]], way: 1, leaves: [[0.36, -1, 6], [0.62, 1, 6]] },
    { at: 880, ms: 480, base: 1.6, front: false, sag: 4, points: [[137, 81], [143, 68], [138, 56], [144, 46]], way: -1, leaves: [[0.34, 1, 6], [0.56, -1, 6]] },
    { at: 800, ms: 560, base: 1.8, front: true, sag: 5, points: [[45, 87], [37, 74], [43, 62], [38, 53]], way: -1, leaves: [[0.3, 1, 6], [0.54, -1, 7]] },
    { at: 960, ms: 560, base: 1.8, front: true, sag: 5, points: [[120, 89], [129, 76], [125, 64], [131, 54]], way: 1, flowerAt: BLOOM + 160, leaves: [[0.32, -1, 6], [0.58, 1, 7]] },
  ]
  for (const v of ARCHES) {
    const line = evenly(curled(evenly(smoothed(v.points.map((p) => [...p, v.front ? 1 : -1, v.base]))), v.way))
    v.line = line.map((p, i) => [p[0], p[1], p[2], 0.7 + (v.base - 0.7) * (1 - i / line.length) ** 0.7])
  }
  for (const v of CLIMBERS) v.climbs = true
  const VINES = [TRUNK, ...ARCHES, ...CLIMBERS]
  VINES.forEach((v, i) => {
    v.id = i
  })
  // What stands by itself sways while it lives and sags as it dries, more towards its tip
  const SAGGED = (v, p, share, t) => [p[0] + (v.sag ? 1.8 * share * share * Math.sin(t / 240 + v.id * 1.7) * (1 - seg(t, WITHER, DROP)) : 0), p[1] + (v.sag ?? 0) * share * share * soft((t - WITHER) / 640), p[2], p[3]]
  function lineOf(v, t) {
    if (!v.climbs && !v.trunk) return v.line
    const body = mapPose(poseAt(t), (p) => inRoomAt(SPOT, p))
    if (v.trunk) return evenly(smoothed(v.axis(body)))
    const axis = v.axis(body)
    if (!v.root) return evenly(coil(axis, v.pitch, v.phase))
    const below = [v.root, axis[0]]
    const long = evenly(smoothed(below), 0.25).length * 0.25
    return evenly([...coil(below, long / 1.5, v.phase - 3 * Math.PI), ...coil(axis, v.pitch, v.phase)])
  }
  const growth = (v, t) => out((t - v.at) / v.ms)
  const stageAt = (v, share, t) => {
    const u = (t - WITHER - (1 - share) * 320) / 160
    return u < 0 ? 0 : u < 1 ? 1 : 2
  }
  const dryAt = (v, share) => WITHER + (1 - share) * 320 + 160
  const fallsAt = (v, share, i) => WITHER + (1 - share) * 320 + 100 + 240 * hash(v.id, i)
  // It crumbles from its tip down: what holds him goes at once when he drops
  const goneAt = (v, share, i) => {
    const fleck = hash(v.id * 31 + (i >> 3), 7)
    return v.climbs ? DROP + 60 * fleck : v.trunk ? DROP + (1 - share) * 200 + 40 * fleck : DROP - 40 + (1 - share) * 520 + 90 * fleck
  }

  const TONES = [{ edge: "g", low: "G", mid: "h", lit: "H" }, { edge: "n", low: "N", mid: "m", lit: "L" }, { edge: "o", low: "O", mid: "p", lit: "P" }]
  function stamp(cells, x, y, half, stage) {
    const [a, b] = [Math.round(x), Math.round(y)]
    const put = (p, q) => {
      if (fits(p, q)) cells.set(q * 160 + p, stage)
    }
    if (half < 0.8) return put(a, b)
    if (half < 1.2) {
      const [p, q] = [Math.floor(x), Math.floor(y)]
      for (const [m, n] of [[p, q], [p + 1, q], [p, q + 1], [p + 1, q + 1]]) put(m, n)
      return
    }
    const r = Math.ceil(half)
    for (let n = -r; n <= r; n++) for (let m = -r; m <= r; m++) if (Math.hypot(m, n) <= half + 0.2) put(a + m, b + n)
  }
  const inCells = (cells) => (x, y) => cells.has(y * 160 + x)
  // A dark edge round what is there, then each px by what is next to it, lit on its upper left
  function painted(c, cells, toneOf) {
    const has = inCells(cells)
    for (const [where, stage] of cells) {
      const [x, y] = [where % 160, Math.floor(where / 160)]
      for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (fits(a, b) && !has(a, b)) c.px(a, b, toneOf(stage).edge)
    }
    for (const [where, stage] of cells) {
      const [x, y] = [where % 160, Math.floor(where / 160)]
      const tone = toneOf(stage)
      c.px(x, y, !has(x, y - 1) || !has(x - 1, y) ? tone.lit : !has(x + 1, y) || !has(x, y + 1) ? tone.low : tone.mid)
    }
  }
  function leaf(c, x, y, deg, long, stage, wide = 0.3) {
    if (long < 1) return
    const [dx, dy] = dirOf(deg)
    const tone = TONES[stage]
    const cells = new Map()
    for (let a = 0; a <= long; a += 0.25) {
      const u = a / long
      const half = long * wide * Math.sin(Math.PI * u ** 0.75)
      for (let b = -half; b <= half + 0.01; b += 0.25) {
        const [p, q] = [Math.round(x + a * dx - b * dy), Math.round(y + a * dy + b * dx)]
        if (fits(p, q)) cells.set(q * 160 + p, [u, dx * b <= 0])
      }
    }
    for (const [where, [u]] of cells) {
      if (u > 0.7) continue
      const [p, q] = [where % 160, Math.floor(where / 160)]
      for (const [m, n] of [[p - 1, q], [p + 1, q], [p, q - 1], [p, q + 1]]) if (fits(m, n) && !cells.has(n * 160 + m)) c.px(m, n, tone.edge)
    }
    for (const [where, [, lit]] of cells) c.px(where % 160, Math.floor(where / 160), lit ? tone.lit : tone.mid)
  }
  function flower(c, x, y, open, stage) {
    if (open <= 0) return
    const [d, r] = [3.2 * open, 0.6 + 1.1 * open]
    const cells = new Map()
    for (let i = 0; i < 5; i++) {
      const [dx, dy] = dirOf(-90 + i * 72)
      stamp(cells, x + dx * d, y + dy * d, r, stage)
    }
    stamp(cells, x, y, 1, stage)
    const wilted = stage > 0
    painted(c, cells, (s) => (wilted ? { edge: "q", low: "q", mid: "R", lit: "R" } : { edge: "q", low: "R", mid: "r", lit: "r" }))
    if (open > 0.4 && !wilted) {
      const [a, b] = [Math.round(x), Math.round(y)]
      c.rect(a - 1, b - 1, 2, 2, "e")
      c.px(a - 1, b - 1, "w")
    }
  }
  // One vine, on one side of him: thin at its tip, thinner dry, gone where it has crumbled, with its leaves and flower
  function vine(c, v, t, front) {
    const grown = growth(v, t)
    if (grown <= 0 || (!v.climbs && !v.trunk && v.front !== front)) return
    const line = lineOf(v, t)
    const n = line.length - 1
    const last = Math.floor(n * grown)
    const cells = new Map()
    const point = (i) => SAGGED(v, line[Math.min(n, i)], i / n, t)
    for (let i = 0; i <= last; i++) {
      const share = i / n
      if (t >= goneAt(v, share, i)) continue
      const [x, y, depth] = point(i)
      if (v.climbs ? depth >= 0 !== front : v.trunk && front) continue
      const stage = stageAt(v, share, t)
      const thick = Math.min(line[i][3], 0.7 + (line[i][3] - 0.7) * soft(((last - i) * 0.5) / 14))
      stamp(cells, x, y, thick * (1 - 0.14 * stage), stage)
    }
    painted(c, cells, (s) => TONES[s])
    if (grown < 1) {
      const [x, y, depth] = point(last)
      if (v.climbs ? depth >= 0 === front : !front || !v.trunk) c.px(Math.round(x), Math.round(y), "j")
    }
    for (const [share, side, long] of v.leaves ?? []) {
      const i = Math.floor(n * share)
      if (i > last) continue
      const [x, y, depth] = point(i)
      if (v.climbs && depth >= 0 !== front) continue
      if (t >= fallsAt(v, share, i)) continue
      const [p, q] = [point(Math.max(0, i - 2)), point(i + 2)]
      const tangent = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI
      const age = t - v.at - v.ms * (1 - Math.cbrt(1 - share)) - 40
      leaf(c, x, y, tangent + side * 48, long * out(age / 240), Math.min(1, stageAt(v, share, t)))
    }
    if (v.flowerAt && t >= v.flowerAt && t < dryAt(v, 1) + 160) {
      const [x, y, depth] = point(n)
      if (!v.climbs || depth >= 0 === front) flower(c, x, y, t < WITHER ? out((t - v.flowerAt + 40) / 200) : 1 - 0.5 * seg(t, WITHER, dryAt(v, 1)), stageAt(v, 1, t))
    }
  }
  fx("vine_back", { ...BOX, ms: [...FROM_FIRST, ...times(3, 80), 320] }, (c) => {
    const pen = canvas()
    for (const v of VINES) vine(pen, v, c.t, false)
    pen.done(c)
  })

  // What falls: leaves that turn as they come down, and petals, each lying a while on the floor
  const FALLING = VINES.flatMap((v) => (v.leaves ?? []).map(([share, side, long], k) => {
    const line = lineOf(v, WITHER + 300)
    const n = line.length - 1
    const i = Math.floor(n * share)
    const at = fallsAt(v, share, i)
    const [x, y] = SAGGED(v, line[i], share, at)
    return { x, y, at, long, seed: v.id * 7 + k }
  }))
  const PETALS = VINES.filter((v) => v.flowerAt).flatMap((v) => Array.from({ length: 5 }, (_, k) => {
    const line = lineOf(v, WITHER + 100)
    const [x, y] = line[line.length - 1]
    return { x: x + (k - 2) * 2, y: y + hash(v.id, k) * 3, at: WITHER + 40 + hash(k, v.id) * 300, petal: true, seed: v.id * 11 + k }
  }))
  function falling(c, f, t) {
    const age = t - f.at
    if (age < 0) return
    const speed = (f.petal ? 34 : 52) + 24 * hash(f.seed, 1)
    const floor = 81 + 9 * hash(f.seed, 2)
    const flying = Math.min(age, ((floor - f.y) / speed) * 1000)
    const gone = Math.min(flying + 160 + 200 * hash(f.seed, 3), END - 80 - f.at)
    if (age >= gone) return
    const when = flying / 200 + hash(f.seed, 4) * 6
    const x = f.x + 5 * Math.sin(when) + 6 * (hash(f.seed, 5) - 0.5) * (flying / 1000) * 4
    const y = f.y + (speed * flying) / 1000
    const size = 1 - seg(age, gone - 160, gone)
    if (f.petal) {
      c.px(Math.round(x), Math.round(y), hash(f.seed, 6) < 0.5 ? "r" : "R")
      if (size > 0.5) c.px(Math.round(x) + 1, Math.round(y), "R")
      return
    }
    const inAir = age < flying
    leaf(c, x, y, (inAir ? 62 * Math.sin(when + 1) : 0) + (hash(f.seed, 7) < 0.5 ? 0 : 180), f.long * size, age < 360 ? 1 : 2, inAir ? 0.14 + 0.16 * Math.abs(Math.sin(when * 1.4)) : 0.14)
  }
  const ROOTS = [[77, 84, 240], [86, 85, 240], [60, 81, 480], [107, 81, 640], [32, 81, 720], [137, 81, 880], [45, 87, 800], [120, 89, 960], [81, 85, LIFT - 80]]
  const DIRT = (seed, x, y, at) => burst({ seed, n: 7, at: at - 40, from: [x, y], spread: [2, 1], angle: [-145, -35], speed: [40, 120], gravity: 460, floor: 87, bounce: 0.3, life: [180, 380], draw: "chunk", keys: "ED" })
  const BITS = ARCHES.flatMap((v, a) => [0.9, 0.7, 0.5, 0.3].map((share, k) => {
    const [x, y] = v.line[Math.floor((v.line.length - 1) * share)]
    return burst({ seed: 200 + a * 5 + k, n: 4, at: DROP + (1 - share) * 520 - 40, from: [x, y], spread: [3, 3], angle: [-150, -30], speed: [10, 30], gravity: 260, floor: 86, life: [240, 520], draw: "dot", keys: "PpO" })
  }))
  const PUFFS = VINES.filter((v) => v.flowerAt).map((v, i) => {
    const [x, y] = v.line[v.line.length - 1]
    return burst({ seed: 300 + i, n: 8, at: v.flowerAt - 40, from: [x, y], spread: [2, 2], angle: [-180, 180], speed: [14, 40], drag: 2, gravity: 30, life: [240, 480], draw: "dot", keys: "wer" })
  })
  fx("vine_front", { ...BOX, ms: [...FROM_FIRST, ...times(7, 80)] }, (c) => {
    const pen = canvas()
    for (const v of VINES) vine(pen, v, c.t, true)
    pen.done(c)
  },
    ...PUFFS,
    ...BITS,
    burst({ seed: 91, n: 26, at: DROP, from: [80, 60], spread: [8, 20], angle: [-170, -10], speed: [20, 90], gravity: 300, floor: 86, bounce: 0.3, life: [240, 620], draw: "chunk", keys: "PpO" }),
    emit({ seed: 92, rate: 18, at: BLOOM, until: WITHER + 200, from: [80, 40], spread: [52, 22], angle: [-120, -60], speed: [3, 9], gravity: -2, life: [400, 800], draw: "dot", keys: "ew" }),
    (c) => {
      const pen = canvas()
      for (const f of FALLING) falling(pen, f, c.t)
      for (const f of PETALS) falling(pen, f, c.t)
      pen.done(c)
    })

  // On the floor, under all of it: cracks and heaps where they come out, moss that spreads and dries, and goes in patches
  const CRACKS = ROOTS.map(([x, y], i) => [[[x, y], [x - 7 - 5 * hash(i, 1), y + 2 * hash(i, 2) - 1]], [[x, y], [x + 6 + 6 * hash(i, 3), y + 2 * hash(i, 4) - 1]]])
  const heap = (c, x, y, wide) => {
    for (let a = -wide; a <= wide; a++) {
      const h = Math.round(2.4 * (1 - (a / (wide + 1)) ** 2))
      if (h > 0) c.rect(x + a, y - h, 1, h + 1, "D")
      if (h > 0) c.px(x + a, y - h, "E")
    }
  }
  const TUFTS = Array.from({ length: 26 }, (_, i) => [22 + Math.floor(hash(i, 51) * 116), 80 + Math.floor(hash(i, 52) * 14), 2 + Math.floor(hash(i, 53) * 3), hash(i, 54)])
  const PATCH_END = END - 160
  const SOIL_MS = [START, ...times(22, 80), 800, 320, 160, ...times(4, 40), ...times(5, 80), 160]
  const [SOIL_GRAIN, SOIL_GONE] = [[], []]
  for (let y = 78; y < 96; y++) {
    for (let x = 0; x < 160; x++) {
      SOIL_GRAIN.push(smooth(x * 0.3, y * 0.7, 4))
      SOIL_GONE.push(smooth(x * 0.3, y * 0.8, 6))
    }
  }
  fx("soil_fx", { ...BOX, ms: SOIL_MS, hits: [{ frame: 1, shake: { amp: 1, ms: 160 } }, { frame: 20, shake: { amp: 1, ms: 240 } }, { frame: 26, freeze: 50, shake: { amp: 3, ms: 240 } }] }, (c) => {
    const t = c.t
    if (t < START) return
    const gone = seg(t, DROP + 120, PATCH_END) * 1.1
    const grown = out(seg(t, START + 160, LIFT))
    const rx = 4 + 66 * grown
    const dry = t < WITHER + 160 ? 0 : t < WITHER + 480 ? 1 : 2
    const reach = (x, y) => Math.hypot((x - 81) / rx, (y - 84) / (rx * 0.18 + 1))
    const tone = TONES[dry]
    const rows = []
    for (let y = 78; y < 96; y++) {
      let row = ""
      for (let x = 0; x < 160; x++) {
        const [d, n] = [reach(x, y), SOIL_GRAIN[(y - 78) * 160 + x]]
        const key = d < 0.45 + 0.5 * n ? (n > 0.55 ? tone.mid : tone.low) : d < 0.6 + 0.5 * n ? tone.low : "."
        row += SOIL_GONE[(y - 78) * 160 + x] < gone ? "." : key
      }
      rows.push(row)
    }
    c.grid(0, 78, rows.join("\n"))
    for (const [x, y, long, when] of TUFTS) {
      if (reach(x, y) > 0.8 || when < gone) continue
      c.rect(x, y - long + 1, 1, long, tone.mid)
      c.px(x, y - long + 1, tone.lit)
    }
    ROOTS.forEach(([x, y, at], i) => {
      const age = t - at + 80
      if (age < 0) return
      const [stay, fade] = [Math.round(5 * out(age / 160)), seg(t, DROP + 200 + 80 * hash(i, 9), END - 200)]
      if (fade >= 1) return
      if (fade < 0.5) for (const [p, q] of along(CRACKS[i][0]).concat(along(CRACKS[i][1]))) if (Math.abs(p - x) <= 3 + age / 30) c.px(p, q, "d")
      heap(c, x, y, Math.round(stay * (1 - fade)))
    })
  }, ...ROOTS.map(([x, y, at], i) => DIRT(100 + i, x, y, at)))

  // What he kicks up as he lands, and the light the flowers give
  fx("dust_fx", { ...BOX, ms: [LAND, ...times(4, 40), ...times(7, 80)] }, burst({ seed: 95, n: 16, at: LAND, from: [80, 83], spread: [10, 1], angle: [-175, -5], speed: [16, 60], drag: 2.4, gravity: -6, life: [320, 640], draw: "puff", size: [2, 6], keys: "vut", fade: 0.6 }))
  const FLOWERS = VINES.filter((v) => v.flowerAt).map((v) => {
    const line = lineOf(v, WITHER)
    return [line[line.length - 1][0], line[line.length - 1][1], v.flowerAt]
  })
  fx("bloom_light", { ...BOX, ms: [BLOOM, ...times(12, 80), END - DROP] }, (c) => {
    if (c.t < BLOOM) return
    const fades = 1 - seg(c.t, WITHER, DROP)
    const lights = FLOWERS.filter(([, , at]) => c.t >= at).map(([p, q, at]) => [p, q, (0.24 + 0.24 * Math.exp(-(c.t - at) / 120)) * fades, 26])
    c.lights(lights, { ...FEW_STEPS, falloff: 1.4 })
  })

  anim("vines", { ...STAGE, tracks: ["room", { asset: "bloom_light", ...SPOT, veil: fewLightOf("#ffcf8f") }, { asset: "soil_fx", ...SPOT }, { asset: "vine_back", ...SPOT },
    { asset: "_bound", ...SPOT, until: DROP }, { asset: "_fall", ...SPOT, at: DROP, until: DROP + STOOD }, { asset: "_rise", ...SPOT, at: DROP + STOOD, until: DROP + STOOD + RISEN }, { asset: "_idle", ...SPOT, at: DROP + STOOD + RISEN, until: END + 80 },
    { asset: "vine_front", ...SPOT }, { asset: "dust_fx", ...SPOT, veil: { mix: "#c9b48a", steps: { t: 0.14, u: 0.28, v: 0.44 } } }] })
}
