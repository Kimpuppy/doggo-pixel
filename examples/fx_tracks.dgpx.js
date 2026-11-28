// Effects made from a body's own picture by track options: as, grow, fade, lag, show. The tracks take no poses, hits or marks from
// the body: a stickman on a floor, on one colour, facing and running right, in his Idle unless an effect moves him.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal({ k: "#141312", q: "#941815", r: "#c2261f", R: "#eb3c2b", L: "#f85e47", w: "#ffffff" }) // the effects, dark to light
pal({ t: "#7f7790", u: "#a69fb0" }) // his dust

// show and lag read frames, so the body runs as an anim: one stride, feet crossing twice, the lower one on the ground
function running(stride) {
  const a = 2 * Math.PI * stride
  const hip = [12, 25]
  const toward = (p, angle, long) => [p[0] + Math.sin(angle) * long, p[1] + Math.cos(angle) * long]
  const leg = (swing, lifting) => {
    const knee = toward(hip, 0.75 * swing, 6.5)
    const ankle = toward(knee, 0.75 * swing - 0.2 - 1.6 * Math.max(0, lifting), 6.5)
    return { knee, ankle, toe: [ankle[0] + 3, ankle[1] + 1] }
  }
  const arm = (shoulder, swing) => {
    const elbow = toward(shoulder, 0.7 * swing, 6)
    return { shoulder, elbow, hand: toward(elbow, 0.7 * swing + 1.1, 6) }
  }
  const s = Math.sin(a)
  const pose = { hip, waist: [14.5, 19], neck: [17, 12.5], head: [18, 7.5],
    far: { ...arm([16, 15], s), ...leg(-s, -Math.cos(a)) }, near: { ...arm([18, 15], -s), ...leg(s, Math.cos(a)) } }
  const low = Math.max(pose.far.toe[1], pose.near.toe[1])
  return mapPose(pose, (p) => [Math.round(p[0] + 16), Math.round(p[1] + 53 - low)])
}
const RUNNING = Array.from({ length: 10 }, (_, i) => running((i + 0.5) / 10))
anim("_runner", { ...MAN_BOX, loop: false, figure: true, points: pointsOf(RUNNING) }, ...RUNNING.map((pose) => frame({ ms: 40 }, (c) => man(c, pose))))
// stopping: his near foot plants in front, hips go on over it, chest after; then he steps back to stand
const STOPPED = moves("_stop", [[0, { shift: -1, lean: 3, down: 1, nearFoot: 18, farFoot: 6, farLift: 1, nearHand: [-3, 10], farHand: [6, 8] }], [100, { shift: 2, lean: 4, down: 3, nearFoot: 18, farFoot: 6, nearHand: [3, 9], farHand: [2, 9] }], [200, { shift: 3, lean: 3, down: 2.5, nearFoot: 18, farFoot: 7, farLift: 1.5, nearHand: [6, 8], farHand: [-2, 9] }], [300, { shift: 1.5, lean: 1, down: 1.5, nearFoot: 18, nearHand: [6, 9], farHand: [-5, 9] }], [400, { shift: 0.5, down: 0.5, nearFoot: 16.5, nearLift: 1.5 }], [480, {}]])

// he readies low, then is carried right across the room, fast then slowing; a track's x counts from its start
const START = 320
const READY = moves("_ready", [[0, idleHow(0)], [120, { shift: -0.5, lean: 0.5, down: 1.5, nearHand: [4, 8], farHand: [-5, 8] }], [240, { shift: -2, lean: 3.5, down: 4, nearHand: [-3, 8], farHand: [-6, 6], nearFoot: 14, farFoot: 6 }], [START - 40, { shift: -2.5, lean: 4, down: 4.5, nearHand: [-4, 8], farHand: [-7, 6], nearFoot: 14, farFoot: 6 }]])
const go = (t) => 40 + Math.round(ease.out(seg(t, 40, 380)) * 74)
const HERE = { x: go, y: 84, at: START }
const seen = ([from, to]) => [START + from, START + to]
// The dust he leaves where he sets off and where he stops
const PUFF = { draw: "puff", size: [1, 3], under: "t", keys: "u", fade: 0.45, drag: 5 }
fx("off_dust", { w: 48, h: 18, pivot: [36, 16], ms: times(9, 40) }, burst({ ...PUFF, seed: 2, n: 5, from: [36, 13], spread: [3, 1], angle: [175, 205], speed: [50, 120], life: [200, 340] }))
fx("stop_dust", { w: 48, h: 20, pivot: [12, 16], ms: times(9, 40) }, burst({ ...PUFF, seed: 3, n: 6, from: [14, 13], spread: [5, 1], angle: [-30, 10], speed: [40, 100], life: [200, 340] }))
// Where he stops, and his Idle after it
const END = START + 1200
const RUN = [{ asset: "_ready", x: 40, y: 84, until: START }, { asset: "_runner", ...HERE, until: START + 400 }, { asset: "_stop", x: 114, y: 84, at: START + 400, until: START + 400 + STOPPED }, { asset: "_idle", x: 114, y: 84, at: START + 400 + STOPPED, until: END },
  { asset: "off_dust", x: 36, y: 84, at: START }, { asset: "stop_dust", x: 116, y: 84, at: START + 400 }]

