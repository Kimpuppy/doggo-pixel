// Five souls out of one man's chest, a hand and then the other, at another man: three slow blows, the last two coming right after
// the third and driving him back a step at a time
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ a: "#0b2a36", c: "#125d68", d: "#1d9a97", e: "#54d8c4", h: "#a9f4de", i: "#e4fff5", w: "#ffffff" }) // a soul, dark to light
pal({ t: "#2f8a86", u: "#56c7b6" }) // strengths of its mist
// The time up to each blow as it is seen, a share of what one soul took from the start to its blow
const UNIT = 1280
const GAPS = [1, 1, 1, 0.25, 0.25]
const FREEZE = [80, 80, 40, 40, 80]
const HITS = GAPS.reduce((all, gap, i) => [...all, (i ? all[i - 1] - FREEZE[i - 1] : 0) + gap * UNIT], [])
const FLY = 640
const RELEASES = HITS.map((h) => h - FLY)
const PULLS = RELEASES.map((r, i) => r - (GAPS[i] < 1 ? 240 : 320))
const [H1, H2, H3, H4, H5] = HITS
const [R1, R2, R3, R4, R5] = RELEASES
const [P1, P2, P3, P4, P5] = PULLS
const END = H5 + 520
const [CASTER, TARGET] = [{ x: 30, y: 84 }, { x: 116, y: 84 }]

// One throw of the run, his hand at his chest at p: he leans back and throws, his other hand coming back to his chest
const reach = (hand) => (hand === "farHand" ? 2 : 0)
const throwKeys = (p, hand) => {
  const other = hand === "farHand" ? "nearHand" : "farHand"
  return [[p + 80, { shift: 1, lean: 1, down: 2.6, [hand]: [2.5 + reach(hand), 3], [other]: [8.5, 2], nearFoot: 19 }],
    [p + 160, { shift: -1.5, lean: -2.5, down: 2.6, [hand]: [5 + reach(hand), 0.5], [other]: [5.5, 4.5], nearFoot: 19 }],
    [p + 200, { shift: -2, lean: -3.5, down: 3, [hand]: [9 + reach(hand), 0], [other]: [4 + reach(other), 3.5], nearFoot: 19 }],
    [p + 280, { shift: 2.5, lean: 3, down: 2.5, [hand]: [11.6, -3], [other]: [3 + reach(other), 3], nearFoot: 19 }]]
}
// A slow draw and throw, after the blow before it: the arm that threw drops as the other comes up to his chest
const drawKeys = (before, p, r, hand) => {
  const other = hand === "farHand" ? "nearHand" : "farHand"
  return [[before + 80, { shift: 1.5, lean: 1.5, down: 2.6, [other]: [9, 4], [hand]: [-3, 8], nearFoot: 19 }], [p - 80, { shift: 0, lean: 0, down: 2.4, [other]: [4, 8], [hand]: [3, 6], nearFoot: 19 }],
    [p, { shift: -1, lean: -1.5, down: 2.4, [other]: [0, 9], [hand]: [3 + reach(hand), 2.5], nearFoot: 19 }], [p + 160, { shift: -1.5, lean: -3, down: 2.8, [other]: [-4, 8], [hand]: [7 + reach(hand), 0], nearFoot: 19 }], [r - 40, { shift: -2, lean: -4, down: 3, [other]: [-3, 7], [hand]: [8 + reach(hand), 0], nearFoot: 19 }]]
}
// He draws the first with the near hand and the hands go in turn
const SUMMON_KEYS = [...idleLead(),
  [240, { shift: -0.5, lean: -0.5, down: 1, nearHand: [3.5, 3], farHand: [-6, 9] }], [P1, { shift: -1, lean: -1.5, down: 1.5, nearHand: [3, 2.5], farHand: [-7, 8] }],
  [P1 + 160, { shift: -1.5, lean: -3, down: 2.5, nearHand: [7, 0], farHand: [-8, 6], nearFoot: 17, nearLift: 1.5 }], [R1 - 40, { shift: -2, lean: -4, down: 3, nearHand: [8, 0], farHand: [-9, 5], nearFoot: 18 }],
  [R1 + 40, { shift: 2.5, lean: 3, down: 2.5, nearHand: [11.5, -3], farHand: [-8, 3], nearFoot: 19 }], [R1 + 100, { shift: 3.2, lean: 4.2, down: 3.6, nearHand: [11.5, -3.2], farHand: [-8, 3], nearFoot: 19 }], [R1 + 200, { shift: 3, lean: 3.6, down: 2.8, nearHand: [11.5, -2.2], farHand: [-8, 3], nearFoot: 19 }],
  [H1, { shift: 2, lean: 2.5, down: 2.2, nearHand: [11, -1], farHand: [-8, 4], nearFoot: 19 }],
  ...drawKeys(H1, P2, R2, "farHand"),
  [R2 + 40, { shift: 2.5, lean: 3, down: 2.5, nearHand: [-7, 4], farHand: [11.6, -3], nearFoot: 19 }], [R2 + 100, { shift: 3.2, lean: 4.2, down: 3.6, nearHand: [-8, 3], farHand: [11.6, -3.2], nearFoot: 19 }], [R2 + 200, { shift: 3, lean: 3.6, down: 2.8, nearHand: [-8, 3], farHand: [11.6, -2.2], nearFoot: 19 }],
  [H2, { shift: 2, lean: 2.5, down: 2.2, nearHand: [-8, 4], farHand: [11, -1], nearFoot: 19 }],
  ...drawKeys(H2, P3, R3, "nearHand"),
  [R3 + 40, { shift: 2.5, lean: 3, down: 2.5, nearHand: [11.6, -3], farHand: [3 + reach("farHand"), 3], nearFoot: 19 }],
  ...throwKeys(P4, "farHand"), ...throwKeys(P5, "nearHand"),
  [R5 + 100, { shift: 3.4, lean: 4.5, down: 3.8, nearHand: [11.5, -3.2], farHand: [-2, 6], nearFoot: 19 }], [R5 + 200, { shift: 3, lean: 3.6, down: 2.8, nearHand: [11.5, -2.2], farHand: [-8, 3], nearFoot: 19 }],
  [H5, { shift: 2, lean: 2.5, down: 2.2, nearHand: [11, -1], farHand: [-8, 4], nearFoot: 19 }], [H5 + 160, { shift: 1.5, lean: 1.5, down: 3, chest: 0.5, nearHand: [8, 6], farHand: [-6, 8], nearFoot: 19 }],
  [H5 + 320, { shift: 0.5, lean: 0.5, down: 1.5, nearHand: [7, 9], farHand: [-6, 9], nearFoot: 17, nearLift: 2 }], [H5 + 440, { nearFoot: 15 }], [H5 + 520, {}]]
