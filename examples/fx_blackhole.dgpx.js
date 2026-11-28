// A black hole: a pinpoint opens over the middle of the room and grows into a near-black core with a thin bright rim and strands
// of hot gold gas sheared round it, the inner ones faster, each swallowed at the rim; space darkens and cream and gold debris
// curves in.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ a: "#06040b", c: "#1a1030" }) // the core, and its edge
pal({ D: "#4a2410", E: "#8c4c16", G: "#cc7c1e", Y: "#f2b23c", P: "#ffe08e", W: "#fffaea" }) // the gas and the rim, dark to light
pal({ n: "#3b3552", o: "#6e668c", u: "#7c7499", v: "#a49cbe", K: "#f8e6b8", T: "#d6bf98", N: "#ad8a5a" }) // pebbles and floor dust; cream debris, the pale tan it fades to; dark tan
pal({ A: "#f0cfae", B: "#cfae9c", F: "#9283b0", H: "#6c6290" }) // the room cooling after the release: wall and floor, pale gold to violet
pal({ g: "#1d1828", h: "#141020", i: "#0e0a16", j: "#08060e" }) // the dark's steps, as its picture looks alone

// it opens as a point; grows; is full and pulls; collapses; is a point; lets go; the shell's struck frame
const [OPEN, GROW, FULL, COLLAPSE, POINT, REL] = [480, 640, 2240, 3200, 4120, 4680]
const IMPACT = REL + 280
const END = 6160
// the times above are the scene's own; it plays this much earlier, so the point shows at 160 ms and the end comes as much sooner
const LEAD = 320

