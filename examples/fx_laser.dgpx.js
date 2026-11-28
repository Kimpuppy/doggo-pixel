// A laser beam in lime light: he gathers light in cupped hands, thrusts both out and a thick beam runs to the other man's chest, white core, saturated body, flowing bands.
// Each surge hits with freeze, flash and shove; the last throws him onto his back. The beam shrinks and is gone; he gets up.
// Lime kept toward yellow, apart from the bolt's blue, the electric orb's violet and the heal's mint.
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
pal({ a: "#163206", c: "#2c6410", d: "#4c9e12", e: "#84dc1c", h: "#c6ff58", i: "#f0ffcc", w: "#ffffff" }) // lime, dark to light
pal({ t: "#6f6a80", u: "#8f8aa0" }) // strengths of the dust kicked up
pal(LIGHT_KEYS) // of the light

// Timing (ms): idle LEAD; SET, GATHER to HOLD, FIRE; beam CONTACT, surges PUSHES, last FINISH; cut THIN, 2 px LINE, GONE; he lands LAND, gets up UP; END
const LEAD = 240
const SET = 440
const GATHER = 360
const HOLD = 1400
const FIRE = 1640
const CONTACT = 1760
const PUSHES = [2040, 2320]
const FINISH = 2600
const THIN = 2840
const LINE = 2960
const GONE = 3000
const LAND = 3040
const UP = 4080
const END = 5680
const X_C = 30 // the caster
const X_T = 84 // the other man

