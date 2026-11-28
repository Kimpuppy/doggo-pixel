// One man strikes at another, who throws up a dome of plates just in time: it takes three blows, cracks at the fourth and goes at the fifth, plate by plate, and that blow reaches him.
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ q: "#941815", r: "#c2261f", R: "#eb3c2b", L: "#f85e47", g: "#f88878", C: "#fde8d2", w: "#ffffff" }) // the blow's red, dark to light
pal({ t: "#6f6a80", u: "#8f8aa0" }) // strengths of its smear
pal({ j: "#123a5e", m: "#2a72ad", n: "#4aa8e2", o: "#8fd6ff", p: "#e4f7ff" }) // the shield, dark to light
pal({ y: "#4f9fd2", z: "#7cc4ee" }) // strengths of its film
{
  // The blows as seen; a freeze is seen too, so it comes off the gap after it
  const SEEN = [880, 480, 480, 480, 640]
  const FREEZE = [40, 40, 40, 80, 120]
  const HITS = SEEN.reduce((all, gap, i) => [...all, (i ? all[i - 1] - FREEZE[i - 1] : 0) + gap], [])
  const [H1, H2, H3, H4, H5] = HITS
  const THROUGH = 120 // from the dome to his chest
  const REACHES = H5 + THROUGH
  const SHIELD_AT = H1 - 520
  const END = REACHES + 1040
  const [ATTACKER, TARGET] = [{ x: 70, y: 84 }, { x: 116, y: 84 }]

  // The dome: half a ball on the floor with him in it; its plates are hexagons laid on the ball, closing up toward its edge
  const [CX, FLOOR, RX, RY, FLAT, HEX] = [115, 85, 27, 46, 6, 5.5]
  const inDome = (x, y, share = 1) => ((x - CX) / RX) ** 2 + ((y - FLOOR) / RY) ** 2 <= share && y <= FLOOR
  const surfaceOf = (x, y) => {
    const [lon, lat] = ballAt((x - CX) / RX, (y - FLOOR) / RY) // the kit's
    return [RX * lon, -RY * lat]
  }

// Each blow is an arc from his shoulder that the tip goes along, fast at first, stopping at the dome (the last goes on); CONTACT ms to get there
  const CONTACT = 80
  const LIFE = 230
  const BLOWS = [
    { hand: "nearHand", from: -100, to: 30, rx: 23, ry: 21, cy: 60, power: 0.75 },
    { hand: "farHand", from: 140, to: -20, rx: 24, ry: 24, cy: 44, power: 0.75 },
    { hand: "nearHand", from: -110, to: 25, rx: 24, ry: 24, cy: 62, power: 0.8 },
    { hand: "farHand", from: 140, to: -30, rx: 26, ry: 25, cy: 40, power: 1 },
    { hand: "nearHand", from: -95, to: 75, rx: 38, ry: 28, cy: 58, power: 1.3 },
  ].map((s, i) => {
    const cx = ATTACKER.x + 5
    const onArc = (p) => {
      const a = ((s.from + (s.to - s.from) * p) * Math.PI) / 180
      return [cx + Math.cos(a) * s.rx, s.cy + Math.sin(a) * s.ry]
    }
    let contact = 0
    while (contact < 1 && !inDome(...onArc(contact))) contact += 0.005
    const ms = CONTACT / (1 - Math.sqrt(1 - contact))
    const passedAt = (p) => ms * (1 - Math.sqrt(1 - p))
    const point = onArc(contact)
    const [ux, uy] = surfaceOf(...point)
    const deg = (Math.atan2((point[1] - FLOOR) / RY, (point[0] - CX) / RX) * 180) / Math.PI + 360
    const stop = i === 4 ? 1 : contact
    const cells = []
    const far = Math.ceil(Math.max(s.rx, s.ry) * 1.05)
    for (let y = Math.max(0, s.cy - far); y <= Math.min(95, s.cy + far); y++) for (let x = Math.max(0, cx - far); x <= Math.min(159, cx + far); x++) {
      const [u, v] = [(x - cx) / s.rx, (y - s.cy) / s.ry]
      const r = Math.hypot(u, v)
      if (r >= 1.03 || r <= 0.3) continue
      const p = ((Math.atan2(v, u) * 180) / Math.PI - s.from) / (s.to - s.from)
      if (p >= (i === 4 ? contact * 0.6 : 0) && p <= stop) cells.push({ x, y, r, p, passed: passedAt(p) })
    }
    return { ...s, i, cx, onArc, contact, ms, passedAt, point, ux, uy, deg, cells, hit: HITS[i], at: HITS[i] - CONTACT, gone: HITS[i] - CONTACT + (i === 4 ? Math.ceil(ms / 40) * 40 : CONTACT) + 200 }
  })
  const LAST = BLOWS[4]

// His arm follows the tip, LAG after his hips; a stopped blow throws his arm and chest back, his other hand waits at his chest and goes next
  const reach = (hand) => (hand === "farHand" ? 2 : 0)
  const otherOf = (hand) => (hand === "farHand" ? "nearHand" : "farHand")
  const toward = (hand, shift, lean, down, tip, far = 11.6) => reachToward(shoulderOf(ATTACKER, { shift, lean, down }, hand !== "farHand"), tip, far, false)
  const stoppedKeys = (s, foot = {}) => {
    const other = otherOf(s.hand)
    const wait = other === "nearHand" ? [3, 6.5] : [6, 3.5]
    const wound = s.hand === "nearHand" ? [-8.5, -6.5] : toward(s.hand, -1.5, -2.5, 2.4, s.onArc(0), 10)
    return [[s.at - LAG - 120, { shift: -1.2, lean: -2, down: 2.4, [s.hand]: wound, [other]: wait, nearFoot: 19, ...foot }], [s.at - LAG - 40, { shift: -1.5, lean: -2.5, down: 2.4, [s.hand]: [wound[0] - 0.5, wound[1]], [other]: wait, nearFoot: 19 }],
      ...[0.25, 0.5, 0.75, 1].map((q) => {
        const [shift, lean, down] = [-1.5 + 4 * q, -2.5 + 5.5 * q, 2.4 - 0.3 * q]
        return [s.at - LAG + s.passedAt(s.contact * q), { shift, lean, down, [s.hand]: toward(s.hand, shift, lean, down, s.onArc(s.contact * q)), [other]: wait, nearFoot: 19 }]
      }),
      [s.hit - LAG + 20, { shift: 2.5, lean: 1, down: 2.4, [s.hand]: toward(s.hand, 2.5, 1, 2.4, s.onArc(s.contact * 0.85), 10.5), [other]: wait, nearFoot: 19 }],
      [s.hit - LAG + 80, { shift: 0.8, lean: 0.5, down: 2.8, [s.hand]: toward(s.hand, 0.8, 0.5, 2.8, s.onArc(s.contact * 0.7), 9.5), [other]: wait, nearFoot: 19 }],
      [s.hit - LAG + 160, { shift: 0, lean: 0, down: 2.4, [s.hand]: [5 + reach(s.hand), 2], [other]: wait, nearFoot: 19 }]]
  }
  // The last: he draws right back, goes in with his whole weight and his near foot, and goes through
  const lastKeys = (() => {
    const s = LAST
    const wound = { shift: -3, lean: -5, down: 3.2 }
    const after = s.at + s.ms
    const THROUGH_POSE = { shift: 5, lean: 5.5, down: 2.2, nearFoot: 23, farHand: [-9, 7] }
    return [[s.at - LAG - 280, { shift: -1, lean: -2, down: 2.6, nearHand: [-3, 6], farHand: [4, 5], nearFoot: 19 }], [s.at - LAG - 140, { ...wound, nearHand: [-10, -5.5], farHand: [6, 4], nearFoot: 19 }], [s.at - LAG - 40, { ...wound, shift: -3.2, nearHand: [-10.5, -5], farHand: [6, 4], nearFoot: 19 }],
      ...[0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((p) => {
        const go = seg01(p * 1.6)
        const [shift, lean, down] = [-3 + 8 * go, -5 + 11.5 * go, 3.2 - 1 * p]
        return [s.at - LAG + s.passedAt(p), { shift, lean, down, nearHand: toward("nearHand", shift, lean, down, s.onArc(Math.min(1, p + 0.14))), farHand: [6 - 15 * p, 4 + 3 * p], nearFoot: 19 + 4 * go, nearLift: 3 * Math.sin(Math.PI * go) }]
      }),
      [after + 70, { ...THROUGH_POSE, nearHand: [3, 11] }], [after + 180, { ...THROUGH_POSE, shift: 4, lean: 2.5, down: 1.6, nearHand: [6, 9] }], [after + 290, { shift: 1.5, lean: 0.8, down: 0.5, nearFoot: 18, nearLift: 2.5 }], [after + 370, { nearFoot: 15 }], [after + 450, {}]]
  })()
  const ATTACK_KEYS = [...idleLead(), [240, idleHow(240)], ...stoppedKeys(BLOWS[0], { nearFoot: 17, nearLift: 2 }), ...stoppedKeys(BLOWS[1]), ...stoppedKeys(BLOWS[2]), ...stoppedKeys(BLOWS[3]), ...lastKeys]
  const ATTACK_DONE = moves("_attack", ATTACK_KEYS)

// He throws his hands up as the other draws back and braces; each blow pushes him back and he leans into it again, a little less each time
  const pushed = (how, by) => ({ ...how, lean: how.lean - by, shift: how.shift - by * 0.5, nearHand: [how.nearHand[0] - by * 0.35, how.nearHand[1] + by * 0.1], farHand: [how.farHand[0] - by * 0.35, how.farHand[1] + by * 0.1] })
  const BRACES = [{ lean: 1.5, shift: 0.5, down: 1.5, nearHand: [10.5, -3.5], farHand: [9.5, -1], farFoot: 7, nearFoot: 17 },
    { lean: 1, shift: 0, down: 1.7, nearHand: [10.3, -3], farHand: [9.3, -0.8], farFoot: 7, nearFoot: 16.5 },
    { lean: 0.5, shift: -0.5, down: 2, nearHand: [10, -2.6], farHand: [9, -0.5], farFoot: 6.5, nearFoot: 16 },
    { lean: 0, shift: -1, down: 2.2, nearHand: [9.8, -2.2], farHand: [8.8, 0], farFoot: 6, nearFoot: 16 },
    { lean: -1.5, shift: -2, down: 2.6, nearHand: [9.2, -1.6], farHand: [8.2, 0.5], farFoot: 5, nearFoot: 15 }]
  const fromUp = (t) => t - SHIELD_AT
  const braceKeys = (h, i, by) => [[fromUp(h), BRACES[i]], [fromUp(h) + 40, pushed(BRACES[i], by)], [fromUp(h) + 120, pushed({ ...BRACES[i + 1] }, by * 0.7)], [fromUp(h) + 280, BRACES[i + 1]]]
  const fell = fromUp(REACHES)
  const GUARD_KEYS = [[0, idleHow(SHIELD_AT)], [80, { lean: -1, shift: -0.5, down: 0.8, nearHand: [5, 3], farHand: [3, 6], nearFoot: 16, nearLift: 1.5 }], [160, { ...BRACES[0], lean: 2.5, shift: 1 }], [260, BRACES[0]],
    ...braceKeys(H1, 0, 2.5), ...braceKeys(H2, 1, 3), ...braceKeys(H3, 2, 3.5), ...braceKeys(H4, 3, 8.5),
    [fell, BRACES[4]], [fell + 40, { lean: -9, shift: -4, down: 2.4, nearHand: [10, -6], farHand: [8.5, -4.5], farFoot: 3.5, farLift: 2, nearFoot: 14.5 }], [fell + 100, { lean: -12, shift: -6, down: 1.6, nearHand: [10.5, -7], farHand: [9, -5], farFoot: 1, farLift: 1.5, nearFoot: 13 }], [fell + 200, { lean: -11, shift: -6.5, down: 2, nearHand: [9, -4], farHand: [7, -2], farFoot: 0, nearFoot: 12 }],
    [fell + 340, { lean: -1, shift: -6, down: 3.8, chest: 0.5, nearHand: [7, 5], farHand: [3, 8], farFoot: 0, nearFoot: 12 }], [fell + 520, { lean: 5.5, shift: -5, down: 4.6, chest: 1, nearHand: [5, 10], farHand: [-3, 10.5], farFoot: 0, nearFoot: 12 }], [fell + 700, { lean: 5, shift: -4.4, down: 4.2, chest: 1, nearHand: [5, 10.5], farHand: [-3, 10.5], farFoot: 0, nearFoot: 12 }],
    [fell + 860, { lean: 3, shift: -3, down: 2.8, farFoot: 3, farLift: 2.5, nearFoot: 12 }], [fell + 980, { lean: 1.5, shift: -2, down: 1.6, farFoot: 7, nearFoot: 12 }], [fell + 1100, { shift: -1, down: 0.8, nearFoot: 14, nearLift: 1 }], [fell + 1200, {}]]
  const GUARD_DONE = moves("_guard", GUARD_KEYS, { face: -1, chestFirst: true })
  const guardPose = motion(GUARD_KEYS, { face: -1, chestFirst: true })
  const TOTAL = Math.max(ATTACK_DONE, SHIELD_AT + GUARD_DONE) + 160
  const CHEST = inRoomAt(TARGET, chestOf(guardPose(fromUp(REACHES))))

  const ROOT3 = Math.sqrt(3)
  const hexOf = (ux, uy) => {
    const [q, r] = [((ROOT3 / 3) * ux - uy / 3) / HEX, ((2 / 3) * uy) / HEX]
    let [a, b, c] = [Math.round(q), Math.round(r), Math.round(-q - r)]
    const [da, db, dc] = [Math.abs(a - q), Math.abs(b - r), Math.abs(c + q + r)]
    if (da > db && da > dc) a = -b - c
    else if (db > dc) b = -a - c
    const [dx, dy] = [ux - HEX * ROOT3 * (a + b / 2), uy - HEX * 1.5 * b]
    return { name: `${a},${b}`, ux: HEX * ROOT3 * (a + b / 2), uy: HEX * 1.5 * b, edge: (HEX * ROOT3) / 2 - Math.max(Math.abs(dx), Math.abs(dx / 2 + (dy * ROOT3) / 2), Math.abs(dx / 2 - (dy * ROOT3) / 2)) }
  }
  const CELLS = (() => {
    const found = new Map()
    for (let y = FLOOR - RY; y <= FLOOR; y++) for (let x = CX - RX; x <= CX + RX; x++) {
      const [nx, ny] = [(x - CX) / RX, (y - FLOOR) / RY]
      if (nx * nx + ny * ny > 1) continue
      const [ux, uy] = surfaceOf(x, y)
      const h = hexOf(ux, uy)
      if (!found.has(h.name)) found.set(h.name, { ux: h.ux, uy: h.uy, px: [] })
      found.get(h.name).px.push({ x, y, line: h.edge < 0.85, edge: nx * nx + ny * ny > 0.82 })
    }
    return [...found.values()].map((cell, id) => ({ ...cell, id, cx: cell.px.reduce((sum, p) => sum + p.x, 0) / cell.px.length, cy: cell.px.reduce((sum, p) => sum + p.y, 0) / cell.px.length }))
  })()
  const RIM = Array.from({ length: 361 }, (_, i) => {
    const a = ((180 + i / 2) * Math.PI) / 180
    const [ux, uy] = surfaceOf(CX + RX * Math.cos(a), FLOOR + RY * Math.sin(a))
    return { deg: 180 + i / 2, a, ux, uy }
  })
  const distance = (a, b) => Math.hypot(a.ux - b.ux, a.uy - b.uy)

  // When a place on the dome comes up, in a wave from his hand, and when it goes, in a wave from where the last blow struck
  const HAND = (() => {
    const [ux, uy] = surfaceOf(...inRoomAt(TARGET, guardPose(160).near.hand))
    return { ux, uy }
  })()
  const upAt = (place) => SHIELD_AT + 60 + distance(place, HAND) / 0.22
  const goneAt = (place) => H5 + 40 + distance(place, LAST) * 2.4
  const FORMED = Math.ceil(Math.max(...CELLS.map(upAt), ...RIM.map(upAt)) / 40) * 40
  const FIRST = SHIELD_AT + 80
  // What the blows have left: plates dead round the fourth, more flickering out as it wears
  const worn = (t) => (t < H3 ? 0 : t < H4 ? 0.05 : 0.2)
  const deadForGood = (cell) => distance(cell, BLOWS[3]) < 14 && hash(cell.id, 7) < 0.55
  const dead = (cell, t) => t >= H4 && deadForGood(cell)
  const flickers = (cell, t) => hash(cell.id, Math.floor(t / 80)) < worn(t)
  // How lit a plate is: as it comes up, as a band of light goes over it, and as the ripple of each blow goes through it
  const chargeOf = (place, t) => {
    let c = 0.8 * Math.exp(-(t - upAt(place)) / 90) + 0.26 * Math.exp(-(((place.ux + 0.4 * place.uy - ((t * 0.12) % 110) + 40) / 8) ** 2))
    for (const s of BLOWS) {
      const age = t - s.hit
      if (age < 0) continue
      const d = distance(place, s)
      c += s.power * Math.exp(-(((d - 0.16 * age) / 7) ** 2)) * Math.exp(-age / 260) + 1.1 * s.power * Math.exp(-d / 9) * Math.exp(-age / 90)
    }
    return c
  }

  // A film that lets the room through, thicker towards the edge and on the lines between its plates; and the far side of its ring on the floor
  const FLOOR_FILM = []
  for (let y = FLOOR + 1; y <= FLOOR + FLAT; y++) for (let x = CX - RX; x <= CX + RX; x++) {
    if (((x - CX) / RX) ** 2 + ((y - FLOOR) / FLAT) ** 2 > 1) continue
    const [ux, uy] = surfaceOf(x, FLOOR)
    FLOOR_FILM.push({ x, y, ux, uy })
  }
  fx("shield_back", { ...BOX, ms: [FIRST, ...times((FORMED - FIRST) / 40, 40), H3 - FORMED, ...times(5, 80), 40, ...times(7, 80), ...times(7, 40)] }, (c) => {
    const t = c.t
    if (t < FIRST) return
    const pen = canvas()
    for (const p of FLOOR_FILM) if (t >= upAt(p) && t < goneAt(p)) pen.px(p.x, p.y, "y")
    for (const cell of CELLS) {
      if (t < upAt(cell) || t >= goneAt(cell) || dead(cell, t) || flickers(cell, t)) continue
      for (const p of cell.px) pen.px(p.x, p.y, p.edge || p.line ? "z" : "y")
    }
    for (let deg = 180; deg < 360; deg += 1.5) {
      const a = (deg * Math.PI) / 180
      const place = RIM[Math.round((deg - 180) * 2)]
      if (t >= upAt(place) && t < goneAt(place)) pen.px(Math.round(CX + RX * Math.cos(a)), Math.round(FLOOR + FLAT * Math.sin(a)), "m")
    }
    pen.done(c)
  })
  const FILM = { mix: "#8fd6ff", steps: { y: 0.08, z: 0.2 }, by: { "12345678qrRLgCwtujmnopyzkMS": { gain: 0 } } }

  // The cracks of the fourth blow: uneven lines out from it, over the plates
  const CRACKS = [[-150, 20], [-95, 26], [-40, 30], [10, 34], [55, 26], [105, 22], [160, 14]].map(([deg, long], i) => {
    const [dx, dy] = dirOf(deg)
    return jag(BLOWS[3].point, [BLOWS[3].point[0] + dx * long, BLOWS[3].point[1] + dy * long], 60 + i, 0.2, 3)
  })
  // In front of him: the edge and floor ring, the lit plates, the cracks; a blow dents the edge for a moment
  fx("shield_front", { ...BOX, ms: [FIRST, ...times((H5 + 280 - FIRST) / 40, 40)] }, (c) => {
    const t = c.t
    if (t < FIRST) return
    const pen = canvas()
    for (const cell of CELLS) {
      if (t < upAt(cell) || t >= goneAt(cell) || dead(cell, t) || flickers(cell, t)) continue
      const lit = chargeOf(cell, t)
      const white = t >= goneAt(cell) - 60
      if (lit < 0.2 && !white) continue
      const key = white || lit > 0.8 ? "p" : lit > 0.45 ? "o" : "n"
      for (const p of cell.px) if (p.line) pen.px(p.x, p.y, key)
      if (white) for (const p of cell.px) if (!p.line) pen.px(p.x, p.y, "o")
    }
    const near = t < H3 ? "o" : t < H4 || Math.floor(t / 80) % 2 ? "n" : "m"
    for (const p of RIM) {
      if (t < upAt(p) || t >= goneAt(p)) continue
      if (worn(t) && hash(Math.floor(p.deg / 7), Math.floor(t / 80)) < worn(t)) continue
      let dent = 0
      for (const s of BLOWS) {
        const age = t - s.hit
        if (age >= 0 && age < 360) dent += 0.14 * s.power * Math.exp(-(((p.deg - s.deg) / 16) ** 2)) * Math.exp(-age / 90) * Math.cos(age / 60)
      }
      const [x, y] = [CX + (RX - 0.5) * Math.cos(p.a) * (1 - dent), FLOOR + (RY - 0.5) * Math.sin(p.a) * (1 - dent)]
      const lit = chargeOf(p, t)
      pen.px(Math.round(x), Math.round(y), lit > 0.5 ? "p" : near)
      pen.px(Math.round(x + Math.cos(p.a)), Math.round(y + Math.sin(p.a)), lit > 0.5 ? "o" : t < H3 ? "n" : "m")
    }
    for (let deg = 0; deg < 180; deg += 1) {
      const a = (deg * Math.PI) / 180
      const place = RIM[deg < 90 ? 360 : 0]
      if (t < upAt(place) || t >= goneAt(place)) continue
      pen.px(Math.round(CX + RX * Math.cos(a)), Math.round(FLOOR + FLAT * Math.sin(a)), near)
    }
    if (t >= H4 && t < H5 + 40) {
      const grown = seg(t, H4, H4 + 120)
      const bright = Math.floor(t / 40) % 2 ? "p" : "o"
      for (const line of CRACKS) {
        const cells = along(line)
        cells.slice(0, Math.ceil(cells.length * grown)).forEach(([x, y]) => {
          if (!inDome(x, y, 0.96)) return
          pen.px(x + 1, y, "j")
          pen.px(x, y, bright)
        })
      }
    }
    pen.done(c)
  })

  // The plates of the dome, engine shards: each from its cell when it goes, away from the blow and out from the middle, tumbling and bouncing; darker, melting at the end
  const PLATE = { n: 1, gravity: 340, floor: [83, 91], bounce: 0.32, life: [620, 1040], fade: 0.7, draw: "shard", corners: [3, 6], size: [[1.2, 3.2], [0.3, 0.6]], spin: [230, 920], tumble: [1, 3], keys: "onnmmjj", lit: "poonnmm" }
  const PLATES = CELLS.filter((cell) => cell.px.length >= 12 && !deadForGood(cell)).map((cell, i) => {
    const [dx, dy] = [cell.cx - LAST.point[0], cell.cy - LAST.point[1]]
    const d = Math.max(1, Math.hypot(dx, dy))
    const push = 0.02 + 0.1 * Math.exp(-d / 26)
    const out = (dx / d) * push + (cell.cx - CX) * 0.0042 + (hash(i, 11) - 0.5) * 0.03
    const vx = out < 0 ? out * 0.6 : out
    const vy = (dy / d) * push + (cell.cy - FLOOR + 20) * 0.0024 - 0.03 - hash(i, 12) * 0.04
    return burst({ ...PLATE, seed: 300 + i, at: goneAt(cell), from: [cell.cx, cell.cy], angle: (Math.atan2(vy, vx) * 180) / Math.PI, speed: Math.hypot(vx, vy) * 1000 })
  })
  // a track of their own, drawn under the blows, that keeps off their heads (avoid in the scene) so no plate lies on a face; the blows don't
  fx("hit_plates", { ...BOX, ms: times(END / 40, 40) }, ...PLATES)

  // The arc a blow leaves: a px from when the tip passed it, hottest at the outer edge and just behind the tip; ends flat where the dome stopped it
  const MARKS = [0.1, 0.18, 0.3, 0.5, 0.76, 1.08, 1.42]
  const arcs = (name, blows, smear, after = 0) => fx(name, { ...BOX, ms: times((blows[blows.length - 1].gone + after) / 40, 40) }, (c) => {
    const pen = canvas()
    for (const s of blows) {
      if (c.t < s.at || c.t >= s.gone) continue
      for (const q of s.cells) {
        const age = c.t - s.at - q.passed
        const left = 1 - age / LIFE
        if (age < 0 || left <= 0) continue
        const width = 0.42 * (0.25 + 0.75 * q.p) * left ** 0.7 * Math.min(1, (age + 8) / 26) * Math.min(1, 0.08 + (1 - q.p) / 0.16)
        const across = (1.02 - q.r) / width
        if (across < 1) {
          const h = (1.5 - 1.05 * across) * (0.3 + 0.9 * left) + 0.55 * (smooth(q.r * 26, q.p * 3, 1) - 0.5) * (1.2 - left)
          let n = 0
          while (n < 7 && h > MARKS[n]) n++
          if (n) pen.px(q.x, q.y, "qrRLgCw"[n - 1])
        } else if (smear && across < 1.9 && left > 0.2) pen.px(q.x, q.y, left > 0.6 ? "u" : "t")
      }
    }
    pen.done(c)
  })
  arcs("swing_far", BLOWS.filter((s) => s.hand === "farHand"), false, 40)
  arcs("swing_near", BLOWS.filter((s) => s.hand === "nearHand"), true)
  const SMEAR = { mix: "#16121c", steps: { t: 0.16, u: 0.34 }, by: { "12345678qrRLgCwtujmnopyz": { gain: 0 } } }

  // A blow on the dome: a core and spikes going back out, along its normal
  const BACK = [[0, 13], [-34, 8], [30, 9], [-68, 6], [62, 6]]
  const struck = (pen, s, t) => {
    const age = t - s.hit
    if (age < 0 || age >= 170) return
    const [x, y] = s.point
    const normal = (Math.atan2(Math.sin((s.deg * Math.PI) / 180) / RY, Math.cos((s.deg * Math.PI) / 180) / RX) * 180) / Math.PI
    const u = age / 170
    const size = s.power * out(u * 3.2) * (1 - seg(u, 0.4, 1))
    for (const [deg, long] of BACK) spike(pen, x, y, normal + deg, Math.round(long * size), "wCgL")
    const core = (1 - seg(u, 0, 0.55)) * 5.5 * s.power
    if (core > 0.7) {
      discOn(pen, x, y, core, "o")
      discOn(pen, x, y, core * 0.7, "w")
    }
  }
  const reached = (pen, t) => {
    const age = t - REACHES
    if (age < 0 || age >= 190) return
    const [x, y] = CHEST
    const u = age / 190
    const size = out(u * 3.2) * (1 - seg(u, 0.4, 1))
    for (const [deg, long] of [[-20, 16], [24, 13], [70, 7], [150, 9], [204, 7], [264, 8]]) spike(pen, x, y, deg, Math.round(long * size), "wCgL")
    const core = (1 - seg(u, 0, 0.5)) * 6
    if (core > 0.7) {
      discOn(pen, x, y, core, "g")
      discOn(pen, x, y, core * 0.7, "w")
    }
  }
  const SHAKE = [{ amp: 2, ms: 120 }, { amp: 2, ms: 120 }, { amp: 2, ms: 160 }, { amp: 3, ms: 240 }, { amp: 4, ms: 320 }]
  fx("hit_fx", { ...BOX, ms: times(END / 40, 40), hits: [...HITS.map((h, i) => ({ frame: h / 40, freeze: FREEZE[i], shake: SHAKE[i] })), { frame: REACHES / 40, freeze: 40, shake: { amp: 3, ms: 200 } }] }, (c) => {
    const pen = canvas()
    for (const s of BLOWS) struck(pen, s, c.t)
    reached(pen, c.t)
    pen.done(c)
  })
  // what the blows throw, after them, as a track of their own that keeps off their heads; the dome's last crumbs among them
  fx("hit_sparks", { ...BOX, ms: times(END / 40, 40) },
    ...BLOWS.flatMap((s, i) => [
      burst({ seed: 42 + i * 4, n: Math.round(12 * s.power), at: s.hit, from: s.point, spread: [1, 2], angle: [120, 250], speed: [60, 140], drag: 3, life: [120, 260], draw: "streak", keys: "wCgLR", fade: 0.5 }),
      burst({ seed: 43 + i * 4, n: Math.round(7 * s.power), at: s.hit + 40, from: s.point, spread: [1, 3], angle: [130, 300], speed: [30, 80], gravity: 200, floor: 85, bounce: 0.3, life: [240, 420], draw: "dot", keys: "ponm", fade: 0.6 }),
    ]),
    burst({ seed: 71, n: 26, at: H5 + 40, from: LAST.point, spread: [2, 12], angle: [-175, 20], speed: [50, 170], gravity: 320, floor: 85, bounce: 0.35, life: [300, 620], draw: "dot", keys: "ponm", fade: 0.6 }),
    burst({ seed: 70, n: 8, at: REACHES, from: CHEST, spread: [1, 3], angle: [-58, 52], speed: [60, 120], drag: 4, life: [100, 240], draw: "streak", keys: "wCgLR", fade: 0.5 }))

  // A cold light from each blow on the dome, the last the strongest, off between them
  fx("hit_light", { ...BOX, ms: [H1, ...HITS.slice(0, -1).flatMap((h, i) => [...times(6, 40), HITS[i + 1] - h - 240]), ...times(11, 40)] }, (c) => {
    const lights = []
    for (const s of BLOWS) {
      const age = c.t - s.hit
      const until = s.i === 4 ? 440 : 240
      if (age >= 0 && age < until) lights.push([...s.point, (s.i === 4 ? 1.25 : 0.8 * s.power) * Math.exp(-age / 110) * (1 - seg(age, until - 120, until)), s.i === 4 ? 96 : 56])
    }
    if (!lights.length) return
    c.lights(lights, { ...FEW_STEPS, falloff: 1.3 })
  })

  anim("shield", { ...STAGE, tracks: ["room", { asset: "shield_back", ...SPOT, veil: FILM },
    { asset: "_idle_left", ...TARGET, until: SHIELD_AT }, { asset: "_guard", ...TARGET, at: SHIELD_AT, until: SHIELD_AT + GUARD_DONE }, { asset: "_idle_left", ...TARGET, at: SHIELD_AT + GUARD_DONE, until: TOTAL },
    { asset: "_guard", ...TARGET, at: SHIELD_AT, show: [REACHES, REACHES + 80], as: [["w", 40], ["R", 40]] },
    { asset: "swing_far", ...SPOT }, { asset: "_attack", ...ATTACKER, until: ATTACK_DONE }, { asset: "_idle", ...ATTACKER, at: ATTACK_DONE, until: TOTAL },
    { asset: "shield_front", ...SPOT }, { asset: "hit_light", ...SPOT, veil: fewLightOf("#a8dcff", "12345678qrRLgCwtujmnopyz") }, { asset: "swing_near", ...SPOT, veil: SMEAR }, { asset: "hit_plates", ...SPOT, avoid: { head: 6 } }, { asset: "hit_fx", ...SPOT }, { asset: "hit_sparks", ...SPOT, avoid: { head: 6 } }] })
}
