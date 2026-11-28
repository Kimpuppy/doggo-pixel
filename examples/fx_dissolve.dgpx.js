// A man is struck, sags and comes apart in the wind by crumble(): clumps break into ash and embers from the top down, a cloud of
// ash streams off, a red glow fades, and a smouldering heap is taken by the wind. Only the room stays.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ w: "#ffffff", C: "#ffe2b0", o: "#ff9a3c", r: "#d9402a", R: "#7d1f1c" }) // what burns, light to dark
pal({ q: "#b5b0b8", Q: "#7f7a86", K: "#2a2630", a: "#6d6873", A: "#4b4652" }) // ash: skin, far limbs, edge, heap
pal({ m: "#7a849c", n: "#99a2b8" }) // the ash cloud, thin and thick
const [HIT, STILL, BURNS, SPAN, HEAP_GOES, END] = [240, 1040, 1520, 1200, 3120, 3760]
const WHERE = { x: 100, y: 84 }
const [X0, X1, Y0, Y1] = [92, 114, 58, 84]

// Struck in the chest, he goes back a step, catches himself, and his knees give
const KNEEL = { lean: 7, shift: -1, down: 7, chest: 3.5, nearHand: [4, 11], farHand: [-1, 11.5], nearFoot: 6, farFoot: 8 }
const BACK = { lean: -5, shift: -3, down: 3.5, nearHand: [8, 3], farHand: [3, 7], nearFoot: 6 }
const STRUCK = [...idleLead(), [HIT, idleHow(HIT)], [HIT + 40, { lean: -4, shift: -1, down: 1, nearHand: [8, 2], farHand: [5, 4] }], [HIT + 100, { lean: -6.5, shift: -2.5, down: 2.5, nearHand: [9, -2], farHand: [7, 0], nearFoot: 12, nearLift: 2 }], [HIT + 160, { lean: -6, shift: -3, down: 3, nearHand: [8.5, 0.5], farHand: [5, 4], nearFoot: 8.5, nearLift: 3 }], [HIT + 200, BACK]]
moves("_struck", STRUCK, { step: 40, chestFirst: true })
const STRUCK_FOR = 240
const SAG = [[0, BACK], [120, { lean: -2, shift: -2, down: 3, nearHand: [7, 7], farHand: [-2, 9], nearFoot: 6 }], [280, { lean: 1, shift: -1.5, down: 4, chest: 1, nearHand: [6, 9], farHand: [-3, 10], nearFoot: 6 }], [440, { lean: 4.5, shift: -1, down: 5.5, chest: 2.5, nearHand: [5, 10.5], farHand: [-2, 11], nearFoot: 6, farFoot: 8 }], [560, KNEEL]]
moves("_sag", SAG, { step: 80 })

const HEAP = { x: (X0 + X1) / 2 - 1, wide: (X1 - X0) * 0.8 }
const heapTop = (x, t) => {
  const share = seg(t, BURNS + SPAN * 0.4, BURNS + SPAN + 200)
  const u = (x - HEAP.x) / HEAP.wide
  return Math.abs(u) >= 1 ? 0 : share * (11 * (1 - u * u) ** 0.7) * (0.75 + 0.5 * smooth(x * 0.7, 0, 9))
}
fx("heap_fx", { ...BOX, ms: [2080, ...times(21, 80)] }, (c) => {
  const t = c.t
  if (t < BURNS) return
  const pen = canvas()
  const gone = seg(t, HEAP_GOES, END - 160) * 1.1
  for (let x = Math.floor(HEAP.x - HEAP.wide); x <= HEAP.x + HEAP.wide; x++) {
    const h = Math.round(heapTop(x, t))
    for (let i = 0; i < h; i++) {
      const y = 85 - i
      if (smooth(x * 0.45, y * 0.7 + t / 500, 8) < gone) continue
      const core = Math.abs(x - HEAP.x) < HEAP.wide * 0.35 && i < h * 0.45
      pen.px(x, y, core ? (t < 2600 ? "o" : t < 3000 ? "r" : "R") : i === h - 1 ? "a" : "A")
      if (hash(x * 7 + i, Math.floor(t / 160)) < (t < HEAP_GOES ? 0.12 : 0.05)) pen.px(x, y, t < HEAP_GOES && hash(x, i) < 0.5 ? "o" : t < HEAP_GOES ? "r" : "R")
    }
  }
  pen.done(c)
},
  emit({ seed: 31, rate: 22, at: HEAP_GOES, until: END - 400, from: [HEAP.x, 84], spread: [HEAP.wide * 0.7, 1], angle: [165, 195], speed: [20, 60], gravity: -8, life: [160, 320], draw: "dot", keys: "aAQ" }))
// He comes apart from his head and the struck side; this plays from when he goes still
const CHEST = [X0 + (X1 - X0) * 0.62, Y0 + (Y1 - Y0) * 0.42]
// A last empty frame after the heap's last px, so that the anim ends with nothing of him held
fx("body_fx", { ...BOX, ms: [...times(32, 80), 160, 80] },
  crumble("_sag", WHERE.x, WHERE.y, { at: BURNS - STILL, ms: SPAN, from: -80, grey: 480, ash: "KQq", rim: "roC", embers: { share: 0.2, keys: "CorR" }, cracks: { from: CHEST, at: 40, n: 5, long: 16 }, falls: { rows: 7, floor: 85, share: 0.75 }, until: END - STILL - 80 }))

