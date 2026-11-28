// A calligraphy strike: he writes "break" in ink in the air; it flies at him, cracks and bursts, its ink flung past him in blots.
// On the paper room, as all the eastern ones are.
format(1)
include("eastern_kit.dgpx.js")

const STEP = 30
// target 16 px further in and caster 10, so thrown ink lands on the screen
const CASTER = { x: 26, y: 84 }
const TARGET = { x: 110, y: 84 }
const SLIDE = 10 // how far he is knocked back, px
// Where the character's box (39 by 36 px) is written, its top left
const CHAR_AT = [48, 26]
// Timing: RAISE his hand, WRITE the strokes, WRITTEN it stands for HOLD, LAUNCH it flies, HIT it strikes, CRACK it cracks, BURST it bursts
const RAISE = 240
const WRITE = 380
const GAP = 22 // between two strokes, ms
const HOLD = 510
const BACK = 150 // drawing back before it flies
const FLY = 330
const CRACK = 390
// eased out gentler than the kit's out() (3x its average speed at the start)
const outQ = (u) => 1 - (1 - seg01(u)) ** 2

// Strokes in the box: [points, head width, body width at start, at end]; the last is the sweep, flaring at its end
const STROKES = [
  [[[1, 6], [8, 5.3], [15, 4.6]], 4.2, 3.2, 2.2], // the stone: its top
  [[[8.5, 5.5], [8, 10], [6, 15], [3, 20], [0, 24]], 4.2, 3.3, 0.9], // its falling stroke to the left
  [[[4.5, 16], [4.5, 23], [4.5, 30]], 4, 3.1, 2.1], // its mouth: the left side
  [[[4.5, 16], [9, 15.6], [13.5, 15.2], [13.5, 22], [13, 30]], 4, 3, 2.1], // the top turning down the right
  [[[5, 29.5], [9, 29.3], [13, 29.2]], 3.8, 3, 2.2], // the bottom
  [[[19.5, 6], [28, 5.4], [36.5, 4.8], [34, 9.5]], 4.2, 3.2, 1.6], // the skin: its top with a hook
  [[[20, 6], [20, 14], [19.3, 22], [17.8, 29], [16.5, 35]], 4.2, 3.4, 0.9], // its falling side
  [[[28, 5.5], [28, 10], [28, 14.5]], 3.8, 3, 2.1], // its middle
  [[[22, 16.5], [29, 16.2], [36, 15.8], [33, 21], [28, 27], [21, 33]], 4, 3.2, 0.9], // across, turning down to the left
  [[[24.5, 20.5], [28, 25], [32, 29], [39, 33.5]], 0, 0, 0], // the sweep down to the right
]
// Width along the sweep; Math.max keeps a share a hair over 1 from making it NaN (brushOn draws nothing then)
const SWEEP_WIDE = (s) => (s < 0.78 ? 2 + 2.2 * soft(s / 0.78) : s < 0.9 ? 4.2 + 1.2 * ((s - 0.78) / 0.12) : 5.4 * Math.max(0, 1 - (s - 0.9) / 0.1) ** 0.5)
const SWEEP_MS = 90
// each stroke's length in px, and when it is laid: [start, end]
const LONG = STROKES.map(([pts]) => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0))
const LAID = []
STROKES.forEach((_, i) => {
  const start = i ? LAID[i - 1][1] + GAP : WRITE
  LAID.push([start, start + (i === STROKES.length - 1 ? SWEEP_MS : Math.round(28 + 3.3 * LONG[i]))])
})
// On a frame: the hit's frame is a whole number of frames in
const WRITTEN = Math.ceil(LAID[LAID.length - 1][1] / STEP) * STEP
const LAUNCH = WRITTEN + HOLD + BACK
const HIT = LAUNCH + FLY
const BURST = HIT + CRACK
// The stains dry until well after both men stand, while their Idle loops run in 80 ms frames
const TOTAL = Math.ceil((BURST + 1080) / STEP) * STEP

