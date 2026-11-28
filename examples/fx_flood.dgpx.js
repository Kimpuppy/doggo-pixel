// The walls crack and water pours in, runs over the floor and fills the room, falls away at once, and what is left dries up. What
// is under it shows through, bluer lower down, with light coming down in it. No one is in the room.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal({ C: "#1f78bf", B: "#4a9dd6", L: "#7fd0f0", w: "#eefbff" }) // the water, dark to light
pal({ D: "#0e3f73", E: "#2a7fc4", G: "#6cc4ee", H: "#e8f8ff" }) // the jets, dark to light
const JET_VEIL = { mix: "#2a7fc4", steps: { D: 0.45, E: 0.72 } } // what is behind them shows a little through their edge and body; their stripes are solid
pal({ T: "#5b88bd", U: "#4f5f8e", Y: "#7fb4dc" }) // the wall near the top, lit from above in two steps, and the light coming down
pal({ u: "#3f7fa8", v: "#34709c", x: "#2a6190", y: "#205284" }) // what a veil's steps mean, as its picture looks alone
const WATER = { mix: "#0e4f8f", steps: { u: 0.28, v: 0.42, x: 0.56, y: 0.72 } }

// Timing (ms): the crack, then the two jets
const [CRACK, JET_ONE, JET_TWO] = [200, 240, 360]
const [RISE, FULL, STOP, TURN, DRAINED, DRY, END] = [800, 2720, 2640, 3120, 3680, 4160, 4480]
const FRAMES = END / 40
const [FLOOR_ROW, TOP_ROW] = [79, 26]

// How high it stands, and at a column, with its waves and slope
const levelNow = (t) => {
  if (t < RISE) return FLOOR_ROW
  if (t < TURN) return FLOOR_ROW - (FLOOR_ROW - TOP_ROW) * (1 - (1 - seg(t, RISE, FULL)) ** 1.6)
  return TOP_ROW + (FLOOR_ROW - TOP_ROW) * seg(t, TURN, DRAINED) ** 2
}
// The jets
const CRACKS = [
  [[2, 14], [[4, 10], [3, 6], [6, 2]], [[3, 18], [6, 22], [5, 27], [8, 31]], [[5, 22], [9, 21]]],
  [[157, 22], [[155, 18], [156, 13], [153, 9]], [[156, 26], [153, 30], [154, 35], [151, 40]], [[153, 30], [149, 29]]],
]
const JETS = [{ hole: CRACKS[0][0], way: 1, power: 0.075, from: JET_ONE }, { hole: CRACKS[1][0], way: -1, power: 0.06, from: JET_TWO }]
const FALL = 0.00042
const landing = (jet, t) => {
  const s = Math.sqrt(Math.max(0, levelNow(t) - jet.hole[1]) / FALL)
  return [jet.hole[0] + jet.way * jet.power * s, s]
}
const pouring = (jet, t) => t >= jet.from + 240 && t < STOP + 80
// It heaves where they land, up and down
const bumpsAt = once((t) => JETS.filter((jet) => pouring(jet, t)).map((jet) => [landing(jet, t)[0], 1.6 * Math.sin(t * 0.021)]))
const surfaceAt = (x, t) => {
  const rough = seg(t, RISE - 120, RISE + 400) * (1 - seg(t, DRAINED - 120, DRAINED)) * (t < TURN ? 1 : 1.6)
  const slope = (t < TURN ? 2 * Math.sin(t * 0.0026) * (1 - seg(t, STOP, TURN)) : 4 * (1 - seg(t, DRAINED - 200, DRAINED))) * ((x - 80) / 80)
  const heave = bumpsAt(t).reduce((sum, [at, power]) => sum + power * Math.exp(-(((x - at) / 11) ** 2)), 0)
  return levelNow(t) + rough * (1.3 * Math.sin(x * 0.11 + t * 0.006) + 0.8 * Math.sin(x * 0.27 - t * 0.011) + 0.5 * Math.sin(x * 0.53 + t * 0.014)) + slope + heave
}
const columns = once((t) => Array.from({ length: 160 }, (_, x) => Math.round(surfaceAt(x, t))))
// On the floor it comes in from both sides and meets in the middle; at the end it dries from the outside in
const [leftFront, rightFront] = [(t) => 92 * out(seg(t, 360, 880)), (t) => 159 - 92 * out(seg(t, 480, 880))]
const edgeAt = (y, t) => 5 * Math.sin(y * 0.42 + 1) + 2 * Math.sin(y * 1.3 + t * 0.01)
// What is left as it dries: ragged puddles that shrink and split, more toward the middle; worked out once
const PUDDLED = Array.from({ length: 160 * 96 }, (_, i) => {
  const [x, y] = [i % 160, Math.floor(i / 160)]
  return 0.75 * smooth(x / 10, y / 2.4, 87) + 0.25 * smooth(x / 4, y / 1.5, 88) - 0.25 * (Math.abs(x - 80) / 80)
})
// Whether a px of the floor is wet at a time, with what each row shares worked out once
const floorAt = (t) => {
  const edges = []
  for (let y = FLOOR_ROW; y < 96; y++) edges[y] = edgeAt(y, t)
  if (t >= DRAINED) {
    const dry = 0.95 * soft(seg(t, DRAINED, DRY))
    return (x, y) => PUDDLED[y * 160 + x] > dry
  }
  const [left, right] = [leftFront(t), rightFront(t)]
  return (x, y) => x + edges[y] < left || x - edges[y] > right
}

