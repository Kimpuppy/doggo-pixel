// A thunderstorm. Heavy clouds roll across the top, the room dark, the rain driving at a slant in three layers and sheets, splashing and rippling the puddles; lightning flickers inside the clouds.
// A bolt forks down to the floor: the room flashes white from where it strikes, it goes dark, strikes again and fades; the thunder comes a beat later and shakes the room. A loop, with no one in the room.
format(1)
include("weather_kit.dgpx.js")
pal({ A: "#d6e2f6", B: "#9aaed2", C: "#6a7ea8", D: "#4c5a7c" }) // the rain, light to dim
pal({ W: "#f8fbff", K: "#bfe0ff", G: "#5a9cff" }) // the bolt: its core, a pale edge and an electric blue glow
pal({ P: "#2a3350", Q: "#36425e", R: "#56668a", E: "#94a8cc" }) // the puddles: deep, water, sheen, a ripple's light
pal({ x: "#2c3248", y: "#363d55", h: "#1e2232", i: "#151824" }) // the storm's dark, overhead and lower, and the clouds, as its picture looks alone
pal({ u: "#242a3c" }) // sheets of driving rain, as their picture looks alone
pal(LIGHT_KEYS) // the flash's strengths

const STORM_MS = 3840
const LEAN = 0.34

// the one on the right near where it strikes, so that the bolt shows in it
const PUDDLES = puddlesOf([[84, 89, 22, 3.8, 4], [22, 92, 18, 2.8, 6], [127, 87, 15, 2.6, 8]])
const rippleAt = ripples(PUDDLES, { most: 4, grow: 1.5, deep: 3 }) // the kit's rings
const FAR = { n: 80, k: 14, long: 4, lean: LEAN, land: [79, 82], seed: 11, keys: ["C", "D", "D"], crown: false, ring: false }
const MID = { n: 50, k: 16, long: 8, lean: LEAN, land: [81, 86], seed: 23, keys: ["B", "C", "C", "D"], crown: false, ring: false, onLand: rippleAt }
const NEAR = { n: 26, k: 18, long: 13, lean: LEAN, land: [86, 95], seed: 37, keys: ["A", "B", "C", "D"], crown: true, ring: false, onLand: rippleAt }

// The far flicker inside the clouds as the loop starts and the strike at 1960 ms with its flashes: light strength at each 40 ms and where it comes from; the loop starts on a flicker so its first frame is not its last
const FAR_AT = [34, 14]
const FAR_RIGHT = [132, 12]
const STRIKE_AT = [118, 80]
const FLASH = { 0: [3, FAR_AT], 40: [1, FAR_AT], 120: [4, FAR_AT], 160: [2, FAR_AT], 200: [1, FAR_AT],
  1960: [8, STRIKE_AT], 2000: [3, STRIKE_AT], 2040: [7, STRIKE_AT], 2080: [5, STRIKE_AT], 2120: [3, STRIKE_AT], 2160: [2, STRIKE_AT], 2200: [2, STRIKE_AT],
  2240: [1, STRIKE_AT], 2280: [1, STRIKE_AT], 3080: [2, FAR_RIGHT], 3120: [1, FAR_RIGHT], 3200: [3, FAR_RIGHT], 3240: [1, FAR_RIGHT] }
const BOLT = { 1960: "bright", 2000: "faint", 2040: "bright", 2080: "faint", 2120: "ghost", 2160: "ghost" }
// the floor where it struck, glowing white, cooling over 320 ms after the last stroke: [ms, half width, key]
const EMBER = [[2080, 5, "W"], [2120, 4, "K"], [2160, 4, "K"], [2200, 3, "C"], [2240, 2, "C"], [2280, 2, "D"], [2320, 1, "D"]]
const THUNDER = 2440

