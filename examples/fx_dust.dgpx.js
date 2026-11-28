// Dust on a floor, by hand and by numbers, in the floor's own hue made lighter so that it shows. Forward is +x: a push-off throws
// dust to the left.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal({ t: "#7f7790", u: "#a69fb0", v: "#cfc9d2" }) // the dust: underside, body, crest

// By hand: each puff goes from x by `go` px and `up` px, fast then slow, growing from r[0] to r[1]: low and wide, a smaller lobe
// on its source side, a bump on top, a dark underside and a light crest; a speck when r is 0. It thins from its source side, then
// all over. The most faded go first, so a newer one's fade leaves them be.
function dust(c, puffs, life, ground) {
  const live = puffs.map((p, i) => ({ p, i, u: seg(c.t, p.at, p.at + life) })).filter(({ p, u }) => c.t >= p.at && u < 1).sort((m, n) => n.u - m.u || m.i - n.i)
  for (const { p, i, u } of live) {
    const e = ease.out(u)
    const r = Math.round(p.r[0] + (p.r[1] - p.r[0]) * e)
    const side = Math.sign(p.go)
    const rx = r > 0 ? r + 1 : 0
    const x = Math.round(p.x + p.go * e), y = Math.round(ground - 1 - r - (r > 0 ? 1 : 0) - p.up * e)
    if (r === 0) c.px(x, y, "u")
    else {
      c.ellipse(x, y + 1, rx, r, "t")
      if (r >= 2) c.ellipse(x - side * rx, y + 1, rx - 1, r - 1, "t")
      c.ellipse(x, y, rx, r, "u")
      if (r >= 2) {
        c.ellipse(x - side * rx, y, rx - 1, r - 1, "u")
        c.circ(x + (i % 2 ? side : -side), y - r, 1, "u")
        c.line(x - 1, y - r, x + side, y - r, "v")
      } else c.px(x, y - r, "v")
    }
    const region = [x - 2 * rx - 1, y - r - 2, 4 * rx + 3, 2 * r + 5]
    c.fade(seg(u, 0.25, 0.75) * 0.6, { region, from: [x - side * 2 * rx, y] })
    c.fade(seg(u, 0.5, 1), { region })
  }
}

const MS = [40, 40, 40, 40, 80, 80, 80]
const LIFE = 320
const BIG_MS = [40, 40, 40, 40, 40, 40, 80, 80, 80, 80, 80]
const BIG_LIFE = 520

// a rear foot pushing off to the right: dust thrown back
const KICK = [
  { at: 0, x: 48, go: -8, up: 1, r: [1, 2] },
  { at: 0, x: 46, go: -17, up: 1, r: [1, 2] },
  { at: 20, x: 50, go: -4, up: 3, r: [0, 1] },
  { at: 30, x: 45, go: -22, up: 1, r: [0, 1] },
]
fx("dust_kick", { w: 56, h: 14, pivot: [48, 14], ms: MS }, (c) => dust(c, KICK, LIFE, 14))

// both feet landing hard: out to both sides, low, a second wave after the first, and flecks and a ring on the floor
const SIDE = [
  { at: 0, x: 37, go: -10, up: 2, r: [2, 3] },
  { at: 0, x: 41, go: -20, up: 2, r: [1, 3] },
  { at: 30, x: 36, go: -28, up: 1, r: [1, 2] },
  { at: 20, x: 42, go: -6, up: 6, r: [1, 2] },
  { at: 10, x: 38, go: -32, up: 0, r: [0, 1] },
  { at: 40, x: 44, go: -14, up: 8, r: [0, 1] },
]
const LAND = [...SIDE, ...SIDE.map((p) => ({ ...p, x: 96 - p.x, go: -p.go + 1 }))]
const BIG = { w: 96, h: 34, pivot: [48, 26], ms: BIG_MS }
const floorWave = (c) => {
  const u = seg(c.t, 0, 340)
  if (u < 1) {
    const r = 8 + 26 * out(u)
    floorRing(c, 48, 27, r, Math.min(5, r * 0.2), "vuutt"[Math.floor(u * 5)], 1.05 - u, 20)
  }
}
const FLECKS = { seed: 5, n: 12, from: [48, 25], spread: [13, 0], angle: [-145, -35], speed: [40, 90], gravity: 330, floor: 27, bounce: 0.3, life: [260, 460], draw: "dot", keys: "vut", fade: 0.6 }
const THUD = [{ frame: 0, freeze: 40, shake: { amp: 2, ms: 140 } }]
fx("dust_land", { ...BIG, hits: THUD }, floorWave, (c) => dust(c, LAND, BIG_LIFE, 26), burst(FLECKS))