const SUMMON_DONE = moves("_summon", SUMMON_KEYS)

// Struck, his chest goes back first and his arms stay out in front; he hangs there, sags and gets his feet under him
const HURT_KEYS = [[0, idleHow(H1)], [40, { lean: -5, shift: -1.5, down: 1, nearHand: [8, 1], farHand: [6, 3] }], [100, { lean: -7.5, shift: -3, down: 2.5, nearHand: [9.5, -4], farHand: [8, -2], nearFoot: 12, nearLift: 2 }], [200, { lean: -7, shift: -3.5, down: 3.5, nearHand: [9, -3], farHand: [7.5, -1], nearFoot: 10 }],
  [320, { lean: -3, shift: -3, down: 4, chest: 0.5, nearHand: [7, 5], farHand: [3, 8], nearFoot: 10 }], [480, { lean: 1.5, shift: -1.5, down: 4, chest: 1, nearHand: [5, 10], farHand: [-3, 10.5], nearFoot: 11 }], [660, { lean: 0.5, shift: -0.5, down: 2, nearFoot: 13, nearLift: 1.5 }], [780, {}]]
const HURT_DONE = moves("_hurt", HURT_KEYS, { face: -1, chestFirst: true })
// The third starts the same; the next ones find him still going and drive him back a foot at a time
const [A, B] = [H4 - H3, H5 - H3]
const CHAIN_KEYS = [[0, idleHow(H3 - H2 - HURT_DONE)], [40, { lean: -5, shift: -1.5, down: 0.6, nearHand: [8, 1], farHand: [6, 3] }], [100, { lean: -7.5, shift: -3, down: 1, nearHand: [9.5, -4], farHand: [8, -2], nearFoot: 14 }], [200, { lean: -7, shift: -3.5, down: 1.4, nearHand: [9, -3], farHand: [7.5, -1], nearFoot: 13.5 }],
  [A, { lean: -5, shift: -3.5, down: 1.6, nearHand: [8, 0], farHand: [6, 2], nearFoot: 13.5 }],
  [A + 40, { lean: -9.5, shift: -4.5, down: 2.4, nearHand: [10, -5], farHand: [8.5, -3.5], farFoot: 5, farLift: 2, nearFoot: 13 }], [A + 100, { lean: -9, shift: -5.5, down: 1.2, nearHand: [10, -4.5], farHand: [8.5, -3], farFoot: 2, farLift: 1, nearFoot: 12.5 }], [A + 200, { lean: -6.5, shift: -5.5, down: 1.6, nearHand: [9, -1], farHand: [7, 1], farFoot: 1, nearFoot: 12 }],
  [B, { lean: -5.5, shift: -5.5, down: 1.8, nearHand: [8, 1], farHand: [6, 3], farFoot: 1, nearFoot: 12 }],
  [B + 40, { lean: -12, shift: -7, down: 3.2, nearHand: [10.5, -7], farHand: [9, -5], farFoot: -0.5, farLift: 2.5, nearFoot: 11.5 }], [B + 100, { lean: -12, shift: -8, down: 1.6, nearHand: [10.5, -7], farHand: [9, -5], farFoot: -2, farLift: 1.5, nearFoot: 10.5 }], [B + 200, { lean: -11, shift: -8, down: 2, nearHand: [9, -4], farHand: [7, -2], farFoot: -2.5, nearFoot: 10 }],
  [B + 340, { lean: -2, shift: -7.5, down: 3.5, chest: 0.5, nearHand: [7, 5], farHand: [3, 8], farFoot: -2.5, nearFoot: 10 }], [B + 520, { lean: 4, shift: -6.5, down: 4, chest: 1, nearHand: [5, 10], farHand: [-3, 10.5], farFoot: -2.5, nearFoot: 10 }], [B + 700, { lean: 3.5, shift: -5.6, down: 3.2, chest: 1, nearHand: [5, 10.5], farHand: [-3, 10.5], farFoot: -2.5, nearFoot: 10 }],
  [B + 860, { lean: 2, shift: -4.5, down: 2.4, farFoot: 1.5, farLift: 2.5, nearFoot: 10 }], [B + 980, { lean: 1, shift: -3, down: 1.4, farFoot: 7, nearFoot: 10 }], [B + 1100, { shift: -1.5, down: 1, nearFoot: 12.5, nearLift: 2 }], [B + 1200, { shift: -0.5, down: 0.4, nearFoot: 15, nearLift: 0.5 }], [B + 1280, {}]]