{
  // The other man: struck on the hit frame, knocked back, rocks forward and stands
  const STOOD = { shift: -SLIDE, farFoot: 8 - SLIDE, nearFoot: 15 - SLIDE }
  const TARGET_KEYS = [...idleLead(), [RAISE, idleHow(RAISE)], [HIT - 30, idleHow(HIT - 30)],
    [HIT, { lean: -6.5, shift: -2, down: 1.2, farFoot: 7, nearFoot: 14, nearHand: [-5, 5], farHand: [-6, 3] }],
    [BURST - 30, { lean: -8, shift: -5, down: 2, farFoot: 4.5, nearFoot: 11.5, nearHand: [-5, 4], farHand: [-6, 2] }],
    [BURST + 90, { lean: -7, shift: -7.5, down: 2, farFoot: 2, nearFoot: 8, nearHand: [-6, 3], farHand: [-7, 1] }],
    [BURST + 260, { lean: -5.5, shift: -SLIDE * 0.85, down: 2.4, farFoot: 8 - SLIDE * 0.8, nearFoot: 15 - SLIDE * 0.85, nearHand: [-3, 7], farHand: [-5, 5] }],
    [BURST + 480, { lean: 1.5, shift: -SLIDE - 0.5, down: 3, farFoot: 8 - SLIDE, nearFoot: 15 - SLIDE, nearHand: [6, 4], farHand: [4, 6] }],
    [BURST + 760, { ...STOOD, lean: 0.5, down: 1.2, nearHand: [6, 8] }], [BURST + 1020, STOOD], [TOTAL, STOOD]]
  moves("_struck", TARGET_KEYS, { step: STEP, chestFirst: true, face: -1 })
  const targetAt = motion(TARGET_KEYS, { face: -1, chestFirst: true })
  // where the character meets him: at his chest as he is struck, going back with him as it cracks
  const frontX = (t) => inRoomAt(TARGET, targetAt(t).waist)[0] - 4
  const CONTACT = [frontX(HIT), 58]
  const pressedBy = (t) => Math.round(frontX(Math.min(t, BURST)) - frontX(HIT))
  const BC = [CONTACT[0] + pressedBy(BURST), CONTACT[1]]

  // The strokes at t in the room: written, drawn back, flying at him, pressed flat on his chest at the hit
  const MID = [19.5, 19.5]
  const LEFT = CHAR_AT[0]
  const DRAW_BACK = WRITTEN + HOLD - 150
  // A drop of ink gathers at the end of the last sweep and runs down; it flies with the character
  const DROP_AT = [CHAR_AT[0] + 38.5, CHAR_AT[1] + 33.5]
  const dropOn = (pen, t) => {
    if (t < WRITTEN + 60) return
    discOn(pen, DROP_AT[0], DROP_AT[1] + 0.5, 0.5 + 0.7 * soft(seg(t, WRITTEN + 60, WRITTEN + 210)), "K")
    const run = Math.round(3 * seg(t, WRITTEN + 210, WRITTEN + 360))
    for (let b = 1; b <= run; b++) pen.px(Math.round(DROP_AT[0]), Math.round(DROP_AT[1] + 1 + b), "K")
  }
  const GROW = 1.06
  const PRESS = 0.92
  const placeAt = (t) => {
    const back = -4 * soft(seg(t, DRAW_BACK, LAUNCH))
    const u = seg(t, LAUNCH, HIT) ** 1.6
    const k = 1 + (GROW - 1) * u
    const from = [CHAR_AT[0] + MID[0] + back, CHAR_AT[1] + MID[1]]
    const to = [CONTACT[0] - 20 * GROW * PRESS, CONTACT[1]]
    return [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, k]
  }
  // in flight it leans forward, landing upright against him
  const tiltAt = (t) => 0.16 * Math.sin(Math.PI * seg(t, LAUNCH, HIT))
  const roomOf = ([bx, by], t) => {
    const [cx, cy, k] = placeAt(t)
    const a = tiltAt(t)
    const [dx, dy] = [(bx - MID[0]) * k, (by - MID[1]) * k]
    const x = cx + dx * Math.cos(a) - dy * Math.sin(a)
    const y = cy + dx * Math.sin(a) + dy * Math.cos(a)
    return t >= HIT ? [CONTACT[0] - (CONTACT[0] - x) * PRESS, y] : [x, y]
  }
  const strokePts = (i, t) => STROKES[i][0].map((pt) => roomOf(pt, t))
  const wideOf = (i, k = 1) => {
    if (i === STROKES.length - 1) return (s) => SWEEP_WIDE(s) * k
    const [, press, body, end] = STROKES[i]
    return (s) => k * (body + (end - body) * s + (press - body) * Math.exp(-(((s - 0.05) / 0.07) ** 2))) * (1 - seg01((s - 0.94) / 0.06)) ** 0.6
  }
  // A stroke on an ink pen in one dark ink; bristles run dry toward the end it went to, a long one breaking where the brush skipped
  const inkStroke = (pen, path, wide, head, seed, breaks) => {
    const long = path[0].long
    for (const p of path) {
      if (p.s > head) break
      let w = wide(p.s)
      if (head < 1) w *= Math.min(1, 0.3 + ((head - p.s) * long) / 4)
      if (w <= 0.3) continue
      const dryAt = (p.s - 0.8) / 0.2
      const gap = breaks.some((b) => Math.abs(p.s - b) * long < 0.9)
      for (let u = -w / 2; u <= w / 2 + 0.01; u += 0.5) {
        const edge = Math.abs(u) / Math.max(0.5, w / 2)
        const j = Math.round((u / w + 0.5) * 7)
        if (gap && smooth(j * 1.7, 2, seed) < 0.55) continue
        let key = "K"
        if (dryAt > 0) {
          const r = smooth(p.s * long * 0.35, j * 1.3, seed)
          if (r < dryAt * 0.7 + edge * 0.35 - 0.25) continue
          if (r < dryAt * 0.9 + edge * 0.3) key = dryAt > 0.6 ? "G" : "D"
        }
        pen.px(p.x - p.ty * u, p.y + p.tx * u, key)
      }
    }
  }
  const BREAKS = LONG.map((long, i) => (i === STROKES.length - 1 ? [] : long > 28 ? [0.32, 0.6] : long > 18 ? [0.5] : []))
  // The character at t on an ink pen; finished strokes are worked out once
  const RANK_KEY = ["", "Q", "J", "H", "G", "D", "K"]
  const onceEach = (list) => {
    const best = new Map()
    for (let n = 0; n < list.length; n += 3) {
      const x = Math.round(list[n])
      const y = Math.round(list[n + 1])
      if (x < 0 || y < 0 || x >= 160 || y >= 96) continue
      const id = y * 160 + x
      const rank = INK_RANK[list[n + 2]]
      const was = best.get(id)
      if (was === undefined || rank > was) best.set(id, rank)
    }
    const out = []
    for (const [id, rank] of best) out.push(id % 160, (id - (id % 160)) / 160, RANK_KEY[rank])
    return out
  }
  const STILL = []
  const stillOf = (i) => {
    if (!STILL[i]) {
      const got = []
      inkStroke({ px: (x, y, key) => got.push(x, y, key) }, pathOf(strokePts(i, WRITTEN)), wideOf(i, 1), 1, 11 + i, BREAKS[i])
      STILL[i] = onceEach(got)
    }
    return STILL[i]
  }
  // the finished character as a grid of its px, darkest kept; each px of the box in the room is looked up in it
  let WRITTEN_GRID = null
  const writtenGrid = () => {
    if (WRITTEN_GRID) return WRITTEN_GRID
    const grid = new Int8Array(160 * 96)
    const put = (x, y, key) => {
      const [gx, gy] = [Math.round(x), Math.round(y)]
      if (gx < 0 || gy < 0 || gx >= 160 || gy >= 96) return
      const id = gy * 160 + gx
      if (INK_RANK[key] > grid[id]) grid[id] = INK_RANK[key]
    }
    STROKES.forEach((_, i) => {
      const got = stillOf(i)
      for (let n = 0; n < got.length; n += 3) put(got[n], got[n + 1], got[n + 2])
    })
    dropOn({ px: put }, DRAW_BACK)
    // each grid row's ink from its leftmost to its rightmost px, so the flight scans only where ink can be
    const left = new Int16Array(96).fill(999)
    const right = new Int16Array(96).fill(-999)
    const cells = []
    for (let i = 0; i < grid.length; i++) {
      if (!grid[i]) continue
      const gy = (i - (i % 160)) / 160
      if (i % 160 < left[gy]) left[gy] = i % 160
      if (i % 160 > right[gy]) right[gy] = i % 160
      cells.push(i % 160, gy, grid[i])
    }
    return (WRITTEN_GRID = { grid, left, right, cells })
  }
  const movingOn = (pen, t) => {
    const { grid, left, right, cells } = writtenGrid()
    const [cx, cy, k] = placeAt(t)
    const a = tiltAt(t)
    const [cos, sin] = [Math.cos(a), Math.sin(a)]
    if (a === 0 && k === 1) {
      // each ink cell is laid at the px that look it up: a px's cell across depends only on x, down only on y
      const xs = new Map()
      const ys = new Map()
      for (let x = Math.floor(cx - 28); x <= Math.ceil(cx + 28); x++) {
        const gx = Math.round(CHAR_AT[0] + ((x - cx) * cos + 0 * sin) / k + MID[0])
        if (!xs.has(gx)) xs.set(gx, [])
        xs.get(gx).push(x)
      }
      for (let y = Math.floor(cy - 28); y <= Math.ceil(cy + 28); y++) {
        const gy = Math.round(CHAR_AT[1] + (-0 * sin + (y - cy) * cos) / k + MID[1])
        if (!ys.has(gy)) ys.set(gy, [])
        ys.get(gy).push(y)
      }
      for (let n = 0; n < cells.length; n += 3) {
        const px = xs.get(cells[n])
        const py = ys.get(cells[n + 1])
        if (!px || !py) continue
        for (const x of px) for (const y of py) pen.px(x, y, RANK_KEY[cells[n + 2]])
      }
      return
    }
    const corners = [[-2, -2], [41, -2], [-2, 39], [41, 39]].map(([bx, by]) => {
      const [dx, dy] = [(bx - MID[0]) * k, (by - MID[1]) * k]
      return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos]
    })
    const x0 = Math.floor(Math.min(...corners.map((c) => c[0])))
    const x1 = Math.ceil(Math.max(...corners.map((c) => c[0])))
    const y0 = Math.floor(Math.min(...corners.map((c) => c[1])))
    const y1 = Math.ceil(Math.max(...corners.map((c) => c[1])))
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy
      const ds = dy * sin
      const dc = dy * cos
      const gyA = CHAR_AT[1] + (-(x0 - cx) * sin + dc) / k + MID[1]
      const gyB = CHAR_AT[1] + (-(x1 - cx) * sin + dc) / k + MID[1]
      let lo = 999
      let hi = -999
      for (let r = Math.max(0, Math.floor(Math.min(gyA, gyB)) - 1); r <= Math.min(95, Math.ceil(Math.max(gyA, gyB)) + 1); r++) {
        if (left[r] < lo) lo = left[r]
        if (right[r] > hi) hi = right[r]
      }
      if (hi < lo) continue
      const xa = Math.max(x0, Math.floor(cx + ((lo - 1.5 - CHAR_AT[0] - MID[0]) * k - ds) / cos))
      const xb = Math.min(x1, Math.ceil(cx + ((hi + 1.5 - CHAR_AT[0] - MID[0]) * k - ds) / cos))
      for (let x = xa; x <= xb; x++) {
        const dx = x - cx
        const gx = Math.round(CHAR_AT[0] + (dx * cos + ds) / k + MID[0])
        const gy = Math.round(CHAR_AT[1] + (-dx * sin + dc) / k + MID[1])
        if (gx < 0 || gy < 0 || gx >= 160 || gy >= 96) continue
        const rank = grid[gy * 160 + gx]
        if (rank) pen.px(x, y, RANK_KEY[rank])
      }
    }
  }
  const characterOn = (pen, t) => {
    if (t < WRITE || t >= HIT) return
    if (t > DRAW_BACK) {
      movingOn(pen, t)
      if (t >= HIT - STEP) STROKES.forEach((_, i) => brushOn(pen, pathOf(strokePts(i, t - STEP)), { wide: wideOf(i, placeAt(t - STEP)[2]), dry: 0.3, age: 0.5, seed: 31 + i }))
      trailsOn(pen, t)
      return
    }
    const done = LAID.filter(([, end]) => t >= end).length
    const got = stillUpTo(done)
    for (let n = 0; n < got.length; n += 3) pen.px(got[n], got[n + 1], got[n + 2])
    if (done < STROKES.length && t >= LAID[done][0]) inkStroke(pen, pathOf(strokePts(done, t)), wideOf(done, 1), soft(seg(t, LAID[done][0], LAID[done][1])), 11 + done, BREAKS[done])
    dropOn(pen, t)
  }
  const UP_TO = []
  const stillUpTo = (n) => {
    if (!UP_TO[n]) {
      const all = []
      for (let i = 0; i < n; i++) all.push(...stillOf(i))
      UP_TO[n] = onceEach(all)
    }
    return UP_TO[n]
  }
  // Ink drags back from the left ends of its strokes in broken dry strokes ending in fading dots: [box point, root width, length]
  const TRAILS = [[[1, 6], 2, 16], [[5, 29.5], 1.5, 9], [[4.5, 16], 1.2, 5]]
  const START = placeAt(LAUNCH)
  const trailsOn = (pen, t) => {
    if (t <= LAUNCH || t >= HIT) return
    const u = seg(t, LAUNCH, HIT)
    const [cx, cy] = placeAt(t)
    let [bx, by] = [START[0] - cx, START[1] - cy]
    const d = Math.hypot(bx, by)
    ;[bx, by] = d > 1 ? [bx / d, by / d] : [-0.85, -0.5]
    TRAILS.forEach(([pt, w, long], k) => {
      const [rx, ry] = roomOf(pt, t)
      const [x, y] = [rx + bx * 1.5, ry + by * 1.5]
      const l = long * Math.min(1, 0.4 + 1.4 * u)
      const bend = (k % 2 ? 1 : -1) * 0.8
      const stroke = l * 0.7
      const pts = [[x, y], [x + bx * stroke * 0.5 - by * bend, y + by * stroke * 0.5 + bx * bend], [x + bx * stroke, y + by * stroke]]
      brushOn(pen, pathOf(pts), { wide: (s) => Math.max(0.6, w * (1 - 0.55 * s)), dry: 0.75, seed: 41 + k })
      ;[[stroke + 1.6, 0.75, "G"], [stroke + 3.6, 0.6, "H"]].forEach(([at, r, key]) => {
        if (at < l + 2) discOn(pen, x + bx * at, y + by * at, r, key)
      })
    })
  }

  // The strike: pressed against him whole on the hit frame, then cracking across in steps, its pieces parting 1 to 3 px, the stone and skin last
  const HIT_PTS = STROKES.map((_, i) => pathOf(strokePts(i, HIT)))
  const [HCX, HCY, HK] = placeAt(HIT)
  const boxOf = (x, y) => [(CONTACT[0] - (CONTACT[0] - x) / PRESS - HCX) / HK + MID[0], (y - HCY) / HK + MID[1]]
  const SPLIT = (by) => 17.6 + 1.1 * Math.sin(by * 0.8) // between the stone and the skin
  const STONE_CUT = (bx) => 12.8 + 0.18 * (bx - 8) + 0.8 * Math.sin(bx * 1.3) // across the stone, under its top
  const SKIN_CUT = (bx) => 20 - 0.12 * (bx - 28) + 0.8 * Math.sin(bx * 1.1) // across the skin, under its crossing stroke
  // which piece a box point is in: 0 the stone's top, 1 its mouth, 2 the skin's top, 3 its bottom; and the pieces' shifts at each step
  const pieceOf = (bx, by) => (bx < SPLIT(by) ? (by > STONE_CUT(bx) ? 1 : 0) : by > SKIN_CUT(bx) ? 3 : 2)
  const PARTED = [[[0, 0], [0, 0], [0, 0], [0, 0]], [[-1, 0], [-1, 0], [0, 0], [0, 0]], [[-2, -1], [-2, 1], [0, -1], [0, 1]], [[-3, -2], [-3, 2], [-1, -1], [0, 2]]]
  // each step worked out once, moved with him; the cracked character stays whole on the burst frame, then its strokes fly
  // when each crack step opens, ms after the hit
  const STEPS_AT = [0, STEP, 150, 270]
  // each piece's place at an age: its step's parting plus a drift of 1 px each 60 ms; trembling a px in the last step, pushed 2.5 px out on the burst frame
  const chunkOff = (piece, age) => {
    let s = 0
    while (s < 3 && age >= STEPS_AT[s + 1]) s++
    let [x, y] = PARTED[s][piece]
    for (let k = 1; k <= s; k++) {
      const [ax, ay] = PARTED[k - 1][piece]
      const [bx, by] = PARTED[k][piece]
      const d = Math.hypot(bx - ax, by - ay)
      if (!d) continue
      const go = (Math.min(age, k < 3 ? STEPS_AT[k + 1] : CRACK) - STEPS_AT[k]) / 60
      x += ((bx - ax) / d) * go
      y += ((by - ay) / d) * go
    }
    if (s === 3 && age < CRACK) x += (Math.floor(age / STEP) + piece) % 2
    if (age >= CRACK) {
      const [fx, fy] = PARTED[3][piece]
      const d = Math.hypot(fx, fy) || 1
      x += (fx / d) * 2.5
      y += (fy / d) * 2.5
    }
    return [Math.round(x), Math.round(y)]
  }
  // a drop or two leaks from the cracks in the last step: [box point, ms after the hit, radius]
  const LEAKS = [[[SPLIT(26), 26], 290, 1], [[11, STONE_CUT(11)], 330, 0.8]]
  const CRACKED = {}
  const struckOn = (pen, age) => {
    if (age < 0 || age > CRACK) return
    const step = age < STEPS_AT[1] ? 0 : age < STEPS_AT[2] ? 1 : age < STEPS_AT[3] ? 2 : 3
    if (!CRACKED[step]) {
      if (!CRACKED.all) {
        CRACKED.all = []
        STROKES.forEach((_, i) => inkStroke({ px: (x, y, key) => CRACKED.all.push(x, y, key) }, HIT_PTS[i], wideOf(i, GROW), 1, 11 + i, BREAKS[i]))
      }
      const best = new Map()
      const all = CRACKED.all
      for (let n = 0; n < all.length; n += 3) {
        const [bx, by] = boxOf(all[n], all[n + 1])
        const split = SPLIT(by)
        const stone = bx < split
        const cut = stone ? STONE_CUT(bx) : SKIN_CUT(bx)
        if (step >= 1 && Math.abs(bx - split) < 1) continue
        if (step >= 2 && Math.abs(by - cut) < 1) continue
        const id = ((Math.round(all[n + 1]) + 20) * 240 + Math.round(all[n]) + 40) * 4 + (stone ? 0 : 2) + (by > cut ? 1 : 0)
        const rank = INK_RANK[all[n + 2]]
        const was = best.get(id)
        if (was === undefined || rank > was) best.set(id, rank)
      }
      const got = (CRACKED[step] = [])
      for (const [id, rank] of best) {
        const piece = id % 4
        const cell = (id - piece) / 4
        got.push((cell % 240) - 40, (cell - (cell % 240)) / 240 - 20, RANK_KEY[rank], piece)
      }
    }
    const got = CRACKED[step]
    const dx = pressedBy(HIT + age)
    const offs = [0, 1, 2, 3].map((p) => chunkOff(p, age))
    for (let n = 0; n < got.length; n += 4) {
      const off = offs[got[n + 3]]
      pen.px(got[n] + dx + off[0], got[n + 1] + off[1], got[n + 2])
    }
    LEAKS.forEach(([pt, born, r]) => {
      if (age < born) return
      const [x, y] = roomOf(pt, HIT)
      discOn(pen, x + dx, y + 1 + 0.0007 * (age - born) ** 2, r, "K")
    })
  }
  // where its strokes are as it bursts, moved with the piece their middle is in
  const BURST_PTS = HIT_PTS.map((path) => {
    const mid = path[Math.floor(path.length / 2)]
    const [sx, sy] = chunkOff(pieceOf(...boxOf(mid.x, mid.y)), CRACK)
    return pathOf(path.map((p) => [p.x + BC[0] - CONTACT[0] + sx, p.y + sy]))
  })
  // The burst: thick ink tongues thrown out where it meets him, up and down to the right, tips breaking into drops, then flying on in pieces, drying; behind him
  const SPLAT_EDGE = edgeOf(41, 0.42)
  // [from, px below where it met him, angle, length, width, bend]
  const TONGUES = [[2, -28, 14, 3.6, 16], [6, 28, 12, 3.4, -12], [9, 58, 7, 3, -8]].map(([dy, deg, long, wide, bend]) => {
    const [ax, ay] = dirOf(deg)
    const o = [BC[0] + ax * 6, BC[1] + dy + ay * 6]
    const [bx, by] = dirOf(deg + bend)
    const mid = [o[0] + ax * long * 0.55, o[1] + ay * long * 0.55]
    const end = [mid[0] + bx * long * 0.45, mid[1] + by * long * 0.45]
    return { o, ax: bx, ay: by, end, long, wide, path: pathOf([o, mid, end]) }
  })
  const fanned = (wide) => (s) => wide * (1.3 - 0.55 * s) + 0.3
  const tonguesOn = (pen, sinceBurst) => {
    const age = sinceBurst + STEP
    if (age < STEP || age >= 300) return
    TONGUES.forEach(({ o, ax, ay, end, long, wide, path }, k) => {
      if (age < 4 * STEP) {
        const second = age >= 2 * STEP
        brushOn(pen, path, { wide: fanned(wide), head: second ? 1 : 0.8, from: second ? 0.3 : 0, point: "from", dry: 1, seed: 70 + k })
        const tip = second ? end : [path[Math.round(0.8 * (path.length - 1))].x, path[Math.round(0.8 * (path.length - 1))].y]
        discOn(pen, tip[0], tip[1], wide * 0.55, "K")
        if (second) {
          ;[0.07, 0.15, 0.23].forEach((u, j) => {
            const q = path[Math.round(u * (path.length - 1))]
            const side = j % 2 ? 1 : -1
            discOn(pen, q.x - ay * side * 0.9, q.y + ax * side * 0.9, 1.2 - 0.15 * j, "K")
          })
          ;[[2.6, 1], [4.8, 0.8]].forEach(([d, r]) => discOn(pen, end[0] + ax * d, end[1] + ay * d, r * (wide / 2.4), "K"))
        }
        return
      }
      const go = 14 * outQ((age - 4 * STEP) / 150)
      const steps = Math.floor(seg(age, 4 * STEP + 10, 290) * 4)
      if (k === 2) {
        ;[0.3, 0.65, 1].forEach((u, j) => {
          const p = path[Math.round(u * (path.length - 1))]
          if (paler("K", steps)) discOn(pen, p.x + ax * go * (0.6 + 0.3 * j), p.y + ay * go * (0.6 + 0.3 * j) + 3 * seg(age, 160, 290), 1.3 - 0.3 * j, paler("K", steps))
        })
        return
      }
      const steps0 = paler("K", steps)
      if (steps0) {
        const drops = k === 0 ? [[0.78, 1.4, 6], [0.95, 1.1, 9]] : [[0.85, 1.2, 7]]
        drops.forEach(([at, r, more]) => {
          const q = path[Math.round(at * (path.length - 1))]
          discOn(pen, q.x + ax * (go + more), q.y + ay * (go + more) + 0.00016 * (age - 4 * STEP) ** 2, r, steps0)
        })
      }
      const parts = k === 0 ? [[0, 0.6, 0]] : [[0, 0.35, 2]]
      parts.forEach(([from, to, more], j) => {
        const pts = path.filter((p) => p.s >= from && p.s <= to).map((p) => [p.x + ax * (go + more), p.y + ay * (go + more)])
        if (pts.length < 2) return
        brushOn(pen, pathOf(pts), { wide: (s) => fanned(wide)(from + (to - from) * s) * Math.min(1, s / 0.2, 1) ** 0.5, dry: 1, age: seg(age, 4 * STEP + 10, 290), seed: 74 + k * 2 + j })
        const head = paler("K", steps)
        if (head) discOn(pen, pts[pts.length - 1][0], pts[pts.length - 1][1], wide * 0.38, head)
      })
    })
  }
  // it shrinks as it dries, gone in 180 ms
  const BLOT_LEN = new Float64Array(17 * 17)
  const BLOT_REACH = new Float64Array(17 * 17)
  for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) {
    const k = ((Math.atan2(b, a) / (2 * Math.PI) + 1) % 1) * 64
    const i = Math.floor(k)
    BLOT_REACH[(b + 8) * 17 + a + 8] = SPLAT_EDGE[i % 64] + (SPLAT_EDGE[(i + 1) % 64] - SPLAT_EDGE[i % 64]) * (k - i)
    BLOT_LEN[(b + 8) * 17 + a + 8] = Math.sqrt(a * a + b * b)
  }
  const blotOn = (pen, age) => {
    const after = age - CRACK
    if (age < 0 || after >= 260) return
    const r = after < 0 ? 4.5 : after < STEP ? 4.5 : 4.5 - 2.5 * seg(after, 90, 260)
    const steps = after < 0 ? 0 : Math.floor(seg(after, 90, 260) * 2)
    const ox = CONTACT[0] + pressedBy(HIT + age)
    for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) {
      const n = (b + 8) * 17 + a + 8
      const d = BLOT_LEN[n] / (r * BLOT_REACH[n])
      if (d < 1) pen.px(ox + a, CONTACT[1] + b, paler(d < 0.6 ? "K" : "G", steps))
    }
  }

  // Its ink flung past him from the cracked frame on: two strokes whole, a big blot and small drops, thrown up and down by 30 to 62 degrees; they land 20 to 40 px past him,
  // none within 6 px of his head, and spread and soak in on the wall or floor, then dry; before him until they pass his front, then behind
  const FLING_AT = 0
  const FLIGHT = 400
  // strokes flung whole fly this long; those that do not print break into drops at BREAK
  const FLYP = 420
  const BREAK = 270
  const headAt = (t) => inRoomAt(TARGET, targetAt(t).head)
  // [stroke, share along it, radius, angle, px past him it lands, on the floor, at this row]; the big one high, one low at his waist, a pool on the floor
  const SOURCES = [[9, 0.5, 5.2, -40, 27, 30], [8, 0.6, 2.2, 20, 26, 74], [7, 0.3, 2.6, 50, 26, 85], [4, 0.5, 2.4, 120, -12, 87]]
  const FLUNG = SOURCES.map(([i, at, r, deg, past, row], k) => {
    const path = BURST_PTS[i]
    const p = path[Math.round(at * (path.length - 1))]
    const lx = Math.min(r > 3 ? 130 : 142, BC[0] + past)
    let ly = row || Math.max(26, Math.min(76, p.y + (lx - p.x) * Math.tan((deg * Math.PI) / 180)))
    for (const t of [BURST + FLIGHT, BURST + 500, BURST + 840]) {
      const [hx, hy] = headAt(t)
      const reach = 6 + 6 + r * 2
      if (Math.abs(lx - hx) < reach && Math.abs(ly - hy) < reach) ly = ly < hy ? hy - reach : hy + reach
    }
    const edge = edgeOf(50 + k, r > 3 ? 0.5 : 0.3)
    const flat = ly >= 81 ? 2.8 : 1
    const far = Math.ceil(r * 2.2 + 3.2)
    const shape = []
    for (let b = -Math.ceil(far / flat); b <= Math.ceil(far / flat); b++) for (let c = -far; c <= far; c++) shape.push(c, b, blotDepth(c, b * flat, 1, edge))
    return { from: [p.x, p.y], to: [lx, ly], r, shape, late: 12 * hash(k, 9), spikes: r > 3 ? [[25, 3.5], [100, 2.5], [170, 4], [235, 2]] : [], runs: r > 3 ? [[-3.5, 3], [0.5, 8], [4, 4]] : [] }
  })
  const flungAt = (f, a) => {
    const u = outQ(seg(a, 0, FLIGHT))
    let x = f.from[0] + (f.to[0] - f.from[0]) * u
    let y = f.from[1] + (f.to[1] - f.from[1]) * u + 6 * Math.sin(Math.PI * u)
    const floor = y >= 81
    if (floor) y = 84 + (f.r > 2.2 ? 1 : 0)
    return [x, y, floor]
  }
  // drops along the big one's way, left on the wall so it shows as thrown from him; none by his head
  const BIG = FLUNG[0]
  const OVER = [BC[0] + 12, BC[1] - 16]
  const [LX, LY] = [BIG.to[0] - OVER[0], BIG.to[1] - OVER[1]]
  const LL = Math.hypot(LX, LY) || 1
  ;[0.3, 0.55].forEach((u, j) => {
    const off = j % 2 ? 2.5 : -2.5
    const x = OVER[0] + LX * u - (LY / LL) * off
    const y = OVER[1] + LY * u + (LX / LL) * off
    const r = 0.8 + 0.15 * j
    const a = FLIGHT * (1 - (1 - (0.55 + 0.45 * u)) ** (1 / 2))
    if ([BURST + FLING_AT + a, BURST + 400].some((t) => Math.hypot(x - headAt(t)[0], y - headAt(t)[1]) < 12 + 2 * r)) return
    const shape = []
    for (let b = -4; b <= 4; b++) for (let c = -4; c <= 4; c++) shape.push(c, b, Math.hypot(c, b))
    FLUNG.push({ from: [x, y], to: [x, y], r, shape, late: BIG.late + a - FLIGHT, spikes: [], runs: [], still: true })
  })
  // strokes flung whole, turning every way; two print where they land and bleed: [stroke, angle, how far, turn, prints]
  const WHOLE = [[0, -100, 20, 0.7, 0], [2, -150, 18, -1, 0], [9, 12, 26, 0.35, 0], [7, 0, 38, 0.5, 1], [4, 125, 21, 0.5, 1]]
  // ink thrown out between the pieces: three lumps, five drops, three dots: [stroke, share along it, radius, angle, how far]
  const SPRAY = [[1, 0.5, 2.3, -35, 22], [5, 0.45, 2.1, 20, 26], [6, 0.6, 2.4, 55, 18],
    [3, 0.3, 1.3, -15, 30], [8, 0.35, 1.2, 8, 34], [8, 0.8, 1.1, 40, 24], [1, 0.9, 1.3, 100, 14], [5, 0.9, 1.2, -55, 20],
    [3, 0.8, 0.6, -5, 36], [6, 0.25, 0.6, 28, 30], [8, 0.55, 0.5, 70, 26]].map(([i, at, r, deg, far]) => {
    const path = BURST_PTS[i]
    const p = path[Math.round(at * (path.length - 1))]
    const [dx, dy] = dirOf(deg)
    return { from: [p.x, p.y], dx, dy, far, r }
  })
  const flungOn = (pen, age, behind) => {
    const a0 = age - FLING_AT
    if (a0 < 0 || a0 >= 2100) return
    SPRAY.forEach((d, k) => {
      if (a0 < STEP || a0 >= 420) return
      const pos = (a) => {
        const u = outQ((a - STEP) / 330)
        return [d.from[0] + d.dx * d.far * u, d.from[1] + d.dy * d.far * u + 0.00008 * Math.max(0, a - 2 * STEP) ** 2]
      }
      const [x, y] = pos(a0)
      if ((x >= BC[0] - 2) !== behind) return
      const steps = Math.floor(seg(a0, 270, 420) * 3)
      const key = paler("K", steps)
      if (!key) return
      const r = d.r * (1 - 0.3 * seg(a0, 270, 420))
      const [px, py] = pos(Math.max(STEP, a0 - STEP))
      const long = Math.hypot(x - px, y - py)
      if (r > 0.9 && long > 0.8) {
        const l = Math.min(r * 2.5, long)
        brushOn(pen, pathOf([[x, y], [x + ((px - x) / long) * l, y + ((py - y) / long) * l]]), { wide: (s) => 2 * r * (1 - s) ** 0.8 + 0.3, dry: 0.2, tone: steps, seed: 130 + k })
      }
      discOn(pen, x, y, r, key)
    })
    WHOLE.forEach(([i, deg, far, turn0, prints], k) => {
      if (!prints && a0 >= BREAK + 240) return
      const pts = BURST_PTS[i]
      const mid = pts[Math.floor(pts.length / 2)]
      const [dx, dy] = dirOf(deg)
      const u = outQ(Math.min(a0, prints ? FLYP : BREAK) / FLYP)
      const turn = turn0 * u
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
      const cx = mid.x + dx * far * u
      let cy = mid.y + dy * far * u
      const floor = prints && cy >= 80
      if (floor) cy = 86
      if (a0 < STEP) return
      if (a0 < FLYP && (cx >= BC[0] - 2) !== behind) return
      if (a0 < FLYP && behind && cx < BC[0] + 12) return
      if (a0 >= FLYP && !behind) return
      const moved = pts.map((p) => {
        const [a, b] = [p.x - mid.x, p.y - mid.y]
        return [cx + a * cos - b * sin, cy + (a * sin + b * cos) * (floor ? 0.35 : 1)]
      })
      const wide = (s) => Math.min(3.3, Math.max(2.6, wideOf(i, GROW)(s))) * Math.min(1, s / 0.06, (1 - s) / 0.06) ** 0.5
      if (!prints && a0 >= BREAK) {
        const fall = a0 - BREAK
        const key = paler("K", Math.floor(seg(fall, 140, 230) * 3))
        if (key) [[0.3, 2, 0.02, 0.0006], [0.75, 0.9, 0.07, 0.0002]].forEach(([q, r, on, g]) => {
          const m = moved[Math.round(q * (moved.length - 1))]
          discOn(pen, m[0] + dx * fall * on, m[1] + dy * fall * on + g * fall * fall, r, key)
        })
        return
      }
      if (a0 < FLYP) {
        brushOn(pen, pathOf(moved), { wide, dry: 0.4, seed: 90 + k })
        return
      }
      // printed: bleeds a pale edge into the paper, then dries a step paler at a time
      const since = a0 - FLYP
      const steps = Math.floor(seg(since, 80, 460) * 5)
      if (steps >= 5) return
      const creep = since < STEP ? 0 : 2 + 1.5 * out(since / 280)
      // on the wall its middle swells within four frames (2.6 to 5 px), so it lies as a blot, not a bar
      const swell = floor ? 0 : 2.4 * seg(since, 0, 130)
      const fat = (q) => wide(q) + swell * Math.sin(Math.PI * q) ** 0.7
      if (creep) brushOn(pen, pathOf(moved), { wide: (q) => fat(q) + creep, dry: 0.3, tone: Math.min(5, 3 + steps), seed: 96 + k })
      brushOn(pen, pathOf(moved), { wide: fat, dry: 0.4, tone: steps, seed: 90 + k })
      if (!floor && since >= STEP) {
        const low = moved.reduce((m, q) => (q[1] > m[1] ? q : m))
        const run = paler("K", steps)
        const long = Math.round(1 + 5 * seg(since, 30, 330))
        if (run) for (let b = 1; b <= long; b++) pen.px(low[0], low[1] + 1 + b, run)
        if (run) for (let b = 1; b <= Math.min(3, long); b++) pen.px(low[0] + 1, low[1] + 1 + b, run)
      }
    })
    FLUNG.forEach((f, k) => {
      const a = a0 - f.late
      if (a < 0) return
      if (f.still && a < FLIGHT) return
      const [x, y, floor] = flungAt(f, Math.min(a, FLIGHT))
      if (a < FLIGHT && !floor) {
        if ((x >= BC[0] - 2) !== behind) return
        const [px, py] = flungAt(f, Math.max(0, a - 40))
        const long = Math.hypot(x - px, y - py)
        if (long > 1) brushOn(pen, pathOf([[x, y], [x + ((px - x) / long) * Math.min(9, long), y + ((py - y) / long) * Math.min(9, long)]]), { wide: (s) => 2 * Math.min(f.r, 2.4) * (1 - s) ** 0.8 + 0.4, dry: 1, seed: 80 + k })
        discOn(pen, x, y, Math.min(f.r, 2.6), "K")
        return
      }
      if (!behind) return
      // landed: spreads, a line runs down from it on the wall, then it dries
      const since = a - FLIGHT
      const r = f.r * (1.2 + 0.6 * out(since / 220))
      const creep = 0.4 + 1.8 * out(since / 280)
      // the small drops dry first, the big wall blot last
      const [d0, d1] = f.r > 3 ? [150, 600] : f.r > 2 ? [90, 480] : [40, 300]
      const steps = Math.floor(seg(since, d0, d1) * 6)
      const dk = paler("K", steps)
      const dd = paler("D", steps)
      const dj = paler("J", steps)
      if (!dj && !dd && !dk) return
      const x0 = Math.round(x)
      const y0 = Math.round(y)
      const sh = f.shape
      for (let n = 0; n < sh.length; n += 3) {
        const qx = x0 + sh[n]
        const qy = y0 + sh[n + 1]
        if (qx < 0 || qy < 0 || qx >= 160 || qy >= 96) continue
        const d = sh[n + 2] / r
        const key = d < 0.7 ? dk : d < 1 ? dd : d < 1 + (creep * (0.4 + FIBRE[qy * 160 + qx])) / r ? dj : ""
        if (key) pen.px(qx, qy, key)
      }
      if (dd) {
        for (const [deg, long] of f.spikes) {
          const [sx, sy] = dirOf(deg)
          for (let s = 0; s < long * out(since / 110); s += 0.5) discOn(pen, x + sx * (r * 0.85 + s), y + sy * (r * 0.85 + s), 1.2 * (1 - s / (long + 1)), dd)
        }
        for (const [off, most] of f.runs) {
          const long = Math.round(1 + most * seg(since, 40, 360))
          const top = y0 + Math.round(r + creep * 0.6)
          for (let b = 0; b < long; b++) pen.px(x0 + Math.round(off), top + b, dd)
        }
      }
    })
  }

  fx("brush_ink", { ...BOX, ms: times(TOTAL / STEP, STEP) }, (c) => {
    if (c.t < WRITE || c.t > BURST + 600) return
    const pen = inkPen()
    characterOn(pen, c.t)
    // a thin broken thread of ink from his fingertip to the stroke being laid
    const hand = c.point("nearHand")
    const laying = LAID.findIndex(([a, b]) => c.t >= a && c.t < b)
    if (hand && laying >= 0) {
      const path = pathOf(strokePts(laying, c.t))
      const head = path[Math.min(path.length - 1, Math.floor(soft(seg(c.t, LAID[laying][0], LAID[laying][1])) * (path.length - 1)))]
      const long = Math.hypot(head.x - hand[0], head.y - hand[1])
      for (let d = 3; d < long - 2; d += 1) if (smooth(d * 0.4 - c.t * 0.02, 1, 5) > 0.42) pen.px(hand[0] + ((head.x - hand[0]) * d) / long, hand[1] + ((head.y - hand[1]) * d) / long, "H")
    }
    struckOn(pen, c.t - HIT)
    blotOn(pen, c.t - HIT)
    flungOn(pen, c.t - BURST, false)
    pen.done(c)
  })
  fx("brush_flung", { ...BOX, ms: times(TOTAL / STEP, STEP) }, (c) => {
    if (c.t < BURST) return
    const pen = inkPen()
    tonguesOn(pen, c.t - BURST)
    flungOn(pen, c.t - BURST, true)
    pen.done(c)
  })
  // A few drops falling fast off where it struck
  fx("brush_drops", { ...BOX, ms: times(TOTAL / STEP, STEP) },
    burst({ seed: 81, n: 5, at: BURST + STEP, from: BC, spread: [4, 6], angle: [-75, -15], speed: [40, 110], drag: 1, gravity: 420, floor: [84, 90], life: [500, 720], draw: "density", size: [1.8, 1.2], keys: "HGD", marks: [0.25, 0.5, 0.78], fade: 0.45 }))
  // Fine spray off the strike: it carries the hit's freeze and shake, as a veil's track brings no hits
  fx("brush_spray", { ...BOX, ms: times(TOTAL / STEP, STEP), hits: [{ frame: HIT / STEP, freeze: 120, shake: { amp: 2, ms: 240 } }, { frame: BURST / STEP, freeze: 60, shake: { amp: 2, ms: 180 } }] },
    burst({ seed: 83, n: 16, at: HIT, from: CONTACT, spread: [2, 5], angle: [-80, 80], speed: [60, 160], drag: 3, gravity: 110, life: [200, 440], draw: "dot", keys: "KDG", fade: 0.5 }))

  // He writes it: his near arm traces each stroke, his body leaning with it; he draws back as it draws back, thrusts it out as it flies, holds, and stands
  const traceAt = ([bx, by]) => {
    const v = [10.6 + (bx - MID[0]) * 0.14, 0.5 + (by - MID[1]) * 0.24]
    const d = Math.hypot(v[0], v[1])
    return d > 11.6 ? [(v[0] * 11.6) / d, (v[1] * 11.6) / d] : v
  }
  const STANCE = { down: 1, lean: 1, shift: 0.5, nearFoot: 18, farFoot: 8, farHand: [5, 7] }
  const writing = (pt, i) => {
    if (i < STROKES.length - 1) return { ...STANCE, down: 1 + (pt[1] - MID[1]) * 0.05, lean: 0.4 + (pt[0] - MID[0]) * 0.06, nearHand: traceAt(pt) }
    const u = (pt[0] - 24.5) / 14.5
    return { ...STANCE, down: 1.8, lean: 1 + 2.4 * u, shift: 0.5 + 2.5 * u, nearFoot: 18 + 4 * u, nearHand: traceAt(pt) }
  }
  const CAST_KEYS = [...idleLead(), [RAISE, idleHow(RAISE)],
    ...STROKES.flatMap(([pts], i) => {
      const [start, end] = LAID[i]
      let done = 0
      return pts.map((pt, j) => {
        if (j) done += Math.hypot(pt[0] - pts[j - 1][0], pt[1] - pts[j - 1][1])
        return [Math.round(start + ((end - start) * done) / LONG[i]), writing(pt, i)]
      })
    }),
    [WRITTEN + 270, writing(STROKES[STROKES.length - 1][0].slice(-1)[0], STROKES.length - 1)],
    [LAUNCH - 90, { down: 2.5, lean: -2, shift: -1.5, nearFoot: 17, farFoot: 5, nearHand: [-4, 5], farHand: [6, 2] }],
    [LAUNCH, { down: 2.5, lean: 3, shift: 3, nearFoot: 23, farFoot: 6, nearHand: [11.6, -1], farHand: [-5, 5] }],
    [BURST + 170, { down: 2.2, lean: 3, shift: 3, nearFoot: 23, farFoot: 6, nearHand: [11.6, -0.6], farHand: [-5, 5] }],
    [BURST + 450, { down: 1.4, lean: 1.2, shift: 1.5, nearFoot: 21, farFoot: 7, nearHand: [8, 5] }],
    [BURST + 690, { down: 0.8, shift: 0.5, nearFoot: 17, farFoot: 8, nearLift: 1.5 }], [BURST + 930, {}], [TOTAL, {}]]
  moves("_writer", CAST_KEYS, { step: STEP })

  // its GIF holds the end 200 ms, not 500
  anim("calligraphy", { ...STAGE, rest: 200, tracks: ["paper",
    { asset: "brush_flung", ...SPOT, veil: WASH },
    { asset: "_struck", ...TARGET, until: TOTAL }, { asset: "_writer", ...CASTER, until: TOTAL },
    { asset: "brush_ink", ...SPOT, veil: WASH }, { asset: "brush_drops", ...SPOT, veil: WASH }, { asset: "brush_spray", ...SPOT },
  ] })
}