// By numbers: quicker to write, plainer to look at. under gives one layer of dither with a dark underside.
const PUFF = { n: 5, spread: [3, 1], speed: [60, 130], life: [300, 480], drag: 5, draw: "puff", size: [1, 4], under: "t", keys: "u", fade: 0.45 }
fx("dust_puffs", { ...BIG, ms: BIG_MS.slice(0, 10), hits: THUD }, floorWave,
  burst({ ...PUFF, seed: 2, from: [38, 21], angle: [175, 200] }),
  burst({ ...PUFF, seed: 3, from: [58, 21], angle: [-20, 5] }),
  burst(FLECKS))

// both in one leap: he crouches, springs off his back foot, lands hard further on, bends deep and rises to his Idle.
const FALLING = { nearFoot: 14, farFoot: 9, nearLift: 1, nearHand: [10, -3], farHand: [-10, -3] }
const WIDE = { nearFoot: 17, farFoot: 6 }
const [WAIT, AIR, HIGH] = [240, 360, 38]
const DOWN = WAIT + AIR
const [FROM, TO] = [44, 92]
const STOOD = moves("_land", [[0, idleHow(0)], [100, { shift: -0.5, lean: 1, down: 2, nearHand: [4, 8], farHand: [-6, 8] }], [200, { shift: -2, lean: 3.5, down: 6, chest: 1, nearHand: [-3, 8], farHand: [-7, 6], nearFoot: 15, farFoot: 7 }], [WAIT, { shift: -2.5, lean: 4, down: 6.5, chest: 1, nearHand: [-4, 8], farHand: [-8, 6], nearFoot: 15, farFoot: 7 }], [WAIT + 40, { shift: 1, lean: 6, nearHand: [10, -4], farHand: [-3, -2], nearFoot: 17, farFoot: 5, farLift: 2 }], [WAIT + 120, { shift: 1, lean: 5, nearHand: [11, -5], farHand: [-6, -4], nearFoot: 19, nearLift: 5, farFoot: 6, farLift: 5 }], [WAIT + 200, { lean: 3, nearHand: [10, -4], farHand: [-9, -3], nearFoot: 18, nearLift: 6, farFoot: 7, farLift: 7 }], [DOWN - 40, { ...FALLING, nearHand: [10, -6], farHand: [-10, -6] }], [DOWN, { ...WIDE, nearHand: [10, -1], farHand: [-10, -1] }], [DOWN + 70, { ...WIDE, down: 6, shift: -2, chest: 1, lean: 3, nearHand: [9, 2], farHand: [-9, 2] }], [DOWN + 160, { ...WIDE, down: 7, shift: -2, chest: 1, lean: 3.5, nearHand: [8, 5], farHand: [-8, 5] }], [DOWN + 300, { ...WIDE, down: 3.5, shift: -1, lean: 1.5, nearHand: [7, 8], farHand: [-7, 8] }], [DOWN + 420, { ...WIDE, down: 1 }], [DOWN + 500, { nearFoot: 16, nearLift: 1.5, farFoot: 6 }], [DOWN + 580, { farFoot: 7, farLift: 1.5 }], [DOWN + 660, {}], [DOWN + 960, {}]])
const across = (t) => FROM + Math.round((TO - FROM) * seg(t, WAIT, DOWN))
const height = (t) => {
  const u = seg(t, WAIT, DOWN)
  return 84 - Math.round(HIGH * 4 * u * (1 - u))
}
const LEAP = (dust) => ({ ...STAGE, tracks: ["room",
  { asset: "_land", x: across, y: height, lag: 40, as: "t", fade: 0.5, show: [DOWN - 80, DOWN] },
  { asset: "_land", x: across, y: height, until: STOOD },
  { asset: "dust_kick", x: FROM - 6, y: 84, at: WAIT }, { asset: dust, x: TO, y: 84, at: DOWN }] })
anim("land_on_floor", LEAP("dust_land"))
anim("puffs_on_floor", LEAP("dust_puffs"))