// The bolt: a jagged channel out of the clouds' base to the floor, forking, branches ending in the air; the main fork steps sideways more near the floor
const BOLT_PATH = jag([100, 6], STRIKE_AT, 12, 0.24, 6)
// each [how far down the channel, where it ends from there], apart so they don't tangle near the trunk
const BRANCHES = [[0.18, [-22, 12]], [0.4, [18, 13]], [0.66, [-12, 7]]].map(([down, [dx, dy]], i) => {
  const from = BOLT_PATH[Math.round(down * (BOLT_PATH.length - 1))]
  return jag(from, [from[0] + dx, from[1] + dy], 20 + i, 0.36, 4)
})
// where the bolt is on each row, averaged over 13 rows so the light's steps don't jump where it zigzags
const BOLT_X = (() => {
  const xs = new Array(96).fill(BOLT_PATH[0][0])
  for (const [x, y] of along(BOLT_PATH)) if (y >= 0 && y < 96) xs[y] = x
  for (let y = 1; y < 96; y++) if (y > STRIKE_AT[1]) xs[y] = STRIKE_AT[0]
  return xs.map((_, y) => {
    let sum = 0
    let n = 0
    for (let k = Math.max(0, y - 6); k <= Math.min(95, y + 6); k++) {
      sum += xs[k]
      n++
    }
    return sum / n
  })
})()
function boltOn(pen, how) {
  const [core, glow, wide] = how === "bright" ? ["W", "K", "G"] : how === "faint" ? ["K", "G", null] : ["G", null, null]
  // the trunk three px across, white in a pale edge, in a blue glow a px further out
  const trunk = along(BOLT_PATH)
  if (wide) for (const [x, y] of trunk) for (const dx of [-2, 2]) pen.px(x + dx, y, wide)
  if (glow) for (const [x, y] of trunk) for (const dx of [-1, 1]) pen.px(x + dx, y, glow)
  for (const [x, y] of trunk) pen.px(x, y, core)
  if (how !== "ghost") for (const b of BRANCHES) for (const [x, y] of along(b)) pen.px(x, y, how === "bright" ? "K" : "G")
  // where it strikes, a burst of white on the floor and a splash thrown up, on its bright frames
  if (how === "bright") {
    for (let dx = -6; dx <= 6; dx++) {
      const h = Math.round(2.5 * (1 - Math.abs(dx) / 7))
      for (let dy = 0; dy <= h; dy++) pen.px(STRIKE_AT[0] + dx, STRIKE_AT[1] - dy, Math.abs(dx) < 3 && dy < 2 ? "W" : "K")
    }
    for (let k = 0; k < 8; k++) pen.px(STRIKE_AT[0] - 7 + 2 * k, STRIKE_AT[1] - 3 - Math.round(4 * rand(k, 9)), "B")
  }
}

// The floor: the puddles, a pale sheen on their far side, drifting with the wind a room's width a loop
const strong = (t) => FLASH[t] && FLASH[t][1] === STRIKE_AT && FLASH[t][0] >= 5
const SHEEN = sheetOf(9, 1, 62)
fx("storm_floor", { ...BOX, loop: true, ms: loopMs(STORM_MS) }, (c) => {
  const pen = canvas()
  const drift = Math.round((160 * c.t) / STORM_MS)
  for (let y = 79; y < 96; y++) {
    for (let x = 0; x < 160; x++) {
      const i = y * 160 + x
      if (PUDDLES.which[i] < 0) continue
      const far = PUDDLES.which[i - 160] < 0 || PUDDLES.which[i - 320] < 0
      // in a strong flash the water holds the light, paler than the lit floor; white only at its far edge under the bolt, pale blue elsewhere
      if (strong(c.t)) pen.px(x, y, far ? (Math.abs(x - STRIKE_AT[0]) < 9 ? "W" : "K") : "E")
      else pen.px(x, y, far && SHEEN[(x - drift + 160) % 160] > 0.45 ? "R" : PUDDLES.depth[i] > 0.45 ? "P" : "Q")
    }
  }
  // the bolt mirrored in the puddles while it shows, about the floor where it strikes
  if (BOLT[c.t] === "bright" || BOLT[c.t] === "faint") {
    for (const [x, y] of along(BOLT_PATH)) {
      const my = 2 * STRIKE_AT[1] - y
      for (const dx of [-1, 0, 1]) if (my < 96 && PUDDLES.which[my * 160 + x + dx] >= 0) pen.px(x + dx, my, dx || BOLT[c.t] !== "bright" ? "K" : "W")
    }
  }
  pen.done(c)
})
// The far rain and the bolt; it carries the thunder's shake
fx("storm_behind", { ...BOX, loop: true, ms: loopMs(STORM_MS), hits: [{ frame: THUNDER / WEATHER_STEP, shake: { amp: 1, ms: 400 } }] }, (c) => {
  const pen = canvas()
  rainOn(pen, c.t, STORM_MS, FAR)
  if (BOLT[c.t]) boltOn(pen, BOLT[c.t])
  for (const [at, half, key] of EMBER) {
    if (c.t !== at) continue
    for (let dx = -half; dx <= half; dx++) pen.px(STRIKE_AT[0] + dx, STRIKE_AT[1], key)
    if (half > 2) for (let dx = 1 - half; dx < half; dx++) pen.px(STRIKE_AT[0] + dx, STRIKE_AT[1] - 1, key === "W" ? "K" : key)
  }
  rainOn(pen, c.t, STORM_MS, MID)
  pen.done(c)
})
fx("storm_front", { ...BOX, loop: true, ms: loopMs(STORM_MS) }, (c) => {
  const pen = canvas()
  rainOn(pen, c.t, STORM_MS, NEAR)
  pen.done(c)
})

