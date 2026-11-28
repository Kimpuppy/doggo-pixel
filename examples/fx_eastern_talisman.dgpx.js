// A talisman seal: he throws a strip of yellow paper onto the other man's chest and lights its script with two raised fingers; a
// seal opens under him and gold bands hold him; he lowers his hand, the talisman burns away, the bands break and he sags free. On
// the paper room: gold is drawn dark enough to show, its glow a warm wash.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ a: "#f3cc4e", c: "#c8952a", e: "#7e5216", i: "#24140c" }) // the talisman: its paper, shaded, its edge and foot, its ink
pal({ t: "#6e4410", u: "#b07a1a", v: "#e0a828", z: "#fff0b8" }) // the seal's gold, dark to light
pal({ j: "#ffa040", F: "#e8661a", A: "#3a3230", B: "#6e655e" }) // burning: its flames, its glowing edge, ash dark and light

const X = { attacker: 50, target: 108 }
const ATTACKER = { x: X.attacker, y: 84 }
const TARGET = { x: X.target, y: 84 }

// The timing, in ms of the scene (his arm comes LAG after his hips)
const LEAD = 240
const DRAWN = 570 // the talisman shows between his fingers
const LET_GO = 810 // it leaves his hand at full reach
const FLY_MS = 150
const HIT = LET_GO + FLY_MS // it slaps onto the other man's chest
const LIT_AT = 1110 // its first stroke lights, once his fingers are up before his face
const STROKE_GAP = 70
const ACT = 1470 // the seal takes hold
const FREE = ACT + 1230 // he lowers his hand and it burns
const BURN_MS = 420
const BREAK = FREE + 360 // the bands break as the last of it burns

