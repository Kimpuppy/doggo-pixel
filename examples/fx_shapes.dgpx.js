// Effect shapes, each drawn frame by frame by one op, for a character facing right; thin lines go out by colours, then shorten or break up (c.fade would leave a dotted line).
format(1)
pal({ w: "#ffffff", L: "#f85e47", R: "#eb3c2b", r: "#c2261f" }) // white-hot down to dark red

// a swing from overhead to low in front; only the tail's end breaks up
fx("swing", { w: 72, h: 72, pivot: [36, 36], ms: [30, 30, 40, 50, 60, 70] }, (c) => {
  const go = ease.out(seg(c.t, -30, 90))
  const end = seg(c.t, 60, 215)
  c.sweep({ center: [36, 36], radii: 31, from: 275, to: 275 + 140 * go, width: 4 + 8 * go, keys: "wLRr", dark: 1, eat: end * 0.85, thin: 1 - end * 0.6, holes: end > 0 ? end * 0.85 + 0.12 : 0 })
})

// a glint: its arm length frame by frame
const ARM = [3, 8, 5, 1]
fx("spark", { w: 21, h: 21, pivot: [10, 10], ms: [30, 40, 50, 60] }, (c) => c.glint(10, 10, ARM[c.frame], "wwLR"))

// a bolt, a new shape each frame; the last two keep the last shape, darker, then in pieces
const ZAP_KEYS = ["wLR", "wLR", "wLR", "LRr", "R"]
fx("zap", { w: 60, h: 48, pivot: [4, 24], ms: [40, 40, 40, 50, 60] }, (c) => {
  const live = c.frame < 3
  c.bolt(4, 24, 46, 24, { keys: ZAP_KEYS[c.frame], jitter: 4, forks: live ? 1 : 0, seed: 10 + Math.min(c.frame, 2) })
  if (c.frame === 4) for (let x = 4; x < 46; x += 7) c.fade(1, { region: [x, 0, 3, 48] })
})

// a path curving up and forward, its tail catching up with its head
const PATH = Array.from({ length: 13 }, (_, i) => [4 + i * 4.5, 30 - 22 * Math.sin((i / 12) * Math.PI * 0.5)])
const STREAK_W = [5, 6, 5, 3, 2]
const STREAK_KEYS = ["wLRr", "wLRr", "wLRr", "LRr", "Rr"]
fx("streak", { w: 80, h: 40, pivot: [4, 30], ms: [40, 40, 50, 60, 70] }, (c) => {
  const head = 1 + Math.round(ease.out(seg(c.t, 0, 130)) * 11)
  const tail = Math.round(seg(c.t, 40, 200) * 10)
  c.trail(PATH.slice(Math.min(tail, head - 1), head + 1), { width: STREAK_W[c.frame], keys: STREAK_KEYS[c.frame], dark: 1 })
})

// a ground shockwave, back half for behind a body and front half for before it: doubled toward the viewer,
// one line at the sides, going out by colours and by breaking into pieces
const SHOCK_OUT = ["w", "L", "L", "R", "R", "r"]
const SHOCK_IN = ["L", "R", "R", "r", null, null]
const SHOCK_GAP = [0, 0, 0, 0.3, 0.55, 0.75]
function shock(c, a0, a1) {
  const rx = Math.round(6 + ease.out(seg(c.t, 0, 260)) * 36)
  const ry = Math.round(rx / 4)
  const piece = (a1 - a0) / 6
  for (let i = 0; i < 6; i++) {
    const [p0, p1] = [a0 + piece * (i + SHOCK_GAP[c.frame] / 2), a0 + piece * (i + 1 - SHOCK_GAP[c.frame] / 2)]
    c.arc(48, 12, rx, ry, p0, p1, SHOCK_OUT[c.frame])
    if (SHOCK_IN[c.frame] && rx > 8 && i > 0 && i < 5) c.arc(48, 12, rx - 2, ry - 1, p0, p1, SHOCK_IN[c.frame])
  }
}
fx("shock_back", { w: 96, h: 24, pivot: [48, 12], ms: [40, 40, 50, 60, 70, 80] }, (c) => shock(c, 180, 360))
fx("shock_front", { w: 96, h: 24, pivot: [48, 12], ms: [40, 40, 50, 60, 70, 80] }, (c) => shock(c, 0, 180))
