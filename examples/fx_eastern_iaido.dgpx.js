// A flash draw: he is past the other man in one instant, leaving a white line across the room; the room holds still, petals
// hanging, until he sheathes the blade; at the click the cut opens in ink through the other man, ink spats back, a gust carries
// the petals away and he drops to his knees. On the paper room.
format(1)
include("eastern_kit.dgpx.js")
pal({ w: "#eef2f8", m: "#4a5262", y: "#b8862a", h: "#2a2434", e: "#3b2724", E: "#6a4436" }) // the sword: blade, its dark edge, guard, hilt, sheath and its edge
pal({ P: "#fad2dc", R: "#ef9fb4" }) // plum petals, pale
pal({ x: "#000000", X: "#000000" }) // the room held still (veil steps)
pal({ c: "#fbf7ec", a: "#d6cebe" }) // the cut while the room is held: the paper's own white where the grey is cut open, and its glow

const START = { x: 40, y: 84 }
const END = { x: 134, y: 84 }
const TARGET = { x: 96, y: 84 }

// The timing: at DRAW he is past; the room holds still until CLICK; at CLICK the cut opens
const LEAD = 240
const THUMB = 840
const DRAW = 1020
const HOLD = 300 // he stays down in the lunge, the blade out
const CLICK = DRAW + 960
// the cut, rising a little across the room through the other man's middle
const CUT = { from: [46, 68], to: [126, 61] } // ending behind him: on to his blade, it went through his head as he held the lunge
const cutY = (x) => CUT.from[1] + ((CUT.to[1] - CUT.from[1]) * (x - CUT.from[0])) / (CUT.to[0] - CUT.from[0])
const CUT_DEG = (Math.atan2(CUT.to[1] - CUT.from[1], CUT.to[0] - CUT.from[0]) * 180) / Math.PI

