// A fireball. He gathers sparks and a fire in his palm and throws it; a white-hot ball with streaming flames flies across the room shedding embers and smoke,
// and bursts on the other man's chest: flash, floor shake, ring, a lobed fireball cooling into smoke, sparks, bouncing embers, a scorch; he rocks back, white.
format(1)
include("projectile_kit.dgpx.js")
pal({ N: "#5c1a12", A: "#982a12", B: "#d24814", F: "#f2822a", H: "#ffb83e", O: "#ffe486", T: "#fffae6" }) // the fire, dark to light
pal({ t: "#6d6880", u: "#8c88a0", v: "#aca8c0" }) // the smoke's steps, as its picture looks alone
pal(LIGHT_KEYS) // the light's steps

const FLY = 360
// he flashes white, then the fire's light is on him
const { HIT, handAt, flightAt, play } = shot(FLY, ["T", null])
// SHOT_GATHER and FORMED come from the kit
const GROUND = 85
const FIRE = "NABFHOT"
// heat to key: a value past each mark is one key hotter
const HEAT = [0.08, 0.16, 0.28, 0.46, 0.68, 0.94, 1.24]
const keyOf = (h) => {
  let n = 0
  while (n < 7 && h > HEAT[n]) n++
  return n ? FIRE[n - 1] : ""
}
// his palm (palmPoint) and the flight are the kit's
const grownAt = (t) => seg(t, SHOT_GATHER, FORMED) ** 0.8
const AT = flightAt(HIT) // where it bursts
const END = HIT + 2440

