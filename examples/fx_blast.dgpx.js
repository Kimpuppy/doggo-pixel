// An explosion in layers: floor shock, light, a fireball that cools into smoke, dust, sparks and debris. No one is in the room.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal({ h: "#6f6888", d: "#2d2840", a: "#1b1526" }) // debris, light to dark
pal({ N: "#621710", A: "#a62910", B: "#de4712", F: "#f98320", H: "#ffb938", O: "#ffe88f", T: "#fffbe6" }) // the flames, dark to light
pal({ t: "#6f6a80", u: "#8f8aa0", v: "#afaac0" }) // the smoke's strengths
pal(LIGHT_KEYS) // the light's strengths
const GROUND = 85 // the floor it lies on
const AT = [80, 76] // where it goes off: the middle of the room, as no one stands beside it

// Round lobes: 1 at the middle of the nearest of a jittered grid of points, falling to 0 at the seams; each lobe has its own cooling
// time (fate). Cell points are cached, as the ball asks thousands of times a frame.
const CELLS = new Map()
const LAST_ID = []
const LAST_PS = []
// The lobe and the fate of the last place asked for, kept here instead of in a new array at every px
let LOBE = 0
let FATE = 0
function lobes(x, y, seed) {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const id = (i + 64) * 4096 + j + 64 + seed * 16777216
  let ps = LAST_PS[seed]
  if (LAST_ID[seed] !== id) {
    ps = CELLS.get(id)
    if (!ps) {
      ps = []
      for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) ps.push(cellPoint(a, b, seed))
      CELLS.set(id, ps)
    }
    LAST_ID[seed] = id
    LAST_PS[seed] = ps
  }
  // Each point is 0.15 to 0.85 into its cell. A neighbour cell whose points are all surely further than the middle cell's is skipped;
  // the rest are read in the same order, so on a tie the first wins.
  const m = ps[4]
  const lim = (m[0] - x) * (m[0] - x) + (m[1] - y) * (m[1] - y) + 1e-9
  const fx = x - i
  const fy = y - j
  const L = (fx + 0.15) * (fx + 0.15)
  const R = (1.15 - fx) * (1.15 - fx)
  const T = (fy + 0.15) * (fy + 0.15)
  const B = (1.15 - fy) * (1.15 - fy)
  let near = 9
  let fate = 0
  let p
  let d
  if (T + L <= lim) { p = ps[0]; d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < near) { near = d; fate = p[2] } }
  if (T <= lim) { p = ps[1]; d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < near) { near = d; fate = p[2] } }
  if (T + R <= lim) { p = ps[2]; d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < near) { near = d; fate = p[2] } }
  if (L <= lim) { p = ps[3]; d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < near) { near = d; fate = p[2] } }
  d = (m[0] - x) * (m[0] - x) + (m[1] - y) * (m[1] - y)
  if (d < near) { near = d; fate = m[2] }
  if (R <= lim) { p = ps[5]; d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < near) { near = d; fate = p[2] } }
  if (B + L <= lim) { p = ps[6]; d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < near) { near = d; fate = p[2] } }
  if (B <= lim) { p = ps[7]; d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < near) { near = d; fate = p[2] } }
  if (B + R <= lim) { p = ps[8]; d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < near) { near = d; fate = p[2] } }
  LOBE = Math.max(0, 1 - Math.sqrt(near) * 1.25)
  FATE = fate
}

