// A firework: a tube's fuse burns down, a rocket climbs and bursts over the room into a round shell of stars round a hot core;
// the burst lights the room and leaves a haze of smoke. No one is in the room.
format(1)
include("stickman.dgpx.js") // the room
include("fx_kit.dgpx.js")
pal({ q: "#5d7a94", r: "#3e5670", p: "#9cb6c8", n: "#a08c64" }) // the tube: its body, shade and rim, and its fuse
pal({ R: "#6e2a12", O: "#b04a18", G: "#e8862a", Y: "#ffc44a", P: "#ffeaa8", W: "#fffdf0" }) // the sparks, cool to hot
pal({ x: "#57506e", y: "#6b6484", z: "#7f789a" }) // the smoke's steps, as its picture looks alone
pal(LIGHT_KEYS) // the light's steps

// ---- The scene
const [FUSE_ON, LAUNCH, RISE] = [560, 1120, 480] // the fuse catches; it burns down; the rocket climbs
const BURST = LAUNCH + RISE
const MOUTH = [76, 72] // the tube's mouth, a little left of the middle, as the rocket climbs a little to the right
// where it bursts: high, and near the middle of the room
const C = [86, 34]

// The tube, and its fuse burning down from the tip, a frame each time it gets shorter; big enough to read as a tube, with a band
// round it
const TUBE = [".kkkkkkk.", "kpkkkkkpk", "kpppppppk", "kqqqqqqrk", "kqqqqqqrk", "kOOOOOOrk", "kqqqqqqrk", "kqqqqqqrk", "kpppppprk", "kqqqqqqrk", "kqqqqqqrk", "kqqqqqqrk", "kkkkkkkkk"]
const FUSE = along([[-13, 1], [-12, 3], [-10, 5], [-8, 7], [-5, 8]].map(([x, y]) => [MOUTH[0] + x, MOUTH[1] + y])).filter((p, i, all) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1])
const FUSE_MS = LAUNCH - FUSE_ON
const burnt = (t) => (t < FUSE_ON ? 0 : Math.min(FUSE.length, Math.floor(((t - FUSE_ON) / FUSE_MS) * FUSE.length)))
const TUBE_FRAMES = []
for (let t = 0; t <= LAUNCH; t += 40) {
  const gone = burnt(t)
  const last = TUBE_FRAMES[TUBE_FRAMES.length - 1]
  if (last && last.gone === gone) last.ms += 40
  else TUBE_FRAMES.push({ gone, ms: 40 })
}
anim("tube", { ...BOX, loop: false }, ...TUBE_FRAMES.map(({ gone, ms }) => frame({ ms }, (c) => {
  for (let i = gone; i < FUSE.length; i++) c.px(FUSE[i][0], FUSE[i][1], "n")
  TUBE.forEach((row, y) => [...row].forEach((key, x) => {
    if (key !== ".") c.px(MOUTH[0] - 4 + x, MOUTH[1] + y, key)
  }))
})))

// The fuse burning: a hot point with a flicker round it, throwing up sparks that fall as they cool; it dims as it goes into the
// tube
const fuseAt = (ms) => FUSE[Math.min(FUSE.length - 1, Math.floor((ms / FUSE_MS) * FUSE.length))]
fx("fuse_fx", { ...BOX, ms: times(FUSE_MS / 40, 40) }, (c) => {
  const t = c.t
  const pen = canvas()
  for (let b = 0; b < FUSE_MS - 240; b += 20) {
    const j = b / 20
    const age = t - b
    const life = 100 + 120 * hash(j, 3)
    if (age < 0 || age >= life) continue
    const from = fuseAt(b)
    const [ux, uy] = dirOf(-160 + 140 * hash(j, 1))
    const speed = 25 + 35 * hash(j, 2)
    const s = age / 1000
    const share = age / life
    pen.px(Math.round(from[0] + ux * speed * s), Math.round(from[1] + uy * speed * s + 80 * s * s), share < 0.35 ? "Y" : share < 0.7 ? "G" : "O")
  }
  const [x, y] = fuseAt(t)
  const late = t >= FUSE_MS - 80
  if (!late) for (const [dx, dy] of c.frame % 2 ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]]) pen.px(x + dx, y + dy, c.frame % 2 ? "Y" : "P")
  pen.px(x, y, late ? "G" : "W")
  pen.done(c)
})