const CHAIN_DONE = moves("_chain", CHAIN_KEYS, { face: -1, chestFirst: true })
const TOTAL = Math.max(SUMMON_DONE, H3 + CHAIN_DONE) + 160

// Each goes its own way there, and comes out of his back its own way. way: ms after it is let go, x, y; size and power: of the
// soul and of its blow
const WAYS = [
  { hand: "nearHand", way: [[80, 58, 46], [200, 70, 38], [320, 80, 45], [440, 87, 35], [520, 89, 27]], size: 1, power: 1, leave: [38, 30], fall: 0 },
  { hand: "farHand", way: [[80, 58, 52], [200, 70, 58], [320, 81, 52], [440, 88, 40], [520, 91, 31]], size: 1, power: 1, leave: [36, 12], fall: 30 },
  { hand: "nearHand", way: [[80, 61, 46], [200, 75, 32], [320, 87, 25], [440, 96, 26], [520, 100, 33]], size: 1, power: 1, leave: [30, 36], fall: 70 },
  { hand: "farHand", way: [[80, 60, 56], [200, 75, 64], [320, 88, 68], [440, 97, 68], [520, 103, 65]], size: 0.85, power: 0.6, leave: [28, 6], fall: 120 },
  { hand: "nearHand", way: [[80, 60, 48], [200, 72, 36], [320, 83, 30], [440, 91, 22], [520, 93, 18]], size: 1.15, power: 1.25, leave: [30, 24], fall: 200 },
]
const soulsBy = (where) => WAYS.map((s, i) => {
  // each soul's path at its times, from his chest and hand and the struck man's chest (where: chest(t), hand(t, hand),
  // struck(hit)); the scene draws them (soulsOf)
  const [pull, release, hit] = [PULLS[i], RELEASES[i], HITS[i]]
  const point = where.struck(hit)
  const mid = (pull + release - 40) / 2
  const [inHand, leaving] = [where.hand(mid, s.hand), where.hand(release - 40, s.hand)]
  const KEYS = [[pull, ...where.chest(pull)], [mid, inHand[0] + 3, inHand[1] - 1], [release - 40, leaving[0] + 5, leaving[1] - 2],
    ...s.way.map(([ms, x, y]) => [release + ms, x, y]), [hit, ...point]]
  const ts = KEYS.map((k) => k[0])
  const slope = (k, j) => (KEYS[k + 1][j] - KEYS[k][j]) / (ts[k + 1] - ts[k])
  // it keeps its speed through a key, turns only where it must, and lands at full speed
  const speed = (k, j) => {
    if (k === 0) return 0
    if (k === KEYS.length - 1) return slope(k - 1, j)
    const [a, b] = [slope(k - 1, j), slope(k, j)]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  const pathAt = (t) => {
    if (t <= ts[0]) return KEYS[0].slice(1)
    if (t >= hit) return point
    let k = 0
    while (t >= ts[k + 1]) k++
    const span = ts[k + 1] - ts[k]
    const u = (t - ts[k]) / span
    return [1, 2].map((j) => (2 * u ** 3 - 3 * u ** 2 + 1) * KEYS[k][j] + (u ** 3 - 2 * u ** 2 + u) * span * speed(k, j) + (-2 * u ** 3 + 3 * u ** 2) * KEYS[k + 1][j] + (u ** 3 - u ** 2) * span * speed(k + 1, j))
  }
  return { ...s, i, pull, release, hit, point, pathAt, phase: i * 1.7, chest: where.chest, heads: where.heads, hisHead: where.hisHead }
})
const HIM = ["_summon", "_idle"]
const THEM = ["_idle_left", "_hurt", "_chain"]
// his chest 2 rows up, where a soul leaves it, and the struck man's, as the scene draws them; none when an fx is drawn alone
const hisChest = (t, point) => {
  const p = point("chest", t, HIM)
  return p && [p[0], p[1] - 2]
}
const theirChest = (t, point) => point("chest", t, THEM)
const soulsOf = (c) => {
  // where the scene draws them (c.point, by figure name): his chest and hands, the struck man's chest, both heads; read once per
  // t
  const heads = once((t) => [c.point("head", t, HIM), c.point("head", t, THEM)].filter(Boolean))
  return hisChest(c.t, c.point) && theirChest(c.t, c.point) && soulsBy({ chest: (t) => hisChest(t, c.point), hand: (t, hand) => c.point(hand, t, HIM), struck: (hit) => theirChest(hit, c.point), heads, hisHead: (t) => c.point("head", t, HIM) })
}

// Its body: a line back along where it has been, tapering by its length so it doesn't turn into a rod when fast
const [HEAD, TAIL, LONG, N] = [5, 300, 36, 96]
const sizeAt = (s, t) => soft((t - s.pull) / (s.release - 80 - s.pull)) * (1 + 0.14 * seg(t, s.release + 400, s.release + 520)) * (1 - seg(t, s.hit, s.hit + 160))
const spineAt = (s, t) => {
  const free = seg(t, s.pull + 120, s.release + 80) * (1 - seg(t, s.hit - 100, s.hit))
  const size = sizeAt(s, t)
  let far = 0
  const line = Array.from({ length: N + 1 }, (_, i) => {
    const u = i / N
    const [x, y] = s.pathAt(t - u * TAIL)
    const wave = free * 3.6 * u * Math.sin(8 * u - t * 0.015 + s.phase)
    return [x - free * 11 * u ** 1.5 + 0.4 * wave, y + free * 5 * u ** 1.5 + wave]
  }).map((p, i, all) => {
    if (i) far += Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1])
    return { x: p[0], y: p[1], far }
  })
  const long = Math.max(1, Math.min(far, LONG))
  return line.filter((p) => p.far <= long).map((p) => {
    const u = p.far / long
    const flicker = 0.88 + 0.24 * noise(u * 5, (t % 960) / 960, 12, 3 + s.i)
    return { s: u, x: p.x, y: p.y, r: HEAD * s.size * size * flicker * (u < 0.12 ? 1 : (1 - (u - 0.12) / 0.88) ** 1.3) }
  })
}
const flying = (s, t) => t >= s.pull && t <= s.hit + 300
// A disc: the px of the square round it within r
const disc = (pen, x, y, r, key) => {
  if (r < 0.3) return
  if (r < 0.75) return pen.px(Math.round(x), Math.round(y), key)
  const far = Math.ceil(r)
  const cx = Math.round(x)
  const cy = Math.round(y)
  const rr = r * r
  for (let b = cy - far; b <= cy + far; b++) {
    const yb = (b - y) ** 2
    if (yb > rr) continue
    const half = Math.sqrt(rr - yb)
    let lo = Math.max(cx - far, Math.ceil(x - half))
    let hi = Math.min(cx + far, Math.floor(x + half))
    while (lo > cx - far && (lo - 1 - x) ** 2 + yb <= rr) lo--
    while (lo <= hi && (lo - x) ** 2 + yb > rr) lo++
    while (hi < cx + far && (hi + 1 - x) ** 2 + yb <= rr) hi++
    while (hi >= lo && (hi - x) ** 2 + yb > rr) hi--
    if (lo <= hi) pen.run(lo, hi, b, key)
  }
}
// Two thin strands off the tail, each with a wave of its own
const inHead = (s, t, x, y) => !!s.heads && inHeads(s.heads(t), x, y)
const behindHeads = (pen, s, t) => behindHeadsOn(pen, s.heads ? s.heads(t) : [])
const strands = (pen, s, t, spine) => {
  for (const [side, phase] of [[1, 0], [-1, 2.1]]) {
    let last
    for (const p of spine) {
      if (p.s < 0.3) continue
      const off = side * 7 * (p.s - 0.3) * (0.6 + 0.4 * Math.sin(p.s * 11 - t * 0.012 + phase + s.phase))
      const here = [Math.round(p.x - off * 0.3), Math.round(p.y + off)]
      if ((p.r > 0.02 || p.s < 0.9) && !inHead(s, t, ...here)) pen.px(here[0], here[1], p.s < 0.7 ? "d" : "c")
      last = here
    }
    if (last && !inHead(s, t, ...last)) pen.px(last[0], last[1], "c")
  }
}
// Its face: three-quarters on, looking where it goes, its mouth opening as it rears
const face = (pen, s, t, spine) => {
  if (sizeAt(s, t) < 0.7 || t >= s.hit) return
  const [a, b] = [s.pathAt(t), s.pathAt(t + 40)]
  const [lx, ly] = [Math.round(Math.max(-1, Math.min(1, (b[0] - a[0]) / 6))), Math.round(Math.max(-1, Math.min(1, (b[1] - a[1]) / 6)))]
  const [x, y] = [Math.round(spine[0].x) + lx, Math.round(spine[0].y) + ly]
  pen.rect(x, y - 2, 1, 2, "a")
  pen.rect(x + 3, y - 2, 1, 2, "a")
  if (t >= s.release + 400) pen.rect(x, y + 1, 3, 3, "a")
  else pen.rect(x + 1, y + 1, 2, 1, "a")
}
const soulBody = (pen, s, t) => {
  if (!flying(s, t)) return
  const spine = spineAt(s, t)
  strands(pen, s, t, spine)
  // its tail's thin end in a head is behind it too, so that it is not a speck on his face
  const back = spine.slice().reverse().filter((p) => p.r >= 1 || !inHead(s, t, Math.round(p.x), Math.round(p.y)))
  // once thrown, it goes behind his own head, face too, so its thinning tail does not cut a wedge into his face
  const his = t >= s.release && s.hisHead && s.hisHead(t)
  const body = his ? behindHeadsOn(pen, [his]) : pen
  for (const p of back) disc(body, p.x, p.y, p.r, p.s > 0.62 ? "c" : "d")
  for (const p of back) disc(body, p.x, p.y, p.r * 0.74, p.s > 0.5 ? "d" : "e")
  for (const p of back) disc(body, p.x, p.y, p.r * 0.46, p.s > 0.3 ? "e" : "h")
  for (const p of back) if (p.s < 0.14) disc(body, p.x, p.y, p.r * 0.24, "i")
  face(body, s, t, spine)
  // the cord to his chest, until it is thrown
  if (t < s.release) {
    const end = spine[spine.length - 1]
    for (const [x, y] of along([s.chest(t), [end.x, end.y]])) if (!inHead(s, t, x, y)) pen.px(x, y, "e")
  }
}
// What it sheds on its way
const MOTES = Array.from({ length: 20 }, (_, i) => ({ share: i / 20, life: 220 + 240 * hash(i, 1), x: (hash(i, 2) - 0.5) * 9, y: (hash(i, 3) - 0.5) * 9, up: 0.012 + 0.02 * hash(i, 4), back: 0.006 + 0.014 * hash(i, 5) }))
const motes = (pen, s, t) => {
  for (const m of MOTES) {
    const born = s.release - 100 + m.share * (FLY + 100)
    const age = t - born
    if (age < 0 || age >= m.life) continue
    const [x, y] = s.pathAt(born)
    const [mx, my] = [Math.round(x + m.x - m.back * age), Math.round(y + m.y - m.up * age)]
    if (!inHead(s, t, mx, my)) pen.px(mx, my, "heddc"[Math.floor((age / m.life) * 5)])
  }
}

