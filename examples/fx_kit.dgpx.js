// What the effect examples share: noise, a light field as a picture, a floor ring, a jagged line, a spike and a layer as one picture.
format(1)
const LIGHT_KEYS = { "1": "#2a1a12", "2": "#3a2418", "3": "#5a3820", "4": "#7a4c28", "5": "#9a6030", "6": "#ba7438", "7": "#da8840", "8": "#f0a050" } // a light's strengths, as its picture looks alone
const seg01 = (u) => Math.min(1, Math.max(0, u))
// n frames of ms each, for an fx's ms; n must be a whole number (a length that isn't a multiple of ms gave "invalid array length")
const times = (n, ms) => {
  if (!Number.isInteger(n) || n < 0) throw new Error(`times(${n}, ${ms}): ${n} frames is not a whole number; make the length it came from a multiple of ${ms} ms, or round it`)
  return new Array(n).fill(ms)
}
const dirOf = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
const fits = (x, y, w = typeof BOX === "undefined" ? 160 : BOX.w, h = typeof BOX === "undefined" ? 96 : BOX.h) => x >= 0 && y >= 0 && x < w && y < h
const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
const quadAt = ([a, b, c], s) => [0, 1].map((i) => (1 - s) ** 2 * a[i] + 2 * s * (1 - s) * b[i] + s * s * c[i])
const wrapDeg = (deg) => (((deg % 360) + 540) % 360) - 180
const once = (f) => {
  const seen = new Map()
  return (t) => {
    if (!seen.has(t)) seen.set(t, f(t))
    return seen.get(t)
  }
}
// A layer as one picture (many single px are slow): draw on it, then done(c). run(x0, x1, y, key) fills a row; put(j, code) sets the px at
// j (y * w + x) to a char code's key. Only rows drawn on go into the picture; onFloor(row) is said to c at done.
function canvas(w = typeof BOX === "undefined" ? 160 : BOX.w, h = typeof BOX === "undefined" ? 96 : BOX.h) {
  const codes = new Uint8Array(w * h).fill(46)
  const floors = []
  let top = h
  let bottom = -1
  let lo = w * h
  let hi = -1
  const px = (x, y, key) => {
    if (fits(x, y, w, h)) {
      codes[y * w + x] = key.charCodeAt(0)
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  return {
    px,
    put: (j, code) => {
      codes[j] = code
      if (j < lo) lo = j
      if (j > hi) hi = j
    },
    rect: (x, y, w, h, key) => {
      for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) px(a, b, key)
    },
    run: (x0, x1, y, key) => {
      if (y < 0 || y >= h) return
      const from = Math.max(0, x0)
      const to = Math.min(w - 1, x1)
      if (from > to) return
      const code = key.charCodeAt(0)
      for (let a = from; a <= to; a++) codes[y * w + a] = code
      if (y < top) top = y
      if (y > bottom) bottom = y
    },
    onFloor: (row) => floors.push(row),
    done: (c) => {
      for (const row of floors) c.onFloor(row)
      if (hi >= 0) {
        top = Math.min(top, (lo / w) | 0)
        bottom = Math.max(bottom, (hi / w) | 0)
      }
      if (bottom < top) return
      const rows = []
      for (let y = top; y <= bottom; y++) rows.push(String.fromCharCode.apply(null, codes.subarray(y * w, y * w + w)))
      c.grid(0, top, rows.join("\n"))
    },
  }
}
// A layer of char codes where the higher rank wins (on a tie the earlier stays, or with take the later): put(j, rank, code), touched(a, b),
// bounds(), onFloor(row). The pens are made on it and call put directly (a call within a call per px was slow).
const rankedPen = ({ w = typeof BOX === "undefined" ? 160 : BOX.w, h = typeof BOX === "undefined" ? 96 : BOX.h, ranks = new Int8Array(w * h), take = false } = {}) => {
  const codes = new Uint8Array(w * h).fill(46)
  const floors = []
  let lo = w * h
  let hi = -1
  const put = take
    ? (j, rank, code) => {
      if (ranks[j] > rank) return false
      ranks[j] = rank
      codes[j] = code
      if (j < lo) lo = j
      if (j > hi) hi = j
      return true
    }
    : (j, rank, code) => {
      if (ranks[j] >= rank) return false
      ranks[j] = rank
      codes[j] = code
      if (j < lo) lo = j
      if (j > hi) hi = j
      return true
    }
  return {
    w,
    h,
    codes,
    ranks,
    put,
    touched: (a, b) => {
      if (a < lo) lo = a
      if (b > hi) hi = b
    },
    bounds: () => [lo, hi],
    onFloor: (row) => floors.push(row),
    done: (c) => {
      for (const row of floors) c.onFloor(row)
      if (hi < 0) return
      const top = (lo / w) | 0
      const rows = []
      for (let y = top; y <= ((hi / w) | 0); y++) rows.push(String.fromCharCode.apply(null, codes.subarray(y * w, y * w + w)))
      c.grid(0, top, rows.join("\n"))
    },
  }
}
const ranked = (take = false, w = typeof BOX === "undefined" ? 160 : BOX.w, h = typeof BOX === "undefined" ? 96 : BOX.h) => {
  // rankedPen with put(x, y, key, rank): x and y rounded, any number a rank (a hotter key, or what is nearer)
  const pen = rankedPen({ w, h, ranks: new Array(w * h).fill(-Infinity), take })
  return {
    put: (x, y, key, rank) => {
      const a = Math.round(x)
      const b = Math.round(y)
      if (fits(a, b, w, h)) pen.put(b * w + a, rank, key.charCodeAt(0))
    },
    onFloor: pen.onFloor,
    done: (c) => pen.done(c),
  }
}
const out = (u) => 1 - (1 - seg01(u)) ** 3
const soft = (u) => {
  const v = seg01(u)
  return v * v * (3 - 2 * v)
}
// A number from 0 to 1 for a pair of whole numbers. Weakly mixed (runs of near values in a row); the examples rely on it. For rows use rand().
const hash = (i, j) => {
  let v = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0
  v = Math.imul(v ^ (v >>> 13), 1274126177)
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296
}
// The same, mixed harder: with hash(), drops in a row fell side by side like the teeth of a comb
function rand(i, j) {
  let v = Math.imul(i ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(j + 0x632be5ab, 0x85ebca6b)
  v ^= v >>> 15
  v = Math.imul(v, 0x2c1b3c6d)
  v ^= v >>> 12
  v = Math.imul(v, 0x297a2d39)
  v ^= v >>> 15
  return (v >>> 0) / 4294967296
}
// Smooth noise over a place and a time; time repeats after 1, in that many cells. Made for every px: no arrays or functions of its own
function noise(x, when, cells, seed) {
  const tau = when * cells
  const i = Math.floor(x)
  const j = Math.floor(tau)
  const u = soft(x - i)
  const w = soft(tau - j)
  const a0 = i + seed * 131
  const a1 = i + 1 + seed * 131
  const b0 = ((j % cells) + cells) % cells + seed * 977
  const b1 = (((j + 1) % cells) + cells) % cells + seed * 977
  const h00 = hash(a0, b0)
  const h01 = hash(a0, b1)
  const p = h00 + (hash(a1, b0) - h00) * u
  const q = h01 + (hash(a1, b1) - h01) * u
  return p + (q - p) * w
}
// Smooth noise over a plane, made the same way
function smooth(x, y, seed) {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = soft(x - i)
  const w = soft(y - j)
  const a0 = i + seed * 131
  const b0 = j + seed * 977
  const h00 = hash(a0, b0)
  const h01 = hash(a0, j + 1 + seed * 977)
  const p = h00 + (hash(i + 1 + seed * 131, b0) - h00) * u
  const q = h01 + (hash(i + 1 + seed * 131, j + 1 + seed * 977) - h01) * u
  return p + (q - p) * w
}
const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const ditherAt = (x, y) => (ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16
// A field over a box as a picture: each px takes the key for how many marks it passes; a band moves each mark by an ordered dither, which a
// wide field needs or steps show as rings. A px of 0 or less is left clear. near, [left, top, right, bottom], bounds where at can exceed 0.
function field(c, [x0, y0, w, h], at, marks, keys, band = 0, near = [x0, y0, x0 + w, y0 + h]) {
  const [left, top, right, bottom] = near
  const rows = []
  for (let y = y0; y < y0 + h; y++) {
    let row = ""
    for (let x = x0; x < x0 + w; x++) {
      const dither = ((ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * band
      const v = x >= left && x < right && y >= top && y < bottom ? at(x, y) : 0
      let n = 0
      if (v > 0) while (n < marks.length && v > marks[n] + dither) n++
      row += n ? keys[n - 1] : "."
    }
    rows.push(row)
  }
  c.grid(x0, y0, rows.join("\n"))
}
// A light over the whole room, in a veil's steps. Each key beneath answers by what it is; what glows by itself takes no light.
const LIGHT_MARKS = [0.05, 0.1, 0.17, 0.26, 0.37, 0.5, 0.65, 0.84]
const glowing = (c, at, band = 0.12, near) => field(c, [0, 0, BOX.w, BOX.h], at, LIGHT_MARKS, "12345678", band, near)
const answers = (glows) => ({ fbl: { gain: 2.4, add: 0.4, from: 0.12 }, S: { gain: 0.5 }, M: { gain: 1.6 }, k: { gain: 0.25 }, ...(glows && { [glows]: { gain: 0 } }) })
const lightOf = (colour, glows = "") => ({ light: colour, steps: { 1: 0.05, 2: 0.1, 3: 0.17, 4: 0.26, 5: 0.37, 6: 0.5, 7: 0.65, 8: 0.84 }, by: answers(glows) })
// Fewer steps, for an anim with another veil in it: a GIF holds 255 colours
const glowingFew = (c, at, near) => field(c, [0, 0, BOX.w, BOX.h], at, [0.08, 0.2, 0.4, 0.66], "1234", 0.14, near)
// The same steps for the engine's lights(): c.lights([[x, y, power, reach], ...], { ...FEW_STEPS, falloff: 1.3 })
const LIGHT_STEPS = { keys: "12345678", marks: LIGHT_MARKS, band: 0.12 }
const FEW_STEPS = { keys: "1234", marks: [0.08, 0.2, 0.4, 0.66], band: 0.14 }
// Where lights [x, y, power, far] reach, for field's near: far px round each, 1/squash as far up and down
const reachOf = (lights, squash = 1) => [Math.floor(Math.min(...lights.map((l) => l[0] - l[3]))), Math.floor(Math.min(...lights.map((l) => l[1] - l[3] / squash))),
  Math.ceil(Math.max(...lights.map((l) => l[0] + l[3]))) + 1, Math.ceil(Math.max(...lights.map((l) => l[1] + l[3] / squash))) + 1]
const fewLightOf = (colour, glows = "") => ({ light: colour, steps: { 1: 0.08, 2: 0.2, 3: 0.4, 4: 0.66 }, by: answers(glows) })
// A ring on the floor, thicker on its near half, broken into turning dashes: share of each 30 degrees drawn, turn in degrees; it lies on the floor at row cy
function floorRing(c, cx, cy, rx, ry, key, share = 1, turn = 0) {
  c.onFloor(cy)
  const steps = Math.max(12, Math.ceil(2 * Math.PI * rx))
  for (let i = 0; i < steps; i++) {
    const deg = (i / steps) * 360
    if (share < 1 && (((deg + turn) % 30) + 30) % 30 > share * 30) continue
    const a = (deg * Math.PI) / 180
    const [x, y] = [Math.round(cx + rx * Math.cos(a)), Math.round(cy + ry * Math.sin(a))]
    c.px(x, y, key)
    if (Math.sin(a) > 0.2) c.px(x, y + 1, key)
  }
}
// A jagged line from a to b: each stretch splits at a middle pushed sideways, less each time; fine seeds the last splits
function jag(a, b, seed, rough = 0.28, depth = 5, fine = seed) {
  let pts = [a, b]
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]]
    for (let i = 1; i < pts.length; i++) {
      const [p, q] = [pts[i - 1], pts[i]]
      const push = (hash(d >= 3 ? fine : seed, d * 97 + i) - 0.5) * rough * 2
      next.push([(p[0] + q[0]) / 2 - (q[1] - p[1]) * push, (p[1] + q[1]) / 2 + (q[0] - p[0]) * push], q)
    }
    pts = next
  }
  return pts
}
function zapOn(pen, pts, [wide, mid, thin]) {
  // A line through points (as jag gives) in up to three widths, wide and dark to thin and light: wide a 3 px square, mid a cross, thin the px, null leaves one out.
  // Kept inside: dgpx_list shows what is above each name and the kit is near its budget.
  const cells = along(pts)
  if (wide) for (const [x, y] of cells) pen.rect(x - 1, y - 1, 3, 3, wide)
  if (mid) for (const [x, y] of cells) { pen.rect(x - 1, y, 3, 1, mid); pen.rect(x, y - 1, 1, 3, mid) }
  if (thin) for (const [x, y] of cells) pen.px(x, y, thin)
}
// A spike from a point: wide at the root, in keys from the root out
function spike(c, x, y, deg, long, keys) {
  const [dx, dy] = dirOf(deg)
  for (let s = 0; s < long; s++) {
    const share = s / long
    const half = Math.max(1, Math.round((1 - share) * 3.4))
    c.rect(Math.round(x + dx * s - half / 2), Math.round(y + dy * s - half / 2), half, half, keys[Math.min(keys.length - 1, Math.floor(share * keys.length))])
  }
}

// A round dot of radius r at (x, y) on a pen, by the px whose middles are in it; a px when smaller than one, nothing under 0.3
function discOn(pen, x, y, r, key) {
  if (r < 0.3) return
  if (r < 0.75) return pen.px(Math.round(x), Math.round(y), key)
  const far = Math.ceil(r)
  const [cx, cy] = [Math.round(x), Math.round(y)]
  for (let b = cy - far; b <= cy + far; b++) for (let a = cx - far; a <= cx + far; a++) if ((a - x) ** 2 + (b - y) ** 2 <= r * r) pen.px(a, b, key)
}

// A stickman's head circle, 6.5 px round a head point (c.point("head", ...)), for an effect asked to keep off faces; inHeads: is (x, y) in
// any of them; behindHeadsOn: a pen that leaves out what falls in them.
const HEAD_R = 6.5
const inHeads = (heads, x, y, r = HEAD_R) => heads.some((h) => (x - h[0]) ** 2 + (y - h[1]) ** 2 <= r * r)
const behindHeadsOn = (pen, heads, r = HEAD_R) => ({
  px: (x, y, key) => inHeads(heads, x, y, r) || pen.px(x, y, key),
  rect: (x, y, w, h, key) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) inHeads(heads, x + i, y + j, r) || pen.px(x + i, y + j, key)
  },
  run: (lo, hi, y, key) => {
    let from = lo
    for (let x = lo; x <= hi + 1; x++) {
      if (x <= hi && !inHeads(heads, x, y, r)) continue
      if (from < x) pen.run(from, x - 1, y, key)
      from = x + 1
    }
  },
})

// The jittered point of grid cell (a, b) for a seed and its fate (0 to 1), for round lobes that meet at seams; cached, as a ball asks thousands of times a frame
const CELL_POINTS = new Map()
function cellPoint(a, b, seed) {
  const id = (a + 64) * 4096 + b + 64 + seed * 16777216
  let p = CELL_POINTS.get(id)
  if (!p) CELL_POINTS.set(id, (p = [a + 0.15 + 0.7 * hash(a + seed * 131, b), b + 0.15 + 0.7 * hash(a, b + seed * 977), hash(a + seed * 37, b + seed * 53)]))
  return p
}
function ballAt(nx, ny) {
  // Where a px of a ball faces, from (nx, ny): longitude and latitude (radians, 0 facing out) and nz (0 at the rim to 1 in the middle). Kept inside, as zapOn.
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
  return [Math.atan2(nx, nz), Math.asin(Math.max(-1, Math.min(1, ny))), nz]
}
