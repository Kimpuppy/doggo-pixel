// Sound blades from a gayageum: he kneels with a gayageum before him and plucks three times, sending violet crescents at the
// other man's chest, belt and shins, then drags across all strings for a big crescent that cuts through him. On the paper room:
// the sound is violet light on the paper.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
// the gayageum: dark edge, head block, the wood face, the nut and tail ridge, strings, the bridges
pal({ d: "#2a170c", c: "#553219", a: "#66401f", g: "#b07c48", t: "#dcc595", j: "#fff6e2" })
// the sound: white core, light violet, mid violet (main tone), deep violet, deep purple rim, and the violet a string hums in
pal({ w: "#fdf9ff", u: "#b88cff", v: "#8a42f0", x: "#5e22bc", R: "#35115a", e: "#c6a0f7" })

const STEP = 30
const CASTER = { x: 26, y: 84 }
const TARGET = { x: 118, y: 84 }

// The timing, in ms: pluck, ring and hum; crescent spring, flight and freeze; sweep; big crescent gather, launch, flight and
// freeze; landing; end.
const STIR = 30
const PLUCKS = [330, 990, 1650]
const STRUNG = [1, 2, 3]
const RING = 300
const HUM = 600
const SPRING_AT = 90
const FLY = 180
const LAUNCH = PLUCKS.map((p) => p + SPRING_AT)
const HITS = LAUNCH.map((l) => l + FLY)
const HIT_FREEZE = 120
const WIND = 2250
const SWEEP = 2430
const SWEEP_GAP = 100
const FORM = 2580
const GROWN = 2880
const BIG_LAUNCH = 3180
const BIG_FLY = 120
const HIT_BIG = BIG_LAUNCH + BIG_FLY
const BIG_FREEZE = 210
const LAND = HIT_BIG + 360
const TOTAL = LAND + 270

