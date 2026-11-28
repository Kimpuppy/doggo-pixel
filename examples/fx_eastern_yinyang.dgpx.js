// A yin-yang vortex: a black-and-white ball between his hands unwinds into an ink stream and a white one that circle the other man,
// close into a ring and burst, throwing him back. On the paper room; the white shows only while the room is held grey.
format(1)
include("eastern_kit.dgpx.js")
pal({ X: "#000000" }) // the grey room (a veil step)
pal({ c: "#fbf7ec", a: "#d6cebe" }) // the white stream and its edge

const CASTER = { x: 50, y: 84 }
const TARGET = { x: 110, y: 84 }

// Timing (ms): hands turn at GATHER, streams leave at THRUST (white HALF later), ring at MEET, burst at BURST, grey off at CLEAR
const LEAD = 240
const GATHER = 420
const THRUST = 960
const HALF = 200
const MEET = THRUST + 900
const BURST = MEET + 270
const CLEAR = BURST + 300
// the held hit frame shows the ring shut; it flies apart from the next
const BLOW = BURST + 30
const INK_END = BURST + 720

{
  // The caster: hands circle each other before his chest, faster and faster, then both palms drive out with a step and hold
  const TURN = Array.from({ length: 9 }, (_, k) => {
    const t = GATHER + 60 + k * 60
    const phi = Math.PI * (0.5 + 2.6 * (k / 8) ** 1.3)
    const [cx, cy, r] = [7, 3, 3]
    return [t, { down: 1, lean: 0.5, nearHand: [cx + r * Math.cos(phi), cy + r * Math.sin(phi)], farHand: [cx + 2 - r * Math.cos(phi), cy - r * Math.sin(phi)] }]
  })
  const PUSH = { shift: 3, lean: 3, down: 1.5, nearHand: [11.5, -0.5], farHand: [12.5, 0.5], nearFoot: 21 }
  const CAST_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [GATHER, { down: 0.6, nearHand: [6, 6], farHand: [-2, 9] }], ...TURN,
    [THRUST - 130, { shift: -1, lean: -1.5, down: 1.5, nearHand: [4, 1], farHand: [6, 2] }], [THRUST - 40, { ...PUSH, shift: 1.5, lean: 1.5, nearHand: [10, 0], farHand: [11, 1] }],
    [THRUST, PUSH], [THRUST + 120, { ...PUSH, shift: 3.5 }], [BURST, { ...PUSH, shift: 3 }],
    [BURST + 70, { ...PUSH, shift: 1.5, lean: 1, nearHand: [10, -2], farHand: [11, -1] }],
    [BURST + 280, { shift: 1, lean: 0.6, down: 0.8, nearHand: [7, 7], farHand: [3, 8], nearFoot: 19 }], [BURST + 520, { nearFoot: 16, down: 0.3 }], [BURST + 680, {}]]
  const CAST_DONE = moves("_cast", CAST_KEYS, { step: 30 })
  const castAt = motion(CAST_KEYS)
  const handsAt = (t) => {
    const p = castAt(t)
    const [n, f] = [inRoomAt(CASTER, p.near.hand), inRoomAt(CASTER, p.far.hand)]
    return [(n[0] + f[0]) / 2, (n[1] + f[1]) / 2]
  }
  // the streams leave once his palms are out
  const LAUNCH = THRUST + 30
  // the ball stays at his palms until both streams have left
  const BALL_END = LAUNCH + HALF + 10
  const ORIGIN = ((p) => [p[0] + 1, p[1]])(handsAt(LAUNCH))

  // The other man braces as the streams circle him; the burst throws him back a step, chest first
  const BRACE = { down: 1.5, lean: -1, nearHand: [5, 2], farHand: [4, 4], farFoot: 6, nearFoot: 15 }
  const TARGET_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [THRUST + 100, idleHow(THRUST + 100)], [THRUST + 220, BRACE],
    [THRUST + 420, { ...BRACE, lean: -2, shift: -0.5 }], [THRUST + 620, { ...BRACE, lean: -0.5, down: 2 }], [MEET - 60, { ...BRACE, lean: -1.5, down: 2.2 }],
    [MEET + 60, { ...BRACE, down: 2.6, lean: -0.5, nearHand: [3, 8], farHand: [2, 9] }], [BURST, { ...BRACE, down: 2.8, lean: -0.5, nearHand: [3, 8], farHand: [2, 9] }],
    [BURST + 40, { lean: -6, shift: -2, down: 1, nearHand: [8, -2], farHand: [6, -1], farFoot: 6 }],
    [BURST + 170, { lean: -5, shift: -6, down: 3, nearHand: [7, 1], farHand: [5, 2], nearFoot: 11, farFoot: 2, farLift: 2 }],
    [BURST + 340, { lean: -2, shift: -6.5, down: 3, nearHand: [6, 6], farHand: [4, 7], nearFoot: 10, farFoot: 1 }],
    [BURST + 560, { shift: -4, down: 1.5, nearFoot: 12, farFoot: 4, nearLift: 2 }], [BURST + 760, { shift: -1.5, down: 0.5, nearFoot: 14, farFoot: 7, farLift: 1.5 }], [BURST + 920, {}]]
  const TARGET_DONE = moves("_caught", TARGET_KEYS, { step: 30, chestFirst: true, face: -1 })

  // The vortex: a circle centred at his neck (C0) moving down to his chest (C), radius R0 to R1 by MEET and R2 by BURST.
  // Each stream enters at its upper left in ENTRY ms; the white runs half a turn behind the ink.
  const C0 = [TARGET.x - 1, 54]
  const C = [TARGET.x - 1, 58]
  const SQ = 1
  const [R0, R1, R2] = [27, 21, 15.5]
  const ENTRY = 120
  const JOIN = LAUNCH + ENTRY
  const SPIN = Math.PI / HALF
  // After the yin-yang, it winds up: tightens to R2 and spins faster, so its strokes sit either side of him on the hit frame
  const WINDUP = MEET + 180
  const windAt = (t) => seg(t, WINDUP, BURST)
  const radiusAt = (t) => (t < MEET ? R0 - (R0 - R1) * seg(t, JOIN, MEET) ** 2 : R1 - (R1 - R2) * windAt(t) ** 1.5)
  const ENTER = 1.25 * Math.PI
  const spinAt = (t) => ENTER + SPIN * (t - JOIN) + 0.5 * 0.00004 * Math.max(0, t - MEET) ** 2 + 0.5 * 0.0002338 * Math.max(0, t - MEET - 150) ** 2
  const centreAt = (t) => [C[0], C0[1] + (C[1] - C0[1]) * seg(t, JOIN, MEET) ** 2]
  const onCircle = (angle, r, at = C) => [at[0] + r * Math.cos(angle), at[1] + r * SQ * Math.sin(angle)]
  // a stream's head at t: [x, y, angle round the circle]
  const headAt = (white, t) => {
    const from = LAUNCH + (white ? HALF : 0)
    if (t < from + ENTRY) {
      // shooting out of the ball and easing into the circle
      const u = 1 - (1 - seg(t, from, from + ENTRY)) ** 1.6
      const end = onCircle(ENTER, radiusAt(from + ENTRY), centreAt(from + ENTRY))
      const far = Math.hypot(end[0] - ORIGIN[0], end[1] - ORIGIN[1])
      const angle = Math.atan2(end[1] - ORIGIN[1], end[0] - ORIGIN[0]) + 0.7 * Math.PI * (1 - u) ** 1.5
      const r = 3 + (far - 3) * u ** 1.4
      return [ORIGIN[0] + r * Math.cos(angle), ORIGIN[1] + r * Math.sin(angle), ENTER - 0.6 * (1 - u)]
    }
    const angle = spinAt(t) - (white ? Math.PI : 0)
    return [...onCircle(angle, radiusAt(t), centreAt(t)), angle]
  }
  // A stream: a brush stroke along its head's trail, `span` radians long, pointed head and dry tail
  const streamPath = (white, t, span, most) => {
    const from = LAUNCH + (white ? HALF : 0)
    if (t <= from) return null
    const pts = []
    const head = headAt(white, t)
    for (let tt = t; tt >= from && t - tt <= most; tt -= 8) {
      const p = headAt(white, tt)
      if (head[2] - p[2] > span) break
      pts.push(p)
    }
    return pts.length > 2 ? pathOf(pts) : null
  }
  const streamWide = (body, path) => {
    const long = path[0].long
    const tip = Math.min(0.35, 8 / long)
    const most = body * Math.min(1, Math.max(0.45, long / 45))
    return (s) => most * Math.min(1, s / tip) ** 0.7 * Math.min(1, (1 - s) / 0.55) ** 0.9
  }
  // each stream's length: half a turn at MEET so they close into a ring, shorter again after the yin-yang
  const spanAt = (t) => (t >= MEET + 180 ? 0.7 * Math.PI : Math.PI * (0.55 + 0.45 * seg(t, JOIN, MEET)))

  // The yin-yang: soaks in from the ring inward until LAID (each px pale, then dark STEP ms later), stands inside the ring, then goes
  const SYMBOL = [MEET - 330, MEET + 180]
  const STEP = 60
  const LAID = MEET - 2 * STEP - 30
  // steps paler the ring is at t: it pales just before the yin-yang stands whole
  const STANDS = MEET - 30
  const ringPaler = (t, most) => (t >= SYMBOL[1] ? 0 : t >= STANDS ? most : t >= STANDS - 30 ? most - 1 : 0)
  const SYMBOL_EDGE = edgeOf(51, 0.1)
  // worked out once: it doesn't move
  const SYMBOL_LOOKS = new Map()
  // its turn while soaking in, slowing to a stop at MEET
  const TURN_IN = 0.9 * Math.PI
  const symbolOn = (pen, t, white) => {
    if (t < SYMBOL[0] || t >= SYMBOL[1]) return
    if (!SYMBOL_LOOKS.has(white)) SYMBOL_LOOKS.set(white, symbolLook(white))
    const { pxs, grid } = SYMBOL_LOOKS.get(white)
    const going = t >= SYMBOL[1] - 30
    const keyOf = ([, , keys, at]) => {
      if (t < at) return ""
      // two steps from palest to full
      const steps = Math.max(0, 2 - Math.floor((t - at) / STEP))
      if (going) return keys[1]
      if (!keys[0]) return ""
      return white ? (steps === 2 ? "" : steps ? "H" : keys[0]) : INK[Math.max(INK.indexOf(keys[0]), [0, 1, 3][steps])]
    }
    const turn = TURN_IN * (1 - seg(t, SYMBOL[0], MEET)) ** 2
    if (!turn) {
      for (const p of pxs) {
        const key = keyOf(p)
        if (key) pen.px(p[0], p[1], key)
      }
      return
    }
    // each px samples the standing yin-yang turned back
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    for (let y = C[1] - R1; y <= C[1] + R1; y++) for (let x = C[0] - R1; x <= C[0] + R1; x++) {
      const [dx, dy] = [x - C[0], y - C[1]]
      const i = grid[Math.round(C[1] + dx * sin + dy * cos) * 160 + Math.round(C[0] + dx * cos - dy * sin)]
      const key = i < 0 ? "" : keyOf(pxs[i])
      if (key) pen.px(x, y, key)
    }
  }
  const symbolLook = (white) => {
    const pxs = []
    const R = R1 - 2
    const mid = Math.PI / 2 - 0.44
    const [ex, ey] = [Math.cos(mid), Math.sin(mid)]
    for (let y = Math.floor(C[1] - R * SQ - 2); y <= C[1] + R * SQ + 2; y++) for (let x = Math.floor(C[0] - R - 2); x <= C[0] + R + 2; x++) {
      const [dx, dy] = [x - C[0], (y - C[1]) / SQ]
      const d = Math.hypot(dx, dy)
      const rim = R * SYMBOL_EDGE[Math.floor(((Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1) * 64) % 64]
      if (d > rim) continue
      const u = dx * ex + dy * ey
      const v = -dx * ey + dy * ex
      const wob = (R / 2) * (1 + 0.12 * (smooth(x * 0.4, y * 0.4, 52) - 0.5))
      const [a, b] = [u * u + (v + R / 2) ** 2, u * u + (v - R / 2) ** 2]
      const dot = (R / 4.5) ** 2
      const black = a < dot ? false : b < dot ? true : a < wob * wob ? true : b < wob * wob ? false : u > 0
      if (black === white) continue
      // dry bristle streaks at its rim; two looks: standing and going
      const edge = d > rim - 2.2
      const keys = [1, 2].map((step) => {
        const bristle = smooth(Math.atan2(dy, dx) * R * 0.3, d * 0.9, 53 + step)
        if ((edge && bristle < (step === 1 ? 0.3 : 0.45)) || (step === 2 && bristle < 0.35)) return null
        return white ? (edge || step !== 1 ? "H" : "K") : step === 1 ? (edge ? "D" : "K") : edge ? "H" : "G"
      })
      pxs.push([x, y, keys, SYMBOL[0] + (LAID - SYMBOL[0]) * (0.85 * (1 - Math.min(1, d / R) ** 2) + 0.15 * smooth(x * 0.3, y * 0.3, 57))])
    }
    const grid = new Int16Array(160 * 96).fill(-1)
    pxs.forEach(([x, y], i) => (grid[y * 160 + x] = i))
    return { pxs, grid }
  }

  // A pen that draws ink keys as white: dark keys as white, pale ones as its edge, the palest not at all
  const WHITE_OF = { K: "c", D: "c", G: "c", H: "a", J: "a" }
  function whitePen() {
    const pen = rankedPen()
    return {
      px: (x, y, key) => {
        const k = WHITE_OF[key]
        const [a, b] = [Math.round(x), Math.round(y)]
        if (!k || a < 0 || b < 0 || a >= 160 || b >= 96) return
        pen.put(b * 160 + a, k === "c" ? 2 : 1, k.charCodeAt(0))
      },
      onFloor: pen.onFloor,
      done: pen.done,
    }
  }

  // The ball between his hands: half ink, half white, turning and growing; in plain keys, over him
  const ballOn = (pen, t, white) => {
    if (t < GATHER + 60 || t >= BALL_END || (!white && t >= LAUNCH + 90)) return
    const [cx, cy] = t < LAUNCH ? handsAt(t) : ORIGIN
    // unwinding: the black half shrinks first
    const grown = 2 + 2.6 * seg(t, GATHER + 60, THRUST - 140)
    const r = grown * (1 - 0.5 * seg(t, LAUNCH, BALL_END)) * (white ? 1 : 1 - seg(t, LAUNCH, LAUNCH + 90)) * (t >= BALL_END - 30 ? 0.5 : 1)
    const turn = (t - GATHER) / 45
    for (let b = Math.floor(cy - r - 1); b <= cy + r + 1; b++) for (let a = Math.floor(cx - r - 1); a <= cx + r + 1; a++) {
      const d = Math.hypot(a - cx, b - cy)
      if (d > r * (0.8 + 0.35 * hash(a + 40, b + Math.floor(t / 60)))) continue
      const half = (((Math.atan2(b - cy, a - cx) - turn) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) < Math.PI
      if (half !== white) pen.px(a, b, d > r - 0.8 ? (white ? "a" : "D") : white ? "c" : "K")
    }
  }
  // two small streams circling the ball, closing in
  const orbitOn = (pen, t, white) => {
    if (t < GATHER + 80 || t >= (white ? BALL_END - 30 : LAUNCH)) return
    const [cx, cy] = t < LAUNCH ? handsAt(t) : ORIGIN
    const r = 7 - 3 * seg(t, GATHER + 80, THRUST - 120)
    const head = (t - GATHER) / 55 + (white ? Math.PI : 0)
    const pts = Array.from({ length: 10 }, (_, i) => {
      const a = head - 1.7 * (i / 9)
      return [cx + r * Math.cos(a), cy + r * 0.85 * Math.sin(a)]
    })
    brushOn(pen, pathOf(pts), { wide: (s) => 1.9 * Math.min(1, s / 0.25) * Math.min(1, (1 - s) / 0.5), dry: 0.3, seed: white ? 41 : 42 })
  }
  fx("yy_ball", { ...BOX, ms: times((BALL_END - GATHER) / 30, 30) }, (c) => {
    const t = GATHER + c.t
    const pen = canvas()
    // plain ink keys, the palest left out
    orbitOn({ px: (x, y, k) => "KDGHJ".includes(k) && pen.px(Math.round(x), Math.round(y), k) }, t, false)
    orbitOn({ px: (x, y, k) => WHITE_OF[k] && pen.px(Math.round(x), Math.round(y), WHITE_OF[k]) }, t, true)
    ballOn(pen, t, false)
    ballOn(pen, t, true)
    pen.done(c)
  })

  // The burst: the ring breaks into pieces that fly out and dry; ink pieces land as blots, plus white streaks
  const BURST_AT = spinAt(BURST)
  // [from, to] along a stroke from its head (half turns), fly distance, width, blot size (ink only), turn while flying
  const INK_CUTS = [[0, 0.22, 22, 5, 6.5, 0.28], [0.27, 0.41, 29, 3.8, 3.6, -0.8], [0.46, 0.59, 14, 3.2, 0, 0.2], [0.64, 0.7, 11, 2.2, 0, 0.2]]
  const WHITE_CUTS = [[0, 0.2, 16, 2.8, 0, -0.2], [0.25, 0.38, 19, 2.4, 0, 0.3], [0.44, 0.6, 30, 3, 0, 0.3], [0.65, 0.7, 15, 2, 0, 0.3]]
  const LAND = 170
  // a piece at `age`: middle angle, distance, and end (short of the caster, the top and the floor)
  const pieceAt = (white, [from, to, far, , , turn], age) => {
    const base = BURST_AT - (white ? Math.PI : 0) - (Math.PI * (from + to)) / 2
    const [ux, uy] = [Math.cos(base + turn), Math.sin(base + turn)]
    const cap = Math.min(ux < 0 ? (C[0] - 80) / -ux : 99, ux > 0 ? (150 - C[0]) / ux : 99, uy > 0 ? (84 - C[1]) / uy : 99, uy < 0 ? (C[1] - 10) / -uy : 99)
    const end = Math.min(R2 + far, Math.max(R2 + 3, cap))
    return { mid: base + turn * out(age / 240), r: R2 + (end - R2) * out(age / 240), end, ux, uy }
  }
  const piecesOn = (pen, age, white) => {
    ;(white ? WHITE_CUTS : INK_CUTS).forEach((cut, k) => {
      const [from, to, , wide] = cut
      const { mid, r } = pieceAt(white, cut, age)
      // its arc length on the ring, shortening as it dries
      const half = ((Math.PI * (to - from)) / 2) * (R2 / r) * (1 - 0.35 * seg(age, 60, 300))
      const path = arcPath(mid, half, r)
      // a landed ink piece is replaced by its blot
      if (!white && cut[4] && age >= LAND + 30) return
      const dry = white ? seg(age, -30, 140) : seg(age, LAND - 70, LAND + 110)
      const shape = white ? brushWidth(wide * 0.85, wide, 0.35) : (s) => wide * Math.min(1, s / 0.3, (1 - s) / 0.3) ** 0.6
      brushOn(pen, path, { wide: shape, dry: 0.85, age: dry, seed: (white ? 70 : 60) + k })
    })
  }
  // Ink blots on the wall or floor: spread, bleed into the paper, and dry a step paler at a time
  const BLOT_EDGES = INK_CUTS.map((_, k) => edgeOf(33 + k, 0.28))
  // The wall splash: three lobes, a tail that runs down, two drops, a pale bleed wider below.
  // Worked out once, each px with the age the spreading ink reaches it.
  let wallKept = null
  const wallShape = (x, y, r, ux, uy) => {
    const tail = 0.78 * r
    // lobes as [u, v, radius], flattened
    const LOBES = [0.35, 0, 0.62, -0.25, 0.42, 0.46, 0.1, -0.5, 0.38].map((n) => n * r)
    const [u0, v0, du, dv] = [-0.15 * r, 0.1 * r, 0.15 * r - tail, 0.15 * r]
    const tailLong = du * du + dv * dv
    // depth of (u along its flight, v across): 0 at the edge, edge pushed out `grow` px
    const inside = (u, v, grow) => {
      let f = -1
      for (let i = 0; i < 9; i += 3) {
        const du0 = u - LOBES[i]
        const dv0 = v - LOBES[i + 1]
        f = Math.max(f, 1 - Math.sqrt(du0 * du0 + dv0 * dv0) / (LOBES[i + 2] + grow))
      }
      const s = Math.min(1, Math.max(0, ((u - u0) * du + (v - v0) * dv) / tailLong))
      const du1 = u - u0 - du * s
      const dv1 = v - v0 - dv * s
      const d = Math.sqrt(du1 * du1 + dv1 * dv1)
      return Math.max(f, 1 - d / (0.42 * r * (1 - s) ** 0.9 + 0.35 + grow))
    }
    // the run: 3 px down from the tail's end, thinning (c, b: px right of and below the middle)
    const [ec, eb] = [-tail * ux - 0.25 * r * uy, -tail * uy + 0.25 * r * ux]
    const run = (c, b, grow) => {
      const s = Math.min(1, Math.max(0, (b - eb) / 3))
      const dc = c - ec - 0.3 * s
      const db = b - eb - 3 * s
      return 1 - Math.sqrt(dc * dc + db * db) / (0.9 - 0.45 * s + grow)
    }
    const kept = []
    const far = Math.ceil(r + 7)
    for (let b = -far; b <= far; b++) for (let c = -far; c <= far; c++) {
      const px = Math.round(x + c)
      const py = Math.round(y + b)
      if (px < 0 || py < 0 || px >= 160 || py >= 96) continue
      const u = c * ux + b * uy
      const v = -c * uy + b * ux
      const body = inside(u, v, 0)
      const ran = run(c, b, 0)
      const dark = Math.max(body, ran)
      let key = dark > 0.15 ? "K" : dark > 0 ? "D" : ""
      if (!key) {
        // the bleed: wider below, ragged by the fibres, broken in two places
        const turn = Math.atan2(v, u)
        const broken = (turn > -1.15 && turn < -0.6) || (turn > 2 && turn < 2.45)
        const grow = (0.9 + 2.6 * Math.min(1, Math.max(0, (b + 0.3 * r) / (1.5 * r)))) * (0.6 + 0.8 * FIBRE[py * 160 + px])
        const pale = Math.max(inside(u, v, grow), run(c, b, grow * 0.5))
        if (!broken && pale > 0) key = pale > 0.3 ? "H" : "J"
      }
      // when the ink reaches it: along the strike streak first, then outward; bleed and run later
      const [au, av, bu, bv] = [0.9 * r, 0, -tail - 0.9 * r, 0.25 * r]
      const along = Math.min(1, Math.max(0, ((u - au) * bu + (v - av) * bv) / (bu * bu + bv * bv)))
      const off = Math.sqrt((u - au - bu * along) ** 2 + (v - av - bv * along) ** 2) / (0.9 * r)
      if (key) kept.push([px, py, key, 20 * along + 90 * Math.min(1, off) ** 1.2 + (dark > 0 ? 0 : 40) + (ran > body ? 50 : 0)])
    }
    return kept
  }
  const wallBlotOn = (pen, x, y, size, a, age, ux, uy) => {
    const steps = Math.floor(seg(age, 300, 600) * 6)
    if (!wallKept) wallKept = wallShape(x, y, size, ux, uy)
    for (const [px, py, key, at] of wallKept) if (a >= at && paler(key, steps)) pen.px(px, py, paler(key, steps))
    // two drops under the run
    const [ec, eb] = [-0.78 * size * ux - 0.25 * size * uy + 0.3, -0.78 * size * uy + 0.25 * size * ux + 3]
    for (const [down, side, dr, at] of [[2.7, 0, 1.1, 90], [5.4, 0.4, 0.8, 130]]) {
      if (a >= at && paler("D", steps)) discOn(pen, x + ec + side, y + eb + down, dr, paler("D", steps))
    }
  }
  const blotOn = (pen, k, age) => {
    const cut = INK_CUTS[k]
    const size = cut[4]
    if (!size || age < LAND - 30) return
    const { mid, end, ux, uy } = pieceAt(false, cut, 999)
    const [x0, y0] = onCircle(mid, end)
    const flat = y0 >= 81
    const [x, y] = [x0, flat ? 84 + (k % 2) * 2 : y0]
    const a = age - (LAND - 30)
    if (!flat) return wallBlotOn(pen, x, y, size, a, age, ux, uy)
    const core = paler("K", Math.floor(seg(a, 160, 470) * 6))
    if (!core) return
    const r = size * (flat ? 1.25 : 1) * (0.55 + 0.45 * out(a / 70))
    const creep = 0.4 + 1.8 * out(a / 320)
    const far = Math.ceil(r * 1.4 + creep + 1)
    for (let b = -far; b <= far; b++) for (let c = -far; c <= far; c++) {
      const [px, py] = [Math.round(x + c), Math.round(y + b)]
      if (px < 0 || py < 0 || px >= 160 || py >= 96) continue
      const d = blotDepth(c, b * (flat ? 2.6 : 1), r, BLOT_EDGES[k])
      if (d < 0.72) pen.px(px, py, core)
      else if (d < 1) pen.px(px, py, paler(core, 1) || core)
      else if (d < 1 + (creep * (0.4 + FIBRE[py * 160 + px])) / r) pen.px(px, py, paler(core, 4))
    }
    // a drop thrown past it
    if (size >= 3.4) discOn(pen, x + ux * (size + 4.5), y, 1, paler(core, 1) || core)
  }
  const burstInkOn = (pen, age) => {
    piecesOn(pen, age, false)
    INK_CUTS.forEach((_, k) => blotOn(pen, k, age))
  }
  // white streaks: [share of the white half from the ink head, length, width]
  const STREAKS = [[0.05, 24, 3.2], [0.22, 11, 1.4], [0.38, 30, 2.4], [0.56, 9, 1.8], [0.7, 19, 1.3], [0.83, 14, 2.6]].map(([share, long, wide]) => [BURST_AT + Math.PI * share, long, wide])
  const arcPath = (mid, half, r) => pathOf(Array.from({ length: 9 }, (_, i) => onCircle(mid + half * (i / 8 - 0.5) * 2, r)).reverse())
  const burstWhiteOn = (pen, age) => {
    piecesOn(pen, age, true)
    if (age >= 240) return
    STREAKS.forEach(([mid, long, wide], k) => {
      const reach = R2 + 9 + long * out(age / 140)
      const back = R2 + 9 + (reach - R2 - 9) * 0.4 * seg(age, 0, 160)
      const [x0, y0] = onCircle(mid, reach)
      const [x1, y1] = onCircle(mid, back)
      brushOn(pen, pathOf([[x0, y0], [x1, y1]]), { wide: (s) => wide * Math.sin(Math.PI * s) ** 0.9, dry: 0.6, age: seg(age, 100, 240), seed: 80 + k })
    })
  }

  // A pale wash pool behind his chest at the burst, drying from its edge
  const PC = [C[0], 65]
  const POOL_EDGE = edgeOf(33, 0.3)
  const POOL = depthsOf(PC[0], PC[1], POOL_EDGE, 30)
  // its farthest reach, so each frame scans only that far
  const POOL_REACH = Math.max(...POOL_EDGE)
  const poolOn = (pen, age) => {
    if (age >= 620) return
    const r = 17 * out(age / 220) * (1 - 0.55 * seg(age, 300, 620))
    const deep = age < 300 ? "J" : "Q"
    const far = Math.min(30, Math.ceil(Math.max(0.5, r) * POOL_REACH) + 1)
    for (let y = Math.max(0, PC[1] - far); y <= Math.min(95, PC[1] + far); y++) for (let x = PC[0] - far; x <= PC[0] + far; x++) {
      const d = POOL[y * 160 + x] / Math.max(0.5, r)
      if (d < 1 && (age < 420 || hash(x + 7, y + 3) > seg(age, 420, 620))) pen.px(x, y, d < 0.55 ? deep : "Q")
    }
  }

  // All the ink in one asset (separate wash tracks need more keys than veils have): stream, wake, burst and drops
  const DROPS = [0, 1, 2].map((k) => {
    const mid = pieceAt(false, INK_CUTS[k], 0).mid
    const deg = (mid * 180) / Math.PI
    return burst({ seed: 90 + k, n: 6, at: BLOW - GATHER, from: onCircle(mid, R2 + 3), spread: [1, 1], angle: [deg - 25, deg + 25], speed: [60, 140], drag: 2, gravity: 180, life: [220, 340], draw: "dot", keys: "KDGH", fade: 0.4 })
  })
  fx("yy_ink", { ...BOX, ms: times((INK_END - GATHER) / 30, 30) }, ...DROPS, (c) => {
    const t = GATHER + c.t
    const pen = inkPen()
    symbolOn(pen, t, false)
    if (t < BLOW) {
      // a pale wake behind the stream, gone when the ring is palest
      const held = ringPaler(t, 2)
      const full = 1 + 0.55 * windAt(t)
      const wake = streamPath(false, t, spanAt(t) * 2.1, 520)
      if (wake && held < 2) brushOn(pen, wake, { wide: streamWide(2.4 * full, wake), dry: 0.1, tone: 3, seed: 12 })
      const path = streamPath(false, t, spanAt(t), 300)
      if (path) brushOn(pen, path, { wide: streamWide(3.2 * full, path), dry: 0.15, belly: 0.4, bellyTone: 2, bleed: held < 2 ? 0.8 : 0, tone: held, seed: 11 })
    } else {
      burstInkOn(pen, t - BLOW)
      poolOn(pen, t - BLOW)
    }
    pen.done(c)
  })
  // The white over the ink, with sparks at the burst; it carries the hit (a veil track plays none)
  const SPARKS = [1, 3, 5].map((k) => {
    const deg = (STREAKS[k][0] * 180) / Math.PI
    return burst({ seed: 95 + k, n: 5, at: BLOW - GATHER, from: onCircle(STREAKS[k][0], R2 + 2), spread: [1, 1], angle: [deg - 20, deg + 20], speed: [80, 160], drag: 3, gravity: 60, life: [120, 240], draw: "dot", keys: "cca", fade: 0.4 })
  })
  fx("yy_white", { ...BOX, ms: times((CLEAR - GATHER) / 30, 30), hits: [{ frame: (BURST - GATHER) / 30, freeze: 80, shake: { amp: 3, ms: 220 } }] }, ...SPARKS, (c) => {
    const t = GATHER + c.t
    const pen = whitePen()
    symbolOn(pen, t, true)
    if (t < BLOW) {
      const held = ringPaler(t, 3)
      const full = 1 + 0.55 * windAt(t)
      const wake = streamPath(true, t, spanAt(t) * 1.8, 460)
      if (wake && held < 3) brushOn(pen, wake, { wide: streamWide(2 * full, wake), dry: 0.1, tone: windAt(t) > 0.5 ? 2 : 3, seed: 22 })
      const path = streamPath(true, t, spanAt(t), 300)
      if (path) brushOn(pen, path, { wide: streamWide(2.8 * full, path), dry: 0.15, tone: held, seed: 21 })
    } else burstWhiteOn(pen, t - BLOW)
    pen.done(c)
  })

  // The room held grey, at full strength throughout
  sprite("held", BOX, rect(0, 0, 160, 96, "X"))
  const HELD = { mix: "#4e4840", steps: { X: 0.36 }, by: { on: { gain: 0 } } }

  const TOTAL = Math.max(CAST_DONE, TARGET_DONE, INK_END) + 120
  anim("yinyang", { ...STAGE, tracks: ["paper",
    { asset: "held", ...SPOT, at: GATHER, until: CLEAR, veil: HELD },
    // behind both men, so the streams never cross his body
    { asset: "yy_ink", ...SPOT, at: GATHER, veil: WASH }, { asset: "yy_white", ...SPOT, at: GATHER },
    { asset: "_caught", ...TARGET, until: TARGET_DONE }, { asset: "_idle_left", ...TARGET, at: TARGET_DONE, until: TOTAL },
    // his flash: black, white, black, with a white rim apart from the ring
    { asset: "_caught", ...TARGET, show: [BURST, BURST + 90], as: [["c", 90]], grow: 1 },
    { asset: "_caught", ...TARGET, show: [BURST, BURST + 90], as: [["K", 30], ["Kc", 30], ["K", 30]] },
    { asset: "_cast", ...CASTER, until: CAST_DONE }, { asset: "_idle", ...CASTER, at: CAST_DONE, until: TOTAL },
    { asset: "yy_ball", ...SPOT, at: GATHER },
  ] })
}
