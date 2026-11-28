// Ice climbs a man from his feet and stops what it reaches, then cracks and he breaks free: dark crystals behind, a veil of clear ones over him, himself redrawn in ice keys, pieces, frost, a cold light.
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ w: "#ffffff", C: "#d6f4ff", x: "#7fc4ec", y: "#3f7fbf", Y: "#2d5f9e", z: "#1f3f73" }) // ice, light to dark
pal({ t: "#6f6a80", u: "#8f8aa0", v: "#afaac0", s: "#cfcae0" }) // strengths of a veil
const [START, LOCKED, BREAK, END] = [240, 1440, 2480, 3840]
const FREED = BREAK + 320
const SUNK = FREED + 240 // what stays of the ice is gone
const CRACKED = [1920, 2160, 2320]
const HEART = [84, 62] // where it breaks from

// The top of the ice: four rushes, each easing to a near stop; once broken, what stays sinks into the floor
function iceTop(t) {
  if (t > BREAK) return 72 + 22 * seg(t, BREAK + 40, SUNK)
  const u = seg(t, START, LOCKED) * 4
  const i = Math.min(3, Math.floor(u))
  const done = (i + 0.9 * out((u - i) / 0.6) + 0.1 * (u - i)) / 4
  return 85 - 52 * done
}

// He breathes, looks at his feet, pulls back and throws his arms up; each part stops as the ice reaches it
const STUCK = { down: 2, shift: -1 }
const LOCK = { ...STUCK, lean: -2, chest: 1, farHand: [-9, -3], nearHand: [10, -5] }
const LOOKING = { down: 1.5, lean: 3.5, chest: 1.5, farHand: [-7, 7], nearHand: [8, 7] }
const BIND = [[0, {}], [240, { down: 0.5, chest: 0.3 }], [400, LOOKING], [480, LOOKING],
  [600, { ...STUCK, lean: 1, chest: 0.8, farHand: [-9, 3], nearHand: [10, 2] }], [1040, { ...STUCK, lean: -1.5, chest: 0.5, farHand: [-9, -3], nearHand: [10, -5] }], [1280, LOCK]]
moves("_bind", BIND, { step: 80 })
// The ice goes and his arms are thrown open, then he folds, and he shivers it off
const HUNCH = { down: 4, shift: 0.5, lean: 2.5, chest: 1.5, farHand: [-7, 7], nearHand: [8, 7] }
// His chest leads, as the blow comes from there: his arms are open at once and his hips follow
const THROWN = { down: 0, shift: -1, chest: 0, lean: -2.5, farHand: [-11, -3], nearHand: [11, -4] }
const FREE = [[0, LOCK], [40, THROWN], [80, THROWN], [160, { down: 0.5, shift: -0.5, lean: -1, farHand: [-10, 2], nearHand: [10, 1] }], [280, HUNCH]]
moves("_free", FREE, { chestFirst: true })
const between = (a, b, u) => {
  const [p, q] = [toNumbers(a), toNumbers(b)]
  return fromNumbers(p.map((v, j) => v + (q[j] - v) * u))
}
const shiver = (share, by) => {
  const how = between({}, HUNCH, share)
  return { ...how, shift: how.shift + by, lean: how.lean + by * 1.2 }
}
const SHIVER = [[0, HUNCH], [160, shiver(0.9, 0.9)], [240, shiver(0.8, -0.9)], [320, shiver(0.62, 0.9)], [400, shiver(0.46, -0.8)], [480, shiver(0.3, 0.7)], [560, shiver(0.16, -0.5)], [620, shiver(0.06, 0.2)], [680, {}]]
const SHIVERED = moves("_shiver", SHIVER, { step: 80 })
const [bound, freed, shivered] = [motion(BIND), motion(FREE, { chestFirst: true }), motion(SHIVER)]
const poseAt = (t) => (t < BREAK ? bound(t) : t < FREED ? freed(t - BREAK) : shivered(t - FREED))

