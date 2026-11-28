// A door opens in the air and another across the room: he raises his hand, walks into one and out of the other in the same step; they close behind him. Each track of him is clipped to its side of a door.
format(1)
include("stickman.dgpx.js") // the room and the stickman
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ a: "#120a24", d: "#2c1458", p: "#5a25a8", P: "#8c45e8", V: "#c08cff", w: "#f6ecff" }) // the door, dark to light
const GLOWS = "adpPVw"

// Where things stand. A door's canvas has its pivot on his row, 84
const [DOOR_IN, DOOR_OUT] = [58, 108]
const THROUGH = DOOR_OUT - DOOR_IN
const FROM = 24
const LOCAL = { w: 56, h: 72, pivot: [28, 56] }
const [CX, CY, RX, RY] = [28, 34, 8, 24]
const FLOOR = 57

// A door as wide and tall as asked, its swirl at a turn from 0 to 1; a few px round its rim come and go, light runs along it
function door(c, wide, tall, turn, hot = 0) {
  const [rx, ry] = [Math.max(0.5, RX * wide), Math.max(0.5, RY * tall)]
  const [x0, y0, w, h] = [CX - RX - 3, CY - RY - 3, 2 * RX + 7, 2 * RY + 7]
  const rows = []
  for (let y = y0; y < y0 + h; y++) {
    let row = ""
    for (let x = x0; x < x0 + w; x++) {
      const [u, v] = [(x - CX) / rx, (y - CY) / ry]
      const r = Math.hypot(u, v)
      const how = Math.hypot(u / rx, v / ry) / Math.max(r, 0.001)
      const round = Math.atan2(v, u)
      const rim = 1 + 0.07 * (noise(Math.abs(round) * 2.2, turn, 4, 7) - 0.5)
      const out = (r - rim) / Math.max(how, 0.001)
      let key = "."
      if (out <= 1) {
        if (out > 0) key = "P"
        else if (out > -1.2) key = hot > 0.5 || Math.sin(round * 2 - 2 * Math.PI * turn) > 0.45 ? "w" : "V"
        else if (out > -2.4) key = hot > 0.5 ? "V" : "P"
        else {
          const band = 0.5 + 0.5 * Math.sin(2 * round + 7 * r - 2 * Math.PI * turn)
          const light = band * (0.2 + 0.8 * r) + 0.2 * r + 0.5 * hot
          key = light < 0.2 ? "a" : light < 0.42 ? "d" : light < 0.72 ? "p" : "P"
        }
      }
      row += key
    }
    rows.push(row)
  }
  c.grid(x0, y0, rows.join("\n"))
}

// How it comes and goes. The loop's turns meet when it closes, so the swirl goes on through all three
const [OPEN, LOOP, CLOSE] = [360, 480, 280]
const swing = (u) => {
  const v = seg01(u)
  return v < 0.6 ? 1.25 * out(v / 0.6) : 1.25 - 0.25 * soft((v - 0.6) / 0.4)
}
const floorMark = (c, wide) => {
  if (wide > 0.2) floorRing(c, CX, FLOOR, 4 + 9 * wide, 2.5, "P", 0.6 + 0.3 * wide, c.t / 8)
}
const sparksFrom = (seed, at, side) => burst({ seed, n: 9, at, from: [CX, CY], spread: [1, 21], angle: side < 0 ? [165, 195] : [-15, 15], speed: [35, 95], drag: 3, life: [120, 280], draw: "streak", keys: "wVPp", fade: 0.5 })
fx("door_in", { ...LOCAL, ms: times(OPEN / 40, 40), next: "door_loop" },
  behind((c) => {
    const wide = swing(seg(c.t, 80, OPEN))
    floorMark(c, wide)
    door(c, wide, out(seg(c.t, 0, 160)), ((c.t - OPEN) / LOOP + 2) % 1, 1 - seg(c.t, 120, 280))
  }),
  sparksFrom(3, 80, -1), sparksFrom(4, 80, 1))
const motes = () => emit({ seed: 8, rate: 26, from: [CX, CY], spread: [19, 27], to: [CX, CY], curl: 0.5, life: [240, 480], draw: "dot", keys: "pPVw" })
fx("door_loop", { ...LOCAL, loop: true, ms: times(LOOP / 40, 40) },
  behind((c) => {
    floorMark(c, 1)
    door(c, 1, 1, c.t / LOOP)
  }),
  motes())
