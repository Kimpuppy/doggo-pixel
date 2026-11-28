// Veils: tracks that paint no colour of their own: each key of a veil's picture is a strength, and the key beneath goes through a table, so what is behind shows through.
// No one is in the rooms: in the mist a lamp stands on the floor, a campfire burns, and a smoke bomb goes off.
format(1)
include("stickman.dgpx.js") // the room
include("fx_kit.dgpx.js")
pal({ G: "#4a3222", J: "#8a6238" }) // a lamp's metal, dark and light
pal({ t: "#6f6a80", u: "#8f8aa0", v: "#afaac0" }) // strengths of a mix, as its picture looks alone
pal(LIGHT_KEYS)
pal({ N: "#621710", A: "#a62910", B: "#de4712", F: "#f98320", H: "#ffb938", O: "#ffe88f", T: "#fffbe6" }) // the flames, dark to light
// A lamp hanging from a post: a ring, a cap and a foot round glass with a flame in it, whose top goes up and down
const FLAMES = [["FFHFF", "FHOHF", "FOTOF", "FOTOF"], ["FFOFF", "FHTHF", "FOTOF", "FOTOF"], ["FFFFF", "FFHFF", "FOTOF", "FOTOF"], ["FHFFF", "FHOFF", "FOTOF", "FOTOF"]]
const LAMP_ROWS = (flame) => ["...k...", "..k.k..", "...k...", ".kkkkk.", "kGJJJGk", ...flame.map((row) => `k${row}k`), "kGJJJGk", ".kkkkk."].join("\n")
fx("lamp", { w: 7, h: 11, pivot: [3, 0], loop: true, ms: Array(4).fill(160) }, (c) => c.grid(0, 0, LAMP_ROWS(FLAMES[c.frame])))

// Mist: soft ellipses in two sheets, each repeating along x and sliding by whole periods over a loop so it closes, cut into bands with hard edges; what glows comes through it
const MIST_MS = 3840
const SHEETS = [
  { period: 80, way: 1, blobs: [[10, 72, 24, 8, 0.75], [50, 80, 30, 9, 0.8]] },
  { period: 160 / 3, way: -1, blobs: [[14, 86, 20, 7, 0.65], [38, 67, 15, 5, 0.45]] },
]
const MIST_BOX = [0, 50, 160, 46]
function mistAt(t) {
  const p = t / MIST_MS
  const parts = []
  for (const { period, way, blobs } of SHEETS) {
    for (const [x0, y0, rx, ry, weight] of blobs) {
      const middle = x0 + way * period * p
      const bob = 1.5 * Math.sin(2 * Math.PI * (p + x0 / 60))
      const across = []
      for (let x = 0; x < 160; x++) {
        const dx = ((x - middle) % period + period) % period
        across.push(weight * (Math.exp(-((dx / rx) ** 2)) + Math.exp(-(((dx - period) / rx) ** 2))))
      }
      const down = []
      for (let y = 50; y < 96; y++) down.push(Math.exp(-(((y - y0 - bob) / ry) ** 2)))
      parts.push([across, down])
    }
  }
  return (x, y) => {
    let sum = 0
    for (let i = 0; i < parts.length; i++) sum += parts[i][0][x] * parts[i][1][y - 50]
    return sum
  }
}
fx("mist_fx", { ...BOX, loop: true, ms: Array(48).fill(80) }, (c) => field(c, MIST_BOX, mistAt(c.t), [0.5, 0.82, 1.2], "tuv"))
// Where it hangs: from the end of a post's arm, as high as a hand would hold it, over the mist
const LAMP_AT = [92, 55]
const LAMP = { asset: "lamp", x: LAMP_AT[0], y: LAMP_AT[1] }
// the post: a foot, a pole three px wide lit down its middle, and an arm out to the lamp
sprite("lamp_post", BOX, rect(81, 82, 9, 2, "k"), rect(82, 82, 7, 1, "G"), rect(84, 52, 3, 30, "k"), rect(85, 53, 1, 29, "J"), rect(84, 52, 10, 3, "k"), rect(85, 53, 8, 1, "J"))
// What it gives: a light that rises and dips with the flame, from its glass, on the room and on the mist round it
const LAMP_BEAT = [1, 1.1, 0.86, 0.98]
fx("lamp_light", { ...BOX, loop: true, ms: Array(24).fill(160) }, (c) => {
  const power = 0.95 * LAMP_BEAT[Math.floor(c.t / 160) % 4]
  c.lights([[LAMP_AT[0], LAMP_AT[1] + 6, power, 52]], { ...LIGHT_STEPS, falloff: 1.5 })
})
anim("mist", { ...STAGE, loop: true, tracks: ["room", "lamp_post", LAMP, { asset: "mist_fx", ...SPOT, veil: { mix: "#c2bdd4", steps: { t: 0.14, u: 0.26, v: 0.4 }, by: { FHOT: { gain: 0.4 } } } }, { asset: "lamp_light", ...SPOT, veil: lightOf("#ffc88c", "FHOT") }] })

