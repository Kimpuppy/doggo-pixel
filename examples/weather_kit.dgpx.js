// What the weather examples share: loops where each thing goes round a whole number of times, repeating noise, layered rain with
// splashes, sheets of rain, puddles, billows of dust, and a room with no one in it. Includes stickman and fx_kit.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")

const WEATHER_STEP = 40
const loopMs = (loop) => times(loop / WEATHER_STEP, WEATHER_STEP)

// Smooth noise that repeats every `round` cells across, so a sheet slid by whole widths closes its loop
function smoothRound(x, y, seed, round) {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const [u, w] = [soft(x - i), soft(y - j)]
  const i0 = ((i % round) + round) % round
  const i1 = (i0 + 1) % round
  const [a, b] = [seed * 131, j + seed * 977]
  const p = rand(i0 + a, b) + (rand(i1 + a, b) - rand(i0 + a, b)) * u
  const q = rand(i0 + a, b + 1) + (rand(i1 + a, b + 1) - rand(i0 + a, b + 1)) * u
  return p + (q - p) * w
}
// A sheet of it once: w px across (repeating) and h down (the room's unless told), in cells `wide` x `tall` px; read as sheet[y *
// w + x]
const sheetOf = (wide, tall, seed, w = BOX.w, h = BOX.h) => Array.from({ length: w * h }, (_, i) => smoothRound((i % w) / wide, Math.floor(i / w) / tall, seed, w / wide))

// Rain: drops in a layer, each falling k times a loop and landing somewhere new each time, leaning with the wind; a splash where
// each lands, and onLand(pen, x, ground, frame) for more. A layer:
// { n, k, long, lean, land: [from, to], seed, keys: [head, body, splash, faint], crown, ring, onLand }
const RAIN_TOP = -12
const SPLASH_MS = 200
function rainOn(pen, t, loop, { n, k, long, lean, land, seed, keys, crown, ring, onLand }) {
  const fall = loop / k
  for (let i = 0; i < n; i++) {
    const [round, u] = cycle(t, loop, k, rand(i, seed))
    const at = (r) => {
      const ground = Math.round(land[0] + (land[1] - land[0]) * rand(i * 3 + 1, seed + r * 17))
      return [(160 + lean * (ground - RAIN_TOP)) * rand(i * 3 + 2, seed + r * 17), ground]
    }
    const [x1, g1] = at(round)
    const y = RAIN_TOP + (g1 - RAIN_TOP) * u
    for (let s = 0; s < long; s++) pen.px(Math.round(x1 - lean * (g1 - y + s)), Math.round(y - s), s < 2 ? keys[0] : s < long * 0.6 || !keys[3] ? keys[1] : keys[3])
    // last time round's splash, in this round's first ms
    const since = u * fall
    if (since < SPLASH_MS) {
      const [x0, g0] = at((round + k - 1) % k)
      splashAt(pen, Math.round(x0), g0, Math.floor(since / WEATHER_STEP), keys, crown, ring)
    }
    if (onLand && since < 240) {
      const [x0, g0] = at((round + k - 1) % k)
      onLand(pen, Math.round(x0), g0, Math.floor(since / WEATHER_STEP))
    }
  }
}
// A drop landing: a dot far off; nearer, a crown thrown up; nearest, a ring spreading on the wet floor, thinning as it widens
function splashAt(pen, x, g, f, [head, body, low, faint = low], crown, ring) {
  if (!crown) {
    if (f === 0) pen.px(x, g, body)
    return
  }
  if (f === 0) {
    pen.px(x, g, body)
    pen.px(x - 1, g - 1, head)
    pen.px(x + 1, g - 1, head)
  } else if (f === 1) {
    pen.px(x - 2, g - 2, body)
    pen.px(x + 2, g - 2, body)
    for (const dx of [-2, -1, 1, 2]) pen.px(x + dx, g, low)
  } else if (ring) {
    const [rx, ry, every] = [[3, 1, 1], [4.5, 1.2, 2], [6, 1.5, 3]][f - 2]
    const n = Math.round(rx * 5)
    for (let i = 0; i < n; i += every) pen.px(Math.round(x + rx * Math.cos((2 * Math.PI * i) / n)), Math.round(g + ry * Math.sin((2 * Math.PI * i) / n)), f === 2 ? low : faint)
  }
}
// Sheets of rain: slanted bands, some thicker, drifting one room's width a loop with the wind, as a veil's strengths; `breakup`
// breaks the bands up and down, `streaks` of the slant's columns are left out
// { lean, sheet, breakup, marks: [thin, thick], keys: [thin, thick], streaks, top, bottom }
function sheetsOn(c, t, loop, { lean, sheet, breakup, marks, keys, streaks = 0, top = 0, bottom = 96 }) {
  const shift = (160 * t) / loop
  const rows = []
  for (let y = top; y < bottom; y++) {
    let row = ""
    for (let x = 0; x < 160; x++) {
      const xs = (((Math.round(x - lean * y - shift)) % 160) + 160) % 160
      if (streaks && rand(xs, Math.floor(y / 7) + 300) < streaks) {
        row += "."
        continue
      }
      const v = sheet[xs] * (0.5 + 0.5 * breakup[y * 160 + xs]) + (ditherAt(x, y) - 0.5) * 0.08
      row += v > marks[1] ? keys[1] : v > marks[0] ? keys[0] : "."
    }
    rows.push(row)
  }
  c.grid(0, top, rows.join("\n"))
}

