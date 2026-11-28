// Flying swords: he raises two fingers and gold swords are laid one by one beside him by a bright brush tip, circle him a whole
// turn on tilted rounds, then fan out toward the other man and fly in faster and faster with afterimages, striking with a star,
// ring and sparks, each blow bigger. The last, twice as long, goes hardest: he flares and sinks to his knees.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ a: "#5a360a", c: "#966212", e: "#c99022", i: "#edbb46", z: "#fff3c8" }) // the swords' gold, dark to light

const CASTER = { x: 34, y: 84 }
const TARGET = { x: 110, y: 84 }

// The timing. He raises his fingers by SEAL; swords are laid at APPEAR, DRAW ms each, and circle until AIM; each turns to him
// over TURN ms, a little after the one before; he drives his hand out at LAUNCH[0]
const LEAD = 240
const FROM = 390
const SEAL = 560
const APPEAR = [580, 700, 820, 940, 1060, 1180]
const DRAW = 180
const AIM = 2270
const TURN = 600
const HITS = [3360, 3510, 3660, 3810, 3960, 4620]
const FLIGHT = [300, 270, 300, 360, 270, 390]
const LAUNCH = HITS.map((t, i) => t - FLIGHT[i])
const HOLDS = [80, 80, 80, 80, 80, 90]