// afterimages as thinned one-key fills, 60 and 120 ms ago, only while he moves fast
anim("ghost_fill", { ...STAGE, tracks: [
  "room",
  { asset: "_runner", ...HERE, lag: 120, as: "q", fade: 0.75, show: seen([120, 260]) },
  { asset: "_runner", ...HERE, lag: 60, as: "R", fade: 0.5, show: seen([60, 320]) },
  ...RUN,
] })

// the same with the body's shading kept: keys dark to light by each pixel's own key; thinned less, the older one in darker keys
anim("ghost_shaded", { ...STAGE, tracks: [
  "room",
  { asset: "_runner", ...HERE, lag: 120, as: "qqr", fade: 0.5, show: seen([120, 260]) },
  { asset: "_runner", ...HERE, lag: 60, as: "qRL", fade: 0.25, show: seen([60, 320]) },
  ...RUN,
] })

// The same as outlines: only the px around where it was
anim("ghost_line", { ...STAGE, tracks: [
  "room",
  { asset: "_runner", ...HERE, lag: 120, as: "q", grow: 1, show: seen([120, 260]) },
  { asset: "_runner", ...HERE, lag: 60, as: "R", grow: 1, show: seen([60, 320]) },
  ...RUN,
] })

// A flash when it sets off, then a glow around it while it is moving fast
anim("set_off", { ...STAGE, tracks: [
  "room",
  { asset: "_runner", ...HERE, as: "R", grow: 1, show: seen([60, 320]) },
  ...RUN,
  { asset: "_runner", ...HERE, show: seen([60, 160]), as: [["w", 60], ["w", 40, 0.5]] },
] })

// struck while standing: chest back first, arms left in front, knees give, then back to his Idle; all white, then half, with a ring
// that stays longer. The blow is an fx at his chest: spikes, sparks, a floor ring, the stop and the shake
const SETTLED = moves("_hurt", [[0, {}], [50, { lean: -4, shift: -1, down: 1, nearHand: [8, 2], farHand: [5, 4] }], [120, { lean: -6, shift: -2, down: 2.5, nearHand: [9, -2], farHand: [7, 0] }], [240, { lean: -4, shift: -2, down: 3.5, nearHand: [8, 3], farHand: [3, 7] }], [380, { lean: -2, shift: -1, down: 2, nearHand: [7, 7], farHand: [-3, 9] }], [520, { lean: 0.8, down: 1 }], [680, {}], [1040, {}]], { chestFirst: true })
const BLOW = 240
fx("struck_fx", { ...BOX, ms: times(10, 40), hits: [{ frame: 0, freeze: 60, shake: { amp: 3, ms: 200 } }] }, (c) => {
  const u = seg(c.t, 0, 170)
  if (u < 1) {
    const size = out(u * 3.2) * (1 - seg(u, 0.4, 1))
    for (const [deg, long] of [[170, 20], [130, 13], [215, 15], [80, 8], [-40, 9], [30, 7]]) if (long * size >= 3) spike(c, 83, 59, deg, Math.round(long * size), "wLRr")
    const core = (1 - seg(u, 0, 0.5)) * 5
    if (core > 0.7) c.circ(83, 59, core, "w")
  }
  const v = seg(c.t, 20, 360)
  if (v < 1 && v > 0) {
    const r = 5 + 21 * out(v)
    floorRing(c, 80, 85, r, Math.min(5, r * 0.22), "LRRrq"[Math.floor(v * 5)], 1.05 - v, 25)
  }
},
  burst({ seed: 5, n: 12, at: 0, from: [83, 59], spread: [1, 3], angle: [130, 225], speed: [90, 190], drag: 4, gravity: 80, life: [120, 280], draw: "streak", keys: "wLRr", fade: 0.5 }))
anim("struck", { ...STAGE, tracks: [
  "room",
  { asset: "_idle", ...SPOT, until: BLOW },
  { asset: "_hurt", ...SPOT, at: BLOW, until: BLOW + SETTLED },
  { asset: "_hurt", ...SPOT, at: BLOW, as: "L", grow: 1, show: [BLOW, BLOW + 160] },
  { asset: "_hurt", ...SPOT, at: BLOW, as: [["w", 40], ["w", 40, 0.5]] },
  { asset: "struck_fx", ...SPOT, at: BLOW },
] })

// For a game: the tracks kept apart with cues to play them by, so the body can be cut on its own
sheet("ghost_cues", ["ghost_line", "room"], { pad: 1, tracksOnly: true })
