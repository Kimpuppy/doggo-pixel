// An eight-trigram formation: a brush draws a ring and eight trigrams round the other man, they stand up in gold and turn to ink, and
// ink lines and arcs bind him through two pulls and three heaves before the lines snap and he staggers free. On the paper room.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ y: "#a86a12", w: "#f2c24e", g: "#f6dc94", z: "#fff7e0" }) // the trigrams of light: deep gold, mid gold, pale gold, near white as they go

const CASTER = { x: 42, y: 84 }
const TARGET = { x: 112, y: 84 }
// The formation on the floor round him: a flat ring with its trigrams standing on it
const RING = { x: 112, y: 85.5, rx: 38, ry: 5.5 }

// The timing (ms): stamp CAST, brush to the ring by RING_FROM and round it by RING_TO, a trigram every TRI_STEP from TRI_FROM, close at
// CLOSE, light runs RUN, ink at INKED, pulls at each TIGHT, heaves at each HEAVE (1 toward his front), held to HOLD_TO, gone by GONE.
// Every action is slow: big shapes move about 6 px a frame or less.
const LEAD = 120
const CAST = 330
const FROM = 300
const RING_FROM = 520
const RING_TO = 1240
const TRI_FROM = 1290
const TRI_STEP = 85
const CLOSE = 2040
const RUN = 400
const INKED = CLOSE + 600
// The trigrams of light melt into drops that land on their trigrams DROP ms after INKED, and the ink rises from there
const DROP = 230
// All the lines are tied by BOUND; he is held to HOLD_TO, nearly two seconds; the formation fades off the floor by GONE
const BOUND = INKED + 570
const TIGHT = [BOUND + 150, BOUND + 1190]
const HEAVES = [[BOUND + 380, 1, 1], [BOUND + 820, -1, 1], [BOUND + 1400, 1, 0.8]]
const HOLD_TO = BOUND + 1780
const GONE = HOLD_TO + 1250

