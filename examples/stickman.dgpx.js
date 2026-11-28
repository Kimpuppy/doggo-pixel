// The stickman and the room the effect examples share. His motion is keys on a curve: a pose at a time, every joint moving between them.
format(1)
pal({ k: "#141312", M: "#9a9993", S: "#fde8d2" }) // the stickman: outline, far limbs, the rest
pal({ f: "#433c5a", l: "#5f5779", b: "#2f2a42" }) // the room: wall, floor's edge, floor
const BOX = { w: 160, h: 96, pivot: [80, 84] }
const SPOT = { x: 80, y: 84 }
// A scene of the room: its outer 5 px are overscan, which a GIF leaves out and a shake slides into
const STAGE = { ...BOX, overscan: 5 }
// He stands on row 84, inside the floor; what lies on the floor is drawn round row 85, under his feet
sprite("room", BOX, rect(0, 0, 160, 78, "f"), rect(0, 78, 160, 1, "l"), rect(0, 79, 160, 17, "b"))

// Where the joint between a and b goes, for two bones that keep their lengths
function bend(a, b, l1, l2, side) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const far = Math.max(0.01, Math.hypot(dx, dy))
  const d = Math.min(far, l1 + l2 - 0.01)
  const along = (d * d + l1 * l1 - l2 * l2) / (2 * d)
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along))
  return [a[0] + (dx * along - dy * off * side) / far, a[1] + (dy * along + dx * off * side) / far]
}
// The px a line goes through
function along(points) {
  const out = []
  for (let i = 1; i < points.length; i++) {
    const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]]
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let s = 0; s <= n; s++) out.push([Math.round(x0 + ((x1 - x0) * s) / n), Math.round(y0 + ((y1 - y0) * s) / n)])
  }
  return out
}
// A line 3 px wide with its own dark edge, so a limb reads across his body
function stroke(c, cells, key) {
  for (const [x, y] of cells) {
    c.rect(x - 2, y - 1, 5, 3, "k")
    c.rect(x - 1, y - 2, 3, 5, "k")
  }
  for (const [x, y] of cells) {
    c.rect(x - 1, y, 3, 1, key)
    c.rect(x, y - 1, 1, 3, key)
  }
}
// His lines, far to near
const linesOf = ({ hip, waist, neck, far, near }) => [
  [along([far.shoulder, far.elbow, far.hand]), "M"], [along([hip, far.knee, far.ankle, far.toe]), "M"], [along([hip, waist, neck]), "S"],
  [along([hip, near.knee, near.ankle, near.toe]), "S"], [along([near.shoulder, near.elbow, near.hand]), "S"],
]
function man(c, pose) {
  const lines = linesOf(pose)
  for (const [cells, key] of lines.slice(0, 3)) stroke(c, cells, key)
  c.circ(pose.head[0], pose.head[1], 6, "k")
  c.circ(pose.head[0], pose.head[1], 5, "S")
  for (const [cells, key] of lines.slice(3)) stroke(c, cells, key)
}