// ---- Wet ground
// Puddles: each [middle x, middle y, half width, half height, seed], ragged at the edge; per px of the room { which, depth } (which puddle, -1 for none, and how far in)
function puddlesOf(list, w = BOX.w, h = BOX.h) {
  const which = new Array(w * h).fill(-1)
  const depth = new Array(w * h).fill(0)
  list.forEach(([cx, cy, rx, ry, seed], n) => {
    for (let y = Math.max(79, Math.floor(cy - ry - 2)); y <= Math.min(h - 1, cy + ry + 2); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx - 3)); x <= Math.min(w - 1, cx + rx + 3); x++) {
        const dx = (x - cx) / rx
        const dy = (y - cy) / ry
        const d = Math.sqrt(dx * dx + dy * dy) + (smoothRound(x / 5, y / 2, seed, 32) - 0.5) * 0.5
        if (d < 1) {
          which[y * w + x] = n
          depth[y * w + x] = 1 - d
        }
      }
    }
  })
  return { which, depth }
}
// ---- Billows of dust or sand:
// Each a row of round bumps on a flat foot, lit across each bump's top, worked out once into a sheet repeating every w px.
// A billow: [middle x, foot y, width, height, seed]; band: rows filled across; lean: px right per px up; flat: bump squash;
// torn: share of top and right edges torn into streaks; tear: [shortest, longest] px
function billowSheet(list, [body, lit], { band = [96, 0], lean = 0, flat = 1, torn = 0, tear = [3, 10], w = BOX.w, h = BOX.h } = {}) {
  const circles = []
  for (const [cx, foot, wide, high, seed] of list) {
    const n = Math.max(3, Math.round(wide / 14))
    for (let i = 0; i < n; i++) {
      const r = high * (0.4 + 0.35 * rand(i, seed))
      circles.push([cx - wide / 2 + (wide * (i + 0.5)) / n + 4 * (rand(i, seed + 1) - 0.5), foot - r * flat * (0.8 + 0.3 * rand(i, seed + 2)), r, foot])
    }
    circles.push([cx + 6 * (rand(9, seed) - 0.5), foot - high * 0.62 * flat, high * 0.58, foot])
  }
  const cells = new Array(w * h).fill(".")
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let best = 0
    let up = 0
    for (const [cx, cy, r, foot] of circles) {
      if (y > foot) continue
      const dx = ((((x - lean * (foot - y) - cx) % w) + w * 1.5) % w) - w / 2
      const d = y > cy && Math.abs(dx) < r ? Math.abs(dx) / r : Math.sqrt(dx * dx + ((y - cy) / flat) ** 2) / r
      if (d < 1 && 1 - d > best) {
        best = 1 - d
        up = (cy - y) / (r * flat)
      }
    }
    if (best > 0) cells[y * w + x] = up > 0.5 ? lit : body
    else if (y >= band[0] && y <= band[1]) cells[y * w + x] = body
  }
  // torn tops: streaks right from some px of the top and right edges over the empty room, broken once
  if (torn) {
    const edge = []
    for (let y = 1; y < h; y++) for (let x = 0; x < w; x++) if (cells[y * w + x] !== "." && (cells[(y - 1) * w + x] === "." || cells[y * w + ((x + 1) % w)] === ".")) edge.push([x, y])
    for (const [x, y] of edge) {
      if (rand(x, y + 900) > torn) continue
      const long = tear[0] + Math.floor((tear[1] - tear[0] + 1) * rand(x, y + 901))
      const lift = rand(x, y + 902) < 0.5 ? 0 : 1
      for (let s = 1; s <= long; s++) {
        if (s === Math.floor(long * 0.6)) continue
        const i = (y - lift) * w + ((x + s) % w)
        if (cells[i] === ".") cells[i] = lit
      }
    }
  }
  return cells
}
// A sheet's rows from top to bottom, slid right by shift px
function sheetOn(c, sheet, shift, top, bottom, w = BOX.w) {
  const k = ((Math.round(shift) % w) + w) % w
  const rows = []
  for (let y = top; y < bottom; y++) {
    let row = ""
    for (let x = 0; x < w; x++) row += sheet[y * w + ((x - k + w) % w)]
    rows.push(row)
  }
  c.grid(0, top, rows.join("\n"))
}
// The room's dim in x over y, in the file's own keys: darker overhead, dithered between high up
function dimOn(c) {
  const rows = []
  for (let y = 0; y < 96; y++) {
    let row = ""
    for (let x = 0; x < 160; x++) row += (y - 6) / 32 < ditherAt(x, y) ? "x" : "y"
    rows.push(row)
  }
  c.grid(0, 0, rows.join("\n"))
}