{
  // A campfire that stays lit, its light and flames in one fx: each key beneath answers by what it is, the room taking the light, the logs and stones more.
  // Two crossed logs in a ring of stones, ends glowing; it flickers, its light pools on the floor; sparks rise, swaying and cooling, and smoke rises over it.
  const FIRE_MS = 960
  const FIRE_LOOP = 1920
  const FIRE = [80, 84]
  pal({ W: "#2c1a12", X: "#4e2e1c", Y: "#6e4428", Z: "#3e3a44", Q: "#5e5866" }) // the logs' bark, dark to light, and the stones, dark and light
  pal({ m: "#6f6a80", n: "#8f8aa0" }) // the fire's smoke, thin and thick, as its picture looks alone
  // how bright the fire is at a time: a slow beat and quicker flutters, whole times round a loop so it closes
  const beatAt = (t) => {
    const p = (2 * Math.PI * t) / FIRE_LOOP
    return 1 + 0.07 * Math.sin(2 * p + 2) + 0.05 * Math.sin(6 * p + 1) + 0.035 * Math.sin(14 * p + 0.4)
  }
  // its light: round from over the flames, and a flat pool on the floor round its foot, worked out once
  const GLOW = Array.from({ length: 160 * 96 }, (_, i) => {
    const [x, y] = [i % 160, Math.floor(i / 160)]
    const round = Math.max(0, 1 - Math.hypot(x - FIRE[0], y - FIRE[1] + 14) / 64) ** 1.5
    const pool = y >= 79 ? Math.max(0, 1 - Math.hypot((x - FIRE[0]) / 52, (y - FIRE[1] - 2) / 10)) ** 1.1 : 0
    return Math.max(round, pool)
  })
  const glowAt = (t) => {
    const beat = beatAt(t)
    return (x, y) => beat * GLOW[y * 160 + x]
  }
  // The flames are a sheet leaving the root: a px is worked out from the parcel there, its heat what it left with less what it lost by its age, so cool parcels stay gaps and tips break off
  const TALL = 32
  const WIDE = 11
  const heatAt = (t) => (x, y) => {
    const age = FIRE[1] - 2 - y
    if (age < 0 || age > TALL * 1.4) return 0
    const left = (t - age / 0.055) / FIRE_MS
    const u = age / TALL
    const bend = 2.4 * Math.sin(2 * Math.PI * (left + 0.2)) * u * u + 1.4 * Math.sin(2 * Math.PI * (3 * left + 0.7)) * u
    const from = (x - FIRE[0] - bend) * (1 + 1.5 * u * u)
    const side = Math.abs(from) / (WIDE * (0.72 + 0.6 * noise(from < 0 ? 3.5 : 8.5, left, 5, 3)))
    if (side >= 1) return 0
    const [n1, n2] = [noise((from + 64) / 5.5, left, 5, 1), noise((from + 64) / 2.4, left, 9, 2)]
    return Math.sqrt(1 - side * side) * (0.75 + 0.75 * n1 + 0.4 * n2) - u * (0.42 + (1 - n1) + 0.8 * (1 - n2) + 0.5 * side) - 1.6 * Math.max(0, u - 0.95)
  }
  // Sparks: each rises from the flames twice a loop at a new place, swaying, cooling from white through orange to dark red
  const SPARKS = Array.from({ length: 12 }, (_, i) => ({ k: 2 + (i % 2), phase: hash(i, 71), seed: 300 + i * 7 }))
  const SPARK_KEYS = "TOHFBAN"
  function sparksOn(c, t) {
    for (const s of SPARKS) {
      const v = (t / FIRE_LOOP) * s.k + s.phase
      const round = ((Math.floor(v) % s.k) + s.k) % s.k
      const u = v - Math.floor(v)
      const life = 0.45 + 0.25 * hash(round, s.seed)
      if (u > life) continue
      const a = u / life
      const x0 = FIRE[0] - 6 + 12 * hash(round, s.seed + 1)
      const x = Math.round(x0 + 3 * Math.sin(2 * Math.PI * (a * 1.5 + hash(round, s.seed + 2))) - 4 * a)
      const y = Math.round(FIRE[1] - 14 - 50 * a * (0.7 + 0.4 * hash(round, s.seed + 3)))
      c.px(x, y, SPARK_KEYS[Math.min(SPARK_KEYS.length - 1, Math.floor(a * SPARK_KEYS.length))])
    }
  }
  const WHOLE = [0, 0, 160, 96]
  const ROUND_FIRE = [FIRE[0] - 26, FIRE[1] - 48, 52, 48]
  // the light, flames and sparks apart: the flames go round every 960 ms and need half the frames, the light is cheap
  fx("fire_light", { ...BOX, loop: true, ms: Array(FIRE_LOOP / 40).fill(40) }, (c) => field(c, WHOLE, glowAt(c.t), [0.05, 0.1, 0.16, 0.23, 0.31, 0.41, 0.53, 0.68], "12345678", 0.1))
  fx("flame_fx", { ...BOX, loop: true, ms: Array(FIRE_MS / 40).fill(40) }, (c) => field(c, ROUND_FIRE, heatAt(c.t), [0.1, 0.18, 0.3, 0.5, 0.76, 1.08, 1.42], "NABFHOT"))
  fx("fire_sparks", { ...BOX, loop: true, ms: Array(FIRE_LOOP / 40).fill(40) }, (c) => sparksOn(c, c.t))
  // Two logs leaning on each other, three px thick, lit on top and dark under, glowing where they cross; before them a ring of stones, lit on top, wider than the flames and as tall as a shin
  const LOGS = (() => {
    const [w, h] = [48, 10]
    const rows = Array.from({ length: h }, () => new Array(w).fill("."))
    const put = (x, y, key) => x >= 0 && y >= 0 && x < w && y < h && (rows[y][x] = key)
    for (const ends of [[[4, 8], [30, 2]], [[44, 8], [18, 2]]]) {
      for (const [x, y] of along(ends)) {
        const burning = Math.abs(x - 24) < 7 && y < 5
        put(x, y - 1, burning ? "H" : "Y")
        put(x, y, burning ? "F" : "X")
        put(x, y + 1, burning ? "B" : "W")
      }
    }
    const STONE = [".QQZ.", "QQZZZ", "ZZZZZ"]
    for (let i = 0; i < 8; i++) STONE.forEach((row, j) => [...row].forEach((key, k) => key !== "." && put(1 + i * 6 + k, 7 + j, key)))
    return rows.map((r) => r.join("")).join("\n")
  })()
  sprite("logs", { w: 48, h: 10, pivot: [24, 9] }, grid(0, 0, LOGS))
  // Smoke over it: four soft lumps rising from over the flames and drifting left, widening and thinning, each round twice a loop
  const SMOKE_LUMPS = Array.from({ length: 4 }, (_, i) => ({ phase: i / 4, seed: 400 + i * 5 }))
  fx("fire_smoke", { ...BOX, loop: true, ms: Array(FIRE_LOOP / 80).fill(80) }, (c) => {
    const lumps = SMOKE_LUMPS.map((s) => {
      const v = (c.t / FIRE_LOOP) * 2 + s.phase
      const u = v - Math.floor(v)
      const round = ((Math.floor(v) % 2) + 2) % 2
      return [FIRE[0] - 2 - 16 * u + 3 * Math.sin(2 * Math.PI * (u + hash(round, s.seed))), FIRE[1] - 40 - 40 * u, 4 + 10 * u, (1 - u) ** 0.6]
    })
    field(c, [FIRE[0] - 50, 0, 70, 52], (x, y) => {
      let v = 0
      for (const [lx, ly, r, strength] of lumps) v = Math.max(v, strength * (1 - Math.hypot(x - lx, (y - ly) * 1.3) / r))
      return v
    }, [0.12, 0.4], "mn")
  })
  const FIRELIGHT = {
    light: "#ffc88c",
    steps: { 1: 0.05, 2: 0.1, 3: 0.16, 4: 0.23, 5: 0.31, 6: 0.41, 7: 0.53, 8: 0.68 },
    // the logs' glowing ends and the sparks take no light: lit, they wash out to pale
    by: { fbl: { gain: 3.4 }, WXYZQ: { gain: 2.4 }, NABFHOT: { gain: 0 } },
  }
  anim("firelight", { ...STAGE, loop: true, tracks: ["room", { asset: "logs", x: FIRE[0], y: FIRE[1] + 1 },
    { asset: "fire_smoke", ...SPOT, veil: { mix: "#2a2633", steps: { m: 0.18, n: 0.32 }, by: { NABFHOT: { gain: 0.3 } } } },
    { asset: "fire_light", ...SPOT, veil: FIRELIGHT }, { asset: "flame_fx", ...SPOT }, { asset: "fire_sparks", ...SPOT }] })
}