// The blow: a core and uneven spikes, a broken ring round his chest and another on the floor
const SPIKES = [[-20, 20], [24, 16], [70, 9], [150, 11], [204, 8], [264, 10], [-62, 13], [-100, 6]]
const blow = (pen, s, t) => {
  const age = t - s.hit
  if (age < 0) return
  const [px, py] = s.point
  // the spikes and the ring are thin: behind the heads, so that they are not lines on his face
  const back = behindHeads(pen, s, t)
  const u = seg(age, 0, 190)
  if (u < 1) {
    const size = s.power * out(u * 3.2) * (1 - seg(u, 0.4, 1))
    for (const [deg, long] of SPIKES) spike(back, px, py, deg + s.fall, Math.round(long * size), "wihe")
    const core = (1 - seg(u, 0, 0.5)) * 7 * s.power
    if (core > 0.7) {
      disc(pen, px, py, core, "h")
      disc(pen, px, py, core * 0.7, "w")
    }
  }
  const v = seg(age, 20, 300)
  if (v > 0 && v < 1) {
    const r = 6 + 26 * s.power * out(v)
    for (let deg = 0; deg < 360; deg += 2) {
      if (hash(Math.floor((deg + 20 + s.fall) / 44), 5 + s.i) < 0.25 + 0.45 * v) continue
      const [dx, dy] = dirOf(deg)
      back.px(Math.round(px + dx * r), Math.round(py + dy * r * 0.9), "iheedc"[Math.floor(v * 6)])
    }
  }
  const w = seg(age, 40, 420)
  if (w > 0 && w < 1) {
    const r = 6 + 28 * s.power * out(w)
    floorRing(pen, px + 1, 85, r, Math.min(6, r * 0.2), "heedc"[Math.floor(w * 5)], 1.05 - w, 30 + s.fall)
  }
}
// What is left of it goes on through him and out of his back, slowing, rising and thinning
const EXIT_MS = 460
const exitLine = (s, t) => {
  const u = (t - s.hit - 20) / EXIT_MS
  if (u <= 0 || u >= 1) return []
  return Array.from({ length: 25 }, (_, j) => {
    const v = Math.max(0, u - j * 0.026)
    return { u, s: j / 24, x: s.point[0] + 3 + s.leave[0] * out(v), y: s.point[1] - s.leave[1] * v ** 1.4 + 3 * Math.sin(v * 7 + s.phase), r: HEAD * 0.85 * s.size * (1 - u) ** 0.8 * (1 - j / 25) ** 1.2 }
  }).reverse()
}
const leaving = (pen, s, t) => {
  const line = exitLine(s, t)
  if (!line.length) return
  const u = line[0].u
  for (const p of line) disc(pen, p.x, p.y, p.r, u < 0.55 ? "d" : "c")
  for (const p of line) disc(pen, p.x, p.y, p.r * 0.66, u < 0.3 ? "h" : u < 0.65 ? "e" : "d")
  if (u < 0.5) for (const p of line) disc(pen, p.x, p.y, p.r * 0.34, u < 0.25 ? "i" : "h")
}
// and thin shreds of it, each a line that turns as it goes
const SHREDS = [[-78, 30, 460, -70], [-6, 36, 400, -90], [22, 26, 340, -60]]
const shreds = (pen, s, t) => {
  SHREDS.forEach(([deg, long, life, turn], i) => {
    const u = (t - s.hit - 20 - 24 * i) / life
    if (u <= 0 || u >= 1) return
    const at = (v) => {
      const [dx, dy] = dirOf(deg + s.fall * 0.2 + turn * v)
      return [s.point[0] + 2 + dx * long * s.power * out(v), s.point[1] + dy * long * s.power * out(v) - 10 * v * v]
    }
    // drawn once half of it is out from behind the heads, and 1 px and 1.5 its width off them, so no shred stands as a horn on
    // his head's outline
    const [heads, all, cells] = [s.heads ? s.heads(t) : [], new Set(), new Map()]
    const keep = (x, y, key, off) => all.add(`${x},${y}`) && (inHeads(heads, x, y, off) || cells.set(`${x},${y}`, [x, y, key]))
    for (let j = 14; j >= 0; j--) {
      const [x, y] = at(Math.max(0, u - j * 0.024))
      const r = (1 - j / 15) * (1.5 * (1 - u) + 0.45)
      const off = HEAD_R + 1 + 1.5 * r
      disc({ px: (a, b, key) => keep(a, b, key, off), run: (lo, hi, b, key) => { for (let a = lo; a <= hi; a++) keep(a, b, key, off) } }, x, y, r, u < 0.2 ? "h" : u < 0.5 ? "e" : u < 0.8 ? "d" : "c")
    }
    if (cells.size * 2 >= all.size) for (const [x, y, key] of cells.values()) pen.px(x, y, key)
  })
}