// What he looks like frozen, drawn over him in ice keys from the frost's top down, a top per column; the frost goes up with the ice and leaves from his head down
const frostTop = (x, t) => (t < BREAK ? iceTop(t) : 40 + 46 * seg(t, BREAK + 120, BREAK + 1120)) + 4 * smooth(x * 0.4, 3, 7) - 2
const FROZEN_MS = [START + 80, ...times(10, 80), 160, BREAK - 1280, ...times(8, 40), ...times(10, 80)]
const FROZEN_AT = FROZEN_MS.map((_, i) => FROZEN_MS.slice(0, i).reduce((a, b) => a + b, 0))
// The same drawing on frames in a row is one frame, as held() makes them
const frozen = []
FROZEN_AT.forEach((t, i) => {
  const pose = poseAt(t)
  const said = drawnAs(pose)
  const last = frozen[frozen.length - 1]
  if (last && last.said === said) last.ms += FROZEN_MS[i]
  else frozen.push({ pose, said, ms: FROZEN_MS[i] })
})
anim("_frozen", { ...MAN_BOX, loop: false }, ...frozen.map(({ pose, ms }) => frame({ ms }, (c) => man(c, pose))))
const frameStart = (t) => {
  let start = 0
  for (const s of FROZEN_AT) if (s <= t) start = s
  return start
}
const FROZEN_END = FROZEN_MS.reduce((a, b) => a + b, 0)
// by quarters of lightness: outline k to z, far limbs M to x, the rest S to C
const ICE ={ asset: "_frozen", ...SPOT, below: (t, T, x) => (x >= 56 && x < 112 ? Math.max(0, Math.round(frostTop(x, frameStart(T)))) : 0) }

// Crystals: root x, root y, angle, length, half width; each tip no higher than the ice's top, a foot that breaks off unevenly
const BACK = [[58, 81, -124, 20, 4], [106, 81, -58, 30, 5], [68, 81, -104, 40, 6], [95, 81, -76, 46, 6], [80, 81, -93, 52, 7]]
const FRONT = [[50, 85, -155, 12, 3], [114, 84, -24, 14, 3], [62, 86, -132, 20, 4], [104, 86, -48, 24, 4], [71, 87, -106, 42, 6], [95, 88, -74, 40, 5],
  [76, 89, -84, 52, 6], [90, 89, -97, 46, 6], [60, 90, -165, 9, 2], [108, 91, -12, 10, 2], [84, 91, -100, 14, 4], [72, 91, -68, 10, 3]]
