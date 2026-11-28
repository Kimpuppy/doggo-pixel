// The thousand-pound drop: he springs up and forward, hangs tucked under the top of the room while comets of earth qi fly into
// his chest with white flashes and a thickening ochre glow, then unfolds and drops straight down in an ochre band and lands in a
// crouch short of the other man.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ r: "#3b2511", u: "#6e4a1e", y: "#a8792f", w: "#d4a85a", v: "#ecd59a", z: "#fffaf0" }) // ochre earth, dark brown to white
pal({ m: "#d6ae4c", e: "#f6e3a0" }) // yellow-ochre light in the cracks
pal({ g: "#cbb68c", j: "#a89067" }) // sand dust

const STEP = 30
const START = { x: 30, y: 84 } // where he stands at first
const LANDX = 72 // where he hangs and lands
const TARGET = { x: 118, y: 84 }
// The timing: he sinks from CROUCH and springs at SPRING, high by TOP; the qi gathers from GATHER
const CROUCH = 270
const SPRING = 750
const TOP = 1170
const GATHER = 1290
const UNFOLD = 2250
const DROP = 2610
const LAND = 2760
const LAND_HOLD = 120
const TOSS = 2790
const TOSS_HOLD = 60
const CLOSE = 3640
const TOTAL = 4140

