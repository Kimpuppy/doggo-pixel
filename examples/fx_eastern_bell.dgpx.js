// A golden bell: as the other man comes at him he puts his palms together and a seen-through bell of gold forms over him and
// drops with a thud. Each blow rings it: it shudders, rings of its shape go out and the blow stops dead. The last, heaviest blow
// throws the man back; the bell rises and goes to motes of gold.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ a: "#5e3a0c", c: "#9a6614", e: "#cc9424", i: "#eebc48", z: "#fff2c4" }) // the bell's gold, dark to light
pal({ y: "#000000", Y: "#000000" }) // its metal seen through (veil steps)

const ATTACKER = { x: 82, y: 84 }
const TARGET = { x: 114, y: 84 }
const CX = TARGET.x

// The timing. He puts his palms together; the bell forms over him and drops, landing at LAND; three blows; at GONE it is gone
const LEAD = 240
const APPEAR = 420
const FALL = 600
const LAND = 780
const BLOWS = [{ at: 1140, hand: "nearHand", point: [97, 62], power: 0.7 }, { at: 1560, hand: "farHand", point: [98, 56], power: 0.8 }, { at: 2100, hand: "both", point: [97, 63], power: 1.3 }]
const LAST = BLOWS[2]
const FADE = LAST.at + 600
const GONE = FADE + 600 // it goes over 0.6 s, rising

