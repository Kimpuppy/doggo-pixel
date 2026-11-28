// An ink transition: drops of ink land and spread into near-black blots with thin rims and fibres of the palest wash, joining
// into one pool until all is ink. Under it the room turns to paper; the ink dries paler in patches and drops of clear water open
// blooms that push the ink into an uneven rim, until only patches of pale wash are left and shrink away. No one is in the room.
format(1)
include("eastern_kit.dgpx.js")

const STEP = 40
// the blots have all spread by MET, the ink between them darkening from DARKEN until all is ink at FULL
const [DARKEN, MET, FULL, SWAP, DRY, OPEN] = [200, 480, 480, 520, 520, 760]
// A blot that lands at `at` and spreads to radius r
const blotOf = (x, y, at, r, edge, past) => {
  const most = Math.max(...edge)
  return { x, y, at, r, most, depths: depthsOf(x, y, edge, r * most * past + 1) }
}
// The blots, [x, y, when it lands, how far it spreads, seed]: the first big and near the middle, then one into each corner and
// between them, so that it fills from the middle out and leaves no corner for last
const BLOTS = [[80, 46, 0, 50, 1], [26, 20, 60, 40, 2], [136, 70, 100, 44, 3], [138, 14, 135, 40, 4], [20, 80, 160, 40, 5],
  [82, 90, 190, 30, 6], [82, 6, 210, 30, 7], [152, 44, 230, 28, 8], [6, 46, 250, 28, 9]].map(([x, y, at, r, seed]) => blotOf(x, y, at, r, edgeOf(seed), 1.2))
const SPREAD = MET - 250 // how long a blot takes to spread, fast at first
// Slow noise over the room, 0 to 1, fixed: which patches dry first and how pale, and the patches of wash the water leaves
const patchOf = (scale, seed) => Float32Array.from({ length: 160 * 96 }, (_, i) => seg01((smooth((i % 160) * scale, Math.floor(i / 160) * scale, seed) - 0.2) / 0.6))
const DRY_ORDER = patchOf(0.06, 5)
const DRY_SHADE = patchOf(0.035, 6)
// (not cut off at 1 as the others are; coarser, so that there are fewer and bigger, with wide bare paper between)
const LEFT_WASH = Float32Array.from({ length: 160 * 96 }, (_, i) => smooth((i % 160) * 0.055, Math.floor(i / 160) * 0.055, 7))
// where the pool soaks darker first: a slow noise and a quicker one, so that the patches have uneven edges
const SOAK = Float32Array.from({ length: 160 * 96 }, (_, i) => 0.65 * smooth((i % 160) * 0.045, Math.floor(i / 160) * 0.045, 11) + 0.35 * smooth((i % 160) * 0.14, Math.floor(i / 160) * 0.14, 12))
// when each px dries: from the left across the room, its front uneven, with tongues reaching ahead
const DRY_AT = Float32Array.from({ length: 160 * 96 }, (_, i) => {
  const [x, y] = [i % 160, Math.floor(i / 160)]
  return DRY + 260 * seg01(0.55 * (x / 160) + 0.32 * smooth(x * 0.05, y * 0.05, 5) + 0.13 * smooth(x * 0.15, y * 0.15, 8))
})

// The blooms of clear water, [x, y, when, how far it opens]: from the middle out, over the whole room, so that their rims meet
// everywhere and none is left on an edge
const BLOOMS = [[82, 46, 0, 44], [36, 40, 110, 44], [126, 52, 150, 44], [62, 88, 230, 42], [106, 6, 260, 42], [6, 6, 330, 46],
  [154, 90, 360, 46], [6, 90, 400, 46], [154, 6, 430, 46], [104, 92, 470, 36], [56, 4, 490, 36]].map(([x, y, at, r], i) => ({ x, y, at: OPEN + at, r, edge: edgeOf(21 + i, 0.18), seed: 21 + i }))
const BLOOM = 420
const CLEAR = OPEN + 490 + BLOOM // the last bloom has opened
const GONE = Math.ceil((CLEAR + 280) / STEP) * STEP
// For each px: when a bloom's front comes within 1.5 px of it (the ink it pushes darkens there), when the front reaches it (its
// rim), and when it is inside by the rim's width, 1 to 4 px round the bloom, uneven.
const [NEAR_AT, RIM_AT, IN_AT] = [0, 1, 2].map(() => new Float32Array(160 * 96).fill(Infinity))
const RIM_INK = new Float32Array(160 * 96)
for (const b of BLOOMS) {
  const when = (rho) => (rho <= 0 ? b.at : rho >= b.r ? Infinity : b.at + BLOOM * (1 - Math.cbrt(1 - rho / b.r)))
  const far = Math.ceil(b.r * 1.3)
  for (let y = Math.max(0, b.y - far); y <= Math.min(95, b.y + far); y++) {
    for (let x = Math.max(0, b.x - far); x <= Math.min(159, b.x + far); x++) {
      const i = y * 160 + x
      const a = Math.atan2(y - b.y, x - b.x)
      const deep = blotDepth(x - b.x, y - b.y, 1, b.edge)
      const rim = (1 + 3 * smooth(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2 + 5, b.seed + 50)) * seg01(deep / 10)
      NEAR_AT[i] = Math.min(NEAR_AT[i], when(deep - 1.5))
      const reach = when(deep)
      if (reach < RIM_AT[i]) {
        RIM_AT[i] = reach
        RIM_INK[i] = smooth(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, b.seed + 70) > 0.42 ? 1 : 0.68
      }
      IN_AT[i] = Math.min(IN_AT[i], when(deep + rim))
    }
  }
}