{
  const N = TOTAL / STEP
  const FLOOR = 85
  const OCHRE = "ruywvz"

  // He leaps as the example stickman, drawn in the room's own px so that he can go higher than his box: crouch, push off (far
  // hand kept before him), rise, tuck at the top with his fists at his chest
  const CROUCHED = { down: 6, lean: 3, shift: -1, nearFoot: 17, farFoot: 6, nearHand: [-6, 6], farHand: [2, 8] }
  const PUSH = { air: 7, lean: 4, shift: 1, nearFoot: 13, farFoot: 9, farLift: 5, nearLift: 1, nearHand: [7, -6], farHand: [5, -5] }
  const RISING = { air: 27, lean: 3, nearFoot: 14, farFoot: 10, nearLift: 6, farLift: 8, nearHand: [5, -9], farHand: [3, -8] }
  const TUCK = { air: 36, lean: 1, nearLift: 10, farLift: 10, nearFoot: 15, farFoot: 11, nearHand: [5, 4], farHand: [4, 5] }
  const KNEE_DOWN = { air: 35, lean: 0, nearFoot: 13, nearLift: 0, farFoot: 17, farLift: 8, nearHand: [4, -10], farHand: [1, -11] }
  // already deep on the landing frame, his arms come down in front as he falls (his arms and chest come 40 ms after his hips)
  const LANDED = { down: 9.5, chest: 1.5, lean: 4, nearFoot: 17, farFoot: 5, nearHand: [8, 5], farHand: [5, 7] }
  const SUNK = { down: 10.5, chest: 2, lean: 4.5, nearFoot: 17, farFoot: 5, nearHand: [8, 6], farHand: [5, 8] }
  const CASTER_KEYS = [...idleLead(), [CROUCH, idleHow(CROUCH)], [CROUCH + 240, { down: 3, lean: 1.5, nearFoot: 16, farFoot: 7, nearHand: [-3, 9], farHand: [2, 9] }],
    [SPRING - 60, CROUCHED], [SPRING, { ...CROUCHED, down: 6.5 }], [SPRING + 60, PUSH], [SPRING + 210, RISING], [TOP, TUCK],
    [TOP + 330, { ...TUCK, air: 37 }], [GATHER + 600, { ...TUCK, air: 36, nearHand: [6, 2], farHand: [4, 3] }], [UNFOLD, { ...TUCK, air: 35.5 }],
    [UNFOLD + 210, KNEE_DOWN], [DROP - 60, { ...KNEE_DOWN, air: 36 }], [DROP, { ...KNEE_DOWN, air: 35.5 }], [DROP + 30, { ...KNEE_DOWN, air: 34 }],
    [DROP + 60, { ...KNEE_DOWN, air: 30, lean: 1, nearHand: [7, -7], farHand: [4, -8] }], [DROP + 90, { ...KNEE_DOWN, air: 23, lean: 3, chest: 1, nearHand: [9, 0], farHand: [6, 1] }],
    [DROP + 120, { ...KNEE_DOWN, air: 13, lean: 4, chest: 1.5, nearHand: [8, 4], farHand: [5, 6] }], [LAND, LANDED],
    [LAND + 90, SUNK], [LAND + 240, { ...SUNK, down: 9.5, chest: 1.5 }], [LAND + 540, { down: 4, lean: 1, nearFoot: 16, farFoot: 6, nearHand: [6, 8], farHand: [1, 9] }],
    [LAND + 840, {}]]
  const CASTER_DONE = CASTER_KEYS[CASTER_KEYS.length - 1][0] + LAG
  const casterMotion = motion(CASTER_KEYS)
  const casterAt = (t) => (t < CASTER_DONE ? casterMotion(t) : posed(idleHow(t - CASTER_DONE)))
  const xAt = numberCurve([[0, 30], [SPRING, 30], [SPRING + 60, 33], [SPRING + 210, 54], [TOP, LANDX], [TOTAL, LANDX]])
  const offsetAt = (t) => [Math.round(xAt(t)) - 28, START.y - 55]
  const worldAt = (t, p) => {
    const [ox, oy] = offsetAt(t)
    return [p[0] + ox, p[1] + oy]
  }
  // A figure as a one-shot of the whole room, a frame each STEP
  const drawnOf = (pose) => {
    const grid = new Uint8Array(56 * 112)
    let [lo, hi] = [112, 0]
    man({ rect: (x, y, w, h, key) => {
      lo = Math.min(lo, y + 56)
      hi = Math.max(hi, y + 56 + h)
      for (let b = y; b < y + h; b++) grid.fill(key.charCodeAt(0), (b + 56) * 56 + x, (b + 56) * 56 + x + w)
    }, circ: () => {} }, pose)
    const words = new Int32Array(grid.buffer)
    let hash = 2166136261
    for (let i = lo * 14; i < hi * 14; i++) hash = Math.imul(hash ^ words[i], 16777619)
    return hash + "," + lo + "," + pose.head
  }
  const figure = (name, poseAt, offsetOf) => {
    const frames = []
    for (let t = 0; t < TOTAL; t += STEP) {
      const pose = poseAt(t)
      const off = offsetOf(t)
      const said = drawnOf(pose) + off
      if (frames.length && frames[frames.length - 1].said === said) frames[frames.length - 1].ms += STEP
      else frames.push({ pose, off, said, ms: STEP })
    }
    anim(name, { ...BOX, loop: false, figure: true }, ...frames.map(({ pose, off: [ox, oy], ms }) => frame({ ms }, (c) => man({ rect: (x, y, w, h, k) => c.rect(x + ox, y + oy, w, h, k), circ: (x, y, r, k) => c.circ(x + ox, y + oy, r, k) }, pose))))
  }
  figure("_leaper", casterAt, offsetAt)

  // The other man, facing him: the arcs throw him up high off his feet on the frame after the landing's freeze
  const TARGET_KEYS = [...idleLead(), [TOSS - 30, idleHow(TOSS - 30)],
    [TOSS, { air: 2.5, lean: -3, nearFoot: 16, farFoot: 9, nearLift: 2, farLift: 1.5, nearHand: [7, -1], farHand: [5, 1] }],
    [TOSS + 150, { air: 20, lean: -5, shift: -1, nearFoot: 16, farFoot: 9, nearLift: 7, farLift: 5, nearHand: [8, -4], farHand: [6, -2] }],
    [TOSS + 300, { air: 28, lean: -4, shift: -1.5, nearFoot: 15, farFoot: 8, nearLift: 7, farLift: 6, nearHand: [8, -2], farHand: [6, 0] }],
    [TOSS + 420, { air: 23, lean: -2.5, shift: -2, nearFoot: 14, farFoot: 7, nearLift: 5, farLift: 4, nearHand: [7, 1], farHand: [5, 2] }],
    [TOSS + 540, { air: 7, lean: -1, shift: -2, nearFoot: 14, farFoot: 7, nearLift: 3, farLift: 2, nearHand: [7, 2], farHand: [5, 3] }],
    [TOSS + 600, { down: 2, shift: -2, nearFoot: 13, farFoot: 6, nearHand: [6, 3], farHand: [4, 4] }],
    [TOSS + 690, { down: 5, chest: 1.5, lean: 1, shift: -2, nearFoot: 13, farFoot: 6, nearHand: [6, 6], farHand: [4, 7] }],
    [TOSS + 930, { down: 4.5, chest: 1.2, lean: 0.8, shift: -2, nearFoot: 13, farFoot: 6, nearHand: [6, 7], farHand: [3, 8] }],
    [TOSS + 1230, { down: 1, shift: -0.5, nearFoot: 14, farFoot: 7, nearHand: [6, 9], farHand: [-2, 10] }], [TOSS + 1470, {}]]
  const TARGET_DONE = TARGET_KEYS[TARGET_KEYS.length - 1][0] + LAG
  const targetMotion = motion(TARGET_KEYS, { face: -1 })
  const targetAt = (t) => (t < TARGET_DONE ? targetMotion(t) : posed(idleHow(t - TARGET_DONE), -1))
  figure("_tossed", targetAt, () => [TARGET.x - 28, TARGET.y - 55])

  // A pen kept as char codes, the higher rank winning where two meet, written out a row at a time
  const penOf = () => {
    const pen = rankedPen({ ranks: new Uint8Array(160 * 96) })
    const put = (x, y, key, rank) => {
      const a = Math.round(x)
      const b = Math.round(y)
      if (a < 0 || b < 0 || a >= 160 || b >= 96) return
      pen.put(b * 160 + a, rank, key.charCodeAt(0))
    }
    return { put, done: pen.done }
  }

  // Where he is while he hangs: his waist and his lowest foot, in the room
  const waistAt = (t) => worldAt(t, casterAt(t).waist)
  const footAt = (t) => worldAt(t, casterAt(t).near.toe)

  // His glow while he hangs: a band round his outline, light ochre and a dithered pale ochre past it, thickening as he gathers,
  // thickest round his legs, swelling a moment as each stroke reaches him
  const pumpAt = (t) => Math.max(0, ...STROKES.map((s) => (t >= s.arrive && t < s.arrive + 150 ? 1 - (t - s.arrive) / 150 : 0)))
  const haloOn = (P, t) => {
    if (t < TOP - 90 || t >= LAND) return
    const g = seg(t, TOP - 90, UNFOLD + 120)
    const pump = pumpAt(t)
    const d1 = 0.6 + 1.2 * g + 0.9 * pump
    const d2 = 1.6 + 2.4 * g + 1.3 * pump
    const pose = casterAt(t)
    const [ox, oy] = offsetAt(t)
    const hipY = pose.hip[1] + oy
    const cells = []
    for (const [line] of linesOf(pose)) for (const [x, y] of line) cells.push([x + ox, y + oy, 1.6])
    const R = Math.ceil(1.6 + d2 + 2.5)
    let [x0, x1, y0, y1] = [999, -999, 999, -999]
    for (const [x, y] of cells) {
      x0 = Math.min(x0, x - R)
      x1 = Math.max(x1, x + R)
      y0 = Math.min(y0, y - R)
      y1 = Math.max(y1, y + R)
    }
    const hx = pose.head[0] + ox
    const hy = pose.head[1] + oy
    y0 = Math.min(y0, hy - 6 - R)
    x0 = Math.min(x0, hx - 6 - R)
    x1 = Math.max(x1, hx + 6 + R)
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    const near = new Float32Array(w * h).fill(99)
    for (const [cx, cy, half] of cells) {
      for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
        const j = (cy + b - y0) * w + (cx + a - x0)
        const d = Math.sqrt(a * a + b * b) - half
        if (d < near[j]) near[j] = d
      }
    }
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
      const x = a + x0
      const y = b + y0
      const dh = Math.hypot(x - hx, y - hy) - 6
      const d = Math.min(near[b * w + a], dh)
      if (d <= 0.5) continue
      const sag = 1.4 * g * seg(y, hipY - 2, hipY + 10)
      if (d <= d1 + sag) P.put(x, y, "w", 3)
      else if (d <= d2 + sag * 1.6) {
        const share = 1 - (d - d1 - sag) / (d2 - d1 + sag * 0.6)
        if ((ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 < 0.35 + 0.6 * share) P.put(x, y, "v", 2)
      }
    }
  }

  // Strokes of earth qi gathering into him while he hangs: eleven bright ochre comets, 20 px, a white-cored head and a thin tail,
  // born in the air round him one after another, ever closer together, from below, behind
  const STROKE_LONG = 20
  const chestAt = (t) => {
    const p = casterAt(t)
    return worldAt(t, [(p.waist[0] + p.neck[0]) / 2, (p.waist[1] + p.neck[1]) / 2])
  }
  // how near a point comes to him: his lines' px and his head, in the room
  const nearHim = (t) => {
    const pose = casterAt(t)
    const [ox, oy] = offsetAt(t)
    const cells = []
    for (const [line] of linesOf(pose)) for (const [x, y] of line) cells.push([x + ox, y + oy])
    const [hx, hy] = [pose.head[0] + ox, pose.head[1] + oy]
    return (x, y) => Math.min(Math.hypot(x - hx, y - hy) - 6, ...cells.map(([a, b]) => Math.hypot(x - a, y - b)))
  }
  // [when it reaches him, ms in flight, where it is born: degrees off straight down from his chest (+ to his right, past 90 above
  // him; kept over the other man's head) and px out]; no two in flight at once from below on either side; their heads move at most
  // about 6 px a frame
  const STROKES = [[1470, 390, -50, 36], [1620, 380, 115, 32], [1740, 370, -30, 38], [1860, 360, 88, 32], [1980, 350, -112, 30], [2070, 340, 24, 38],
    [2160, 330, 120, 30], [2250, 320, -64, 36], [2310, 310, 96, 32], [2370, 300, -118, 30], [2430, 300, 50, 34]].map(([arrive, dur, deg, far], i) => {
    const T = chestAt(arrive)
    const [ux, uy] = dirOf(90 - deg)
    const F = [T[0] + far * ux, T[1] + far * uy]
    const bow = Math.sign(deg) * 3
    const len = Math.hypot(T[0] - F[0], T[1] - F[1])
    const C = [(F[0] + T[0]) / 2 + (bow * (T[1] - F[1])) / len, (F[1] + T[1]) / 2 - (bow * (T[0] - F[0])) / len]
    const on = (u) => quadAt([F, C, T], u)
    const near = nearHim(arrive)
    let reach = 0
    while (reach < 1 && near(...on(reach + 0.01)) >= 2.5) reach += 0.01
    return { at: arrive - dur, arrive, dur, on, reach, long: len, wide: 2.8 + 0.08 * i }
  })
  // a stroke at a time: its tail and head along its way, or none; it grows out of its birth, and once in him runs into him
  const strokeAt = (s, t) => {
    const age = t - s.at
    if (age < 0 || t >= s.arrive + 90) return null
    const head = t >= s.arrive ? s.reach : s.reach * (age / s.dur) ** 1.5
    const long = Math.min(STROKE_LONG, 0.9 * head * s.long) * (t < s.arrive ? 1 : [1, 0.5, 0.2][(t - s.arrive) / STEP])
    return long < 1 ? null : { from: Math.max(0, head - long / s.long), head }
  }
  const strokesOn = (P, t) => {
    for (const s of STROKES) {
      const at = strokeAt(s, t)
      if (!at) continue
      const n = Math.ceil((at.head - at.from) * s.long * 2)
      for (let k = 0; k <= n; k++) {
        const u = k / n
        const [x, y] = s.on(at.from + (at.head - at.from) * u)
        const [x2, y2] = s.on(at.from + (at.head - at.from) * Math.min(1, u + 0.02) + 0.001)
        const tl = Math.hypot(x2 - x, y2 - y) || 1
        const [nx, ny] = [-(y2 - y) / tl, (x2 - x) / tl]
        const cap = Math.max(0, (u * n - n + 2 * s.wide) / (2 * s.wide))
        const half = ((0.5 + s.wide * u ** 0.8) / 2) * Math.sqrt(Math.max(0, 1 - cap * cap))
        if (half < 0.7 && rand(Math.round(x) * 7 + Math.round(y), 31) < 0.35) continue
        for (let d = -half; d <= half; d += 0.5) {
          const inner = Math.abs(d) <= half - 0.7
          P.put(x + nx * d, y + ny * d, inner && u > 0.78 && Math.abs(d) < 0.9 ? "z" : inner ? "v" : "w", inner ? 7 : 5)
        }
      }
    }
  }
  // a small white flash where a stroke meets him, on him: a white point with arms, edged dark brown, then paler and wider
  const arrivalsOn = (P, t) => {
    for (const s of STROKES) {
      const k = (t - s.arrive) / STEP
      if (k !== 0 && k !== 1) continue
      const [x, y] = s.on(s.reach).map(Math.round)
      P.put(x, y, k ? "v" : "z", 9)
      for (let d = 1; d <= k + 3; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) P.put(x + dx, y + dy, d === 1 && !k ? "z" : d > 2 ? "w" : "v", 8)
      if (!k) for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) P.put(x + dx, y + dy, "r", 7)
    }
  }
  // Before he drops, a glint on his lowest foot: a white point with arms, edged dark brown on him
  const glintOn = (P, t) => {
    if (t < DROP - 90 || t >= DROP) return
    const [x, y] = footAt(t).map(Math.round)
    const arm = t < DROP - 60 ? 1 : 2
    P.put(x, y + 1, "z", 9)
    for (let k = 1; k <= arm + 1; k++) {
      const key = k > arm ? "r" : "v"
      for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) P.put(x + dx, y + 1 + dy, key, 8)
    }
  }

  // As he drops, one solid band up the way he came, joined to him: as wide as he is with his glow, pale ochre, its sides soft,
  // from a dithered flat top where he hung down behind him to his head's middle, under his glow.
  const SMEAR = { 2: [3, 9], 3: [6, 9], 4: [9, 9], 5: [24, 3] }
  // a man's px in the room, as a map of room index to his key
  const cellsOf = (pose, [ox, oy]) => {
    const keys = new Map()
    const set = (a, b, key) => {
      if (fits(a + ox, b + oy)) keys.set((b + oy) * 160 + a + ox, key)
    }
    man({ rect: (x, y, w, h, key) => {
      for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) set(a, b, key)
    }, circ: (x, y, r, key) => {
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r + 0.8 * r) set(x + a, y + b, key)
    } }, pose)
    return keys
  }
  const topOf = (t) => Math.min(...[...cellsOf(casterAt(t), offsetAt(t)).keys()].map((j) => Math.floor(j / 160)))
  const smearOn = (P, t) => {
    const how = SMEAR[(t - DROP) / STEP]
    if (!how) return
    const [ramp, half] = how
    const [ox, oy] = offsetAt(t)
    const head = casterAt(t).head
    const [hx, hy] = [Math.round(head[0] + ox), Math.round(head[1] + oy)]
    const from = topOf(DROP)
    for (let y = from; y <= hy; y++) {
      const fade = (y - from + 0.5) / ramp
      const w = how === SMEAR[5] ? Math.round(half * (y - from) / Math.max(1, hy - from)) : half
      for (let x = hx - w; x <= hx + w; x++) {
        const side = Math.abs(x - hx)
        const dither = (ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16
        if ((fade < 1 && fade <= dither) || (side === w && w > 0 && dither > 0.5)) continue
        P.put(x, y, "v", 3)
      }
    }
  }

  // The landing: where his foot strikes, behind him, a white flash edged dark brown: a flat diamond core with thick wedges out of
  // it, low along the floor both ways and up at a slant (none straight up through him), white to their points
  const IX = LANDX + 5
  const IY = 83
  const LAND_WEDGES = [[-13, 21, 5], [-167, 20, 5], [-40, 17, 4.2], [-140, 16, 4.2], [-68, 12, 3.2], [-112, 12, 3.2]]
  const LAND_SPIKES = [[-4, 25, 9, 0.85], [-176, 28, 9, 0.85]] // [degrees, px, px wide at the root, share white]
  const TOSS_AT = [TARGET.x + 9, 84]
  const flashOn = (P, white) => {
    for (const [j, key] of white) P.put(j % 160, Math.floor(j / 160), key, 8)
    for (const j of white.keys()) for (const n of [j - 1, j + 1, j - 160, j + 160, j - 161, j - 159, j + 159, j + 161]) if (!white.has(n)) P.put(n % 160, Math.floor(n / 160), "r", 6)
  }
  const whiteAt = (white, x, y, key) => {
    const a = Math.round(x)
    const b = Math.round(y)
    if (!fits(a, b)) return
    const j = b * 160 + a
    if (white.get(j) !== "z") white.set(j, key)
  }
  const impactOn = (P, t) => {
    for (const [at, [x, y], wedges, rx, last] of [[LAND, [IX, IY], LAND_WEDGES, 3.6, 4]]) {
      const step = Math.floor((t - at) / STEP)
      if (step < 0 || step >= last) continue
      const white = new Map()
      for (const [a, len0, root0, lit = 0.6] of step ? wedges : [...wedges, ...LAND_SPIKES]) {
        const [ux, uy] = dirOf(a)
        const len = len0 * [1, 1.25, 1.4, 1.5][step]
        const root = root0 * [1, 0.7, 0.45, 0.3][step]
        for (let d = [0, 0.3, 0.6, 0.82][step] * len; d <= len; d += 0.5) {
          const u = d / len
          const half = root * (1 - u) ** 0.9 * 0.5
          for (let s = -half; s <= half; s += 0.5) whiteAt(white, x + ux * d - uy * s, y + uy * d + ux * s, u < lit ? "z" : "v")
        }
      }
      if (step < 2) {
        const [cx, cy] = [rx * (1 - 0.35 * step), rx * 0.78 * (1 - 0.35 * step)]
        for (let b = -Math.ceil(cy); b <= cy; b++) for (let a = -Math.ceil(cx); a <= cx; a++) if (Math.abs(a) / cx + Math.abs(b) / cy <= 1) whiteAt(white, x + a, y + b, "z")
      }
      flashOn(P, white)
    }
  }

  // The cracks: thick black ink wedges split across the floor from a few px off his foot, 95 px end to end, broken at a few
  // gentle bends, solid as a pressed brush, none up the wall
  const CRACKS = [
    [[[5, 0], [12, 1.5], [20, 0.5], [30, 2], [39, 1], [48, 2.5]], 5.4], [[[-5, -0.5], [-13, -1.5], [-22, 0], [-31, -1], [-40, 0.5], [-47, -0.5]], 5.4],
    [[[-4, 2.5], [-9, 4.5], [-13, 6.5], [-21, 8]], 4.4], [[[4, 3], [9, 5.5], [13, 7], [20, 8]], 4.4],
    [[[5, -1.5], [11, -3], [19, -4.5]], 3.4], [[[-5, -1.5], [-10, -3], [-16, -4]], 3.2],
    [[[20, 0.5], [26, -2.5]], 2.6], [[[-22, 0], [-27, 3]], 2.6],
  ].map(([pts, root], i) => ({ path: pathOf(pts.map(([x, y]) => [IX + x, FLOOR + y])), root, fork: i >= 6, seed: 50 + i }))
  const pulse = (age) => 0.8 + 0.2 * Math.cos(((age - 300) / 300) * Math.PI)
  const glowOf = (age) => (age < 0 ? 0 : age < 300 ? 1 : age < CLOSE - LAND ? pulse(age) : pulse(CLOSE - LAND) * (1 - seg(age, CLOSE - LAND, CLOSE - LAND + 480)))
  const cracksOn = (P, t) => {
    const age = t - LAND
    const closing = seg(t, CLOSE, CLOSE + 480)
    if (age < 0 || closing >= 0.95) return
    const glow = glowOf(age)
    const ink = closing < 0.3 ? "K" : closing < 0.55 ? "D" : closing < 0.75 ? "G" : "H"
    const lit = closing < 0.5 ? "m" : "y"
    for (const cr of CRACKS) {
      const grow = cr.fork ? out(seg(age, 30, 90)) : 0.8 + 0.2 * out(seg(age, 0, 60))
      const thin = 1 - 0.8 * closing
      for (const p of cr.path) {
        if (p.s > grow) break
        if (p.s < 0.5 * closing || p.s > grow * (1 - 0.5 * closing)) continue
        const v = p.s / grow
        const w = cr.root * thin * (1 - v) ** 0.75 + 0.6
        const nx = -p.ty
        const ny = p.tx
        const lo = -w / 2 * (1 + 0.35 * (smooth(p.s * p.long * 0.4, 1, cr.seed) - 0.5))
        const hi = w / 2 * (1 + 0.35 * (smooth(p.s * p.long * 0.4, 5, cr.seed) - 0.5))
        for (let s = lo; s <= hi; s += 0.5) P.put(p.x + nx * s, p.y + ny * s, ink, 7)
        const half = w < 2.4 ? -1 : Math.max(0, 0.3 * (w - 3.4))
        if (glow <= 0.12 || half < 0) continue
        for (let s = -half; s <= half; s += 0.5) P.put(p.x + nx * s, p.y + ny * s, glow > 0.85 && Math.abs(s) < 0.6 && v < 0.6 ? "e" : lit, 9)
      }
    }
  }

  // The floor wave: two thick flat open arcs, one each way, running out along the floor from his foot, fast and slowing: a dark
  // ink outer edge over ochre, thickest in the middle and tapering to its ends, which draw in as it goes
  const WAVES = [{ at: LAND, life: 480, r0: 10, r1: 72, ease: 8, thick: 3.8, edge: "D" }, { at: LAND + 150, life: 420, r0: 8, r1: 54, ease: 3, thick: 2.6, edge: "G" }]
  const ARCS = [[-38, 60], [120, 218]] // degrees round the ring, 0 to his right and 90 toward us
  const wavesOn = (P, t, front) => {
    for (const W of WAVES) {
      const age = t - W.at
      if (age < 0 || age >= W.life) continue
      const u = age / W.life
      const rx = W.r0 + (W.r1 - W.r0) * (1 - (1 - u) ** W.ease)
      const ry = 0.11 * rx + 1
      const thick = Math.max(2, W.thick * (1 - u) ** 0.6)
      for (const [a0, a1] of ARCS) {
        const mid = (a0 + a1) / 2
        const half = ((a1 - a0) / 2) * (1 - 0.45 * u) * (1 - seg(u, 0.75, 1))
        if (half < 2) continue
        const steps = Math.ceil(((2 * half * Math.PI) / 180) * rx * 2)
        for (let k = 0; k <= steps; k++) {
          const deg = mid - half + (2 * half * k) / steps
          const a = (deg * Math.PI) / 180
          const [c, s] = [Math.cos(a), Math.sin(a)]
          if (s > 0 !== front) continue
          const x = IX + c * rx
          if (x < 2 || x > 157) continue
          const y = FLOOR + s * ry
          const nl = Math.hypot(c / rx, s / ry)
          const [nx, ny] = [c / rx / nl, s / ry / nl]
          const th = thick * Math.sin((Math.PI * k) / steps) ** 0.5
          for (let d = 0; d < th; d += 0.5) P.put(x - nx * d, y - ny * d, d < 1 ? W.edge : d < Math.max(2, th - 1) ? "w" : "v", d < 1 ? 5 : 4)
        }
      }
    }
  }

  // The crest: the right arc's leading edge heaving up under the other man's feet as it throws him: a low, wide, round-topped swell in
  // the wave's colours, light along its top, the wave's ink edge down its front, running on under him and past as he rises and it
  // sinks. [scene ms, px on past his feet, how high as a share of the way up to his soles at the throw, half its width]
  const CRESTS = [[TOSS, -2, 1, 17], [TOSS + 30, 6, 0.7, 17], [TOSS + 60, 13, 0.45, 16], [TOSS + 90, 19, 0.22, 14]]
  const SOLES = (() => {
    const cells = [...cellsOf(targetAt(TOSS), [TARGET.x - 28, TARGET.y - 55]).keys()]
    const bottom = Math.max(...cells.map((j) => Math.floor(j / 160)))
    const low = cells.filter((j) => Math.floor(j / 160) >= bottom - 2).map((j) => j % 160)
    return { x: Math.round(low.reduce((a, b) => a + b, 0) / low.length), bottom }
  })()
  const crestOn = (P, t) => {
    const at = CRESTS.find((c) => c[0] === t)
    if (!at) return
    const [, dx, share, half] = at
    const cx = SOLES.x + dx
    const H = (FLOOR + 1 - SOLES.bottom) * share
    // round-topped, its back the longer slope running back into the arc; a light top over light ochre, the dark edge down its
    // front short of its top
    const rim = share > 0.4 ? "z" : "v"
    for (let x = cx - Math.round(1.2 * half); x <= cx + half; x++) {
      const d = (x - cx) / (x < cx ? 1.2 * half + 1 : 0.6 * half + 1)
      if (Math.abs(d) >= 1) continue
      const h = H * Math.cos((d * Math.PI) / 2) ** 1.6
      if (h < 0.6) continue
      const y0 = Math.round(FLOOR + 1 - h)
      for (let y = y0; y <= FLOOR + 1; y++) {
        const front = x > cx + 2
        const key = front && y === y0 ? "D" : front && y === y0 + 1 ? rim : y === y0 ? (d > -0.7 ? rim : "v") : y - y0 < 2 && Math.abs(d) < 0.6 ? "v" : "w"
        P.put(x, y, key, 7)
      }
    }
  }

  // Light on the paper, a light veil the paper answers, the men a little, the ochre and the ink not at all: round him while he
  // hangs, growing, going with him into the drop as his glow does, and at his foot before he drops
  const keep = (lights, squash, bottom = 91) => lights.map(([x, y, p, r]) => [x, y, p, Math.min(r, x - 16, 144 - x, (bottom - y) * squash)]).filter((l) => l[2] > 0.02 && l[3] > 3)
  const lightsAt = (t) => {
    const lights = []
    if (t >= TOP - 60 && t < LAND) {
      const g = seg(t, TOP - 60, UNFOLD)
      const [wx, wy] = waistAt(t)
      lights.push([wx, wy + 3, 0.3 + 0.6 * g + 0.05 * Math.sin(t / 110) + 0.3 * pumpAt(t), 14 + 12 * g])
      for (const s of STROKES) {
        const at = strokeAt(s, t)
        if (at && t < s.arrive) lights.push([...s.on(at.head), 0.4 + 0.35 * (at.head / s.reach), 10])
      }
      const [fx0, fy0] = footAt(t)
      const foot = seg(t, UNFOLD + 60, DROP)
      if (foot > 0) lights.push([fx0, fy0, 0.6 * foot, 10])
    }
    let age = t - LAND
    // centred higher, so that the edge rule keeps its reach at 33 px
    if (age >= 0 && age < 600) lights.push([IX, IY - 18, 0.9 * Math.exp(-age / 160), 36], [IX, IY - 6, 0.6 * Math.exp(-age / 120), 16])
    age = t - TOSS
    if (age >= 0 && age < 300) lights.push([TARGET.x, 80, 0.6 * Math.exp(-age / 90), 16])
    return keep(lights, 1.3)
  }
  const floorAt = (t) => {
    const lights = []
    const gather = seg(t, GATHER, DROP) * (t < LAND ? 1 : 0)
    if (gather > 0) lights.push([LANDX + 2, 85, 0.35 * gather, 26])
    const age = t - LAND
    const glow = glowOf(age)
    if (age >= 0 && glow > 0) {
      lights.push([IX, 83, 0.5 * Math.exp(-age / 250) + 0.25 * glow, 40])
      for (const cr of CRACKS.slice(0, 4)) for (const k of [0.3, 0.65]) {
        const p = cr.path[Math.floor(k * (cr.path.length - 1))]
        lights.push([p.x, p.y, 0.45 * glow, 9])
      }
    }
    return keep(lights, 3.5, 93)
  }

  // At the push off, a kick of sand both ways from his feet, rising a little
  const PUSH_DUST = [[182, 202], [-22, -2]].map(([a0, a1], k) => burst({ seed: 260 + k, n: 9, at: SPRING + 30, from: [START.x + 1, 84], spread: [1, 4], angle: [a0, a1], speed: [50, 140], drag: 3, gravity: 14, floor: [86, 88], life: [380, 620], draw: "density", size: [3, 7], flat: 0.6, keys: "gj", marks: [0.25, 0.6], rough: 0.2, join: "push", fade: 0.5 }))
  // At the landing: sparks of light out to both sides, ink rock chips (dark with a grey top) thrown out low that bounce, lie and
  // melt, and sand dust rolling out low and settling, all from the edges of his crouch and away from him, so that he stands in a
  // clear pocket; at the throw a smaller puff and chips at his feet; dust as he lands again. [angles, px off his foot]
  const SIDES = [[[-172, -124], -15], [[-56, -8], 14]]
  const SPARKS = SIDES.map(([angle, dx], k) => burst({ seed: 300 + 2 * k, n: 7, at: LAND, from: [IX + dx, IY], spread: [1, 3], angle, speed: [120, 230], drag: 2, gravity: 400, floor: [84, 90], bounce: 0.3, life: [220, 460], draw: "streak", keys: "zvwyu", fade: 0.5 }))
  const ROCKS = [[2.4, 2, [90, 160]], [1.6, 3, [110, 210]]].flatMap(([size, n, speed], k) => SIDES.map(([angle, dx], side) => burst({ seed: 310 + k + 4 * side, n, at: LAND, from: [IX + dx, IY], spread: [1, 3], angle, speed, gravity: 480, floor: [85, 92], bounce: 0.35, life: [700, 1100], draw: "shard", corners: [4, 6], size: [size, 0], stretch: 1.3, spin: [-400, 400], keys: "D", lit: "H", rim: "GK", lie: true, fade: 0.7 })))
  const LAND_DUST = [[186, -22], [-6, 20]].map(([a, dx], k) => burst({ seed: 320 + k, n: 7, at: LAND + STEP, from: [IX + dx, 84], spread: [0, 3], angle: [a - 10, a + 10], speed: [40, 120], drag: 2.6, gravity: 12, floor: [86, 90], life: [700, 1100], draw: "density", size: [3, 7], flat: 0.7, keys: "gj", marks: [0.25, 0.6], rough: 0.25, join: "dust", fade: 0.5 }))
  const TOSS_FX = [burst({ seed: 330, n: 4, at: TOSS, from: TOSS_AT, spread: [1, 3], angle: [-150, -30], speed: [60, 120], gravity: 480, floor: [85, 90], bounce: 0.3, life: [500, 800], draw: "shard", corners: [4, 5], size: [1.4, 0], keys: "D", lit: "H", rim: "GK", lie: true, fade: 0.7 }),
    ...[180, 0].map((a, k) => burst({ seed: 334 + k, n: 4, at: TOSS, from: [TARGET.x, 84], spread: [0, 3], angle: [a - 12, a + 12], speed: [30, 70], drag: 3, gravity: 10, floor: [86, 88], life: [500, 700], draw: "density", size: [2, 5], flat: 0.55, keys: "gj", marks: [0.25, 0.6], rough: 0.2, join: "toss", fade: 0.5 })),
    ...[180, 0].map((a, k) => burst({ seed: 338 + k, n: 4, at: TOSS + 600, from: [TARGET.x + 1, 84], spread: [0, 3], angle: [a - 12, a + 12], speed: [25, 55], drag: 3, gravity: 10, floor: [86, 88], life: [420, 620], draw: "density", size: [2, 4], flat: 0.55, keys: "gj", marks: [0.25, 0.6], rough: 0.2, join: "down", fade: 0.5 }))]

  fx("stomp_floor", { ...BOX, ms: times(N, STEP) }, (c) => {
    const P = penOf()
    cracksOn(P, c.t)
    wavesOn(P, c.t, false)
    P.done(c)
  })
  fx("stomp_halo", { ...BOX, ms: times(N, STEP) }, (c) => {
    const P = penOf()
    haloOn(P, c.t)
    strokesOn(P, c.t)
    P.done(c)
  })
  fx("stomp_smear", { ...BOX, ms: times(N, STEP) }, (c) => {
    const P = penOf()
    smearOn(P, c.t)
    P.done(c)
  })
  fx("stomp_burst", { ...BOX, ms: times(N, STEP) }, (c) => {
    const P = penOf()
    impactOn(P, c.t)
    P.done(c)
  })
  fx("stomp_front", { ...BOX, ms: times(N, STEP) }, ...PUSH_DUST, ...LAND_DUST, (c) => {
    const P = penOf()
    wavesOn(P, c.t, true)
    crestOn(P, c.t)
    glintOn(P, c.t)
    arrivalsOn(P, c.t)
    P.done(c)
  })
  fx("stomp_hit", { ...BOX, ms: times(N, STEP), hits: [{ frame: LAND / STEP, freeze: LAND_HOLD, shake: { amp: 3, ms: 240 } }, { frame: TOSS / STEP, freeze: TOSS_HOLD, shake: { amp: 1, ms: 60 } }] },
    ...ROCKS, ...TOSS_FX, ...SPARKS)
  fx("stomp_light", { ...BOX, ms: times(N, STEP) }, (c) => {
    const lights = lightsAt(c.t)
    if (lights.length) c.lights(lights, { ...FEW_STEPS, falloff: 1.3, squash: 1.3 })
  })
  fx("stomp_floorlight", { ...BOX, ms: times(N, STEP) }, (c) => {
    const lights = floorAt(c.t)
    if (lights.length) c.lights(lights, { ...FEW_STEPS, falloff: 1.3, squash: 3.5 })
  })
  const GLOW = { light: "#f2b866", steps: { 1: 0.08, 2: 0.2, 3: 0.4, 4: 0.66 }, by: { pon: { gain: 1.3, add: 0.25, from: 0.2 }, S: { gain: 0.5 }, M: { gain: 1.2 }, k: { gain: 0.25 }, ruywvzmegj: { gain: 0 }, [INK]: { gain: 0.3 } } }
  const FLOOR_GLOW = { ...GLOW, light: "#ecc46c" }

  // Its GIF holds the end 200 ms
  anim("stomp", { ...STAGE, rest: 200, tracks: ["paper",
    { asset: "stomp_floorlight", ...SPOT, veil: FLOOR_GLOW },
    { asset: "stomp_floor", ...SPOT },
    { asset: "_tossed", ...SPOT },
    { asset: "stomp_smear", ...SPOT },
    { asset: "stomp_halo", ...SPOT },
    { asset: "_leaper", ...SPOT, lag: 60, as: "v", fade: 0.5, show: [SPRING + 60, SPRING + 150] },
    { asset: "_leaper", ...SPOT, lag: 30, as: "v", show: [SPRING + 30, SPRING + 150] },
    { asset: "stomp_burst", ...SPOT },
    { asset: "_leaper", ...SPOT },
    { asset: "stomp_front", ...SPOT }, { asset: "stomp_hit", ...SPOT },
    { asset: "stomp_light", ...SPOT, veil: GLOW },
  ] })
}