{
  // A smoke bomb: particles in a veil's keys make smoke that lets what is behind show. A canister rolls in and stops, hisses a jet, bursts into a cloud that billows up and rolls out along the floor,
  // then thins into wisps and is gone; every puff is gone by its end, so nothing is left behind
  const BOMB = { lands: 520, hiss: 520, pops: 900, spent: 2200, end: 2960 }
  const BOMB_AT = [80, 84]
  pal({ C: "#2e2c38", D: "#4e4c5e", E: "#8a889e", R: "#a83a2a" }) // the canister: dark, metal, its light, its band
  pal({ z: "#cfcadf" }) // the smoke's lit top, a step thicker than its thickest, as its picture looks alone
  // outlined, 7 px wide
  const CANISTERS = [[".kkkkk.", "kDEDDCk", "kRRRRRk", "kDDDDCk", ".kkkkk."], [".kkkkk.", "kDDDDCk", "kRRRRRk", "kDEDDCk", ".kkkkk."]]
  const SHRINKING = [[".......", "..kkk..", "..kRk..", "..kkk..", "......."], [".......", ".......", "...k...", ".......", "......."]]
  fx("canister", { w: 7, h: 5, pivot: [3, 4], ms: Array((BOMB.spent + 120) / 40).fill(40) }, (c) => {
    // rolling, a turn each 80 ms, until it lands
    const rows = c.t >= BOMB.spent + 40 ? SHRINKING[1] : c.t >= BOMB.spent ? SHRINKING[0] : CANISTERS[c.t < BOMB.lands ? Math.floor(c.t / 80) % 2 : 0]
    c.grid(0, 0, rows.join("\n"))
  })
  const rollX = (t) => (t >= BOMB.lands ? BOMB_AT[0] : BOMB_AT[0] + 46 * (1 - t / BOMB.lands) ** 2)
  // The smoke as one density over the room, the engine's: bursts of puffs thrown out from the canister, slowed by the air, rising and growing so they merge into one cloud that widens and pales;
  // outer puffs fast and thin soon, its core slow and lasting; lit on top, darker underneath; rough's noise breaks it into ragged wisps as it thins
  const SMOKE = { join: "smoke", draw: "density", keys: "tuv", marks: [0.3, 0.6, 0.95], lit: "z", under: "u", rough: 0.35, drag: 3.5 }
  const RISING = -35 // rising 10 px a second once the air has slowed it
  const CLOUD = { ...SMOKE, at: BOMB.pops, from: [BOMB_AT[0], BOMB_AT[1] - 4], spread: [3, 1.5], flat: 0.85, gravity: RISING, life: [1300, 1950], fade: 0.15 }
  // rolling out low along the floor, both ways, slower and wider, so it stays joined to the cloud's foot; the slowest stay round the canister
  const FLOOR_SMOKE = { ...SMOKE, at: BOMB.pops, from: [BOMB_AT[0], BOMB_AT[1] - 2], flat: 0.7, size: [4, [14, 22]], life: [1300, 1900], fade: 0.15 }
  // A frame every 40 ms all through
  fx("bomb_smoke", { ...BOX, ms: Array(BOMB.end / 40).fill(40) },
    burst({ ...CLOUD, seed: 21, n: 13, angle: [-172, -8], speed: [80, 130], size: [[5, 7], [14, 28]] }),
    burst({ ...CLOUD, seed: 22, n: 11, angle: [-130, -50], speed: [32, 70], size: [[5, 7], [16, 30]] }),
    burst({ ...FLOOR_SMOKE, seed: 23, n: 2, angle: [-6, 0], speed: [6, 30] }),
    burst({ ...FLOOR_SMOKE, seed: 24, n: 2, angle: [180, 186], speed: [6, 30] }),
    burst({ ...FLOOR_SMOKE, seed: 28, n: 3, angle: [-6, 0], speed: [45, 135] }),
    burst({ ...FLOOR_SMOKE, seed: 29, n: 3, angle: [180, 186], speed: [45, 135] }),
    // a few low in the cloud, slow, so no thin band opens between it and the floor's smoke
    burst({ ...SMOKE, seed: 25, n: 4, at: BOMB.pops + 60, from: [BOMB_AT[0] - 7, 70], spread: [15, 2], angle: [-120, -60], speed: [0, 10], gravity: -20, size: [5, [14, 20]], life: [1300, 1850], fade: 0.15 }),
    // the canister still smoking after, a small puff about every 120 ms
    emit({ ...SMOKE, seed: 26, rate: 8, at: BOMB.pops + 240, until: BOMB.spent - 300, from: [BOMB_AT[0], BOMB_AT[1] - 5], spread: [4, 0], angle: [-100, -80], speed: [14, 20], gravity: RISING, size: [1, [4, 6]], life: [800, 1000], fade: 0.375 }),
    burst({ ...SMOKE, seed: 27, n: 3, at: BOMB.spent - 40, from: [BOMB_AT[0], BOMB_AT[1] - 2], angle: [-160, -20], speed: 34, size: [2, 5], weight: 0.35, life: 700, fade: 0.3 }),
    // the hiss: a thin jet straight up out of its top
    emit({ seed: 11, at: BOMB.hiss, until: BOMB.pops, rate: 60, from: [BOMB_AT[0], BOMB_AT[1] - 5], spread: [1, 0], angle: [-100, -80], speed: [36, 60], life: [300, 500], gravity: -10, drag: 1, draw: "puff", size: [2, 4], keys: "vv" }))
  anim("smoke", { ...STAGE, tracks: ["room", { asset: "canister", x: (t) => Math.round(rollX(t)), y: BOMB_AT[1], until: BOMB.spent + 120 },
    { asset: "bomb_smoke", ...SPOT, veil: { mix: "#c4bfd2", steps: { t: 0.22, u: 0.42, v: 0.62, z: 0.9 } } }] })
}
