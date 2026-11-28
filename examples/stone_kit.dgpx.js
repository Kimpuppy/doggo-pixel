// Shared by the stone examples: a faceted stone, shapes as px sets, flying pieces and the light at a hand. Include after fx_kit.
format(1)
const ROCK_POINTS = [[-25, 5, 1], [-23, -5, 3], [-17, -8, 1], [-15, -16, 3], [-6, -19, 1], [-2, -23, 2], [9, -21, 3], [15, -15, 1], [22, -12, 2], [25, -2, 3], [22, 6, 0], [24, 13, 1], [14, 20, 0], [3, 22, 0], [-8, 20, 0], [-19, 17, 0],
  [-12, -5, 10], [-1, -11, 13], [10, -8, 12], [14, 4, 9], [3, 6, 12], [-8, 9, 9]]
const ROCK_FACES = [[0, 1, 16], [1, 2, 16], [2, 3, 16], [3, 4, 16], [4, 17, 16], [4, 5, 17], [5, 6, 17], [6, 18, 17], [6, 7, 18], [7, 8, 18], [8, 9, 18], [9, 19, 18], [9, 10, 19], [10, 11, 19], [11, 12, 19], [12, 20, 19], [12, 13, 20], [13, 14, 20], [14, 21, 20], [14, 15, 21], [15, 0, 21], [0, 16, 21], [16, 17, 21], [17, 20, 21], [17, 18, 20], [18, 19, 20]]
// Each facet gets the tone of the way it faces, lit from the upper left, in keys light to dark; kept as the stone turns so facets don't flicker
const facetsOf = (points, keys = "JHGBA") => ROCK_FACES.map((f) => {
  const [a, b, c] = f.map((i) => points[i])
  const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
  const light = ((nz > 0 ? 1 : -1) * (-0.5 * nx - 0.7 * ny + 0.5 * nz)) / Math.hypot(nx, ny, nz)
  return { f, key: light > 0.78 ? keys[0] : light > 0.58 ? keys[1] : light > 0.36 ? keys[2] : light > 0.12 ? keys[3] : keys[4] }
})
// Which frame of a list of times starts at a time
const frameOf = (list, at) => {
  let [i, t] = [0, 0]
  while (t < at) t += list[i++]
  return i
}
// A triangle into a set of px, those keep() lets through
function tri(cells, [ax, ay], [bx, by], [cx, cy], key, keep, w = typeof BOX === "undefined" ? 160 : BOX.w, h = typeof BOX === "undefined" ? 96 : BOX.h) {
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  if (Math.abs(area) < 0.01) return
  const sign = area > 0 ? 1 : -1
  const [y0, y1] = [Math.max(0, Math.floor(Math.min(ay, by, cy))), Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)))]
  const [x0, x1] = [Math.max(0, Math.floor(Math.min(ax, bx, cx))), Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)))]
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const w0 = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) * sign
    const w1 = ((cx - bx) * (y - by) - (cy - by) * (x - bx)) * sign
    const w2 = ((ax - cx) * (y - cy) - (ay - cy) * (x - cx)) * sign
    if (w0 >= -0.5 && w1 >= -0.5 && w2 >= -0.5 && (!keep || keep(x, y))) cells.set(y * w + x, key)
  }
}
// The px within r of a set's edge, outside it
const around = (cells, r, each) => {
  for (const where of cells.keys()) {
    const [x, y] = [where % 160, Math.floor(where / 160)]
    if (cells.has(where - 1) && cells.has(where + 1) && cells.has(where - 160) && cells.has(where + 160)) continue
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r + 1 && !cells.has((y + b) * 160 + x + a)) each(x + a, y + b)
  }
}
const put = (pen, cells, recolour) => {
  for (const [where, key] of cells) pen.px(where % 160, Math.floor(where / 160), recolour ?? key)
}
// A rough polygon shaded by which way each part faces: keys for parts facing up, down and across
function chunk(pen, x, y, deg, size, seed, edge = "z", keys = "HBG") {
  const [up, down, across] = keys
  const cells = new Map()
  const points = Array.from({ length: 5 }, (_, k) => {
    const [dx, dy] = dirOf(deg + k * 72 + hash(seed, k) * 34)
    const r = size * (0.62 + 0.38 * hash(seed, k + 9))
    return [x + dx * r, y + dy * r]
  })
  points.forEach((p, k) => {
    const q = points[(k + 1) % 5]
    const facing = ((p[1] + q[1]) / 2 - y) / size
    tri(cells, [x, y], p, q, facing < -0.25 ? up : facing > 0.25 ? down : across)
  })
  if (size >= 2) around(cells, 1, (p, q) => pen.px(p, q, edge))
  put(pen, cells)
}
// Where a piece has got to: it flies, turns, bounces and lies still
function flown(s, age) {
  let [x, y, vx, vy, deg, turn] = [s.x, s.y, s.vx, s.vy, s.deg, s.turn]
  for (let t = 0; t < age; t += 10) {
    x += vx * 0.01
    vy += 5.4
    y += vy * 0.01
    deg += turn * 0.01
    if (y > s.floor) {
      y = s.floor
      vy *= -0.34
      vx *= 0.5
      turn *= 0.4
      if (Math.abs(vy) < 26) [vy, vx, turn] = [0, 0, 0]
    }
  }
  return [x, y, deg]
}
// Light at a hand, wider the harder he holds: keys for its ring, its glow, its rays by the hand and its core
function handGlow(pen, [x, y], t, power, keys = "nVCw") {
  const [ring, glow, ray, core] = keys
  const r = 2 + 2 * power + Math.sin(t / 50)
  for (let a = 0; a < 16; a++) {
    const [dx, dy] = dirOf(a * 22.5)
    pen.px(Math.round(x + dx * r), Math.round(y + dy * r), a % 2 ? ring : glow)
  }
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 2; i < 3 + power * 3; i++) pen.px(x + dx * i, y + dy * i, i < 3 ? ray : glow)
  pen.rect(x - 1, y, 3, 1, core)
  pen.rect(x, y - 1, 1, 3, core)
}