{
  // A ball of fire of radius r: white-hot in the middle, cooling outward, flames streaming `tail` radii back along [wx, wy], narrowing into tongues, curling up `bend` of its length at the end
  function flameBall(pen, cx, cy, r, t, wx, wy, tail, bend) {
    const reach = r * (1 + tail)
    const [ux, uy] = -wx <= 0 ? [wy, -wx] : [-wy, wx]
    const lift = bend * reach
    const lo = Math.floor(Math.min(cx - r, cx + wx * reach) - 2)
    const hi = Math.ceil(Math.max(cx + r, cx + wx * reach) + 2)
    const top = Math.floor(Math.min(cy - r, cy + wy * reach) - 2 - lift)
    const bottom = Math.ceil(Math.max(cy + r, cy + wy * reach) + 2)
    // worked out first and drawn after, so a dark scrap of broken-off flame is left out
    const keys = new Map()
    for (let y = top; y <= bottom; y++) {
      for (let x = lo; x <= hi; x++) {
        const dx = x - cx
        const dy = y - cy
        const back = Math.max(0, dx * wx + dy * wy)
        const share = Math.min(1, back / reach)
        const side = Math.abs(dx * ux + dy * uy - lift * share * share)
        const d = back > 0 ? Math.sqrt((back / (1 + tail)) ** 2 + (side / (1 - 0.6 * share)) ** 2) / r : Math.sqrt(dx * dx + dy * dy) / r
        const tongue = smooth(back * 0.45 - t * 0.03, side * 0.7 + 3, 31) - 0.5
        const key = keyOf(1.35 * (1 - d) + tongue * (0.25 + 0.9 * share))
        if (key) keys.set((y + 64) * 1024 + x + 64, key)
      }
    }
    const hot = (x, y) => {
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if ("FHOT".includes(keys.get((y + b + 64) * 1024 + x + a + 64) || ".")) return true
      return false
    }
    for (const [id, key] of keys) {
      const [x, y] = [(id % 1024) - 64, Math.floor(id / 1024) - 64]
      if ((key === "N" || key === "A" || key === "B") && !hot(x, y)) continue
      pen.px(x, y, key)
    }
  }
  const cooling = (share) => FIRE[Math.max(0, 6 - Math.floor(share * 7))]

  // Sparks drawn in to his palm as it gathers, burning hotter as they near
  const DRAWN_IN = Array.from({ length: 16 }, (_, i) => ({ a: 2 * Math.PI * hash(i, 60) + 0.5 * hash(i, 61), born: SHOT_GATHER + 40 + (FORMED - SHOT_GATHER - 220) * ((i + 0.6 * hash(i, 62)) / 16), far: 8 + 4 * hash(i, 63), turn: (hash(i, 64) < 0.5 ? -1 : 1) * (0.8 + 0.6 * hash(i, 65)) }))
  // Licks of flame out of it all round as it becomes whole, two frames
  const FLARE = Array.from({ length: 10 }, (_, i) => ({ a: 2 * Math.PI * ((i + 0.4 * hash(i, 66)) / 10), long: 3 + 3 * hash(i, 67) }))
  // Embers it sheds along its flight, rising, drifting back and cooling
  const SHED = Array.from({ length: 18 }, (_, i) => ({ born: LAUNCH + 60 + (FLY - 60) * ((i + hash(i, 70)) / 18), dx: -2 + 4 * hash(i, 71), dy: -3 + 6 * hash(i, 72), rise: 0.012 + 0.02 * hash(i, 74), drift: 0.004 + 0.012 * hash(i, 75), life: 260 + 320 * hash(i, 73), long: hash(i, 76) < 0.4 }))
  // The flash off his hand as it leaves, fanned forward
  const MUZZLE = Array.from({ length: 9 }, (_, i) => ({ a: -1.1 + 2.2 * (i / 8) + 0.2 * hash(i, 81), long: 4 + 4 * hash(i, 82) }))
  const DIR = (() => {
    const [a, b] = [flightAt(LAUNCH), flightAt(HIT)]
    const n = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [(b[0] - a[0]) / n, (b[1] - a[1]) / n]
  })()
  const HELD_R = 6
  const LEAVING_R = 6.4
  const FLYING_R = 6.5

  // What gathers and flies
  fx("fire_fx", { ...BOX, ms: times((HIT + 600) / SHOT_STEP, SHOT_STEP) }, (c) => {
    const t = c.t
    const pen = canvas()
    if (t >= SHOT_GATHER && t < LAUNCH && palmPoint(c, t)) {
      const [px, py] = palmPoint(c, t)
      for (const s of DRAWN_IN) {
        const u = (t - s.born) / 180
        if (u < 0 || u >= 1) continue
        const at = (v) => [px + Math.cos(s.a + s.turn * v) * s.far * (1 - v) ** 1.3, py + Math.sin(s.a + s.turn * v) * s.far * (1 - v) ** 1.3 * 0.85]
        const cells = along([at(Math.max(0, u - 0.14)), at(u)])
        cells.forEach(([x, y], k) => pen.px(x, y, k === cells.length - 1 ? (u > 0.5 ? "O" : "H") : "F"))
      }
      // the fire in his hand: flames rise while his hand is still and stream back as it swings
      const [qx, qy] = palmPoint(c, t - SHOT_STEP)
      const [vx, vy] = [px - qx, py - qy]
      const speed = Math.hypot(vx, vy)
      const k = Math.min(1, speed / 5)
      const wx = speed > 0.5 ? (-vx / speed) * k : 0
      const wy = (speed > 0.5 ? (-vy / speed) * k : 0) - (1 - k)
      const n = Math.hypot(wx, wy)
      // whole: it flares and swells a step for two frames, then throbs while he holds it
      const since = t - FORMED
      const swell = since < 0 ? 0 : since < 40 ? 1.4 : since < 80 ? 0.7 : 0.35 * Math.sin(since / 55) ** 2
      // flames stream back only a little as his hand thrusts it out
      flameBall(pen, px, py, 1 + (HELD_R - 1) * grownAt(t) + swell, t, wx / n, wy / n, 0.4 + 0.8 * k, 0)
      if (since >= 0 && since < 80) {
        const u = since / 80
        for (const f of FLARE) {
          const from = HELD_R + 2 + 2 * u
          for (let d = from; d < from + f.long * (1 - 0.4 * u); d++) pen.px(Math.round(px + Math.cos(f.a) * d), Math.round(py + Math.sin(f.a) * d * 0.9), d - from < 1.5 ? (u < 0.5 ? "T" : "O") : u < 0.5 ? "H" : "F")
        }
      }
    }
    if (t >= LAUNCH && t < LAUNCH + 80 && palmPoint(c, LAUNCH)) {
      const [px, py] = palmPoint(c, LAUNCH)
      const u = (t - LAUNCH) / 80
      for (const m of MUZZLE) {
        for (let s = 2; s < m.long * (0.6 + u); s++) pen.px(Math.round(px + 3 + Math.cos(m.a) * s * (1 + u)), Math.round(py + Math.sin(m.a) * s), s < 4 ? "O" : u < 0.5 ? "H" : "F")
      }
    }
    for (const e of SHED) {
      const age = t - e.born
      if (age < 0 || age >= e.life) continue
      const [x0, y0] = flightAt(e.born)
      const [x, y] = [Math.round(x0 - 6 + e.dx - age * e.drift), Math.round(y0 + e.dy - age * e.rise)]
      const key = cooling(0.25 + 0.75 * age / e.life)
      pen.px(x, y, key)
      if (e.long && age < e.life / 2) pen.px(x + 1, y + 1, FIRE[Math.max(0, FIRE.indexOf(key) - 1)])
    }
    // in flight: it grows from its size in his hand to half again his head's size, its tail streaming straight back and growing as it goes
    if (t >= LAUNCH && t < HIT) {
      const [x, y] = flightAt(t)
      const gone = t - LAUNCH
      const r = LEAVING_R + (FLYING_R - LEAVING_R) * out(gone / 80)
      const room = (x - handAt(LAUNCH)[0] - r - 2) / r
      flameBall(pen, x, y, r, t, -DIR[0], -DIR[1], Math.max(0.3, Math.min(0.4 + 2 * out(gone / 200), room)), 0.14)
    }
    pen.done(c)
  })
  // Smoke along its flight: soft lumps running together into a trail that rises, swells and thins
  const PUFFS = Array.from({ length: 14 }, (_, i) => ({ born: LAUNCH + 40 + (FLY - 40) * ((i + 0.5 * hash(i, 90)) / 14), life: 460 + 220 * hash(i, 91), seed: 92 + i }))
  fx("fire_trail", { ...BOX, ms: times((HIT + 760) / SHOT_STEP, SHOT_STEP) }, (c) => {
    const pen = canvas()
    for (const p of PUFFS) {
      const age = c.t - p.born
      if (age < 0 || age >= p.life) continue
      const share = age / p.life
      const [x0, y0] = flightAt(p.born)
      const [cx, cy, r] = [x0 - 9, y0 - 2 - 10 * out(share), 3 + 4 * out(share)]
      const thick = 0.8 * (1 - share) * seg01(age / 80)
      for (let y = Math.floor(cy - r * 1.5); y <= cy + r * 1.5; y++) {
        for (let x = Math.floor(cx - r * 1.5); x <= cx + r * 1.5; x++) {
          const s = Math.hypot(x - cx, y - cy) / r
          const v = thick * (1.1 - s * s + 1.6 * (smooth(x * 0.35, y * 0.35 + age * 0.004, p.seed) - 0.5))
          if (v > 0.75) pen.px(x, y, "v")
          else if (v > 0.45) pen.px(x, y, "u")
          else if (v > 0.2) pen.px(x, y, "t")
        }
      }
    }
    pen.done(c)
  })
}