const SHAKE = [{ amp: 3, ms: 240 }, { amp: 3, ms: 240 }, { amp: 3, ms: 240 }, { amp: 2, ms: 120 }, { amp: 4, ms: 320 }]
fx("soul_fx", { ...BOX, ms: [P1, ...times((END - P1) / 40, 40)], hits: HITS.map((h, i) => ({ frame: 1 + (h - P1) / 40, freeze: FREEZE[i], shake: SHAKE[i] })) }, (c) => {
  const pen = canvas()
  for (const s of soulsOf(c) || []) {
    motes(pen, s, c.t)
    soulBody(pen, s, c.t)
    leaving(behindHeads(pen, s, c.t), s, c.t)
    shreds(pen, s, c.t)
    blow(pen, s, c.t)
    if (c.t >= s.release && c.t < s.release + 120) {
      const [x, y] = s.chest(s.release)
      disc(pen, x, y, 3 - (c.t - s.release) / 50, "i")
    }
  }
  pen.done(c)
},
  // the sparks at each release and blow, from the chests where the scene draws them, kept off the faces
  ...WAYS.flatMap((s, i) => [
    burst({ seed: 41 + i * 5, n: Math.round(8 * s.size), at: RELEASES[i], from: hisChest, spread: [1, 2], angle: [-60, 60], speed: [40, 90], drag: 4, life: [100, 220], draw: "streak", keys: "iehd", fade: 0.5, avoid: { head: 7 } }),
    burst({ seed: 42 + i * 5, n: Math.round(10 * s.power), at: HITS[i], from: theirChest, spread: [1, 3], angle: [-58, 52], speed: [70, 150], drag: 4, life: [120, 280], draw: "streak", keys: "wiehd", fade: 0.5, avoid: { head: 7 } }),
    burst({ seed: 43 + i * 5, n: Math.round(7 * s.power), at: HITS[i], from: theirChest, spread: [1, 3], angle: [130, 230], speed: [50, 110], drag: 4, life: [90, 200], draw: "streak", keys: "iehd", fade: 0.5, avoid: { head: 7 } }),
  ]))