// What the water does to the room: bluer lower down
fx("flood_water", { ...BOX, ms: times(FRAMES, 40) }, (c) => {
  const t = c.t
  if (t < 360 || t >= DRY) return
  const tops = columns(t)
  const y0 = Math.max(0, Math.min(...tops) - 1)
  const [low, onFloor] = [levelNow(t) >= FLOOR_ROW - 1, floorAt(t)]
  const rows = []
  for (let y = y0; y < 96; y++) {
    let row = ""
    for (let x = 0; x < 160; x++) {
      if (y < tops[x] || (y >= FLOOR_ROW && low && !onFloor(x, y))) {
        row += "."
        continue
      }
      const dither = ((ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.05
      const v = 0.1 + 0.72 * ((y - tops[x]) / 60)
      row += v > 0.62 + dither ? "y" : v > 0.46 + dither ? "x" : v > 0.3 + dither ? "v" : v > -0.5 + dither ? "u" : "."
    }
    rows.push(row)
  }
  c.grid(0, y0, rows.join("\n"))
})

const jetPoint = (jet, s) => [jet.hole[0] + jet.way * jet.power * s, jet.hole[1] + FALL * s * s]
const disc = (layer, x, y, r, key) => {
  const [cx, cy, n] = [Math.round(x), Math.round(y), Math.round(r)]
  for (let dy = -n; dy <= n; dy++) {
    const half = Math.floor(Math.sqrt(Math.max(0, n * n + 1 - dy * dy)))
    layer.rect(cx - half, cy + dy, 2 * half + 1, 1, key)
  }
}
fx("flood_back", { ...BOX, ms: times(FRAMES, 40), hits: [{ frame: CRACK / 40 + 1, shake: { amp: 1, ms: 120 } }] }, (c) => {
  const t = c.t
  const layer = canvas()
  const open = seg(t, CRACK, CRACK + 80)
  const closed = soft(seg(t, DRAINED, DRY))
  if (open > 0 && closed < 1) {
    for (const [hole, ...arms] of CRACKS) {
      for (const arm of arms) {
        for (const [x, y] of along([hole, ...arm.slice(0, Math.ceil(open * arm.length))])) if (hash(x, y) > closed) layer.px(x, y, "b")
      }
      if (closed < 0.5) for (const [x, y] of along([[hole[0] - 1, hole[1] - 2], [hole[0] + 1, hole[1] + 2]])) layer.px(x, y, "k")
    }
  }
  if (t >= RISE && t < DRAINED) {
    const tops = columns(t)
    for (let x = 0; x < 160; x++) {
      const rows = Math.sin(x * 0.19 + t * 0.004) + Math.sin(x * 0.07 - t * 0.003) > 0.3 ? 2 : 1
      layer.rect(x, tops[x] - rows, 1, rows, "C")
      if (Math.sin(x * 0.31 + t * 0.008) + Math.sin(x * 0.13 - t * 0.005) > 1.1) layer.px(x, tops[x] - rows, "B")
    }
  }
  // lit from above: the wall is lighter near the top in two steps, with a few narrow shafts of dots coming down, all under the water
  if (t >= RISE && t < DRAINED) {
    const tops = columns(t)
    const lit = seg(t, RISE, RISE + 300) * (1 - seg(t, TURN, TURN + 200))
    const shafts = []
    for (let twice = 0; twice < 2 * 160 + FLOOR_ROW; twice++) {
      const slant = twice / 2
      shafts.push(lit * (Math.sin(slant * 0.14 + t * 0.0016) * Math.sin(slant * 0.05 - t * 0.0007 + 1)) ** 2)
    }
    for (let x = 0; x < 160; x++) {
      for (let y = tops[x]; y < FLOOR_ROW - 1; y++) {
        const [d, even] = [y - tops[x], (x + y) % 2 === 0]
        if (d < 4 || (d < 8 && even)) layer.px(x, y, "T")
        else if (d < 14 || (d < 20 && even) || (d < 26 && x % 2 === 0 && y % 2 === 0)) layer.px(x, y, "U")
        const shaft = shafts[2 * x + y]
        if (shaft > 0.5 && ((d < 14 && even) || (d < 30 && x % 2 === 0 && y % 2 === 0))) layer.px(x, y, "Y")
      }
    }
  }
  layer.done(c)
})

// The jets: thin where they come out, an edge, a body, and stripes down the middle
fx("flood_jets", { ...BOX, ms: times(FRAMES, 40) }, (c) => {
  const t = c.t
  const layer = canvas()
  for (const jet of JETS) {
    if (t < jet.from) continue
    const [, end] = landing(jet, t)
    const [head, tail] = [Math.min(end, t - jet.from), Math.max(0, t - STOP - (jet.from - JET_ONE))]
    for (let s = tail; s < head; s += 8) {
      const [x, y] = jetPoint(jet, s)
      const r = (1.2 + s * 0.005) * (1 - seg(t, STOP, STOP + 240) * 0.6) * (1 + 0.22 * Math.sin(s * 0.07 - t * 0.02))
      disc(layer, x, y, r + 0.5, "D")
    }
    for (let s = tail; s < head; s += 8) {
      const [x, y] = jetPoint(jet, s)
      const r = (0.8 + s * 0.004) * (1 - seg(t, STOP, STOP + 240) * 0.6) * (1 + 0.22 * Math.sin(s * 0.07 - t * 0.02))
      disc(layer, x, y, r, "E")
      const streak = Math.sin(s * 0.05 - t * 0.022)
      if (streak > -0.2) layer.rect(Math.round(x) - jet.way, Math.round(y), 2, 1, streak > 0.6 ? "H" : "G")
    }
  }
  layer.done(c)
})

// What lies on it: the crest, foam, spray where the jets land, and bubbles rising off the floor
const BUBBLES = Array.from({ length: 54 }, (_, i) => ({ at: 1000 + hash(i, 1) * 2200, x: 12 + hash(i, 2) * 136, y: 66 + hash(i, 3) * 18, speed: 0.026 + hash(i, 4) * 0.03, big: hash(i, 5) > 0.72, turn: hash(i, 6) * 6.28 }))
const SPRAYS = JETS.flatMap((jet, j) => Array.from({ length: 56 }, (_, i) => ({ jet, at: jet.from + 240 + (i * (STOP - jet.from - 240)) / 56, way: (hash(i, 11 + j) - 0.5) * 0.17, up: 0.06 + hash(i, 13 + j) * 0.11 })))
fx("flood_top", { ...BOX, ms: times(FRAMES, 40) }, (c) => {
  const t = c.t
  const layer = canvas()
  const tops = columns(t)
  if (t >= RISE - 40 && t < DRAINED) {
    for (let x = 0; x < 160; x++) {
      const light = Math.sin(x * 0.37 - t * 0.012) + Math.sin(x * 0.11 + t * 0.007) + 0.6 * Math.sin(x * 0.71 + t * 0.017)
      layer.px(x, tops[x], light > 1.45 ? "w" : light > 0.2 ? "L" : "B")
      if ((x + tops[x]) % 2 === 0) layer.px(x, tops[x] + 1, "C")
    }
  }
  if (t >= 360 && leftFront(t) < rightFront(t)) {
    for (let y = FLOOR_ROW; y < 96; y++) {
      const edge = edgeAt(y, t)
      for (const x of [Math.round(leftFront(t) - edge), Math.round(rightFront(t) + edge)]) {
        if (x > 0 && x < 159) layer.px(x, y, hash(y, Math.floor(t / 80)) > 0.7 ? "w" : "L")
      }
    }
  }
  // the puddles left as it dries: a light dotted rim along each one's far edge
  if (t >= DRAINED && t < DRY) {
    const wet = floorAt(t)
    for (let y = FLOOR_ROW + 1; y < 96; y++) for (let x = 0; x < 160; x++) if ((x + 2 * y) % 4 === 0 && wet(x, y) && !wet(x, y - 1)) layer.px(x, y, "L")
  }
  for (const jet of JETS) {
    if (t < jet.from + 240 || t >= STOP + 200) continue
    const [x] = landing(jet, t)
    if (t < STOP + 80) {
      for (let i = 0; i < 44; i++) {
        const wide = (hash(i, 41) - 0.5) * 24
        const fx_ = Math.round(x + wide)
        if (fx_ < 0 || fx_ > 159) continue
        const up = hash(i, 42) * 7 * (1 - Math.abs(wide) / 12.5)
        if (hash(i, Math.floor(t / 40) + 43) > 0.42) layer.px(fx_, Math.round(surfaceAt(fx_, t) - up), Math.abs(wide) < 6 ? "w" : up > 2 ? "L" : "B")
      }
    }
    for (let i = 0; i < 3; i++) {
      const out_ = (t * 0.0022 + i / 3) % 1
      for (const side of [-1, 1]) {
        const ring = Math.round(x + side * (5 + 26 * out_))
        for (let n = 0; n < 4 && out_ < 0.8; n++) {
          const at = ring + side * n
          if (at >= 0 && at < 160) layer.px(at, tops[at], out_ < 0.35 ? "w" : "L")
        }
      }
    }
  }
  for (const s of SPRAYS) {
    const dt = t - s.at
    if (dt < 0 || dt > 460) continue
    const [x0] = landing(s.jet, s.at)
    const [x, y] = [x0 + s.way * dt, surfaceAt(x0, s.at) - s.up * dt + 0.0005 * dt * dt]
    if (y < surfaceAt(x, t) && y >= 0 && x >= 0 && x < 160) layer.px(Math.round(x), Math.round(y), dt < 160 ? "w" : "L")
  }
  if (t < DRAINED) {
    for (const b of BUBBLES) {
      const dt = t - b.at
      if (dt < 0) continue
      const [x, y] = [Math.round(b.x + 1.4 * Math.sin(dt * 0.012 + b.turn)), Math.round(b.y - b.speed * dt)]
      if (x < 0 || x > 159 || y <= tops[x] + 1 || b.y <= surfaceAt(b.x, b.at) + 2) continue
      if (b.big) {
        for (const [a, d] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) layer.px(x + a, y + d, "L")
        layer.px(x, y - 1, "w")
      } else layer.px(x, y, "L")
    }
  }
  layer.done(c)
})

anim("flood", { ...STAGE, tracks: ["room", { asset: "flood_back", ...SPOT }, { asset: "flood_jets", ...SPOT, veil: JET_VEIL }, { asset: "flood_water", ...SPOT, veil: WATER }, { asset: "flood_top", ...SPOT }] })