// How much ink there is at each px at t, 0 to 1. Loops written out, as a function called at each px takes most of the build
function inkOf(t) {
  const v = new Float32Array(160 * 96)
  if (t < FULL) {
    // a blot leaves ink by how deep in it a px is: inside, near-black from the start and darker where blots overlap; at its edge
    // a thin rim of about 2 px; past it the palest wash in fibres.
    const inside = new Uint8Array(160 * 96)
    for (const b of BLOTS) {
      const r = t < b.at ? 0 : b.r * out((t - b.at) / SPREAD)
      if (r < 0.5) continue
      const reach = r * b.most * 1.2
      const depths = b.depths
      const rim = 1 - 2.2 / r
      for (let y = Math.max(0, Math.floor(b.y - reach)); y <= Math.min(95, Math.ceil(b.y + reach)); y++) {
        for (let x = Math.max(0, Math.floor(b.x - reach)); x <= Math.min(159, Math.ceil(b.x + reach)); x++) {
          const i = y * 160 + x
          const d = depths[i] / r
          if (d < rim) inside[i]++
          else if (d < 1) v[i] = Math.max(v[i], 1)
          else if (d < 1 + 0.09 * FIBRE[i]) v[i] = Math.max(v[i], 0.32)
          else if (d < 1 + 0.2 * FIBRE[i]) v[i] = Math.max(v[i], 0.17)
        }
      }
    }
    for (let i = 0; i < v.length; i++) if (inside[i]) v[i] = 0.84 + 0.06 * DRY_SHADE[i]
    const fill = seg(t, DARKEN, FULL)
    if (fill > 0) for (let i = 0; i < v.length; i++) if (v[i] < fill || SOAK[i] < fill * 1.15 - 0.1) v[i] = Math.max(v[i], fill, inside[i] ? 1 : 0)
    return v
  }
  // dried paler a patch at a time, each patch to one of two greys; a bloom's front darkens the ink it pushes, its rim holds it,
  // and its inside is washed out but for patches of the palest wash
  const left = 1 - seg(t, CLEAR - 120, GONE - 2 * STEP)
  const shrink = 0.74 + 0.26 * seg(t, CLEAR - 300, GONE - 2 * STEP)
  for (let i = 0; i < v.length; i++) {
    const since = t - DRY_AT[i]
    const dried = left * (since < 0 ? 1 : since < 100 || DRY_SHADE[i] > 0.88 ? 0.85 : 0.68)
    if (t >= IN_AT[i]) v[i] = LEFT_WASH[i] > shrink ? (LEFT_WASH[i] > shrink + 0.1 ? 0.3 : 0.18) : 0
    else if (t >= RIM_AT[i]) v[i] = left * RIM_INK[i] * (1 - 0.85 * seg(t - RIM_AT[i], 120, 280))
    else if (t >= NEAR_AT[i]) v[i] = t - NEAR_AT[i] > 360 ? dried : 0.85 * left
    else v[i] = dried
  }
  return v
}
fx("bleed_ink", { ...BOX, ms: times(GONE / STEP, STEP) }, (c) => {
  // no dither: a checker is not ink
  inkGrid(c, inkOf(c.t), 0)
  const pen = inkPen()
  for (const [i, b] of BLOTS.entries()) {
    const u = seg(c.t, b.at, b.at + 120)
    if (u <= 0 || u >= 1) continue
    const arms = [0, 1].map((k) => [k * 150 + 360 * hash(i, k + 9), (2 + 3 * hash(k, i)) * out(u * 2)])
    splashOn(pen, b.x, b.y, 1.5 + 1.5 * u, arms, "K", 40 + i)
  }
  pen.done(c)
})
// Spray off each drop as it lands, flying out a little and taken in by its blot
fx("bleed_spray", { ...BOX, ms: times(FULL / STEP, STEP) }, ...BLOTS.map((b, i) =>
  burst({ seed: 60 + i, n: 8, at: b.at, from: [b.x, b.y], spread: [1, 1], angle: [0, 360], speed: [40, 110], drag: 6, life: [140, 260], draw: "dot", keys: "KDG" })))

anim("ink_bleed", { ...STAGE, tracks: [{ asset: "room", until: SWAP }, { asset: "paper", at: SWAP },
  { asset: "bleed_ink", ...SPOT, veil: WASH }, { asset: "bleed_spray", ...SPOT, veil: WASH }] })
