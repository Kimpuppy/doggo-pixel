// Falling leaves on a late autumn afternoon: the room dims to a warm dusk with a warm haze low over the far floor; leaves lie
// heaped in the corners and scattered over the floor, and fall on a light breeze from the left in three layers (small and hazy
// far off, larger in front), some swinging like a pendulum, some tumbling and showing both sides
format(1)
include("weather_kit.dgpx.js")
pal({ A: "#f8c860", B: "#e88a36", C: "#b8502a", D: "#6e2c1c", E: "#481c16" }) // the leaves: gold, orange, rust, dark and darkest
pal({ x: "#30374e", y: "#3a4259" }) // the dusk's dim, overhead and lower, as its picture looks alone
pal({ v: "#7a849c", w: "#99a2b8" }) // the warm haze low over the floor, thin and thick, as its picture looks alone

const LEAF_MS = 3840
const LEAF_TOP = -8

// ---- A leaf, drawn by rule: an oval pointed at its tip, half as long as `long` and half as wide as `wide`, its length at angle
// a; flip is how much of its face shows, -1 to 1, its sign the side: its back is one tone darker.
const TONES = [["A", "B", "C"], ["B", "C", "D"], ["C", "D", "E"], ["D", "E", "E"]]
function leafOn(pen, x, y, long, wide, a, flip, tone, squash = 1) {
  const [ca, sa] = [Math.cos(a), Math.sin(a)]
  const half = Math.max(0.55, wide * Math.abs(flip))
  const [face, shade, vein] = TONES[flip >= 0 ? tone : tone + 1]
  const reach = Math.ceil(long + 2)
  for (let py = Math.floor(y - reach); py <= y + reach; py++) for (let px = Math.floor(x - reach); px <= x + reach; px++) {
    const [dx, dy] = [px + 0.5 - x, (py + 0.5 - y) / squash]
    const u = dx * ca + dy * sa
    const v = -dx * sa + dy * ca
    if (u > long - 0.3 && u < long + 1.4 && Math.abs(v) < 0.55) {
      pen.px(px, py, vein)
      continue
    }
    const across = half * (u < 0 ? 1 + (0.45 * u) / long : 1)
    if ((u / long) ** 2 + (v / Math.max(0.5, across)) ** 2 > 1) continue
    pen.px(px, py, half > 1.1 && Math.abs(v) < 0.5 && u < long - 1 ? vein : v > across * 0.3 ? shade : face)
  }
}

// ---- The gust: once a loop across its end, how strong it is, and how far it has pushed a thing by a time
const GUST = [2700, 1000]
const PUSH = 60
const { gustAt, pushAt } = gusts(LEAF_MS, GUST, PUSH)

// ---- Falling leaves. Each falls k times a loop
const BREEZE = 30
const leavesOf = (n, k, land, seed, size, tones, gust) => Array.from({ length: n }, (_, i) => ({ k, land, seed: seed + i * 7, size, gust,
  tumbles: rand(i, seed) < 0.45, swings: 2 + Math.floor(2 * rand(i, seed + 1)), spins: 2 + Math.floor(3 * rand(i, seed + 2)),
  phase: rand(i, seed + 3), tone: tones[Math.floor(tones.length * rand(i, seed + 4))] }))
