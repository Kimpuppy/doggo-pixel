// A blue-green landscape barrier: he flings a handscroll's roll across the room, unrolling a painting on the wall behind the other man;
// the mount's four strips close on him and shut with a white core, then heaves bow the painting twice until the mount breaks and the
// roll returns to the caster's hand. On the paper room.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
// the painting's silk, azurite, malachite and gold (dark to light), white, the mist's rim and the pale jade
pal({ A: "#e4d4ad", U: "#1d3b7a", V: "#2f60aa", W: "#6795d3", E: "#1a5a44", F: "#2a8a61", L: "#74bf93", g: "#7c5012", h: "#c8922a", i: "#f3c958", w: "#fbf9f1", m: "#b2c9d3", e: "#d4eadf" })
// the same on the wall outside the mount, a fifth of the way to the paper
pal({ a: "#e6d8b6", u: "#465d8b", v: "#557ab1", y: "#81a5d2", s: "#447560", t: "#519c77", z: "#8cc69f", c: "#3c3938", j: "#cfa24b" })

const CASTER = { x: 34, y: 84 }
const TARGET = { x: 112, y: 84 }

// The timing, whole 30 ms frames past FROM: scroll shows SHOW, flung FLING (stands up over STRETCH, crosses over UNROLL), left strip DROP,
// right strip RIGHT_IN, closed by CLOSE, shut at SEAL (frozen SEAL_FREEZE ms), STRUGGLES, mount breaks BREAK, roll returns from ROLL
// over RETURN, in his hand by SHUT, scroll gone GONE, other man stands at STAND
const LEAD = 240
const FROM = 300
const SHOW = 420
const RAISED = 600
const FLING = 1050
const STRETCH = 390
const UNROLL = 1020
const DROP = 1590
const RIGHT_IN = 2010
const CLOSE = 2190
const SEAL = 2430
const SEAL_FREEZE = 180
const STRUGGLES = [3030, 3600]
const BREAK = 4320
const ROLL = 4650
const RETURN = 810
const SHUT = ROLL + RETURN + 270
const GONE = SHUT + 270
const STAND = SHUT - 150