// The ash cloud: lumps born where he burns (moving down him), carried off left and up on the wind, growing and thinning, in two hard-edged
// steps; all gone before the end.
const LUMPS = Array.from({ length: 16 }, (_, i) => ({ born: BURNS + SPAN * 0.6 * (i / 16), dx: (hash(i, 51) - 0.5) * 10, speed: 40 + 20 * hash(i, 52), rise: 6 + 8 * hash(i, 53), life: 1100 + 400 * hash(i, 54) }))
fx("ash_cloud", { ...BOX, ms: [BURNS, ...times((END - BURNS) / 80, 80)] }, (c) => {
  const t = c.t
  if (t < BURNS) return
  const now = LUMPS.map((l) => {
    const age = t - l.born
    if (age < 0 || age > l.life) return null
    const a = age / l.life
    const u = seg(l.born, BURNS, BURNS + SPAN)
    const [x0, y0] = [(X0 + X1) / 2 + l.dx, Y0 + 4 + (Y1 - Y0 - 8) * u]
    return [x0 - (l.speed * age) / 1000, y0 - (l.rise * age) / 1000, 4 + 13 * out(a), (1 - a) * (a < 0.15 ? a / 0.15 : 1)]
  }).filter(Boolean)
  if (!now.length) return
  field(c, [0, 26, 118, 62], (x, y) => {
    let v = 0
    for (let i = 0; i < now.length; i++) {
      const l = now[i]
      if (Math.abs(x - l[0]) > l[2] || Math.abs(y - l[1]) > l[2]) continue
      const d = Math.hypot(x - l[0], (y - l[1]) * 1.25) / l[2]
      if (d < 1 && l[3] * (1 - d * d) > v) v = l[3] * (1 - d * d)
    }
    return v
  }, [0.14, 0.45], "mn")
})

// The blow
const BLOW = [WHERE.x + 6, 56]
const FLASH = [7, 10, 6, 3]
fx("blow_fx", { ...BOX, ms: [HIT, ...times(6, 40), 80], hits: [{ frame: 1, freeze: 60, shake: { amp: 3, ms: 240 } }] }, (c) => {
  if (c.t >= HIT && c.frame - 1 < FLASH.length) c.glint(BLOW[0], BLOW[1], FLASH[c.frame - 1], "wCor")
},
  burst({ seed: 21, n: 14, at: HIT - 20, from: BLOW, spread: [2, 2], angle: [130, 230], speed: [80, 220], drag: 4, gravity: 90, life: [100, 280], draw: "streak", keys: "wCor", fade: 0.5 }),
  burst({ seed: 22, n: 8, at: HIT - 20, from: BLOW, spread: [2, 2], angle: [-80, 80], speed: [30, 90], drag: 3, gravity: 200, life: [120, 300], draw: "dot", keys: "Cor" }),
  emit({ seed: 23, rate: 30, at: HIT + 120, until: BURNS, from: [X1 - 6, 64], spread: [3, 4], angle: [-120, -60], speed: [10, 26], gravity: -20, sway: [0, 1], life: [400, 800], draw: "dot", keys: "wCor" }))
// A red light: a flash with the blow, then round where he burns; ends once the glow is gone
fx("burn_light", { ...BOX, ms: [HIT, ...times(6, 40), 80, ...times(33, 80), 560] }, (c) => {
  const t = c.t
  if (t < HIT) return
  const u = seg(t, BURNS, BURNS + SPAN)
  const power = t < HIT + 300 ? 0.9 * Math.exp(-(t - HIT) / 90) : (0.45 + 0.23 * seg(t, STILL, BURNS)) * seg(t, HIT + 300, HIT + 500) * (1 - seg(t, BURNS + SPAN - 100, BURNS + SPAN + 400))
  const [cx, cy] = t < HIT + 300 ? BLOW : [X1 + (X0 - X1) * u * 0.8, Y0 + (Y1 - Y0) * u]
  const far = t < HIT + 300 ? 70 : 46
  c.lights([[cx, cy, power, far]], { ...FEW_STEPS, falloff: 1.3 })
})

anim("dissolve", { ...STAGE, tracks: ["room", { asset: "burn_light", ...SPOT, veil: fewLightOf("#ff8a5c", "wCorR") },
  { asset: "_struck", ...WHERE, until: HIT + STRUCK_FOR }, { asset: "_sag", ...WHERE, at: HIT + STRUCK_FOR, until: STILL },
  { asset: "_struck", ...WHERE, show: [HIT, HIT + 80], as: [["w", 40], ["r", 40]] },
  { asset: "heap_fx", ...SPOT }, { asset: "ash_cloud", ...SPOT, veil: { mix: "#8f8996", steps: { m: 0.2, n: 0.36 }, by: { wCorR: { gain: 0.3 } } } },
  { asset: "body_fx", ...SPOT, at: STILL }, { asset: "blow_fx", ...SPOT }] })