{
  // The burst: lobes in a space that swells with it, each cooling at its own time, outer ones first, rising into smoke in the veil's keys; read by index (arrays taken apart into names are slow in the sandbox)
  const CELLS = new Map()
  function lobeAt(x, y, seed) {
    const i = Math.floor(x)
    const j = Math.floor(y)
    const id = (i + 64) * 4096 + j + 64 + seed * 16777216
    let ps = CELLS.get(id)
    if (!ps) {
      ps = []
      for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) ps.push(cellPoint(a, b, seed))
      CELLS.set(id, ps)
    }
    let near = 9
    let fate = 0
    for (let k = 0; k < 9; k++) {
      const p = ps[k]
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y)
      if (d < near) {
        near = d
        fate = p[2]
      }
    }
    return [Math.max(0, 1 - Math.sqrt(near) * 1.25), fate]
  }
  const SMOKE_MS = 2400
  const LOBE_MS = 840
  // its middle sits a little behind him; it reaches further forward and up than back and down
  const CENTRE = [AT[0] + 2, AT[1] - 1]
  // drawn in two assets, the first BLAST_SPLIT ms and the rest, so neither goes over the slow-build mark
  const BLAST_SPLIT = 1200
  function blastAt(c, t) {
    // its first two frames: the ball pressed flat against him and spreading, white-hot in an orange rim
    if (t < 80) {
      const [rx, ry] = [7 + t / 8, 5 + t / 20]
      const [cx, cy] = [AT[0] + 1 + t / 40, AT[1]]
      const rows = []
      for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) {
        let row = ""
        for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
          const d = Math.hypot((x - cx) / rx, (y - cy) / ry) + (smooth(x * 0.5, y * 0.5, 41) - 0.5) * 0.25
          row += d < 0.5 ? "T" : d < 0.72 ? "O" : d < 0.88 ? "H" : d < 1 ? "F" : "."
        }
        rows.push(row)
      }
      c.grid(Math.floor(cx - rx - 1), Math.floor(cy - ry - 1), rows.join("\n"))
      return
    }
    // then it swells in steps, as big as stays inside the room on the side it reaches to
    const ball = 10 + 13 * out((t - 40) / 340) + 0.004 * t
    const middle = CENTRE[1] - 8 * (t / 1000)
    // not so hot that its middle is all white: its lobes show in orange
    const height = 2.2 * Math.exp(-t / 360)
    const puff = 8 + 22 * out(t / SMOKE_MS)
    // it rises no higher than the room, thinning away a few frames before its end
    const risen = Math.min(1, t / SMOKE_MS)
    const puffMiddle = AT[1] - 6 - 38 * (0.5 * (1 - (1 - risen) ** 2) + 0.5 * risen)
    const smokeX = CENTRE[0] - 8 * risen
    const thick = seg(t, 100, 380) * (1 - seg(t, SMOKE_MS * 0.4, SMOKE_MS * 0.93))
    // how far out anything can be drawn: fire while a lobe can last (LOBE_MS * 1.45 * 1.15 ms), smoke where thick enough to pass its first test
    const fireReach = t < LOBE_MS * 1.45 * 1.15 + 1 ? ball * 1.9 : 0
    const smokeReach = thick > 0.2 / 2.05 ? puff * Math.min(1.6, Math.sqrt(2.05 - 0.2 / thick)) : 0
    const [x0, x1] = [Math.max(0, Math.floor(Math.min(CENTRE[0] - fireReach, smokeX - smokeReach)) - 1), Math.min(159, Math.ceil(Math.max(CENTRE[0] + fireReach, smokeX + smokeReach)) + 1)]
    const y0 = Math.max(0, Math.floor(Math.min(middle - fireReach, puffMiddle - smokeReach)) - 1)
    // lumpy outline: how far out it reaches at each of 96 angles
    const BINS = 96
    const bumps = Array.from({ length: BINS }, (_, i) => 0.82 + 0.3 * smooth(((i / BINS) * 2 * Math.PI - Math.PI) * 2.2 + 50, t * 0.0015, 7))
    const rows = []
    for (let y = y0; y <= GROUND; y++) {
      let row = ""
      // smoke lumps are worked out every other px and held for the next: they are soft, which halves the work
      let lump = 0
      for (let x = x0; x <= x1; x++) {
        const dx = x - CENTRE[0]
        const ex = dx / (dx > 0 ? 1.1 : 0.95)
        const fy = (y - middle) / (y < middle ? 1.12 : 1.05)
        const far = Math.sqrt(ex * ex + fy * fy) / ball
        const s = far < 1.83 ? far / bumps[Math.min(BINS - 1, Math.floor(((Math.atan2(fy, ex) + Math.PI) / (2 * Math.PI)) * BINS))] : 9
        let key = ""
        if (s < 1.5 && height > 0.02 && fireReach && t < LOBE_MS * 1.45 * (1.15 - 0.45 * Math.min(1, s))) {
          const big = lobeAt((dx / ball) * 2.6 + 20, (fy / ball) * 2.6 + 20 + t * 0.0006, 1)
          const lasts = LOBE_MS * (0.55 + 0.9 * big[1]) * (1.15 - 0.45 * Math.min(1, s))
          if (t < lasts) {
            const small = lobeAt((dx / ball) * 7.8 + 20, (fy / ball) * 7.8 + 20 + t * 0.001, 4)[0]
            key = keyOf((1 - (t / lasts) ** 3) * (height * (1 - s * s) * (0.35 + 0.85 * big[0]) + 0.95 * (0.62 * big[0] + 0.38 * small - 0.32)))
            // a lobe that has cooled to dark red turns to smoke, so no dark red lies on him
            if ((key === "N" || key === "A") && t > 320) key = key === "A" ? "u" : "t"
          }
        }
        if (!key && thick > 0) {
          const sy = y - puffMiddle
          const sx = x - smokeX
          const ss = Math.sqrt(sx * sx + sy * sy) / puff
          if (ss < 1.6 && thick * (2.05 - ss * ss) > 0.2) {
            if ((x & 1) === 0 || lump === 0) lump = 0.65 * smooth((sx / puff) * 1.7 + 40, (sy / puff) * 1.7 + 40 + t * 0.0009, 2) + 0.35 * smooth((sx / puff) * 4.2 + 40, (sy / puff) * 4.2 + 40 + t * 0.0018, 3)
            // thickest step only near its middle, so no dark spots stand in it like eyes
            const v = thick * (1.1 - ss * ss + 1.6 * (lump - 0.5))
            key = v > 0.95 ? "v" : v > 0.5 ? "u" : v > 0.2 ? "t" : ""
          }
        }
        row += key || "."
      }
      rows.push(row)
    }
    c.grid(x0, y0, rows.join("\n"))
  }
  fx("fire_blast", { ...BOX, ms: times(BLAST_SPLIT / SHOT_STEP + 1, SHOT_STEP) }, (c) => {
    if (c.t < BLAST_SPLIT) blastAt(c, c.t)
  })
  fx("fire_blast_late", { ...BOX, ms: times((SMOKE_MS - BLAST_SPLIT) / SHOT_STEP, SHOT_STEP) }, (c) => blastAt(c, c.t + BLAST_SPLIT))
  const SMOKE = { mix: "#211b26", steps: { t: 0.2, u: 0.4, v: 0.58 } }
  // the trail's smoke is thinner than the burst's
  const TRAIL = { mix: "#2a2430", steps: { t: 0.12, u: 0.22, v: 0.32 } }

  // Sparks streaking out past its edge, more up and forward; embers that fall and bounce on the floor, bright for most of their life
  fx("fire_sparks", { ...BOX, ms: times(1800 / SHOT_STEP, SHOT_STEP) },
    burst({ seed: 51, n: 16, from: AT, spread: [3, 3], angle: [-175, -70], speed: [130, 210], drag: 3.2, gravity: 90, life: [280, 600], draw: "streak", keys: "TTOHFB" }),
    burst({ seed: 53, n: 8, from: AT, spread: [3, 3], angle: [-70, -10], speed: [70, 115], drag: 3.2, gravity: 90, life: [240, 520], draw: "streak", keys: "TTOHFB" }),
    burst({ seed: 52, n: 16, from: AT, spread: [5, 5], angle: [-170, -55], speed: [25, 80], drag: 1.2, gravity: 120, floor: GROUND, bounce: 0.3, sway: 2, life: [800, 1700], draw: "dot", keys: "OOHHFB" }))

  // A ring of heat running out over the floor under him, broken and two px deep at the front, cooling and breaking up; it carries the freeze and shake
  fx("fire_shock", { ...BOX, ms: times(360 / SHOT_STEP, SHOT_STEP), hits: [{ frame: 0, freeze: 40, shake: { amp: 3, ms: 260 } }] }, (c) => {
    const pen = canvas()
    const u = seg(c.t, 0, 320)
    const rx = 6 + 24 * out(u)
    const ry = Math.max(1, rx * 0.22)
    const key = u < 0.3 ? "O" : u < 0.6 ? "F" : "B"
    const n = Math.round(rx * 6)
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n
      if (smooth(a * 3 + 11, c.t / 120, 17) < 0.25 + 0.9 * u) continue
      const [x, y] = [Math.round(AT[0] + rx * Math.cos(a)), Math.round(GROUND + 1 + ry * Math.sin(a))]
      pen.px(x, y, key)
      if (Math.sin(a) > 0.3) pen.px(x, y + 1, u < 0.3 ? "H" : "B")
    }
    pen.done(c)
  })

  // The floor under him: a scorch spreading out with the ring and fading at its own place in each px, in the smoke's keys
  const SCORCH_MS = 2400
  fx("fire_scorch", { ...BOX, ms: times(SCORCH_MS / SHOT_STEP, SHOT_STEP) }, (c) => {
    const pen = canvas()
    const rx = 4 + 12 * out(c.t / 200)
    // solid while it lies there; it goes at its own place in each px only at the end
    const fade = seg(c.t, 1400, SCORCH_MS)
    for (let y = GROUND - 2; y <= GROUND + 4; y++) {
      for (let x = Math.floor(AT[0] - rx); x <= AT[0] + rx; x++) {
        const d = Math.hypot((x - AT[0]) / rx, (y - GROUND - 1) / (rx * 0.22))
        if (d > 1 || ditherAt(x, y) < fade) continue
        pen.px(x, y, d < 0.7 ? "v" : "u")
      }
    }
    pen.done(c)
  })
  // Light: his palm brightening as it gathers, a flash as it leaves, the ball lighting the room and floor as it flies, then a fast-dying room flash and the fire's glow where it bursts;
  // the burst light stays in one place at one reach and only its power changes: its falloff is worked out once, in a table
  const BURST_LIGHT = [AT[0], AT[1] - 4, 1, 100]
  let burstFall = null
  function burstFallAt(x, y) {
    if (!burstFall) {
      burstFall = []
      for (let yy = 0; yy < 96; yy++) {
        for (let xx = 0; xx < 160; xx++) {
          const dx = xx - BURST_LIGHT[0]
          const dy = (yy - BURST_LIGHT[1]) * 1.1
          const d = Math.sqrt(dx * dx + dy * dy) / BURST_LIGHT[3]
          burstFall.push(d >= 1 ? 0 : (1 - d) ** 1.4)
        }
      }
    }
    return burstFall[y * 160 + x]
  }
  function lightAt(c, t) {
    const flicker = 0.9 + 0.1 * Math.sin(t / 23) * Math.sin(t / 41)
    let light = null
    // it grows with the fire in his hand up to its flight size
    if (t >= SHOT_GATHER && t < LAUNCH) light = palmPoint(c, t) && [...palmPoint(c, t), (0.08 + 0.36 * grownAt(t)) * flicker + (t >= FORMED ? 0.3 * Math.exp(-(t - FORMED) / 70) : 0), 20 + 20 * grownAt(t)]
    else if (t >= LAUNCH && t < LAUNCH + 80) light = palmPoint(c, LAUNCH) && [...palmPoint(c, LAUNCH), 0.5, 44]
    else if (t >= LAUNCH + 80 && t < HIT) light = [...flightAt(t), 0.44 * flicker, 44]
    else if (t >= HIT) {
      const a = t - HIT
      const power = (0.95 * Math.exp(-a / 110) + 0.55 * Math.exp(-a / 640)) * (1 - seg(a, 1000, 1700))
      if (power > 0.02) {
        c.lights([[BURST_LIGHT[0], BURST_LIGHT[1], power, BURST_LIGHT[3]]], { ...LIGHT_STEPS, band: 0.14, falloff: 1.4, squash: 1.1 })
        return
      }
    }
    if (!light) return
    c.lights([light], { ...LIGHT_STEPS, band: 0.14, falloff: 1.4, squash: 1.1 })
  }
  // from 600 ms after it bursts, a frame of light lasts 80 ms: it halves the work there
  fx("fire_light", { ...BOX, ms: [...times((HIT + 600) / SHOT_STEP, SHOT_STEP), ...times((END - HIT - 600) / 80, 80)] }, (c) => lightAt(c, c.t))
  const LIGHT = { ...lightOf("#ffb070"), by: { fbl: { gain: 2.2, add: 0.5, from: 0.12 }, S: { gain: 0.6 }, M: { gain: 1.6, add: 0.3, from: 0.3 }, k: { gain: 0.25 }, [FIRE]: { gain: 0 } } }

  play("fireball", [{ asset: "fire_light", ...SPOT, veil: LIGHT }, { asset: "fire_trail", ...SPOT, veil: TRAIL }, { asset: "fire_fx", ...SPOT },
    { asset: "fire_blast", ...SPOT, at: HIT, veil: SMOKE }, { asset: "fire_blast_late", ...SPOT, at: HIT + BLAST_SPLIT, veil: SMOKE }, { asset: "fire_sparks", ...SPOT, at: HIT }], { under: [{ asset: "fire_scorch", ...SPOT, at: HIT, veil: SMOKE }, { asset: "fire_shock", ...SPOT, at: HIT }], end: END })
}