// As it shuts it pinches to a line and a point, flashes and lets go a few motes; the floor mark dies after it
const SHUT = (c) => {
  const u = seg(c.t, CLOSE - 40, CLOSE + 120)
  if (u <= 0 || u >= 1) return
  const [tall, wide] = [22 * (1 - u) ** 1.5, 7 * (1 - u) ** 2]
  for (let d = -tall; d <= tall; d++) c.px(CX, Math.round(CY + d), Math.abs(d) < tall * 0.5 ? "w" : "V")
  for (let d = -wide; d <= wide; d++) c.px(Math.round(CX + d), CY, Math.abs(d) < wide * 0.5 ? "w" : "V")
  if (u < 0.4) c.circ(CX, CY, 2, "w")
}
fx("door_out", { ...LOCAL, ms: times(22, 40) },
  behind((c) => {
    const [wide, tall] = [1 - soft(seg(c.t, 0, 200)), 1 - soft(seg(c.t, 160, CLOSE))]
    floorMark(c, wide)
    if (c.t < CLOSE) door(c, wide, tall, c.t / LOOP, seg(c.t, 80, 200))
    const dying = 1 - seg(c.t, 160, 720)
    if (wide <= 0.2 && dying > 0) floorRing(c, CX, FLOOR, 4 + 6 * dying, 2, dying > 0.5 ? "P" : "p", 0.2 + 0.5 * dying, c.t / 8)
  }),
  SHUT,
  burst({ seed: 11, n: 12, at: CLOSE - 40, from: [CX, CY], spread: [1, 3], angle: [0, 360], speed: [35, 90], drag: 3, life: [120, 240], draw: "streak", keys: "wVPp", fade: 0.5 }),
  burst({ seed: 12, n: 12, at: CLOSE, from: [CX, CY], spread: [3, 16], angle: [0, 360], speed: [8, 26], drag: 2, gravity: 24, life: [300, 560], draw: "dot", keys: "wVPp" }))

const [DOOR_ONE, DOOR_TWO] = [240, 360]
const GO = 720
const CASTING = moves("_cast", [[0, idleHow(0)], [100, idleHow(0)], [180, { lean: 0.4, down: 0.4, nearHand: [8, 3], farHand: [-6, 10] }], [280, { lean: 1, down: 0.5, nearHand: [11, -2], farHand: [-6.5, 9] }], [460, { lean: 1, down: 0.4, nearHand: [11, -1.5], farHand: [-6.5, 9] }], [540, { lean: 0.8, nearHand: [8.5, 2], farHand: [-6.5, 9.5] }], [620, { lean: 0.5, nearHand: [7.5, 6], farHand: [-6, 10] }], [GO, {}]])

// He walks: each foot comes down in its own place, in whole px, so it doesn't slide: far, near, far ...; the last brings the near foot to rest. His arms swing against his legs
const HALF = 280
const LANDS = [-4, 3, 14, 25, 36, 47, 58, 65]
const STEPS = LANDS.length - 2
const WALK = STEPS * HALF
const REST = 280
const hips = LANDS.slice(0, -1).map((p, i) => Math.round((p + LANDS[i + 1]) / 2 + 0.5))
const inStep = (t) => {
  const k = Math.min(STEPS - 1, Math.floor(t / HALF))
  return [k, seg(t, k * HALF, (k + 1) * HALF)]
}
const hipAt = (t) => {
  const [k, u] = inStep(t)
  const along = k === 0 ? (u + u * u) / 2 : k === STEPS - 1 ? 1 - ((1 - u) + (1 - u) ** 2) / 2 : u
  return Math.round(hips[k] + (hips[k + 1] - hips[k]) * along)
}
function walkHow(t) {
  const [k, u] = inStep(t)
  const hip = hipAt(t)
  const swinging = LANDS[k] + (LANDS[k + 2] - LANDS[k]) * soft(u)
  const staying = LANDS[k + 1]
  const lift = 3.5 * Math.sin(Math.PI * u)
  const [far, near] = k % 2 === 0 ? [swinging, staying] : [staying, swinging]
  const arms = k === 0 || k === STEPS - 1 ? 1 : Math.cos(Math.PI * (k - 1 + u))
  const moving = Math.max(0, Math.min(1, t / 160, (WALK - t) / 160))
  const clear = 1.5 * (1 - arms * arms)
  return { down: 1.2 * Math.cos(Math.PI * u) ** 2 * moving, lean: 1.4 * moving, nearHand: [6 * arms + clear, 10], farHand: [-6 * arms - clear, 10],
    farFoot: 12 + far - hip, nearFoot: 12 + near - hip, farLift: k % 2 === 0 ? lift : 0, nearLift: k % 2 === 0 ? 0 : lift }
}
const walked = held(WALK + REST, 40, (t) => posed(walkHow(t)))
anim("_walk", { ...MAN_BOX, loop: false, figure: true, points: pointsOf(walked.map((f) => f.pose)) }, ...walked.map(({ pose, ms }) => frame({ ms }, (c) => man(c, pose))))
const walkX = (t) => FROM + hipAt(t)