{
  const rad = (a) => (a * Math.PI) / 180

  // He stamps and points two fingers at the floor, guides the brush, snaps up as the formation closes, and hauls the raised hand down
  // at each pull
  const STAMP = { down: 3, lean: 2, shift: 2, nearFoot: 22, farFoot: 5, nearHand: [10, 7], farHand: [-1, 1] }
  const UP = { down: 2.4, lean: 1, shift: 2, nearFoot: 22, farFoot: 5, nearHand: [7, -4], farHand: [-2, 2] }
  const PULL = { ...UP, down: 3.2, lean: 2.6, nearHand: [8, 9] }
  const CASTER_KEYS = [...idleLead([0, 60]), [LEAD, idleHow(LEAD)], [CAST - 120, { down: 1.5, lean: -1, nearHand: [4, 3], farHand: [-3, 6], nearFoot: 17, nearLift: 3 }],
    [CAST, STAMP], [RING_FROM + 300, { ...STAMP, nearHand: [11, 6] }], [TRI_FROM + 400, { ...STAMP, down: 3.2, nearHand: [10, 7.5] }],
    [CLOSE - 90, { ...STAMP, down: 3.4, nearHand: [9, 8.5] }], [CLOSE, UP], [INKED, { ...UP, nearHand: [7, -3.5] }],
    ...TIGHT.flatMap((t) => [[t - 150, UP], [t - 60, { ...UP, down: 2.2, nearHand: [7.5, -6] }], [t, PULL], [t + 300, { ...PULL, nearHand: [8.5, 8] }]]),
    [HOLD_TO, PULL], [HOLD_TO + 260, { down: 1.6, lean: 0.5, shift: 1, nearFoot: 19, farFoot: 6, nearHand: [7, 5] }],
    [HOLD_TO + 520, { down: 0.6, nearFoot: 16, farFoot: 8, nearLift: 1.2 }], [HOLD_TO + 780, {}], [GONE + 30, {}]]
  const CASTER_DONE = moves("_cast", CASTER_KEYS, { step: 30 })
  const casterAt = motion(CASTER_KEYS)
  const FOOT = inRoomAt(CASTER, casterAt(CAST + 30).near.toe)

  // The other man: jolted upright and pinned as it closes, dropped 3 px by each pull, thrown and dragged back by each heave, then staggers free
  const PINNED = { nearHand: [3, 10.5], farHand: [-1, 10.5], farFoot: 7, nearFoot: 16 }
  const low = (down, lean = 0, more = {}) => ({ ...PINNED, down, lean, ...more })
  const heave = ([t, way, much], b) => [[t - 60, low(b)], [t + 20, low(b + 0.6 * much, -1.8 * way * much)],
    [t + 110, low(b - 3.5 * much, 8 * way * much, { shift: 3.5 * way * much })], [t + 200, low(b - 3 * much, 7.5 * way * much, { shift: 3.2 * way * much })],
    [t + 280, low(b + 1.6 * much, -4 * way * much, { shift: -2 * way * much })], [t + 360, low(b)]]
  const BASE_KEYS = [...idleLead([0, 60]), [LEAD, idleHow(LEAD)], [CLOSE - 30, idleHow(CLOSE - 30)],
    [CLOSE, { lean: -2.5, chest: -0.5, nearHand: [2.5, 11.5], farHand: [-1.5, 11.5] }], [CLOSE + 180, low(1, -1)],
    [INKED + 420, low(1.2, -0.6)], [INKED + 510, low(2.6, 1, { chest: 0.6 })], [INKED + 650, low(2.4, -0.4)],
    [TIGHT[0], low(2.4)], [TIGHT[0] + 30, low(5.4, -0.6, { chest: 0.5 })], [TIGHT[0] + 150, low(5.1)],
    ...heave(HEAVES[0], 5), ...heave(HEAVES[1], 5),
    [TIGHT[1], low(5)], [TIGHT[1] + 30, low(6.8, -0.4, { chest: 0.6 })], [TIGHT[1] + 130, low(6.1)],
    ...heave(HEAVES[2], 5.8), [HOLD_TO + 380, low(6)],
    [HOLD_TO + 560, { down: 1.6, lean: -2.5, shift: -1.5, nearHand: [7, 5], farHand: [-4, 7], farFoot: 7, nearFoot: 14 }],
    [HOLD_TO + 760, { down: 2, lean: 1, nearHand: [6, 8], farHand: [-5, 9] }], [HOLD_TO + 940, {}], [GONE + 30, {}]]
  // while bound he strains: a pose on the way between keys every 60 ms, trembling about a px
  const lerpHow = (a, b, u) => {
    const out = {}
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const [x, y] = [a[k], b[k]]
      if (Array.isArray(x) || Array.isArray(y)) {
        const [p, q] = [x || y, y || x]
        out[k] = p.map((v, j) => v + (q[j] - v) * u)
      } else out[k] = (x || 0) + ((y || 0) - (x || 0)) * u
    }
    return out
  }
  const strained = (keys, from, to) => keys.flatMap((k, i) => {
    const next = keys[i + 1]
    if (!next || k[0] < from || next[0] > to) return [k]
    const more = []
    for (let t = k[0] + 60; t <= next[0] - 30; t += 60) {
      const h = lerpHow(k[1], next[1], (t - k[0]) / (next[0] - k[0]))
      more.push([t, { ...h, shift: (h.shift || 0) + 0.6 * Math.sin((2 * Math.PI * t) / 180), down: (h.down || 0) + 0.4 * Math.sin((2 * Math.PI * t) / 250 + 1) }])
    }
    return [k, ...more]
  })
  const TARGET_KEYS = strained(BASE_KEYS, TIGHT[0] + 150, HOLD_TO + 380)
  const TARGET_DONE = moves("_held", TARGET_KEYS, { step: 30, chestFirst: true, face: -1 })
  const targetAt = motion(TARGET_KEYS, { face: -1, chestFirst: true })
  const TOTAL = Math.max(CASTER_DONE, TARGET_DONE, GONE) + 60

  // A point on the ring at angle a in degrees: 0 the near middle, 90 its right end, 180 behind him, 270 its left end
  const ringAt = (a) => [RING.x + RING.rx * Math.sin(rad(a)), RING.y + RING.ry * Math.cos(rad(a))]
  // by length, not angle: the ring is 7 times wider than tall, so the brush and light go at an even pace
  const RING_LEN = (() => {
    const cum = [0]
    for (let d = 1; d <= 370; d++) {
      const [a, b] = [ringAt(270 + d - 1), ringAt(270 + d)]
      cum.push(cum[d - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]))
    }
    return cum
  })()
  const lenAt = (d, over = 360) => {
    const i = Math.max(0, Math.min(369, Math.floor(d)))
    return (RING_LEN[i] + (RING_LEN[i + 1] - RING_LEN[i]) * (d - i)) / RING_LEN[over]
  }
  const angleAt = (u, over = 370) => {
    const want = u * RING_LEN[over]
    let i = 0
    while (i < over && RING_LEN[i + 1] < want) i++
    return i + (want - RING_LEN[i]) / Math.max(1e-6, RING_LEN[i + 1] - RING_LEN[i])
  }
  const roundOf = (a) => lenAt((((a - 270) % 360) + 360) % 360)
  // The eight trigrams in the order pressed (1 a whole line, 0 a broken one); those behind him are thinner with distance, each 3 px clear of the bottom edge
  const TRIGRAMS = [[270, [0, 1, 0]], [315, [0, 1, 1]], [0, [1, 1, 1]], [45, [1, 1, 0]], [90, [1, 0, 1]], [135, [1, 0, 0]], [180, [0, 0, 0]], [225, [0, 0, 1]]]
    .map(([a, lines], k) => {
      const [x, y] = ringAt(a)
      const far = Math.cos(rad(a)) < -0.5
      const [th, gap, long] = far ? [1, 1, 8] : [2, 1, a === 0 ? 10 : 9]
      const tall = th * 3 + gap * 2
      const top = Math.min(92 - tall + 1, Math.round(y - tall / 2) + (far ? -1 : 1))
      const x0 = Math.round(x - long / 2)
      const at = TRI_FROM + k * TRI_STEP
      const bars = lines.map((whole, j) => {
        const cut = Math.floor(long * 0.33)
        const parts = whole ? [[x0, x0 + long - 1]] : [[x0, x0 + cut - 1], [x0 + long - cut, x0 + long - 1]]
        return { at: at + j * 30, parts, row: far ? top + (2 - j) * (th + gap) : top + j * (th + gap), th }
      })
      return { a, k, x, y, mid: Math.round(y), far, at, lines, long, box: [x0 - 2, top - 1, x0 + long + 1, top + tall], bars }
    })
  // Where the ring is left out: the boxes of the trigrams laid so far
  const MASKS = TRIGRAMS.map((_, n) => {
    const m = new Uint8Array(160 * 96)
    for (const g of TRIGRAMS.slice(0, n + 1)) for (let y = g.box[1]; y <= g.box[3]; y++) for (let x = g.box[0]; x <= g.box[2]; x++) if (x >= 0 && x < 160 && y >= 0 && y < 96) m[y * 160 + x] = 1
    return m
  })
  const laidBy = (t) => TRIGRAMS.filter((g) => t >= g.at).length

  // The ring, laid from its left end near side first and back behind him
  const RING_PATH = pathOf(Array.from({ length: 97 }, (_, i) => ringAt(270 + (370 * i) / 96)))
  const LINE_PATH = pathOf([[FOOT[0] + 2, 85], [(FOOT[0] + RING.x - RING.rx) / 2, 85.6], [RING.x - RING.rx, RING.y]])

  // A stroke's px, drawn once with how far along and across each is, then laid to `head`, swayed from its foot, and dried a step paler at a time
  // in patches from its far end with `along`; darker lays it that many steps darker
  const KEPT = new Map()
  const kept = (name, draw, alongOf) => {
    if (KEPT.has(name)) return KEPT.get(name)
    const darkest = new Map()
    draw({ px: (x, y, key) => {
      const a = Math.round(x)
      const b = Math.round(y)
      const k = INK.indexOf(key)
      if (a < 0 || b < 0 || a >= 160 || b >= 96) return
      const was = darkest.get(b * 160 + a)
      if (was === undefined || k < was) darkest.set(b * 160 + a, k)
    } })
    const rec = []
    for (const [i, k] of darkest) {
      const [s, d] = alongOf(i % 160, Math.floor(i / 160))
      rec.push(i % 160, Math.floor(i / 160), k, FIBRE[i], s, d)
    }
    KEPT.set(name, rec)
    return rec
  }
  const nearestOn = (path) => (x, y) => {
    let best = Infinity
    let s = 0
    for (const p of path) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2
      if (d < best) {
        best = d
        s = p.s
      }
    }
    return [s, Math.sqrt(best)]
  }
  const putDown = (pen, rec, { head = 1, point, sway = 0, age = 0, along = 0, darker = 0, mask, dx = 0, dy = 0, key, below, even = false }) => {
    const tip = point && head < 1 ? head - 5 / point.long : 2
    for (let i = 0; i < rec.length; i += 6) {
      const s = rec[i + 4]
      if (s > head || (s > tip && rec[i + 5] > (point.wide / 2) * (0.25 + ((head - s) * point.long) / 5) + 0.5) || (mask && mask[rec[i + 1] * 160 + rec[i]])) continue
      let k = rec[i + 2] - darker
      if (age > 0) {
        const a = along > 0 ? seg01(age * (1 + along) - along * (1 - s)) : age
        if (a >= 0.9 || (!even && rec[i + 3] < a * 1.3 - 0.15)) continue
        k += Math.floor(a * 5)
      }
      if (below && rec[i + 1] > below) k++
      if (k < 6) pen.px((sway ? rec[i] + Math.round(sway * s) : rec[i]) + dx, rec[i + 1] + dy, key || INK[k < 0 ? 0 : k])
    }
  }

  // The floor: the line from his foot, the ring, then the trigrams over it; strokes a step darker at the close, then all dries off the floor
  const LINE_X = [LINE_PATH[0].x, LINE_PATH[LINE_PATH.length - 1].x]
  const LINE = kept("line", (p) => brushOn(p, LINE_PATH, { wide: brushWidth(1.6, 1.2, 0.8), dry: 0.55, seed: 3, tone: 1 }), (x) => [seg01((x - LINE_X[0]) / (LINE_X[1] - LINE_X[0])), 0])
  const RING_INK = kept("ring", (p) => brushOn(p, RING_PATH, { wide: brushWidth(1.6, 1.2, 0.97), dry: 0.6, seed: 5, tone: 1 }),
    (x, y) => [((((Math.atan2((x - RING.x) / RING.rx, (y - RING.y) / RING.ry) * 180) / Math.PI - 270) % 360) + 360) % 360 / 370, 0])
  // A trigram's line: dark ink rows running dry over the last quarter, a px wider and darkest on the frame it is pressed
  const barOn = (p, parts, row, th, pressed) => {
    for (const [x0, x1] of parts) for (let x = x0 - (pressed ? 1 : 0); x <= x1 + (pressed ? 1 : 0); x++) {
      const u = (x - x0) / Math.max(1, x1 - x0)
      if (!pressed && u > 0.75 && FIBRE[row * 160 + x] < (u - 0.75) * 1.8) continue
      for (let r = 0; r < th; r++) p.px(x, row + r, pressed || u < 0.5 ? "K" : u < 0.85 ? "D" : "G")
    }
  }
  const BARS = TRIGRAMS.map((g) => g.bars.map((bar, j) => [false, true].map((pressed) =>
    kept(`bar ${g.a} ${j} ${pressed}`, (p) => barOn(p, bar.parts, bar.row, bar.th, pressed), () => [0, 0]))))
  // At the end it goes in reverse over about 450 ms: trigrams fade, last pressed first, then the ring is taken back
  const FADE = HOLD_TO + 760
  const floorOn = (pen, t) => {
    pen.onFloor(86)
    const darker = t >= CLOSE && t < CLOSE + 60 ? 1 : 0
    putDown(pen, LINE, { head: seg(t, FROM + 10, RING_FROM), age: seg(t, RING_TO - 120, RING_TO + 240) * 0.95, along: 0.5 })
    const laid = laidBy(t)
    const back = seg(t, FADE + 180, FADE + 450)
    if (t >= RING_FROM && back < 1) putDown(pen, RING_INK, { head: Math.min(angleAt(seg(t, RING_FROM, RING_TO)), angleAt(1 - back)) / 370, age: back * 0.5, even: true, darker, mask: laid ? MASKS[laid - 1] : null })
    TRIGRAMS.forEach((g, n) => g.bars.forEach((bar, j) => {
      const from = FADE + (7 - n) * 25
      if (t >= bar.at) putDown(pen, BARS[n][j][t < bar.at + 45 ? 1 : 0], { age: seg(t, from, from + 150) * 0.95, even: true, darker })
    }))
  }

  // Where the binding goes on him, worked out from where he is on each frame: three black cord loops (chest and arms, waist and hands,
  // shins), a px out past his edge with paper a px above and below; his body pinches a px more at each pull
  const PASSES = ["chest", "waist", "shins"]
  const pullsBy = (t) => TIGHT.filter((p) => t >= p).length
  const bindAt = (t) => {
    const p = targetAt(t)
    const rows = new Map()
    for (const [cells] of linesOf(p)) for (const [x, y] of cells) for (let b = y - 2; b <= y + 2; b++) {
      const [wx, wy] = inRoomAt(TARGET, [x, b])
      const r = rows.get(wy)
      if (!r) rows.set(wy, [wx - 2, wx + 2])
      else rows.set(wy, [Math.min(r[0], wx - 2), Math.max(r[1], wx + 2)])
    }
    const [neck, hip, knee] = [inRoomAt(TARGET, p.neck), inRoomAt(TARGET, p.hip), inRoomAt(TARGET, [(p.near.knee[0] + p.far.knee[0]) / 2, (p.near.knee[1] + p.far.knee[1]) / 2])]
    const pass = (yl, yr) => {
      const [l, r] = [rows.get(yl), rows.get(yr)]
      return l && r ? [[l[0] - 1, yl], [r[1] + 1, yr]] : null
    }
    const [n, h, k] = [Math.round(neck[1]), Math.round(hip[1]), Math.round(knee[1])]
    return { chest: pass(n + 3, n + 4), waist: pass(h - 1, h), shins: pass(k + 2, k + 5) }
  }
  const passPx = ([[x0, y0], [x1, y1]], head, pinch = 0, sagged = true) => {
    const band = []
    const edge = []
    const last = x0 + (x1 - x0) * head
    for (let x = x0; x <= last; x++) {
      const y = Math.round(y0 + ((y1 - y0) * (x - x0)) / Math.max(1, x1 - x0))
      const sag = sagged && x - x0 > (x1 - x0) / 3 && x1 - x > (x1 - x0) / 3 ? 1 : 0
      band.push([x, y + sag, "K"], [x, y + sag + 1, "D"])
      edge.push([x, y + sag + 2])
      if (x - x0 <= pinch || x1 - x <= pinch) edge.push([x, y + 3])
    }
    return { band, edge }
  }

  // The lines that bind him: the trigrams fall as ink drops, and from three a line runs to a cord loop on him, which wraps him. 2 px, knots at
  // both ends, never parallel. Taut they are straight; at his heave they sag and the far ones go taut, darkest, with gold climbing them.
  // At the end they snap one by one and dry. [trigram, pass, end (0 front, 1 back), in front of him, snap order]; shot out over 210 ms
  const SHOOT = 210
  const LINES = [[1, "shins", 0, true, 2], [0, "chest", 0, true, 1], [3, "waist", 1, true, 0]]
    .map(([k, pass, end, front, snap], i) => ({ i, g: TRIGRAMS[k], pass, end, front, at: INKED + DROP + i * 60, snaps: HOLD_TO + snap * 120 }))
  const heaveAt = (t) => HEAVES.find(([h]) => t >= h + 40 && t < h + 300)
  const rootOf = (l) => [l.g.x + (l.end ? -2 : 2), l.g.mid - (l.g.far ? 0 : 1)]
  const lineOn = (pen, l, t, body) => {
    const where = body[l.pass]
    if (t < l.at || !where) return
    const root = rootOf(l)
    const tip = where[l.end]
    const long = Math.hypot(tip[0] - root[0], tip[1] - root[1])
    const hv = heaveAt(t)
    const toward = hv && (hv[1] > 0) === (l.end === 0)
    // once tied a line hangs 1-2 px slack, slowly giving and taking; a pull snaps it taut for a moment
    const hooked = seg(t, l.at + SHOOT, l.at + SHOOT + 150)
    const taut = Math.max(0, ...TIGHT.map((p) => (t >= p ? 1 - soft(seg(t, p + 200, p + 400)) : 0)))
    const slack = hooked * (1.5 + 0.6 * Math.sin((2 * Math.PI * t) / 700 + l.i * 2)) * (1 - taut)
    const sag = toward ? 4 * hv[2] : hv ? 0 : slack
    const strain = t < HOLD_TO && Math.sin((2 * Math.PI * t) / 900 + l.i * 2.1) > 0.7
    const darker = (hv && !toward) || taut > 0.5 || strain ? 1 : 0
    const pulse = TIGHT.map((p) => seg(t, p, p + 150)).find((u) => u > 0 && u < 1)
    const head = seg(t, l.at, l.at + SHOOT)
    const cut = seg(t, l.snaps, l.snaps + 150)
    const age = seg(t, l.snaps, l.snaps + 300) * 0.95
    const [ux, uy] = [(tip[0] - root[0]) / long, (tip[1] - root[1]) / long]
    const [nx, ny] = ux >= 0 ? [-uy, ux] : [uy, -ux]
    const keyOf = (k, x, y) => {
      if (age > 0) {
        if (FIBRE[Math.round(y) * 160 + Math.round(x)] < age * 1.3 - 0.15) return ""
        k += Math.floor(age * 5)
      }
      return k < 6 ? INK[Math.max(0, k)] : ""
    }
    for (let s = 0; s <= head; s += 0.5 / long) {
      if (l.snaps <= t && s > 0.55 * (1 - cut) - 0.04 && s < 0.55 + 0.45 * cut + 0.04) continue
      const bow = sag * Math.sin(Math.PI * s)
      const [cx, cy] = [root[0] + ux * s * long + nx * bow, root[1] + uy * s * long + ny * bow]
      let k = 1 - darker + (toward ? 1 : 0)
      if (pulse !== undefined && Math.abs(s - pulse) < 0.12) k = 0
      const key = keyOf(k, cx, cy)
      if (key) discOn(pen, cx, cy, 0.85, key)
    }
    const knot = keyOf(0, root[0], root[1])
    if (knot) discOn(pen, root[0], root[1], 1.4, knot)
    const tied = keyOf(0, tip[0], tip[1])
    if (head >= 1 && tied && !(l.snaps <= t && cut > 0.5)) discOn(pen, tip[0], tip[1] + 0.5, 1.4, tied)
  }
  // gold running a third of the way up a taut line as he heaves against it
  const goldOn = (pen, t, body) => {
    const hv = HEAVES.find(([h]) => t >= h + 110 && t < h + 230)
    if (!hv) return
    const run = seg(t, hv[0] + 110, hv[0] + 180) / 3
    for (const l of LINES) {
      const where = body[l.pass]
      if ((hv[1] > 0) === (l.end === 0) || !where) continue
      const [root, tip] = [rootOf(l), where[l.end]]
      const long = Math.hypot(tip[0] - root[0], tip[1] - root[1])
      for (let s = 0; s <= run; s += 0.5 / long) discOn(pen, root[0] + (tip[0] - root[0]) * s, root[1] + (tip[1] - root[1]) * s, 0.85, s > run - 0.06 ? "z" : "w")
    }
  }
  // the loops: each laid as its line reaches it, the turns behind him pale; they dry as the lines snap
  const PASS_OF = Object.fromEntries(PASSES.map((name) => [name, Math.min(...LINES.filter((l) => l.pass === name).map((l) => l.at + SHOOT))]))
  const WRAP = 120
  const passesOn = (pen, t, body, front) => {
    const age = seg(t, HOLD_TO + 380, HOLD_TO + 620) * 0.95
    PASSES.forEach((name, i) => {
      const where = body[name]
      if (!where || t < PASS_OF[name]) return
      const head = seg(t, PASS_OF[name], PASS_OF[name] + WRAP)
      if (front) {
        for (const [x, y, key] of passPx(where, head, 0, name !== "shins").band) {
          if (age > 0 && FIBRE[y * 160 + x] < age * 1.3 - 0.15) continue
          const k = INK.indexOf(key) + Math.floor(age * 5)
          if (k < 6) pen.px(x, y, INK[k])
        }
      } else if (i < 2 && head >= 1 && body[PASSES[i + 1]]) {
        const [a, b] = [where[1], body[PASSES[i + 1]][0]]
        for (let s = 0; s <= 1; s += 0.05) if (age < 0.6) pen.px(Math.round(a[0] + (b[0] - a[0]) * s), Math.round(a[1] + 1 + (b[1] - a[1]) * s), "H")
      }
    })
  }
  // paper either side of each loop, so it parts from his outline
  fx("fm_gap", { ...BOX, ms: times((GONE - FROM) / 30, 30) }, (c) => {
    const t = FROM + c.t
    if (t < INKED || t >= HOLD_TO + 520) return
    const pen = canvas()
    const body = bindAt(t)
    for (const name of PASSES) if (body[name] && t >= PASS_OF[name]) for (const [x, y] of passPx(body[name], seg(t, PASS_OF[name], PASS_OF[name] + WRAP), name === "shins" ? 0 : pullsBy(t), name !== "shins").edge) pen.px(x, y, "p")
    pen.done(c)
  })

  // The ink that rises behind him: an arch of two strokes crossing over his head, a long arc on his far side, a low pillar; the arch closes
  // round him at the first pull (about 34 px across at his shoulders) and tighter at the second (about 22). They dry from the top.
  const cubicSmooth = (pts, times = 3) => {
    let out = pts
    for (let n = 0; n < times; n++) {
      const next = [out[0]]
      for (let i = 0; i < out.length - 1; i++) {
        const [a, b] = [out[i], out[i + 1]]
        next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
      }
      next.push(out[out.length - 1])
      out = next
    }
    return out
  }
  const footOf = (k) => [TRIGRAMS[k].x, TRIGRAMS[k].mid]
  const taper = (wide) => (s) => (s < 0.1 ? wide * (0.85 + 0.35 * soft(s / 0.1)) : wide * 1.2 * (1 - 0.82 * ((s - 0.1) / 0.9)))
  // the arch's two strokes for a width across at his shoulders; drawn once each, closing in over 180 ms at each pull
  const ARCH_WIDE = [50, 46, 42, 38, 34, 31, 28, 25, 22]
  const CLOSE_IN = 180
  const archWide = (t) => {
    const a = soft(seg(t, TIGHT[0], TIGHT[0] + CLOSE_IN))
    const b = soft(seg(t, TIGHT[1], TIGHT[1] + CLOSE_IN))
    const w = 50 - 16 * a - 12 * b
    return ARCH_WIDE.reduce((best, x, n) => (Math.abs(x - w) < Math.abs(ARCH_WIDE[best] - w) ? n : best), 0)
  }
  const legOf = (side, w) => cubicSmooth(side < 0
    ? [footOf(7), [112 - w / 2 - 4, 70], [112 - w / 2, 56], [112 - w / 4, 45], [117, 41]]
    : [footOf(5), [112 + w / 2 + 4, 70], [112 + w / 2, 55], [112 + w / 4, 43], [106, 39]], 2)
  const ARCH = [-1, 1].map((side, i) => ({ at: INKED + DROP + i * 30, rise: 460 + i * 30, wide: 5, shapes: ARCH_WIDE.map((w, n) => {
    const path = pathOf(legOf(side, w))
    return { path, ink: kept(`arch ${side} ${n}`, (p) => brushOn(p, path, { wide: taper(5), dry: 0.25, bleed: 0.5, seed: 40 + i, tone: 1 }), nearestOn(path)) }
  }) }))
  const LONG_PATH = pathOf(cubicSmooth([footOf(5), [140, 62], [137, 40], [126, 28], [110, 25], [94, 29], [83, 40], [77, 54]]))
  const LONG = kept("long arc", (p) => brushOn(p, LONG_PATH, { wide: taper(4.4), dry: 0.3, bleed: 0.5, seed: 44, tone: 2 }), nearestOn(LONG_PATH))
  const PILLAR_PATH = pathOf(Array.from({ length: 21 }, (_, i) => [footOf(6)[0], footOf(6)[1] - (14 * i) / 20]))
  const PILLAR = kept("pillar", (p) => brushOn(p, PILLAR_PATH, { wide: brushWidth(5.5, 5, 0.95), dry: 0.5, bleed: 0.5, seed: 46, tone: 1 }), nearestOn(PILLAR_PATH))
  // while bound the arch leans with his heaves and breathes a px; as it goes it is drawn back into its trigrams
  const archSway = (t) => {
    const heaved = HEAVES.reduce((s, [h, way, much]) => s - way * much * 2 * (soft(seg(t, h + 20, h + 110)) - soft(seg(t, h + 200, h + 360))), 0)
    const breath = 0.9 * Math.sin((2 * Math.PI * (t - BOUND)) / 800) * seg(t, BOUND - 200, BOUND)
    return (heaved + breath) * (1 - seg(t, HOLD_TO, HOLD_TO + 300))
  }
  const behindOn = (pen, t) => {
    const n = archWide(t)
    const sway = archSway(t)
    const down = seg(t, HOLD_TO + 450, HOLD_TO + 800)
    ARCH.forEach((q) => {
      if (t < q.at || down >= 1) return
      const { path, ink } = q.shapes[n]
      // after the second pull only its crossing over his head stays dark, so everything within 10 px of his shoulders stays clear
      putDown(pen, ink, { head: seg(t, q.at, q.at + q.rise) * (1 - down), point: { long: path[0].long, wide: q.wide }, sway, age: down * 0.6, even: true, below: t >= TIGHT[1] + CLOSE_IN / 2 ? 56 : 0 })
    })
    const longBack = soft(seg(t, TIGHT[0], TIGHT[0] + 330))
    if (t >= INKED + DROP + 10 && longBack < 0.97) putDown(pen, LONG, { head: seg(t, INKED + DROP + 10, INKED + DROP + 470) * (1 - longBack), point: { long: LONG_PATH[0].long, wide: 4.4 } })
    const pillarDown = seg(t, HOLD_TO + 420, HOLD_TO + 700)
    if (t >= INKED + DROP + 30 && pillarDown < 1) putDown(pen, PILLAR, { head: seg(t, INKED + DROP + 30, INKED + DROP + 240) * (1 - pillarDown), point: { long: PILLAR_PATH[0].long, wide: 5 }, sway: Math.sin((t - INKED) / 150) * Math.min(1, (t - INKED - DROP - 30) / 260), age: pillarDown * 0.6, even: true })
  }

  // behind him: the floor and the ink as one picture under one veil (three veils at once need more keys than a file has); before him: lines and cord
  fx("fm_ink", { ...BOX, ms: times((GONE - FROM) / 30, 30) }, (c) => {
    const t = FROM + c.t
    const pen = inkPen()
    floorOn(pen, t)
    behindOn(pen, t)
    if (t >= INKED) {
      const body = bindAt(t)
      for (const l of LINES) if (!l.front) lineOn(pen, l, t, body)
      passesOn(pen, t, body, false)
    }
    pen.done(c)
  })
  fx("fm_front", { ...BOX, ms: times((GONE - FROM) / 30, 30) }, (c) => {
    const t = FROM + c.t
    if (t < INKED) return
    const pen = inkPen()
    const body = bindAt(t)
    for (const l of LINES) if (l.front) lineOn(pen, l, t, body)
    passesOn(pen, t, body, true)
    pen.done(c)
  })

  // As it closes, dust is driven out along the floor both ways; it carries the hit, played plain
  const DUSTS = TRIGRAMS.filter((g) => Math.abs(Math.sin(rad(g.a))) > 0.6).flatMap((g, k) => [0, 1, 2].map((j) => {
    const side = Math.sin(rad(g.a)) > 0 ? 1 : -1
    return { x: g.x + side * (3 + j * 2), row: Math.round(g.y) + [1, -1, 2][j], vx: side * (0.05 + 0.025 * j), long: 3 + j, born: CLOSE + j * 20 + k * 10 }
  }))
  fx("fm_dust", { ...BOX, ms: times((CLOSE + 420 - FROM) / 30, 30), hits: [{ frame: (CLOSE - FROM) / 30, freeze: 70, shake: { amp: 2, ms: 150 } }] }, (c) => {
    const t = FROM + c.t
    const pen = canvas()
    DUSTS.forEach((d, i) => {
      const age = t - d.born
      if (age < 0 || age >= 300) return
      const u = age / 300
      const x = d.x + d.vx * age
      for (let a = 0; a <= d.long * (1 + age / 250); a++) {
        const px = Math.round(x - Math.sign(d.vx) * a)
        if (hash(px + i * 7, d.row) < u * 0.75) continue
        pen.px(px, d.row, u < 0.45 ? "J" : "Q")
      }
    })
    pen.done(c)
  })

  // When each trigram of light stands up (as the running light reaches it), how high (to his waist), and which a heave pulls taut
  const upAt = (g) => CLOSE + RUN * roundOf(g.a)
  const LIFT = (g) => g.mid - (g.far ? 62 : Math.abs(Math.sin(rad(g.a))) > 0.9 ? 68 : 72)
  const liftOf = (g, t) => LIFT(g) * out(seg(t, upAt(g), upAt(g) + 220)) + 1.5 * seg(t, upAt(g) + 220, INKED)
  const flashing = (t) => {
    const hv = HEAVES.find(([h]) => t >= h + 110 && t < h + 200)
    return hv ? LINES.filter((l) => (hv[1] > 0) !== (l.end === 0)).map((l) => l.g) : []
  }

  // The light on the paper under the ink: each trigram glows as it is pressed, a light runs once round the ring at the close, a low wall
  // of light comes up off the floor, held trigrams flash. Short of the screen's edges (a GIF's margin for a shake takes no veil)
  const GLOW = { light: "#ffd860", steps: { 1: 0.08, 2: 0.2, 3: 0.4, 4: 0.66, 5: 0.9 }, by: { pon: { gain: 1.3, add: 0.25, from: 0.2 } } }
  const WALL_HIGH = 14
  const LIGHT = new Float32Array(160 * 96)
  let [litX0, litY0, litX1, litY1] = [160, 96, -1, -1]
  const lightAt = (t) => {
    LIGHT.fill(0)
    ;[litX0, litY0, litX1, litY1] = [160, 96, -1, -1]
    const put = (x, y, v) => {
      if (x < 1 || y < 0 || x >= 159 || y >= 96 || v < 0.06 || v <= LIGHT[y * 160 + x]) return
      LIGHT[y * 160 + x] = v
      if (x < litX0) litX0 = x
      if (x > litX1) litX1 = x
      if (y < litY0) litY0 = y
      if (y > litY1) litY1 = y
    }
    const blob = (cx, cy, rx, ry, v) => {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const d = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2)
        if (d < 1) put(x, y, v * (1 - d) ** 1.3)
      }
    }
    const u = seg(t, CLOSE, CLOSE + RUN)
    for (const g of TRIGRAMS) {
      if (t >= g.at + 75 && t < CLOSE) blob(g.x, g.mid - 1, 8, 3.5, 0.5 * Math.exp(-(t - g.at - 75) / 150))
      if (g.a !== 0 && t >= upAt(g) && t < INKED + 60) blob(g.x, g.mid - liftOf(g, t) - 3, 7, 5, 0.55 * (1 - 0.4 * seg(t, upAt(g), upAt(g) + 300)) + 0.25 * Math.sin(Math.PI * seg(t, CLOSE + 420, CLOSE + 600)))
    }
    for (const g of flashing(t)) blob(g.x, g.mid - 2, 8, 4, 0.9)
    if (t >= CLOSE && u < 1) {
      const [x, y] = ringAt(270 + angleAt(u, 360))
      blob(x, y - 2, 7, 4, 1)
    }
    if (t >= CLOSE && t < INKED + 200) {
      for (let x = Math.ceil(RING.x - RING.rx); x <= Math.floor(RING.x + RING.rx); x++) {
        const across = (x - RING.x) / RING.rx
        const q = Math.sqrt(Math.max(0, 1 - across * across))
        const a = (Math.asin(Math.max(-1, Math.min(1, across))) * 180) / Math.PI
        for (const [foot, angle] of [[RING.y - RING.ry * q, 180 - a], [RING.y + RING.ry * q - 1, (a + 360) % 360]]) {
          const passed = CLOSE + RUN * roundOf(angle)
          if (t < passed) continue
          const v = soft(seg(t, passed, passed + 60)) * Math.exp(-(t - passed) / 380)
          const top = WALL_HIGH * (0.8 + 0.2 * smooth(x * 0.06, t * 0.003, 61)) * (1 - 0.45 * seg(t, passed + 90, passed + 520))
          if (v > 0.03) for (let y = Math.floor(foot - top); y <= foot; y++) put(x, y, v * 1.05 * (1 - (foot - y) / top) ** 1.1)
        }
      }
    }
    return (x, y) => LIGHT[y * 160 + x]
  }
  // the table in the light's steps, each mark moved by an ordered dither as field() does
  const LIGHT_MARKS4 = [0.08, 0.2, 0.4, 0.66, 0.88]
  const LIGHT_CODES = [46, 49, 50, 51, 52, 53]
  fx("fm_light", { ...BOX, ms: times((GONE - FROM) / 30, 30) }, (c) => {
    const t = FROM + c.t
    if (t < TRI_FROM || t > HOLD_TO) return
    lightAt(t)
    if (litX1 < 0) return
    const rows = []
    for (let y = litY0; y <= litY1; y++) {
      const codes = []
      for (let x = litX0; x <= litX1; x++) {
        const v = LIGHT[y * 160 + x]
        let n = 0
        if (v > 0) {
          const dither = ((ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.14
          while (n < 5 && v > LIGHT_MARKS4[n] + dither) n++
        }
        codes.push(LIGHT_CODES[n])
      }
      rows.push(String.fromCharCode.apply(null, codes))
    }
    c.grid(litX0, litY0, rows.join("\n"))
  })

  // The trigrams of light: each stands up in gold to his waist as the running light reaches it and holds (those behind him paler), then
  // turns to ink and drops back into its trigram, and its ink shoots up. A held trigram that has a taut line flashes gold.
  const glyphOn = (pen, g, t) => {
    // none over the one under his feet; it darkens to ink in two frames, the lines melt in and it falls as one long drop
    if (g.a === 0 || t < upAt(g) || t >= INKED + DROP) return
    const core = 4
    const bottom = Math.round(g.mid - liftOf(g, t))
    const x = Math.round(g.x)
    const gap = g.far ? 0 : 1
    const linesIn = (keys) => g.lines.forEach((whole, j) => {
      const parts = whole ? [[x - core, x + core]] : [[x - core, x - 1 - gap], [x + 1 + gap, x + core]]
      const row = bottom - 3 * j
      for (const [x0, x1] of parts) for (let a = x0; a <= x1; a++) {
        pen.px(a, row - 1, keys[0])
        pen.px(a, row, keys[1])
      }
    })
    if (t < INKED) return linesIn(g.far ? ["g", "w"] : ["w", "y"])
    if (t < INKED + 30) return linesIn(["y", "y"])
    if (t < INKED + 60) return linesIn(["G", "D"])
    if (t < INKED + 90) {
      for (let a = x - 1; a <= x; a++) pen.px(a, bottom - 3, "G")
      for (let a = x - 2; a <= x + 1; a++) pen.px(a, bottom - 2, "D")
      for (let a = x - 2; a <= x + 2; a++) pen.px(a, bottom - 1, "K")
      return
    }
    const u = seg(t, INKED + 90, INKED + DROP) ** 1.6
    const y = Math.round(bottom + (g.mid - 1 - bottom) * u)
    pen.px(x, y - 3, "G")
    pen.px(x, y - 2, "D")
    for (let a = x - 1; a <= x; a++) {
      pen.px(a, y - 1, "K")
      pen.px(a, y, "K")
    }
  }
  const flashOn = (pen, g, t) => {
    if (!flashing(t).includes(g)) return
    for (const rec of BARS[g.k]) putDown(pen, rec[0], { key: "w" })
  }
  fx("fm_glyph_back", { ...BOX, ms: times((GONE - FROM) / 30, 30) }, (c) => {
    const pen = canvas()
    for (const g of TRIGRAMS) if (g.far) glyphOn(pen, g, FROM + c.t)
    pen.done(c)
  })
  // Over the lines before him, so that the gold runs over them
  fx("fm_glyph_front", { ...BOX, ms: times((GONE - FROM) / 30, 30) }, (c) => {
    const t = FROM + c.t
    const pen = canvas()
    for (const g of TRIGRAMS) if (!g.far) {
      glyphOn(pen, g, t)
      flashOn(pen, g, t)
    }
    if (t >= INKED) goldOn(pen, t, bindAt(t))
    pen.done(c)
  })

  anim("formation", { ...STAGE, tracks: ["paper",
    { asset: "fm_light", ...SPOT, at: FROM, veil: GLOW },
    { asset: "fm_glyph_back", ...SPOT, at: FROM }, { asset: "fm_ink", ...SPOT, at: FROM, veil: WASH },
    // both stand in their last pose to the end on their own tracks
    { asset: "_held", ...TARGET, until: TOTAL }, { asset: "_cast", ...CASTER, until: TOTAL },
    { asset: "fm_gap", ...SPOT, at: FROM }, { asset: "fm_front", ...SPOT, at: FROM, veil: WASH }, { asset: "fm_glyph_front", ...SPOT, at: FROM },
    { asset: "fm_dust", ...SPOT, at: FROM },
  ] })
}
