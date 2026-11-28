// A finger flick at pressure points, in red qi: four beads strike the other man at chest, forearm, shin and belly, freezing each part;
// as the fourth lands the points show seals joined by a meridian, then burst one by one, the chest last, throwing him back.
// On the paper room; the qi is light, white at its core and red at its edge.
format(1)
include("eastern_kit.dgpx.js")
pal(LIGHT_KEYS)
// the qi: near white core, pale and deeper coral red, vermilion, crimson only at an edge; never a flat red fill on him
pal({ z: "#fff8f4", y: "#ffa894", v: "#ff6a52", r: "#e5341e", R: "#b3162c", e: "#f6cdc2" })

const CASTER = { x: 46, y: 84 }
const TARGET = { x: 110, y: 84 }

// The timing: raise RAISE, aim AIMED, bead BEAD, flicks FLICKS (bead flies FLY ms, hit held HIT_FREEZE ms), lock LOCK, pulse from
// PULSE_AT every PULSE_GAP ms, bursts from HOLD_TO every BURST_GAP ms (last struck first), knees give at GIVE.
const LEAD = 240
const FROM = 300
const RAISE = 300
const AIMED = 600
const BEAD = 440
const FLICKS = [1020, 1230, 1440, 1650]
const FLY = 150
const HITS = FLICKS.map((f) => f + FLY)
const HIT_FREEZE = 90
const LOCK = HITS[3] + 210
const PULSE_AT = LOCK + 360
const PULSE_GAP = 150
const HOLD_TO = LOCK + 930
const BURST_GAP = 120
const burstAt = (i) => HOLD_TO + BURST_GAP * (3 - i)
const GIVE = burstAt(0)