// The light each door throws on the room and on him, stronger as it opens and as he goes through
const END = GO + WALK + REST
const [FRONT_IN, BACK_OUT] = [GO + 680, GO + 1200]
const CLOSED = (open) => open + OPEN + 3 * LOOP
const doorPower = (t, open) => {
  const shut = CLOSED(open)
  const flare = 0.7 * Math.exp(-Math.max(0, t - open - 80) / 140) * (t >= open ? 1 : 0)
  const crossing = 0.25 * seg(t, FRONT_IN - 80, FRONT_IN + 80) * (1 - seg(t, BACK_OUT - 80, BACK_OUT + 80))
  const shutting = t >= shut + CLOSE - 40 ? 0.6 * Math.exp(-(t - shut - CLOSE + 40) / 110) : 0
  return (0.8 * soft(seg(t, open + 80, open + OPEN)) + flare + crossing) * (1 - soft(seg(t, shut + 40, shut + CLOSE))) + shutting
}
const LIGHT_END = CLOSED(DOOR_TWO) + CLOSE + 480
fx("door_light", { ...BOX, ms: times(Math.ceil(LIGHT_END / 80), 80) }, (c) => {
  const lights = [[DOOR_IN, doorPower(c.t, DOOR_ONE)], [DOOR_OUT, doorPower(c.t, DOOR_TWO)]].filter(([, p]) => p > 0.02)
  if (!lights.length) return
  // each 46 px wide and 50 high: rows counted 46 / 50 times
  c.lights(lights.map(([x, power]) => [x, 62, power, 46]), { ...FEW_STEPS, falloff: 1.3, squash: 46 / 50 })
})

// Sparks where he crosses, thrown back the way he came and on the way he goes
const CROSS_MS = BACK_OUT - FRONT_IN
const crossing = (seed, angle) => emit({ seed, rate: 34, until: CROSS_MS, from: [CX, 42], spread: [1, 19], angle, speed: [25, 80], drag: 3, life: [100, 150], draw: "streak", keys: "wVP", fade: 0.5 })
fx("cross_in", { ...LOCAL, ms: times((CROSS_MS + 120) / 40, 40) }, crossing(21, [150, 210]))
fx("cross_out", { ...LOCAL, ms: times((CROSS_MS + 120) / 40, 40) }, crossing(22, [-30, 30]))

// One door's three parts, on one side of him
const doorAt = (x, open, only) => {
  const shut = CLOSED(open)
  return [{ asset: "door_in", x, y: 84, at: open, only }, { asset: "door_loop", x, y: 84, at: open + OPEN, until: shut, only }, { asset: "door_out", x, y: 84, at: shut, only }]
}
// Of him, near each door: lit up to the line he crosses, and white on it
const LINES = (x, clip, line) => [{ asset: "_walk", x, y: 84, at: GO, until: END, as: "pPV", clip }, { asset: "_walk", x, y: 84, at: GO, until: END, as: "w", clip: line }]
const AFTER = (t) => walkX(t) + THROUGH
// where he stands once he is through, until the scene ends: with his walk's track ending, he would be gone in the last frames
const SCENE_END = CLOSED(DOOR_TWO) + 22 * 40

anim("portal", { ...STAGE, tracks: ["room",
  ...doorAt(DOOR_IN, DOOR_ONE, "behind"), ...doorAt(DOOR_OUT, DOOR_TWO, "behind"),
  { asset: "_cast", x: FROM, y: 84, until: GO },
  { asset: "_walk", x: walkX, y: 84, at: GO, until: END, clip: [0, 0, DOOR_IN, 96] },
  { asset: "_walk", x: AFTER, y: 84, at: GO, until: END, clip: [DOOR_OUT, 0, 160 - DOOR_OUT, 96] },
  { asset: "_idle", x: AFTER(WALK + REST), y: 84, at: END, until: SCENE_END },
  ...LINES(walkX, [DOOR_IN - 3, 0, 3, 96], [DOOR_IN - 1, 0, 1, 96]),
  ...LINES(AFTER, [DOOR_OUT, 0, 3, 96], [DOOR_OUT, 0, 1, 96]),
  { asset: "door_light", ...SPOT, veil: fewLightOf("#a060ff", GLOWS) },
  ...doorAt(DOOR_IN, DOOR_ONE, "front"), ...doorAt(DOOR_OUT, DOOR_TWO, "front"),
  { asset: "cross_in", x: DOOR_IN, y: 84, at: FRONT_IN }, { asset: "cross_out", x: DOOR_OUT, y: 84, at: FRONT_IN },
] })