// The storm's dark and its clouds, in one veil: the room dark, darker overhead; clouds rolling across the top, base lumpy and darkest, the noise repeating every 80 px so they roll 80 px a loop; a frame every 80 ms
const CLOUD_ROWS = 42
const CLOUDS = Array.from({ length: 80 * CLOUD_ROWS }, (_, i) => smoothRound((i % 80) / 16, Math.floor(i / 80) / 6, 91, 5) * 0.6 + smoothRound((i % 80) / 8, Math.floor(i / 80) / 3, 93, 10) * 0.4)
fx("storm_dark", { ...BOX, loop: true, ms: times(STORM_MS / 80, 80) }, (c) => {
  const shift = (80 * c.t) / STORM_MS
  const rows = []
  for (let y = 0; y < 96; y++) {
    let row = ""
    for (let x = 0; x < 160; x++) {
      let key = (y - 6) / 32 < ditherAt(x, y) ? "x" : "y"
      if (y < CLOUD_ROWS) {
        const v = CLOUDS[y * 80 + ((((Math.round(x - shift)) % 80) + 80) % 80)] + (1 - y / CLOUD_ROWS) * 0.62 - 0.36 + (ditherAt(x, y) - 0.5) * 0.03
        if (v > 0.42) key = "i"
        else if (v > 0.26) key = "h"
      }
      row += key
    }
    rows.push(row)
  }
  c.grid(0, 0, rows.join("\n"))
})
const SHEET = sheetOf(20, 96, 72)
const BREAKUP = sheetOf(10, 40, 74)
// not while it flashes, as the flash washes them out and with it they made more colours than a GIF holds
const flashing = (t) => t < 240 || (t >= 1920 && t < 2320) || (t >= 3040 && t < 3280)
fx("storm_sheets", { ...BOX, loop: true, ms: times(STORM_MS / 80, 80) }, (c) => {
  if (!flashing(c.t)) sheetsOn(c, c.t, STORM_MS, { lean: LEAN, sheet: SHEET, breakup: BREAKUP, marks: [0.58, 2], keys: ["u", "u"], streaks: 0.45, top: 18, bottom: 84 })
})

// The flash, on the frames it flashes: the wall out from the bolt on each row and the floor a band brighter, well under the bolt's white; the far flicker lights only the inside of the clouds;
// it lights the room's keys, the puddles most, and leaves the rain's and the bolt's; four steps of light, as eight would make more colours than a GIF holds
const LIT = fewLightOf("#dce6ff")
const FLASH_LIGHT = { ...LIT, by: { fbl: LIT.by.fbl, PQRE: { gain: 1.8 }, WKGABCD: { gain: 0 } } }
const cloudAt = (x, y, t) => CLOUDS[y * 80 + ((((Math.round(x - (80 * t) / STORM_MS)) % 80) + 80) % 80)] + (1 - y / CLOUD_ROWS) * 0.62 - 0.36
fx("storm_flash", { ...BOX, loop: true, ms: loopMs(STORM_MS) }, (c) => {
  const flash = FLASH[c.t]
  if (!flash) return
  const [level, [lx, ly]] = flash
  const power = level / 8
  const far = flash[1] !== STRIKE_AT
  field(c, [0, 0, BOX.w, BOX.h], (x, y) => {
    if (far) {
      // only the clouds' edges and undersides near it, over a wide reach that fades out
      const v = y < CLOUD_ROWS ? cloudAt(x, y, c.t) : 0
      if (v <= 0.26 || v > 0.4) return 0
      const dx = (x - lx) / 70
      const dy = (y - ly) / 24
      return power * Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy)) * 1.8
    }
    // the wall lit from the bolt itself, row by row out from where it is, not from a point or in straight columns
    if (y < 78) {
      const across = Math.max(0, 1 - Math.abs(x - BOLT_X[Math.max(0, y)]) / 80)
      return power * (0.14 + 0.5 * across ** 1.6)
    }
    return power * (0.4 + 0.3 * Math.max(0, 1 - Math.abs(x - lx) / 120))
  }, [0.08, 0.2, 0.4, 0.66], "1234", 0.04)
})
weather("thunderstorm", [{ asset: "storm_floor", ...SPOT }, { asset: "storm_behind", ...SPOT }], [{ asset: "storm_front", ...SPOT },
  { asset: "storm_dark", ...SPOT, veil: { mix: "#0a0d18", steps: { x: 0.44, y: 0.32, h: 0.62, i: 0.8 }, by: { WKG: { gain: 0 } } } },
  // dark
  { asset: "storm_sheets", ...SPOT, veil: { mix: "#0a0d16", steps: { u: 0.16 }, by: { WKG: { gain: 0 } } } },
  { asset: "storm_flash", ...SPOT, veil: FLASH_LIGHT }])