{

  // He raises his near hand and points at the other man; each flick draws it back and snaps it forward; after the fourth he chops down,
  // holds two fingers out while the seal holds, then lets the hand drop.
  const GATHER = { down: 1, lean: 0, nearHand: [5, 2], farHand: [-4, 8], nearFoot: 17, farFoot: 7 }
  const AIM = { down: 1.5, lean: 0.5, shift: 0.5, nearHand: [9, -1], farHand: [-3, 8], nearFoot: 18, farFoot: 6 }
  const WIND = { ...AIM, lean: -0.8, shift: 0, nearHand: [5.5, -2], farHand: [-5, 6.5] }
  const SNAP = { ...AIM, lean: 1.8, shift: 1.2, nearHand: [12, -2.5], farHand: [-2, 9] }
  const FOLLOW = { ...SNAP, lean: 1.3, shift: 1, nearHand: [11, -1.5] }
  const RAISED = { ...AIM, lean: -0.3, nearHand: [6.5, -7.5] }
  const CHOP = { ...AIM, down: 2.2, lean: 1.8, shift: 1.2, nearHand: [11, 3.5] }
  const SEAL = { ...AIM, lean: 0.6, nearHand: [7.5, -3] }
  const CASTER_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [RAISE + 150, GATHER], [AIMED, AIM],
    ...FLICKS.flatMap((f) => [[f - 80 - LAG, WIND], [f - LAG, SNAP], [f + 50 - LAG, FOLLOW]]),
    [HITS[3] + 90 - LAG, RAISED], [LOCK - LAG, CHOP], [LOCK + 120 - LAG, CHOP], [LOCK + 360 - LAG, SEAL],
    [GIVE - LAG, { ...SEAL, nearHand: [7.5, -3.5] }], [GIVE + 150, { ...AIM, nearHand: [8, 3] }],
    [GIVE + 450, { down: 0.8, nearHand: [6, 8] }], [GIVE + 700, {}]]

  // The other man, worked out every 30 ms: each struck part is thrown 2-3 px and held frozen; what is not yet struck flails 3-4 px.
  // Locked, only head and far arm strain; each pulse and burst jolts its part; the last throws him back, he kneels and stands.
  const HELD = { down: 2.4, lean: -3.4, chest: -1, shift: -2, nearHand: [9, 7.5], farHand: [-1.5, 4], nearFoot: 16, nearLift: 2.5, farFoot: 7 }
  const KNEES = { down: 5.5, chest: 3, lean: 1.5, nearHand: [3, 3], farHand: [1, 5] }
  const struck = (k, t) => (t < HITS[k] || t >= HITS[k] + 90 ? 0 : 1 - out((t - HITS[k]) / 90))
  const bursting = (i, t) => (t < burstAt(i) || t >= burstAt(i) + 120 ? 0 : 1 - out((t - burstAt(i)) / 120))
  const ringAge = (i, t) => t - (PULSE_AT + PULSE_GAP * i)
  const jolt = (i, t) => (ringAge(i, t) >= 0 && ringAge(i, t) < 60 ? 1 : 0)
  const wave = (t, ms, at) => Math.sin((2 * Math.PI * t) / ms + at)
  const flail = (t) => out(seg(t, HITS[0], HITS[0] + 150))
  const straining = (t) => t >= HITS[3] + 90 && t < GIVE
  const headShake = (t) => (straining(t) && hash(Math.floor((t + 60) / 90), 3) < 0.5 ? 1 : 0)
  const farShake = (t) => (straining(t) ? [Math.round(2 * hash(Math.floor(t / 90), 5) - 1), Math.round(2 * hash(Math.floor(t / 90), 6) - 1)] : [0, 0])
  const bodyAt = (t) => {
    if (t < HITS[0]) {
      const i = idleHow(t)
      return { down: i.down, chest: i.chest }
    }
    const hips = t < HITS[3] ? 0 : 1
    return { down: 1 + (HELD.down - 1) * hips + 1.6 * struck(3, t) + 1.5 * bursting(3, t) + 0.6 * jolt(3, t), chest: HELD.chest + headShake(t),
      lean: HELD.lean - 2.5 * struck(0, t) - 3.5 * bursting(0, t) - 0.8 * jolt(0, t), shift: -1.2 - 0.8 * hips - 1.4 * struck(0, t) - 1.2 * struck(3, t) - 1.8 * bursting(0, t) }
  }
  const armsAt = (t) => {
    const i = idleHow(t)
    const f = flail(t)
    const flung = bursting(0, t)
    const near = t < HITS[1] ? [i.nearHand[0] + f * (1.5 + 1.5 * wave(t, 400, 0)), 10 - f * (3 + 3 * wave(t, 400, 1.2))]
      : [HELD.nearHand[0] + 1.8 * struck(1, t) + bursting(1, t) + flung, HELD.nearHand[1] - 1.8 * struck(1, t) - 2 * bursting(1, t) - headShake(t) - jolt(1, t) - 3 * flung]
    const far = t < HITS[3] ? [i.farHand[0] - f * (1 + 1.5 * wave(t, 340, 2)), 10 - f * (3 + 3 * wave(t, 340, 0.4))]
      : [HELD.farHand[0] + 1.8 * struck(3, t) + farShake(t)[0] - 2 * flung, HELD.farHand[1] - 1.8 * struck(3, t) + farShake(t)[1] - 3 * flung]
    return { nearHand: near, farHand: far }
  }
  const legsAt = (t) => {
    const f = flail(t)
    const back = seg(t, HITS[0] + 30, HITS[0] + 240)
    const near = t < HITS[2] ? { nearFoot: 15 - 3 * back, nearLift: 2 * Math.sin(Math.PI * back) + (back < 1 ? 0 : 1.5 * Math.max(0, wave(t, 420, 0))) }
      : { nearFoot: HELD.nearFoot + 1.8 * struck(2, t) + 2 * bursting(2, t), nearLift: HELD.nearLift + 1.8 * struck(2, t) + 1.5 * bursting(2, t) + jolt(2, t) }
    return { ...near, farFoot: t < HITS[3] ? 8 + f : HELD.farFoot, farLift: t < HITS[3] ? f * 1.5 * Math.max(0, wave(t, 420, Math.PI)) : 0 }
  }
  // his arms follow his hips by LAG ms, so their keys are worked out LAG ms ahead
  const howAt = (t) => ({ ...bodyAt(t), ...legsAt(t), ...armsAt(t + LAG) })
  const STEPS = []
  for (let t = LEAD; t <= GIVE; t += 30) STEPS.push([t, howAt(t)])
  const TARGET_KEYS = [...idleLead(), ...STEPS,
    [GIVE + 120, { ...HELD, down: 3, lean: -5, chest: -1.5, shift: -3.2, nearHand: [8, 0], farHand: [-4, 2], nearLift: 0.5 }],
    [GIVE + 300, KNEES], [GIVE + 380, { ...KNEES, down: 4.8 }], [GIVE + 470, { ...KNEES, down: 5.4 }], [GIVE + 680, { ...KNEES, down: 5.1, chest: 2.5 }],
    [GIVE + 830, { down: 2.4, chest: 1, lean: 0.6, nearHand: [5, 7], farHand: [-2, 7], nearFoot: 17 }],
    [GIVE + 980, { down: 0.8, chest: 0.3, nearHand: [6, 8] }], [GIVE + 1100, {}]]
  const casterAt = motion(CASTER_KEYS)
  const targetAt = motion(TARGET_KEYS, { face: -1 })
  const poses = new Map()
  const targetPose = (t) => {
    let p = poses.get(t)
    if (!p) {
      p = targetAt(t)
      poses.set(t, p)
    }
    return p
  }
  const TOTAL = FROM + 30 * Math.ceil((GIVE + 1100 + 90 - FROM) / 30)
  const N = (TOTAL - FROM) / 30
  moves("_flicker", [...CASTER_KEYS, [TOTAL + 30, {}]], { step: 30 })
  moves("_sealed", [...TARGET_KEYS, [TOTAL + 30, {}]], { step: 30, face: -1 })

  // The points struck, about 8 px apart: upper chest, near forearm by the wrist, low shin, and last the low belly 2 px toward his back
  const POINTS = [(p) => mix(p.waist, p.neck, 0.35), (p) => mix(p.near.elbow, p.near.hand, 0.85), (p) => mix(p.near.knee, p.near.ankle, 0.85), (p) => mix(p.hip, p.waist, 0.05)]
  const pointAt = (i, t) => {
    const q = inRoomAt(TARGET, POINTS[i](targetPose(t)))
    if (i === 0) return [q[0], q[1] - 0.675 * headShake(t)]
    return i === 3 ? [q[0] + 2, q[1]] : q
  }
  const fingerAt = (t) => {
    const h = inRoomAt(CASTER, casterAt(t).near.hand)
    return [h[0] + 2, h[1] - 1]
  }
  const headAt = (t) => inRoomAt(TARGET, targetPose(t).head)

  // The qi's pen (the kit's keyRankedPen); the hotter key wins
  const RANK = new Int8Array(128)
  "eRrvyz".split("").forEach((k, n) => (RANK[k.charCodeAt(0)] = n + 1))
  const offHead = (pen, head, r) => ({
    px: (x, y, key) => {
      if ((Math.round(x) - head[0]) ** 2 + (Math.round(y) - head[1]) ** 2 > r * r) pen.px(x, y, key)
    },
  })
  // A stroke along points: width w(s) from 0 to 1 along it, from `from` to `to` of it
  const strokeOn = (pen, pts, w, key, from = 0, to = 1) => {
    const lens = [0]
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    const total = lens[lens.length - 1]
    if (total <= 0) return
    let i = 1
    for (let d = from * total; d <= to * total; d += 0.5) {
      while (i < pts.length - 1 && lens[i] < d) i++
      const u = (d - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1])
      discOn(pen, pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u, w(d / total), key)
    }
  }
  // A line of light from a to b: a white core with an `edge` (coral), `wide` px at a narrowing to `tip`
  const beamOn = (pen, a, b, wide, tip = wide, edge = "v") => {
    strokeOn(pen, [a, b], (s) => (wide + (tip - wide) * s) / 2 + 0.35, edge)
    strokeOn(pen, [a, b], (s) => (wide + (tip - wide) * s) / 2 - 0.4, "z")
  }
  // A flare of qi: near white in the middle, pale red, coral red, vermilion at the edge; `pale` keeps to white and pale red
  const flareOn = (pen, x, y, r, pale = false) => {
    discOn(pen, x, y, r, pale ? "e" : "r")
    discOn(pen, x, y, r * 0.72, pale ? "y" : "v")
    discOn(pen, x, y, r * 0.45, pale ? "z" : "y")
    discOn(pen, x, y, Math.max(0.8, r * 0.2), "z")
  }
  // A ring of light going out, u 0 to 1 of its life, in `arcs` arcs: 2 px then 1 px, breaking up from `from`; `upper`, `above`, `top`
  // and `sector` ([from, to] degrees) keep part of it. Lighter than his outline so it reads as light.
  const ringOn = (pen, x, y, r, u, { seed = 1, arcs = 4, two = 0.34, from = 0.5, hot = "v", upper = false, above = 96, top = 0, sector = null } = {}) => {
    const [cx, cy] = [Math.round(x), Math.round(y)]
    const far = Math.ceil(r) + 1
    const turn = 360 * hash(seed, 77)
    for (let b = Math.max(top, cy - far); b <= Math.min(above - 1, upper ? cy : cy + far); b++) {
      for (let a = cx - far; a <= cx + far; a++) {
        const d = Math.round(Math.hypot(a - x, b - y))
        const outer = d === Math.round(r)
        if (!outer && !(u < two && d === Math.round(r) - 1)) continue
        const raw = (Math.atan2(b - y, a - x) * 180) / Math.PI + 720
        if (sector && (raw - sector[0]) % 360 > sector[1] - sector[0]) continue
        const deg = (raw - turn) % 360
        if (arcs && ((deg % (360 / arcs)) + 360 / arcs) % (360 / arcs) > (360 / arcs) * 0.68) continue
        if (u > from && hash(Math.floor(deg / 30) + 13 * seed, seed) < (u - from) * 1.6) continue
        pen.px(a, b, !outer ? "y" : u < two ? hot : u < 0.7 ? "v" : "e")
      }
    }
  }
  const PLUS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  // a glint: a near white point with short arms, pale red, coral, vermilion to the tips
  const glintOn = (pen, x, y, arm) => {
    pen.px(x, y, "z")
    for (let s = 1; s <= arm; s++) for (const [dx, dy] of PLUS) pen.px(x + dx * s, y + dy * s, s === 1 ? "y" : s === 2 ? "v" : "r")
  }
  // A white cross, arms of `arm` px, edged 1 px in coral
  const crossOn = (pen, x, y, arm) => {
    const inside = (a, b) => (a === 0 && Math.abs(b) <= arm) || (b === 0 && Math.abs(a) <= arm)
    for (let b = -arm - 1; b <= arm + 1; b++) {
      for (let a = -arm - 1; a <= arm + 1; a++) {
        if (inside(a, b)) pen.px(x + a, y + b, "z")
        else if (PLUS.some(([dx, dy]) => inside(a + dx, b + dy))) pen.px(x + a, y + b, "v")
      }
    }
  }
  // A four-point star of light, 9 px across and edged 1 px in coral: white, its tips pale red
  const starOn = (pen, x, y) => {
    const [cx, cy] = [Math.round(x), Math.round(y)]
    const inside = (a, b) => {
      const s = Math.max(Math.abs(a), Math.abs(b))
      return s <= 4 && Math.min(Math.abs(a), Math.abs(b)) <= 1.6 * (1 - s / 5.5)
    }
    for (let b = -5; b <= 5; b++) {
      for (let a = -5; a <= 5; a++) {
        if (inside(a, b)) pen.px(cx + a, cy + b, Math.max(Math.abs(a), Math.abs(b)) >= 4 ? "y" : "z")
        else if (PLUS.some(([dx, dy]) => inside(a + dx, b + dy))) pen.px(cx + a, cy + b, "v")
      }
    }
  }

  // The charge: two rings closing in on his fingertip and the bead growing there, a new one after each flick
  const beadR = (t) => {
    if (t < BEAD) return 0
    if (t < FLICKS[0]) return 0.8 + 1.9 * out(seg(t, BEAD, AIMED + 300))
    for (let k = 0; k < 3; k++) if (t >= FLICKS[k] && t < FLICKS[k + 1]) return t < FLICKS[k] + 60 ? 0 : 1.2 + 1.2 * out(seg(t, FLICKS[k] + 60, FLICKS[k] + 180))
    return 0
  }
  const GATHER_RINGS = [AIMED - 30, AIMED + 180]
  const chargeOn = (pen, t) => {
    const f = fingerAt(t)
    const p = offHead(pen, inRoomAt(CASTER, casterAt(t).head), 6.5)
    for (const g of GATHER_RINGS) {
      const u = (t - g) / 180
      if (u < 0 || u >= 1) continue
      const r = 2.5 + 9.5 * (1 - u * u)
      for (let deg = 0; deg < 360; deg += 4) {
        if ((deg + 30) % 90 >= 62) continue
        const [dx, dy] = dirOf(deg)
        p.px(f[0] + dx * r, f[1] + dy * r, u < 0.5 ? "r" : "v")
      }
    }
    const r = beadR(t)
    if (r <= 0) return
    const throb = r * (1 + 0.12 * Math.sin(t / 45))
    discOn(pen, f[0], f[1], throb + 0.8, "r")
    discOn(pen, f[0], f[1], throb, "v")
    discOn(pen, f[0], f[1], throb * 0.55, "y")
    pen.px(f[0], f[1], "z")
  }

  // Each flick's bead in flight: a small arc, white head 3 px edged in coral, two-step streak behind
  const flightOf = (k, t) => {
    const age = t - FLICKS[k]
    if (age < 0 || age >= FLY) return null
    const a = fingerAt(FLICKS[k])
    const b = pointAt(k, HITS[k])
    const u = age / FLY
    const p = mix(a, b, u)
    return { x: p[0], y: p[1] - 3 * Math.sin(Math.PI * u), dir: Math.atan2(b[1] - a[1], b[0] - a[0]) }
  }
  const flightOn = (pen, t) => {
    for (let k = 0; k < 4; k++) {
      const f = flightOf(k, t)
      if (!f) continue
      const [ux, uy] = [Math.cos(f.dir), Math.sin(f.dir)]
      const back = (d) => [f.x - ux * d, f.y - uy * d]
      strokeOn(pen, [back(1), back(14)], (s) => 1.5 - 1.2 * s, "r")
      strokeOn(pen, [back(1), back(8)], (s) => 0.8 - 0.4 * s, "y")
      const [x, y] = [Math.round(f.x), Math.round(f.y)]
      discOn(pen, x, y, 1.7, "v")
      discOn(pen, x, y, 1.1, "z")
    }
  }
  // his fingertip as each bead leaves: a ring and a glint; a glint at his two fingers while he holds the seal
  const fingersOn = (pen, t) => {
    FLICKS.forEach((f, k) => {
      const age = t - f
      if (age < 0 || age >= 60) return
      ringOn(pen, ...fingerAt(f), 2.5 + 2.5 * (age / 30), age / 60, { seed: 50 + k, arcs: 3, two: 0.5, from: 1 })
      if (age < 30) glintOn(pen, ...fingerAt(t).map(Math.round), 2)
    })
    if (t >= LOCK + 120 && t < GIVE) glintOn(pen, ...fingerAt(t).map(Math.round), 1)
  }

  // Where each bead strikes: a white 9 px star edged in coral on the landing frame, then the point and a ring of four coral arcs
  const hitsOn = (pen, t) => {
    for (let k = 0; k < 4; k++) {
      const age = t - HITS[k]
      if (age < 0 || age >= 180) continue
      const [x, y] = pointAt(k, HITS[k])
      const p = offHead(pen, headAt(t), 7)
      if (age < 30) starOn(p, x, y)
      else ringOn(p, x, y, 8 + 6 * out((age - 30) / 150), (age - 30) / 150, { seed: k + 1, two: 0.5 })
    }
  }

  // The points left: a white 2 by 2 px core with coral corners; each shows its seal (a white diamond in a pale red ring) as the pulse reaches it
  const RING_AT = [[2, 1], [1, 2], [2, 2]].flatMap(([a, b]) => [[a, b], [-a, b], [a, -b], [-a, -b]])
  const TIPS = [[-1, -1], [2, -1], [-1, 2], [2, 2]]
  const sealedAt = (i, t) => (ringAge(i, t) >= 0 && ringAge(i, t) < 90) || (t >= LOCK && t < LOCK + 60)
  const marksOn = (pen, t) => {
    for (let i = 0; i < 4; i++) {
      if (t < HITS[i] + 30 || t >= burstAt(i)) continue
      const p = pointAt(i, t)
      if (sealedAt(i, t)) {
        const [x, y] = p.map(Math.round)
        pen.px(x, y, "z")
        for (const [dx, dy] of PLUS) pen.px(x + dx, y + dy, "z")
        for (const [dx, dy] of RING_AT) pen.px(x + dx, y + dy, "y")
        continue
      }
      const [x, y] = [Math.round(p[0] - 0.5), Math.round(p[1] - 0.5)]
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) pen.px(x + dx, y + dy, "z")
      for (const [dx, dy] of TIPS) pen.px(x + dx, y + dy, "v")
    }
  }

  // The meridian joining the points in the order struck: a 2 px line, bright while the pulse runs along it, faint from the lock on.
  // The pulse: a white head, PULSE_GAP ms per point, each showing its seal (marksOn) and a ring of three arcs (none round the chest's)
  const pulseOf = (k) => PULSE_AT + PULSE_GAP * k
  const lineOf = (k, t) => {
    const a = pointAt(k, t)
    const b = pointAt(k + 1, t)
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return { len, at: (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u] }
  }
  const lineShownAt = (k, t) => {
    if (t >= LOCK && t < LOCK + 60) return 1
    const age = t - pulseOf(k)
    return age < 0 || age >= PULSE_GAP + 90 ? 0 : Math.min(1, age / PULSE_GAP)
  }
  const pulseOn = (pen, t) => {
    for (let k = 0; k < 3; k++) {
      if (t >= burstAt(k + 1)) continue
      const ln = lineOf(k, t)
      if (t >= LOCK + 60 && ln.len > 6) beamOn(pen, ln.at(3 / ln.len), ln.at(1 - 3 / ln.len), 1.4, 1.4, "e")
      const shown = lineShownAt(k, t)
      if (!shown) continue
      const end = Math.min(ln.len - 3, ln.len * shown)
      if (end > 3) beamOn(pen, ln.at(3 / ln.len), ln.at(end / ln.len), 2)
      const age = t - pulseOf(k)
      if (age >= 0 && age < PULSE_GAP) {
        const [x, y] = ln.at(age / PULSE_GAP).map(Math.round)
        discOn(pen, x, y, 1.7, "v")
        discOn(pen, x, y, 1.1, "z")
      }
    }
    for (let i = 1; i < 4; i++) {
      const age = ringAge(i, t)
      if (age >= 0 && age < 120) ringOn(offHead(pen, headAt(t), 7), ...pointAt(i, t), 4 + 5 * out(age / 120), age / 120, { seed: 20 + i, arcs: 3 })
    }
  }

  // The chop: a band of light for two frames along the way his fingertip came down
  const chopOn = (pen, t) => {
    const age = t - LOCK
    if (age < -30 || age > 30) return
    const pts = [fingerAt(t - 90), fingerAt(t - 60), fingerAt(t - 30), fingerAt(t)]
    strokeOn(pen, pts, (s) => (0.3 + 1.4 * s) * (age > 0 ? 0.6 : 1), age > 0 ? "e" : "r")
    if (age <= 0) strokeOn(pen, pts, (s) => 0.7 * s, "y")
  }

  const KNEE_ROW = 74
  // Broken: each point bursts in turn: an 8 px flare held by a short freeze, a white point, a ring of three arcs out to 11 px
  const burstsOn = (pen, t) => {
    const p = offHead(pen, headAt(t), 7)
    for (let i = 1; i < 4; i++) {
      const age = t - burstAt(i)
      if (age < 0 || age >= 210) continue
      const [x, y] = pointAt(i, burstAt(i))
      if (age < 60) flareOn(p, x, y, 4.2, true)
      else if (age < 90) {
        discOn(p, x, y, 1.6, "y")
        p.px(x, y, "z")
      }
      if (age >= 30 && age < 150) ringOn(p, x, y, 4 + 7 * out((age - 30) / 120), (age - 30) / 120, { seed: 10 + i, arcs: 3, upper: i === 2, hot: i === 2 ? "y" : "v", above: KNEE_ROW })
    }
  }
  // The chest, last, carries his fall: a solid white core with seven white rays held by the freeze, then four short rays, then the point.
  // From GIVE + 60 an arc by the wisps; six sparks and three wisps of qi leave beside him (LAST_SPARKS, WISPS)
  const CHEST = pointAt(0, GIVE)
  const RAYS = [[-58, 15], [-12, 17], [28, 11], [72, 9], [122, 11], [163, 17], [205, 13]]
  const SHORT_RAYS = [[-12, 7], [72, 6], [163, 7], [255, 5]]
  const burstShapeOn = (pen, x, y, core, rays, tips, rim = "R") => {
    const cells = new Map()
    const mark = (a, b, key) => {
      const i = b * 160 + a
      if (cells.get(i) !== "z") cells.set(i, key)
    }
    const stamp = (cx, cy, r, key) => discOn({ px: (a, b) => mark(a, b, key) }, cx, cy, r, key)
    stamp(x, y, core, "z")
    for (const [deg, long] of rays) {
      const [dx, dy] = dirOf(deg)
      for (let d = core - 0.5; d <= long; d += 0.5) stamp(x + dx * d, y + dy * d, d > long - 1.5 ? 0.6 : 1.25, tips && d > (long * 3) / 4 ? "v" : "z")
    }
    for (const [i, key] of cells) pen.px(i % 160, (i / 160) | 0, key)
    for (const i of cells.keys()) for (const n of [i - 1, i + 1, i - 160, i + 160]) if (!cells.has(n)) pen.px(n % 160, (n / 160) | 0, rim)
  }
  const chestOn = (pen, t) => {
    const age = t - GIVE
    if (age < 0 || age >= 210) return
    const p = offHead(pen, headAt(t), 7)
    const [x, y] = CHEST.map(Math.round)
    if (age < 30) burstShapeOn(p, x, y, 3.4, RAYS, true)
    else if (age < 60) burstShapeOn(p, x, y, 1.2, SHORT_RAYS, false, "v")
    else if (age < 90) burstShapeOn(p, x, y, 1.2, [], false)
    if (age >= 60) {
      const u = (age - 60) / 150
      const r = 10 + 12 * out(u)
      const how = { seed: 40, arcs: 0, two: 0.2, from: 0.5, above: KNEE_ROW, top: Math.round(headAt(t)[1]) }
      ringOn(offHead(pen, headAt(t), 9), x, y, r, u, { ...how, sector: [140, 220] })
    }
  }

  // After his chest bursts: three wavering wisps rise beside him (12 px), and a last white cross glints at the point for two frames
  const WISPS = [[-15, -2, 45], [13, -4, 55], [-13, 6, 65]]
  const endOn = (pen, t) => {
    const p = offHead(pen, headAt(t), 7)
    WISPS.forEach(([dx, dy, late], j) => {
      const age = t - GIVE - late
      if (age < 0 || age >= 140) return
      const u = age / 140
      const [x0, y0] = [CHEST[0] + dx, CHEST[1] + dy - 12 * out(u)]
      for (let s = 0; s < 8; s++) {
        const x = x0 + 1.2 * Math.sin(s * 0.8 + age / 50 + j)
        const key = u < 0.8 ? (s < 3 ? "v" : u < 0.5 ? "y" : "e") : "e"
        p.px(x, y0 - s, key)
        if (s < 3 && u < 0.75) p.px(x + 1, y0 - s, key)
      }
    })
    const g = t - (GIVE + 150)
    if (g >= 0 && g < 60) crossOn(p, ...pointAt(0, t).map(Math.round), g < 30 ? 2 : 1)
  }

  // The seal on the floor under him while he is held: a 62 by 12 px ellipse, a dashed inner one, ticks, and four nodes (one per point) that
  // light as the pulse reaches them. It opens with the lock, breathes paler and brighter, and is gone as the wrist bursts.
  const FLOOR = { x: TARGET.x - 1, y: 84, rx: 31, ry: 6 }
  const onFloorAt = (deg, share) => [FLOOR.x + FLOOR.rx * share * Math.cos((deg * Math.PI) / 180), FLOOR.y + FLOOR.ry * share * Math.sin((deg * Math.PI) / 180)]
  const floorSealOn = (pen, t) => {
    const age = t - LOCK
    if (age < 0 || t >= burstAt(1)) return
    const size = 0.75 + 0.25 * out(seg(age, 0, 60))
    const breath = age >= 60 && (age - 60) % 300 >= 210
    const line = breath ? "y" : "v"
    for (let deg = 0; deg < 360; deg += 0.5) {
      const [x, y] = onFloorAt(deg, size)
      pen.px(x, y, line)
      if (deg > 25 && deg < 155) pen.px(x, y + 1, "R")
      if (deg % 12 < 7) pen.px(...onFloorAt(deg, size * 0.6), line)
    }
    for (let k = 0; k < 12; k++) for (const f of [0.76, 0.84]) pen.px(...onFloorAt(k * 30, size * f), line)
    for (let q = 0; q < 4; q++) {
      const [x, y] = onFloorAt(q * 90 + 45, size).map(Math.round)
      const lit = ringAge(q, t) >= 0 && ringAge(q, t) < 90
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (Math.abs(a) + Math.abs(b) <= 2) pen.px(x + a, y + b, Math.abs(a) + Math.abs(b) <= 1 ? "z" : lit || breath ? "y" : "v")
    }
  }

  // Particles: motes drawn in to his fingertip, sparks flung back from each hit, qi drawn into the points, lines leaving the chest; never dark red
  const towardFinger = (t) => fingerAt(FROM + t)
  const aroundFinger = (seed) => (t, point, i) => {
    const f = fingerAt(FROM + t)
    const [dx, dy] = dirOf(360 * rand(i, seed))
    const d = 12 + 8 * rand(i, seed + 1)
    return [f[0] + dx * d, f[1] + dy * d]
  }
  const CHARGE = [emit({ seed: 10, rate: [25, 70], at: BEAD - 80 - FROM, until: FLICKS[0] - 60 - FROM, from: aroundFinger(11), to: towardFinger, life: [220, 360], draw: "streak", long: 2, keys: "rvy", fade: 0.9 }),
    emit({ seed: 12, rate: 30, at: FLICKS[0] - FROM, until: HITS[3] - FROM, from: aroundFinger(13), to: towardFinger, life: [180, 280], draw: "streak", long: 2, keys: "rvy", fade: 0.9 })]
  const HIT_WAYS = [0, 1, 2, 3].map((k) => {
    const a = fingerAt(FLICKS[k])
    const b = pointAt(k, HITS[k])
    const way = (Math.atan2(a[1] - b[1], a[0] - b[0]) * 180) / Math.PI
    return k === 0 ? 200 : Math.max(160, Math.min(200, (way + 360) % 360))
  })
  const HIT_SPARKS = HITS.map((h, k) => burst({ seed: 20 + k, n: 8, at: h - FROM, from: pointAt(k, h), spread: [0, 2], angle: [HIT_WAYS[k] - 20, HIT_WAYS[k] + 60], speed: [50, 220],
    drag: 3, gravity: 30, life: [120, 260], draw: "streak", long: 3, keys: "zyvre", fade: 0.6, avoid: { head: 7 } }))
  const SEIZE = [0, 1, 2, 3].map((i) => burst({ seed: 30 + i, n: 6, arrive: LOCK + 300 - FROM, from: pointAt(i, LOCK), ring: [10, 16], angle: [0, 300], to: (t) => pointAt(i, FROM + t),
    life: [180, 300], draw: "streak", long: 2, keys: "vvy", avoid: { head: 6 } }))
  const LAST_SPARKS = [[165, 195], [-15, 15]].map(([a0, a1], j) => burst({ seed: 44 + j, n: 3, at: GIVE - FROM, from: CHEST, ring: [9, 11], angle: [a0, a1], speed: [80, 150],
    drag: 2.5, gravity: 0, life: [120, 180], draw: "streak", long: 3, keys: "zzy", tail: "ye", fade: 0.6, avoid: { head: 7 } }))

  // All the qi before him on one plain track, which carries the hits (a freeze per strike and burst, long for the lock and chest).
  // No shakes: a shake anywhere makes the GIF bigger by a margin that takes no veil
  fx("flick_fx", { ...BOX, ms: times(N, 30), hits: [...HITS.map((h) => ({ frame: (h - FROM) / 30, freeze: HIT_FREEZE })),
    { frame: (LOCK - FROM) / 30, freeze: 210 }, ...[3, 2, 1].map((i) => ({ frame: (burstAt(i) - FROM) / 30, freeze: 60 })),
    { frame: (GIVE - FROM) / 30, freeze: 150 }] },
    ...CHARGE, ...HIT_SPARKS, ...SEIZE, ...LAST_SPARKS, (c) => {
      const t = FROM + c.t
      const pen = keyRankedPen(RANK)
      pulseOn(pen, t)
      chargeOn(pen, t)
      flightOn(pen, t)
      fingersOn(pen, t)
      chopOn(pen, t)
      hitsOn(pen, t)
      marksOn(pen, t)
      burstsOn(pen, t)
      chestOn(pen, t)
      endOn(pen, t)
      pen.done(c)
    })

  // As he locks, one ring goes out behind him from 12 px to 27 px, in four coral arcs
  const SEAL_AT = inRoomAt(TARGET, mix(targetPose(LOCK).hip, targetPose(LOCK).neck, 0.5))
  const shockOn = (pen, t) => {
    const age = t - LOCK
    if (age >= 0 && age < 330) ringOn(pen, SEAL_AT[0], SEAL_AT[1], 12 + 15 * out(age / 330), age / 330, { seed: 31, two: 0.5, from: 0.3 })
  }
  // the ring and the floor seal, played as two tracks round the men: above the floor's middle row behind them, the rest before
  fx("flick_seal", { ...BOX, ms: times(N, 30) }, behind({ above: 85 }, (c) => {
    const pen = keyRankedPen(RANK)
    shockOn(pen, FROM + c.t)
    floorSealOn(pen, FROM + c.t)
    if (c.t >= LOCK - FROM && c.t < burstAt(1) - FROM) c.onFloor(85)
    pen.done(c)
  }))

  // The light of it: glow on the paper, and him a little, never on the qi's own keys; behind him while locked, a flash as he locks
  const GLOW = { light: "#ff3a2e", steps: { 1: 0.08, 2: 0.2, 3: 0.4, 4: 0.66, 5: 0.9 }, by: { pon: { gain: 1.3, add: 0.25, from: 0.2 }, S: { gain: 0.35 }, M: { gain: 0.8 }, k: { gain: 0.2 }, zyvrRe: { gain: 0 } } }
  const STEPS5 = { keys: "12345", marks: [0.08, 0.2, 0.4, 0.66, 0.9], band: 0.14 }
  const heldAt = (t) => (t < burstAt(3) ? 1 : t < burstAt(2) ? 0.75 : t < burstAt(1) ? 0.5 : 0.3)
  fx("flick_glow", { ...BOX, ms: times(N, 30) }, (c) => {
    const t = FROM + c.t
    const age = t - LOCK
    if (age < 0 || t >= GIVE) return
    const pulse = Math.max(0, ...[0, 1, 2, 3].map((i) => (ringAge(i, t) >= 0 ? Math.exp(-ringAge(i, t) / 80) : 0)))
    c.lights([[SEAL_AT[0], SEAL_AT[1], (0.85 + 0.5 * Math.exp(-age / 150) + 0.25 * pulse) * heldAt(t), 34]], { ...STEPS5, falloff: 1.2, squash: 1.6 })
  })
  // Before him: glows round the bead, each flash, each point (bigger as it shows its seal), the pulse, the chop and each burst
  fx("flick_light", { ...BOX, ms: times(N, 30) }, (c) => {
    const t = FROM + c.t
    const lights = []
    const f = fingerAt(t)
    const r = beadR(t)
    if (r > 0) lights.push([f[0], f[1], 0.12 + 0.16 * r, 6 + 3 * r])
    for (const fl of FLICKS) if (t >= fl && t < fl + 90) lights.push([f[0], f[1], 0.6 * Math.exp(-(t - fl) / 40), 12])
    if (t >= LOCK + 120 && t < GIVE) lights.push([f[0], f[1], 0.3, 8])
    if (t >= LOCK - 30 && t <= LOCK) lights.push([f[0], f[1], 0.6, 12])
    for (let k = 0; k < 4; k++) {
      const fk = flightOf(k, t)
      if (fk) lights.push([fk.x, fk.y, 0.5, 8])
      const age = t - HITS[k]
      if (age >= 0 && age < 180) lights.push([...pointAt(k, HITS[k]), 1.0 * Math.exp(-age / 60), 14])
      if (t >= HITS[k] + 30 && t < burstAt(k)) lights.push([...pointAt(k, t), sealedAt(k, t) || t >= HOLD_TO - 150 ? 0.7 : 0.35 + 0.05 * Math.sin(t / 120 + k), sealedAt(k, t) ? 5 : 3.5])
    }
    for (let k = 0; k < 3; k++) {
      if (lineShownAt(k, t)) for (const u of [0.3, 0.7]) lights.push([...lineOf(k, t).at(u * lineShownAt(k, t)), 0.25, 5])
      const age = t - pulseOf(k)
      if (age >= 0 && age < PULSE_GAP) lights.push([...lineOf(k, t).at(age / PULSE_GAP), 0.5, 6])
    }
    for (let i = 1; i < 4; i++) {
      const age = t - burstAt(i)
      if (age >= 0 && age < 240) lights.push([...pointAt(i, burstAt(i)), 0.9 * Math.exp(-age / 80), 16])
    }
    if (t >= GIVE && t < GIVE + 240) lights.push([CHEST[0], CHEST[1], 1.4 * Math.exp(-(t - GIVE) / 90), 30])
    const lit = lights.filter((l) => l[2] > 0.03)
    if (lit.length) c.lights(lit, { ...STEPS5, falloff: 1.3, squash: 1.3 })
  })

  const RIM_BANDS = []
  for (let y = Math.round(headAt(LOCK)[1]) + 8; y < 88; y += 7) RIM_BANDS.push(y)
  anim("flick", { ...STAGE, tracks: ["paper",
    { asset: "flick_glow", ...SPOT, at: FROM, veil: GLOW }, { asset: "flick_seal", ...SPOT, at: FROM, only: "behind" },
    { asset: "_flicker", ...CASTER, until: TOTAL }, { asset: "_sealed", ...TARGET, until: TOTAL },
    // as he locks, a light red rim just outside his outline for the lock's frame, in bands 4 px tall
    ...RIM_BANDS.map((y) => ({ asset: "_sealed", ...TARGET, show: [LOCK, LOCK + 30], as: "y", grow: 1, clip: [80, y, 60, 4] })),
    { asset: "flick_seal", ...SPOT, at: FROM, only: "front" },
    { asset: "flick_light", ...SPOT, at: FROM, veil: GLOW }, { asset: "flick_fx", ...SPOT, at: FROM },
  ] })
}