{
  // Where his parts are, in the room, for a pose `how` of a man placed at `at` and facing right
  const hipOf = (at, how) => {
    const h = { ...STANDING, ...how }
    return [at.x + h.shift, at.y - 15 + h.down]
  }
  // The sheath at his far hip: its mouth just ahead of his hip, going back and down; the way out of it
  const SHEATH = { mouth: [3, -1], back: [-12, 4.5] }
  const AXIS = (() => {
    const d = Math.hypot(...SHEATH.back)
    return [-SHEATH.back[0] / d, -SHEATH.back[1] / d]
  })()
  const mouthOf = (at, how) => {
    const [x, y] = hipOf(at, how)
    return [x + SHEATH.mouth[0], y + SHEATH.mouth[1]]
  }
  // a hand, from its shoulder, that reaches toward a point of the room as far as an arm goes
  const toward = (at, how, point, near = true) => reachToward(shoulderOf(at, how, near), point, 11.8, true)
  const onHilt = (at, how) => {
    const [mx, my] = mouthOf(at, how)
    return { ...how, nearHand: toward(at, how, [mx + AXIS[0] * 2.5, my + AXIS[1] * 2.5]), farHand: toward(at, how, [mx - AXIS[0], my - AXIS[1]], false) }
  }

  // He sinks into a low stance, takes the hilt and pushes the guard out
  const CROUCH = { down: 4, lean: 2.5, shift: -1, nearFoot: 19, farFoot: 4 }
  const STANCE_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [460, onHilt(START, { down: 2, lean: 1.5, shift: -0.5, nearFoot: 17, farFoot: 6 })], [620, onHilt(START, CROUCH)],
    [THUMB, onHilt(START, { ...CROUCH, down: 4.3 })], [DRAW - 60, onHilt(START, { ...CROUCH, down: 4.5, lean: 3 })]]
  const STANCE_DONE = moves("_stance", STANCE_KEYS, { step: 30 })
  const stanceAt = motion(STANCE_KEYS)

  // Past him: low in a lunge, blade out; held, then he rises, slides the blade home and stands. On its own clock, from DRAW
  const LUNGE = { down: 5, lean: 4, shift: 2, nearFoot: 23, farFoot: 1, nearHand: [10.5, -2.5] }
  const RISEN = { down: 3.5, lean: 2, shift: 1.5, nearFoot: 21, farFoot: 3 }
  const withSheath = (how) => {
    const [mx, my] = mouthOf(END, how)
    return { ...how, farHand: toward(END, how, [mx - AXIS[0], my - AXIS[1]], false) }
  }
  // the near hand `left` px out along the way out of the sheath: the blade that long out of it
  const sliding = (how, left) => {
    const [mx, my] = mouthOf(END, how)
    return { ...withSheath(how), nearHand: toward(END, how, [mx + AXIS[0] * left, my + AXIS[1] * left]) }
  }
  const AFTER_KEYS = [[0, withSheath(LUNGE)], [HOLD, withSheath(LUNGE)], [HOLD + 200, sliding(RISEN, 15)], [HOLD + 420, sliding({ ...RISEN, down: 3 }, 9)],
    [CLICK - DRAW, sliding({ ...RISEN, down: 2.5, lean: 1.5 }, 2.5)], [CLICK - DRAW + 200, sliding({ down: 1.5, lean: 0.8, shift: 0.8, nearFoot: 19, farFoot: 5 }, 2.5)],
    [CLICK - DRAW + 420, onHilt(END, { down: 0.8, nearFoot: 17, farFoot: 7 })], [CLICK - DRAW + 700, onHilt(END, { down: 0.3, nearFoot: 16, farFoot: 8 })], [CLICK - DRAW + 900, {}]]
  const AFTER_DONE = moves("_after", AFTER_KEYS, { step: 30 })
  const afterAt = motion(AFTER_KEYS)
  // his pose and where he is, at a time of the scene
  const BACK_TO_IDLE = DRAW + AFTER_DONE
  const swordsman = (t) => {
    if (t < DRAW) return { at: START, pose: stanceAt(t) }
    return { at: END, pose: afterAt(t - DRAW) }
  }

  // The other man: held still from DRAW until the cut opens; then he flashes, jolts back, drops to his knees and gets up
  const STILL = idleHow(DRAW)
  const TARGET_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [DRAW - 80, idleHow(DRAW - 80)], [DRAW, STILL], [CLICK, STILL],
    [CLICK + 40, { lean: -3, shift: -1, down: 1.5, nearHand: [7, 3], farHand: [5, 4] }],
    [CLICK + 200, { lean: 3.5, shift: 0.5, down: 5, chest: 1, nearHand: [5, 9], farHand: [2, 10], farFoot: 5, nearFoot: 15 }],
    [CLICK + 700, { lean: 4, shift: 0.5, down: 5.2, chest: 1.2, nearHand: [5, 9.5], farHand: [2, 10.5], farFoot: 5, nearFoot: 15 }],
    [CLICK + 940, { lean: 1.5, down: 2.5, nearHand: [6, 9], farFoot: 7 }], [CLICK + 1140, {}]]
  const TARGET_DONE = moves("_cut", TARGET_KEYS, { step: 30, chestFirst: true, face: -1 })

  // The sword: the sheath, the hilt, and the blade when out; while it slides home only what is out of the sheath shows
  const swordOn = (pen, t, man = swordsman(t)) => {
    const { at, pose } = man
    if (t === null) t = CLICK + 9999
    const hip = inRoomAt(at, pose.hip)
    const mouth = [hip[0] + SHEATH.mouth[0], hip[1] + SHEATH.mouth[1]]
    const end = [mouth[0] + SHEATH.back[0], mouth[1] + SHEATH.back[1]]
    const hand = inRoomAt(at, pose.near.hand)
    const line = (a, b, key) => {
      for (const [x, y] of along([a, b])) pen.px(x, y, key)
    }
    line(mouth, end, "e")
    line([mouth[0], mouth[1] + 1], [end[0], end[1] + 1], "E")
    const after = t - DRAW
    let dir = AXIS
    let blade = 0
    if (t >= DRAW && after < HOLD + 120) {
      dir = dirOf(-24)
      blade = 15
    } else if (t >= DRAW && t < CLICK) {
      const d = Math.hypot(mouth[0] - hand[0], mouth[1] - hand[1])
      dir = [(mouth[0] - hand[0]) / d, (mouth[1] - hand[1]) / d]
      blade = Math.min(15, d - 1)
    }
    // the guard pushed out of the sheath a px by his thumb, a sliver of blade showing
    const pushed = t >= THUMB && t < DRAW ? 1 : 0
    const guard = blade > 0 ? hand : [mouth[0] + AXIS[0] * (1 + pushed), mouth[1] + AXIS[1] * (1 + pushed)]
    if (blade > 0) {
      const tip = [guard[0] + dir[0] * blade, guard[1] + dir[1] * blade]
      line([guard[0], guard[1] + 1], [tip[0], tip[1] + 1], "m")
      line(guard, tip, "w")
    } else if (pushed) {
      const [gx, gy] = [Math.round(mouth[0] + AXIS[0] * 0.6), Math.round(mouth[1] + AXIS[1] * 0.6)]
      pen.px(gx, gy, "w")
      if (t < THUMB + 60) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, -2]]) pen.px(gx + dx, gy + dy, "m")
    }
    const back = blade > 0 ? [-dir[0], -dir[1]] : AXIS
    const hilt = blade > 0 ? [guard[0] + back[0] * 4, guard[1] + back[1] * 4] : [guard[0] + AXIS[0] * 4, guard[1] + AXIS[1] * 4]
    line(guard, hilt, "h")
    const across = [-dir[1], dir[0]]
    for (const s of [-1, 1]) pen.px(Math.round(guard[0] + across[0] * s), Math.round(guard[1] + across[1] * s), "y")
  }
  // drawn over him so the sheath and hilt show against his lines; it is his, worn to the end, looping with his Idle frame for
  // frame
  fx("sword", { ...BOX, figure: true, ms: times(BACK_TO_IDLE / 30, 30), next: "sword_idle" }, (c) => {
    const pen = canvas()
    swordOn(pen, c.t)
    pen.done(c)
  })
  // the sheath moves only with his hip, a px up and down with his breath: frames that draw it alike are one
  const IDLE_FRAMES = held(IDLE_MS, 80, (t) => posed(idleHow(t)), true)
  const SHEATH_FRAMES = IDLE_FRAMES.reduce((all, f) => {
    const last = all[all.length - 1]
    if (last && last.hip[1] === f.pose.hip[1] && last.hip[0] === f.pose.hip[0]) last.ms += f.ms
    else all.push({ hip: f.pose.hip, pose: f.pose, ms: f.ms })
    return all
  }, [])
  if (SHEATH_FRAMES.length > 1 && SHEATH_FRAMES[0].hip[1] === SHEATH_FRAMES[SHEATH_FRAMES.length - 1].hip[1]) SHEATH_FRAMES[0].ms += SHEATH_FRAMES.pop().ms
  fx("sword_idle", { ...BOX, figure: true, loop: true, ms: SHEATH_FRAMES.map((f) => f.ms) }, (c) => {
    const pen = canvas()
    swordOn(pen, null, { at: END, pose: SHEATH_FRAMES[c.frame].pose })
    pen.done(c)
  })
  const TOTAL = Math.max(BACK_TO_IDLE, TARGET_DONE, CLICK + 900) + 120

  // The cut left across the room at DRAW: white with cold light either side, then one thin line while the room is held; at CLICK
  // the ink stroke (cut_ink) replaces it
  const CUT_PTS = along([CUT.from, CUT.to])
  const AT_HIM = TARGET.x - 1
  // held, the slit ends well short of his blade, in dots, and its shadow is only left of the other man
  const LINE_END = 116
  fx("cut_line", { ...BOX, ms: times((CLICK + 60 - DRAW) / 30, 30) }, (c) => {
    const t = DRAW + c.t
    const pen = canvas()
    if (t < CLICK) {
      const flash = c.t < 90 ? 3 - Math.floor(c.t / 30) : 0
      const glow = c.t < 240 || t >= CLICK - 120
      CUT_PTS.forEach(([x, y], i) => {
        const s = i / (CUT_PTS.length - 1)
        if (Math.abs(x - AT_HIM) < 6) return
        const end = Math.min(s, 1 - s)
        if (end < 0.06 && i % 2) return
        const half = flash * Math.sin(Math.PI * s) ** 0.6
        const rows = Math.round(half)
        if (flash) for (let k = -rows; k <= rows; k++) pen.px(x, y + k, Math.abs(k) <= half * 0.45 ? "c" : "a")
        const top = flash ? 0 : end > 0.2 && x < LINE_END - 8 ? 1 : 0
        if (!flash && x > LINE_END - 4 && (x > LINE_END || i % 2)) return
        for (let k = 0; k <= top; k++) pen.px(x, y - k, "c")
        if (end < 0.06) return
        if (glow && end > 0.1 && (flash || x < LINE_END - 4)) pen.px(x, y - Math.max(rows, top) - 1, "a")
        if (end > 0.14 && (flash || (x < AT_HIM - 8 && hash(Math.floor(i / 4), 5) > 0.3))) pen.px(x, y + rows + 1, end > 0.24 ? "G" : "H")
      })
    } else {
      const age = t - CLICK
      const half = 6.5 * (1 - seg(age, 30, 60) * 0.3)
      const thick = 2.6 * (1 - 0.4 * seg(age, 0, 60))
      const [dx, dy] = dirOf(CUT_DEG)
      for (let s = -half; s <= half; s += 0.5) {
        const w = thick * Math.sqrt(Math.max(0, 1 - (s / half) ** 2))
        for (let k = -Math.ceil(w); k <= Math.ceil(w); k++) {
          const across = Math.abs(k) / Math.max(0.5, w)
          if (across > 1) continue
          pen.px(Math.round(AT_HIM + dx * s - dy * k), Math.round(cutY(AT_HIM) + dy * s + dx * k), across < 0.8 ? "p" : "Q")
        }
      }
    }
    pen.done(c)
  })

  // The cut opened, in ink, from CLICK: one stroke across the room, widest on the other man, pointed just past him, trailing off
  // behind in dry streaks; a paler stroke and a pale pool; then it dries away
  const STROKE_FROM = 108 // its point, just past him
  const STROKE_TO = 44 // the end of its tail, where the swordsman drew
  const STROKE = pathOf(Array.from({ length: 41 }, (_, i) => {
    const x = STROKE_FROM + (STROKE_TO - STROKE_FROM) * (i / 40)
    return [x, cutY(x) - 1.2 * Math.sin((Math.PI * i) / 40)]
  }))
  const WIDEST = (STROKE_FROM - AT_HIM) / (STROKE_FROM - STROKE_TO)
  const STROKE_WIDE = (s) => (s < WIDEST ? 5 * soft(s / WIDEST) : 5 * (1 - (s - WIDEST) / (1 - WIDEST)) ** 0.7)
  const POINT = [AT_HIM, Math.round(cutY(AT_HIM))]
  const POOL_EDGE = edgeOf(23, 0.3)
  const INK_MS = 600
  // Drops off it: blobs and fine spray, back from him and low, out of the cut at once; they fall, spot the floor and dry away
  const FROM_BACK = [AT_HIM - 6, POINT[1]]
  const DROP = { at: 0, from: FROM_BACK, spread: [1, 2], drag: 1.2, gravity: 520, floor: [84, 90], draw: "density", keys: "JGK", marks: [0.2, 0.45, 0.75], rough: 0.12, fade: 0.55 }
  // His knees hitting the floor: the palest dust either way and a ring of wash on the floor under him
  const KNEES = 210 // ms after CLICK: his knees reach the floor at CLICK + 200
  // the ring in a few dry arcs, [from, to, rows], two rows in the middle of the near ones
  const RING_ARCS = [[18, 70, 2], [112, 168, 2], [196, 236, 1], [300, 340, 1]]
  // The gust torn out of the cut: wind lines past the other man's shoulder, bending up round the swordsman, behind both men in
  // one pen with the pool
  // [where it starts, where it bends toward, where it would end, where it stops (x), ms late, tone, width]
  const WIND = [[[AT_HIM + 12, 57], [122, 50], [150, 24], 150, 0, 2, 2.2], [[AT_HIM + 14, 61], [124, 55], [150, 28], 128, 30, 3, 2.2],
    [[AT_HIM + 14, 62], [124, 60], [152, 42], AT_HIM + 28, 0, 2, 1.6], [[AT_HIM + 17, 66], [124, 65], [152, 52], AT_HIM + 26, 0, 3, 1.6],
    [[AT_HIM + 15, 70], [122, 70], [150, 62], AT_HIM + 20, 15, 3, 1.4]]
    .map(([a, b, c, stop, late, tone, width]) => {
      const pts = []
      for (let i = 0; i <= 40; i++) {
        const p = quadAt([a, b, c], i / 40)
        if (p[0] > stop) break
        pts.push(p)
      }
      return { path: pathOf(pts), late, tone, wide: brushWidth(0.8, width, 0.72) }
    })
  const gustOn = (pen, t) => {
    WIND.forEach(({ path, late, tone, wide }, i) => {
      const u = t - 30 - late
      if (u < 0 || u >= 330) return
      const head = 0.3 + 0.7 * seg(u, 0, 50)
      brushOn(pen, path, { wide, head, from: seg(u, 100, 310) * 0.92, point: head < 1 ? "head" : "from", dry: 0.6, age: seg(u, 140, 310) * 0.7, seed: 44 + i, tone })
    })
  }
  // All of it one asset, on one veil (three veils at once lay on each other's keys, more than a file can have)
  fx("cut_ink", { ...BOX, ms: times(22, 30) },
    burst({ ...DROP, seed: 51, n: 2, angle: [-176, -162], speed: [100, 140], life: [520, 640], size: [3.4, 2.4], flat: 0.8 }),
    burst({ ...DROP, seed: 53, n: 8, angle: [-180, -152], speed: [90, 190], life: [400, 620], size: [1.6, 1.1] }),
    burst({ seed: 54, n: 12, at: 0, from: FROM_BACK, spread: [1, 1], angle: [-180, -150], speed: [110, 220], drag: 2, gravity: 420, life: [180, 360], draw: "dot", keys: "KDG", fade: 0.5 }),
    burst({ seed: 61, n: 8, at: KNEES, from: [TARGET.x - 1, 83], spread: [6, 1], angle: [-175, -5], speed: [25, 70], drag: 3, gravity: -6, life: [180, 320], draw: "puff", size: [1, 2], keys: "JQQ" }),
    (c) => {
      const f = seg(c.t, KNEES, KNEES + 360)
      if (f <= 0 || f >= 1) return
      const pen = inkPen()
      pen.onFloor(85)
      const rx = 5 + 22 * out(f)
      const key = f < 0.17 ? "G" : f < 0.4 ? "H" : f < 0.7 ? "J" : "Q"
      for (const [d0, d1, rows] of RING_ARCS) {
        for (let deg = d0; deg <= d1; deg += 1.5) {
          if (hash(Math.floor(deg / 9), 17) < 0.6 * f) continue
          const mid = 1 - Math.abs((2 * deg - d0 - d1) / (d1 - d0))
          const [dx, dy] = dirOf(deg)
          const [x, y] = [TARGET.x - 1 + dx * rx, 85 + dy * rx * 0.24]
          pen.px(x, y, key)
          if (rows > 1 && mid > 0.35) pen.px(x, y + 1, key)
        }
      }
      pen.done(c)
    },
    (c) => {
      if (c.t >= INK_MS) return
      const pen = inkPen()
      const age = seg(c.t, 30, INK_MS - 30)
      const fade = Math.floor(seg(c.t, 90, 390) * 4)
      if (fade < 4) {
        const r = 4 + 8 * out(seg(c.t, 0, 150))
        for (let b = -24; b <= 24; b++) {
          for (let a = -40; a <= 40; a++) {
            const d = blotDepth(a * 0.5, b * 1.5, r, POOL_EDGE)
            if (d < 1) pen.px(POINT[0] + a, POINT[1] + b, paler(d < 0.3 ? "G" : d < 0.6 ? "H" : d < 0.85 ? "J" : "Q", fade))
          }
        }
      }
      const from = c.t < 60 ? 0 : WIDEST + (11 + 0.07 * (c.t - 60)) / (STROKE_FROM - STROKE_TO)
      const tone = c.t < 60 ? 0 : c.t < 150 ? 1 : 2
      brushOn(pen, STROKE, { wide: (s) => STROKE_WIDE(s) * 1.5, from, point: "from", dry: 0.45, age, along: 0.35, seed: 17, tone: 3 + tone, shift: -1.4 })
      brushOn(pen, STROKE, { wide: STROKE_WIDE, from, point: "from", dry: 0.5, age, along: 0.35, bleed: 2 * seg(c.t, 30, 210) * (1 - seg(age, 0, 0.35)), seed: 15, tone })
      gustOn(pen, c.t)
      pen.done(c)
    })

  // The rush past: his stance left as a cold shade, lines of the rush along the cut, dust kicked back where he went from and
  // ahead where he slid in
  fx("rush", { ...BOX, ms: times(300 / 30, 30) },
    burst({ seed: 11, n: 6, at: 0, from: [START.x - 2, 83], spread: [3, 1], angle: [-170, -150], speed: [30, 80], drag: 3, gravity: -6, life: [160, 280], draw: "puff", size: [1, 2], keys: "JQQ" }),
    burst({ seed: 12, n: 7, at: 0, from: [END.x + 8, 83], spread: [4, 1], angle: [-30, -5], speed: [30, 90], drag: 3, gravity: -6, life: [180, 300], draw: "puff", size: [1, 2], keys: "JQQ" }),
    (c) => {
      if (c.t >= 150) return
      const pen = canvas()
      const u = c.t / 150
      for (let n = 0; n < 9; n++) {
        const off = (rand(n, 1) - 0.5) * 22
        const x0 = CUT.from[0] + 8 + rand(n, 2) * 50
        const long = (14 + rand(n, 3) * 30) * (1 - u)
        for (let s = 0; s < long; s++) {
          const x = x0 + s + u * 20
          pen.px(Math.round(x), Math.round(cutY(x) + off), s > long * 0.6 ? "J" : "H")
        }
      }
      pen.done(c)
    })

  // Plum petals drifting down, turning; they hang while the room is held, then the gust tears them away along the cut, the nearer
  // the sooner
  const heldTime = (t) => (t < DRAW ? t : t < CLICK ? DRAW : DRAW + (t - CLICK))
  // While the room is still none hangs on either man or on the line
  const CLEAR = [[TARGET.x - 12, 26, TARGET.x + 12, 87], [END.x - 4, 32, END.x + 24, 87]] // over his head too
  const clear = ([x, y]) => !CLEAR.some(([x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1) && !(x > CUT.from[0] - 8 && x < CUT.to[0] + 4 && Math.abs(y - cutY(x)) < 6)
  const PETALS = Array.from({ length: 16 }, (_, i) => {
    const p = { x: 4 + rand(i, 11) * 150, y: -12 + rand(i, 12) * 62, vx: 8 + rand(i, 13) * 8, vy: 14 + rand(i, 14) * 8, phase: rand(i, 15) * 6.3, i }
    const at = (q) => [q.x + (q.vx * DRAW) / 1000 + 3 * Math.sin(DRAW / 300 + q.phase), q.y + (q.vy * DRAW) / 1000]
    for (let k = 0; k < 12 && !clear(at(p)); k++) p.y -= 5
    return p
  })
  const SHAPES = [["PR", "RP"], ["PRP"], ["P", "R", "P"], ["RP", "PR"]]
  fx("petals", { ...BOX, ms: times((CLICK + 900) / 30, 30) }, (c) => {
    const pen = canvas()
    const tau = heldTime(c.t)
    const gust = c.t < CLICK ? 0 : 1 - Math.exp(-(c.t - CLICK) / 260)
    const [gx, gy] = dirOf(CUT_DEG - 8)
    for (const p of PETALS) {
      let x = p.x + (p.vx * tau) / 1000 + 3 * Math.sin(tau / 300 + p.phase)
      let y = p.y + (p.vy * tau) / 1000
      if (gust > 0) {
        const near = Math.exp(-Math.abs(y - cutY(x)) / 18)
        const push = gust * (210 + 120 * near) * (0.7 + 0.3 * rand(p.i, 16))
        x += gx * push
        y += gy * push - 6 * gust * near - 0.8 * Math.max(0, x - (END.x - 24)) * near
      }
      if (c.t >= CLICK && x > CLEAR[0][0] && x < CLEAR[0][2] && y > CLEAR[0][1] && y < CLEAR[0][3]) continue
      const shape = SHAPES[Math.floor(tau / 120 + p.phase) % SHAPES.length]
      shape.forEach((row, b) => [...row].forEach((key, a) => key !== "." && pen.px(Math.round(x) + a, Math.round(y) + b, key)))
    }
    pen.done(c)
  })

  // The opening: the click's hit, and dust along the floor under him (the gust is in cut_ink, behind both men)
  fx("opening", { ...BOX, ms: times(600 / 30, 30), hits: [{ frame: 0, freeze: 80, shake: { amp: 2, ms: 200 } }] },
    burst({ seed: 22, n: 8, at: 0, from: [TARGET.x, 84], spread: [6, 1], angle: [-20, 0], speed: [40, 110], drag: 3, gravity: -4, life: [200, 360], draw: "puff", size: [1, 2], keys: "JQQ" }))

  // The room held still: everything but the men, the sword, the cut and the petals goes darker from DRAW until CLICK
  const STILL_KEYS = "kMSwmyheEPRKDGHJQ"
  // The wall only, at once to its full step: a grey floor or lighter first step would show as a bright band in the GIF's shake
  // margin
  fx("held", { ...BOX, ms: [...times((CLICK - DRAW - 30) / 30, 30), 30] }, (c) => {
    const key = c.t >= CLICK - DRAW - 30 ? "x" : "X"
    c.rect(0, 0, 160, 96, key)
    if (c.t >= CLICK - DRAW - 30) c.fade(0.8)
  })
  const HELD = { mix: "#4e4840", steps: { x: 0.2, X: 0.36 }, by: { [STILL_KEYS + "on"]: { gain: 0 } } }


  anim("iaido", { ...STAGE, tracks: ["paper",
    { asset: "cut_ink", ...SPOT, at: CLICK, veil: WASH },
    { asset: "_cut", ...TARGET, until: TARGET_DONE }, { asset: "_idle_left", ...TARGET, at: TARGET_DONE, until: TOTAL },
    { asset: "_cut", ...TARGET, show: [CLICK, CLICK + 90], as: [["K", 60], ["DHJ", 30]] },
    { asset: "_stance", ...START, until: DRAW },
    { asset: "_stance", ...START, show: [DRAW, DRAW + 120], as: [["H", 60], ["J", 60]], fade: 0.5 },
    { asset: "_after", x: 70, y: 84, at: DRAW, show: [DRAW, DRAW + 60], as: "J", fade: 0.5 },
    { asset: "_after", x: 102, y: 84, at: DRAW, show: [DRAW, DRAW + 90], as: [["H", 60], ["J", 30]], fade: 0.5 },
    { asset: "_after", ...END, at: DRAW, until: DRAW + AFTER_DONE }, { asset: "_idle", ...END, at: DRAW + AFTER_DONE, until: TOTAL },
    { asset: "sword", ...SPOT, until: BACK_TO_IDLE }, { asset: "sword_idle", ...SPOT, at: BACK_TO_IDLE, until: TOTAL },
    { asset: "held", ...SPOT, at: DRAW, until: CLICK, veil: HELD },
    { asset: "petals", ...SPOT },
    { asset: "rush", ...SPOT, at: DRAW }, { asset: "cut_line", ...SPOT, at: DRAW }, { asset: "opening", ...SPOT, at: CLICK },
  ] })
}
