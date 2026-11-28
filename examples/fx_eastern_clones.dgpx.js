// Shadow clones: he raises two fingers before his face, ink rising behind him, and three ink copies of him (black outline, pale
// wash body) peel off, run out leaving ink prints and strike one after another: the front one thrusts and pushes him back, the
// one at his back kicks and pushes him forward, the high one leaps over and drops on him so that he sinks to his knees.
format(1)
include("eastern_kit.dgpx.js")

const CASTER = { x: 38, y: 84 }
const TARGET = { x: 112, y: 84 }

// The timing. He raises his fingers by SEAL while ink rises behind him from POOL; the copies peel off at SPLIT (the back one
// first), PEEL ms each, and run; they crouch where they land and strike one after another at HITS, each held by the hit's freeze
// for HOLDS ms, the last the longest; each melts for MELT ms and its pool dries over SOAK_MS. [front, back, high]
const LEAD = 240
const FROM = 390
const SEAL = 700
const POOL = 520
const SPLIT = [1300, 1150, 1450]
const PEEL = 150
const HITS = [2070, 2340, 2640]
const HOLDS = [100, 100, 300]
const MELT = 450
const SOAK_MS = 1000
const FIRST = Math.min(...SPLIT)
const LAST = Math.max(...SPLIT)

{
  // He sinks and raises his near hand before his face, two fingers up, his far hand at his hip; holds it while they go, and stands
  const SEALED = { down: 2.5, lean: 0.5, shift: -0.5, nearHand: [7.5, -6.5], farHand: [-4, 7], farFoot: 5, nearFoot: 19 }
  const CASTER_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [SEAL, SEALED], [LAST + 60, { ...SEALED, down: 3.2, lean: 1 }],
    [HITS[2] + 300, { ...SEALED, down: 2.8, lean: 1 }], [HITS[2] + 1000, { down: 1, nearHand: [6, 7], farFoot: 6, nearFoot: 17 }], [HITS[2] + 1450, {}]]
  // (his Idle's 80 ms steps would leave a 10 ms frame against 30 ms steps: he settles with the other man)
  const CASTER_DONE = moves("_seal", CASTER_KEYS, { step: 30 })
  const casterAt = motion(CASTER_KEYS)

  // The other man, facing the caster: thrust at from the front he folds back, kicked from behind he is thrown forward
  const KNEES = { down: 5, chest: 2.5, lean: 1, nearHand: [3, 2], farHand: [2, 4] }
  const TARGET_KEYS = [...idleLead(), [LEAD, idleHow(LEAD)], [HITS[0] - 30, idleHow(HITS[0] - 30)],
    [HITS[0], { down: 1.4, chest: 1.2, lean: -9, shift: -3, nearHand: [5, -1], farHand: [3, 2] }],
    [HITS[0] + 120, { down: 1.8, chest: 1, lean: -6.5, shift: -3.4, nearHand: [5, 2], farHand: [3, 5] }],
    [HITS[1], { down: 2.4, chest: 2, lean: 7, shift: 1, nearHand: [4, 4], farHand: [2, 5] }],
    [HITS[1] + 120, { down: 2.6, chest: 1.8, lean: 5, shift: 1.2, nearHand: [4, 3], farHand: [2, 4] }],
    [HITS[2], KNEES], [HITS[2] + 150, { ...KNEES, down: 5.5 }], [HITS[2] + 600, { ...KNEES, down: 4.6 }],
    [HITS[2] + 1150, { down: 1.2, chest: 0.4, nearHand: [6, 8] }], [HITS[2] + 1450, {}]]
  const TARGET_DONE = moves("_struck", TARGET_KEYS, { step: 30, face: -1, chestFirst: true })
  const targetAt = motion(TARGET_KEYS, { face: -1, chestFirst: true })

  // The copies run as he would: strides keyed every 90 ms, arms against legs; a leap goes crouch, push off, tuck at the top, reach down
  const RUN = [{ down: 2, lean: 4, shift: 1, nearFoot: 21, farFoot: 4, farLift: 2, nearHand: [-4, 7], farHand: [6, 6] },
    { down: 1.5, lean: 4, shift: 1, nearFoot: 5, farFoot: 20, nearLift: 2, nearHand: [7, 5], farHand: [-5, 7] }]
  const strides = (t0, t1) => {
    const n = Math.max(1, Math.round((t1 - t0) / 90) - 1)
    return Array.from({ length: n }, (_, k) => [Math.round(t0 + ((t1 - t0) * (k + 1)) / (n + 1)), RUN[k % 2]])
  }
  const PEELING = { ...SEALED, nearHand: [5, 5], lean: 1.5 }
  const PEELED = { ...SEALED, nearHand: [4, 6], lean: 2.5 }
  const CROUCH = { down: 4.5, lean: 3, shift: -1, nearFoot: 17, farFoot: 7, nearHand: [-5, 6], farHand: [-7, 5] }
  const PUSH = { down: 0, air: 8, lean: 5, shift: 2, nearFoot: 11, farFoot: 7, farLift: 6, nearLift: 2, nearHand: [6, -4], farHand: [4, -3] }
  // tucked at the top of a leap, nearly even each way, so that the one that turns in the air turns there
  const TUCK = { air: 42, nearLift: 10, farLift: 10, nearFoot: 13, farFoot: 11, nearHand: [3, 5], farHand: [-3, 5] }
  const RISING = { air: 34, nearLift: 8, farLift: 9, nearFoot: 13, farFoot: 10, lean: 3, nearHand: [5, -2], farHand: [-3, 0] }
  const RELAXED = { down: 3, lean: -1, nearFoot: 13, farFoot: 6, nearHand: [-3, 7], farHand: [-6, 6] }
  const DOWN = { air: 14, nearLift: 3, farLift: 5, nearFoot: 15, farFoot: 7, lean: -1, nearHand: [-4, 4], farHand: [-7, 2] }
  // touching down, so that the landing takes three frames
  const TOUCH = { air: 3, down: 3, nearLift: 2, farLift: 2, nearFoot: 14, farFoot: 6, lean: -1.5, nearHand: [-4, 5], farHand: [-7, 3] }
  // The copies: where each strikes from, the way it faces, its poses: landed, it crouches, sinks deeper, draws back on the frame
  // before its blow (pull: that many ms before it) and strikes. Each body on its own slant: the first upright, lunging
  const CLONE_DEFS = [
    { face: 1, seed: 11, hits: "near.hand", way: 0, pull: 70, splash: 12, from: 200, out: 255,
      ready: { down: 5, lean: -3, shift: -2, nearFoot: 16, farFoot: 3, nearHand: [-7, 2], farHand: [-2, 6] },
      drawn: { down: 5.5, lean: -4.5, shift: -3.5, nearFoot: 16, farFoot: 3, nearHand: [-9, 1], farHand: [-1, 6] },
      strike: { down: 3.5, lean: 3, shift: 3, nearFoot: 23, farFoot: 5, nearHand: [12, -1], farHand: [-6, 5] },
      after: { down: 3.2, lean: 2.2, shift: 2.5, nearFoot: 22, farFoot: 5, nearHand: [10.5, 1], farHand: [-6, 6] },
      arrive: 1780, run: [1450, 1780], xs: [[1300, 38], [1450, 46], [1510, 51], [1720, 81], [1780, 86]] },
    // over his head and down at his back, turning in the air at the top of its leap
    { face: -1, seed: 23, hits: "near.toe", way: 195, pull: 70, splash: 12, from: -50, out: -74, turn: 1850,
      ready: { down: 6, lean: -2, nearFoot: 12, nearLift: 10, farFoot: 5, nearHand: [-3, 5], farHand: [-7, 4] },
      drawn: { down: 6.5, lean: -1, shift: -1.5, nearFoot: 9, nearLift: 12, farFoot: 5, nearHand: [-2, 5], farHand: [-8, 3] },
      strike: { down: 5.5, lean: -6, shift: 7.5, farFoot: 12, nearFoot: 32.3, nearLift: 15, nearHand: [2, 7], farHand: [-8, 2] },
      after: { down: 5, lean: -5, shift: 6.5, farFoot: 12, nearFoot: 30, nearLift: 12, nearHand: [2, 7], farHand: [-8, 2] },
      arrive: 2130, run: [1300, 1600], jump: [1600, 1650], rising: 1790,
      xs: [[1150, 38], [1300, 46], [1450, 69], [1600, 92], [1650, 94], [1790, 108], [1850, 114], [2090, 133], [2130, 134]] },
    // it runs a little way and waits low behind the first; it leaps after the first blow, rising at a slant, draws in at the top
    // and drops about 20 px on him, its foot on his shoulder as he sinks
    { face: 1, seed: 37, hits: "near.toe", way: 50, pull: 120, splash: 0, from: 190, out: 153,
      ground: { down: 5, lean: 2, shift: -1, nearFoot: 17, farFoot: 6, nearHand: [-4, 7], farHand: [-7, 5] },
      rise: { air: 32, shift: -2, lean: 2, nearFoot: 13, nearLift: 9, farFoot: 9, farLift: 9, nearHand: [7, -2], farHand: [-6, 1] },
      drawn: { air: 43, shift: -8, lean: -3, nearFoot: 11, nearLift: 11, farFoot: 5, farLift: 8, nearHand: [6, 5], farHand: [-9, 2] },
      strike: { air: 21, shift: 3, lean: -7, nearFoot: 24, nearLift: 3, farFoot: 7, farLift: 1, nearHand: [8.4, 8.4], farHand: [-10, 6] },
      after: { air: 22, shift: 3, lean: -6, nearFoot: 23, nearLift: 4, farFoot: 7, farLift: 1, nearHand: [8, 8], farHand: [-10, 6] },
      // it waits 6 px and more clear of the first, and leaps once the first has slumped, not on the same frame
      arrive: 1810, run: [1600, 1810], jump: [2220, 2280],
      xs: [[1450, 38], [1600, 46], [1660, 50], [1810, 58], [2220, 59], [2280, 61], [2520, 86], [2640, 93]] },
  ]
  const CLONES = CLONE_DEFS.map((cl, i) => {
    const at = SPLIT[i]
    const go = at + PEEL
    const hit = HITS[i]
    const soak = hit + 60
    // no copy is held mid-melt by a later blow's freeze: one whose melt would run into the last blow waits whole, its kick
    // relaxing, and melts after that freeze
    const melt = !cl.strike.air && soak < HITS[2] && soak + MELT > HITS[2] ? HITS[2] + 60 : soak
    const held = HITS.find((h) => h >= melt + 120 && h < melt + MELT)
    const fallFrom = held ? held - melt + 30 : 120
    // its pull, so that it is down into the floor 30 ms before its melt ends (about 34 px)
    const sinking = (2 * 34) / ((MELT - 30 - fallFrom) / 1000) ** 2
    const deeper = (p) => ({ ...p, down: (p.down || 0) + 0.8, lean: (p.lean || 0) - 0.6 })
    const slump = (p) => ({ farFoot: p.farFoot, nearFoot: p.nearFoot, down: 8, chest: 3, lean: 1, nearHand: [3, 10], farHand: [-3, 10] })
    const blow = [[hit - cl.pull - 60, deeper(cl.ready || cl.ground)], [hit - cl.pull, cl.drawn], [hit - LAG, cl.strike], [hit + 40, cl.strike], [soak, cl.after], ...(melt > soak ? [[soak + 200, RELAXED], [melt, RELAXED], [melt + 150, slump(RELAXED)]] : [[soak + 150, slump(cl.after)]])]
    const start = [[at, PEELING], [go, PEELED], ...strides(cl.run[0], cl.run[1])]
    let moving
    if (i === 0) moving = [motion([...start, [cl.arrive, cl.ready], ...blow])]
    else if (i === 1) {
      const air = motion([...start, [cl.jump[0], CROUCH], [cl.jump[1], PUSH], [cl.rising, RISING], [cl.turn, TUCK]])
      const landing = motion([[cl.turn, TUCK], [cl.arrive - 120, DOWN], [cl.arrive - 40, TOUCH], [cl.arrive, cl.ready], ...blow], { face: -1 })
      moving = [air, landing]
    } else {
      moving = [motion([...start, [cl.arrive, cl.ground], [cl.jump[0] - 60, deeper(cl.ground)], [cl.jump[0], CROUCH], [cl.jump[1], PUSH],
        [cl.jump[1] + 120, cl.rise], [hit - cl.pull, cl.drawn], [hit - LAG, cl.strike], [hit + 40, cl.strike], [soak, cl.after],
        [soak + 120, { air: 22, shift: 2, lean: -2, nearFoot: 17, nearLift: 6, farFoot: 13, farLift: 5, nearHand: [3, 8], farHand: [-2, 8] }]])]
    }
    const poseAt = (t) => (cl.turn && t >= cl.turn ? moving[1] : moving[0])(Math.min(t, melt + MELT))
    return { ...cl, at, go, hit, soak, melt, fallFrom, sinking, poseAt, xAt: numberCurve(cl.xs) }
  })
  const placeOf = (cl, t) => ({ x: Math.round(cl.xAt(Math.min(t, cl.melt))), y: CASTER.y })
  const poseOf = (cl, t) => cl.poseAt(t)
  const pick = (pose, path) => path.split(".").reduce((o, k) => o[k], pose)
  const hitPoint = (cl) => inRoomAt(placeOf(cl, cl.hit), pick(poseOf(cl, cl.hit), cl.hits))
  const waistOf = (cl, t) => inRoomAt(placeOf(cl, t), poseOf(cl, t).waist)

  // His drawing as calls on c (man()): what his lines and head cover, with the keys they are drawn
  const drawn = (pose, [ox, oy], put) => {
    const c = {
      rect: (x, y, w, h, k) => {
        for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) put(a + ox, b + oy, k)
      },
      circ: (cx, cy, r, k) => {
        const half = discHalves(r)
        for (let dy = -r; dy <= r; dy++) for (let a = -half[Math.abs(dy)]; a <= half[Math.abs(dy)]; a++) put(cx + a + ox, cy + dy + oy, k)
      },
    }
    man(c, pose)
  }

  // His shape on the frame at t, outline and all
  const HIM = new Map()
  const himAt = (t) => {
    if (!HIM.has(t)) {
      HIM.set(t, manMask(targetAt(t), offsetOf(TARGET)))
    }
    return HIM.get(t)
  }
  const behindHim = (ink, t) => {
    const him = himAt(t)
    return { px: (x, y, k) => (fits(Math.round(x), Math.round(y)) && him[Math.round(y) * 160 + Math.round(x)] ? 0 : ink.px(x, y, k)) }
  }

  // A flat pool of ink on the floor at x, rx px each way: fixed edge for its seed, flattened four times
  const POOL_EDGES = {}
  const poolOn = (pen, x, rx, key, seed, row = 85, flat = 4) => {
    if (!key || rx < 0.6) return
    const edge = POOL_EDGES[seed] || (POOL_EDGES[seed] = edgeOf(seed, 0.28))
    const far = Math.ceil(rx * 1.35)
    for (let b = -2; b <= 2; b++) for (let a = -far; a <= far; a++) {
      const d = blotDepth(a, b * flat, rx, edge)
      if (d < 1) pen.px(Math.round(x + a), row + b, d > 0.78 ? paler(key, 1) || key : key)
    }
  }

  // Before they go, the ink he gathers rises behind his back as a column, its edges never still
  const CASTER_AT = new Map()
  const casterBack = (t) => {
    if (!CASTER_AT.has(t)) {
      const back = new Array(96).fill(160)
      drawn(casterAt(t), offsetOf(CASTER), (a, b) => fits(a, b) && (back[b] = Math.min(back[b], a)))
      CASTER_AT.set(t, back)
    }
    return CASTER_AT.get(t)
  }
  const columnOn = (pen, t) => {
    if (t < POOL || t >= LAST + 60) return
    const back = casterBack(t)
    const left = 3 - SPLIT.filter((at) => t >= at + 30).length - SPLIT.filter((at) => t >= at && t < at + 30).length * 0.5
    const tall = 32 * out(seg(t, POOL, FIRST)) * (left / 3)
    if (tall < 2) return
    const top = 85 - tall
    for (let y = Math.ceil(top); y <= 85; y++) {
      const up = (85 - y) / tall
      const half = 2.2 + 2.2 * Math.sin(Math.PI * Math.min(1, up * 1.15)) + 1.6 * (smooth(y * 0.35, t * 0.03, 19) - 0.5)
      let edge = back[y]
      for (let b = y; edge >= 160 && b <= 85; b++) edge = back[b]
      const right = Math.min(edge, CASTER.x - 4) - 2 + 1.0 * (smooth(y * 0.2, t * 0.02, 29) - 0.5)
      const key = up > 0.5 ? "K" : "D"
      for (let x = Math.round(right - 2 * half); x <= Math.round(right); x++) pen.px(x, y, x === Math.round(right - 2 * half) ? "D" : key)
    }
  }
  // Before it splits, his outline shivers apart: two pale copies of it a px or two to each side, swapping every frame, behind him
  const shiverOn = (pen, t) => {
    if (t < FIRST - 210 || t >= FIRST) return
    const k = Math.floor((t - SEAL) / 30)
    const apart = (1 + (k % 2)) * (k % 2 ? 1 : -1)
    for (const side of [-1, 1]) drawn(casterAt(t), [CASTER.x - 28 + side * apart, CASTER.y - 55], (a, b, key) => key === "k" && fits(a, b) && pen.px(a, b, "H"))
  }

  // A copy is his own figure drawn in ink: outline in black ink, far limbs a mid wash, the rest a pale wash
  const trailOf = (cl) => dirOf(cl.way + 180)
  const INKED = { k: "K", M: "G", S: "H" }
  const STRUCK = { k: "K", M: "D", S: "G" }
  const FADING = [{ k: "J", M: "Q", S: "Q" }, { k: "H", M: "J", S: "Q" }, { k: "D", M: "H", S: "J" }, { k: "K", M: "G", S: "J" }]
  const NAMES = ["", "k", "M", "S"]
  const NONE = new Uint8Array(160 * 96)
  const CASTER_SHAPE = new Map()
  const casterShape = (t) => {
    if (t >= LAST + PEEL + 240) return NONE
    if (!CASTER_SHAPE.has(t)) CASTER_SHAPE.set(t, manMask(casterAt(t), offsetOf(CASTER)))
    return CASTER_SHAPE.get(t)
  }
  const keyCodes = (keys) => [0, keys.k.charCodeAt(0), keys.M.charCodeAt(0), keys.S.charCodeAt(0)]
  const copyOn = (pen, cl, t, keys, him, caster) => {
    const { codes, list } = manRaster(poseOf(cl, t), offsetOf(placeOf(cl, t)))
    const kc = keyCodes(keys)
    for (const j of list) if (!him[j] && !caster[j]) pen.put(j, kc[codes[j]])
  }
  const footOf = (cl) => inRoomAt(placeOf(cl, cl.melt), poseOf(cl, cl.melt).hip)[0]
  // A copy melts over MELT ms. A ground one slumps where it stands (arms drop, knees give), a step darker, still his figure, then
  // falls into the floor, faster as it goes, and what reaches the floor splashes out along it until it ends as its pool.
  const meltKeys = (ms) => (ms < 60 ? INKED : STRUCK)
  const sinkOn = (pen, cl, i, t, him, caster) => {
    const ms = t - cl.melt
    if (ms >= MELT) return
    const high = !!cl.strike.air
    const pose = high ? poseOf(cl, cl.melt + ms) : poseOf(cl, t)
    const [ox, oy] = offsetOf(placeOf(cl, cl.melt))
    const from = high ? 0 : cl.fallFrom
    const s = Math.max(0, ms - from) / 1000
    const fall = (high ? 1250 : cl.sinking) * s * s * 0.5
    const cx = high ? inRoomAt(placeOf(cl, cl.melt), pose.waist)[0] : footOf(cl)
    const kc = keyCodes(meltKeys(ms))
    const splash = "D".charCodeAt(0)
    const squash = 1 - 0.8 * seg(fall, 4, 30)
    const { codes, list } = manRaster(pose, [ox, oy])
    for (const j of list) {
      const x0 = j % 160
      const y0 = (j / 160) | 0
      const y = 84 - (84 - (y0 + fall)) * (y0 + fall <= 84 ? squash : 1)
      if (y <= 84) {
        const yy = Math.round(y)
        let at = yy * 160 + x0
        if (yy >= 0 && yy < 96 && !him[at] && !caster[at]) pen.put(at, kc[codes[j]])
        at += 160
        if (fall > 8 && yy + 1 >= 0 && yy + 1 < 96 && !him[at] && !caster[at] && yy < 84) pen.put(at, kc[codes[j]])
        continue
      }
      const over = y - 84
      if (over > 44) continue
      const x = Math.round(cx + (x0 - cx) * 1.1 + Math.sign(x0 - cx || 1) * over * 0.45)
      const yy = 84 + (Math.round(over) % 2)
      if (fits(x, yy) && !him[yy * 160 + x] && !caster[yy * 160 + x]) pen.put(yy * 160 + x, splash)
    }
  }
  // While it runs or leaps, ink drags behind it 2-3 px from its back and feet, and drips from its far foot
  const dragOn = (pen, t) => {
    CLONES.forEach((cl) => {
      const moving = (t >= cl.go && t < cl.arrive) || (cl.jump && t >= cl.jump[1] && t < (cl.strike.air ? cl.hit - cl.pull : cl.arrive))
      if (!moving) return
      const dx = cl.xAt(t) - cl.xAt(t - 30)
      if (Math.abs(dx) < 0.5) return
      const sx = Math.sign(dx)
      const pose = poseOf(cl, t)
      const place = placeOf(cl, t)
      const w = inRoomAt(place, pose.waist)
      for (let k = 3; k <= 5; k++) pen.px(Math.round(w[0] - sx * k), Math.round(w[1]), k < 5 ? "G" : "J")
      for (const toe of [pose.far.toe, pose.near.toe]) {
        const f = inRoomAt(place, toe)
        for (let k = 2; k <= 3; k++) pen.px(Math.round(f[0] - sx * k), Math.round(f[1]), "H")
      }
      const f = inRoomAt(place, pose.far.toe)
      if (Math.floor(t / 30) % 2) pen.px(Math.round(f[0] - sx), Math.round(f[1]) + 2, "H")
    })
  }
  // As each runs, its feet print ink on the floor every 90 ms, drying away
  const printsOn = (pen, t) => {
    CLONES.forEach((cl) => {
      const [r0, r1] = cl.run
      for (let s = r0 + 60, k = 0; s <= r1; s += 90, k++) {
        const age = t - s
        if (age < 0 || age >= 480) continue
        const key = paler("D", Math.floor(age / 120))
        if (key) discOn(pen, placeOf(cl, s).x + (k % 2 ? 3 : -2), 85, 1.2, key)
      }
    })
  }
  // Each one's pool: a ground one's from where it lands, small as it waits, taking in what melts and drying in four steps
  const poolsOn = (pen, t) => {
    CLONES.forEach((cl, i) => {
      const ms = t - cl.melt
      if (ms >= SOAK_MS) return
      const dry = (from) => paler("K", ms < from ? 0 : 1 + Math.floor(seg(ms, from, SOAK_MS) * 4))
      if (cl.strike.air) {
        if (ms < 150) return
        return poolOn(pen, waistOf(cl, cl.melt)[0], 3 + 10 * out(seg(ms, 150, MELT)), dry(MELT + 200), 43)
      }
      if (t < cl.arrive) return
      const landed = 3.5 + out(seg(t, cl.arrive, cl.arrive + 90))
      poolOn(pen, footOf(cl), ms < 0 ? landed : landed + 9 * out(seg(ms, 200, MELT)), ms < 0 ? "D" : dry(MELT + 200), 41 + i)
    })
  }
  // The copies, the back one behind, the front one in front; from its soak each melts
  const DEPTH = [1, 2, 0]
  const clonesOn = (pen, t) => {
    if (t < FIRST || t >= Math.max(...CLONES.map((cl) => cl.melt)) + MELT) return
    const him = himAt(t)
    const caster = casterShape(t)
    const copies = new Uint8Array(160 * 96)
    const onCopies = { px: (x, y, k) => ((copies[y * 160 + x] = 1), pen.px(x, y, k)), put: (j, code) => ((copies[j] = 1), pen.put(j, code)) }
    for (const i of DEPTH) {
      const cl = CLONES[i]
      if (t < cl.at) continue
      if (t >= cl.melt) {
        sinkOn(onCopies, cl, i, t, him, caster)
        continue
      }
      const keys = t < cl.go ? FADING[Math.min(3, Math.floor(((t - cl.at) / PEEL) * 4))] : t >= cl.hit && t < cl.hit + 60 ? STRUCK : INKED
      copyOn(onCopies, cl, t, keys, him, caster)
    }
    burstsOn(pen, t, him, copies)
  }

  // As it strikes its ink drags behind it: from where it drew back to where it is, and on past that the way it trails
  const tailOn = (pen, t) => {
    CLONES.forEach((cl, i) => {
      const from = cl.hit - cl.pull
      if (t < from + 30 || t >= cl.hit + (i === 2 ? 0 : 180)) return
      const pts = []
      for (let s = Math.min(t, cl.hit); s >= from - 1; s -= 15) pts.push(waistOf(cl, s))
      const [tx, ty] = trailOf(cl)
      const last = pts[pts.length - 1]
      if (i < 2) pts.push([last[0] + tx * 8, last[1] + ty * 8])
      const age = seg(t, cl.hit + 30, cl.hit + 180)
      brushOn(pen, pathOf(pts), { wide: (s) => 2.6 * (1 - s) ** 0.8 + 0.4, dry: 0.4, age: age * 0.9, seed: 60 + i, tone: 1 })
    })
  }

  // Behind him as each blow lands: a small ragged pale bloom just past him the way it went, held through its freeze, drying fast
  const BLOOM = edgeOf(61, 0.3)
  const bloomOn = (pen, t) => {
    for (const cl of CLONES.slice(0, 2)) {
      const age = t - cl.hit
      if (age < 0 || age >= 180) continue
      const r = 4 + 3 * out(age / 150)
      const step = Math.floor(seg(age, 60, 180) * 3)
      const [hx, hy] = hitPoint(cl)
      const [ux, uy] = dirOf(cl.way)
      const [cx, cy] = [Math.round(hx + ux * 8), Math.round(hy + uy * 8)]
      for (let b = -Math.ceil(r * 1.4); b <= r * 1.4; b++) for (let a = -Math.ceil(r * 1.4); a <= r * 1.4; a++) {
        const d = blotDepth(a, b, r, BLOOM)
        if (d >= 1) continue
        const k = paler(d > 0.7 ? "J" : "Q", step)
        if (k) pen.px(cx + a, cy + b, k)
      }
    }
  }
  // Where its ink comes out of him: on from his waist the way `from` says to where it leaves his outline
  const exitOf = (cl, t) => {
    const him = himAt(t)
    const [ux, uy] = dirOf(cl.from)
    let [x, y] = inRoomAt(TARGET, targetAt(t).waist)
    let inside = false
    for (let k = 0; k < 40; k++) {
      const j = Math.round(y) * 160 + Math.round(x)
      if (fits(Math.round(x), Math.round(y)) && him[j]) inside = true
      else if (inside) return [x, y]
      x += ux
      y += uy
    }
    return hitPoint(cl)
  }
  // Ink knocked out of him by each blow: one big burst thrown out of him, black and solid from where it leaves him, bigger than
  // his head (the last as big as his body), its root thick
  const LOBES = [[-38, 0.68, 0.13, 60, 0.1], [3, 0.95, 0.15, 95, 0.12], [36, 0.78, 0.13, 70, 0.11]]
  // the last's, its middle the shortest and its top one a little down from level
  const HEAVY_LOBES = [[-26, 0.9, 0.14, 70, 0.11], [2, 0.74, 0.15, 95, 0.12], [22, 0.66, 0.13, 80, 0.11]]
  // [way off its line, how far out on the frame it lands, how big (3 a head of 12 px, 2 of 4 px, 1 of one), px a s it flies at]
  const DROPS = [[-37, 1.17, 2, 85], [-9, 1.31, 3, 105], [17, 1.06, 1, 75], [41, 1.24, 2, 65]]
  // each blow's: its size; its lobes; whether they run dry in streaks; whether its middle lobe's end is broken off as a drop;
  // when its lumps and drops are gone, ms from the blow
  const BURST_OF = [
    { size: 20, lobes: LOBES, dry: true, tip: false, life: 150, fall: 2000 },
    { size: 20, lobes: LOBES, dry: true, tip: false, life: 150, fall: 2000 },
    { size: 24, lobes: HEAVY_LOBES, dry: false, tip: true, life: 270, fall: 1200 },
  ]
  const BURSTS = []
  // a ragged blot at x, y, rx px along the way `way` and ry across it, its px added to cells
  const blotOf = (cells, x, y, way, rx, ry, edge) => {
    const [ux, uy] = dirOf(way)
    const far = Math.ceil(Math.max(rx, ry) * 1.4)
    for (let b = Math.floor(y - far); b <= y + far; b++) for (let a = Math.floor(x - far); a <= x + far; a++) {
      const dx = a + 0.5 - x
      const dy = b + 0.5 - y
      if (fits(a, b) && blotDepth(((dx * ux + dy * uy) / rx) * 8, ((dy * ux - dx * uy) / ry) * 8, 8, edge) < 1) cells.add(b * 160 + a)
    }
  }
  const burstOf = (i) => {
    if (BURSTS[i]) return BURSTS[i]
    const cl = CLONES[i]
    const [x, y] = exitOf(cl, cl.hit)
    const b = { ...BURST_OF[i], x, y, way: cl.out, seed: 70 + i, solid: new Set() }
    const [ux, uy] = dirOf(b.way)
    blotOf(b.solid, x + ux * b.size * 0.24, y + uy * b.size * 0.24, b.way, b.size * 0.36, b.size * 0.34, edgeOf(b.seed, 0.2))
    // its lobes from a little out along it, short of its body's edge by a third of their length
    const [px, py] = [x + ux * b.size * 0.18, y + uy * b.size * 0.18]
    b.lobes = b.lobes.map(([off, reach, root, v, big], k) => {
      const [tx, ty] = dirOf(b.way + off)
      const len = reach * b.size
      const half = (along) => root * b.size * (1 - 0.4 * Math.min(1, along / len)) + 1.2 * (smooth(along * 0.5, k * 4, b.seed) - 0.5)
      const far = Math.ceil(len + root * b.size + 2)
      for (let yy = Math.floor(py - far); yy <= py + far; yy++) for (let xx = Math.floor(px - far); xx <= px + far; xx++) {
        const [dx, dy] = [xx + 0.5 - px, yy + 0.5 - py]
        const along = dx * tx + dy * ty
        const across = dy * tx - dx * ty
        if (!fits(xx, yy) || along < 0) continue
        const inside = along <= len ? Math.abs(across) <= half(along) : Math.hypot(along - len, across) <= half(len)
        const lane = Math.floor(across + 40)
        const dry = b.dry && along > len * (0.6 + 0.3 * hash(lane, k + b.seed)) && smooth(lane * 1.3, k * 3, b.seed + 5) > 0.6
        if (inside && !dry) b.solid.add(yy * 160 + xx)
      }
      if (b.tip && k === 1) dropOf(b.solid, px + tx * (len + 3.5), py + ty * (len + 3.5), tx, ty, 1, 2)
      return { x: px + tx * len * 0.78, y: py + ty * len * 0.78, way: b.way + off, v, r: big * b.size, edge: edgeOf(b.seed + 3 + k, 0.3) }
    })
    b.lobes.push({ x: x + ux * b.size * 0.25, y: y + uy * b.size * 0.25, way: b.way, v: 35, r: 0.12 * b.size, edge: edgeOf(b.seed + 7, 0.3) })
    return (BURSTS[i] = b)
  }
  // a drop flying: a head
  const dropOf = (cells, x, y, vx, vy, r, tail) => {
    const [hx, hy] = r < 0.75 ? [Math.floor(x) + 0.5, Math.floor(y) + 0.5] : [Math.round(x), Math.round(y)]
    const v = Math.hypot(vx, vy) || 1
    for (let d = 0; d <= tail; d += 0.5) {
      const w = d === 0 ? r : r * (1 - d / (tail + 0.5))
      const [px, py] = [hx - (vx / v) * d, hy - (vy / v) * d]
      if (w < 0.8) {
        if (fits(Math.floor(px), Math.floor(py))) cells.add(Math.floor(py) * 160 + Math.floor(px))
        continue
      }
      for (let b = Math.floor(py - w); b <= py + w; b++) for (let a = Math.floor(px - w); a <= px + w; a++) {
        if ((a + 0.5 - px) ** 2 + (b + 0.5 - py) ** 2 <= w * w + 0.01 && fits(a, b)) cells.add(b * 160 + a)
      }
    }
  }
  // what is thrown, in key, behind him: over the copies with a px of the room's own colour round it there, or behind them
  const ROOM = ["p", "o", "n"].map((k) => k.charCodeAt(0))
  const paintOn = (pen, cells, key, him, copies, over) => {
    for (const j of cells) {
      if (him[j] || !over) continue
      for (const n of [j - 1, j + 1, j - 160, j + 160]) {
        if (n < 0 || n >= 160 * 96 || cells.has(n) || !copies[n] || him[n]) continue
        const row = (n / 160) | 0
        pen.put(n, ROOM[row < 78 ? 0 : row === 78 ? 1 : 2])
      }
    }
    const code = key.charCodeAt(0)
    for (const j of cells) if (!him[j] && (over || !copies[j])) pen.put(j, code)
  }
  const burstsOn = (pen, t, him, copies) => {
    CLONES.forEach((cl, i) => {
      const age = t - cl.hit
      if (age < 0 || age >= 270) return
      const b = burstOf(i)
      if (age >= b.life) return
      const cells = new Set()
      if (age < 30) for (const j of b.solid) cells.add(j)
      const s = Math.max(0, age - 30) / 1000
      const at = (x0, y0, way, v) => {
        const [dx, dy] = dirOf(way)
        return [x0 + dx * v * s, y0 + dy * v * s + 0.5 * b.fall * s * s, dx * v, dy * v + b.fall * s]
      }
      if (age >= 30) {
        for (const l of b.lobes) {
          const [x, y, vx, vy] = at(l.x, l.y, l.way, l.v)
          const r = Math.max(1.3, l.r * (1 - 0.35 * seg(age, 30, b.life)))
          if (y < 85) blotOf(cells, x, y, Math.atan2(vy, vx) * (180 / Math.PI), r * 1.35, r, l.edge)
        }
      }
      for (const [off, d0, big, v] of DROPS) {
        const [dx, dy] = dirOf(b.way + off)
        const [x, y, vx, vy] = at(b.x + dx * d0 * b.size, b.y + dy * d0 * b.size, b.way + off, v)
        if (y < 85) dropOf(cells, x, y, vx, vy, [0.5, 1, 1.7][big - 1], big)
      }
      paintOn(pen, cells, paler("K", Math.max(0, Math.floor((4 * (age - 30)) / (b.life - 30)))), him, copies, age < 30)
    })
  }
  // Where a blow lands: a short curved stroke of the brush round the contact on the striker's side
  const arcOn = (pen, cl, age, i) => {
    if (age < 0 || age >= 120) return
    const [hx, hy] = hitPoint(cl)
    const back = cl.way + 180
    const pts = []
    for (let a = -55; a <= 55; a += 11) {
      const [dx, dy] = dirOf(back + a)
      pts.push([hx + dx * 7, hy + dy * 7])
    }
    brushOn(pen, pathOf(pts), { wide: brushWidth(1.6, 2.8, 0.6), dry: 0.6, age: seg(age, 30, 120) * 0.9, seed: 90 + i })
  }
  // The striker's fist or foot smears ink along the way it struck, from where it drew back to the blow, 6-10 px, black
  const smearOn = (pen, t) => {
    CLONES.forEach((cl, i) => {
      const age = t - cl.hit
      if (age < -cl.pull + 30 || age >= 90) return
      const pts = []
      for (let s = Math.min(t, cl.hit); s >= cl.hit - cl.pull; s -= 10) pts.push(inRoomAt(placeOf(cl, s), pick(poseOf(cl, s), cl.hits)))
      if (pts.length < 2) return
      brushOn(pen, pathOf(pts), { wide: (u) => 3 * (1 - u) + 0.6, dry: 0.45, age: seg(age, 0, 90) * 0.9, seed: 80 + i })
    })
  }
  // On the last blow, three drops of ink thrown up out of the pool either side of his feet after the freeze, each a head with a tail
  // along its flight, falling back in. [where from, px a s out, px a s up, how big as the burst's drops]
  const CROWN = [[-9, -42, 100, 2], [8, 40, 112, 2], [13, 62, 76, 1]]
  const crownOn = (pen, feet, age, key) => {
    const s = age / 1000
    const cells = new Set()
    for (const [x0, vx, vy, big] of CROWN) {
      const [x, y] = [feet + x0 + vx * s, 84 - (vy * s - 380 * s * s)]
      if (s > 0 && y <= 84.5) dropOf(cells, x, y, vx, 760 * s - vy, [0.5, 1, 1.7][big - 1], big)
    }
    for (const j of cells) pen.px(j % 160, (j / 160) | 0, key)
  }
  const impactOn = (ink, t) => {
    CLONES.forEach((cl, i) => {
      const age = t - cl.hit
      const life = i === 2 ? 480 : 240
      if (age < 0 || age >= life) return
      const pen = behindHim(ink, t)
      const key = paler("K", Math.floor(seg(age, 90, life) * 5))
      if (!key) return
      arcOn(ink, cl, age, i)
      const [hx, hy] = hitPoint(cl)
      discOn(pen, hx, hy, 2.1, key)
      if (i < 2) return
      const feet = inRoomAt(TARGET, targetAt(cl.hit).hip)[0]
      poolOn(pen, feet, 3 + 19 * out(seg(age, 0, 90)), key, 73, 85, 5)
      crownOn(pen, feet, age, key)
      for (const [dx, r, seed] of [[-24, 2.6, 74], [-30, 1.8, 75], [22, 3, 76], [29, 2, 77]]) poolOn(pen, feet + dx * (0.75 + 0.25 * out(age / 60)), r, paler(key, 1) || key, seed, 85, 3)
    })
  }

  const SOAKED = Math.max(...CLONES.map((cl) => cl.melt)) + SOAK_MS
  const TOTAL = FROM + 30 * Math.ceil((Math.max(CASTER_DONE, TARGET_DONE, SOAKED + 60) + 120 - FROM) / 30)
  const N = (TOTAL - FROM) / 30
  fx("clones_wash", { ...BOX, ms: times(N, 30) }, (c) => {
    const t = FROM + c.t
    const pen = inkPen()
    columnOn(pen, t)
    shiverOn(pen, t)
    printsOn(pen, t)
    dragOn(pen, t)
    tailOn(pen, t)
    smearOn(pen, t)
    bloomOn(pen, t)
    poolsOn(pen, t)
    pen.done(c)
  })
  // Each blow is held by its freeze, the last the longest, with a shake
  fx("clones_body", { ...BOX, ms: times(N, 30), hits: HITS.map((h, i) => ({ frame: (h - FROM) / 30, freeze: HOLDS[i], shake: i === 2 ? { amp: 2, ms: 160 } : { amp: 1, ms: 100 } })) }, (c) => {
    const pen = canvas()
    clonesOn(pen, FROM + c.t)
    pen.done(c)
  })
  fx("clones_hit", { ...BOX, ms: times(N, 30) }, (c) => {
    const pen = inkPen()
    impactOn(pen, FROM + c.t)
    pen.done(c)
  })

  anim("clones", { ...STAGE, tracks: ["paper",
    // the column, the shiver, the prints, the tails, the blooms and the pools behind both men
    { asset: "clones_wash", ...SPOT, at: FROM, veil: WASH },
    { asset: "_struck", ...TARGET, until: TARGET_DONE }, { asset: "_idle_left", ...TARGET, at: TARGET_DONE, until: TOTAL },
    { asset: "_seal", ...CASTER, until: CASTER_DONE }, { asset: "_idle", ...CASTER, at: CASTER_DONE, until: TOTAL },
    { asset: "clones_body", ...SPOT, at: FROM },
    { asset: "clones_hit", ...SPOT, at: FROM, veil: WASH },
  ] })
}
