// The lamp over the room flickers, flares with sparks from its socket and goes out. The room goes dark, the wire in the bulb
// glows and cools, the sparks fall, bounce and die, and it comes back on in fits. No one is in the room.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal({ m: "#2c2838", n: "#5a5370", g: "#fff0b4" }) // the lamp: its shade, dark and lit, and its glass
pal({ h: "#5a5070", e: "#6c6080", j: "#463e5e", i: "#544a6c" }) // the wall and the floor where it lights them, and their brightest middles
pal({ W: "#fffbea", Y: "#ffd86a", O: "#f09a36", R: "#b8561e", Q: "#5e2812" }) // the wire and the sparks, hot to cool
pal({ "1": "#2f2a40", "2": "#221e30", "3": "#161320", "4": "#0c0a14" }) // what the dark's steps mean, as its picture looks alone
// The dark: the lamp's cone and pool darkened a little more than the room
const DARK = { mix: "#06050b", steps: { 1: 0.3, 2: 0.52, 3: 0.72, 4: 0.87 }, by: { h: { gain: 1.04 }, e: { gain: 1.06 }, j: { gain: 1.05 }, i: { gain: 1.06 } } }

// The lamp, hanging over the room: a cord, a shade, and a bulb with a wire in it
const LX = 80
const SOCKET = [LX, 19]
const SHADE = ["....kkkkk....", "...knmmmmk...", "..knmmmmmmk..", ".knmmmmmmmmk.", "knmmmmmmmmmmk", "kkkkkkkkkkkkk"]
const BULB = ["....kgggk....", "...kgggggk...", "...kgWgWgk...", "...kggWggk...", "....kgggk....", ".....kkk....."]
const cellsOf = (rows, x0, y0, keys) => rows.flatMap((row, y) => [...row].flatMap((key, x) => (keys.includes(key) ? [[x0 + x, y0 + y, key]] : [])))
const GLASS = cellsOf(BULB, LX - 6, 19, "gW")
const WIRE = cellsOf(BULB, LX - 6, 19, "W")
const IN_GLASS = new Set(GLASS.map(([x, y]) => y * 160 + x))
sprite("lamp", BOX, (c) => {
  const layer = canvas()
  // the light it throws down: a cone on the wall and a pool on the floor
  for (let y = 19; y < 78; y++) {
    const half = 5 + (y - 19) * 0.48
    for (let x = Math.ceil(LX - half); x <= LX + half; x++) {
      const across = Math.abs(x - LX) / half
      if (across < 0.4 && y > 24) layer.px(x, y, "e")
      else if (across < 0.82 || (x + y) % 2 === 0) layer.px(x, y, "h")
    }
  }
  for (let y = 79; y < 96; y++) {
    for (let x = 0; x < 160; x++) {
      const r = Math.hypot((x - LX) / 34, (y - 86) / 7)
      if (r < 0.45) layer.px(x, y, "i")
      else if (r < 0.8 || (r < 1 && (x + y) % 2 === 0)) layer.px(x, y, "j")
    }
  }
  layer.rect(LX, 0, 1, 13, "k")
  for (const [x, y, key] of [...cellsOf(SHADE, LX - 6, 13, "kmn"), ...cellsOf(BULB, LX - 6, 19, "kgW")]) layer.px(x, y, key)
  layer.done(c)
})

// When, and how bright it is: it holds each level until the next, as a failing lamp does
const [FLARE, BACK, ON, END] = [1400, 3080, 3400, 4040]
const FRAMES = END / 40
const LEVELS = [[0, 1], [440, 0.2], [520, 1], [720, 0.55], [760, 1], [840, 0], [960, 1], [1080, 0.3], [1120, 0], [1200, 0.8], [1240, 0], [1280, 1],
  [FLARE, 1.7], [FLARE + 80, 0], [BACK, 0.35], [BACK + 80, 0], [BACK + 200, 0.85], [BACK + 240, 0], [ON, 1]]
const LEVEL = times(FRAMES, 0).map((_, k) => LEVELS.filter(([at]) => at <= k * 40).pop()[1])
// the wire heats fast and cools slowly
const HEAT = []
for (const b of LEVEL) {
  const h = HEAT.length ? HEAT[HEAT.length - 1] : 1
  HEAT.push(h + (b - h) * (b > h ? 0.85 : 0.28))
}
const hot = (h) => (h > 0.9 ? "W" : h > 0.6 ? "Y" : h > 0.35 ? "O" : h > 0.15 ? "R" : h > 0.05 ? "Q" : "")

// Sparks from the socket: a few when it crackles, a burst when it flares. They fall, bounce once, lie and die out
const GRAVITY = 0.0006
const burst = (at, n, seed, fast) => Array.from({ length: n }, (_, i) => ({ at: at + Math.floor(hash(i, seed) * 2) * 40, vx: (hash(i, seed + 1) - 0.5) * fast * 2, vy: 0.02 - hash(i, seed + 2) * fast,
  life: 500 + hash(i, seed + 3) * 700, ground: 84 + Math.floor(hash(i, seed + 4) * 7) }))