{
  // He brings a talisman up between his fingers, draws it back and throws it with a step; then raises two fingers before his
  // face, holds them while the seal holds, and sweeps them down to let it go
  const PINCH = { down: 1, lean: 0.5, nearHand: [9.5, 2.5], farHand: [4, 8] }
  const SEAL = { shift: 1.5, lean: 0.5, down: 1, nearHand: [8, -3.5], farHand: [4, 4], nearFoot: 19 }
  const ATTACK_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [400, { down: 0.6, nearHand: [4, 4], farHand: [-3, 9] }], [520, PINCH], [600, { ...PINCH, nearHand: [9, 2] }],
    [680, { shift: -1.5, lean: -2.5, down: 1.5, nearHand: [-5, -7], farHand: [7, 3], nearFoot: 15 }],
    [740, { shift: 0.5, lean: 0, down: 1.5, nearHand: [3, -9], farHand: [5, 6], nearFoot: 18, nearLift: 2.5 }],
    [770, { shift: 3, lean: 3, down: 1.5, nearHand: [11.2, -2.5], farHand: [-1, 8], nearFoot: 21, nearLift: 1.5 }],
    [860, { shift: 3.5, lean: 3.5, down: 2, nearHand: [10.5, 2], farHand: [-2, 8], nearFoot: 21.5 }],
    [960, { shift: 2.5, lean: 1.5, down: 1.2, nearHand: [7, 6], farHand: [1, 9], nearFoot: 20 }],
    [1060, SEAL], [ACT - 40, SEAL], [ACT + 20, { ...SEAL, lean: 1.2, nearHand: [9.2, -3.8] }], [ACT + 140, SEAL], [FREE - 100, SEAL],
    [FREE - 20, { shift: 2, lean: 1.5, down: 1.2, nearHand: [9, 0], farHand: [3, 6], nearFoot: 19 }],
    [FREE + 120, { shift: 1.5, lean: 0.8, down: 0.8, nearHand: [7, 7], farHand: [-2, 9], nearFoot: 18 }], [FREE + 420, { shift: 0.8, lean: 0.4, down: 0.5, nearHand: [6.5, 8.5], nearFoot: 17 }],
    [FREE + 760, { nearFoot: 16 }], [FREE + 960, {}]]
  const ATTACK_DONE = moves("_throw", ATTACK_KEYS, { step: 30 })
  const attackerAt = motion(ATTACK_KEYS)
  const handAt = (t) => inRoomAt(ATTACKER, attackerAt(t).near.hand)

  // The other man: struck in the chest, he goes stiff as the seal takes hold, strains twice, then sags free and stands
  const STIFF = { lean: 0, shift: -0.5, down: -0.3, nearHand: [1.5, 11], farHand: [-1, 11], farFoot: 10, nearFoot: 13 }
  const strain = (at) => [[at, STIFF], [at + 60, { ...STIFF, lean: 2.4, shift: 0.8, chest: 0.4 }], [at + 130, { ...STIFF, lean: -2.2, shift: -1.4, chest: 0.4 }], [at + 200, { ...STIFF, lean: 1, shift: 0.2 }], [at + 270, STIFF]]
  const TARGET_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [HIT, idleHow(HIT)],
    [HIT + 40, { lean: -3.5, shift: -1, down: 0.8, nearHand: [7, 4], farHand: [5, 5] }],
    [HIT + 150, { lean: -2.5, shift: -1.2, down: 1.2, nearHand: [7, 3], farHand: [5, 4], farFoot: 7 }],
    [ACT - 30, { lean: -1.5, shift: -1, down: 1, nearHand: [6.5, 4], farHand: [4.5, 5], farFoot: 7 }],
    [ACT + 30, { ...STIFF, down: -0.6 }], [ACT + 120, STIFF], ...strain(ACT + 420), ...strain(ACT + 820), [BREAK, STIFF],
    [BREAK + 50, { lean: 3, shift: 0.5, down: 3, chest: 0.5, nearHand: [5, 9], farHand: [2, 10], farFoot: 8, nearFoot: 15 }],
    [BREAK + 180, { lean: 4, shift: 0.5, down: 4.5, chest: 1, nearHand: [4, 10], farHand: [1, 10.5], farFoot: 7, nearFoot: 16 }],
    [BREAK + 380, { lean: 1.5, down: 2, nearHand: [6, 9.5] }], [BREAK + 560, { lean: 0.5, down: 0.8 }], [BREAK + 720, {}]]
  const TARGET_DONE = moves("_bound", TARGET_KEYS, { step: 30, chestFirst: true, face: -1 })
  const targetAt = motion(TARGET_KEYS, { chestFirst: true, face: -1 })
  // where the talisman lies on him: on his chest, a little under its middle, clear of his chin
  const onChest = (t) => {
    const [x, y] = inRoomAt(TARGET, chestOf(targetAt(t)))
    return [x, y + 2.5]
  }

  // The talisman: a strip of paper 5 by 11, its foot darker, a column of script down it
  const STRIP = ["caaae", "ciiie", "caiae", "ciiie", "caiae", "ciaie", "caiae", "ciiie", "caiae", "ciaae", "eeeee"]
  const strokeOf = (x, y) => (y === 1 ? 0 : x === 2 && y >= 2 && y <= 8 ? 1 : y === 3 ? 2 : y === 5 ? 3 : 4)
  // On a pen at (cx, cy), its middle: 5, 3 or 1 wide as it turns in the air, or flat; lit strokes white once lit; burnt up from
  // its foot in a glowing edge with flames and char
  function stripOn(pen, cx, cy, { w = 5, flat = false, lit = -1, burn = 0, flap = 0, t = 0 }) {
    const cols = w >= 5 ? [0, 1, 2, 3, 4] : w >= 3 ? [0, 2, 4] : [4]
    const put = (k, y, key) => {
      const sway = y >= 8 && flap ? flap * (y - 7) * 0.4 : 0
      if (flat) pen.px(Math.round(cx) + 5 - y, Math.round(cy) - 2 + k, key)
      else pen.px(Math.round(cx) - (cols.length >> 1) + k + Math.round(sway), Math.round(cy) - 5 + y, key)
    }
    const last = burn > 0.8
    cols.forEach((col, k) => {
      const edge = 10.6 - burn * 13 + (hash(col, 5) - 0.5) * 2
      for (let y = 0; y < 11; y++) {
        if (y > edge + 0.5 || (last && y > edge - 1.5)) continue
        let key = STRIP[y][col]
        if (w < 3) key = "c"
        else if (key === "i") key = strokeOf(col, y) <= lit ? "z" : "i"
        else if (lit >= 0) key = key === "a" ? "c" : "e"
        if (burn > 0 && y > edge - 0.5) key = "F"
        else if (burn > 0 && y > edge - 1.5) key = "e"
        put(k, y, key)
      }
      if (burn > 0 && burn < 1) {
        const tall = 1 + Math.floor(hash(col, Math.floor(t / 30)) * 3.6)
        for (let s = 0; s <= tall; s++) {
          const y = Math.round(edge) - 1 - s
          if (y >= 0) put(k, y, s === tall ? "v" : "j")
        }
      }
    })
  }
  // How many strokes are lit at t, and which is the newest
  const litAt = (t) => Math.min(4, Math.floor((t - LIT_AT) / STROKE_GAP))

  // In his fingers: held upright over his hand from when it shows until he lets go, a white glint as it comes
  fx("talisman_held", { ...BOX, ms: times((LET_GO - DRAWN) / 30, 30), next: "talisman_fly" }, (c) => {
    const pen = canvas()
    const [hx, hy] = handAt(DRAWN + c.t)
    const hanging = DRAWN + c.t < 690
    if (hanging) stripOn(pen, hx, hy + 6, {})
    else stripOn(pen, hx + 1, hy - 5, {})
    if (c.t < 60) {
      const arm = c.t < 30 ? 3 : 2
      const [gx, gy] = [Math.round(hx), Math.round(hy + 6)]
      for (let k = -arm; k <= arm; k++) {
        pen.px(gx + k, gy, Math.abs(k) < 2 ? "u" : "v")
        pen.px(gx, gy + k, Math.abs(k) < 2 ? "u" : "v")
      }
    }
    pen.done(c)
  })
  // In the air: from his hand to the other man's chest, turning two and a half times so it comes face on, leaving paler outlines
  // behind (fly_trail draws its wake)
  const flyAt = (u) => {
    const [x0, y0] = handAt(LET_GO)
    const [x1, y1] = onChest(HIT)
    return [x0 + 1 + (x1 - x0 - 1) * u, y0 - 5 + (y1 - y0 + 5) * u - 3 * Math.sin(Math.PI * u)]
  }
  const widthAt = (u) => {
    const face = Math.abs(Math.cos(2 * Math.PI * 1.25 * u))
    return face > 0.7 ? 5 : face > 0.3 ? 3 : 1
  }
  fx("talisman_fly", { ...BOX, ms: times(FLY_MS / 30, 30), next: "talisman_on" }, (c) => {
    const pen = canvas()
    const u = (c.t + 30) / FLY_MS
    for (const [back, key] of [[0.2, "v"], [0.1, "u"]]) {
      if (u - back < 0.05) continue
      const [gx, gy] = flyAt(u - back).map(Math.round)
      const w = widthAt(u - back)
      for (let y = 0; y < 11; y++) for (let k = 0; k < w; k++) if (y === 0 || y === 10 || k === 0 || k === w - 1) pen.px(gx - (w >> 1) + k, gy - 5 + y, key)
    }
    const [x, y] = flyAt(u)
    stripOn(pen, x, y, { w: widthAt(u) })
    pen.done(c)
  })
  // Its wake: a ribbon of gold along its way, bowed and fluttering, thinning to broken bits behind, with glints shed along it
  const GLINTS = [0.28, 0.5, 0.72]
  fx("fly_trail", { ...BOX, ms: times(300 / 30, 30) }, (c) => {
    const pen = canvas()
    const u = Math.min(1, (c.t + 30) / FLY_MS)
    const after = Math.max(0, c.t + 30 - FLY_MS)
    const head = u - 0.04 - after / 400
    const tail = Math.max(0.14, u - 0.55) + after / 130
    if (head > tail) {
      for (let v = tail; v <= head; v += 0.006) {
        const share = (v - tail) / Math.max(0.01, u - tail)
        if (share < 0.45 && hash(Math.floor(v * 90), 41) < 0.45) continue
        const [x, y] = flyAt(v)
        const wave = -2.2 * Math.sin(Math.PI * share) + 0.6 * Math.sin(v * Math.PI * 9 - c.t / 20) * share
        const wide = 3.2 * share ** 0.7
        for (let k = -Math.ceil(wide / 2); k <= Math.ceil(wide / 2); k++) {
          if (Math.abs(k) > wide / 2 + 0.3) continue
          pen.px(Math.round(x), Math.round(y + wave + k), Math.abs(k) < wide / 2 - 0.4 ? "u" : "v")
        }
      }
    }
    // the glints: a light point with short arms, shed as it passes, hanging for 120 ms
    for (const g of GLINTS) {
      const since = c.t + 30 - g * FLY_MS
      if (since < 0 || since >= 120) continue
      const [gx, gy] = flyAt(g).map(Math.round)
      const arm = since < 60 ? 2 : 1
      pen.px(gx, gy - 3, "z")
      for (let k = 1; k <= arm; k++) for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) pen.px(gx + dx, gy - 3 + dy, k === 1 ? "v" : "u")
    }
    pen.done(c)
  })
  // The slap: the strip's own outline thrown out from his chest twice, growing and breaking up, behind him
  fx("slap_echo", { ...BOX, ms: times(150 / 30, 30) }, (c) => {
    const pen = canvas()
    const [x, y] = onChest(HIT).map(Math.round)
    for (const [late, grow] of [[0, 1], [30, 0.7]]) {
      const u = (c.t - late) / 110
      if (u < 0 || u >= 1) continue
      const hw = 2.5 + 4.5 * out(u) * grow
      const hh = 5.5 + 1.8 * out(u) * grow
      const key = u < 0.5 ? "u" : "v"
      const edge = (a, b) => {
        if (Math.abs(a - x) > hw - 1.5 && Math.abs(b - y) > hh - 1.5) return
        if (u > 0.5 && hash(Math.round(a) + 50, Math.round(b) + 50) < (u - 0.5) * 1.6) return
        pen.px(Math.round(a), Math.round(b), key)
      }
      for (let a = -hw; a <= hw; a += 1) {
        edge(x + a, y - hh)
        edge(x + a, y + hh)
      }
      for (let b = -hh; b <= hh; b += 1) {
        edge(x - hw, y + b)
        edge(x + hw, y + b)
      }
    }
    pen.done(c)
  })

  // On his chest, from the blow until it has burnt away
  fx("talisman_on", { ...BOX, ms: times((FREE + BURN_MS + 30 - HIT) / 30, 30) }, (c) => {
    const pen = canvas()
    const t = HIT + c.t
    const [x, y] = onChest(t)
    const lit = t < LIT_AT ? -1 : litAt(t)
    stripOn(pen, x, y, { lit, t, burn: seg(t, FREE, FREE + BURN_MS), flap: t < HIT + 120 ? (Math.floor(c.t / 30) % 2 ? 1 : -1) * (1 - c.t / 120) : 0 })
    const since = t - LIT_AT - lit * STROKE_GAP
    if (t >= LIT_AT && t < ACT && since < 60) {
      const row = Math.round(y) - 5 + [1, 5, 3, 5, 8][lit]
      for (const [dx, key] of [[-4, "v"], [-3, "u"], [3, "u"], [4, "v"]]) pen.px(Math.round(x) + dx, row, key)
      if (since < 30) for (const dx of [-5, 5]) pen.px(Math.round(x) + dx, row - 1, "v")
    }
    pen.done(c)
  })

  // His two fingers glow while he holds the seal, flaring as each stroke lights and as it takes hold
  fx("finger_glow", { ...BOX, ms: times((FREE + 60 - LIT_AT) / 30, 30) }, (c) => {
    const t = LIT_AT + c.t
    const pen = canvas()
    const [hx, hy] = handAt(t).map(Math.round)
    const since = t < ACT ? (t - LIT_AT) % STROKE_GAP : t - ACT
    const arm = t >= FREE ? 0 : since < 30 ? 2 : 1
    pen.px(hx, hy - 1, "z")
    for (let k = 1; k <= arm; k++) for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) pen.px(hx + dx, hy - 1 + dy, k === 1 ? "u" : "v")
    pen.done(c)
  })

  // The bands: three rings of gold round his chest and arms, waist and knees, closing in from wide to tight in dashes; they flare
  // when he strains and break at BREAK
  const BANDS = [{ y: 60, rx: 6.5, turn: 1 }, { y: 68, rx: 5.5, turn: -1 }, { y: 77, rx: 6.5, turn: 1 }]
  const BAND_X = TARGET.x - 0.5
  const strainAt = (t) => [ACT + 420, ACT + 820].reduce((most, s) => Math.max(most, Math.exp(-(((t - s - 100) / 80) ** 2))), 0)
  const bandsOn = (front) => (c) => {
    const t = ACT + c.t
    const pen = canvas()
    const close = out(seg(t, ACT + 30, ACT + 250))
    const flare = strainAt(t)
    const snap = t >= BREAK
    BANDS.forEach((band, n) => {
      const rx = band.rx + (17 - band.rx) * (1 - close) + flare * 2.6
      const ry = rx * 0.32
      const turn = band.turn * (t - ACT) * 0.24 + n * 40
      for (let deg = 0; deg < 360; deg += 2) {
        const a = (deg * Math.PI) / 180
        if (Math.sin(a) > 0 !== front) continue
        const round = (((deg + turn) % 24) + 24) % 24
        if (round > 17 || (snap && round > 3)) continue
        const x = Math.round(BAND_X + (rx + (snap ? 2 + (t - BREAK) / 15 : 0)) * Math.cos(a))
        const y = Math.round(band.y + ry * Math.sin(a))
        if (snap) {
          pen.px(x, y, "v")
          continue
        }
        const hot = close < 1 || flare > 0.5 || round < 3
        pen.px(x, y, front ? (hot ? "v" : "u") : flare > 0.5 ? "u" : "v")
        if (front) pen.px(x, y + 1, hot ? "u" : "t")
      }
    })
    pen.done(c)
  }
  fx("bands_back", { ...BOX, ms: times((BREAK + 60 - ACT) / 30, 30) }, bandsOn(false))
  fx("bands_front", { ...BOX, ms: times((BREAK + 60 - ACT) / 30, 30) }, bandsOn(true))

  // The seal on the floor under him: two rings (the inner in dashes), a square and eight ticks, turning slowly; it opens with the
  // seal and comes apart once he is free
  const SEAL_R = 23
  const sealOn = (c) => {
    const t = ACT + c.t
    const opened = out(seg(t, ACT, ACT + 240))
    const gone = seg(t, BREAK - 60, BREAK + 300)
    if (opened <= 0 || gone >= 1) return
    const pen = canvas()
    pen.onFloor(85)
    const r = SEAL_R * opened
    const spin = (t - ACT) * 0.07
    const left = (deg) => gone <= 0 || hash(Math.floor((deg + 1000) / 20), 31) > gone * 1.2
    const key = (bright) => (gone > 0.5 ? "v" : bright)
    const dot = (x, y, k) => pen.px(Math.round(x), Math.round(y), k)
    for (let deg = 0; deg < 360; deg += 1) {
      if (!left(deg)) continue
      const a = (deg * Math.PI) / 180
      const [cx, sy] = [Math.cos(a), Math.sin(a)]
      dot(BAND_X + r * cx, 85 + r * 0.24 * sy, key(Math.floor((deg + spin * 3) / 9) % 5 ? "u" : "v"))
      if (sy > 0.25) dot(BAND_X + r * cx, 86 + r * 0.24 * sy, key("t"))
      if ((((deg - spin) % 30) + 30) % 30 < 20) dot(BAND_X + r * 0.72 * cx, 85 + r * 0.72 * 0.24 * sy, key("u"))
    }
    for (let k = 0; k < 4; k++) {
      const a0 = ((spin + k * 90) * Math.PI) / 180
      const a1 = ((spin + k * 90 + 90) * Math.PI) / 180
      if (!left(spin + k * 90 + 45)) continue
      const [p, q] = [[Math.cos(a0), Math.sin(a0)], [Math.cos(a1), Math.sin(a1)]]
      for (let s = 0; s <= 1; s += 0.04) if (Math.floor(s * 25) % 3 < 2) dot(BAND_X + r * 0.72 * (p[0] + (q[0] - p[0]) * s), 85 + r * 0.72 * 0.24 * (p[1] + (q[1] - p[1]) * s), key("t"))
    }
    for (let k = 0; k < 8; k++) {
      const a = ((-spin * 1.5 + k * 45) * Math.PI) / 180
      if (!left(k * 45)) continue
      for (const f of [0.8, 0.88]) dot(BAND_X + r * f * Math.cos(a), 85 + r * f * 0.24 * Math.sin(a), key("t"))
    }
    pen.done(c)
  }
  fx("seal_floor", { ...BOX, ms: times((BREAK + 300 - ACT) / 30, 30) }, behind({ above: 85 }, sealOn))

  // The seal taking hold and letting go, drawn plain so it carries the hits: a ring and a star as it takes hold; the bands'
  // dashes flung off as they break
  const BREAK_BITS = BANDS.map((band, n) => burst({ seed: 60 + n, n: 6, at: BREAK - HIT, from: [BAND_X, band.y], ring: band.rx, angle: [-30, 210], speed: [40, 110], gravity: 380, floor: [84, 90], bounce: 0.3,
    life: [300, 520], fade: 0.5, draw: "shard", corners: [3, 4], size: [[0.9, 1.8], [0.4, 0.6]], stretch: 2.2, spin: [200, 700], keys: "uutt", lit: "vvuu" }))
  // the slap's gold dust, out to either side along his chest and falling
  const SLAP_DUST = [[150, 200, 0, 40], [-20, 30, 4, 60]].map(([a0, a1, ox, v0], n) => burst({ seed: 70 + n, n: 9, at: 0, from: [onChest(HIT)[0] + ox, onChest(HIT)[1]], spread: [1, 3], angle: [a0, a1], speed: [v0, v0 + 60], drag: 4, gravity: 160, life: [140, 260], draw: "dot", keys: "uuv", fade: 0.5 })) // ending pale (dark at the last, as specks of dirt)
  fx("seal_fx", { ...BOX, ms: times((BREAK + 690 - HIT) / 30, 30), hits: [{ frame: 0, freeze: 60, shake: { amp: 2, ms: 120 } }, { frame: (ACT - HIT) / 30, freeze: 60, shake: { amp: 2, ms: 160 } }, { frame: (BREAK - HIT) / 30, freeze: 40, shake: { amp: 1, ms: 120 } }] }, ...SLAP_DUST, ...BREAK_BITS, (c) => {
    const t = HIT + c.t
    const age = t - ACT
    if (age < 0 || age >= 120) return
    const pen = canvas()
    const [x, y] = onChest(ACT)
    for (const [deg, long] of [[-90, 9], [90, 7], [0, 6], [180, 6], [-45, 4], [45, 4], [135, 4], [-135, 4]]) spike(pen, x, y, deg, Math.round(long * (1 - age / 120)), "tuv")
    pen.done(c)
  })
  // The ring of gold out from the talisman as it takes hold, behind him
  fx("seal_ring", { ...BOX, ms: times(270 / 30, 30) }, (c) => {
    const pen = canvas()
    const [x, y] = onChest(ACT)
    const u = c.t / 270
    const r = 5 + 28 * out(u)
    for (let deg = 0; deg < 360; deg += 2) {
      if (hash(Math.floor((deg + 13) / 40), 23) < 0.2 + 0.6 * u) continue
      const [dx, dy] = dirOf(deg)
      const k = u < 0.4 ? "t" : u < 0.7 ? "u" : "v"
      pen.px(Math.round(x + dx * r), Math.round(y + dy * r * 0.85), k)
      if (u < 0.4) pen.px(Math.round(x + dx * (r - 1)), Math.round(y + dy * (r - 1) * 0.85), "v")
    }
    pen.done(c)
  })

  // Gold motes rising off the seal's ring while it holds
  fx("seal_motes", { ...BOX, ms: times((FREE + 900 - ACT) / 30, 30) },
    emit({ seed: 80, rate: 26, at: 200, until: FREE - ACT, from: (t, point, i) => {
      const a = rand(i, 3) * 2 * Math.PI
      return [BAND_X + SEAL_R * Math.cos(a), 85 + SEAL_R * 0.24 * Math.sin(a)]
    }, angle: [-100, -80], speed: [10, 24], drag: 0.6, gravity: -6, sway: 1.5, life: [420, 760], draw: "dot", keys: "vut", fade: 0.5 }))

  // Burning: ash flakes off the edge as it climbs, rising and drifting, and a few embers
  const BURN_FROM = onChest(FREE)
  const burnRow = (t) => BURN_FROM[1] + 5 - 13 * seg(t, 0, BURN_MS)
  fx("ash_fx", { ...BOX, ms: times(1020 / 30, 30) },
    emit({ seed: 90, rate: 10, at: 0, until: BURN_MS, from: (t, point, i) => [BURN_FROM[0] - 2 + 4 * rand(i, 7), burnRow(t)], angle: [-20, 20], speed: [16, 36], drag: 1, gravity: 10,
      life: [240, 420], draw: "shard", corners: [3, 4], size: [[0.9, 1.5], [0.3, 0.5]], spin: [120, 420], tumble: [1, 2], keys: "BBA", lit: "BBB", fade: 0.5 }),
    emit({ seed: 91, rate: 30, at: 0, until: BURN_MS, from: (t, point, i) => [BURN_FROM[0] - 2 + 4 * rand(i, 8), burnRow(t)], angle: [-60, -10], speed: [20, 50], drag: 2, gravity: -20, life: [140, 300], draw: "dot", keys: "jjF", fade: 0.4 }))

  // Its light: the talisman glowing more with each stroke, a flash as the seal takes hold, pulsing while it holds, and the fire
  // as it burns
  fx("seal_light", { ...BOX, ms: times((BREAK + 300 - LIT_AT) / 30, 30) }, (c) => {
    const t = LIT_AT + c.t
    const [x, y] = onChest(Math.min(t, FREE))
    const lights = []
    if (t < ACT) lights.push([x, y, 0.22 + 0.1 * litAt(t), 20])
    else if (t < FREE) {
      const flash = Math.exp(-(t - ACT) / 120)
      lights.push([x, y, 0.5 + 0.08 * Math.sin((t - ACT) / 90) + 0.8 * flash + 0.25 * strainAt(t), 26 + 22 * flash])
    } else {
      const fire = 1 - seg(t, FREE + BURN_MS - 120, FREE + BURN_MS)
      lights.push([x, y, (0.45 + 0.2 * hash(Math.floor(t / 30), 3)) * fire, 22])
    }
    c.lights(lights.filter((l) => l[2] > 0.02), { ...FEW_STEPS, falloff: 1.3, squash: 1.6 })
  })
  // a pop of warm light where it slaps on, small and short (the GIF's margin for the slap's shake takes no veil)
  fx("slap_light", { ...BOX, ms: times(150 / 30, 30) }, (c) => {
    const [x, y] = onChest(HIT)
    const p = 0.9 * Math.exp(-c.t / 50)
    if (p > 0.02) c.lights([[x, y, p, 18]], { ...FEW_STEPS, falloff: 1.3, squash: 1.4 })
  })
  // and the seal's light along the floor, flat
  fx("floor_light", { ...BOX, ms: times((BREAK + 300 - ACT) / 30, 30) }, (c) => {
    const t = ACT + c.t
    const p = 0.45 * out(seg(t, ACT, ACT + 240)) * (1 - seg(t, BREAK - 60, BREAK + 300))
    if (p > 0.02) c.lights([[BAND_X, 82, p, 40]], { ...FEW_STEPS, falloff: 1.3, squash: 3.6 })
  })
  const GLOWS = "aceitvuzjAB"
  // its glow lights the paper yellow, so that it shows as light against the wall
  const GLOW = paperLightOf("#ffd860", GLOWS + "F")

  const TOTAL = Math.max(ATTACK_DONE, TARGET_DONE, BREAK + 690) + 120
  anim("talisman", { ...STAGE, tracks: ["paper",
    { asset: "seal_floor", ...SPOT, at: ACT, only: "behind" }, { asset: "bands_back", ...SPOT, at: ACT }, { asset: "seal_ring", ...SPOT, at: ACT },
    { asset: "slap_echo", ...SPOT, at: HIT },
    { asset: "_bound", ...TARGET, until: TARGET_DONE }, { asset: "_idle_left", ...TARGET, at: TARGET_DONE, until: TOTAL },
    { asset: "_bound", ...TARGET, show: [ACT, ACT + 60], as: "u", grow: 1 }, { asset: "_bound", ...TARGET, show: [ACT, ACT + 60], as: [["z", 30], ["vz", 30]] },
    { asset: "seal_floor", ...SPOT, at: ACT, only: "front" },
    { asset: "bands_front", ...SPOT, at: ACT }, { asset: "talisman_on", ...SPOT, at: HIT },
    { asset: "_throw", ...ATTACKER, until: ATTACK_DONE }, { asset: "_idle", ...ATTACKER, at: ATTACK_DONE, until: TOTAL },
    { asset: "talisman_held", ...SPOT, at: DRAWN }, { asset: "fly_trail", ...SPOT, at: LET_GO }, { asset: "talisman_fly", ...SPOT, at: LET_GO },
    { asset: "finger_glow", ...SPOT, at: LIT_AT },
    { asset: "slap_light", ...SPOT, at: HIT, veil: GLOW }, { asset: "floor_light", ...SPOT, at: ACT, veil: GLOW }, { asset: "seal_light", ...SPOT, at: LIT_AT, veil: GLOW },
    { asset: "seal_motes", ...SPOT, at: ACT }, { asset: "seal_fx", ...SPOT, at: HIT }, { asset: "ash_fx", ...SPOT, at: FREE },
  ] })
}