// The rocket: a hot head on a short streak, slowing as it climbs, shedding sparks; it leaves the tube with a flash
const rocketAt = (t) => {
  const up = 1 - (1 - seg01(t / RISE)) ** 2
  return [MOUTH[0] + (C[0] - MOUTH[0]) * up, MOUTH[1] - 1 + (C[1] - MOUTH[1] + 1) * up]
}
const cooling = (share) => (share < 0.15 ? "P" : share < 0.4 ? "Y" : share < 0.65 ? "G" : share < 0.85 ? "O" : "R")
fx("rocket_fx", { ...BOX, ms: times((RISE + 480) / 40, 40) },
  burst({ seed: 61, n: 9, from: [MOUTH[0], MOUTH[1] - 1], spread: [1, 0], angle: [-125, -55], speed: [50, 130], drag: 4, gravity: 140, life: [100, 260], draw: "streak", keys: "WPYG", fade: 0.6 }),
  (c) => {
    const t = c.t
    const pen = canvas()
    for (let b = 0; b < RISE - 20; b += 8) {
      const j = b / 8
      const age = t - b
      const life = 220 + 260 * hash(j, 13)
      if (age < 0 || age >= life) continue
      const share = age / life
      if (share > 0.6 && hash(j, Math.floor(t / 40)) < 0.3) continue
      const from = rocketAt(b)
      const s = age / 1000
      pen.px(Math.round(from[0] + (hash(j, 11) - 0.5) * 2 + (hash(j, 12) - 0.5) * 30 * s), Math.round(from[1] + (10 + 30 * hash(j, 14)) * s + 35 * s * s), cooling(share))
    }
    if (t < RISE) {
      const head = rocketAt(t)
      const tail = rocketAt(Math.max(0, t - 40))
      const cells = along([tail, head])
      cells.forEach(([x, y], i) => pen.px(x, y, i < cells.length / 3 ? "G" : i < (cells.length * 2) / 3 ? "Y" : "P"))
      pen.px(Math.round(head[0]), Math.round(head[1]), "W")
    }
    if (t < 40) pen.rect(MOUTH[0] - 1, MOUTH[1] - 2, 3, 2, "W")
    else if (t < 80) pen.rect(MOUTH[0], MOUTH[1] - 1, 1, 1, "P")
    pen.done(c)
  })

// The shell: stars leave on a sphere seen flat, slow in the air and sink at a set speed; the last stretch of path is a trail;
// late they glitter, half end in a crackle; a hotter inner shell and a core flash
const RANK = "ROGYPW"
function shellOf(n, reach, lives, seed) {
  const stars = []
  for (let i = 0; i < n; i++) {
    const z = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - z * z)
    const a = i * 2.39996 + seed
    stars.push({ dx: r * Math.cos(a), dy: r * Math.sin(a), reach: reach * (0.92 + 0.14 * hash(i, seed * 10 + 7)), life: lives[0] + (lives[1] - lives[0]) * hash(i, seed * 10 + 8), id: i + seed * 100 })
  }
  return stars
}
const OUTER = shellOf(72, 32, [1300, 1700], 1)
const INNER = shellOf(28, 16, [600, 820], 2)
const SINK = 24 // px a second it comes to falling at
const OUTER_TAU = 0.16 // s: how soon the air holds the outer stars
const starAt = (s, tau, ms) => {
  const a = ms / 1000
  const e = 1 - Math.exp(-a / tau)
  return [C[0] + s.dx * s.reach * e, C[1] + s.dy * s.reach * e + SINK * (a - tau * e)]
}
const OUTER_RANKS = [[0.06, 5], [0.22, 4], [0.6, 3], [0.82, 2], [0.94, 1], [1, 0]]
const INNER_RANKS = [[0.2, 5], [0.5, 4], [0.8, 3], [1, 2]]
const rankAt = (ranks, share) => ranks.find(([until]) => share < until)[1]
const CRACKLE_MS = 200
const SHELL_MS = 1720 + CRACKLE_MS + 40