// What man() draws for a pose at [ox, oy], without a call per px: manRaster(pose, at, keep) as keys, manMask(pose, at,
// { head, arms, pad }) as the px it covers; discHalves(r), a filled disc's half widths by row as the engine's circ draws it (r whole).
const discHalves = ((cache) => (r) => {
  if (cache[r]) return cache[r]
  const half = new Array(r + 1).fill(0)
  let [x, y, dx, dy] = [0, r, 0, 2 * r * r * r]
  let d = r * r - r * r * r + (r * r) / 4
  while (dx < dy) {
    half[y] = Math.max(half[y], x)
    x++
    dx += 2 * r * r
    if (d < 0) d += dx + r * r
    else {
      y--
      dy -= 2 * r * r
      d += dx - dy + r * r
    }
  }
  d = r * r * (x + 0.5) ** 2 + r * r * (y - 1) ** 2 - r ** 4
  while (y >= 0) {
    half[y] = Math.max(half[y], x)
    y--
    dy -= 2 * r * r
    if (d > 0) d += r * r - dy
    else {
      x++
      dx += 2 * r * r
      d += dx - dy + r * r
    }
  }
  return (cache[r] = half)
})({})
const manRaster = ((scratch, CODES) => (pose, [ox, oy], keep = false, w = BOX.w, h = BOX.h) => {
  // { codes, list }: codes 1, 2 and 3 for his keys k, M and S (the last drawn wins), and list the px it covers. keep: a new raster to keep;
  // without it one scratch raster is reused, so read it before the next call.
  let codes = scratch.codes
  if (keep) codes = new Uint8Array(w * h)
  else if (codes.length !== w * h) codes = scratch.codes = new Uint8Array(w * h)
  else for (const j of scratch.last) codes[j] = 0
  const list = []
  if (!keep) scratch.last = list
  const span = keep
    ? (a0, a1, b, code) => {
      for (let j = b * w + a0, end = b * w + a1; j <= end; j++) codes[j] = code
    }
    : (a0, a1, b, code) => {
      for (let j = b * w + a0, end = b * w + a1; j <= end; j++) {
        if (!codes[j]) list.push(j)
        codes[j] = code
      }
    }
  man({
    rect: (x, y, wide, high, k) => {
      const a0 = Math.max(0, x + ox)
      const a1 = Math.min(w - 1, x + ox + wide - 1)
      if (a0 > a1) return
      const code = CODES[k]
      for (let b = Math.max(0, y + oy), b1 = Math.min(h - 1, y + oy + high - 1); b <= b1; b++) span(a0, a1, b, code)
    },
    circ: (cx, cy, r, k) => {
      const half = discHalves(r)
      const code = CODES[k]
      for (let dy = -r; dy <= r; dy++) {
        const b = cy + oy + dy
        if (b < 0 || b >= h) continue
        const a0 = Math.max(0, cx + ox - half[Math.abs(dy)])
        const a1 = Math.min(w - 1, cx + ox + half[Math.abs(dy)])
        if (a0 <= a1) span(a0, a1, b, code)
      }
    },
  }, pose)
  return { codes, list }
})({ codes: new Uint8Array(BOX.w * BOX.h), last: [] }, { k: 1, M: 2, S: 3 })
const manMask = (pose, [ox, oy], { head = true, arms = true, pad = 0, w = BOX.w, h = BOX.h } = {}) => {
  // 1 where he is, outline and all: his lines' boxes and head disc. Without his head, or arms too, and pad px wider, when asked
  const m = new Uint8Array(w * h)
  const box = (x0, x1, y0, y1) => {
    const a0 = Math.max(0, x0)
    const a1 = Math.min(w - 1, x1)
    if (a0 > a1) return
    for (let b = Math.max(0, y0), b1 = Math.min(h - 1, y1); b <= b1; b++) m.fill(1, b * w + a0, b * w + a1 + 1)
  }
  const lines = linesOf(pose)
  for (let n = 0; n < lines.length; n++) {
    if (!arms && (n === 0 || n === 4)) continue
    for (const [x, y] of lines[n][0]) {
      box(x + ox - 2 - pad, x + ox + 2 + pad, y + oy - 1 - pad, y + oy + 1 + pad)
      box(x + ox - 1 - pad, x + ox + 1 + pad, y + oy - 2 - pad, y + oy + 2 + pad)
    }
  }
  if (head) {
    for (const r of [6 + pad, 5]) {
      const half = discHalves(r)
      for (let dy = -r; dy <= r; dy++) box(pose.head[0] + ox - half[Math.abs(dy)], pose.head[0] + ox + half[Math.abs(dy)], pose.head[1] + oy + dy, pose.head[1] + oy + dy)
    }
  }
  return m
}

