// An aura in layers: a flame mantle from the floor, tongues on his outline, licks before his feet, embers, a floor pulse and a
// light that moves with them. He braces, breathes hard and shakes a little. A loop.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ w: "#ffffff" })
pal({ q: "#941815", r: "#c2261f", R: "#eb3c2b", L: "#f85e47", g: "#f88878", C: "#fde8d2" }) // the effect, dark to light, then w
pal({ G: "#4e474c", H: "#7c7378" }) // pebbles
const RAMP = "qrRLgCw"
const LOOP = 1920
const STEP = 60

// he braces: his feet apart, his fists down and out, his chest up; he breathes hard, and shakes
const braced = (t) => {
  const a = (2 * Math.PI * t) / LOOP
  const breath = 0.5 - 0.5 * Math.cos(2 * a)
  const shake = 0.22 * Math.sin(16 * a) + 0.14 * Math.sin(26 * a + 1)
  return { down: 4.6 + 0.7 * breath + 0.3 * shake, shift: 0.4 * shake, lean: -1 + 0.5 * breath, chest: 1.3 * breath - 0.5, farFoot: 5, nearFoot: 18, nearHand: [6.5 + 0.4 * shake, 8.6 - 1.5 * (1 - breath)], farHand: [-6.5 + 0.4 * shake, 8.6 - 1.5 * (1 - breath)] }
}
loops("_braced", LOOP, STEP, braced)

