// A 320x180 night backdrop: a dithered sky drawn as one grid string, a moon, two mountain ranges, hills with pines, and a castle.
// palettes() gives the same drawing at dusk: export or look with palette: "dusk".
format(1)
use("palette.hex")
palettes({ dusk: "dusk.hex" })

const W = 320
const H = 180
// 4x4 ordered dither: a pixel takes the lower color once the band passes its threshold
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
const SKY = [[0, "n"], [44, "B"], [92, "b"]]
const BLEND = 24

function sky(c) {
  const rows = []
  for (let y = 0; y < H; y++) {
    let row = ""
    for (let x = 0; x < W; x++) {
      let key = SKY[0][1]
      for (let i = 1; i < SKY.length; i++) {
        const t = (y - SKY[i][0] + BLEND / 2) / BLEND
        if (t >= 1 || (t > 0 && BAYER[y % 4][x % 4] / 16 < t)) key = SKY[i][1]
      }
      row += key
    }
    rows.push(row)
  }
  c.grid(0, 0, rows.join("\n"))
  const r = c.rng(5)
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(r() * W)
    const y = Math.floor(r() * 70)
    if (Math.abs(x - 250) < 22 && Math.abs(y - 36) < 22) continue
    c.px(x, y, r() < 0.2 ? "m" : "w")
  }
}

/** A ridge as a polygon down to the bottom row: base height, two waves and some jitter. */
function ridge(c, seed, base, a1, f1, a2, f2, key) {
  const r = c.rng(seed)
  const pts = [0, H - 1]
  for (let x = 0; x < W; x += 4) pts.push(x, Math.round(base + Math.sin(x / f1) * a1 + Math.sin(x / f2 + seed) * a2 + r() * 2))
  pts.push(W - 1, pts[pts.length - 1], W - 1, H - 1)
  c.poly(pts, key)
  return (x) => pts[3 + 2 * Math.floor(x / 4)]
}

function pine(c, x, y, h) {
  c.rect(x, y - 2, 1, 3, "K")
  c.poly([x, y - h, x + Math.ceil(h / 3), y - 2, x - Math.ceil(h / 3), y - 2], "d")
}

function castle(c, x, y) {
  c.rect(x, y - 14, 30, 14, "m")
  for (let i = 0; i < 30; i += 4) c.rect(x + i, y - 16, 2, 2, "m")
  for (const tx of [x - 4, x + 28]) {
    c.rect(tx, y - 24, 6, 24, "m")
    c.poly([tx - 1, y - 24, tx + 3, y - 31, tx + 6, y - 24], "R")
  }
  c.rect(x + 12, y - 7, 6, 7, "K")
  for (const [wx, wy] of [[x - 2, y - 18], [x + 30, y - 18], [x + 5, y - 10], [x + 23, y - 10]]) c.px(wx, wy, "y")
}

sprite("backdrop", { w: W, h: H },
  sky,
  (c) => {
    c.circ(250, 36, 13, "m")
    c.circ(255, 32, 11, "n")
    ridge(c, 1, 104, 14, 31, 6, 13, "M")
    ridge(c, 2, 124, 10, 23, 5, 9, "K")
    const hill = ridge(c, 3, 146, 7, 37, 3, 11, "G")
    castle(c, 70, hill(80) + 2)
    const r = c.rng(8)
    for (let x = 6; x < W - 6; x += 9 + Math.floor(r() * 9)) if (x < 60 || x > 110) pine(c, x, hill(x) + 3 + Math.floor(r() * 4), 8 + Math.floor(r() * 6))
    ridge(c, 4, 166, 4, 19, 2, 7, "d")
    for (let x = 0; x < W - 1; x += 5 + Math.floor(r() * 6)) c.line(x, 171 + Math.floor(r() * 4), x + 1, 168 + Math.floor(r() * 3), "G")
  })
