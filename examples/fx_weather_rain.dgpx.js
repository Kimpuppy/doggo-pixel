// Rain. The room darkens to a wet day; sheets of rain drift along the slant and the rain falls in three layers, the nearest long and bright, each drop's tail dimmer than its head.
// Puddles with a sheen and spreading rings, drops landing as dots far off and crowns near, low mist over the floor. A loop, with no one in the room.
format(1)
include("weather_kit.dgpx.js")
pal({ A: "#e4f0fb", B: "#acc4de", C: "#8099bb", D: "#5b6d8e" }) // the rain, light to dim
pal({ P: "#2e3853", Q: "#3b4763", R: "#5d6d8f", E: "#9aaccc" }) // the puddles, paler than the floor as they hold the sky: deep, water, sheen, a ripple's light
pal({ x: "#30374e", y: "#3a4259" }) // the wet day's dim, overhead and lower, as its picture looks alone
pal({ u: "#6c7790" }) // sheets of rain, as their picture looks alone
pal({ m: "#7a849c", n: "#99a2b8" }) // mist over the floor, thin and thick, as its picture looks alone

const RAIN_MS = 3840
const LEAN = 0.18

// The puddles: a wide one in the middle, one to the left and one to the right
const PUDDLES = puddlesOf([[83, 89, 23, 4, 3], [24, 92, 19, 3, 5], [138, 87, 16, 2.6, 7]])
// rings spreading where a drop lands in a puddle, breaking up as they widen (the kit's, from one drop in three so the puddles hold still between them)
const rippleAt = ripples(PUDDLES, { most: 5, grow: 1.4, deep: 4, share: 0.34 })

const FAR = { n: 62, k: 12, long: 3, lean: LEAN, land: [79, 82], seed: 11, keys: ["C", "D", "D"], crown: false, ring: false }
const MID = { n: 38, k: 14, long: 6, lean: LEAN, land: [81, 86], seed: 23, keys: ["B", "C", "C", "D"], crown: false, ring: false }
const NEAR = { n: 20, k: 16, long: 11, lean: LEAN, land: [86, 95], seed: 37, keys: ["A", "B", "C", "D"], crown: true, ring: false, onLand: rippleAt }

// The floor: the puddles, darker in the middle with a pale sheen on their far side, broken into streaks that drift with the wind, a room's width a loop
const SHEEN = sheetOf(9, 1, 61)
fx("rain_floor", { ...BOX, loop: true, ms: loopMs(RAIN_MS) }, (c) => {
  const pen = canvas()
  const drift = Math.round((160 * c.t) / RAIN_MS)
  for (let y = 79; y < 96; y++) {
    for (let x = 0; x < 160; x++) {
      const i = y * 160 + x
      if (PUDDLES.which[i] < 0) continue
      const d = PUDDLES.depth[i]
      const far = PUDDLES.which[i - 160] < 0 || PUDDLES.which[i - 320] < 0
      pen.px(x, y, far && SHEEN[(x - drift + 160) % 160] > 0.45 ? "R" : d > 0.45 ? "P" : "Q")
    }
  }
  pen.done(c)
})

fx("rain_behind", { ...BOX, loop: true, ms: loopMs(RAIN_MS) }, (c) => {
  const pen = canvas()
  rainOn(pen, c.t, RAIN_MS, FAR)
  rainOn(pen, c.t, RAIN_MS, MID)
  pen.done(c)
})
fx("rain_front", { ...BOX, loop: true, ms: loopMs(RAIN_MS) }, (c) => {
  const pen = canvas()
  rainOn(pen, c.t, RAIN_MS, NEAR)
  pen.done(c)
})

// The wet day's dim: darker overhead, a little lighter lower down, dithered between high up
fx("rain_dim", { ...BOX, loop: true, ms: [RAIN_MS] }, (c) => dimOn(c))
// Sheets of rain drifting across the room along its slant, a frame every 80 ms
const SHEET = sheetOf(20, 96, 71)
// Broken up and down slowly, so that each band runs long along the slant
const BREAKUP = sheetOf(10, 40, 73)
fx("rain_sheets", { ...BOX, loop: true, ms: times(RAIN_MS / 80, 80) }, (c) => sheetsOn(c, c.t, RAIN_MS, { lean: LEAN, sheet: SHEET, breakup: BREAKUP, marks: [0.6, 2], keys: ["u", "u"], streaks: 0.45, bottom: 84 }))
// Mist low over the floor: round lumps, each sheet repeating every 80 px and sliding 80 px a loop, cut into bands with hard edges; one sheet further back, taller, a step darker, one in front, low, the other way.
// [middle x, middle y, half width, half height], the small one over the big one's flank into one mass
const MIST_BACK = [1, [[14, 79, 24, 7], [33, 81, 10, 4], [64, 80, 6, 3]]]
const MIST_FRONT = [-1, [[30, 88, 16, 4], [46, 89, 8, 2]]]
function mistAt(x, y, t, sheets) {
  let v = 0
  for (let s = 0; s < sheets.length; s++) {
    const way = sheets[s][0]
    const lumps = sheets[s][1]
    const shift = (way * 80 * t) / RAIN_MS
    for (let k = 0; k < lumps.length; k++) {
      const lump = lumps[k]
      const dx = ((((x - lump[0] - shift) % 80) + 120) % 80) - 40
      const dy = (y - lump[1]) / lump[3]
      const ex = dx / lump[2]
      const d = Math.sqrt(ex * ex + dy * dy)
      if (d < 1 && 1 - d > v) v = 1 - d
    }
  }
  return v
}
const mistOn = (c, t, sheets, top, bottom, keys) => {
  const rows = []
  for (let y = top; y < bottom; y++) {
    let row = ""
    for (let x = 0; x < 160; x++) {
      const v = mistAt(x, y, t, sheets) + (ditherAt(x, y) - 0.5) * 0.06
      row += v > 0.42 ? keys[1] : v > 0.12 ? keys[0] : "."
    }
    rows.push(row)
  }
  c.grid(0, top, rows.join("\n"))
}
fx("rain_mist_back", { ...BOX, loop: true, ms: times(RAIN_MS / 80, 80) }, (c) => mistOn(c, c.t, [MIST_BACK], 66, 90, ["m", "n"]))
fx("rain_mist_front", { ...BOX, loop: true, ms: times(RAIN_MS / 80, 80) }, (c) => mistOn(c, c.t, [MIST_FRONT], 82, 94, ["m", "n"]))

weather("rain", [{ asset: "rain_floor", ...SPOT }, { asset: "rain_behind", ...SPOT }], [{ asset: "rain_front", ...SPOT },
  { asset: "rain_dim", ...SPOT, veil: { mix: "#141a2c", steps: { x: 0.4, y: 0.26 } } },
  { asset: "rain_sheets", ...SPOT, veil: { mix: "#a8b6cc", steps: { u: 0.07 } } },
  // in bands with hard edges, pale like a mist; the floor's edge line lightened less
  { asset: "rain_mist_back", ...SPOT, veil: { mix: "#8894ae", steps: { m: 0.14, n: 0.24 }, by: { l: { gain: 0.3 } } } },
  { asset: "rain_mist_front", ...SPOT, veil: { mix: "#9aa6be", steps: { m: 0.16, n: 0.28 }, by: { l: { gain: 0.3 } } } }])