const [X0, Y0, MAP_W, MAP_H] = [36, 26, 92, 70]
function crystals(list, t) {
  const top = iceTop(t)
  const ids = new Array(MAP_W * MAP_H).fill(0)
  const sides = new Array(MAP_W * MAP_H).fill(0)
  const tips = []
  list.forEach(([rx, ry, deg, long, half], i) => {
    const [dx, dy] = dirOf(deg)
    const grown = Math.min(long, (ry - top) / Math.max(0.35, Math.abs(dy)))
    if (grown < 1) return
    const tip = Math.min(grown, half * 1.7)
    const reach = half + 3
    const [tipX, tipY] = [rx + dx * grown, ry + dy * grown]
    const [a0, a1] = [Math.max(0, Math.floor(Math.min(rx, tipX) - reach - X0)), Math.min(MAP_W - 1, Math.ceil(Math.max(rx, tipX) + reach - X0))]
    const [b0, b1] = [Math.max(0, Math.floor(Math.min(ry, tipY) - reach - Y0)), Math.min(MAP_H - 1, Math.ceil(Math.max(ry, tipY) + reach - Y0))]
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const [px, py] = [a + X0 - rx, b + Y0 - ry]
      if (py > 1 || (py > -1 && py > 2 * smooth((a + X0) * 0.5, i, 9) - 1)) continue
      const [along, across] = [px * dx + py * dy, -px * dy + py * dx]
      if (along > grown || along < -half - 2) continue
      const taper = 1 - (0.15 * Math.max(0, along)) / grown
      const wide = along > grown - tip ? ((grown - along) / tip) * half * taper : half * taper
      if (Math.abs(across) > wide) continue
      ids[b * MAP_W + a] = i + 1
      sides[b * MAP_W + a] = across < 0 ? (along > grown - tip * 0.7 ? 3 : 2) : 1
    }
    if (grown < long && t < BREAK) tips.push([Math.round(rx + dx * grown), Math.round(ry + dy * grown)])
  })
  return { ids, sides, tips }
}
// Each px: a rim where it meets the clear or a crystal behind, lit on its upper left; else its side. The foot takes no rim
function iceRows(list, t, keysOf) {
  const { ids, sides, tips } = crystals(list, t)
  const rows = []
  for (let b = 0; b < MAP_H; b++) {
    let row = ""
    for (let a = 0; a < MAP_W; a++) {
      const id = ids[b * MAP_W + a]
      if (!id) { row += "."; continue }
      const at = (p, q) => (p < 0 || q < 0 || p >= MAP_W || q >= MAP_H ? 0 : ids[q * MAP_W + p])
      const [up, left, right, down] = [at(a, b - 1), at(a - 1, b), at(a + 1, b), at(a, b + 1)]
      if (up < id || left < id) row += keysOf.lit
      else if (right < id || (down < id && down)) row += keysOf.shade
      else row += keysOf.side[sides[b * MAP_W + a]]
    }
    rows.push(row)
  }
  return { rows, ids, tips }
}
const flashing = (t) => t >= BREAK && t < BREAK + 40
// Behind him: opaque and dark, so he reads against it
fx("ice_back", { ...BOX, ms: [START + 80, ...times(14, 80), BREAK - LOCKED, ...times(6, 40), 160] }, (c) => {
  c.grid(X0, Y0, iceRows(BACK, c.t, flashing(c.t) ? { lit: "w", shade: "x", side: { 1: "x", 2: "C", 3: "C" } } : { lit: "y", shade: "z", side: { 1: "z", 2: "Y", 3: "Y" } }).rows.join("\n"))
})
// Cracks: straight runs that fork, the newest brightest
function crack(cells, x, y, deg, long, seed, depth) {
  const [x2, y2] = [x + Math.cos((deg * Math.PI) / 180) * long, y + Math.sin((deg * Math.PI) / 180) * long]
  cells.push(...along([[Math.round(x), Math.round(y)], [Math.round(x2), Math.round(y2)]]))
  if (depth === 0) return
  crack(cells, x2, y2, deg + 14 + hash(seed, 1) * 26, long * 0.8, seed * 2 + 1, depth - 1)
  crack(cells, x2, y2, deg - 22 - hash(seed, 2) * 30, long * 0.6, seed * 2 + 2, depth - 1)
}
// Each crack starts on a crystal beside him: right, then left, then all round
const crackCells = (rays) => {
  const cells = []
  for (const [x, y, deg, long, seed, depth] of rays) crack(cells, x, y, deg, long, seed, depth)
  return cells
}
const RIGHT_RAYS = [[99, 66, -110, 7, 3, 1], [99, 66, 70, 7, 4, 1]]
const LEFT_RAYS = [[66, 70, -70, 7, 5, 1], [66, 70, 110, 6, 6, 1]]
const CRACK_STAGES = [crackCells(RIGHT_RAYS), crackCells([...RIGHT_RAYS, ...LEFT_RAYS]),
  crackCells([...RIGHT_RAYS.map((r) => [...r.slice(0, 5), 2]), ...LEFT_RAYS.map((r) => [...r.slice(0, 5), 2]), [82, 46, 110, 8, 7, 2], [82, 46, 70, 7, 8, 1], [59, 80, -40, 7, 9, 1], [106, 78, -140, 7, 10, 1]])]