// How he stands. down lowers his hips, shift moves them forward, chest moves what is above them down, lean moves that forward;
// each hand is from its shoulder, each foot where it is and how far lifted; air lifts all of him.
const STANDING = { down: 0, shift: 0, chest: 0, lean: 0, farHand: [-6, 10], nearHand: [6, 10], farFoot: 8, nearFoot: 15, farLift: 0, nearLift: 0, air: 0 }
const bodyOf = (how) => {
  const { down, shift, chest, lean, farHand, nearHand, farFoot, nearFoot, farLift, nearLift } = { ...STANDING, ...how }
  const hip = [12 + shift, 25 + down]
  const neck = [hip[0] + 1 + lean, hip[1] - Math.sqrt(Math.max(1, 169 - lean * lean)) + chest]
  const arm = (shoulder, [dx, dy]) => {
    const hand = [shoulder[0] + dx, shoulder[1] + dy]
    return { shoulder, elbow: bend(shoulder, hand, 6, 6, 1), hand }
  }
  const leg = (x, lift) => {
    const ankle = [x, 37 - lift]
    return { knee: bend(hip, ankle, 6.5, 6.5, -1), ankle, toe: [x + 3, 38 - lift] }
  }
  return { hip, waist: [(hip[0] + neck[0]) / 2, (hip[1] + neck[1]) / 2], neck, head: [neck[0] + 1, neck[1] - 5],
    far: { ...arm([neck[0] - 1, neck[1] + 2], farHand), ...leg(farFoot, farLift) }, near: { ...arm([neck[0] + 1, neck[1] + 2], nearHand), ...leg(nearFoot, nearLift) } }
}
function posed(how, face = 1) {
  const { air } = { ...STANDING, ...how }
  return mapPose(bodyOf(how), (p) => [Math.round((face < 0 ? 24 - p[0] : p[0]) + 16), Math.round(p[1] + 15 - air)])
}
// His box; inRoomAt(place, p): a point p of his in the room, for him standing at place; offsetOf(place): where his box's corner is
const MAN_BOX = { w: 56, h: 56, pivot: [28, 55] }
const inRoomAt = (place, p) => [place.x - MAN_BOX.pivot[0] + p[0], place.y - MAN_BOX.pivot[1] + p[1]]
const offsetOf = (place) => [place.x - MAN_BOX.pivot[0], place.y - MAN_BOX.pivot[1]]
const mapPose = (p, f) => (Array.isArray(p) ? f(p) : Object.fromEntries(Object.entries(p).map(([k, v]) => [k, mapPose(v, f)])))
const shoulderOf = (place, how, near = true) => {
  const h = { ...STANDING, ...how }
  return [place.x + (near ? 2 : 0) + h.shift + h.lean, place.y - 13 + h.down - Math.sqrt(169 - h.lean * h.lean) + h.chest]
}
const reachToward = (shoulder, point, far, clamp) => {
  // a hand from its shoulder toward a point: as far as the point and far px at most (clamp), or always far px
  const [dx, dy] = [point[0] - shoulder[0], point[1] - shoulder[1]]
  if (!clamp) {
    const a = Math.atan2(dy, dx)
    return [Math.cos(a) * far, Math.sin(a) * far]
  }
  const k = Math.min(1, far / Math.max(0.01, Math.hypot(dx, dy)))
  return [dx * k, dy * k]
}

// A pose as numbers, hands by angle and reach, so an arm swings on an arc and keeps its length
const toNumbers = (how) => {
  const h = { ...STANDING, ...how }
  return [h.down, h.chest, h.lean, Math.atan2(h.farHand[1], h.farHand[0]), Math.hypot(...h.farHand), Math.atan2(h.nearHand[1], h.nearHand[0]), Math.hypot(...h.nearHand), h.farFoot, h.nearFoot, h.farLift, h.nearLift, h.air, h.shift]
}
const fromNumbers = (v) => ({ down: v[0], chest: v[1], lean: v[2], farHand: [Math.cos(v[3]) * v[4], Math.sin(v[3]) * v[4]], nearHand: [Math.cos(v[5]) * v[6], Math.sin(v[5]) * v[6]], farFoot: v[7], nearFoot: v[8], farLift: v[9], nearLift: v[10], air: v[11], shift: v[12] })
const ABOVE = [1, 2, 3, 4, 5, 6] // what goes with his chest, rather than his hips and feet

