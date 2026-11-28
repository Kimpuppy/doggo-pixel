// Shared by the ink-wash examples: a paper room, ink in six strengths as a wash, a dry-bristle brush stroke, blots and splashes. Includes stickman and fx_kit.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal({ p: "#ebe3cf", o: "#b9ae97", n: "#d8ccb2" }) // the paper room: wall, floor's edge, floor
pal({ K: "#100f12", D: "#2b2829", G: "#4b4745", H: "#78726a", J: "#a59d90", Q: "#cbc2b0" }) // ink, dark to light, as it looks on the paper
const INK = "KDGHJQ"
const PAPER = [0xeb, 0xe3, 0xcf]
const onPaper = (hex, share) => "#" + [1, 3, 5].map((i, j) => Math.round(PAPER[j] + (parseInt(hex.slice(i, i + 2), 16) - PAPER[j]) * share).toString(16).padStart(2, "0")).join("")
const paperLightOf = (colour, glows = "") => {
  // a light's veil over the paper room in FEW_STEPS's four steps
  return { light: colour, steps: { 1: 0.08, 2: 0.2, 3: 0.4, 4: 0.66 }, by: { pon: { gain: 1.3, add: 0.25, from: 0.2 }, S: { gain: 0.5 }, M: { gain: 1.2 }, k: { gain: 0.25 }, ...(glows && { [glows]: { gain: 0 } }) } }
}
// He stands on row 84, as in the room; ink needs a light ground
sprite("paper", BOX, rect(0, 0, 160, 78, "p"), rect(0, 78, 160, 1, "o"), rect(0, 79, 160, 17, "n"))
// Ink lies on as a wash: each key darkens what is beneath by its share; play every ink picture on a track with this veil
const WASH = { mix: "#100f12", steps: { Q: 0.17, J: 0.32, H: 0.5, G: 0.68, D: 0.85, K: 1 } }
// Ink strengths, 0 to 1, as keys: the marks for field()
const INK_MARKS = [0.1, 0.24, 0.41, 0.59, 0.76, 0.93]

// A pen for an ink picture, the darker winning where two meet: px, rect and run as a canvas's, then done(c); hole(x, y, r) keeps later drawing out of a round hole unless px is told `through`
const INK_RANK = { K: 6, D: 5, G: 4, H: 3, J: 2, Q: 1 }
function inkPen(w = BOX.w, h = BOX.h) {
  const pen = rankedPen({ w, h })
  const holes = []
  const px = (x, y, key, through) => {
    const rank = INK_RANK[key]
    if (!rank) return
    const a = Math.round(x)
    const b = Math.round(y)
    if (a < 0 || b < 0 || a >= w || b >= h) return
    if (holes.length && !through) for (const h of holes) if ((a - h[0]) ** 2 + (b - h[1]) ** 2 <= h[2] * h[2]) return
    pen.put(b * w + a, rank, key.charCodeAt(0))
  }
  return {
    px,
    hole: (x, y, r) => holes.push([x, y, r]),
    rect: (x, y, w, h, key) => {
      for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) px(a, b, key)
    },
    onFloor: pen.onFloor,
    done: pen.done,
  }
}
// A rankedPen with ranks from a table by char code (Int8Array of 128, 0 = left out); put(j, code) at j = y * 160 + x; px(x, y, key) rounds and skips px off the room
const keyRankedPen = (rank) => {
  const pen = rankedPen()
  return {
    put: (j, code) => pen.put(j, rank[code], code),
    px: (x, y, key) => {
      if (!key) return
      const a = Math.round(x)
      const b = Math.round(y)
      if (a < 0 || b < 0 || a >= 160 || b >= 96) return
      const code = key.charCodeAt(0)
      pen.put(b * 160 + a, rank[code], code)
    },
    done: pen.done,
  }
}
// A thick wedge of light from (x, y) at ang degrees, len px long, root px either side, narrowing to its tip, from `from` of its length; keyAt(u) its key at u; rim px more in rimKey; extra goes to pen.px
function wedgeOn(pen, x, y, ang, len, root, from, keyAt, { extra = [], rim = 0, rimKey } = {}) {
  const [ux, uy] = dirOf(ang)
  for (let d = from * len; d <= len; d += 0.5) {
    const u = d / len
    const half = root * (1 - u) + 0.2
    const key = keyAt(u)
    for (let w = -half - rim; w <= half + rim; w += 0.5) pen.px(x + ux * d - uy * w, y + uy * d + ux * w, Math.abs(w) > half ? rimKey : key, ...extra)
  }
}
// The key `steps` lighter than ink key k, or none past the lightest
const paler = (k, steps) => INK[INK.indexOf(k) + steps] || ""