// What rises off him, behind him
const AFTER = (H5 + 440 - H3 - 120) / 40
const RISING = { spread: [7, 11], angle: [-112, -72], speed: [14, 32], sway: 2, life: [180, 200], draw: "dot", keys: "hedc", fade: 0.6 }
fx("after_fx", { ...BOX, ms: [H1 + 120, ...times(11, 40), H2 - H1 - 440, ...times(11, 40), H3 - H2 - 440, ...times(AFTER, 40)] },
  emit({ seed: 44, rate: 30, at: H1 + 100, until: H1 + 420, from: [TARGET.x + 1, 62], ...RISING }),
  emit({ seed: 46, rate: 30, at: H2 + 100, until: H2 + 420, from: [TARGET.x + 1, 62], ...RISING }),
  emit({ seed: 45, rate: 36, at: H3 + 100, until: H5 + 260, from: [TARGET.x + 5, 62], ...RISING }))

// A mist round each, that lets the room through
fx("soul_mist", { ...BOX, ms: [P1 + 40, ...times((H5 + 480 - P1 - 40) / 40, 40)] }, (c) => {
  const t = c.t
  if (t < P1) return
  const pen = canvas()
  const lines = (soulsOf(c) || []).map((s) => [...(flying(s, t) ? spineAt(s, t).slice().reverse() : []), ...exitLine(s, t)])
  for (const line of lines) for (const p of line) disc(pen, p.x, p.y, p.r + 3.5 * seg(p.r, 0, 1.5), "t")
  for (const line of lines) for (const p of line) disc(pen, p.x, p.y, p.r + 1.6 * seg(p.r, 0, 1.5), "u")
  pen.done(c)
})
const MIST = { mix: "#6fe3cf", steps: { t: 0.16, u: 0.34 }, by: { k: { gain: 0.3 } } }