{
  // The bell: half width per row from crown to mouth, on the floor at row 85, CX its middle: a round shoulder
  const TOP = 30
  const MOUTH = 85
  const halfAt = (y) => {
    if (y < 37) return 12 * Math.sqrt(Math.max(0, 1 - ((37 - y) / 7.5) ** 2))
    if (y < 79) return 12 + 4.5 * (1 - (1 - (y - 37) / 42) ** 2)
    return 16.5 - 0.6 * ((y - 79) / 6) ** 2
  }
  // How it stands at t: dropped from above (dy), shuddering from the blows (dx), its lip pushed out as it lands
  const shudder = (t) => BLOWS.reduce((sum, b) => {
    const age = t - b.at
    return age < 0 || age > 420 ? sum : sum + 1.6 * b.power * Math.exp(-age / 150) * Math.sin(age / 20)
  }, 0)
  const placeAt = (t) => {
    if (t < FALL) return { dy: -30, dx: 0, lip: 0 }
    if (t < LAND) return { dy: -30 * (1 - seg(t, FALL, LAND) ** 2), dx: 0, lip: 0 }
    return { dy: t >= FADE ? -4 * soft(seg(t, FADE, GONE)) : 0, dx: Math.round(shudder(t)), lip: t < LAND + 60 ? 1 : 0 }
  }
  // As it forms it shows from its hanger down; as it goes it thins away in rising dots
  const shownTo = (t) => (t < APPEAR + 150 ? TOP - 6 + (MOUTH - TOP + 12) * seg(t, APPEAR, APPEAR + 150) : MOUTH + 6)
  const thinned = (t) => seg(t, FADE, GONE)
  const shows = (t, x, y) => y <= shownTo(t) && (thinned(t) <= 0 || hash(x + 300, y + 300) >= thinned(t))

  // Its lines, as [x, y, key] with x from its middle: the outline, lit on its left; bands round shoulder and foot; two rows of
  // knobs under the shoulder band, clear of his head; the lotus where it is struck; the hanger; the sheen down its left
  const LINES = (() => {
    const out = []
    for (let y = TOP; y < MOUTH; y++) {
      const h = halfAt(y)
      out.push([-Math.round(h), y, "c"], [Math.round(h), y, "a"])
      if (y > TOP + 2 && y < MOUTH - 1) out.push([-Math.round(h) + 1, y, "i"])
    }
    for (let x = -Math.round(halfAt(TOP)); x <= Math.round(halfAt(TOP)); x++) out.push([x, TOP, x < 0 ? "c" : "a"])
    for (const [y0, keys] of [[38, "ca"], [78, "ca"]]) for (let k = 0; k < 2; k++) {
      const h = Math.round(halfAt(y0 + k))
      for (let x = -h + 1; x < h; x++) out.push([x, y0 + k, keys[k]])
    }
    for (const y of [41, 44]) for (const x of [-9, -7, -5, 5, 7, 9]) out.push([x, y, x < 0 ? "c" : "a"])
    for (let deg = 0; deg < 360; deg += 20) out.push([Math.round(9 + 3.5 * Math.cos((deg * Math.PI) / 180)), Math.round(70 + 3.5 * Math.sin((deg * Math.PI) / 180)), "c", true])
    for (let deg = 0; deg < 360; deg += 45) out.push([Math.round(9 + 2 * Math.cos((deg * Math.PI) / 180)), Math.round(70 + 2 * Math.sin((deg * Math.PI) / 180)), "e", true])
    out.push([9, 70, "a", true])
    for (const [x, y] of [[-5, 29], [-5, 28], [-4, 27], [-4, 26], [-3, 25], [-2, 24], [-1, 24], [0, 24], [1, 24], [2, 25], [3, 26], [3, 27], [4, 28], [4, 29], [-2, 23], [-1, 23]]) out.push([x, y, x < 0 ? "c" : "a"])
    for (let y = 46; y < 77; y++) out.push([-Math.round(halfAt(y) * 0.8), y, "z"])
    for (let y = 62; y < 74; y++) out.push([-Math.round(halfAt(y) * 0.8) + 2, y, "i"])
    return out
  })()
  // the mouth: an ellipse on the floor, its back half behind him
  const mouthOn = (pen, t, back) => {
    const { dx, dy, lip } = placeAt(t)
    const rx = halfAt(MOUTH) + lip
    for (let deg = 0; deg < 360; deg += 2) {
      const a = (deg * Math.PI) / 180
      if (Math.sin(a) > 0 === back) continue
      const y = MOUTH + 3.5 * Math.sin(a)
      const x = Math.round(CX + dx + rx * Math.cos(a))
      if (!shows(t, x, Math.round(y))) continue
      pen.px(x, Math.round(y + dy), back ? "e" : Math.cos(a) < 0 ? "c" : "a")
    }
  }

  // Its metal seen through: lighter on its left, darker on its right, drawn as a veil over him
  fx("bell_film", { ...BOX, ms: times((GONE - APPEAR) / 30, 30) }, (c) => {
    const t = APPEAR + c.t
    const { dx, dy } = placeAt(t)
    const pen = canvas()
    for (let y = TOP; y < MOUTH + 3; y++) {
      const half = y >= MOUTH ? halfAt(MOUTH) * Math.sqrt(Math.max(0, 1 - ((y - MOUTH) / 3.5) ** 2)) : halfAt(y)
      if (y > shownTo(t)) continue
      const [x0, x1, mid] = [Math.round(CX + dx - half + 1), Math.round(CX + dx + half - 1), Math.round(CX + dx - half * 0.1)]
      if (thinned(t) <= 0) {
        pen.run(x0, mid, Math.round(y + dy), "y")
        pen.run(mid + 1, x1, Math.round(y + dy), "Y")
      } else for (let x = x0; x <= x1; x++) if (shows(t, x, y)) pen.px(x, Math.round(y + dy), x <= mid ? "y" : "Y")
    }
    pen.done(c)
  })
  const BELL_KEYS = "aceiz"
  // its glow lights the paper yellow, so that it shows as light against the wall
  const GLOW = paperLightOf("#ffd860", BELL_KEYS + "yY")
  const RING_GLOW = { ...GLOW, light: "#f4b434" }
  const FILM = { mix: "#d89a28", steps: { y: 0.16, Y: 0.27 }, by: { [BELL_KEYS + "12345678"]: { gain: 0 } } }

  fx("bell_back", { ...BOX, ms: times((GONE - APPEAR) / 30, 30) }, (c) => {
    const pen = canvas()
    pen.onFloor(MOUTH)
    mouthOn(pen, APPEAR + c.t, true)
    pen.done(c)
  })
  fx("bell_front", { ...BOX, ms: times((GONE - APPEAR) / 30, 30) }, (c) => {
    const t = APPEAR + c.t
    const { dx, dy } = placeAt(t)
    const pen = canvas()
    const runs = BLOWS.flatMap((b) => [0, 70].map((late) => [b, t - b.at - late])).filter(([, age]) => age >= 0 && age < 330)
    const flaring = BLOWS.some((b) => t >= b.at && t < b.at + (b === LAST ? 180 : 130))
    for (const [x, y, key, lotus] of LINES) {
      if ((lotus && dy <= -3) || !shows(t, CX + dx + x, y)) continue
      let k = flaring ? { a: "c", c: "e", e: "i" }[key] || key : key
      for (const [b, age] of runs) {
        const off = Math.abs(Math.hypot(CX + dx + x - b.point[0], y - b.point[1]) - (3 + age * 0.17))
        if (off < 1.3) k = "i"
        else if (off < 2.8 && k !== "i") k = "e"
      }
      pen.px(CX + dx + x, Math.round(y + dy), k)
    }
    mouthOn(pen, t, false)
    if (t < APPEAR + 150) {
      const y = Math.round(shownTo(t))
      if (y >= TOP && y <= MOUTH) {
        const h = Math.round(halfAt(y))
        for (let x = -h; x <= h; x++) if ((x + y) % 2 === 0) pen.px(CX + dx + x, Math.round(y + dy), "e")
      }
    }
    pen.done(c)
  })

  // The blows: the attacker's arm and body stop dead where they meet the bell and are thrown back
  const toward = (how, point, near = true, far = 11.8) => reachToward(shoulderOf(ATTACKER, how, near), point, far, true)
  const GUARD = { down: 2, lean: 1, nearFoot: 19, farFoot: 6, nearHand: [6, 3], farHand: [4, 5] }
  const punch = (b) => {
    const near = b.hand === "nearHand"
    const other = near ? "farHand" : "nearHand"
    const wound = { shift: -1.5, lean: -2, down: 2.4, nearFoot: 19, farFoot: 6, [b.hand]: near ? [-6, -2] : [-3, 0], [other]: near ? [5, 3] : [6, 2] }
    const struck = { shift: 2.5, lean: 3, down: 2, nearFoot: 21, farFoot: 5, [other]: near ? [3, 5] : [4, 4] }
    const thrown = { shift: 0.5, lean: 0.5, down: 2.4, nearFoot: 20, farFoot: 5, [other]: struck[other] }
    return [[b.at - LAG - 200, wound], [b.at - LAG - 60, { ...wound, shift: -2, lean: -2.5 }], [b.at - LAG, { ...struck, [b.hand]: toward(struck, b.point, near) }],
      [b.at - LAG + 50, { ...thrown, [b.hand]: toward(thrown, b.point, near, 8.5) }], [b.at - LAG + 220, GUARD]]
  }
  const WOUND_LAST = { shift: -3, lean: -4, down: 3, nearFoot: 19, farFoot: 5, nearHand: [-6, 2], farHand: [-4, 3] }
  const STRUCK_LAST = { shift: 3, lean: 4.5, down: 2.5, nearFoot: 22, farFoot: 5 }
  const ATTACK_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [600, GUARD], [BLOWS[0].at - LAG - 260, GUARD], ...punch(BLOWS[0]), [BLOWS[1].at - LAG - 260, GUARD], ...punch(BLOWS[1]),
    [LAST.at - LAG - 300, GUARD], [LAST.at - LAG - 160, WOUND_LAST], [LAST.at - LAG - 50, { ...WOUND_LAST, shift: -3.4, lean: -4.5 }],
    [LAST.at - LAG, { ...STRUCK_LAST, nearHand: toward(STRUCK_LAST, [LAST.point[0], LAST.point[1] + 3]), farHand: toward(STRUCK_LAST, [LAST.point[0], LAST.point[1] - 3], false) }],
    [LAST.at - LAG + 60, { shift: -1, lean: -6, down: 2, nearFoot: 20, farFoot: 4, nearHand: [7, -4], farHand: [6, -3] }],
    [LAST.at - LAG + 220, { shift: -7, lean: -5, down: 2.5, nearFoot: 14, farFoot: -2, nearHand: [7, -2], farHand: [5, -1] }],
    [LAST.at - LAG + 420, { shift: -7.5, lean: -1.5, down: 3, nearFoot: 13, farFoot: -3, nearHand: [6, 4], farHand: [4, 5] }],
    [LAST.at - LAG + 640, { shift: -5, lean: 0, down: 1.5, nearFoot: 14, farFoot: 0, nearLift: 2 }],
    [LAST.at - LAG + 820, { shift: -2, down: 0.8, nearFoot: 15, farFoot: 4, farLift: 2 }], [LAST.at - LAG + 1040, { shift: -0.6, down: 0.3 }], [LAST.at - LAG + 1300, { down: 0.15 }], [LAST.at - LAG + 1500, {}]]
  const ATTACK_DONE = moves("_strikes", ATTACK_KEYS, { step: 30 })

  // He raises one palm before him as the other comes on, and keeps it there, steady; a blow sways him a little
  const PALMS = { down: 0.8, lean: 0.5, nearHand: [5.5, -3.5], farHand: [-1, 10], farFoot: 7, nearFoot: 14 }
  const GUARD_KEYS = [...idleLead(), [300, idleHow(300)], [440, PALMS], ...BLOWS.flatMap((b) => [[b.at, PALMS], [b.at + 60, { ...PALMS, lean: -0.6 * b.power, shift: -0.3 * b.power }], [b.at + 220, PALMS]]),
    [FADE, PALMS], [FADE + 220, { down: 0.4, nearHand: [6, 8], farHand: [-2, 9] }], [FADE + 500, { down: 0.2, nearHand: [6, 9], farHand: [-4, 9.5] }], [FADE + 860, {}]]
  const GUARD_DONE = moves("_palms", GUARD_KEYS, { step: 30, face: -1 })

  // A blow on it: a bright core and spikes where it strikes, rimmed in dark gold.
  const struckOn = (pen, t) => {
    for (const b of BLOWS) {
      const age = t - b.at
      if (age < 0 || age >= 300) continue
      const [x, y] = b.point
      if (age < 120) {
        const size = b.power * (1 - age / 120)
        for (const [deg, long] of [[180, 9], [150, 6], [210, 6], [120, 4], [240, 4], [90, 5], [270, 5]]) spike(pen, x, y, deg, Math.round(long * size), "zie")
        if (age < 60) {
          discOn(pen, x, y, 2.6 * b.power, "e")
          discOn(pen, x, y, 1.8 * b.power, "z")
        }
      }
    }
  }
  // The sound: rings of the bell's own shape going out from it, grown from a point low in it so the top stays round; whole lines
  // that go paler and thin away at the last, two per blow and three for the last; and a ring along the floor.
  const OUTLINE = (() => {
    const half = [[0, TOP], [halfAt(TOP), TOP]]
    for (let y = TOP + 0.5; y <= MOUTH; y += 0.5) half.push([halfAt(y), y])
    const pts = []
    for (let i = 1; i < half.length; i++) {
      const [[x0, y0], [x1, y1]] = [half[i - 1], half[i]]
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.33))
      for (let j = 0; j < n; j++) for (const side of [-1, 1]) pts.push([side * (x0 + ((x1 - x0) * j) / n), y0 + ((y1 - y0) * j) / n])
    }
    // each with what the rings need worked out once: the way out from the middle low in it, its angle round it
    return pts.map(([x, y]) => {
      const [rx, ry] = [x, y - 72]
      const r = Math.hypot(rx, ry) || 1
      const arch = ry < 0 ? 1 / Math.hypot(rx / r / halfAt(72), ry / r / (72 - TOP)) : r
      return [x, y, rx / r, ry / r, Math.acos(-ry / r) * 5, r, arch]
    })
  })()
  const HALF = Array.from({ length: 96 }, (_, y) => halfAt(y))
  const ROUND = Array.from({ length: 240 }, (_, i) => [i * 1.5, Math.cos((i * 1.5 * Math.PI) / 180), Math.sin((i * 1.5 * Math.PI) / 180)])
  // A blow's k-th ring at t, or null: how far on (u), how big (grow), how much it shivers
  const ringOf = (b, k, t) => {
    const age = t - b.at - k * 80
    if (k >= (b === LAST ? 3 : 2) || age < 0 || age >= 480) return null
    const u = age / 480
    const grow = 1 + 0.75 * out(u) * (0.7 + 0.3 * b.power)
    const shiver = Math.min(1, seg(grow, 1.08, 1.22) * (1 - u) * b.power)
    return { age, u, grow, shiver, round: seg(grow, 1.1, 1.5) }
  }
  // A point of the outline on a ring, pushed out from its middle by the shiver by its angle round it
  const ringPoint = ([, , nx, ny, turn, r, arch], { age, grow, shiver, round }, dx) => {
    const wave = shiver ? shiver * Math.sin(turn - age / 18) : 0
    const far = (r + (arch - r) * round) * grow + wave + 2
    return [CX + dx + nx * far, 72 + ny * far, nx, ny]
  }
  const echoesOn = (pen, t) => {
    for (const b of BLOWS) {
      for (let k = 0; k < 3; k++) {
        const ring = ringOf(b, k, t)
        if (!ring) continue
        const { u, grow } = ring
        const step = u < 0.35 ? 2 : 3
        const thin = Math.max(0, u - 0.7) * 2.6
        const dx = Math.round(shudder(t))
        // at first 2 px, its inner px a step paler, so that it reads as a wave, not a hairline; the struck side a step darker
        const wide = u < 0.33 ? 2 : 1
        for (const point of OUTLINE) {
          if (point[1] < TOP + 1 && grow < 1.12) continue
          const [ox, oy, nx, ny] = ringPoint(point, ring, dx)
          const at = Math.min(4, Math.max(0, step - (point[2] < -0.5 && step > 0 ? 1 : 0)))
          for (let d = 0; d < wide; d++) {
            const px = Math.round(ox - nx * d)
            const py = Math.round(oy - ny * d)
            if (py > 85 || py < 1 || (thin && hash(Math.floor(px / 2) + 300, Math.floor(py / 2) + k * 31) < thin)) continue
            if (d && Math.abs(px - CX - dx) < HALF[py] + 1 && py >= TOP - 1) continue
            if (py >= 21 && py <= TOP && Math.abs(px - CX - dx) <= 6) continue
            pen.px(px, py, "aceiz"[Math.min(4, at + d)])
          }
        }
        if (k === 0 && u < 0.4) {
          pen.onFloor(MOUTH)
          const rx = halfAt(MOUTH) * grow
          for (const [, cos, sin] of ROUND) pen.px(Math.round(CX + rx * cos), Math.round(MOUTH + 1 + 3.5 * grow * sin), "e")
        }
      }
    }
  }
  fx("bell_echo", { ...BOX, ms: times((LAST.at + 690 - LAND) / 30, 30) }, (c) => {
    const pen = canvas()
    echoesOn(pen, LAND + c.t)
    pen.done(c)
  })
  // The ring of a blow in light: the whole bell flares and dies down, a brighter band runs over it from where it was struck, and
  // the paper just inside each strong ring is lit.
  const flareOf = (b, age) => (age < 0 ? 0 : Math.max(0, (b === LAST ? 4 : 3) - (age < 60 ? 0 : age < 150 ? 1 : age < 270 ? 2 : age < 400 ? 3 : 9)))
  fx("bell_ring", { ...BOX, ms: times((LAST.at + 690 - LAND) / 30, 30) }, (c) => {
    const t = LAND + c.t
    const dx = Math.round(shudder(t))
    const steps = new Uint8Array(160 * 96)
    const lift = (x, y, s) => {
      if (s > 0 && y >= 6 && y < 96 && x >= 6 && x < 154 && s > steps[y * 160 + x]) steps[y * 160 + x] = Math.min(4, s)
    }
    for (const b of BLOWS) {
      const age = t - b.at
      if (age < 0 || age >= 480) continue
      const flare = flareOf(b, age)
      const band = age < 330 ? Math.max(1, (b === LAST ? 4 : 3) - Math.floor(age / 110)) : 0
      const front = 3 + age * 0.17
      for (let y = TOP; y < MOUTH; y++) {
        const half = halfAt(y) - 1
        for (let x = Math.round(CX + dx - half); x <= Math.round(CX + dx + half); x++) {
          const off = Math.abs(Math.hypot(x - b.point[0], y - b.point[1]) - front)
          const near = band && (off < 1.5 || (off < 3.5 && (x + y) % 2 === 0))
          lift(x, y, near ? Math.max(band, flare + 1) : flare)
        }
      }
      for (let k = 0; k < 3; k++) {
        const ring = ringOf(b, k, t)
        if (!ring || ring.u >= 0.5) continue
        const s = b === LAST && k === 0 ? 3 : 2
        for (const point of OUTLINE) {
          const [ox, oy, nx, ny] = ringPoint(point, ring, dx)
          for (let d = 2; d <= 5; d++) {
            const px = Math.round(ox - nx * d)
            const py = Math.round(oy - ny * d)
            if (py > 85 || (py >= TOP && Math.abs(px - CX - dx) < HALF[py])) continue
            if (d < 5 || (px + py) % 2 === 0) lift(px, py, d <= 3 ? s : s - 1)
          }
        }
      }
    }
    const pen = canvas()
    for (let at = 0; at < steps.length; at++) if (steps[at]) pen.px(at % 160, Math.floor(at / 160), String(steps[at]))
    pen.done(c)
  })
  // gold dust shaken off its sides and shoulder by each blow, sifting down (from all over, the most where it was struck)
  const SIFT = BLOWS.map((b, n) => burst({ seed: 50 + n, n: Math.round(18 * b.power), at: b.at - LAND, from: (t, point, i) => {
    const y = TOP + 6 + rand(i, 5) * (MOUTH - TOP - 14)
    const side = rand(i, 6) < 0.65 ? -1 : 1
    return [CX + side * (halfAt(y) + 1), y]
  }, angle: [70, 110], speed: [6, 22], drag: 1, gravity: 70, life: [320, 560], draw: "dot", keys: "cca", fade: 0.5 }))
  const sparks = BLOWS.map((b, i) => burst({ seed: 30 + i, n: Math.round(9 * b.power), at: b.at - LAND, from: b.point, spread: [1, 3], angle: [140, 220], speed: [60, 150], drag: 3, gravity: 120, life: [120, 260], draw: "streak", keys: "zie", fade: 0.5 }))
  fx("bell_fx", { ...BOX, ms: times((GONE + 120 - LAND) / 30, 30), hits: [{ frame: 0, freeze: 50, shake: { amp: 2, ms: 160 } }, ...BLOWS.map((b) => ({ frame: (b.at - LAND) / 30, freeze: b === LAST ? 90 : 50, shake: { amp: b === LAST ? 3 : 2, ms: b === LAST ? 260 : 140 } }))] },
    ...sparks,
    ...SIFT,
    burst({ seed: 20, n: 8, at: 0, from: [CX - 20, 84], spread: [2, 1], angle: [-175, -150], speed: [30, 90], drag: 3, gravity: -6, life: [180, 340], draw: "puff", size: [1, 2], keys: "JQQ" }),
    burst({ seed: 21, n: 8, at: 0, from: [CX + 20, 84], spread: [2, 1], angle: [-30, -5], speed: [30, 90], drag: 3, gravity: -6, life: [180, 340], draw: "puff", size: [1, 2], keys: "JQQ" }),
    burst({ seed: 22, n: 7, at: LAST.at + 120 - LAND, from: [ATTACKER.x - 4, 84], spread: [3, 1], angle: [-170, -140], speed: [30, 80], drag: 3, gravity: -6, life: [160, 300], draw: "puff", size: [1, 2], keys: "JQQ" }),
    (c) => {
      const t = LAND + c.t
      const pen = canvas()
      const land = seg(t, LAND, LAND + 300)
      if (land < 1) floorRing(pen, CX, 86, halfAt(MOUTH) + 4 + 18 * out(land), 3 + 2.5 * out(land), land < 0.4 ? "H" : "J", 1.05 - land, 15)
      struckOn(pen, t)
      pen.done(c)
    })
  // Motes of gold off it as it goes, from all over it, rising
  fx("bell_motes", { ...BOX, ms: times(900 / 30, 30) },
    emit({ seed: 40, rate: 110, at: 0, until: GONE - FADE - 90, from: (t, point, i) => {
      const y = TOP + 4 + rand(i, 1) * (MOUTH - TOP - 6)
      return [CX + (rand(i, 2) - 0.5) * 2 * halfAt(y), y - 4 * soft(t / (GONE - FADE))]
    }, angle: [-110, -70], speed: [8, 24], drag: 0.8, gravity: -14, sway: 1.5, life: [200, 320], draw: "dot", keys: "ziec", fade: 0.5 }))

  // Its light: as it forms and from each blow, the last the strongest
  fx("bell_light", { ...BOX, ms: times((GONE - APPEAR) / 30, 30) }, (c) => {
    const t = APPEAR + c.t
    const { dy } = placeAt(t)
    const lights = [[CX, 60 + dy, 0.28 * (1 - seg(t, FADE, GONE)), 28]]
    for (const b of BLOWS) if (t >= b.at) lights.push([b.point[0], b.point[1], (b === LAST ? 1.3 : 0.8 * b.power) * Math.exp(-(t - b.at) / 120), b === LAST ? 41 : 36])
    c.lights(lights.filter((l) => l[2] > 0.02), { ...FEW_STEPS, falloff: 1.3, squash: 1.3 })
  })
  fx("land_light", { ...BOX, ms: times(450 / 30, 30) }, (c) => {
    const p = 0.7 * Math.exp(-c.t / 110)
    if (p > 0.02) c.lights([[CX, 81, p, 42]], { ...FEW_STEPS, falloff: 1.3, squash: 3.6 })
  })

  const TOTAL = Math.max(ATTACK_DONE, GUARD_DONE, GONE + 240) + 120
  anim("bell", { ...STAGE, tracks: ["paper",
    { asset: "bell_back", ...SPOT, at: APPEAR },
    { asset: "_palms", ...TARGET, until: GUARD_DONE }, { asset: "_idle_left", ...TARGET, at: GUARD_DONE, until: TOTAL },
    { asset: "bell_film", ...SPOT, at: APPEAR, veil: FILM }, { asset: "bell_front", ...SPOT, at: APPEAR },
    { asset: "bell_echo", ...SPOT, at: LAND },
    { asset: "_strikes", ...ATTACKER, until: ATTACK_DONE }, { asset: "_idle", ...ATTACKER, at: ATTACK_DONE, until: TOTAL },
    { asset: "land_light", ...SPOT, at: LAND, veil: GLOW }, { asset: "bell_light", ...SPOT, at: APPEAR, veil: GLOW }, { asset: "bell_ring", ...SPOT, at: LAND, veil: RING_GLOW },
    { asset: "bell_fx", ...SPOT, at: LAND }, { asset: "bell_motes", ...SPOT, at: FADE },
  ] })
}