// Points every half px along pts: position, how far along (s, 0 to 1), direction and the stroke's length; a still stroke works it out once
function pathOf(pts) {
  const lens = [0]
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const total = lens[lens.length - 1]
  const n = Math.max(2, Math.ceil(total * 2))
  const at = []
  let i = 1
  for (let k = 0; k <= n; k++) {
    const want = (total * k) / n
    while (i < pts.length - 1 && lens[i] < want) i++
    const u = (want - lens[i - 1]) / (lens[i] - lens[i - 1] || 1)
    at.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u])
  }
  return at.map((p, k) => {
    const a = at[Math.max(0, k - 1)]
    const b = at[Math.min(n, k + 1)]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return { x: p[0], y: p[1], s: k / n, tx: (b[0] - a[0]) / d, ty: (b[1] - a[1]) / d, long: total }
  })
}
// curvePath(f, n): pathOf along a curve f(u), u 0 to 1, cut into n pieces; pathAtX(path, x): its first point at or past x, or none
const curvePath = (f, n = 80) => pathOf(Array.from({ length: n + 1 }, (_, i) => f(i / n)))
const pathAtX = (path, x) => {
  if (!path.length) return undefined
  const way = Math.sign(x - path[0].x) || 1
  return path.find((p) => (p.x - x) * way >= 0)
}
// A brush's width along its stroke: `press` px at its start, `body` px through it, lifting from `lift` to nothing in a flick
const brushWidth = (press, body, lift = 0.72) => (s) => {
  const down = s < 0.16 ? press + (body - press) * soft(s / 0.16) : body
  return s < lift ? down : down * (1 - seg01((s - lift) / (1 - lift))) ** 0.55
}
// A brush stroke along a path (pathOf) on an ink pen, from `from` to `head` (shares); bundles of bristles run dry from `dry` on, edges first, leaving paper streaks, the moving end a point.
// age (0 to 1) pales it until gone; `along` dries its end sooner; bleed: px of palest wash past its edges; tone: steps paler; shift: px across; belly: share of width on the floor side, bellyTone steps paler; `point`: the end that moves while laid
function brushOn(pen, path, { wide, head = 1, from = 0, dry = 0.5, age = 0, along = 0, bleed = 0, seed = 1, tone = 0, shift = 0, belly = 0, bellyTone = 2, point = "head" }) {
  if (age >= 0.9 + along * 0.1 || !path.length) return
  const long = path[0].long
  let most = 1
  for (const p of path) {
    const v = wide(p.s)
    if (v > most) most = v
  }
  const n = Math.max(3, Math.ceil(most * 1.6))
  const runs = []
  for (let j = 0; j < n; j++) {
    const u = j / (n - 1)
    runs.push(dry + (1.3 - dry) * smooth(u * 2.8 + seed * 0.37, 0.5, seed) * (1 - 0.45 * Math.abs(2 * u - 1)))
  }
  const ageAt = (s) => (along > 0 ? seg01(age * (1 + along) - along * (1 - s)) : age)
  const lead = []
  for (let j = 0; j < n; j++) lead.push(along > 0 ? 0.16 * (smooth(j * 0.6, 3.5, seed + 4) - 0.5) : 0)
  const startAge = ageAt(0)
  if (from === 0 && head >= 0 && wide(0) > 1 && startAge < 0.5) {
    const k = Math.floor(startAge * 5) + tone
    if (k < 6) discOn(pen, path[0].x - path[0].ty * shift, path[0].y + path[0].tx * shift, wide(0) / 2, INK[k])
  }
  if (head <= 0) return
  for (const p of path) {
    if (p.s > head) break
    if (p.s < from) continue
    if (ageAt(p.s + 0.08) >= 0.9) continue
    let w = wide(p.s) * (1 + 0.2 * (smooth(p.s * long * 0.2, 7, seed) - 0.5))
    if (head < 1) w *= Math.min(1, 0.25 + ((head - p.s) * long) / 5)
    if (point === "from" && from > 0) w *= Math.min(1, 0.25 + ((p.s - from) * long) / 5)
    if (!(w > 0)) continue
    const nx = -p.ty
    const ny = p.tx
    const x0 = p.x + nx * shift
    const y0 = p.y + ny * shift
    const down = ny >= 0 ? 1 : -1
    for (let j = 0; j < n; j++) {
      const a = along > 0 ? ageAt(p.s + lead[j]) : age
      if (a >= 0.9) continue
      const steps = Math.floor(a * 5) + tone
      if (a > 0 && smooth(p.s * long * 0.12, j * 0.5, seed + 3) < a * 1.3 - 0.15) continue
      const across = (j / (n - 1) - 0.5) * w
      const past = p.s - runs[j]
      let k = -1
      if (past < -0.08) k = 0
      else if (past < 0) k = 1
      else if (smooth(p.s * long * 0.3, j * 0.9, seed + 1) > 0.42 + 1.1 * past) k = 2
      if (k < 0) continue
      if (belly > 0 && across * down > w * (0.5 - belly) && across * down < w / 2 - 1) k += bellyTone
      if (k + steps < 6) pen.px(x0 + nx * across, y0 + ny * across, INK[k + steps])
    }
    if (bleed > 0) {
      for (let side = -1; side <= 1; side += 2) {
        const reach = bleed * 1.6 * smooth(p.s * long * 0.25, side + 3, seed + 2)
        for (let b = 1; b <= reach; b++) pen.px(x0 + nx * side * (w / 2 + b), y0 + ny * side * (w / 2 + b), b > 1 ? "Q" : "J")
      }
    }
  }
}