fx("shell_fx", { ...BOX, ms: times(SHELL_MS / 40, 40) }, (c) => {
  const t = c.t
  // the hotter key wins where two meet
  const pen = ranked()
  // not past the floor's edge, so that no star falls through the floor
  const put = (x, y, rank) => {
    if (rank >= 0 && y <= 78) pen.put(x, y, RANK[rank], rank)
  }
  const draw = (stars, tau, ranks, trailMs) => {
    for (const s of stars) {
      const share = t / s.life
      if (share >= 1) continue
      let head = rankAt(ranks, share)
      if (share > 0.62) {
        const blink = hash(s.id, Math.floor(t / 40))
        if (blink < 0.4) continue
        if (blink > 0.86) head = 4
      } else {
        let prev = starAt(s, tau, t)
        for (let back = 10; back <= trailMs && t - back >= 0; back += 10) {
          const p = starAt(s, tau, t - back)
          for (const [x, y] of along([prev, p])) put(x, y, head - (back <= trailMs / 2 ? 1 : 2))
          prev = p
        }
      }
      const [x, y] = starAt(s, tau, t)
      put(Math.round(x), Math.round(y), head)
    }
  }
  // the core
  if (t < 160) {
    const r = t < 40 ? 8 : t < 80 ? 6 : t < 120 ? 3.5 : 1.5
    for (let dy = -9; dy <= 9; dy++) {
      for (let dx = -9; dx <= 9; dx++) {
        const d = Math.hypot(dx, dy)
        if (d <= r - 2) put(C[0] + dx, C[1] + dy, t < 40 ? 5 : 4)
        else if (d <= r && (dx + dy) % 2 === 0) put(C[0] + dx, C[1] + dy, t < 40 ? 4 : 3)
      }
    }
  }
  draw(OUTER, OUTER_TAU, OUTER_RANKS, 140)
  draw(INNER, 0.14, INNER_RANKS, 80)
  // the crackle where half the outer stars end
  for (const s of OUTER) {
    if (s.id % 2) continue
    const after = t - s.life
    if (after < 0 || after >= CRACKLE_MS) continue
    const [x, y] = starAt(s, OUTER_TAU, s.life).map(Math.round)
    if (after < 40) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + dx, y + dy, 4)
      put(x, y, 5)
      continue
    }
    const far = 1 + 3 * out(after / CRACKLE_MS)
    const rank = after < 100 ? 4 : after < 160 ? 3 : 2
    for (let k = 0; k < 4; k++) {
      const [ux, uy] = dirOf(k * 90 + 45 + s.id * 17)
      put(Math.round(x + ux * far), Math.round(y + uy * far), rank)
    }
  }
  pen.done(c)
})