{
  const BIG = 5

  // He raises his near hand before his face, two fingers up, sinking a little more as the swords circle; draws it to his chest
  // and drives it out at the other man (held through the fifth)
  const SEALED = { down: 2.5, lean: 0.5, shift: -0.5, nearHand: [7.5, -6.5], farHand: [-4, 7], farFoot: 5, nearFoot: 19 }
  const DRAWN = { down: 3, lean: -1.5, shift: -1.5, nearHand: [-3, 4], farHand: [-4, 7], farFoot: 5, nearFoot: 18 }
  const POINT = { down: 2.5, lean: 2.5, shift: 2, nearHand: [12, -2], farHand: [-5, 6], farFoot: 5, nearFoot: 21 }
  // coiled back and low, his far hand forward; his hand goes down past his chest on the way (straight back, it crossed his face)
  const WOUND = { down: 4, lean: -3.5, shift: -3, nearHand: [-9, 1], farHand: [-2, 8], farFoot: 4, nearFoot: 17 }
  const DRIVE = { down: 3, lean: 4, shift: 4, nearHand: [12.5, -1], farHand: [-6, 5], farFoot: 5, nearFoot: 24 }
  const CASTER_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [SEAL, SEALED], [SEAL + 900, { ...SEALED, down: 2.9, lean: 0.8 }], [AIM, { ...SEALED, down: 3 }],
    [AIM + 380, { ...SEALED, down: 3.2, lean: 1 }], [LAUNCH[0] - 190, DRAWN], [LAUNCH[0] + 10, POINT], [HITS[4] + 30, POINT],
    [(HITS[4] + LAUNCH[BIG]) / 2, { down: 3.2, shift: -0.5, nearHand: [3, 6], farHand: [-4, 7], farFoot: 5, nearFoot: 19 }], [LAUNCH[BIG] - 30, WOUND],
    [LAUNCH[BIG] + 210, DRIVE], [HITS[BIG] + 350, DRIVE],
    [HITS[BIG] + 620, { down: 1, nearHand: [6, 7], farFoot: 6, nearFoot: 17 }], [HITS[BIG] + 850, {}]]
  const CASTER_DONE = moves("_cast", CASTER_KEYS, { step: 30 })
  const casterAt = motion(CASTER_KEYS)

  // The other man, facing him: each sword knocks him back further, chest first, arms flung up
  const KNEES = { down: 5, chest: 2.5, lean: -2, shift: -3, nearHand: [3, 2], farHand: [2, 4] }
  const jolt = (i) => ({ down: 1 + 0.4 * i, chest: 0.8, lean: -4.2 - 0.9 * i, shift: -0.75 - 0.6 * i, nearHand: [6, 0], farHand: [4, 2] })
  const eased = (i) => ({ down: 0.7 + 0.35 * i, chest: 0.5, lean: -2.1 - 0.7 * i, shift: -0.75 - 0.6 * i, nearHand: [5, 4], farHand: [3, 6] })
  const TARGET_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [HITS[0] - 30, idleHow(HITS[0] - 30)],
    ...[0, 1, 2, 3, 4].flatMap((i) => [[HITS[i], jolt(i)], [HITS[i] + 80, eased(i)]]), [HITS[BIG] - 30, eased(4)],
    [HITS[BIG], KNEES], [HITS[BIG] + 150, { ...KNEES, down: 5.5 }], [HITS[BIG] + 500, { ...KNEES, down: 4.6 }],
    [HITS[BIG] + 720, { down: 1.2, chest: 0.4, shift: -1.5, nearHand: [6, 8] }], [HITS[BIG] + 900, {}]]
  const TARGET_DONE = moves("_struck", TARGET_KEYS, { step: 30, face: -1, chestFirst: true })
  const targetAt = motion(TARGET_KEYS, { face: -1, chestFirst: true })

  const HIM = new Map()
  const himAt = (t) => HIM.get(t) || (HIM.set(t, manMask(targetAt(t), offsetOf(TARGET))), HIM.get(t))
  const CASTER_AT = new Map()
  const casterMask = (t) => CASTER_AT.get(t) || (CASTER_AT.set(t, manMask(casterAt(t), offsetOf(CASTER))), CASTER_AT.get(t))
  // and 2 px wider round him, on every frame, for what must keep off him
  const CASTER_WIDE = new Map()
  const casterWide = (t) => CASTER_WIDE.get(t) || (CASTER_WIDE.set(t, manMask(casterAt(t), offsetOf(CASTER), { pad: 2 })), CASTER_WIDE.get(t))

  // The swords' gold: dark to light, each key's rank (the darker wins where two meet) and each key a step lighter
  const GOLD = "aceiz"
  const RANK_OF = new Uint8Array(128)
  for (let k = 0; k < 5; k++) RANK_OF[GOLD.charCodeAt(k)] = 5 - k
  const LIGHTER = [1, 2, 3, 4].map((n) => {
    const to = new Uint8Array(128)
    for (let k = 0; k < 5; k++) to[GOLD.charCodeAt(k)] = k + n < 5 ? GOLD.charCodeAt(k + n) : 0
    return to
  })
  const [GA, GC, GE, GI, GZ] = [...GOLD].map((k) => k.charCodeAt(0))
  // A pen kept as char codes, the higher rank winning where two meet, written a row at a time
  const openRankedPen = () => {
    const pen = rankedPen()
    return {
      put: pen.put,
      codes: pen.codes,
      ranks: pen.ranks,
      touched: pen.touched,
      px: (x, y, key, base = 0) => {
        const a = Math.round(x)
        const b = Math.round(y)
        if (a < 0 || b < 0 || a >= 160 || b >= 96) return
        const code = key.charCodeAt(0)
        pen.put(b * 160 + a, base + RANK_OF[code], code)
      },
      done: pen.done,
    }
  }

  // A sword's shape as cells about its guard pointing ang degrees, blade `blade` px: a grip with a dot pommel, a guard, and a
  // blade wide at the guard thinning to its point; prog lays them in order; thin is a px narrower (an afterimage's).
  const SIZES = [{ blade: 16, guard: 3.5, grip: 4, wide: 2.3, bar: 1.6, hand: 2.2 }, { blade: 29, guard: 5, grip: 7, wide: 3.8, bar: 2.4, hand: 2.8 }]
  const shapeOf = (size, ang, blade, prog, thin = false) => {
    const sz = SIZES[size]
    const [ux, uy] = dirOf(ang)
    const laid = blade * seg(prog, 0, 0.6)
    const guard = seg(prog, 0.6, 0.8)
    const grip = seg(prog, 0.8, 1)
    const back = Math.ceil(sz.grip + 3)
    const less = thin ? 0.5 : 0
    const cells = []
    const pad = Math.max(sz.guard, sz.wide) + 1
    const a0 = Math.floor(Math.min(-back * ux, laid * ux) - pad)
    const a1 = Math.ceil(Math.max(-back * ux, laid * ux) + pad)
    const b0 = Math.floor(Math.min(-back * uy, laid * uy) - pad)
    const b1 = Math.ceil(Math.max(-back * uy, laid * uy) + pad)
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const al = a * ux + b * uy
      if (al < -back || al > laid + 0.5) continue
      const ac = Math.abs(b * ux - a * uy)
      let inside = al >= 0 && al <= laid && ac <= (sz.wide * (1 - al / blade) ** 0.7 + 0.5) / 2 + 0.25 - less
      if (!inside && guard > 0) inside = Math.abs(al + 1) <= sz.bar / 2 && ac <= sz.guard * guard
      if (!inside && grip > 0) inside = al <= -1 && al >= -1.6 - (sz.grip - 1.6) * grip && ac <= sz.hand / 2
      if (!inside && grip >= 1) inside = (al + sz.grip + 0.6) ** 2 + ac * ac <= (sz.hand / 2 + 0.35) ** 2
      if (inside) cells.push([a, b])
    }
    return cells
  }
  // Its cells in gold, lit from above and in front: the blade mid gold with a 1 px light line along its lit edge, a dark gold one
  // along its shaded edge, a light fuller where wide enough; the guard dark gold with a bright px at the blade
  const LIT = [-0.6, -0.8]
  const goldOf = (cells, size, ux, uy, blade) => {
    const sz = SIZES[size]
    const has = new Set()
    for (const [a, b] of cells) has.add((b + 64) * 256 + a + 64)
    const n = cells.length
    const r = { n, dx: new Int16Array(n), dy: new Int16Array(n), code: new Uint8Array(n), al: new Float32Array(n), inner: new Uint8Array(n) }
    cells.forEach(([a, b], k) => {
      const j = (b + 64) * 256 + a + 64
      const edge = !has.has(j - 1) || !has.has(j + 1) || !has.has(j - 256) || !has.has(j + 256)
      const deep = !edge && has.has(j - 2) && has.has(j + 2) && has.has(j - 512) && has.has(j + 512)
      const al = a * ux + b * uy
      const ac = b * ux - a * uy
      const lit = Math.sign(ac) * (-uy * LIT[0] + ux * LIT[1]) > 0
      let code
      if (al >= -0.5) code = !edge ? (deep ? GI : GE) : al > blade - 2.5 ? GC : lit ? GI : GA
      else if (Math.abs(al + 1) <= sz.bar / 2 + 0.3) code = Math.abs(ac) < 0.7 && al > -1.6 ? GZ : edge ? GA : GC
      else if (al < -sz.grip - 0.2) code = edge ? GA : GE
      else code = edge && !lit ? GA : GC
      r.dx[k] = a
      r.dy[k] = b
      r.al[k] = al
      r.inner[k] = edge ? 0 : 1
      r.code[k] = code
    })
    return r
  }
  const laidCells = (size, ang, blade, prog, thin = false) => {
    const [ux, uy] = dirOf(ang)
    return goldOf(shapeOf(size, ang, blade, prog, thin), size, ux, uy, blade)
  }
  // A whole sword at each of ANGLES ways and each blade length it takes, worked out once and kept; drawn at whole px
  const ANGLES = 72
  const snapped = (ang) => ((((Math.round((ang * ANGLES) / 360) % ANGLES) + ANGLES) % ANGLES) * 360) / ANGLES
  const RASTERS = new Map()
  const swordCells = (size, ang, blade, thin = false) => {
    const key = ((size * 64 + blade) * 360 + snapped(ang)) * 2 + (thin ? 1 : 0)
    if (!RASTERS.has(key)) RASTERS.set(key, laidCells(size, snapped(ang), blade, 1, thin))
    return RASTERS.get(key)
  }
  // Cells on the pen at (x, y): those in a mask left out, those nearer the pommel than `cut` px from the guard left out
  const GLINT_ALL = 999
  const GLINT_WHITE = 998
  // (written straight into the pen's arrays: a call for each cell is most of the build)
  const stampCells = (pen, r, x, y, pale, m1, m2, base, cut = -99, glint = -99, flat = 0) => {
    const cx = Math.round(x)
    const cy = Math.round(y)
    const codes = pen.codes
    const ranks = pen.ranks
    const lighter = pale ? LIGHTER[pale - 1] : null
    const glow = glint > -50
    let lo = 160 * 96
    let hi = -1
    for (let k = 0; k < r.n; k++) {
      if (r.al[k] < cut) continue
      const a = cx + r.dx[k]
      const b = cy + r.dy[k]
      if (a < 0 || b < 0 || a >= 160 || b >= 96) continue
      const j = b * 160 + a
      if ((m1 && m1[j]) || (m2 && m2[j])) continue
      let code = flat
      if (!flat) {
        code = r.code[k]
        if (glint === GLINT_WHITE) code = r.inner[k] ? GZ : GI
        else if (glow && r.inner[k]) {
          const g = glint === GLINT_ALL ? 2 : Math.abs(r.al[k] - glint)
          if (g < 1.2) code = GZ
          else if (g < 2.4) code = GI
        }
        if (lighter) code = lighter[code]
        if (!code) continue
      }
      const rank = base + RANK_OF[code]
      if (ranks[j] >= rank) continue
      ranks[j] = rank
      codes[j] = code
      if (j < lo) lo = j
      if (j > hi) hi = j
    }
    if (hi >= 0) pen.touched(lo, hi)
  }
  const stamp = (pen, size, x, y, ang, blade, pale, m1, m2, base, cut, glint, flat, thin) => stampCells(pen, swordCells(size, ang, Math.round(blade), thin), x, y, pale, m1, m2, base, cut, glint, flat)

  // A glint: a light point with arms, white-gold to gold, set off by a dark gold tip so that it shows on the paper
  const starOn = (pen, x, y, arm, base, cross = false) => {
    pen.px(x, y, "z", base)
    for (let k = 1; k <= arm; k++) {
      const key = k === arm && arm > 1 ? "e" : "i"
      for (const [dx, dy] of cross ? [[k, k], [-k, k], [k, -k], [-k, -k]] : [[k, 0], [-k, 0], [0, k], [0, -k]]) pen.px(x + dx, y + dy, key, base)
    }
  }
  // a 1 px line of a key from one point to another, none of it in a mask
  const lineOn = (pen, [x0, y0], [x1, y1], key, base, dotted = false, mask = null) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let k = 0; k <= n; k++) {
      if (dotted && k % 2) continue
      const a = Math.round(x0 + ((x1 - x0) * k) / n)
      const b = Math.round(y0 + ((y1 - y0) * k) / n)
      if (mask && a >= 0 && b >= 0 && a < 160 && b < 96 && mask[b * 160 + a]) continue
      pen.px(a, b, key, base)
    }
  }

  // The swords: each on its own round about him, tilted so that its near side passes over his head and its far side behind him:
  // [across, up and down], its middle's rise, its turn (radians a ms), where on its round it is laid
  const C = [CASTER.x + 1, 50]
  const SWORDS = [
    { rx: 29.5, ry: 12, dy: -14, w: 0.0053, phase: 2.54, late: 90, size: 0, spot: [CASTER.x + 16, 36], aim: "shoulder", off: -10 },
    { rx: 29.5, ry: 12, dy: -14, w: 0.00609, phase: 1.89, late: 120, size: 0, spot: [CASTER.x + 24, 50], aim: "belly", off: 10 },
    { rx: 27.5, ry: 18, dy: -0.2, w: 0.00693, phase: 1.29, late: 150, size: 0, spot: [CASTER.x + 21, 75], aim: "thigh", off: -15 },
    { rx: 29.5, ry: 12, dy: -9.4, w: 0.00552, phase: 0.99, late: 150, size: 0, spot: [CASTER.x - 12, 36], aim: "chest", off: 5 },
    { rx: 29, ry: 18, dy: 1, w: 0.00546, phase: 0.32, late: 30, turn: 720, size: 0, spot: [CASTER.x + 30, 62], aim: "hip", off: 15 },
    { rx: 18.2, ry: 3, dy: -27, w: 0.00699, phase: 5.99, late: 30, turn: 660, size: 1, spot: [CASTER.x - 2, 18], aim: "belly", off: 0 },
  ].map((s, i) => ({ ...s, i }))
  const partOf = (pose, part) => {
    const p = { shoulder: pose.near.shoulder, chest: mix(pose.neck, pose.waist, 0.45), belly: mix(pose.waist, pose.hip, 0.6), hip: pose.hip, thigh: mix(pose.hip, pose.near.knee, 0.45) }[part]
    return inRoomAt(TARGET, p)
  }
  const lerpAng = (a, b, u) => a + wrapDeg(b - a) * u
  const HAND = [CASTER.x + 10, 54]
  // on its round, picking up speed over RAMP ms as it is laid: its middle there, its point up and leaning the way it goes
  const RAMP = 300
  const orbitAt = (s, t) => {
    const tau = t - APPEAR[s.i]
    const phi = s.phase + s.w * (tau < RAMP ? (tau * tau) / (2 * RAMP) : tau - RAMP / 2)
    const depth = Math.sin(phi)
    const ang = -90 - 18 * depth
    const blade = Math.round(SIZES[s.size].blade * (1 - 0.15 * seg(-depth, 0, 1)))
    const [ux, uy] = dirOf(ang)
    const half = blade * 0.4
    const behind = depth < 0 && Math.abs(s.rx * Math.cos(phi) + C[0] - CASTER.x - 1) < 11 ? 1 : 0
    return { x: C[0] + s.rx * Math.cos(phi) - ux * half, y: C[1] + s.dy - s.ry * depth - uy * half, ang, far: depth < 0, pale: (depth > 0.2 ? 0 : depth > -0.4 ? 1 : 2) + behind, blade }
  }
  // Where each stands in him: the line from where it gathers to the part it goes
  const HIT_AT = []
  const hitOf = (i) => {
    if (HIT_AT[i]) return HIT_AT[i]
    const s = SWORDS[i]
    const pose = targetAt(HITS[i])
    const m = manMask(pose, offsetOf(TARGET), { head: false })
    const core = manMask(pose, offsetOf(TARGET), { head: false, arms: false })
    const aim = partOf(pose, s.aim)
    const [sx, sy] = s.spot
    const d = Math.hypot(aim[0] - sx, aim[1] - sy)
    const ux = (aim[0] - sx) / d
    const uy = (aim[1] - sy) / d
    const meet = (mask, x0, y0) => {
      let x = x0
      let y = y0
      for (let k = 0; k < 160; k++) {
        const a = Math.round(x)
        const b = Math.round(y)
        if (fits(a, b) && mask[b * 160 + a]) return [x, y]
        x += ux
        y += uy
      }
      return [x0, y0]
    }
    const [x, y] = meet(m, sx, sy)
    const [cx, cy] = meet(core, x, y)
    const blade = SIZES[s.size].blade
    return (HIT_AT[i] = { guard: [cx + ux * (3 - blade), cy + uy * (3 - blade)], at: [x, y], ang: (Math.atan2(uy, ux) * 180) / Math.PI, ux, uy, part: aim })
  }
  // Where a sword is at t, or null: laid, circling, turning to him
  const poseOf = (s, t) => {
    const i = s.i
    if (t < APPEAR[i]) return null
    const h = hitOf(i)
    const full = SIZES[s.size].blade
    if (t >= HITS[i]) {
      const w = partOf(targetAt(t), s.aim)
      return { x: h.guard[0] + w[0] - h.part[0], y: h.guard[1] + w[1] - h.part[1], ang: h.ang, blade: full, stuck: true }
    }
    const turn = AIM + s.late
    if (t < turn) return orbitAt(s, t)
    const [sx, sy] = s.spot
    const ready = turn + (s.turn || TURN)
    if (t < ready) {
      const o = orbitAt(s, t)
      const u = soft(seg(t, turn, ready))
      // it bows out on its way to the side away from his raised hand, to keep clear of it
      const o0 = orbitAt(s, turn)
      const wx = sx - o0.x
      const wy = sy - o0.y
      const wl = Math.hypot(wx, wy) || 1
      const side = (-wy * ((o0.x + sx) / 2 - HAND[0]) + wx * ((o0.y + sy) / 2 - HAND[1])) < 0 ? -1 : 1
      const bow = i === BIG ? 0 : 8 * Math.sin(Math.PI * u) * side
      return { x: o.x + (sx - o.x) * u - (wy / wl) * bow, y: o.y + (sy - o.y) * u + (wx / wl) * bow, ang: lerpAng(o.ang, h.ang, u), far: o0.far, pale: u < 0.33 ? o.pale : u < 0.66 ? Math.min(o.pale, 1) : 0, blade: Math.round(o.blade + (full - o.blade) * u) }
    }
    const back = i === BIG ? 360 : 60
    const jolt = t >= LAUNCH[i] - 90 && t < LAUNCH[i] - 60 ? 1.5 : 0
    const pull = (i === BIG ? 6 : 3) * soft(seg(t, LAUNCH[i] - back, LAUNCH[i])) + (i === BIG ? 2 : 1.5) * soft(seg(t, ready, LAUNCH[i] - back)) + jolt
    if (t < LAUNCH[i]) {
      const bob = (i === BIG ? 2 : 1.5) * Math.sin((2 * Math.PI * (t - ready)) / (760 + 60 * i) + i * 1.7) * seg(t, ready, ready + 150) * (1 - seg(t, LAUNCH[i] - back - 90, LAUNCH[i] - back))
      return { x: sx - h.ux * pull, y: sy - h.uy * pull + bob, ang: h.ang, blade: full }
    }
    const v = seg(t, LAUNCH[i], HITS[i])
    const u = i === BIG ? v * v : 0.6 * v + 0.4 * v * v
    const x0 = sx - h.ux * pull
    const y0 = sy - h.uy * pull
    return { x: x0 + (h.guard[0] - x0) * u, y: y0 + (h.guard[1] - y0) * u, ang: h.ang, blade: full, flying: true }
  }

  // After it has struck, each pales whole, a step a frame, gone before the next lands
  const SHATTER = 120
  const paleOf = (i, t) => (i === BIG ? (t < HITS[i] + SHATTER ? 0 : 9) : Math.floor((t - HITS[i]) / 30))

  // Light running along a blade: a glint from its hilt to its point every so often while it goes round and waits
  const glintOf = (s, t, p) => {
    const i = s.i
    const blade = p.blade || SIZES[s.size].blade
    const grip = SIZES[s.size].grip
    if (p.stuck) return -99
    if (p.flying) return (((t - LAUNCH[i]) % 150) / 150) * (blade + 6) - 3
    if (t >= LAUNCH[i] - 90 && t < LAUNCH[i] - 60) return GLINT_WHITE
    if (t >= LAUNCH[i] - 60 && t < LAUNCH[i]) return GLINT_ALL
    return (((t + i * 190) % 760) / 760) * (blade + grip + 8) - grip - 3
  }
  const tipOf = (p, s) => {
    const [ux, uy] = dirOf(p.ang)
    const blade = p.blade || SIZES[s.size].blade
    return [p.x + ux * blade, p.y + uy * blade]
  }
  const angGap = (a, b) => Math.abs(wrapDeg(b - a))

  // Its afterimages. Going round, turning and waiting: where it was the frame before, blade only, a px narrower, one flat light
  // gold, never over either man.
  const ghostsOn = (pen, s, t, p, caster, him) => {
    const i = s.i
    const big = i === BIG
    const full = SIZES[s.size].blade
    if (!(p.flying || (p.stuck && t < HITS[i] + 90))) {
      const q = poseOf(s, t - 30)
      if (!q || q.stuck || t - 30 < APPEAR[i] + DRAW || (Math.hypot(q.x - p.x, q.y - p.y) < 1.5 && angGap(q.ang, p.ang) < 5)) return
      stamp(pen, s.size, q.x, q.y, q.ang, q.blade || full, 0, caster, him, 0, 0.5, -99, q.far ? GZ : GI, true)
      return
    }
    let last = tipOf(p, s)
    const keys = big ? [GE, GE, GI, GZ] : [GE, GI, GZ]
    for (let k = 1; k <= keys.length; k++) {
      const q = poseOf(s, t - k * (big ? 25 : 30))
      if (!q) break
      if (Math.hypot(q.x - p.x, q.y - p.y) < 1.5) continue
      const tip = tipOf(q, s)
      lineOn(pen, last, tip, k === 1 ? "i" : "z", 0, k > 2, caster)
      last = tip
      stamp(pen, s.size, q.x, q.y, q.ang, q.blade || full, 0, caster, him, 0, 0.5 + (k - 1) * (big ? 2 : 1.5), -99, keys[k - 1], true)
    }
  }
  // Going round, three gold dots close behind it along its round, 6 to 12 px back, fading; none over him.
  const arcOn = (pen, s, t, caster) => {
    const tau = t - APPEAR[s.i]
    if (tau < DRAW || t >= AIM + s.late) return
    const phi = s.phase + s.w * (tau < RAMP ? (tau * tau) / (2 * RAMP) : tau - RAMP / 2)
    const long = Math.hypot(s.rx * Math.sin(phi), s.ry * Math.cos(phi)) || 1
    for (let k = 0; k < 3; k++) {
      const f = phi - (6 + 3 * k) / long
      const a = Math.round(C[0] + s.rx * Math.cos(f))
      const b = Math.round(C[1] + s.dy - s.ry * Math.sin(f))
      if (a < 0 || b < 0 || a >= 160 || b >= 96 || (caster && caster[b * 160 + a])) continue
      pen.px(a, b, "eiz"[k], 0)
    }
  }

  // A small blow, on his front: on its frame a solid white-gold core 5 to 6 px across with a dark gold rim and thick wedges
  const WEDGES = [0, 80, -80, 160]
  const WEDGE_KEYS = (u) => (u < 0.35 ? "z" : u < 0.65 ? "i" : u < 0.85 ? "e" : "c")
  const coreOn = (pen, x, y, r, base) => {
    const far = Math.ceil(r + 1)
    for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) {
      const d = Math.hypot(dx, dy)
      if (d <= r + 1) pen.px(x + dx, y + dy, d <= r - 1 ? "z" : d <= r ? "i" : "a", base)
    }
  }
  // a ring out from (x, y), wide px, broken into arcs (a share `fill` of each of `n` arcs drawn), none on his head or under the floor
  const ringOn = (pen, x, y, r, wide, key, n, fill, head, base) => {
    const steps = Math.max(16, Math.ceil(2 * Math.PI * r * 1.6))
    for (let k = 0; k < steps; k++) {
      const a = (2 * Math.PI * k) / steps
      if (((a / (2 * Math.PI)) * n + 0.31) % 1 > fill) continue
      for (let w = 0; w < wide; w++) {
        const px = Math.round(x + Math.cos(a) * (r - w))
        const py = Math.round(y + Math.sin(a) * (r - w))
        if (py > 86 || Math.hypot(px - head[0], py - head[1]) < 7.5) continue
        pen.px(px, py, key, base)
      }
    }
  }
  // The last blow: on its frame he flares (body filled with gold, outline kept), a white core with a dark rim and ten rays with 2
  // px roots; over the next frames the rays grow out, then shorten back into the core
  const BIG_STAR = [[0, 1, 2], [32, 0.7, 2], [-32, 0.9, 2], [68, 0.6, 1], [-68, 0.85, 2], [104, 0.65, 1], [-104, 0.95, 2], [140, 0.55, 1], [-140, 0.8, 1], [180, 0.7, 1]]
  const BIG_REACH = 26
  const rayOn = (pen, x, y, ang, len, wide, base) => {
    const [ux, uy] = dirOf(ang)
    for (let d = 0; d <= len; d += 0.5) {
      const u = d / BIG_REACH
      const key = u < 0.3 ? "z" : u < 0.6 ? "i" : u < 0.85 ? "e" : "c"
      pen.px(x + ux * d, y + uy * d, key, base)
      if (wide > 1 && u < 0.55) pen.px(x + ux * d - uy, y + uy * d + ux, key, base)
    }
  }
  // three arcs of one circle, each `span` degrees, at its lower left, bottom and lower right, all below its centre
  const arcsOn = (pen, x, y, r, wide, span, base) => {
    for (const mid of [30, 90, 150]) {
      const steps = Math.max(4, Math.ceil((span / 360) * 2 * Math.PI * r * 1.6))
      for (let k = 0; k <= steps; k++) {
        const [cx, cy] = dirOf(mid - span / 2 + (span * k) / steps)
        for (let w = 0; w < wide; w++) pen.px(x + cx * (r - w), y + cy * (r - w), "i", base)
      }
    }
  }
  const IMPACT = []
  const impactOf = (i) => {
    if (IMPACT[i]) return IMPACT[i]
    const h = hitOf(i)
    const [x, y] = h.at
    const head = inRoomAt(TARGET, targetAt(HITS[i]).head)
    const toHead = (Math.atan2(head[1] - y, head[0] - x) * 180) / Math.PI
    const way = h.ang + 180 + SWORDS[i].off
    const wedges = WEDGES.map((off) => way + off).filter((a) => angGap(a, toHead) >= 50 && angGap(a, -90) >= 35)
    const rays = BIG_STAR.filter(([off]) => angGap(way + off, toHead) > 35).map(([off, len, wide]) => [way + off, len, wide])
    const cy = i !== BIG && y - head[1] < 9 ? y + 3.5 : y
    return (IMPACT[i] = { x, y: cy, way, wedges, rays })
  }
  const RAY_GROW = [0.6, 0.85, 1.05, 1.2, 0.9, 0.6, 0.3]
  const RING_R = [0, 8, 13, 18, 22, 26, 29]
  const impactOn = (pen, t) => {
    for (let i = 0; i < SWORDS.length; i++) {
      const age = t - HITS[i]
      if (age < 0 || age >= (i === BIG ? 210 : 120)) continue
      const { x, y, wedges, rays } = impactOf(i)
      const step = Math.floor(age / 30)
      const pose = targetAt(t)
      const head = inRoomAt(TARGET, pose.head)
      if (i === BIG) {
        for (const [a, len, wide] of rays) rayOn(pen, x, y, a, len * BIG_REACH * RAY_GROW[step], step < 4 ? wide : 1, 7)
        if (step < 4) coreOn(pen, x, y, [5, 4, 3, 2][step], 8)
        if (step >= 1) ringOn(pen, x, y, RING_R[step], step <= 3 ? 2 : 1, "i", 7, [0, 0.8, 0.75, 0.7, 0.62, 0.52, 0.4][step], head, 7)
        continue
      }
      const reach = 11 + i
      if (step === 0) {
        for (const a of wedges) wedgeOn(pen, x, y, a, reach, 1.6, 0, WEDGE_KEYS, { extra: [7] })
        coreOn(pen, x, y, i < 2 ? 2.5 : 3, 8)
      } else {
        for (const a of wedges) wedgeOn(pen, x, y, a, reach * [1, 1.25, 1.4, 1.5][step], 1.2 - 0.3 * step, [0, 0.35, 0.65, 0.85][step], WEDGE_KEYS, { extra: [7] })
        if (step === 1) starOn(pen, Math.round(x), Math.round(y), 1, 8)
        arcsOn(pen, x, y, [0, 6, 10, 14][step], step === 1 ? 2 : 1, step === 3 ? 26 : 34, 7)
      }
    }
  }

  // His fingertips while he holds them up and points: a light point with short arms, flaring as each sword is laid and as he drives his hand out
  const fingerAt = (t) => {
    const [hx, hy] = inRoomAt(CASTER, casterAt(t).near.hand)
    return [hx, hy - 1]
  }
  const fingerOn = (pen, t) => {
    if (t < SEAL - 60 || t >= HITS[BIG] + 300 || (t >= HITS[4] + 60 && t < LAUNCH[BIG] - 200)) return
    const [hx, hy] = fingerAt(t).map(Math.round)
    const flare = APPEAR.some((a) => t >= a - 30 && t < a + 60) || LAUNCH.some((l) => t >= l - 180 && t < l - 120) || (t >= LAUNCH[BIG] + 120 && t < LAUNCH[BIG] + 270)
    starOn(pen, hx, hy, flare ? 2 : 1, 20)
  }
  // Before each goes, a pulse of light from his fingertip runs to it over three frames, and it flashes.
  const PULSE = 90
  const pulseAt = (s, t) => {
    const from = LAUNCH[s.i] - 90 - PULSE
    if (t < from || t >= from + PULSE) return null
    const p = poseOf(s, t)
    const [fx, fy] = fingerAt(t)
    const u = (t - from + 30) / PULSE
    return [fx + (p.x - fx) * u, fy + (p.y - fy) * u, fx, fy]
  }
  const pulseOn = (pen, t) => {
    for (const s of SWORDS) {
      const at = pulseAt(s, t)
      if (!at) continue
      const [x, y, fx, fy] = at
      const d = Math.hypot(x - fx, y - fy) || 1
      const a = Math.round(x)
      const b = Math.round(y)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) pen.px(a + dx, b + dy, "i", 19)
      for (let k = 2; k <= 6; k++) pen.px(x - ((x - fx) / d) * k, y - ((y - fy) / d) * k, k <= 3 ? "i" : k <= 5 ? "e" : "c", 18)
    }
  }
  const GATHER = 150
  const gatherOn = (pen, t) => {
    for (const s of SWORDS) {
      const age = t - (APPEAR[s.i] - GATHER)
      if (age < 0 || age >= GATHER + 60) continue
      const p = orbitAt(s, APPEAR[s.i])
      starOn(pen, Math.round(p.x), Math.round(p.y), age < 60 ? 1 : age < 120 ? 2 : age < GATHER ? 3 : 2, 18, age >= 90 && age < GATHER)
    }
  }

  // The last sword's parts as it breaks: its point, two lengths of its blade and its guard with the grip, mid gold with a light
  // edge, each flying back up its line and up a little, turning, falling at once, bouncing once
  const PART_CUTS = [[21, 99], [12, 21], [2, 12], [-99, 2]]
  const PART_GAP = [3.5, 1.2, -1.2, -3.5]
  const PART_FLY = [[-130, -19, 520], [-80, 9, -300], [-20, -9, 280], [10, 0, 50]]
  const PART_FALL = 1600
  const PARTS = (() => {
    const p = poseOf(SWORDS[BIG], HITS[BIG] + SHATTER)
    const r = swordCells(1, p.ang, SIZES[1].blade)
    const [ux, uy] = dirOf(p.ang)
    return PART_CUTS.map(([lo, hi], k) => {
      const idx = []
      for (let n = 0; n < r.n; n++) if (r.al[n] >= lo && r.al[n] < hi) idx.push(n)
      let mx = 0
      let my = 0
      for (const n of idx) {
        mx += r.dx[n] / idx.length
        my += r.dy[n] / idx.length
      }
      const [vy, to, spin] = PART_FLY[k]
      const x0 = p.x + mx + ux * PART_GAP[k]
      const y0 = p.y + my + uy * PART_GAP[k]
      const floorY = 82.5
      const land = (-vy + Math.sqrt(vy * vy + 2 * PART_FALL * Math.max(0, floorY - y0))) / PART_FALL
      const vx = (p.x - 1 + to - x0) / land
      return { cells: idx.map((n) => [r.dx[n] - mx, r.dy[n] - my, r.code[n] === GA ? GC : r.code[n]]), x0, y0, vx, vy, spin, land, floorY }
    })
  })()
  const partsOn = (pen, t) => {
    const age = t - HITS[BIG] - SHATTER
    if (age < 0 || age >= 480) return
    if (age < 30) {
      const p = poseOf(SWORDS[BIG], HITS[BIG] + SHATTER)
      const [ux, uy] = dirOf(p.ang)
      for (const d of [2, 12, 21]) starOn(pen, Math.round(p.x + ux * d), Math.round(p.y + uy * d), 1, 20)
    }
    const sec = age / 1000
    const pale = age < 360 ? 0 : 1 + Math.floor((age - 360) / 40)
    for (const q of PARTS) {
      let x = q.x0 + q.vx * sec
      let y = q.y0 + q.vy * sec + 0.5 * PART_FALL * sec * sec
      let turn = q.spin * sec
      if (sec >= q.land) {
        const up = 0.3 * (q.vy + PART_FALL * q.land)
        const hop = (2 * up) / PART_FALL
        const after = Math.min(sec - q.land, hop)
        x = q.x0 + q.vx * q.land + 0.5 * q.vx * after
        y = q.floorY - up * after + 0.5 * PART_FALL * after * after
        turn = q.spin * (q.land + 0.5 * after)
      }
      const [c, sn] = dirOf(turn)
      for (const [dx, dy, code] of q.cells) {
        const k = pale ? LIGHTER[pale - 1][code] : code
        if (!k) continue
        const a = Math.round(x + dx * c - dy * sn)
        const b = Math.round(y + dx * sn + dy * c)
        if (a >= 0 && b >= 0 && a < 160 && b < 96) pen.put(b * 160 + a, 14 + RANK_OF[k], k)
      }
    }
  }
  // After it, a dotted ring of light on the floor closes in under him and goes (as the bell's ending)
  const closeOn = (pen, t) => {
    const age = t - HITS[BIG] - 330
    if (age < 0 || age >= 450) return
    const u = age / 450
    const rx = 30 - 24 * soft(u)
    const ry = Math.max(1.2, rx * 0.2)
    const n = Math.ceil(2 * Math.PI * rx * 1.2)
    for (let k = 0; k < n; k += 2) {
      const a = (2 * Math.PI * k) / n
      pen.px(TARGET.x - 2 + Math.cos(a) * rx, 85 + Math.sin(a) * ry, u < 0.6 ? "i" : "z", 6)
    }
  }

  // Gold motes off the swords as they circle and wait in the fan, rising, and off the last while it waits alone
  const MOTE_MS = 360
  const MOTE_BIRTHS = []
  for (let b = APPEAR[5] + DRAW, k = 0; b < LAUNCH[BIG] - 120; b += b < LAUNCH[0] - 60 ? 35 : 85, k++) {
    const s = b < LAUNCH[0] - 60 ? SWORDS[k % SWORDS.length] : SWORDS[BIG]
    const p = poseOf(s, b)
    const at = tipOf({ ...p, blade: (p.blade || SIZES[s.size].blade) * hash(k, 3) }, s)
    MOTE_BIRTHS.push([b, at[0], at[1], hash(k, 7) * 6.3])
  }
  const motesOn = (pen, t, caster) => {
    for (const [b, x0, y0, ph] of MOTE_BIRTHS) {
      const age = t - b
      if (age < 0 || age >= MOTE_MS) continue
      const a = Math.round(x0 + 1.2 * Math.sin(ph + age / 90))
      const y = Math.round(y0 - (14 * age) / 1000 - 3 * (age / MOTE_MS))
      if (a < 0 || y < 0 || a >= 160 || y >= 96 || (caster && caster[y * 160 + a])) continue
      pen.px(a, y, age < MOTE_MS / 2 ? "i" : "z", 1)
    }
  }

  // Under the swords, on a track of its own (in one with them the build is too long): their arcs as they go round, their afterimages, and the impacts
  const backOn = (pen, t) => {
    const caster = t < LAUNCH[BIG] + 120 ? casterWide(t) : null
    const him = t >= LAUNCH[0] ? himAt(t) : null
    for (const s of SWORDS) {
      const p = poseOf(s, t)
      if (!p || t < APPEAR[s.i] + DRAW || (p.stuck && paleOf(s.i, t) > 3)) continue
      arcOn(pen, s, t, caster)
      ghostsOn(pen, s, t, p, caster, him)
    }
    motesOn(pen, t, caster)
    impactOn(pen, t)
  }
  // The swords on a frame: laid with a bright brush tip, circling, turning, waiting, flying, standing in him and paling
  const bodyOn = (pen, t) => {
    const circling = t >= APPEAR[0] && t < AIM + TURN + 150
    const caster = circling ? casterMask(t) : null
    const him = t >= LAUNCH[0] ? himAt(t) : null
    gatherOn(pen, t)
    for (const s of SWORDS) {
      const i = s.i
      const p = poseOf(s, t)
      if (!p) continue
      const pale = p.stuck ? paleOf(i, t) : p.pale || 0
      if (pale > 3) continue
      const m1 = p.far ? caster : null
      const laid = (t - APPEAR[i]) / DRAW
      if (laid < 1) {
        const ang = snapped(p.ang)
        stampCells(pen, laidCells(s.size, ang, p.blade, laid), p.x, p.y, pale, m1, null, 14)
        const [ux, uy] = dirOf(ang)
        const along = laid < 0.6 ? p.blade * (laid / 0.6) : laid < 0.8 ? -1 : -1 - SIZES[s.size].grip * seg(laid, 0.8, 1)
        starOn(pen, Math.round(p.x + ux * along), Math.round(p.y + uy * along), 1, 19)
        continue
      }
      stamp(pen, s.size, p.x, p.y, p.ang, p.blade, pale, m1, p.flying || p.stuck ? him : null, 14, -99, glintOf(s, t, p))
    }
    partsOn(pen, t)
    closeOn(pen, t)
    pulseOn(pen, t)
    fingerOn(pen, t)
  }

  // Its light on the paper, a light veil the paper answers and the men a little, the gold not at all: round each sword as it
  // flashes and flies; at his fingertips and the pulses; a pop as each gathers; a flash at each blow, the last the biggest.
  const lightsAt = (t) => {
    const lights = []
    for (const s of SWORDS) {
      const i = s.i
      const big = i === BIG
      const age = t - (APPEAR[i] - GATHER)
      if (age >= 0 && age < GATHER + 240) {
        const p = orbitAt(s, APPEAR[i])
        lights.push([p.x, p.y, 0.55 * (age < GATHER ? age / GATHER : Math.exp(-(age - GATHER) / 90)), 14])
      }
      const pulse = pulseAt(s, t)
      if (pulse) lights.push([pulse[0], pulse[1], 0.4, 8])
      const p = poseOf(s, t)
      if (!p || t < APPEAR[i] + DRAW) continue
      const pale = p.stuck ? paleOf(i, t) : p.pale || 0
      if (pale > 3) continue
      const flash = t >= LAUNCH[i] - 90 && t < LAUNCH[i]
      if (!p.flying && !flash) continue
      const [mx, my] = tipOf({ ...p, blade: (p.blade || SIZES[s.size].blade) * 0.5 }, s)
      lights.push([Math.max(14, Math.min(146, mx)), Math.max(12, my), (flash ? 0.45 : 0.3) + (big ? 0.06 : 0), big ? 11 : 9])
    }
    if (t >= SEAL - 60 && t < HITS[BIG] + 300) {
      const [hx, hy] = fingerAt(t)
      lights.push([hx, hy, 0.26 + 0.08 * Math.sin(t / 90), 8])
    }
    for (let i = 0; i < SWORDS.length; i++) {
      const age = t - HITS[i]
      if (age < 0 || age > 600) continue
      const { x, y } = impactOf(i)
      if (i === BIG) lights.push([x, y, 1.5 * Math.exp(-age / 150), 34])
      else lights.push([x, y, (0.8 + 0.05 * i) * Math.exp(-age / 90), 21 + i])
    }
    return lights.filter((l) => l[2] > 0.02)
  }
  // and along the floor, flat: under the swords as they go round, and where each blow lands, the last the most
  const floorAt = (t) => {
    const lights = []
    const round = seg(t, APPEAR[0], APPEAR[5] + DRAW) * (1 - seg(t, AIM, AIM + TURN))
    if (round > 0) lights.push([C[0] + 2, 82, 0.24 * round, 30])
    for (let i = 0; i < SWORDS.length; i++) {
      const age = t - HITS[i]
      if (age < 0 || age > 800) continue
      lights.push([TARGET.x - 3, 82, i === BIG ? 0.8 * (1 - 0.5 * seg(age, 0, 300) - 0.5 * seg(age, 300, 780)) : 0.3 * Math.exp(-age / 90), i === BIG ? 36 : 22])
    }
    return lights.filter((l) => l[2] > 0.02)
  }
  // The last blow: he flares, his body filled with white-gold for its frame and a little the next, his outline and his head kept
  const flareOn = (c, t) => {
    const age = t - HITS[BIG]
    if (age < 0 || age >= 60) return
    const m = manMask(targetAt(t), offsetOf(TARGET), { head: false })
    const key = age < 30 ? 50 : 49
    const row = new Uint8Array(160)
    const rows = []
    let top = -1
    for (let b = 0; b < 96; b++) {
      let any = false
      for (let a = 0; a < 160; a++) {
        row[a] = m[b * 160 + a] ? key : 46
        if (row[a] !== 46) any = true
      }
      if (any && top < 0) top = b
      if (top >= 0) rows.push(String.fromCharCode.apply(null, row))
    }
    if (top >= 0) c.grid(0, top, rows.join("\n"))
  }

  const TOTAL = FROM + 30 * Math.ceil((Math.max(CASTER_DONE, TARGET_DONE, HITS[BIG] + 900) + 120 - FROM) / 30)
  const N = (TOTAL - FROM) / 30
  // Sparks off each blow: streaks of gold back toward him and down, white-gold going to dark gold; the last's many more, faster,
  // down to the floor where they bounce, and two-toned pieces of gold that bounce once and lie a moment
  const SPARKS = SWORDS.map((s, i) => {
    const { x, y, way } = impactOf(i)
    const big = i === BIG
    return burst({ seed: 80 + i, n: big ? 22 : 8 + i, at: HITS[i] - FROM, from: [x, y], spread: [0, 2], angle: big ? [way - 120, way + 120] : [way - 80, way + 80], speed: big ? [90, 230] : [80, 170], drag: 2.5, gravity: big ? 420 : 260, floor: [84, 88], bounce: 0.3, life: big ? [320, 640] : [160, 320], draw: "streak", keys: "zieca", fade: 0.5 })
  })
  const DROPPED = SWORDS.map((s, i) => {
    const mid = LAUNCH[i] + FLIGHT[i] * 0.45
    const p = poseOf(s, mid)
    return burst({ seed: 60 + i, n: 3, at: mid - FROM, from: tipOf({ ...p, blade: SIZES[s.size].blade * 0.5 }, s), spread: [0, 3], angle: [60, 120], speed: [10, 40], drag: 1, gravity: 220, life: [220, 380], draw: "dot", keys: "zie", fade: 0.5 })
  })
  const { x: bx, y: by, way: bway } = impactOf(BIG)
  const PIECES = burst({ seed: 70, n: 5, at: HITS[BIG] - FROM, from: [bx, by], spread: [0, 2], angle: [bway - 100, bway + 100], speed: [70, 160], gravity: 520, floor: [84, 88], bounce: 0.45, life: [400, 620], draw: "shard", corners: [3, 4], size: [1.7, 0.6], keys: "e", lit: "z", rim: "ic", fade: 0.6 })
  const SIFT = emit({ seed: 97, rate: 24, at: HITS[BIG] + 250 - FROM, until: HITS[BIG] + 520 - FROM, from: (ms, point, k) => [TARGET.x - 16 + 30 * hash(k, 5), 34 + 10 * hash(k, 6)], angle: [80, 100], speed: [4, 10], drag: 0.5, gravity: 18, life: [300, 420], draw: "dot", keys: "zie", fade: 0.5 })
  fx("swords_back", { ...BOX, ms: times(N, 30) }, (c) => {
    const pen = openRankedPen()
    backOn(pen, FROM + c.t)
    pen.done(c)
  })
  fx("swords_body", { ...BOX, ms: times(N, 30), hits: HITS.map((h, i) => ({ frame: (h - FROM) / 30, freeze: HOLDS[i], shake: i === BIG ? { amp: 3, ms: 150 } : { amp: 1, ms: 80 } })) }, (c) => {
    const pen = openRankedPen()
    bodyOn(pen, FROM + c.t)
    pen.done(c)
  })
  fx("swords_sparks", { ...BOX, ms: times(N, 30) }, ...DROPPED, ...SPARKS, PIECES, SIFT)
  fx("swords_light", { ...BOX, ms: times(N, 30) }, (c) => {
    const lights = lightsAt(FROM + c.t)
    if (lights.length) c.lights(lights, { ...FEW_STEPS, falloff: 1.3, squash: 1.3 })
  })
  fx("floor_light", { ...BOX, ms: times(N, 30) }, (c) => {
    const lights = floorAt(FROM + c.t)
    if (lights.length) c.lights(lights, { ...FEW_STEPS, falloff: 1.3, squash: 3.4 })
  })
  fx("swords_flare", { ...BOX, ms: times(N, 30) }, (c) => flareOn(c, FROM + c.t))
  // the light lights the paper yellow, the men a little and the gold not at all
  const GLOW = paperLightOf("#ffd860", GOLD)
  const FLARE = { mix: "#fff0b0", steps: { 1: 0.3, 2: 0.85 }, by: { S: { gain: 1 }, M: { gain: 1 }, k: { gain: 0 }, pon: { gain: 0 }, [GOLD]: { gain: 0 } } }

  anim("swords", { ...STAGE, tracks: ["paper",
    { asset: "floor_light", ...SPOT, at: FROM, veil: GLOW },
    { asset: "_struck", ...TARGET, until: TARGET_DONE }, { asset: "_idle_left", ...TARGET, at: TARGET_DONE, until: TOTAL },
    { asset: "swords_flare", ...SPOT, at: FROM, veil: FLARE },
    { asset: "_cast", ...CASTER, until: CASTER_DONE }, { asset: "_idle", ...CASTER, at: CASTER_DONE, until: TOTAL },
    { asset: "swords_back", ...SPOT, at: FROM }, { asset: "swords_body", ...SPOT, at: FROM }, { asset: "swords_sparks", ...SPOT, at: FROM },
    { asset: "swords_light", ...SPOT, at: FROM, veil: GLOW },
  ] })
}