// A sheet of flame drawn in HEAT's steps as field() would. A px comes from the parcel there, from when and where it left the
// root; a cool one stays a gap as it rises.
const SHEET_CORNERS = new Map()
const cornersOf = (cells, seed) => {
  const id = cells * 1000 + seed
  if (!SHEET_CORNERS.has(id)) SHEET_CORNERS.set(id, Array.from({ length: cells * 64 }, (_, k) => hash((k % 64) + seed * 131, Math.floor(k / 64) + seed * 977)))
  return SHEET_CORNERS.get(id)
}
function drawFlames(c, [x0, y0, w, h], t, { root, tall, wide, speed, seed, holds, draw, cool, fine = 0.55, tongues = false }, keys) {
  const grain = fine || 0.22
  const coarse = cornersOf(10, seed + 1)
  const grainy = fine ? cornersOf(17, seed + 2) : null
  const rows = []
  for (let y = y0; y < y0 + h; y++) {
    const age = root - y
    if (age < 0 || age > tall * 1.4) {
      rows.push(".".repeat(w))
      continue
    }
    const left = (t - age / speed) / LOOP
    const u = age / tall
    const bend = 2.5 * Math.sin(2 * Math.PI * (2 * left + 0.2)) * u * u + 1.2 * Math.sin(2 * Math.PI * (5 * left + 0.7)) * u
    const stretch = 1 + draw * Math.max(0, u - holds) ** 2
    const wideLeft = wide * (0.76 + 0.5 * noise(3.5, left, 6, seed))
    const wideRight = wide * (0.76 + 0.5 * noise(8.5, left, 6, seed))
    const tau1 = left * 10
    const j1 = Math.floor(tau1)
    const w1 = soft(tau1 - j1)
    const [a1, b1] = [(((j1 % 10) + 10) % 10) * 64, ((((j1 + 1) % 10) + 10) % 10) * 64]
    let [w2, a2, b2] = [0, 0, 0]
    if (fine) {
      const tau2 = left * 17
      const j2 = Math.floor(tau2)
      w2 = soft(tau2 - j2)
      a2 = (((j2 % 17) + 17) % 17) * 64
      b2 = ((((j2 + 1) % 17) + 17) % 17) * 64
    }
    // dark seams run up through it at set places on both sides, bending and drawing together toward its top
    const seams = tongues && u > 0.12 ? SEAMS.map((at, k) => at + 1.6 * Math.sin(2 * Math.PI * (3 * left + k * 0.37))) : null
    let row = ""
    for (let x = x0; x < x0 + w; x++) {
      const from = (x - 81 - bend) * stretch
      const side = Math.abs(from) / (from < 0 ? wideLeft : wideRight)
      if (side >= 1) {
        row += "."
        continue
      }
      const x1 = (from + 64) / 5.5
      const i1 = Math.floor(x1)
      const f1 = x1 - i1
      const u1 = f1 * f1 * (3 - 2 * f1)
      const p1 = coarse[a1 + i1] + (coarse[a1 + i1 + 1] - coarse[a1 + i1]) * u1
      const n1 = p1 + (coarse[b1 + i1] + (coarse[b1 + i1 + 1] - coarse[b1 + i1]) * u1 - p1) * w1
      let n2 = 0.5
      if (fine) {
        const x2 = (from + 64) / 2.4
        const i2 = Math.floor(x2)
        const f2 = x2 - i2
        const u2 = f2 * f2 * (3 - 2 * f2)
        const p2 = grainy[a2 + i2] + (grainy[a2 + i2 + 1] - grainy[a2 + i2]) * u2
        n2 = p2 + (grainy[b2 + i2] + (grainy[b2 + i2 + 1] - grainy[b2 + i2]) * u2 - p2) * w2
      }
      const heat = Math.sqrt(1 - side * side) * (0.5 + 0.9 * n1 + grain * n2) - cool * u * (0.42 + (1 - n1) + (grain / 0.55) * 0.8 * (1 - n2) + 0.5 * side) - 1.6 * Math.max(0, u - 0.95)
      const seam = seams !== null && (Math.abs(from - seams[0]) < 1 || Math.abs(from - seams[1]) < 1 || Math.abs(from - seams[2]) < 1 || Math.abs(from - seams[3]) < 1)
      const v = seam && heat > HEAT[2] ? (HEAT[0] + HEAT[1]) / 2 : heat
      let n = 0
      if (v > 0) while (n < HEAT.length && v > HEAT[n]) n++
      row += n ? keys[n - 1] : "."
    }
    rows.push(row)
  }
  c.grid(x0, y0, rows.join(String.fromCharCode(10)))
}
const HEAT = [0.1, 0.18, 0.3, 0.5, 0.76, 1.08, 1.42]
const SEAMS = [-11, -4, 4, 11] // where the mantle's dark seams run, px from its middle at its root
// without its fine noise, so that it goes in bands from hot to dark
const MANTLE = { root: 85, tall: 60, wide: 19, speed: 0.08, seed: 3, holds: 0.5, draw: 7, cool: 1.15, fine: 0, tongues: true }
const LICKS = { root: 89, tall: 9, wide: 23, speed: 0.04, seed: 9, holds: 0, draw: 0.3, cool: 1 }
// Pebbles that lift off the floor round him and rise, shrinking as they burn, and streaks of light rushing up past him
const PEBBLES = Array.from({ length: 7 }, (_, i) => ({ life: LOOP / (1 + (i % 2)), phase: hash(i, 51), x: 81 + (i % 2 ? 1 : -1) * (13 + 16 * hash(i, 52)), rise: 30 + 16 * hash(i, 53), big: hash(i, 54) < 0.5, sway: 1.5 * hash(i, 55) }))
// uneven, lit red on top by the flames and rimmed dark, from big to the last px as it burns away
const PEBBLE = [["..kkk.", ".kLHGk", "kLHGGk", "kHGGGk", ".kGGk.", "..kk.."], ["..kk.", ".kLHk", "kLGGk", "kGGk.", ".kk.."], [".kk", "kLG", "kG."], ["G"]]
function pebbles(c) {
  for (const b of PEBBLES) {
    const u = ((c.t / b.life + b.phase) % 1 + 1) % 1
    const [x, y] = [Math.round(b.x + b.sway * Math.sin(2 * Math.PI * (2 * u + b.phase))), Math.round(84 - b.rise * soft(u * 1.1))]
    const rows = PEBBLE[u < 0.7 ? (b.big ? 0 : 1) : u < 0.88 ? 2 : 3]
    rows.forEach((row, r) => {
      for (let a = 0; a < row.length; a++) if (row[a] !== ".") c.px(x + a, y + r, row[a])
    })
  }
}
const STREAKS = Array.from({ length: 9 }, (_, i) => ({ life: LOOP / (4 + (i % 3)), phase: hash(i, 61), x: 81 + (i % 2 ? 1 : -1) * (15 + 15 * hash(i, 62)), long: 4 + Math.round(7 * hash(i, 63)), near: hash(i, 64) < 0.4 }))
function streaks(c, near) {
  for (const s of STREAKS) {
    if (s.near !== near) continue
    const u = ((c.t / s.life + s.phase) % 1 + 1) % 1
    const y = Math.round(86 - 78 * u)
    for (let r = 0; r < s.long; r++) c.px(Math.round(s.x), y + r, r < 2 ? RAMP[5] : r < s.long - 2 ? RAMP[4] : RAMP[3])
  }
}
// embers: each goes up on its own whole turns of the loop, so it closes
const EMBERS = Array.from({ length: 30 }, (_, i) => {
  const life = LOOP / (2 + Math.floor(hash(i, 1) * 3))
  return { life, phase: hash(i, 2), x: 81 + (hash(i, 3) - 0.5) * 44, rise: 40 + 44 * hash(i, 4), sway: 2 + 4 * hash(i, 5), near: hash(i, 6) < 0.5, long: hash(i, 7) < 0.3 }
})
function embers(c, near) {
  EMBERS.forEach((e, i) => {
    if (e.near !== near) return
    const u = ((c.t / e.life + e.phase) % 1 + 1) % 1
    const x = Math.round(e.x + e.sway * Math.sin(2 * Math.PI * (u * 1.5 + e.phase)) * (0.3 + u))
    const y = Math.round(84 - e.rise * u)
    const key = RAMP[u < 0.3 ? 5 : u < 0.6 ? 4 : u < 0.85 ? 2 : 1]
    c.px(x, y, key)
    if (e.long && u < 0.6) c.px(x, y + 1, RAMP[2])
  })
}
// a pulse along the floor, two to a loop
function pulse(c) {
  const u = ((c.t % (LOOP / 2)) / (LOOP / 2))
  if (u > 0.5) return
  const v = u / 0.5
  const r = 18 + 40 * out(v)
  floorRing(c, 81, 85, r, Math.min(8, r * 0.24), RAMP[v < 0.3 ? 4 : v < 0.6 ? 3 : 2], 1.05 - v, 40)
}
// the floor under him: a pool of light, in solid keys
function pool(c) {
  const beat = 1 + 0.08 * Math.sin((c.t * 2 * Math.PI * 5) / LOOP)
  c.ellipse(81, 85, 22 * beat, 4, RAMP[2])
  c.ellipse(81, 85, 16 * beat, 3, RAMP[3])
  c.ellipse(81, 85, 9 * beat, 2, RAMP[5])
}
const beatAt = (t) => {
  const a = (2 * Math.PI * t) / LOOP
  return 0.9 + 0.08 * Math.sin(5 * a + 2) + 0.05 * Math.sin(11 * a)
}
const FRAMES = Array(LOOP / STEP).fill(STEP)
fx("aura_light", { ...BOX, loop: true, ms: FRAMES }, (c) => c.lights([[81, 62, beatAt(c.t), 66]], { ...LIGHT_STEPS, falloff: 1.4, squash: 0.85 }))
// dark out on the mantle and hot on his outline and on the floor its hottest steps lighter
const mantle = [0, 1, 2, 2, 3, 4, 5].map((i) => RAMP[i]).join("")
const licks = [1, 2, 3, 3, 4, 4, 5].map((i) => RAMP[i]).join("")
fx("aura_fx", { ...BOX, loop: true, ms: FRAMES },
  behind((c) => {
    pool(c)
    pulse(c)
    streaks(c, false)
    pebbles(c)
    drawFlames(c, [40, 16, 82, 76], c.t, MANTLE, mantle)
    embers(c, false)
  }),
  behind(aura("_braced", 80, 84, { reach: [3, 12], up: 0.8, keys: [RAMP[5], RAMP[4], RAMP[3], RAMP[2]].join(""), speed: 60, seed: 4 })),
  (c) => {
    drawFlames(c, [46, 78, 70, 16], c.t, LICKS, licks)
    embers(c, true)
    streaks(c, true)
  })
anim("aura", { ...STAGE, loop: true, tracks: ["room", { asset: "aura_fx", ...SPOT, only: "behind" }, { asset: "_braced", ...SPOT }, { asset: "aura_light", ...SPOT, veil: lightOf("#ff7a5c", RAMP) }, { asset: "aura_fx", ...SPOT, only: "front", avoid: { head: 7.5 } }] }) // nothing in front of his head, so no red px lies on his blank face
