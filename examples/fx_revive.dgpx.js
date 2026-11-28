// A resurrection: a fallen stickman is lit by a column of warm light; he rises, hangs, bursts light out of his chest and stands.
// Gold to white.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ w: "#ffffff" })
pal({ A: "#5a380c", B: "#8e5a12", C: "#c48a22", D: "#eab446", E: "#fcd87e", F: "#fff1c6" }) // the effect, dark gold to white
const STEP = 40
const DESCEND = 320 // the column starts down
const DOWN = 1600 // it has reached the floor
const OPEN = 1000 // the circle opens
const LIFT = 1200 // his chest lifts off the floor, his heels dragging
const RAISED = 1800 // his chest is highest, his head tipped back
const SWING = 1960 // his legs swing down ahead of him and he turns upright
const UPRIGHT = 2700 // he hangs, his head bowed, his toes off the floor
const GATHER = 3360 // light streams into his chest
const BURST = 3720 // he is whole again
const OPEN_FROM = 3560 // he straightens and opens his arms, through the burst
const OPEN_TO = 3960
const RECEDE = 4000 // the column draws back up
const GONE = 5160 // it is gone
const SETTLE = 4320 // he comes down onto his feet
const STAND = 4620 // his feet are down
const IDLE_AT = 5280 // he breathes on his own
const END = 6400
{
  const RAMP = "ABCDEFw"
  // posed() unrounded from a fixed point of him (waist at rest), so he can be turned whole and rounded once; upright at [80.5,
  // 62.5] it draws as posed() does
  const ANCHOR = [12.5, 18.5]
  // hang: { nod, legs, arch, point }: head and feet turned (degrees), waist pushed forward (px), toes turned down (degrees), far
  // shoulder moved onto his spine (px)
  const bodyOf = (how, hang) => {
    const { down, shift, chest, lean, farHand, nearHand, farFoot, nearFoot, farLift, nearLift, nearSide = 1 } = { ...STANDING, ...how }
    const hip = [12 + shift, 25 + down]
    const neck = [hip[0] + 1 + lean, hip[1] - Math.sqrt(Math.max(1, 169 - lean * lean)) + chest]
    const arm = (shoulder, [dx, dy], side = 1) => {
      const hand = [shoulder[0] + dx, shoulder[1] + dy]
      return { shoulder, elbow: bend(shoulder, hand, 6, 6, side), hand }
    }
    const leg = (x, lift) => {
      const [ax, ay] = turn([x - hip[0], 37 - lift - hip[1]], [0, 0], hang.legs)
      const [tx, ty] = turn(turn([3, 1], [0, 0], hang.point), [0, 0], hang.legs)
      const ankle = [hip[0] + ax, hip[1] + ay]
      return { knee: bend(hip, ankle, 6.5, 6.5, -1), ankle, toe: [ankle[0] + tx, ankle[1] + ty] }
    }
    const [hx, hy] = turn([1, -5], [0, 0], hang.nod)
    return { hip, waist: [(hip[0] + neck[0]) / 2 + hang.arch, (hip[1] + neck[1]) / 2], neck, head: [neck[0] + hx, neck[1] + hy],
      far: { ...arm([neck[0] - 1 + hang.inner, neck[1] + 2], farHand), ...leg(farFoot, farLift) }, near: { ...arm([neck[0] + 1, neck[1] + 2], nearHand, nearSide), ...leg(nearFoot, nearLift) } }
  }
  // turned deg round the anchor [x, y] (-90 lays him on his back, head to the left), raised to keep his feet over row lowest,
  // whole px
  function placed(body, deg, x, y, lowest = 99) {
    const [co, si] = dirOf(deg)
    const at = ([a, b]) => [x + (a - ANCHOR[0]) * co - (b - ANCHOR[1]) * si, y + (a - ANCHOR[0]) * si + (b - ANCHOR[1]) * co]
    const under = Math.max(...["far", "near"].flatMap((s) => [at(body[s].ankle)[1], at(body[s].toe)[1]]))
    const up = Math.max(0, under - lowest)
    return mapPose(body, (p) => [Math.round(at(p)[0]), Math.round(at(p)[1] - up)])
  }

  // He lies limp, chest lifting first; his legs swing down and he rises, hangs upright, opens his arms at the burst, then comes
  // down onto his feet
  const LIMP = { down: 0.3, lean: -1, farHand: [-0.5, 11.5], nearHand: [1, 11.5], farFoot: 11.5, nearFoot: 13 }
  // the far hand along his spine, behind it (lean -1: the spine straight down from the neck); the near hand hanging from his
  // shoulder
  const RAISE = { down: 0.3, lean: -1, farHand: [3.6, 11.4], nearHand: [-8.7, 1.2], farFoot: 11.5, nearFoot: 13 }
  const SWUNG = { down: 0.4, lean: -1, farHand: [1, 11.9], nearHand: [-6, 9.5], farFoot: 11.5, nearFoot: 13.5, farLift: 3.4, nearLift: 4 }
  const TURNING = { down: 0.1, lean: 0.8, farHand: [0, 11.8], nearHand: [-1, 11.5], farFoot: 11, nearFoot: 13.5, farLift: 2, nearLift: 2.4 }
  // the arms hang off his body as fx_souls' sagging man's
  const BOWED = { down: -0.4, lean: 4.4, chest: 0.6, farHand: [5.6, 10], nearHand: [5, 10], farFoot: 10.5, nearFoot: 13.5, farLift: 0.4, nearLift: 0.2 }
  const DRAWN = { down: 1.4, lean: 3, chest: 0.8, farHand: [5.6, 10], nearHand: [5, 10], farFoot: 8, nearFoot: 15.5 }
  const OPENED = { down: -0.8, shift: 0.6, lean: -2.4, chest: -0.6, farHand: [-9.6, -6.8], nearHand: [9.8, -6.6], farFoot: 8, nearFoot: 15.5 }
  const howAt = curve([[0, LIMP], [LIFT, LIMP], [RAISED, RAISE], [SWING, RAISE], [SWING + 160, { ...RAISE, nearHand: [-7.6, 2.7], farLift: 1.6, nearLift: 2 }],
    [SWING + 320, SWUNG], [SWING + 560, TURNING],
    // settling into the hang over 320 ms
    [UPRIGHT - 60, { down: 0, lean: 2.4, chest: 0.25, farHand: [3.6, 11.4], nearHand: [3, 11.4], farFoot: 10.8, nearFoot: 13.5, farLift: 1.4, nearLift: 1.6 }],
    [UPRIGHT + 140, BOWED],
    // from drawn in to open over 400 ms, eased, through the burst
    [GATHER, { ...BOWED, down: -0.2, lean: 4 }],
    [OPEN_FROM, { ...DRAWN, down: 0.91, chest: 0.74, lean: 3.56, farFoot: 8.8, nearFoot: 14.9, farLift: 0.13, nearLift: 0.06 }],
    [(OPEN_FROM + OPEN_TO) / 2, { down: 0.3, shift: 0.3, lean: 0.3, chest: 0.1, farHand: [-8.6, 7.8], nearHand: [11.2, 2.9], farFoot: 8, nearFoot: 15.5 }],
    [OPEN_TO, OPENED],
    [BURST + 400, { ...OPENED, down: -0.6, lean: -1.8, chest: -0.4, farHand: [-9.9, -6.2], nearHand: [10.1, -6] }],
    // the near hand swings down by his side first, eased; the far one goes up behind his head and comes out in front at his chin
    // (farPass)
    [BURST + 540, { down: -0.4, shift: 0.5, lean: -1.4, chest: -0.3, farFoot: 8, nearFoot: 15.3, farHand: [-2.6, -9.4], nearHand: [10.2, 2.6] }],
    [BURST + 640, { down: -0.15, shift: 0.45, lean: -0.9, chest: -0.1, farFoot: 8, nearFoot: 15.1, farHand: [5.4, -2.6], nearHand: [6.4, 8.4] }],
    [BURST + 700, { down: 0, shift: 0.4, lean: -0.6, farHand: [6.2, 2], nearHand: [4.2, 9.8] }],
    [BURST + 800, { down: 0.3, shift: 0.3, lean: -0.3, farHand: [6.8, 7.6], nearHand: [3.2, 10.6] }],
    [BURST + 870, { down: 0.5, shift: 0.25, farHand: [7.4, 8.6], nearHand: [3, 10.8] }],
    [BURST + 940, { down: 0.6, shift: 0.2, farHand: [7, 8.8], nearHand: [2.4, 11.3] }],
    [BURST + 1000, { down: 0.5, shift: 0.15, farHand: [3.6, 11.3], nearHand: [4.6, 10.5] }],
    [BURST + 1050, { down: 0.45, shift: 0.14, farHand: [-2.6, 11.8], nearHand: [5, 10.3] }],
    [BURST + 1180, { down: 0.3, shift: 0.1, farHand: [-5.2, 10.6], nearHand: [5.8, 10] }], [IDLE_AT, idleHow(0)]])
  const [HANG_Y, POINT] = [50, 40] // his waist while he hangs, his toes turned down
  // how far he is turned and where his waist is: lying, swinging down, upright 12.5 px up (toes 4 px over the floor line), down
  // after the burst
  const turnAt = keysCurve([[0, [-90, 77.5, 80.5]], [LIFT, [-90, 77.5, 80.5]], [RAISED, [-96, 78.5, 72.5]], [SWING, [-94, 78.6, 72]],
    [SWING + 320, [-32, 79.6, 65]], [SWING + 560, [-12, 80.2, 56]], [UPRIGHT + 140, [0, 80.5, HANG_Y]], [SETTLE, [0, 80.5, HANG_Y]], [STAND, [0, 80.5, 62.5]]])
  // head, legs, waist and toes through the rise, hang and burst
  const hangAt = keysCurve([[0, [0, 0, 0, 0, 0]], [LIFT, [0, 0, 0, 0, 0]], [RAISED, [-30, 40, 2.5, 0, 0]], [SWING, [-33, 42, 2.5, 0, 0]],
    [SWING + 320, [-30, 30, 1.5, 20, 0]], [SWING + 560, [-6, 14, 0.6, 40, 1]], [UPRIGHT, [24, 0, 0, POINT, 1]], [OPEN_FROM + 40, [26, 0, 0, POINT, 1]], [OPEN_TO - 40, [-6, 0, 0, POINT, 1]],
    [SETTLE, [0, 0, 0, POINT, 1]], [STAND, [0, 0, 0, 0, 1]], [IDLE_AT, [0, 0, 0, 0, 0]]])
  // a hand by angle (degrees) and reach, through keys [ms, [deg, reach]], so that it swings round its shoulder
  const swingOf = (keys) => {
    const path = keysCurve(keys)
    return (t) => {
      const [deg, reach] = path(t)
      const [co, si] = dirOf(deg)
      return [co * reach, si * reach]
    }
  }
  // through the burst both hands' ends keep showing beside the star
  const farOpen = swingOf([[3720, [120.1, 11.58]], [3760, [143, 11.61]], [3800, [166, 11.65]], [3840, [181, 11.69]], [3880, [195, 11.72]],
    [3920, [207, 11.75]], [OPEN_TO, [215.3, 11.76]]])
  // after the burst the far hand swings round its shoulder, passes behind his head (hidden 4240-4320: a far hand can't clear it)
  // and comes out in front at his chin
  const farPass = swingOf([[BURST + 400, [-147.9, 11.68]], [BURST + 440, [-141, 11.6]], [BURST + 480, [-134, 11.5]], [BURST + 520, [-127, 11.4]],
    [BURST + 560, [-108, 10.4]], [BURST + 600, [-62, 7.6]], [BURST + 680, [3.8, 6.01]], [BURST + 800, [48.2, 10.2]]])
  const nearOpen = swingOf([[3720, [25.8, 11.49]], [3760, [14.5, 11.57]], [3800, [4.5, 11.63]], [3840, [-1, 11.7]], [3880, [-5, 11.75]],
    [3920, [-11, 11.78]], [3960, [-19, 11.8]], [4000, [-26, 11.8]], [4040, [-30.5, 11.79]], [4080, [-32.1, 11.78]]])
  // the lowest row his ankles and toes may reach: heels on the floor while they drag, off it as his legs swing down
  const lowestAt = (t) => (t >= SETTLE ? 99 : 81.5 - 3.5 * soft((t - SWING) / 280))
  const poseAt = (t) => {
    const [deg, x, y] = turnAt(t)
    const [nod, legs, arch, point, inner] = hangAt(t)
    const how = t >= IDLE_AT ? idleHow(t - IDLE_AT) : fromNumbers(howAt(t))
    if (t > BURST && t < OPEN_TO) how.farHand = farOpen(t)
    if (t > BURST && t < 4080) how.nearHand = nearOpen(t)
    if (t > BURST + 400 && t < BURST + 800) how.farHand = farPass(t)
    return placed(bodyOf(how, { nod, legs, arch, point, inner }), deg, x, y, lowestAt(t))
  }
  // as man(), but the arm order changes: under his head while he rises, over his body while he hangs, under it while the far hand
  // swings back
  const underUntil = SWING + 320
  const FRONT = [SWING + 560, BURST - STEP]
  const HALF = [BURST + 760, BURST + 800]
  const BEHIND = [BURST + 800, BURST + 1180]
  const TIP = [BURST + 1030, BURST + 1070]
  const within = (t, [a, b]) => t >= a && t < b
  const orderOf = (t) => (t < underUntil ? "under" : within(t, FRONT) ? "front" : within(t, HALF) ? "half" : within(t, TIP) ? "tip" : within(t, BEHIND) ? "behind" : "")
  // the far arm is drawn behind his head only when its hand is 2 px clear of the head's outline or over half its forearm is out;
  // else a stub would read as an ear
  const onHead = ([hx, hy], x, y) => (x - hx) ** 2 + (y - hy) ** 2 <= 42
  const farHidden = (pose) => {
    const cells = new Map()
    for (const [x, y] of along([pose.far.elbow, pose.far.hand])) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) < 4) cells.set(x + dx + "," + (y + dy), [x + dx, y + dy])
    const out = [...cells.values()].filter(([x, y]) => !onHead(pose.head, x, y)).length / cells.size
    const clear = Math.hypot(pose.far.hand[0] - pose.head[0], pose.far.hand[1] - pose.head[1]) >= 10
    return !clear && out <= 0.5
  }
  function drawMan(c, pose, under) {
    if (!under) return man(c, pose)
    const lines = linesOf(pose)
    if (under === "front") {
      for (const k of [1, 2]) stroke(c, lines[k][0], lines[k][1])
      c.circ(pose.head[0], pose.head[1], 6, "k")
      c.circ(pose.head[0], pose.head[1], 5, "S")
      for (const k of [3, 0, 4]) stroke(c, lines[k][0], lines[k][1])
      return
    }
    if (under === "nofar") {
      for (const k of [1, 2]) stroke(c, lines[k][0], lines[k][1])
      c.circ(pose.head[0], pose.head[1], 6, "k")
      c.circ(pose.head[0], pose.head[1], 5, "S")
      for (const k of [3, 4]) stroke(c, lines[k][0], lines[k][1])
      return
    }
    if (under === "half") {
      for (const k of [0, 1]) stroke(c, lines[k][0], lines[k][1])
      stroke(c, along([pose.near.shoulder, pose.near.elbow]), "S")
      stroke(c, lines[2][0], lines[2][1])
      c.circ(pose.head[0], pose.head[1], 6, "k")
      c.circ(pose.head[0], pose.head[1], 5, "S")
      stroke(c, lines[3][0], lines[3][1])
      return stroke(c, along([pose.near.elbow, pose.near.hand]), "S")
    }
    if (under === "behind" || under === "tip") {
      for (const k of [0, 1, 4, 2]) stroke(c, lines[k][0], lines[k][1])
      c.circ(pose.head[0], pose.head[1], 6, "k")
      c.circ(pose.head[0], pose.head[1], 5, "S")
      stroke(c, lines[3][0], lines[3][1])
      if (under === "tip") stroke(c, along([pose.far.elbow, pose.far.hand]).slice(-3), "M")
      return
    }
    for (const k of [0, 1, 2, 4]) stroke(c, lines[k][0], lines[k][1])
    c.circ(pose.head[0], pose.head[1], 6, "k")
    c.circ(pose.head[0], pose.head[1], 5, "S")
    stroke(c, lines[3][0], lines[3][1])
  }
  // what a pose draws, to tell poses apart (two poses can round to one drawing)
  const drawnOf = (pose, under) => {
    const grid = new Array(160 * 96).fill(0)
    const rect = (x, y, w, h, key) => {
      for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) grid[b * 160 + a] = key
    }
    drawMan({ rect, circ: () => {} }, pose, under)
    return grid.join("") + pose.head + under
  }
  const MAN_FRAMES = []
  for (let t = 0; t < END; t += STEP) {
    const pose = poseAt(t)
    const under = t > BURST + 400 && t < BURST + 800 && !orderOf(t) && farHidden(pose) ? "nofar" : orderOf(t)
    const said = drawnOf(pose, under)
    const last = MAN_FRAMES[MAN_FRAMES.length - 1]
    if (last && last.said === said) last.ms += STEP
    else MAN_FRAMES.push({ pose, under, said, ms: STEP })
  }
  anim("rv_man", { ...BOX, loop: false, figure: true }, ...MAN_FRAMES.map(({ pose, under, ms }) => frame({ ms }, (c) => drawMan(c, pose, under))))
  // his chest, and the burst's middle over his neck so his head is in the white
  const CHEST = [81, 48]
  const CORE = [81, 43]
  // while light streams in, the core is over his neck as he is then, a little forward
  const gatherAt = (t) => {
    const { neck } = poseAt(t)
    return [Math.round(neck[0] + 1), Math.round(neck[1] - 1)]
  }
  // the white core with no ring round it, a second circle up over his head
  function coreOn(c, cr, [x, y], up) {
    if (cr < 0.6) return
    c.circ(x, y, cr, "w")
    if (cr >= 2) c.circ(x, y - up, Math.round(cr * 0.8), "w")
  }
  // his head's top while he hangs, until the column draws back
  let HEAD_TOP = 96
  for (let t = UPRIGHT; t < RECEDE; t += STEP) HEAD_TOP = Math.min(HEAD_TOP, poseAt(t).head[1] - 6)

  // The circle on the floor: open arcs that grow out and turn slowly, an inner set turning the other way; at the burst a wave
  // runs out, then they shorten to nothing
  const R = 32
  function arcsOn(c, rx, ry, arcs, key, deep) {
    for (const [from, span] of arcs) {
      if (span < 2) continue
      const n = Math.max(2, Math.ceil((span / 360) * 2 * Math.PI * rx))
      for (let s = 0; s <= n; s++) {
        const a = ((from + (span * s) / n) * Math.PI) / 180
        const x = Math.round(80 + rx * Math.cos(a))
        const y = Math.round(85 + ry * Math.sin(a))
        c.px(x, y, key)
        if (deep && Math.sin(a) > 0.2) c.px(x, y + 1, key)
      }
    }
  }
  function headsOn(c, rx, ry, arcs, key) {
    for (const [from, span] of arcs) {
      const a = ((from + span) * Math.PI) / 180
      c.px(Math.round(80 + rx * Math.cos(a)), Math.round(85 + ry * Math.sin(a)), key)
    }
  }
  function circle(c) {
    const t = c.t
    if (t < OPEN) return
    c.onFloor(85)
    const grow = out((t - OPEN) / 480)
    const left = 1 - seg01((t - RECEDE) / 720)
    if (left > 0) {
      const r = R * grow
      const span = (16 + 46 * grow) * left
      const turn = t * 0.012
      const outer = [0, 90, 180, 270].map((d, i) => [d + turn + 9 * i, span * (i % 2 ? 0.86 : 1)])
      arcsOn(c, r, r * 0.21, outer, left > 0.6 ? "E" : left > 0.3 ? "D" : "C", true)
      if (left > 0.5) headsOn(c, r, r * 0.21, outer, "F")
      const inner = [30, 150, 270].map((d) => [d - t * 0.02, (10 + 30 * grow) * left])
      arcsOn(c, r * 0.66, r * 0.66 * 0.21, inner, left > 0.6 ? "D" : left > 0.3 ? "C" : "B", false)
    }
    const u = seg01((t - BURST) / 480)
    if (u > 0 && u < 1) {
      const r = R + 21 * out(u)
      arcsOn(c, r, Math.min(8, r * 0.21), [[305 + 20 * u, 260 - 40 * u]], u < 0.25 ? "F" : u < 0.5 ? "E" : u < 0.75 ? "D" : "C", u < 0.6)
    }
  }
  // Motes that rise through the column, swaying, some twinkling; more early, none born after the column goes
  const MOTES = Array.from({ length: 84 }, (_, i) => ({
    born: OPEN + 120 + (RECEDE + 300 - OPEN - 120) * hash(i, 1) ** 1.25,
    life: 1100 + 900 * hash(i, 2),
    x: 80 + (hash(i, 3) - 0.5) * 48,
    y: 84 + 4 * hash(i, 4),
    speed: 0.022 + 0.03 * hash(i, 5),
    sway: 6.28 * hash(i, 6),
    big: hash(i, 7) < 0.35,
    near: hash(i, 8) < 0.5,
  }))
  function motes(c, near) {
    const t = c.t
    for (let i = 0; i < MOTES.length; i++) {
      const m = MOTES[i]
      if (m.near !== near) continue
      const age = t - m.born
      const u = age / m.life
      if (u <= 0 || u >= 1) continue
      const x = Math.round(m.x + 1.6 * Math.sin(m.sway + age * 0.004))
      const y = Math.round(m.y - m.speed * age)
      if (y < 2) continue
      const key = u < 0.5 ? "E" : u < 0.8 ? "D" : "C"
      c.px(x, y, key)
      if (m.big && u < 0.75 && hash(i, Math.floor(t / 120)) < 0.6) {
        c.px(x - 1, y, "D")
        c.px(x + 1, y, "D")
        c.px(x, y - 1, "D")
        c.px(x, y + 1, "D")
        c.px(x, y, "F")
      }
    }
  }
  // Light streaming into his chest before the burst: streaks from the sides and below, faster and longer as they near, and a
  // white core swelling there
  const IN_ANGLES = [-40, -12, 18, 48, 78, 108, 138, 168, 198, 222]
  const IN_LIFE = 300
  function gather(c) {
    const t = c.t
    if (t < GATHER || t >= BURST) return
    const [cx, cy] = gatherAt(t)
    const [sx, sy] = [cx, cy + 4]
    IN_ANGLES.forEach((deg, i) => {
      const [dx, dy] = dirOf(deg)
      for (let born = GATHER - IN_LIFE * 0.4 + 130 * hash(i, 3); born < BURST - 240; born += 120) {
        const u = (t - born) / IN_LIFE
        if (u <= 0 || u >= 1) continue
        const r = 4 + 26 * (1 - u) ** 1.6
        const long = 3 + 6 * u
        for (let s = Math.round(long); s >= 0; s--) {
          const rr = r + s
          c.px(Math.round(sx + dx * rr), Math.round(sy + dy * rr), "FEDC"[Math.min(3, Math.floor((s / (long + 1)) * 4))])
        }
      }
    })
    const g = seg(t, GATHER, BURST)
    coreOn(c, 1 + 2.6 * g, [cx, cy], 3)
    c.px(cx, cy, "w")
  }
  const FX_END = RECEDE + 2360 // the last mote is born by RECEDE + 300 and lives 2000 ms at most
  fx("rv_fx", { ...BOX, ms: [OPEN, ...times((FX_END - OPEN) / STEP, STEP)] },
    behind({ above: 85 }, (c) => circle(c)),
    behind((c) => motes(c, false)),
    (c) => { motes(c, true); gather(c) })

  // The burst out of his chest: seven gold wedges, white down the middle, none on his opening arms' lines, a white core shrinking
  // to a cross and a dot
  const WEDGES = [[-62, 24], [-16, 28], [40, 18], [88, 13], [138, 22], [194, 16], [-114, 20]]
  const SIZES = [0.9, 1, 0.94, 0.86, 0.77, 0.67, 0.57, 0.47, 0.38, 0.3, 0.22]
  function wedgeOn(c, deg, long, pass, wide) {
    const [dx, dy] = dirOf(deg)
    for (let s = 0; s <= long; s++) {
      const w = Math.max(1, Math.round(wide * (1 - s / long) + 0.4))
      const [x, y] = [Math.round(CORE[0] + dx * s), Math.round(CORE[1] + dy * s)]
      if (pass === 0) c.rect(x - Math.floor(w / 2), y - Math.floor(w / 2), w, w, "D")
      else if (w > 2) c.rect(x - Math.floor((w - 2) / 2), y - Math.floor((w - 2) / 2), w - 2, w - 2, s < long * 0.5 ? "w" : "F")
    }
  }
  function burstAt(c) {
    const k = Math.round((c.t - BURST) / STEP)
    if (k < 0 || k >= SIZES.length) return
    const s = SIZES[k]
    const cr = 5 * s
    const left = k === 0 ? 0.75 : seg01((s - 0.22) / 0.78)
    if (left > 0.25) for (let pass = 0; pass < 2; pass++) for (const [deg, long] of WEDGES) wedgeOn(c, deg, Math.round(long * left), pass, Math.min(7, 1.5 * cr))
    if (cr >= 2) return coreOn(c, cr, CORE, Math.round(4 * s))
    const [x, y] = CORE
    const key = cr >= 1.7 ? "w" : "F"
    if (cr >= 1.4) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) c.px(x + a, y + b, key)
    else c.px(x, y, key)
  }
  const BURST_END = BURST + 1400
  fx("rv_burst", { ...BOX, ms: [BURST, ...times((BURST_END - BURST) / STEP, STEP)] },
    (c) => burstAt(c),
    burst({ seed: 61, n: 18, at: BURST, from: CORE, spread: [3, 3], angle: [-165, -15], speed: [50, 130], drag: 2.5, gravity: -20, life: [380, 760], draw: "cross", keys: "FEDC" }),
    burst({ seed: 67, n: 16, at: BURST + STEP, from: CORE, spread: [8, 4], angle: [-150, -30], speed: [14, 40], drag: 1, gravity: -30, life: [700, 1200], draw: "dot", keys: "FEDC" }))

  // The light: a soft column with standing strands, the floor lit round the circle, a glow at his chest; shapes worked out once,
  // power by frame
  const COL_X = Array.from({ length: 160 }, (_, x) => {
    const u = Math.abs(x - 80) / 26
    return u < 1 ? (1 - u * u) ** 1.4 + 0.55 * Math.max(0, 1 - (Math.abs(x - 80) / 10) ** 2) ** 1.5 : 0
  })
  const FLOOR = Array.from({ length: 160 * 96 }, (_, k) => {
    const [x, y] = [k % 160, Math.floor(k / 160)]
    return y < 79 ? 0 : Math.max(0, 1 - Math.hypot((x - 80) / 38, (y - 85) / 8))
  })
  const NEAR_CHEST = Array.from({ length: 160 * 96 }, (_, k) => Math.max(0, 1 - Math.hypot((k % 160) - CORE[0], Math.floor(k / 160) - CORE[1]) / 16) ** 1.5)
  const bottomAt = (t) => (t < RECEDE ? -4 + 100 * soft((t - DESCEND) / (DOWN - DESCEND)) : 96 - 116 * soft((t - RECEDE) / (GONE - RECEDE)))
  function lightAt(t) {
    const bottom = bottomAt(t)
    const surge = t >= BURST ? 0.3 * Math.exp(-(t - BURST) / 220) : 0
    const power = 0.66 * soft((t - DESCEND) / 600) * (1 - 0.35 * soft((t - RECEDE) / (GONE - RECEDE))) * (1 + 0.04 * Math.sin(t * 0.011)) + surge
    const lit = 0.55 * soft((t - OPEN) / 400) * (1 - soft((t - RECEDE) / 720)) + surge
    const drawn = t >= GATHER && t < BURST + 200 ? 0.45 * seg(t, GATHER, BURST) * (t < BURST ? 1 : 1 - (t - BURST) / 200) : 0
    const strands = COL_X.map((v, x) => (v ? v * (0.7 + 0.5 * noise(x / 3.5, t / 3200, 6, 3)) : 0))
    return { bottom, power, lit, drawn, strands }
  }
  // the kit's glowing() worked out in place, a row at a time, with the dither's nudges made once
  const NUDGE = ORDER.map((o) => ((o + 0.5) / 16 - 0.5) * 0.12)
  // it changes on every frame, while it only stands and shimmers too, as he moves on every frame
  const LIGHT_MS = [DESCEND, ...times((GONE + STEP - DESCEND) / STEP, STEP)]
  const [PAD_L, PAD_R] = [".".repeat(55 - 42), ".".repeat(119 - 106)]
  fx("rv_light", { ...BOX, ms: LIGHT_MS }, (c) => {
    if (c.t < DESCEND || c.t >= GONE) return
    const { bottom, power, lit, drawn, strands } = lightAt(c.t)
    const [x0, x1] = [42, 119]
    const rows = []
    const full = []
    for (let y = 0; y < 96; y++) {
      const fall = power * seg01((bottom - y) / 20)
      const near = drawn > 0 && Math.abs(y - CORE[1]) < 17
      if (fall <= 0 && y < 79 && !near) {
        rows.push("")
        continue
      }
      const only = y < 79 && !near
      const same = only && fall === power
      if (same && full[y & 3]) {
        rows.push(full[y & 3])
        continue
      }
      let row = only ? PAD_L : ""
      for (let x = only ? 55 : x0; x < (only ? 106 : x1); x++) {
        const k = y * 160 + x
        let v = fall * strands[x]
        if (y >= 79 && lit * FLOOR[k] > v) v = lit * FLOOR[k]
        if (near) v += drawn * NEAR_CHEST[k]
        let n = 0
        if (v > 0) {
          const dither = NUDGE[(y & 3) * 4 + (x & 3)]
          while (n < 8 && v > LIGHT_MARKS[n] + dither) n++
        }
        row += n ? "12345678"[n - 1] : "."
      }
      rows.push(only ? row + PAD_R : row)
      if (same) full[y & 3] = rows[y]
    }
    c.grid(x0, 0, rows.join("\n"))
  })

  // The column's core behind him: a cream band 5-6 px wide with gold and orange edges and a grain, its lower edge following the
  // light's
  const CORE_NUDGE = ORDER.map((o) => ((o + 0.5) / 16 - 0.5) * 0.3)
  const CORE_HANG = HEAD_TOP - 7
  const coreBottomAt = (t) => (t < RECEDE ? Math.min(bottomAt(t), 68 - (68 - CORE_HANG) * soft((t - LIFT) / 1200)) : CORE_HANG - (CORE_HANG + 16) * seg01((t - RECEDE) / 1100) ** 1.3)
  const CORE_DENSITY = [0.25, 0.5, 0.75]
  fx("rv_core", { ...BOX, ms: [DESCEND, ...times((GONE + STEP - DESCEND) / STEP, STEP)] }, (c) => {
    const t = c.t
    if (t < DESCEND || t >= GONE) return
    const bottom = coreBottomAt(t)
    const strong = soft((t - DESCEND) / 600) * (1 - 0.5 * soft((t - RECEDE) / (GONE - RECEDE)))
    const swell = (t >= BURST ? 1.5 * Math.exp(-(t - BURST) / 220) : 0) + (t >= GATHER && t < BURST ? 0.5 * seg(t, GATHER, BURST) : 0)
    const pen = canvas()
    for (let y = 0; y < bottom; y++) {
      const step = Math.floor((bottom - y) / 3)
      const v0 = strong * (0.8 + 0.2 * seg01((bottom - y) / 9)) * (0.85 + 0.25 * noise(y / 6 - t * 0.0025, 0, 1, 5))
      const half = 2.6 + swell
      for (let x = Math.floor(80 - half - 1); x <= Math.ceil(80 + half + 1); x++) {
        const o = ORDER[(y & 3) * 4 + (x & 3)]
        if (step < 3 && (o + 0.5) / 16 > CORE_DENSITY[step]) continue
        const d = Math.abs(x - 80) / (half + 0.01)
        const v = v0 + CORE_NUDGE[(y & 3) * 4 + (x & 3)]
        if (d <= 0.62 && v > 0.55) pen.px(x, y, "F")
        else if (d <= 1 && v > 0.32) pen.px(x, y, d <= 0.62 || v > 0.5 ? "E" : "D")
        else if (d <= 1.4 && v > 0.62 && (x + y) % 2) pen.px(x, y, "D")
      }
    }
    pen.done(c)
  })
  // The light round him at the burst: a round glow about 50 px round his chest in six dithered steps, only ever dimmed; one veil
  // with a key per share in GLOW_LEVELS
  const GLOW_STEPS = [0.1, 0.2, 0.32, 0.45, 0.58, 0.72]
  const GLOW_FULL = BURST + 400
  const GLOW_FRAMES = 14 // the last two are the halves going out
  const GLOW_EASE = 1.5
  const GLOW_RISE_EASE = 2.5
  const glowField = (x, y) => seg01(1 - Math.hypot((x - CHEST[0]) / 50, (y - CHEST[1] + 4) / 50)) ** 1.1
  // each step's share at strength p: outer steps dim sooner, so no rim is left round a flat disc
  const shareOf = (i, p) => GLOW_STEPS[i] * p ** (1 + 0.3 * (5 - i))
  const powerOf = (f) => (f < 0 ? 1 : seg01(1 - (f + 1) / (GLOW_FRAMES - 1)) ** GLOW_EASE)
  // the shares a px can take: the full steps and a scale below, each about 0.78 of the one above
  const GLOW_LEVELS = [...GLOW_STEPS]
  for (let v = 0.72 * 0.78; v > 0.004; v *= 0.78) if (GLOW_STEPS.every((g) => Math.abs(Math.log(v / g)) > 0.1)) GLOW_LEVELS.push(Math.round(v * 1000) / 1000)
  const levelOf = (v) => (v < 0.004 ? -1 : GLOW_LEVELS.reduce((m, g, n) => (Math.abs(Math.log(v / g)) < Math.abs(Math.log(v / GLOW_LEVELS[m])) ? n : m), 0))
  // the veil's keys, a share each: the file's own first, a few more after
  const GLOW_KEYS = "12345678ABCDEFwkMSflbacdeghij"
  pal(Object.fromEntries([...GLOW_KEYS.slice(21, GLOW_LEVELS.length)].map((k, n) => [k, "#" + (0x60 + n * 16).toString(16).repeat(3)])))
  const keyOf = (i, p) => {
    const n = levelOf(shareOf(i, p))
    return n < 0 ? "." : GLOW_KEYS[n]
  }
  // where each step lies, as field() would draw it, then each frame's rows
  const GLOW_MARKS = [0.05, 0.14, 0.26, 0.4, 0.56, 0.74]
  const GLOW_PLACES = []
  for (let y = 0; y < 96; y++) {
    let row = ""
    for (let x = 32; x < 128; x++) {
      const dither = ((ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.1
      const v = glowField(x, y)
      let n = 0
      if (v > 0) while (n < 6 && v > GLOW_MARKS[n] + dither) n++
      row += n ? "123456abcdef"[n - 1 + 6 * ((x + y) & 1)] : "."
    }
    GLOW_PLACES.push(row)
  }
  // frame 0 full, then frame f + 1: the half whose turn it is at powerOf(f), the other still at powerOf(f - 1)
  const GLOW_ROWS = []
  for (let d = 0; d <= GLOW_FRAMES; d++) {
    const f = d - 1
    const [even, odd] = d === 0 ? [1, 1] : f & 1 ? [powerOf(f - 1), powerOf(f)] : [powerOf(f), powerOf(f - 1)]
    const keys = Object.fromEntries([0, 1, 2, 3, 4, 5].flatMap((i) => [["123456"[i], keyOf(i, even)], ["abcdef"[i], keyOf(i, odd)]]))
    const rows = GLOW_PLACES.map((row) => row.replace(/[1-6a-f]/g, (m) => keys[m])).join("\n")
    GLOW_ROWS.push(/[^.\n]/.test(rows) ? rows : "")
  }
  // coming in: the fade the other way round, stronger each frame, middle first, same shares and keys
  const GLOW_FROM = BURST - 2 * STEP
  const GLOW_RISE = 7
  const riseOf = (r) => (r < 0 ? 0 : seg01((r + 1) / GLOW_RISE) ** GLOW_RISE_EASE)
  const GLOW_UP = []
  for (let r = 0; r < GLOW_RISE; r++) {
    const [even, odd] = r & 1 ? [riseOf(r - 1), riseOf(r)] : [riseOf(r), riseOf(r - 1)]
    const keys = Object.fromEntries([0, 1, 2, 3, 4, 5].flatMap((i) => [["123456"[i], keyOf(i, even)], ["abcdef"[i], keyOf(i, odd)]]))
    const rows = GLOW_PLACES.map((row) => row.replace(/[1-6a-f]/g, (m) => keys[m])).join("\n")
    GLOW_UP.push(/[^.\n]/.test(rows) ? rows : "")
  }
  const GLOW_UP_END = GLOW_FROM + GLOW_RISE * STEP
  fx("rv_glow", { ...BOX, ms: [GLOW_FROM, ...times(GLOW_RISE, STEP), GLOW_FULL - GLOW_UP_END, ...times(GLOW_FRAMES, STEP)] }, (c) => {
    if (c.t < GLOW_FROM) return
    const rows = c.t < GLOW_UP_END ? GLOW_UP[Math.round((c.t - GLOW_FROM) / STEP)] : GLOW_ROWS[c.t < GLOW_FULL ? 0 : 1 + Math.round((c.t - GLOW_FULL) / STEP)]
    if (rows) c.grid(32, 0, rows)
  })
  const GLOW = [{ asset: "rv_glow", ...SPOT, show: [GLOW_FROM, GLOW_FULL + GLOW_FRAMES * STEP], veil: { mix: "#ffeaa6",
    steps: Object.fromEntries(GLOW_LEVELS.map((v, n) => [GLOW_KEYS[n], v])),
    by: { S: { gain: 0.35 }, M: { gain: 0.45 }, k: { gain: 0.2 }, [RAMP]: { gain: 0 } } } }]
  anim("revive", { ...STAGE, tracks: ["room", { asset: "rv_fx", ...SPOT, only: "behind" }, { asset: "rv_core", ...SPOT }, { asset: "rv_man", ...SPOT },
    { asset: "rv_light", ...SPOT, veil: lightOf("#ffd474", RAMP) },
    ...GLOW,
    { asset: "rv_fx", ...SPOT, only: "front" }, { asset: "rv_burst", ...SPOT }] })
}
