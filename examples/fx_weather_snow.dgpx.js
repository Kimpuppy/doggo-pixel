// Snow. A cold night: the room darkens to blue and snow falls in three layers, the nearest soft squares, each swaying; a pale haze hangs over the far drifts. Snow lies on the floor, banked against the wall,
// glinting. Once a loop a gust sweeps the falling snow right and blows snow off the ground in streaks and a haze. A loop, with no one in the room.
format(1)
include("weather_kit.dgpx.js")
pal({ A: "#ffffff", B: "#dde8f6", C: "#a9bcd8", D: "#7c8db0" }) // the falling snow, white to dim
pal({ G: "#f2f6fc", H: "#c8d4e8", I: "#98a9c8", J: "#6f7f9f" }) // the snow lying: lit, snow, shade, deep shade
pal({ x: "#30374e", y: "#3a4259" }) // the cold night's dim, overhead and lower, as its picture looks alone
pal({ m: "#7a849c", n: "#99a2b8" }) // the haze of blown snow, thin and thick, as its picture looks alone
pal({ v: "#7a849c", w: "#99a2b8" }) // the low haze over the far drifts, thin and thick, as its picture looks alone

const SNOW_MS = 3840
const SNOW_TOP = -4

// ---- The gust: once a loop, its strength at a time and how far it has pushed a thing by then (px, nearest layer), summed over time past the loop so the haze and blown snow are not empty at both ends
const GUST = [3240, 900]
const PUSH = 46
const { gustAt, pushAt } = gusts(SNOW_MS, GUST, PUSH) // the kit's

// ---- Falling snow. A layer: { n, k, land: [from, to], drift, sway, seed, flake, gust }; gust is how much of the push it takes, less far off
const FAR = { n: 90, k: 1, land: [77, 80], drift: 8, sway: 2, seed: 11, flake: "far", gust: 0.45 }
const MID = { n: 48, k: 2, land: [80, 86], drift: 12, sway: 3, seed: 23, flake: "mid", gust: 0.7 }
const NEAR = { n: 16, k: 3, land: [86, 95], drift: 18, sway: 4, seed: 37, flake: "near", gust: 1 }
const LIE_MS = 320
function flakeOn(pen, x, y, flake, i) {
  const [cx, cy] = [Math.round(x), Math.round(y)]
  if (flake === "far") return pen.px(cx, cy, i % 4 ? "D" : "C")
  if (flake === "mid") return pen.px(cx, cy, i % 3 ? "B" : "A")
  // the nearest: a soft square of four, its lit corner white; a few of two, falling edge on
  if (i % 5 === 0) {
    pen.px(cx, cy, "A")
    pen.px(cx + 1, cy, "C")
    return
  }
  pen.rect(cx, cy, 2, 2, "B")
  pen.px(cx, cy, "A")
  pen.px(cx + 1, cy + 1, "C")
}
function snowOn(pen, t, { n, k, land, drift, sway, seed, flake, gust }) {
  const fall = SNOW_MS / k
  for (let i = 0; i < n; i++) {
    const [round, u] = cycle(t, SNOW_MS, k, rand(i, seed))
    const path = (r, v) => {
      const ground = Math.round(land[0] + (land[1] - land[0]) * rand(i * 5 + 1, seed + r * 17))
      const x0 = -drift - PUSH * gust + (160 + drift + PUSH * gust) * rand(i * 5 + 2, seed + r * 17)
      const swings = 1 + Math.floor(2 * rand(i * 5 + 3, seed))
      const ph = rand(i * 5 + 4, seed)
      return [x0 + drift * v + sway * Math.sin(2 * Math.PI * (v * swings + ph)), SNOW_TOP + (ground - SNOW_TOP) * v]
    }
    const began = t - u * fall
    const [x, y] = path(round, u)
    flakeOn(pen, x + (pushAt(t) - pushAt(began)) * gust, y - 5 * gust * gustAt(t), flake, i)
    // last time round's flake, lying a moment where it landed
    const since = u * fall
    if (flake !== "far" && since < LIE_MS) {
      const [lx, ly] = path((round + k - 1) % k, 1)
      pen.px(Math.round(lx + (pushAt(began) - pushAt(began - fall)) * gust), ly, since < LIE_MS / 2 ? "A" : "G")
    }
  }
}

