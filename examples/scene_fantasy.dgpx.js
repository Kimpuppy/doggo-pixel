// A wizard's tower on a cliff at dusk, a stone arch bridge over a misty gorge and floating islands under a sky going to night.
// Rune stones stand round a crystal pedestal among floating books, mushrooms and vines; the wizard raises his staff, holds it
// while he channels and lowers it, while window lights, a flag, the islands, the books and fireflies move round a 6 s loop.
format(1)
// sky from night to the dusk glow, stars, the moon
pal({ 0: "#0f0d24", 1: "#1c193f", 2: "#2a2352", 3: "#402f61", 4: "#5e3b68", 5: "#86476a", 6: "#b35b64", 7: "#dc7d5e", 8: "#f6ab6c", 9: "#fff3d0", "!": "#a39cd0", m: "#f3e7c3", M: "#c2ae90" })
// far ridges (back, back rim, front, front rim); island rock and grass
pal({ H: "#4b3462", h: "#6c4565", J: "#2c2347", j: "#47305b", i: "#30263d", I: "#4b3a56", o: "#6c5066", O: "#936d6e", u: "#2a4444", U: "#45664f", y: "#71905c" })
// crystal; stone of the tower, bridge and paving; slate; wood; gold
pal({ c: "#24398a", C: "#3a74cf", x: "#6dc2ee", X: "#b8f1ff", W: "#f6ffff", t: "#291f30", T: "#44364b", r: "#614f60", R: "#846e76", q: "#aa8f88", Q: "#d0b099" })
pal({ p: "#1b2335", P: "#2d3b53", n: "#465c74", N: "#698894", w: "#2a1916", d: "#4f2f22", D: "#7a4a2c", e: "#a8713f", G: "#7a4f1d", Y: "#c99430", Z: "#f4d36d" })
// window glow and dark glass; gorge mist; earth; grass and moss; rune stone
pal({ L: "#a14b2a", f: "#e2843a", F: "#ffc65f", V: "#fff2b8", v: "#2a2141", "=": "#55405f", ":": "#6a4f72", ";": "#916680", "/": "#b38592", E: "#281c26", g: "#3d2b34", s: "#5b4147", S: "#7d5c55" })
pal({ "(": "#1c352f", ")": "#2b553b", l: "#386840", "[": "#4a7c44", "]": "#86ad59", "{": "#222538", "}": "#383b52", "<": "#55576e", ">": "#7a7889", "|": "#a49da4" })
// book covers and pages (the mushrooms and the beard share them); fireflies; the wizard's outline, robe and skin
pal({ "&": "#5a1b2a", "@": "#98303f", "%": "#d0544a", "+": "#1d3265", "*": "#3a5fa6", "~": "#a3967f", "-": "#d7cdb1", "^": "#f3ebd2", "?": "#e4f57e" })
pal({ k: "#0b0a10", a: "#242870", A: "#3b52b8", z: "#6b8de0", b: "#b46c4c", B: "#efaf86" })
// the crystal light's strengths, as its picture looks alone
pal({ K: "#1a3550", $: "#2a5a80", "'": "#3f86b0", "`": "#62b8e0" })
// the windows' warm light on the stone, dark to light
pal({ ",": "#80605a", "\\": "#a58073", "\"": "#c8a086" })
ramps("012345678", "Mm", "Hh", "Jj", "iIoO", "uUy", "cCxXW", "tTrRqQ", "pPnN", "wdDe", "GYZ", "LfFV", "=:;/", "EgsS", "()l[]", "{}<>|", "&@%", "+*", "~-^", "aAz", "bB")

// The loop and the wizard's beats, in ms: idle, raise the staff, channel, release held as the climax, lower, idle to the end
const LOOP = 6000
const RAISE = 1000
const RAISED = 1700
const RELEASE = 4100
const LOWER = 4900
const LOWERED = 5600