{
  const degOf = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI

  // The gayageum: a straight board from x B0 to B1 going down from his knees to the floor, 11 rows deep, with NS strings and
  // their bridges
  const B0 = 31
  const B1 = 81
  const RUN = 7.3
  const LAST = 10
  const NS = 4
  const rowY = (r, x) => Math.floor(66.6 + (x - B0 + 0.6 * r) / RUN) + r
  const rowOf = (i, x) => rowY(1 + 2 * i, x)
  const NUT = 34
  const TAIL = B1 - 1
  const keyOfRow = (r) => (r === 0 || r === LAST ? "d" : r % 2 && r < 2 * NS ? "t" : "a")
  const BRIDGE_X = [70, 62, 54, 46].map((want, i) => {
    for (let d = 0; d < 8; d++) for (const x of [Math.round(want) + d, Math.round(want) - d]) if (rowOf(i, x - 2) === rowOf(i, x + 2)) return x
    return Math.round(want)
  })
  const WOOD = new Array(160 * 96).fill(".")
  const put = (x, y, k) => (WOOD[y * 160 + x] = k)
  for (let x = B0; x <= B1; x++) {
    for (let r = 0; r <= LAST; r++) {
      let k = keyOfRow(r)
      if (x === B0 || x === B1) k = r === 0 || (r === LAST && x === B0) ? "." : "d"
      else if (x < NUT && r < LAST && r > 0) k = "c"
      else if ((x === NUT || x === TAIL) && r < LAST && r > 0) k = "g"
      const y = rowY(r, x)
      put(x, y, k)
      if (r < LAST && rowY(r + 1, x) > y + 1) {
        const below = x === B0 || x === B1 ? "d" : x < NUT ? "c" : (x === NUT || x === TAIL) && r < LAST - 1 ? "g" : r + 1 === LAST || keyOfRow(r) === "t" || keyOfRow(r + 1) === "t" ? "a" : keyOfRow(r + 1)
        put(x, y + 1, below)
      }
    }
  }
  // the tent: its apex on the string, three wide under it, two feet; dark round it, but not on the string's row
  const BRIDGE_PX = []
  BRIDGE_X.forEach((bx, i) => {
    const r = rowOf(i, bx)
    for (const [dx, dy, k] of [[0, -1, "d"], [-2, 1, "d"], [2, 1, "d"], [-2, 2, "d"], [0, 2, "d"], [2, 2, "d"], [-1, 3, "d"], [1, 3, "d"],
      [0, 0, "j"], [-1, 1, "j"], [0, 1, "j"], [1, 1, "j"], [-1, 2, "j"], [1, 2, "j"]]) {
      put(bx + dx, r + dy, k)
      BRIDGE_PX.push([bx + dx, r + dy, k])
    }
  })
  const WOOD_ROWS = [64, 85]
  sprite("gaya_body", BOX, (c) => c.grid(0, WOOD_ROWS[0], Array.from({ length: WOOD_ROWS[1] - WOOD_ROWS[0] }, (_, k) => WOOD.slice((WOOD_ROWS[0] + k) * 160, (WOOD_ROWS[0] + k + 1) * 160).join("")).join("\n")))

  // The strings as they sound
  const PLUCK_X = 39
  const sweepAt = (i) => SWEEP + SWEEP_GAP * i
  const litOf = (i, t) => {
    for (let k = 0; k < 3; k++) if (STRUNG[k] === i && t >= PLUCKS[k] - 90 && t < PLUCKS[k] + RING + HUM) return { at: PLUCKS[k], amp: 1.9, ring: RING, hold: 0, hum: HUM, pluck: true }
    const at = sweepAt(i)
    if (t >= at && t < HIT_BIG + 150) return { at, amp: 1.2, ring: 150, hold: HIT_BIG - at - 150, hum: 150, pluck: false }
    return null
  }
  const stringsOn = (pen, t) => {
    let any = false
    for (let i = 0; i < NS; i++) {
      const L = litOf(i, t)
      if (!L) continue
      any = true
      const tau = t - L.at
      const bx = BRIDGE_X[i]
      if (tau < 0) {
        if (tau >= -60) for (let x = PLUCK_X - 2; x <= PLUCK_X + 2; x++) {
          pen.px(x, rowOf(i, x), "a")
          pen.px(x, rowOf(i, x) + 1, "t")
        }
        continue
      }
      for (let x = NUT + 1; x < TAIL; x++) {
        const y0 = rowOf(i, x)
        if (x === bx) continue
        if (tau < L.ring) {
          const decay = 1 - (0.5 * tau) / L.ring
          const flip = Math.floor(tau / STEP) % 2 ? 1 : -1
          const d = x < bx ? Math.round(L.amp * decay * Math.sin((Math.PI * (x - NUT)) / (bx - NUT))) : 0
          for (let k = 0; k < d; k++) pen.px(x, y0 + flip * k, "x")
          const near = L.pluck ? Math.abs(x - PLUCK_X) <= 1 : Math.abs(x - (37 + (7 * i) / (NS - 1))) <= 1
          pen.px(x, y0 + flip * d, tau < 60 && near ? "w" : "v")
        } else if (tau < L.ring + L.hold) pen.px(x, y0, "v")
        else {
          const u = (tau - L.ring - L.hold) / L.hum
          const mid = (NUT + bx) / 2
          const off = Math.abs(x - mid) / (Math.max(mid - NUT, TAIL - mid) * (1 - u) + 1)
          if (off > 1 || (off > 0.6 && x % 2)) continue
          pen.px(x, y0, u < 0.3 || !L.pluck ? "v" : "e")
        }
      }
    }
    if (any) for (const [x, y, k] of BRIDGE_PX) pen.px(x, y, k)
  }

  // He kneels behind it, far hand on the strings; his near hand plucks, then sweeps across them and thrusts out.
  const shoulderOf = (how, near) => {
    const h = { ...STANDING, ...how }
    const hip = [12 + h.shift, 25 + h.down]
    const neck = [hip[0] + 1 + h.lean, hip[1] - Math.sqrt(Math.max(1, 169 - h.lean * h.lean)) + h.chest]
    return [CASTER.x - 12 + neck[0] + (near ? 1 : -1), CASTER.y - 40 + neck[1] + 2]
  }
  const reach = (how, near, far) => ({ ...how, nearHand: reachToward(shoulderOf(how, true), near, 11.8, true), farHand: reachToward(shoulderOf(how, false), far, 11.8, true) })
  const KNEEL = { down: 7, chest: 1, lean: 2.5, farFoot: 9, nearFoot: 11 }
  const FAR_REST = [36, rowOf(2, 36) + 0.5]
  const REST = [40, rowOf(3, 40) + 0.5]
  const breath = (d) => ({ ...KNEEL, down: 7 + d, chest: 1 - 0.6 * d })
  const plucking = PLUCKS.flatMap((p, k) => {
    const y = rowOf(STRUNG[k], PLUCK_X)
    return [[Math.max(90, p - 270 - LAG), reach(breath(0.2), [PLUCK_X, y - 3], FAR_REST)], [p - 150 - LAG, reach(breath(0.1), [PLUCK_X - 0.5, y - 5.5], FAR_REST)],
      [p - 60 - LAG, reach({ ...KNEEL, lean: 3 }, [PLUCK_X, y], FAR_REST)],
      [p - 30 - LAG, reach({ ...KNEEL, lean: 3.2, down: 7.3 }, [PLUCK_X, y + 0.8], FAR_REST)], [p - LAG, reach({ ...KNEEL, lean: 3, chest: 0.6 }, [PLUCK_X + 2.5, y - 5], FAR_REST)],
      [p + 90 - LAG, reach({ ...KNEEL, lean: 2.8, chest: 0.6 }, [PLUCK_X + 3, y - 7], FAR_REST)], [p + 360 - LAG, reach(breath(0.3), [PLUCK_X, y - 4], FAR_REST)]]
  })
  const CASTER_KEYS = [[0, reach(breath(0), REST, FAR_REST)], ...plucking,
    [WIND - LAG, reach({ ...KNEEL, lean: 3 }, [37.5, rowOf(0, 37) - 1], FAR_REST)], [SWEEP - LAG, reach({ ...KNEEL, lean: 3.5 }, [37, rowOf(0, 37)], FAR_REST)],
    [SWEEP + 300 - LAG, reach({ ...KNEEL, lean: 6.5, down: 7.5 }, [44, rowOf(NS - 1, 44)], FAR_REST)],
    [GROWN - 60 - LAG, reach({ ...KNEEL, lean: 3.5, shift: 1 }, [44, 66], FAR_REST)], [GROWN + 120 - LAG, reach({ ...KNEEL, lean: 3, shift: 1 }, [45, 63], FAR_REST)],
    [BIG_LAUNCH - 90 - LAG, reach({ ...KNEEL, lean: 1.2, chest: 0.4 }, [41, 63], FAR_REST)], [BIG_LAUNCH - LAG, reach({ ...KNEEL, lean: 4.5, shift: 1 }, [46, 62], FAR_REST)],
    [HIT_BIG + 240, reach({ ...KNEEL, lean: 4, shift: 0.8 }, [46, 62.5], FAR_REST)], [LAND + 120 - LAG, reach(breath(0.2), [41, rowOf(3, 41) - 2], FAR_REST)],
    [TOTAL + 60, reach(breath(0.3), REST, FAR_REST)]]
  moves("_player", CASTER_KEYS, { step: STEP })

  // The other man, facing him: knocked back at each hit (chest, waist, shin), thrown through the air onto his knees by the big
  // one
  const KNEES = { down: 5.5, chest: 3, lean: 1.5, nearHand: [3, 3], farHand: [1, 5] }
  const back = (how, s) => ({ ...how, shift: (how.shift || 0) - s, nearFoot: (how.nearFoot ?? 15) - s, farFoot: (how.farFoot ?? 8) - s })
  const TARGET_KEYS = [...[0, 240, 480].map((t) => [t, idleHow(t)]), [HITS[0] - 30, idleHow(HITS[0] - 30)],
    [HITS[0], { down: 1, chest: 0.8, lean: -6.5, shift: -2, nearHand: [6, -2], farHand: [4, 0] }],
    [HITS[0] + 150, { down: 1.2, chest: 0.6, lean: -4.5, shift: -1.8, nearHand: [5, 2], farHand: [3, 4] }],
    [HITS[1] - 30, { down: 1.1, chest: 0.5, lean: -2.4, shift: -1.2, nearHand: [5, 5], farHand: [3, 6] }],
    [HITS[1], { down: 2.4, chest: 1.8, lean: 4, shift: -4.6, nearHand: [4, 6], farHand: [2, 7] }],
    [HITS[1] + 150, { down: 2.1, chest: 1.5, lean: 2.8, shift: -3.9, nearHand: [4, 7], farHand: [2, 8] }],
    [HITS[2] - 30, { down: 1.8, chest: 1.2, lean: 1.4, shift: -3.2, nearHand: [4, 7], farHand: [2, 8] }],
    [HITS[2], { down: 3.6, chest: 1, lean: -2.5, shift: -3.8, nearFoot: 8, nearLift: 3, farFoot: 7, nearHand: [7, 0], farHand: [-1, 4] }],
    [HITS[2] + 180, { down: 3, chest: 1, lean: -0.8, shift: -3.3, nearFoot: 10, nearLift: 0.5, farFoot: 7, nearHand: [5, 5], farHand: [1, 6] }],
    [SWEEP, { down: 2.2, chest: 0.8, lean: -0.8, shift: -2.6, nearFoot: 12, farFoot: 7, nearHand: [5, 6], farHand: [1, 7] }],
    [HIT_BIG - 30, { down: 2, chest: 0.6, lean: -0.6, shift: -2.4, nearFoot: 12, farFoot: 7, nearHand: [6, 4], farHand: [2, 6] }],
    [HIT_BIG, back({ down: 1, chest: 0, lean: -7, nearHand: [7, -4], farHand: [5, -3], nearFoot: 13, farFoot: 7, air: 1, nearLift: 1 }, 4)],
    [HIT_BIG + 120, back({ down: 0, lean: -9, nearHand: [6, -6], farHand: [4, -5], nearFoot: 12, farFoot: 5, air: 7, nearLift: 4, farLift: 5 }, 10)],
    [HIT_BIG + 240, back({ down: 0.5, chest: 0.5, lean: -7, nearHand: [6, -5], farHand: [4, -4], nearFoot: 12, farFoot: 6, air: 6, nearLift: 3, farLift: 3 }, 15)],
    [LAND - 60, back({ down: 2, chest: 1, lean: -4, nearHand: [7, -2], farHand: [5, -1], air: 2, nearLift: 2, farLift: 1 }, 17)],
    [LAND, back(KNEES, 18)], [LAND + 90, back({ ...KNEES, down: 4.8 }, 18)], [LAND + 180, back({ ...KNEES, down: 5.4 }, 18)],
    [TOTAL + 60, back({ ...KNEES, down: 5.2, chest: 2.6 }, 18)]]
  const targetAt = motion(TARGET_KEYS, { face: -1, chestFirst: true })
  moves("_cut", TARGET_KEYS, { step: STEP, face: -1, chestFirst: true })
  const headAt = (t) => inRoomAt(TARGET, targetAt(t).head)
  // where each crescent strikes, in his figure: chest, belt, shin, and the big one his middle
  const MARKS = [(p) => mix(p.hip, p.neck, 0.45), (p) => mix(p.hip, p.waist, 0.1), (p) => mix(p.near.knee, p.near.ankle, 0.45), (p) => mix(p.hip, p.neck, 0.45)]
  const markOf = (k, t) => inRoomAt(TARGET, MARKS[k](targetAt(t)))
  // how far a line through (x, y) at ang runs on through his body each way from there, as drawn
  const spanOf = (t, x, y, ang, parts = [0, 1, 2, 3, 4]) => {
    const pose = targetAt(t)
    const body = new Set()
    for (const [cells] of linesOf(pose).filter((_, n) => parts.includes(n))) for (const [cx, cy] of cells) for (let a = -1; a <= 1; a++) for (let b = -2; b <= 2; b++) {
      for (const [dx, dy] of [[b, a], [a, b]]) {
        const [wx, wy] = inRoomAt(TARGET, [cx + dx, cy + dy])
        body.add(wx + 160 * wy)
      }
    }
    const [ux, uy] = dirOf(ang)
    const reach = (sign) => {
      let last = 0
      for (let s = 0; s <= 24; s += 0.5) {
        if (body.has(Math.round(x + ux * s * sign) + 160 * Math.round(y + uy * s * sign))) last = s
        else if (s - last > 2.5) break
      }
      return last
    }
    return [-reach(-1), reach(1)]
  }

  // A pen kept as char codes, the higher rank winning where two meet, with a deep purple rim laid last round what asks for one
  const KEY_RANK = new Uint8Array(128)
  "eRxvuw".split("").forEach((k, n) => (KEY_RANK[k.charCodeAt(0)] = n + 1))
  const rimmedPen = () => {
    const pen = rankedPen({ ranks: new Int16Array(160 * 96) })
    const { ranks } = pen
    const rims = new Uint8Array(160 * 96)
    const put = (i, rank, code, rim) => {
      if (pen.put(i, rank, code)) rims[i] = rim
    }
    return {
      px: (x, y, key, base = 0, rim = false) => {
        const a = Math.round(x)
        const b = Math.round(y)
        if (a < 0 || b < 0 || a >= 160 || b >= 96) return
        const code = key.charCodeAt(0)
        put(b * 160 + a, base * 10 + KEY_RANK[code], code, rim ? base + 1 : 0)
      },
      done: (c) => {
        const add = []
        const [lo, hi] = pen.bounds()
        for (let i = lo; i <= hi; i++) {
          if (!rims[i]) continue
          const base = rims[i] - 1
          const x = i % 160
          for (const n of [x > 0 ? i - 1 : -1, x < 159 ? i + 1 : -1, i - 160, i + 160]) if (n >= 0 && n < 160 * 96 && ranks[n] < base * 10) add.push(n, base)
        }
        for (let k = 0; k < add.length; k += 2) put(add[k], add[k + 1] * 10 + 2, 82, 0)
        pen.done(c)
      },
    }
  }

  // A crescent of sound: leading point (x, y), facing ang, radius R, thickness T, horn tips PHI degrees from its front
  const crescentOn = (pen, x, y, ang, R, T, PHI, base, { keys = "wuv", rim = true, checker = false } = {}) => {
    const [ux, uy] = dirOf(ang)
    const cx = x - ux * R
    const cy = y - uy * R
    const back = (T * (2 * R - T)) / (2 * Math.max(0.3, R * (1 - Math.cos((PHI * Math.PI) / 180)) - T))
    const Ri = R - T + back
    const [ix, iy] = [cx - ux * back, cy - uy * back]
    const far = Math.ceil(R + 1)
    for (let b = Math.floor(cy - far); b <= Math.ceil(cy + far); b++) {
      for (let a = Math.floor(cx - far); a <= Math.ceil(cx + far); a++) {
        const dx = a - cx
        const dy = b - cy
        const r = Math.hypot(dx, dy)
        const ri = Math.hypot(a - ix, b - iy)
        if (r > R + 0.5 || ri < Ri + 0.5 || (checker && (a + b) % 2)) continue
        const th = (Math.atan2(Math.abs(dx * uy - dy * ux), dx * ux + dy * uy) * 180) / Math.PI
        const s = Math.min(1, th / PHI)
        const depth = (R + 0.5 - r) / (R + 0.5 - r + ri - Ri - 0.5 + 1e-6)
        const key = depth > 0.15 && depth < 0.55 && s < 0.42 ? keys[0] : depth < 0.75 && s < 0.62 ? keys[1] : keys[2]
        pen.px(a, b, key, base, rim)
      }
    }
  }
  // part of a ring from a0 to a1 degrees, 1 px or `wide`, none within 9.5 px of his head
  const arcOn = (pen, x, y, r, a0, a1, key, base, head, wide = 1, checker = false) => {
    const steps = Math.max(4, Math.ceil(((a1 - a0) / 360) * 2 * Math.PI * r * 1.6))
    for (let k = 0; k <= steps; k++) {
      const [cx, cy] = dirOf(a0 + ((a1 - a0) * k) / steps)
      for (let w = 0; w < wide; w++) {
        const px = x + cx * (r - w)
        const py = y + cy * (r - w)
        if (head && Math.hypot(px - head[0], py - head[1]) < 9.5) continue
        if (checker && (Math.round(px) + Math.round(py)) % 2) continue
        pen.px(px, py, key, base)
      }
    }
  }
  // a thick wedge (the kit's wedgeOn) white to violet along it, rimmed; flying out, light violet to violet, unrimmed
  const WEDGE_KEYS = (u) => (u < 0.6 ? "w" : u < 0.85 ? "u" : "v")
  const FLYING_KEYS = (u) => (u < 0.7 ? "u" : "v")
  // a cut: a line through (x, y) at ang, white from lo to hi, rimmed dark, light violet then mid violet `tip` px beyond
  const slashOn = (pen, x, y, ang, [lo, hi], tip, wide, base, { keys = "wuv", rim = true, gap = 0, bend = 1, checker = false } = {}) => {
    const [ux, uy] = dirOf(ang)
    const [a0, a1] = [lo - tip, hi + tip]
    const [mid, half] = [(a0 + a1) / 2, (a1 - a0) / 2]
    for (let s = a0; s <= a1; s += 0.4) {
      if (Math.abs(s) < gap) continue
      const q = Math.abs(s - mid) / half
      const w = Math.max(0.3, wide * (1 - q ** 3))
      const sag = bend * (1 - q * q)
      const past = Math.max(lo - s, s - hi, 0)
      const key = past === 0 ? keys[0] : past <= 2 ? keys[1] : keys[2]
      for (let o = -w; o <= w; o += 0.4) {
        const [a, b] = [x + ux * s - uy * (o + sag), y + uy * s + ux * (o + sag)]
        if (checker && (Math.round(a) + Math.round(b)) % 2) continue
        pen.px(a, b, key, base, rim && key === "w")
      }
    }
  }

  // Each small crescent: from just past the tail, growing a little, flying evenly with a little arc to 2 px into him on its mark
  const SPRINGS = [0, 1, 2].map((k) => [90, markOf(k, HITS[k])[1]])
  const SMALL = { R: 6.5, T: 3, PHI: 105 }
  const BIG = { R: 20, T: 6, PHI: 100 }
  const BIG_AT = [99, 48]
  const BIG_LEVEL = 60
  const endOf = (k) => {
    const m = markOf(k, HITS[k])
    const [ux, uy] = dirOf(degOf(SPRINGS[k], m))
    return [m[0] + ux * 2, m[1] + uy * 2]
  }
  // the big one stays upright, coming down to BIG_LEVEL; it strikes there and stands BIG_PAST px past him on the struck frame
  const BIG_WAY = 0
  const BIG_MARK = markOf(3, HIT_BIG)
  const BIG_PAST = 34
  const ENDS = [0, 1, 2].map(endOf).concat([[BIG_MARK[0] - 2, BIG_LEVEL]])
  const PAST = [BIG_MARK[0] + BIG_PAST, BIG_LEVEL]
  const bladeAt = (k, t) => {
    if (k < 3) {
      const tau = t - LAUNCH[k]
      if (tau < 0 || tau > FLY) return null
      const u = (tau / FLY) ** 1.2
      const p = mix(SPRINGS[k], ENDS[k], u)
      return { x: p[0], y: p[1] - (k < 2 ? 2.5 : 1) * Math.sin(Math.PI * u), ang: degOf(SPRINGS[k], ENDS[k]), size: 0.85 + 0.15 * seg01(tau / 60), ...SMALL, flying: tau > 0 }
    }
    if (t < FORM || t > HIT_BIG) return null
    if (t < BIG_LAUNCH) {
      const grow = 0.35 + 0.65 * out(seg(t, FORM, GROWN))
      const breathe = t > GROWN ? 0.03 * Math.sin((t - GROWN) / 40) : 0
      const quiver = t > GROWN && Math.floor(t / 60) % 2 ? 1 : 0
      return { x: BIG_AT[0] + quiver, y: BIG_AT[1], ang: BIG_WAY, size: grow + breathe, ...BIG, flying: false }
    }
    const u = ((t - BIG_LAUNCH) / BIG_FLY) ** 1.4
    const p = mix(BIG_AT, ENDS[3], u)
    return { x: p[0], y: p[1], ang: BIG_WAY, size: 1, ...BIG, flying: true }
  }
  // behind it in flight: two thinner filled copies, the second in every other px, and a thin trailing arc from each horn tip
  const tipOf = (q, side) => {
    const [ux, uy] = dirOf(q.ang)
    const r = q.R * q.size
    const [cx, cy] = [q.x - ux * r, q.y - uy * r]
    const [dx, dy] = dirOf(q.ang + side * q.PHI)
    return [cx + dx * (r - 0.3), cy + dy * (r - 0.3)]
  }
  const bladeOn = (pen, k, t) => {
    const b = bladeAt(k, t)
    if (!b || (k < 3 && t >= HITS[k]) || (k === 3 && t >= HIT_BIG)) return
    const s = b.size
    if (b.flying) {
      ;[[10, 0.6, 0.72, false], [22, 0.5, 0.5, true]].forEach(([back, wide, horns, thin]) => {
        const q = bladeAt(k, t - back)
        if (!q || Math.hypot(q.x - b.x, q.y - b.y) < 1.5) return
        crescentOn(pen, q.x, q.y, q.ang, q.R * q.size, q.T * q.size * wide, q.PHI * horns, 1, { keys: "uuu", rim: false, checker: thin })
      })
      for (const side of [-1, 1]) {
        let last = tipOf(b, side)
        for (let j = 1; j <= (side < 0 ? 3 : 2); j++) {
          const q = bladeAt(k, t - 12 * j)
          if (!q || q.size < 0.95) break
          const p = tipOf(q, side)
          if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.8) break
          const n = Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) * 1.5)
          for (let m = 0; m <= n; m++) pen.px(last[0] + ((p[0] - last[0]) * m) / n, last[1] + ((p[1] - last[1]) * m) / n, j <= 1 ? "u" : "v", 1)
          last = p
        }
      }
    }
    crescentOn(pen, b.x, b.y, b.ang, b.R * s, b.T * s, b.PHI, 3)
  }
  // past him the big one flies on, thinning and going to every other px, gone in five frames
  const bigOnwardOn = (pen, t) => {
    const age = t - HIT_BIG
    if (age < 0 || age >= 150) return
    const step = Math.floor(age / 30)
    const [ux, uy] = dirOf(BIG_WAY)
    const go = BIG_PAST + 7 * step
    crescentOn(pen, PAST[0] - BIG_PAST + ux * go, PAST[1] + uy * go, BIG_WAY, BIG.R, BIG.T * [1, 0.8, 0.65, 0.5, 0.4][step], BIG.PHI * [1, 0.96, 0.9, 0.84, 0.78][step], 2,
      { keys: ["wuv", "uvv", "uvv", "vvv", "vvv"][step], rim: step < 2, checker: step >= 3 })
  }

  // Where it leaves the gayageum: a small open ring of two arcs at its tail
  const springOn = (pen, t) => {
    LAUNCH.forEach((l, k) => {
      const age = t - l
      if (age < 0 || age >= 90) return
      const r = 3 + 3 * (age / 60)
      arcOn(pen, SPRINGS[k][0] - 2, SPRINGS[k][1], r, -70, -10, age < 60 ? "u" : "v", 2, null, 1, age >= 60)
      arcOn(pen, SPRINGS[k][0] - 2, SPRINGS[k][1], r, 15, 60, age < 60 ? "u" : "v", 2, null, 1, age >= 60)
    })
  }
  // A few motes rising off a plucked string (the wave stays on the string)
  const LIFT_MOTES = PLUCKS.map((p, k) => burst({ seed: 80 + k, n: 4, at: p + 60, from: (t, point, i) => [44 + 7 * i + 3 * rand(i, 81 + k), rowOf(STRUNG[k], 44 + 7 * i) - 1], angle: [-105, -75], speed: [14, 26], drag: 0.8, life: [260, 400], draw: "dot", keys: "vu", fade: 0.5 }))

  // A small strike: a white slash rimmed dark through the struck point, uneven wedges and two open arcs, then it parts and fades
  // in four frames
  const CUTS = [
    { ang: -15, bend: 1.5, parts: [0, 2, 4], wedges: [[-6, 1, 5, 55], [5, -1, 6, 125], [9, 1, 4, 60]], arcs: [[68, 8, 24], [-118, 10, 18]] },
    { ang: -10, bend: -1.5, parts: [1, 2, 3], wedges: [[-8, -1, 5, 120], [5, 1, 6, 58], [10, -1, 4, 64]], arcs: [[112, 8, 22], [-60, 7, 26]] },
    { ang: 8, bend: 1, parts: [1, 3], cap: 8, tip: 3, wedges: [[-6, 1, 4, 60], [4, -1, 4, 140], [8, 1, 4, 50]], arcs: [[40, 8, 26], [-150, 9, 20]] },
  ]
  const CUT_PAST = 2.5
  const SPANS = CUTS.map((C, k) => spanOf(HITS[k], ...markOf(k, HITS[k]), C.ang, C.parts).map((s) => Math.sign(s || 1) * Math.min(C.cap || 99, Math.abs(s) + CUT_PAST)))
  const strikeOn = (pen, k, t) => {
    const age = t - HITS[k]
    if (age < 0 || age >= 120) return
    const step = Math.floor(age / 30)
    const [x, y] = markOf(k, HITS[k])
    const C = CUTS[k]
    const head = headAt(t)
    const [ux, uy] = dirOf(C.ang)
    slashOn(pen, x, y, C.ang, SPANS[k], C.tip || 4, [1.2, 0.9, 0.6, 0.45][step], step ? 4 : 5, { keys: ["wuv", "wuv", "uvv", "vvv"][step], rim: step < 2, gap: [0, 3, 7, 10][step], bend: C.bend, checker: step === 3 })
    if (step < 3) {
      for (const [s, side, long, off] of C.wedges) {
        const a = C.ang + side * off
        const [wx, wy] = [x + ux * s, y + uy * s]
        const [dx, dy] = dirOf(a)
        if (Math.hypot(wx + dx * long - head[0], wy + dy * long - head[1]) < 7) continue
        const from = [0, 0.4, 0.7][step]
        wedgeOn(pen, wx, wy, a, long * [1, 1.3, 1.55][step], [1.3, 0.9, 0.6][step], from, from > 0 ? FLYING_KEYS : WEDGE_KEYS, { extra: [5, from === 0] })
      }
    }
    for (const [mid, r0, span] of C.arcs) {
      const r = r0 + [0, 3, 6, 8][step]
      arcOn(pen, x, y, r, C.ang + mid - span / 2, C.ang + mid + span / 2, step < 2 ? "u" : "v", 4, head, step < 2 ? 2 : 1, step === 3)
    }
  }

  // The big strike: one long slash across him from in front of his chest to past his back, white rimmed dark, violet only at its
  // points; gone in five frames
  const BIG_CUT = { ang: 36, bend: 2.5 }
  const BIG_SPAN = spanOf(HIT_BIG, ...BIG_MARK, BIG_CUT.ang).map((s, n) => (n ? Math.max(12, s + CUT_PAST) : Math.min(-14, s - CUT_PAST)))
  const bigOn = (pen, t) => {
    const age = t - HIT_BIG
    if (age < 0 || age >= 150) return
    const step = Math.floor(age / 30)
    const keep = [1, 0.9, 0.75, 0.6, 0.45][step]
    slashOn(pen, ...markOf(3, t), BIG_CUT.ang, BIG_SPAN.map((s) => s * keep), 5 * keep, [1.7, 1.4, 1.1, 0.8, 0.5][step], 4,
      { keys: ["wuv", "wuv", "wuv", "uvv", "vvv"][step], rim: step < 3, bend: BIG_CUT.bend, checker: step === 4 })
  }

  // Light rising off the swept strings into the gathering crescent; motes off the strings before the first pluck
  const RISE = emit({ seed: 31, rate: 50, at: SWEEP + 30, until: BIG_LAUNCH - 300, from: (t, point, i) => {
    const n = Math.max(1, Math.min(NS, 1 + Math.floor((t - SWEEP) / SWEEP_GAP)))
    const s = Math.floor(n * rand(i, 32))
    const x = 40 + 32 * rand(i, 33)
    return [x, rowOf(s, Math.round(x)) - 1]
  }, angle: [-105, -75], speed: [30, 50], to: [BIG_AT[0] - BIG.T - 1, BIG_AT[1] + 2], life: [260, 380], draw: "streak", long: 2, keys: "vvu", fade: 0.85 })
  const MOTES = emit({ seed: 63, rate: 14, at: STIR, until: PLUCKS[0] - 150, from: (t, point, i) => {
    const x = 40 + 28 * rand(i, 64)
    return [x, rowOf(Math.floor(NS * rand(i, 65)), Math.round(x)) - 1]
  }, angle: [-100, -80], speed: [6, 12], drag: 0.5, life: [260, 380], draw: "dot", keys: "vu", fade: 0.5 })
  // Sparks off each strike, back toward him and along the cut; the big one's many more, with the crescent
  const SPARKS = HITS.map((h, k) => burst({ seed: 40 + k, n: 7, at: h, from: markOf(k, h), spread: [1, 3], angle: [135, 245], speed: [70, 190], drag: 3, gravity: 80, life: [140, 280], draw: "streak", keys: "wuv", fade: 0.6 }))
  const ALONG = HITS.flatMap((h, k) => [0, 180].map((o, j) => burst({ seed: 70 + 2 * k + j, n: 3, at: h + 30, from: markOf(k, h), spread: [3, 6], angle: [CUTS[k].ang + o - 10, CUTS[k].ang + o + 10], speed: [120, 200], drag: 3, gravity: 40, life: [120, 200], draw: "streak", keys: "wuv", fade: 0.6 })))
  const THROUGH = HITS.map((h, k) => burst({ seed: 50 + k, n: 4, at: h + 30, from: markOf(k, h), spread: [2, 4], angle: [-35, 35], speed: [90, 170], drag: 3, gravity: 60, life: [120, 220], draw: "streak", keys: "uv", fade: 0.6 }))
  const BIG_SPARKS = burst({ seed: 60, n: 14, at: HIT_BIG, from: BIG_MARK, spread: [2, 5], angle: [105, 255], speed: [130, 250], drag: 2, gravity: 90, life: [150, 240], draw: "streak", keys: "wwuv", fade: 0.4 })
  const BIG_ON = burst({ seed: 61, n: 9, at: HIT_BIG + 30, from: BIG_MARK, spread: [3, 8], angle: [-55, 55], speed: [150, 250], drag: 2, gravity: 60, life: [130, 220], draw: "streak", keys: "wuv", fade: 0.4 })

  const N = TOTAL / STEP
  fx("gaya_board", { ...BOX, ms: times(N, STEP) }, (c) => {
    const pen = canvas()
    stringsOn(pen, c.t)
    pen.done(c)
  })
  fx("gaya_fx", { ...BOX, ms: times(N, STEP), hits: [...HITS.map((h) => ({ frame: h / STEP, freeze: HIT_FREEZE })), { frame: HIT_BIG / STEP, freeze: BIG_FREEZE }] },
    MOTES, ...LIFT_MOTES, RISE, ...SPARKS, ...ALONG, ...THROUGH, BIG_SPARKS, BIG_ON, (c) => {
      const t = c.t
      const pen = rimmedPen()
      springOn(pen, t)
      for (let k = 0; k < 4; k++) bladeOn(pen, k, t)
      bigOnwardOn(pen, t)
      for (let k = 0; k < 3; k++) strikeOn(pen, k, t)
      bigOn(pen, t)
      pen.done(c)
    })

  // The light on the paper: round each string, at the tail, with each crescent, at each strike, over the swept board, and a big
  // flash and glow at the big strike
  const lightsAt = (t) => {
    const lights = []
    for (let i = 0; i < NS; i++) {
      const L = litOf(i, t)
      if (!L || t < L.at) continue
      const tau = t - L.at
      const mid = (NUT + BRIDGE_X[i]) / 2
      const p = tau < L.ring + L.hold ? 0.45 + (tau < 60 ? 0.25 : 0) : 0.22 * (1 - (tau - L.ring - L.hold) / L.hum)
      lights.push([mid, rowOf(i, Math.round(mid)), p, 12])
    }
    LAUNCH.forEach((l, k) => {
      if (t >= l && t < l + 90) lights.push([...SPRINGS[k], 0.6 * Math.exp(-(t - l) / 40), 12])
    })
    for (let k = 0; k < 4; k++) {
      const b = bladeAt(k, t)
      if (b && (k < 3 || !b.flying)) lights.push([b.x - 2, b.y, k < 3 ? 0.55 : 0.4 + 0.45 * b.size, k < 3 ? 12 : 24])
    }
    for (let k = 0; k < 3; k++) {
      const age = t - HITS[k]
      if (age >= 0 && age < 210) lights.push([...markOf(k, HITS[k]), 1.0 * Math.exp(-age / 70), 18])
    }
    if (t >= SWEEP && t < BIG_LAUNCH + 120) lights.push([B0 + 22, 64, 0.35 * seg01((t - SWEEP) / 150) * (1 - seg01((t - BIG_LAUNCH) / 120)), 18])
    return lights.filter((l) => l[2] > 0.03)
  }
  const bigLightsAt = (t) => {
    const lights = []
    const b = bladeAt(3, t)
    if (b && b.flying) lights.push([b.x - 2, b.y, 0.85, 24])
    if (t >= HIT_BIG && t < HIT_BIG + 120) lights.push([BIG_MARK[0] + BIG_PAST - 6 + 7 * ((t - HIT_BIG) / 30), BIG_MARK[1], 0.7 * (1 - (t - HIT_BIG) / 120), 22])
    const age = t - HIT_BIG
    if (age >= 0 && age < 330) lights.push([...BIG_MARK, 1.6 * Math.exp(-age / 110), 32])
    if (t >= LAND - 60 && t < LAND + 240) lights.push([TARGET.x + 16, 72, 0.4 * (1 - seg01((t - LAND) / 240)), 20])
    return lights.filter((l) => l[2] > 0.03)
  }
  const STEPS5 = { keys: "12345", marks: [0.08, 0.2, 0.4, 0.66, 0.9], band: 0.14 }
  fx("gaya_light", { ...BOX, ms: times(N, STEP) }, (c) => {
    const lit = lightsAt(c.t)
    if (lit.length) c.lights(lit, { ...STEPS5, falloff: 1.3, squash: 1.3 })
  })
  fx("gaya_light_big", { ...BOX, ms: times(N, STEP) }, (c) => {
    const lit = bigLightsAt(c.t)
    if (lit.length) c.lights(lit, { ...STEPS5, falloff: 1.3, squash: 1.3 })
  })
  // the light lights the paper violet, the men and the wood a little, the sound's own keys not at all
  const GLOW = { light: "#a066ff", steps: { 1: 0.08, 2: 0.2, 3: 0.4, 4: 0.66, 5: 0.9 }, by: { pon: { gain: 1.3, add: 0.25, from: 0.2 }, S: { gain: 0.35 }, M: { gain: 0.8 }, k: { gain: 0.2 }, dcag: { gain: 0.25 }, tj: { gain: 0.15 }, wuvxRe: { gain: 0 } } }
  const GLOW_OFF_MEN = { ...GLOW, by: { ...GLOW.by, S: { gain: 0 }, M: { gain: 0 }, k: { gain: 0 } } }

  // its GIF holds the end 200 ms, not 500
  anim("gayageum", { ...STAGE, rest: 200, tracks: ["paper",
    { asset: "gaya_light", ...SPOT, veil: GLOW }, { asset: "gaya_light_big", ...SPOT, veil: GLOW_OFF_MEN },
    { asset: "gaya_body", ...SPOT, until: TOTAL }, { asset: "gaya_board", ...SPOT },
    { asset: "_cut", ...TARGET, until: TOTAL },
    { asset: "_player", ...CASTER, until: TOTAL },
    { asset: "gaya_fx", ...SPOT },
  ] })
}