// A cold light that goes with each and flashes as it lands, in glowingFew()'s steps (FEW_STEPS), drawn by the engine's lights()
fx("soul_light", { ...BOX, ms: [P1 + 40, ...times((H5 + 360 - P1 - 40) / 40, 40)] }, (c) => {
  const t = c.t
  if (t < P1) return
  const lights = []
  for (const s of soulsOf(c) || []) {
    if (t >= s.pull && t < s.hit) lights.push([...s.pathAt(t), 0.46 * sizeAt(s, t), 34])
    else if (t >= s.hit && t < s.hit + 340) lights.push([...s.point, 1.05 * Math.min(1, s.power) * Math.exp(-(t - s.hit) / 110) * (1 - seg(t, s.hit + 220, s.hit + 340)), 80])
  }
  c.lights(lights, { ...FEW_STEPS, falloff: 1.3 })
})

// His pale self, out of his body for a moment: the far one furthest
const ghostOut = (far, from = 0) => (t) => {
  const u = seg(t - from, 0, 240)
  return TARGET.x + Math.round(far * out(u * 2.4) * (1 - seg(u, 0.5, 1)))
}
const ghosts = (asset, at, hit, fars) => fars.flatMap((far, i) => [{ asset, x: ghostOut(far, hit - at), y: TARGET.y, at, as: i ? "cde" : "acd", show: [hit, hit + 240] }])
const flash = (asset, at, hit) => ({ asset, ...TARGET, at, show: [hit, hit + 160],
  // white, pale, lit in the soul's keys, then his own under a teal outline
  as: [["w", 40], ["h", 40], ["dhi", 40], ["cMMS", 40]] })