// Over him: a veil he shows through, with its rims as they are. A glint crosses it once, then it cracks
fx("ice_fx", { ...BOX, ms: [START + 80, ...times(11, 80), 1520 - 1200, ...times(4, 80), 80, 240, 160, 160, 40, ...times(7, 40), ...times(3, 80)] }, (c) => {
  const { rows, ids, tips } = iceRows(FRONT, c.t, { lit: "x", shade: "y", side: { 1: "t", 2: "u", 3: "v" } })
  const put = rows.map((r) => r.split(""))
  const set = (x, y, key) => {
    if (x >= X0 && y >= Y0 && x < X0 + MAP_W && y < Y0 + MAP_H && ids[(y - Y0) * MAP_W + x - X0]) put[y - Y0][x - X0] = key
  }
  if (flashing(c.t)) for (let b = 0; b < MAP_H; b++) for (let a = 0; a < MAP_W; a++) if (put[b][a] !== ".") put[b][a] = "s"
  const glint = (c.t - 1520) / 320
  if (glint >= 0 && glint < 1) {
    const middle = 90 + 70 * glint
    for (let b = 0; b < MAP_H; b++) for (let a = 0; a < MAP_W; a++) {
      const d = Math.abs(a + X0 + (b + Y0) * 0.5 - middle)
      if (put[b][a] !== "." && d < 4) put[b][a] = d < 2 ? "C" : "s"
    }
  }
  for (const [x, y] of tips) set(x, y, "w")
  if (c.t < BREAK + 40) {
    const stage = CRACKED.filter((at) => c.t >= at).length - 1
    if (stage >= 0) {
      for (const [x, y] of CRACK_STAGES[stage]) set(x + 1, y + 1, "y")
      for (const [x, y] of CRACK_STAGES[stage]) set(x, y, "C")
      for (const [x, y] of CRACK_STAGES[stage].slice(-20)) set(x, y, "w")
    }
  }
  c.grid(X0, Y0, put.map((r) => r.join("")).join("\n"))
})

const FLECK = (seed, at, x, y) => burst({ seed, n: 4, at: at - 40, from: [x, y], spread: [6, 6], angle: [-150, -30], speed: [20, 60], gravity: 300, life: [120, 240], draw: "dot", keys: "Cx" })
fx("ice_bits", { ...BOX, ms: [CRACKED[0], ...times(7, 80), ...times(8, 40), ...times(12, 80)], hits: [{ frame: 1, shake: { amp: 1, ms: 80 } }, { frame: 4, shake: { amp: 1, ms: 120 } }, { frame: 6, shake: { amp: 2, ms: 160 } }, { frame: 8, freeze: 70, shake: { amp: 4, ms: 320 } }] },
  FLECK(31, CRACKED[0], 99, 64), FLECK(32, CRACKED[1], 66, 68), FLECK(33, CRACKED[2], 82, 48),
  burst({ seed: 61, n: 22, at: BREAK - 40, from: HEART, spread: [14, 12], angle: [-180, 180], speed: [70, 130], drag: 3.2, gravity: 120, life: [160, 420], draw: "streak", keys: "wCxy", fade: 0.5 }),
  burst({ seed: 62, n: 16, at: BREAK - 40, from: [84, 66], spread: [16, 18], angle: [-170, -10], speed: [40, 110], drag: 1, gravity: 380, floor: 86, bounce: 0.35, life: [420, 900], draw: "chunk", keys: "Cxy" }),
  burst({ seed: 63, n: 10, at: BREAK, from: [82, 62], spread: [26, 24], angle: [-120, -60], speed: [6, 22], gravity: -6, life: [320, 720], draw: "cross", keys: "wCx" }),
  // the pieces, engine shards: out from where they broke, more up than down, turning; they bounce, tip onto their long side (lie) and melt, lit on top
  burst({ seed: 64, n: 26, at: BREAK - 40, from: HEART, ring: [4, 22], angle: [-215, 35], speed: [55, 125], gravity: 460, floor: [82, 90], bounce: 0.38, life: [650, 1200], fade: 0.7, draw: "shard", corners: 4, stretch: [1.4, 2.4], size: [[1.9, 3.8], 0], spin: [-450, 450], keys: "x", lit: "C", lie: true }))