// Smoke: puffs out of the tube, a thin line where the rocket climbed, and a spreading haze where it burst; a frame every 80 ms
const SMOKE_MS = RISE + 2640
fx("smoke_fx", { ...BOX, ms: times(SMOKE_MS / 80, 80) },
  burst({ seed: 71, n: 6, from: [MOUTH[0], MOUTH[1] - 1], spread: [2, 1], angle: [-130, -50], speed: [15, 40], drag: 2.5, gravity: -8, life: [500, 900], draw: "puff", size: [1, 3], keys: "zyx", fade: 0.5 }),
  (c) => {
    const t = c.t
    const pen = canvas()
    for (let b = 40; b < RISE; b += 40) {
      const age = t - b
      const life = 700 + 300 * hash(b, 21)
      if (age < 0 || age >= life) continue
      const share = age / life
      const [x, y] = rocketAt(b)
      const r = 0.5 + 1.5 * out(share)
      const key = share < 0.35 ? "y" : "x"
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.hypot(dx, dy) <= r) pen.px(Math.round(x + dx + 3 * share), Math.round(y + dy - 4 * share), key)
    }
    const dt = t - RISE
    if (dt >= 0) {
      const spread = 8 + 26 * out(dt / 2200)
      const [mx, my] = [C[0] + (4 * dt) / 1000, C[1] + (6 * dt) / 1000]
      const thick = 0.85 * seg(dt, 200, 700) * (1 - seg(dt, 1200, 2500))
      if (thick > 0) {
        const reach = Math.ceil(spread * 1.4)
        for (let y = Math.max(0, Math.floor(my - reach)); y <= Math.min(95, my + reach); y++) {
          for (let x = Math.max(0, Math.floor(mx - reach)); x <= Math.min(159, mx + reach); x++) {
            const d = Math.hypot(x - mx, y - my) / spread
            if (d > 1.4) continue
            const v = thick * (1 - d * d + 0.9 * (smooth((x - mx) / 7 + 30, (y - my) / 7 + 30 + dt * 0.0004, 5) - 0.5)) - ((ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.16
            if (v > 0.6) pen.px(x, y, "z")
            else if (v > 0.38) pen.px(x, y, "y")
            else if (v > 0.18) pen.px(x, y, "x")
          }
        }
      }
    }
    pen.done(c)
  })
const SMOKE = { mix: "#8a83a2", steps: { x: 0.08, y: 0.15, z: 0.22 } }

// Light: the fuse's flicker, a flash at the mouth, the rocket's head, then the burst over the whole room: a flash that dies fast
// and a glow that lasts
const END_LIGHT = BURST + 2160
function lightsAt(t) {
  const lights = []
  if (t >= FUSE_ON && t < LAUNCH) {
    const [x, y] = fuseAt(t - FUSE_ON)
    lights.push([x, y, 0.22 + 0.06 * (Math.floor(t / 40) % 2), 22])
  }
  if (t >= LAUNCH && t < LAUNCH + 200) lights.push([MOUTH[0], MOUTH[1] - 2, 0.7 * Math.exp(-(t - LAUNCH) / 70), 46])
  if (t >= LAUNCH && t < BURST) {
    const [x, y] = rocketAt(t - LAUNCH)
    lights.push([x, y, 0.3, 30])
  }
  if (t >= BURST) {
    const dt = t - BURST
    lights.push([C[0], C[1], (0.8 * Math.exp(-dt / 90) + 0.62 * Math.exp(-dt / 650)) * (1 - seg(dt, 1300, 2100)), 140])
  }
  return lights.filter((l) => l[2] > 0.02)
}
// after the burst only its glow is left, from one place: its falloff is worked out once and a frame only scales it
const BURST_FALL = Array.from({ length: 160 * 96 }, (_, i) => Math.max(0, 1 - Math.hypot((i % 160) - C[0], Math.floor(i / 160) - C[1]) / 140) ** 2)
fx("light_fx", { ...BOX, ms: times(END_LIGHT / 40, 40) }, (c) => {
  const lights = lightsAt(c.t)
  if (!lights.length) return
  if (c.t >= BURST) {
    const power = lights[0][2]
    return c.lights([[C[0], C[1], power, 140]], { ...LIGHT_STEPS, band: 0.14, falloff: 2 })
  }
  c.lights(lights, { ...LIGHT_STEPS, band: 0.14, falloff: 2 })
})
const LIGHT = lightOf("#ffc66e")

const END = LAUNCH + SMOKE_MS + 80

anim("firework", { ...STAGE, tracks: ["room", { asset: "tube", ...SPOT },
  { asset: "light_fx", ...SPOT, veil: LIGHT }, { asset: "smoke_fx", ...SPOT, at: LAUNCH, veil: SMOKE },
  { asset: "fuse_fx", ...SPOT, at: FUSE_ON }, { asset: "rocket_fx", ...SPOT, at: LAUNCH }, { asset: "shell_fx", ...SPOT, at: BURST }] })