anim("souls", { ...STAGE, tracks: ["room", { asset: "soul_mist", ...SPOT, veil: MIST },
  { asset: "after_fx", ...SPOT }, { asset: "_idle_left", ...TARGET, until: H1 },
  ...ghosts("_hurt", H1, H1, [12, 7]), ...ghosts("_hurt", H2, H2, [12, 7]), ...ghosts("_chain", H3, H3, [12, 7]), ...ghosts("_chain", H3, H4, [7]), ...ghosts("_chain", H3, H5, [16, 9]),
  { asset: "_hurt", ...TARGET, at: H1, until: H1 + HURT_DONE }, { asset: "_idle_left", ...TARGET, at: H1 + HURT_DONE, until: H2 },
  { asset: "_hurt", ...TARGET, at: H2, until: H2 + HURT_DONE }, { asset: "_idle_left", ...TARGET, at: H2 + HURT_DONE, until: H3 },
  { asset: "_chain", ...TARGET, at: H3, until: H3 + CHAIN_DONE }, { asset: "_idle_left", ...TARGET, at: H3 + CHAIN_DONE, until: TOTAL },
  flash("_hurt", H1, H1), flash("_hurt", H2, H2), flash("_chain", H3, H3), flash("_chain", H3, H4), flash("_chain", H3, H5),
  { asset: "_summon", ...CASTER, as: "d", grow: 1, show: [P1, R1 + 40] }, { asset: "_summon", ...CASTER, as: "d", grow: 1, show: [P2, R2 + 40] }, { asset: "_summon", ...CASTER, as: "d", grow: 1, show: [P3, R5 + 40] },
  { asset: "_summon", ...CASTER, until: SUMMON_DONE }, { asset: "_idle", ...CASTER, at: SUMMON_DONE, until: TOTAL },
  ...RELEASES.map((r) => ({ asset: "_summon", ...CASTER, as: "deh", show: [r, r + 40] })),
  { asset: "soul_light", ...SPOT, veil: fewLightOf("#8ff5df", "acdehiwtu") }, { asset: "soul_fx", ...SPOT }] })