// as wide as two thirds of their length
const FAR = leavesOf(9, 1, [79, 82], 101, [2.6, 1.8], [1, 2, 2], 0.5)
const MID = leavesOf(6, 1, [82, 87], 151, [3.4, 2.3], [0, 1, 2], 0.75)
const NEAR = leavesOf(5, 2, [88, 94], 203, [4.6, 3], [0, 0, 1], 1)
const LIE_MS = 560
const SKID_MS = 480
// where a leaf is, its angle and side, on a time round, v through its fall
function leafAt(leaf, r, v) {
  const ground = Math.round(leaf.land[0] + (leaf.land[1] - leaf.land[0]) * rand(r, leaf.seed))
  const x0 = -BREEZE - PUSH * leaf.gust + (160 + BREEZE + PUSH * leaf.gust) * rand(r, leaf.seed + 1)
  const y = LEAF_TOP + (ground - LEAF_TOP) * v
  if (leaf.tumbles) {
    const spin = v * leaf.spins + leaf.phase
    return { x: x0 + BREEZE * v + 3 * Math.sin(2 * Math.PI * v * 2), y, a: 2 * Math.PI * spin * 0.5, flip: Math.cos(2 * Math.PI * spin), ground }
  }
  // swinging: fastest at the middle of a swing, slowing and tilting up toward its ends, face up
  const s = 2 * Math.PI * (v * leaf.swings + leaf.phase)
  return { x: x0 + BREEZE * v + 8 * Math.sin(s), y: y - 2.5 * Math.abs(Math.sin(s)), a: 0.55 * Math.sin(s), flip: 0.85, ground }
}
function leavesOn(pen, t, leaves) {
  for (const leaf of leaves) {
    const fall = LEAF_MS / leaf.k
    const [round, u] = cycle(t, LEAF_MS, leaf.k, leaf.phase)
    const began = t - u * fall
    const p = leafAt(leaf, round, u)
    const [long, wide] = leaf.size
    const g = gustAt(t)
    if (p.y < p.ground) leafOn(pen, p.x + (pushAt(t) - pushAt(began)) * leaf.gust, p.y - 6 * leaf.gust * g, long, wide, p.a + 3 * g * leaf.gust, p.flip, leaf.tone)
    const since = u * fall
    if (since < LIE_MS + SKID_MS) {
      const q = leafAt(leaf, (round + leaf.k - 1) % leaf.k, 1)
      const qx = q.x + (pushAt(began) - pushAt(began - fall)) * leaf.gust
      const skid = Math.max(0, since - LIE_MS) / SKID_MS
      leafOn(pen, qx + 12 * out(skid), q.ground, long, wide, 0.12, Math.cos((Math.PI / 2) * skid) * 0.95 + 0.05, leaf.tone, 0.55)
    }
  }
}

// ---- Leaves lying. The heaps in the corners: a dark mound of leaves under, leaves on it lighter toward its top; and leaves
// scattered over the floor, nearer ones larger. Each [middle x, foot y, half width, height]
const HEAPS = [[6, 81, 34, 13], [156, 80, 24, 8]]
const heapTop = (x, [cx, foot, half, high]) => foot - high * (1 - ((x - cx) / half) ** 2) + 1.2 * Math.sin(x * 1.3)
const LYING = (() => {
  const list = []
  HEAPS.forEach((heap, h) => {
    const [cx, foot, half] = heap
    for (let i = 0; i < 70; i++) {
      const x = cx - half + 2 * half * rand(i, 300 + h)
      const top = heapTop(x, heap)
      if (top >= foot) continue
      const deep = rand(i, 310 + h) ** 1.6
      list.push({ x, y: top + 1 + (foot - top - 1) * deep, long: 2.8, wide: 1.9, a: (rand(i, 320 + h) - 0.5) * 1.4, flip: 1, tone: deep < 0.25 ? 1 + Math.floor(2 * rand(i, 330 + h)) : 2 + Math.floor(2 * rand(i, 340 + h)) })
    }
  })
  // half as many as those falling, and darker than them
  for (let i = 0; i < 17; i++) {
    const [x, y] = [160 * rand(i, 350), 80 + 15 * rand(i, 351)]
    const near = (y - 80) / 15
    list.push({ x, y, long: 2.6 + 1.8 * near, wide: 1.8 + 1.2 * near, a: (rand(i, 352) - 0.5) * 1.2, flip: 1, tone: 1 + Math.floor(2 * rand(i, 353)) })
  }
  return list.sort((p, q) => p.y - q.y)
})()
const GROUND = (() => {
  const cells = new Array(160 * 96).fill(".")
  const pen = { px: (x, y, key) => fits(x, y) && (cells[y * 160 + x] = key) }
  // the heaps' mounds, darkest at their foot
  for (const heap of HEAPS) {
    const [cx, foot, half] = heap
    for (let x = Math.floor(cx - half); x <= cx + half; x++) {
      const top = Math.round(heapTop(x, heap))
      for (let y = top; y <= foot; y++) pen.px(x, y, (foot - y) / (foot - top + 1) < 0.4 + 0.3 * ditherAt(x, y) ? "E" : "D")
    }
  }
  for (const l of LYING) leafOn(pen, l.x, l.y, l.long, l.wide, l.a, l.flip, l.tone, 0.55)
  return cells
})()
fx("leaves_ground", { ...BOX, loop: true, ms: [LEAF_MS] }, (c) => {
  c.grid(0, 0, Array.from({ length: 96 }, (_, y) => GROUND.slice(y * 160, y * 160 + 160).join("")).join("\n"))
})