// A curve through keys [ms, [numbers]]: it keeps its speed through a key and stops only where it turns back, so it never overshoots
function keysCurve(keys) {
  const ts = keys.map((k) => k[0])
  const vs = keys.map((k) => k[1])
  const slope = (i, j) => (vs[i + 1][j] - vs[i][j]) / (ts[i + 1] - ts[i])
  const speeds = vs.map((v, i) => v.map((_, j) => {
    if (i === 0 || i === vs.length - 1) return 0
    const [a, b] = [slope(i - 1, j), slope(i, j)]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }))
  return (t) => {
    if (t <= ts[0]) return vs[0]
    if (t >= ts[ts.length - 1]) return vs[vs.length - 1]
    let i = 0
    while (t >= ts[i + 1]) i++
    const span = ts[i + 1] - ts[i]
    const u = (t - ts[i]) / span
    return vs[i].map((v, j) => (2 * u ** 3 - 3 * u ** 2 + 1) * v + (u ** 3 - 2 * u ** 2 + u) * span * speeds[i][j] + (-2 * u ** 3 + 3 * u ** 2) * vs[i + 1][j] + (u ** 3 - u ** 2) * span * speeds[i + 1][j])
  }
}
function curve(keys) {
  const vs = keys.map((k) => toNumbers(k[1]))
  for (let i = 1; i < vs.length; i++) {
    for (const a of [3, 5]) {
      while (vs[i][a] - vs[i - 1][a] > Math.PI) vs[i][a] -= 2 * Math.PI
      while (vs[i][a] - vs[i - 1][a] < -Math.PI) vs[i][a] += 2 * Math.PI
    }
  }
  return keysCurve(keys.map((k, i) => [k[0], vs[i]]))
}
const numberCurve = (keys) => {
  // one number through keys [ms, value], on the same curve
  const c = keysCurve(keys.map(([t, v]) => [t, [v]]))
  return (t) => c(t)[0]
}
// What a pose draws, to tell poses apart
function drawnAs(pose) {
  const grid = new Array(56 * 56).fill(0)
  const rect = (x, y, w, h, key) => {
    for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) grid[b * 56 + a] = key
  }
  man({ rect, circ: () => {} }, pose)
  return grid.join("") + pose.head
}
// Frames from poses over time: a pose that draws the same as the one before is that frame, held
function held(total, step, poseAt, loop) {
  const out = []
  for (let t = 0; t < total; t += step) {
    const pose = poseAt(t)
    // a knee under his sole only shows as px lost off his box: say which, and when
    for (const side of ["far", "near"]) if (pose[side].knee[1] > 53) throw new Error(`at ${t} ms his ${side} knee goes under the floor: bring that foot nearer his hips, or raise his hips`)
    const said = drawnAs(pose)
    if (out.length && out[out.length - 1].said === said) out[out.length - 1].ms += step
    else out.push({ pose, said, ms: step })
  }
  if (loop && out.length > 1 && out[0].said === out[out.length - 1].said) out[0].ms += out.pop().ms
  return out
}
// A one-shot from keys, which says when he has settled, for his Idle to take over. Hips and feet lead and the rest follows LAG ms after
const LAG = 40
function motion(keys, { face = 1, chestFirst = false } = {}) {
  const at = curve(keys)
  const late = (j) => ABOVE.includes(j) !== chestFirst
  const seen = new Map()
  return (t) => {
    if (!seen.has(t)) {
      const [now, then] = [at(t), at(t - LAG)]
      seen.set(t, posed(fromNumbers(now.map((v, j) => (late(j) ? then[j] : v))), face))
    }
    return seen.get(t)
  }
}
// Where his head and hands are on each frame, for a track that keeps off them (avoid: { head: 7 })
const pointsOf = (poses) => ({ head: poses.map((p) => p.head), nearHand: poses.map((p) => p.near.hand), farHand: poses.map((p) => p.far.hand), chest: poses.map(chestOf) })
const chestOf = (p) => [(p.waist[0] + p.neck[0]) / 2, (p.waist[1] + p.neck[1]) / 2]
function moves(name, keys, { step = 40, ...how } = {}) {
  const frames = held(keys[keys.length - 1][0] + LAG + step, step, motion(keys, how))
  anim(name, { ...MAN_BOX, loop: false, figure: true, points: pointsOf(frames.map((f) => f.pose)) }, ...frames.map(({ pose, ms }) => frame({ ms }, (c) => man(c, pose))))
  return frames.slice(0, -1).reduce((sum, f) => sum + f.ms, 0)
}
// A loop from a pose at each time. It is an fx(), which keeps line checks off a stand-in; figure: true says it is a body all the same
function loops(name, total, step, howAt, face = 1) {
  const frames = held(total, step, (t) => posed(howAt(t), face), true)
  fx(name, { ...MAN_BOX, loop: true, ms: frames.map((f) => f.ms), figure: true, points: pointsOf(frames.map((f) => f.pose)) }, (c) => man(c, frames[c.frame].pose))
  return frames
}

// His Idle: he breathes, hips sinking first and the rest following, arms opening a little with the breath
const IDLE_MS = 1920
const idleHow = (t) => {
  const a = (2 * Math.PI * t) / IDLE_MS
  const down = 0.5 - 0.5 * Math.cos(a)
  const top = 0.5 - 0.5 * Math.cos(a - 0.7)
  const open = 0.6 * Math.sin(a)
  return { down, chest: top - down, farHand: [-6 - open, 10], nearHand: [6 + open, 10] }
}
const idleLead = (ms = [0, 80, 160]) => {
  return ms.map((t) => [t, idleHow(t)])
}
loops("_idle", IDLE_MS, 80, idleHow)
loops("_idle_left", IDLE_MS, 80, idleHow, -1) // looking the other way, as one who faces him
