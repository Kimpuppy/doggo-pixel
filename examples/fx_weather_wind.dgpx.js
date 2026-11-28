// Wind on a cool grey day: the room dims, darker overhead; in gusts, twice a loop, pale ribbons of air sweep across, dust streams
// low along the floor and grit flies past. A loop, with no one in the room.
format(1)
include("weather_kit.dgpx.js")
pal({ A: "#eef6f4", B: "#c6dad6", C: "#93aeac", D: "#6a8686" }) // the air's lines and its grit, light to dark
pal({ x: "#30374e", y: "#3a4259" }) // the grey day's dim, overhead and lower, as its picture looks alone
pal({ v: "#7a849c", w: "#99a2b8" }) // a current of air, its edge and its middle, as its picture looks alone
pal({ m: "#7a849c", n: "#99a2b8", o: "#b4bccd" }) // the dust over the floor, thin, thick and thickest, as its picture looks alone

const WIND_MS = 3840
const GUST_MS = 1920
// how strong the wind is at a time: two gusts a loop, never still
const gustAt = (t) => 0.3 + 0.7 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / GUST_MS)) ** 1.5

// ---- Currents: each crosses the room k times a loop at a new height each time round, only as often as the wind is strong
const currentsOf = (n, seed, near) => Array.from({ length: n }, (_, i) => ({ k: 2 + Math.floor(2 * rand(i, seed)), phase: rand(i, seed + 1), seed: seed + i * 11, near }))
// four further back: more piled up into a tangle in the gusts
const BEHIND = currentsOf(4, 300, false)
const FRONT = currentsOf(3, 400, true)
function currentAt(c, t) {
  const [round, u] = cycle(t, WIND_MS, c.k, c.phase)
  const crossing = (((round + 0.5 - c.phase) / c.k) * WIND_MS + WIND_MS) % WIND_MS
  if (rand(round, c.seed) > 0.25 + 0.65 * gustAt(crossing)) return null
  const long = (c.near ? 60 : 80) + 60 * rand(round, c.seed + 2)
  const head = -10 + (175 + long) * u
  const y0 = (c.near ? 22 : 8) + (c.near ? 48 : 66) * rand(round, c.seed + 1)
  const amp = 2 + 3 * rand(round, c.seed + 3)
  const wave = 50 + 40 * rand(round, c.seed + 4)
  const ph = 6.3 * rand(round, c.seed + 5)
  const thick = (c.near ? 3 : 4) + 4 * rand(round, c.seed + 6)
  const curls = rand(round, c.seed + 7) < 0.15
  const g = gustAt(t)
  // its centre at a column, and its thickness there; nothing past its ends
  const at = (x) => {
    const along = (x - head + long) / long
    if (along <= 0 || along >= 1) return null
    let y = y0 + amp * Math.sin((2 * Math.PI * (x - head)) / wave + ph + Math.PI * u)
    return [y, thick * Math.sqrt(Math.sin(Math.PI * along)) * (0.6 + 0.5 * g), along]
  }
  return { at, head, long, curls }
}
// The currents as the veil's strengths: their edge and their middle
function currentsVeil(c, t, list) {
  const cells = new Array(160 * 96).fill(".")
  for (const one of list) {
    const cur = currentAt(one, t)
    if (!cur) continue
    for (let x = Math.max(0, Math.floor(cur.head - cur.long)); x < Math.min(160, cur.head); x++) {
      const p = cur.at(x)
      if (!p) continue
      const [y, th] = p
      for (let py = Math.floor(y - th / 2); py <= y + th / 2; py++) {
        if (!fits(x, py)) continue
        const inner = Math.abs(py - y) < th * 0.28 && th > 2.5
        if (inner || cells[py * 160 + x] === ".") cells[py * 160 + x] = inner ? "w" : "v"
      }
    }
  }
  c.grid(0, 0, Array.from({ length: 96 }, (_, y) => cells.slice(y * 160, y * 160 + 160).join("")).join("\n"))
}
// A bright line along each current's top edge: solid near the head, broken into dashes behind, gone in the back half; some curl
// over at the head in a small loop
function currentLines(pen, t, list) {
  for (const one of list) {
    const cur = currentAt(one, t)
    if (!cur) continue
    const [hot, mid, low] = one.near ? ["A", "B", "C"] : ["B", "C", "D"]
    for (let x = Math.floor(cur.head - cur.long * 0.55); x < cur.head; x++) {
      const p = cur.at(x)
      if (!p) continue
      const [y, th, along] = p
      if (along < 0.75 && (x + one.seed) % (along < 0.6 ? 4 : 3) === 0) continue
      pen.px(x, Math.round(y - th / 2), along > 0.85 ? hot : along > 0.65 ? mid : low)
    }
    if (cur.curls) {
      const p = cur.at(cur.head - 1)
      if (!p) continue
      const [cx, cy] = [cur.head - 1, p[0] - p[1] / 2 - 2]
      let prev = [cur.head - 1, Math.round(p[0] - p[1] / 2)]
      for (let a = 0.35; a <= Math.PI * 1.05; a += 0.35) {
        const r = 2 + 1.2 * (a / Math.PI)
        const q = [cx + r * Math.sin(a), cy + r * Math.cos(a)]
        for (const [x, y] of along([prev, q])) pen.px(x, y, hot)
        prev = q
      }
    }
  }
}

