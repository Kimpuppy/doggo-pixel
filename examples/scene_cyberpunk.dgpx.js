// A rainy night street: a building front with neon signs, a fire escape, AC units and pipes, a vending machine on the wet
// pavement, an elevated rail and towers fading into smog under clouds lit from below. A hooded pedestrian buys a can through
// the wrist device while the sign scrolls, windows go on and off, fans turn, cables sway and a train passes, round a 6 s loop.
format(1)
// sky from night to the clouds' lit undersides; far towers and their windows
pal({ 0: "#06051a", 1: "#121031", 2: "#1f1a48", 3: "#2f2359", 4: "#432c64", 5: "#5a3468", 6: "#733c6c", 7: "#8f4570", 8: "#b05275", 9: "#d66e7e" })
pal({ H: "#262049", h: "#352c5f", e: "#6a5486", E: "#9a7ba3" })
// nearer towers and their glass; warm and cool window light
pal({ t: "#121126", T: "#1f1d3c", r: "#2d2851", R: "#3d3564", w: "#222449", W: "#313768", y: "#b4874f", Y: "#e6bf76", Z: "#fff0c4" })
pal({ c: "#1b4c70", C: "#2590c2", v: "#5edaf4", V: "#d6fbff" })
// neon: pink, amber, green; the beacons' red
pal({ a: "#561646", A: "#b22476", x: "#ff4aa6", X: "#ffc6e6", "&": "#5a2a12", "@": "#c06818", "%": "#ffa636", "^": "#ffe7a6" })
pal({ "(": "#0f4638", ")": "#21a068", "[": "#8af0b0", $: "#7a1a26", "!": "#ff4c4c" })
// the rail's concrete; the train; the shops across the street
pal({ p: "#141220", P: "#211e2d", n: "#312d3f", N: "#474156", s: "#2b3046", S: "#474f66", q: "#767f98", Q: "#b2bacb" })
pal({ b: "#1b121e", B: "#2e1e2d", d: "#432838", D: "#5b3846" })
// the building's concrete; metal; rust
pal({ g: "#12111b", G: "#1f1d2a", o: "#2d2a39", O: "#3c3849", u: "#514b5f", i: "#171a24", I: "#272d3a", j: "#3c4453", J: "#586378", l: "#8994a8", z: "#3c231f", Z: "#623826" })
// wet asphalt, the kerb, puddles holding the sky
pal({ "<": "#0c0b14", ">": "#181722", "{": "#252330", "}": "#33303f", "|": "#4a465a", "~": "#33313e", "-": "#4d495b", "=": "#6c687a", "*": "#2a2442", "+": "#3e3159" })
// the pedestrian: outline, coat, the machine's light on its edge, trousers, boots
pal({ k: "#08070d", f: "#1c3341", F: "#2b5465", L: "#4a8997", '"': "#68b6c4", m: "#221b2f", M: "#392e4b", K: "#2a1f1d", U: "#4a3933" })
// the light the effects cast, as its picture looks alone: pink, cyan, green, weak to strong
pal({ "]": "#5a2a4a", "'": "#8a3a6e", "`": "#c8509a", ",": "#1e4a5a", "/": "#2e7890", ":": "#4ab4d0", ";": "#1e5a40", "?": "#36a070" })
ramps("0123456789", "HheE", "tTrR", "wW", "yYZ", "cCvV", "aAxX", "&@%^", "()[", "$!", "pPnN", "sSqQ", "bBdD", "gGoOu", "iIjJl", "zZ", "<>{}|", "~-=", "*+", "fFL\"", "mM", "KU")

// The loop and the pedestrian's beats, in ms: idle, the arm rises to the wrist, a touch, the hologram opens, browsing with
// taps (the last confirms), the purchase, the hologram closes, the arm lowers, idle to the end; the train's pass
const LOOP = 6000
const ARM_UP = 1000
const RAISED = 1500
const TOUCH = 1500
const TOUCHED = 1700
const HOLO_OPEN = 1700
const HOLO_OPENED = 2100
const TAPS = [2500, 3200, 3720]
const GLITCH = 2900
const BUY = 3800
const BOUGHT = 4200
const HOLO_CLOSE = 4200
const HOLO_CLOSED = 4600
const ARM_DOWN = 4600
const LOWERED = 5200
const TRAIN_IN = 2200
const TRAIN_OUT = 4200