{
  const RAMP = "acdehiw"
  // hits: time, weight, freeze
  const HITS = [[CONTACT, 1, 90], [PUSHES[0], 0.75, 60], [PUSHES[1], 0.75, 60], [FINISH, 1.6, 180]]
  const rest = (t) => [t, idleHow(t)]
  const back = (how, s) => ({ ...how, shift: (how.shift ?? 0) - s, nearFoot: (how.nearFoot ?? 15) - s, farFoot: (how.farFoot ?? 8) - s })
  const chargeAt = (t) => soft((t - GATHER) / (HOLD - GATHER))

  // ---- The caster: sets his feet, gathers, trembles in the hold, thrusts out, is driven back with each surge, then steps back
  const CUP = { down: 2.5, shift: -1, lean: -1.5, nearFoot: 19, farFoot: 5, nearHand: [7.5, 1.5], farHand: [7, 3] }
  const THRUST = { down: 3, shift: 1.5, lean: 2.5, nearFoot: 21, farFoot: 5, nearHand: [11.5, 0], farHand: [11.5, 1.5] }
  const PULL = { ...THRUST, lean: 0.5, shift: 0.5, nearHand: [9.5, 0.5], farHand: [9.5, 2] }
  const trembling = []
  for (let t = HOLD + 40, i = 0; t < FIRE - 80 - LAG; t += 40, i++) {
    const side = i % 2 ? 1 : -1
    trembling.push([t, { ...CUP, down: 3.5 + side * 0.4, shift: -1 + side * 0.4, lean: -2.5, nearHand: [7, 1 + side * 0.5], farHand: [6.5, 2.5 - side * 0.5] }])
  }
  const SLIDE = [1, 4.5, 8, 11]
  // each push drives him back 3.5 px over the two frames after its freeze, then he leans into it again
  const RECOIL = { ...THRUST, lean: 1.5, shift: 0.5, down: 4, nearHand: [10.5, 0.5], farHand: [10.5, 2] }
  // the finisher: hips forward, top far over his front foot, held through the freeze
  const DEEP = { ...THRUST, lean: 5, down: 4.5, shift: 3, nearHand: [12.5, -0.5], farHand: [12.5, 0.5] }
  const DEEP_RECOIL = { ...DEEP, lean: 3, shift: 2, down: 5.5 }
  const [P1, P2] = PUSHES
  const CK = [rest(0), rest(80), rest(160), rest(LEAD),
    [LEAD + 100, { shift: -0.5, lean: -0.5, down: 1, nearFoot: 17, nearLift: 2.5, farFoot: 6, nearHand: [6, 6], farHand: [3, 8] }],
    [SET, CUP], [900, { ...CUP, down: 3, lean: -2 }], [HOLD, { ...CUP, down: 3.5, lean: -2.5, nearHand: [7, 1], farHand: [6.5, 2.5] }], ...trembling,
    [FIRE - 80 - LAG, { ...CUP, down: 3.8, lean: -3, shift: -1.5, nearHand: [6, 1], farHand: [5.5, 2.5] }], [FIRE - LAG, THRUST],
    [CONTACT + 60, back(THRUST, SLIDE[0])],
    [P1 - 140 - LAG, back(PULL, SLIDE[0])], [P1 - 40 - LAG, back(THRUST, SLIDE[0])], [P1, back(THRUST, SLIDE[0])],
    [P1 + 40, back(RECOIL, SLIDE[0] + 2.5)], [P1 + 80, back(RECOIL, SLIDE[1])], [P1 + 160, back(THRUST, SLIDE[1])], [P2, back(THRUST, SLIDE[1])],
    [P2 + 40, back(RECOIL, SLIDE[1] + 2.5)], [P2 + 80, back(RECOIL, SLIDE[2])],
    [FINISH - 80 - LAG, back(DEEP, SLIDE[2])], [FINISH, back(DEEP, SLIDE[2])],
    [FINISH + 40, back(DEEP_RECOIL, SLIDE[2] + 2)], [FINISH + 80, back(DEEP_RECOIL, SLIDE[3])], [FINISH + 280, back({ ...THRUST, lean: 1, down: 3.5 }, SLIDE[3])],
    [GONE, back({ ...THRUST, lean: 0.5, nearHand: [10, 3], farHand: [9.5, 4] }, SLIDE[3])],
    [GONE + 200, back({ down: 2, lean: 0.5, nearFoot: 21, farFoot: 5, nearHand: [7, 7], farHand: [5, 8] }, SLIDE[3])],
    [GONE + 400, back({ shift: -0.5, down: 1.5, lean: 0.5, nearFoot: 17.5, nearLift: 3, farFoot: 6.5, nearHand: [6, 9], farHand: [1, 10] }, SLIDE[3])],
    [GONE + 560, back({ down: 0.5, nearFoot: 15, farFoot: 7.5, nearLift: 0.5 }, SLIDE[3])], [GONE + 680, back({}, SLIDE[3])]]
  // as moves() and motion(), with a 1 px tremble of his body over his set feet while it pours out
  const castCurve = curve(CK)
  const casts = new Map()
  const castAt = (t) => {
    if (!casts.has(t)) {
      const [now, then] = [castCurve(t), castCurve(t - LAG)]
      const v = now.map((x, j) => (ABOVE.includes(j) ? then[j] : x))
      if (t >= CONTACT + 40 && t < THIN) v[12] += Math.floor(t / 40) % 2 ? 0.5 : -0.5
      casts.set(t, posed(fromNumbers(v)))
    }
    return casts.get(t)
  }
  const C_HELD = held(CK[CK.length - 1][0] + LAG + 40, 40, castAt)
  anim("_caster", { ...MAN_BOX, loop: false, figure: true, points: pointsOf(C_HELD.map((f) => f.pose)) }, ...C_HELD.map(({ pose, ms }) => frame({ ms }, (c) => man(c, pose))))
  const CASTER_DONE = C_HELD.slice(0, -1).reduce((sum, f) => sum + f.ms, 0)
  const handsAt = (t) => {
    const p = castAt(t)
    return [[X_C - 28 + p.near.hand[0], 29 + p.near.hand[1]], [X_C - 28 + p.far.hand[0], 29 + p.far.hand[1]]]
  }
  const meetAt = (t) => {
    const [n, f] = handsAt(t)
    return [(n[0] + f[0]) / 2 + 1, (n[1] + f[1]) / 2 - 0.5]
  }
  const muzzleAt = (t) => {
    const [n, f] = handsAt(t)
    return [Math.max(n[0], f[0]) + 2, (n[1] + f[1]) / 2]
  }

  // ---- The other man, drawn as a figure so he can fall: posed()'s body turned about his hips by rot degrees (positive throws his top back), moved dx, dy; bow bends him
  const FLOOR_LOW = 86
  function placed(how, rot, dx, dy, bow, hop) {
    const { air } = { ...STANDING, ...how }
    const b = bodyOf(how)
    const body = { ...b, waist: [b.waist[0] - bow, b.waist[1]], head: [b.head[0] + 0.6 * bow, b.head[1] + 0.3 * bow] }
    const hx = X_T + 12 - body.hip[0]
    const hy = body.hip[1] + 44 - air
    const [co, si] = dirOf(rot)
    const turned = mapPose(body, (p) => {
      const [x, y] = [X_T + 12 - p[0] - hx, p[1] + 44 - air - hy]
      return [hx + x * co - y * si + dx, hy + x * si + y * co + dy]
    })
    let low = turned.head[1] + 6.5
    mapPose(turned, (p) => (low = Math.max(low, p[1] + 2)))
    const lift = Math.max(0, low - FLOOR_LOW) + hop
    return mapPose(turned, (p) => [Math.round(p[0]), Math.round(p[1] - lift)])
  }
  const BRACE = { lean: 1, shift: 0, down: 2.5, nearFoot: 13, farFoot: 5, nearHand: [7, -3], farHand: [6.5, -1.5] }
  const REEL = { lean: -5, shift: -1.5, down: 1.5, nearFoot: 13, farFoot: 5, nearHand: [8, -2], farHand: [6.5, 0] }
  // in the air, his own poses: chest pushed in, body bent back round it, trailing toward the beam
  const AIR_UP = { lean: 2, down: 0, nearHand: [8.5, 4], farHand: [7.5, 5.5], nearFoot: 17, nearLift: 1, farFoot: 15, farLift: 2.5 }
  const AIR_TOP = { lean: 2.5, down: 0, nearHand: [6, 7.5], farHand: [4.5, 8.5], nearFoot: 17.5, nearLift: 1, farFoot: 15.5, farLift: 2.5 }
  const AIR_FALL = { lean: 2, down: 0, nearHand: [5.5, 8.5], farHand: [4, 9], nearFoot: 17, nearLift: 1.5, farFoot: 15, farLift: 3 }
  const LIE = { lean: 0, down: 0, nearHand: [4, 10], farHand: [3, 10.5], nearFoot: 15, nearLift: 3, farFoot: 12, farLift: 0 }
  const SIT = { down: 12, lean: -2.5, nearFoot: 25, farFoot: 23, nearHand: [7, 8], farHand: [6, 9] }
  const D_LAND = 46 // where he lands: 30.5 px on from where the finisher struck him (15.5)
  // [t, how, rot, dx, dy]
  const TK =[...[0, 240, 480, 720, 960, 1200, 1440, CONTACT - 40].map((t) => [t, idleHow(t), 0, 0, 0]), [CONTACT, idleHow(CONTACT), 0, 0, 0],
    [CONTACT + 80, REEL, 0, 3, 0], [CONTACT + 220, BRACE, 0, 3.5, 0], [PUSHES[0] - 40, BRACE, 0, 3.5, 0], [PUSHES[0], BRACE, 0, 3.5, 0],
    [PUSHES[0] + 40, REEL, 0, 8, 0], [PUSHES[0] + 120, { ...REEL, lean: -4.5 }, 0, 9.5, 0], [PUSHES[0] + 260, { ...BRACE, lean: -0.5 }, 0, 9.5, 0],
    [PUSHES[1] - 40, { ...BRACE, lean: -1 }, 0, 9.5, 0], [PUSHES[1], { ...BRACE, lean: -1 }, 0, 9.5, 0],
    [PUSHES[1] + 40, { ...REEL, lean: -6 }, 0, 14, 0], [PUSHES[1] + 120, { ...REEL, lean: -5 }, 0, 15.5, 0], [PUSHES[1] + 260, { ...BRACE, lean: -2, down: 3 }, 0, 15.5, 0],
    [FINISH - 40, { ...BRACE, lean: -2.5, down: 3 }, 0, 15.5, 0], [FINISH, { ...BRACE, lean: -2.5, down: 3 }, 0, 15.5, 0],
    // thrown back along the beam (FLIGHT below), turning onto his back, one bounce
    [LAND, LIE, 92, D_LAND, 14], [LAND + 80, { ...LIE, nearLift: 4 }, 86, D_LAND, 14, 0, 3.5], [LAND + 180, LIE, 90, D_LAND, 14], [UP, { ...LIE, nearHand: [3, 10] }, 90, D_LAND, 14],
    [UP + 220, { lean: -1, down: 4, nearHand: [5, 9], farHand: [4, 9.5], nearFoot: 19, nearLift: 2, farFoot: 17, farLift: 1 }, 62, D_LAND, 14],
    [UP + 440, SIT, 0, D_LAND, 0], [UP + 600, { ...SIT, lean: 0 }, 0, D_LAND, 0],
    [UP + 720, { down: 10.5, lean: 3, nearFoot: 21, farFoot: 17, nearHand: [7, 7], farHand: [6, 8] }, 0, D_LAND, 0],
    [UP + 880, { down: 8, lean: 5, nearFoot: 17, farFoot: 10, nearHand: [7, 6], farHand: [6, 7] }, 0, D_LAND, 0],
    [UP + 1080, { down: 3, lean: 2, nearFoot: 16, farFoot: 8, nearHand: [6, 9], farHand: [-2, 10] }, 0, D_LAND, 0], [UP + 1260, idleHow(0), 0, D_LAND, 0],
    [END, idleHow(END - UP - 1260), 0, D_LAND, 0]]
  // the flight, a key a frame from FINISH + 40: [rot, dx, dy, bow]; low, over the beam's top, level only in the last frame before he lands;
  // frames 3-5 lie 5-6.5 px lower in its outer band, the sixth 3 px lower so he does not rise again
  const FLY = [[34, 24.5, -9, 2], [40, 32.5, -15.5, 3], [46, 39, -15.5, 3.5], [50, 41.5, -14.5, 4], [54, 43, -14, 3.5],
    [58, 44, -13.5, 3], [63, 44.8, -12, 2.5], [69, 45.4, -10, 2], [77, 45.8, -5.5, 1.5], [89, D_LAND, 0, 1]]
  const FLIGHT = FLY.map((k, i) => [FINISH + 40 + 40 * i, ...k])
  const AIR_POSES = [[FINISH + 40, AIR_UP], [FINISH + 160, AIR_TOP], [FINISH + 320, AIR_FALL]]
  const byTime = (a, b) => a[0] - b[0]
  const poseCurve = curve([...TK.map((k) => [k[0], k[1]]), ...AIR_POSES].sort(byTime))
  const moveCurve = curve([...TK.map((k) => [k[0], { down: k[2], shift: k[3], air: k[4], lean: k[5] ?? 0, chest: k[6] ?? 0 }]),
    ...FLIGHT.map((k) => [k[0], { down: k[1], shift: k[2], air: k[3], lean: k[4] }])].sort(byTime))
  const targetAt = (t) => {
    const [now, m] = [poseCurve(t), moveCurve(t)]
    const then = t > FINISH && t < LAND ? now : poseCurve(t - LAG)
    return placed(fromNumbers(now.map((v, j) => (ABOVE.includes(j) ? v : then[j]))), m[0], m[12], m[11], m[2], m[1])
  }
  const T_POSES = Array.from({ length: END / 40 }, (_, i) => targetAt(i * 40))
  const poseAt = (t) => T_POSES[Math.max(0, Math.min(T_POSES.length - 1, Math.floor(t / 40)))]
  // a pose that draws the same as the one before is held as that frame
  const T_HELD = []
  for (const pose of T_POSES) {
    const said = JSON.stringify(pose)
    if (T_HELD.length && T_HELD[T_HELD.length - 1].said === said) T_HELD[T_HELD.length - 1].ms += 40
    else T_HELD.push({ pose, said, ms: 40 })
  }
  anim("_struck", { ...BOX, loop: false, figure: true, points: pointsOf(T_HELD.map((f) => f.pose)) }, ...T_HELD.map(({ pose, ms }) => frame({ ms }, (c) => man(c, pose))))
  const endAt = (t) => {
    const p = poseAt(t)
    return [(p.waist[0] + p.neck[0]) / 2 - 2, (p.waist[1] + p.neck[1]) / 2]
  }
  // where the thinning beam is cut, in front of him as he comes down and lies
  let CUT_X = 159
  for (let t = THIN; t <= GONE + 280; t += 40) mapPose(poseAt(t), (p) => (CUT_X = Math.min(CUT_X, p[0] - 6)))

  // ---- The beam: from his hands to the other man's chest, running out over CONTACT - FIRE and on to the wall after the last hit; its half width swells with each surge
  const AT_FINISH = endAt(FINISH)
  const HIPS_OUT = poseAt(FINISH + 80).hip
  const FRONT = HIPS_OUT[0] + 12
  // the 10, 5 and 2 px steps shrink from both ends toward its middle: [ms, left end in from his hands, right end from CUT_X]
  const ENDS = [[THIN + 40, 3, 24], [THIN + 80, 12, -9], [LINE, 23, -16]]
  const widthAt = (t) => {
    let w = 0
    if (t < CONTACT) w = 2 + 1.2 * out((t - FIRE + 40) / (CONTACT - FIRE + 40))
    else if (t < FINISH) w = 3.2 + 0.3 * Math.sin(t * 0.021)
    else if (t < THIN) w = 4.6 + 0.3 * Math.sin(t * 0.021)
    else if (t < THIN + 80) w = 0.6 + 4.2 * (1 - soft((t - THIN) / 120))
    else return t < LINE ? 1.5 : 0.5
    for (const [h, p] of HITS) {
      if (p < 1 && t >= h && t < h + 40) w += 2.2
      else if (p < 1 && t >= h + 40 && t < h + 80) w += 0.8
      else if (t >= h && t < h + 80) w += 0.7 * p
    }
    return w
  }
  // a surge leaves his hands 200 ms before its hit and runs along it as a swelling
  const swellAt = (t, share, span) => {
    let s = 0
    for (const [h, p] of HITS.slice(1)) {
      const u = (t - h + 200) / 200
      if (u < 0 || u > 1.05) continue
      const d = ((share - u) * span) / 7
      s += (p > 1 ? 2.6 : 1.4) * Math.exp(-d * d)
    }
    return s
  }
  const beams = new Map()
  function beamAt(t) {
    if (t < FIRE || t >= GONE) return undefined
    if (beams.has(t)) return beams.get(t)
    const [mx, my] = muzzleAt(t)
    let [ex, ey] = t < FINISH + 40 ? endAt(t) : AT_FINISH
    // runs on to the room's right edge in two frames; when it thins, cut in front of where he lands
    if (t >= FINISH + 80) ex = FRONT + (159 - FRONT) * out((t - FINISH - 80) / 80)
    if (t >= THIN) ex = 159 + (CUT_X - 159) * out((t - THIN) / 80)
    const travel = t < CONTACT
    const head = travel ? mx + (ex - mx) * out((t - FIRE + 40) / (CONTACT - FIRE + 40)) : ex
    const b = { mx, my, ex: head, ey: my + ((ey - my) * (head - mx)) / Math.max(1, ex - mx), hw: widthAt(t), travel, hitting: t >= CONTACT && t < FINISH + 80 }
    let step
    for (const k of ENDS) if (t >= k[0]) step = k
    if (step) {
      b.full = { ex: b.ex, ey: b.ey }
      const nx = CUT_X + step[2]
      b.ey = my + ((b.ey - my) * (nx - mx)) / Math.max(1, b.ex - mx)
      b.ex = nx
      b.lx = mx + step[1]
    }
    beams.set(t, b)
    return b
  }
  function beamOn(pen, t, B) {
    const span = Math.max(1, B.ex - B.mx)
    const x0 = Math.round(B.lx ?? B.mx)
    const x1 = Math.round(B.ex)
    // once cut, its end tapers: white core 3 px before the lime, lime 2 px before the olive edge
    const cut = t >= THIN
    const ending = (x, key) => {
      const e = B.lx === undefined ? B.ex - x : Math.min(B.ex - x, x - B.lx)
      if (!cut || e >= 5) return key
      if (e < 2) return key === "c" ? "c" : "d"
      return key === "w" || key === "i" ? "h" : key
    }
    if (t >= THIN + 80) {
      // shrinks in place, 10 then 5 then 2 px, tapering over its last 12 px; then gone
      const rows = t < LINE ? "chwhc" : "he"
      for (let x = x0; x <= x1; x++) {
        const e = B.ex - x
        const el = B.lx === undefined ? e : Math.min(e, x - B.lx)
        const taper = Math.max(1, Math.round(rows.length * Math.min(1, (el + 1) / 13)))
        const keep = Math.min(taper, t >= LINE && e < span / 3 ? 1 : rows.length)
        const from = Math.floor((rows.length - keep) / 2)
        const yc = Math.round(B.my + ((B.ey - B.my) * (x - B.mx)) / span) - Math.floor(rows.length / 2)
        for (let r = from; r < from + keep; r++) pen.px(x, yc + r, ending(x, rows[r]))
      }
      return
    }
    // three bulges flowing from his hands toward the other man, 7 px a frame
    const lump = !B.travel && t < THIN
    const BULGE = 0.18
    const bulges = [0, 1, 2].map((k) => B.mx + 4 + ((BULGE * t + k * 26) % 78))
    for (let x = x0; x <= x1; x++) {
      const s = x - B.mx
      const yc = B.my + ((B.ey - B.my) * s) / span
      let hw = B.hw
      let bump = 0
      if (lump) for (let k = 0; k < 3; k++) {
        const d = (x - bulges[k]) / 3.5
        if (d > -3 && d < 3) bump = Math.max(bump, Math.exp(-d * d))
      }
      hw += 1.6 * bump
      if (s < 8) hw *= 1 + 0.55 * (1 - s / 8)
      if (s < 2) hw *= 0.7 + 0.15 * Math.max(0, s)
      if (B.travel && B.ex - x < 7) hw *= Math.max(0.15, (B.ex - x) / 7)
      if (cut && B.ex - x < 7) hw *= Math.max(0.3, (B.ex - x + 1) / 8)
      hw += swellAt(t, s / span, span)
      // bands of light flowing toward him, uneven in length and gap: bright ones fat and white, dim ones a thin core
      const flow = smooth((x - 0.13 * t) / 6, t / 700, 5)
      const lit = flow * flow * (3 - 2 * flow)
      if (s > 6) hw += (lit - 0.5) * 1.3 * Math.min(1, B.hw / 3)
      const top = hw + (smooth(x / 5, t / 90, 7) > 0.62 ? 1 : smooth(x / 5, t / 90, 7) < 0.36 ? -1 : 0)
      const bottom = hw + (smooth(x / 5, t / 90, 8) > 0.62 ? 1 : smooth(x / 5, t / 90, 8) < 0.36 ? -1 : 0)
      const core = 0.06 + 0.5 * lit + 0.2 * bump
      for (let y = Math.floor(yc - top - 2); y <= Math.ceil(yc + bottom + 2); y++) {
        const dy = y - yc
        const reach = Math.max(0.4, dy < 0 ? top : bottom) // a wobble never turns a thin stretch inside out
        const d = Math.abs(dy) / reach
        let key = ""
        if (d <= core) key = "w"
        else if (d <= core + 0.16) key = "i"
        else if (d <= 0.5 + 0.22 * lit) key = smooth((x - 0.2 * t) / 3, y * 0.6, 9) > 0.7 ? "i" : "h"
        else if (d <= 0.84) key = "e"
        else if (d <= 1) key = "d"
        else if (Math.abs(dy) <= reach + 1) key = "c"
        if (key) pen.px(x, y, ending(x, key))
      }
    }
  }
  // bits breaking off ahead of its cut end, darkening
  function fragmentsOn(pen, t, B) {
    for (let k = 0; k < 4; k++) {
      const a = (((t - THIN) / 40 + k * 0.75) % 3) / 3
      if (hash(Math.floor(t / 40), k + 50) < 0.15) continue
      const x = Math.round(B.ex + 2 + k + 9 * a)
      const y = Math.round(B.ey + (k % 2 ? -1 : 1) * (0.5 + 2 * a) * (k > 1 ? 1.5 : 1))
      const key = a < 0.33 ? "h" : a < 0.66 ? "e" : "d"
      pen.px(x, y, key)
      if (a < 0.4) pen.px(x + 1, y, key)
    }
  }
  // a wedge from a point, wide at its root, drawn tip first; rim is a key 1 px round it
  function wedge(pen, x, y, deg, long, root, keys, rim) {
    const [dx, dy] = dirOf(deg)
    for (let s = Math.ceil(long) - 1; s >= 0; s--) {
      const share = s / long
      const half = Math.max(1, Math.round((1 - share) * root))
      const [rx, ry] = [Math.round(x + dx * s - half / 2), Math.round(y + dy * s - half / 2)]
      if (rim) pen.rect(rx - 1, ry - 1, half + 2, half + 2, rim)
      else pen.rect(rx, ry, half, half, keys[Math.min(keys.length - 1, Math.floor(share * keys.length))])
    }
  }
  // a star of wedges round a white core, rimmed dark; the core rimmed lime so it does not sink into his cream body
  function starOn(pen, x, y, rays, r, root, keys) {
    for (const [deg, long] of rays) wedge(pen, x, y, deg, long, root, keys, "c")
    if (r > 0.8) discOn(pen, x, y, r + 1.9, "c")
    for (const [deg, long] of rays) wedge(pen, x, y, deg, long, root, keys)
    if (r <= 0.8) return
    discOn(pen, x, y, r + 1, "e")
    discOn(pen, x, y, r - 0.1, "w")
  }
  // the splash, thrown back off his chest and up and down, never through him
  const SPLASH = [180, 150, 210, 122, 238, 100]
  // [deg, long] wedge shapes in turn while it pours on him
  const SPLASHES = [[[180, 10], [140, 9], [220, 9], [108, 10], [252, 10]], [[160, 9], [200, 9], [124, 10], [236, 10], [94, 8], [266, 8]]]
  function splashOn(pen, t, x, y) {
    starOn(pen, x, y, SPLASHES[Math.floor(t / 40) % 2], 2.6, 3, "wihed")
  }
  function hitOn(pen, t, h, p, x, y) {
    const a = t - h
    if (a < 0 || a >= 300) return
    // the finisher has no arc; the other hits: a fan of sparks behind him
    if (p <= 1 && a >= 20 && a < 260) {
      const u = (a - 20) / 240
      const [bx, by] = endAt(t)
      const key = u < 0.25 ? "w" : u < 0.5 ? "i" : u < 0.75 ? "h" : "e"
      for (let k = 0; k < 7; k++) {
        const [dx, dy] = dirOf(-54 + 18 * k + (hash(h, k + 60) - 0.5) * 10)
        const far = 5 + (11 + 6 * hash(h, k + 70)) * out(u)
        const long = Math.max(1, 4.5 * (1 - u))
        for (let s = 0; s < long; s++) pen.px(Math.round(bx + 6 + dx * (far - s)), Math.round(by + dy * (far - s)), s < 1 ? key : RAMP[Math.max(2, RAMP.indexOf(key) - 1)])
      }
    }
    if (a >= (p > 1 ? 80 : 160)) return
    const size = (0.8 + 0.2 * out(a / 40)) * (1 - seg01((a - 60) / 100))
    const long = p > 1 ? [22, 15, 15, 11, 11, 8] : [15, 10, 10, 8, 8, 6]
    const r = (p > 1 ? 4 : 3.2) * (1 - seg01((a - 40) / 100))
    starOn(pen, x, y, SPLASH.map((deg, k) => [deg + (hash(h, k) - 0.5) * 14, long[k] * size * (0.8 + 0.4 * hash(h, k + 4))]), Math.max(0, r), p > 1 ? 5 : 4, "wwihe")
  }
  function muzzleOn(pen, t, B) {
    const f = Math.floor(t / 40)
    const [x, y] = [B.mx, B.my]
    const big = t < FIRE + 120 ? 1 - (t - FIRE) / 160 : 0
    for (let k = 0; k < 3; k++) wedge(pen, x, y, [-115, 115, 200][k] + (hash(f, k + 20) - 0.5) * 30, 3 + 3 * hash(f, k + 30) + 9 * big, 2 + Math.round(big), "ihed")
    discOn(pen, x, y, 2.4 + big, "h")
    discOn(pen, x, y, 1.5 + big, "w")
  }

  // ---- The gathering: broken arcs closing in, each swelling the white point with rays that grow, turn and flicker
  const WAVES = [620, 900, 1150, 1360]
  function gatherOn(pen, t) {
    const ch = chargeAt(t)
    const [cx, cy] = meetAt(t)
    let swell = 0
    for (const w of WAVES) {
      const u = (t - w) / 240
      if (u >= 1) swell = Math.max(swell, 1 - seg01((u - 1) * 2))
      if (u < 0 || u >= 1) continue
      const r = 15 * (1 - u * u) + 3
      for (let d = 0; d < 360; d += 4) {
        if (d > 28 && d < 332) continue // a sixth of a circle at most
        if (hash(Math.floor((d + w) / 30), w) < 0.2) continue
        const [dx, dy] = dirOf(d)
        pen.px(Math.round(cx + r * dx), Math.round(cy + r * dy * 0.85), u < 0.6 ? "h" : "i")
      }
    }
    const f = Math.floor(t / 40)
    const held = t >= HOLD ? 1 : 0
    const long = (2 + 7 * ch + 2 * swell + 2 * held) * (0.75 + 0.25 * hash(f, 3))
    const turn = t * 0.04
    for (let k = 0; k < 8; k++) {
      const deg = turn + 45 * k
      const toHead = ((deg % 360) + 360) % 360
      const ray = (k % 2 ? 0.5 : 1) * long * (toHead > 200 && toHead < 290 ? 0.5 : 1)
      const [dx, dy] = dirOf(deg)
      for (let s = 1; s <= ray; s++) pen.px(Math.round(cx + dx * s), Math.round(cy + dy * s), s / ray < 0.35 ? "i" : s / ray < 0.7 ? "h" : "e")
    }
    const r = 0.8 + 1.2 * ch + 0.6 * swell + 0.3 * held * hash(f, 5)
    if (ch > 0.25) discOn(pen, cx, cy, r + 1, "c")
    discOn(pen, cx, cy, r + 0.5, "h")
    discOn(pen, cx, cy, r, "w")
  }

  // ---- After: four small bright specks rising, shrinking from 2x2 to 1x1, fading lime to olive
  const LAST = { ...beamAt(LINE), ...beamAt(LINE).full }
  const AFTER_AT = LINE + 40
  // [share along it, first key, row off it, rise, life]
  const PIECES = [[0.17, "i", -5, 12, 500], [0.23, "h", 3, 5, 260], [0.55, "w", 5, 9, 420], [0.86, "h", -2, 4, 200]]
  const AFTER_MS = Math.max(...PIECES.map((q) => q[4]))
  const pieceAt = (k, u) => {
    const [share, , off, rise] = PIECES[k]
    return [Math.round(LAST.mx + (LAST.ex - LAST.mx) * share + (k % 2 ? 1 : -1) * u), Math.round(LAST.my + (LAST.ey - LAST.my) * share + off - rise * out(u))]
  }
  function afterOn(pen, t) {
    for (let k = 0; k < PIECES.length; k++) {
      const u = (t - AFTER_AT) / PIECES[k][4]
      if (u < 0 || u >= 1) continue
      const [x, y] = pieceAt(k, u)
      const key = u < 0.3 ? PIECES[k][1] : u < 0.6 ? "e" : "d"
      const s = u < 0.4 ? 2 : 1
      pen.rect(x, y, s, s, key)
    }
  }

  const drawBeam = (c) => {
    const t = c.t
    const pen = canvas()
    if (t >= GATHER && t < FIRE) gatherOn(pen, t)
    const B = beamAt(t)
    if (B) {
      beamOn(pen, t, B)
      if (t >= THIN + 40 && t < LINE + 40) fragmentsOn(pen, t, B)
      if (t >= LINE) {
      } else if (t >= THIN + 80) pen.rect(Math.round(B.mx) - 1, Math.round(B.my) - 1, 2, 2, "a")
      else muzzleOn(pen, t, B)
      if (B.hitting && t < FINISH) splashOn(pen, t, Math.round(B.ex), Math.round(B.ey))
      if (t >= FINISH + 80 && t < FINISH + 120) splashOn(pen, t, HIPS_OUT[0], HIPS_OUT[1])
    }
    for (const [h, p] of HITS) {
      const [x, y] = h === FINISH ? AT_FINISH : endAt(h)
      hitOn(pen, t, h, p, Math.round(x), Math.round(y))
    }
    afterOn(pen, t)
    pen.done(c)
  }
  const onBeam = (t, i, side) => {
    const B = beamAt(t)
    if (!B || B.hw < 1.5 || B.travel) return undefined
    const u = 0.12 + 0.8 * rand(i, 31 + side)
    return [B.mx + (B.ex - B.mx) * u, B.my + (B.ey - B.my) * u + side * (B.hw + 1)]
  }
  const atEnd = (t) => {
    const B = beamAt(t)
    return B && B.hitting && t < FINISH ? [B.ex, B.ey] : undefined
  }
  const FX_END = Math.max(GONE + 440, Math.ceil((AFTER_AT + AFTER_MS) / 40) * 40 + 40)
  const MOTES = { draw: "streak", long: 3, keys: "ccdddeeehhi", fade: 0.7, from: (t) => meetAt(t), to: (t) => meetAt(t), speed: 0, curl: 0.1, angle: [-85, 100] }
  fx("beam_fx", { ...BOX, ms: times(FX_END / 40, 40), hits: HITS.map(([h, p, fr]) => ({ frame: h / 40, freeze: fr, ...(p > 1 && { shake: { amp: 2, ms: 200 } }) })) },
    emit({ seed: 11, ...MOTES, ring: [14, 26], rate: [30, 80], at: GATHER, until: HOLD - 100, life: [300, 380] }),
    emit({ seed: 12, ...MOTES, ring: [10, 18], rate: [60, 40], at: HOLD - 100, until: FIRE - 120, life: [220, 280] }),
    drawBeam,
    emit({ seed: 13, rate: 16, at: 900, until: FIRE - 40, from: (t) => meetAt(t), angle: [-60, 160], speed: [30, 60], drag: 4, life: [80, 160], draw: "dot", keys: "ihe" }),
    emit({ seed: 14, rate: 34, at: CONTACT, until: THIN, from: (t, _, i) => onBeam(t, i, -1), angle: [-70, -25], speed: [25, 60], drag: 2.5, gravity: 30, life: [140, 320], draw: "streak", keys: "ihedc", fade: 0.5 }),
    emit({ seed: 15, rate: 30, at: CONTACT, until: THIN, from: (t, _, i) => onBeam(t, i, 1), angle: [25, 70], speed: [25, 60], drag: 2.5, gravity: 30, life: [140, 320], draw: "streak", keys: "ihedc", fade: 0.5 }),
    emit({ seed: 16, rate: 70, at: CONTACT, until: FINISH, from: atEnd, angle: [118, 172], speed: [50, 120], drag: 3, gravity: 40, life: [100, 260], draw: "streak", keys: "wihed", fade: 0.5 }),
    emit({ seed: 17, rate: 70, at: CONTACT, until: FINISH, from: atEnd, angle: [188, 242], speed: [50, 120], drag: 3, gravity: 40, life: [100, 260], draw: "streak", keys: "wihed", fade: 0.5 }),
    ...HITS.map(([h, p], k) => burst({ seed: 20 + k, n: p > 1 ? 22 : 12, at: h, from: h === FINISH ? AT_FINISH : endAt(h), spread: [2, 2], angle: [100, 260], speed: p > 1 ? [80, 190] : [60, 140], drag: 3.5, gravity: 70, life: [140, 340], draw: "streak", keys: "wwihed", fade: 0.5 })),
    // 1 px motes rising off where it was, gone before 400 ms
    burst({ seed: 30, n: 7, at: GONE, from: (t, _, i) => [LAST.mx + (LAST.ex - LAST.mx) * (0.1 + 0.8 * rand(i, 40)), LAST.my - 3 - 4 * rand(i, 41)], angle: [-105, -75], speed: [6, 14], sway: 2, drag: 0.5, life: [220, 340], draw: "dot", keys: "hedc" }))

  // ---- The light: a glow at his hands, along the beam and where it strikes, flaring with each hit; kept off the room's edges
  const lightAt = (c) => {
    const t = c.t
    const L = []
    if (t >= GATHER && t < FIRE) {
      const ch = chargeAt(t)
      const [x, y] = meetAt(t)
      L.push([x, y, (0.12 + 0.62 * ch) * (1 + 0.1 * Math.sin(t * 0.05)), 12 + 22 * ch])
    }
    const B = beamAt(t)
    // beam lights are squashed flat (rows counted twice): reaches across, half that up and down
    if (B) {
      const power = Math.min(1, B.hw / 3.2)
      const span = Math.max(1, B.ex - B.mx)
      const yAt = (x) => B.my + ((B.ey - B.my) * (x - B.mx)) / span
      for (let x = B.mx + 10; x <= Math.min(B.ex, 128); x += 22) L.push([x, yAt(x), 0.55 * power, 48])
      L.push([B.mx, B.my, 0.8 * power, 40])
      if (B.hitting && t < FINISH) L.push([B.ex, B.ey, 0.9, 52])
      // wall and floor lit along it: a wide light on the wall, a strip on the floor
      if (!B.travel && B.hw >= 1.5) {
        let up = 1
        for (const [h] of HITS) if (t >= h && t < h + 120) up = 1.5
        const to = Math.min(B.ex, 124)
        const mid = (B.mx + to) / 2
        L.push([mid, yAt(mid) + 4, 0.36 * power * up, 64, 1])
        const floorTo = Math.min(B.ex, 152)
        const n = floorTo > 130 ? 9 : 7
        for (let k = 0; k < n; k++) L.push([B.mx + 4 + ((floorTo - B.mx - 4) * k) / (n - 1), 84, 0.5 * power * up, 20, 0.8])
      }
    }
    for (const [h, p] of HITS) {
      const a = t - h
      if (a < 0 || a >= 240) continue
      const [x, y] = h === FINISH ? AT_FINISH : endAt(h)
      L.push([x, y, (0.7 + 0.4 * p) * Math.exp(-a / 110), (26 + 5 * p) * (B ? 1.5 : 1)])
    }
    for (let k = 0; k < PIECES.length; k++) {
      const au = (t - AFTER_AT) / PIECES[k][4]
      if (au < 0 || au >= 0.75) continue
      const [x, y] = pieceAt(k, au)
      L.push([x + 1, y + 1, 0.3 * (1 - au / 0.75), 9])
    }
    // none reaches the room's edges, where a GIF's margin would show it
    const sq = B ? 2 : 1
    for (const l of L) l[3] = Math.max(1, Math.min(l[3], l[0] - 1, 158 - l[0], (94 - l[1]) * sq, (l[1] - 1) * sq))
    L.sort((a, b) => b[2] - a[2])
    if (L.length) c.lights(L, { ...LIGHT_STEPS, falloff: 1.3, squash: sq })
  }
  fx("beam_light", { ...BOX, ms: times(Math.ceil((AFTER_AT + AFTER_MS) / 40), 40) }, lightAt)

  // ---- Dust: off his rear foot as he is driven back, off the other man's feet as he skids, where he lands and as he gets up
  const KICK = { draw: "puff", keys: "uut", drag: 3, gravity: -8 }
  const feetOf = (t) => {
    const p = poseAt(t)
    return [(p.near.ankle[0] + p.far.ankle[0]) / 2, 83]
  }
  fx("dust_fx", { ...BOX, ms: times((UP + 920) / 40, 40) },
    ...[FIRE, FINISH].map((h, k) => burst({ ...KICK, seed: 40 + k, n: k ? 7 : 5, at: h + 40, from: [X_C - 12 - (k ? SLIDE[3] : 0), 83], spread: [2, 1], angle: [-170, -140], speed: [20, 60], life: [160, 300], size: [1, 2] })),
    ...PUSHES.map((h, k) => burst({ ...KICK, seed: 44 + k, n: 5, at: h + 40, from: [X_C - 10 - SLIDE[k + 1], 83], spread: [2, 1], angle: [-170, -140], speed: [20, 50], life: [160, 280], size: [1, 2] })),
    ...HITS.slice(0, 3).map(([h, p], k) => burst({ ...KICK, seed: 50 + k, n: p < 1 ? 11 : 6, at: h + 40, from: feetOf(h + 80), spread: [4, 1], angle: [-60, -10], speed: p < 1 ? [30, 90] : [20, 70], life: p < 1 ? [200, 380] : [160, 300], size: p < 1 ? [1, 2.5] : [1, 2] })),
    burst({ ...KICK, seed: 60, n: 10, at: LAND, from: [X_T + D_LAND, 83], spread: [10, 1], angle: [-175, -5], speed: [20, 70], life: [200, 380], size: [1, 2.5] }),
    burst({ ...KICK, seed: 61, n: 4, at: UP + 440, from: [X_T + D_LAND - 4, 83], spread: [5, 1], angle: [-170, -10], speed: [10, 30], life: [160, 280], size: [1, 2] }))

  const ON_T = { x: 80, y: 84 }
  // the finisher's lime stays on his underside as a rim while the beam runs under him: rows from 3 above his lowest in each column
  const lows = new Map()
  const lowsAt = (T) => {
    const p = poseAt(T)
    if (!lows.has(p)) {
      const low = new Array(160).fill(-1)
      for (const [cells] of linesOf(p)) for (const [cx, cy] of cells) for (let d = -2; d <= 2; d++) {
        const x = cx + d
        if (x >= 0 && x < 160) low[x] = Math.max(low[x], cy + (Math.abs(d) < 2 ? 2 : 1))
      }
      for (let d = -6; d <= 6; d++) {
        const x = p.head[0] + d
        if (x >= 0 && x < 160) low[x] = Math.max(low[x], p.head[1] + Math.floor(Math.sqrt(36 - d * d)))
      }
      lows.set(p, low)
    }
    return lows.get(p)
  }
  const RIM = { asset: "_struck", ...ON_T, show: [FINISH + 120, THIN + 40], as: "h", below: (t, T, x) => {
    const low = lowsAt(T)[x]
    return low < 0 ? 96 : low - 1
  } }
  // his legs in the beam's bright key as it runs under him, each column painted from the top of his legs down
  const tops = new Map()
  const topsAt = (T) => {
    const p = poseAt(T)
    if (!tops.has(p)) {
      const top = new Array(160).fill(96)
      for (const k of [1, 3]) for (const [cx, cy] of linesOf(p)[k][0]) for (let d = -2; d <= 2; d++) {
        const x = cx + d
        if (x >= 0 && x < 160) top[x] = Math.min(top[x], cy - (Math.abs(d) < 2 ? 2 : 1))
      }
      tops.set(p, top)
    }
    return tops.get(p)
  }
  const LEGS = { asset: "_struck", ...ON_T, show: [FINISH + 120, THIN + 40], as: "kh", below: (t, T, x) => topsAt(T)[x] }
  const flash = (h, p) => ({ asset: "_struck", ...ON_T, show: [h, h + (p > 1 ? 160 : 80)], as: p > 1 ? [["cww", 120], ["khi", 40]] : [["cww", 40], ["khi", 40]] })
  anim("laser", { ...STAGE, tracks: ["room", { asset: "dust_fx", ...SPOT, veil: { mix: "#a79bb0", steps: { t: 0.2, u: 0.36 } } },
    { asset: "_struck", ...ON_T, until: END }, ...HITS.map(([h, p]) => flash(h, p)), LEGS, RIM,
    { asset: "_caster", x: X_C, y: 84, until: CASTER_DONE }, { asset: "_idle", x: X_C - SLIDE[3], y: 84, at: CASTER_DONE, until: END },
    { asset: "beam_light", ...SPOT, veil: lightOf("#c8ff7a") }, { asset: "beam_fx", ...SPOT }] })
}
