// Bamboo-leaf blades: sprigs drift in, their leaves gather into a whirl before his hand, and he flings them at the other man in
// three waves; the last cuts him crosswise and bursts out of his back. On the paper room.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
// Bamboo green as it looks on the paper: a leaf's dark edge, body and light midrib, then the same paler as it comes in or dries
const EDGE = "#1b4a25"
const BODY = "#3e8c3c"
const RIB = "#a6dc8e"
pal({ e: EDGE, g: BODY, j: RIB, a: onPaper(EDGE, 0.62), c: onPaper(BODY, 0.62), d: onPaper(RIB, 0.7), h: onPaper(BODY, 0.42), i: onPaper(BODY, 0.28), m: onPaper(BODY, 0.18) })
// Jade light for cuts, trails, gusts and bursts: green-white, light jade, jade, dark jade round them, pale jade, a cut's
// green-black
const JADE = "#1fa878"
pal({ w: "#f2fff4", u: "#5fd6a2", y: JADE, v: "#0e5c40", t: onPaper(JADE, 0.36), q: "#0c2a1a" })

const STEP = 30
const CASTER = { x: 34, y: 84 }
const TARGET = { x: 114, y: 84 }
const SLIDE = 11 // how far the last wave throws him back, px
// The timing: hand raised by SWEEP and held out from RAISED; leaves come in from GATHER, a spray every EVERY ms, each DRIFT ms to
// the whirl; pull back from PULL, waves flung at WAVES
const LEAD = 240
const SWEEP = 420
const RAISED = 840
const GATHER = 420
const EVERY = 150
const DRIFT = 870
const PULL = 2100
const WAVES = [2430, 2730, 3060]
const X_AT = 3510 // when the third wave's cross is drawn, its strike
const TURN = 150
const SPEED = 0.3
const STUCK = 450
const DRYING = 400