// ---- Grit: specks flying past, bobbing, a few of two px
const GRIT = Array.from({ length: 22 }, (_, i) => ({ k: 4 + Math.floor(4 * rand(i, 500)), phase: rand(i, 501), seed: 520 + i * 13, big: rand(i, 502) < 0.3, near: i % 3 === 0 }))
function gritOn(pen, t, g) {
  const [round, u] = cycle(t, WIND_MS, g.k, g.phase)
  const y = 8 + 72 * rand(round, g.seed) + 3 * Math.sin(2 * Math.PI * (u * 2 + rand(round, g.seed + 1))) + 6 * u
  const x = -6 + 172 * u
  pen.px(Math.round(x), Math.round(y), g.near ? "C" : "D")
  if (g.big) pen.px(Math.round(x) - 1, Math.round(y), "D")
}

// ---- Dust streaming low along the floor: a few wisps, round at the head with a tail behind, sliding right whole widths a loop,
// faster in each gust
const DRIVEN = (() => {
  const sums = [0]
  let s = 0
  for (let ms = 0; ms < WIND_MS; ms += 10) {
    s += gustAt(ms + 5) ** 2
    sums.push(s)
  }
  return sums.map((v) => v / s)
})()
const drivenAt = (t) => DRIVEN[Math.min(DRIVEN.length - 1, Math.round((t % WIND_MS) / 10))]
// tall enough at the head to be seen
const DUST_BACK = [[24, 77, 26, 6], [104, 79, 11, 4]]
const DUST_FRONT = [[46, 90, 22, 5], [132, 92, 10, 3.5]]
function dustOn(c, t, lumps, laps, top, bottom) {
  const shift = laps * 160 * drivenAt(t)
  const tail = 1.6 + 2 * gustAt(t)
  const rows = []
  for (let y = top; y < bottom; y++) {
    let row = ""
    for (let x = 0; x < 160; x++) {
      let v = 0
      for (let k = 0; k < lumps.length; k++) {
        const lump = lumps[k]
        const dx = ((((x - lump[0] - shift) % 160) + 240) % 160) - 80
        const ex = dx / (lump[2] * (dx > 0 ? 0.45 : tail * 0.6))
        const ey = (y - lump[1]) / lump[3]
        const d = Math.sqrt(ex * ex + ey * ey)
        if (d < 1 && 1 - d > v) v = 1 - d
      }
      const xs = ((Math.round(x - shift) % 160) + 160) % 160
      if (v > 0 && rand(Math.floor(xs / (3 + ((y * 5) % 7))), y + 600) < 0.35) v *= 0.4
      v += (ditherAt(x, y) - 0.5) * 0.06
      row += v > 0.85 - 0.35 * gustAt(t) ? "o" : v > 0.45 ? "n" : v > 0.1 ? "m" : "."
    }
    rows.push(row)
  }
  c.grid(0, top, rows.join("\n"))
}

fx("wind_air_back", { ...BOX, loop: true, ms: loopMs(WIND_MS) }, (c) => currentsVeil(c, c.t, BEHIND))
fx("wind_air_front", { ...BOX, loop: true, ms: loopMs(WIND_MS) }, (c) => currentsVeil(c, c.t, FRONT))
fx("wind_dust_back", { ...BOX, loop: true, ms: loopMs(WIND_MS) }, (c) => dustOn(c, c.t, DUST_BACK, 2, 72, 86))
fx("wind_dust_front", { ...BOX, loop: true, ms: loopMs(WIND_MS) }, (c) => dustOn(c, c.t, DUST_FRONT, 3, 86, 96))
fx("wind_behind", { ...BOX, loop: true, ms: loopMs(WIND_MS) }, (c) => {
  const pen = canvas()
  currentLines(pen, c.t, BEHIND)
  for (const g of GRIT) if (!g.near) gritOn(pen, c.t, g)
  pen.done(c)
})
fx("wind_front", { ...BOX, loop: true, ms: loopMs(WIND_MS) }, (c) => {
  const pen = canvas()
  currentLines(pen, c.t, FRONT)
  for (const g of GRIT) if (g.near) gritOn(pen, c.t, g)
  pen.done(c)
})
// The grey day's dim: darker overhead, dithered between high up
fx("wind_dim", { ...BOX, loop: true, ms: [WIND_MS] }, (c) => dimOn(c))

weather("wind", [
  { asset: "wind_dust_back", ...SPOT, veil: { mix: "#a8bab6", steps: { m: 0.12, n: 0.22, o: 0.32 }, by: { l: { gain: 0.3 } } } },
  { asset: "wind_air_back", ...SPOT, veil: { mix: "#c8dcd8", steps: { v: 0.07, w: 0.13 } } },
  { asset: "wind_behind", ...SPOT }], [
  // over all of it; the air's lines less, so that they stay bright
  { asset: "wind_dim", ...SPOT, veil: { mix: "#0e1a20", steps: { x: 0.36, y: 0.22 }, by: { ABCD: { gain: 0.3 } } } },
  { asset: "wind_air_front", ...SPOT, veil: { mix: "#d6e8e4", steps: { v: 0.08, w: 0.15 } } },
  { asset: "wind_front", ...SPOT },
  { asset: "wind_dust_front", ...SPOT, veil: { mix: "#b4c6c2", steps: { m: 0.14, n: 0.26, o: 0.38 }, by: { l: { gain: 0.3 } } } }])