// The room, what lies far back and what comes in front, as a loop, with no one in it
const weather = (name, behind, front) => anim(name, { ...STAGE, loop: true, tracks: ["room", ...behind, ...front] })

// A gust once a loop of loopMs, from gust[0] for gust[1] ms: its strength at a time, and how far it has pushed a thing by then
// (push px a loop, for the nearest layer)
function gusts(loopMs, gust, push) {
  const gustAt = (t) => {
    const u = ((((t - gust[0]) % loopMs) + loopMs) % loopMs) / gust[1]
    return u > 0 && u < 1 ? Math.sin(Math.PI * u) ** 2 : 0
  }
  const sums = [0]
  let s = 0
  for (let ms = 0; ms < loopMs; ms += 10) {
    s += gustAt(ms + 5)
    sums.push(s)
  }
  const pushed = sums.map((v) => (v / s) * push)
  const pushAt = (t) => {
    const n = Math.floor(t / loopMs)
    const r = (t - n * loopMs) / 10
    const i = Math.min(Math.floor(r), pushed.length - 2)
    return n * push + pushed[i] + (pushed[i + 1] - pushed[i]) * (r - i)
  }
  return { gustAt, pushAt }
}

// Rings where a drop lands in a puddle, frame f: up to most frames, wider by grow px a frame; keys: first two frames, then on,
// then from deep; from a share of the drops when share is below 1
function ripples(puddles, { most, grow, deep, share = 1, keys = "ERQ" }) {
  const [fresh, wider, dark] = keys
  return (pen, x, g, f) => {
    if (puddles.which[g * 160 + x] < 0 || f > most || (share < 1 && rand(x, g) > share)) return
    const [rx, ry] = [2 + grow * f, 0.6 + 0.35 * f]
    const n = Math.round(rx * 6)
    for (let i = 0; i < n; i++) {
      if (f > 2 && i % (f - 1)) continue
      const [px, py] = [Math.round(x + rx * Math.cos((2 * Math.PI * i) / n)), Math.round(g + ry * Math.sin((2 * Math.PI * i) / n))]
      if (puddles.which[py * 160 + px] >= 0) pen.px(px, py, f < 2 ? fresh : f < deep ? wider : dark)
    }
  }
}