// ---- The whirl: once a loop, leaves lifted off the heap in the left corner by the gust
const WHIRL = Array.from({ length: 13 }, (_, i) => ({ at: GUST[0] + 80 + 420 * rand(i, 401), life: 1300 + 500 * rand(i, 402), x0: 4 + 30 * rand(i, 403), y0: 70 + 10 * rand(i, 404),
  rise: 26 + 30 * rand(i, 405), loops: 0.8 + 0.6 * rand(i, 406), r: 6 + 8 * rand(i, 407), tone: Math.floor(3 * rand(i, 408)), spin: 3 + 3 * rand(i, 409), near: false }))
function whirlOn(pen, t, near) {
  for (const w of WHIRL) {
    if (w.near !== near) continue
    const a = ((((t - w.at) % LEAF_MS) + LEAF_MS) % LEAF_MS) / w.life
    if (a >= 1) continue
    const turn = 2 * Math.PI * w.loops * a
    const x = w.x0 + 190 * a * a + w.r * Math.sin(turn)
    const y = w.y0 - w.rise * Math.sin(Math.PI * Math.min(1, a * 1.4) * 0.5) - w.r * 0.6 * (1 - Math.cos(turn))
    const [long, wide] = near ? [4.4, 2.9] : [3.2, 2.1]
    leafOn(pen, x, y, long, wide, w.spin * turn * 0.5, Math.cos(w.spin * turn), w.tone)
  }
}

fx("leaves_behind", { ...BOX, loop: true, ms: loopMs(LEAF_MS) }, (c) => {
  const pen = canvas()
  leavesOn(pen, c.t, FAR)
  leavesOn(pen, c.t, MID)
  whirlOn(pen, c.t, false)
  pen.done(c)
})
fx("leaves_front", { ...BOX, loop: true, ms: loopMs(LEAF_MS) }, (c) => {
  const pen = canvas()
  leavesOn(pen, c.t, NEAR)
  whirlOn(pen, c.t, true)
  pen.done(c)
})
// The dusk's dim: darker overhead, dithered between high up
fx("leaves_dim", { ...BOX, loop: true, ms: [LEAF_MS] }, (c) => dimOn(c))
// The warm haze low over the far floor: two steps with hard edges, their tops a wavy line rolling slowly right
fx("leaves_low", { ...BOX, loop: true, ms: times(LEAF_MS / 80, 80) }, (c) => {
  const shift = (80 * c.t) / LEAF_MS
  const rows = []
  for (let y = 50; y < 96; y++) {
    let row = ""
    for (let x = 0; x < 160; x++) {
      const xs = x - shift
      const thin = 60 + 3 * Math.sin((2 * Math.PI * xs) / 80) + 2 * Math.sin((2 * Math.PI * xs) / 40 + 1)
      const thick = 70 + 2 * Math.sin((2 * Math.PI * xs) / 80 + 2.4) + 1.5 * Math.sin((2 * Math.PI * xs) / 16 + 0.6)
      row += y >= thick ? "w" : y >= thin ? "v" : "."
    }
    rows.push(row)
  }
  c.grid(0, 50, rows.join("\n"))
})

weather("leaves", [{ asset: "leaves_ground", ...SPOT }, { asset: "leaves_behind", ...SPOT },
  // over the far leaves too, so that they read as far off; less over the heaps, which stay plain
  { asset: "leaves_low", ...SPOT, veil: { mix: "#d89458", steps: { v: 0.1, w: 0.2 }, by: { ABCDE: { gain: 0.45 } } } }], [
  // over all of it; the leaves less, so that their colours stay
  { asset: "leaves_dim", ...SPOT, veil: { mix: "#1c1020", steps: { x: 0.4, y: 0.24 }, by: { ABCDE: { gain: 0.25 } } } },
  { asset: "leaves_front", ...SPOT }])