{
  const W = 384
  const H = 216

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
  const EVERY_40 = Array(LOOP / 40).fill(40)
  // a key moved n steps along its ramp
  const RAMPS = ["0123456789", "HheE", "tTrR", "wW", "yYZ", "cCvV", "aAxX", "&@%^", "()[", "$!", "pPnN", "sSqQ", "bBdD", "gGoOu", "iIjJl", "zZ", "<>{}|", "~-=", "*+", "fFL\"", "mM", "KU"]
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
      // a 1 px line with no L-corners
      line(x0, y0, x1, y1, k) {
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
        for (let i = 0; i <= n; i++) b.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), k)
      },
      // a capsule round the segment from (ax, ay) to (bx, by), r px from its axis
      cap(ax, ay, bx, by, r, k) {
        const dx = bx - ax
        const dy = by - ay
        const l2 = dx * dx + dy * dy || 1
        for (let y = Math.floor(Math.min(ay, by) - r); y <= Math.ceil(Math.max(ay, by) + r); y++) {
          for (let x = Math.floor(Math.min(ax, bx) - r); x <= Math.ceil(Math.max(ax, bx) + r); x++) {
            const u = clamp(((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / l2, 0, 1)
            if (Math.hypot(x + 0.5 - ax - u * dx, y + 0.5 - ay - u * dy) <= r) b.set(x, y, typeof k === "function" ? (px, py) => k(px, py, u) : k)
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
  // A still layer cut to its box [x, y, w, h] and drawn in scene px, with no outline of its own; its pivot is the first drawn px
  // of its lowest row
  const BOXES = {}
  const PIVOTS = {}
  // each layer's keys in scene px, for the effects that answer to them
  const KEEP = {}
  function layer(name, box, draw) {
    const b = keys(W, H)
    draw(b)
    const rows = b.rows(...box)
    const last = rows.split("\n")
    let y = last.length - 1
    while (y > 0 && !/[^.]/.test(last[y])) y--
    const pivot = [last[y].search(/[^.]/), y]
    BOXES[name] = box
    PIVOTS[name] = pivot
    KEEP[name] = b.a
    sprite(name, { w: box[2], h: box[3], pivot, edge: "none" }, grid(0, 0, rows))
  }
  const placed = (name) => ({ asset: name, x: BOXES[name][0] + PIVOTS[name][0], y: BOXES[name][1] + PIVOTS[name][1] })
  // a canvas box [x, y, w, h] for an fx on the loop's 40 ms frames
  const boxed = ([, , w, h]) => ({ w, h, pivot: [0, 0], loop: true, ms: EVERY_40 })

  // Lumpy bands of lobes ([centre x, centre y, rx, ry]) along rows: [row, rx, ry, seed, share of lobes left out]
  function lobes(rows) {
    const out = []
    for (const [cy, rx, ry, seed, gaps] of rows) {
      const r = rng(seed)
      for (let x = -14; x < W + 14;) {
        const w = rx * (0.7 + r() * 0.8)
        if (r() >= gaps) out.push([x + w * 0.6, cy + (r() - 0.5) * ry, w, ry * (0.6 + r() * 0.6)])
        x += w * (0.8 + r() * 0.6)
      }
    }
    return out
  }
  // which px of a box [x, y, w, h] the lobes cover, as a mask in scene rows
  function lobeMask(list, box) {
    const [bx, by, bw, bh] = box
    const m = new Uint8Array(W * H)
    for (const [cx, cy, rx, ry] of list) {
      for (let y = Math.max(by, Math.floor(cy - ry)); y < Math.min(by + bh, Math.ceil(cy + ry)); y++) {
        for (let x = Math.max(bx, Math.floor(cx - rx)); x < Math.min(bx + bw, Math.ceil(cx + rx)); x++) {
          const dx = (x + 0.5 - cx) / rx
          const dy = (y + 0.5 - cy) / ry
          if (dx * dx + dy * dy <= 1) m[y * W + x] = 1
        }
      }
    }
    return m
  }

  // A 3x5 font for signs: rows top to bottom, x lit
  const FONT = {
    A: "xxx|x.x|xxx|x.x|x.x", C: "xxx|x..|x..|x..|xxx", D: "xx.|x.x|x.x|x.x|xx.", E: "xxx|x..|xx.|x..|xxx", F: "xxx|x..|xx.|x..|x..",
    H: "x.x|x.x|xxx|x.x|x.x", I: "xxx|.x.|.x.|.x.|xxx", O: "xxx|x.x|x.x|x.x|xxx", P: "xxx|x.x|xxx|x..|x..", R: "xx.|x.x|xx.|x.x|x.x",
    S: "xxx|x..|xxx|..x|xxx", T: "xxx|.x.|.x.|.x.|.x.", U: "x.x|x.x|x.x|x.x|xxx", 2: "xx.|..x|.x.|x..|xxx", 4: "x.x|x.x|xxx|..x|..x",
    "+": "...|.x.|xxx|.x.|...", "-": "...|...|xxx|...|...", " ": "...|...|...|...|...",
  }
  // a line of text as a list of lit px [x, y], 4 px a letter
  const textPx = (s) => [...s].flatMap((ch, n) => FONT[ch].split("|").flatMap((row, y) => [...row].flatMap((v, x) => (v === "x" ? [[n * 4 + x, y]] : []))))

  // ---- sky: night going down to the city's glow, low clouds lit from below ----
  // Stops from the top: [row at the glow, key, rows it sinks away from the glow]; each change goes through a 2-row checker
  const SKY = [[0, "0", 0], [16, "1", 0], [34, "2", 2], [52, "3", 4], [70, "4", 8], [86, "5", 10], [100, "6", 12], [112, "7", 12], [124, "8", 10], [136, "9", 8]]
  const GLOW_X = 280
  const SKY_H = 160
  const CLOUDS = lobes([[18, 16, 4, 3, 0.35], [46, 20, 5, 5, 0.25], [76, 24, 6, 7, 0.2], [98, 22, 5, 9, 0.45]])
  layer("sky", [0, 0, W, SKY_H], (b) => {
    for (let x = 0; x < W; x++) {
      const g = Math.max(0, 1 - ((x - GLOW_X) / 240) ** 2)
      const rows = SKY.map(([row, , sink]) => row + sink * (1 - g))
      let i = 1
      for (let y = 0; y < SKY_H; y++) {
        while (i < SKY.length && y - rows[i] >= 1) i++
        b.a[y * W + x] = i < SKY.length && y - rows[i] >= -1 && (x + y) % 2 === 0 ? SKY[i][1] : SKY[i - 1][1]
      }
    }
    // the clouds: a step darker than the sky round them, their undersides lit three steps over the sky, fading up two rows
    const m = lobeMask(CLOUDS, [0, 0, W, SKY_H])
    const sky = b.a.slice()
    for (let y = 1; y < SKY_H - 3; y++) {
      for (let x = 0; x < W; x++) {
        if (!m[y * W + x]) continue
        const k = sky[y * W + x]
        b.a[y * W + x] = !m[(y + 1) * W + x] ? step(k, 3) : !m[(y + 2) * W + x] ? step(k, 2) : !m[(y + 3) * W + x] ? step(k, 1) : !m[(y - 1) * W + x] ? k : step(k, -1)
      }
    }
  })

  // ---- far: a skyline of hazy towers with strips of window light ----
  const FAR_BOX = [150, 40, 234, 116]
  const FAR = []
  {
    const r = rng(21)
    for (let x = 152; x < W;) {
      const w = 8 + Math.floor(r() * 13)
      FAR.push([x, w, 66 + Math.floor(r() * 46), r() < 0.3])
      x += w + Math.floor(r() * 4) - 1
    }
  }
  layer("far", FAR_BOX, (b) => {
    for (const [x0, w, top, spire] of FAR) {
      b.rect(x0, top, w, 156 - top, "H")
      b.rect(x0, top, 1, 156 - top, "h")
      if (spire) {
        b.rect(x0 + Math.floor(w / 2) - 1, top - 3, 3, 3, "H")
        b.rect(x0 + Math.floor(w / 2), top - 11, 1, 8, "H")
      }
      // window strips every 4 rows, in runs of 3 px
      for (let y = top + 3; y < 132; y += 4) {
        for (let x = x0 + 2; x + 3 <= x0 + w - 1; x += 4) {
          const v = hash(x * 3 + y, x0)
          if (v < 0.38) b.rect(x, y, 3, 1, v < 0.07 ? "E" : "e")
        }
      }
    }
    // their feet go into the smog along a ragged line, lighter lower down
    for (let x = 150; x < W; x++) {
      const edge = 128 + Math.floor(hash(x >> 2, 3) * 4)
      for (let y = edge; y < 156; y++) if (b.get(x, y) !== ".") b.set(x, y, y >= 146 + Math.floor(hash(x >> 3, 4) * 3) ? "6" : "5")
    }
  })

  // ---- smog between the far towers and the nearer ones: lumpy bands, lit from below, thin at their tops ----
  const SMOG_BOX = [150, 98, 234, 50]
  const SMOG = lobes([[110, 18, 4, 31, 0.3], [128, 22, 5, 37, 0.15], [140, 24, 5, 41, 0]])
  layer("smog", SMOG_BOX, (b) => {
    const m = lobeMask(SMOG, SMOG_BOX)
    for (let y = SMOG_BOX[1]; y < SMOG_BOX[1] + SMOG_BOX[3]; y++) {
      for (let x = SMOG_BOX[0]; x < W; x++) {
        if (!m[y * W + x]) continue
        if (!m[(y - 1) * W + x] && (x + y) % 2) continue
        b.set(x, y, !m[(y + 1) * W + x] || y === SMOG_BOX[1] + SMOG_BOX[3] - 1 ? "7" : !m[(y + 2) * W + x] ? "6" : "5")
      }
    }
  })

  // ---- towers: five nearer towers with window grids, a lit crown, a spire, a billboard, a ring and roof tanks ----
  const TOWER_BOX = [160, 4, 224, 152]
  // [left x, width, top row, side face width, kind]
  const TOWERS = [[174, 30, 50, 4, "crown"], [210, 30, 24, 5, "spire"], [248, 42, 62, 5, "board"], [296, 28, 36, 4, "ring"], [332, 52, 68, 6, "tanks"]]
  // the beacons on their masts: [x, y]
  const BEACONS = [[225, 7], [310, 19], [372, 46]]
  layer("towers", TOWER_BOX, (b) => {
    TOWERS.forEach(([x0, w, top, side, kind], n) => {
      const front = w - side
      let t0 = top
      // the crown steps in twice; the spire tapers
      if (kind === "crown") {
        b.rect(x0 + 6, top - 8, front - 12, 4, "T")
        b.rect(x0 + 3, top - 4, front - 6, 4, "T")
        b.rect(x0 + 3, top - 3, front - 6, 2, "c")
        b.rect(x0 + 3, top - 3, 1, 2, "C")
        b.rect(x0 + 6, top - 7, front - 12, 1, "r")
        b.rect(x0 + 14, top - 16, 1, 8, "T")
      } else if (kind === "spire") {
        b.poly([x0 + 4, top, x0 + front - 4, top, x0 + front / 2 + 0.5, top - 14], "T")
        b.poly([x0 + front / 2 - 0.5, top, x0 + front / 2 + 0.5, top, x0 + front / 2 + 0.5, top - 14], "R")
        b.rect(x0 + Math.floor(front / 2), BEACONS[0][1], 1, top - 14 - BEACONS[0][1], "T")
      } else if (kind === "ring") {
        b.rect(BEACONS[1][0], BEACONS[1][1], 1, top - BEACONS[1][1], "T")
        b.rect(x0 - 2, top + 4, w + 4, 3, "t")
        b.rect(x0 - 2, top + 5, w + 4, 1, "C")
        b.rect(x0 - 2, top + 5, 2, 1, "c")
        b.rect(x0 + w, top + 5, 2, 1, "c")
      } else if (kind === "tanks") {
        // two round water tanks on legs and a lattice mast
        for (const tx of [x0 + 6, x0 + 20]) {
          b.rect(tx + 1, top - 3, 1, 3, "t")
          b.rect(tx + 8, top - 3, 1, 3, "t")
          b.rect(tx, top - 12, 10, 9, "T")
          b.rect(tx, top - 12, 2, 9, "r")
          b.poly([tx - 0.5, top - 12, tx + 10.5, top - 12, tx + 5, top - 16], "T")
          for (let y = top - 10; y < top - 3; y += 3) b.rect(tx, y, 10, 1, "t")
        }
        const mx = BEACONS[2][0]
        for (let y = BEACONS[2][1]; y < top; y++) {
          const half = Math.floor((y - BEACONS[2][1]) / 6)
          b.set(mx - half, y, "T")
          b.set(mx + half, y, "T")
          if ((y - BEACONS[2][1]) % 4 === 0) b.rect(mx - half, y, 2 * half + 1, 1, "t")
        }
      }
      // the front face: a lit column at its left, floors of windows 4 px apart; the side face darker with narrow windows
      for (let y = t0; y < 156; y++) {
        for (let x = x0; x < x0 + w; x++) {
          let k
          if (x === x0) k = "R"
          else if (x >= x0 + front) {
            const sx = x - x0 - front
            k = sx === 0 ? "t" : (y - top) % 4 < 2 && sx % 2 === 1 && y > top + 1 ? "w" : "t"
          } else {
            const col = Math.floor((x - x0 - 2) / 4)
            const fl = Math.floor((y - top - 2) / 4)
            const inX = (x - x0 - 2) % 4 < 3 && x > x0 + 1 && x < x0 + front - 1
            const inY = (y - top - 2) % 4 < 2 && y > top + 1
            if (inX && inY) {
              const lit = hash(fl, n * 31) * 0.55 + hash(col + fl * 13, n) * 0.45
              k = lit > 0.74 ? (hash(col, fl + n) < 0.25 ? "Y" : hash(n, fl) < 0.3 ? "C" : "y") : lit > 0.69 ? "W" : "w"
            } else k = (y - top - 2) % 4 === 3 ? "t" : "T"
          }
          b.set(x, y, k)
        }
      }
      b.rect(x0, top, front, 1, "r")
      // a billboard on the face: a framed screen with a moon-like disc over bands of copy
      if (kind === "board") {
        const [bx, by] = [x0 + 6, top + 10]
        b.rect(bx - 1, by - 1, 28, 34, "t")
        for (let y = by; y < by + 32; y++) for (let x = bx; x < bx + 26; x++) b.set(x, y, y < by + 18 ? "a" : (x + y) % 2 && y < by + 20 ? "a" : "c")
        b.oval(bx + 13, by + 10, 7.2, 7.2, (x, y) => (x + y < bx + by + 18 ? "X" : "x"))
        b.oval(bx + 13, by + 10, 7.2, 7.2, (x, y) => (Math.hypot(x + 0.5 - bx - 13, y + 0.5 - by - 10) > 6.2 ? "A" : null))
        for (const [ly, lw] of [[by + 22, 18], [by + 25, 12], [by + 28, 15]]) b.rect(bx + 4, ly, lw, 2, ly === by + 22 ? "v" : "C")
        b.rect(bx + 2, by + 33, 2, 6, "t")
        b.rect(bx + 22, by + 33, 2, 6, "t")
      }
    })
    // their feet in the smog: windows dim above a ragged line, below it the smog's keys with the windows a step lighter
    for (let x = TOWER_BOX[0]; x < W; x++) {
      const edge = 128 + Math.floor(hash(x >> 2, 5) * 4)
      for (let y = 116; y < 156; y++) {
        const k = b.get(x, y)
        if (k === ".") continue
        const glass = "wWyYC".includes(k)
        if (y >= edge) b.set(x, y, y >= 142 + Math.floor(hash(x >> 3, 6) * 3) ? (glass ? "6" : "5") : glass ? "5" : "4")
        else if (glass) b.set(x, y, "w")
      }
    }
  })

  // ---- the elevated rail: a box girder deck on piers, catenary posts and the wire ----
  const RAIL_BOX = [150, 80, 234, 84]
  const DECK = 103
  const WIRE = 85
  layer("rail", RAIL_BOX, (b) => {
    // piers: a capped column under the deck, lit on its left, panel lines
    for (const px of [206, 286, 366]) {
      b.rect(px - 7, DECK + 10, 15, 3, "n")
      b.rect(px - 7, DECK + 10, 15, 1, "N")
      b.rect(px - 4, DECK + 13, 9, 164 - DECK - 13, "P")
      b.rect(px - 4, DECK + 13, 2, 164 - DECK - 13, "n")
      b.rect(px + 4, DECK + 13, 1, 164 - DECK - 13, "p")
      for (let y = DECK + 20; y < 164; y += 9) b.rect(px - 2, y, 6, 1, "p")
    }
    // the deck: a lit top edge, the side face in panels with stains under the joints, a dark lip under it
    for (let x = 150; x < W; x++) {
      const seg = x % 24
      b.set(x, DECK, "N")
      for (let y = DECK + 1; y < DECK + 8; y++) b.set(x, y, seg === 0 ? "p" : seg === 1 ? "N" : (seg === 2 || seg === 23) && y > DECK + 3 ? "P" : "n")
      b.set(x, DECK + 8, "P")
      b.set(x, DECK + 9, "p")
    }
    // catenary posts on the far edge with an arm over the track, and the wire
    for (let x = 166; x < W; x += 48) {
      b.rect(x, WIRE - 2, 2, DECK - WIRE + 2, "P")
      b.rect(x, WIRE - 2, 1, DECK - WIRE + 2, "n")
      b.rect(x - 6, WIRE - 2, 14, 1, "P")
    }
    b.rect(150, WIRE - 1, W - 150, 1, "p")
  })

  // ---- the train: three cars with lit windows, a pink stripe, bogies, the pantograph up to the wire ----
  const CAR = 44
  // the train's px, worked out once
  const TRAIN_ROWS = (() => {
    const b = keys(136, 18)
    for (let n = 0; n < 3; n++) {
      const x0 = n * (CAR + 2)
      const nose = n === 2
      for (let y = 3; y < 15; y++) {
        // the front car's nose slopes back to its roof
        const end = nose ? x0 + CAR - 1 - Math.max(0, Math.round((8 - y) * 0.8)) : x0 + CAR - 1
        for (let x = x0; x <= end; x++) {
          let k = y === 3 ? "q" : y === 4 ? "S" : y >= 13 ? "s" : y === 11 ? "A" : y === 12 ? "a" : "S"
          if (x === x0 || x === end) k = y >= 13 ? "p" : "s"
          b.set(x, y, k)
        }
      }
      // windows, warm in the first car, cool in the others, and two doors
      for (let x = x0 + 3; x < x0 + CAR - (nose ? 9 : 3); x += 6) {
        const door = x === x0 + 9 || x === x0 + 27
        const lit = n === 0 ? "Y" : "v"
        const dim = n === 0 ? "y" : "C"
        b.rect(x, 5, 4, door ? 7 : 5, "s")
        b.rect(x, 5, 4, door ? 6 : 4, lit)
        b.rect(x, 5, 4, 1, dim)
        if (door) b.rect(x - 1, 4, 6, 1, "s")
      }
      // roof boxes and the bogies with their wheels
      b.rect(x0 + 8, 2, 10, 1, "S")
      b.rect(x0 + 26, 2, 8, 1, "S")
      for (const wx of [x0 + 6, x0 + CAR - 10]) {
        b.rect(wx - 1, 14, 8, 2, "p")
        b.oval(wx + 1, 16, 1.6, 1.6, "n")
        b.oval(wx + 5, 16, 1.6, 1.6, "n")
      }
    }
    // the nose: a dark windscreen with a glint, the headlight; the tail light at the back
    b.poly([125, 4, 131, 4, 134, 8, 125, 8], "s")
    b.rect(129, 5, 2, 1, "V")
    b.rect(132, 10, 3, 1, "Z")
    b.rect(0, 10, 1, 2, "!")
    // the pantograph on the front car, its head on the wire
    b.line(104, 2, 108, 0, "P")
    b.line(112, 2, 108, 0, "P")
    b.rect(105, 0, 7, 1, "n")
    return b.rows()
  })()
  // The train, pivoted on its tail light
  sprite("train", { w: 136, h: 18, pivot: [0, 10], edge: "none" }, (c) => c.grid(0, 0, TRAIN_ROWS))
  // the train's left edge at t: it comes out from behind the building and leaves at the right, 7 px a frame
  const TRAIN_Y = WIRE + 10
  const trainX = (t) => 36 + 7 * Math.floor((t - TRAIN_IN) / 40)
  // The train on its pass, its blue windows dimmed a step for the purchase, window by window from the nose back on an eased
  // count, each through a half step (every other px)
  const DIM = [BUY - 100, BUY + 500]
  const DIM_AT = Math.floor(DIM[0] / 40) * 40
  const BLUE_WIN = []
  for (let n = 2; n >= 1; n--) for (let x = n * (CAR + 2) + CAR - (n === 2 ? 9 : 3) - 6; x >= n * (CAR + 2) + 3; x -= 6) BLUE_WIN.push([x, x === n * (CAR + 2) + 9 || x === n * (CAR + 2) + 27])
  fx("train_pass", { w: 136, h: 18, pivot: [0, 10], loop: true, ms: [TRAIN_IN, DIM_AT - TRAIN_IN, ...Array((TRAIN_OUT - DIM_AT) / 40).fill(40), LOOP - TRAIN_OUT] }, (c) => {
    if (c.t < TRAIN_IN || c.t >= TRAIN_OUT) return
    c.grid(0, 0, TRAIN_ROWS)
    const level = easeIO(span(c.t, DIM[0], DIM[1])) * BLUE_WIN.length
    BLUE_WIN.forEach(([x, door], i) => {
      if (level < i + 0.5) return
      const half = level < i + 1
      for (let y = 5; y < (door ? 11 : 9); y++) for (let dx = 0; dx < 4; dx++) if (!half || (dx + y) % 2) c.px(x + dx, y, y === 5 ? "c" : "C")
    })
  })

  // ---- the shops across the street: a corner store, a shuttered garage with a water tank, a glass shop, flats ----
  const MID_BOX = [168, 110, 216, 68]
  // the hologram projector on the flats' roof (the hologram ad stands over it)
  const PROJECTOR = [336, 123]
  layer("mid", MID_BOX, (b) => {
    // [left, right, roof row]
    const BLOCKS = [[168, 222, 138], [222, 262, 128], [262, 322, 142], [322, 384, 126]]
    for (const [x0, x1, top] of BLOCKS) {
      for (let y = top; y < 178; y++) {
        for (let x = x0; x < x1; x++) {
          const brick = (y - top) % 3 === 2 || (x + (Math.floor((y - top) / 3) % 2) * 3) % 6 === 0
          b.set(x, y, x === x0 ? "d" : x === x1 - 1 ? "b" : brick && hash(x >> 1, y) < 0.5 ? "b" : "B")
        }
      }
      // a parapet with a lit coping
      b.rect(x0, top, x1 - x0, 1, "D")
      b.rect(x0, top + 1, x1 - x0, 1, "d")
      b.rect(x0, 176, x1 - x0, 2, "b")
    }
    // the corner store: green-lit glass, shelves and a door, a sign board above it
    b.rect(178, 150, 38, 21, "b")
    for (let y = 151; y < 170; y++) for (let x = 179; x < 215; x++) b.set(x, y, y % 5 === 0 ? "(" : x > 205 && x < 213 ? (y > 154 ? "(" : ")") : (x - 179) % 9 === 0 ? "(" : ")")
    b.rect(206, 155, 7, 15, "(")
    b.rect(207, 156, 5, 13, ")")
    b.rect(211, 162, 1, 2, "[")
    b.rect(176, 142, 42, 7, "b")
    b.rect(177, 143, 40, 5, "B")
    // the garage: a rolling shutter, an upper window, the water tank on legs
    b.rect(227, 148, 30, 30, "b")
    for (let y = 149; y < 176; y++) b.rect(228, y, 28, 1, y % 2 ? "d" : "B")
    b.rect(228, 174, 28, 2, "D")
    b.rect(240, 170, 4, 3, "b")
    b.rect(232, 134, 22, 9, "b")
    b.rect(233, 135, 20, 7, "w")
    b.rect(233, 135, 6, 7, "W")
    b.rect(242, 135, 1, 7, "b")
    for (const lx of [235, 247]) b.rect(lx, 120, 1, 8, "b")
    b.rect(233, 114, 17, 7, "B")
    b.rect(233, 114, 3, 7, "d")
    b.poly([232.5, 114, 250.5, 114, 241.5, 110], "B")
    b.rect(233, 116, 17, 1, "b")
    b.rect(233, 119, 17, 1, "b")
    // the glass shop: a striped awning, cool-lit glass with shelves
    for (let x = 266; x < 318; x++) for (let y = 148; y < 153; y++) b.set(x, y, Math.floor((x + y) / 3) % 2 ? "a" : "b")
    b.rect(266, 153, 52, 1, "b")
    b.rect(268, 155, 48, 16, "b")
    for (let y = 156; y < 170; y++) for (let x = 269; x < 315; x++) b.set(x, y, y === 161 || y === 166 ? "c" : (x - 269) % 12 === 0 ? "c" : y < 158 ? "C" : x % 3 === 0 && y % 5 !== 1 ? "c" : "C")
    b.rect(304, 156, 10, 14, "c")
    b.rect(305, 157, 8, 12, "C")
    // the flats: two rows of windows with sills, a balcony rail, a small AC unit
    for (const wy of [132, 150]) {
      for (let wx = 328; wx < 380; wx += 13) {
        const lit = hash(wx, wy) < 0.45
        b.rect(wx - 1, wy - 1, 10, 9, "b")
        b.rect(wx, wy, 8, 7, lit ? "y" : "w")
        b.rect(wx, wy, 8, 2, lit ? "Y" : "W")
        b.rect(wx + 4, wy, 1, 7, "b")
        b.rect(wx - 1, wy + 7, 10, 1, "D")
      }
    }
    b.rect(326, 158, 56, 1, "d")
    for (let x = 327; x < 381; x += 3) b.rect(x, 159, 1, 4, "d")
    b.rect(326, 163, 56, 1, "d")
    b.rect(344, 168, 10, 7, "d")
    b.rect(345, 169, 8, 5, "B")
    b.oval(351, 171.5, 2, 2, "b")
    // the projector: a squat housing on legs with a lens looking up
    b.rect(PROJECTOR[0] - 5, PROJECTOR[1], 11, 3, "d")
    b.rect(PROJECTOR[0] - 4, PROJECTOR[1] - 2, 9, 2, "B")
    b.rect(PROJECTOR[0] - 2, PROJECTOR[1] - 3, 5, 1, "c")
    b.rect(PROJECTOR[0] - 1, PROJECTOR[1] - 3, 3, 1, "C")
    b.rect(PROJECTOR[0] - 4, PROJECTOR[1] - 2, 9, 1, "D")
    // dark alleys between the blocks
    b.rect(258, 146, 4, 32, "b")
    b.rect(318, 150, 4, 28, "b")
  })

  // ---- the near building: concrete panels, windows over four floors, a fire escape, AC units, a drain pipe, the blade sign's
  // housing, the noodle bar on the ground floor with its marquee and awning, a meter box and a vent ----
  const NEAR_BOX = [0, 0, 173, 178]
  // floors from the top of the ground floor up: each 32 rows; window columns: [left x]
  const FLOOR_H = 32
  const WIN_X = [8, 36, 64, 92, 120]
  // each window's look by floor (bottom first): d dark, w warm, b blinds, c cool, t a dark room with a TV, o one that goes on later
  const WIN_KIND = ["wdcbd", "dbdtw", "cwdbo", "bddoc"]
  const winBox = (fl, col) => [WIN_X[col], 128 - FLOOR_H * (fl + 1) + 6, 18, 17]
  // the AC units: [x, y], 18 by 12, the fan's centre at (x + 12, y + 6)
  const ACS = [[92, 57], [120, 89], [8, 89], [120, 25]]
  // the blade sign's housing and its letters' strokes, a made-up word stacked top to bottom (each [x0, y0, x1, y1] in a 10 by
  // 12 box)
  const BLADE = [150, 22, 17, 76]
  const GLYPHS = [
    [[1, 0, 1, 11], [1, 0, 7, 0], [7, 0, 9, 2], [9, 2, 9, 4], [9, 4, 7, 6], [7, 6, 1, 6], [4, 6, 9, 11]],
    [[1, 0, 1, 9], [1, 9, 3, 11], [3, 11, 7, 11], [7, 11, 9, 9], [9, 9, 9, 0]],
    [[1, 0, 1, 11], [2, 6, 8, 0], [4, 5, 9, 11]],
    [[3, 0, 7, 0], [7, 0, 9, 2], [9, 2, 9, 9], [9, 9, 7, 11], [7, 11, 3, 11], [3, 11, 1, 9], [1, 9, 1, 2], [1, 2, 3, 0]],
  ]
  // the glyphs as tube px: [x, y, 1 for the core]
  const BLADE_PX = (() => {
    const g = keys(W, H)
    GLYPHS.forEach((strokes, n) => {
      const ox = BLADE[0] + 3
      const oy = BLADE[1] + 4 + n * 18
      for (const [x0, y0, x1, y1] of strokes) g.line(ox + x0, oy + y0, ox + x1, oy + y1, "X")
    })
    const out = []
    for (let y = BLADE[1]; y < BLADE[1] + BLADE[3]; y++) {
      for (let x = BLADE[0]; x < BLADE[0] + BLADE[2]; x++) {
        if (g.get(x, y) === "X") out.push([x, y, 1])
        else if (g.get(x - 1, y) === "X" || g.get(x + 1, y) === "X" || g.get(x, y - 1) === "X" || g.get(x, y + 1) === "X") out.push([x, y, 0])
      }
    }
    return out
  })()
  // the marquee's panel and its LED rows [x, y, w, h]
  const MARQUEE = [12, 111, 80, 14]
  const LED = [16, 115, 72, 5]
  // the bowl sign in the bar's window: tube px [x, y, 1 for the core], an arc, two chopsticks and steam
  const BOWL_PX = (() => {
    const g = keys(W, H)
    const [cx, cy] = [34, 148]
    for (let a = 0; a <= 180; a += 6) g.set(Math.round(cx + 7 * Math.cos((a * Math.PI) / 180)), Math.round(cy + 5 * Math.sin((a * Math.PI) / 180)), "X")
    g.line(cx - 8, cy, cx + 8, cy, "X")
    g.line(cx + 2, cy - 1, cx + 7, cy - 7, "X")
    g.line(cx + 4, cy - 1, cx + 9, cy - 6, "X")
    for (const sx of [cx - 4, cx - 1]) for (let j = 0; j < 4; j++) g.set(sx + (j % 2), cy - 3 - j, "X")
    const out = []
    for (let y = cy - 9; y < cy + 7; y++) {
      for (let x = cx - 10; x < cx + 11; x++) {
        if (g.get(x, y) === "X") out.push([x, y, 1])
        else if (g.get(x - 1, y) === "X" || g.get(x + 1, y) === "X" || g.get(x, y - 1) === "X" || g.get(x, y + 1) === "X") out.push([x, y, 0])
      }
    }
    return out
  })()
  // the vent over the vending machine (steam comes out of it) and the vending machine's place
  const VENT = [150, 138, 15, 10]
  const VEND = [116, 143]
  // the facade's light from the signs, the bar and the machine: [x, y, reach]
  const FACADE_LIGHTS = [[158, 60, 44], [52, 118, 34], [36, 152, 30], [130, 162, 24], [75, 150, 16]]
  const facadeLight = (x, y) => {
    let v = 0
    for (const [lx, ly, r] of FACADE_LIGHTS) v = Math.max(v, 1 - Math.hypot(x - lx, y - ly) / r)
    return v
  }
  layer("near", NEAR_BOX, (b) => {
    // concrete panels 28 by 16 with joints, each a shade of its own, lighter near the lights
    for (let y = 0; y < 178; y++) {
      for (let x = 0; x < 168; x++) {
        const pr = Math.floor(y / 16)
        const pc = Math.floor((x + (pr % 2) * 14) / 28)
        const joint = y % 16 === 15 || (x + (pr % 2) * 14) % 28 === 27
        const v = facadeLight(x, y)
        let k = hash(pc, pr) < 0.3 ? "o" : "G"
        if (v > 0.62) k = step(k, 2)
        else if (v > 0.3) k = step(k, 1)
        b.set(x, y, joint ? step(k, -1) : k)
      }
    }
    // the corner pilaster, pink on its face toward the sign
    b.rect(167, 0, 6, 178, "o")
    b.rect(167, 0, 1, 178, "g")
    b.rect(172, 0, 1, 178, "g")
    for (let y = 0; y < 178; y++) if (facadeLight(167, y) > 0.35) b.set(168, y, "a")
    // windows: a metal frame, a sill with a shadow, grime under it; glass by kind
    WIN_KIND.forEach((row, fl) => {
      [...row].forEach((kind, col) => {
        const [x, y, w, h] = winBox(fl, col)
        b.rect(x - 1, y - 1, w + 2, 1, "g")
        b.rect(x, y, w, h, "I")
        for (let j = 1; j < h - 1; j++) {
          for (let i = 1; i < w - 1; i++) {
            let k
            if (kind === "w" || kind === "o") k = j < 4 ? "Y" : "y"
            else if (kind === "b") k = j % 2 ? "y" : "Y"
            else if (kind === "c") k = j % 3 === 0 ? "c" : "C"
            else k = (i + j) % 9 < 2 && i < w - 3 ? "I" : "i"
            if (kind === "o") k = (i + j) % 9 < 2 ? "I" : "i"
            b.set(x + i, y + j, k)
          }
        }
        // mullion and transom
        b.rect(x + 8, y + 1, 1, h - 2, "I")
        b.rect(x + 1, y + 5, w - 2, 1, "I")
        b.rect(x, y, w, 1, "j")
        b.rect(x - 1, y + h, w + 2, 1, "u")
        b.rect(x - 1, y + h + 1, w + 2, 1, "g")
        // grime from the sill's ends
        for (const [gx, long] of [[x + 1, 5 + Math.floor(hash(x, y) * 6)], [x + w - 3, 3 + Math.floor(hash(y, x) * 5)]]) {
          b.rect(gx, y + h + 2, 2, long, (px, py) => step(b.get(px, py), -1))
          b.rect(gx, y + h + 2 + long, 1, 2, (px, py) => step(b.get(px, py), -1))
        }
      })
    })
    // the drain pipe with collars, rust under two of them and a shoe at the foot
    for (let y = 0; y < 174; y++) {
      b.set(141, y, "J")
      b.set(142, y, "j")
      b.set(143, y, "I")
      if (y % 24 === 10) b.rect(140, y, 5, 2, (px) => (px === 140 ? "j" : px === 144 ? "i" : "J"))
    }
    for (const ry of [34, 106]) {
      b.rect(141, ry + 2, 3, 3, "Z")
      b.rect(142, ry + 5, 1, 4, "z")
      b.rect(141, ry + 5, 1, 2, "z")
    }
    b.rect(141, 172, 6, 3, "j")
    b.rect(141, 172, 6, 1, "J")
    b.rect(146, 172, 1, 3, "I")
    // a conduit along the floor lines with junction boxes
    for (const cy of [62, 94]) {
      b.rect(0, cy, 140, 1, "i")
      b.rect(104, cy - 2, 5, 5, "j")
      b.rect(104, cy - 2, 5, 1, "J")
    }
    // the fire escape: landings with grating and rails at the foot of floors 1-3, stairs between them, a drop ladder
    const LAND = [30, 88]
    for (let fl = 1; fl < 4; fl++) {
      const ly = 128 - FLOOR_H * fl - 4
      b.rect(LAND[0], ly, LAND[1] - LAND[0], 1, "J")
      b.rect(LAND[0], ly + 1, LAND[1] - LAND[0], 2, (px) => (px % 3 === 0 ? "i" : "I"))
      b.rect(LAND[0], ly - 9, LAND[1] - LAND[0], 1, "j")
      b.rect(LAND[0], ly - 5, LAND[1] - LAND[0], 1, "I")
      for (let x = LAND[0]; x < LAND[1]; x += 4) b.rect(x, ly - 8, 1, 8, "I")
      b.rect(LAND[0], ly - 9, 2, 12, "j")
      b.rect(LAND[1] - 2, ly - 9, 2, 12, "j")
      // brackets under the landing back to the wall
      b.line(LAND[0] + 2, ly + 3, LAND[0] + 8, ly + 9, "I")
      b.line(LAND[1] - 3, ly + 3, LAND[1] - 9, ly + 9, "I")
      if (fl < 3) {
        // stairs up to the next landing, alternating sides: treads 3 px deep rising 2 rows each over a stringer, a handrail
        // with balusters above them
        const [sx, dir] = fl % 2 ? [LAND[0] + 3, 1] : [LAND[1] - 4, -1]
        const ty = ly - FLOOR_H
        for (let i = 0; i < 48; i++) {
          const x = sx + dir * i
          const top = ly - 2 - 2 * Math.floor(i / 3)
          b.set(x, top, "j")
          b.rect(x, top + 1, 1, 2, "I")
          b.set(x, ly - 1 - Math.round((32 * i) / 48) + 2, "i")
          const rail = ly - 9 - Math.round((32 * i) / 48)
          b.set(x, rail, "j")
          if (i % 6 === 3) b.rect(x, rail + 1, 1, top - rail - 1, "I")
        }
        b.rect(sx + dir * 48, ty - 9, 1, 9, "j")
      }
    }
    const ladder = 128 - FLOOR_H - 4
    for (let y = ladder + 3; y < MARQUEE[1] - 1; y++) {
      b.set(78, y, "j")
      b.set(82, y, "I")
      if (y % 3 === 0) b.rect(79, y, 3, 1, "I")
    }
    // AC units on brackets: a casing with louvres and a round fan grille, a drip pipe
    for (const [x, y] of ACS) {
      b.line(x + 2, y + 12, x + 6, y + 16, "I")
      b.line(x + 15, y + 12, x + 11, y + 16, "I")
      b.rect(x, y, 18, 12, "j")
      b.rect(x, y, 18, 1, "l")
      b.rect(x, y + 1, 18, 1, "J")
      b.rect(x, y + 1, 1, 10, "J")
      b.rect(x + 17, y + 1, 1, 11, "I")
      b.rect(x, y + 11, 18, 1, "I")
      for (let ly = y + 3; ly < y + 10; ly += 2) b.rect(x + 2, ly, 5, 1, "I")
      b.oval(x + 12, y + 6, 4.4, 4.4, "I")
      b.oval(x + 12, y + 6, 3.4, 3.4, "i")
      b.rect(x + 1, y + 12, 1, 6, "I")
      b.rect(x + 1, y + 18, 1, 2, "i")
    }
    // the blade sign's housing on two arms, its glyph tubes dark (the lit tubes are the neon_blade sprite)
    const [bx, by, bw, bh] = BLADE
    b.rect(144, by + 4, bx - 144, 2, "I")
    b.rect(144, by + bh - 8, bx - 144, 2, "I")
    b.rect(bx, by, bw, bh, "i")
    b.rect(bx, by, bw, 1, "j")
    b.rect(bx, by, 1, bh, "I")
    b.rect(bx + bw - 1, by, 1, bh, "g")
    b.rect(bx, by + bh - 1, bw, 1, "I")
    for (const [x, y] of BLADE_PX) b.set(x, y, "a")
    // the vent: a frame with four louvres
    const [vx, vy, vw, vh] = VENT
    b.rect(vx, vy, vw, vh, "j")
    b.rect(vx, vy, vw, 1, "J")
    for (let y = vy + 2; y < vy + vh - 1; y += 2) {
      b.rect(vx + 1, y, vw - 2, 1, "i")
      b.rect(vx + 1, y - 1, vw - 2, 1, "I")
    }
    // the meter box with a dial and its conduit up the wall
    b.rect(102, 141, 10, 15, "j")
    b.rect(102, 141, 10, 1, "J")
    b.rect(103, 143, 8, 6, "I")
    b.oval(107, 146, 2.2, 2.2, "l")
    b.set(107, 146, "i")
    b.rect(106, 150, 3, 4, "I")
    b.rect(106, 129, 2, 12, "I")
    // the ground floor: a lintel band, the marquee on hangers, the awning lit amber from it
    b.rect(0, 126, 168, 2, "o")
    b.rect(0, 128, 168, 1, "g")
    const [mx, my, mw, mh] = MARQUEE
    for (const hx of [20, 82]) b.rect(hx, my - 6, 1, 6, "I")
    b.rect(mx, my, mw, mh, "j")
    b.rect(mx, my, mw, 1, "J")
    b.rect(mx + 1, my + 1, mw - 2, mh - 2, "I")
    b.rect(LED[0] - 1, LED[1] - 1, LED[2] + 2, LED[3] + 2, "i")
    b.rect(mx, my + mh - 1, mw, 1, "g")
    for (let x = 4; x < 104; x++) {
      for (let y = 129; y < 136; y++) b.set(x, y, y === 135 ? "g" : y === 134 ? "J" : x % 3 === 0 ? "I" : y < 131 ? (x % 3 === 1 ? "@" : "&") : "j")
    }
    // the bar's window: warm light, shelves of bottles, three lamps, the counter and stools
    b.rect(7, 137, 57, 34, "I")
    b.rect(8, 138, 55, 32, "j")
    for (let y = 139; y < 169; y++) for (let x = 9; x < 62; x++) b.set(x, y, y < 142 ? "Y" : "y")
    for (let x = 11; x < 60; x++) {
      b.set(x, 146, "z")
      if (hash(x, 3) < 0.55 && x % 2) b.rect(x, 143, 1, 3, hash(x, 4) < 0.5 ? "z" : "Z")
    }
    for (const lx of [16, 34, 52]) {
      b.rect(lx, 139, 1, 4, "z")
      b.rect(lx - 2, 143, 5, 1, "z")
      b.rect(lx - 1, 144, 3, 1, "Z")
    }
    b.rect(9, 158, 53, 1, "Z")
    b.rect(9, 159, 53, 10, "z")
    for (let x = 12; x < 60; x += 6) b.rect(x, 161, 1, 7, "Z")
    for (const sx of [14, 30, 46]) {
      b.rect(sx, 162, 5, 1, "Z")
      b.rect(sx + 2, 163, 1, 6, "Z")
    }
    for (const [x, y] of BOWL_PX) b.set(x, y, "c")
    b.rect(7, 170, 57, 1, "g")
    for (let y = 171; y < 178; y++) for (let x = 7; x < 64; x++) b.set(x, y, y === 174 || x % 6 === 0 ? "G" : "o")
    // the door: glass with the bar seen warm through it, a handle; the menu board beside it
    b.rect(66, 136, 19, 42, "I")
    b.rect(67, 137, 17, 25, "&")
    b.rect(67, 137, 17, 2, "@")
    b.rect(74, 137, 1, 25, "I")
    b.rect(67, 162, 17, 16, "j")
    b.rect(67, 162, 17, 1, "J")
    b.rect(81, 158, 1, 6, "l")
    b.rect(87, 141, 13, 20, "I")
    b.rect(88, 142, 11, 18, "Y")
    for (let y = 144; y < 159; y += 3) b.rect(89, y, 4 + Math.floor(hash(y, 9) * 5), 1, "z")
    for (let y = 144; y < 159; y += 3) b.rect(96, y, 2, 1, "Z")
    // the plinth along the foot of the wall
    b.rect(85, 174, 83, 4, (px, py) => (py === 174 ? "o" : "g"))
  })

  // ---- neon: the blade sign, the bowl in the bar's window, the corner store's sign ----
  // A sign of tube px [x, y, 1 for the core] in scene px, cut to its box; it returns its track, pivoted on its lowest px
  function neon(name, list, box, core, ring) {
    let low = list[0]
    for (const p of list) if (p[1] > low[1] || (p[1] === low[1] && p[0] < low[0])) low = p
    sprite(name, { w: box[2], h: box[3], pivot: [low[0] - box[0], low[1] - box[1]], edge: "none" }, (c) => {
      for (const [x, y, k] of list) c.px(x - box[0], y - box[1], k ? core : ring)
    })
    return { asset: name, x: low[0], y: low[1] }
  }
  // a made-up word in capitals on the corner store's board, the bars at its ends
  const STORE_SIGN = [178, 143, 38, 5]
  const STORE_PX = [[178, 145, 0], [179, 145, 0], [214, 145, 0], [215, 145, 0]]
  ;[["xxxxx", "...x.", "..x..", ".x...", "xxxxx"], [".xxx.", "x...x", "x...x", "x...x", ".xxx."], ["x...x", ".x.x.", "..x..", ".x.x.", "x...x"], [".xxx.", "x...x", "xxxxx", "x...x", "x...x"]].forEach((rows, n) =>
    rows.forEach((row, y) => [...row].forEach((v, x) => { if (v === "x") STORE_PX.push([184 + n * 7 + x, 143 + y, 1]) })))
  const SIGNS = [neon("neon_blade", BLADE_PX, BLADE, "X", "x"), neon("neon_bowl", BOWL_PX, [24, 139, 21, 16], "V", "v"), neon("neon_store", STORE_PX, STORE_SIGN, "[", ")")]

  // ---- the street: wet pavement in slabs, the kerb with a drain, the road with puddles, a manhole and lane marks ----
  const STREET_BOX = [0, 178, W, 38]
  const KERB = 196
  const DRAIN = [236, 198, 20, 3]
  // puddles on the road: [centre x, centre y, rx, ry]; their far rims catch the sky
  const PUDDLES = [[60, 207, 24, 3.2], [196, 209, 32, 3.6], [302, 204.5, 17, 2.4], [362, 211, 18, 3]]
  // the light the pavement takes, as streaks: [x0, x1, key] from the bar, the machine and the blade sign
  const SPILLS = [[8, 63, "@", "&", 13], [67, 84, "&", "&", 8], [117, 144, "C", "c", 14], [151, 167, "A", "a", 10]]
  // the pavement's keys before the lights are mirrored in it, so an effect can take a light away
  let PAVE
  // hairline cracks in the asphalt, as runs of points
  const CRACKS = [[[88, 203], [92, 204], [95, 204], [99, 206], [104, 207]], [[95, 204], [97, 202]], [[214, 213], [219, 212], [224, 212], [229, 214]], [[350, 203], [354, 205], [356, 208]]]
  layer("street", STREET_BOX, (b) => {
    // pavement slabs: three courses, joints every 32 px offset by half; the wall's shadow at the back
    const COURSES = [[178, 5], [183, 6], [189, 7]]
    COURSES.forEach(([y0, hgt], n) => {
      for (let y = y0; y < y0 + hgt; y++) {
        for (let x = 0; x < W; x++) {
          const sx = (x + n * 16) % 32
          const slab = Math.floor((x + n * 16) / 32)
          let k = hash(slab, n) < 0.35 ? "|" : "}"
          if (y === y0 || sx === 31) k = "{"
          else if (y === y0 + 1 && sx < 30) k = step(k, 1)
          b.set(x, y, k)
        }
      }
    })
    b.rect(0, 178, W, 1, "<")
    PAVE = b.a.slice()
    // the lights mirrored in the wet pavement: upright streaks under each, longest in the middle, every other one shorter, bright
    // near the wall, their feet thinned in a checker; the joints show through
    for (const [x0, x1, k, dim, most] of SPILLS) {
      for (let x = x0; x < x1; x++) {
        const u = ((x + 0.5 - x0) / (x1 - x0)) * 2 - 1
        const long = Math.round(most * (1 - u * u) * (x % 2 ? 1 : 0.6) + (hash(x, 43) - 0.5) * 3)
        for (let y = 179; y < 179 + long && y < KERB; y++) {
          if (b.get(x, y) === "{" || (y >= 177 + long && (x + y) % 2)) continue
          b.set(x, y, y < 181 && Math.abs(u) < 0.55 ? k : dim)
        }
      }
    }
    // the kerb: a lit top, its face in blocks, the drain's mouth with bars
    for (let x = 0; x < W; x++) {
      b.set(x, KERB, "=")
      b.set(x, KERB + 1, "-")
      for (let y = KERB + 2; y < KERB + 5; y++) b.set(x, y, x % 40 === 0 ? "{" : "~")
    }
    const [dx, dy, dw, dh] = DRAIN
    b.rect(dx, dy, dw, dh, "<")
    for (let x = dx + 2; x < dx + dw; x += 3) b.rect(x, dy, 1, dh, "{")
    // the road: dark asphalt, a wet gutter, worn wheel tracks in runs with staggered ends, patches, cracks, a crossing
    for (let y = KERB + 5; y < H; y++) for (let x = 0; x < W; x++) b.set(x, y, y < KERB + 7 ? "<" : y < KERB + 9 ? ">" : "{")
    for (const ty of [205, 206, 211, 212]) {
      for (let x = (ty % 2) * 3; x < W;) {
        const run = 6 + Math.floor(hash(x, ty) * 16)
        if (hash(x, ty + 9) < 0.65) b.rect(x, ty, run, 1, "}")
        x += run + 2 + Math.floor(hash(ty, x) * 7)
      }
    }
    for (const [px, py, pw, ph] of [[18, 203, 28, 6], [146, 209, 34, 7], [258, 203, 24, 5]]) {
      b.rect(px, py, pw, ph, ">")
      b.rect(px, py, pw, 1, "}")
      b.rect(px, py, 1, ph, "}")
    }
    for (const pts of CRACKS) for (let i = 0; i + 1 < pts.length; i++) b.line(...pts[i], ...pts[i + 1], "<")
    // the crossing: stripes along the road, worn away in pieces
    for (let y = 204; y < H; y += 4) {
      for (let x = 296; x < 340; x++) {
        if (hash(Math.floor(x / 3), y) < 0.15) continue
        b.rect(x, y, 1, 2, y === 204 ? "|" : "-")
      }
    }
    for (let x = 10; x < 290; x += 52) b.rect(x, 213, 22, 1, "-")
    // the grate in the gutter in front of the drain
    b.rect(dx + 1, KERB + 5, dw - 2, 2, "~")
    for (let x = dx + 2; x < dx + dw - 2; x += 2) b.rect(x, KERB + 5, 1, 2, "<")
    // a manhole cover: a round ring with a cross grid, drawn by rule both halves alike
    b.oval(122.5, 210.5, 7.5, 3, "~")
    b.oval(122.5, 210.5, 6.5, 2.2, (x, y) => ((x - 116) % 3 === 0 || y === 210 ? "<" : "{"))
    // puddles: the sky's glow, darker toward the near side, a pale rim at the far edge
    for (const [cx, cy, rx, ry] of PUDDLES) {
      b.oval(cx, cy, rx, ry, (x, y) => (y + 0.5 < cy - ry * 0.3 ? "+" : "*"))
      for (let x = Math.ceil(cx - rx * 0.6); x < cx + rx * 0.6; x++) b.set(x, Math.floor(cy - ry + 0.5), "|")
    }
  })

  // ---- props on the pavement: a utility pole with a transformer, a bin and bags ----
  const POLE = [278, 36]
  // where the cables hang from: the building's corner and the pole's arm
  const CABLE_ENDS = [[172, 58], [270, 48], [288, 48], [383, 56], [172, 88], [282, 70]]
  layer("props", [180, 30, 116, 162], (b) => {
    const [px, top] = POLE
    for (let y = top; y < 190; y++) {
      b.set(px, y, "J")
      b.set(px + 1, y, "j")
      b.set(px + 2, y, "I")
      b.set(px + 3, y, "i")
    }
    b.rect(px - 10, 47, 24, 2, "I")
    b.rect(px - 10, 47, 24, 1, "j")
    for (const ix of [px - 9, px + 12]) b.rect(ix, 45, 1, 2, "l")
    b.line(px - 6, 49, px, 54, "I")
    b.line(px + 9, 49, px + 3, 54, "I")
    // the transformer: a drum with bands, a lid, brackets
    b.rect(px + 4, 60, 8, 14, "j")
    b.rect(px + 4, 60, 2, 14, "J")
    b.rect(px + 11, 60, 1, 14, "I")
    b.rect(px + 4, 59, 8, 1, "l")
    for (const y of [63, 70]) b.rect(px + 4, y, 8, 1, "I")
    b.rect(px + 3, 62, 1, 2, "I")
    b.rect(px + 3, 70, 1, 2, "I")
    // a street plate, flyers stuck on, the footing
    b.rect(px - 9, 112, 9, 6, "c")
    b.rect(px - 9, 112, 9, 1, "C")
    b.rect(px - 7, 114, 5, 1, "V")
    b.rect(px - 7, 116, 3, 1, "C")
    b.rect(px - 1, 113, 1, 4, "I")
    for (const [fy, k] of [[148, "Y"], [156, "x"], [163, "q"]]) {
      b.rect(px, fy, 4, 5, k)
      b.rect(px, fy + 5, 3, 1, step(k, -1))
    }
    b.rect(px - 2, 186, 8, 4, "N")
    b.rect(px - 2, 186, 8, 1, "q")
    // the bin: a ribbed drum with a domed lid, lit on its left
    b.oval(192, 177, 6.5, 2, "J")
    b.rect(186, 177, 13, 13, (x) => (x === 186 ? "J" : x === 198 ? "i" : (x - 186) % 3 === 0 ? "I" : "j"))
    b.rect(186, 189, 13, 1, "i")
    b.rect(188, 181, 9, 2, "I")
    // bags of rubbish beside it, a wet shine on each
    for (const [cx, cy, rx, ry] of [[205, 186.5, 6, 4], [213, 187.5, 5, 3], [208, 182, 4, 3]]) {
      b.oval(cx, cy, rx, ry, (x, y) => (y + 0.5 > cy + ry * 0.5 ? "i" : "I"))
      b.rect(Math.round(cx - rx * 0.4), Math.round(cy - ry * 0.5), 2, 1, "j")
      b.set(Math.round(cx - rx * 0.4), Math.round(cy - ry * 0.5), "l")
    }
    b.rect(207, 178, 2, 2, "I")
  })

  // ---- the vending machine: a lit header, cans on four shelves behind glass, the panel, the tray ----
  const VM = { w: 30, h: 40 }
  // the cans' places: shelves' top rows and columns; each shelf's two can keys [body, label]
  const SHELVES = [11, 17, 23]
  const CAN_X = [3, 7, 11, 15]
  const CANS = [[["A", "x"], ["@", "%"]], [[")", "["], ["C", "v"]], [["@", "%"], ["A", "x"]]]
  // the can at [shelf, column] in the machine's px
  function can(b, s, n) {
    const [body, label] = CANS[s][n % 2]
    const x = CAN_X[n]
    const y = SHELVES[s]
    b.rect(x, y, 3, 1, "l")
    b.rect(x, y + 1, 3, 4, body)
    b.rect(x, y + 2, 3, 1, label)
    b.rect(x, y + 1, 1, 4, step(body, 1))
  }
  sprite("vending", { w: VM.w, h: VM.h, pivot: [1, VM.h - 1], edge: "none" }, (c) => {
    const b = keys(VM.w, VM.h)
    // body: the front lit at its left edge, the side face in shade, a cap
    b.rect(0, 0, 30, 40, "j")
    b.rect(27, 0, 3, 40, "I")
    b.rect(29, 1, 1, 39, "i")
    b.rect(0, 0, 30, 1, "J")
    b.rect(0, 1, 27, 1, "l")
    b.rect(0, 1, 1, 38, "J")
    b.rect(26, 2, 1, 37, "I")
    // the header: a lit panel with its name
    b.rect(2, 2, 23, 7, "C")
    b.rect(2, 2, 23, 1, "v")
    b.rect(2, 8, 23, 1, "c")
    for (const [x, y] of textPx("ICE+")) b.set(6 + x, 3 + y, "V")
    // the display: lit glass, shelves with cans, a glare at its top right
    b.rect(2, 9, 17, 22, "I")
    b.rect(3, 10, 15, 20, "c")
    SHELVES.forEach((y, s) => {
      CAN_X.forEach((x, n) => can(b, s, n))
      b.rect(3, y + 5, 15, 1, "j")
    })
    b.rect(3, 10, 15, 1, "C")
    for (let i = 0; i < 4; i++) b.rect(15 - i, 10 + i, 2, 1, "v")
    // the panel: a screen, buttons in pairs, a coin slot, a card reader
    b.rect(20, 10, 6, 8, "I")
    b.rect(21, 11, 4, 6, "i")
    for (const y of [19, 21]) {
      b.rect(21, y, 2, 1, "J")
      b.rect(23, y, 2, 1, "J")
    }
    b.rect(21, 23, 4, 3, "I")
    b.rect(22, 23, 1, 3, "i")
    b.rect(21, 27, 4, 2, "i")
    b.rect(24, 27, 1, 1, ")")
    // the tray behind its flap, the coin cup, a sticker, a kick plate with slots
    b.rect(3, 31, 14, 6, "I")
    b.rect(4, 32, 12, 4, "i")
    b.rect(4, 32, 12, 1, "J")
    b.rect(20, 31, 5, 4, "I")
    b.rect(21, 32, 3, 2, "i")
    b.rect(20, 35, 3, 2, "A")
    b.rect(20, 35, 1, 1, "x")
    b.rect(0, 37, 27, 1, "I")
    b.rect(1, 38, 25, 2, "I")
    for (let x = 4; x < 24; x += 4) b.rect(x, 38, 2, 1, "i")
    b.rect(2, 39, 3, 1, "i")
    b.rect(22, 39, 3, 1, "i")
    c.grid(0, 0, b.rows())
  })


  // ---- the pedestrian ----
  // The canvas, with the foot column and the floor edge under the boots
  const PD = { w: 30, h: 42, fx: 16, fy: 40 }
  // the near arm from the shoulder: bone lengths, the wrist at rest and held up in front of the chest (px from the feet)
  const SHOULDER = [0, -20]
  const UPPER = 5
  const FORE = 5
  const HAND_DOWN = [0, -10]
  const HAND_UP = [-5, -16]
  // the far arm: where it comes out of the coat's front and its bone lengths
  const FAR_SHOULDER = [-1, -20]
  const FAR_UPPER = 5
  const FAR_FORE = 5.6
  // the wrist hologram's panel [x, y, w, h], px from the feet, held over the raised wrist
  const PANEL = [-18, -37, 20, 14]
  // where the far hand meets the panel's lower edge on each tap (x px from the feet)
  const TAP_X = [-11, -10, -11]
  // the far hand's beats: [ms, x, y] it is at then, eased between; hidden before the first and after the last. Each tap
  // meets the panel's lower edge on the 40 ms frame its row lights and pulls back a px the next; the hand holds still while
  // the panel closes.
  const FAR_HAND = [[1400, -3, -15], [1500, -4, -19], [1560, -4, -19], [1600, -4, -18], [1660, -4, -18], [1700, -4, -19],
    ...TAPS.map((t) => Math.ceil((t + 80) / 40) * 40).flatMap((t, i) => [[t - 160, -3, -19], [t, TAP_X[i], PANEL[1] + PANEL[3] + 1], [t + 40, TAP_X[i] + 1, PANEL[1] + PANEL[3] + 2], [t + 200, -3, -19]]),
    [HOLO_CLOSED - 40, -3, -19], [HOLO_CLOSED + 120, -3, -14]]
  const farHand = (t) => {
    if (t < FAR_HAND[0][0] || t >= FAR_HAND[FAR_HAND.length - 1][0]) return null
    let i = 0
    while (FAR_HAND[i + 1][0] <= t) i++
    const [t0, x0, y0] = FAR_HAND[i]
    const [t1, x1, y1] = FAR_HAND[i + 1]
    const u = easeIO(span(t, t0, t1))
    return [Math.round(x0 + (x1 - x0) * u), Math.round(y0 + (y1 - y0) * u)]
  }
  // the pose at t: breath lowers the chest a px and the head a frame later; look tips the head down to the wrist; lag is the
  // hood's back a frame after the head; hem stirs the coat's back corner; wrist is the near wrist; far the far hand or null;
  // bead is a rain drop's step down the hood (-1 for none)
  function poseAt(t) {
    const breathAt = (u) => (((u % 1500) + 1500) % 1500 < 750 ? 0 : 1)
    const raise = easeIO(span(t, ARM_UP, RAISED)) * (1 - easeIO(span(t, ARM_DOWN, LOWERED)))
    // the breath goes on only while the arms rest; the wrist at rest moves with the chest
    const chest = raise > 0 ? 0 : breathAt(t)
    let wrist = [HAND_DOWN[0] + (HAND_UP[0] - HAND_DOWN[0]) * raise, HAND_DOWN[1] + chest + (HAND_UP[1] - HAND_DOWN[1]) * raise]
    // the touch presses the wrist down a px
    if (t >= TOUCH + 100 && t < TOUCH + 160) wrist = [wrist[0], wrist[1] + 1]
    const look = (u) => (u >= ARM_UP + 400 && u < BUY - 200 ? 1 : 0)
    const r = t % 3000
    return {
      chest,
      head: (raise > 0 ? 0 : breathAt(t - 40)) + look(t),
      lag: (raise > 0 ? 0 : breathAt(t - 120)) + look(t - 80),
      hem: t % 2000 >= 800 && t % 2000 < 1240 ? 1 : 0,
      wrist: wrist.map(Math.round),
      far: farHand(t),
      bead: r < 960 ? Math.floor(r / 120) : -1,
    }
  }
  // the elbow for a wrist: the joint that keeps both bones their length, bent back (down and back for the far arm)
  function elbow(sx, sy, wx, wy, upper = UPPER, fore = FORE, far = false) {
    const dx = wx - sx
    const dy = wy - sy
    const d = Math.min(Math.hypot(dx, dy), upper + fore - 0.001)
    const a = (upper * upper - fore * fore + d * d) / (2 * d)
    const h = Math.sqrt(Math.max(0, upper * upper - a * a))
    const ux = dx / (Math.hypot(dx, dy) || 1)
    const uy = dy / (Math.hypot(dx, dy) || 1)
    const mx = sx + ux * a
    const my = sy + uy * a
    // of the two joints, the one further back (to the right)
    const e1 = [mx - uy * h, my + ux * h]
    const e2 = [mx + uy * h, my - ux * h]
    if (far) return e1[0] + e1[1] >= e2[0] + e2[1] ? e1 : e2
    return e1[0] >= e2[0] ? e1 : e2
  }
  // the hood's rain beads at rest and the drop's path down its back (px from the feet, before the head's offset)
  const BEADS = [[-2, -31], [1, -31]]
  const BEAD_PATH = [[2, -31], [3, -30], [3, -29], [4, -28], [4, -27], [4, -26], [4, -25], [4, -24]]
  // Facing left: far leg, near leg, boots, coat, hood with goggles and mask, the far arm, the near arm with the wrist device;
  // each lined in black where it crosses what is drawn
  function drawPed(pose) {
    const b = keys(PD.w, PD.h)
    const owner = new Array(PD.w * PD.h).fill(0)
    const X = (x) => PD.fx + x
    const Y = (y) => PD.fy + y
    // line: true lines the part against everything drawn, or a list of the part ids it is lined against
    const part = (id, line, draw) => {
      const p = keys(PD.w, PD.h)
      draw(p)
      if (line) {
        const ink = new Set()
        for (let y = 0; y < PD.h; y++) {
          for (let x = 0; x < PD.w; x++) {
            if (p.get(x, y) !== ".") continue
            const near = p.get(x - 1, y) !== "." || p.get(x + 1, y) !== "." || p.get(x, y - 1) !== "." || p.get(x, y + 1) !== "."
            const o = owner[y * PD.w + x]
            if (near && b.get(x, y) !== "." && o !== id && (line === true || line.includes(o))) ink.add(y * PD.w + x)
          }
        }
        for (const i of ink) b.a[i] = "k"
      }
      for (let i = 0; i < p.a.length; i++) {
        if (p.a[i] !== ".") {
          b.a[i] = p.a[i]
          owner[i] = id
        }
      }
    }
    const { chest, head, lag, hem, wrist, far, bead } = pose
    // legs and boots
    part(1, false, (p) => {
      p.rect(X(0), Y(-9), 3, 7, "m")
      p.rect(X(0), Y(-2), 4, 2, "K")
    })
    part(2, true, (p) => {
      p.rect(X(-3), Y(-9), 3, 7, "M")
      p.rect(X(-1), Y(-9), 1, 7, "m")
      p.rect(X(-4), Y(-2), 4, 1, "K")
      p.rect(X(-5), Y(-1), 5, 1, "K")
      p.rect(X(-4), Y(-2), 2, 1, "U")
    })
    // the coat: shoulders to a hem past the knees, a front edge lit by the machine, a belt, the back in shade
    const cy = chest
    part(3, false, (p) => {
      p.poly([X(-3.5), Y(-22 + cy), X(3), Y(-22 + cy), X(4.5), Y(-18 + cy), X(4.5), Y(-13), X(5.5 + hem), Y(-7.5), X(-5.5), Y(-7.5), X(-4.5), Y(-13), X(-4.5), Y(-19 + cy)], (x, y) => {
        const rx = x - PD.fx
        const ry = y - PD.fy
        if (ry === -8) return "f"
        if (ry === -13) return rx === -3 ? "j" : "f"
        if (rx <= -4 && ry < -8) return "L"
        if (rx === -2 && ry > -19) return "f"
        if (rx >= 3) return "f"
        if (ry === -11 && rx >= 0 && rx <= 2) return "f"
        return "F"
      })
    })
    // the hood: a dome with a brim over the face, the back falling to the shoulders; inside it the mask and goggles
    const hy = head
    part(4, true, (p) => {
      p.oval(X(-0.5), Y(-27 + hy), 5, 5, (x, y) => {
        const rx = x + 0.5 - X(-0.5)
        const ry = y + 0.5 - Y(-27 + hy)
        return rx + ry < -4 ? "L" : rx > 2.5 || ry > 3 ? "f" : "F"
      })
      p.poly([X(1), Y(-28 + hy), X(4.5), Y(-25 + hy), X(4.5), Y(-21 + lag), X(0), Y(-21 + cy)], (x, y) => (x - PD.fx >= 3 ? "f" : "F"))
      // the face in the hood's opening: a dark recess, the goggles' glow, the mask below
      p.rect(X(-5), Y(-28 + hy), 3, 6, "i")
      p.rect(X(-5), Y(-27 + hy), 3, 1, "v")
      p.set(X(-4), Y(-27 + hy), "V")
      p.rect(X(-5), Y(-25 + hy), 3, 3, "I")
      p.set(X(-5), Y(-25 + hy), "j")
      p.rect(X(-2), Y(-29 + hy), 1, 7, "L")
    })
    // An arm 3 px wide from joint a to joint z (px centres): the sleeve's teal a step over the coat's, lit along its upper
    // front by the machine; no line of its own over the coat. key(x, y, u) may take a px first.
    const sleeveArm = (p, a, z, key) => {
      const len = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1
      let nx = (z[1] - a[1]) / len
      let ny = -(z[0] - a[0]) / len
      if (nx + ny > 0) [nx, ny] = [-nx, -ny]
      p.cap(a[0], a[1], z[0], z[1], 1.25, (x, y, u) => {
        const own = key && key(x, y, u)
        if (own) return own
        const o = (x + 0.5 - a[0] - (z[0] - a[0]) * u) * nx + (y + 0.5 - a[1] - (z[1] - a[1]) * u) * ny
        return o > 0.6 ? '"' : "L"
      })
    }
    // a mitten round a px centre: 3 by 3, light on its upper front
    const mitten = (p, hx, hy) => {
      const x0 = Math.round(hx - 1.5)
      const y0 = Math.round(hy - 1.5)
      p.rect(x0, y0, 3, 3, "J")
      p.rect(x0, y0, 3, 2, "l")
      p.set(x0 + 2, y0 + 1, "J")
    }
    // joints from px off the feet to px centres on the canvas
    const C = ([x, y]) => [X(x) + 0.5, Y(y) + 0.5]
    // the far arm, from the coat's front to the hand, behind the near arm
    if (far) {
      const fs = [FAR_SHOULDER[0], FAR_SHOULDER[1] + cy]
      const fe = elbow(fs[0], fs[1], far[0], far[1], FAR_UPPER, FAR_FORE, true)
      part(5, false, (p) => {
        sleeveArm(p, C(fs), C(fe))
        sleeveArm(p, C(fe), C(far))
      })
      part(8, [4], (p) => mitten(p, ...C(far)))
    }
    // the near arm: shoulder, elbow and wrist at fixed lengths; the device on the wrist; the mitten
    const sy = SHOULDER[1] + cy
    const [ex, ey] = elbow(SHOULDER[0], sy, wrist[0], wrist[1])
    const S = C([SHOULDER[0], sy])
    const E = C([ex, ey])
    const Wr = C(wrist)
    const dirx = (wrist[0] - ex) / FORE
    const diry = (wrist[1] - ey) / FORE
    const band = []
    part(6, [8], (p) => {
      sleeveArm(p, S, E)
      // the device: a band round the wrist end of the forearm
      sleeveArm(p, E, Wr, (x, y, u) => {
        if (u < 0.75) return null
        band.push([x, y])
        return "J"
      })
    })
    part(7, [1, 2, 3, 4, 5, 8], (p) => mitten(p, Wr[0] + dirx * 2.4, Wr[1] + diry * 2.4))
    // the device's screen: the band's top px, the front one of a row
    band.sort((p, q) => p[1] - q[1] || p[0] - q[0])
    const dev = band.find(([x, y]) => b.get(x, y) === "J") ?? band[0]
    b.set(dev[0], dev[1], "v")
    // the outer line all round
    const out = b.a.slice()
    for (let y = 0; y < PD.h; y++) {
      for (let x = 0; x < PD.w; x++) {
        if (b.get(x, y) !== ".") continue
        if (b.get(x - 1, y) !== "." || b.get(x + 1, y) !== "." || b.get(x, y - 1) !== "." || b.get(x, y + 1) !== ".") out[y * PD.w + x] = "k"
      }
    }
    b.a.splice(0, b.a.length, ...out)
    // line px with no colour round them go; clear px shut inside are lined
    const opaque = (x, y) => b.get(x, y) !== "."
    const colour = (x, y) => opaque(x, y) && b.get(x, y) !== "k"
    for (let y = 0; y < PD.h; y++) {
      for (let x = 0; x < PD.w; x++) {
        if (b.get(x, y) !== "k") continue
        let any = false
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) any = any || colour(x + i, y + j)
        if (!any) b.a[y * PD.w + x] = "."
      }
    }
    const outside = new Uint8Array(PD.w * PD.h)
    const stack = []
    for (let x = 0; x < PD.w; x++) stack.push(x, 0, x, PD.h - 1)
    for (let y = 0; y < PD.h; y++) stack.push(0, y, PD.w - 1, y)
    while (stack.length) {
      const y = stack.pop()
      const x = stack.pop()
      if (x < 0 || y < 0 || x >= PD.w || y >= PD.h || outside[y * PD.w + x] || opaque(x, y)) continue
      outside[y * PD.w + x] = 1
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1)
    }
    for (let i = 0; i < b.a.length; i++) if (b.a[i] === "." && !outside[i]) b.a[i] = "k"
    // the machine's light on the edge that faces it: the first coloured px of each row
    for (let y = 0; y < PD.h; y++) {
      const x = b.a.slice(y * PD.w, (y + 1) * PD.w).findIndex((k) => k !== "." && k !== "k")
      if (x > 0 && b.get(x - 1, y) === "k") {
        const k = b.get(x, y)
        if ("FfL".includes(k)) b.set(x, y, '"')
        else if (k === "K") b.set(x, y, "U")
      }
    }
    // rain beads on the hood and the drop running down its back
    for (const [x, y] of BEADS) if (b.get(X(x), Y(y + hy)) === "F" || b.get(X(x), Y(y + hy)) === "L") b.set(X(x), Y(y + hy), "l")
    if (bead >= 0) {
      const [x, y] = BEAD_PATH[bead]
      if (b.get(X(x), Y(y + hy)) !== "k" && b.get(X(x), Y(y + hy)) !== ".") b.set(X(x), Y(y + hy), "V")
    }
    return { rows: b.rows(), wrist: dev, eyes: [X(-4), Y(-27 + hy)] }
  }
  // the frames: a drawing every 40 ms, a run of the same drawing joined into one frame
  const PED_FRAMES = []
  {
    const drawn = {}
    for (let t = 0; t < LOOP; t += 40) {
      const pose = poseAt(t)
      const key = JSON.stringify(pose)
      const f = (drawn[key] ??= drawPed(pose))
      const last = PED_FRAMES[PED_FRAMES.length - 1]
      if (last && last.rows === f.rows) last.ms += 40
      else PED_FRAMES.push({ ...f, ms: 40, at: t })
    }
  }
  anim("walker", { w: PD.w, h: PD.h, pivot: [PD.fx, PD.fy], figure: true, points: { wrist: PED_FRAMES.map((f) => f.wrist), eyes: PED_FRAMES.map((f) => f.eyes) } },
    ...PED_FRAMES.map((f) => frame({ ms: f.ms }, grid(0, 0, f.rows))))
  // where the pedestrian stands: the feet on the pavement's row 190, facing the machine
  const PED = [160, 190]
  // the wrist device in the scene at t ms
  const wristAt = (t) => {
    const f = PED_FRAMES.findLast((g) => g.at <= ((t % LOOP) + LOOP) % LOOP)
    return [PED[0] - PD.fx + f.wrist[0], PED[1] - PD.fy + f.wrist[1]]
  }

  // ---- ambient animation ----
  // The vending machine answers: its screen wakes, shows a menu that follows the taps, confirms in green; a light runs down
  // the panel, the can falls behind the glass into the tray, the flap jolts and the tray light fades
  const PICKS = [[1, 2], [2, 1], [0, 3]]
  const DROP = [BUY + 80, BUY + 240]
  // the tray light comes on once the can lies in the tray
  const LIT = DROP[1] + 120
  fx("vend", { w: VM.w, h: VM.h, pivot: [1, VM.h - 1], loop: true, ms: EVERY_40 }, (c) => {
    const t = c.t
    const sel = t < TAPS[0] + 80 ? 0 : t < TAPS[1] + 80 ? 1 : 2
    // the screen: an idle scan line, waking, the menu, the green confirmation, back to idle
    if (t < HOLO_OPEN || t >= HOLO_CLOSED + 200) {
      c.rect(21, 11, 4, 6, "c")
      c.rect(21, 11 + Math.floor(t / 200) % 6, 4, 1, "C")
    } else if (t < HOLO_OPENED) {
      const u = span(t, HOLO_OPEN, HOLO_OPEN + 160)
      c.rect(21, 11, 4, 6, u < 0.5 ? "c" : "C")
      if (u >= 1) c.rect(22, 13, 2, 2, Math.floor((t - HOLO_OPEN) / 120) % 2 ? "V" : "v")
    } else if (t < BUY) {
      c.rect(21, 11, 4, 6, "c")
      for (let i = 0; i < 3; i++) c.rect(21, 11 + i * 2, i === sel ? 4 : 3, 1, i === sel ? "V" : "C")
    } else if (t < HOLO_CLOSED + 200) {
      const fade = t >= HOLO_CLOSED ? 1 : 0
      c.rect(21, 11, 4, 6, t < BUY + 80 ? "[" : fade ? "(" : ")")
      if (t >= BUY + 80) {
        c.px(21, 14, "[")
        c.px(22, 15, "[")
        c.px(23, 14, "[")
        c.px(24, 13, "[")
      }
    }
    // the picked can lit in its slot while it is chosen
    if (t >= HOLO_OPENED && t < BUY + 80) {
      const [s, n] = PICKS[sel]
      const x = CAN_X[n]
      const y = SHELVES[s]
      c.rect(x, y, 3, 1, "V")
      c.rect(x - 1, y + 5, 5, 1, "V")
    }
    // the light running down the panel's edge
    if (t >= BUY && t < BUY + 320) {
      const y = 9 + Math.floor(((t - BUY) / 320) * 24)
      c.rect(19, y, 1, 3, "V")
      c.rect(19, y - 2, 1, 2, "v")
    }
    // the can falling in front of the shelves into the tray
    if (t >= DROP[0] && t < DROP[1]) {
      const [s, n] = PICKS[2]
      const u = (t - DROP[0]) / (DROP[1] - DROP[0])
      const y = Math.round(SHELVES[s] + (30 - SHELVES[s]) * u * u)
      const [body, label] = CANS[s][n % 2]
      // drawn only inside the glass, whose last row is 29
      if (y < 30) c.rect(CAN_X[n], y, 3, 1, "l")
      if (y + 1 < 30) c.rect(CAN_X[n], y + 1, 3, Math.min(4, 29 - y), body)
      if (y + 2 < 30) c.rect(CAN_X[n], y + 2, 3, 1, label)
    }
    // the can drops through the dark outlet, lands lying in the tray and the flap jolts; then the tray lights from inside,
    // fading in steps, the can darkening with it
    const [body, label] = CANS[PICKS[2][0]][PICKS[2][1] % 2]
    if (t >= DROP[1] && t < DROP[1] + 40) {
      c.rect(12, 32, 3, 1, "l")
      c.rect(12, 33, 3, 3, body)
      c.rect(12, 34, 3, 1, label)
    }
    if (t >= DROP[1] + 40 && t < DROP[1] + 120) {
      c.rect(4, 32, 12, 1, "i")
      c.rect(4, 33, 12, 1, "J")
    }
    if (t >= LIT && t < 5400) {
      const k = t < BOUGHT + 200 ? "v" : t < 4800 ? "C" : "c"
      c.rect(4, 33, 12, 3, k)
      if (k === "v") c.rect(6, 35, 8, 1, "V")
    }
    if (t >= DROP[1] + 40 && t < 5400) {
      const dark = t < LIT ? 0 : t < BOUGHT + 200 ? 0 : t < 4800 ? 1 : 2
      const [b, l] = dark < 2 ? [step(body, -dark), step(label, -dark)] : ["I", "I"]
      c.rect(11, 34, 4, 2, b)
      c.rect(13, 34, 1, 2, l)
      c.rect(11, 34, 1, 2, dark < 2 ? "l" : "I")
    }
  })

  // The marquee: words scrolling left a px a frame, one round in the loop
  const SCROLL = textPx("HOT SOUP - 24H - FRESH ICED TEA -   ")
  fx("marquee", { w: LED[2], h: LED[3], pivot: [0, 0], loop: true, ms: EVERY_40 }, (c) => {
    const s = c.frame % 150
    const rows = Array.from({ length: LED[3] }, () => new Array(LED[2]).fill("."))
    for (const [x, y] of SCROLL) {
      for (const xx of [x - s, x - s + 150]) {
        if (xx >= 0 && xx < LED[2]) rows[y][xx] = "%"
      }
    }
    // a dimmer px right of each lit one, the glow of the LEDs
    for (const row of rows) for (let x = LED[2] - 1; x > 0; x--) if (row[x] === "." && row[x - 1] === "%") row[x] = "@"
    c.grid(0, 0, rows.map((r) => r.join("")).join("\n"))
  })

  // The AC fans: four blades turning 15 degrees a frame, a quarter turn every 6 frames
  fx("fans", { w: 136, h: 80, pivot: [0, 0], loop: true, ms: EVERY_40 }, (c) => {
    const turn = ((c.frame % 6) * Math.PI) / 12
    for (const [ax, ay] of ACS) {
      const cx = ax + 12
      const cy = ay + 6
      for (let y = cy - 4; y < cy + 4; y++) {
        for (let x = cx - 4; x < cx + 4; x++) {
          const dx = x + 0.5 - cx
          const dy = y + 0.5 - cy
          const d = Math.hypot(dx, dy)
          if (d > 3.4) continue
          const a = (((Math.atan2(dy, dx) - turn) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)
          c.px(x - 2, y - 20, d < 1 ? "l" : a < 0.5 ? "J" : a < 0.75 ? "j" : "i")
        }
      }
    }
  })

  // A light's state at t over its spans [[on, off], ...]: 2 on, 1 the dim step for 80 ms after it switches, 0 off
  const lightAt = (spans, t) => {
    let lit = false
    let since = Infinity
    for (const [a, z] of spans) {
      if (t >= a && t < z) {
        lit = true
        since = a === 0 ? Infinity : t - a
      } else if (t >= z && z < LOOP) since = Math.min(since, t - z)
    }
    return since < 80 ? 1 : lit ? 2 : 0
  }
  // Two rooms of the building that go on and off and a TV's flicker: [floor, column, on key, dim key, spans]
  const ROOMS = [[2, 4, "y", "&", [[1720, 4880]]], [3, 3, "Y", "y", [[0, 920], [3360, LOOP]]]]
  // the TV's brightness every 120 ms: 0, 1 or 2
  const TV = Array.from({ length: LOOP / 120 }, (_, i) => Math.floor(hash(i, 77) * 3))
  const TV_WIN = winBox(1, 3)
  fx("rooms", { w: 140, h: 128, pivot: [0, 0], loop: true, ms: EVERY_40 }, (c) => {
    const t = c.t
    const p = pen([0, 0, 140, 128])
    for (const [fl, col, on, dim, spans] of ROOMS) {
      const s = lightAt(spans, t)
      if (!s) continue
      // light behind the window's frame, a lamp's brighter top
      const [x, y, w, h] = winBox(fl, col)
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) if (i !== 8 && j !== 5) p.set(x + i, y + j, s === 1 ? dim : j < 4 ? step(on, 1) : on)
    }
    // the TV's blue glow on the room's back wall
    const tv = TV[Math.floor(t / 120)]
    const [tx, ty] = TV_WIN
    for (let j = 7; j < 15; j++) for (let i = 9; i < 16; i++) if (tv > 0 || (i + j) % 2) p.set(tx + i, ty + j, tv === 2 && j > 9 ? "C" : "c")
    p.done(c)
  })

  // The skyline's life: tower windows that switch through a dim step ([tower, column, floor, on key, spans]) and the red
  // beacons on the masts, each blinking on its own beat
  const TOWER_LIGHTS = [[0, 2, 4, "y", [[640, 3200]]], [1, 3, 6, "C", [[0, 2080], [4400, LOOP]]], [1, 1, 15, "Y", [[2200, 4600]]], [2, 7, 2, "y", [[1240, 3880]]],
    [3, 2, 5, "Y", [[2680, 5320]]], [3, 4, 10, "y", [[0, 1000], [3000, LOOP]]], [4, 8, 4, "C", [[0, 1480], [3920, LOOP]]], [4, 3, 6, "y", [[1800, 5000]]]]
  const SKYLINE_BOX = [174, 2, 202, 104]
  fx("skyline", boxed(SKYLINE_BOX), (c) => {
    const [ox, oy] = SKYLINE_BOX
    for (const [n, col, fl, on, spans] of TOWER_LIGHTS) {
      const [x0, , top] = TOWERS[n]
      const s = lightAt(spans, c.t)
      c.rect(x0 + 2 + 4 * col - ox, top + 2 + 4 * fl - oy, 3, 2, s === 2 ? on : s === 1 ? "W" : "w")
    }
    BEACONS.forEach(([x, y], n) => {
      const u = (c.t + n * 700) % 1500
      if (u < 80 || (u >= 360 && u < 480)) c.px(x - ox, y - oy, "$")
      else if (u < 360) {
        c.px(x - ox, y - oy, "!")
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1]]) c.px(x + dx - ox, y + dy - oy, "$")
      }
    })
  })

  // The cables from the building's corner to the pole and on: each sags and sways a px up and down, a whole number of
  // rounds a loop: [from, to, sag px, ms a round, ms in]
  const CABLES = [[0, 1, 9, 2000, 0], [2, 3, 7, 3000, 500], [4, 5, 12, 2000, 1000], [0, 5, 16, 3000, 1700]]
  const CABLE_BOX = [170, 40, 214, 64]
  // the sway: 0, 1, 0, -1 px, each held a quarter of the round
  const swayAt = (round, phase, t) => [0, 1, 0, -1][Math.floor((((t + phase) % round) / round) * 4)]
  // the drawing for each set of sways, made once
  const CABLE_DRAWN = new Map()
  fx("cables", boxed(CABLE_BOX), (c) => {
    const sways = CABLES.map(([, , , round, phase]) => swayAt(round, phase, c.t))
    const id = sways.join()
    if (CABLE_DRAWN.has(id)) return c.grid(0, 0, CABLE_DRAWN.get(id))
    const g = keys(CABLE_BOX[2], CABLE_BOX[3])
    const p = { set: (x, y, k) => g.set(x, y, k) }
    for (const [a, z, sag, round, phase] of CABLES) {
      const [x0, y0] = CABLE_ENDS[a]
      const [x1, y1] = CABLE_ENDS[z]
      const s = sag + swayAt(round, phase, c.t)
      let py = null
      for (let x = x0; x <= x1; x++) {
        const u = (x - x0) / (x1 - x0)
        const y = Math.round(y0 + (y1 - y0) * u + s * 4 * u * (1 - u))
        // keep the line whole where it steps more than a px
        if (py !== null) for (let yy = Math.min(py, y) + 1; yy < Math.max(py, y); yy++) p.set(x - 1 - CABLE_BOX[0], yy - CABLE_BOX[1], "p")
        p.set(x - CABLE_BOX[0], y - CABLE_BOX[1], "p")
        py = y
      }
    }
    CABLE_DRAWN.set(id, g.rows())
    c.grid(0, 0, g.rows())
  })

  // ---- effects ----
  // the vent's and the drain's mouths, where the steam comes out
  const STEAM = [[VENT[0] + 7, VENT[1]], [DRAIN[0] + 10, KERB + 4]]
  const TAU = Math.PI * 2
  // Keys set in scene px over a box [x, y, w, h], the last one at a px kept, put on the fx canvas
  function pen([bx, by, bw, bh]) {
    const cells = new Map()
    return {
      set(x, y, k) {
        const i = Math.round(x) - bx
        const j = Math.round(y) - by
        if (k && i >= 0 && j >= 0 && i < bw && j < bh) cells.set(j * bw + i, k)
      },
      // one grid for each 16 px tile that has keys, cut to them: far fewer calls than a px each
      done(c) {
        const tiles = new Map()
        for (const [n, k] of cells) {
          const i = n % bw
          const j = (n - i) / bw
          const id = (j >> 4) * 64 + (i >> 4)
          let tile = tiles.get(id)
          if (!tile) tiles.set(id, (tile = [i, j, i, j, []]))
          if (i < tile[0]) tile[0] = i
          if (j < tile[1]) tile[1] = j
          if (i > tile[2]) tile[2] = i
          if (j > tile[3]) tile[3] = j
          tile[4].push(i, j, k)
        }
        for (const [x0, y0, x1, y1, list] of tiles.values()) {
          const w = x1 - x0 + 1
          const g = new Array(w * (y1 - y0 + 1)).fill(".")
          for (let q = 0; q < list.length; q += 3) g[(list[q + 1] - y0) * w + list[q] - x0] = list[q + 2]
          const rows = []
          for (let r = 0; r < g.length; r += w) rows.push(g.slice(r, r + w).join(""))
          c.grid(x0, y0, rows.join("\n"))
        }
      },
    }
  }
  const BRIGHTER = { c: "C", C: "v", v: "V", a: "A", A: "x", x: "X" }
  const DIMMER = { V: "v", v: "C", C: "c", X: "x", x: "A", A: "a" }
  // which puddle each px of the road is in, -1 for none
  const POOL = new Int8Array(W * H).fill(-1)
  PUDDLES.forEach(([cx, cy, rx, ry], n) => {
    for (let y = Math.floor(cy - ry); y < Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x < Math.ceil(cx + rx); x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) POOL[y * W + x] = n
    }
  })

  // The signs' stutters, once a loop each: [start ms, a state every 40 ms: 0 off, 1 dim, 2 on]; the blade sign's third letter
  // has a weak tube of its own
  const STUTTERS = [[760, "020012"], [2240, "1121"], [4640, "0020012"]]
  const WEAK = [3360, "1211"]
  const stateAt = ([a, s], t) => {
    const i = Math.floor((t - a) / 40)
    return i >= 0 && i < s.length ? +s[i] : 2
  }
  const signLevel = (n, t) => stateAt(STUTTERS[n], t) / 2
  // the machine's light pulse at the purchase, 1 down to 0
  const pulse = (t) => (t >= BUY && t < BUY + 480 ? 1 - (t - BUY) / 480 : 0)
  // the purchase's green flash, 1 for 160 ms and down to 0 by BOUGHT
  const flash = (t) => (t >= BUY && t < BOUGHT ? Math.min(1, (BOUGHT - t) / (BOUGHT - BUY - 160)) : 0)
  // the wrist hologram's light, 0 to 1
  const holoLevel = (t) => span(t, HOLO_OPEN + 160, HOLO_OPENED) * (1 - span(t, HOLO_CLOSE, HOLO_CLOSE + 240))
  // the hologram ad's glitches, 6 frames each from these ms; its light on each glitch frame
  const AD_GLITCHES = [1360, 5240]
  const adGlitch = (t) => {
    for (const g of AD_GLITCHES) if (t >= g && t < g + 240) return Math.floor((t - g) / 40)
    return -1
  }
  const adLevel = (t) => [1, 1, 0.2, 1, 1, 0.6][adGlitch(t)] ?? 1
  // the ad's picture box, and the row its scan band is on at t: it climbs the picture four times a loop
  const AD_IMG = [310, 54, 53, 46]
  const adBand = (t) => AD_IMG[1] + AD_IMG[3] - 1 - Math.floor(((t % 1500) / 1500) * AD_IMG[3])
  // the wrist hologram's panel in the scene: top left, width, height and its lower edge's row
  const [PX, PY, PW, PH] = [PED[0] + PANEL[0], PED[1] + PANEL[1], PANEL[2], PANEL[3]]
  const PB = PY + PH - 1
  // the goggles' middle px in the scene at t
  const eyesAt = (t) => {
    const f = PED_FRAMES.findLast((g) => g.at <= t)
    return [PED[0] - PD.fx + f.eyes[0], PED[1] - PD.fy + f.eyes[1]]
  }
  // The lights the effects answer to at t: [x, y, power, reach, colour], colour p pink, c cyan, g green, w the wrist's
  const BLADE_X = BLADE[0] + 8
  // a light that wavers a step on its own beat of ms, as a tube or a screen does
  const waver = (t, ms) => (Math.floor(t / ms) % 2 ? 1.06 : 1)
  function lightsAt(t) {
    const blade = 0.55 * signLevel(0, t)
    const out = [34, 52, 70, 88].map((y) => [BLADE_X, y, blade, 30, "p"])
    out.push([BLADE_X, 182, 0.4 * blade, 24, "p"], [34, 150, 0.45 * signLevel(1, t) * waver(t, 300), 34, "c"], [197, 146, 0.55 * signLevel(2, t) * waver(t, 250), 26, "g"])
    out.push([131, 166, (0.3 + 0.35 * pulse(t)) * waver(t, 200), 26, "c"], [336, adBand(t), 0.32 * adLevel(t), 40, "c"])
    const h = holoLevel(t)
    if (h > 0) out.push([PX + 10, PY + 7, 0.6 * h, 22, "w"])
    // the flash on the machine's front, the hood and the pavement round them
    const f = flash(t)
    if (f > 0) out.push([131, 163, f, 40, "g"], [PX + 13, PY + 10, 0.5 * f, 20, "g"], [142, 192, 0.6 * f, 30, "g"])
    return out.filter((l) => l[2] > 0)
  }
  // ---- rain in three layers, the nearer faster, longer and brighter, each drop splashing where it lands; the light it passes
  // tints it through the veil over it ----
  // the slant in degrees from the right, and px across for each px down
  const SLANT = 76
  const SIN = Math.sin((SLANT * Math.PI) / 180)
  const LEAN = 1 / Math.tan((SLANT * Math.PI) / 180)
  // Drops in a box falling from row y0 at fall px a second to land between rows y1 and y2, across columns a to z (box px)
  const drops = ({ a, z, y0 = -10, y1, y2, fall, ...rest }) =>
    emit({ from: [(a + z) / 2 - LEAN * ((y1 + y2) / 2 - y0), y0], spread: [(z - a) / 2, 0], angle: [SLANT, SLANT], speed: [fall / SIN, fall / SIN],
      life: [((y1 - y0) / fall) * 1000, ((y2 - y0) / fall) * 1000 + 1], draw: "streak", ...rest })
  // what a drop leaves: a crown thrown up off the kerb and the roofs, a smaller one off the road, a dot on the pavement
  const CROWN = { n: 3, angle: [-165, -15], speed: [30, 70], gravity: 480, life: [100, 180], draw: "dot", keys: "Ql" }
  const HOP = { n: 2, angle: [-160, -20], speed: [20, 50], gravity: 420, life: [60, 140], draw: "dot", keys: "l" }
  const DOT = { n: 1, angle: [-90, -90], speed: [0, 0], life: [40, 41], draw: "dot", keys: "q" }
  // Rings where drops land in the puddles: [ms, x, y], each puddle a ring every 600 ms or so, at new places
  const RINGS = PUDDLES.flatMap(([cx, cy, rx, ry], n) => {
    const k = Math.max(3, Math.round(rx / 3))
    return Array.from({ length: k }, (_, i) => [Math.floor(((i + hash(i, n + 60) * 0.6) * LOOP) / k / 40) * 40, Math.round(cx + (hash(i, n + 70) - 0.5) * rx * 1.3), Math.round(cy + (hash(i, n + 80) - 0.5) * ry * 0.8)])
  })
  const RAIN_FAR_BOX = [150, 0, W - 150, 178]
  const RAIN_MID_BOX = [0, 0, W, KERB]
  fx("rain_far", boxed(RAIN_FAR_BOX), drops({ seed: 11, a: 0, z: RAIN_FAR_BOX[2] + 10, y1: 104, y2: 176, fall: 220, rate: 80, long: 4, tail: "e", keys: "E" }))
  fx("rain_mid", boxed(RAIN_MID_BOX),
    drops({ seed: 23, a: -6, z: W + 6, y1: 180, y2: KERB - 1, fall: 330, rate: 56, long: 7, tail: "q", keys: "l", then: DOT }),
    drops({ seed: 24, a: 6, z: 102, y1: 128, y2: 128, fall: 330, rate: 8, long: 7, tail: "q", keys: "l", then: CROWN }))
  // the near rain and with it the steam (drawn by steamOn below)
  fx("rain_steam", boxed([0, 0, W, H]),
    drops({ seed: 37, a: -6, z: W + 6, y1: KERB + 6, y2: H, fall: 440, rate: 40, long: 11, tail: "lq", keys: "Q", then: HOP }),
    drops({ seed: 38, a: -6, z: W + 6, y1: KERB, y2: KERB, fall: 440, rate: 10, long: 11, tail: "lq", keys: "Q", then: CROWN }),
    drops({ seed: 39, a: VEND[0] + 3, z: VEND[0] + 27, y1: VEND[1] - 1, y2: VEND[1] - 1, fall: 440, rate: 3, long: 11, tail: "lq", keys: "Q", then: CROWN }),
    // the drops that ring the puddles: two frames of fall, a splash, a ring widening and breaking up
    (c) => {
      const p = pen([0, 0, W, H])
      for (const [at, x, y] of RINGS) {
        const dt = (c.t - at + LOOP) % LOOP
        if (dt < 80) {
          const head = y - 18 * (2 - dt / 40)
          for (let s = 0; s < 11; s++) p.set(x - LEAN * (y - head + s), head - s, s < 2 ? "Q" : s < 7 ? "l" : "q")
        } else if (dt < 120) {
          p.set(x, y, "Q")
          p.set(x, y - 1, "l")
        } else if (dt < 280) {
          const f = (dt - 80) / 40
          const rx = 1 + f * 1.2
          const ry = Math.max(1, rx * 0.34)
          const m = Math.round(rx * 5)
          for (let j = 0; j < m; j += f < 3 ? 1 : 2) {
            const px = Math.round(x + rx * Math.cos((TAU * j) / m))
            const py = Math.round(y + ry * Math.sin((TAU * j) / m))
            if (POOL[py * W + px] >= 0) p.set(px, py, f < 3 ? "l" : "q")
          }
        }
      }
      p.done(c)
    },
    (c) => steamOn(c))

  // ---- steam from the vent and the drain: soft clumps that rise, slow, drift apart and thin into wisps; the light they pass
  // tints them through the veil over them ----
  // Each plume: [mouth, puffs, ms a round, rise px, drift px, widest radius px]
  const PLUMES = [[[STEAM[0][0], STEAM[0][1] + 3], 13, 2000, 56, 12, 11], [STEAM[1], 12, 2000, 44, 8, 12]]
  const STEAM_BOX = [130, 64, 150, 142]
  // the steam's keys by thickness: thin edge, body, core
  const STEAM_KEYS = ["u", "=", "q"]
  // Plume k at ms t into its round, as [x, y, rows] in scene px; each puff is a clump of three lobes that drift apart and
  // shrink as it rises. A plume's rounds are alike, so each is worked out once.
  const PLUME_DRAWN = new Map()
  function plumeAt(k, t) {
    const id = k * 1000 + t / 40
    if (PLUME_DRAWN.has(id)) return PLUME_DRAWN.get(id)
    const [bx, by, bw, bh] = STEAM_BOX
    const [[mx, my], n, round, rise, drift, wide] = PLUMES[k]
    let out = null
    {
      const lobes = []
      for (let j = 0; j < n; j++) {
        const a = (t - (j * round) / n) / round
        const u = a - Math.floor(a)
        const vary = hash(j + k * 50, 7)
        const cx = mx + drift * u + (vary - 0.5) * 8 * u + 2 * Math.sin(u * TAU + j)
        const cy = my - rise * (1 - (1 - u) ** 1.6)
        const r = 2.4 + (wide - 2.4) * (0.6 + 0.5 * vary) * u ** 0.7
        const s = Math.min(1, 0.4 + u * 10) * (1 - u) ** 1.3 * 1.4
        for (let l = 0; l < 3; l++) {
          const ang = TAU * (l / 3 + vary) + u * 2.5
          const d = r * (0.3 + 0.55 * u)
          lobes.push([cx + Math.cos(ang) * d, cy + Math.sin(ang) * d * 0.75, r * (0.8 - 0.3 * u) * (0.75 + 0.5 * hash(l, j + k * 9)), s])
        }
      }
      // the lobes summed on px, each falling off with the distance squared
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
      for (const [x, y, r] of lobes) [x0, y0, x1, y1] = [Math.min(x0, x - r), Math.min(y0, y - r), Math.max(x1, x + r), Math.max(y1, y + r)]
      x0 = Math.max(bx, Math.floor(x0))
      y0 = Math.max(by, Math.floor(y0))
      x1 = Math.min(bx + bw - 1, Math.ceil(x1))
      y1 = Math.min(by + bh - 1, Math.ceil(y1))
      const w = x1 - x0 + 1
      const h = y1 - y0 + 1
      if (w <= 0 || h <= 0) return PLUME_DRAWN.set(id, null).get(id)
      // a margin of one px round the box, so the neighbour test below needs no edge checks
      const W2 = w + 2
      const v = new Float32Array(W2 * (h + 2))
      // each row's first and last px that a lobe reaches
      const from = new Array(h).fill(w)
      const to = new Array(h).fill(-1)
      for (const [lx, ly, r, s] of lobes) {
        const r2 = r * r
        const sr = s / r2
        const ya = Math.max(y0, Math.floor(ly - r / 1.2))
        const yb = Math.min(y1, Math.ceil(ly + r / 1.2))
        for (let y = ya; y <= yb; y++) {
          const dy = (y + 0.5 - ly) * 1.2
          const rest = r2 - dy * dy
          if (rest <= 0) continue
          const half = Math.sqrt(rest)
          const xa = Math.max(x0, Math.ceil(lx - 0.5 - half))
          const xb = Math.min(x1, Math.floor(lx - 0.5 + half))
          if (xb < xa) continue
          const j = y - y0
          if (xa - x0 < from[j]) from[j] = xa - x0
          if (xb - x0 > to[j]) to[j] = xb - x0
          let dx = xa + 0.5 - lx
          for (let q = (j + 1) * W2 + xa - x0 + 1, end = q + xb - xa; q <= end; q++, dx++) v[q] += (rest - dx * dx) * sr
        }
      }
      // a px with fewer than two drawn neighbours goes, so the edges break into clumps, not specks
      const rows = []
      for (let y = 1; y <= h; y++) {
        const [a, z] = [from[y - 1], to[y - 1]]
        let row = ".".repeat(Math.min(a, w))
        for (let q = y * W2 + 1 + a, end = y * W2 + 1 + z; q <= end; q++) {
          const d = v[q]
          if (d < 0.3 || (d < 0.7 && (v[q - 1] >= 0.3) + (v[q + 1] >= 0.3) + (v[q - W2] >= 0.3) + (v[q + W2] >= 0.3) < 2)) row += "."
          else row += STEAM_KEYS[d < 0.7 ? 0 : d < 1.1 ? 1 : 2]
        }
        rows.push(z < a ? ".".repeat(w) : row + ".".repeat(w - 1 - z))
      }
      out = [x0, y0, rows.join("\n")]
    }
    PLUME_DRAWN.set(id, out)
    return out
  }
  // the steam at t, drawn on a canvas whose top left is the scene's
  function steamOn(c) {
    PLUMES.forEach(([, , round], k) => {
      const d = plumeAt(k, c.t % round)
      if (d) c.grid(...d)
    })
  }

  // ---- the signs' stutters: their tubes drawn dark or dim over the lit sprites while they stutter, each in its own box ----
  // each sign: [name, tube px, box, keys off, dim core, dim ring, its stutter's span]
  const FLICKS = [["flick_blade", BLADE_PX, BLADE, "a", "x", "a", [STUTTERS[0][0], WEAK[0] + 4 * 40]], ["flick_bowl", BOWL_PX, [24, 139, 21, 16], "c", "v", "c", [STUTTERS[1][0], STUTTERS[1][0] + 4 * 40]],
    ["flick_store", STORE_PX, STORE_SIGN, "(", ")", "(", [STUTTERS[2][0], STUTTERS[2][0] + 7 * 40]]]
  FLICKS.forEach(([name, list, box, off, core, ring], n) => {
    fx(name, boxed(box), (c) => {
      if (stateAt(STUTTERS[n], c.t) === 2 && (n || stateAt(WEAK, c.t) === 2)) return
      const p = pen(box)
      for (const [x, y, k] of list) {
        let s = stateAt(STUTTERS[n], c.t)
        if (n === 0 && Math.floor((y - BLADE[1] - 3) / 18) === 2) s = Math.min(s, stateAt(WEAK, c.t))
        if (s < 2) p.set(x, y, s === 0 ? off : k ? core : ring)
      }
      p.done(c)
    })
  })

  // ---- the hologram ad over the flats: a turning can and its name, scanlines, a scan band climbing, the projector's cone of
  // light; twice a loop it glitches in sliced rows with its colours split, steady between ----
  const AD_BOX = [300, 44, 72, 80]
  // the can: [middle x, top row, bottom row, half width]
  const CAN = [323, 60, 92, 7]
  const LENS = [PROJECTOR[0], PROJECTOR[1] - 3]
  // rows of the box as keys, from a list of [x, y, key] in scene px
  const boxRows = (list) => {
    const g = Array.from({ length: AD_BOX[3] }, () => new Array(AD_BOX[2]).fill("."))
    for (const [x, y, k] of list) g[y - AD_BOX[1]][x - AD_BOX[0]] = k
    return g.map((r) => r.join("")).join("\n")
  }
  // the corner brackets, and with them the cone from the lens to the picture's foot (dotted edges, dots flowing up) for each
  // of its three steps
  const [AX, AY, AW, AH] = AD_IMG
  const BRACKETS = [[AX, AY, 1, 1], [AX + AW - 1, AY, -1, 1], [AX, AY + AH - 1, 1, -1], [AX + AW - 1, AY + AH - 1, -1, -1]].flatMap(([x, y, sx, sy]) =>
    [0, 1, 2, 3].flatMap((i) => [[x + sx * i, y, i ? "C" : "v"], [x, y + sy * i, i ? "C" : "v"]]))
  const CONE = [0, 1, 2].map((flow) => {
    const list = [[LENS[0], LENS[1] - 1, "v"]]
    for (let y = AY + AH; y < LENS[1]; y++) {
      const half = Math.round(1 + ((LENS[1] - y) * 19) / (LENS[1] - AY - AH))
      if (y % 2 === 0) list.push([LENS[0] - half, y, "c"], [LENS[0] + half, y, "c"])
      if ((y + flow) % 3 === 0) for (let x = LENS[0] - half + 2; x < LENS[0] + half - 1; x += 3) list.push([x, y, "c"])
    }
    return boxRows([...list, ...BRACKETS])
  })
  const BRACKETS_ALONE = boxRows(BRACKETS.map(([x, y]) => [x, y, "c"]))
  // the picture's still part as rows of keys 4 px wider each side (room for the glitch's slices), the label left to each frame;
  // every third row empty for the scanlines
  const PAD = 4
  const AD_STILL = (() => {
    const g = Array.from({ length: AH }, () => new Array(AW + 2 * PAD).fill("."))
    const put = (x, y, k) => {
      if ((y - AY) % 3 !== 2) g[y - AY][x - AX + PAD] = k
    }
    const [cx, top, bottom, half] = CAN
    for (let dx = -half; dx <= half; dx++) {
      const edge = Math.abs(dx) >= half - 1
      for (let y = top + 2; y <= bottom - 2; y++) put(cx + dx, y, y === top + 3 || y === bottom - 3 ? "v" : edge ? "c" : dx === -4 || dx === -3 ? "v" : "C")
      put(cx + dx, top + 1, "v")
      put(cx + dx, bottom - 1, "C")
    }
    for (let dx = -5; dx <= 5; dx++) {
      put(cx + dx, top, "C")
      put(cx + dx, bottom, "c")
    }
    // its name twice as big, paler at the top; the flavour; lines of copy and a plus
    for (const [x, y] of textPx("HAPO")) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(336 + Math.floor(x / 4) * 7 + (x % 4) * 2 + i, 58 + y * 2 + j, y < 2 ? "X" : "x")
    for (const [x, y] of textPx("SODA")) put(341 + x, 72 + y, "v")
    for (const [y, x0, w, k] of [[78, 338, 22, "C"], [81, 338, 15, "c"], [84, 338, 18, "c"]]) for (let x = x0; x < x0 + w; x++) put(x, y, k)
    for (const [x, y] of [[357, 82], [356, 82], [358, 82], [357, 81], [357, 83]]) put(x, y, "x")
    return g.map((r) => r.join(""))
  })()
  // the label's rows on the can, and the keys across it at t: pink with a white stripe going round, three turns a loop
  const LABEL = [CAN[1] + 10, CAN[1] + 21]
  const labelAt = (t) => {
    const [, , , half] = CAN
    const rot = (TAU * 3 * t) / LOOP
    let s = ""
    for (let dx = -half; dx <= half; dx++) {
      const a = (((Math.asin(dx / (half + 0.5)) + rot) % TAU) + TAU) % TAU
      s += a < 0.8 ? "X" : Math.abs(a - Math.PI) < 0.3 ? "x" : Math.abs(dx) >= half - 1 ? "a" : "A"
    }
    return s
  }
  const mapKeys = (row, table) => [...row].map((k) => table[k] ?? k).join("")
  const PINK = { V: "x", v: "x", C: "x", X: "x", c: "A", x: "A", A: "A", a: "A" }
  const shift = (row, o) => (o > 0 ? ".".repeat(o) + row.slice(0, row.length - o) : o < 0 ? row.slice(-o) + ".".repeat(-o) : row)
  fx("holo_ad", boxed(AD_BOX), (c) => {
    const t = c.t
    const g = adGlitch(t)
    if (g === 2) return c.grid(0, 0, BRACKETS_ALONE)
    c.grid(0, 0, CONE[Math.floor(t / 40) % 3])
    // the picture: the label turning, the scan band a step brighter, one row a step dimmer
    const label = labelAt(t)
    const band = adBand(t)
    const dim = AY + Math.floor(hash(Math.floor(t / 40), 5) * AH)
    const x0 = CAN[0] - CAN[3] - AX + PAD
    let rows = AD_STILL.map((row, j) => {
      const y = AY + j
      if (j % 3 === 2) return row
      if (y >= LABEL[0] && y <= LABEL[1]) row = row.slice(0, x0) + label + row.slice(x0 + label.length)
      return Math.abs(y - band) <= 1 ? mapKeys(row, BRIGHTER) : y === dim || g === 5 ? mapKeys(row, DIMMER) : row
    })
    // the glitch: rows sliced sideways in bands of 5, a pink copy beside the picture
    if (g >= 0 && g !== 5) {
      rows = rows.map((row, j) => shift(row, g === 3 ? 2 : Math.round((hash(Math.floor(j / 5), g + 7) - 0.5) * (g === 4 ? 2 : 7))))
      const split = [-2, 2, 0, -1, 0][g]
      if (split) c.grid(AX - AD_BOX[0] - PAD, AY - AD_BOX[1], rows.map((row) => shift(mapKeys(row, PINK), split)).join("\n"))
    }
    c.grid(AX - AD_BOX[0] - PAD, AY - AD_BOX[1], rows.join("\n"))
  })

  // ---- the wrist hologram: a spark on the device, a cone of light rising from it, a panel opening upward out of the cone
  // with a menu that answers the taps, one glitch, a green check and flash at the purchase, folded back into the device; the
  // goggles catch its light ----
  const HOLO_BOX = [128, 136, 40, 44]
  // the menu's items: [icon key, its lower key, text px]
  const MENU = [["x", "A", 6], ["v", "C", 5], ["%", "@", 7]]
  const selAt = (t) => (t < TAPS[0] + 80 ? 0 : t < TAPS[1] + 80 ? 1 : 2)
  // the panel's steady picture, as [x, y, key] in the scene
  function panelPicture(t) {
    const out = []
    const put = (x, y, k) => out.push([PX + x, PY + y, k])
    const sel = selAt(t)
    const done = t >= BUY
    // the frame: bright corners, lit top and bottom, dim sides; green once bought
    for (let x = 0; x < PW; x++) {
      for (const y of [0, PH - 1]) put(x, y, x === 0 || x === PW - 1 ? (done ? "[" : "V") : done ? ")" : "C")
    }
    for (let y = 1; y < PH - 1; y++) {
      put(0, y, done ? "(" : "c")
      put(PW - 1, y, done ? "(" : "c")
    }
    if (done) {
      // a check mark two rows thick; filled green on the purchase's first frame
      const first = t < BUY + 40
      if (first) for (let y = 1; y < PH - 1; y++) for (let x = 1; x < PW - 1; x++) put(x, y, ")")
      for (const [x, y] of [[4, 7], [5, 8], [6, 9], [7, 8], [8, 7], [9, 6], [10, 5], [11, 4]]) {
        put(x, y, first ? "V" : "[")
        put(x, y - 1, first ? "[" : ")")
      }
      return out
    }
    // the title bar and a close mark
    for (let x = 2; x < 9; x++) put(x, 1, "C")
    put(PW - 3, 1, "x")
    MENU.forEach(([icon, low, long], i) => {
      const y = 3 + 3 * i
      if (i === sel) {
        for (let x = 1; x < 13; x++) {
          put(x, y, "c")
          put(x, y + 1, "c")
        }
        put(1, y, "v")
        put(1, y + 1, "v")
      }
      put(2, y, icon)
      put(3, y, icon)
      put(2, y + 1, low)
      put(3, y + 1, low)
      for (let x = 5; x < 5 + long; x++) put(x, y, i === sel ? "V" : "C")
      for (let x = 5; x < 2 + long; x++) put(x, y + 1, i === sel ? "C" : "c")
    })
    // a scan line going down the panel
    const scan = PY + 1 + (Math.floor(t / 80) % (PH - 2))
    return out.map(([x, y, k]) => [x, y, y === scan ? BRIGHTER[k] ?? k : k])
  }
  fx("holo_wrist", boxed(HOLO_BOX), (c) => {
    const t = c.t
    if (t < HOLO_OPEN) return
    const p = pen(HOLO_BOX)
    const [wx, wy] = wristAt(t)
    const mid = PX + (PW >> 1)
    const O = HOLO_OPEN
    const Q = HOLO_CLOSE
    const spark = (f) => {
      p.set(wx, wy, f ? "v" : "V")
      if (f < 2) for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) p.set(wx + dx * (f + 1), wy + dy * (f + 1), f ? "C" : "v")
    }
    // the cone: two lines from the device to the panel's lower edge, dashes running up them, dimmer one frame in seven, drawn
    // from row top down
    const cone = (top, g) => {
      const [tip, lit, dim] = t >= BUY && t < BUY + 160 ? ["[", "[", ")"] : ["v", "C", "c"]
      const k = Math.floor(t / 40) % 7 === 3 ? dim : lit
      for (const ex of [PX + 6, PX + PW - 3]) {
        const n = Math.max(Math.abs(ex - wx), wy - 1 - (PB + 1), 1)
        for (let i = 0; i <= n; i++) {
          const x = Math.round(wx + ((ex - wx) * i) / n)
          const y = Math.round(wy - 1 - ((wy - 1 - (PB + 1)) * i) / n)
          if (y < top || (i + Math.floor(t / 80)) % 5 === 0 || (g === 1 && i % 2)) continue
          p.set(x, y, i < 2 ? tip : i % 2 ? k : dim)
        }
      }
    }
    // the box: its frame alone, h rows tall standing on the lower edge
    const box = (w, h) => {
      const left = mid - (w >> 1)
      const up = PB - h + 1
      const [lit, dim] = t >= BUY ? [")", "("] : ["C", "c"]
      for (let x = left; x < left + w; x++) {
        p.set(x, up, lit)
        p.set(x, PB, lit)
      }
      for (let y = up; y <= PB; y++) {
        p.set(left, y, dim)
        p.set(left + w - 1, y, dim)
      }
    }
    // the line along the lower edge, w px wide
    const edge = (w) => {
      const left = mid - (w >> 1)
      const [ends, inner] = t >= BUY ? ["[", ")"] : ["V", "v"]
      for (let x = left; x < left + w; x++) p.set(x, PB, x === left || x === left + w - 1 ? ends : inner)
    }
    const g = t >= GLITCH && t < GLITCH + 160 ? Math.floor((t - GLITCH) / 40) : -1
    if (t < O + 80) spark(Math.floor((t - O) / 40))
    if (t >= O + 40 && t < O + 200) cone(wy - 1 - Math.round((wy - 1 - (PB + 1)) * easeIO(span(t, O + 40, O + 160))), -1)
    else if (t >= O + 200 && t < Q + 200) cone(0, g)
    else if (t >= Q + 200 && t < Q + 320) cone(Math.round(PB + 1 + (wy - 1 - (PB + 1)) * span(t, Q + 160, Q + 320)), -1)
    if (t >= O + 200 && t < O + 280) edge([6, 13][Math.floor((t - O - 200) / 40)])
    else if (t >= O + 280 && t < O + 400) box(PW, [4, 8, 11][Math.floor((t - O - 280) / 40)])
    else if (t >= O + 400 && t < Q) {
      let pic = panelPicture(t)
      // the items come up one by one
      if (t < O + 520) pic = pic.filter(([x, y]) => y === PY || y === PB || x === PX || x === PX + PW - 1 || y - PY <= 2 + 3 * Math.floor((t - O - 400) / 40))
      // the glitch: rows sliced with a pink copy, a frame of the border alone, a shift, a dim frame
      if (g === 1) pic = pic.filter(([x, y]) => (y === PY || y === PB) && x % 2 === 0)
      if (g === 3) pic = pic.map(([x, y, k]) => [x, y, DIMMER[k] ?? k])
      const off = (y) => (g === 0 ? Math.round((hash(y, 31) - 0.5) * 5) : g === 2 ? 1 : 0)
      if (g === 0 || g === 2) for (const [x, y, k] of pic) p.set(x + off(y) - 1, y, "VvCX".includes(k) ? "x" : "A")
      for (const [x, y, k] of pic) p.set(x + off(y), y, k)
      // each tap: the row the hand picks lights white for a frame and a ripple runs along the lower edge from the hand
      TAPS.forEach((tap, i) => {
        const dt = t - tap - 80
        if (dt < 0 || dt >= 80 || tap >= BUY) return
        const hx = PED[0] + TAP_X[i]
        if (dt < 40) {
          const y = PY + 3 + 3 * selAt(t)
          for (let x = PX + 1; x < PX + 13; x++) p.set(x, y, "V")
          for (let x = hx - 1; x <= hx + 1; x++) p.set(x, PB, "V")
        } else for (const x of [hx - 3, hx - 2, hx + 2, hx + 3]) p.set(x, PB, "V")
      })
      // the purchase: the frame thrown outward twice
      if (t >= BUY && t < BUY + 160) {
        const f = Math.floor((t - BUY) / 40)
        const r = [1, 3, 2, 4][f]
        const k = f < 2 ? "[" : ")"
        for (let x = PX - r; x < PX + PW + r; x += 2) {
          p.set(x, PY - r, k)
          p.set(x, PB + r, k)
        }
        for (let y = PY - r; y <= PB + r; y += 2) {
          p.set(PX - r, y, k)
          p.set(PX + PW - 1 + r, y, k)
        }
      }
    } else if (t >= Q && t < Q + 120) box(PW, [10, 6, 3][Math.floor((t - Q) / 40)])
    else if (t >= Q + 120 && t < Q + 200) edge([12, 5][Math.floor((t - Q - 120) / 40)])
    else if (t >= Q + 320 && t < Q + 360) spark(1)
    // the goggles catch the panel's light, green at the purchase
    if (holoLevel(t) > 0.5) {
      const [ex, ey] = eyesAt(t)
      const k = t >= BUY && t < BUY + 200 ? "[" : "V"
      for (let dx = -1; dx <= 1; dx++) p.set(ex + dx, ey, k)
    }
    p.done(c)
  })

  // ---- the wet street: the lights mirrored in the road as upright streaks, longer in the puddles, wavering and broken by
  // ripples, the train's windows passing dimmer; the blade sign's light leaves the pavement when it goes out, the machine's
  // flares at the purchase, green in its flash ----
  // what the road mirrors under each light: [x0, x1, bright key, dim key, light at t]
  const MIRRORS = [
    [9, 63, "@", "&", () => 0.9], [26, 43, "C", "c", (t) => 0.9 * signLevel(1, t)], [67, 84, "@", "&", () => 0.5],
    [118, 143, "C", "c", (t) => 0.8 + 0.5 * Math.round(pulse(t) * 3) / 3], [151, 167, "A", "a", (t) => signLevel(0, t)], [179, 215, ")", "(", () => 0.7],
    [184, 210, "[", ")", (t) => 0.9 * signLevel(2, t)], [269, 315, "C", "c", () => 0.6], [316, 331, "C", "c", (t) => 0.7 * adLevel(t)],
    [336, 363, "x", "A", (t) => 0.7 * adLevel(t)], ...[328, 341, 354, 367].map((x) => [x, x + 8, "y", "&", () => 0.45]),
  ]
  // the streaks under each light, later mirrors in front: [x, mirror, rows it reaches], every other column and every other
  // streak shorter, longest under the light's middle
  const STREAKS = []
  for (let x = 0; x < W; x++) {
    const m = MIRRORS.findLastIndex(([a, z]) => x >= a && x < z)
    if (m < 0 || (x - MIRRORS[m][0]) % 2 !== 1) continue
    const [a, z] = MIRRORS[m]
    STREAKS.push([x, m, Math.round((9 + 7 * hash(x, 51)) * (1 - (0.4 * Math.abs(x - (a + z) / 2)) / ((z - a) / 2)) * ((x - a) % 4 === 1 ? 1 : 0.6))])
  }
  const STREAKS_OF = MIRRORS.map((m, i) => STREAKS.filter((q) => q[1] === i))
  const ROAD = KERB + 5
  // the ripples running down the road: the streaks break where one crosses them, a little later from column to column, three
  // rounds a loop
  const broken = (x, y, t) => Math.sin(y * 1.6 + x * 0.35 - (TAU * 3 * t) / LOOP) > 0.8
  // the train's windows: [x in the train, keys near and far down the streak]
  const TRAIN_WIN = []
  for (let n = 0; n < 3; n++) for (let x = n * (CAR + 2) + 3; x < n * (CAR + 2) + CAR - (n === 2 ? 9 : 3); x += 6) TRAIN_WIN.push([x, n === 0 ? "y&" : "Cc"])
  // the pavement's px lit by the blade sign and by the machine
  const litPave = (x0, x1, keys) => {
    const out = []
    for (let y = 179; y < KERB; y++) for (let x = x0; x < x1; x++) if (keys.includes(KEEP.street[y * W + x])) out.push([x, y, KEEP.street[y * W + x]])
    return out
  }
  const BLADE_SPILL = litPave(151, 167, "Aa")
  const VEND_SPILL = litPave(117, 144, "Cc")
  // the mirror under the machine, green in the purchase's flash
  const VEND_MIRROR = 3
  // A streak into the road's keys a (rows ROAD to H): down from the top row, bright near the top, then dim, broken by the
  // ripples at t (none for t null), longer in a puddle; level 0 clears it
  function streak(a, t, x, len, bright, dim, level) {
    for (let y = ROAD; y < H; y++) {
      const pool = POOL[y * W + x] >= 0
      const v = level * (1 - (y - ROAD) / (pool ? len + 5 : len))
      a[(y - ROAD) * W + x] = v < 0.15 || (t !== null && broken(x, y, t)) ? "." : v > 0.55 ? bright : dim
    }
  }
  // the road's keys with every light at its steady level and no ripple, and the lit px the ripples break in each of their 50
  // frames: a px is broken while its phase in frames less the frame, round 50, is between 7.38 and 17.62 (where broken() is
  // true)
  const LV_STEADY = MIRRORS.map((m) => m[4](0))
  const BASE = new Array(W * (H - ROAD)).fill(".")
  for (const [x, m, len] of STREAKS) streak(BASE, null, x, len, MIRRORS[m][2], MIRRORS[m][3], LV_STEADY[m])
  const CLEAR = Array.from({ length: 50 }, () => [])
  BASE.forEach((k, i) => {
    if (k === ".") return
    const g = (((Math.floor(i / W) + ROAD) * 1.6 + (i % W) * 0.35) * 50) / TAU
    for (let f = 0; f < 50; f++) {
      const d = (((g - f) % 50) + 50) % 50
      if (d > 7.38 && d < 17.62) CLEAR[f].push(i)
    }
  })
  // the road's rows from its keys
  const roadRows = (a) => {
    const rows = []
    for (let y = 0; y < H - ROAD; y++) rows.push(a.slice(y * W, (y + 1) * W).join(""))
    return rows.join("\n")
  }
  // the steady road for each of the ripples' 50 frames, as keys and as rows: worked out once
  const STEADY = []
  const steadyAt = (t) => {
    const f = (t / 40) % 50
    if (!STEADY[f]) {
      const a = BASE.slice()
      for (const i of CLEAR[f]) a[i] = "."
      STEADY[f] = [a, roadRows(a)]
    }
    return STEADY[f]
  }
  fx("wet", boxed(STREET_BOX), (c) => {
    const t = c.t
    const lv = MIRRORS.map((m) => m[4](t))
    const green = flash(t) > 0.3
    // the steady streaks, with those whose light has changed drawn again
    const [still, stillRows] = steadyAt(t)
    const redo = MIRRORS.flatMap((m, i) => (lv[i] !== LV_STEADY[i] || (i === VEND_MIRROR && green) ? [i] : []))
    let a = still
    if (redo.length) {
      a = still.slice()
      for (const m of redo) {
        const vend = m === VEND_MIRROR && green
        for (const [x, , len] of STREAKS_OF[m]) streak(a, t, x, len, vend ? "[" : MIRRORS[m][2], vend ? ")" : MIRRORS[m][3], lv[m])
      }
    }
    c.grid(0, ROAD - STREET_BOX[1], redo.length ? roadRows(a) : stillRows)
    const p = pen(STREET_BOX)
    const blade = signLevel(0, t)
    if (blade < 1) for (const [x, y, k] of BLADE_SPILL) p.set(x, y, blade === 0 || k === "a" ? PAVE[y * W + x] : "a")
    if (green) for (const [x, y, k] of VEND_SPILL) p.set(x, y, k === "C" ? "[" : ")")
    else if (pulse(t) > 0.4) for (const [x, y, k] of VEND_SPILL) p.set(x, y, k === "C" ? "v" : "C")
    // the train's lit windows sweeping across the road as dimmer streaks, brightest at the top in a puddle
    if (t >= TRAIN_IN && t < TRAIN_OUT) {
      const tx = trainX(t)
      for (const [dx, [near, far]] of TRAIN_WIN) {
        const x = tx + dx + 1
        if (x < 174 || x >= W) continue
        for (let y = ROAD + 1; y < ROAD + 10; y++) {
            const pool = POOL[y * W + x] >= 0
          if (y > ROAD + (pool ? 9 : 5)) break
          if (broken(x, y, t)) continue
          p.set(x, y, pool && y < ROAD + 4 ? near : far)
        }
      }
    }
    p.done(c)
  })

  // ---- the light the effects cast, as a veil's picture: the signs' bloom on the wall and the wet ground, the machine's front,
  // the hologram ad and the wrist hologram; it follows their stutters and glitches ----
  const GLOW_KEYS = { p: "]'`", g: ";?", c: ",/:", w: ",/:" }
  const GLOW_MARKS = { p: [0.08, 0.2, 0.36], g: [0.1, 0.28], c: [0.08, 0.2, 0.36], w: [0.08, 0.2, 0.36] }
  // in boxes side by side round the lights (the blade sign, the machine and the wrist; the bar; the store; the ad), so the veil
  // works over less of the scene; each draws the lights that reach into it
  const GLOW_BOXES = [["glow", [104, 2, 86, 206]], ["glow_bar", [0, 114, 104, 72]], ["glow_store", [190, 118, 36, 56]], ["glow_ad", [292, 10, 92, 136]]]
  // While the blade sign's third letter is weak, the wall round it takes the pink light two steps lower within K_NEAR[0] px of
  // its tubes and one step lower within K_NEAR[1]: [x, y, steps] in the scene
  const K_NEAR = [8, 12]
  const K_TUBES = BLADE_PX.filter(([, y, core]) => core && Math.floor((y - BLADE[1] - 3) / 18) === 2)
  const K_DROP = []
  for (let y = 62 - K_NEAR[1]; y <= 73 + K_NEAR[1]; y++) {
    for (let x = BLADE[0] - K_NEAR[1]; x < BLADE[0] + BLADE[2] + K_NEAR[1]; x++) {
      let d2 = Infinity
      for (let i = 0; i < K_TUBES.length; i++) d2 = Math.min(d2, (x - K_TUBES[i][0]) ** 2 + (y - K_TUBES[i][1]) ** 2)
      if (d2 <= K_NEAR[1] ** 2) K_DROP.push([x, y, d2 <= K_NEAR[0] ** 2 ? 2 : 1])
    }
  }
  // the pink lights' key at each of those px as lights() draws it, lowered; "_" where it goes out
  const weakWall = (c, lights, bx, by) => {
    const pink = lights.filter((l) => l[4] === "p")
    const [marks, keys] = [GLOW_MARKS.p, GLOW_KEYS.p]
    for (const [x, y, drop] of K_DROP) {
      let v = 0
      for (const l of pink) {
        const d = Math.hypot(x - l[0], y - l[1])
        if (d < l[3]) v = Math.max(v, l[2] * (1 - d / l[3]) ** 1.4)
      }
      const nudge = ((BAYER[((y - by) & 3) * 4 + ((x - bx) & 3)] + 0.5) / 16 - 0.5) * 0.12
      let n = 0
      while (n < marks.length && v > marks[n] + nudge) n++
      if (n) c.px(x - bx, y - by, n > drop ? keys[n - drop - 1] : "_")
    }
  }
  for (const [name, box] of GLOW_BOXES) {
    const [bx, by, bw, bh] = box
    const reaching = (t) => lightsAt(t).filter(([x, y, , r]) => x + r > bx && x - r < bx + bw && y + r > by && y - r < by + bh)
    // a new frame only where the lights reaching the box change, every 40 ms at most
    const ms = []
    for (let t = 0, last; t < LOOP; t += 40) {
      const now = JSON.stringify([reaching(t), t >= BUY && t < BOUGHT, name === "glow" && stateAt(WEAK, t)])
      if (now === last) ms[ms.length - 1] += 40
      else ms.push(40)
      last = now
    }
    fx(name, { ...boxed(box), ms }, (c) => {
      const L = reaching(c.t)
      for (const f of ["p", "c", "g", "w"]) {
        const list = L.filter((l) => l[4] === f).map(([x, y, p, r]) => [x - bx, y - by, p, r]).sort((a, b) => b[2] - a[2])
        if (list.length) c.lights(list, { keys: f === "w" && c.t >= BUY && c.t < BOUGHT ? ";??" : GLOW_KEYS[f], marks: GLOW_MARKS[f], band: name === "glow_ad" ? 0 : 0.12, falloff: 1.4 })
      }
      if (name === "glow" && stateAt(WEAK, c.t) < 2) weakWall(c, L, bx, by)
    })
  }
  // what glows by itself and the far sky take none of it, the outline little
  const GLOW = { light: "#ff4aa6", steps: { "]": 0.12, "'": 0.24, "`": 0.4, ",": [0.12, "#5edaf4"], "/": [0.24, "#5edaf4"], ":": [0.4, "#5edaf4"], ";": [0.14, "#62f0a8"], "?": [0.3, "#62f0a8"] },
    by: { "XxAaVvCcYZy[)(^%@&!$0123456789HheE": { gain: 0 }, k: { gain: 0.3 }, "gGoOuiIjJlbBdD<>{}|~-=*+": { gain: 2.4, add: 0.15, from: 0.2 }, "tTrRwWpPnNsSqQzfFL\"mMKU": { gain: 1.8 } } }
  // A Bayer 4x4 order, 0 to 15, for spreading a light's steps so it shows no rings
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  // how many of the marks a light's value v passes at scene px (x, y), each mark moved by up to band / 2 either way
  const marksPassed = (v, x, y, marks, band) => {
    const shift = band * (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5)
    let n = 0
    while (n < marks.length && v >= marks[n] + shift) n++
    return n
  }
  // ms for a looping fx's frames: a new frame only where state(t) changes, every 40 ms at most
  const msOf = (state) => {
    const ms = []
    for (let t = 0, last; t < LOOP; t += 40) {
      const now = state(t)
      if (now === last) ms[ms.length - 1] += 40
      else ms.push(40)
      last = now
    }
    return ms
  }
  // A key lit n steps: it goes up its own ramp, so the light adds no colours. Brick, concrete, the wet ground, cloth and the
  // face go the whole way, glass one step; what glows, the outline and the rest stay
  const LIT_FULL = "bBdDpPnN<>{}|~-=*+fFLmMKUiIj"
  const LIT_MEMO = {}
  const litKey = (k, n) => (LIT_MEMO[k + n] ??= LIT_FULL.includes(k) ? step(k, n) : k === "w" || k === "W" ? step(k, Math.min(n, 1)) : k)

  // ---- the wrist hologram's light on the pedestrian: the face, hood and sleeves near the panel go up their ramps, dimming
  // with the glitch and brightening on each tap; the outline stays ----
  const PED_BOX = [PED[0] - PD.fx, PED[1] - PD.fy, PD.w, PD.h]
  // the panel's light at each px of the pedestrian's canvas, 0 to 1, falling off over PED_REACH px from the panel's edges
  const PED_REACH = 12
  const PED_SHAPE = new Float32Array(PD.w * PD.h)
  for (let y = 0; y < PD.h; y++) {
    for (let x = 0; x < PD.w; x++) {
      const cx = PED_BOX[0] + x + 0.5
      const cy = PED_BOX[1] + y + 0.5
      const d = Math.hypot(Math.max(PX - cx, 0, cx - PX - PW), Math.max(PY - cy, 0, cy - PY - PH))
      PED_SHAPE[y * PD.w + x] = d < PED_REACH ? (1 - d / PED_REACH) ** 1.2 : 0
    }
  }
  // the marks for one step and for two; the coat takes one at most, so its folds stay, the face in the hood two
  const PED_MARKS = [0.45, 0.9]
  // the panel's light at t, 0 to 1.2
  const holoGlow = (t) => {
    const g = t >= GLITCH && t < GLITCH + 160 ? Math.floor((t - GLITCH) / 40) : -1
    const tap = TAPS.some((tap) => tap < BUY && t - tap - 80 >= 0 && t - tap - 80 < 40)
    return holoLevel(t) * ([0.8, 0.3, 0.8, 0.6][g] ?? 1) * (tap ? 1.2 : 1)
  }
  const pedAt = (t) => PED_FRAMES.findLastIndex((g) => g.at <= t)
  // each drawing's px that can take the light: [index in the canvas, key, light at full power]
  const PED_LITABLE = new Map()
  const pedLitable = (f) => {
    if (!PED_LITABLE.has(f)) {
      const rows = PED_FRAMES[f].rows
      const list = []
      for (let i = 0, j = 0; i < rows.length; i++) {
        const k = rows[i]
        if (k === "\n") continue
        if (PED_SHAPE[j] > 0 && litKey(k, 2) !== k) list.push(j, k, PED_SHAPE[j])
        j++
      }
      PED_LITABLE.set(f, list)
    }
    return PED_LITABLE.get(f)
  }
  fx("glow_ped", { ...boxed(PED_BOX), ms: msOf((t) => `${holoGlow(t)} ${pedAt(t)}`) }, (c) => {
    const power = holoGlow(c.t)
    if (power <= 0) return
    const list = pedLitable(pedAt(c.t))
    const a = new Array(PD.w * PD.h).fill(".")
    for (let q = 0; q < list.length; q += 3) {
      const j = list[q]
      const n = marksPassed(power * list[q + 2], PED_BOX[0] + (j % PD.w), PED_BOX[1] + Math.floor(j / PD.w), PED_MARKS, 0.2)
      if (n) a[j] = litKey(list[q + 1], "iI".includes(list[q + 1]) ? n : 1)
    }
    const rows = []
    for (let y = 0; y < PD.h; y++) rows.push(a.slice(y * PD.w, (y + 1) * PD.w).join(""))
    c.grid(0, 0, rows.join("\n"))
  })

  // ---- the train's lit windows as it passes, moving with it from one window's width behind it to one past its nose: the
  // deck's top two rows take the windows' colour (warm under the last car, cool under the others; the dots under the windows
  // a step dimmer once the cool ones dim) and the next four rows a step up their ramps; the top faces under it (the pier
  // caps, the water tank's roof, the shops' parapets) a solid step, their glass none; and faintly the wet road ----
  const TRAIN_BOX = [174, 103, W - 174, H - 103]
  const TRAIN_W = 3 * CAR + 4
  // the lit stretch in px from the train's left edge: its windows, and one window's width (4 px and the 2 px gap) each side
  const SPILL = 6
  const [LIT_FROM, LIT_TO] = [3 - SPILL, TRAIN_W - 7 + SPILL]
  // the deck's rows: its top edge with the dots under the windows, the row under it in the windows' colour, the rows a step up
  const DECK_TINT = DECK + 1
  const DECK_STEP = [DECK + 2, DECK + 5]
  // the lowest row a top face may start on, and how many rows of it take the light
  const FACE_TO = 150
  const FACE_ROWS = 3
  // the road under the train: the asphalt's dark keys up to two steps, dithered out above and below row 207
  const ROAD_DOWN = new Float32Array(H)
  for (let y = ROAD; y < H; y++) ROAD_DOWN[y] = 0.45 * Math.max(0, 1 - Math.abs(y - 207) / 8)
  const ROAD_MARKS = [0.14, 0.36]
  const ROAD_BAND = 0.12
  // the rows that take any of it
  const TRAIN_LIT_ROWS = []
  for (let y = DECK; y < H; y++) if (y < FACE_TO + FACE_ROWS || ROAD_DOWN[y] >= ROAD_MARKS[0] - ROAD_BAND / 2) TRAIN_LIT_ROWS.push(y)
  // how many px of the same layer stand right above a px of it, counting itself, up to FACE_ROWS + 1; the rail's from under
  // its deck
  const above = (layer, x, y, top) => {
    let n = 0
    while (n <= FACE_ROWS && y - n >= top && KEEP[layer][(y - n) * W + x] !== ".") n++
    return n
  }
  // each lit row of the box, under the last car and under the others: the keys that change and "." for the rest, worked out
  // on first use
  const TRAIN_LIT = []
  const trainRows = (y) => {
    if (!TRAIN_LIT[y]) {
      const warm = []
      const cool = []
      for (let x = TRAIN_BOX[0]; x < W; x++) {
        const i = y * W + x
        let k = "."
        let lit = "."
        if (y >= KERB) {
          k = KEEP.street[i]
          const shift = ROAD_BAND * (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5)
          const n = ROAD_DOWN[y] >= ROAD_MARKS[1] + shift ? 2 : ROAD_DOWN[y] >= ROAD_MARKS[0] + shift ? 1 : 0
          if ("<>{".includes(k) && n) lit = litKey(k, n)
        } else if (KEEP.mid[i] !== ".") {
          // a top face of the shops across the street, not their glass
          k = KEEP.mid[i]
          if (y < FACE_TO + FACE_ROWS && "bBdDpPnN".includes(k) && above("mid", x, y, 0) <= FACE_ROWS) lit = litKey(k, 1)
        } else if (KEEP.rail[i] !== ".") {
          k = KEEP.rail[i]
          if (y === DECK_TINT) lit = k === "n" ? ["&", "c"] : k
          else if (y >= DECK_STEP[0] && y <= DECK_STEP[1]) lit = litKey(k, 1)
          else if (y > DECK + 9 && y < FACE_TO + FACE_ROWS && above("rail", x, y, DECK + 10) <= FACE_ROWS) lit = litKey(k, 1)
        }
        const [w, c] = Array.isArray(lit) ? lit : [lit, lit]
        warm.push(w === k ? "." : w)
        cool.push(c === k ? "." : c)
      }
      TRAIN_LIT[y] = [warm.join(""), cool.join("")]
    }
    return TRAIN_LIT[y]
  }
  // the windows' x in the train, for the deck's edge
  const WINDOWS_X = []
  for (let n = 0; n < 3; n++) for (let x = n * (CAR + 2) + 3; x < n * (CAR + 2) + CAR - (n === 2 ? 9 : 3); x += 6) WINDOWS_X.push(x)
  fx("glow_train", { ...boxed(TRAIN_BOX), ms: [TRAIN_IN, ...Array((TRAIN_OUT - TRAIN_IN) / 40).fill(40), LOOP - TRAIN_OUT] }, (c) => {
    if (c.t < TRAIN_IN || c.t >= TRAIN_OUT) return
    const tx = trainX(c.t)
    const bx = TRAIN_BOX[0]
    // the cool cars from where the last car ends, a step dimmer once their windows dim
    const coolFrom = tx + CAR + 1
    const dim = span(c.t, DIM[0], DIM[1]) > 0.5
    const x0 = Math.max(bx, tx + LIT_FROM)
    const x1 = Math.min(W, tx + LIT_TO)
    const split = Math.min(Math.max(coolFrom, x0), x1)
    if (x0 >= x1) return
    // one grid for each run of rows, since a grid costs more than its px
    let block = []
    for (let n = 0; n < TRAIN_LIT_ROWS.length; n++) {
      const y = TRAIN_LIT_ROWS[n]
      const [warm, cool] = trainRows(y)
      let row = warm.slice(x0 - bx, split - bx) + cool.slice(split - bx, x1 - bx)
      if (y === DECK || y === DECK_TINT) {
        // the deck's top edge and the row under it take the window's own colour under each window
        const keys = [...row]
        for (const wx of WINDOWS_X) {
          for (let x = tx + wx; x < tx + wx + 4; x++) {
            if (x >= x0 && x < x1 && KEEP.rail[y * W + x] === (y === DECK ? "N" : "n")) keys[x - x0] = wx < CAR ? "y" : dim ? "c" : "C"
          }
        }
        row = keys.join("")
      }
      block.push(row)
      if (TRAIN_LIT_ROWS[n + 1] !== y + 1) {
        c.grid(x0 - bx, y - block.length + 1 - TRAIN_BOX[1], block.join("\n"))
        block = []
      }
    }
  })

  // Effect tracks: behind the rail, on the street under the props (and the stutters, the ad, which nothing there covers), and
  // over everything: the near rain and steam under the light's veil, the wrist hologram on top
  const FX_FAR = [{ asset: "rain_far", x: RAIN_FAR_BOX[0], y: 0 }]
  const FX_STREET = [...FLICKS.map(([asset, , box, , , , show]) => ({ asset, x: box[0], y: box[1], show })), { asset: "holo_ad", x: AD_BOX[0], y: AD_BOX[1] }, { asset: "wet", x: 0, y: STREET_BOX[1] }, { asset: "rain_mid", x: 0, y: 0 }]
  const FX_TOP = [{ asset: "rain_steam", x: 0, y: 0 }, ...GLOW_BOXES.map(([asset, [x, y]]) => ({ asset, x, y, veil: GLOW })),
    { asset: "holo_wrist", x: HOLO_BOX[0], y: HOLO_BOX[1], show: [Math.floor(HOLO_OPEN / 40) * 40, HOLO_CLOSED] }]

  // ---- the scene ----
  anim("cyberpunk", { w: W, h: H, loop: true, tracks: [
    placed("sky"),
    placed("far"),
    placed("smog"),
    placed("towers"),
    { asset: "skyline", x: SKYLINE_BOX[0], y: SKYLINE_BOX[1] },
    ...FX_FAR,
    placed("rail"),
    { asset: "train_pass", x: (t, T) => trainX(T), y: TRAIN_Y, show: [TRAIN_IN, TRAIN_OUT], clip: [0, 0, W, H] },
    placed("mid"),
    SIGNS[2],
    placed("near"),
    { asset: "rooms", x: 0, y: 0 },
    { asset: "fans", x: 2, y: 20 },
    { asset: "marquee", x: LED[0], y: LED[1] },
    SIGNS[0],
    SIGNS[1],
    placed("street"),
    { asset: "glow_train", x: TRAIN_BOX[0], y: TRAIN_BOX[1] },
    ...FX_STREET,
    placed("props"),
    { asset: "cables", x: CABLE_BOX[0], y: CABLE_BOX[1] },
    { asset: "vending", x: VEND[0] + 1, y: VEND[1] + VM.h - 1 },
    { asset: "vend", x: VEND[0] + 1, y: VEND[1] + VM.h - 1 },
    { asset: "walker", x: PED[0], y: PED[1] },
    { asset: "glow_ped", x: PED_BOX[0], y: PED_BOX[1] },
    ...FX_TOP,
  ] })
}