{
  const DEG = Math.PI / 180

  // A pen by key, kept as char codes and written with c.grid (a call per px is too slow); the earlier key in DRAW_ORDER wins
  const DRAW_ORDER = "qwuvyeagcjdthim"
  const RANK = new Int8Array(128)
  for (let n = 0; n < DRAW_ORDER.length; n++) RANK[DRAW_ORDER.charCodeAt(n)] = DRAW_ORDER.length - n
  const C = {}
  for (const k of DRAW_ORDER) C[k] = k.charCodeAt(0)
  const penOn = () => {
    const pen = rankedPen()
    return {
      put: (j, ch) => {
        const r = RANK[ch]
        if (r) pen.put(j, r, ch)
      },
      px: (x, y, ch) => {
        const a = Math.round(x)
        const b = Math.round(y)
        const r = RANK[ch]
        if (r && a >= 0 && b >= 0 && a < 160 && b < 96) pen.put(b * 160 + a, r, ch)
      },
      done: pen.done,
    }
  }

  // A bamboo leaf: long, thin, pointed at both ends, bowed a little; edge dark green, body mid green, light midrib
  const SIZES = [[6, 0.8], [7, 0.85], [8, 0.9], [9, 0.95], [10, 1], [11, 1.05], [12, 1.1], [13, 1.15], [14, 1.2]]
  const LEAF_KEYS = [["e", "g", "j", "g"], ["a", "c", "d", "c"], ["h", "h", "h", "h"], ["i", "i", "i", "i"], ["m", "m", "m", "m"]].map((row) => row.map((k) => k.charCodeAt(0)))
  const BLADE_KEYS = ["e", "g", "j", "u"].map((k) => k.charCodeAt(0))
  const shape = (u) => Math.sin(Math.PI * (u < 0.42 ? u / 0.84 : 0.5 + (u - 0.42) / 1.16)) ** 0.8
  const LEAVES = new Map()
  const leafOf = (ai, si, clip, bow, near) => {
    const key = ai * 100 + si * 10 + clip * 2 + bow + (near ? 10000 : 0)
    if (LEAVES.has(key)) return LEAVES.get(key)
    const long = SIZES[si][0]
    const wide = SIZES[si][1] * (near ? 1.7 : 1)
    const ca = Math.cos((ai / 32) * 2 * Math.PI)
    const sa = Math.sin((ai / 32) * 2 * Math.PI)
    const xs = []
    const ys = []
    const ks = []
    const far = Math.ceil(long / 2) + 1
    for (let dy = -far; dy <= far; dy++) {
      for (let dx = -far; dx <= far; dx++) {
        const along = dx * ca + dy * sa
        const u = (along + long / 2) / long
        const across = dy * ca - dx * sa - (bow ? 1 : -1) * 0.32 * long * u * (1 - u)
        if (u < 0 || u > 1 || (clip && u > 0.7)) continue
        const hw = wide * shape(u)
        if (Math.abs(across) > Math.max(hw, u > 0.06 && u < 0.94 ? 0.5 : 0)) continue
        const d = Math.abs(across) / Math.max(hw, 0.5)
        xs.push(dx)
        ys.push(dy)
        ks.push(u > 0.84 ? 3 : u < 0.1 ? 1 : d > 0.55 ? 0 : (near || long >= 12) && u > 0.16 && u < 0.8 && d < 0.3 ? 2 : 1)
      }
    }
    const leaf = { xs: Int8Array.from(xs), ys: Int8Array.from(ys), ks: Uint8Array.from(ks) }
    LEAVES.set(key, leaf)
    return leaf
  }
  const wayIndex = (deg) => (((Math.round((deg / 360) * 32) % 32) + 32) % 32)
  const leafOn = (pen, x, y, deg, si, bow, fade = 0, clip = 0, near = false, blade = false) => {
    const leaf = leafOf(wayIndex(deg), si, clip, bow, near)
    const row = blade && !fade ? BLADE_KEYS : LEAF_KEYS[Math.min(4, fade)]
    const cx = Math.round(x)
    const cy = Math.round(y)
    for (let n = 0; n < leaf.ks.length; n++) {
      const a = cx + leaf.xs[n]
      const b = cy + leaf.ys[n]
      if (a >= 0 && b >= 0 && a < 160 && b < 96) pen.put(b * 160 + a, row[leaf.ks[n]])
    }
  }
  // a ring of light going out, a px wide, squashed a little, broken here and there
  const ringOn = (pen, x, y, r, ch, seed) => {
    for (let a = 0; a < 2 * Math.PI; a += 0.7 / Math.max(r, 1)) if (hash(Math.round(a * 20), seed) > 0.15) pen.px(x + r * Math.cos(a), y + 0.85 * r * Math.sin(a), ch)
  }

  // He raises his near arm before him, hand above and before his head, and brings it round and forward to hold it out before his
  // chest, stirring a little
  const READY = { down: 1, lean: 1, nearFoot: 18, farFoot: 8, nearHand: [11, -2], farHand: [-4, 7] }
  const DRAWN = { down: 2.5, lean: -2, shift: -1.5, nearFoot: 17, farFoot: 5, nearHand: [-4, 5], farHand: [6, 2] }
  const FLUNG = { down: 2.5, lean: 3, shift: 3, nearFoot: 23, farFoot: 6, nearHand: [11.6, -1], farHand: [-5, 5] }
  const castKeys = (total) => [...idleLead(), [LEAD, idleHow(LEAD)],
    [SWEEP, { down: 1.5, lean: -4.5, nearFoot: 17, farFoot: 8, nearHand: [9.5, -7], farHand: [-3, 8] }],
    [630, { down: 1.2, lean: -1.5, nearFoot: 17.5, farFoot: 8, nearHand: [10, -5], farHand: [-3.5, 7.5] }],
    [RAISED, READY], [1380, { ...READY, nearHand: [11.6, -3], lean: 1.4 }], [1860, { ...READY, nearHand: [10.4, -1.4], lean: 0.8 }],
    [PULL, READY], [WAVES[0] - 150, DRAWN], [WAVES[0] - 60, { ...DRAWN, nearHand: [5, 2], lean: 1, shift: 1, nearFoot: 20 }], [WAVES[0], FLUNG],
    [WAVES[1] - 90, { ...FLUNG, nearHand: [8, 1], lean: 1.8 }], [WAVES[1], { ...FLUNG, nearHand: [11.6, -3] }],
    [WAVES[2] - 120, { ...FLUNG, nearHand: [5, 3], lean: 1.2, shift: 2 }], [WAVES[2], { ...FLUNG, nearHand: [11.6, -1.5], lean: 4, shift: 4, nearFoot: 24 }],
    [WAVES[2] + 450, { ...FLUNG, down: 2, lean: 3, shift: 3.5, nearFoot: 24 }],
    [WAVES[2] + 800, { down: 1.2, lean: 1, shift: 1.5, nearFoot: 21, farFoot: 7, nearHand: [8, 5] }],
    [WAVES[2] + 1050, { down: 0.6, shift: 0.5, nearFoot: 17, farFoot: 8, nearLift: 1.5 }], [WAVES[2] + 1290, {}], [total, {}]]
  const casterAt = motion(castKeys(9000))
  const handAt = (t) => inRoomAt(CASTER, casterAt(t).near.hand)
  // the whirl's middle is ahead of his hand and goes a little way with it, a little behind it
  const HELD = handAt(RAISED)
  const MIDS = new Map()
  const middleAt = (t) => {
    if (!MIDS.has(t)) {
      let [x, y] = [0, 0]
      for (let k = 0; k < 4; k++) {
        const h = handAt(t - 30 * k)
        x += h[0] / 4
        y += h[1] / 4
      }
      MIDS.set(t, [HELD[0] + 0.4 * (x - HELD[0]) + 13, HELD[1] + 0.4 * (y - HELD[1]) - 3])
    }
    return MIDS.get(t)
  }

  // The leaves: [the wave it goes in, its size, whether it goes through him, where it crosses or passes over him, where it ends:
  // out of the room on the right, or in the floor behind him]
  const FLIGHTS = [
    [0, 1, 1, [112, 61], [178, 52]], [0, 0, 0, [113, 40], [178, 22]], [0, 2, 1, [111, 57], [178, 56]], [0, 1, 1, [116, 76], [178, 82]],
    [1, 2, 1, [116, 66], [178, 62]], [1, 0, 0, [116, 38], [176, 12]], [1, 1, 1, [114, 60], [178, 66]], [1, 1, 1, [117, 73], [134, 87]],
    [2, 2, 1, [120, 59], [178, 90]], [2, 2, 1, [120, 62], [178, 40]], [2, 1, 1, [119, 67], [178, 58]], [2, 0, 0, [118, 34], [178, 16]],
    [2, 1, 1, [119, 75], [142, 86]], [2, 1, 1, [118, 57], [178, 46]], [2, 1, 1, [120, 70], [178, 72]],
  ]
  // Sprigs of three, as a bamboo sprig is painted: a dark twig first, then leaves that step off it and part toward the whirl.
  const SPRAYS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14]]
  const SPRAY_FROM = [[18, 26], [36, 22], [16, 54], [66, 20], [98, 20]]
  // when each of a wave's leaves goes, ms from its wave (the third's crossing pair together, those over him well before it, those
  // through him after, so the leaves and cuts about him do not hide the cross)
  const OFFS = [0, 30, 60, 90, 90, 30, 60, 90, -90, 0, 150, -60, 180, 210, 240]
  const OMEGA = 2.6 // the whirl's turn, radians a second
  const bez = (p0, q, p1, e) => [(1 - e) ** 2 * p0[0] + 2 * e * (1 - e) * q[0] + e * e * p1[0], (1 - e) ** 2 * p0[1] + 2 * e * (1 - e) * q[1] + e * e * p1[1]]
  const bezWay = (p0, q, p1, e) => Math.atan2(2 * (1 - e) * (q[1] - p0[1]) + 2 * e * (p1[1] - q[1]), 2 * (1 - e) * (q[0] - p0[0]) + 2 * e * (p1[0] - q[0])) / DEG
  const LEAF = FLIGHTS.map(([wave, si, through, cross, end], i) => {
    const k = SPRAYS.findIndex((spray) => spray.includes(i))
    const spawn = GATHER + k * EVERY
    const n = SPRAYS[k].indexOf(i)
    const side = (n % 2 ? -1 : 1) * (k % 2 ? -1 : 1)
    return { i, wave, si: [4, 6, 8][si], small: [3, 0, 2][n], through, cross, end, spawn, arrive: spawn + DRIFT, spray: k, side,
      fan: side * [30, 55, 42][n], stem: [4, 9, 14][n], n,
      launch: WAVES[wave] + OFFS[i], r: 22 - 0.8 * i, theta: i * 2.4, tilt: ((i * 7) % 5 - 2) * 14, exit: end[0] > 160, ce: end[0] > 160 ? 0.45 : 0.6,
      pair: i === 8 || i === 9 }
  })
  // its place in the whirl at t, and the way it points there (along its turn)
  const SPIN_FROM = 1740
  const spinAt = (t) => {
    const ramp = Math.min(t, PULL) - SPIN_FROM
    if (ramp <= 0) return (OMEGA * t) / 1000
    const more = 0.5 * OMEGA
    return (OMEGA * t + (more * ramp * ramp) / (2 * (PULL - SPIN_FROM)) + more * Math.max(0, t - PULL)) / 1000
  }
  const orbitAt = (L, t) => {
    const [mx, my] = middleAt(t)
    const tight = 1 - 0.08 * seg(t, SPIN_FROM, PULL) - 0.12 * seg(t, PULL, WAVES[0] - 150)
    const phi = L.theta + spinAt(t)
    return { x: mx + L.r * tight * Math.cos(phi), y: my + 0.7 * L.r * tight * Math.sin(phi) + 0.8 * Math.sin(t * 0.009 + L.i), phi }
  }
  // a spray's way in: from its edge on a curve to the middle of its leaves' places in the whirl
  const SPRAY = []
  const sprayOf = (k) => {
    if (SPRAY[k]) return SPRAY[k]
    const ls = SPRAYS[k].map((i) => LEAF[i])
    let tx = 0
    let ty = 0
    for (const L of ls) {
      const o = orbitAt(L, L.arrive)
      tx += o.x / ls.length
      ty += o.y / ls.length
    }
    const [sx, sy] = SPRAY_FROM[k]
    const d = Math.hypot(tx - sx, ty - sy) || 1
    const n = [-(ty - sy) / d, (tx - sx) / d]
    const sway = (k % 2 ? 1 : -1) * 14
    SPRAY[k] = { p0: [sx, sy], q: [(sx + tx) / 2 + n[0] * sway, (sy + ty) / 2 + n[1] * sway], p1: [tx, ty], n, long: d * 1.1 }
    return SPRAY[k]
  }
  // a sprig's twig at t: its front end, which sways as it comes, and the way the twig points, the way the sprig goes, rocking
  const twigAt = (k, t) => {
    const L = LEAF[SPRAYS[k][0]]
    const p = sprayOf(k)
    const u = seg(t, L.spawn, L.arrive)
    const [bx, by] = bez(p.p0, p.q, p.p1, soft(u))
    const flutter = 2 * Math.sin((t - L.spawn) * 0.012 + k) * (1 - u)
    return [bx + p.n[0] * flutter, by + p.n[1] * flutter, bezWay(p.p0, p.q, p.p1, soft(u)) + 14 * Math.sin((t - L.spawn) * 0.006 + k)]
  }
  // where a leaf is and the way it points as its sprig comes in: its base on its side of the twig, 4, 9 or 14 px back from its
  // front and 1.5 px out, its tip back 30 to 55 degrees off the twig's way
  const inSpray = (L, t) => {
    const [x, y, go] = twigAt(L.spray, t)
    const way = go + 180 + L.fan
    const half = SIZES[L.small][0] / 2 + 0.5
    const apart = soft(seg(t, L.spawn + 0.2 * DRIFT, L.spawn + 0.32 * DRIFT))
    const off = 1.5 + [4, 4, 10][L.n] * apart
    const stem = L.stem * (1 + 0.3 * apart)
    const bx = x - Math.cos(go * DEG) * stem - Math.sin(go * DEG) * off * L.side
    const by = y - Math.sin(go * DEG) * stem + Math.cos(go * DEG) * off * L.side
    return [bx + Math.cos(way * DEG) * half, by + Math.sin(way * DEG) * half, way]
  }
  // the twig itself, a thin stroke as dark as the leaves, bowed 1.5 px, from its front back to its last leaf; it pales as its
  // leaves step off and is gone two frames after
  const twigsOn = (pen, t) => {
    SPRAYS.forEach((spray, k) => {
      const L = LEAF[spray[0]]
      const off = L.spawn + 0.2 * DRIFT
      if (t < L.spawn || t >= L.spawn + 0.4 * DRIFT) return
      const p = sprayOf(k)
      const e1 = soft(seg(t, L.spawn, L.arrive)) - 26 / p.long
      const thin = seg(t, off, L.spawn + 0.4 * DRIFT)
      for (let e = Math.max(0, e1 - 18 / p.long); e < e1; e += 0.5 / p.long) {
        if (hash(Math.round(e * p.long * 2), 31 + k) < 0.3 + 0.6 * thin) continue
        const [x, y] = bez(p.p0, p.q, p.p1, e)
        const near = e > e1 - 6 / p.long
        pen.px(x + p.n[0] * 2, y + p.n[1] * 2, e > e1 - 1.5 / p.long ? C.u : C.y)
        if (near) pen.px(x + p.n[0] * 3, y + p.n[1] * 3, C.y)
      }
      if (t >= off + 2 * STEP) return
      const [x, y, go] = twigAt(k, t)
      const fade = t >= off ? 3 + Math.floor((t - off) / STEP) : Math.max(0, 2 - Math.floor((t - L.spawn) / STEP))
      const [ux, uy] = [Math.cos(go * DEG), Math.sin(go * DEG)]
      const bow = (k % 2 ? 1 : -1) * 1.5
      const key = LEAF_KEYS[Math.min(4, fade)][0]
      for (let s = 0; s <= 14; s += 0.5) {
        const b = bow * 4 * (s / 14) * (1 - s / 14)
        pen.px(x - ux * s - uy * b, y - uy * s + ux * b, key)
      }
    })
  }
  // its place before it goes: in its spray, then parting from it into its place in the whirl
  const placeAt = (L, t) => {
    const o = orbitAt(L, t)
    if (t >= L.arrive) return [o.x, o.y]
    const [sx, sy] = inSpray(L, t)
    const w = soft(seg(t, L.spawn + 0.25 * DRIFT, L.arrive))
    return [sx + (o.x - sx) * w, sy + (o.y - sy) * w]
  }
  // each sprig's leaves take its three places in the whirl in the order that keeps their ways there from crossing, the one
  // nearest in all
  for (const spray of SPRAYS) {
    const ls = spray.map((n) => LEAF[n])
    const t0 = ls[0].spawn + 0.25 * DRIFT
    const from = ls.map((L) => inSpray(L, t0))
    const slots = ls.map((L) => ({ r: L.r, theta: L.theta, tilt: L.tilt }))
    let best = null
    let least = Infinity
    for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
      let sum = 0
      order.forEach((j, a) => {
        const o = orbitAt({ ...slots[j], i: ls[a].i }, ls[a].arrive)
        sum += (o.x - from[a][0]) ** 2 + (o.y - from[a][1]) ** 2
      })
      if (sum < least) {
        least = sum
        best = order
      }
    }
    best.forEach((j, a) => Object.assign(ls[a], slots[j]))
  }
  // the way it points: in its spray, then turning to the whirl's; in the whirl, along its turn but tipped off it a little (by
  // half its own tilt so neighbours do not cross), each its own way, rocking
  const turnAt = (L, t) => {
    const o = orbitAt(L, t)
    return Math.atan2(0.7 * Math.cos(o.phi), -Math.sin(o.phi)) / DEG + 0.5 * (L.tilt + 10 * Math.sin(t * 0.006 + L.i))
  }
  const wayAt = (L, t) => {
    const turn = turnAt(L, t)
    if (t >= L.arrive) return turn
    const along = inSpray(L, t)[2]
    const t0 = L.spawn + 0.4 * DRIFT
    if (L.off0 === undefined) L.off0 = wrapDeg(turnAt(L, t0) - inSpray(L, t0)[2])
    const d = wrapDeg(turn - along)
    return along + soft(seg(t, t0, L.arrive)) * (d + 360 * Math.round((L.off0 - d) / 360))
  }
  // its flight: from where it is when it goes, through where it crosses him (60% of the way, or 45% for those going out of the
  // room, whose way on is longer) to where it ends, on a curve
  const flightOf = (L) => {
    if (L.fly) return L.fly
    const p0 = placeAt(L, L.launch)
    const c = L.cross
    const p1 = L.end
    const e = L.ce
    const q = [0, 1].map((j) => (c[j] - (1 - e) ** 2 * p0[j] - e * e * p1[j]) / (2 * e * (1 - e)))
    let long = 0
    let prev = p0
    for (let k = 1; k <= 20; k++) {
      const p = bez(p0, q, p1, k / 20)
      long += Math.hypot(p[0] - prev[0], p[1] - prev[1])
      prev = p
    }
    L.fly = { p0, q, p1, long, from: L.launch + TURN, dur: STEP * Math.max(6, Math.round(long / SPEED / STEP)) }
    return L.fly
  }
  // The crossing pair go through him along the cross's strokes: each comes round from the whirl to the near end of its stroke in
  // front of him, goes along it at an even speed, the stroke drawn behind it
  const X_POSE = { lean: -8, shift: -5, down: 2.2, chest: 1.4, nearHand: [7, -4], farHand: [6, -4], farFoot: 7, nearFoot: 14 }
  const XW = inRoomAt(TARGET, motion([[0, X_POSE], [30, X_POSE]], { face: -1, chestFirst: true })(0).waist)
  const XC = [XW[0] + 1, XW[1]]
  const X_HALF = 15
  for (const L of LEAF.filter((L) => L.pair)) {
    const d = dirOf(L.i === 8 ? 36 : -36)
    const p0 = placeAt(L, L.launch)
    const near = [XC[0] - d[0] * X_HALF, XC[1] - d[1] * X_HALF]
    const m = 0.5 * Math.hypot(near[0] - p0[0], near[1] - p0[1])
    const q = [near[0] - d[0] * m, near[1] - d[1] * m]
    const lengths = [0]
    for (let k = 1; k <= 20; k++) {
      const a = bez(p0, q, near, (k - 1) / 20)
      const b = bez(p0, q, near, k / 20)
      lengths.push(lengths[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]))
    }
    const out = (172 - (XC[0] + d[0] * X_HALF)) / d[0]
    L.fly = { p0, q, p1: near, d, lengths, curve: lengths[20], long: lengths[20] + 2 * X_HALF + out, from: L.launch + TURN,
      gap: SIZES[L.si][0] / 2 + 4.5 }
  }
  // the one from below at the far end on the strike's frame, X_AT, at 10 to 13 px a frame; the one from above there three frames
  // before (worked out from their speed)
  {
    const atEnd = X_AT
    for (const [i, at] of [[9, atEnd], [8, atEnd - 3 * STEP]]) {
      const f = LEAF[i].fly
      f.speed = (f.curve + 2 * X_HALF + f.gap) / (at - f.from)
      f.dur = f.long / f.speed
      LEAF[i].crossFrame = at
    }
  }
  // a leaf of the pair's place and way when it has gone so far along, and at t, with how far it has gone
  const pairPoint = (L, gone) => {
    const f = L.fly
    if (gone >= f.curve) return [f.p1[0] + f.d[0] * (gone - f.curve), f.p1[1] + f.d[1] * (gone - f.curve), Math.atan2(f.d[1], f.d[0]) / DEG]
    let k = 1
    while (k < 20 && f.lengths[k] < gone) k++
    const e = (k - 1 + (gone - f.lengths[k - 1]) / Math.max(0.01, f.lengths[k] - f.lengths[k - 1])) / 20
    const [x, y] = bez(f.p0, f.q, f.p1, e)
    return [x, y, bezWay(f.p0, f.q, f.p1, e)]
  }
  const pairAt = (L, t) => {
    const gone = L.fly.speed * (t - L.fly.from)
    return [...pairPoint(L, gone), gone]
  }
  // eased in: it leaves at a little under its average speed and ends at a quarter over it
  const EASE = 1.25
  for (const L of LEAF) {
    const f = flightOf(L)
    L.stuck = f.from + f.dur
    if (!L.pair) L.crossFrame = STEP * Math.ceil((f.from + f.dur * L.ce ** (1 / EASE)) / STEP)
  }
  // when each wave strikes him: the frame its first leaf through him crosses him (the third's, the frame both strokes of the
  // cross are drawn), and when the third's light bursts out of his back, the frame after
  const HITS = [0, 1].map((w) => Math.min(...LEAF.filter((L) => L.wave === w && L.through).map((L) => L.crossFrame)))
  HITS.push(LEAF[9].crossFrame)
  const BURST = HITS[2] + STEP

  // The other man: each wave jolts him hard, a little more each time, his arms coming up before him, and the cross's first stroke
  // a little; the burst throws him back a long step, his feet sliding
  const GUARD = { nearHand: [6, -3], farHand: [5, -1] }
  const AFTER = { shift: -SLIDE, farFoot: 8 - SLIDE, nearFoot: 15 - SLIDE }
  const TARGET_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [HITS[0] - 30, idleHow(HITS[0] - 30)],
    [HITS[0], { lean: -7, shift: -2.5, down: 1.4, ...GUARD }], [HITS[0] + 150, { lean: -3, shift: -2.6, down: 1.2, nearHand: [6, 0], farHand: [5, 2] }],
    [HITS[1] - 30, { lean: -2.6, shift: -2.6, down: 1.2, nearHand: [6, 0], farHand: [5, 2] }],
    [HITS[1], { lean: -8.5, shift: -4, down: 2, chest: 1.2, nearHand: [4, -4], farHand: [6, -2] }],
    [HITS[1] + 150, { lean: -3.6, shift: -4.2, down: 1.8, nearHand: [5, -1], farHand: [5, 1] }],
    [HITS[2] - 90, { lean: -5.6, shift: -4.4, down: 2, nearHand: [6, -3], farHand: [5, -1] }],
    [HITS[2] - 30, { lean: -4.4, shift: -4.5, down: 2, nearHand: [5, -2], farHand: [5, 0] }],
    [HITS[2], X_POSE],
    [BURST + 30, { lean: -11, shift: -7, down: 2.6, chest: 1.6, nearHand: [7, -6], farHand: [6, -7], farFoot: 5, nearFoot: 12 }],
    [HITS[2] + 210, { lean: -7, shift: -SLIDE * 0.85, down: 3.2, chest: 1.6, nearHand: [7, -2], farHand: [5, -1], farFoot: 8 - SLIDE * 0.8, nearFoot: 15 - SLIDE * 0.9 }],
    [HITS[2] + 480, { ...AFTER, lean: 1, down: 3.8, chest: 2, nearHand: [4, 5], farHand: [3, 6] }],
    [HITS[2] + 930, { ...AFTER, down: 1.4, nearHand: [6, 8] }], [HITS[2] + 1230, AFTER]]
  const targetAt = motion(TARGET_KEYS, { face: -1, chestFirst: true })
  const waistAt = (t) => inRoomAt(TARGET, targetAt(t).waist)

  // Where each leaf is at t, and how it is drawn: [x, y, way, size, paler by, tip in the floor, behind the men]
  const STATES = new Map()
  const itemsOf = (L, t) => {
    if (t < L.spawn) return []
    if (t < L.launch) {
      const [x, y] = placeAt(L, t)
      const o = orbitAt(L, t)
      // as it comes in it shows a step at a time from two steps pale; in the whirl its far side goes behind him, and coming in or
      // in the whirl, so does any leaf over his head
      const fade = Math.max(0, 2 - Math.floor((t - L.spawn) / STEP))
      const tightNow = seg(t, PULL, WAVES[0] - 150)
      const size = Math.round(L.small + (L.si - L.small) * soft(seg(t, L.spawn + 0.25 * DRIFT, L.arrive))) - (tightNow > 0.5 ? 1 : 0)
      const way = wayAt(L, t)
      const [hx, hy] = inRoomAt(CASTER, casterAt(t).head)
      const long = SIZES[size][0]
      let clear = 0
      for (let k = 0; k < 7; k++) {
        const u = (k / 6 - 0.5) * long
        if (Math.hypot(x + Math.cos(way * DEG) * u - hx, y + Math.sin(way * DEG) * u - hy) > 6.5) clear++
      }
      if (clear < 4) return []
      return [[x, y, way, size, fade, 0, clear < 7 || (t >= L.arrive && Math.sin(o.phi) < -0.15)]]
    }
    const f = flightOf(L)
    const way0 = bezWay(f.p0, f.q, f.p1, 0)
    if (t < f.from) {
      const u = soft(seg(t, L.launch, f.from))
      const was = wayAt(L, L.launch)
      const turn = wrapDeg(way0 - was)
      const back = 1.5 * u
      return [[f.p0[0] - Math.cos(way0 * DEG) * back, f.p0[1] - Math.sin(way0 * DEG) * back, was + turn * u, L.si, 0, 0, false]]
    }
    if (L.pair && t < L.stuck) {
      const [x, y, way, gone] = pairAt(L, t)
      return [[x, y, way, L.si, 0, 0, gone > f.curve + X_HALF]]
    }
    if (t < L.stuck) {
      const tau = seg(t, f.from, L.stuck)
      const e = tau ** EASE
      const [x, y] = bez(f.p0, f.q, f.p1, e)
      const wobble = 8 * Math.sin(tau * 9 + L.i) * (1 - tau)
      return [[x, y, bezWay(f.p0, f.q, f.p1, e) + wobble, L.si, 0, 0, L.through && e > L.ce]]
    }
    if (L.exit) return []
    const way = bezWay(f.p0, f.q, f.p1, 1)
    const [ex, ey] = f.p1
    const nx = -Math.sin(way * DEG)
    const ny = Math.cos(way * DEG)
    // stuck in the floor, trembling for two frames, then going out where it is, 2 px shorter each 80 ms, in full green
    if (t < L.stuck + STUCK) {
      const shake = t < L.stuck + 2 * STEP ? (Math.floor((t - L.stuck) / STEP) % 2 ? -1 : 1) : 0
      return [[ex + nx * shake, ey + ny * shake, way, L.si, 0, 1, true]]
    }
    const size = L.si - 2 * (1 + Math.floor((t - L.stuck - STUCK) / 80))
    return size < 0 ? [] : [[ex, ey, way, size, 0, 1, true]]
  }
  const statesAt = (t) => {
    if (!STATES.has(t)) STATES.set(t, LEAF.map((L) => itemsOf(L, t)))
    return STATES.get(t)
  }
  // The leaves before they go, kept a px apart: in the order they came into the whirl, each leaves out its px that touch one
  // already laid or his head
  const APART = new Map()
  const apartAt = (t) => {
    if (APART.has(t)) return APART.get(t)
    const owner = new Int8Array(160 * 96)
    const [hx, hy] = inRoomAt(CASTER, casterAt(t).head)
    for (let b = Math.floor(hy - 7); b <= hy + 7; b++) {
      for (let a = Math.floor(hx - 7); a <= hx + 7; a++) if (fits(a, b) && Math.hypot(a - hx, b - hy) <= 6.5) owner[b * 160 + a] = -1
    }
    const out = []
    const order = LEAF.filter((L) => t >= L.spawn && t < L.launch).sort((a, b) => a.arrive - b.arrive || a.i - b.i)
    for (const L of order) {
      const item = statesAt(t)[L.i][0]
      if (!item) continue
      const leaf = leafOf(wayIndex(item[2]), item[3], item[5], L.i % 2, !item[6])
      const row = LEAF_KEYS[Math.min(4, item[4])]
      const cx = Math.round(item[0])
      const cy = Math.round(item[1])
      const cells = []
      for (let n = 0; n < leaf.ks.length; n++) {
        const a = cx + leaf.xs[n]
        const b = cy + leaf.ys[n]
        if (a < 0 || b < 0 || a >= 160 || b >= 96) continue
        let near = false
        for (let db = -1; db <= 1 && !near; db++) {
          for (let da = -1; da <= 1; da++) {
            const aa = a + da
            const bb = b + db
            if (aa < 0 || bb < 0 || aa >= 160 || bb >= 96) continue
            const o = owner[bb * 160 + aa]
            if (o && o !== L.i + 1) {
              near = true
              break
            }
          }
        }
        if (!near) cells.push(b * 160 + a, row[leaf.ks[n]])
      }
      for (let n = 0; n < cells.length; n += 2) owner[cells[n]] = L.i + 1
      out[L.i] = cells
    }
    APART.set(t, out)
    return out
  }
  // a leaf as drawn: before it goes, its px kept apart from the others'; after, whole
  const leafAt = (pen, t, i, item) => {
    if (t < LEAF[i].launch) {
      const cells = apartAt(t)[i] || []
      for (let n = 0; n < cells.length; n += 2) pen.put(cells[n], cells[n + 1])
      return
    }
    const L = LEAF[i]
    leafOn(pen, item[0], item[1], item[2], item[3], i % 2, item[4], item[5], !item[6] && item[0] < 138, t < L.stuck && t >= L.launch)
  }
  // a trail of jade light behind a leaf in flight, along its way, tapering in two steps: jade 2 px wide next to it, then light
  // jade, then pale, broken
  const DASHES = [[0, 3.5], [5, 8], [9.5, 12]]
  const trailPx = (pen, x, y, back, nx, ny) => {
    if (back < 4) {
      pen.px(x, y, C.y)
      pen.px(x + nx, y + ny, C.y)
    } else pen.px(x, y, back < 9 ? C.u : C.t)
  }
  const dashed = (back) => DASHES.some(([a, b]) => back >= a && back <= b)
  const streakOn = (pen, L, t, behind) => {
    const f = flightOf(L)
    if (t < f.from + STEP || t >= L.stuck) return
    const third = L.wave === 2
    const reach = third ? 12 : 16
    const lead = SIZES[L.si][0] / 2
    if (L.pair) {
      const gone = f.speed * (t - f.from)
      if ((gone > f.curve + X_HALF) !== behind || gone > f.curve + 2 * X_HALF) return
      for (let back = 0; back < reach && back + lead < gone; back += 0.5) {
        if (!dashed(back)) continue
        const [x, y] = pairPoint(L, gone - lead - back)
        if (hash(Math.round(gone - back), L.i) > 0.22) trailPx(pen, x, y, back, L.fly.d[1], -L.fly.d[0])
      }
      return
    }
    const e1 = seg(t, f.from, L.stuck) ** EASE
    const e0 = seg(t - 2 * STEP, f.from, L.stuck) ** EASE
    if ((L.through && e1 > L.ce) !== behind) return
    if (third && bez(f.p0, f.q, f.p1, e1)[0] > waistAt(t)[0] + 8) return
    for (let e = Math.max(e0, e1 - (lead + reach) / f.long); e < e1 - lead / f.long; e += 0.5 / f.long) {
      const back = (e1 - e) * f.long - lead
      if (third && !dashed(back)) continue
      const [x, y] = bez(f.p0, f.q, f.p1, e)
      const k = Math.round(e * f.long)
      if (hash(k, L.i) > 0.22) {
        const w = bezWay(f.p0, f.q, f.p1, e) * DEG
        trailPx(pen, x, y, back, -Math.sin(w), Math.cos(w))
      }
    }
  }

  // Each leaf through him slashes him: a 14 px stroke of light across him along its way, half drawn the frame before the strike,
  // whole on the strike's frame and the two after, ends thinning and broken
  const CUTS = LEAF.filter((L) => L.through && (L.wave < 2 || L.pair)).map((L) => {
    const big = L.i === 8 || L.i === 9
    const w0 = waistAt(L.crossFrame)
    const way = big ? (L.i === 8 ? 36 : -36) * DEG : bezWay(flightOf(L).p0, L.fly.q, L.fly.p1, L.ce) * DEG
    return { L, t: L.crossFrame, rel: big ? [XC[0] - w0[0], XC[1] - w0[1]] : [Math.max(-1.5, Math.min(1.5, L.cross[0] - w0[0])), Math.max(-4, L.cross[1] - w0[1])], way,
      long: big ? 30 : 14, keep: big ? 12 : 5, wide: big ? 1.3 : 0.9, go: big ? 150 : 90, seed: L.i, strong: big || HITS.includes(L.crossFrame) }
  })
  // [core, edge] keys of a cut over time; the third wave's leaves after the cross leave none
  const CUT_KEYS = { half: [C.u, C.v], flare: [C.w, C.u], on: [[C.u, C.v], [C.y, C.v], [C.t, C.y], [C.t, C.t]] }
  const cutsOn = (pen, t) => {
    const [wx, wy] = waistAt(t)
    for (const cut of CUTS) {
      const age = t - cut.t + STEP
      const fl = cut.L.fly
      const share = cut.L.pair ? seg01((fl.speed * (t - fl.from) - fl.curve - fl.gap) / (2 * X_HALF)) : age < STEP ? 0.55 : 1
      if (age < 0 && !(cut.L.pair && share > 0)) continue
      const fade = age < 150 ? 0 : 1 + Math.floor((age - 150) / 50)
      if (fade > 3 || (cut.L.pair && t >= BURST + STAR_REACH.length * STEP)) continue
      const flare = cut.strong && age >= STEP && age < 3 * STEP
      const [core, edge] = flare ? CUT_KEYS.flare : age < STEP ? CUT_KEYS.half : CUT_KEYS.on[fade]
      const long = cut.long - (cut.long - cut.keep) * seg(age, cut.go, cut.go + 2 * STEP)
      const ux = Math.cos(cut.way)
      const uy = Math.sin(cut.way)
      const cx = wx + cut.rel[0]
      const cy = wy + cut.rel[1]
      const wide = cut.wide + (flare ? 0.6 : 0)
      for (let s = -long / 2; s <= -long / 2 + share * long; s += 0.5) {
        const out = Math.max(0, (Math.abs((2 * s) / long) - 0.7) / 0.3)
        if (out > 0 && hash(Math.round(s * 2) + 40, cut.seed) < out * 0.75) continue
        const w = wide * (1 - 0.8 * out)
        for (let k = -w; k <= w; k += 0.5) pen.px(cx + ux * s - uy * k, cy + uy * s + ux * k, Math.abs(k) < w * 0.5 ? core : edge)
        if (flare) for (const k of [-w - 0.7, w + 0.7]) pen.px(cx + ux * s - uy * k, cy + uy * s + ux * k, C.v)
      }
    }
  }
  // Off each strong cut, as it flares: a ring of light jade going out from it over four frames, and leaf shards flying out the
  // way the leaf went, turning, paling as they go
  const RINGS = CUTS.filter((cut) => cut.strong && cut.L.i !== 9).map((cut) => ({ t: cut.t, cut, r0: 3, r1: cut.long === 30 ? 15 : 12, life: 120 }))
  const SHARDS = []
  CUTS.filter((cut) => cut.strong && cut.L.i !== 9).forEach((cut, n) => {
    for (let k = 0; k < 4; k++) {
      const deg = cut.way / DEG + (k - 1.5) * 26 + 12 * (rand(k, 41 + n) - 0.5)
      const [tx, ty] = dirOf(deg)
      const v = 70 + 30 * rand(k, 43 + n)
      SHARDS.push({ t: cut.t, cut, vx: tx * v, vy: ty * v - 30, si: 2 + (k % 2), bow: k % 2 })
    }
  })
  const SHARD_LIFE = 270
  const ringsOn = (pen, t) => {
    const [wx, wy] = waistAt(t)
    for (const ring of RINGS) {
      const age = t - ring.t
      if (age < 0 || age >= ring.life) continue
      const r = ring.r0 + (ring.r1 - ring.r0) * soft(age / ring.life)
      ringOn(pen, wx + ring.cut.rel[0], wy + ring.cut.rel[1], r, age < 0.6 * ring.life ? C.u : C.t, 47 + ring.cut.seed)
    }
    for (const sh of SHARDS) {
      const age = t - sh.t
      if (age < STEP || age >= SHARD_LIFE) continue
      const s = (age - STEP) / 1000
      const [x0, y0] = waistAt(sh.t)
      const x = x0 + sh.cut.rel[0] + sh.vx * s
      const y = y0 + sh.cut.rel[1] + sh.vy * s + 200 * s * s
      if (y < 86 && x < 140) leafOn(pen, x, y, Math.atan2(sh.vy + 400 * s, sh.vx) / DEG + age * 0.6, sh.si, sh.bow, age < SHARD_LIFE - 2 * STEP ? 0 : age < SHARD_LIFE - STEP ? 1 : 2, 1, true)
    }
  }

  // Jade light knocked out of his back by each wave, the frame after it strikes (so it does not hide the cut across him)
  const BURST_OF = [[15, [[-35, 0.85, 0.14, 1.1, 0], [-5, 1, 0.15, 0, 0], [28, 0.75, 0.13, 0.8, 0]]],
    [16, [[-20, 0.95, 0.15, 1.1, 0], [20, 0.8, 0.14, 0.8, 0], [50, 0.6, 0.12, 0, 0]]],
    [26, [[-32, 0.8, 0.11, 1.1, -8], [-12, 0.5, 0.12, 0, 0], [12, 0.55, 0.12, 0, 0], [40, 0.8, 0.11, 1.1, 45], [80, 0.55, 0.1, 0, 0], [150, 0.45, 0.1, 0, 0]]]]
  // a drop going along vx, vy: round at the front, its tail drawn out behind 3 times as long as it is wide
  const dropOn = (pen, x, y, vx, vy, r, key) => {
    const v = Math.hypot(vx, vy) || 1
    const ux = vx / v
    const uy = vy / v
    const tail = 3.2 * r
    const far = Math.ceil(tail + 1)
    const cx = Math.round(x)
    const cy = Math.round(y)
    for (let b = -far; b <= far; b++) {
      for (let a = -far; a <= far; a++) {
        const dx = cx + a - x
        const dy = cy + b - y
        const along = dx * ux + dy * uy
        if (along > r || along < -tail) continue
        const w = along > 0 ? Math.sqrt(r * r - along * along) : r * (1 + along / tail)
        if (Math.abs(dy * ux - dx * uy) <= Math.max(w, along > -0.7 * tail ? 0.5 : 0)) pen.px(cx + a, cy + b, key)
      }
    }
  }
  // The third's burst: a starburst in front of his chest, a green-white core with a dark-jade rim and seven leaf-blade arms
  const STAR_ARMS = [[-160, 26], [-20, 22], [12, 22], [40, 23], [100, 16], [140, 24], [180, 25]]
  const STAR = (() => {
    const seen = new Int16Array(160 * 96)
    const cells = []
    const along = []
    const sides = []
    const keys = []
    const add = (a, b, f, e, key) => {
      if (!fits(a, b)) return
      const j = b * 160 + a
      if (seen[j]) {
        const n = seen[j] - 1
        if (f < along[n]) {
          along[n] = f
          sides[n] = e
        }
        if (RANK[key] > RANK[keys[n]]) keys[n] = key
        return
      }
      cells.push(j)
      along.push(f)
      sides.push(e)
      keys.push(key)
      seen[j] = cells.length
    }
    for (const [way, reach] of STAR_ARMS) {
      const [tx, ty] = dirOf(way)
      for (let d = 0; d <= reach; d += 0.5) {
        const hw = Math.max(0.4, 3.2 * (1 - d / reach) ** 0.9)
        for (let c = -hw; c <= hw; c += 0.5) {
          const key = Math.abs(c) > hw - 0.8 ? C.v : Math.abs(c) < 0.5 && d < 0.8 * reach ? C.w : d < 0.5 * reach ? C.u : C.y
          add(Math.round(XC[0] + tx * d - ty * c), Math.round(XC[1] + ty * d + tx * c), d / reach, Math.abs(c) / hw, key)
        }
      }
    }
    for (let b = -6; b <= 6; b++) {
      for (let a = -6; a <= 6; a++) {
        const d = Math.hypot(a, b)
        if (d <= 5.2) add(XC[0] + a, XC[1] + b, -d / 10, 0, d > 4.2 ? C.v : d > 2.6 ? C.u : C.w)
      }
    }
    return { cells: Int16Array.from(cells), along: Float32Array.from(along), sides: Float32Array.from(sides), keys: Uint8Array.from(keys) }
  })()
  // how far out its arms reach each frame, and the core's radius on its last
  const STAR_REACH = [0.6, 1, 1, 1, 0.65, 0.3]
  const starOn = (pen, t) => {
    const age = t - BURST
    if (age < 0 || age >= STAR_REACH.length * STEP) return
    const k = Math.floor(age / STEP)
    const grow = STAR_REACH[k]
    const coreTo = k === STAR_REACH.length - 1 ? -0.26 : -1
    for (let n = 0; n < STAR.cells.length; n++) {
      const f = STAR.along[n]
      if (f <= 0) {
        if (f >= coreTo) pen.put(STAR.cells[n], k === STAR_REACH.length - 1 && f < -0.15 ? C.u : STAR.keys[n])
        continue
      }
      const left = grow - f
      if (left < 0 || (left < 0.12 && STAR.sides[n] > left / 0.12)) continue
      pen.put(STAR.cells[n], STAR.keys[n])
    }
  }
  const BURSTS = []
  const burstOf = (w) => {
    if (BURSTS[w]) return BURSTS[w]
    const [size, arms] = BURST_OF[w]
    const [x0, y0] = waistAt(HITS[w])
    const at = w === 2 ? [XC[0], XC[1] - 2] : [x0 + 5, y0 - 2]
    const seen = new Int8Array(160 * 96)
    const cells = []
    const along = []
    const side = []
    const keys = []
    const add = (a, b, f, e, key) => {
      if (!fits(a, b) || seen[b * 160 + a]) return
      seen[b * 160 + a] = 1
      cells.push(b * 160 + a)
      along.push(f)
      side.push(e)
      keys.push(key)
    }
    const edge = edgeOf(61 + w, 0.25)
    const core = size * 0.28
    const far = Math.ceil(core * 1.4)
    for (let b = -far; b <= far; b++) {
      for (let a = -far; a <= far; a++) {
        const d = blotDepth(a, b, core, edge)
        if (d < 1) add(at[0] + Math.round(size * 0.12) + a, at[1] + b, 0, 0, d > 0.85 ? C.v : d > 0.62 ? C.y : d > 0.36 ? C.u : C.w)
      }
    }
    const drops = []
    arms.forEach(([off, reach, root, drop, turn], k) => {
      const long = reach * size
      let [x, y] = at
      let tx = 0
      let ty = 0
      for (let s = 0; s <= 0.86 * long; s += 0.5) {
        const way = dirOf(off + turn * (s / long) ** 2)
        tx = way[0]
        ty = way[1]
        x += tx * 0.5
        y += ty * 0.5
        const last = 0.86 * long - s
        const wd = last < 3 ? 0.3 + 0.2 * (last / 3) : Math.max(0.3, root * size * (1 - s / long) ** 0.8 + 0.8 * (smooth(s * 0.4, k * 3, 63 + w) - 0.5))
        for (let c = -wd; c <= wd; c += 0.5) {
          const e = Math.abs(c) / wd
          add(Math.round(x - ty * c), Math.round(y + tx * c), s / long, e, e > 0.75 || last < 3 ? C.v : s < 0.5 * long ? C.u : C.y)
        }
      }
      const reachOn = 1.5 + 4.2 * drop
      if (drop) drops.push({ x: x + tx * reachOn, y: y + ty * reachOn, vx: tx * 40, vy: ty * 70 - 20, r: drop })
    })
    const pieces = []
    const PIECE_WAYS = [-170, -138, -24, 10, 38, 62, 128, 156]
    for (let j = 0; j < (w === 2 ? PIECE_WAYS.length : 4); j++) {
      const deg = w === 2 ? PIECE_WAYS[j] + 10 * (rand(j, 71 + w) - 0.5) : arms[j % arms.length][0] + 24 * (rand(j, 71 + w) - 0.5)
      const [tx, ty] = dirOf(deg)
      const r0 = w === 2 ? (tx > 0.5 ? 14 : 16) + 4 * rand(j, 72 + w) : size * (0.2 + 0.35 * rand(j, 72 + w))
      const v = 80 + 40 * rand(j, 73 + w)
      pieces.push({ x: at[0] + tx * r0, y: at[1] + ty * r0, vx: tx * v * (w === 2 && tx > 0.5 ? 0.3 : 0.6), vy: ty * v - 25, si: w === 2 ? 2 + (j % 3) : 1 + (j % 2) })
    }
    const streaks = w === 2 ? [] : arms.filter((a) => a[1] >= 0.9).slice(0, 1).map(([off, reach]) => ({ way: dirOf(off), long: reach * size * 1.1 }))
    BURSTS[w] = { cells: Int16Array.from(cells), along: Float32Array.from(along), side: Float32Array.from(side), keys: Uint8Array.from(keys),
      crack: Float32Array.from(cells, (j) => rand(j, 77 + w)), drops, pieces, streaks, at, core, size }
    return BURSTS[w]
  }
  const SOLID = 3 * STEP
  const PIECE_LIFE = 300
  const DROP_LIFE = 390
  // The third's pieces: out along the starburst's arms from where it breaks, falling as leaves do, no faster than 4.5 px a frame,
  // in full green until they land, then a moment on the floor and gone
  const PIECE_FALL = 900
  const fallOf = (piece, s) => 150 * s - (150 - piece.vy) * 0.25 * (1 - Math.exp(-s / 0.25))
  const landOf = (piece) => {
    if (piece.land === undefined) {
      let s = 0
      while (s < 2 && piece.y + fallOf(piece, s) < 85) s += 0.01
      piece.land = s
    }
    return piece.land
  }
  const piecesOn = (pen, b, age) => {
    if (age < SOLID) return
    const s = (age - SOLID) / 1000
    for (const piece of b.pieces) {
      const land = landOf(piece)
      const lie = s - land
      if (lie > 0.24) continue
      const sf = lie < 0 ? s : land
      const x = piece.x + piece.vx * 0.2 * (1 - Math.exp(-sf / 0.25))
      const y = Math.min(85, piece.y + fallOf(piece, sf))
      const way = lie < 0 ? Math.atan2(150, piece.vx) / DEG + 40 * Math.sin(s * 9 + piece.si) : 0
      const size = piece.si - (lie > 0.08 ? Math.floor((lie - 0.08) / 0.04) + 1 : 0)
      if (size >= 0) leafOn(pen, x, y, way, size, piece.si % 2, 0, 0, true)
    }
  }
  const burstsOn = (pen, t) => {
    HITS.forEach((hit, w) => {
      const age = t - hit - STEP
      if (age < 0 || age >= (w === 2 ? PIECE_FALL : DROP_LIFE)) return
      const b = burstOf(w)
      if (w === 2) {
        piecesOn(pen, b, age)
        return
      }
      if (age < SOLID + STEP) {
        const grow = age < STEP ? 0.6 : 1
        for (let n = 0; n < b.cells.length; n++) {
          const left = grow - b.along[n]
          if (left < 0 || (left < 0.12 && b.side[n] > left / 0.12) || (age >= SOLID && b.crack[n] <= 0.4)) continue
          pen.put(b.cells[n], b.keys[n])
        }
      }
      if (age >= SOLID && age < SOLID + PIECE_LIFE) {
        const s = (age - SOLID) / 1000
        const fade = Math.floor((3 * (age - SOLID)) / PIECE_LIFE)
        for (const piece of b.pieces) {
          const vy = piece.vy + 300 * s
          const y = piece.y + piece.vy * s + 150 * s * s
          if (y < 86) leafOn(pen, piece.x + piece.vx * s, y, Math.atan2(vy, piece.vx) / DEG, piece.si, 0, fade)
        }
        if (age < SOLID + 150) {
          for (const st of b.streaks) {
            for (let d = b.core; d <= st.long; d += 0.5) {
              if (hash(Math.round(d * 2), 79 + w) < 0.45) continue
              pen.px(b.at[0] + st.way[0] * d, b.at[1] + st.way[1] * d, age < SOLID + 60 ? C.u : C.t)
            }
          }
        }
      }
      if (age < STEP) return
      const s = Math.max(0, age - SOLID) / 1000
      const u = Math.max(0, age - SOLID) / (DROP_LIFE - SOLID)
      for (const d of b.drops) {
        const x = d.x + d.vx * s
        const y = d.y + d.vy * s + 0.5 * 600 * s * s
        if (y < 86) dropOn(pen, x, y, d.vx, d.vy + 600 * s, d.r * (1 - 0.45 * u), u < 0.6 ? C.y : C.t)
      }
    })
    const age = t - BURST - STEP
    if (age >= 0 && age < 150) {
      const r = 8 + 22 * soft(age / 150)
      const [hx, hy] = inRoomAt(TARGET, targetAt(t).head)
      for (const dr of age < 90 ? [0, 1] : [0]) {
        for (let a = 0; a < 2 * Math.PI; a += 0.6 / r) {
          if ((a / (Math.PI / 2)) % 1 > 0.72) continue
          const x = XC[0] + (r + dr) * Math.cos(a + 0.4)
          const y = XC[1] + 0.85 * (r + dr) * Math.sin(a + 0.4)
          if (x > 142 || x < 18 || y > 80 || Math.hypot(x - hx, y - hy) < 9) continue
          pen.px(x, y, age < STEP ? C.v : age < 90 ? C.y : C.t)
        }
      }
    }
  }

  // As each wave is flung, a gust off his hand: two crescents of jade going out the way he throws, the second a frame behind
  const gustsOn = (pen, t) => {
    WAVES.forEach((at, k) => {
      for (const late of [0, STEP]) {
        const age = t - at - late
        if (age < 0 || age >= 120) continue
        const [hx, hy] = handAt(at)
        const r = 5 + 13 * soft(age / 120)
        for (let a = -0.9; a <= 0.9; a += 0.6 / r) if (hash(Math.round(a * 30), 57 + k) > 0.2) pen.px(hx + 2 + r * Math.cos(a), hy + 0.8 * r * Math.sin(a), age < 60 ? C.u : C.t)
      }
    })
  }
  const shadowOn = (pen, t) => {
    if (t >= WAVES[0]) return
    const full = LEAF.filter((L) => t >= L.arrive && t < L.launch).length / LEAF.length
    if (full < 0.15) return
    const [mx] = middleAt(t)
    const rx = 14 + 7 * full
    for (let b = -1; b <= 1; b++) {
      const half = rx * Math.sqrt(1 - (b / 1.6) ** 2)
      for (let a = Math.ceil(mx - half); a <= mx + half; a++) pen.px(a, 85 + b, C.h)
    }
  }
  const windOn = (pen, t) => {
    if (t < RAISED + 300) return
    const left = LEAF.filter((L) => t >= L.arrive && t < L.launch).length
    const arcs = Math.min(3, Math.ceil(left / 4))
    const [mx, my] = middleAt(t)
    for (let k = 0; k < arcs; k++) {
      const rr = 8 + 3 * k
      const phase = 1.35 * spinAt(t) + k * 2.1
      for (let a = 0; a < 1.3; a += 0.5 / rr) {
        if (hash(Math.round(a * 40), 61 + k) < 0.25) continue
        for (const dr of [0, 1]) pen.px(mx + (rr + dr) * Math.cos(phase - a), my + 0.7 * (rr + dr) * Math.sin(phase - a), a < 0.35 ? C.u : C.y)
      }
    }
  }
  // After the burst, three torn leaves drift down either side of him, swinging side to side and rising a little at each end of
  // the swing as a leaf does, and lie on the floor a while
  const FALLERS = [[104, 46, 0], [138, 40, 1], [98, 52, 2]].map(([x, y, k]) => ({ x, y, k, at: BURST + 120 + 150 * k }))
  const fallerAt = (f, age) => {
    const lie = Math.max(0, age - (85 - f.y) / 0.045)
    const sway = lie > 0 ? 0 : Math.sin(age * 0.007 + f.k)
    return [f.x + 7 * sway, Math.min(85, f.y + 0.045 * age) - 1.5 * Math.abs(sway), sway, lie]
  }
  const fallersOn = (pen, t) => {
    for (const f of FALLERS) {
      const age = t - f.at
      if (age < 0) continue
      const [x, y, sway, lie] = fallerAt(f, age)
      const fade = age < 2 * STEP ? 2 - Math.floor(age / STEP) : 0
      const size = 3 + (f.k % 2) - (lie > 360 ? 1 + Math.floor((lie - 360) / 60) : 0)
      if (size < 0) continue
      if (lie === 0 && age >= 4 * STEP) {
        for (const back of [2, 4]) {
          const [px, py] = fallerAt(f, age - back * STEP)
          pen.px(px, py, back === 2 ? C.u : C.t)
          pen.px(px, py - 1, C.t)
        }
      }
      leafOn(pen, x, y, 8 + 45 * sway, size, f.k % 2, fade, 0, true)
    }
  }
  // the last glint on his chest: a green-white cross held three frames
  const GLINT = BURST + 1050
  const CROSS = [[0, 0], [1, 0], [2, 0], [-1, 0], [-2, 0], [0, 1], [0, 2], [0, -1], [0, -2]]
  const glintOn = (pen, t) => {
    if (t < GLINT || t >= GLINT + 3 * STEP) return
    const [wx, wy] = waistAt(t)
    const x = wx - 1
    const y = wy - 4
    for (const [dx, dy] of CROSS) pen.px(x + dx, y + dy, C.w)
    for (const [dx, dy] of CROSS) {
      for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!CROSS.some(([cx, cy]) => cx === dx + ex && cy === dy + ey)) pen.px(x + dx + ex, y + dy + ey, C.y)
      }
    }
  }

  const ends = LEAF.map((L) => (L.exit ? L.stuck : L.stuck + STUCK + DRYING))
  const lastFaller = Math.max(...FALLERS.map((f) => f.at + (85 - f.y) / 0.045 + 690))
  const TOTAL = STEP * Math.ceil((Math.max(...ends, HITS[2] + 1290, WAVES[2] + 1350, lastFaller) + 60) / STEP)
  const N = TOTAL / STEP
  // drawn behind both men: the far side of the whirl, leaves gone through him, the bursts, the torn leaves
  fx("leaves_back", { ...BOX, ms: times(N, STEP) }, (c) => {
    const t = c.t
    const pen = penOn()
    shadowOn(pen, t)
    windOn(pen, t)
    burstsOn(pen, t)
    statesAt(t).forEach((items, i) => {
      for (const item of items) if (item[6]) leafAt(pen, t, i, item)
      streakOn(pen, LEAF[i], t, true)
    })
    fallersOn(pen, t)
    pen.done(c)
  })
  // drawn in front of them: leaves on their twigs, the near side of the whirl, those in flight, gusts, cuts, rings and shards
  fx("leaves_front", { ...BOX, ms: times(N, STEP) }, (c) => {
    const t = c.t
    const pen = penOn()
    twigsOn(pen, t)
    statesAt(t).forEach((items, i) => {
      for (const item of items) if (!item[6]) leafAt(pen, t, i, item)
      streakOn(pen, LEAF[i], t, false)
    })
    gustsOn(pen, t)
    cutsOn(pen, t)
    ringsOn(pen, t)
    starOn(pen, t)
    glintOn(pen, t)
    pen.done(c)
  })
  // Green light on the paper (light keys, on a light veil): the glow in the whirl, a flash where each leaf joins it, a last glint
  // on him
  const keep = (lights) => lights.map(([x, y, p, r]) => [x, y, p, Math.min(r, 144 - x, x - 16, y - 16, 80 - y)]).filter((l) => l[2] > 0.02 && l[3] > 3)
  fx("leaves_aura", { ...BOX, ms: times(N, STEP) }, (c) => {
    const t = c.t
    const lights = []
    const full = LEAF.filter((L) => t >= L.arrive && t < L.launch).length / LEAF.length
    if (full > 0) {
      const [mx, my] = middleAt(t)
      const swell = Math.sin(Math.PI * seg(t, PULL - 240, WAVES[0] - 150))
      lights.push([mx, my, 0.22 + 0.4 * full + 0.3 * swell + 0.05 * Math.sin(t * 0.012), 8 + 4 * full + 2 * swell])
    }
    for (const L of LEAF) {
      const age = t - L.arrive
      if (age >= 0 && age < 60) lights.push([...placeAt(L, L.arrive), age < 30 ? 0.55 : 0.25, 6])
    }
    const glint = t - GLINT
    if (glint >= 0 && glint < 90) lights.push([XC[0] - 2, XC[1] - 4, glint < 30 ? 0.45 : glint < 60 ? 0.3 : 0.12, 7])
    const kept = keep(lights)
    if (kept.length) c.lights(kept, { ...FEW_STEPS, falloff: 1.7, band: 0.34 })
  })
  // Light with a firmer edge: flashes at his hand, at each strong cut, on the floor at his feet, and at the burst
  fx("leaves_glow", { ...BOX, ms: times(N, STEP) }, (c) => {
    const t = c.t
    const lights = []
    WAVES.forEach((at) => {
      const age = t - at
      if (age >= 0 && age < 90) lights.push([...handAt(at), age < 30 ? 0.8 : age < 60 ? 0.45 : 0.2, 12])
    })
    const [wx, wy] = waistAt(t)
    for (const cut of CUTS.filter((cut) => cut.strong)) {
      const age = t - cut.t
      if (age < 0 || age >= 120) continue
      const power = [0.95, 0.55, 0.28, 0.1][Math.floor(age / STEP)]
      const cx = wx + cut.rel[0]
      const cy = wy + cut.rel[1]
      for (const along of [-6, 0, 6]) lights.push([cx + Math.cos(cut.way) * along, cy + Math.sin(cut.way) * along, power * (along ? 0.7 : 1), 7])
    }
    const age = t - BURST
    if (age >= 0 && age < 180) lights.push([XC[0], XC[1], [1.5, 1.9, 1.5, 1.0, 0.55, 0.2][Math.floor(age / STEP)], 22])
    const kept = keep(lights)
    if (kept.length) c.lights(kept, { ...FEW_STEPS, falloff: 1.2 })
  })
  const GLOW = paperLightOf("#8cffb8", DRAW_ORDER)
  // a fine spray off the first two strikes, drawn plain: it carries the strikes' freezes and shakes, as a veil's track brings no
  // hits
  const sprayAt = (w) => {
    const [x, y] = waistAt(HITS[w])
    return [x + 3, y - 1]
  }
  const STRIKES = HITS.map((h, w) => ({ frame: h / STEP, freeze: w === 2 ? 180 : 60, shake: { amp: 1, ms: 90 } }))
  STRIKES.push({ frame: LEAF[8].crossFrame / STEP, freeze: 60, shake: { amp: 1, ms: 60 } }, { frame: BURST / STEP + 1, freeze: 150, shake: { amp: 3, ms: 240 } })
  const [fx0] = waistAt(HITS[2] + 120)
  fx("leaves_hit", { ...BOX, ms: times(N, STEP), hits: STRIKES },
    ...HITS.slice(0, 2).map((h, w) => burst({ seed: 71 + w, n: 5, at: h, from: sprayAt(w), spread: [2, 4], angle: [-50, 50], speed: [60, 150], drag: 3, gravity: 160, life: [180, 330], draw: "dot", keys: "wuy", fade: 0.5 })),
    burst({ seed: 75, n: 6, at: BURST + 2 * STEP, from: [XC[0], XC[1] + 8], spread: [2, 5], angle: [70, 130], speed: [25, 50], drag: 2, gravity: 420, floor: [84, 86], life: [260, 420], draw: "dot", keys: "uy", fade: 0.5 }),
    burst({ seed: 77, n: 7, at: BURST + 90, from: [fx0 + 3, 84], spread: [2, 6], angle: [-75, -15], speed: [20, 55], drag: 2, gravity: 140, floor: [84, 86], life: [280, 460], draw: "dot", keys: "o", fade: 0.5 }))

  const FLARE_FROM = Math.ceil(inRoomAt(TARGET, targetAt(BURST).head)[1] + 7)
  moves("_flinger", castKeys(TOTAL), { step: STEP })
  moves("_slashed", [...TARGET_KEYS, [TOTAL, AFTER]], { step: STEP, face: -1, chestFirst: true })

  anim("leaves", { ...STAGE, tracks: ["paper",
    { asset: "leaves_back", ...SPOT },
    { asset: "_slashed", ...TARGET, until: TOTAL },
    { asset: "_slashed", ...TARGET, show: [BURST, BURST + STEP], as: [["kuw", STEP]], clip: [0, FLARE_FROM, 160, 96 - FLARE_FROM] },
    { asset: "_flinger", ...CASTER, until: TOTAL },
    { asset: "leaves_front", ...SPOT }, { asset: "leaves_aura", ...SPOT, veil: GLOW }, { asset: "leaves_glow", ...SPOT, veil: GLOW },
    { asset: "leaves_hit", ...SPOT },
  ] })
}