// The fireball: lobes fixed in a space that grows with it, so they swell rather than boil. Each lobe cools at its own time, outer
// ones first. Its smoke is a soft banded mass, rising and thinning.
const HEAT_MARKS = [0.1, 0.18, 0.3, 0.5, 0.76, 1.08, 1.42]
const SMOKE_MARKS = [0.2, 0.46, 0.8]
const SMOKE_MS = 2100
// The smoke's noise is the kit's smooth() inlined with a corner-hash table made once, which is cheaper than the call.
const CORNERS = [2, 3].map((seed) => Array.from({ length: 64 * 64 }, (_, k) => hash((k % 64) + seed * 131, Math.floor(k / 64) + seed * 977)))
function fireball(c) {
  const t = c.t
  const ball = 3 + 28 * out(t / 380) + 0.005 * t
  const middle = AT[1] - 9 * (t / 1000)
  const height = 3.4 * Math.exp(-t / 280)
  const puff = 8 + 32 * out(t / SMOKE_MS)
  const puffMiddle = AT[1] - 44 * (1 - (1 - Math.min(1, t / SMOKE_MS)) ** 2)
  const thick = seg(t, 80, 380) * (1 - seg(t, SMOKE_MS * 0.5, SMOKE_MS))
  const reach = Math.ceil(Math.max(ball * 1.5, puff * 1.6)) + 1
  const [x0, x1] = [Math.max(0, AT[0] - reach), Math.min(BOX.w - 1, AT[0] + reach)]
  const y0 = Math.max(0, Math.floor(Math.min(middle - ball * 1.5, puffMiddle - puff * 1.6)) - 1)
  const [A, B] = CORNERS
  const ballFar = (1.5 * 1.001 * ball) ** 2
  const puffFar = (1.6 * 1.001 * puff) ** 2
  const cols = x1 - x0 + 1
  const bigX = new Array(cols)
  const smallX = new Array(cols)
  const IA = new Array(cols)
  const UA = new Array(cols)
  const IB = new Array(cols)
  const UB = new Array(cols)
  for (let x = x0; x <= x1; x++) {
    const dx = x - AT[0]
    const xa = (dx / puff) * 1.7 + 40
    const xb = (dx / puff) * 4.2 + 40
    const ia = Math.floor(xa)
    const ib = Math.floor(xb)
    const ea = xa - ia
    const eb = xb - ib
    bigX[x - x0] = (dx / ball) * 3.6 + 20
    smallX[x - x0] = (dx / ball) * 8.28 + 20
    IA[x - x0] = ia
    UA[x - x0] = ea * ea * (3 - 2 * ea)
    IB[x - x0] = ib
    UB[x - x0] = eb * eb * (3 - 2 * eb)
  }
  const rows = []
  for (let y = y0; y <= GROUND; y++) {
    const fy = y - middle
    const fs = fy * (fy > 0 ? 1.5 : 1)
    const bigY = (fy / ball) * 3.6 + 20 + t * 0.0006
    const smallY = (fy / ball) * 8.28 + 20 + t * 0.001
    const sy = y - puffMiddle
    const ya = (sy / puff) * 1.7 + 40 + t * 0.0005
    const yb = (sy / puff) * 4.2 + 40 + t * 0.001
    const ja = Math.floor(ya)
    const jb = Math.floor(yb)
    const ga = ya - ja
    const gb = yb - jb
    const wa = ga * ga * (3 - 2 * ga)
    const wb = gb * gb * (3 - 2 * gb)
    let row = ""
    for (let x = x0; x <= x1; x++) {
      const dx = x - AT[0]
      let n = 0
      if (height > 0.02 && dx * dx + fs * fs < ballFar) {
        const s = Math.hypot(dx, fs) / ball
        if (s < 1.5) {
          lobes(bigX[x - x0], bigY, 1)
          const lobe = LOBE
          const lasts = 720 * (0.55 + 0.9 * FATE) * (1.15 - 0.45 * Math.min(1, s))
          if (t < lasts) {
            const cool = 1 - (t / lasts) ** 3
            const body = height * (1 - s * s) * (0.35 + 0.85 * lobe)
            // heat grows with the small lobes, 0 to 1: take the marks passed with none, one more if all would pass it
            const low = cool * (body + 0.95 * (0.72 * lobe + 0.28 * 0 - 0.32))
            while (n < 7 && low > HEAT_MARKS[n]) n++
            if (n < 7 && cool * (body + 0.95 * (0.72 * lobe + 0.28 * 1 - 0.32)) > HEAT_MARKS[n]) {
              lobes(smallX[x - x0], smallY, 4)
              const h = cool * (body + 0.95 * (0.72 * lobe + 0.28 * LOBE - 0.32))
              while (n < 7 && h > HEAT_MARKS[n]) n++
            }
          }
        }
      }
      if (n) {
        row += "NABFHOT"[n - 1]
        continue
      }
      if (thick <= 0 || dx * dx + sy * sy >= puffFar) {
        row += "."
        continue
      }
      const ss = Math.hypot(dx, sy) / puff
      if (thick > 0 && ss < 1.6 && thick * (2.05 - ss * ss) > SMOKE_MARKS[0]) {
        const ua = UA[x - x0]
        const ub = UB[x - x0]
        const ka = ja * 64 + IA[x - x0]
        const kb = jb * 64 + IB[x - x0]
        const pa = A[ka] + (A[ka + 1] - A[ka]) * ua
        const pb = B[kb] + (B[kb + 1] - B[kb]) * ub
        const lump = 0.65 * (pa + (A[ka + 64] + (A[ka + 65] - A[ka + 64]) * ua - pa) * wa) + 0.35 * (pb + (B[kb + 64] + (B[kb + 65] - B[kb + 64]) * ub - pb) * wb)
        const v = thick * (1.1 - ss * ss + 1.9 * (lump - 0.5) * Math.min(1, 0.25 + ss))
        while (n < 3 && v > SMOKE_MARKS[n]) n++
      }
      row += n ? "tuv"[n - 1] : "."
    }
    rows.push(row)
  }
  c.grid(x0, y0, rows.join("\n"))
}
// Same fx: floor debris thrown up, and dust along the floor to both sides; long enough for the smoke to thin out
fx("fireball_fx", { ...BOX, ms: Array(Math.ceil(SMOKE_MS / 40) + 1).fill(40) },
  burst({ seed: 41, n: 9, from: [AT[0], GROUND - 3], spread: [5, 2], angle: [-150, -30], speed: [50, 110], gravity: 300, floor: GROUND + 2, bounce: 0.32, life: [560, 1100], draw: "chunk", keys: "hda", fade: 0.8 }),
  burst({ seed: 31, n: 10, from: [AT[0] - 4, GROUND - 1], spread: [4, 1], angle: [172, 188], speed: [60, 130], drag: 3.4, gravity: -6, life: [420, 1000], draw: "puff", size: [1, 5], keys: "vut", fade: 0.6 }),
  burst({ seed: 32, n: 5, from: [AT[0] + 4, GROUND - 1], spread: [3, 1], angle: [-8, 8], speed: [40, 70], drag: 3.4, gravity: -6, life: [420, 900], draw: "puff", size: [1, 4], keys: "vut", fade: 0.6 }),
  fireball)

