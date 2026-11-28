// A sandstorm: a rippled sand floor with ribbons and hopping grains, a pale sun in the haze, great billows rolling in from the
// left, a haze thicker in each gust, grains streaking past. A loop, with no one in the room.
format(1)
include("weather_kit.dgpx.js")
pal({ A: "#f4deaa", B: "#d8b676", C: "#b28a4e", D: "#866238" }) // the grains, light to dark
pal({ G: "#c49a62", H: "#a47e4e", I: "#80603a" }) // the sand floor: lit, sand, shade
pal({ O: "#ecd4a4", U: "#d8b47e", V: "#c09a66" }) // the sun and its glow in two steps, dim, as a sun seen through sand
pal({ x: "#8c7458", y: "#a8885e", z: "#c49c64" }) // the haze, thin to thick, as its picture looks alone
pal({ h: "#a8885e", i: "#c49c64" }) // far billows, body and lit top, as their picture looks alone
pal({ q: "#8c7458", r: "#a8885e" }) // near billows, body and lit top, as their picture looks alone

const SAND_MS = 3840
const GUST_MS = 1920
const gustAt = (t) => 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / GUST_MS)

// ---- The floor: sand, its ripples wavy lines across it, each a shade with a lit crest above, nearer ones further apart
const RIPPLE_ROWS = [81, 83.5, 86.5, 90, 94]
const FLOOR = (() => {
  const cells = new Array(160 * 96).fill(".")
  for (let y = 79; y < 96; y++) for (let x = 0; x < 160; x++) cells[y * 160 + x] = "H"
  RIPPLE_ROWS.forEach((row, j) => {
    for (let x = 0; x < 160; x++) {
      const y = Math.round(row + (0.6 + j * 0.3) * Math.sin(x / (7 + j * 2) + j * 1.7) + 0.5 * Math.sin(x / 3.1 + j))
      if (y > 95) continue
      cells[y * 160 + x] = "I"
      if (y - 1 >= 79 && (x + j) % 9 !== 0) cells[(y - 1) * 160 + x] = "G"
    }
  })
  return cells
})()
// Ribbons of sand snaking along the floor: long thin noise sliding right four times a loop, thin and broken
const RIBBONS = sheetOf(20, 1.5, 13)
// Grains hopping along the floor
const HOPPERS = Array.from({ length: 16 }, (_, i) => ({ k: 4 + Math.floor(3 * rand(i, 700)), phase: rand(i, 701), seed: 720 + i * 19 }))
fx("sand_floor", { ...BOX, loop: true, ms: loopMs(SAND_MS) }, (c) => {
  const cells = FLOOR.slice()
  const shift = Math.round((640 * c.t) / SAND_MS)
  for (let y = 80; y < 96; y++) {
    for (let x = 0; x < 160; x++) {
      const v = RIBBONS[y * 160 + (((x - shift) % 160) + 160) % 160]
      if (v > 0.86) cells[y * 160 + x] = "A"
      else if (v > 0.78) cells[y * 160 + x] = "B"
    }
  }
  for (const h of HOPPERS) {
    const [round, u] = cycle(c.t, SAND_MS, h.k, h.phase)
    const floor = 81 + 12 * rand(round, h.seed)
    const hops = 2 + Math.floor(3 * rand(round, h.seed + 1))
    const [x, y] = [Math.round(-4 + 168 * u), Math.round(floor - 4 * Math.abs(Math.sin(Math.PI * hops * u)))]
    if (fits(x, y)) cells[y * 160 + x] = "A"
  }
  c.grid(0, 0, Array.from({ length: 96 }, (_, y) => cells.slice(y * 160, y * 160 + 160).join("")).join("\n"))
})

// ---- The sun: a dim disc high to the right, its glow two narrow solid rings, behind the billows and the haze
const SUN = [118, 20, 5]
fx("sand_sun", { ...BOX, loop: true, ms: [SAND_MS] }, (c) => {
  const pen = canvas()
  const [cx, cy, r] = SUN
  for (let y = cy - 12; y <= cy + 12; y++) for (let x = cx - 12; x <= cx + 12; x++) {
    const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2)
    if (d < r) pen.px(x, y, "O")
    else if (d < r + 1.2) pen.px(x, y, "U")
    else if (d < r + 2.6) pen.px(x, y, "V")
  }
  pen.done(c)
})