{
  const code = (k) => k.charCodeAt(0)
  const DOT = 46
  const ARRIVE = ROLL + RETURN

  // ---- the two men ----
  // He holds the scroll level, turns it upright and flings the roll right, keeps the first roller out while the painting holds, and takes the roll back.
  const HOLDUP = { down: 1, lean: 0.4, nearHand: [8.5, 3], farHand: [-3, 8], nearFoot: 17, farFoot: 7 }
  const WIND = { down: 1.7, lean: -0.9, shift: -0.6, nearHand: [6, -3], farHand: [-4, 7], nearFoot: 17, farFoot: 6 }
  const SWING = { down: 1.6, lean: 1.7, shift: 1.3, nearHand: [12, -2.5], farHand: [-1, 8], nearFoot: 18, farFoot: 6 }
  const OPEN = { down: 1.5, lean: 1, shift: 0.8, nearHand: [11, -3], farHand: [4, -4], nearFoot: 18, farFoot: 6 }
  const PRESS = { ...OPEN, lean: 1.9, shift: 1.3, nearHand: [12, -3] }
  const BRACE = { ...OPEN, lean: 0.1, shift: 0.1, nearHand: [10, -2.5] }
  const PULLED = { down: 1.3, lean: -0.2, shift: 0, nearHand: [8.5, 3], farHand: [3.5, -4], nearFoot: 17, farFoot: 6 }
  const LEVEL = { down: 1, lean: 0.2, nearHand: [8.5, 2.5], farHand: [-2, 8], nearFoot: 17, farFoot: 6 }
  const LOWERED = { down: 0.8, nearHand: [7, 4], farHand: [-2, 8], nearFoot: 16 }
  // the release: a small press out, then his scroll hand pulled back just before the mount breaks
  const LET_GO = { ...OPEN, down: 1.5, lean: -0.6, shift: -0.4, nearHand: [9.5, 2] }
  const CASTER_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [SHOW - 90, { down: 0.5, nearHand: [6.5, 4], farHand: [-5, 9] }], [RAISED, HOLDUP],
    [FLING - 230, { ...HOLDUP, down: 1.2 }], [FLING - 110, WIND], [FLING - LAG, SWING], [FLING + 110, OPEN], [SEAL - 30 - LAG, OPEN], [SEAL + 30 - LAG, PRESS],
    [SEAL + 240, OPEN], ...STRUGGLES.flatMap((s) => [[s + 30, OPEN], [s + 90, BRACE], [s + 330, OPEN]]),
    [BREAK - 180 - LAG, OPEN], [BREAK - 110 - LAG, PRESS], [BREAK - 30 - LAG, LET_GO], [BREAK + 150 - LAG, LET_GO],
    [ROLL, OPEN], [ARRIVE - 60, PULLED], [SHUT, PULLED], [SHUT + 150, LEVEL], [GONE, LOWERED], [GONE + 120, {}]]

  // The other man: uneasy as the mount comes, thrown back as it shuts, then held stiff and trembling; he lunges at the mount's left side,
  // then its right, snapped back each time; when it breaks he drops to his knees and gets up
  const ALARM = { down: 0.9, chest: 0.4, lean: -0.6, nearHand: [7, 6.5], farHand: [3, 7.5], nearFoot: 15, farFoot: 8 }
  const RECOIL = { down: 1.9, chest: -1.2, lean: -4.4, shift: -2, nearHand: [9.5, -0.5], farHand: [6, 2], nearFoot: 13, farFoot: 9 }
  const HELD = { down: 1.6, chest: -0.6, lean: -2.4, shift: -1.3, nearHand: [8.5, 4], farHand: [4.5, 5.5], nearFoot: 14, farFoot: 9 }
  const GATHER = { ...HELD, down: 2.8, chest: 0.6, lean: 0.4, shift: -0.6, nearHand: [6, 6.5], farHand: [3, 7] }
  const PUSH = { down: 1.8, chest: -0.6, lean: 4.6, shift: 2.8, nearHand: [11.8, -1.5], farHand: [10.6, -3.6], nearFoot: 18, farFoot: 7 }
  const PUSHED = { ...PUSH, lean: 5, nearHand: [11.9, -1], farHand: [10.8, -3.2] }
  const STUMBLE = { down: 3.2, chest: 1.6, lean: 2.2, shift: 0.4, nearHand: [7, 5], farHand: [4, 6.5], nearFoot: 15, farFoot: 8 }
  const KNEES = { down: 5.5, chest: 3, lean: 1.5, nearHand: [3, 3], farHand: [1, 5] }
  // he turns to face right over TURN ms from TURNS[0], and back from TURNS[1]
  const TURN = 120
  const TURNS = [STRUGGLES[1] - 180, STRUGGLES[1] + 330]
  const busy = (t) => STRUGGLES.some((s, k) => t > s - 300 && t < (k ? TURNS[1] + 250 : s + 400))
  const TREMBLE = []
  for (let t = SEAL + 420, k = 0; t < BREAK - 60; t += 90, k++) {
    if (busy(t)) continue
    const j = (n) => 2 * hash(k, n) - 1
    TREMBLE.push([t, { ...HELD, lean: HELD.lean + 0.5 * j(1), chest: HELD.chest + 0.4 * j(2), nearHand: [8.5 + 0.9 * j(3), 4 + 0.9 * j(4)], farHand: [4.5 + 0.8 * j(5), 5.5 + 0.8 * j(6)] }])
  }
  const TARGET_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [RIGHT_IN - 90, idleHow(RIGHT_IN - 90)], [RIGHT_IN + 90, ALARM], [SEAL - 30, ALARM], [SEAL, RECOIL],
    [SEAL + 120, { ...RECOIL, lean: -3.6, nearHand: [9, 1.5], farHand: [5.5, 3.5] }], [SEAL + 330, HELD], ...TREMBLE,
    [STRUGGLES[0] - 180, GATHER], [STRUGGLES[0], PUSH], [STRUGGLES[0] + 180, PUSHED], [STRUGGLES[0] + 330, HELD],
    [STRUGGLES[1] - 180, GATHER], [TURNS[1] + TURN, GATHER], [TURNS[1] + 240, HELD],
    [BREAK, HELD], [BREAK + 120, STUMBLE], [BREAK + 330, KNEES], [BREAK + 410, { ...KNEES, down: 4.8 }], [BREAK + 500, { ...KNEES, down: 5.4 }],
    [STAND, { ...KNEES, down: 5.1, chest: 2.5 }], [STAND + 150, { down: 2.4, chest: 1, lean: 0.6, nearHand: [5, 7], farHand: [-2, 7], nearFoot: 17 }],
    [STAND + 300, { down: 0.8, chest: 0.3, nearHand: [6, 8] }], [STAND + 420, {}]].sort((a, b) => a[0] - b[0])
  const GATHER_R = { ...GATHER, nearFoot: 24 - GATHER.nearFoot, farFoot: 24 - GATHER.farFoot }
  const TURNED_KEYS = [[STRUGGLES[1] - 180, GATHER_R], [STRUGGLES[1], PUSH], [STRUGGLES[1] + 180, PUSHED], [TURNS[1], GATHER_R]]
  const casterAt = motion(CASTER_KEYS)
  const targetAt = motion(TARGET_KEYS, { face: -1, chestFirst: true })
  const turnedAt = motion(TURNED_KEYS, { face: 1, chestFirst: true })
  const between = (a, b, u) => (Array.isArray(a) ? [Math.round(a[0] + (b[0] - a[0]) * u), Math.round(a[1] + (b[1] - a[1]) * u)] : Object.fromEntries(Object.keys(a).map((k) => [k, between(a[k], b[k], u)])))
  const inkAt = (t) => {
    const u = soft(seg(t, TURNS[0], TURNS[0] + TURN)) - soft(seg(t, TURNS[1], TURNS[1] + TURN))
    return u <= 0 ? targetAt(t) : u >= 1 ? turnedAt(t) : between(targetAt(t), turnedAt(t), u)
  }
  const TOTAL = FROM + 30 * Math.ceil((GONE + 150 - FROM) / 30)
  const N = (TOTAL - FROM) / 30
  moves("_unroller", [...CASTER_KEYS, [TOTAL + 30, {}]], { step: 30 })
  moves("_painted", [...TARGET_KEYS, [TOTAL + 30, {}]], { step: 30, face: -1, chestFirst: true })
  const handAt = (t) => inRoomAt(CASTER, casterAt(t).near.hand)
  const chestAt = (t) => {
    const p = targetAt(t)
    return inRoomAt(TARGET, mix(p.waist, p.neck, 0.35))
  }
  const inkChestAt = (t) => {
    const p = inkAt(t)
    return inRoomAt(TARGET, mix(p.waist, p.neck, 0.35))
  }
  const headAt = (t) => inRoomAt(TARGET, targetAt(t).head)

  // ---- the painting, worked out once ----
  // keys as char codes over the room; the wall (rows 0-77) is silk, the floor only where a water line is
  const PAINT = new Uint8Array(160 * 96).fill(DOT)
  const OWNER = new Int8Array(160 * 96).fill(-1)
  const set = (x, y, k) => {
    if (x >= 0 && y >= 0 && x < 160 && y < 96) PAINT[y * 160 + x] = code(k)
  }
  for (let y = 0; y < 78; y++) for (let x = 0; x < 160; x++) set(x, y, "A")
  // A peak is a few lobes drawn back to front, azurite above row 47 and malachite below, lit left and dark right, with ink contours and gold
  // inside the lit edge of its dome; far lobes are paler, outlined in dark azurite, with no gold or fold
  const DOME = 12
  let lobes = 0
  const lobe = ({ cx, top, half, base = 78, far = false, fold = false }) => {
    const id = lobes++
    const H = base - top
    const rows = []
    for (let y = top; y <= base; y++) {
      const dy = y - top + 0.5
      const w = half * (0.42 * Math.sqrt(Math.min(dy, DOME) / DOME) + 0.58 * Math.min(1, dy / H) ** 0.85)
      rows.push({ y, dy, w, left: cx - w, right: cx + w })
    }
    const own = (x, y) => x >= 0 && y >= 0 && x < 160 && y < 96 && OWNER[y * 160 + x] === id
    for (const r of rows) {
      for (let x = Math.round(r.left); x <= Math.round(r.right); x++) {
        if (x < 0 || x >= 160) continue
        const blue = r.y + 7 * (smooth(x * 0.2, r.y * 0.15, 20 + id) - 0.5) < 47
        const side = (x - cx) / Math.max(1.5, r.w)
        let k = blue ? (side < -0.45 ? "W" : side > 0.5 ? "U" : "V") : side < -0.45 ? "L" : side > 0.5 ? "E" : "F"
        if (far) k = { W: "W", V: "W", U: "V", L: "L", F: "L", E: "F" }[k]
        set(x, r.y, k)
        OWNER[r.y * 160 + x] = id
      }
    }
    const edge = []
    for (const r of rows) {
      for (let x = Math.round(r.left); x <= Math.round(r.right); x++) {
        if (own(x, r.y) && (!own(x - 1, r.y) || !own(x + 1, r.y) || !own(x, r.y - 1) || (!far && x > cx && !own(x + 2, r.y)))) edge.push([x, r.y])
      }
    }
    for (const [x, y] of edge) set(x, y, far ? "U" : "K")
    if (far) return rows
    for (const r of rows) {
      if (r.dy < 1.5 || r.dy > DOME) continue
      const x = Math.round(r.left) + 1
      if (own(x, r.y) && own(x + 1, r.y)) set(x, r.y, "h")
    }
    if (fold) {
      for (const r of rows) {
        if (r.dy < 6 || r.dy > 30) continue
        const u = (r.dy - 6) / 24
        const x = Math.round(cx + r.w * (0.1 + 0.28 * u))
        if (own(x, r.y)) set(x, r.y, u < 0.65 ? "K" : "D")
      }
    }
    return rows
  }
  const topOf = (rows, x) => {
    for (const r of rows) if (Math.round(r.left) <= x && Math.round(r.right) >= x) return r.y
    return 78
  }
  // A pine standing on (x, y): an ink trunk and three flat dark tufts
  const pine = (x, y, tall) => {
    for (let k = 0; k <= tall; k++) set(x + (k > tall / 2 ? 1 : 0), y - k, "D")
    for (const [up, half] of [[tall * 0.35, 3], [tall * 0.65, 2], [tall, 1]]) {
      const ty = Math.round(y - up)
      const tx = x + (up > tall / 2 ? 1 : 0)
      for (let a = -half - 1; a <= half + 1; a++) set(tx + a, ty, "K")
      for (let a = -half; a <= half; a++) set(tx + a, ty - 1, "E")
    }
  }
  // A mist band: a flat bottom and a top of round bumps, growing toward its head (dir 1: on its right), white with a pale blue grey rim
  const cloud = (x0, x1, yc, dir) => {
    const mask = new Uint8Array(160 * 96)
    const fill = (x, y) => {
      if (x >= 0 && y >= 4 && x < 160 && y < 75 && y <= yc + 1) mask[y * 160 + x] = 1
    }
    for (let x = x0 + 2; x <= x1 - 2; x++) for (let y = yc - 1; y <= yc + 1; y++) fill(x, y)
    for (let k = 0; k * 6 <= x1 - x0; k++) {
      const u = Math.min(1, (k * 6) / (x1 - x0))
      const bx = dir > 0 ? x0 + 2 + k * 6 : x1 - 2 - k * 6
      const r = 1.8 + 1.7 * u
      for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) if (a * a + b * b <= r * r) fill(bx + a, Math.round(yc - r * 0.35 + b))
    }
    const at = (x, y) => x >= 0 && y >= 0 && x < 160 && y < 96 && mask[y * 160 + x]
    for (let y = 0; y < 96; y++) {
      for (let x = 0; x < 160; x++) if (mask[y * 160 + x]) set(x, y, at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1) ? "w" : "m")
    }
  }
  // far peaks in the valley between the men, mist high before them, pines on the far flanks, all clear of both men's heads and hips
  lobe({ cx: 66, top: 33, half: 12, base: 64, far: true })
  lobe({ cx: 80, top: 25, half: 14, base: 64, far: true })
  lobe({ cx: 94, top: 36, half: 11, base: 64, far: true })
  cloud(62, 92, 33, -1)
  const L1 = lobe({ cx: 22, top: 8, half: 21, fold: true })
  lobe({ cx: 43, top: 22, half: 15, fold: true })
  lobe({ cx: 3, top: 29, half: 13 })
  lobe({ cx: 30, top: 41, half: 16 })
  lobe({ cx: 124, top: 5, half: 23, fold: true })
  const R2 = lobe({ cx: 148, top: 17, half: 17, fold: true })
  lobe({ cx: 101, top: 24, half: 15, fold: true })
  lobe({ cx: 160, top: 35, half: 11 })
  lobe({ cx: 116, top: 42, half: 17 })
  lobe({ cx: 141, top: 47, half: 15 })
  cloud(0, 18, 66, 1)
  cloud(4, 24, 36, 1)
  cloud(136, 160, 44, -1)
  cloud(134, 160, 70, 1)
  pine(12, topOf(L1, 12) + 1, 6)
  pine(16, topOf(L1, 16) + 1, 4)
  pine(151, topOf(R2, 151) + 1, 4)
  pine(155, topOf(R2, 155) + 1, 5)
  for (let x = 0; x < 160; x++) {
    for (let y = 0; y < 3; y++) set(x, y, y === 1 && x % 4 === 1 ? "h" : "U")
    set(x, 3, "i")
    set(x, 75, "i")
    for (let y = 76; y < 78; y++) set(x, y, y === 76 && x % 4 === 3 ? "h" : "U")
  }
  // the floor stays bare; the wall outside the mount a fifth of the way to the paper
  const LIGHTER = {}
  for (const [a, b] of Object.entries({ A: "a", U: "u", V: "v", W: "y", E: "s", F: "t", L: "z", K: "c", D: "G", h: "j" })) LIGHTER[code(a)] = code(b)
  const PAINT_LIGHT = PAINT.map((k) => LIGHTER[k] || k)
  const PALER = {}
  for (const [a, b] of Object.entries({ U: "V", V: "W", W: "m", E: "F", F: "L", L: "e", K: "D", D: "G", G: "J", H: "J", A: "p", h: "i", i: "w", m: "w", w: "w",
    u: "v", v: "y", y: "m", s: "t", t: "z", z: "e", c: "H", a: "p", j: "i" })) PALER[code(a)] = code(b)
  const GOLD = code("h")

  // ---- the roll and when the painting shows ----
  // the roll leaves his hand at fling height, quick then slowing; it comes back gathering speed then slowing
  const B = handAt(FLING)
  const YB = Math.round(B[1])
  const X0 = Math.round(B[0]) + 6
  const X_OUT = 168
  const easy = (u) => 0.5 * soft(u) + 0.5 * seg01(u)
  const outAt = (t) => {
    const u = seg(t, FLING, FLING + UNROLL)
    return X0 + 3 + (X_OUT - X0 - 3) * (1.35 * u - 0.35 * u * u)
  }
  // coming back it rolls the painting up as far as MEET, shrinks over the last SHRINK ms, then flies into his hand on a short arc (HOP px high) to TILT
  const MEET = X0 + 14
  const SHRINK = 420
  const FLY = 210
  const HOP = 5
  const TILT = -45
  const HOME = Math.round(handAt(ARRIVE)[0]) + 3
  const YS = Math.round(handAt(SHUT)[1])
  const backAt = (t) => X_OUT - (X_OUT - MEET) * easy(seg(t, ROLL, ARRIVE))
  // how far the roll stands up, 0 (the closed scroll's length) to 1 (the wall's height): up over STRETCH ms, down over SHRINK ms
  const standAt = (t) => (t < FLING + STRETCH ? [YB, easy((t - FLING) / STRETCH)] : t >= ARRIVE - SHRINK ? [YS, 1 - easy((t - ARRIVE + SHRINK) / SHRINK)] : [YB, 1])
  // the roll's ends, three rows short of the wall's top so its top knob shows; the painting fills the roll's rows, or the whole wall between
  const endsAt = (t) => {
    const [cy, e] = standAt(t)
    return [Math.round(cy - 6 - (cy - 9) * e), Math.round(cy + 6 + (71 - cy) * e)]
  }
  const rowsAt = (t) => {
    const [cy, e] = standAt(t)
    return [Math.round((cy - 6) * (1 - e)), Math.round(cy + 6 + (71 - cy) * e)]
  }
  // when the roll passes each column, out and back
  const PASS = new Float32Array(160)
  const BACK = new Float32Array(160)
  for (let x = 0; x < 160; x++) {
    let [a, b] = [FLING, FLING + UNROLL]
    for (let n = 0; n < 14; n++) [a, b] = outAt((a + b) / 2) < x ? [(a + b) / 2, b] : [a, (a + b) / 2]
    PASS[x] = x < X0 ? FLING + (X0 - x) * 6 : b
    let [c, d] = [ROLL, ARRIVE]
    for (let n = 0; n < 14; n++) [c, d] = backAt((c + d) / 2) > x ? [(c + d) / 2, d] : [c, (c + d) / 2]
    BACK[x] = d
  }
  for (let x = MEET - 1; x >= 0; x--) BACK[x] = BACK[MEET] - (MEET - x) * 6

  // ---- the mount round him ----
  // its four strips slide in solid: left down from DROP, right in from RIGHT_IN, then top and bottom close from CLOSE and all meet at SEAL;
  // each a step paler on its first frame, thrown back 2 px for the freeze
  const FR = { l: 88, r: 135, t: 30, b: 90 }
  const MID = [(FR.l + FR.r) / 2, (FR.t + FR.b) / 2]
  const SLIDE = { t: -28, b: 7, l: -83, r: 24 }
  const mountAt = (t) => {
    if (t < DROP || t >= BREAK) return null
    const way = (from, d, to = SEAL) => (t < from ? null : d * (1 - easy(seg(t, from, to))))
    const kick = t < SEAL ? 0 : t < SEAL + 60 ? 2 : t < SEAL + 120 ? 1 : 0
    return { l: FR.l + kick, r: FR.r + kick, t: FR.t, b: FR.b, slide: { t: way(CLOSE, SLIDE.t), b: way(CLOSE, SLIDE.b), l: way(DROP, SLIDE.l, CLOSE), r: way(RIGHT_IN, SLIDE.r, CLOSE) },
      first: { t: t < CLOSE + 30, b: t < CLOSE + 30, l: t < DROP + 30, r: t < RIGHT_IN + 30 } }
  }
  // each heave bows the side he lunges at out 4 px and the other 1, and lifts its top 2
  const bowAt = (t) => {
    for (let k = 0; k < STRUGGLES.length; k++) {
      const s = STRUGGLES[k]
      const e = soft(seg(t, s - 60, s + 30)) - soft(seg(t, s + 210, s + 330))
      if (e > 0) return { l: (k ? 1 : 4) * e, r: (k ? 4 : 1) * e, up: 2 * e }
    }
    return null
  }
  // each heave shifts the peaks a px for 120 ms the way he pushes
  const shiftAt = (t) => {
    for (let k = 0; k < STRUGGLES.length; k++) if (t >= STRUGGLES[k] && t < STRUGGLES[k] + 120) return k ? [-1, 0] : [1, 0]
    return null
  }
  // In the mount the picture goes on down to a malachite bank under him, in place of the wall's lower band and the floor
  const PAINT_IN = PAINT.slice()
  for (let x = FR.l - 8; x <= FR.r + 8; x++) {
    const top = 73 + Math.round(1.2 * Math.sin(x * 0.23) + 0.6 * Math.sin(x * 0.09 + 2))
    const deep = 82 + Math.round(Math.sin(x * 0.31))
    for (let y = top; y < 96; y++) PAINT_IN[y * 160 + x] = code(y === top ? "K" : y <= top + 2 ? "L" : y < deep ? "F" : "E")
    if ((x * 7) % 11 < 2) PAINT_IN[(top + 1) * 160 + x] = code("K")
    if ((x * 5) % 13 === 4) PAINT_IN[(top + 2) * 160 + x] = code("E")
  }
  const PAINT_IN_LIGHT = PAINT_IN.map((k) => LIGHTER[k] || k)

  // a struggle's ripple: a ring going out from his chest across the wall, pushing the painting out and in, its crest a soft broken line
  const SOFT_TOP = new Set(["w"].map(code))
  const SILK = new Set(["a", "A"].map(code))
  const RIM = code("m")
  const RIPPLE_MS = 540
  const RIPPLE_AT = STRUGGLES.map((s) => s - 30)
  const DISTS = STRUGGLES.map((s) => {
    const [cx, cy] = inkChestAt(s)
    const d = new Float32Array(160 * 96)
    for (let i = 0; i < 160 * 96; i++) d[i] = Math.hypot((i % 160) - cx, Math.floor(i / 160) - cy)
    return d
  })
  const rippleOf = (t) => {
    for (let k = 0; k < STRUGGLES.length; k++) {
      const age = t - RIPPLE_AT[k]
      if (age >= 0 && age < RIPPLE_MS) {
        const [x, y] = inkChestAt(STRUGGLES[k])
        return { x, y, r: 8 + 0.2 * age, amp: 2.2 * (1 - age / RIPPLE_MS), dist: DISTS[k], crest: age < RIPPLE_MS * 0.9, turn: 40 * k + 15 }
      }
    }
    return null
  }
  const rippleOn = (c, src, rip) => {
    const far = rip.r + 7
    for (let y = Math.max(4, Math.floor(rip.y - far)); y <= Math.min(74, Math.ceil(rip.y + far)); y++) {
      for (let x = Math.max(0, Math.floor(rip.x - far)); x <= Math.min(159, Math.ceil(rip.x + far)); x++) {
        const i = y * 160 + x
        const d = rip.dist[i]
        const off = d - rip.r
        if (off <= -7 || off >= 7) continue
        const push = (rip.amp * Math.sin((off / 7) * Math.PI)) / (d || 1)
        const sx = Math.round(x - push * (x - rip.x))
        const sy = Math.round(y - push * (y - rip.y))
        let k = sx >= 0 && sx < 160 && sy >= 4 && sy < 75 ? src[sy * 160 + sx] : src[i]
        const deg = ((Math.atan2(y - rip.y, x - rip.x) * 180) / Math.PI + 360 + rip.turn) % 360
        const along = (deg * Math.PI * rip.r) / 180
        const dash = Math.floor(along / 8)
        if (rip.crest && off > -1.6 && off < 1.6 && deg % 90 < 62 && along - 8 * dash < 3 + 4 * hash(dash, 61 + rip.turn)) {
          const n = off > -0.6 && off < 0.6 ? 2 : 1
          if (SILK.has(k)) k = RIM
          else for (let s = 0; s < n && PALER[k] && !SOFT_TOP.has(PALER[k]); s++) k = PALER[k]
        }
        c[i] = k
      }
    }
  }

  // The painting under everything at t: the paler wall; in the mount from seal to breaking, the picture at full strength down to its foot,
  // still in its own colours inside the strips as it breaks
  const base = new Uint8Array(160 * 96)
  const moved = new Uint8Array(160 * 96)
  const baseAt = (t) => {
    base.set(PAINT_LIGHT)
    const m = t >= SEAL ? mountAt(t) : null
    if (m || (t >= BREAK && t < BREAK + 90)) {
      const [L, R, T, Bt] = m ? [m.l, m.r, FR.t, FR.b].map(Math.round) : [FR.l + 4, FR.r - 4, FR.t + 8, FR.b - 5]
      const src = t < BREAK + 60 ? PAINT_IN : PAINT_IN_LIGHT
      for (let y = Math.max(0, T); y <= Math.min(95, Bt); y++) for (let x = Math.max(0, L); x <= Math.min(159, R); x++) base[y * 160 + x] = src[y * 160 + x]
    }
    const sh = shiftAt(t)
    if (!sh) return base
    moved.set(base)
    for (let y = 4; y <= 74; y++) {
      for (let x = 0; x < 160; x++) moved[y * 160 + x] = base[Math.min(74, Math.max(4, y + sh[1])) * 160 + Math.min(159, Math.max(0, x + sh[0]))]
    }
    return moved
  }

  // A fast pen of char codes, later px over earlier (the kit's rankedPen, one rank, the later taking a tie); rows(y0, y1) for direct writes
  const pen = () => {
    const p = rankedPen({ take: true })
    return {
      codes: p.codes,
      px: (x, y, key) => {
        const a = Math.round(x)
        const b = Math.round(y)
        if (a < 0 || b < 0 || a >= 160 || b >= 96) return
        p.put(b * 160 + a, 0, code(key))
      },
      rows: (y0, y1) => p.touched(y0 * 160, y1 * 160),
      done: p.done,
    }
  }

  // The painting at t, column by column where the roll has passed: gold lines along its moving edges, the columns just passed two steps
  // then one step paler, the mount's bank below, with any ripple
  const paintingOn = (p, t) => {
    if (t < FLING || t >= ARRIVE) return
    const c = p.codes
    const src = baseAt(t)
    const [top, bottom] = rowsAt(t)
    const stretching = t < FLING + STRETCH || t >= ARRIVE - SHRINK
    const shown = (x) => x >= 0 && t >= PASS[x] && t < BACK[x]
    let whole = !stretching
    for (let x = 0; x < 160 && whole; x++) if (t < PASS[x] + 75 || t >= BACK[x] - 75) whole = false
    p.rows(0, 95)
    if (whole) {
      c.set(src)
      const rip = rippleOf(t)
      if (rip) rippleOn(c, src, rip)
      return
    }
    for (let x = 0; x < 160; x++) {
      if (!shown(x)) continue
      const age = Math.min(t - PASS[x], BACK[x] - t)
      const steps = age < 30 ? 2 : age < 75 ? 1 : 0
      const edge = x > 0 && x < (t < ROLL ? X0 : MEET) && !shown(x - 1)
      for (let y = top; y <= bottom; y++) {
        const i = y * 160 + x
        let k = src[i]
        if (stretching && ((y === top && y > 3) || (y === bottom && y < 75))) k = GOLD
        else if (edge && y > 3 && y < 75) k = GOLD
        else for (let n = 0; n < steps; n++) k = PALER[k] || k
        c[i] = k
      }
      for (let y = 78; y < 96; y++) if (src[y * 160 + x] !== DOT) c[y * 160 + x] = src[y * 160 + x]
    }
  }

  // The closed scroll in his hand, level (ang 0) or upright (ang -90): a brocade wrap with gold dots, an ink outline, a gold tie, and the
  // rod's round gold knobs past its ends (share: how much shows, dithered)
  const closedOn = (p, cx, cy, ang, share = 1) => {
    const sp = share >= 1 ? p : { px: (x, y, k) => hash(Math.round(x) * 7 + 3, Math.round(y) * 13 + 5) < share && p.px(x, y, k) }
    const [ax, ay] = dirOf(ang)
    for (let b = -10; b <= 10; b++) {
      for (let a = -10; a <= 10; a++) {
        const u = a * ax + b * ay
        const v = b * ax - a * ay
        const [au, av] = [Math.abs(u), Math.abs(v)]
        let k = ""
        if (au < 6.5 && av < 3.5) {
          if (au > 5.5 || av > 2.5) k = "K"
          else if (au > 4.5) k = av < 0.5 ? "D" : "m"
          else if (u > -0.5 && u < 1.5) k = "i"
          else k = v < -1.5 ? "W" : v > 1.5 ? "U" : v > -0.5 && Math.round(u + 9) % 3 === 0 ? "h" : "V"
        } else if (au < 7.5 && av < 0.5) k = "D"
        else if (au < 9.5 && av < 1.5) k = v < -0.5 ? "i" : "h"
        else if (u > -0.5 && u < 1.5 && v > 3.4 && v < 5.6) k = "h"
        if (k) sp.px(cx + a, cy + b, k)
      }
    }
  }
  // A bar about (cx, cy) at ang, each px keyed by keyOf(u, v): u along it, v across, its lit side v < 0; hl and hw its half length and width
  const barOn = (p, cx, cy, hl, hw, ang, keyOf) => {
    const [ax, ay] = dirOf(ang)
    const [rx, ry] = [Math.abs(ax) * (hl + 4) + Math.abs(ay) * (hw + 2), Math.abs(ay) * (hl + 4) + Math.abs(ax) * (hw + 2)]
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const [dx, dy] = [x - cx, y - cy]
        const k = keyOf(dx * ax + dy * ay, dy * ax - dx * ay)
        if (k) p.px(x, y, k)
      }
    }
  }
  const rodKeys = (u, v) => {
    const au = Math.abs(u)
    const rod = v >= -1.01 && v < -0.01
    if (au <= 6.01) return rod ? "D" : v >= -0.01 && v < 0.99 ? "K" : ""
    if (au <= 7.01) return rod ? "D" : ""
    if (au <= 8.01) return v >= -2.01 && v < 0.99 ? (v < -1 ? "i" : "h") : ""
    return ""
  }
  // The roll as it goes, in the closed scroll's colours: blue brocade lit on one side, turning gold dots, gold edges, thinner as it unrolls
  const rollKeys = (hl, hw, turn) => (u, v) => {
    const [au, av] = [Math.abs(u), Math.abs(v)]
    if (au <= hl + 0.01 && av <= hw + 0.01) {
      if (au > hl - 0.99 || av > hw - 0.99) return "K"
      if (au > hl - 1.99) return "h"
      if (v < -hw + 1.5) return "W"
      if (v > hw - 1.5) return "U"
      return (Math.round(v + hw) + turn) % 3 === 0 && ((Math.round(u) % 3) + 3) % 3 === 0 ? "h" : "V"
    }
    if (av < 0.6 && au <= hl + 1.01) return "D"
    if (av < 1.6 && au <= hl + 3.01) return v < -0.5 ? "i" : "h"
    return ""
  }
  const rollWide = (x) => Math.round(7 - 3 * seg(x, X0, 160))
  // how far it has flown home, 0 to 1: begun a frame before ARRIVE, landing softly
  const flown = (t) => {
    const u = seg(t, ARRIVE - 30, ARRIVE - 30 + FLY)
    return 0.5 * (1 - (1 - u) * (1 - u)) + 0.5 * soft(u)
  }
  const flyAt = (t) => {
    const e = flown(t)
    return { x: Math.round(MEET + (HOME - MEET) * e), y: Math.round(YS - HOP * Math.sin(Math.PI * e)), hl: 6, hw: 3, ang: -90 + (90 + TILT) * e }
  }
  // where the roll is: middle, length, width and angle; upright going out and coming back, the closed scroll's length as it flies home
  const rollerAt = (t) => {
    const upright = (x) => {
      const [y0, y1] = endsAt(t)
      const wide = rollWide(x)
      return { x: Math.round(x - wide / 2) + (wide - 1) / 2, y: (y0 + y1) / 2, hl: (y1 - y0) / 2, hw: (wide - 1) / 2, ang: -90 }
    }
    if (t >= FLING && t < FLING + UNROLL) return upright(outAt(t))
    if (t >= ROLL && t < ARRIVE) return upright(backAt(t))
    if (t >= ARRIVE && t < SHUT) return flyAt(t)
    return null
  }
  // the closed scroll level in his hand, turning upright as he winds up; tilted up when it shuts
  const closedHeldOn = (p, t) => {
    if (t < SHOW || (t >= FLING && t < SHUT) || t >= GONE) return
    const [hx, hy] = handAt(t)
    const share = t < SHOW + 60 ? 0.35 + 0.65 * ((t - SHOW) / 60) : t >= GONE - 120 ? 1 - (t - GONE + 120) / 150 : 1
    const ang = t < FLING ? -90 * soft(seg(t, FLING - 210, FLING - 60)) : TILT
    closedOn(p, Math.round(hx) + 3, Math.round(hy), ang, share)
  }
  // the held roller and the roll, turning to TILT together as it flies home, with afterimages
  const pullAt = (t) => 20 * (soft(seg(t, BREAK - 90, BREAK - 30)) - soft(seg(t, BREAK + 150, ROLL + LAG)))
  const scrollOn = (p, t) => {
    if (t < FLING || t >= SHUT) return
    const [hx, hy] = handAt(t)
    const e = flown(t)
    barOn(p, Math.round(hx) + 1.5 + 1.5 * e, Math.round(hy), 6, 1, -90 + (90 + TILT) * e - pullAt(t), rodKeys)
    const roll = rollerAt(t)
    if (!roll) return
    const keys = (r) => rollKeys(r.hl, r.hw, Math.floor(r.x / 2))
    if (t >= ARRIVE) {
      for (const [back, fill] of [[60, "m"], [30, "W"]]) {
        const was = t - back >= ARRIVE - 30 ? flyAt(t - back) : null
        if (!was || Math.hypot(was.x - roll.x, was.y - roll.y) < 2) continue
        const shape = keys(was)
        barOn(p, was.x, was.y, was.hl, was.hw, was.ang, (u, v) => (shape(u, v) ? fill : ""))
      }
    }
    barOn(p, roll.x, roll.y, roll.hl, roll.hw, roll.ang, keys(roll))
  }

  const FLASH = { U: "W", K: "U", i: "w", h: "i", D: "G", G: "J", g: "h" }
  const SEAL_FLASH = { ...FLASH, i: "i" }
  // A mount as a hanging painting is mounted: brocade bands on top (8 px) and below (5 px), narrow ones at the sides (4 px), a roller with
  // gold knobs below, a rod above. m.slide moves its strips (null for one not in yet);
  // bend bows the sides out by l and r and lifts the top by up; flash or a strip's first frame (m.first) takes keys a step lighter
  const mountOn = (p, m, bend = null, flash = false) => {
    const lit = flash ? SEAL_FLASH : FLASH
    const first = m.first || {}
    const [putT, putB, putL, putR] = ["t", "b", "l", "r"].map((s) => (flash || first[s] ? (x, y, k) => p.px(x, y, lit[k] || k) : p.px))
    const L = Math.round(m.l)
    const R = Math.round(m.r)
    const T = Math.round(m.t)
    const Bt = Math.round(m.b)
    const sl = m.slide || { t: 0, b: 0, l: 0, r: 0 }
    const [dt, db, dl, dr] = [sl.t, sl.b, sl.l, sl.r].map((d) => (d === null ? null : Math.round(d)))
    const { l: bl, r: br, up } = bend || { l: 0, r: 0, up: 0 }
    const lift = (x) => Math.round(up * Math.sin((Math.PI * (Math.min(R, Math.max(L, x)) - L)) / Math.max(1, R - L))) - dt
    const dotted = (x, y) => ((x - L) % 4 === 1 && (y - T) % 4 === 2) || ((x - L) % 4 === 3 && (y - T) % 4 === 0)
    for (let y = T + 8; y <= Bt - 5; y++) {
      const s = Math.sin((Math.PI * (y - T)) / Math.max(1, Bt - T))
      for (let k = 0; k < 4; k++) {
        const key = k === 0 ? "K" : k === 3 ? "i" : k === 1 && (y - T) % 3 === 1 ? "h" : "U"
        if (dl !== null) putL(L - Math.round(bl * s) + k, y + dl, key)
        if (dr !== null) putR(R + Math.round(br * s) - k + dr, y, key)
      }
    }
    for (let k = 0; k < 4; k++) {
      for (const [y, shut] of [[T + 7, dt === 0], [Bt - 4, db === 0]]) {
        if (dl !== null && (dl || !shut)) putL(L + k, y + dl, "K")
        if (dr !== null && (dr || !shut)) putR(R - k + dr, y, "K")
      }
    }
    if (dt !== null) {
      for (let x = L; x <= R; x++) {
        const inner = x > L + 2 && x < R - 2
        const lifted = lift(x)
        for (let y = T; y < T + 8; y++) putT(x, y - lifted, x === L || x === R || y === T ? "K" : y === T + 7 && inner ? "i" : dotted(x, y) ? "h" : "U")
      }
      for (let x = L - 2; x <= R + 2; x++) putT(x, T - 1 - lift(x), "K")
      for (const kx of [L - 3, R + 3]) {
        putT(kx, T - 2 + dt, "h")
        putT(kx, T - 1 + dt, "h")
        putT(kx, T + dt, "g")
      }
    }
    if (db !== null) {
      for (let x = L; x <= R; x++) {
        const inner = x > L + 2 && x < R - 2
        for (let y = Bt - 4; y <= Bt; y++) putB(x, y + db, x === L || x === R ? "K" : y === Bt - 4 && inner ? "i" : dotted(x, y) ? "h" : "U")
      }
      for (let x = L - 2; x <= R + 2; x++) {
        putB(x, Bt + 1 + db, "G")
        putB(x, Bt + 2 + db, "D")
        putB(x, Bt + 3 + db, "K")
      }
      for (const kx of [L - 5, R + 5]) {
        for (let b = -3; b <= 3; b++) {
          for (let a = -3; a <= 3; a++) {
            const d = a * a + b * b
            if (d <= 8) putB(kx + a, Bt + 2 + b + db, d > 4.5 ? "K" : a <= 0 && b < 0 ? "i" : "h")
          }
        }
      }
    }
  }

  // ---- the seal: a big white core with wedges flying out on his chest, wide open gold arcs, gold sparks ----
  const CHEST = chestAt(SEAL).map(Math.round)
  const HEAD = headAt(SEAL)
  const angGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180)
  const TO_HEAD = (Math.atan2(HEAD[1] - CHEST[1], HEAD[0] - CHEST[0]) * 180) / Math.PI
  const WEDGES = [[-20, 14], [30, 11], [80, 13], [130, 10], [180, 15], [230, 12], [280, 14]].filter(([a]) => angGap(a, TO_HEAD) >= 50)
  // the shape of core and wedges as cells, rimmed in dark azurite so it shows on his pale body; once loose (gold) the wedges are gold chips
  const starOn = (p, x, y, core, wedges, root, gap = 0, gold = false) => {
    const cells = new Map()
    const mark = (a, b, k) => {
      const i = Math.round(b) * 160 + Math.round(a)
      if (cells.get(i) !== "w") cells.set(i, k)
    }
    for (let b = -core - 1; b <= core + 1; b++) for (let a = -core - 1; a <= core + 1; a++) if (a * a + b * b <= core * core + 0.5) mark(x + a, y + b, "w")
    for (const [deg, long] of wedges) {
      const [ux, uy] = dirOf(deg)
      const from = core * 0.7 + gap
      for (let d = from; d <= from + long; d += 0.5) {
        const u = (d - from) / long
        const half = root * (1 - u) + 0.3
        const k = gold ? (u < 0.5 ? "i" : "h") : u < 0.45 ? "w" : u < 0.75 ? "i" : "h"
        for (let s = -half; s <= half; s += 0.5) mark(x + ux * d - uy * s, y + uy * d + ux * s, k)
      }
    }
    for (const [i, k] of cells) p.px(i % 160, Math.floor(i / 160), k)
    for (const [i, k] of cells) for (const n of [i - 1, i + 1, i - 160, i + 160]) if (!cells.has(n)) p.px(n % 160, Math.floor(n / 160), gold && k !== "w" ? "g" : "U")
  }
  // open arcs: three uneven arcs round the point, wider than the mount, none toward his head, 2 px then 1 px
  const ARCS = [[200, 0], [-25, 2], [55, -2]].filter(([mid]) => angGap(mid, TO_HEAD) >= 55)
  const arcsOn = (p, x, y, r, wide, span) => {
    for (const [mid, dr] of ARCS) {
      const rr = r + dr
      const steps = Math.max(4, Math.ceil((span / 360) * 2 * Math.PI * rr * 1.6))
      for (let k = 0; k <= steps; k++) {
        const [cx, cy] = dirOf(mid - span / 2 + (span * k) / steps)
        for (let w = 0; w < wide; w++) p.px(x + cx * (rr - w), y + cy * (rr - w), w === 0 ? "h" : "i")
      }
    }
  }
  const sealOn = (p, t) => {
    const age = t - SEAL
    if (age < 0 || age >= 240) return
    const step = Math.floor(age / 30)
    const [x, y] = CHEST
    if (step === 0) starOn(p, x, y, 5, WEDGES, 3)
    else if (step < 4) starOn(p, x, y, [3.5, 2, 1][step - 1], WEDGES.map(([a, l]) => [a, l * [0.75, 0.55, 0.35][step - 1]]), [2.4, 1.8, 1.2][step - 1], [3, 7, 11][step - 1], true)
    if (step >= 1) arcsOn(p, x, y, [31, 34, 37, 39, 41, 43, 45][step - 1], step < 4 ? 2 : 1, [72, 68, 62, 54, 46, 38, 30][step - 1])
  }

  // ---- the mount breaking ----
  // the shut mount as cells, cut into pieces that fly out, turning and falling, a step paler twice and then gone
  const MOUNT_CELLS = (() => {
    const q = pen()
    mountOn(q, FR)
    return q.codes
  })()
  const CUTS = [[82, 27, 103, 37], [104, 27, 119, 37], [120, 27, 141, 37], [79, 86, 103, 95], [104, 86, 118, 95], [119, 86, 144, 95],
    [88, 38, 91, 61], [88, 62, 91, 85], [132, 38, 135, 59], [132, 60, 135, 85]]
  const PIECES = CUTS.map(([x0, y0, x1, y1], n) => {
    const cells = new Map()
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (MOUNT_CELLS[y * 160 + x] !== DOT) cells.set(y * 160 + x, MOUNT_CELLS[y * 160 + x])
    const c = [(x0 + x1) / 2, (y0 + y1) / 2]
    const d = Math.hypot(c[0] - MID[0], c[1] - MID[1]) || 1
    const ux = (c[0] - MID[0]) / d
    const uy = (c[1] - MID[1]) / d
    return { cells, c, ux, uy, speed: 50 + 40 * hash(n, 1), spin: (hash(n, 2) - 0.5) * 5, lift: -30 - 40 * hash(n, 3), half: Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2) + 1, drift: 0 }
  })
  const pieceOn = (pc, age, put) => {
    const s = age / 1000
    const gap = 3
    const ox = pc.ux * (gap + pc.speed * s) + pc.drift * s
    const oy = pc.uy * gap + pc.uy * pc.speed * s * 0.5 + pc.lift * s + 360 * s * s
    const ang = pc.spin * s
    const [ca, sa] = [Math.cos(ang), Math.sin(ang)]
    const cx = pc.c[0] + ox
    const cy = pc.c[1] + oy
    const pale = age < 240 ? 0 : age < 330 ? 1 : 2
    for (let b = -pc.half; b <= pc.half; b++) {
      for (let a = -pc.half; a <= pc.half; a++) {
        const sx = Math.round(pc.c[0] + a * ca + b * sa)
        const sy = Math.round(pc.c[1] - a * sa + b * ca)
        let k = pc.cells.get(sy * 160 + sx)
        if (!k) continue
        for (let n = 0; n < pale; n++) k = PALER[k] || k
        put(Math.round(cx + a), Math.round(cy + b), k)
      }
    }
  }
  // no piece comes within 9 px of either man's head
  const headsAt = (t) => [headAt(t), inRoomAt(CASTER, casterAt(t).head)]
  for (const pc of PIECES) {
    const away = Math.sign(pc.c[0] - headAt(BREAK)[0]) || 1
    for (const n of [0, 1, 2, 3, -1, -2, -3]) {
      pc.drift = 40 * n * away
      let near = false
      for (let age = 0; age < 420 && !near; age += 30) {
        const heads = headsAt(BREAK + age)
        pieceOn(pc, age, (x, y) => {
          if (heads.some(([hx, hy]) => (x - hx) ** 2 + (y - hy) ** 2 < 81)) near = true
        })
      }
      if (!near) break
    }
  }
  const piecesOn = (p, t) => {
    const age = t - BREAK
    if (age < 0 || age >= 420) return
    for (const pc of PIECES) {
      pieceOn(pc, age, (x, y, k) => {
        if (x >= 0 && y >= 0 && x < 160 && y < 96) {
          p.codes[y * 160 + x] = k
          p.rows(y, y)
        }
      })
    }
  }

  // ---- in front of the men: the mount, the seal, the pieces, glints at his hand ----
  const glintOn = (p, x, y, arm) => {
    p.px(x, y, "w")
    for (let s = 1; s <= arm; s++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.px(x + dx * s, y + dy * s, s === 1 ? "i" : "h")
  }
  const frontOn = (p, t) => {
    const m = mountAt(t)
    if (m) mountOn(p, m, bowAt(t), t >= SEAL && t < SEAL + 60)
    sealOn(p, t)
    piecesOn(p, t)
    closedHeldOn(p, t)
    const [hx, hy] = handAt(t)
    if (t >= SHOW && t < SHOW + 90) glintOn(p, Math.round(hx) + 12, Math.round(hy), t < SHOW + 60 ? 2 : 1)
    if (t >= SHUT && t < SHUT + 60) glintOn(p, Math.round(hx) + 3, Math.round(hy), t < SHUT + 30 ? 2 : 1)
  }

  // gold sparks: out and up from the seal, off the mount's corners, off the lunged side's inner edge, and chips as it breaks; none near his head
  const SPARKS = [burst({ seed: 11, n: 14, at: SEAL - FROM, from: CHEST, spread: [0, 2], angle: [-170, 10], speed: [90, 220], drag: 2.5, gravity: 260, floor: [86, 90], bounce: 0.3,
    life: [200, 420], draw: "streak", keys: "wihg", fade: 0.5, avoid: { head: 7 } }),
  ...[[FR.l, FR.t], [FR.r, FR.t], [FR.l, FR.b], [FR.r, FR.b]].map(([x, y], k) => burst({ seed: 20 + k, n: 4, at: SEAL - FROM, from: [x, y], spread: [0, 1],
    angle: [x < 110 ? 150 : -30, x < 110 ? 230 : 50], speed: [60, 140], drag: 3, gravity: 200, life: [140, 260], draw: "streak", keys: "wihg", fade: 0.5 })),
  ...STRUGGLES.map((s, k) => burst({ seed: 30 + k, n: 8, at: s - FROM, from: (ms, point, i) => [k ? FR.r : FR.l, 46 + 3 * i], spread: [0, 1],
    angle: [-120, -60], speed: [40, 100], drag: 2, gravity: 160, life: [160, 300], draw: "streak", keys: "ihg", fade: 0.5 })),
  burst({ seed: 40, n: 10, at: BREAK - FROM, from: MID, ring: [22, 30], angle: [0, 360], speed: [60, 150], gravity: 420, floor: [86, 92], bounce: 0.35, life: [320, 520],
    draw: "shard", corners: [3, 4], size: [1.4, 0.5], keys: "h", lit: "i", rim: "ig", fade: 0.6, avoid: { head: 7 } })]
  const MOTES = emit({ seed: 50, rate: 60, at: GONE - 180 - FROM, until: GONE - 90 - FROM, from: (ms, point, i) => [handAt(FROM + ms)[0] - 7 + 16 * rand(i, 51), handAt(FROM + ms)[1] - 3 + 6 * rand(i, 52)],
    angle: [-100, -80], speed: [8, 18], life: [140, 200], draw: "dot", keys: "ihg", fade: 0.5 })

  fx("land_wall", { ...BOX, ms: times(N, 30) }, (c) => {
    const t = FROM + c.t
    const p = pen()
    paintingOn(p, t)
    scrollOn(p, t)
    p.done(c)
  })
  fx("land_front", { ...BOX, ms: times(N, 30), hits: [{ frame: (SEAL - FROM) / 30, freeze: SEAL_FREEZE }] }, ...SPARKS, MOTES, (c) => {
    const p = pen()
    frontOn(p, FROM + c.t)
    p.done(c)
  })
  // the light: as the scroll shows and is flung, the seal (the most), each heave, the mount breaking, the scroll shutting
  fx("land_light", { ...BOX, ms: times(N, 30) }, (c) => {
    const t = FROM + c.t
    const L = []
    const [hx, hy] = handAt(t)
    if (t >= SHOW && t < SHOW + 210) L.push([hx + 3, hy, 0.7 * Math.exp(-(t - SHOW) / 80), 13])
    if (t >= FLING - 30 && t < FLING + 180) L.push([hx + 4, hy, 0.55 * Math.exp(-(t - FLING + 30) / 70), 12])
    if (t >= SEAL && t < SEAL + 450) L.push([CHEST[0], CHEST[1], 1.4 * Math.exp(-(t - SEAL) / 130), 32])
    for (const s of STRUGGLES) if (t >= s && t < s + 300) L.push([...inkChestAt(s), 0.6 * Math.exp(-(t - s) / 90), 20])
    if (t >= BREAK && t < BREAK + 300) L.push([MID[0], MID[1], 0.9 * Math.exp(-(t - BREAK) / 100), 28])
    if (t >= SHUT && t < SHUT + 180) L.push([hx + 3, hy, 0.6 * Math.exp(-(t - SHUT) / 70), 12])
    const lit = L.filter((l) => l[2] > 0.03)
    if (lit.length) c.lights(lit, { ...FEW_STEPS, falloff: 1.3, squash: 1.3 })
  })
  // the light lights the paper and the silk, the painting's colours a little, the men a little, not the gold, white and ink
  const GLOW = { light: "#ffe58a", steps: { 1: 0.08, 2: 0.2, 3: 0.4, 4: 0.66 }, by: { ponAa: { gain: 1.3, add: 0.25, from: 0.2 }, UVWEFLuvystz: { gain: 0.6 }, S: { gain: 0.5 }, M: { gain: 1.2 },
    k: { gain: 0.25 }, ghiwmeKDGHJQcj: { gain: 0 } } }

  // Held in the painting he is drawn as it would draw him: each line one 2 px ink stroke, the far ones lighter, his head a ring of ink
  const inkMan = (c, pose) => {
    const lines = linesOf(pose)
    const brush = (cells, key) => {
      for (const [x, y] of cells) c.rect(x - 1, y - 1, 4, 4, "A")
      for (const [x, y] of cells) c.rect(x, y, 2, 2, key)
    }
    for (const [cells, key] of lines.slice(0, 3)) brush(cells, key === "M" ? "G" : "K")
    c.circ(pose.head[0], pose.head[1], 6, "A")
    c.circ(pose.head[0], pose.head[1], 5, "K")
    c.circ(pose.head[0], pose.head[1], 3, "A")
    for (const [cells] of lines.slice(3)) brush(cells, "K")
  }
  const INKED = held(TOTAL + 30, 30, inkAt)
  anim("_inked", { ...MAN_BOX, loop: false, figure: true, points: pointsOf(INKED.map((f) => f.pose)) }, ...INKED.map(({ pose, ms }) => frame({ ms }, (c) => inkMan(c, pose))))

  anim("landscape", { ...STAGE, tracks: ["paper", { asset: "land_wall", ...SPOT, at: FROM },
    { asset: "_unroller", ...CASTER, until: TOTAL }, { asset: "_painted", ...TARGET, show: [0, SEAL + 60] }, { asset: "_painted", ...TARGET, show: [BREAK, TOTAL] },
    { asset: "_painted", ...TARGET, show: [SEAL + 30, SEAL + 60], as: "kHp" }, { asset: "_inked", ...TARGET, show: [SEAL + 60, BREAK] },
    { asset: "_painted", ...TARGET, show: [BREAK, BREAK + 60], as: "kHp" },
    { asset: "land_front", ...SPOT, at: FROM }, { asset: "land_light", ...SPOT, at: FROM, veil: GLOW }] })
}