// Sparks: fast streaks, and slow embers that fall and bounce
fx("sparks_fx", { ...BOX, ms: Array(30).fill(40) },
  burst({ seed: 51, n: 22, from: AT, spread: [3, 3], angle: [-172, -8], speed: [80, 170], drag: 3.6, gravity: 90, life: [180, 520], draw: "streak", keys: "TOHFB" }),
  burst({ seed: 52, n: 16, from: AT, spread: [5, 5], angle: [-165, -15], speed: [25, 75], drag: 1.2, gravity: 110, floor: GROUND, bounce: 0.3, sway: 2, life: [500, 1200], draw: "dot", keys: "OHFBAN" }))

// Light: a flash over the room dying fast, then the glow while it burns. Few or undithered steps show as rings.
fx("light_fx", { ...BOX, ms: Array(26).fill(40) }, (c) => {
  const power = (0.9 * Math.exp(-c.t / 110) + 0.6 * Math.exp(-c.t / 448)) * (1 - seg(c.t, 640, 1000))
  c.lights([[AT[0], AT[1] - 6, power, 96]], { ...LIGHT_STEPS, band: 0.14, falloff: 1.3 })
})
const LIGHT = {
  light: "#ffb878",
  steps: { 1: 0.05, 2: 0.1, 3: 0.17, 4: 0.26, 5: 0.37, 6: 0.5, 7: 0.65, 8: 0.84 },
  by: { fbl: { gain: 2.2, add: 0.5, from: 0.12 }, S: { gain: 0.6 }, M: { gain: 1.6, add: 0.3, from: 0.3 }, k: { gain: 0.25 } },
}

// The shock on the floor: a ring running out and thinning; it carries the shake
fx("shock_fx", { ...BOX, ms: Array(9).fill(40), hits: [{ frame: 0, shake: { amp: 3, ms: 260 } }] }, (c) => {
  const u = seg(c.t, 0, 320)
  const rx = 5 + 33 * out(u)
  c.ellipse(AT[0], GROUND + 1, rx, Math.max(1, rx * 0.22), u < 0.3 ? "O" : u < 0.6 ? "F" : "B", true)
  c.fade(seg(u, 0.4, 1))
})

anim("blast", { ...STAGE, tracks: ["room", { asset: "shock_fx", ...SPOT }, { asset: "light_fx", ...SPOT, veil: LIGHT }, { asset: "fireball_fx", ...SPOT, veil: { mix: "#1f1b24", steps: { t: 0.2, u: 0.4, v: 0.6 } } }, { asset: "sparks_fx", ...SPOT }] })