// A blot's edge: its reach at each of 64 angles as a share of its radius; fixed per seed
function edgeOf(seed, rough = 0.22) {
  const reach = []
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * 2 * Math.PI
    const big = smooth(Math.cos(a) * 1.5 + 4, Math.sin(a) * 1.5 + 4, seed) - 0.5
    const small = smooth(Math.cos(a) * 4.5 + 9, Math.sin(a) * 4.5 + 9, seed + 1) - 0.5
    reach.push(1 + rough * (2 * big + small))
  }
  return reach
}
// How far into a blot a px at dx, dy from its middle is: 1 at the edge
function blotDepth(dx, dy, r, edge) {
  const k = ((Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1) * 64
  const i = Math.floor(k)
  const reach = edge[i % 64] + (edge[(i + 1) % 64] - edge[i % 64]) * (k - i)
  return Math.sqrt(dx * dx + dy * dy) / (r * reach)
}
// A blot's depth at each room px at radius 1, worked out once; at radius r it is this over r; Infinity past `far` px from its middle
function depthsOf(x0, y0, edge, far, w = BOX.w, h = BOX.h) {
  const depths = new Float32Array(w * h).fill(Infinity)
  for (let y = Math.max(0, Math.floor(y0 - far)); y <= Math.min(h - 1, Math.ceil(y0 + far)); y++) {
    for (let x = Math.max(0, Math.floor(x0 - far)); x <= Math.min(w - 1, Math.ceil(x0 + far)); x++) depths[y * w + x] = blotDepth(x - x0, y - y0, 1, edge)
  }
  return depths
}
// An ink picture from a strength (0 to 1) per room px, v[y * 160 + x], in INK_MARKS keys with an ordered dither of up to band / 2; drawn in rows, rows with nothing above and below skipped
const INK_CODES = [46, ..."QJHGDK"].map((k) => (typeof k === "string" ? k.charCodeAt(0) : k))
function inkGrid(c, v, band = 0.06) {
  const rows = []
  const codes = new Array(160)
  let top = -1
  let bottom = -1
  for (let y = 0; y < 96; y++) {
    let any = false
    for (let x = 0; x < 160; x++) {
      const s = v[y * 160 + x]
      let n = 0
      if (s > 0) {
        const dither = ((ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * band
        while (n < 6 && s > INK_MARKS[n] + dither) n++
        if (n) any = true
      }
      codes[x] = INK_CODES[n]
    }
    if (any) {
      if (top < 0) top = y
      bottom = y
    }
    rows.push(String.fromCharCode.apply(null, codes))
  }
  if (top >= 0) c.grid(0, top, rows.slice(top, bottom + 1).join("\n"))
}
// The paper's fibres at each px, 0 to 1: how far wet ink creeps there past a blot's edge; fixed
const FIBRE = Array.from({ length: 160 * 96 }, (_, i) => 0.65 * smooth((i % 160) * 0.55, Math.floor(i / 160) * 0.55, 77) + 0.35 * smooth((i % 160) * 0.17, Math.floor(i / 160) * 0.17, 78))

// A splash of ink at (x, y): a blot of radius r with flung arms [angle, length] ending in a drop, all in `key`; lighter keys come from paler()
function splashOn(pen, x, y, r, arms, key, seed = 1) {
  if (!key) return
  const edge = edgeOf(seed, 0.3)
  const far = Math.ceil(r * 1.4)
  for (let b = -far; b <= far; b++) for (let a = -far; a <= far; a++) if (blotDepth(a, b, r, edge) < 1) pen.px(x + a, y + b, key)
  for (const [deg, long] of arms) {
    const [dx, dy] = dirOf(deg)
    for (let s = r * 0.6; s < long; s += 0.5) discOn(pen, x + dx * s, y + dy * s, 0.5 + 0.9 * (1 - s / long), key)
    discOn(pen, x + dx * long, y + dy * long, long > 8 ? 1.4 : 1, key)
  }
}