// ---- The snow lying. The drift against the wall: its top a smooth noise, banked high in the corners, lit where it rises and shaded blue where it falls away, deeper the steeper. A few low mounds on the floor
const driftTop = (x) => Math.round(76 - 3 * smooth(x / 13, 5, 81) - 15 * soft((30 - x) / 30) - 10 * soft((x - 124) / 36))
// One more toward the middle, so that the floor there is not bare
const MOUNDS = [[26, 90, 14, 3.6], [133, 91, 17, 4], [106, 84, 8, 2.4], [68, 88, 13, 3]]
const GROUND = (() => {
  const cells = new Array(160 * 96).fill(".")
  const put = (x, y, key) => fits(x, y) && (cells[y * 160 + x] = key)
  for (let x = 0; x < 160; x++) {
    const top = driftTop(x)
    const slope = (driftTop(x + 2) - driftTop(x - 2)) / 4
    for (let y = top; y < 96; y++) {
      const down = y - top
      // rising: two rows lit; falling away: shaded as many rows as it is steep
      let key = "H"
      if (y < 79) {
        if (slope <= 0.15) key = down < (slope < -0.3 ? 2 : 1) ? "G" : "H"
        else key = down === 0 ? "H" : down < 1 + slope * 4 ? (slope > 0.7 && down < 1 + slope * 2 ? "J" : "I") : "H"
      }
      put(x, y, key)
    }
  }
  for (const [cx, cy, rx, ry] of MOUNDS) for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const [dx, dy] = [(x - cx) / rx, (y - cy) / ry]
    if (dx * dx + dy * dy >= 1) continue
    const lit = -dy - 0.5 * dx
    put(x, y, lit > 0.45 ? "G" : lit < -0.55 ? "I" : "H")
  }
  return cells
})()
// Glints on the snow: each twinkles once or twice a loop, a px coming up, a small cross at its brightest and going
const GLINTS = Array.from({ length: 16 }, (_, i) => {
  const x = Math.floor(4 + 152 * rand(i, 951))
  const onDrift = rand(i, 952) < 0.35
  return { x, y: onDrift ? driftTop(x) : 81 + Math.floor(14 * rand(i, 953)), k: 1 + Math.floor(2 * rand(i, 954)), phase: rand(i, 955), big: rand(i, 956) < 0.4 }
})
const GLINT_MS = 240
fx("snow_ground", { ...BOX, loop: true, ms: loopMs(SNOW_MS) }, (c) => {
  const cells = GROUND.slice()
  const put = (x, y, key) => fits(x, y) && (cells[y * 160 + x] = key)
  for (const g of GLINTS) {
    const [, u] = cycle(c.t, SNOW_MS, g.k, g.phase)
    const f = Math.floor((u * (SNOW_MS / g.k)) / 40)
    if (f >= GLINT_MS / 40) continue
    put(g.x, g.y, f === 0 || f === 5 ? "G" : "A")
    if (g.big && f >= 2 && f <= 3) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) put(g.x + dx, g.y + dy, "G")
  }
  c.grid(0, 0, Array.from({ length: 96 }, (_, y) => cells.slice(y * 160, y * 160 + 160).join("")).join("\n"))
})