// ---- The scene. All it needs is in this block, so that dgpx_list names only what is above it
{
  const C = [80, 36]
  const R0 = 16
  const SQ = 0.92
  const HEAT = "DEGYPW"
  // The kit's canvas() and ranked() on typed arrays every frame shares (new arrays per frame make hole_fx build slowly)
  const CELLS = new Uint8Array(160 * 96)
  const RANKS = new Float64Array(160 * 96)
  function quickCanvas() {
    CELLS.fill(46)
    let [top, bottom, left, right] = [96, -1, 160, -1]
    const px = (x, y, key) => {
      if (x < 0 || y < 0 || x >= 160 || y >= 96) return
      CELLS[y * 160 + x] = key.charCodeAt(0)
      if (y < top) top = y
      if (y > bottom) bottom = y
      if (x < left) left = x
      if (x > right) right = x
    }
    const set = (i, x, y, key) => {
      CELLS[i] = key.charCodeAt(0)
      if (y < top) top = y
      if (y > bottom) bottom = y
      if (x < left) left = x
      if (x > right) right = x
    }
    const box = (x0, x1, y0, y1) => {
      if (y0 < top) top = y0
      if (y1 > bottom) bottom = y1
      if (x0 < left) left = x0
      if (x1 > right) right = x1
    }
    const done = (c) => {
      if (bottom < top) return
      const rows = []
      for (let y = top; y <= bottom; y++) rows.push(String.fromCharCode.apply(null, CELLS.subarray(y * 160 + left, y * 160 + right + 1)))
      c.grid(left, top, rows.join("\n"))
    }
    return { px, set, box, done }
  }
  function quickRanked() {
    const pen = quickCanvas()
    RANKS.fill(-Infinity)
    const put = (x, y, key, rank) => {
      const a = Math.round(x)
      const b = Math.round(y)
      if (a < 0 || b < 0 || a >= 160 || b >= 96) return
      const i = b * 160 + a
      if (RANKS[i] >= rank) return
      RANKS[i] = rank
      pen.set(i, a, b, key)
    }
    return { put, box: pen.box, done: pen.done }
  }

  // The core's radius: it grows slowly, throbs heavily while it pulls, and falls in faster and faster
  function radius(t) {
    if (t < GROW) return 0
    if (t < FULL) return 1 + (R0 - 1) * soft((t - GROW) / (FULL - GROW))
    if (t < COLLAPSE) return R0 * (1 + 0.05 * Math.sin((2 * Math.PI * (t - FULL)) / 680))
    const u = seg(t, COLLAPSE, POINT)
    return Math.max(0.6, R0 * (1 - u * u * u))
  }

  // The hole: gas in two broken arms winding out from the rim and strands between, each a spiral piece trailing behind its head,
  // faster as it falls in, swallowed at the rim and reborn further out at its own radius, length and pitch.
  const STRANDS = Array.from({ length: 30 }, (_, k) => ({ th: 2 * Math.PI * rand(k, 11), L: 1000 + 800 * rand(k, 12), ph: rand(k, 13), out: 6 + 22 * rand(k, 14),
    span: 0.5 + 1.1 * rand(k, 15), pitch: 2.5 + 3.5 * rand(k, 16), wide: rand(k, 17) < 0.4 }))
  // the strands in the order they go as it collapses: the last three are halfway in at its end, leaving three long arcs
  const midway = (st) => Math.abs((((POINT - 120 - GROW) / st.L + st.ph) % 1) - 0.5)
  const LAST = [...STRANDS].sort((p, q) => midway(p) - midway(q))
  const ARMS = [{ th: 0.4, span: 3.4, k: 3.4, id: 0 }, { th: 0.4 + Math.PI + 0.6, span: 2.3, k: 4.6, id: 1 }]
  const FAR = 26
  const WIDEN = 0.3 // the last strands' pitch grows along them, px per rad squared, so that their turns lie unevenly apart
  const heatAt = (r, R, s) => {
    const q = (r - R) / (FAR * s)
    return q < 0.05 ? 5 : q < 0.15 ? 4 : q < 0.32 ? 3 : q < 0.55 ? 2 : q < 0.78 ? 1 : 0
  }
  // While it collapses the gas shrinks more slowly than the core and winds in: flatter pitch
  function swirl(put, t, R) {
    const late = t >= COLLAPSE ? seg(t, COLLAPSE, POINT) : 0
    const s = late > 0 ? 1 - 0.75 * late * late : Math.min(1, R / R0)
    if (R < 2) return
    const wind = 1 - 0.6 * late
    // from 3500 a few strands 2 px thick, even, winding more than half a turn at a steady pitch
    const keep = 1 + (1 - seg01((late - 0.65) / 0.2)) + 28 * (1 - seg01((late - 0.3) / 0.22)) ** 1.5
    const tight = seg01((late - 0.3) / 0.2)
    const thin = late > 0.6
    const come = t < FULL ? seg01((R - 7) / 2.5) : 1
    const spin = t * 0.0013 + 5 * late * late
    for (const arm of ARMS) {
      const head = arm.th + spin * 1.3
      for (let j = 0; j <= arm.span * (0.4 + 0.6 * s) * (1 + 2 * late * late) * (1 - seg01((late - 0.55) / 0.25)) * come; ) {
        const r = R + 1 + arm.k * s * wind * j ** 1.25
        j += 0.8 / r
        if (rand(Math.floor(j * 3.3) + arm.id * 31, 5) < 0.22) continue
        const heat = heatAt(r, R, s) - (j > arm.span * 0.8 ? 1 : 0)
        if (heat < 0) continue
        const a = head - j
        const ux = Math.cos(a)
        const uy = Math.sin(a)
        put(C[0] + ux * r, C[1] + uy * r * SQ, HEAT[heat], heat)
        if (!thin && r < R + 9 * s && heat > 0) put(C[0] + ux * (r + 1), C[1] + uy * (r + 1) * SQ, HEAT[heat - 1], heat - 1)
      }
    }
    for (let k = 0; k < LAST.length; k++) {
      const st = LAST[k]
      const left = seg01(keep - k)
      if (rand(st.L, 19) > come || left <= 0) continue
      const cyc = (t - GROW) / st.L + st.ph
      const n = Math.floor(cyc)
      const u = cyc - n
      const rad = R + 1.2 + st.out * s * (1 - u) ** 1.2 * (1 - 0.7 * seg01((late - 0.52) / 0.14))
      const head = st.th + n * 2.4 + spin + 2.4 * u ** 1.6
      const fade = u > 0.9 ? 1 - (u - 0.9) / 0.1 : 1
      let span = st.span * fade * (0.5 + 0.5 * s) * (1 + 1.5 * late + 3 * late * late) * left
      if (tight > 0) span = Math.max(span, (3.4 + 3.4 * seg01((late - 0.72) / 0.15)) * tight * fade * left)
      const pitch = Math.max(st.pitch * s * wind, 2 * tight)
      const dim = u < 0.12 ? 2 : u < 0.24 ? 1 : 0
      for (let j = 0; j <= span; ) {
        const r = rad + pitch * j + WIDEN * tight * j * j
        const step = 0.8 / r
        if (k === 0 && late > 0.7 && j > span * 0.46 && j < span * 0.56) { j += step; continue }
        const raw = heatAt(r, R, s) - dim
        const heat = raw - (j > span * 0.7 ? 1 : 0) - (late > 0.4 && j > span * 0.35 ? 1 : 0)
        const f = j / span
        if (tight > 0.5) {
          const a = head - j
          const ux = Math.cos(a)
        const uy = Math.sin(a)
          const key = f < 0.35 ? "Y" : f < 0.55 ? "G" : f < 0.78 ? "E" : "N"
          put(C[0] + ux * r, C[1] + uy * r * SQ, key, 3)
          if (f < 0.55) put(C[0] + ux * (r + 1), C[1] + uy * (r + 1) * SQ, key, 3)
        } else if (heat >= 0) {
          const a = head - j
          const ux = Math.cos(a)
        const uy = Math.sin(a)
          put(C[0] + ux * r, C[1] + uy * r * SQ, HEAT[heat], heat)
          if (st.wide && !thin && j < span * 0.5 && heat > 0) put(C[0] + ux * (r + 1), C[1] + uy * (r + 1) * SQ, HEAT[heat - 1], heat - 1)
        }
        j += step
      }
    }
  }
  // Small and growing: one off-centre gold crescent on its lower left, thickest in its middle, turning slowly, no rim
  function crescent(put, t, R) {
    const keep = 1 - seg01((R - 8) / 1.5)
    if (keep <= 0 || R < 1.5) return
    const mid = 2.3 + t * 0.0004
    const half = 1.6 * keep
    for (let a = mid - half; a <= mid + half; a += 0.5 / (R + 3)) {
      const u = 1 - Math.abs(a - mid) / half
      const th = 0.4 + 2.4 * Math.sin((Math.PI * u) / 2) * keep
      for (let w = 0; w < th; w += 0.5) {
        const r = R + 0.6 + w + 1.2 * u
        const key = w < 1 ? (u > 0.55 ? "P" : "Y") : w < 2 ? "Y" : "G"
        put(C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r * SQ, key, 5 - Math.floor(w))
      }
    }
  }
  // Math.hypot of whole offsets up to 20 px, by (dy + 20) * 41 + dx + 20, and the core's keys as the canvas holds them
  const HYPOT = Array.from({ length: 41 * 41 }, (_, k) => Math.hypot((k % 41) - 20, Math.floor(k / 41) - 20))
  const [KA, KC, KW, KP, KY] = [..."acWPY"].map((key) => key.charCodeAt(0))
  // drawn last and above all else (ranks 60 and 59), so straight into the canvas's cells
  function core(pen, t, R) {
    const reach = Math.ceil(R + 1.5)
    const bright = 2.6 + t * 0.0006
    const flick = Math.floor(t / 80)
    const rim = R >= 2.6 && (t >= FULL || R >= 8)
    let [y0, y1, x0, x1] = [96, -1, 160, -1]
    for (let dy = -reach; dy <= reach; dy++) {
      const row = (dy + 20) * 41 + 20
      const at = (C[1] + dy) * 160 + C[0]
      let drew = false
      for (let dx = -reach; dx <= reach; dx++) {
        const d = HYPOT[row + dx]
        if (d < R - 1) CELLS[at + dx] = KA
        else if (d < R) CELLS[at + dx] = KC
        else if (d < R + 1 && rim) {
          const a = Math.atan2(dy, dx)
          if (rand(Math.floor((a + Math.PI) * 6), flick) < 0.07) continue
          const b = Math.cos(a - bright)
          CELLS[at + dx] = b > 0.3 ? KW : b > -0.4 ? KP : KY
        } else continue
        if (dx < x0) x0 = dx
        if (dx > x1) x1 = dx
        drew = true
      }
      if (drew) [y0, y1] = [Math.min(y0, C[1] + dy), C[1] + dy]
    }
    if (y1 >= 0) pen.box(C[0] + x0, C[0] + x1, y0, y1)
  }
  // Seven small angular cream debris pieces (K) from all round
  const SHAPES = [[".KKK..", "KKKKK.", ".KKKTT", "..TN.."], ["KK....", "KKKK..", ".KKKKT", "..KTT.", "...N.."],
    ["..KK.", ".KKKK", "KKKKT", "KKTT.", ".TN.."], [".KKKK", "KKKKK", "KKKT.", ".TT.."]]
    .map((rows) => rows.flatMap((row, y) => [...row].flatMap((key, x) => (key === "." ? [] : [[x - Math.floor((row.length - 1) / 2), y - Math.floor((rows.length - 1) / 2), key]]))))
  const PIECES = [[205, 60, 1700], [300, 64, 1760], [342, 38, 1960], [28, 56, 1880], [130, 46, 2000], [250, 52, 1820], [80, 58, 1900]]
    .map(([deg, r0, born], k) => ({ th: (deg * Math.PI) / 180, r0, born, turn: 0.9 + 0.5 * rand(k, 61), shape: k % SHAPES.length }))
  const TAKEN = 3500
  const pieceAt = (P, t) => {
    const p = seg(t, P.born, TAKEN)
    const r = P.r0 * (1 - p * p)
    const a = P.th + P.turn * p * p
    return [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r * SQ]
  }
  function pieces(put, t) {
    for (const P of PIECES) {
      if (t < P.born || t >= TAKEN) continue
      const [x, y] = pieceAt(P, t)
      const [bx, by] = pieceAt(P, t - 60)
      const d = Math.hypot(bx - x, by - y) || 1
      const o = Math.hypot(x - C[0], y - C[1]) || 1
      const [vx, vy] = [(bx - x) / d + (x - C[0]) / o, (by - y) / d + (y - C[1]) / o]
      const [ux, uy] = [vx / (Math.hypot(vx, vy) || 1), vy / (Math.hypot(vx, vy) || 1)]
      const fresh = t - P.born < 120
      for (let s = 3; s <= (fresh ? 3 : 8); s++) {
        const key = s < 5 ? "K" : s < 6 ? "T" : s < 8 ? "N" : "E"
        put(x + ux * s, y + uy * s, key, 6)
        if (s < 6) put(x + ux * s - uy, y + uy * s + ux, key, 6)
      }
      if (fresh) continue
      const sh = SHAPES[(P.shape + Math.floor(t / 160)) % SHAPES.length]
      for (const [dx, dy, key] of sh) put(Math.round(x) + dx, Math.round(y) + dy, key, 7)
    }
  }
  const TICKS =[[-80, 10], [-28, 9.5], [18, 10.5], [70, 9.5], [128, 10], [172, 10.5], [228, 9.5]]
  const fxAt = (t) => t - OPEN
  const CURL = 0.5
  // a point on the room's edges, by the length of each: left, top, right and the floor
  const edgeAt = (t, point, i) => {
    const q = rand(i, 71) * 400
    const v = rand(i, 72)
    const p = q < 80 ? [-1, 4 + 78 * v] : q < 240 ? [160 * v, -1] : q < 320 ? [160, 4 + 78 * v] : [160 * v, 82 + 6 * rand(i, 73)]
    // the first 16 take the left on odd births and the right on even ones, mirrored across the room where they fell on the other side
    if (i < 16 && p[0] < 80 !== (i % 2 === 1)) p[0] = 159 - p[0]
    return p
  }
  fx("hole_fx", { ...BOX, ms: times((REL - OPEN) / 40, 40), hits: [{ frame: fxAt(COLLAPSE + 520) / 40, shake: { amp: 1, ms: 360 } }] },
    // what falls in, listed first so that the core swallows it: cream and gold debris from every side curving
    emit({ seed: 31, rate: [30, 110], at: fxAt(1200), until: fxAt(2300), from: edgeAt, angle: [0, 360], speed: [2, 6], to: C, curl: CURL * 2.8, life: [1000, 1300], draw: "streak", keys: "GYKKK", fade: 0.9 }),
    emit({ seed: 32, rate: [24, 60], at: fxAt(2000), until: fxAt(3150), from: C, ring: [36, 50], angle: [0, 360], speed: [6, 14], to: C, curl: CURL * 3, life: [450, 600], draw: "streak", long: 6, keys: "YKKW", fade: 0.9 }),
    emit({ seed: 33, rate: [5, 12], at: fxAt(1400), until: fxAt(2500), from: edgeAt, angle: [0, 360], speed: [10, 25], to: C, curl: CURL * 1.2, life: [900, 1100], draw: "chunk", keys: "YKK" }),
    emit({ seed: 34, rate: [16, 40], at: fxAt(1700), until: fxAt(3150), from: C, ring: [24, 36], angle: [0, 360], speed: [4, 10], to: C, curl: CURL * 3, life: [320, 460], draw: "streak", long: 6, keys: "KKW", fade: 0.9 }),
    burst({ seed: 38, n: 22, arrive: fxAt(3560), life: [300, 440], from: C, ring: [30, 62], angle: [0, 360], speed: 0, to: C, curl: CURL * 3, draw: "streak", long: 6, keys: "YKKW", fade: 0.85 }),
    emit({ seed: 36, rate: [30, 90], at: fxAt(COLLAPSE), until: fxAt(3600), from: C, ring: [18, 38], angle: [0, 360], speed: 0, to: C, curl: CURL * 8, life: [260, 380], draw: "streak", long: 5, keys: "GYP", fade: 0.8 }),
    (c) => {
      const t = OPEN + c.t
      const pen = quickRanked()
      const put = pen.put
      if (t < GROW + 480) {
        const arm = t < GROW ? Math.min(3, Math.floor((t - OPEN) / 40)) : 3 - Math.floor((t - GROW) / 160)
        for (let d = 1; d <= arm; d++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(C[0] + dx * d, C[1] + dy * d, "PYG"[d - 1], 10 - d)
        if (t < GROW) put(C[0], C[1], Math.floor(t / 40) % 3 === 2 ? "P" : "W", 20)
      }
      if (t >= GROW && t < POINT) {
        const R = radius(t)
        swirl(put, t, R)
        pieces(put, t)
        if (t < FULL) crescent(put, t, R)
        core(pen, t, R)
      }
      if (t >= POINT) {
        // the point it has become, holding still: a white 5 px core with short gold ticks closing in slowly
        const f = Math.floor(t / 40)
        const u = (t - POINT) / (REL - POINT)
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy < 6) put(C[0] + dx, C[1] + dy, f % 4 === 3 && dx * dx + dy * dy > 2 ? "P" : "W", 20)
        for (const [deg, far] of TICKS) {
          const [ux, uy] = dirOf(deg)
          const r = far - 2.5 * soft(u)
          put(C[0] + ux * r, C[1] + uy * r, "G", 8)
          put(C[0] + ux * (r - 1), C[1] + uy * (r - 1), "Y", 9)
          put(C[0] + ux * (r - 2), C[1] + uy * (r - 2), "P", 10)
        }
      }
      pen.done(c)
    })

  // The dark round it, a mix veil: round it while it pulls, then over the whole room, slowly from 3000 ms
  const DIM = 3000
  fx("dark_fx", { ...BOX, ms: times((REL - OPEN) / 40 + 1, 40) }, (c) => {
    const t = OPEN + c.t
    if (t >= REL) return
    const R = radius(t)
    const list = []
    if (t < POINT) list.push([C[0], C[1], 0.84 * Math.min(1, R / R0) + (t < GROW ? 0.12 : 0), 18 + 2.4 * Math.max(R, t >= COLLAPSE ? R0 : 0)])
    else list.push([C[0], C[1], 0.84, 34])
    const whole = 0.5 * soft((t - DIM) / (POINT - DIM)) + 0.08 * seg(t, POINT, REL)
    if (whole > 0.02) list.push([80, 48, whole, 400, 0.001])
    c.lights(list, { keys: "ghij", marks: [0.12, 0.3, 0.5, 0.7], band: 0.14, falloff: 0.9, squash: 1.2 })
  })
  const DARK = { mix: "#04020a", steps: { g: 0.22, h: 0.4, i: 0.58, j: 0.76 } }

  // The light: a gold spark as it opens; round the point after the release
  fx("light_fx", { ...BOX, ms: times((REL - LEAD + 1440) / 40, 40) }, (c) => {
    const t = c.t + LEAD
    const list = []
    if (t >= OPEN && t < 1100) list.push([C[0], C[1], 0.5 * (t < 600 ? seg01((t - OPEN) / 80) : 1 - seg01((t - 600) / 500)), 22])
    if (t >= REL && t < IMPACT + 40) {
      const dt = t - REL
      list.push([C[0], C[1], (dt < 280 ? 0.8 : 0.8 * Math.exp(-(dt - 280) / 400)) * (1 - seg01((dt - 1100) / 450)), 44])
    }
    const lit = list.filter((l) => l[2] > 0.02)
    if (lit.length) c.lights(lit, { ...LIGHT_STEPS, falloff: 1.2 })
  })
  const GLOWS = "acDEGYPWnouvKTNABFH"

  // The release. The whole room white for a frame
  const COOL = [["W", "W"], ["P", "P"], ["P", "P"], ["A", "B"], ["A", "B"], ["F", "H"], ["F", "H"], [".", "."]]
  fx("flash_fx", { ...BOX, ms: times(COOL.length, 40) }, (c) => {
    const [wall, floor] = COOL[c.frame]
    if (wall === ".") return
    const pen = canvas()
    for (let y = 0; y < 96; y++) for (let x = 0; x < 160; x++) pen.px(x, y, y < 78 ? wall : floor)
    pen.done(c)
  })

  // A filled shock shell 5-6 px thick in two tiers, cream inside and gold outside, broken in four short gaps, rolling out past
  // the walls, its inside lit pale gold in dither as it strikes
  const GAPS = [[0.5, 3], [2.0, 2], [3.5, 3.5], [5.1, 2.5]] // where the shell is broken, and how many px
  // The shell's radius dt after the release: 53.5 px on its struck frame, then it speeds up past the walls
  const REACH = 53.5
  const shellR = (dt) => {
    const hit = IMPACT - REL
    return 6 + ((REACH - 6) / hit) * dt + (dt > hit ? 0.0005 * (dt - hit) ** 2 : 0)
  }
  // a ragged edge, -1 to 1 round the angle a: a few lobes and a step jitter of its own per seed
  const PHASES = {}
  const wobble = (a, seed) => {
    const ph = PHASES[seed] || (PHASES[seed] = [6.28 * rand(seed, 1), 6.28 * rand(seed, 2)])
    return 0.5 * Math.sin(3 * a + ph[0]) + 0.3 * Math.sin(5 * a + ph[1]) + 0.2 * (2 * rand(Math.floor((a + Math.PI) * 4.5), seed) - 1)
  }
  // a fireball, white inside, its edge ragged and gold, 1-3 px; the rays stop at its edge
  const ballEdge = (a, r) => r - 1 + 0.11 * r * wobble(a, 27)
  const ballGold = (a) => 1 + Math.floor(2.99 * rand(Math.floor((a + Math.PI) * 5), 28))
  // the struck frame: an irregular white mass bleeding out through ragged tiers, cream, pale gold, gold; wedges of very different
  // widths and lengths, the four longest out to the rim (0)
  const TIER = (a) => [23 + 2.5 * wobble(a, 21), 26.5 + 2.5 * wobble(a, 22), 32 + 3 * wobble(a, 23)]
  const coreR = (a) => 15 + 1.5 * wobble(a, 24)
  const CORE_GOLD = [[0.4, 1.05], [2.9, 3.35], [4.9, 5.3]]
  const coreEdge = (a) => {
    const u = a < 0 ? a + 2 * Math.PI : a
    return CORE_GOLD.some(([lo, hi]) => u > lo && u < hi) ? 1 : 0
  }
  // graded in three bands out from the gold tier, gold 75%, pale gold 50%, cream 25%, each edge wobbling
  const BANDS = (a) => [37.5 + 2.5 * wobble(a, 31), 43.5 + 2.5 * wobble(a, 32), 5 + wobble(a, 33)]
  const STRUCK_GAPS = [[1.36, 12], [2.25, 8], [3.84, 12]]
  // three long bright bands without an edge line, 7-8 px at the root, running past the ring off the room, two of them broken (angle,
  // root half width, [gap from, to]); the rest stubs ending a few px past the gold tier (angle, root half width, px past it)
  const LONG_BANDS = [[-140, 3.6, [38, 42]], [78, 3.2, null], [22, 3.8, [35, 39]]]
  const STUBS = [[-175, 2.6, 5], [-95, 2.2, 7], [-45, 2.8, 4], [-8, 2.4, 6], [50, 2.6, 7], [104, 2.2, 3]]
  // (dx, dy from the middle, size; two of the far ones on the left turned to the right, so that both sides take some)
  const LUMPS = [[-3, 3, 2.5], [4, -3, 1.6], [1, 7, 2], [-54, -10, 4.5], [70, -12, 3], [-38, 6, 5.5], [72, -30, 2], [-46, -22, 3.5],
    [-26, 18, 2], [-26, 30, 2.5], [-64, -26, 2.5], [22, -16, 3], [26, 10, 4], [13, 22, 2], [8, -25, 2.5], [31, -3, 1.6]]
    .map(([dx, dy, r], k) => ({ dx, dy, r: r <= 2.4 ? r : 2.4 + 0.33 * (r - 2.4), go: 560 + 300 * rand(k, 91), fade: 700 + 300 * rand(k, 92) }))
  // the outer ones (50 px out and more) keep drifting outward after the struck frame, slowing, and stop 2 px short of the walls,
  // faded by then
  const DRIFT = [0.035, 1200, 320]
  const drift = (dt) => (dt <= DRIFT[2] ? 0 : DRIFT[0] * DRIFT[1] * (1 - Math.exp(-(dt - DRIFT[2]) / DRIFT[1])))
  for (const L of LUMPS) {
    L.d = Math.hypot(L.dx, L.dy)
    L.wall = 0
    if (L.d < 50) continue
    const [ux, uy, x, y] = [L.dx / L.d, L.dy / L.d, C[0] + L.dx, C[1] + L.dy]
    const room = Math.min(ux > 0 ? (157 - x) / ux : (x - 2) / -ux, uy > 0 ? (93 - y) / uy : (y - 2) / -uy)
    const cap = room - ((L.r < 2 ? 0 : L.r < 2.6 ? 1 : 2) + 1.5)
    if (cap < 8) { L.fade = DRIFT[2]; continue }
    L.wall = cap
    let stop = DRIFT[2]
    while (stop < 3000 && out(stop / L.go) * L.d + drift(stop) < L.d + cap) stop += 10
    L.fade = Math.max(DRIFT[2], Math.min(L.fade, stop - 380))
  }
  // angular pieces like those it swallowed, 3-5 px
  const DUST_SHAPES = [
    [[0, 0, "B"], [1, 0, "B"], [2, 0, "B"], [0, 1, "B"], [1, 1, "E"], [0, 2, "E"]],
    [[0, 0, "B"], [1, 0, "B"], [0, 1, "B"], [1, 1, "B"], [2, 1, "B"], [3, 1, "E"], [2, 2, "E"], [3, 2, "E"]],
    [[0, 0, "B"], [1, 0, "B"], [2, 0, "B"], [1, 1, "B"], [2, 1, "B"], [3, 1, "B"], [4, 1, "B"], [3, 2, "E"], [4, 2, "E"], [5, 2, "E"]]]
    .map((sh) => {
      const [mx, my] = [Math.max(...sh.map((p) => p[0])) / 2, Math.max(...sh.map((p) => p[1])) / 2]
      return sh.map(([x, y, k]) => [x - mx, y - my, k]).sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]))
    })
  function lumps(pen, dt, disc) {
    const gold = dt < 320
    for (let k = 0; k < LUMPS.length; k++) {
      const L = LUMPS[k]
      const gone = seg01((dt - L.fade) / 380)
      if (gone >= 1) continue
      const m = L.wall > 0 ? Math.min(out(dt / L.go) + drift(dt) / L.d, 1 + L.wall / L.d) : out(dt / L.go)
      const [x, y] = [C[0] + L.dx * m, C[1] + L.dy * m]
      const size = L.r < 2 ? 0 : L.r < 2.6 ? 1 : 2
      const shape = DUST_SHAPES[size]
      const half = size + 1.5
      const [px, py] = [Math.round(x), Math.round(y)]
      const keep = 1 - gone
      const n = Math.ceil(shape.length * keep)
      const flip = k % 2 ? -1 : 1
      const tan = seg01((dt - L.fade + 200) / 260)
      const o = Math.hypot(x - C[0], y - C[1])
      const [ux, uy] = o > 1 ? [(C[0] - x) / o, (C[1] - y) / o] : [-L.dx / Math.hypot(L.dx, L.dy), -L.dy / Math.hypot(L.dx, L.dy)]
      const tail = Math.max(1, Math.round((5 - 3.5 * seg01((dt - 330) / 420)) * keep))
      for (let s = 1; s <= tail; s++) {
        const [a, b] = [Math.round(px + ux * (half + s - 0.5)), Math.round(py + uy * (half + s - 0.5))]
        if (fits(a, b)) pen.px(a, b, s < 3 ? "T" : "N")
      }
      for (let q = 0; q < n; q++) {
        const [dx, dy, part] = shape[q]
        const [a, b] = [Math.round(px + flip * dx), Math.round(py + dy)]
        if (!fits(a, b)) continue
        const onDisc = disc > 0 && Math.hypot(a - C[0], b - C[1]) < disc
        let key = tan > 0.5 ? "T" : "K"
        if (part === "E") key = gold && !onDisc ? "Y" : "T"
        else if (dy < 0 && dt < 300 && !onDisc) key = "W"
        pen.px(a, b, key)
      }
    }
  }
  fx("shell_fx", { ...BOX, ms: times(1400 / 40, 40) },
    burst({ seed: 43, n: 26, at: 0, from: C, spread: [3, 3], angle: [0, 360], speed: [40, 110], drag: 1.8, gravity: 50, floor: [84, 92], bounce: 0.3, life: [800, 1200], draw: "chunk", keys: "TTTN", fade: 0.6 }),
    (c) => {
      const dt = c.t
      const hit = IMPACT - REL
      const r = shellR(dt)
      const pen = quickCanvas()
      const ball = dt >= 40 && dt < hit
      if (ball) {
        for (let y = Math.floor(C[1] - r - 3); y <= C[1] + r + 3; y++) for (let x = Math.floor(C[0] - r - 3); x <= C[0] + r + 3; x++) {
          if (!fits(x, y)) continue
          const d = Math.hypot(x - C[0], y - C[1])
          // past the edge's widest, or well inside its narrowest less the gold and pale (a wobble is under 1 either way)
          if (d >= r - 1 + 0.11 * r + 0.01) continue
          if (d < r - 5.01 - 0.11 * r) { pen.px(x, y, "W"); continue }
          const a = Math.atan2(y - C[1], x - C[0])
          const e = ballEdge(a, r)
          if (d >= e) continue
          const g = ballGold(a)
          pen.px(x, y, d >= e - g ? "Y" : d >= e - g - 1 && rand(Math.floor((a + Math.PI) * 7), 29) < 0.5 ? "P" : "W")
        }
      }
      const struck = dt >= hit && dt < hit + 40
      const after = dt >= hit + 40 && dt < hit + 80
      const tiers = new Map()
      const tierAt = (x, y) => {
        const id = y * 160 + x
        let got = tiers.get(id)
        if (!got) tiers.set(id, (got = TIER(Math.atan2(y - C[1], x - C[0]))))
        return got
      }
      if (struck) {
        const far = r + 7
        for (let y = Math.floor(C[1] - far); y <= C[1] + far; y++) for (let x = Math.floor(C[0] - far); x <= C[0] + far; x++) {
          if (!fits(x, y)) continue
          const dd = Math.hypot(x - C[0], y - C[1])
          // past the spill's widest (r + 5 + a wobble under 1) and the 50% band's (under 46) nothing is drawn
          if (dd >= Math.max(r + 6, 46)) continue
          const [rK, rP, rY] = tierAt(x, y)
          const top = Math.max(rY, rP + 4)
          if (dd < top) {
            pen.px(x, y, dd < rK ? "K" : dd < rP ? "P" : "Y")
            continue
          }
          const [b75, b50, spill] = BANDS(Math.atan2(y - C[1], x - C[0]))
          if (dd < b75) { if (ditherAt(x, y) < 0.75) pen.px(x, y, "Y") }
          else if (dd < b50) { if (ditherAt(x, y) < 0.5) pen.px(x, y, "P") }
          else if (dd < r + spill && ditherAt(x, y) < 0.25) pen.px(x, y, "K")
        }
      }
      if (after) {
        const ri = r - 5
        for (let y = Math.floor(C[1] - ri); y <= C[1] + ri; y++) for (let x = Math.floor(C[0] - ri); x <= C[0] + ri; x++) {
          const d = Math.hypot(x - C[0], y - C[1]) / ri
          if (d >= 1) continue
          const fromRim = ri - d * ri
          // the next frame: emptied from the middle into a ring, a band 7 px inside the rim, denser by the rim
          if (fromRim < 3.5 ? ditherAt(x, y) < 0.5 : fromRim < 7 && ditherAt(x, y) < 0.25) pen.px(x, y, "P")
        }
      }
      lumps(pen, dt, struck ? 35 : 0)
      // the struck frame: a white core in its middle, and wedges bleeding out of the tiers, pale gold with gold sides
      if (struck) {
        for (const [deg, root, past] of STUBS) {
          const [ux, uy] = dirOf(deg)
          const [, tP, tY] = TIER((deg * Math.PI) / 180)
          const d1 = Math.max(tY, tP + 4) + past
          for (let d = 20; d <= d1; d += 0.5) {
            const half = root * (1 - (d - 20) / (d1 - 20)) ** 0.4 + 0.6
            for (let w = -half; w <= half; w += 0.5) {
              const [x, y] = [Math.round(C[0] + ux * d - uy * w), Math.round(C[1] + uy * d + ux * w)]
              if (!fits(x, y)) continue
              const dd = Math.hypot(x - C[0], y - C[1])
              const [rK, rP, rY] = tierAt(x, y)
              if (dd < rK) continue
              pen.px(x, y, dd < rP ? "K" : dd < Math.max(rY, rP + 4) ? "P" : "Y")
            }
          }
        }
        for (let y = -18; y <= 18; y++) for (let x = -18; x <= 18; x++) {
          const d = Math.hypot(x, y)
          const a = Math.atan2(y, x)
          const rw = coreR(a)
          if (d < rw) pen.px(C[0] + x, C[1] + y, "W")
          else if (d < rw + coreEdge(a)) pen.px(C[0] + x, C[1] + y, "Y")
        }
      }
      const keys = dt < 460 ? "YYKKK" : "GYKKK"
      for (let a = 0; a < 2 * Math.PI && r <= 175 && !ball; a += 0.6 / r) {
        const ux = Math.cos(a)
        const uy = Math.sin(a)
        if (!fits(Math.round(C[0] + ux * r), Math.round(C[1] + uy * r)) && !fits(Math.round(C[0] + ux * (r - 6)), Math.round(C[1] + uy * (r - 6)))) continue
        if (GAPS.some(([g, px]) => Math.abs(a - g) < px / r)) continue
        if (struck && STRUCK_GAPS.some(([g, px]) => Math.abs(a - g) < px / 2 / r)) continue
        const fat = rand(Math.floor(a * 5), 81) < 0.4 ? 1 : 0
        for (let w = 0; w < keys.length + fat; w++) {
          const [x, y] = [Math.round(C[0] + ux * (r - w)), Math.round(C[1] + uy * (r - w))]
          if (fits(x, y)) pen.px(x, y, keys[Math.min(w, keys.length - 1)])
        }
      }
      if (struck) {
        for (const [deg, root, gap] of LONG_BANDS) {
          const [ux, uy] = dirOf(deg)
          for (let d = 14; d <= 175; d += 0.5) {
            if (gap && d > gap[0] && d < gap[1]) continue
            const half = Math.max(1.2, root - 0.04 * (d - 14))
            for (let w = -half; w <= half; w += 0.5) {
              const [x, y] = [Math.round(C[0] + ux * d - uy * w), Math.round(C[1] + uy * d + ux * w)]
              if (!fits(x, y)) continue
              const dd = Math.hypot(x - C[0], y - C[1])
              const [, rP, rY] = tierAt(x, y)
              pen.px(x, y, dd < Math.max(rY, rP + 4) ? "W" : dd < r - 5 ? "K" : "P")
            }
          }
        }
      }
      pen.done(c)
    })

  // In front: an unoutlined white core at the point
  const RAYS = [[200, 96, 5], [262, 49, 3.5], [318, 67, 4.5], [22, 104, 3], [104, 69, 4]] // angle, length (about 1.1-1.35 times the way to the wall), half width at the root
  const RANK = { D: 0, E: 1, G: 2, Y: 3, P: 4, W: 5 }
  function ray(put, deg, long, root, from, onWhite) {
    const [ux, uy] = dirOf(deg)
    for (let d = Math.max(4, from * long); d <= long; d += 0.5) {
      const u = d / long
      const half = root * (1 - 0.85 * u) + 0.3
      for (let w = -half; w <= half; w += 0.5) put(C[0] + ux * d - uy * w, C[1] + uy * d + ux * w, u > 0.9 ? "Y" : onWhite || u > 0.75 || Math.abs(w) > half - 1 ? "P" : "W")
    }
  }
  fx("release_fx", { ...BOX, ms: times(1480 / 40, 40), hits: [{ frame: 0, freeze: 90 }, { frame: (IMPACT - REL) / 40, freeze: 180, shake: { amp: 4, ms: 480 } }] },
    burst({ seed: 41, n: 44, at: 0, from: C, spread: [4, 4], angle: [0, 360], speed: [25, 100], drag: 1.4, life: [900, 1500], draw: "dot", keys: "WKKKT", fade: 0.55 }),
    (c) => {
      const dt = c.t
      const cells = new Map()
      const put = (x, y, key) => {
        const a = Math.round(x)
        const b = Math.round(y)
        if (!fits(a, b)) return
        const id = b * 160 + a
        const was = cells.get(id)
        if (was === undefined || RANK[was] < RANK[key]) cells.set(id, key)
      }
      if (dt < 320) {
        const grow = out(dt / 80)
        const thin = 1 - seg01((dt - 120) / 200)
        const sr = shellR(dt)
        const outside = dt >= 40 && dt < IMPACT - REL
          ? (x, y, key) => { const a = Math.atan2(y - C[1], x - C[0]); if (Math.hypot(x - C[0], y - C[1]) >= ballEdge(a, sr) - ballGold(a)) put(x, y, key) }
          : put
        for (const [deg, long, root] of RAYS) ray(outside, deg, long * (0.85 + 0.15 * grow), root * thin, seg01((dt - 160) / 160), dt < 40)
        const r = 6.5 * (1 - seg01(dt / 320)) ** 0.8
        if (r > 0.5) discOn({ px: (x, y) => put(x, y, "W") }, C[0], C[1], r, "W")
      } else if (dt < 900 && Math.floor(dt / 40) % 3 !== 2) {
        put(C[0], C[1], dt < 600 ? "W" : "Y")
      }
      const pen = quickCanvas()
      for (const [id, key] of cells) pen.px(id % 160, Math.floor(id / 160), key)
      pen.done(c)
    })

  anim("blackhole", { ...STAGE, tracks: [{ asset: "room", until: END - LEAD }, { asset: "flash_fx", ...SPOT, at: REL - LEAD },
    { asset: "shell_fx", ...SPOT, at: REL - LEAD }, { asset: "dark_fx", ...SPOT, at: OPEN - LEAD, veil: DARK },
    { asset: "light_fx", ...SPOT, veil: lightOf("#ffd070", GLOWS) }, { asset: "hole_fx", ...SPOT, at: OPEN - LEAD },
    { asset: "release_fx", ...SPOT, at: REL - LEAD }] })
}