// a shower when it flares, in two bursts, falling within a few steps of the lamp
const SPARKS = [...burst(840, 4, 10, 0.08), ...burst(1120, 6, 20, 0.08), ...burst(FLARE, 34, 30, 0.12), ...burst(FLARE + 80, 16, 40, 0.09)]
function sparkAt(s, dt) {
  const [x0, y0] = SOCKET
  const first = (s.vy * -1 + Math.sqrt(s.vy * s.vy + 2 * GRAVITY * (s.ground - y0))) / GRAVITY
  if (dt <= first) return [x0 + s.vx * dt, y0 + s.vy * dt + 0.5 * GRAVITY * dt * dt]
  const [x1, up, u] = [x0 + s.vx * first, (s.vy + GRAVITY * first) * 0.3, dt - first]
  const again = Math.min(u, (2 * up) / GRAVITY)
  return [x1 + s.vx * 0.5 * again, s.ground - up * again + 0.5 * GRAVITY * again * again]
}
const COOLING = [[0.12, "W"], [0.3, "Y"], [0.55, "O"], [0.8, "R"], [1, "Q"]]
const sparkKey = (share) => (COOLING.find(([until]) => share < until) || [0, ""])[1]

// What each px of the dark keeps from frame to frame: its place in an ordered dither and its nearness to the wire's glow
const NUDGE = []
const NEAR = []
for (let y = 0; y < 96; y++) {
  for (let x = 0; x < 160; x++) {
    NUDGE.push(((ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.1)
    const far = Math.hypot(x - LX, (y - 21) * (y < 18 ? 2.5 : 1)) / 13
    NEAR.push(IN_GLASS.has(y * 160 + x) ? 0 : Math.exp(-far * far))
  }
}

fx("blackout_dark", { ...BOX, ms: times(FRAMES, 40) }, (c) => {
  const [t, b, heat] = [c.t, LEVEL[c.frame], HEAT[c.frame]]
  const layer = canvas()
  // the dark, lighter round the bulb while its wire still glows
  const dark = 1 - Math.min(1, b)
  if (dark > 0) {
    const glow = b < 0.5 ? 0.55 * Math.min(1, heat) : 0
    for (let i = 0; i < 160 * 96; i++) {
      const v = dark * (1 - glow * NEAR[i]) - NUDGE[i]
      const step = v > 0.85 ? "4" : v > 0.6 ? "3" : v > 0.35 ? "2" : v > 0.12 ? "1" : ""
      if (step) layer.px(i % 160, Math.floor(i / 160), step)
    }
  }
  // the bulb: dimmer glass as it fails, a flare when it goes, then only the wire, cooling
  if (b > 1) {
    const first = t < FLARE + 40
    for (let y = 19; y < 34; y++) {
      for (let x = LX - 12; x <= LX + 12; x++) {
        const [far, even] = [Math.hypot(x - LX, y - 21.5), (x + y) % 2 === 0]
        if (far < (first ? 4 : 3)) layer.px(x, y, "W")
        else if (far < (first ? 6.5 : 7) && (first || even)) layer.px(x, y, "Y")
        else if (far < (first ? 9.5 : 11) && even && (first || (x * 3 + y) % 4 === 0)) layer.px(x, y, "O")
      }
    }
  } else if (b < 0.9) {
    const glass = b > 0.45 ? "Y" : b > 0.1 ? "O" : ""
    if (glass) for (const [x, y] of GLASS) layer.px(x, y, glass)
    if (hot(heat)) for (const [x, y] of WIRE) layer.px(x, y, hot(heat))
  }
  layer.done(c)
})
// The sparks, with a short tail of the next cooler key while hot
fx("blackout_sparks", { ...BOX, ms: times(FRAMES, 40), hits: [{ frame: FLARE / 40, shake: { amp: 1, ms: 120 } }] }, (c) => {
  const t = c.t
  const layer = canvas()
  for (const s of SPARKS) {
    const dt = t - s.at
    if (dt < 0 || dt >= s.life) continue
    const key = sparkKey(dt / s.life)
    const [x, y] = sparkAt(s, dt)
    const [px, py] = sparkAt(s, Math.max(0, dt - 16))
    const tail = "WY".includes(key) ? sparkKey(dt / s.life + 0.25) : ""
    if (tail && Math.hypot(x - px, y - py) > 1.5) for (const [a, d] of along([[px, py], [x, y]])) layer.px(a, d, tail)
    layer.px(Math.round(x), Math.round(y), key)
  }
  layer.done(c)
})

anim("blackout", { ...STAGE, tracks: ["room", "lamp", { asset: "blackout_dark", ...SPOT, veil: DARK }, { asset: "blackout_sparks", ...SPOT }] })