// ---- The gust's blown snow: streaks lifted off the ground and flung right, each at its own time and place, rising and falling back, the tail longer as the gust is stronger
const BLOWN = Array.from({ length: 40 }, (_, i) => ({ at: GUST[0] + 120 + 560 * rand(i, 901), life: 360 + 300 * rand(i, 902), x0: -24 + 168 * rand(i, 903), y0: 0, rise: 3 + 9 * rand(i, 905), near: rand(i, 906) < 0.4 }))
BLOWN.forEach((b, i) => (b.y0 = b.near ? 86 + Math.floor(8 * rand(i, 904)) : driftTop(Math.max(0, Math.min(159, Math.round(b.x0)))) + 1))
function blownOn(pen, t, near) {
  for (const b of BLOWN) {
    if (b.near !== near) continue
    const a = ((((t - b.at) % SNOW_MS) + SNOW_MS) % SNOW_MS) / b.life
    if (a < 0 || a >= 1) continue
    const g = gustAt(t)
    const x = b.x0 + 70 * a + 40 * a * g
    const y = b.y0 - b.rise * Math.sin(Math.PI * a)
    const long = 2 + Math.round(4 * g)
    for (let s = 0; s < long; s++) pen.px(Math.round(x - s), Math.round(y + s * 0.2), s === 0 ? (a < 0.7 ? "A" : "B") : s < long / 2 ? "B" : "C")
  }
}
// The haze of blown snow: long low lumps over the wall above the drifts, sliding right with the gust's push, thicker with its strength, only while it blows, broken into wisps of each row's own length
const HAZE = [[12, 70, 46, 5], [70, 64, 34, 4], [100, 74, 52, 5], [150, 66, 30, 4]]
fx("snow_haze", { ...BOX, loop: true, ms: loopMs(SNOW_MS) }, (c) => {
  const g = gustAt(c.t)
  if (g < 0.03) return
  const shift = (pushAt(c.t) * 160) / PUSH
  const rows = []
  for (let y = 52; y < 96; y++) {
    let row = ""
    for (let x = 0; x < 160; x++) {
      let v = 0
      for (let k = 0; k < HAZE.length; k++) {
        const lump = HAZE[k]
        const dx = ((((x - lump[0] - shift) % 160) + 240) % 160) - 80
        const ex = dx / lump[2]
        const ey = (y - lump[1]) / lump[3]
        const d = Math.sqrt(ex * ex + ey * ey)
        if (d < 1 && 1 - d > v) v = 1 - d
      }
      const xs = ((Math.round(x - shift) % 160) + 160) % 160
      if (rand(Math.floor(xs / (4 + ((y * 7) % 9))), y + 500) < 0.4) v *= 0.3
      v = v * g + (ditherAt(x, y) - 0.5) * 0.06
      row += v > 0.42 ? "n" : v > 0.1 ? "m" : "."
    }
    rows.push(row)
  }
  c.grid(0, 52, rows.join("\n"))
})

// The low haze over the far drifts: two hard-edged steps, tops a wavy line rolling right half a room's width a loop, repeating every 80 px so it closes
fx("snow_low", { ...BOX, loop: true, ms: times(SNOW_MS / 80, 80) }, (c) => {
  const shift = (80 * c.t) / SNOW_MS
  const rows = []
  for (let y = 48; y < 80; y++) {
    let row = ""
    for (let x = 0; x < 160; x++) {
      const xs = x - shift
      const thin = 57 + 3 * Math.sin((2 * Math.PI * xs) / 80) + 2 * Math.sin((2 * Math.PI * xs) / 40 + 1)
      const thick = 67 + 2 * Math.sin((2 * Math.PI * xs) / 80 + 2.4) + 1.5 * Math.sin((2 * Math.PI * xs) / 16 + 0.6)
      row += y >= thick ? "w" : y >= thin ? "v" : "."
    }
    rows.push(row)
  }
  c.grid(0, 48, rows.join("\n"))
})

fx("snow_behind", { ...BOX, loop: true, ms: loopMs(SNOW_MS) }, (c) => {
  const pen = canvas()
  snowOn(pen, c.t, FAR)
  snowOn(pen, c.t, MID)
  blownOn(pen, c.t, false)
  pen.done(c)
})
fx("snow_front", { ...BOX, loop: true, ms: loopMs(SNOW_MS) }, (c) => {
  const pen = canvas()
  snowOn(pen, c.t, NEAR)
  blownOn(pen, c.t, true)
  pen.done(c)
})
// The cold night's dim: darker overhead, dithered between high up
fx("snow_dim", { ...BOX, loop: true, ms: [SNOW_MS] }, (c) => dimOn(c))

weather("snow", [{ asset: "snow_ground", ...SPOT }, { asset: "snow_behind", ...SPOT },
  // over the far snow too, so it reads as far off; little over the snow lying
  { asset: "snow_low", ...SPOT, veil: { mix: "#9aa8c4", steps: { v: 0.12, w: 0.22 }, by: { GHIJ: { gain: 0.3 } } } },
  { asset: "snow_haze", ...SPOT, veil: { mix: "#e6eef9", steps: { m: 0.16, n: 0.32 } } }], [
  // cold over all of it; the snow lying less, so it stays the brightest ground
  { asset: "snow_dim", ...SPOT, veil: { mix: "#101a30", steps: { x: 0.42, y: 0.28 }, by: { GHIJ: { gain: 0.45 }, ABCD: { gain: 0.35 } } } },
  { asset: "snow_front", ...SPOT }])