{
  const W = 384
  const H = 216
  const TAU = 2 * Math.PI

  // ---- helpers ----
  // A repeatable value in [0, 1) for two integers
  const hash = (a, b) => {
    let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
  const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1)
  const easeIO = (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2)
  // a key moved n steps along its ramp
  const RAMPS = ["012345678", "Mm", "Hh", "Jj", "iIoO", "uUy", "cCxXW", "tTrRqQ", "pPnN", "wdDe", "GYZ", "LfFV", "=:;/", "EgsS", "()l[]", "{}<>|", "&@%", "+*", "~-^", "aAz", "bB"]
  const step = (k, n) => {
    for (const r of RAMPS) {
      const i = r.indexOf(k)
      if (i >= 0) return r[clamp(i + n, 0, r.length - 1)]
    }
    return k
  }

  // A key buffer drawn in plain JS and put on a canvas as one grid; a key may be a function (x, y) => key or null.
  // Shapes take px edges: a px (x, y) is drawn when its centre (x + 0.5, y + 0.5) is inside.
  function keys(w, h) {
    const a = new Array(w * h).fill(".")
    const b = {
      w, h, a,
      get: (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? a[y * w + x] : "."),
      set(x, y, k) {
        if (x < 0 || y < 0 || x >= w || y >= h) return
        const v = typeof k === "function" ? k(x, y) : k
        if (v) a[y * w + x] = v
      },
      rect(x, y, rw, rh, k) {
        for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) b.set(i, j, k)
      },
      poly(pts, k) {
        let y0 = Infinity
        let y1 = -Infinity
        for (let i = 1; i < pts.length; i += 2) {
          y0 = Math.min(y0, pts[i])
          y1 = Math.max(y1, pts[i])
        }
        for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
          const cy = y + 0.5
          const xs = []
          for (let i = 0; i < pts.length; i += 2) {
            const ax = pts[i]
            const ay = pts[i + 1]
            const bx = pts[(i + 2) % pts.length]
            const by = pts[(i + 3) % pts.length]
            if (ay <= cy !== by <= cy) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax))
          }
          xs.sort((p, q) => p - q)
          for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i] - 0.5); x + 0.5 < xs[i + 1]; x++) b.set(x, y, k)
        }
      },
      oval(cx, cy, rx, ry, k) {
        for (let y = Math.floor(cy - ry); y < Math.ceil(cy + ry); y++) {
          for (let x = Math.floor(cx - rx); x < Math.ceil(cx + rx); x++) {
            const dx = (x + 0.5 - cx) / rx
            const dy = (y + 0.5 - cy) / ry
            if (dx * dx + dy * dy <= 1) b.set(x, y, k)
          }
        }
      },
      rows(x0 = 0, y0 = 0, rw = w, rh = h) {
        const out = []
        for (let y = y0; y < y0 + rh; y++) out.push(a.slice(y * w + x0, y * w + x0 + rw).join(""))
        return out.join("\n")
      },
    }
    return b
  }
  // A still layer cut to its box [x, y, w, h] and drawn in scene px, with no outline of its own; its pivot is a drawn px on its
  // lowest rows ([x, y] in the box, the bottom left unless told)
  const BOXES = {}
  const PIVOTS = {}
  // each layer's key buffer, drawn once and shared with the lamps that light it
  const LAYER_KEYS = {}
  const layerKeys = (name) => LAYER_KEYS[name]()
  function layer(name, box, draw, pivot = [0, box[3] - 1]) {
    BOXES[name] = box
    PIVOTS[name] = pivot
    let drawn
    LAYER_KEYS[name] = () => {
      if (!drawn) {
        drawn = keys(W, H)
        draw(drawn)
      }
      return drawn
    }
    sprite(name, { w: box[2], h: box[3], pivot, edge: "none" }, (c) => c.grid(0, 0, layerKeys(name).rows(...box)))
  }
  const placed = (name) => ({ asset: name, x: BOXES[name][0] + PIVOTS[name][0], y: BOXES[name][1] + PIVOTS[name][1] })

  // A small leaf cluster, lit on its upper right
  const leaf = (b, x, y, lit) => {
    b.set(x, y, lit ? "[" : ")")
    b.set(x + 1, y, lit ? "]" : "[")
    b.set(x, y + 1, "(")
    b.set(x + 1, y + 1, ")")
  }
  // A vine hanging from (x, y): a wavering stem with leaves on alternate sides
  function vine(b, x, y, long, seed) {
    for (let j = 0; j < long; j++) {
      const sx = x + Math.round(Math.sin((j + seed) / 3) * 1.2)
      b.set(sx, y + j, "(")
      if (j % 3 === 1) leaf(b, j % 6 === 1 ? sx + 1 : sx - 2, y + j, j % 6 === 1)
    }
  }

  // ---- sky ----
  // Stops from the top: [row at the glow, key, rows it sinks away from the glow]; each change goes through a 2-row checker
  const SKY = [[0, "0", 0], [22, "1", 0], [44, "2", 2], [64, "3", 4], [82, "4", 8], [97, "5", 11], [109, "6", 13], [120, "7", 13], [130, "8", 10]]
  const GLOW_X = 290
  function skyKey(x, y) {
    const g = Math.max(0, 1 - ((x - GLOW_X) / 210) ** 2)
    let k = SKY[0][1]
    for (let i = 1; i < SKY.length; i++) {
      const p = y - (SKY[i][0] + SKY[i][2] * (1 - g))
      if (p >= 1 || (p >= -1 && (x + y) % 2 === 0)) k = SKY[i][1]
    }
    return k
  }
  // Stars where the sky is dark: a bright one is a cross, a faint one a dim centre on one step lighter sky
  const STARS = []
  {
    const r = rng(11)
    for (let n = 0; n < 400 && STARS.length < 46; n++) {
      const x = 3 + Math.floor(r() * (W - 6))
      const y = 3 + Math.floor(r() * 80)
      const bright = r() < 0.3
      if ("0123".indexOf(skyKey(x, y)) < 0 || Math.hypot(x - 152, y - 30) < 18) continue
      if (STARS.some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) < 12)) continue
      STARS.push([x, y, bright])
    }
  }
  // the moon: a disc of 22 px lit as a crescent toward the glow, the rest one step lighter than the sky
  const MOON = [152, 30, 11.2]
  const SKY_H = 150
  layer("sky", [0, 0, W, SKY_H], (b) => {
    // skyKey a column at a time: the stops' rows are worked out once and passed in order going down
    for (let x = 0; x < W; x++) {
      const g = Math.max(0, 1 - ((x - GLOW_X) / 210) ** 2)
      const rows = SKY.map(([row, , sink]) => row + sink * (1 - g))
      let i = 1
      for (let y = 0; y < SKY_H; y++) {
        while (i < SKY.length && y - rows[i] >= 1) i++
        b.a[y * W + x] = i < SKY.length && y - rows[i] >= -1 && (x + y) % 2 === 0 ? SKY[i][1] : SKY[i - 1][1]
      }
    }
    for (const [x, y, bright] of STARS) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(x + dx, y + dy, bright ? "!" : step(b.get(x + dx, y + dy), 1))
      b.set(x, y, bright ? "9" : "!")
    }
    const [mx, my, mr] = MOON
    for (let y = my - 12; y < my + 12; y++) {
      for (let x = mx - 12; x < mx + 12; x++) {
        if (Math.hypot(x + 0.5 - mx, y + 0.5 - my) > mr) continue
        const d = Math.hypot(x + 0.5 - (mx - 4), y + 0.5 - (my - 4))
        b.set(x, y, d > 11.6 ? "m" : d > 10.4 ? "M" : step(skyKey(x, y), 1))
      }
    }
  })

  // ---- far: two ridges and a ruined keep ----
  const BACK_RIDGE = [0, 129, 18, 125, 34, 127, 52, 120, 66, 122, 84, 115, 98, 118, 112, 124, 130, 122, 150, 127, 170, 119, 186, 113, 200, 116, 214, 122, 236, 125, 254, 118, 272, 111, 288, 114, 300, 120, 322, 117, 340, 109, 356, 112, 372, 118, 384, 116]
  const FRONT_RIDGE = [0, 143, 24, 139, 46, 141, 70, 135, 92, 138, 108, 133, 126, 136, 150, 141, 176, 137, 200, 131, 222, 135, 246, 139, 268, 134, 292, 130, 316, 135, 340, 138, 362, 133, 384, 136]
  // a ridge's top row at each column, from its vertex run
  const ridgeAt = (run) => {
    const top = []
    for (let x = 0; x < W; x++) {
      let i = 0
      while (run[i + 2] <= x) i += 2
      const u = (x + 0.5 - run[i]) / (run[i + 2] - run[i])
      top.push(Math.round(run[i + 1] + (run[i + 3] - run[i + 1]) * u))
    }
    return top
  }
  layer("far", [0, 104, W, 90], (b) => {
    for (const [run, fill, rim] of [[BACK_RIDGE, "H", "h"], [FRONT_RIDGE, "J", "j"]]) {
      const top = ridgeAt(run)
      for (let x = 0; x < W; x++) {
        b.rect(x, top[x], 1, H - top[x], fill)
        // slopes that fall to the right face the glow and catch it
        const down = (top[Math.min(W - 1, x + 1)] - top[Math.max(0, x - 1)]) / 2
        if (down > 0) b.rect(x, top[x], 1, down > 1.5 ? 2 : 1, rim)
      }
    }
    // a ruined keep on the front ridge: a tower with a pointed roof, a broken wall and a lit slit
    const base = 137
    b.rect(118, base - 14, 7, 14, "J")
    b.poly([117, base - 14, 128, base - 14, 121.5, base - 22], "J")
    b.rect(124, base - 15, 1, 15, "j")
    b.rect(125, base - 8, 12, 8, "J")
    for (const [x, hgt] of [[126, 10], [129, 9], [132, 11], [135, 9]]) b.rect(x, base - hgt, 2, hgt - 7, "J")
    b.rect(121, base - 10, 1, 2, "L")
  })

  // ---- floating islands, each its own sprite so it can bob ----
  // grass on top, rock tapering to a point below with strata, lit toward the glow, roots hanging under it
  function island(b, cx, top, hw, depth, seed) {
    const tipX = cx + hw * 0.18
    for (let x = Math.floor(cx - hw); x < Math.ceil(cx + hw); x++) {
      const u = (x + 0.5 - cx) / hw
      const v = (x + 0.5 - tipX) / (u < 0 ? hw + (tipX - cx) : hw - (tipX - cx))
      const lump = Math.floor(hash(Math.floor(x / 3), seed) * 3)
      const bottom = Math.round(top + 3 + depth * (1 - Math.abs(v)) ** 1.25 + lump * (1 - Math.abs(v)))
      const crown = top - (hash(Math.floor(x / 5), seed + 9) < 0.35 && Math.abs(u) < 0.8 ? 1 : 0)
      for (let y = crown; y <= bottom; y++) {
        const g = y - crown
        let k
        if (g === 0) k = u > 0.15 ? "y" : "U"
        else if (g === 1) k = u > 0.55 ? "y" : "U"
        else if (g === 2) k = "u"
        else {
          const lum = 0.42 + 0.55 * u - 0.5 * ((y - top) / (depth + 3)) + (hash(x, y * 7 + seed) < 0.5 ? 0.04 : -0.04)
          k = lum < 0.08 ? "i" : lum < 0.36 ? "I" : lum < 0.66 ? "o" : "O"
          // strata: a darker row every 5, broken in short runs
          if ((y - top + Math.floor(hash(Math.floor(x / 7), seed + 3) * 5)) % 5 === 0 && hash(Math.floor(x / 4), y + seed) < 0.7) k = step(k, -1)
          if (y === bottom || Math.abs(u) > 0.97) k = "i"
        }
        b.set(x, y, k)
      }
      // grass hanging over the rim and roots under the rock
      if (Math.abs(u) > 0.88 && hash(x, seed + 5) < 0.6) b.set(x, top + 3, "u")
      if (hash(x, seed + 1) < 0.16 && Math.abs(v) < 0.75) b.rect(x, bottom + 1, 1, 2 + Math.floor(hash(x, seed + 2) * 6 * (1 - Math.abs(v))), "i")
    }
  }
  // a crystal growing out of rock: a point of facets, dark to light toward the glow
  function shard(b, x, y, long, down) {
    for (let j = 0; j < long; j++) {
      const w = j < 2 ? 1 : 2
      const yy = down ? y + j : y - j
      b.set(x, yy, j === long - 1 ? "x" : "C")
      if (w > 1 && j < long - 1) b.set(x + 1, yy, j === long - 2 ? "W" : "X")
      if (j < long - 2) b.set(x - 1, yy, "c")
    }
  }
  sprite("isle_a", { w: 80, h: 54 }, (c) => {
    const b = keys(80, 54)
    island(b, 40, 16, 37, 30, 1)
    // a round tree on the left: trunk and three clumps of leaves
    b.rect(16, 8, 2, 8, "w")
    b.rect(17, 8, 1, 8, "d")
    for (const [x, y, r] of [[13, 7, 4.6], [21, 6, 4.4], [17, 3, 4.2]]) b.oval(x, y, r, r * 0.85, (px, py) => (px + 0.5 - x + (y - py - 0.5) > 1.5 ? "y" : px + 0.5 - x + (y - py - 0.5) > -2 ? "U" : "u"))
    // a ruined gate on the right: two pillars, one broken, and half a lintel
    for (const [x, hgt] of [[52, 11], [62, 7]]) {
      b.rect(x, 16 - hgt, 3, hgt, "r")
      b.rect(x + 2, 16 - hgt, 1, hgt, "R")
      b.rect(x, 16 - hgt, 3, 1, "q")
    }
    b.rect(51, 4, 9, 2, "r")
    b.rect(51, 4, 9, 1, "q")
    b.set(59, 5, "T")
    // crystals growing from the underside
    shard(b, 36, 40, 6, true)
    shard(b, 42, 42, 9, true)
    shard(b, 47, 39, 5, true)
    c.grid(0, 0, b.rows())
  })
  sprite("isle_b", { w: 46, h: 34 }, (c) => {
    const b = keys(46, 34)
    island(b, 23, 12, 20, 15, 4)
    shard(b, 22, 11, 8, false)
    shard(b, 27, 11, 5, false)
    // the vine's tip sways in isle_life
    vine(b, 9, 15, 6, 2)
    c.grid(0, 0, b.rows())
  })
  sprite("isle_c", { w: 30, h: 22 }, (c) => {
    const b = keys(30, 22)
    island(b, 15, 7, 12, 10, 7)
    b.oval(10, 5, 3.4, 2.6, (px, py) => (px > 10 ? "y" : "U"))
    c.grid(0, 0, b.rows())
  })
  // Each island floats 4 px up and down a px at a time on an even beat, holding a little longer at the top and bottom:
  // [asset, x, y, ms a round, ms into its round at 0]
  const ISLES = [["isle_a", 232, 58, 3000, 0], ["isle_b", 326, 86, 2000, 700], ["isle_c", 168, 96, 3000, 1100]]
  const FLOAT = [-2, -1, 0, 1, 2, 1, 0, -1]
  // an island's offset in px at t: each step is held 12% of the round, the turns 14%
  function floatAt(i, t) {
    const round = ISLES[i][3]
    let u = (t + ISLES[i][4]) % round
    for (let k = 0; k < FLOAT.length; k++) {
      const hold = (round * (k % 4 === 0 ? 14 : 12)) / 100
      if (u < hold) return FLOAT[k]
      u -= hold
    }
    return FLOAT[0]
  }
  // Life on the islands, moving with them: a crystal glints now and then, motes drift off isle_a's crystals and fade, the tip of
  // isle_b's vine sways
  const LIFE_BOX = [226, 70, 106, 29]
  // each island's top left in the scene at rest
  const ISLE_AT = [[192, 31], [303, 69]]
  // crystal tips in their island's px: [island, x, y, 1 for a crystal pointing down]
  const TIPS = [[0, 36, 45, 1], [0, 42, 50, 1], [0, 47, 43, 1], [1, 22, 4, 0], [1, 27, 7, 0]]
  // glints: [tip, ms]; motes: [tip, ms born, px it drifts sideways]
  const GLINTS = [[1, 280], [3, 1120], [0, 1880], [4, 2680], [2, 3480], [3, 4360], [1, 5160]]
  const MOTES = [[1, 120, 1], [0, 1320, -1], [2, 2400, 1], [1, 3520, -1], [0, 4680, 1]]
  const MOTE_MS = 1400
  fx("isle_life", { w: LIFE_BOX[2], h: LIFE_BOX[3], pivot: [0, 0], loop: true, ms: Array(LOOP / 40).fill(40) }, (c) => {
    const t = c.t
    // a tip in the canvas at time u, with its island's offset then
    const tipAt = (n, u) => {
      const [i, x, y] = TIPS[n]
      return [ISLE_AT[i][0] + x - LIFE_BOX[0], ISLE_AT[i][1] + y + floatAt(i, u) - LIFE_BOX[1]]
    }
    for (const [n, at] of GLINTS) {
      const age = (t - at + LOOP) % LOOP
      if (age >= 160) continue
      // a small star a px in from the tip, then the tip alone
      const [x, y] = tipAt(n, t)
      const up = TIPS[n][3] ? -1 : 1
      if (age < 80) {
        c.px(x, y + up, "W")
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.px(x + dx, y + up + dy, "X")
      } else c.px(x, y, "X")
    }
    for (const [n, born, side] of MOTES) {
      const age = (t - born + LOOP) % LOOP
      if (age >= MOTE_MS) continue
      const u = age / MOTE_MS
      const [x, y] = tipAt(n, born)
      c.px(x + Math.round(side * Math.sin(Math.PI * u)), y + 2 + Math.round(12 * u), u < 0.5 ? "x" : "C")
    }
    // the vine's last three px: the bottom one swings a px each way on a 2 s round
    const sway = [0, 1, 0, -1][Math.floor((t % 2000) / 500)]
    const [vx, vy] = [ISLE_AT[1][0] - LIFE_BOX[0], ISLE_AT[1][1] + floatAt(1, t) - LIFE_BOX[1]]
    const put = { set: (x, y, k) => c.px(vx + x, vy + y, k) }
    for (let j = 6; j < 9; j++) {
      const sx = 9 + Math.round(Math.sin((j + 2) / 3) * 1.2) + (j === 8 ? sway : 0)
      put.set(sx, 15 + j, "(")
      if (j % 3 === 1) leaf(put, j % 6 === 1 ? sx + 1 : sx - 2, 15 + j, j % 6 === 1)
    }
  })

  // ---- mid: the tower, its turret, the bridge, the crag and the gorge mist ----
  const TOWER = { cx: 63.5, r: 22.5, top: 72, base: 182 }
  const TURRET = { cx: 96.5, r: 8.5, top: 100, base: 152 }
  // round windows: [centre x, centre y, glass radius]
  const WINDOWS = [[63.5, 90.5, 3.6], [52.5, 116.5, 2.6], [72.5, 140.5, 2.6], [96.5, 118.5, 2.2]]
  const TOWER_GEM = [63, 14]
  // stone courses on a round wall: blocks foreshortened toward its sides, staggered, each a shade of its own
  function courses(cx, r, top, seed) {
    const rows = []
    for (let y = top, k = 0; y < H; k++) {
      const hgt = 4 + (hash(k, seed) < 0.55 ? 1 : 0)
      const cuts = []
      for (let s = -40 - hash(k, seed + 1) * 8; s < 40; s += 6 + Math.floor(hash(k, s * 3 + seed) * 4)) cuts.push(s)
      for (let j = 0; j < hgt; j++) rows[y + j] = { k, j, last: j === hgt - 1, cuts }
      y += hgt
    }
    return (x, y) => {
      const u = (x + 0.5 - cx) / r
      if (Math.abs(u) > 1) return null
      const row = rows[y]
      const s = r * Math.asin(u)
      let n = 0
      while (n < row.cuts.length && row.cuts[n] <= s) n++
      const mid = ((row.cuts[n - 1] ?? -40) + (row.cuts[n] ?? 40)) / 2
      const uc = Math.sin(clamp(mid / r, -1.5, 1.5))
      let lum = 0.42 + 0.42 * uc + (hash(row.k * 31 + n, seed) - 0.5) * 0.3
      if (u > 0.84 && u < 0.95) lum += 0.22
      let key = lum < 0.12 ? "T" : lum < 0.4 ? "r" : lum < 0.68 ? "R" : lum < 0.92 ? "q" : "Q"
      const sl = r * Math.asin(clamp((x - 0.5 - cx) / r, -1, 1))
      let nl = 0
      while (nl < row.cuts.length && row.cuts[nl] <= sl) nl++
      if (row.last || nl !== n) key = step(key, -1)
      else if (row.j === 0 && uc > 0.25) key = step(key, 1)
      if (u < -0.94) key = "t"
      else if (u > 0.96) key = "T"
      return key
    }
  }
  // a cone roof in slate courses that curve with the eave, lit toward the glow and the crystal above it
  function cone(b, cx, tip, eave, half, sag, seed) {
    for (let y = tip; y <= eave + sag; y++) {
      const hw = ((y - tip) / (eave - tip)) * half
      for (let x = Math.floor(cx - half - 1); x < Math.ceil(cx + half + 1); x++) {
        const dx = x + 0.5 - cx
        const wHere = Math.max(hw, 0.6)
        if (Math.abs(dx) > wHere) continue
        const edge = eave + Math.round(sag * (1 - (dx / half) ** 2))
        if (y > edge) continue
        const u = dx / wHere
        const v = y - tip - sag * (1 - u * u) * ((y - tip) / (eave - tip))
        const course = Math.floor(v / 3)
        const n = Math.max(2, Math.round(hw / 3.5))
        const s = (Math.asin(clamp(u, -1, 1)) / (Math.PI / 2)) * n + (course % 2) * 0.5
        const sl = (Math.asin(clamp((dx - 1) / wHere, -1, 1)) / (Math.PI / 2)) * n + (course % 2) * 0.5
        const lum = 0.36 + 0.42 * u + 0.3 * (1 - (y - tip) / (eave - tip)) + (hash(course * 17 + Math.floor(s), seed) - 0.5) * 0.18
        let key = lum < 0.2 ? "p" : lum < 0.5 ? "P" : lum < 0.8 ? "n" : "N"
        if (v - course * 3 < 1 || Math.floor(sl) !== Math.floor(s)) key = step(key, -1)
        if (y === edge || Math.abs(dx) > wHere - 1) key = "p"
        b.set(x, y, key)
      }
    }
  }
  // a round window's stone frame and sill; the glass is the windows track
  function windowFrame(b, cx, cy, r) {
    const ro = r + 1.7
    for (let y = Math.floor(cy - ro); y < Math.ceil(cy + ro); y++) {
      for (let x = Math.floor(cx - ro); x < Math.ceil(cx + ro); x++) {
        const dx = x + 0.5 - cx
        const dy = y + 0.5 - cy
        const d = Math.hypot(dx, dy)
        if (d > ro) continue
        if (d <= r) b.set(x, y, "f")
        else b.set(x, y, dx - dy > 1 ? "q" : dx - dy < -1 ? "T" : "R")
      }
    }
    const sy = Math.ceil(cy + ro)
    const sw = Math.round(2 * r) + 5
    b.rect(Math.round(cx - sw / 2), sy, sw, 1, "q")
    b.rect(Math.round(cx - sw / 2) + 1, sy + 1, sw - 2, 1, "t")
  }
  // moss: blobs with ragged edges, lit on the upper right
  function moss(b, cx, cy, rx, ry, seed) {
    for (let y = Math.floor(cy - ry - 1); y < Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x < Math.ceil(cx + rx + 1); x++) {
        const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 + (hash(Math.floor(x / 2), Math.floor(y / 2) + seed) - 0.5) * 0.7
        if (d > 1 || b.get(x, y) === ".") continue
        b.set(x, y, d > 0.55 && y < cy ? "[" : x > cx && y < cy ? "[" : d > 0.6 ? "(" : ")")
      }
    }
  }
  // ivy climbing a wall from (x, y) upward
  function ivy(b, x, y, long, seed) {
    for (let j = 0; j < long; j++) {
      const sx = x + Math.round(Math.sin((j + seed) / 4) * 1.5)
      b.set(sx, y - j, "(")
      if (j % 3 === 0) leaf(b, j % 6 === 0 ? sx + 1 : sx - 2, y - j - 1, j % 6 === 0)
    }
  }
  // a short crack across a block or two
  const crack = (b, pts) => {
    for (let i = 0; i + 1 < pts.length; i++) b.set(pts[i][0], pts[i][1], "t")
  }

  // the bridge: a coped parapet, a string course, a spandrel in courses and round arches of voussoirs on piers
  const BRIDGE = { x0: 238, top: 116, apex: 132, foot: 178, piers: [[244, 256], [306, 318], [370, 382]] }
  function bridge(b) {
    const { x0, top, apex, foot, piers } = BRIDGE
    const arches = []
    for (let i = 0; i < piers.length; i++) {
      const a1 = piers[i][1]
      const a2 = i + 1 < piers.length ? piers[i + 1][0] : a1 + 52
      const hs = (a2 - a1) / 2
      arches.push({ xc: a1 + hs, cy: apex + hs, R: hs })
    }
    for (let y = top; y < foot; y++) {
      for (let x = x0; x < W; x++) {
        let key
        if (y === top) key = "q"
        else if (y === top + 1) key = (x - x0) % 8 === 0 ? "r" : "R"
        else if (y < top + 6) key = y === top + 5 ? "T" : (x - x0 + (y > top + 3 ? 4 : 0)) % 7 === 0 ? "T" : hash(Math.floor((x - x0) / 7), y > top + 3 ? 1 : 2) < 0.3 ? "R" : "r"
        else if (y === top + 6) key = "q"
        else if (y === top + 7) key = "T"
        else {
          let inOpen = false
          let ring = null
          for (const { xc, cy, R } of arches) {
            const dx = x + 0.5 - xc
            const dy = y + 0.5 - cy
            const d = Math.hypot(dx, dy)
            if (Math.abs(dx) < R && (y + 0.5 > cy || d < R)) inOpen = true
            else if (d < R + 4.5 && y + 0.5 <= cy + 1) ring = { d, a: Math.atan2(-dy, dx), R }
          }
          if (inOpen) {
            key = null
          } else if (ring) {
            const n = 13
            const seg = ring.a / (Math.PI / n)
            const joint = (seg - Math.floor(seg)) * ((ring.d * Math.PI) / n) < 1
            const idx = Math.floor(seg)
            key = joint ? "t" : idx === (n - 1) / 2 ? "q" : idx % 2 ? "R" : "r"
            if (ring.d < ring.R + 1 && !joint) key = "T"
          } else {
            // spandrel and piers in courses of 4 rows
            const k = Math.floor((y - top - 8) / 4)
            const off = hash(k, 7) * 9
            const blk = Math.floor((x - x0 + off) / (6 + (k % 3)))
            const firstCol = Math.floor((x - 1 - x0 + off) / (6 + (k % 3))) !== blk
            key = (y - top - 8) % 4 === 3 || firstCol ? "T" : hash(blk, k + 40) < 0.25 ? "R" : "r"
          }
        }
        if (key) b.set(x, y, key)
      }
    }
    // the vault's underside shows inside the top of each arch
    for (const { xc, cy, R } of arches) {
      for (let y = apex; y < cy; y++) {
        for (let x = Math.floor(xc - R); x < Math.ceil(xc + R); x++) {
          const d = Math.hypot(x + 0.5 - xc, y + 0.5 - cy)
          if (d < R && d > R - 2.2 && x + 0.5 > xc - R * 0.2) b.set(x, y, d > R - 1.2 ? "t" : "T")
        }
      }
    }
    // vines down the parapet
    for (const [x, long, seed] of [[262, 12, 1], [290, 7, 4], [336, 15, 2], [355, 9, 6]]) vine(b, x, top + 8, long, seed)
  }
  // the crag the bridge starts from, rising out of the gorge
  const CRAG = [206, 182, 208, 170, 212, 160, 214, 150, 219, 142, 222, 134, 226, 131, 229, 124, 234, 122, 236, 118, 244, 117, 248, 121, 252, 124, 253, 134, 255, 146, 256, 160, 258, 182]
  // the ledge the tower stands on, falling into the gorge on its right
  const LEDGE = [0, 174, 14, 172, 30, 175, 40, 179, 104, 181, 114, 182, 121, 185, 126, 196, 128, 216, 0, 216]
  // rock in slanting facets: lit toward the glow, each facet a shade of its own with a dark fracture on its left
  const rock = (cx, seed) => (x, y) => {
    const u = (x + 0.5 - cx) / 24
    const f = (x + y * 0.4) / 6
    let lum = 0.32 + 0.5 * u + (hash(Math.floor(f), seed) - 0.5) * 0.4
    if (f - Math.floor(f) < 0.17 && hash(Math.floor(f), Math.floor(y / 5) + seed) < 0.7) lum -= 0.3
    return lum < 0.12 ? "i" : lum < 0.4 ? "I" : lum < 0.7 ? "o" : "O"
  }
  // the gorge's far lip behind the mist, lit along its top
  const FAR_LIP = [104, 151, 113, 148, 122, 150, 131, 146, 141, 149, 150, 147, 159, 151, 169, 148, 180, 150, 191, 147, 203, 151, 216, 149, 216, 184, 104, 184]
  // the gorge mist in three rows of rolling puffs, the back row lightest: [row, spacing, lit, body, shade]
  const MIST = [[160, 26, "/", ";", ":"], [169, 20, ";", ":", "="], [177, 15, ":", "=", "="]]
  function mist(b) {
    MIST.forEach(([row, gap, lit, body, shade], k) => {
      const puffs = []
      for (let i = -1; 104 + i * gap < W + gap; i++) {
        const rx = gap * (0.62 + 0.25 * hash(i, k + 30))
        puffs.push([104 + i * gap + (hash(i, k + 20) - 0.5) * gap * 0.4, row + Math.round((hash(i, k + 40) - 0.5) * 4), rx, rx * 0.42])
      }
      puffs.sort((p, q) => p[1] - q[1])
      b.rect(104, row, W - 104, 184 - row, body)
      // each puff round: lit on its upper right toward the dusk, shaded on its lower left
      for (const [cx, cy, rx, ry] of puffs) {
        b.oval(cx, cy, rx, ry, (x, y) => {
          if (x < 104) return null
          const l = (0.6 * (x + 0.5 - cx)) / rx - (0.8 * (y + 0.5 - cy)) / ry
          return l > 0.5 ? lit : l < -0.3 ? shade : body
        })
      }
    })
  }
  layer("bridge", [104, 108, 280, 78], (b) => {
    // the gorge's far lip, the bridge, the crag under its end, the mist over its piers
    b.poly(FAR_LIP, (x, y) => (b.get(x, y - 1) === "." || (x + y * 0.5) % 11 < 1 ? "I" : "i"))
    bridge(b)
    b.poly(CRAG, rock(240, 3))
    for (let x = 222; x < 252; x++) {
      let y = 118
      while (y < 140 && b.get(x, y) !== "i" && b.get(x, y) !== "I" && b.get(x, y) !== "o" && b.get(x, y) !== "O") y++
      if (y < 140) b.rect(x, y, 1, 2, (px, py) => (py === y && x > 236 ? "y" : py === y ? "U" : "u"))
    }
    mist(b)
  }, [0, 75])
  // the tower on its ledge: wall, roof, crystal, turret, windows, door, ivy, moss and cracks
  layer("tower", [0, 0, 132, 192], (b) => {
    // the ledge: grass on rock
    b.poly(LEDGE, rock(60, 8))
    const ledgeTop = (x) => {
      let i = 0
      while (LEDGE[i + 2] <= x && i + 4 < LEDGE.length) i += 2
      return Math.round(LEDGE[i + 1] + (LEDGE[i + 3] - LEDGE[i + 1]) * clamp((x + 0.5 - LEDGE[i]) / (LEDGE[i + 2] - LEDGE[i]), 0, 1))
    }
    for (let x = 0; x < 124; x++) {
      const t0 = ledgeTop(x)
      b.rect(x, t0, 1, 3, (px, py) => (py === t0 ? (hash(x, 1) < 0.5 ? "]" : "[") : py === t0 + 1 ? "[" : ")"))
      if (hash(x, 2) < 0.18) b.set(x, t0 - 1, "[")
    }
    // the tower: wall in courses, a corbelled band under the roof, the cone roof and the crystal over it
    const { cx, r, top, base } = TOWER
    const wall = courses(cx, r, top, 2)
    b.rect(Math.floor(cx - r), top, Math.ceil(2 * r), base - top, wall)
    const band = courses(cx, r + 2.5, 64, 5)
    b.rect(Math.floor(cx - r - 3), 64, Math.ceil(2 * r + 6), 3, band)
    for (let y = 67; y < 72; y++) {
      for (let x = Math.floor(cx - r - 3); x < Math.ceil(cx + r + 3); x++) {
        const u = (x + 0.5 - cx) / (r + 2.5)
        if (Math.abs(u) > 1) continue
        const s = (r + 2.5) * Math.asin(u) + 40
        const wide = y < 69 ? 3 : 2
        if (s % 5 < wide) b.set(x, y, band(x, 64))
        else if (Math.abs((x + 0.5 - cx) / r) <= 1) b.set(x, y, "t")
      }
    }
    cone(b, cx, 30, 63, 30.5, 2, 3)
    // the finial and the crystal it holds
    b.rect(63, 25, 1, 5, "Y")
    b.rect(62, 27, 1, 3, "G")
    b.rect(61, 25, 5, 1, "Y")
    b.set(61, 24, "G")
    b.set(65, 24, "Z")
    b.poly([63.5, 5, 67.5, 10, 67.5, 19, 63.5, 24, 59.5, 19, 59.5, 10], (x, y) => {
      const col = x < 62 ? 0 : x < 65 ? 1 : 2
      const keysAt = y < 10 ? ["x", "X", "W"] : y >= 19 ? ["c", "C", "x"] : ["C", "x", "X"]
      return keysAt[col]
    })
    for (const [x, y] of [[59, 10], [59, 18], [63, 5], [67, 18], [63, 23], [62, 23], [64, 23]]) b.set(x, y, "c")
    b.rect(66, 11, 1, 5, "W")
    // the turret on the tower's right with its own cone, flagpole and corbelled foot
    const tw = courses(TURRET.cx, TURRET.r, TURRET.top, 9)
    b.rect(Math.floor(TURRET.cx - TURRET.r), TURRET.top, Math.ceil(2 * TURRET.r), TURRET.base - TURRET.top, tw)
    for (let y = TURRET.base; y < TURRET.base + 10; y++) {
      const rr = TURRET.r * (1 - (y - TURRET.base) / 11)
      for (let x = Math.floor(TURRET.cx - rr); x < Math.ceil(TURRET.cx + rr); x++) b.set(x, y, (y - TURRET.base) % 3 === 2 ? "T" : step(tw(x, y) || "r", 0))
    }
    cone(b, TURRET.cx, 80, 99, 11.5, 1, 6)
    b.rect(96, 60, 1, 20, "d")
    b.set(96, 59, "Y")
    // windows, door, ivy, moss and cracks
    for (const [x, y, rr] of WINDOWS) windowFrame(b, x, y, rr)
    {
      const dcx = 63
      const dcy = 165.5
      for (let y = 155; y < 182; y++) {
        for (let x = 54; x < 72; x++) {
          const dx = x + 0.5 - dcx
          const d = y + 0.5 < dcy ? Math.hypot(dx, y + 0.5 - dcy) : Math.abs(dx)
          if (d < 6) {
            const col = x - 57
            b.set(x, y, col % 3 === 0 ? "w" : col % 3 === 2 && dx > 0 ? "e" : "D")
          } else if (d < 9) {
            if (y + 0.5 < dcy) {
              const a = Math.atan2(dcy - y - 0.5, dx)
              const seg = a / (Math.PI / 7)
              const joint = (seg - Math.floor(seg)) * ((d * Math.PI) / 7) < 1
              b.set(x, y, joint ? "t" : Math.floor(seg) === 3 ? "q" : Math.floor(seg) % 2 ? "R" : "r")
            } else b.set(x, y, (y - 165) % 4 === 3 ? "t" : dx > 0 ? "R" : "r")
          }
        }
      }
      for (const sy of [167, 175]) {
        b.rect(57, sy, 9, 1, "t")
        for (const sx of [58, 61, 64]) b.set(sx, sy, "n")
      }
      b.rect(66, 171, 2, 1, "Y")
      b.rect(66, 172, 2, 1, "G")
      b.rect(53, 181, 20, 1, "q")
      b.rect(54, 182, 18, 1, "R")
    }
    ivy(b, 45, 180, 46, 0)
    ivy(b, 49, 178, 22, 3)
    ivy(b, 80, 180, 14, 5)
    moss(b, 50, 179, 9, 2.5, 1)
    moss(b, 79, 178, 5, 2, 2)
    moss(b, 44, 74, 4, 2, 3)
    moss(b, 88, 151, 3, 1.6, 4)
    crack(b, [[70, 104], [71, 105], [71, 106], [72, 107], [73, 108]])
    crack(b, [[47, 150], [48, 151], [48, 152], [49, 153]])
    crack(b, [[100, 132], [101, 133], [101, 134]])
  })

  // the windows' glass: each flickers between dim, lit and bright on a round that fits the loop: [state, ms] ...
  const FLICKER = [
    [[1, 880], [2, 320], [1, 600], [0, 200], [1, 1000]],
    [[1, 1280], [0, 240], [1, 480]],
    [[2, 800], [1, 1200]],
    [[1, 480], [2, 400], [1, 1120], [0, 320], [1, 680]],
  ]
  const flickerAt = (seq, t) => {
    const round = seq.reduce((s, [, ms]) => s + ms, 0)
    let u = t % round
    for (const [state, ms] of seq) {
      if (u < ms) return state
      u -= ms
    }
    return 1
  }
  const WINDOW_CUTS = [...new Set(FLICKER.flatMap((seq) => {
    const round = seq.reduce((s, [, ms]) => s + ms, 0)
    const cuts = []
    for (let t0 = 0; t0 < LOOP; t0 += round) for (let i = 0, t = t0; i < seq.length; t += seq[i][1], i++) cuts.push(t)
    return cuts
  }))].sort((p, q) => p - q)
  const GLASS = [["L", "L", "f"], ["L", "f", "F"], ["f", "F", "V"]]
  // the glass and the light round it on a box over the windows: [x, y, w, h]
  const GLASS_BOX = [46, 82, 58, 66]
  fx("windows", { w: GLASS_BOX[2], h: GLASS_BOX[3], pivot: [0, 0], loop: true, ms: WINDOW_CUTS.map((t, i) => (WINDOW_CUTS[i + 1] ?? LOOP) - t) }, (c) => {
    windowLight(c)
    WINDOWS.forEach(([cx, cy, r], i) => {
      const [rim, inner, core] = GLASS[flickerAt(FLICKER[i], c.t)]
      for (let y = Math.floor(cy - r); y < Math.ceil(cy + r); y++) {
        for (let x = Math.floor(cx - r); x < Math.ceil(cx + r); x++) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
          if (d > r) continue
          const k = x === Math.floor(cx) || y === Math.floor(cy) ? "w" : d > r - 1 ? rim : d > r - 2.1 ? inner : core
          c.px(x - GLASS_BOX[0], y - GLASS_BOX[1], k)
        }
      }
    })
  })

  // the flag on the turret: a swallowtail whose ripple travels out from the pole, 10 frames a round
  fx("flag", { w: 16, h: 10, pivot: [0, 1], loop: true, ms: Array(10).fill(120) }, (c) => {
    const ph = c.frame / 10
    const off = (i) => Math.round((0.2 + i * 0.12) * Math.sin(TAU * (i / 10 - ph)))
    for (let i = 0; i < 14; i++) {
      const slope = off(i + 2) - off(i - 1)
      const face = slope < 0 ? "%" : slope > 0 ? "&" : "@"
      for (let j = 0; j < 5; j++) {
        if (i > 10 && j === 2) continue
        c.px(i, 2 + j + off(i), j === 4 ? "&" : face)
      }
    }
  })

  // ---- near: the ground, the paved floor for the circle, the path ----
  // the floor's back edge: low before the ledge, rising to the gorge's lip
  const nearTop = (x) => Math.round(x < 112 ? 190 + Math.sin(x / 7) : x < 152 ? 190 - 12 * easeIO((x - 112) / 40) : 178 + Math.sin(x / 11) * 0.8)
  // the paved floor round the pedestal: [centre x, centre y, rx, ry]; the circle is drawn on it
  const FLOOR = [268.5, 198.5, 60, 14]
  // rings of fitted stones, and how many stones each ring has
  const RINGS = [[0.34, 1], [0.64, 9], [0.9, 15], [1, 26]]
  const stoneId = (x, y) => {
    const [fx, fy, rx, ry] = FLOOR
    const dx = (x + 0.5 - fx) / rx
    const dy = (y + 0.5 - fy) / ry
    const rho = Math.hypot(dx, dy)
    if (rho > 1) return -1
    let band = 0
    while (RINGS[band][0] < rho) band++
    const n = RINGS[band][1]
    const a = (Math.atan2(dy, dx) + Math.PI) / TAU
    return band * 100 + (Math.floor(a * n + band * 0.37) % n)
  }
  // a paving stone's key at (x, y) of stone id: joints dark, a lit top edge
  const paveKey = (x, y, id) => {
    const left = x + 0.5 < FLOOR[0] ? stoneId(x - 1, y) : stoneId(x + 1, y)
    const up = stoneId(x, y - 1)
    const k = id >= 300 ? "R" : hash(id, 3) < 0.35 ? "R" : "r"
    if ((left >= 0 && left !== id) || (up >= 0 && up !== id)) return "T"
    return up !== id ? (id >= 300 ? "q" : step(k, 1)) : k
  }
  // the way from the door to the floor at u in [0, 1]
  const pathAt = (u) => [(1 - u) ** 2 * 70 + 2 * u * (1 - u) * 128 + u * u * 204, (1 - u) ** 2 * 193 + 2 * u * (1 - u) * 206 + u * u * 201]
  // stepping stones along it
  const PATH = []
  for (let i = 0; i < 12; i++) {
    const [x, y] = pathAt(i / 11)
    PATH.push([Math.round(x), Math.round(y), i % 2 ? 4.5 : 3.5])
  }
  const TRACK = Array.from({ length: 49 }, (_, i) => [...pathAt(i / 48), i / 48])
  // the worn earth under the stones: how far inside the path's edge (x, y) is, negative outside
  // (points over 7.2 px away give under -2, below every value it is compared with, and are skipped: each column keeps the first and
  // last point near it, as the path runs left to right)
  const TRACK_X = TRACK.map(([px]) => px)
  const TRACK_Y = TRACK.map(([, py]) => py)
  const TRACK_R = TRACK.map(([, , u]) => 4 + 1.2 * Math.sin(u * 13 + 1))
  const TRACK_NEAR = Array.from({ length: W }, (_, x) => {
    const near = TRACK_X.flatMap((px, i) => (Math.abs(x + 0.5 - px) > 7.2 ? [] : [i]))
    return near.length ? [near[0], near[near.length - 1]] : [0, -1]
  })
  const worn = (x, y) => {
    let best = -Infinity
    const [i0, i1] = TRACK_NEAR[x] ?? [0, -1]
    for (let i = i0; i <= i1; i++) best = Math.max(best, TRACK_R[i] - Math.hypot(x + 0.5 - TRACK_X[i], (y + 0.5 - TRACK_Y[i]) * 1.8))
    return best
  }
  // soft shade the wizard and the stones cast away from the crystal: [x, y, rx, ry]
  const SHADOWS = [[176, 199, 9, 1.6], [198, 195, 7, 1.8], [231, 188, 7, 1.6], [307, 188, 8, 1.6], [340, 193, 6, 1.8], [264, 199, 12, 2]]
  // the tower's shade on the ground, falling to the front left
  const TOWER_SHADE = [34, 189, 92, 189, 74, 196, 34, 203, 0, 205, 0, 189]
  // gentle mounds lit on their upper right: [x, y, rx, ry]
  const MOUNDS = [[60, 217, 54, 14], [168, 219, 34, 10], [368, 214, 46, 13], [290, 225, 44, 11]]
  // smooth value noise on a coarse grid of cw x ch px
  const smooth = (x, y, cw, ch, seed) => {
    const gx = x / cw
    const gy = y / ch
    const ix = Math.floor(gx)
    const iy = Math.floor(gy)
    const ux = (gx - ix) ** 2 * (3 - 2 * (gx - ix))
    const uy = (gy - iy) ** 2 * (3 - 2 * (gy - iy))
    const v = (i, j) => hash(ix + i + seed, iy + j)
    return (v(0, 0) * (1 - ux) + v(1, 0) * ux) * (1 - uy) + (v(0, 1) * (1 - ux) + v(1, 1) * ux) * uy
  }
  // the grass value at (x, y): patches, front rows darker, mounds, the crystal's light, cast shade
  const grassAt = (x, y, shade) => {
    let lum = 0.42 + (smooth(x, y, 30, 9, 11) - 0.5) * 0.36 + 0.08 * (x / W - 0.5) - 0.3 * span(y, 202, 214)
    for (let i = 0; i < MOUNDS.length; i++) {
      const m = MOUNDS[i]
      const nx = (x + 0.5 - m[0]) / m[2]
      const ny = (y + 0.5 - m[1]) / m[3]
      if (nx > -1 && nx < 1 && ny > -1 && ny < 1 && Math.hypot(nx, ny) < 1) lum += 0.06 + 0.3 * (0.55 * nx - 0.85 * ny)
    }
    lum += 0.22 * Math.max(0, 1 - Math.hypot((x + 0.5 - FLOOR[0]) / 84, (y + 0.5 - 197) / 22))
    if (shade) lum -= 0.3
    return lum < 0.25 ? "(" : lum < 0.5 ? ")" : lum < 0.68 ? "l" : "["
  }
  layer("near", [0, 174, W, 42], (b) => {
    const sh = keys(W, H)
    sh.poly(TOWER_SHADE, "x")
    for (const [x, y, rx, ry] of SHADOWS) sh.oval(x, y, rx, ry, "x")
    for (let x = 0; x < W; x++) {
      const t0 = nearTop(x)
      for (let y = t0 + 1; y < H; y++) b.set(x, y, grassAt(x, y, sh.get(x, y) === "x"))
    }
    // a lone px between four equal neighbours takes their value
    for (let y = 176; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const n = b.get(x - 1, y)
        if (n !== b.get(x, y) && n === b.get(x + 1, y) && n === b.get(x, y - 1) && n === b.get(x, y + 1)) b.set(x, y, n)
      }
    }
    for (let x = 0; x < W; x++) {
      const t0 = nearTop(x)
      b.set(x, t0, "[")
      if (hash(x, 3) < 0.22) b.set(x, t0 - 1, "[")
    }
    // the worn path: bare earth with a darker rim
    for (let y = 186; y < H; y++) {
      for (let x = 60; x < 214; x++) {
        const w = worn(x, y)
        if (w > 0 && stoneId(x, y) < 0) b.set(x, y, w > 1.4 ? "s" : "g")
      }
    }
    // grass tufts: three blades over a dark root, lit where the grass is lit
    for (let gy = 185; gy < 216; gy += 6) {
      for (let gx = (gy % 12) * 2; gx < W; gx += 13) {
        const x = gx + Math.floor(hash(gx, gy) * 9)
        const y = gy + Math.floor(hash(gy, gx) * 4)
        if (hash(x, y + 1) < 0.3 || y < nearTop(x) + 3 || stoneId(x, y) >= 0 || stoneId(x, y + 3) >= 0 || worn(x, y) > -2) continue
        const lit = "l[".includes(b.get(x, y - 1))
        for (const [dx, dy, k] of [[-1, -1, lit ? "[" : ")"], [0, -2, lit ? "]" : "["], [0, -1, lit ? "[" : ")"], [1, -1, lit ? "[" : ")"], [-1, 0, "("], [0, 0, "("], [1, 0, "("]]) b.set(x + dx, y + dy, k)
      }
    }
    // a few patches of bare earth
    for (const [x, y, rx] of [[30, 200, 7], [356, 209, 8], [96, 211, 5]]) {
      b.oval(x, y, rx, 2, (px, py) => (py + 0.5 < y ? "s" : "g"))
      b.rect(Math.round(x - rx / 2), Math.round(y - 2), Math.round(rx), 1, "E")
    }
    // small flowers in twos and threes: four petals round a gold eye over a stem
    for (const [x, y, k] of [[22, 210, "-"], [27, 212, "-"], [118, 197, "!"], [122, 199, "!"], [214, 211, "-"], [219, 213, "-"], [224, 210, "-"],
      [362, 198, "!"], [367, 200, "!"], [306, 212, "-"], [311, 210, "-"]]) {
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) b.set(x + dx, y + dy, k)
      b.set(x, y, "Y")
      b.set(x, y + 2, "(")
    }
    // pebbles: a lit top over a dark foot
    for (const [x, y] of [[158, 211], [194, 207], [352, 203], [8, 207], [246, 212]]) {
      b.rect(x - 1, y + 1, 4, 1, "(")
      b.rect(x - 1, y, 4, 1, "r")
      b.rect(x, y - 1, 2, 1, "q")
      b.set(x + 2, y, "R")
    }
    // the path's stones: lit top, dark under
    for (const [x, y, rx] of PATH) {
      b.oval(x, y + 1, rx, 2, "(")
      b.oval(x, y, rx, 2, (px, py) => (py + 0.5 < y - 1 ? "q" : py + 0.5 > y + 0.6 ? "r" : "R"))
    }
    // the paved floor: joints between stones, a lit top edge on each, the curb's face in front
    const [fx, fy] = FLOOR
    for (let y = 182; y < 216; y++) {
      for (let x = 204; x < 334; x++) {
        const id = stoneId(x, y)
        if (id < 0) {
          if (y + 0.5 > fy && stoneId(x, y - 1) >= 0) b.set(x, y, "T")
          else if (y + 0.5 > fy && stoneId(x, y - 2) >= 0) b.set(x, y, "t")
          continue
        }
        b.set(x, y, paveKey(x, y, id))
      }
    }
    // grass creeping over the curb
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + hash(i, 4)
      const x = Math.round(fx + Math.cos(a) * 60)
      const y = Math.round(fy + Math.sin(a) * 14) + 1
      b.set(x, y - 1, "[")
      b.set(x + 1, y - 1, ")")
      b.set(x, y, ")")
    }
  })

  // ---- props: rune stones, the crystal pedestal, mushrooms, ivy ----
  // rune stones: [centre x, base row, width, height, glyph]
  // carved glyphs: two branches off a stem, a spiral with a tail, a triangle under a stem, two chevrons over a bar
  const GLYPHS = [
    ["x....", "x..x.", "x.x..", "xx...", "x..x.", "x.x..", "xx...", "x...."],
    [".xxx.", "x...x", "x.x.x", "x.xx.", "x....", ".x...", "..xxx", "....."],
    ["..x..", "..x..", ".x.x.", ".x.x.", "x...x", "xxxxx", ".....", "..x.."],
    ["..x..", ".x.x.", "x...x", "..x..", ".x.x.", "x...x", ".....", "xxxxx"],
  ]
  // rough standing stones: [centre x, base row, glyph, lean in px at the top, glyph top above the base, outline as x, y pairs from the base centre]
  const STONES = [
    [205, 193, 0, -2, 22, [-7, 0, -8, -15.5, -7.5, -26.5, -5.5, -31.5, -2, -31, 0, -28.5, 1.5, -28.5, 6.5, -21, 7, -11, 7.5, 0]],
    [237, 186, 1, 1, 32, [-6.5, 0, -7, -12.5, -6, -24, -5, -35, -3.5, -43.5, -0.5, -47.5, 1.5, -46, 2, -42.5, 4.5, -42, 5, -33.5, 6, -22.5, 6.5, -11, 6.5, 0]],
    [301, 186, 2, 1.5, 25, [-8, 0, -8, -11, -7.5, -21, -6.5, -28, -4, -29.5, -2, -27.5, 0, -29.5, 3.5, -35, 6, -37, 7.5, -32, 8, -21, 9, -10, 8, 0]],
    [333, 191, 3, 2.5, 19, [-5.5, 0, -5, -11, -3.5, -21, 0, -27.5, 1.5, -24, 3.5, -24.5, 5, -17, 6, 0]],
  ]
  const stoneHeight = (pts) => -Math.min(...pts.filter((_, i) => i % 2))
  // each glyph's top left and rows, for lighting them
  const RUNES = STONES.map(([sx, base, g, lean, up, pts]) => ({ x: Math.round(sx + (lean * (up - 3)) / stoneHeight(pts) - 2.5), y: base - up, rows: GLYPHS[g] }))
  // the crystal over the pedestal: its middle, where its light comes from
  const GEM = [268, 164]
  // A stone in three slanting faces, lit on the side toward the crystal, with a lit top, a fracture and moss at the foot
  function runeStone(b, [sx, base, g, lean, , pts], seed) {
    const hgt = stoneHeight(pts)
    const s = keys(W, H)
    s.poly(pts.map((v, i) => (i % 2 ? base + v : sx + v - (lean * pts[i + 1]) / hgt)), "x")
    const side = sx < GEM[0] ? 1 : -1
    const tilt1 = hash(seed, 2) < 0.5 ? 1.1 : -1.1
    const tilt2 = hash(seed, 3) < 0.5 ? 0.9 : -0.9
    // a slanting break across the lower stone: the faces below it step sideways and its lip casts a line of shade
    const breakY = (x) => Math.round(base - hgt * 0.38 + (hash(seed, 5) < 0.5 ? 0.35 : -0.35) * (x - sx))
    for (let y = Math.floor(base - hgt) - 1; y < base; y++) {
      let L = W
      let R = -1
      for (let x = sx - 14; x < sx + 14; x++) if (s.get(x, y) === "x") { L = Math.min(L, x); R = Math.max(R, x) }
      if (R < 0) continue
      const f = (base - y) / hgt - 0.5
      const uAt = (x) => (side * (x + 0.5 - (L + R + 1) / 2)) / Math.max(1, (R + 1 - L) / 2)
      for (let x = L; x <= R; x++) {
        const below = y > breakY(x)
        const r1 = -0.45 + tilt1 * f + (below ? 0.2 : 0)
        const r2 = 0.35 + tilt2 * f - (below ? 0.15 : 0)
        const u = uAt(x)
        // the arris between the middle and the lit face catches a line of light
        let k = u < r1 ? "}" : u < r2 ? "<" : uAt(x - side) < r2 ? "|" : ">"
        if (y === breakY(x) + 1 && u >= r1) k = step(k, -1)
        else if (y === breakY(x) && u >= r1) k = step(k, 1)
        // a darker line round the stone keeps it apart from the mist; the lit top plane lies under it
        if (s.get(x, y - 1) !== "x") k = "}"
        else if (x === (side > 0 ? L : R)) k = "{"
        else if (x === (side > 0 ? R : L)) k = "}"
        else if (s.get(x, y - 2) !== "x") k = u < r1 ? "<" : "|"
        else if (s.get(x, y - 3) !== "x" && u >= r1) k = ">"
        if (y === base - 1) k = "{"
        b.set(x, y, k)
      }
    }
    const { x: gx, y: gy, rows } = RUNES[g]
    rows.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === "x") b.set(gx + i, gy + j, "{")
      else if ((rows[j - 1] ?? "")[i - 1] === "x" || row[i - 1] === "x") b.set(gx + i, gy + j, step(b.get(gx + i, gy + j), 1))
    }))
    moss(b, sx, base - 1, 6, 2.6, seed + 5)
  }
  // a mushroom: a stem and a domed cap with spots; kind 0 red, 1 glowing blue
  function mushroom(b, x, y, r, tall, kind) {
    const [dark, mid, lit, spot] = kind ? ["c", "C", "x", "W"] : ["&", "@", "%", "^"]
    b.rect(x, y - tall, r > 2.5 ? 2 : 1, tall, (px) => (px === x ? "~" : "-"))
    const cy = y - tall
    b.oval(x + 0.5 + (r > 2.5 ? 0.5 : 0), cy + 0.5, r, r * 0.75, (px, py) => {
      if (py > cy) return null
      if (py === cy) return dark
      return px + 0.5 > x + r * 0.3 && py < cy - r * 0.35 ? lit : mid
    })
    if (r > 2.5) {
      b.set(x - 1, cy - 2, spot)
      b.set(x + 2, cy - 1, spot)
      b.set(x + 3, cy - 1, spot)
    }
  }
  layer("props", [0, 136, 362, 80], (b) => {
    STONES.forEach((stone, i) => runeStone(b, stone, i * 7 + 3))
    // moss on the broken tops
    moss(b, 241, 145, 2.5, 1.4, 9)
    moss(b, 298, 157, 3, 1.5, 12)
    ivy(b, 233, 185, 18, 1)
    // the pedestal: two steps, a faceted shaft with a gold band, a capital and gold claws holding the floating crystal
    const facets = (x0, w, y, h, keysLR) => {
      for (let x = x0; x < x0 + w; x++) b.rect(x, y, 1, h, keysLR[Math.min(keysLR.length - 1, Math.floor(((x - x0) / w) * keysLR.length))])
    }
    facets(258, 21, 196, 3, "}<<>>|")
    b.rect(258, 196, 21, 1, ">")
    b.rect(258, 198, 21, 1, "{")
    facets(261, 15, 193, 3, "}<<>>|")
    b.rect(261, 193, 15, 1, ">")
    facets(264, 9, 179, 14, "{}<<>>>|}")
    b.rect(264, 186, 9, 1, "}")
    b.rect(265, 182, 7, 1, "Y")
    b.set(265, 182, "G")
    b.set(270, 182, "Z")
    facets(262, 13, 175, 4, "}<<>>>|")
    b.rect(262, 175, 13, 1, "|")
    b.rect(262, 178, 13, 1, "{")
    b.rect(264, 174, 9, 1, "G")
    b.rect(266, 174, 5, 1, "Y")
    for (const [x, k] of [[264, "G"], [268, "Y"], [272, "Z"]]) b.rect(x, 171, 1, 3, k)
    b.poly([268.5, 157, 272, 161, 272, 166, 268.5, 170, 265, 166, 265, 161], (x, y) => {
      const col = x < 267 ? 0 : x < 270 ? 1 : 2
      const keysAt = y < 161 ? ["x", "X", "W"] : y >= 166 ? ["c", "C", "x"] : ["C", "x", "X"]
      return keysAt[col]
    })
    for (const [x, y] of [[265, 161], [265, 165], [268, 157], [271, 165], [267, 169], [268, 169], [269, 169]]) b.set(x, y, "c")
    b.rect(270, 162, 1, 3, "W")
    // mushrooms: by the ledge, by the stones and a big cluster at the front left
    for (const [x, y, r, tall, kind] of [[100, 193, 2.2, 2, 0], [104, 194, 3.4, 3, 0], [109, 193, 2, 2, 0], [196, 193, 2, 2, 1], [200, 194, 2.6, 3, 1],
      [338, 198, 2.2, 2, 1], [343, 200, 3.2, 3, 1], [348, 199, 2, 2, 1], [150, 197, 2.2, 2, 0],
      [14, 213, 3.6, 4, 0], [22, 211, 4.6, 5, 0], [31, 214, 3.4, 3, 0], [38, 212, 2.2, 2, 0]]) mushroom(b, x, y, r, tall, kind)
  }, [31, 77])

  // ---- floating books ----
  // a closed book seen a little from above: the cover with a gold corner and mark, the page block, a clasp
  const CLOSED_BOOK = [".BBBBBBBBBBBBB.", "BGFFFFFFFFFFFLB", "BFFFGGGFFFFFFLB", "BFFFFFFFFFFFFLB", "BBBBBBBBBBBBBBB", "BPpPpPpPpPpPpPg", "BsssssssssssssB", ".BBBBBBBBBBBBB."]
  const closedBook = (cover) => CLOSED_BOOK.map((row) => [...row].map((ch) => cover[ch] ?? ch).join("")).join("\n")
  sprite("book_red", { w: 15, h: 8 }, grid(0, 0, closedBook({ B: "&", F: "@", L: "%", G: "Y", g: "Z", P: "^", p: "-", s: "~" })))
  sprite("book_blue", { w: 15, h: 8 }, grid(0, 0, closedBook({ B: "+", F: "*", L: "z", G: "Z", g: "Y", P: "^", p: "-", s: "~" })))
  // an open book: two pages in a shallow V with lines of text; its right page lifts and settles, 1200 ms a round
  const PAGE_LIFT = [[0, 520], [1, 200], [2, 280], [1, 200]]
  anim("book_open", { w: 15, h: 9, edge: "none" }, ...PAGE_LIFT.map(([lift, ms]) => frame({ ms }, (c) => {
    const b = keys(15, 9)
    for (let i = 0; i < 15; i++) {
      const left = i < 7
      const sag = left ? Math.floor((6 - i) / 3) : i === 7 ? 0 : Math.floor((i - 8) / 3)
      const up = !left && i > 7 ? Math.round((lift * (i - 7)) / 7) : 0
      const y0 = 2 + (i === 7 ? 1 : 0) - sag - up
      const y1 = 6 - (i === 7 ? 0 : 0)
      for (let y = y0; y <= y1; y++) b.set(i, y, y === y0 ? "^" : (y - y0) % 2 === 0 && i % 7 !== 0 && i !== 6 && i !== 8 ? "~" : i === 7 ? "-" : "^")
    }
    b.rect(1, 7, 13, 1, "+")
    b.rect(0, 7, 1, 1, "+")
    b.rect(14, 7, 1, 1, "+")
    b.rect(2, 8, 11, 1, "*")
    c.grid(0, 0, b.rows())
  })))
  // where each floats and how it bobs: [asset, x, y, rounds a loop, phase]
  const BOOKS = [["book_open", 122, 150, 2, 0], ["book_red", 138, 162, 3, 2], ["book_blue", 154, 146, 2, 4]]

  // ---- fireflies: lights on closed paths that pulse, each going round a whole number of times ----
  // [x, y, reach x, reach y, rounds x, rounds y, phase, pulses a loop]
  const FLIES = [[96, 176, 10, 5, 1, 2, 0.3, 3], [112, 186, 8, 4, 2, 1, 1.7, 4], [150, 174, 12, 6, 1, 2, 2.9, 3], [196, 172, 9, 6, 2, 3, 0.8, 5],
    [334, 180, 10, 5, 1, 2, 4.1, 4], [356, 196, 7, 6, 2, 1, 5.2, 3], [44, 196, 12, 5, 1, 2, 3.3, 4], [22, 186, 8, 6, 2, 1, 1.1, 5], [138, 136, 9, 7, 1, 2, 2.2, 3]]
  // they fly within this box: [x, y, w, h]
  const FLY_BOX = [8, 126, 366, 80]
  fx("fireflies", { w: FLY_BOX[2], h: FLY_BOX[3], pivot: [0, 0], loop: true, ms: Array(LOOP / 40).fill(40) }, (c) => {
    flyLight(c)
    const p = c.t / LOOP
    for (const [x0, y0, ax, ay, kx, ky, ph, pulses] of FLIES) {
      const x = Math.round(x0 + ax * Math.sin(TAU * kx * p + ph)) - FLY_BOX[0]
      const y = Math.round(y0 + ay * Math.sin(TAU * ky * p + ph * 1.7)) - FLY_BOX[1]
      const glow = Math.sin(TAU * pulses * p + ph * 2)
      if (glow < -0.55) continue
      if (glow > 0.2) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.px(x + dx, y + dy, glow > 0.6 ? "]" : "[")
      c.px(x, y, glow > -0.1 ? "?" : "]")
    }
  })

  // ---- the wizard ----
  // His canvas, with the foot column and the ground edge under his boots
  const WZ = { w: 36, h: 66, fx: 18, fy: 64 }
  const ARM_DOWN = 62
  const ARM_UP = -40
  // the wind off the circle while he channels: [hem sway, hat tip, beard] drawings, 160 ms each, the hem first, hat and beard after;
  // stronger at the climax
  const WIND = [[-1, -2, -1], [-2, -2, -1], [-2, -3, -2]]
  const GUST = [[-1, -3, -1], [-2, -3, -1], [-2, -4, -2]]
  const windAt = (t, table, from) => table[Math.floor((t - from) / 160) % 3]
  // his pose at t ms: breath and crouch move the head and shoulders (px, up is -1), sway moves the hem, tip the hat's point,
  // arm is the near arm's angle (degrees, 0 forward, 90 down), lift raises hand and staff (px); beard moves the beard's point,
  // lean the head back (px), reach lengthens the arm (px), flare widens the hem (px), still keeps the arm off the breath
  function poseAt(t) {
    const idleBreath = t % 1200 < 600 ? -1 : 0
    const idleSway = (t + 1080) % 1200 < 600 ? 1 : 0
    const rest = { beard: 0, lean: 0, reach: 0, flare: 0, still: 0 }
    let pose = { ...rest, breath: idleBreath, crouch: 0, sway: idleSway, tip: -idleSway, arm: ARM_DOWN, lift: 0 }
    const wind = (table, from, more) => {
      const [sway, tip, beard] = windAt(t, table, from)
      return { ...rest, breath: 0, crouch: 0, sway, tip, beard, arm: ARM_UP, lift: 0, ...more }
    }
    if (t >= RAISE && t < RAISED) {
      const arm = ARM_DOWN + (ARM_UP - ARM_DOWN) * easeIO(span(t, RAISE + 160, RAISED - 60))
      pose = { ...rest, breath: 0, crouch: t < RAISE + 240 ? 1 : 0, sway: t >= RAISE + 240 ? -1 : 0, tip: t >= RAISE + 240 ? -2 : 0, arm, lift: 0 }
    } else if (t >= RAISED && t < RELEASE - 160) {
      // channelling: hem, hat and beard blown back by the power, a breath of 1 px, the staff held still
      const breath = (t - RAISED) % 1200 < 600 ? 0 : -1
      pose = t < RAISED + 100 ? { ...rest, breath: 0, crouch: 0, sway: -1, tip: -2, arm: ARM_UP, lift: 0 } : wind(WIND, RAISED + 100, { breath, still: 1 })
    } else if (t >= RELEASE - 160 && t < RELEASE) {
      // the dip before the release: head, shoulder and staff down
      pose = wind(WIND, t, t < RELEASE - 80 ? { arm: ARM_UP + 2 } : { crouch: 1, arm: ARM_UP + 4 })
    } else if (t >= RELEASE && t < LOWER) {
      // the release: he leans back and pushes the staff up, the body first, then the robe flares and hat and beard stream back;
      // held through the climax, then the body eases down first
      const body = t < RELEASE + 40 || (t >= LOWER - 140 && t < LOWER - 100) ? { breath: -1, lean: -1, arm: ARM_UP - 5, reach: 0.5 }
        : t < LOWER - 140 ? { breath: -1, lean: -1, arm: ARM_UP - 10, reach: 1, lift: 1 } : { still: 1 }
      pose = t < RELEASE + 80 ? wind(WIND, t, body) : t < LOWER - 60 ? wind(GUST, RELEASE + 80, { ...body, flare: 1 }) : wind(WIND, t, body)
    } else if (t >= LOWER && t < LOWERED) {
      const arm = ARM_UP + (ARM_DOWN - ARM_UP) * easeIO(span(t, LOWER, LOWERED - 200))
      const tap = t >= LOWERED - 200 && t < LOWERED - 80
      pose = { ...rest, breath: 0, crouch: tap ? 1 : 0, sway: t >= LOWERED - 160 ? 1 : 0, tip: t < LOWER + 120 ? -2 : -1, beard: t < LOWER + 120 ? -1 : 0, arm, lift: 0 }
    }
    return pose
  }
  // the staff's head: a gem held by two wooden claws over the staff's top (rows from the top, the staff in columns 2-3)
  const STAFF_HEAD = ["..XW..", ".DxXe.", ".DCxe.", "..De.."]
  const STAFF_LONG = 40
  // He faces right: robe, boots, face, beard, hat, then the staff, the near sleeve and the mitten each lined in black where they cross him
  function drawWizard(pose) {
    const b = keys(WZ.w, WZ.h)
    const owner = new Array(WZ.w * WZ.h).fill(0)
    const X = (x) => WZ.fx + x
    const Y = (y) => WZ.fy + y
    // the box round a buffer's drawn px, m px wider on each side and kept on the canvas: [x0, y0, x1, y1]
    const boxOf = (a, m) => {
      let x0 = WZ.w
      let y0 = WZ.h
      let x1 = -1
      let y1 = -1
      for (let i = 0; i < a.length; i++) {
        if (a[i] === ".") continue
        const x = i % WZ.w
        const y = (i - x) / WZ.w
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
      return [Math.max(0, x0 - m), Math.max(0, y0 - m), Math.min(WZ.w - 1, x1 + m), Math.min(WZ.h - 1, y1 + m)]
    }
    // draws one part: with line, a black ring first where it lies over parts already drawn
    const part = (id, line, draw) => {
      const p = keys(WZ.w, WZ.h)
      draw(p)
      if (line) {
        const [x0, y0, x1, y1] = boxOf(p.a, 1)
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (p.get(x, y) !== ".") continue
            const near = p.get(x - 1, y) !== "." || p.get(x + 1, y) !== "." || p.get(x, y - 1) !== "." || p.get(x, y + 1) !== "."
            if (near && b.get(x, y) !== "." && owner[y * WZ.w + x] !== id) b.set(x, y, "k")
          }
        }
      }
      for (let i = 0; i < p.a.length; i++) {
        if (p.a[i] !== ".") {
          b.a[i] = p.a[i]
          owner[i] = id
        }
      }
    }
    const { breath, crouch, sway, tip, arm, lift, beard, lean, reach, flare, still } = pose
    const dy = breath + crouch
    const s = sway
    const fl = flare
    // head, hat and beard lean with the upper body
    const XL = (x) => X(x + lean)
    // the robe: shoulders to a flared hem, dark at the back, lit at the front, two folds, a gold hem and a rope belt
    part(1, false, (p) => {
      const pts = [XL(-3.5), Y(-19 + dy), XL(2.5), Y(-19 + dy), XL(4), Y(-16 + dy), X(4.5), Y(-11), X(6.5 + s + fl), Y(-1), X(-6.5 + s - fl), Y(-1), X(-5), Y(-9), XL(-4.5), Y(-15 + dy)]
      p.poly(pts, (x, y) => {
        const rx = x - WZ.fx
        const ry = y - WZ.fy
        const back = -4.5 - (ry > -9 ? ((ry + 9) / 8) * (2 - s + fl) : 0) + (ry < -15 ? 1 + lean : 0)
        const front = 3.5 + (ry > -11 ? ((ry + 11) / 10) * (2 + s + fl) : 0)
        if (ry === -2) return "Y"
        if (ry === -11) return rx === 3 ? "G" : "Y"
        const fold1 = Math.round(-1.5 + ((ry + 10) / 8) * (s - 1))
        const fold2 = Math.round(2 + ((ry + 10) / 8) * (s + 1))
        if (ry > -10 && (rx === fold1 || rx === fold2)) return "a"
        if (rx < back + 2) return "a"
        if (rx > front - 1) return "z"
        return "A"
      })
      p.set(X(3), Y(-10), "Y")
      p.set(X(3), Y(-9), "G")
    })
    // boots peeking under the hem
    part(2, false, (p) => {
      p.rect(X(2), Y(-1), 4, 1, "w")
      p.set(X(5), Y(-1), "d")
      p.rect(X(-4), Y(-1), 3, 1, "w")
    })
    // the face in profile: skin, nose, an eye under the brim, grey hair at the back
    part(3, false, (p) => {
      p.rect(XL(-2), Y(-23 + dy), 2, 3, "~")
      p.rect(XL(0), Y(-23 + dy), 4, 2, "B")
      p.set(XL(0), Y(-23 + dy), "b")
      p.set(XL(4), Y(-22 + dy), "B")
      p.set(XL(2), Y(-23 + dy), "k")
    })
    // the hat: a wide brim and a cone bending back to its point, a gold band
    part(5, false, (p) => {
      p.rect(XL(-5), Y(-25 + dy), 11, 1, "A")
      p.rect(XL(-6), Y(-24 + dy), 13, 1, "a")
      p.set(XL(5), Y(-25 + dy), "z")
      p.poly([XL(-3.5), Y(-25 + dy), XL(3.5), Y(-25 + dy), XL(2), Y(-30 + dy), XL(0.5), Y(-32.5 + dy), XL(-3 + tip), Y(-34 + dy), XL(-1.5 + tip * 0.5), Y(-32 + dy), XL(-2.2), Y(-29 + dy)], (x, y) => {
        const rx = x - WZ.fx - lean
        if (y === Y(-26 + dy)) return "Y"
        return rx >= 2 || (rx >= 1 && y < Y(-28 + dy)) ? "z" : rx <= -2 ? "a" : "A"
      })
    })
    // the near arm: shoulder to hand at a fixed length (longer by reach when he thrusts); the sleeve widens to a gold cuff and hangs
    // open when raised
    const sx = 2
    const sy = -18 + crouch + (still ? 0 : breath)
    const ang = (arm * Math.PI) / 180
    const ux = Math.cos(ang)
    const uy = Math.sin(ang)
    const hx = Math.round(sx + (9 + reach) * ux)
    const hy = Math.round(sy + (9 + reach) * uy) - lift
    // the staff, held upright in the hand: its foot on the ground when the arm hangs
    const top = hy - (STAFF_LONG - 10)
    part(6, true, (p) => {
      p.rect(X(hx - 1), Y(top), 1, STAFF_LONG, "D")
      p.rect(X(hx), Y(top), 1, STAFF_LONG, "e")
      STAFF_HEAD.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ".") p.set(X(hx - 3 + i), Y(top - 4 + j), ch) }))
    })
    part(7, true, (p) => {
      const nx = -uy
      const ny = ux
      const cxl = sx + (7 + reach) * ux
      const cyl = sy + (7 + reach) * uy - lift * 0.6
      const drape = clamp((20 - arm) / 60, 0, 1)
      const low = ny > 0 ? 1 : -1
      const lx = cxl + nx * 2.7 * low
      const ly = cyl + ny * 2.7 * low
      const pts = [sx - nx * 2.2, sy - ny * 2.2, cxl - nx * 2.7, cyl - ny * 2.7, cxl + nx * 2.7, cyl + ny * 2.7]
      if (low > 0) pts.push(lx - 1.5 * drape, ly + 3 * drape)
      pts.push(sx + nx * 2.2, sy + ny * 2.2)
      p.poly(pts.map((v, i) => (i % 2 ? Y(v) : X(v))), (x, y) => {
        const rx = x + 0.5 - X(sx)
        const ry = y + 0.5 - Y(sy)
        const along = rx * ux + ry * uy
        if (along > 5.8 + reach) return "Y"
        const lit = rx * 0.6 - ry * 0.8 - (cxl - sx) * 0.3 + (cyl - sy) * 0.4
        return lit > 1.4 ? "z" : lit < -1.6 ? "a" : "A"
      })
    })
    // the beard: a moustache under the nose falling to a point on the chest, over the sleeve's top; beard moves the point
    part(4, false, (p) => {
      p.poly([XL(-1), Y(-21 + dy), XL(4.5), Y(-21 + dy), XL(4.2), Y(-19 + dy), XL(3.4 + beard * 0.4), Y(-16 + dy), XL(2.4 + beard * 0.85), Y(-12.5 + dy),
        XL(1.5 + beard), Y(-11.5 + dy), XL(0.6 + beard * 0.8), Y(-13 + dy), XL(-0.6 + beard * 0.3), Y(-17 + dy), XL(-1), Y(-19 + dy)], (x, y) => {
        const rx = x - WZ.fx - lean
        const ry = y - WZ.fy - dy
        return rx <= -1 || ry > -14 || (rx === 1 && ry > -19) ? "-" : "^"
      })
    })
    // the mitten over the staff
    part(8, true, (p) => {
      p.rect(X(hx - 1), Y(hy - 1), 3, 3, "B")
      p.set(X(hx - 1), Y(hy + 1), "b")
    })
    // the outer line all round; the passes after it look only within 2 px of him
    const [x0, y0, x1, y1] = boxOf(b.a, 2)
    const out = b.a.slice()
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (b.get(x, y) !== ".") continue
        if (b.get(x - 1, y) !== "." || b.get(x + 1, y) !== "." || b.get(x, y - 1) !== "." || b.get(x, y + 1) !== ".") out[y * WZ.w + x] = "k"
      }
    }
    b.a.splice(0, b.a.length, ...out)
    // line px with no colour round them go; clear px shut inside him (between sleeve, hand and staff) are lined too
    const opaque = (x, y) => b.get(x, y) !== "."
    const colour = (x, y) => opaque(x, y) && b.get(x, y) !== "k"
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (b.get(x, y) !== "k") continue
        let any = false
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) any = any || colour(x + i, y + j)
        if (!any) b.a[y * WZ.w + x] = "."
      }
    }
    // clear px reached from the box's edge are outside him, as is all beyond the box
    const outside = new Uint8Array(WZ.w * WZ.h).fill(1)
    const stack = []
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        outside[y * WZ.w + x] = 0
        if (x === x0 || x === x1 || y === y0 || y === y1) stack.push(x, y)
      }
    }
    while (stack.length) {
      const y = stack.pop()
      const x = stack.pop()
      if (x < x0 || y < y0 || x > x1 || y > y1 || outside[y * WZ.w + x] || opaque(x, y)) continue
      outside[y * WZ.w + x] = 1
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1)
    }
    for (let i = 0; i < b.a.length; i++) if (b.a[i] === "." && !outside[i]) b.a[i] = "k"
    return { rows: b.rows(), head: [X(hx), Y(top - 3)] }
  }
  // his frames: a drawing every 40 ms, a run of the same drawing joined into one frame
  const WIZ_FRAMES = []
  const drawn = {}
  for (let t = 0; t < LOOP; t += 40) {
    const pose = poseAt(t)
    const key = JSON.stringify(pose)
    const f = (drawn[key] ??= drawWizard(pose))
    const last = WIZ_FRAMES[WIZ_FRAMES.length - 1]
    if (last && last.rows === f.rows) last.ms += 40
    else WIZ_FRAMES.push({ ...f, ms: 40, at: t })
  }
  anim("wizard", { w: WZ.w, h: WZ.h, pivot: [WZ.fx, WZ.fy], figure: true, points: { staff: WIZ_FRAMES.map((f) => f.head) } },
    ...WIZ_FRAMES.map((f) => frame({ ms: f.ms }, grid(0, 0, f.rows))))
  // where he stands: his feet on the floor row 198
  const WIZ = [180, 199]
  // the staff's gem in the scene at t ms
  const staffHead = (t) => {
    const f = WIZ_FRAMES.findLast((g) => g.at <= ((t % LOOP) + LOOP) % LOOP)
    return [WIZ[0] - WZ.fx + f.head[0], WIZ[1] - WZ.fy + f.head[1]]
  }

  // ---- the effects: the floor circle, the crystal's pillar, the runes, the light and the sparks ----
  const easeOut = (u) => 1 - (1 - u) ** 3
  const easeIn = (u) => u * u * u
  // smooth noise along a line, for the pillar's grain
  const wave1 = (x, seed) => {
    const i = Math.floor(x)
    const u = x - i
    const s = u * u * (3 - 2 * u)
    return hash(i, seed) * (1 - s) + hash(i + 1, seed) * s
  }
  // the effect's keys, dim to white-hot, and the key for a level (null below the dimmest)
  const HEAT = { c: 1, C: 2, x: 3, X: 4, W: 5 }
  const hotKey = (v) => (v > 1.15 ? "W" : v > 0.8 ? "X" : v > 0.5 ? "x" : v > 0.28 ? "C" : v > 0.1 ? "c" : null)
  // a key that thins out instead of darkening: the middle blue on a checker only, the darkest not at all
  const thinKey = (k, x, y) => (k === "c" || (k === "C" && !((x + y) & 1)) ? null : k)
  // A layer over a box [x, y, w, h] of the scene where the hotter key wins, drawn in scene px and put on the fx's canvas as one grid;
  // run(x0, x1, y, k) fills a row
  function pen([bx, by, bw, bh]) {
    const codes = new Uint8Array(bw * bh).fill(46)
    const heat = new Uint8Array(bw * bh)
    let top = bh
    let bottom = -1
    let left = bw
    let right = -1
    const put = (x, y, k) => {
      if (x < 0 || y < 0 || x >= bw || y >= bh) return
      const j = y * bw + x
      const h = HEAT[k]
      if (heat[j] >= h) return
      heat[j] = h
      codes[j] = k.charCodeAt(0)
      if (y < top) top = y
      if (y > bottom) bottom = y
      if (x < left) left = x
      if (x > right) right = x
    }
    return {
      set(px, py, k) {
        if (k) put(Math.round(px) - bx, Math.round(py) - by, k)
      },
      run(x0, x1, py, k) {
        const y = py - by
        if (!k || y < 0 || y >= bh) return
        const h = HEAT[k]
        const code = k.charCodeAt(0)
        let first = -1
        let last = -1
        for (let x = Math.max(0, x0 - bx), end = Math.min(bw - 1, x1 - bx), j = y * bw + x; x <= end; x++, j++) {
          if (heat[j] >= h) continue
          heat[j] = h
          codes[j] = code
          if (first < 0) first = x
          last = x
        }
        if (first < 0) return
        if (y < top) top = y
        if (y > bottom) bottom = y
        if (first < left) left = first
        if (last > right) right = last
      },
      // only the rows and columns drawn go on the canvas
      done(c) {
        if (bottom < top) return
        const rows = []
        for (let y = top; y <= bottom; y++) rows.push(String.fromCharCode.apply(null, codes.subarray(y * bw + left, y * bw + right + 1)))
        c.grid(left, top, rows.join("\n"))
      },
    }
  }
  // an effect's canvas over a box of the scene, and a scene point in its px
  const boxed = ([x, y, w, h], ms) => ({ w, h, pivot: [0, 0], loop: true, ms })
  const inBox = (box, [x, y]) => [x - box[0], y - box[1]]
  const EVERY_40 = Array(LOOP / 40).fill(40)
  // the climax: a flash at the release, the flare held while he holds the staff up, then easing out as he lowers it
  const HOLD_END = RELEASE + 700
  const boostAt = (t) => (t < RELEASE ? 0 : t < RELEASE + 160 ? 1 : t < HOLD_END ? 0.8 + 0.2 * Math.exp(-(t - RELEASE - 160) / 160) : 0.8 * (1 - easeIO(span(t, HOLD_END, LOWERED))))
  // a 4 x 4 Bayer order, for dithered fades
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  // everything fades out from the lowering, gone by FADED
  const FADED = LOWER + 1020
  const fadeAt = (t) => easeOut(span(t, LOWER, FADED))

  // The circle on the paved floor, in the floor's perspective: a point at rho (share of its radii) and angle a
  const floorAt = (rho, a) => [FLOOR[0] - 0.5 + FLOOR[2] * rho * Math.cos(a), FLOOR[1] - 0.5 + FLOOR[3] * rho * Math.sin(a)]
  // how far round a ring is traced from angle a0 both ways (0 to PI)
  const traced = (t, from, to) => Math.PI * easeIO(span(t, from, to))
  const angleOff = (a, a0) => Math.abs(((a - a0 + 3 * Math.PI) % TAU) - Math.PI)
  // the turn of the glyph ring (the star turns back), easing in over 500 ms from TURN: a turn in 14 s at full speed
  const SPIN = TAU / 14000
  const TURN = RAISE + 500
  const turnAt = (t) => (t < TURN ? 0 : t < TURN + 500 ? (SPIN * (t - TURN) ** 2) / 1000 : SPIN * (t - TURN - 250))
  // the circle's level: drawn in, a bright spot going round it while he channels, the climax, then fading
  const circleLevel = (t) => (1 + 0.9 * boostAt(t)) * (1 - 0.3 * fadeAt(t))
  // glyphs on the band, 3 x 2 marks, upright
  const MARKS = [["x.x", ".x."], ["xxx", "x.."], [".x.", "xxx"], ["x..", "xxx"], ["xx.", "..x"], [".xx", "x.."], ["x.x", "xxx"]]
  const GLYPH_N = 14
  // a ring's px, each once, with the angle it lies at and its cos and sin: { x, y, a, c, s }, worked out once
  const ringPts = (rho) => {
    const x = []
    const y = []
    const a = []
    const c = []
    const s = []
    const seen = new Set()
    const n = Math.ceil(TAU * rho * FLOOR[2] * 1.5)
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU
      const px = Math.round(FLOOR[0] - 0.5 + FLOOR[2] * rho * Math.cos(ang))
      const py = Math.round(FLOOR[1] - 0.5 + FLOOR[3] * rho * Math.sin(ang))
      if (seen.has(py * W + px)) continue
      seen.add(py * W + px)
      x.push(px)
      y.push(py)
      a.push(ang)
      c.push(Math.cos(ang))
      s.push(Math.sin(ang))
    }
    return { x, y, a, c, s }
  }
  // the paving's joints inside the circle, which light as the wave crosses them: x, y, rho in a row
  const JOINTS = []
  for (let y = 182; y < H; y++) {
    for (let x = 204; x < 334; x++) {
      const id = stoneId(x, y)
      if (id < 0 || id >= 300) continue
      const side = x + 0.5 < FLOOR[0] ? stoneId(x - 1, y) : stoneId(x + 1, y)
      const up = stoneId(x, y - 1)
      if ((side >= 0 && side !== id) || (up >= 0 && up !== id)) JOINTS.push(x, y, Math.hypot((x + 0.5 - FLOOR[0]) / FLOOR[2], (y + 0.5 - FLOOR[1]) / FLOOR[3]))
    }
  }
  // the circle's rings: [rho, traced from, traced to, from angle, level, seed, thick near half, one pen going round, px]; the outer one
  // (traced by the staff's thread) with a glow ring outside it, the band's inner ring and the ring round the pedestal
  const RINGS_FX = [[0.96, RAISE + 100, RAISED + 100, Math.PI, 0.95, 1, true, true], [1.02, RAISE + 200, RAISED + 200, Math.PI, 0.36, 2, false, true],
    [0.72, RAISE + 400, RAISED + 300, 0, 0.8, 3, false, false], [0.36, RAISE + 550, RAISED + 400, Math.PI / 2, 0.75, 4, true, false]].map((r) => [...r, ringPts(r[0])])
  // the outer ring's pen, which the staff's thread follows round from the left, near side first
  const penAt = (t) => floorAt(0.96, Math.PI - TAU * easeIO(span(t, RAISE + 100, RAISED + 100)))
  // the paving inside the circle a step darker while it is open, so its lines read whole over the joints: it follows the outer
  // ring's pen round and shrinks to the middle as the circle fades. Each row of DARK_BOX: its darker keys, how far round from the
  // pen's start each px lies (growing along a near row, falling along a far one), its height from the middle in radii
  const DARK_BOX = [210, 184, 118, 29]
  const DARK_KEY = { R: "r", r: "T", T: "t", q: "R" }
  const DARK_ROWS = []
  for (let y = DARK_BOX[1]; y < DARK_BOX[1] + DARK_BOX[3]; y++) {
    const dy = (y + 0.5 - FLOOR[1]) / FLOOR[3]
    let dark = ""
    const off = []
    for (let x = DARK_BOX[0]; x < DARK_BOX[0] + DARK_BOX[2]; x++) {
      const id = stoneId(x, y)
      const dx = (x + 0.5 - FLOOR[0]) / FLOOR[2]
      dark += id >= 0 && Math.hypot(dx, dy) < 0.93 ? DARK_KEY[paveKey(x, y, id)] ?? "." : "."
      off.push((((Math.PI - Math.atan2(dy, dx)) % TAU) + TAU) % TAU)
    }
    DARK_ROWS.push({ dark, off, dy })
  }
  const DARK_BLANK = ".".repeat(DARK_BOX[2])
  // the rows shown when the pen has gone s round and the dark reaches rho lim: one run of each row
  const darkRows = (s, lim) => DARK_ROWS.map(({ dark, off, dy }) => {
    if (dy * dy >= lim * lim) return DARK_BLANK
    const hw = FLOOR[2] * Math.sqrt(lim * lim - dy * dy)
    let a = Math.max(0, Math.floor(FLOOR[0] - 0.5 - hw - DARK_BOX[0]) + 1)
    let b = Math.min(DARK_BOX[2] - 1, Math.ceil(FLOOR[0] - 0.5 + hw - DARK_BOX[0]) - 1)
    if (s < TAU) {
      // the first px past the pen along the row
      let lo = 0
      let hi = off.length
      while (lo < hi) {
        const m = (lo + hi) >> 1
        if (dy >= 0 ? off[m] <= s : off[m] > s) lo = m + 1
        else hi = m
      }
      if (dy >= 0) b = Math.min(b, lo - 1)
      else a = Math.max(a, lo)
    }
    return a > b ? DARK_BLANK : DARK_BLANK.slice(0, a) + dark.slice(a, b + 1) + DARK_BLANK.slice(b + 1)
  }).join("\n")
  const DARK_FULL = darkRows(TAU, 1)
  // the ground's top row in each column, for cutting the wave at the gorge's lip
  const NEAR_TOP = Array.from({ length: W }, (_, x) => nearTop(x))
  // the wave the release sends across the ground: its rho at t, or 0
  const waveAt = (t, lag = 0) => {
    const u = span(t, RELEASE + lag, RELEASE + lag + 900)
    return u > 0 && u < 1 ? 0.98 + 2.9 * easeOut(u) : 0
  }
  // the circle and the wave lie on the ground's rows
  const CIRCLE_BOX = [43, 179, 341, 37]
  // 40 ms frames while it is traced and while the wave runs, 80 ms while it only turns or fades
  const CIRCLE_MS = [1080, ...Array(33).fill(40), ...Array(21).fill(80), ...Array(28).fill(40), ...Array(10).fill(80)]
  fx("fx_circle", boxed(CIRCLE_BOX, CIRCLE_MS), (c) => {
    const t = c.t
    if (t < RAISE + 80 || t >= FADED + 40) return
    const p = pen(CIRCLE_BOX)
    const lv = circleLevel(t)
    const fade = fadeAt(t)
    const turn = turnAt(t)
    const spot = t > RAISED ? (t - RAISED) * SPIN * 3 : 0
    const cs = Math.cos(spot)
    const ss = Math.sin(spot)
    // a point's level from its direction (cos, sin): near half brighter, the spot going round, dashes breaking up as it fades
    const at = (ca, sa, base, id) => {
      if (fade > 0 && hash(Math.floor((((Math.atan2(sa, ca) + turn) % TAU) + TAU) % TAU / (TAU / 40)), id) < fade * 1.3) return 0
      const lit = Math.max(0, ca * cs + sa * ss)
      const lit3 = lit * lit * lit
      return (base * (sa > 0 ? 1 : 0.72) + 0.35 * lit3 * lit3) * lv
    }
    const ring = ([rho, from, to, a0, base, id, thick, one, pts]) => {
      const s = one ? TAU * easeIO(span(t, from, to)) : traced(t, from, to)
      if (s <= 0) return
      const open = s < (one ? TAU : Math.PI)
      for (let i = 0; i < pts.a.length; i++) {
        const a = pts.a[i]
        if (open && (one ? (((a0 - a) % TAU) + TAU) % TAU : angleOff(a, a0)) > s) continue
        const v = at(pts.c[i], pts.s[i], base, id)
        p.set(pts.x[i], pts.y[i], hotKey(v))
        if (thick && pts.s[i] > 0.3) p.set(pts.x[i], pts.y[i] + 1, hotKey(v * 0.7))
      }
      // the pens' heads while it is traced (the dim glow ring has none)
      if (open && base > 0.5) for (const a of one ? [a0 - s] : [a0 + s, a0 - s]) {
        const [x, y] = floorAt(rho, a)
        p.set(x, y, "W")
        p.set(x - 1, y, "X")
        p.set(x + 1, y, "X")
        p.set(x, y - 1, "x")
      }
    }
    RINGS_FX.forEach(ring)
    // glyphs on the band, each lighting with a flash, turning with the band
    for (let i = 0; i < GLYPH_N; i++) {
      const on = RAISE + 700 + i * 40
      if (t < on) continue
      const a = (i / GLYPH_N) * TAU + turn
      const flash = t < on + 80 ? 0.5 : 0
      const v = at(Math.cos(a), Math.sin(a), 0.8, 10 + i) + flash * lv
      const [gx, gy] = floorAt(0.84, a)
      MARKS[i % MARKS.length].forEach((row, j) => [...row].forEach((ch, k) => ch === "x" && p.set(gx - 1 + k, gy - 1 + j, hotKey(v))))
    }
    // the star: two triangles turning back the other way, each line drawn out from its vertex
    const vert = (i) => [Math.cos((i / 6) * TAU - turn - Math.PI / 2) * 0.72, Math.sin((i / 6) * TAU - turn - Math.PI / 2) * 0.72]
    for (let l = 0; l < 6; l++) {
      const grow = easeIO(span(t, RAISE + 700 + l * 70, RAISE + 950 + l * 70))
      if (grow <= 0) continue
      const from = l < 3 ? 2 * l : 2 * (l - 3) + 1
      const [ax, ay] = vert(from)
      const [bx, by] = vert(from + 2)
      const n = 90
      for (let i = 0; i <= n * grow; i++) {
        const u = ax + ((bx - ax) * i) / n
        const v = ay + ((by - ay) * i) / n
        const r = Math.hypot(u, v)
        const lev = at(u / r, v / r, 0.62, 20 + l) * (r < 0.4 ? 0.8 : 1)
        p.set(FLOOR[0] - 0.5 + FLOOR[2] * u, FLOOR[1] - 0.5 + FLOOR[3] * v, hotKey(lev))
      }
      if (grow >= 1) {
        const [x, y] = [FLOOR[0] - 0.5 + FLOOR[2] * ax, FLOOR[1] - 0.5 + FLOOR[3] * ay]
        p.set(x, y, hotKey(1.2 * lv))
      }
    }
    // the wave: two rings running out across the ground, 2 px with a bright crest on the outside, cut at the gorge's lip and fading out
    // before the scene's edges
    for (const [lag, power] of [[0, 1.5], [160, 0.9]]) {
      const rho = waveAt(t, lag)
      if (!rho) continue
      const u = (rho - 0.98) / 2.9
      const v0 = power * (1 - u) ** 0.8
      const n = Math.ceil(TAU * rho * FLOOR[2])
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU
        const sa = Math.sin(a)
        const x = Math.round(FLOOR[0] - 0.5 + FLOOR[2] * rho * Math.cos(a))
        if (x < 0 || x >= W) continue
        const y = Math.round(FLOOR[1] - 0.5 + FLOOR[3] * rho * sa)
        if (y <= NEAR_TOP[x] + 1) continue
        const v = v0 * span(H - 4 - y, 0, 8) * span(x, 2, 26) * span(W - 3 - x, 0, 24)
        // the trail 1 px inward (across on the steep sides, up or down on the flat parts); dim parts thin out in a checker
        const ix = -Math.cos(a) * FLOOR[2]
        const iy = -sa * FLOOR[3]
        const il = Math.max(Math.abs(ix), Math.abs(iy))
        p.set(x, y, thinKey(hotKey(v * 1.1), x, y))
        const tx = x + Math.round(ix / il)
        const ty = y + Math.round(iy / il)
        p.set(tx, ty, thinKey(hotKey(v * 0.6), tx, ty))
      }
    }
    // the paving's joints light where the wave has just passed and stay a while
    const wr = waveAt(t)
    if (t >= RELEASE && t < LOWERED) {
      const stay = 0.75 * (1 - span(t, RELEASE + 200, RELEASE + 700))
      for (let i = 0; i < JOINTS.length; i += 3) {
        const rho = JOINTS[i + 2]
        const d = wr - rho
        const v = Math.max(wr && d > 0 && d < 0.7 ? 0.95 * (1 - d / 0.7) : 0, rho < 0.98 ? stay : 0)
        if (v > 0.3) p.set(JOINTS[i], JOINTS[i + 1], hotKey(Math.min(0.75, v)))
      }
    }
    const darkTo = TAU * easeIO(span(t, RAISE + 100, RAISED + 100))
    const darkIn = 0.93 * (1 - fadeAt(t))
    if (darkTo > 0 && darkIn > 0.05) c.grid(DARK_BOX[0] - CIRCLE_BOX[0], DARK_BOX[1] - CIRCLE_BOX[1], darkTo >= TAU && darkIn >= 0.93 ? DARK_FULL : darkRows(darkTo, darkIn))
    p.done(c)
  })

  // The crystal's pillar: a white-hot core in a column with a grain running up it, rising while he channels, flaring at the release and
  // narrowing and dimming as it drains; the crystal flares at its foot; the runes light in turn on their stones
  const BEAM_X = 268
  // the pillar leaves the crystal's tip
  const BEAM_FOOT = 156
  const RISE = RAISED + 220
  const RISEN = RAISED + 1540
  const DRAINED = LOWER + 820
  // the pillar's bands' levels, from the middle out
  const BANDS = [1.3, 0.95, 0.62, 0.36, 0.15]
  const beamTop = (t) => BEAM_FOOT - (BEAM_FOOT + 10) * easeIO(span(t, RISE, RISEN))
  // after the hold it drains: narrower and dimmer together, its foot rising part of the way
  const drainAt = (t) => span(t, HOLD_END, DRAINED)
  const beamFoot = (t) => BEAM_FOOT - 116 * easeIn(drainAt(t))
  // the pillar's half width at row y, before its grain
  const beamHalf = (y, t, top, foot, boost) => (2.4 + 1.8 * Math.exp(-(BEAM_FOOT - y) / 12)) * (1 + 1.5 * boost) * (1 - drainAt(t)) ** 0.8 * span(y - top, 0, 14) * span(foot - y, -1, 6)
  // each rune lights at its time and goes out after the release, left to right
  const RUNE_ON = [2160, 2600, 3040, 3480]
  const RUNE_OFF = [5000, 5130, 5260, 5390]
  const runeLevel = (i, t) => {
    const on = RUNE_ON[i]
    if (t < on) return 0
    const lit = t < on + 80 ? 1.4 : t < on + 240 ? 1.1 : 0.92 + 0.08 * Math.sin((t - on) / 160)
    return (lit + 0.6 * boostAt(t)) * (1 - easeIn(span(t, RUNE_OFF[i], RUNE_OFF[i] + 360)))
  }
  // each rune's stroke px and the px round them on the stone, x, y in a row
  const RUNE_PX = RUNES.map(({ x, y, rows }) => {
    const glyph = []
    const halo = []
    const on = (i, j) => (rows[j] ?? "")[i] === "x"
    for (let j = -1; j <= rows.length; j++) {
      for (let i = -1; i <= rows[0].length; i++) {
        if (on(i, j)) glyph.push(x + i, y + j)
        else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) halo.push(x + i, y + j)
      }
    }
    return { glyph, halo }
  })
  // the crystal's flare: how long its arms are at t
  const flareAt = (t) => (span(t, RAISED, RAISED + 500) * (4 + Math.sin(t / 130)) + 10 * boostAt(t)) * (1 - easeOut(span(t, LOWER, LOWER + 600)))
  const PILLAR_BOX = [194, 0, 147, 206]
  fx("fx_pillar", boxed(PILLAR_BOX, EVERY_40),
    // motes rising off the circle while he channels
    emit({ seed: 41, at: RAISED + 100, until: RELEASE, rate: 22, from: inBox(PILLAR_BOX, [268, 197]), spread: [50, 9], angle: [-96, -84], speed: [14, 30], sway: 2, life: [700, 1300], draw: "dot", keys: "XxCc" }),
    (c) => {
      const t = c.t
      if (t < RAISED || t >= DRAINED + 40) return
      const p = pen(PILLAR_BOX)
      const top = beamTop(t)
      const foot = beamFoot(t)
      const boost = boostAt(t)
      const dim = 1 - 0.6 * drainAt(t)
      // the foot dims over a longer run as it drains, so it never ends in a bright point
      const footRun = 6 + 30 * span(t, HOLD_END, HOLD_END + 300)
      if (t >= RISE && foot > top + 1) {
        for (let y = Math.max(0, Math.ceil(top)); y <= Math.min(foot, BEAM_FOOT); y++) {
          const d = BEAM_FOOT - y
          const grain = wave1(d / 8 - t * 0.011, 7)
          const base = beamHalf(y, t, top, foot, boost)
          if (base < 0.3) continue
          // the grain never breaks a thin pillar into dashes
          const half = Math.max(0.35, base * (0.8 + 0.45 * grain))
          const head = t < RISEN && y - top < 4 ? 1.35 : 1
          const gain = head * (0.85 + 0.3 * grain) * dim * span(foot - y, -1, footRun)
          // bands from the middle out: white-hot core, hot, the body, the rim, a fringe; never darker than the middle blue and that
          // one dithered, so the edge is soft, the halo round it shows and a dimming pillar thins out instead of darkening
          const edges = [half * 0.25 + 0.3, half * 0.55, half, half + 1.2, half + 2.2]
          let inner = -1
          for (let b = 0; b < 5; b++) {
            const r = Math.floor(edges[b])
            if (r <= inner) continue
            const k = hotKey(BANDS[b] * gain + 0.3 * boost)
            if (k !== "x" && k !== "X" && k !== "W") {
              if (k === "C") for (let x = Math.max(0, inner + 1); x <= r; x++) if ((x + y) & 1) {
                p.set(BEAM_X - x, y, k)
                p.set(BEAM_X + x, y, k)
              }
            } else if (inner < 0) p.run(BEAM_X - r, BEAM_X + r, y, k)
            else {
              p.run(BEAM_X - r, BEAM_X - inner - 1, y, k)
              p.run(BEAM_X + inner + 1, BEAM_X + r, y, k)
            }
            inner = r
          }
        }
      }
      // the crystal charged: white-hot down its middle, never darker than it is, its dark rim kept so it keeps its shape
      const charge = flareAt(t) / 5
      if (charge > 0.05) {
        for (let y = 157; y < 170; y++) {
          const half = y < 161 ? (3.5 * (y + 0.5 - 157)) / 4 : y < 166 ? 3.5 : (3.5 * (170 - y - 0.5)) / 4
          for (let x = 265; x < 272; x++) {
            const ad = Math.abs(x - 268)
            if (ad + 0.5 > half - 0.6) continue
            const v = Math.min(1.4, charge) * (1.3 - 0.22 * ad - (x < 268 ? 0.15 : 0))
            if (v > 0.8) p.set(x, y, hotKey(v))
          }
        }
      }
      // the crystal's flare: a cross of light, arms white-hot to dim
      const arm = flareAt(t)
      if (arm > 0.5) {
        for (let i = -Math.round(arm); i <= Math.round(arm); i++) {
          const v = 1.35 * (1 - Math.abs(i) / (arm + 1))
          p.set(GEM[0] + i, GEM[1], hotKey(v + 0.15))
          p.set(GEM[0], GEM[1] + i, hotKey(v + 0.15))
          if (Math.abs(i) <= arm * 0.45) {
            p.set(GEM[0] + i, GEM[1] + i, hotKey(v * 0.8))
            p.set(GEM[0] + i, GEM[1] - i, hotKey(v * 0.8))
          }
        }
      }
      // the runes: each glyph lit, a halo round its strokes on the stone
      RUNE_PX.forEach(({ glyph, halo }, i) => {
        const v = runeLevel(i, t)
        if (v <= 0) return
        const k = hotKey(v)
        const kh = hotKey(v * 0.38)
        for (let j = 0; j < glyph.length; j += 2) p.set(glyph[j], glyph[j + 1], k)
        for (let j = 0; j < halo.length; j += 2) p.set(halo[j], halo[j + 1], kh)
      })
      p.done(c)
    },
    // motes rising in the pillar, white-hot in its core, dimmer ones drifting up beside it; all gone well before the loop ends
    emit({ seed: 32, at: RISE + 200, until: RELEASE, rate: 26, from: inBox(PILLAR_BOX, [BEAM_X, 156]), spread: [3, 2], angle: [-92, -88], speed: [50, 95], sway: 1, life: [900, 1400], draw: "dot", keys: "WWX" }),
    emit({ seed: 33, at: RISE + 200, until: RELEASE, rate: 12, from: inBox(PILLAR_BOX, [BEAM_X, 150]), spread: [12, 8], angle: [-95, -85], speed: [16, 34], sway: 4, life: [800, 1300], draw: "cross", keys: "XxC" }),
    // a puff of sparks off each rune as it lights
    ...RUNES.map(({ x, y }, i) => burst({ seed: 50 + i, n: 7, at: RUNE_ON[i], from: inBox(PILLAR_BOX, [x + 2, y + 3]), angle: [-170, -10], speed: [20, 55], drag: 2, gravity: 30, life: [240, 480], draw: "dot", keys: "WXxC" })))

  // The link from the staff and the release's sparks, over everything: the gem's glint, a thread to the pen tracing the outer ring, a
  // stream of motes from the gem to the crystal, and sparks thrown off the crystal and the circle at the release
  const staffLevel = (t) => span(t, RAISE + 50, RAISE + 300) * (1 - span(t, LOWER, LOWER + 500))
  // cut to where the sparks go
  const SPARK_BOX = [174, 112, 189, 103]
  fx("fx_spark", boxed(SPARK_BOX, EVERY_40),
    emit({ seed: 61, at: RAISED, until: RELEASE, rate: 16, from: (t) => inBox(SPARK_BOX, staffHead(t)), to: inBox(SPARK_BOX, [GEM[0], GEM[1] - 2]), angle: [-80, -30], speed: [30, 50], life: [650, 900], draw: "streak", long: 3, tail: "xC", keys: "WX" }),
    (c) => {
      const t = c.t
      const s = staffLevel(t)
      if (s <= 0) return
      const p = pen(SPARK_BOX)
      const [gx, gy] = staffHead(t)
      const boost = boostAt(t)
      // one thread from the gem to the outer ring's pen: it shoots out to the ring, follows the pen round and runs back up to the gem;
      // it arches up and sways, beads of light run down it, a spark at its moving end; behind the pedestal it is hidden
      const reach = span(t, RAISE + 40, RAISE + 100) - span(t, RAISED + 100, RAISED + 260)
      if (reach > 0) {
        const [hx, hy] = penAt(t)
        const far = hy < FLOOR[1] - 0.5
        const len = Math.hypot(hx - gx, hy - gy)
        const mx = (gx + hx) / 2
        const my = (gy + hy) / 2 - 10 - 0.22 * len
        const nx = (gy - hy) / len
        const ny = (hx - gx) / len
        const n = Math.ceil(len * 1.6)
        let ex = gx
        let ey = gy
        for (let i = 0; i <= n * reach; i++) {
          const u = i / n
          const w = 2.2 * Math.sin(Math.PI * u) * Math.sin(u * 9 - t / 60)
          const x = (1 - u) * (1 - u) * gx + 2 * u * (1 - u) * mx + u * u * hx + nx * w
          const y = (1 - u) * (1 - u) * gy + 2 * u * (1 - u) * my + u * u * hy + ny * w
          ex = x
          ey = y
          if (far && x > 256.5 && x < 279.5 && y > 172.5) continue
          const bead = Math.max(0, Math.cos((u * 4 - t / 120) * TAU)) ** 6
          p.set(x, y, hotKey(0.56 + 0.62 * bead))
        }
        if (!(far && ex > 256.5 && ex < 279.5 && ey > 172.5)) {
          const tw = Math.floor(t / 80) % 2 ? 2 : 1
          p.set(ex, ey, "W")
          for (let i = 1; i <= tw; i++) for (const [dx, dy] of [[i, 0], [-i, 0], [0, i], [0, -i]]) p.set(ex + dx, ey + dy, i === 1 ? "X" : "x")
          for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) p.set(ex + dx, ey + dy, "C")
        }
      }
      // the gem's glint
      const arm = (1 + 2 * s + 4 * boost) * (0.9 + 0.1 * Math.sin(t / 110))
      for (let i = -Math.round(arm); i <= Math.round(arm); i++) {
        const v = (1.3 * s + 0.3 * boost) * (1 - Math.abs(i) / (arm + 1)) + 0.1
        p.set(gx + i, gy, hotKey(v))
        p.set(gx, gy + i, hotKey(v))
      }
      p.done(c)
    },
    // the release: streaks and glints off the crystal, sparks leaping off the circle
    burst({ seed: 71, n: 30, at: RELEASE, from: inBox(SPARK_BOX, [GEM[0], GEM[1] - 2]), angle: [-175, -5], speed: [70, 190], drag: 1.4, gravity: 120, floor: [192 - SPARK_BOX[1], 208 - SPARK_BOX[1]], bounce: 0.3, life: [700, 1300], draw: "streak", long: 3, tail: "xC", keys: "WXxC", fade: 0.5 }),
    burst({ seed: 72, n: 14, at: RELEASE + 40, from: inBox(SPARK_BOX, GEM), angle: [-180, 180], speed: [30, 90], drag: 2.5, life: [400, 800], draw: "cross", keys: "WXxC" }),
    burst({ seed: 73, n: 40, at: RELEASE, from: inBox(SPARK_BOX, [268, 197]), spread: [54, 11], angle: [-115, -65], speed: [50, 130], gravity: 160, life: [500, 950], draw: "streak", long: 2, keys: "WXxC", fade: 0.4 }))

  // The light the effects give the scene, as a veil's picture: one light for the crystal and the circle, a column of lights up the pillar,
  // the wizard's lit side, the wave, and a halo hugging the pillar; a picture every 40 ms while there is light
  // where round the wave its lights go: its two sides, as the gorge cuts its back and its front runs off the scene
  const WAVE_LIGHTS = [0.3, Math.PI - 0.3]
  const GLOW_FROM = 1080
  const GLOW_TO = 5760
  const GLOW_MS = [GLOW_FROM, ...Array((GLOW_TO - GLOW_FROM) / 40).fill(40), LOOP - GLOW_TO]
  // the light's box: the scene's height, from where the area light's reach starts on the left
  const GLOW_BOX = [44, 0, W - 44, H]
  const GLOW_MARKS = [0.08, 0.2, 0.4, 0.66]
  // the halo's dither at each place of the Bayer square
  const HALO_NUDGE = BAYER.map((b) => ((b + 0.5) / 16 - 0.5) * 0.14)
  // beamHalf's first factor at each row
  const HALF_AT = Array.from({ length: BEAM_FOOT + 1 }, (_, y) => 2.4 + 1.8 * Math.exp(-(BEAM_FOOT - y) / 12))
  const GLOW_KEYS = "K$'`"
  fx("fx_glow", boxed(GLOW_BOX, GLOW_MS), (c) => {
    const t = c.t
    const boost = boostAt(t)
    const L = []
    // the crystal and the circle: steep falloff, so only what is near takes the strong steps; at the climax it reaches the tower
    const area = (0.45 * span(t, RAISE + 100, RAISED + 200) + 0.5 * span(t, RAISED, RISEN) + 0.6 * boost) * (1 - fadeAt(t))
    if (area > 0) L.push([FLOOR[0], 186, area, 95 + 35 * span(t, RAISED, RISEN) + 75 * boost, 1.8])
    // what reaches the tower's lower wall at the climax
    const tower = 0.5 * boost
    if (tower > 0) L.push([112, 172, tower, 72, 1.3])
    const top = beamTop(t)
    const foot = beamFoot(t)
    const beam = (0.7 + 0.5 * boost) * span(t, RISE, RISE + 400) * (1 - drainAt(t))
    // each light up the column comes on as the pillar's top passes it
    if (beam > 0) for (let y = BEAM_FOOT - 30; y > top - 10; y -= 64) if (y < foot + 30) L.push([BEAM_X, y, beam * span(y - top + 10, 0, 50), 64 + 26 * boost, 1.6])
    // the wizard's side facing the pillar, while it shines, more at the climax
    const wiz = (0.55 * span(t, RISE, RISE + 500) + 0.4 * boost) * (1 - drainAt(t))
    if (wiz > 0) L.push([WIZ[0] + 18, WIZ[1] - 29, wiz, 34, 1])
    const rho = waveAt(t)
    if (rho) {
      for (const a of WAVE_LIGHTS) {
        const [x, y] = floorAt(rho, a)
        if (y > NEAR_TOP[Math.round(x)]) L.push([x, y, 0.7 * (1 - (rho - 0.98) / 2.9), 30])
      }
    }
    if (!L.length && !(t >= RISE && t < DRAINED)) return
    // strongest first, so weaker lights are skipped where a stronger one already lights a px
    L.sort((p, q) => q[2] - p[2])
    for (const l of L) l[0] -= GLOW_BOX[0]
    c.lights(L, { keys: "K$'`", marks: GLOW_MARKS, band: 0.14, falloff: 1.3, squash: 1.3 })
    // the halo hugging the pillar: full just outside its edge, falling off a few px out; where it is stronger than the lights it takes
    // their place (the lights worked out again on its strip, as lights() does)
    const halo = (0.4 + 0.25 * boost) * span(t, RISE, RISE + 300) * (1 - drainAt(t)) ** 2
    const y0 = Math.max(0, Math.ceil(top) - 4)
    const y1 = Math.min(Math.floor(foot), BEAM_FOOT)
    if (halo < 0.1 || y1 < y0) return
    const out = 4 + 4 * boost
    const mid = BEAM_X - GLOW_BOX[0]
    const rows = []
    let wide = 0
    // beamHalf's factors, worked out once a frame and once a row, multiplied in its order
    const grow = 1 + 1.5 * boost
    const thin = (1 - drainAt(t)) ** 0.8
    for (let y = y0; y <= y1; y++) {
      const half = HALF_AT[y] * grow * thin * span(y - top, 0, 14) * span(foot - y, -1, 6) + 1
      const lv = halo * span(y - top, -4, 30) * span(foot - y, -1, 10)
      const reach = Math.ceil(half + out)
      if (reach > wide) wide = reach
      // the lights that reach this row, with the row's part of their distance squared
      const near = []
      for (let i = 0; i < L.length; i++) {
        const dy = (y - L[i][1]) * 1.3
        if (dy * dy < L[i][3] * L[i][3]) near.push(L[i], dy * dy)
      }
      // a row a light outdoes even at the strip's ends (each light is weakest at one end) is left as the lights drew it
      let least = 0
      for (let i = 0; i < near.length; i += 2) {
        const l = near[i]
        const f = l[4] ?? 1.3
        const dl = Math.sqrt((mid - reach - l[0]) * (mid - reach - l[0]) + near[i + 1])
        const dr = Math.sqrt((mid + reach - l[0]) * (mid + reach - l[0]) + near[i + 1])
        const end = Math.min(Math.min(Infinity, dl < l[3] ? l[2] * (1 - dl / l[3]) ** f : 0), dr < l[3] ? l[2] * (1 - dr / l[3]) ** f : 0)
        least = Math.max(least, end)
      }
      if (least >= lv) {
        rows.push([0, "."])
        continue
      }
      // the halo at each px out from the middle; the pillar's own px take no light, so its middle is left as the lights drew it
      const inner = Math.floor(half * 0.7)
      const by = []
      for (let k = 0; k <= reach; k++) by.push(k < inner ? 0 : k <= half ? lv : k - half < out ? lv * (1 - (k - half) / out) ** 1.3 : 0)
      let row = ""
      for (let x = mid - reach; x <= mid + reach; x++) {
        const v = by[Math.abs(x - mid)]
        const nudge = HALO_NUDGE[(y & 3) * 4 + (x & 3)]
        let n = 0
        while (n < 4 && v > GLOW_MARKS[n] + nudge) n++
        // where a light is as strong, the lights' picture stands
        for (let i = 0; n && i < near.length; i += 2) {
          const l = near[i]
          if (l[2] < v) continue
          const d = Math.sqrt((x - l[0]) * (x - l[0]) + near[i + 1])
          if (d < l[3] && l[2] * (1 - d / l[3]) ** (l[4] ?? 1.3) >= v) n = 0
        }
        row += n ? GLOW_KEYS[n - 1] : "."
      }
      rows.push([reach, row])
    }
    c.grid(mid - wide, y0, rows.map(([r, row]) => ".".repeat(wide - r) + row + ".".repeat(wide - r)).join("\n"))
  })
  // the light's veil: what glows by itself takes none, the outline little; the dark scene takes it strongly, the sky and the near ground
  // with a shine of its own
  const GLOW = { light: "#8ae6ff", steps: { K: 0.1, $: 0.24, "'": 0.42, "`": 0.66 }, by: {
    "cCxXW?LfFV&@%+*~-^!mM,\\\"": { gain: 0 }, k: { gain: 0.3 }, "0123456789HhJjiIoOuUy": { gain: 2.6, add: 0.45, from: 0.05 },
    "tTrRqQpPnNwdDeGYZaAzbB=:;/": { gain: 2.6, add: 0.2, from: 0.2 }, "()l[]EgsS{}<>|": { gain: 3, add: 0.35, from: 0.2 } } }

  // ---- lamps: the windows, the staff's gem and the fireflies light what is round them ----
  // Each lamp moves the keys beneath up their own ramps, the windows' stone into its warm keys, which the crystal's veil leaves
  // as they are: the climax already holds close to a GIF's 255 colours. What glows by itself, the outline and the sky take none;
  // cloth and skin take less than stone and grass.
  const TAKES = {}
  for (const [ks, take] of [["tTrRqQpPnNwdDeEgsS{}<>|()l[]iIoOuUy", 1], ["aAz=:;/", 0.8], ["bB", 0.6]]) for (const k of ks) TAKES[k] = take
  // each key a step up, worked out once: [in a firefly's light, in the staff's and on what is not stone round a window]. The earth never takes its lightest key, which the
  // scene never shows; in the staff's light, under the crystal's veil at the climax, the stone and the grass stop short of theirs,
  // as their crystal-lit copies would be new colours there.
  const UP = {}
  for (const k of Object.keys(TAKES)) {
    const u = step(k, 1)
    UP[k] = [u === "S" ? k : u, "SQ]".includes(u) ? k : u]
  }
  // in the pool at the wizard's feet the earth and the grass may take their lightest keys, the stone stops short of its
  const POOL_UP = {}
  for (const k of Object.keys(TAKES)) {
    const u = step(k, 1)
    POOL_UP[k] = [u, u === "Q" ? k : u]
  }
  // the stone in the windows' warm light: [key, one step, two steps]; its darker keys take the earth's warm greys
  const WARM_UP = { t: ["t", "g", "s"], T: ["T", "s", ","], r: ["r", ",", "\\"], R: ["R", "\\", "\""], q: ["q", "\"", "\""] }
  const LAMP_MARKS = [0.16, 0.5]
  // a light: [x, y, power, reach, squash above, squash below, kind]; its level at a px is power * (1 - d / reach), d with dy
  // squashed, or power all over for the pool at the wizard's feet. Kinds: the staff's gem, its light on his hem, the pool at his
  // feet, a firefly
  const STAFF_GEM = 0
  const STAFF_HEM = 1
  const STAFF_POOL = 2
  const FLY = 3
  // levelAt leaves in kindAt the kind of the strongest light at the px
  let kindAt = 0
  const levelAt = (L, x, y) => {
    let v = 0
    kindAt = 0
    for (let i = 0; i < L.length; i++) {
      const l = L[i]
      const dx = x + 0.5 - l[0]
      const dy = (y + 0.5 - l[1]) * (y + 0.5 < l[1] ? l[4] : l[5])
      const d2 = dx * dx + dy * dy
      if (d2 >= l[3] * l[3]) continue
      const u = l[6] === STAFF_POOL ? l[2] : l[2] * (1 - Math.sqrt(d2) / l[3])
      if (u > v) {
        v = u
        kindAt = l[6]
      }
    }
    return v
  }
  // the staff's gem glows from the raise to the end of the lowering, more at the release: a light at the gem for his robe and his
  // hem, one step at most, and a pool on the ground at his feet, 12 px across while he holds it, 16 and two steps at the release
  const STAFF_UP = RAISE + 160
  const STAFF_DOWN = LOWERED - 200
  const staffLights = (t) => {
    if (t < STAFF_UP || t >= STAFF_DOWN) return []
    // in steps of 0.04, so a light held between them is one picture
    const s = Math.round(25 * easeIO(span(t, STAFF_UP, RAISED)) * (1 - easeIO(span(t, LOWER, STAFF_DOWN))) * (0.86 + 0.3 * boostAt(t))) / 25
    if (!s) return []
    const [gx, gy] = staffHead(t)
    const rx = (8 * s) / 1.16
    return [[gx + 0.5, gy + 1.5, s, 70, 1, 1, STAFF_GEM], [gx + 0.5, WIZ[1], 0.8 * s, 26, 2.4, 2.4, STAFF_HEM],
      [WIZ[0] + 0.5, WIZ[1] + 3.5, boostAt(t) >= 0.5 ? 0.6 : 0.3, rx, 2, 2, STAFF_POOL]]
  }
  // each firefly lights a few px round it while it glows bright, one step at most
  const flyLights = (t) => {
    const p = t / LOOP
    const L = []
    for (const [x0, y0, ax, ay, kx, ky, ph, pulses] of FLIES) {
      const glow = Math.sin(TAU * pulses * p + ph * 2)
      if (glow <= 0.2) continue
      const x = Math.round(x0 + ax * Math.sin(TAU * kx * p + ph)) + 0.5
      const y = Math.round(y0 + ay * Math.sin(TAU * ky * p + ph * 1.7)) + 0.5
      L.push(glow > 0.6 ? [x, y, 0.42, 6, 1, 1, FLY] : [x, y, 0.3, 5, 1, 1, FLY])
    }
    return L
  }
  const lampLights = (t) => [...staffLights(t), ...flyLights(t)]
  // each light that can take a step inside a box [x, y, w, h], with that reach (in squashed px) and the box round it, cut to the box:
  // [light, reach, x0, y0, x1, y1]
  const reachingIn = (L, [bx, by, bw, bh], dither) => {
    const out = []
    for (const l of L) {
      const r = l[6] === STAFF_POOL ? l[3] : l[3] * (1 - (LAMP_MARKS[0] - dither / 2) / l[2])
      if (!(r > 0)) continue
      const x0 = Math.max(bx, Math.floor(l[0] - r))
      const x1 = Math.min(bx + bw - 1, Math.ceil(l[0] + r))
      const y0 = Math.max(by, Math.floor(l[1] - r / l[4]))
      const y1 = Math.min(by + bh - 1, Math.ceil(l[1] + r / l[5]))
      if (x0 <= x1 && y0 <= y1) out.push([l, r, x0, y0, x1, y1])
    }
    return out
  }
  // the lights whose boxes meet one's, itself first
  const meeting = (all, e) => {
    const near = [e[0]]
    for (const f of all) if (f !== e && f[2] <= e[4] && f[4] >= e[2] && f[3] <= e[5] && f[5] >= e[3]) near.push(f[0])
    return near
  }
  // One light's picture on its box: the keys beneath (at(x, y), "." for none) moved up by the lights near it, as grid rows from its
  // box's top left, or null when it moves none
  function lightRows([l, r, x0, y0, x1, y1], near, at, dither) {
    const lines = []
    let lit = false
    for (let y = y0; y <= y1; y++) {
      // the row's run inside the light's reach
      const dy = (y + 0.5 - l[1]) * (y + 0.5 < l[1] ? l[4] : l[5])
      const half = r * r > dy * dy ? Math.sqrt(r * r - dy * dy) : -1
      // where at knows each row's drawn run (at.run(y): [first, last]), the px outside it are passed over
      const run = at.run ? at.run(y) : null
      const from = Math.max(x0, Math.ceil(l[0] - half - 0.5), run ? run[0] : x0)
      const to = Math.min(x1, Math.floor(l[0] + half - 0.5), run ? run[1] : x1)
      let row = ""
      for (let x = from; x <= to; x++) {
        const k = at(x, y)
        const take = TAKES[k]
        if (!take) {
          row += "."
          continue
        }
        const v = levelAt(near, x, y) * take
        const nudge = ((BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * dither
        const n = kindAt === STAFF_POOL && v > LAMP_MARKS[1] + nudge ? 2 : v > LAMP_MARKS[0] + nudge ? 1 : 0
        const up = kindAt === STAFF_POOL ? POOL_UP : UP
        const one = up[k][kindAt === FLY ? 0 : 1]
        const u = n === 2 && up[one] ? up[one][1] : n ? one : k
        if (u !== k) lit = true
        row += u === k ? "." : u
      }
      // an empty row keeps one clear px: the grid drops empty rows at its top
      lines.push(from <= to ? ".".repeat(from - x0) + row || "." : ".")
    }
    return lit ? lines.join("\n") : null
  }
  // A lamp drawn inside another fx, which costs the scene less than a track of its own: on the reach of each light of its kinds
  // inside box, the keys beneath moved up by every light there. keysAt(t) gives (x, y) => key in scene px; drawingAt(t) names what
  // lies under it; dither is how far the steps' edges spread; lights of the kinds in skip take no part. With fliesOver, the picture
  // is kept without the fireflies and each firefly's box is worked out again over it: where a lamp's steps and keys are the same
  // as a firefly's, a firefly only adds lit px. It gives draw(c, t, ox, oy), which puts it on c, whose top left is the scene px
  // (ox, oy).
  function lamp(box, kinds, keysAt, { drawingAt = () => 0, dither = 0.14, skip = [], fliesOver = false } = {}) {
    // each light's picture, kept by the lights it meets and the drawing under it, as the same picture comes back often
    const kept = new Map()
    return (c, t, ox, oy) => {
      const all = reachingIn(lampLights(t).filter((l) => !skip.includes(l[6])), box, dither)
      const drawing = drawingAt(t)
      let at
      for (const e of all) {
        if (!kinds.includes(e[0][6])) continue
        const near = meeting(all, e)
        const flies = fliesOver ? near.filter((l) => l[6] === FLY) : []
        const base = flies.length ? near.filter((l) => l[6] !== FLY) : near
        const id = JSON.stringify([base, drawing])
        let rows = kept.get(id)
        if (rows === undefined) {
          at ??= keysAt(t)
          rows = lightRows(e, base, at, dither)
          kept.set(id, rows)
        }
        if (rows) c.grid(e[2] - ox, e[3] - oy, rows)
        for (const fly of flies) {
          const f = all.find((g) => g[0] === fly)
          const part = [e[0], e[1], Math.max(e[2], f[2]), Math.max(e[3], f[3]), Math.min(e[4], f[4]), Math.min(e[5], f[5])]
          if (part[2] > part[4] || part[3] > part[5]) continue
          at ??= keysAt(t)
          const over = lightRows(part, near, at, dither)
          if (over) c.grid(part[2] - ox, part[3] - oy, over)
        }
      }
    }
  }
  // still layers' keys in scene px, the first named on top: each inside its own box
  const layersAt = (...names) => () => {
    const ls = names.map((name) => [BOXES[name], layerKeys(name).a])
    return (x, y) => {
      for (const [[lx, ly, lw, lh], a] of ls) {
        const k = x >= lx && y >= ly && x < lx + lw && y < ly + lh ? a[y * W + x] : "."
        if (k !== ".") return k
      }
      return "."
    }
  }
  // the wizard's drawing at t and its keys in scene px
  const WIZ_BOX = [WIZ[0] - WZ.fx, WIZ[1] - WZ.fy, WZ.w, WZ.h]
  const wizFrameAt = (t) => WIZ_FRAMES.findLastIndex((g) => g.at <= t)
  const WIZ_ROWS = WIZ_FRAMES.map((f) => f.rows.split("\n"))
  // each drawing's first and last drawn column in each row, in scene px ([1, 0] for an empty row)
  const WIZ_RUNS = WIZ_ROWS.map((rows) => rows.map((row) => {
    const a = row.search(/[^.]/)
    return a < 0 ? [1, 0] : [WIZ_BOX[0] + a, WIZ_BOX[0] + row.length - 1 - row.split("").reverse().join("").search(/[^.]/)]
  }))
  const wizAt = (t) => {
    const f = wizFrameAt(t)
    const rows = WIZ_ROWS[f]
    const at = (x, y) => (rows[y - WIZ_BOX[1]] ?? "")[x - WIZ_BOX[0]] ?? "."
    at.run = (y) => WIZ_RUNS[f][y - WIZ_BOX[1]] ?? [1, 0]
    return at
  }
  // the pool and the wizard's light, both drawn in the fireflies' fx: the pool on the near ground where he does not stand and the
  // wave does not run, his light on him
  const poolAt = (t) => {
    const near = layersAt("near")()
    const wiz = wizAt(t)
    const wave = [waveAt(t), waveAt(t, 160)]
    return (x, y) => {
      if (wiz(x, y) !== ".") return "."
      if (wave[0]) {
        const rho = Math.hypot((x + 0.5 - FLOOR[0]) / FLOOR[2], (y + 0.5 - FLOOR[1]) / FLOOR[3])
        if (rho > (wave[1] || wave[0]) - 0.15 && rho < wave[0] + 0.15) return "."
      }
      return near(x, y)
    }
  }
  const POOL_BOX = [FLY_BOX[0], BOXES.near[1], FLY_BOX[2], FLY_BOX[1] + FLY_BOX[3] - BOXES.near[1]]
  const poolLight = lamp(POOL_BOX, [STAFF_POOL], poolAt, { drawingAt: (t) => [wizFrameAt(t), waveAt(t) ? t : 0], skip: [STAFF_HEM] })
  // on the small figure a wide dither reads as speckle: his lit part ends almost sharp
  const wizardLight = lamp(WIZ_BOX, [STAFF_GEM, STAFF_HEM], wizAt, { drawingAt: wizFrameAt, dither: 0.04, skip: [STAFF_POOL], fliesOver: true })

  // The windows' light, drawn in the windows' fx under the glass: a ring of warm stone round each window's frame, the frame and the
  // top of its sill, solid, nothing below the sill; at most 1.5 times the framed window across. [ring px past the frame, steps on
  // the frame] for dim, lit and bright
  const WINDOW_RING = [[1, 1], [2, 1], [3, 2]]
  // each window's framed radius, its light's widest radius and its sill's top row and ends: [ro, most, sy, sx0, sx1]
  const WINDOW_AT = WINDOWS.map(([cx, cy, r]) => {
    const ro = r + 1.7
    const sw = Math.round(2 * r) + 5
    return [ro, 1.5 * ro, Math.ceil(cy + ro), Math.round(cx - sw / 2), Math.round(cx - sw / 2) + sw - 1]
  })
  const windowLight = (c) => {
    const a = layerKeys("tower").a
    WINDOWS.forEach(([cx, cy], i) => {
      const [ring, frame] = WINDOW_RING[flickerAt(FLICKER[i], c.t)]
      const [ro, most, sy, sx0, sx1] = WINDOW_AT[i]
      const out = Math.min(ro + ring, most)
      const x0 = Math.min(Math.floor(cx - out), sx0)
      const x1 = Math.max(Math.ceil(cx + out), sx1)
      const y0 = Math.floor(cy - out)
      const rows = []
      for (let y = y0; y <= sy; y++) {
        let row = ""
        for (let x = x0; x <= x1; x++) {
          const k = a[y * W + x]
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
          const n = !TAKES[k] ? 0 : d <= ro && y < sy ? frame : d <= out || (y === sy && ring > 1 && x >= sx0 && x <= sx1) ? 1 : 0
          row += n ? (WARM_UP[k] ? WARM_UP[k][n] : UP[k][1]) : "."
        }
        rows.push(row)
      }
      c.grid(x0 - GLASS_BOX[0], y0 - GLASS_BOX[1], rows.join("\n"))
    })
  }

  // The fireflies' light, drawn in their own fx under them after the pool and the wizard's light: on the ground
  // and the tower's foot, its ivy and grass, but not where something drawn after the ground stands at t (the props, the books, the
  // wizard, the pillar, the circle and its wave).
  // The ground's keys in scene px from the flies' top down, the near ground over the tower, none where the props stand
  let groundKeys
  const groundAt = () => {
    if (!groundKeys) {
      groundKeys = new Array(W * H).fill(".")
      const near = layerKeys("near").a
      const tower = layerKeys("tower").a
      const props = layerKeys("props").a
      const [nx, ny, nw, nh] = BOXES.near
      const [tx, ty, tw, th] = BOXES.tower
      const [px, py, pw, ph] = BOXES.props
      for (let y = FLY_BOX[1]; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x
          if (x >= px && y >= py && x < px + pw && y < py + ph && props[i] !== ".") continue
          const k = x >= nx && y >= ny && x < nx + nw && y < ny + nh ? near[i] : "."
          groundKeys[i] = k !== "." ? k : x >= tx && y >= ty && x < tx + tw && y < ty + th ? tower[i] : "."
        }
      }
    }
    return groundKeys
  }
  // the circle's reach on the floor (in its radii) and the pillar's half width (px), past what they draw
  const CIRCLE_OUT = 1.15
  const PILLAR_OUT = 45
  // a firefly's lit patch is a few px across: dithered, it would read as specks
  const FLY_DITHER = 0.04
  const flyLight = (c) => {
    const t = c.t
    poolLight(c, t, FLY_BOX[0], FLY_BOX[1])
    wizardLight(c, t, FLY_BOX[0], FLY_BOX[1])
    const all = reachingIn(lampLights(t).filter((l) => l[6] !== STAFF_HEM), FLY_BOX, FLY_DITHER)
    if (!all.some((e) => e[0][6] === FLY)) return
    const ground = groundAt()
    const wiz = wizAt(t)
    const books = BOOKS.map(([, x, y, rounds, phase]) => [x, bob(y, 1.5, rounds, phase)(t)])
    const circle = t >= RAISE + 80 && t < FADED + 40
    const wave = [waveAt(t), waveAt(t, 160)]
    const pillar = t >= RAISED + 100 && t < DRAINED + 40
    // the ground's key at a px, or none where something drawn later stands; plain where a light's box meets none of them
    const plain = (x, y) => ground[y * W + x]
    const masked = (x, y) => {
      const k = ground[y * W + x]
      if (k === "." || wiz(x, y) !== ".") return "."
      for (const [bx, by] of books) if (x >= bx - 16 && x < bx + 16 && y >= by - 12 && y < by + 12) return "."
      if (pillar && Math.abs(x - BEAM_X) < PILLAR_OUT) return "."
      if (circle || wave[0]) {
        const rho = Math.hypot((x + 0.5 - FLOOR[0]) / FLOOR[2], (y + 0.5 - FLOOR[1]) / FLOOR[3])
        if (circle && rho < CIRCLE_OUT) return "."
        if (wave[0] && rho > (wave[1] || wave[0]) - 0.15 && rho < wave[0] + 0.15) return "."
      }
      return k
    }
    const atFor = ([, , x0, y0, x1, y1]) => {
      const meets = (bx, by, bw, bh) => x0 < bx + bw && x1 >= bx && y0 < by + bh && y1 >= by
      const floor = (circle && meets(FLOOR[0] - FLOOR[2] * CIRCLE_OUT, FLOOR[1] - FLOOR[3] * CIRCLE_OUT, 2 * FLOOR[2] * CIRCLE_OUT, 2 * FLOOR[3] * CIRCLE_OUT)) || (wave[0] && y1 >= CIRCLE_BOX[1])
      const near = meets(...WIZ_BOX) || books.some(([bx, by]) => meets(bx - 16, by - 12, 32, 24)) || (pillar && meets(BEAM_X - PILLAR_OUT, 0, 2 * PILLAR_OUT, H))
      return floor || near ? masked : plain
    }
    for (const e of all) {
      if (e[0][6] !== FLY) continue
      const near = meeting(all, e)
      const pic = near.length > 1 ? [e[2], e[3], lightRows(e, near, atFor(e), FLY_DITHER)] : flyStamp(e[0], atFor(e))
      if (pic[2]) c.grid(pic[0] - FLY_BOX[0], pic[1] - FLY_BOX[1], pic[2])
    }
  }
  // a lone firefly's light, from its stamp: [x, y, rows] in scene px, rows null when it moves no key
  const flyStamp = (l, at) => {
    const [fx0, fy0, fw, fh] = FLY_BOX
    const xi = Math.floor(l[0])
    const yi = Math.floor(l[1])
    const st = stampOf(l, xi, yi)
    const R = st.length >> 1
    const j0 = Math.max(0, fy0 - (yi - R))
    const j1 = Math.min(st.length, fy0 + fh - (yi - R))
    const lines = []
    let lit = false
    for (let j = j0; j < j1; j++) {
      const y = yi - R + j
      let row = ""
      let x0 = xi - R
      for (const dx of st[j]) {
        const x = xi + dx
        if (x < fx0 || x >= fx0 + fw) continue
        const k = at(x, y)
        const u = TAKES[k] === 1 ? UP[k][0] : k
        if (u === k) continue
        row += ".".repeat(x - x0) + u
        x0 = x + 1
        lit = true
      }
      lines.push(row || ".")
    }
    return [xi - R, yi - R + j0, lit ? lines.join("\n") : null]
  }
  // a lone firefly's stamp: for each row from -R to R, the columns (from its px) that take a step
  const STAMPS = {}
  const stampOf = (l, xi, yi) => {
    const id = `${l[2]} ${l[3]} ${xi & 3} ${yi & 3}`
    if (!STAMPS[id]) {
      const R = Math.ceil(l[3])
      const st = []
      for (let dy = -R; dy <= R; dy++) {
        const cols = []
        for (let dx = -R; dx <= R; dx++) {
          const v = l[2] * (1 - Math.hypot(dx, dy) / l[3])
          const nudge = ((BAYER[((yi + dy) & 3) * 4 + ((xi + dx) & 3)] + 0.5) / 16 - 0.5) * FLY_DITHER
          if (v > LAMP_MARKS[0] + nudge) cols.push(dx)
        }
        st.push(cols)
      }
      STAMPS[id] = st
    }
    return STAMPS[id]
  }

  // ---- the scene ----
  // the books bob a px or two, each a whole number of rounds a loop
  const bob = (y, reach, rounds, phase) => (t) => y + Math.round(reach * Math.sin((TAU * rounds * t) / LOOP + phase))
  // Effect tracks: on the floor under the props, over the props under the wizard, and over everything
  const FX_FLOOR = [{ asset: "fx_circle", x: CIRCLE_BOX[0], y: CIRCLE_BOX[1], show: [RAISE + 120, FADED] }]
  const FX_PROPS = [{ asset: "fx_pillar", x: PILLAR_BOX[0], y: PILLAR_BOX[1], show: [RAISED + 100, DRAINED + 40] }]
  const FX_TOP = [{ asset: "fx_glow", x: GLOW_BOX[0], y: 0, veil: GLOW, show: [RAISE + 360, FADED - 160] }, { asset: "fx_spark", x: SPARK_BOX[0], y: SPARK_BOX[1], show: [RAISE + 40, LOWER + 500] }]
  anim("fantasy", { w: W, h: H, loop: true, tracks: [
    placed("sky"),
    placed("far"),
    ...ISLES.map(([asset, x, y], i) => ({ asset, x, y: (t) => y + floatAt(i, t) })),
    { asset: "isle_life", x: LIFE_BOX[0], y: LIFE_BOX[1] },
    placed("bridge"),
    placed("tower"),
    { asset: "windows", x: GLASS_BOX[0], y: GLASS_BOX[1] },
    { asset: "flag", x: 97, y: 61 },
    placed("near"),
    ...FX_FLOOR,
    placed("props"),
    ...BOOKS.map(([asset, x, y, rounds, phase]) => ({ asset, x, y: bob(y, 1.5, rounds, phase) })),
    ...FX_PROPS,
    { asset: "wizard", x: WIZ[0], y: WIZ[1] },
    { asset: "fireflies", x: FLY_BOX[0], y: FLY_BOX[1] },
    ...FX_TOP,
  ] })
}