// ---- Billows (the kit's billowSheet), leaning right, flat on top, with streaks torn off their tops and right sides
const FAR_SHEET = billowSheet([[26, 79, 96, 34, 51], [110, 79, 80, 22, 53], [140, 44, 40, 12, 57]], ["h", "i"], { band: [66, 79], lean: 0.45, flat: 0.6, torn: 0.35, tear: [6, 16] })
const NEAR_SHEET = billowSheet([[30, 99, 64, 16, 61], [112, 99, 40, 12, 63]], ["q", "r"], { band: [92, 95], lean: 0.6, flat: 0.6, torn: 0.35, tear: [6, 16] })
fx("sand_far", { ...BOX, loop: true, ms: loopMs(SAND_MS) }, (c) => sheetOn(c, FAR_SHEET, (320 * c.t) / SAND_MS, 0, 80))
fx("sand_near", { ...BOX, loop: true, ms: loopMs(SAND_MS) }, (c) => sheetOn(c, NEAR_SHEET, (480 * c.t) / SAND_MS, 72, 96))

// ---- The haze: two sheets of noise sliding right by whole widths, two and three times a loop; thicker toward the floor and in a
// gust
const twice = (sheet) => Array.from({ length: 320 * 96 }, (_, i) => sheet[Math.floor(i / 320) * 160 + (i % 320) % 160])
const BILLOWS = twice(sheetOf(32, 12, 7))
const SWIRLS = twice(sheetOf(16, 4, 9))
const KEEP = Array.from({ length: 160 * 96 }, (_, i) => 0.22 * seg01((Math.floor(i / 160) - 24) / 60) - (ditherAt(i % 160, Math.floor(i / 160)) - 0.5) * 0.07)
fx("sand_haze", { ...BOX, loop: true, ms: loopMs(SAND_MS) }, (c) => {
  // much thicker in a gust, so that the two gusts are seen
  const strength = 0.6 + 0.6 * gustAt(c.t)
  const far = 160 - (Math.round((320 * c.t) / SAND_MS) % 160)
  const near = 160 - (Math.round((480 * c.t) / SAND_MS) % 160)
  const rows = []
  for (let y = 0; y < 96; y++) {
    const [a, b, k] = [y * 320 + far, y * 320 + near, y * 160]
    let row = ""
    for (let x = 0; x < 160; x++) {
      const v = (0.1 + 0.45 * BILLOWS[a + x] + 0.3 * SWIRLS[b + x]) * strength + KEEP[k + x]
      row += v > 0.62 ? "z" : v > 0.46 ? "y" : "x"
    }
    rows.push(row)
  }
  c.grid(0, 0, rows.join("\n"))
})
// Grains streaking past over the haze, falling a little: 3 to 6 px streaks sloping down right, many
const GRAINS = Array.from({ length: 110 }, (_, i) => ({ k: 5 + Math.floor(5 * rand(i, 800)), phase: rand(i, 801), seed: 820 + i * 23, long: 3 + Math.floor(4 * rand(i, 802)) }))
fx("sand_grains", { ...BOX, loop: true, ms: loopMs(SAND_MS) }, (c) => {
  const pen = canvas()
  for (const g of GRAINS) {
    const [round, u] = cycle(c.t, SAND_MS, g.k, g.phase)
    const halfway = (((round + 0.5 - g.phase) / g.k) * SAND_MS + SAND_MS) % SAND_MS
    if (rand(round, g.seed + 7) > 0.35 + 0.65 * gustAt(halfway)) continue
    const [x, y] = [Math.round(-8 + 176 * u), Math.round(2 + 84 * rand(round, g.seed) + 10 * u)]
    for (let s = 0; s < g.long; s++) pen.px(x - s, Math.round(y - s * 0.25), s === 0 ? (round % 2 ? "A" : "B") : s < g.long / 2 ? "B" : "C")
  }
  pen.done(c)
})

weather("sandstorm", [{ asset: "sand_floor", ...SPOT }, { asset: "sand_sun", ...SPOT },
  // the sun shows through the billows a little
  { asset: "sand_far", ...SPOT, veil: { mix: "#d8b47c", steps: { h: 0.32, i: 0.46 }, by: { OUV: { gain: 0.8 } } } }], [
  { asset: "sand_haze", ...SPOT, veil: { mix: "#c29a5e", steps: { x: 0.26, y: 0.4, z: 0.56 } } },
  { asset: "sand_near", ...SPOT, veil: { mix: "#8a6640", steps: { q: 0.4, r: 0.3 } } },
  { asset: "sand_grains", ...SPOT }])