// On the room, under him: frost on the floor with bright dashes in it, cold mist along the floor, motes in the air. It goes in patches
const DASHES = Array.from({ length: 12 }, (_, i) => [24 + Math.floor(hash(i, 41) * 112), 80 + Math.floor(hash(i, 42) * 12), 2 + Math.floor(hash(i, 43) * 3), hash(i, 44)])
const COLD = { draw: "puff", keys: "ut", fade: 0.6, gravity: -2, drag: 0.5, life: [500, 900], size: [2, 5], at: 560, until: BREAK }
const [FROST_GRAIN, FROST_GONE] = [[], []]
for (let y = 78; y < 96; y++) {
  for (let x = 0; x < 160; x++) {
    FROST_GRAIN.push(smooth(x * 0.22, y * 0.5, 3))
    FROST_GONE.push(smooth(x * 0.3, y * 0.8, 5))
  }
}
fx("frost_fx", { ...BOX, ms: [START, ...times(28, 80), ...times(8, 40), ...times(12, 80)] },
  (c) => {
    c.onFloor(84)
    if (c.t < START) return
    const grown = out(seg(c.t, START, LOCKED))
    const gone = seg(c.t, BREAK + 300, END - 80) * 1.1
    const rx = 8 + 52 * grown
    const reach = (x, y) => Math.hypot((x - 81) / rx, (y - 84) / (rx * 0.2 + 1))
    const rows = []
    for (let y = 78; y < 96; y++) {
      let row = ""
      for (let x = 0; x < 160; x++) {
        const [d, n] = [reach(x, y), FROST_GRAIN[(y - 78) * 160 + x]]
        const key = d < 0.5 + 0.5 * n ? (d < 0.3 + 0.35 * n ? "s" : "v") : d < 0.7 + 0.5 * n ? "u" : "."
        row += FROST_GONE[(y - 78) * 160 + x] < gone ? "." : key
      }
      rows.push(row)
    }
    c.grid(0, 78, rows.join("\n"))
    for (const [x, y, long, when] of DASHES) {
      if (reach(x, y) > 0.7 || when < gone) continue
      c.rect(x, y, long, 1, "x")
      c.px(x + long - 1, y, "C")
    }
  },
  emit({ seed: 74, rate: 9, at: 480, until: BREAK, from: [82, 62], spread: [30, 24], angle: [-110, -70], speed: [4, 12], gravity: -2, life: [400, 800], draw: "dot", keys: "Cxy" }),
  emit({ ...COLD, seed: 71, rate: 16, from: [66, 82], spread: [10, 1], angle: [170, 190], speed: [6, 18] }),
  emit({ ...COLD, seed: 72, rate: 16, from: [98, 82], spread: [10, 1], angle: [-10, 10], speed: [6, 18] }),
  burst({ seed: 73, n: 10, at: BREAK - 40, from: [82, 76], spread: [18, 8], angle: [-180, 180], speed: [10, 40], drag: 3, life: [400, 800], draw: "puff", size: [2, 6], keys: "ut", fade: 0.55 }))
// The cold light it gives: it grows with the ice, and flashes as it breaks
fx("ice_light", { ...BOX, ms: [START + 80, ...times(14, 80), BREAK - LOCKED, ...times(8, 40), ...times(3, 80)] }, (c) => {
  if (c.t < START) return
  const age = c.t - BREAK + 40
  const power = c.t < BREAK ? 0.42 * seg(c.t, START, LOCKED) : 1.1 * Math.exp(-age / 170) * (1 - seg(age, 300, 560))
  c.lights([[82, 66, power, 56]], { ...FEW_STEPS, falloff: 1.4, squash: 0.9 })
})

// the bound body ends at its own length, 1440 ms, where the ice drawn over him already has him: meant (cut: true)
anim("freeze", { ...STAGE, tracks: ["room", { asset: "ice_light", ...SPOT, veil: fewLightOf("#8fd4ff") }, { asset: "frost_fx", ...SPOT, veil: { mix: "#86d4ff", steps: { t: 0.1, u: 0.2, v: 0.32, s: 0.46 } } }, { asset: "ice_back", ...SPOT },
  { asset: "_bind", ...SPOT, until: BREAK, cut: true }, { asset: "_free", ...SPOT, at: BREAK, until: FREED }, { asset: "_shiver", ...SPOT, at: FREED, until: FREED + SHIVERED }, { asset: "_idle", ...SPOT, at: FREED + SHIVERED, until: END + 80 },
  { ...ICE, show: [0, FROZEN_END], as: [["zxxC", BREAK], ["xCCw", 40], ["zxxC", FROZEN_END - BREAK - 40]] }, { asset: "ice_fx", ...SPOT, veil: { mix: "#a8e4ff", steps: { t: 0.14, u: 0.26, v: 0.4, s: 0.66 } } }, { asset: "ice_bits", ...SPOT }] })
