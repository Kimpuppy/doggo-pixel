// An ink-wash landscape on paper: far peaks, a waterfall off a massif, a pavilion, a wall and gate, a moon bridge, a pine, bamboo, a
// stone lantern and reeds. A straw-hatted ferryman rows in place with splashing oar while mist drifts and birds cross; a peak bleeds
// in as ink and goes back under mist, a brush stroke rides the wind with leaves, and a red seal is pressed and fades, round 6 s.
format(1)
// paper (shade, ground, light); ink as it looks on the paper, light to dark
pal({ o: "#e1d6b9", p: "#ebe2c9", P: "#f6f0de", 1: "#d2cab3", 2: "#b5ae9a", 3: "#948e7d", 4: "#726d61", 5: "#514d44", 6: "#34312b" })
// the far hills' blue-green wash, light to dark; the water's tint
pal({ a: "#d6d4bd", b: "#c1c5b1", c: "#a9b5a3", d: "#8ea294", e: "#728f84", s: "#dcd9c3", t: "#c8cbbb", u: "#a7b0a8" })
// leaves and moss, light to dark; faded red; the lamp's warm light
pal({ g: "#b9bd93", G: "#949c72", h: "#6b7756", H: "#47523e", i: "#2c342b", r: "#c98d74", R: "#a65f4c", q: "#7b4337", l: "#fbe8a6", L: "#f1c160", m: "#c88a3a" })
// wood; straw; skin; indigo cloth; roof slate; the ferryman's and the boat's outline
pal({ w: "#a07f5a", W: "#76593e", x: "#4a3828", y: "#e8d394", Y: "#c6a865", z: "#957844", Z: "#614c2c", k: "#efc39a", K: "#c99269" })
pal({ n: "#8ea4bb", N: "#557294", M: "#364d6d", V: "#8a8f93", T: "#61676d", U: "#42474d", O: "#1d1a17" })
// dressed stone, light to dark; the brackets' faded blue-green paint
pal({ A: "#d9cdae", B: "#b9aa88", C: "#938568", D: "#6b604c", j: "#6f9a90", J: "#45706b" })
// the seal's vermilion, deep to the palest that soaks into the paper
pal({ F: "#93291f", E: "#bf3f2c", f: "#d9856d", Q: "#ebbfa6" })
// the lights' strengths, faint to strong, as their pictures look alone
pal({ "!": "#5c4a33", "?": "#8a6d45", "^": "#b88f55", "~": "#e6b464" })
ramps("654321", "edcba", "iHhGg", "qRr", "mLl", "xWw", "ZzYy", "Kk", "MNn", "UTV", "DCBA", "Jj", "FEfQ")

// The loop and the ferryman's stroke, in ms: three strokes a loop; in each the blade drops in at CATCH, pulls back from PULL,
// lifts out from LIFT and swings forward from BACK to the next catch
const LOOP = 6000
const STROKE = 2000
const CATCH = 0
const PULL = 200
const LIFT = 1100
const BACK = 1300
// The effects, in ms of the loop: a peak bleeds in from INK_FROM to INK_DONE and goes back under mist from MIST_FROM to MIST_DONE
const INK_FROM = 480
const INK_DONE = 2000
const MIST_FROM = 4600
const MIST_DONE = 5880
// the wind comes in at WIND_FROM; its brush is pressed at WIND_PRESS and lifts off at the stroke's tail at WIND_LIFT; the stroke dries
// back from its tail from WIND_DRY, and it and what the wind carries are gone by WIND_DONE
const WIND_FROM = 2200
const WIND_PRESS = 2240
const WIND_LIFT = 3120
const WIND_DRY = 3280
const WIND_DONE = 3960
// the seal is pressed at SEAL_PRESS, has soaked in by SEAL_SET, fades from SEAL_FADE and is gone by SEAL_GONE
const SEAL_PRESS = 4000
const SEAL_SET = 4400
const SEAL_FADE = 4800
const SEAL_GONE = 5720

{
  const W = 384
  const H = 216
  const TAU = 2 * Math.PI

  // ---- helpers ----
  // A repeatable value in [0, 1) for two integers
  const hash = (a, b) => {
    let h = (Math.imul(a | 0, 668265263) ^ Math.imul(b | 0, 374761393)) | 0
    h = Math.imul(h ^ (h >>> 15), 2246822519)
    h = Math.imul(h ^ (h >>> 13), 3266489917)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
  const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1)
  const easeIO = (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2)
  // smooth value noise in [0, 1) on cells of `cell` px; the last cell's corner hashes are kept, as calls in a row mostly share them
  const CORNER = [NaN, NaN, 0, 0, 0, 0]
  const noise = (x, y, cell, seed) => {
    const gx = x / cell
    const gy = y / cell
    const ix = Math.floor(gx)
    const iy = Math.floor(gy)
    const sx = (gx - ix) ** 2 * (3 - 2 * (gx - ix))
    const sy = (gy - iy) ** 2 * (3 - 2 * (gy - iy))
    const a = ix + seed * 977
    const b = iy - seed * 131
    const k = CORNER
    if (k[0] !== a || k[1] !== b) {
      k[0] = a
      k[1] = b
      k[2] = hash(a, b)
      k[3] = hash(a + 1, b)
      k[4] = hash(a, b + 1)
      k[5] = hash(a + 1, b + 1)
    }
    return (k[2] * (1 - sx) + k[3] * sx) * (1 - sy) + (k[4] * (1 - sx) + k[5] * sx) * sy
  }
  // a value going evenly from 0 to 1 and back in `round` ms, `at` ms into its round at 0 ms
  const tri = (t, round, at) => 1 - Math.abs((2 * ((((t + at) % round) + round) % round)) / round - 1)

  // ---- the wind ----
  // The middle line of the wind's brush stroke in scene px: from where the brush is pressed it swings up through the open sky right of
  // the massif and flicks out nearly level before the bamboo; a smooth curve through [x, y] points
  const STROKE_CURVE = [[150, 42], [166, 31], [188, 23], [216, 18], [248, 15], [282, 16], [316, 19], [345, 24]]
  const strokeY = (x) => {
    const n = STROKE_CURVE.length
    let i = 0
    while (i < n - 2 && STROKE_CURVE[i + 1][0] <= x) i++
    const [[xa, ya], [x0, y0], [x1, y1], [xb, yb]] = [STROKE_CURVE[Math.max(i - 1, 0)], STROKE_CURVE[i], STROKE_CURVE[i + 1], STROKE_CURVE[Math.min(i + 2, n - 1)]]
    const h = x1 - x0
    const u = (x - x0) / h
    const m0 = ((y1 - ya) / (x1 - xa)) * h
    const m1 = ((yb - y0) / (xb - x0)) * h
    return (2 * u ** 3 - 3 * u * u + 1) * y0 + (u ** 3 - 2 * u * u + u) * m0 + (-2 * u ** 3 + 3 * u * u) * y1 + (u ** 3 - u * u) * m1
  }
  // the stroke in samples half a px apart: [x, y, normal x, normal y, px from its start]
  const [STROKE_X0, STROKE_X1] = [STROKE_CURVE[0][0], STROKE_CURVE[STROKE_CURVE.length - 1][0]]
  const STROKE_PTS = []
  for (let x = STROKE_X0, l = 0, py = strokeY(x), px = x; x <= STROKE_X1; x += 0.05) {
    const y = strokeY(x)
    l += Math.hypot(x - px, y - py)
    ;[px, py] = [x, y]
    if (l >= STROKE_PTS.length * 0.5) STROKE_PTS.push([x, y, 0, 0, l])
  }
  STROKE_PTS.forEach((p, k) => {
    const [a, b] = [STROKE_PTS[Math.max(0, k - 1)], STROKE_PTS[Math.min(STROKE_PTS.length - 1, k + 1)]]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    ;[p[2], p[3]] = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]
  })
  const STROKE_LONG = STROKE_PTS[STROKE_PTS.length - 1][4]
  // the brush's head, px along the stroke at t ms: it moves 40 ms after the press, speeds up over the first EASE share of the lay and
  // goes on evenly until it lifts off
  const HEAD_FROM = WIND_PRESS + 40
  const EASE = 0.25
  const headAt = (t) => {
    const u = span(t, HEAD_FROM, WIND_LIFT)
    return (STROKE_LONG * (u < EASE ? (u * u) / (2 * EASE) : u - EASE / 2)) / (1 - EASE / 2)
  }
  // when the head reaches l px along the stroke
  const headWhen = (l) => {
    const share = clamp(l / STROKE_LONG, 0, 1) * (1 - EASE / 2)
    return HEAD_FROM + (share < EASE / 2 ? Math.sqrt(2 * EASE * share) : share + EASE / 2) * (WIND_LIFT - HEAD_FROM)
  }
  // when the gust passes column x: in from the left edge to where the brush is pressed, with the head along the stroke, then on past
  // the right edge (24 px out) by GUST_OUT, so that it has settled by WIND_DONE
  const GUST_OUT = 3180
  const passAt = (x) => {
    if (x <= STROKE_X0) return WIND_FROM + ((x + 24) / (STROKE_X0 + 24)) * (HEAD_FROM - WIND_FROM)
    if (x >= STROKE_X1) return WIND_LIFT + ((x - STROKE_X1) / (W + 24 - STROKE_X1)) * (GUST_OUT - WIND_LIFT)
    return headWhen(STROKE_PTS.find((p) => p[0] >= x)[4])
  }
  const PASS = Float64Array.from({ length: W }, (_, x) => passAt(x))
  // the gust felt at column x at t ms, 0 to 1: up over 160 ms once the head has passed, then settling over 640 ms
  const gustAt = (x, t) => {
    const u = t - (PASS[x] ?? passAt(x))
    return u < 0 || u >= 800 ? 0 : u < 160 ? easeIO(u / 160) : 1 - easeIO((u - 160) / 640)
  }
  // whether the gust is passing anything from column x0 to x1
  const windy = (x0, x1, t) => t >= passAt(x0) && t < passAt(x1) + 800
  // the time a swaying part between columns x0 and x1 is drawn at: a 120 ms beat, every 40 ms while the gust passes
  const beat = (x0, x1, t) => (windy(x0, x1, t) ? t : Math.floor(t / 120) * 120)

  // keys as char codes, worked out once
  const CODE = {}
  const code = (k) => CODE[k] || (CODE[k] = k.charCodeAt(0))
  const DOT = 46
  // Shapes on anything with set(x, y, k); a key may be a function (x, y) => key or null. Shapes take px edges: a px (x, y) is drawn
  // when its centre (x + 0.5, y + 0.5) is inside.
  function withShapes(b) {
    Object.assign(b, {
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
            const ay = pts[i + 1]
            const by = pts[(i + 3) % pts.length]
            if (ay <= cy !== by <= cy) xs.push(pts[i] + ((cy - ay) / (by - ay)) * (pts[(i + 2) % pts.length] - pts[i]))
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
      // a band r px either side of the segment from (ax, ay) to (bx, by), in px centres
      seg(ax, ay, bx, by, r, k) {
        const dx = bx - ax
        const dy = by - ay
        const l2 = dx * dx + dy * dy || 1
        for (let y = Math.floor(Math.min(ay, by) - r); y <= Math.ceil(Math.max(ay, by) + r); y++) {
          for (let x = Math.floor(Math.min(ax, bx) - r); x <= Math.ceil(Math.max(ax, bx) + r); x++) {
            const s = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1)
            if (Math.hypot(x - ax - s * dx, y - ay - s * dy) <= r) b.set(x, y, k)
          }
        }
      },
      // a 1 px line between px centres, one px a step along its longer side
      line(ax, ay, bx, by, k) {
        const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1)
        for (let i = 0; i <= Math.ceil(n); i++) b.set(ax + ((bx - ax) * i) / Math.ceil(n), ay + ((by - ay) * i) / Math.ceil(n), k)
      },
    })
    return b
  }
  // A key buffer drawn in plain JS and put on a canvas as one grid
  function keys(w, h) {
    const a = new Uint8Array(w * h).fill(DOT)
    const box = [w, h, -1, -1]
    return withShapes({
      w, h, a, box,
      get: (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? String.fromCharCode(a[y * w + x]) : "."),
      set(x, y, k) {
        x = Math.round(x)
        y = Math.round(y)
        if (x < 0 || y < 0 || x >= w || y >= h) return
        const v = typeof k === "function" ? k(x, y) : k
        if (!v) return
        a[y * w + x] = code(v)
        if (x < box[0]) box[0] = x
        if (y < box[1]) box[1] = y
        if (x > box[2]) box[2] = x
        if (y > box[3]) box[3] = y
      },
      rows(x0 = 0, y0 = 0, rw = w, rh = h) {
        const out = []
        for (let y = y0; y < y0 + rh; y++) out.push(String.fromCharCode.apply(null, a.subarray(y * w + x0, y * w + x0 + rw)))
        return out.join("\n")
      },
    })
  }
  // A still layer cut to its box [x, y, w, h] and drawn in scene px, with no outline of its own; its pivot is a drawn px on its
  // lowest row ([x, y] in the box)
  const BOXES = {}
  const PIVOTS = {}
  const DRAWS = {}
  function layer(name, box, pivot, draw) {
    BOXES[name] = box
    DRAWS[name] = draw
    PIVOTS[name] = pivot
    sprite(name, { w: box[2], h: box[3], pivot, edge: "none" }, (c) => {
      const b = keys(W, H)
      draw(b)
      c.grid(0, 0, b.rows(...box))
    })
  }
  const placed = (name) => ({ asset: name, x: BOXES[name][0] + PIVOTS[name][0], y: BOXES[name][1] + PIVOTS[name][1] })
  // A pen in scene px over a box [x, y, w, h] that writes into its buffer a (box px, char codes)
  const penOn = ([bx, by, bw, bh], a) => withShapes({
    set(x, y, k) {
      x = Math.round(x) - bx
      y = Math.round(y) - by
      if (x < 0 || y < 0 || x >= bw || y >= bh) return
      const v = typeof k === "function" ? k(x + bx, y + by) : k
      if (v) a[y * bw + x] = code(v)
    },
  })
  // What draw(pen) puts on a box, as a list of [index, code, ...] to stamp on its buffer again and again
  function stampOf(box, draw) {
    const a = new Uint8Array(box[2] * box[3]).fill(DOT)
    draw(penOn(box, a))
    const list = []
    for (let i = 0; i < a.length; i++) if (a[i] !== DOT) list.push(i, a[i])
    return list
  }
  const stamp = (a, list) => {
    for (let i = 0; i < list.length; i += 2) a[list[i]] = list[i + 1]
  }
  // An animated part over a box [x, y, w, h] of the scene, drawn in scene px by draw(pen, t, buffer) every 40 ms, going round in `round`
  // ms; with stateOf(t), a run of 40 ms steps in the same state is one frame
  const BOX_OF = {}
  function moving(name, box, draw, stateOf, round = LOOP) {
    BOX_OF[name] = box
    const [, , bw, bh] = box
    const ms = []
    let last
    for (let t = 0; t < round; t += 40) {
      const state = stateOf ? stateOf(t) : t
      if (ms.length && state === last) ms[ms.length - 1] += 40
      else ms.push(40)
      last = state
    }
    fx(name, { w: bw, h: bh, pivot: [0, 0], loop: true, ms }, (c) => {
      const a = new Uint8Array(bw * bh).fill(DOT)
      // draw may give the columns [from, to) of the box it drew in, and only they are put on the canvas
      const [x0, x1] = draw(penOn(box, a), c.t, a) ?? [0, bw]
      if (x1 <= x0) return
      const rows = []
      for (let y = 0; y < bh; y++) rows.push(String.fromCharCode.apply(null, a.subarray(y * bw + x0, y * bw + x1)))
      c.grid(x0, 0, rows.join("\n"))
    })
  }
  const at = (name) => ({ asset: name, x: BOX_OF[name][0], y: BOX_OF[name][1] })
  // ink keys 1-4 turned to dressed stone over a box [x, y, w, h] of a buffer
  const STONE = { [code("1")]: code("A"), [code("2")]: code("B"), [code("3")]: code("C"), [code("4")]: code("D") }
  function dressed(b, [x0, y0, w, h]) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) b.a[y * W + x] = STONE[b.a[y * W + x]] ?? b.a[y * W + x]
  }
  // the key one step darker along its ramp
  const RAMPS = ["opP", "654321", "edcba", "uts", "iHhGg", "qRr", "mLl", "xWw", "ZzYy", "Kk", "MNn", "UTV", "DCBA", "Jj"]
  const darker = (k) => {
    for (const r of RAMPS) {
      const i = r.indexOf(k)
      if (i >= 0) return r[Math.max(0, i - 1)]
    }
    return k
  }
  // the key one step lighter along its ramp
  const lighter = (k) => {
    for (const r of RAMPS) {
      const i = r.indexOf(k)
      if (i >= 0) return r[Math.min(r.length - 1, i + 1)]
    }
    return k
  }

  // ---- paper ----
  layer("paper", [0, 0, W, H], [0, H - 1], (b) => {
    b.a.fill(code("p"))
    // the paper ages toward its corners in soft patches
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d0 = Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2))
        if (d0 > 0.94 && d0 + (noise(x, y, 16, 3) - 0.5) * 0.36 > 1.12) b.a[y * W + x] = code("o")
      }
    }
    // fibres: short bent threads lying mostly along the sheet, a shade darker than the paper round them
    for (let n = 0; n < 120; n++) {
      let x = hash(n, 1) * W
      let y = hash(n, 2) * H
      let ang = (hash(n, 3) - 0.5) * 0.8 + (hash(n, 4) < 0.15 ? 1.4 : 0)
      const bend = (hash(n, 5) - 0.5) * 0.12
      const long = 5 + Math.floor(hash(n, 6) * 12)
      for (let j = 0; j < long; j++) {
        b.set(x, y, b.get(Math.round(x), Math.round(y)) === "o" ? "1" : "o")
        x += Math.cos(ang)
        y += Math.sin(ang)
        ang += bend
      }
    }
  })

  // ---- mountains ----
  // A mountain's lobe: a rounded top with a ragged ridge; its wash darkens to the ridge and fades to paper `fade` px under it, lighter
  // on its left, with strokes running down from the ridge; under the wash it is paper, so it hides what lies behind. ramp: the ridge's
  // key, then the wash dark to light; steep 0 gives a round top; rest: the key under the wash; rough: px the ridge wavers. Gives the ridge row of each column.
  function lobe(b, cx, top, half, base, ramp, seed, fade, steep = 1.7, rest = "p", rough = 6) {
    const x0 = Math.max(0, Math.floor(cx - half))
    const x1 = Math.min(W - 1, Math.ceil(cx + half) - 1)
    const ridge = {}
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      const u = clamp((x + 0.5 - cx) / half, -1, 1)
      const rise = steep ? Math.abs(u) ** steep : 1 - Math.sqrt(1 - u * u)
      ridge[x] = Math.round(top + (base - top) * rise + (noise(x, 0, 6, seed) - 0.5) * rough * (1 - u * u))
    }
    const wash = ramp.slice(1)
    for (let x = x0; x <= x1; x++) {
      const u = (x + 0.5 - cx) / half
      const r = ridge[x]
      if (r >= base) continue
      const low = Math.max(ridge[x - 1], ridge[x + 1])
      const stroke = hash(x, seed + 7) < 0.4 ? 3 + Math.floor(hash(x, seed + 8) * 10) : 0
      // a fold: a stroke deeper in the wash
      const fold = hash(x >> 1, seed + 9) < 0.3 ? [Math.floor(fade * (0.25 + 0.4 * hash(x >> 1, seed + 10))), 3 + Math.floor(hash(x >> 1, seed + 11) * 6)] : [0, 0]
      for (let y = Math.max(r, 0); y < base; y++) {
        const d = y - r
        let k
        if (d === 0 || y < low) k = ramp[0]
        else {
          // the noise moves v by 0.17 at most, so it is asked only near a step
          let v = d / fade - 0.2 * u
          const f = v * wash.length
          if (v < 1.2 && Math.min(f - Math.floor(f), Math.ceil(f) - f) < 0.17 * wash.length) v += (noise(x, y, 5, seed + 3) - 0.5) * 0.34
          const i = Math.floor(clamp(v, 0, 1) * wash.length)
          k = i >= wash.length ? rest : wash[i]
          if ((d <= stroke || (d >= fold[0] && d < fold[0] + fold[1])) && i < wash.length) k = i === 0 ? ramp[0] : wash[i - 1]
        }
        if (y < H) b.a[y * W + x] = code(k)
      }
    }
    return ridge
  }
  // small firs along a ridge where hash picks, in key k: [dx, dy] px of each from its foot on the ridge
  const FIR = [[0, -1], [-1, -2], [0, -2], [1, -2], [-1, -3], [0, -3], [1, -3], [0, -4]]
  function firs(b, ridge, from, to, seed, k, share = 0.06) {
    let last = -9
    for (let x = from; x < to; x++) {
      if (ridge[x] === undefined || x - last < 5 || hash(x, seed) > share) continue
      last = x
      for (const [dx, dy] of FIR) b.set(x + dx, ridge[x] + dy, k)
    }
  }

  // far peaks in the blue-green wash, and a nearer row of lower ones: [middle x, top row, half width, seed]
  const FAR = [[10, 70, 34, 1], [62, 62, 40, 2], [148, 58, 30, 3], [198, 44, 36, 4], [246, 60, 30, 5], [298, 38, 44, 6], [346, 64, 34, 7], [384, 50, 38, 8]]
  const FAR_NEAR = [[168, 82, 40, 11], [226, 78, 36, 12], [282, 86, 42, 13], [334, 76, 40, 14], [380, 84, 34, 15]]
  layer("far", [0, 34, W, 116], [198, 115], (b) => {
    for (const [cx, top, half, seed] of FAR) lobe(b, cx, top, half, 150, ["d", "c", "b", "a"], seed, 46, 1.45)
    for (const [cx, top, half, seed] of FAR_NEAR) {
      const ridge = lobe(b, cx, top, half, 150, ["e", "d", "c", "b", "a"], seed, 30, 1.6)
      firs(b, ridge, cx - half * 0.7, cx + half * 0.7, seed, "d", 0.05)
    }
    // only paper lies behind it: its bare paper is left clear, but for its foot
    const P = code("p")
    for (let i = 0; i < 140 * W; i++) if (b.a[i] === P) b.a[i] = DOT
  })

  // the right side's rolling hills behind the wall: [middle x, top row, half width, seed]
  const HILLS = [[214, 104, 44, 21], [262, 96, 46, 22], [318, 100, 52, 23], [372, 94, 46, 24], [238, 114, 20, 25], [298, 116, 22, 26], [348, 112, 20, 27]]
  layer("hills", [168, 88, 216, 62], [94, 61], (b) => {
    for (const [cx, top, half, seed] of HILLS) {
      const ridge = lobe(b, cx, top, half, 150, ["3", "2", "1"], seed, 22, 1.8)
      firs(b, ridge, cx - half * 0.8, cx + half * 0.8, seed + 1, "3", 0.08)
    }
  })

  // the massif on the left: back peak, main peak, left lobe and the right shoulder the waterfall comes off
  const MASSIF = [[120, 30, 52, 31, ["4", "3", "2", "1"], 34], [96, 16, 74, 32, ["5", "4", "3", "2", "1"], 44], [22, 48, 46, 33, ["4", "3", "2", "1"], 30],
    [166, 56, 38, 34, ["4", "3", "2", "1"], 30], [68, 46, 26, 35, ["4", "3", "2", "1"], 24], [118, 50, 18, 36, ["4", "3", "2", "1"], 22],
    [38, 72, 22, 37, ["3", "2", "1"], 18], [178, 84, 20, 38, ["3", "2", "1"], 18], [6, 84, 18, 39, ["3", "2", "1"], 16]]
  // the waterfall: its lip, and its sides at the lip and at the water: [x left, x right]
  const FALL = { lip: 60, foot: 152, top: [130, 135], bottom: [125, 141] }
  const fallSides = (y) => {
    const u = span(y, FALL.lip, FALL.foot)
    return [Math.round(FALL.top[0] + (FALL.bottom[0] - FALL.top[0]) * u), Math.round(FALL.top[1] + (FALL.bottom[1] - FALL.top[1]) * u)]
  }
  // the ledge the pavilion stands on, its flat top on row 97
  const LEDGE = [36, 106, 42, 101, 50, 98, 56, 97, 98, 97, 104, 98, 112, 103, 109, 113, 103, 127, 54, 130, 40, 116]
  layer("peaks", [0, 10, 200, 140], [96, 139], (b) => {
    for (const [cx, top, half, seed, ramp, fade] of MASSIF) {
      const ridge = lobe(b, cx, top, half, 150, ramp, seed, fade, 1.75)
      firs(b, ridge, cx - half * 0.85, cx + half * 0.85, seed + 2, ramp[0], 0.05)
    }
    // the cleft the water falls through: wet dark rock either side, a notch over the lip
    for (let y = FALL.lip - 4; y < 150; y++) {
      const [l, r] = fallSides(y)
      const wide = y < FALL.lip ? 0 : 3 + Math.round(noise(0, y, 6, 41) * 3)
      for (let x = l - wide; x <= r + wide; x++) {
        const out = x < l ? l - x : x > r ? x - r : 0
        const k = out === 0 ? "5" : out === 1 ? "5" : out < wide ? "4" : "3"
        if (y < FALL.lip) {
          if (x >= l - 1 && x <= r + 1) b.set(x, y, y < FALL.lip - 2 ? "4" : "5")
        } else b.set(x, y, k)
      }
    }
    // boulders where the cleft opens at the bottom
    for (const [x, y, rx] of [[120, 146, 5], [146, 147, 6], [113, 149, 4]]) {
      b.oval(x, y, rx, 3, (px, py) => (py + 0.5 < y - 1 ? "2" : px > x ? "4" : "3"))
    }
    // the ledge: its top lit, a dark lip under it, a face of upright strokes fading into the mist below
    const ledgeTop = (x) => {
      let i = 0
      while (i + 4 < 14 && LEDGE[i + 2] <= x) i += 2
      return Math.round(LEDGE[i + 1] + (LEDGE[i + 3] - LEDGE[i + 1]) * clamp((x + 0.5 - LEDGE[i]) / (LEDGE[i + 2] - LEDGE[i]), 0, 1))
    }
    b.poly(LEDGE, (x, y) => {
      const d = y - ledgeTop(x) - 2
      if (d < 0) return d === -2 ? "2" : "1"
      if (d === 0) return "4"
      const v = d / 26 + (noise(x, y, 4, 44) - 0.5) * 0.35
      const k = v < 0.2 ? "3" : v < 0.5 ? "2" : v < 0.85 ? "1" : "p"
      return k !== "p" && hash(x, 45) < 0.3 && d < 4 + hash(x, 46) * 14 ? darker(k) : k
    })
  })

  // an eave's upturned tip from (x, y) going out to side -1 or 1: a step out, then n px up a diagonal, a light px at its end
  function upturn(b, x, y, side, n) {
    b.set(x + side, y, "U")
    for (let i = 1; i <= n; i++) b.set(x + side * (i + 1), y - i, i === n ? "V" : "U")
  }

  // ---- pavilion ----
  // a six-sided pavilion seen face on: stone base and steps, faded red posts and rail, a lamp hung under the eaves, a slate roof with
  // upturned eaves, hips and a finial
  const PAV = { cx: 76, eave: 76, apex: 63, half: 25 }
  layer("pavilion", [44, 56, 64, 46], [32, 45], (b) => {
    const { cx, eave, apex, half } = PAV
    // the base: a lit top, coursed face, a dark foot; steps down the front
    b.rect(57, 93, 39, 1, "1")
    b.rect(57, 94, 39, 3, (x, y) => ((x - 57) % 7 === 0 || y === 96 ? "3" : "2"))
    b.rect(70, 97, 13, 1, "1")
    b.rect(70, 98, 13, 1, "3")
    b.rect(72, 99, 9, 1, "1")
    b.rect(72, 100, 9, 1, "3")
    b.rect(74, 101, 5, 1, "2")
    // the shade under the roof, the posts with their stone feet, the rail and its balusters
    b.rect(60, 79, 33, 2, "4")
    for (const x of [61, 68, 83, 90]) {
      b.rect(x, 79, 2, 14, (px) => (px === x ? "r" : "R"))
      b.rect(x - 1, 92, 4, 1, "2")
    }
    for (const [x0, x1] of [[63, 67], [70, 82], [85, 89]]) {
      b.rect(x0, 86, x1 - x0 + 1, 1, "R")
      b.rect(x0, 91, x1 - x0 + 1, 1, "q")
      for (let x = x0 + 1; x < x1; x += 2) b.rect(x, 87, 1, 4, "q")
    }
    // the lamp: a cord and a round paper lamp, red capped, warm inside
    b.rect(76, 81, 1, 2, "x")
    b.rect(75, 83, 3, 1, "q")
    b.rect(74, 84, 5, 3, (x) => (x === 74 ? "m" : x === 78 ? "m" : x === 75 ? "L" : "l"))
    b.rect(75, 87, 3, 1, "q")
    b.set(76, 88, "m")
    // the beam and brackets under the eaves
    b.rect(58, 78, 37, 1, "q")
    for (let x = 59; x < 94; x += 3) b.rect(x, 77, 2, 1, x % 2 ? "j" : "J")
    dressed(b, [56, 92, 41, 10])
    // the roof: concave sides from the apex to the eave, tiles in ribs that meet at the apex, lit on its left
    for (let y = apex; y <= eave; y++) {
      const hw = 2 + (half - 2) * span(y, apex, eave) ** 1.9
      for (let x = Math.floor(cx - hw); x < Math.ceil(cx + hw); x++) {
        const s = (x + 0.5 - cx) / hw
        if (Math.abs(s) > 1) continue
        const rib = (s * 8 + 8.5) % 1 < 0.22
        let k = s < -0.45 ? "V" : "T"
        if (rib) k = "U"
        if (y === eave) k = (x % 2 ? "V" : "U")
        if (Math.abs(s) > 0.93) k = "U"
        b.set(x, y, k)
      }
    }
    // the hips to the two front corners
    b.line(cx - 1, apex + 1, 66, eave - 1, "U")
    b.line(cx, apex + 1, 86, eave - 1, "U")
    b.line(cx - 2, apex + 2, 65, eave - 1, "V")
    // the upturned eave tips
    for (const side of [-1, 1]) {
      const x0 = cx + side * (half - 1)
      upturn(b, x0, eave, side, 4)
    }
    // the finial: a bead on a neck
    b.rect(75, 61, 3, 2, "U")
    b.oval(76.5, 59, 2, 2, (x) => (x < 76 ? "V" : "T"))
    b.set(76, 56, "U")
  })

  // ---- wall and gate ----
  // a whitewashed wall on a stone plinth under a tiled cap, and a roofed gate with faded red doors, studs, rings and steps
  const WALL = { x0: 296, cap: 126, plaster: 132, plinth: 146, foot: 153 }
  const GATE = { cx: 338, x0: 324, x1: 352, eave: 116, ridge: 107 }
  // a run of tiles from x0 to x1 with its eave on row `eave` and its ridge `deep` rows up: round tile ends, ribs, a dark ridge
  function tiles(b, x0, x1, eave, deep, tip) {
    for (let y = eave - deep; y <= eave; y++) {
      const inset = Math.round((eave - y) * 0.5)
      for (let x = x0 + inset; x <= x1 - inset; x++) {
        let k = (x - x0) % 3 === 0 ? "U" : y < eave - deep + 2 ? "U" : "T"
        if (y === eave - deep + 2 && k === "T") k = "V"
        if (y === eave) k = (x - x0) % 3 === 0 ? "U" : (x - x0) % 3 === 1 ? "V" : "T"
        b.set(x, y, k)
      }
    }
    for (const [x, side] of [[x0, -1], [x1, 1]]) {
      if (!tip) continue
      upturn(b, x, eave, side, 3)
    }
  }
  layer("wall", [292, 102, 92, 54], [46, 53], (b) => {
    const { x0, cap, plaster, plinth, foot } = WALL
    // plinth in courses of 3 rows
    for (let y = plinth; y < foot; y++) {
      const row = Math.floor((y - plinth) / 3)
      for (let x = x0; x < W; x++) {
        const off = row % 2 ? 4 : 0
        const blk = Math.floor((x - x0 + off) / 8)
        const joint = (y - plinth) % 3 === 2 || (x - x0 + off) % 8 === 0
        b.set(x, y, joint ? "4" : hash(blk, row) < 0.4 ? "2" : "3")
      }
    }
    // plaster, greyed toward its foot in patches, rain streaks under the cap
    for (let y = plaster; y < plinth; y++) {
      for (let x = x0; x < W; x++) {
        const v = (y - plaster) / (plinth - plaster) + (noise(x, y, 5, 51) - 0.5) * 0.6
        b.set(x, y, v > 0.88 ? "1" : v > 0.58 ? "o" : "P")
      }
    }
    for (let x = x0 + 3; x < W; x += 5 + Math.floor(hash(x, 52) * 6)) b.rect(x, plaster, 1, 2 + Math.floor(hash(x, 53) * 5), "o")
    b.rect(x0, plaster, 1, plinth - plaster, "2")
    // the cap's shade on the plaster and its tiles
    b.rect(x0, plaster, W - x0, 1, "3")
    b.rect(x0, plaster + 1, W - x0, 1, "1")
    tiles(b, x0 - 1, W + 4, cap + 5, 5, false)
    upturn(b, x0 - 1, cap + 5, -1, 3)
    // the gate: posts, lintel and brackets, doors with studs and rings, threshold and steps, its own roof
    const { x0: g0, x1: g1, eave, ridge } = GATE
    b.rect(g0, eave + 1, g1 - g0 + 1, foot - eave - 1, "5")
    for (const x of [g0, g1 - 1]) b.rect(x, eave + 4, 2, foot - eave - 4, (px) => (px === x ? "r" : "R"))
    b.rect(g0, eave + 3, g1 - g0 + 1, 1, "q")
    for (let x = g0 + 1; x < g1; x += 3) b.rect(x, eave + 1, 2, 2, x % 2 ? "j" : "J")
    for (let y = eave + 5; y < foot - 1; y++) {
      for (let x = g0 + 3; x <= g1 - 3; x++) {
        const mid = x === GATE.cx
        b.set(x, y, mid ? "q" : (x - g0) % 3 === 0 ? "q" : x < GATE.cx ? "R" : "R")
      }
    }
    for (let x = g0 + 3; x <= g1 - 3; x++) b.set(x, eave + 5, "r")
    for (const y of [125, 131, 137, 143]) for (let x = g0 + 4; x <= g1 - 4; x += 3) if (Math.abs(x - GATE.cx) > 1) b.set(x, y, "m")
    for (const rx of [GATE.cx - 3, GATE.cx + 3]) {
      b.rect(rx - 1, 133, 3, 1, "m")
      b.rect(rx - 1, 135, 3, 1, "m")
      b.set(rx - 1, 134, "m")
      b.set(rx + 1, 134, "m")
      b.set(rx, 134, "q")
    }
    b.rect(g0 - 1, foot - 1, g1 - g0 + 3, 1, "2")
    b.rect(g0 - 3, foot, g1 - g0 + 7, 1, "1")
    b.rect(g0 - 4, foot + 1, g1 - g0 + 9, 1, "2")
    dressed(b, [x0 - 8, plinth, W - x0 + 8, foot + 2 - plinth])
    tiles(b, g0 - 6, g1 + 6, eave, eave - ridge, true)
    b.rect(g0 - 2, ridge - 1, g1 - g0 + 5, 1, "U")
    for (const [x, side] of [[g0 - 2, -1], [g1 + 2, 1]]) {
      b.set(x, ridge - 2, "U")
      b.set(x + side, ridge - 3, "U")
      b.set(x + side, ridge - 4, "V")
    }
  })

  // ---- water and shores ----
  const WATER_Y = 150
  layer("water", [0, 148, W, 68], [0, 67], (b) => {
    // the water is the paper itself; its last row is drawn for the pivot
    b.rect(0, H - 1, W, 1, "p")
    // the far edge holds a pale band of mist's reflection; streaks of wash lie along the water, more where it is open
    for (let y = 150; y < 154; y++) for (let x = 0; x < W; x++) if (noise(x, y, 20, 61) > 0.42) b.set(x, y, "s")
    for (let y = 154; y < H; y += 2 + (y % 3 === 0 ? 1 : 0)) {
      for (let x = 0; x < W; x++) {
        const v = noise(x, y * 3, 26, 62) + 0.08 * Math.sin(y / 9)
        if (v > 0.66) b.set(x, y, "t")
        else if (v > 0.5) b.set(x, y, "s")
      }
    }
    // the waterfall's broken white trail on the water
    for (let y = 153; y < 170; y++) {
      for (let x = 124; x < 143; x++) {
        if ((y - 153) % 3 === 2) continue
        const w = 8 - (y - 153) * 0.4
        if (Math.abs(x + 0.5 - 133) < w && hash(Math.floor(x / 3), y) < 0.7) b.set(x, y, "P")
      }
    }
  })
  // the far shore: dry strokes of bank with rush tufts and low stones, the islet under the bridge's left end and the bank under the wall
  layer("shore", [0, 144, W, 17], [240, 16], (b) => {
    for (let x = 0; x < 300; x++) {
      if (x >= 120 && x <= 146) continue
      const top = 149 + Math.round((noise(x, 0, 14, 71) - 0.5) * 3)
      // the bank's stroke and the pale wash under it break at different places
      if (noise(x + 5, 1, 9, 72) > 0.34) b.set(x, top + 1, noise(x, 2, 5, 73) < 0.5 ? "1" : "s")
      if (noise(x, 1, 9, 72) < 0.3) continue
      b.set(x, top, "2")
      if (hash(x, 74) < 0.1) for (let j = 1; j < 3 + Math.floor(hash(x, 75) * 3); j++) b.set(x + (j > 2 ? 1 : 0), top - j, j > 1 ? "h" : "3")
    }
    for (const [x, y, rx] of [[34, 150, 4], [88, 150, 3], [168, 150, 5], [204, 150, 3]]) b.oval(x, y, rx, 2, (px, py) => (py + 0.5 < y ? "1" : "3"))
    // the islet: a low rock lit on top
    b.poly([230, 161, 233, 156, 238, 154, 246, 154, 252, 157, 254, 161], (x, y) => (y < 156 ? "1" : y === 160 ? "4" : x > 246 ? "3" : "2"))
    // the bank under the wall: earth with grass, a stone edge in the water
    for (let x = 290; x < W; x++) {
      const top = 152 + (x < 300 ? Math.round((300 - x) * 0.3) : 0)
      b.set(x, top, hash(x, 76) < 0.5 ? "h" : "G")
      const earth = 1 + Math.round(noise(x, 3, 6, 77) * 2.4)
      for (let j = 1; j <= earth; j++) b.set(x, top + j, j === 1 ? "H" : "3")
    }
    for (let x = 291, n = 0; x < W; n++) {
      const wide = 4 + Math.floor(hash(n, 78) * 5)
      const y = 156 + (hash(n, 79) < 0.5 ? 0 : 1)
      b.oval(x + wide / 2, y, wide / 2, 1.7, (px, py) => (py + 0.5 < y ? "2" : py + 0.5 > y + 1 ? "4" : "3"))
      if (hash(n, 80) < 0.7) b.rect(x + 1, y + 2, wide - 1, 1, "u")
      x += wide + 1
    }
  })

  // ---- the bridge ----
  // a hump-backed bridge of one round arch: balustrade with capped posts, a deck edge, coursed spandrels, voussoirs and a key stone,
  // the vault's shade, and its reflection closing the arch into a ring
  const BRIDGE = { cx: 280, half: 46, crown: 131, water: 160, r: 18, ring: 4 }
  const deckAt = (x) => Math.round(BRIDGE.crown + 24 * ((x + 0.5 - BRIDGE.cx) / BRIDGE.half) ** 2)
  // what a bridge px turns to in its reflection
  const MIRROR = { A: "t", B: "t", C: "t", D: "u", 5: "u" }
  layer("bridge", [232, 120, 96, 72], [8, 39], (b) => {
    const { cx, half, water, r, ring } = BRIDGE
    for (let x = cx - half; x < cx + half; x++) {
      const deck = deckAt(x)
      // the balustrade: posts every 8 px with a round cap, panels with a carved inset between
      const post = (x - cx + 4 + 64) % 8 < 2
      for (let y = deck - 5; y < deck; y++) {
        if (post) b.set(x, y, (x - cx + 4 + 64) % 8 === 0 ? "2" : "3")
        else if (y >= deck - 4) b.set(x, y, y === deck - 4 ? "1" : y === deck - 1 ? "2" : (x - cx + 64) % 8 === 1 || (x - cx + 64) % 8 === 7 ? "1" : "2")
      }
      if (post) b.set(x, deck - 6, "3")
      // the deck's edge, then the spandrel down to the water
      b.set(x, deck, "1")
      b.set(x, deck + 1, "4")
      for (let y = deck + 2; y < water; y++) {
        const dx = x + 0.5 - cx
        const dy = y + 0.5 - water
        const d = Math.hypot(dx, dy)
        if (d < r) continue
        let k
        if (d < r + ring) {
          // voussoirs: radial joints, a lighter key stone at the crown
          const a = Math.atan2(-dy, dx) / Math.PI
          const seg = a * 15
          const joint = (seg - Math.floor(seg)) * ((d * Math.PI) / 15) < 1
          k = joint ? "4" : Math.floor(seg) === 7 ? "1" : Math.floor(seg) % 2 ? "2" : "3"
          if (d >= r + ring - 1 && !joint) k = "3"
        } else {
          const row = Math.floor((y - deck - 2) / 3)
          const off = row % 2 ? 3 : 0
          const joint = (y - deck - 2) % 3 === 2 || (x + off) % 7 === 0
          k = joint ? "3" : hash(Math.floor((x + off) / 7), row + 80) < 0.3 ? "1" : "2"
          if (x === cx - half || x === cx + half - 1) k = "4"
        }
        b.set(x, y, k)
      }
    }
    // the vault's shade inside the top of the arch
    for (let y = water - r; y < water; y++) {
      for (let x = cx - r; x < cx + r; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - water)
        if (d < r && d >= r - 2) b.set(x, y, d >= r - 1 ? "5" : "4")
      }
    }
    dressed(b, [cx - half - 1, 120, half * 2 + 2, water - 120])
    // the reflection: rows flipped about the water line, paler, broken every few rows and shifted a px on alternate rows
    for (let j = 0; j < 31; j++) {
      const y = water + j
      if (j % 4 === 3 || (j > 18 && j % 2 === 1)) continue
      const src = water - 1 - j
      const shift = j % 4 === 1 ? 1 : 0
      for (let x = cx - half - 1; x < cx + half + 1; x++) {
        const k = MIRROR[b.get(x, src)]
        if (k) b.set(x + shift, y, k)
      }
    }
  })

  // ---- the near left: a rock and its pine ----
  // the boulders: [middle x, top row, half width, seed]
  const ROCK = [[24, 156, 30, 81], [4, 168, 16, 83], [60, 170, 26, 82], [86, 192, 14, 84]]
  layer("rock", [0, 150, 96, 66], [10, 65], (b) => {
    // boulders back to front, each with a dark contour and strokes down from it, its wash paling toward its foot; moss dots on top
    const ridges = ROCK.map(([cx, top, half, seed]) => lobe(b, cx, top, half, 216, ["5", "4", "3", "2"], seed, 20, 0, "2", 2))
    // the boulder seen at a px, the frontmost
    const front = (x, y) => {
      for (let n = ROCK.length - 1; n >= 0; n--) {
        const r = ridges[n][x]
        if (r !== undefined && r < 216 && y >= r && Math.abs(x + 0.5 - ROCK[n][0]) < ROCK[n][2]) return n
      }
      return -1
    }
    ROCK.forEach(([cx, top, half, seed], n) => {
      const ry = 216 - top
      const on = (x, y) => front(Math.round(x), Math.round(y)) === n
      // its shaded right a wash darker, the edge broken by soft noise
      for (let y = top; y < 216; y++) {
        for (let x = Math.ceil(cx); x < cx + half; x++) {
          if (b.get(x, y) === "2" && on(x, y) && (x + 0.5 - cx) / half + (noise(x, y, 5, seed + 4) - 0.5) * 0.3 > 0.45) b.set(x, y, "3")
        }
      }
      // wrinkle strokes in bundles of two or three, running down its round like meridians from near its top
      const hw = (y) => half * Math.sqrt(Math.max(0, 1 - ((216 - y) / ry) ** 2))
      const NG = Math.round(half / 5)
      for (let g = 0; g < 2 * NG; g++) {
        const u0 = -0.8 + (1.6 * ((g % NG) + 0.5 + 0.6 * (hash(g, seed + 94) - 0.5))) / NG
        const y0 = top + 4 + Math.floor((g < NG ? 0 : ry * 0.35) + hash(g, seed + 95) * ry * 0.3)
        for (let s = 0; s < 2 + (hash(g, seed + 96) < 0.5 ? 1 : 0); s++) {
          const u = u0 + (s * 2.2) / half
          const long = 5 + Math.floor(hash(g * 3 + s, seed + 97) * 8)
          for (let y = y0 + s; y < y0 + s + long; y++) {
            const x = cx + u * hw(y) + u * 0.3 * (y - y0)
            if (!on(x, y)) continue
            const k = b.get(Math.round(x), y)
            b.set(x, y, k === "2" ? "3" : k === "3" ? "4" : k)
          }
        }
      }
      // crevices: dark cracks down from the top, bending out with the round, a lit edge on their left
      for (let i = 0; i < 3; i++) {
        const x0 = Math.round(cx + half * (-0.55 + 0.5 * i + 0.15 * (hash(n, i + 90) - 0.5)))
        if (ridges[n][x0] === undefined) continue
        const long = Math.round(ry * (0.35 + 0.25 * hash(n, i + 91)))
        for (let d = 2; d < long; d++) {
          const x = x0 + ((x0 - cx) / half) * 0.4 * d
          const y = ridges[n][x0] + d
          if (!on(x, y)) break
          b.set(x, y, d < long - 3 ? "5" : "4")
          if (on(x - 1, y) && d < long - 3) b.set(x - 1, y, "3")
        }
      }
      // moss in small clumps on its upper slopes
      for (let x = cx - half + 3, last = -9; x < cx + half - 3; x++) {
        const r = ridges[n][x]
        if (r === undefined || x - last < 6 || hash(x, seed + 92) > 0.3) continue
        last = x
        // dark dots sitting on its outline, and paler clumps lower on its lit side
        b.set(x, r - 1, "H")
        b.set(x + 1, r - 1, "i")
        b.set(x, r, "i")
        if (hash(x, seed + 98) < 0.5) b.set(x + 2, r, "H")
        const y = r + Math.round(ry * (0.3 + 0.2 * hash(x, seed + 93)))
        if (x > cx + half * 0.2 || !on(x, y) || !on(x + 2, y + 1) || b.get(x, y) !== "2") continue
        b.set(x, y, "h")
        b.set(x + 1, y, "G")
        b.set(x + 1, y + 1, "h")
        b.set(x + 2, y + 1, "H")
      }
    })
    for (let x = 0; x < 96; x++) {
      let y = 150
      while (y < H && b.get(x, y) === ".") y++
      if (y >= H) continue
      b.set(x, y, "4")
      if (hash(x, 84) < 0.18) {
        b.set(x, y - 1, "h")
        b.set(x + 1, y - 1, "H")
      }
    }
    // the waterline round its foot
    for (let x = 0; x < 98; x++) if (x % 5 !== 4) b.set(x, 210 + Math.round(Math.sin(x / 9)), "u")
  })
  // the pine: a crooked trunk out of the rock with scaled bark, boughs reaching over the water, flat pads of needles dark beneath
  const TRUNK = [[36, 163], [35, 148], [39, 137], [50, 128], [62, 122], [76, 119], [92, 118]]
  const BOUGHS = [[[40, 138], [28, 134], [16, 131]], [[52, 127], [52, 120], [46, 114]], [[64, 122], [70, 114]], [[80, 119], [94, 113], [104, 112]]]
  // pads: [middle x, middle y, half width, half height]
  const PADS = [[14, 130, 11, 5], [30, 124, 9, 4.5], [46, 112, 12, 5.5], [68, 111, 11, 5], [92, 110, 12, 5], [105, 117, 8, 4], [82, 122, 8, 4], [24, 139, 7, 3.6]]
  layer("pine", [0, 102, 118, 63], [36, 62], (b) => {
    for (let i = 0; i + 1 < TRUNK.length; i++) {
      const [ax, ay] = TRUNK[i]
      const [bx, by] = TRUNK[i + 1]
      const r = 2.6 - i * 0.3
      b.seg(ax, ay, bx, by, r, (x, y) => {
        // bark: scales as short dark arcs in rows, the lit left side one step lighter
        const along = (x * 0.7 + y * 1.3)
        const scale = ((Math.floor(along / 3) + Math.floor(x / 3)) % 2 === 0) && (along % 3) < 1
        const lit = (x - ax) - (y - ay) * 0.4 < -0.5
        return scale ? "x" : lit ? "w" : "W"
      })
    }
    for (const bough of BOUGHS) for (let i = 0; i + 1 < bough.length; i++) b.seg(...bough[i], ...bough[i + 1], 1, "W")
    for (const [cx, cy, rx, ry] of PADS) {
      // a clump of needles: a scalloped top lit on its left, dark beneath, needles fanning out from under its middle
      const fy = cy + ry * 1.6
      for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry); y++) {
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const u = (x + 0.5 - cx) / rx
          if (Math.abs(u) > 1) continue
          const top = cy - ry * Math.sqrt(1 - u * u) - Math.abs(Math.sin((x + 0.5 - cx) * 0.75 + cx)) * 1.3 + 0.7
          const bottom = cy + ry * 0.6 - Math.abs(u) * ry * 0.5
          if (y + 0.5 < top || y + 0.5 > bottom) continue
          const a = Math.atan2(y + 0.5 - fy, x + 0.5 - cx)
          const needle = (((a * 14) / Math.PI) % 1 + 1) % 1 < 0.3
          const v = (y + 0.5 - top) / (bottom - top)
          let k = v < 0.25 ? (u < 0.25 ? "G" : "h") : v < 0.72 ? "h" : v < 0.88 ? "H" : "i"
          if (needle && v >= 0.25) k = darker(k)
          b.set(x, y, k)
        }
      }
    }
  })

  // ---- the near right bank, the stone lantern ----
  const BANK = [276, 216, 282, 209, 292, 205, 310, 203, 330, 202, 350, 199, 368, 195, 384, 193, 384, 216]
  layer("bank", [276, 192, 108, 24], [10, 23], (b) => {
    // earth in dry strokes along the bank, darker toward its foot, and rocks set in it lit on top
    b.poly(BANK, (x, y) => {
      const v = (y - 196) / 22 + (noise(x, y * 4, 10, 91) - 0.5) * 0.55
      return v < 0.3 ? "2" : v < 0.66 ? "3" : "4"
    })
    for (const [x, y, rx, ry] of [[298, 210, 7, 3.5], [340, 206, 6, 3], [314, 214, 5, 2.5], [372, 208, 6, 3]]) {
      b.oval(x, y, rx, ry, (px, py) => (py + 0.5 < y - ry * 0.3 ? "1" : px > x + rx * 0.3 ? "4" : "2"))
    }
    // grass along its top, tufts, pebbles at the water's edge
    for (let x = 278; x < W; x++) {
      let y = 192
      while (y < H && b.get(x, y) === ".") y++
      if (y >= H) continue
      b.set(x, y, hash(x, 92) < 0.5 ? "h" : "G")
      b.set(x, y + 1, "H")
      if (hash(x, 93) < 0.12) {
        b.set(x - 1, y - 1, "h")
        b.set(x, y - 2, "G")
        b.set(x + 1, y - 1, "h")
      }
    }
  })
  // a stone lantern: plinth, shaft, platform, light box with its window, a roof with upturned corners and a jewel on top
  const LAMP = { cx: 326, foot: 205, window: [324, 182, 5, 5] }
  layer("lantern", [314, 170, 24, 36], [12, 35], (b) => {
    const { cx } = LAMP
    const slab = (y, half, keysTB) => keysTB.forEach((k, j) => b.rect(cx - half, y + j, half * 2 + 1, 1, (x) => (x === cx - half ? "1" : x === cx + half ? darker(k) : k)))
    slab(203, 7, ["1", "2", "3"])
    slab(200, 5, ["1", "2", "2"])
    b.rect(cx - 2, 190, 5, 10, (x, y) => (y === 194 ? "3" : x === cx - 2 ? "1" : x === cx + 2 ? "3" : "2"))
    slab(188, 6, ["1", "3"])
    b.rect(cx - 5, 181, 11, 7, (x, y) => (x === cx - 5 ? "1" : x === cx + 5 ? "3" : y === 181 || y === 187 ? "3" : "2"))
    b.rect(...LAMP.window, "x")
    // the roof
    b.rect(cx - 9, 180, 19, 1, "4")
    b.rect(cx - 7, 179, 15, 1, (x) => (x < cx - 2 ? "2" : "3"))
    b.rect(cx - 5, 178, 11, 1, (x) => (x < cx - 1 ? "2" : "3"))
    b.rect(cx - 3, 177, 7, 1, (x) => (x < cx ? "1" : "3"))
    b.set(cx - 10, 179, "4")
    b.set(cx + 10, 179, "4")
    b.set(cx - 11, 178, "3")
    b.set(cx + 11, 178, "3")
    // the jewel on a neck
    b.rect(cx - 1, 175, 3, 2, "3")
    b.oval(cx + 0.5, 173, 2.5, 2.5, (x) => (x < cx ? "1" : x === cx ? "2" : "3"))
    dressed(b, [314, 170, 24, 36])
    // moss on the plinth
    for (const x of [cx - 6, cx - 5, cx + 4]) b.set(x, 202, "h")
    b.set(cx - 5, 201, "H")
  })
  // the flame in the lantern's window: [state, ms] going round in 3000 ms; a state is how tall it stands and which way it leans
  const FLAME = [[1, 280], [2, 200], [1, 240], [0, 160], [1, 320], [2, 240], [3, 120], [2, 280], [1, 360], [0, 240], [1, 280], [2, 280]]
  const FLAME_MS = FLAME.reduce((s, [, ms]) => s + ms, 0)
  const flameAt = (t) => {
    let u = t % FLAME_MS
    for (const [s, ms] of FLAME) {
      if (u < ms) return s
      u -= ms
    }
    return 1
  }
  moving("glow", LAMP.window, (b, t) => {
    const s = flameAt(t)
    const [x0, y0] = LAMP.window
    b.oval(x0 + 2.5, y0 + 3, 2.5, 2.2, "m")
    const lean = s === 3 ? 1 : 0
    b.set(x0 + 2, y0 + 4, "L")
    b.set(x0 + 2, y0 + 3, "l")
    b.set(x0 + 1, y0 + 4, "L")
    b.set(x0 + 3, y0 + 4, s ? "L" : "m")
    if (s >= 1) b.set(x0 + 2 + lean, y0 + 2, "L")
    if (s >= 2) b.set(x0 + 2 + lean, y0 + 1, s === 2 ? "L" : "m")
  }, flameAt)

  // a buffer's copy with the ink line on every clear px beside a drawn one
  const LINE = code("O")
  function outlined(a, w, h) {
    const out = a.slice()
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (a[i] !== DOT) continue
        if ((x > 0 && a[i - 1] !== DOT) || (x < w - 1 && a[i + 1] !== DOT) || (y > 0 && a[i - w] !== DOT) || (y < h - 1 && a[i + w] !== DOT)) out[i] = LINE
      }
    }
    return out
  }

  // ---- the boat ----
  // a sampan seen side on, bow to the left: its hull above the water line in strakes with a lit rail, a woven mat roof over the
  // middle, a coil of rope at the bow and a bucket at the stern; lined in ink so it reads with the ferryman
  const BOAT = { w: 82, h: 23, water: 21 }
  // the stern deck he stands on: its row and the column of his feet, in the boat's px
  const DECK = { y: 15, x: 66 }
  function drawBoat() {
    const b = keys(BOAT.w, BOAT.h)
    const sheer = (x) => (x < 15 ? 16 - 8 * ((15 - x) / 15) ** 1.8 : x < 68 ? 16 : 16 - 3 * ((x - 68) / 9))
    b.poly([1, 8, 4, 9, 9, 12, 15, 16, 68, 16, 77, 13, 78, 14, 76, 21, 9, 21, 5, 17, 2, 12], (x, y) => {
      const top = Math.round(sheer(x))
      // the rail with a rib head every 9 px, strakes with seams, the keel's ends lighter
      if (y <= top) return x % 9 === 4 ? "W" : "w"
      if (y === top + 1) return "W"
      if (y === 20) return x <= 9 || x >= 74 ? "W" : "x"
      return (y - top) % 3 === 2 ? "x" : "W"
    })
    // the bow post and the coil of rope
    b.rect(2, 7, 2, 3, "W")
    b.oval(12.5, 14.5, 3, 1.6, (x, y) => (y < 14 ? "y" : "Y"))
    b.set(12, 14, "z")
    // the mat roof: an arch of woven strips, a dark opening at its front
    for (let x = 24; x <= 50; x++) {
      const top = Math.round(4 + 8 * ((x + 0.5 - 37.5) / 13.5) ** 2)
      for (let y = top; y < 16; y++) {
        // hoops every 5 px, the mat woven in a twill
        let k = (x - 24) % 5 === 0 ? "Z" : (x + y) % 4 === 0 ? "z" : "Y"
        if (y === top && (x - 24) % 5) k = "y"
        if (y === 15) k = "Z"
        if (x <= 27 && y > top) k = x === 27 ? "Z" : "x"
        b.set(x, y, k)
      }
    }
    // the bucket behind his heels
    b.rect(71, 12, 4, 4, (x, y) => (y === 12 ? "w" : x === 71 ? "w" : "W"))
    // the outline all round and between parts left open inside
    b.a.set(outlined(b.a, BOAT.w, BOAT.h))
    return b
  }
  const BOAT_PX = drawBoat()
  sprite("boat", { w: BOAT.w, h: BOAT.h, pivot: [DECK.x, BOAT.water] }, (c) => c.grid(0, 0, BOAT_PX.rows()))
  // where the boat floats: its water line at rest; it dips a px while the blade pulls
  const BOAT_AT = [212, 192]
  const rockAt = (t) => {
    const u = ((t % STROKE) + STROKE) % STROKE
    return u >= 400 && u < 1000 ? 1 : 0
  }
  // the boat's reflection: its rows flipped under the water line, darker parts only, each row shifting a px along a wave
  const WAKE_BOX = [BOAT_AT[0] - DECK.x - 2, BOAT_AT[1] + 1, BOAT.w + 4, 12]
  const WAKE_KEY = { O: "u", x: "u", W: "t", Z: "t", z: "t", w: "s", Y: "s" }
  // its rows for each dip of the boat: [row, x, key, ...] in the boat's px
  const WAKE_ROWS = [0, 1].map((dip) => {
    const rows = []
    for (let j = 0; j < 11; j++) {
      if (j % 3 === 2) continue
      const row = [j]
      for (let x = 0; x < BOAT.w; x++) {
        const k = WAKE_KEY[BOAT_PX.get(x, BOAT.water - 1 - j + dip)]
        if (k && (j < 6 || (x + j) % 3)) row.push(x, k)
      }
      rows.push(row)
    }
    return rows
  })
  moving("wake", WAKE_BOX, (b, t) => {
    for (const [j, ...px] of WAKE_ROWS[rockAt(t)]) {
      const shift = [0, 1, 0, -1][Math.floor((t + j * 40) / 160) % 4]
      for (let i = 0; i < px.length; i += 2) b.set(BOAT_AT[0] - DECK.x + px[i] + shift, BOAT_AT[1] + 1 + j, px[i + 1])
    }
  })

  // ---- the ferryman ----
  // His canvas, with the column and row of his feet
  const FM = { w: 50, h: 50, fx: 39, fy: 37 }
  // the row where the oar meets the water beside the boat, a little nearer than the hull's water line, in scene px
  const OAR_WATER = BOAT_AT[1] + 4
  // the oar from his top hand to the blade's end, the blade's length, and where the lower hand holds it, in px
  const OAR = 38
  const BLADE = 6
  const GRIP = 6
  // His stroke, keys at ms of a stroke: [ms, lean of the shoulders (px, - ahead of him), knees bent (px), the oar's angle (degrees from
  // straight down, - ahead of him), the top hand's reach ahead of the shoulders (px, - ahead), the hands' lift (px)]. The blade goes in
  // at the catch, pulls back while he leans back and bends his knees, rises a px, lifts the blade out and swings it forward to the next catch.
  const STROKE_KEYS = [[0, -2, 0, -38, -3, 1], [PULL, -2, 0, -34, -3, 0], [LIFT - 100, 1, 1, -20, -2, 0], [LIFT - 20, 1, 0, -21, -2, 0],
    [LIFT + 100, 1, 0, -34, 1, 6], [BACK + 60, 0, 0, -43, -2, 2], [STROKE - 120, -2, 0, -50, -4, 2], [STROKE, -2, 0, -38, -3, 1]]
  const strokeAt = (u) => {
    u = ((u % STROKE) + STROKE) % STROKE
    let i = 0
    while (STROKE_KEYS[i + 1][0] <= u) i++
    const [a, b] = [STROKE_KEYS[i], STROKE_KEYS[i + 1]]
    const s = easeIO((u - a[0]) / (b[0] - a[0]))
    const [lean, knee, ang, reach, lift] = a.slice(1).map((v, j) => v + (b[j + 1] - v) * s)
    return { lean, knee, ang, reach, lift }
  }
  // his pose at u ms into a stroke, in whole px and degrees: lean and knees, the hat and hem's lean and knees a step later, the boat's
  // dip, the oar's angle, the top hand's reach and the hands' lift
  function poseAt(u) {
    const p = strokeAt(u)
    const q = strokeAt(u - 80)
    return { lean: Math.round(p.lean), knee: Math.round(p.knee), lag: Math.round(q.lean), lagKnee: Math.round(q.knee), dip: rockAt(u),
      ang: Math.round(p.ang), reach: Math.round(p.reach), lift: Math.round(p.lift) }
  }
  // the hands and the oar for a pose, in px from his feet: top hand, oar direction, lower hand, blade's end
  function handsOf({ lean, knee, ang, reach, lift }) {
    const ax = lean + reach
    const ay = -17 - lift + knee
    const ux = Math.sin((ang * Math.PI) / 180)
    const uy = Math.cos((ang * Math.PI) / 180)
    return { ax, ay, ux, uy, low: [Math.round(ax + GRIP * ux), Math.round(ay + GRIP * uy)], tip: [Math.round(ax + OAR * ux), Math.round(ay + OAR * uy)] }
  }
  // the row of the oar's water line in his canvas for a dip of the boat
  const wetRow = (dip) => FM.fy + OAR_WATER - (BOAT_AT[1] - BOAT.water + DECK.y - 1) - dip
  // He faces left: legs, jacket hem, straw cape, face and hat, the far arm, the oar, the near arm and the mittens, each lined in ink where
  // it crosses him; the oar is cut where it meets the water
  function drawFerryman(pose) {
    const N = FM.w * FM.h
    const b = keys(FM.w, FM.h)
    const owner = new Uint8Array(N)
    // the box round all he draws: [x0, y0, x1, y1]
    const fb = [FM.w, FM.h, -1, -1]
    const X = (x) => FM.fx + x
    const { lean, lag, knee, lagKnee, dip } = pose
    // rows of his feet, and of his body over the bent knees
    const Y = (y) => FM.fy + y
    const B = (y) => FM.fy + y + knee
    const part = (id, line, draw) => {
      const p = keys(FM.w, FM.h)
      draw(p)
      const pa = p.a
      const [x0, y0, x1, y1] = p.box
      fb[0] = Math.min(fb[0], x0)
      fb[1] = Math.min(fb[1], y0)
      fb[2] = Math.max(fb[2], x1)
      fb[3] = Math.max(fb[3], y1)
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * FM.w + x
          if (pa[i] === DOT || !line) continue
          for (const j of [i - 1, i + 1, i - FM.w, i + FM.w]) if (j >= 0 && j < N && pa[j] === DOT && b.a[j] !== DOT && owner[j] !== id) b.a[j] = LINE
        }
      }
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * FM.w + x
          if (pa[i] !== DOT) {
            b.a[i] = pa[i]
            owner[i] = id
          }
        }
      }
    }
    const { ax, ay, ux, uy, low } = handsOf(pose)
    const wet = wetRow(dip)
    // legs: trousers to the shin, bare shins, straw sandals; the far leg a shade darker; bent knees push the near knee forward
    part(1, false, (p) => {
      p.rect(X(1), B(-8), 2, 5 - knee, "N")
      p.set(X(3), Y(-4), "N")
      p.rect(X(1), Y(-3), 2, 3, "K")
      p.rect(X(1), Y(0), 3, 1, "Z")
      p.set(X(3), Y(0), "z")
      p.rect(X(-2), B(-8), 2, 5 - knee, "n")
      p.set(X(-3), Y(-4 - knee), "n")
      if (knee) p.set(X(-3), Y(-4), "n")
      p.rect(X(-2), Y(-3), 2, 3, "k")
      p.rect(X(-4), Y(0), 4, 1, "z")
      p.set(X(-4), Y(0), "Z")
    })
    // the jacket's hem under the cape
    part(2, false, (p) => p.rect(X(-3), B(-10), 7, 2, (x) => (x === X(-3) ? "N" : "M")))
    // the arms from the shoulder: two bones of 5 px, the elbow back and down; the far one behind him, the near one over the oar
    const sx = lean + 0.5
    const sy = -18 + knee
    const arm = (id, hand, k) => part(id, true, (p) => {
      const dx = hand[0] - sx
      const dy = hand[1] - sy
      const d = Math.min(Math.hypot(dx, dy), 9.8)
      const a0 = Math.atan2(dy, dx)
      const bend = Math.acos(clamp(d / 10, -1, 1))
      const e1 = [sx + 5 * Math.cos(a0 + bend), sy + 5 * Math.sin(a0 + bend)]
      const e2 = [sx + 5 * Math.cos(a0 - bend), sy + 5 * Math.sin(a0 - bend)]
      const e = e1[0] > e2[0] ? e1 : e2
      p.seg(X(sx), Y(sy), X(e[0]), Y(e[1]), 0.8, k)
      p.seg(X(e[0]), Y(e[1]), X(hand[0]), Y(hand[1]), 0.8, k)
    })
    arm(6, [ax, ay], "M")
    // the straw cape: shoulders to a fringed hem that trails the lean and the knees, strands of straw lit on the left
    part(3, false, (p) => {
      const hem = lag - lean
      const L = (x) => X(x + lean)
      const H = (y) => FM.fy + y + lagKnee
      p.poly([L(-2.5), B(-20), L(3.5), B(-20), L(4.5), B(-17), X(5.5 + lag * 0.5 - hem), H(-10), X(-4.5 + lag * 0.5 - hem), H(-10), L(-3.5), B(-17)], (x, y) => {
        if (y <= B(-19)) return "Y"
        if (x <= L(-3) + (y > B(-15) ? -1 : 0)) return "Y"
        // strands of straw down to uneven ends
        return (x - L(0)) % 2 === 0 && y < H(-11) - Math.floor(hash(x - L(0), 5) * 4) ? "Z" : "z"
      })
      for (let x = X(-4 + Math.round(lag * 0.5) - hem); x <= X(5 + Math.round(lag * 0.5) - hem); x += 2) p.set(x, H(-10), "Z")
    })
    // the face under the brim: skin, an eye, the back of the head
    part(4, false, (p) => {
      p.rect(X(lean - 3), B(-24), 3, 4, "k")
      p.rect(X(lean - 2), B(-21), 2, 1, "K")
      p.rect(X(lean), B(-24), 2, 4, "x")
      p.set(X(lean - 2), B(-23), "O")
      p.set(X(lean - 4), B(-23), "k")
    })
    // the conical straw hat, a step behind the head: lit on its left, ribs to the point, a dark brim edge
    part(5, true, (p) => {
      const ROWS = [[-31, -1, 0], [-30, -2, 1], [-29, -3, 2], [-28, -4, 3], [-27, -5, 4], [-26, -7, 6], [-25, -8, 7]]
      for (const [y, l, r] of ROWS) {
        for (let x = l; x <= r; x++) {
          let k = x < (l + r) / 2 - 1 ? "y" : x >= r - (y > -27 ? 1 : 0) ? "z" : "Y"
          if (y > -30 && (x === Math.round((l * 2) / 3) || x === Math.round((r * 2) / 3))) k = "z"
          if (y === -25) k = x === l || x === r ? "Z" : "z"
          p.set(X(x + lag), Y(y + lagKnee), k)
        }
      }
    })
    part(7, false, (p) => {
      // the shaft two px wide from the top hand to the blade, the blade a darker flat paddle widening to a cut end; above the water
      // only
      const q = withShapes({ set: (x, y, k) => (Math.round(y) < wet ? p.set(x, y, k) : null) })
      const at = (l, o) => [X(ax + l * ux - o * uy) + 0.5, Y(ay + l * uy + o * ux) + 0.5]
      const [hx, hy] = at(0, 0)
      const [bx, by] = at(OAR - BLADE + 1, 0)
      q.line(hx - 0.5, hy - 0.5, bx - 0.5, by - 0.5, "w")
      q.line(hx + 0.5, hy - 0.5, bx + 0.5, by - 0.5, "w")
      q.poly([...at(OAR - BLADE, -1.1), ...at(OAR - BLADE, 1.1), ...at(OAR - 1, 1.6), ...at(OAR, 0.6), ...at(OAR, -0.6), ...at(OAR - 1, -1.6)], "W")
      // where it goes under, a flat dark line on the water rather than a rounded end
      for (let x = 0; x < FM.w; x++) {
        if (p.get(x, wet - 1) === ".") continue
        for (const dx of [-1, 0, 1]) if (p.get(x + dx, wet - 1) === ".") p.set(x + dx, wet, "O")
        p.set(x, wet, "O")
      }
    })
    arm(8, low, "N")
    part(9, true, (p) => {
      for (const [hx, hy] of [[ax, ay], low]) p.rect(X(hx), Y(hy), 2, 2, (x, y) => (y === Y(hy) + 1 && x === X(hx) + 1 ? "K" : "k"))
    })
    // the outer line all round; line px with no colour round them go; clear px shut inside him are lined too; all within 1 px of him
    const a = b.a
    const [X0, Y0, X1, Y1] = [Math.max(0, fb[0] - 1), Math.max(0, fb[1] - 1), Math.min(FM.w - 1, fb[2] + 1), Math.min(FM.h - 1, fb[3] + 1)]
    const out = a.slice()
    for (let y = Y0; y <= Y1; y++) {
      for (let x = X0; x <= X1; x++) {
        const i = y * FM.w + x
        if (a[i] === DOT && ((x > 0 && a[i - 1] !== DOT) || (x < FM.w - 1 && a[i + 1] !== DOT) || (y > 0 && a[i - FM.w] !== DOT) || (y < FM.h - 1 && a[i + FM.w] !== DOT))) out[i] = LINE
      }
    }
    a.set(out)
    const colour = (i) => i >= 0 && i < N && a[i] !== DOT && a[i] !== LINE
    for (let y = Y0; y <= Y1; y++) {
      for (let x = X0; x <= X1; x++) {
        const i = y * FM.w + x
        if (a[i] !== LINE) continue
        if (!colour(i - 1) && !colour(i + 1) && !colour(i - FM.w) && !colour(i + FM.w) && !colour(i - FM.w - 1) && !colour(i - FM.w + 1) && !colour(i + FM.w - 1) && !colour(i + FM.w + 1)) a[i] = DOT
      }
    }
    const outside = new Uint8Array(N)
    const stack = []
    for (let x = X0; x <= X1; x++) stack.push(x, Y0, x, Y1)
    for (let y = Y0; y <= Y1; y++) stack.push(X0, y, X1, y)
    while (stack.length) {
      const y = stack.pop()
      const x = stack.pop()
      if (x < X0 || y < Y0 || x > X1 || y > Y1 || outside[y * FM.w + x] || a[y * FM.w + x] !== DOT) continue
      outside[y * FM.w + x] = 1
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1)
    }
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (a[y * FM.w + x] === DOT && !outside[y * FM.w + x]) a[y * FM.w + x] = LINE
    return b.rows()
  }
  // his frames: a pose every 40 ms of one stroke, a run of the same pose joined into one frame, each drawn when the anim is built; with
  // the blade's end and where the oar meets the water (its column, or null when the blade is out), in his canvas
  const FM_FRAMES = []
  for (let u = 0; u < STROKE; u += 40) {
    const pose = poseAt(u)
    const key = JSON.stringify(pose)
    const last = FM_FRAMES[FM_FRAMES.length - 1]
    if (last && last.key === key) last.ms += 40
    else {
      const { ax, ay, ux, uy, tip } = handsOf(pose)
      const wet = wetRow(pose.dip) - FM.fy
      const under = tip[1] >= wet
      FM_FRAMES.push({ pose, key, ms: 40, at: u, blade: [FM.fx + tip[0], FM.fy + tip[1]], entry: under ? FM.fx + Math.round(ax + ((wet - ay) / uy) * ux) : null })
    }
  }
  anim("ferryman", { w: FM.w, h: FM.h, pivot: [FM.fx, FM.fy], loop: true, figure: true, points: { blade: FM_FRAMES.map((f) => f.blade) } },
    ...FM_FRAMES.map((f) => frame({ ms: f.ms }, (c) => c.grid(0, 0, drawFerryman(f.pose)))))
  // where he stands at rest: his feet on the stern deck
  const FERRY = [BOAT_AT[0], BOAT_AT[1] - BOAT.water + DECK.y - 1]
  // the blade's end in the scene at t ms, and the column where the oar meets the water (null when the blade is out)
  const bladeAt = (t) => {
    const u = ((t % STROKE) + STROKE) % STROKE
    const f = FM_FRAMES.findLast((g) => g.at <= u)
    const y = FERRY[1] + rockAt(t) - FM.fy + f.blade[1]
    return [FERRY[0] - FM.fx + f.blade[0], y, f.entry === null ? null : FERRY[0] - FM.fx + f.entry]
  }

  // ---- mist ----
  // Ribbons of mist: paper over what is behind, a lighter rim on their tops. Bumps of a whole number of rounds in `round` px drift right
  // a px every `every` ms over a shape that stays put (round * every divides the loop): [top row, thickness, round, seed]
  const MIST_FAR = [[84, 12, 50, 1], [98, 9, 50, 2], [76, 6, 25, 3]]
  const MIST_LOW = [[120, 14, 50, 4], [136, 10, 50, 5], [114, 7, 25, 6]]
  function mistBand(ribbons, every, [, by, bw, bh], gust) {
    // each ribbon's still shape by column and its bumps by place in its round, worked out once
    const prep = ribbons.map(([row, thick, round, seed]) => {
      const ph = hash(seed, 9) * TAU
      const top = []
      const th = []
      for (let x = 0; x < W; x++) {
        top.push(row + (noise(x, 0, 38, seed) - 0.5) * 10)
        th.push(thick * (noise(x, 5, 30, seed + 20) * 1.8 - 0.35))
      }
      const up = []
      const wide = []
      for (let s = 0; s < round; s++) {
        up.push(1.6 * Math.sin((TAU * s) / round + ph) + 0.9 * Math.sin((TAU * 2 * s) / round + ph * 2))
        wide.push(0.6 * Math.sin((TAU * s) / round + ph + 1))
      }
      return { round, top, th, up, wide }
    })
    const [RIM, BODY] = [code("P"), code("p")]
    // drawn straight into the buffer of its box, which spans the scene's width
    return (b, t, a) => {
      const step = Math.floor(t / every)
      const blow = gust && windy(0, W, t)
      for (const { round, top, th, up, wide } of prep) {
        const shift = step % round
        for (let x = 0; x < W; x++) {
          const s = (x - shift + round * 9) % round
          const g = blow ? gustAt(x, t) : 0
          const y0 = Math.round(top[x] + up[s] - 2 * g)
          const n = Math.round(th[x] + wide[s] + g)
          if (n < 2) continue
          for (let j = Math.max(0, by - y0); j < n && y0 + j < by + bh; j++) a[(y0 + j - by) * bw + x] = j === 0 ? RIM : BODY
        }
      }
    }
  }
  // the far band lifts and swells where the wind's stroke passes over it
  const [FAR_BOX, LOW_BOX] = [[0, 70, W, 40], [0, 108, W, 44]]
  moving("mist_far", FAR_BOX, mistBand(MIST_FAR, 120, FAR_BOX, true), (t) => (windy(0, W, t) ? `w${t}` : Math.floor(t / 120)))
  moving("mist_low", LOW_BOX, mistBand(MIST_LOW, 120, LOW_BOX), (t) => Math.floor(t / 120))

  // ---- the waterfall ----
  // white water running down 2 px a frame, its pattern a whole number of times in 30 rows: a body that narrows and swells down the fall,
  // edges that bulge as the water runs, grey and blue-green streaks, a shaded right side, a rounded lip; spray, foam puffs and spreading
  // rings at its foot
  const FALL_P = 30
  const FALL_BOX = [120, 58, 26, 95]
  const FOAM_BOX = [108, 138, 50, 22]
  // the body's middle and half width at each row, uneven down the fall
  const FALL_MID = []
  const FALL_HALF = []
  for (let y = FALL.lip; y < FALL.foot; y++) {
    const [l, r] = fallSides(y)
    const u = span(y, FALL.lip, FALL.foot)
    FALL_MID[y] = (l + r + 1) / 2
    FALL_HALF[y] = 2.8 + 5.4 * u ** 1.3 + 1.2 * Math.sin(y / 6.5) * u + (noise(0, y, 9, 42) - 0.5) * 1.6
  }
  // how far each edge bulges out at each place in the pattern, 0 to 2 px
  const BULGE = [0, 1].map((side) => Array.from({ length: FALL_P }, (_, j) => Math.max(0, Math.round(1.1 * Math.sin((TAU * j) / FALL_P + side * 2.1) + 0.9 * Math.sin((TAU * 2 * j) / FALL_P + side * 4.4 + 1)))))
  // the stream at each of its 15 places in its round, drawn when first asked
  const STREAM = []
  const streamAt = (n) => (STREAM[n] ??= stampOf(FALL_BOX, (b) => {
    for (let y = FALL.lip; y < FALL.foot; y++) {
      const j = (((y - 2 * n) % FALL_P) + FALL_P) % FALL_P
      const grow = Math.min(1, (y - FALL.lip) / 20)
      const l = Math.round(FALL_MID[y] - FALL_HALF[y] - BULGE[0][j] * grow)
      const r = Math.round(FALL_MID[y] + FALL_HALF[y] + BULGE[1][(j + 11) % FALL_P] * grow) - 1
      for (let x = l; x <= r; x++) {
        const v = Math.sin((TAU * j) / FALL_P + x * 2.3) + 0.6 * Math.sin((TAU * 2 * j) / FALL_P + x * 1.1 + 1) + 0.35 * Math.sin((TAU * 3 * j) / FALL_P + x * 0.7)
        let k = v > 1.25 ? "t" : v > 0.75 ? "1" : v < -1.15 ? "p" : "P"
        if (x === r - 1 && k === "P") k = "1"
        if (x === l || x === r) k = v > 0.4 ? "3" : "2"
        if (y < FALL.lip + 3) k = x === l || x === r ? "1" : y === FALL.lip + 2 ? "1" : "P"
        b.set(x, y, k)
      }
    }
  }))
  // spray at the foot: drops flung out to each side and falling back: [side, px out, px up, ms a round, ms in]
  const SPRAY = [[-1, 12, 7, 600, 0], [1, 11, 8, 750, 200], [-1, 8, 5, 500, 320], [1, 14, 6, 1000, 80], [-1, 15, 9, 1200, 440], [1, 7, 4, 480, 160],
    [-1, 5, 6, 600, 520], [1, 9, 9, 1000, 600], [-1, 10, 3, 400, 120], [1, 4, 5, 750, 360]]
  // foam puffs at the foot: [px from the middle, ms a round, ms in]; rings: [ms in], each 1500 ms
  const PUFFS = [[-5, 750, 0], [3, 750, 240], [-1, 750, 480], [6, 1000, 120], [-7, 1000, 600], [1, 600, 280]]
  const RINGS = [0, 760]
  // the stream goes round its 15 places in 600 ms
  moving("falls", FALL_BOX, (b, t, a) => stamp(a, streamAt(Math.round(t / 40) % 15)), null, 600)
  moving("foam", FOAM_BOX, (b, t) => {
    // rings spreading on the water from the foot, their back halves under the foam
    const mid = (FALL.bottom[0] + FALL.bottom[1]) / 2 + 0.5
    for (const ms of RINGS) {
      const u = ((t + ms) % 1500) / 1500
      const rx = 9 + 14 * u
      const ry = rx / 5
      const k = u < 0.6 ? "u" : "t"
      for (let d = 0; d < 180; d += 2) {
        if ((d / 2) % 6 >= (u < 0.7 ? 5 : 3)) continue
        b.set(mid + rx * Math.cos((d * Math.PI) / 180), FALL.foot + 1 + ry * Math.sin((d * Math.PI) / 180), k)
      }
    }
    // foam: white puffs that rise and swell, then thin away
    for (const [dx, round, ms] of PUFFS) {
      const u = ((t + ms) % round) / round
      const r = 1.6 + 2.2 * Math.sin(Math.PI * Math.min(1, u * 1.3))
      const cy = FALL.foot - 1 - Math.round(4 * u)
      b.oval(mid + dx, cy, r * 1.3, r, (x, y) => (y + 0.5 > cy + r * 0.45 ? "1" : "P"))
    }
    b.oval(mid, FALL.foot, 9, 2.4, (x, y) => (y >= FALL.foot + 1 ? null : "P"))
    // spray: each drop a light px with a grey one under it while it rises, grey alone as it falls
    for (const [side, out, up, round, ms] of SPRAY) {
      const u = ((t + ms) % round) / round
      const x = Math.round(mid + side * (3 + out * u))
      const y = Math.round(FALL.foot - 1 - 4 * up * u * (1 - u))
      b.set(x, y, u < 0.5 ? "P" : "t")
      if (u < 0.5) b.set(x, y + 1, "t")
    }
  })

  // ---- ripples ----
  // ripples come and go on the water: a dark dash that grows and shrinks with a light one over it, drifting a px with the wind;
  // [x, y, longest, ms a round, ms in]
  const RIPPLES = []
  {
    const r = rng(23)
    for (let n = 0; RIPPLES.length < 34 && n < 400; n++) {
      const x = 96 + Math.floor(r() * 234)
      const y = 158 + Math.floor(r() * 44)
      const round = [1500, 2000, 3000][Math.floor(r() * 3)]
      if (x > 136 && x < 226 && y > 176 && y < 206) continue
      if (x > 276 && y > 198) continue
      if (x < 100 && y > 196) continue
      if (RIPPLES.some(([px, py]) => Math.abs(px - x) < 16 && Math.abs(py - y) < 5)) continue
      RIPPLES.push([x, y, 6 + Math.floor(r() * 9), round, Math.floor(r() * round / 40) * 40])
    }
  }
  // drawn straight into the box's buffer, clipped at its sides
  const RIPPLE_BOX = [90, 156, 252, 47]
  const [RIP_T, RIP_U, RIP_P] = ["t", "u", "P"].map(code)
  moving("ripples", RIPPLE_BOX, (b, t, a) => {
    const [bx, by, bw] = RIPPLE_BOX
    for (const [x, y, long, round, ms] of RIPPLES) {
      const u = ((t + ms) % round) / round
      if (u >= 0.8) continue
      const v = u / 0.8
      const half = Math.round((long / 2) * Math.sin(Math.PI * v))
      if (half < 1) continue
      const cx = x + Math.round(2 * v) - bx
      for (let dx = Math.max(-half, -cx); dx <= half; dx++) a[(y - by) * bw + cx + dx] = Math.abs(dx) > half * 0.6 ? RIP_T : RIP_U
      if (half > 2) for (let dx = Math.max(-half + 2, -cx - 1); dx <= half - 2; dx++) a[(y - 1 - by) * bw + cx + dx + 1] = RIP_P
    }
  })

  // ---- birds ----
  // a flock crossing right to left once a loop, a little up and down, each flapping in five drawings: [px behind the lead, px down, ms in]
  const FLOCK = [[0, 0, 0], [9, -4, 160], [11, 5, 320], [20, -7, 80], [23, 8, 240], [31, -2, 400], [36, 10, 120]]
  // wings up, rising, level, down, level: 600 ms a beat, ten beats a loop
  const WINGS = [["x...x", ".x.x.", "..x.."], ["x...x", ".xxx."], ["xx.xx", "..x.."], [".xxx.", "x.x.x"], ["xx.xx", "..x.."]]
  // the flock's canvas follows its lead across the sky
  const flockX = (t) => Math.round(404 - (t * 456) / LOOP) - 2
  const flockY = (t) => 28 + Math.round(5 * Math.sin((TAU * t) / LOOP))
  moving("birds", [0, 0, 44, 24], (b, t) => {
    for (const [behind, down, ms] of FLOCK) {
      const rows = WINGS[Math.floor((t + ms) / 120) % 5]
      rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "x") b.set(behind + i, down + 9 + j, i === 2 ? "6" : "5") }))
    }
  }, null, 600)

  // ---- bamboo ----
  // stalks in jointed segments, front ones darker, twigs at some joints and fans of narrow leaves that sway with the wind; the stalks' tops
  // lean with them: [x at the foot, foot row, top row, width, shade 0 back to 2 front, lean px at the top]
  const STALKS = [[355, 199, 74, 2, 0, -1], [360, 198, 60, 3, 1, 1], [365, 197, 54, 3, 2, 0], [371, 198, 66, 2, 0, 2], [377, 196, 58, 3, 2, -1], [382, 195, 62, 2, 1, 1]]
  // the times the bamboo sways at, so that its fans move in a few groups
  const PHASES = [0, 160, 320, 480, 640]
  const STALK_KEYS = [["g", "G", "h"], ["G", "h", "H"], ["h", "H", "i"]]
  // leaf fans: [stalk, row, side -1 left or 1 right, leaves, ms in]
  const FANS = []
  STALKS.forEach(([, foot, top], i) => {
    for (let y = top + 2, n = 0; y < foot - 66; y += 9 + Math.floor(hash(i, y) * 6), n++) FANS.push([i, y, n % 2 ? 1 : -1, 4 + Math.floor(hash(y, i) * 3), PHASES[Math.floor(hash(i * 7, n) * 5)]])
  })
  // a stalk's x at row y with its tip bent `bend` px further over, the bend growing from its fixed foot toward its tip
  const stalkX = (s, y, bend = 0) => {
    const [x0, foot, top, , , lean] = STALKS[s]
    return x0 + Math.round((lean + bend) * span(foot - y, 0, foot - top) ** 2)
  }
  // a stalk's bend at t ms, in px at its tip: 0 to 2 evenly and back, 2 more as the gust passes; a fan's leaves' swing at their tips, 0 to
  // 2 in quarter px (in the gust a fan goes over with its stalk)
  const bendOf = (s, t) => 2 * tri(t, 3000, PHASES[s % 5]) + 2 * gustAt(STALKS[s][0], t)
  const swingOf = (f, t) => Math.round(8 * tri(t, 3000, FANS[f][4])) / 4
  const BAMBOO_BOX = [340, 50, 44, 152]
  // a stalk drawn at a bend, straight into the bamboo's buffer
  const STALK_CODES = STALK_KEYS.map((ks) => ks.map(code))
  // each stalk's bend by row from its foot, 0 to 1
  const STALK_BEND = STALKS.map(([, foot, top]) => Array.from({ length: foot - top + 1 }, (_, i) => span(i, 0, foot - top) ** 2))
  const drawStalk = (a, s, bend) => {
    const [x0, foot, top, wide, shade, lean] = STALKS[s]
    const [lit, body, node] = STALK_CODES[shade]
    const [bx, by, bw] = BAMBOO_BOX
    const q = STALK_BEND[s]
    const put = (x, y, v) => {
      if (x >= bx && x < bx + bw) a[(y - by) * bw + x - bx] = v
    }
    for (let y = top; y <= foot; y++) {
      const x = x0 + Math.round((lean + bend) * q[foot - y])
      const j = (foot - y) % 16
      for (let i = 0; i < wide; i++) put(x + i, y, j === 0 ? node : j === 1 || i === 0 ? lit : body)
      if (j === 0) {
        put(x - 1, y, node)
        put(x + wide, y, node)
      }
    }
  }
  // a fan's twig and leaves by its side, leaves, shade and swing at the tips (quarter px), from the twig's foot: [dx, dy, key, ...], drawn
  // when first asked
  const FAN_PX = {}
  const fanAt = (side, n, shade, swing) => (FAN_PX[`${side} ${n} ${shade} ${swing}`] ??= ((box) => {
    const list = []
    const inner = stampOf(box, (b) => drawFan(b, 20, 4, side, n, shade, swing))
    for (let i = 0; i < inner.length; i += 2) list.push((inner[i] % box[2]) - 20, Math.floor(inner[i] / box[2]) - 4, inner[i + 1])
    return list
  })([0, 0, 42, 17]))
  // a twig out and up from (bx, y), then leaves fanning down from its end
  const drawFan = (b, bx, y, side, n, shade, swing) => {
    const k = STALK_KEYS[shade][1]
    const dark = STALK_KEYS[shade][2]
    const ex = bx + side * 4
    const ey = y - 3
    b.line(bx, y, ex, ey, dark)
    for (let i = 0; i < n; i++) {
      const a = ((side > 0 ? 10 : 170) + side * (i * 18 - 6)) * (Math.PI / 180)
      const long = 9 + (i % 3)
      const tx = ex + Math.cos(a) * long + swing * (side > 0 ? 1 : 0.5)
      const ty = ey + Math.sin(a) * long + 2
      const nx = -Math.sin(a)
      const ny = Math.cos(a)
      b.poly([ex, ey + 0.5, ex + Math.cos(a) * long * 0.35 + nx * 1.5, ey + Math.sin(a) * long * 0.35 + ny * 1.5 + 0.5, tx, ty + 0.5,
        ex + Math.cos(a) * long * 0.35 - nx * 0.8, ey + Math.sin(a) * long * 0.35 - ny * 0.8 + 0.5], i % 2 ? dark : k)
    }
  }
  // the stalks bend by rows; each fan goes with its stalk's row as bent. Out of the gust it sways in 3000 ms, so a beat drawn once is
  // copied when it comes round again
  const BAMBOO_CALM = {}
  moving("bamboo", BAMBOO_BOX, (b, t, a) => {
    const tb = beat(340, W, t)
    const calm = STALKS.every((st) => gustAt(st[0], tb) === 0)
    if (calm && BAMBOO_CALM[tb % 3000]) return void a.set(BAMBOO_CALM[tb % 3000])
    const bw = BAMBOO_BOX[2]
    STALKS.forEach((_, s) => drawStalk(a, s, bendOf(s, tb)))
    FANS.forEach(([s, y, side, n], f) => {
      const [, , , wide, shade] = STALKS[s]
      const list = fanAt(side, n, shade, swingOf(f, tb))
      const x0 = stalkX(s, y, bendOf(s, tb)) + (side > 0 ? wide : -1) - BAMBOO_BOX[0]
      const row = (y - BAMBOO_BOX[1]) * bw + x0
      for (let i = 0; i < list.length; i += 3) if (x0 + list[i] >= 0 && x0 + list[i] < bw) a[row + list[i + 1] * bw + list[i]] = list[i + 2]
    })
    if (calm) BAMBOO_CALM[tb % 3000] = a.slice()
  }, (t) => beat(340, W, t))

  // ---- reeds ----
  // clumps of reeds at the shores: a curved stalk with a feathered plume that nods with the wind, blades from the foot, a ripple
  // where each stands in the water: [x at the foot, foot row, height, lean px, ms in]
  const REEDS = [[86, 206, 24, 3, 0], [90, 209, 30, 4, 240], [95, 207, 20, 2, 120], [99, 211, 27, 5, 360], [104, 210, 18, 3, 0], [110, 213, 22, 4, 240],
    [283, 208, 22, 3, 120], [288, 210, 28, 4, 360], [293, 207, 19, 2, 240], [299, 211, 25, 4, 0], [304, 209, 17, 2, 120]]
  // the two clumps' boxes: [x, y, w, h]
  const REED_BOXES = [[76, 176, 46, 40], [276, 180, 40, 36]]
  const boxOfReed = (r) => REED_BOXES[REEDS[r][0] < 200 ? 0 : 1]
  // a reed's nod at t ms, in px at its plume: 0 to 2 evenly and back, 2 more as the gust passes; the stalk bends by rows toward it
  const nodOf = (r, t) => Math.round(8 * tri(t, 2000, REEDS[r][4]) + 8 * gustAt(REEDS[r][0], t)) / 4
  // each reed at each nod, as a stamp on its clump's box drawn when first asked
  const REED_PX = []
  const reedAt = (r, nod) => ((REED_PX[r] ??= {})[nod] ??= ((box) => {
    const [ox, oy, ow, oh] = boxOfReed(r)
    const list = []
    const inner = stampOf(box, (b) => drawReed(b, r, nod))
    for (let i = 0; i < inner.length; i += 2) {
      const x = box[0] + (inner[i] % box[2]) - ox
      const y = box[1] + Math.floor(inner[i] / box[2]) - oy
      if (x >= 0 && y >= 0 && x < ow && y < oh) list.push(y * ow + x, inner[i + 1])
    }
    return list
  })([REEDS[r][0] - 9, REEDS[r][1] - REEDS[r][2] - 5, 23, REEDS[r][2] + 7]))
  // a reed drawn at a nod
  const drawReed = (b, r, nod) => {
    const [x0, foot, tall, lean] = REEDS[r]
    const tx = x0 + lean + nod
    const ty = foot - tall
    // the stalk: a curve from the foot to the plume
    let px = x0
    let py = foot
    for (let i = 1; i <= tall; i++) {
      const u = i / tall
      const x = Math.round(x0 + (tx - x0) * u * u)
      const y = Math.round(foot - tall * u)
      b.line(px, py, x, y, u > 0.7 ? "z" : "Z")
      px = x
      py = y
    }
    // the plume: a feathered head bent toward the wind
    for (let j = 0; j < 5; j++) {
      b.set(tx + Math.round(j * 0.4), ty - j, "y")
      b.set(tx + 1 + Math.round(j * 0.4), ty - j, "Y")
    }
    // two blades from the foot, curving out
    for (const side of [-1, 1]) {
      let qx = x0
      let qy = foot - 1
      for (let i = 1; i <= 9; i++) {
        const x = Math.round(x0 + side * (i * 0.45) ** 1.5 + (i > 6 && side > 0 ? nod * 0.5 : 0))
        const y = foot - 1 - i
        b.line(qx, qy, x, y, i < 5 ? "H" : "h")
        qx = x
        qy = y
      }
    }
    b.rect(x0 - 1, foot + 1, 3, 1, "u")
  }
  REED_BOXES.forEach((box, side) => {
    const mine = REEDS.map((_, r) => r).filter((r) => boxOfReed(r) === box)
    const tb = (t) => beat(box[0], box[0] + box[2], t)
    moving(side ? "reeds_r" : "reeds_l", box, (b, t, a) => mine.forEach((r) => stamp(a, reedAt(r, nodOf(r, tb(t))))), tb)
  })

  // ---- the ink peak ----
  // A tall peak painted into the mist right of the waterfall by ink bleeding out over the paper: dark wet blots dropped first, the ink
  // running out from them unevenly, slower going up, each px darkening a step every 70 ms to its strength, so washes spread in steps and
  // the ridge darkens as the ink reaches it; its reflection on the water bleeds in with it; at the end mist rolls over it from the left
  // and both pale away under it a step every 80 ms
  const INK_BOX = [150, 38, 190, 112]
  // the lobes, far to near: [middle x, top row, half width, seed, wash depth px]
  const INK_LOBES = [[292, 72, 42, 61, 30], [214, 46, 58, 62, 40], [252, 106, 24, 64, 20]]
  // the blots: [x, y, radius px, ms dropped]
  const INK_BLOTS = [[214, 53, 4, 480], [205, 52, 3, 560], [223, 53, 3, 620], [292, 80, 3.5, 680], [199, 58, 3.5, 700], [229, 58, 3.5, 760],
    [276, 95, 3, 800], [308, 99, 3, 860], [252, 113, 3, 900]]
  // how far the first blot's ridge line runs each way along the ridge, px
  const INK_RIDGE = 16
  // two pines, rows of ink keys; the pines, their feet on a ridge: [x, ms dabbed, drawing]
  const INK_PINE = [["..6..", ".666.", "..5..", "6656.", "..5..", ".6566", "..5.."], ["..6..", "..66.", ".656.", "..5.6", "66566", "..5.."]]
  const INK_PINES = [[199, 1100, 0], [207, 1160, 1], [227, 1220, 1], [281, 1280, 0], [301, 1340, 1]]
  // ink keys and the wash keys by strength, 1 the palest
  const INK_KEYS = [" 123456", " abcde"].map((r) => [...r].map((k) => code(k)))
  // The changes to the box's px in each 40 ms step of the loop, [index, key code, ...]: each px's strength (0 none), its keys, the step it
  // starts at, when ink reaches it and when mist covers it give them; worked out when first drawn
  let INK
  const inkOf = () => {
    const [bx, by, bw, bh] = INK_BOX
    const N = bw * bh
    const level = new Uint8Array(N)
    const fam = new Uint8Array(N)
    const start = new Uint8Array(N).fill(1)
    const reach = new Float32Array(N).fill(Infinity)
    const LEVEL = {}
    INK_KEYS.forEach((r, f) => r.forEach((k, l) => { if (l) LEVEL[k] = [f, l] }))
    for (const [cx, top, half, seed, fade] of INK_LOBES) {
      const b = keys(W, H)
      lobe(b, cx, top, half, 150, ["5", "e", "d", "c", "b", "a"], seed, fade, 1.6, ".", 5)
      for (let x = Math.max(bx, cx - half - 1); x < Math.min(bx + bw, cx + half + 1); x++) {
        for (let y = by; y < by + bh; y++) {
          const v = b.a[y * W + x]
          if (v === DOT) continue
          ;[fam[(y - by) * bw + x - bx], level[(y - by) * bw + x - bx]] = LEVEL[v]
        }
      }
    }
    // the pines, dabbed from the top down
    for (const [x, ms, d] of INK_PINES) {
      let y = 0
      while (y < bh && !level[y * bw + x - bx]) y++
      const rows = INK_PINE[d]
      rows.forEach((row, i) => [...row].forEach((k, dx) => {
        const j = (y - rows.length + 1 + i) * bw + x - bx + dx - 2
        if (k === "." || j < 0) return
        fam[j] = 0
        level[j] = +k
        reach[j] = ms + i * 20
        start[j] = 4
      }))
    }
    // the blots: ragged drops of dark wet ink, spreading a px every 30 ms, that dry into the wash two steps darker than round them
    const wet = new Float32Array(N)
    for (const [x0, y0, r, ms] of INK_BLOTS) {
      for (let y = Math.floor(y0 - r - 1); y <= y0 + r + 1; y++) {
        for (let x = Math.floor(x0 - r - 1); x <= x0 + r + 1; x++) {
          const d = Math.hypot(x - x0, y - y0)
          const j = (y - by) * bw + x - bx
          if (d > r * (0.7 + 0.6 * noise(x, y, 2, 66)) || !level[j]) continue
          if (fam[j]) level[j] = Math.min(5, level[j] + 2)
          reach[j] = ms + 30 * d
          wet[j] = reach[j] + 360 + 200 * noise(x, y, 3, 67)
        }
      }
    }
    // the first blot bleeds up its column to the ridge and out along it both ways, a ragged line 1-2 px thick, before the washes
    const [rx, ry, , rms] = INK_BLOTS[0]
    for (let x = rx - INK_RIDGE; x <= rx + INK_RIDGE; x++) {
      let y = 0
      while (y < bh && (!level[y * bw + x - bx] || start[y * bw + x - bx] === 4)) y++
      const dx = Math.abs(x - rx)
      const y1 = dx <= 1 ? ry - by : y + (noise(x, 0, 3, 68) > 0.35 ? 1 : 0)
      for (let yy = y; yy <= y1; yy++) {
        const j = yy * bw + x - bx
        if (!level[j] || wet[j] || start[j] === 4) continue
        if (fam[j]) level[j] = Math.min(5, level[j] + 2)
        reach[j] = rms + (dx <= 1 ? 30 * (ry - by - yy) : 120 + 20 * dx + 40 * noise(x, yy, 2, 69))
        wet[j] = reach[j] + 360 + 200 * noise(x, yy, 3, 67)
      }
    }
    // the washes: ink running out from the blots and pines, unevenly, slower going up
    const dist = Float32Array.from(reach, (r) => r + 120)
    const cost = Float32Array.from(level, (l, j) => (l ? 11 * (0.45 + noise(bx + (j % bw), by + Math.floor(j / bw), 4, 65)) : 0))
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < N; j++) {
        if (!level[j]) continue
        const c = cost[j]
        let d = dist[j]
        if (j % bw && dist[j - 1] + c < d) d = dist[j - 1] + c
        if (j >= bw && dist[j - bw] + c < d) d = dist[j - bw] + c
        dist[j] = d
      }
      for (let j = N - 1; j >= 0; j--) {
        if (!level[j]) continue
        const c = cost[j]
        let d = dist[j]
        if (j % bw < bw - 1 && dist[j + 1] + c < d) d = dist[j + 1] + c
        if (j < N - bw && dist[j + bw] + 2.5 * c < d) d = dist[j + bw] + 2.5 * c
        dist[j] = d
      }
    }
    const steps = Array.from({ length: LOOP / 40 }, () => [])
    const change = (at, j, v) => steps[Math.ceil(at / 40)].push(j, v)
    for (let j = 0; j < N; j++) {
      if (reach[j] === Infinity) reach[j] = dist[j]
      if (!level[j] || reach[j] === Infinity) continue
      const cover = MIST_FROM + 120 + (480 * (j % bw)) / bw + 160 * (cost[j] / 11 - 0.45)
      const k = INK_KEYS[fam[j]]
      if (wet[j]) {
        // a blot shows wet ink at once, then dries to its wash
        change(reach[j], j, INK_KEYS[0][5])
        change(wet[j], j, k[level[j]])
      } else for (let l = Math.min(start[j], level[j]), at = reach[j]; l <= level[j]; l++, at += 70) change(at, j, k[l])
      for (let l = level[j] - 1, at = cover + 80; l >= 0; l--, at += 80) change(at, j, l ? k[l] : DOT)
    }
    return steps
  }
  // its reflection: rows flipped under the water line, paler, broken every few rows and more so deeper, alternate rows a px aside;
  // drawn in the same box under the peak, INK_REF rows deep
  const INK_REF = 30
  const INK_MIRROR = new Uint8Array(128).fill(DOT)
  for (const [k, v] of [["6", "e"], ["5", "e"], ["4", "d"], ["3", "c"], ["e", "d"], ["d", "c"], ["c", "b"], ["b", "t"], ["a", "s"]]) INK_MIRROR[code(k)] = code(v)
  // for each row of the peak's box, where its reflection starts in the reflection's rows (-1 none)
  const INK_REF_ROW = new Int32Array(INK_BOX[3]).fill(-1)
  for (let j = 0; j < INK_REF; j++) if (j % 4 !== 3 && !(j > 18 && j % 2 === 1)) INK_REF_ROW[WATER_Y - 1 - j - INK_BOX[1]] = j * INK_BOX[2] + (j % 4 === 1 ? 1 : 0)
  // the peak and its reflection as drawn at the last frame asked, and the next step's changes to make
  const [MIST_RIM, MIST_BODY] = [code("P"), code("p")]
  const INK_NOW = { a: new Uint8Array(INK_BOX[2] * INK_BOX[3]).fill(DOT), ref: new Uint8Array(INK_BOX[2] * INK_REF).fill(DOT), next: 0, x0: INK_BOX[2], x1: 0 }
  // the mist rolling over it from the left: [top row, thickness, seed]
  const INK_MIST = [[50, 7, 74], [62, 8, 75], [75, 8, 76], [88, 8, 77], [101, 7, 70], [114, 8, 71], [127, 8, 72], [139, 7, 73]]
  const mistFront = (x) => MIST_FROM + (480 * (x - INK_BOX[0])) / INK_BOX[2]
  // each ribbon's top and thickness for each column it rolls through, from 40 px left of the box
  const INK_ROLL = INK_MIST.map(([row, thick, seed]) => Array.from({ length: INK_BOX[2] + 40 }, (_, i) => {
    const x = INK_BOX[0] - 40 + i
    return [row + Math.round((noise(x, 0, 20, seed) - 0.5) * 6), thick * (0.5 + noise(x, 1, 14, seed))]
  }))
  moving("fx_inkpeak", [INK_BOX[0], INK_BOX[1], INK_BOX[2], INK_BOX[3] + INK_REF], (b, t, a) => {
    INK ??= inkOf()
    const [bx, by, bw, bh] = INK_BOX
    // the changes up to t made on the box as last drawn, from the start if t is earlier; each made on the reflection too
    // and the columns it has inked so far, which are all that is put on the canvas
    if (t / 40 < INK_NOW.next - 1) {
      INK_NOW.a.fill(DOT)
      INK_NOW.ref.fill(DOT)
      Object.assign(INK_NOW, { next: 0, x0: bw, x1: 0 })
    }
    for (; INK_NOW.next <= t / 40; INK_NOW.next++) {
      const step = INK[INK_NOW.next]
      for (let i = 0; i < step.length; i += 2) {
        const j = step[i]
        INK_NOW.a[j] = step[i + 1]
        const r = (j / bw) | 0
        if (INK_REF_ROW[r] >= 0) INK_NOW.ref[INK_REF_ROW[r] + j - r * bw] = INK_MIRROR[step[i + 1]]
        if (j - r * bw < INK_NOW.x0) INK_NOW.x0 = j - r * bw
        if (j - r * bw > INK_NOW.x1) INK_NOW.x1 = j - r * bw
      }
    }
    const [x0, x1] = [INK_NOW.x0, Math.min(bw, INK_NOW.x1 + 2)]
    a.set(INK_NOW.a)
    a.set(INK_NOW.ref, bw * bh)
    if (t < MIST_FROM) return [x0, x1]
    // each ribbon comes in thin at its front, swells, rolls right a px a frame and thins away once the ink under it has gone
    const roll = Math.floor((t - MIST_FROM) / 40)
    for (const ribbon of INK_ROLL) {
      for (let x = bx + x0; x < bx + x1; x++) {
        const f = t - mistFront(x)
        if (f < 0 || f >= 760) continue
        const [y0, thick] = ribbon[x - bx + 40 - roll]
        const n = Math.round(thick * Math.min(1, f / 200) * (f > 600 ? 1 - (f - 600) / 160 : 1))
        for (let k = 0; k < n && n >= 2; k++) a[(y0 + k - by) * bw + x - bx] = k ? MIST_BODY : MIST_RIM
      }
    }
    return [x0, x1]
  }, (t) => (t < INK_FROM ? 0 : t < INK_DONE ? t : t < MIST_FROM ? 1 : t < MIST_DONE ? t : 2))

  // ---- the seal ----
  // A square seal pressed in the clear top right: a print dark while wet that spreads to its edge under the press, uneven with gaps and a
  // lighter corner, its red soaking out along the paper's grain; held, then fading in patches until the paper is bare
  const SEAL = [349, 15, 17]
  const SEAL_BOX = [344, 10, 28, 28]
  // invented glyphs cut in its face, two columns of two, 6 px square: "#" cut to the paper
  const GLYPHS = [[".#..#.", "######", ".#..#.", ".####.", "....#.", "#####."], ["######", "...#..", ".####.", ".#..#.", ".####.", "#....#"],
    ["##..##", "..##..", "######", "#.#..#", "#.####", "#....."], ["#.##.#", "#....#", "######", "..#...", ".####.", "..#..#"]]
  const SEAL_CHAIN = "FEfQ"
  // each px it inks: [x, y, key once set, when it shows, when it has set, when it starts to fade]
  const SEAL_PX = []
  {
    const [x0, y0, side] = SEAL
    for (let dy = 0; dy < side; dy++) {
      for (let dx = 0; dx < side; dx++) {
        const x = x0 + dx
        const y = y0 + dy
        const rim = dx < 2 || dy < 2 || dx >= side - 2 || dy >= side - 2
        const corner = (dx === 0 || dx === side - 1) && (dy === 0 || dy === side - 1)
        const gx = dx - 2 < 6 ? 0 : dx - 2 > 6 ? 1 : -1
        const gy = dy - 2 < 6 ? 0 : dy - 2 > 6 ? 1 : -1
        const cut = !rim && gx >= 0 && gy >= 0 && GLYPHS[gx * 2 + gy][dy - 2 - gy * 7][dx - 2 - gx * 7] === "#"
        if (corner || cut) continue
        // the print is uneven: gaps more at the rim, paler toward the corner pressed least
        const v = 0.85 * noise(x, y, 4, 74) + 0.15 * hash(x, y + 75)
        if (v < 0.14 + (rim ? 0.08 : 0)) continue
        const key = v < 0.2 + 0.3 * ((dx + dy) / (2 * side)) ? "f" : "E"
        // pressed, the face spreads from 1 px in to its edge
        const inner = dx > 0 && dy > 0 && dx < side - 1 && dy < side - 1
        SEAL_PX.push([x, y, key, SEAL_PRESS + (inner ? 0 : 40), SEAL_PRESS + 80 + 200 * noise(x, y, 3, 76), SEAL_FADE + 680 * (0.9 * noise(x, y, 5, 77) + 0.1 * hash(x, y + 78))])
      }
    }
    // the red soaking out a px along the grain, in runs that lie along the sheet
    for (let y = y0 - 1; y <= y0 + side; y++) {
      for (let x = x0 - 1; x <= x0 + side; x++) {
        const out = x < x0 || y < y0 || x >= x0 + side || y >= y0 + side
        if (!out || noise(x * 0.7, y * 2.5, 4, 79) < 0.55) continue
        const at = SEAL_PRESS + 220 + 120 * hash(x, y + 80)
        SEAL_PX.push([x, y, "Q", at, at, SEAL_FADE + 600 * (0.9 * noise(x, y, 5, 77) + 0.1 * hash(x, y + 81))])
      }
    }
  }
  moving("fx_seal", SEAL_BOX, (b, t) => {
    for (const [x, y, key, from, set, fade] of SEAL_PX) {
      if (t < from) continue
      const i = SEAL_CHAIN.indexOf(t < set ? "F" : key) + (t < fade ? 0 : Math.floor((t - fade) / 80) + 1)
      if (i < 4) b.set(x, y, SEAL_CHAIN[i])
    }
  }, (t) => (t < SEAL_PRESS ? 0 : t < SEAL_SET ? t : t < SEAL_FADE ? 1 : t < SEAL_GONE ? t : 2))

  // ---- the wind's brush stroke ----
  // One brush stroke laid along the wind: pressed into a dark drop, a wide body with streaks of paper where bristles run dry, more of
  // them toward its end, and a thin tail flicked out, with a paler wash soaked out under it to one side. Its head moves split into
  // strands. It dries back in strands from its tail while the drop pales in steps. Petals blow in from the left behind it and on out
  // past the right, and the gust tears leaves off the bamboo.
  const WIND_BOX = [0, 4, W, 68]
  const [WX, WY, WW, WH] = WIND_BOX
  const boxAt = (x, y) => {
    const px = Math.round(x) - WX
    const py = Math.round(y) - WY
    return px >= 0 && py >= 0 && px < WW && py < WH ? py * WW + px : -1
  }
  // the brush's width in px at a share s of the stroke: pressed wide, an even body, then a long lift to a point
  const BRUSH = (s) => (s < 0.12 ? 18 - 3 * easeIO(s / 0.12) : 15) * (s < 0.6 ? 1 : Math.max(0, 1 - (s - 0.6) / 0.4) ** 0.6)
  // ink keys from the darkest
  const WIND_INK = [..."654321"].map(code)
  // when something l px along the stroke is reached by the head, going on at the head's last pace past the tail
  const HEAD_PACE = (STROKE_LONG - headAt(WIND_LIFT - 40)) / 40
  const reachAt = (l) => headWhen(l) + Math.max(0, l - STROKE_LONG) / HEAD_PACE
  // The blot: a drop leaning along the stroke, round at its back and ragged on its upper side, pressed down over BLOT_MS from 0.55
  // of its size; [px it reaches behind and across, px ahead]
  const [BLOT_R, BLOT_AHEAD, BLOT_MS] = [8.5, 13, 80]
  // How it dries: the stroke's strands go back along it from the tail, each lane at its own pace, a key paler 120 and 60 ms before a
  // px goes; the start pales from START_FADE in steps of START_MS (later farther along) and is gone after the third
  const [TAIL_GOES, TAIL_SPAN, START_FADE, START_MS] = [WIND_DRY + 120, 360, WIND_DRY + 160, 120]
  // every px the stroke covers: [box index, ink step (0 darkest; 4-5 the wash), ms laid, ms its strand goes, ms the start's fade
  // reaches it]
  const WIND_PX = []
  // box px held by the blot, and by the body (the px across from the nearest sample, its l and v, in the order first reached)
  const WIND_BLOT = new Uint8Array(WW * WH)
  const [BODY_D, BODY_L, BODY_V] = [new Float64Array(WW * WH).fill(Infinity), new Float64Array(WW * WH), new Float64Array(WW * WH)]
  const BODY_PX = []
  {
    const [x0, y0, nx, ny] = STROKE_PTS[0]
    const [tx, ty] = [ny, -nx]
    const [cx, cy] = [x0 - tx * 2, y0 - ty * 2]
    for (let y = Math.floor(cy - 12); y <= cy + 12; y++) {
      for (let x = Math.floor(cx - 12); x <= cx + 12; x++) {
        const [u, w] = [(x - cx) * tx + (y - cy) * ty, (x - cx) * nx + (y - cy) * ny]
        // its reach across here, ragged only on the upper side (w below 0)
        const reach = BLOT_R * (u <= 0 ? 1 : Math.max(0, 1 - (u / BLOT_AHEAD) ** 2)) * (w < 0 ? 1 + 0.4 * (noise(u * 0.8 + 9, 3, 1, 91) - 0.6) : 1)
        const back = u <= 0 ? Math.hypot(u, w) / BLOT_R : 0
        const r = Math.max(back, Math.abs(w) / (reach || 0.01), u / BLOT_AHEAD)
        const i = boxAt(x, y)
        if (r > 1 || i < 0) continue
        const laid = WIND_PRESS + Math.max(0, Math.ceil((BLOT_MS * (r - 0.55)) / 0.45))
        WIND_BLOT[i] = 1
        WIND_PX.push([i, r > 0.82 && w < 0 && noise(x, y, 2, 92) > 0.5 ? 1 : 0, laid, Infinity, START_FADE + 60 * noise(x, y, 3, 87)])
      }
    }
  }
  // the body: each px takes the sample nearest to it, its share s along and v across (-1 to 1)
  for (const [x, y, nx, ny, l] of STROKE_PTS) {
    const w = BRUSH(l / STROKE_LONG) * (1 + 0.16 * (noise(l * 0.2, 7, 1, 88) - 0.5))
    if (w < 0.6) continue
    for (let a = -w / 2; a <= w / 2; a += 0.4) {
      const i = boxAt(x + nx * a, y + ny * a)
      if (i < 0 || WIND_BLOT[i] || BODY_D[i] <= Math.abs(a)) continue
      if (BODY_D[i] === Infinity) BODY_PX.push(i)
      ;[BODY_D[i], BODY_L[i], BODY_V[i]] = [Math.abs(a), l, (2 * a) / w]
    }
  }
  // where each lane of bristles across the stroke runs dry, as a share of the stroke: the edges sooner
  const runsDry = (v) => 0.15 + 1.2 * clamp(2 * noise((v + 1) * 2.6, 0.5, 1, 89) - 0.5, 0, 1) * (1 - 0.4 * Math.abs(v))
  // two streaks of paper inside the body: [middle across, px along where it starts]; each wavers, breaks and widens toward the tail
  const STREAKS = [[0.22, 32], [-0.38, 55]]
  // the strands the moving head is split into: [middle across, px its tip runs ahead of the rest]; the rest follows SPLIT px behind
  const HEAD_STRANDS = [[-0.52, 4], [0.04, 7], [0.5, 0]]
  const SPLIT = 20
  // the lanes the stroke goes back in as it dries, and each lane's pace and lag
  const laneOf = (v) => clamp(Math.floor((v + 1) * 3.5), 0, 6)
  const goesAt = (l, lane) => TAIL_GOES + ((STROKE_LONG - l) / STROKE_LONG) * TAIL_SPAN * (0.85 + 0.3 * hash(lane, 7)) + 60 * hash(lane, 8)
  const INKED = new Int8Array(WW * WH).fill(-1)
  const INKED_PX = []
  for (const i of BODY_PX) {
    const [l, v] = [BODY_L[i], BODY_V[i]]
    const past = l / STROKE_LONG - runsDry(v)
    let k = past < -0.08 ? 0 : past < 0 ? 1 : noise(l * 0.14, (v + 1) * 3, 1, 90) > 0.42 + 1.1 * past ? 2 : -1
    for (const [mid, from] of STREAKS) {
      if (k < 0 || l <= from || Math.abs(v - mid) > 0.28) continue
      const at = mid + 0.16 * (noise(l * 0.06, mid * 9, 1, 97) - 0.5)
      if (Math.abs(v - at) < 0.08 + 0.12 * span(l, from, STROKE_LONG) && noise(l * 0.12, mid * 9, 1, 96) > 0.3) k = -1
    }
    if (k >= 0) {
      INKED[i] = k
      INKED_PX.push(i)
    }
  }
  // a px with no inked px around it is left out: lone specks read as noise
  const NEAR = [-WW - 1, -WW, -WW + 1, -1, 1, WW - 1, WW, WW + 1]
  for (const i of INKED_PX) {
    let near = false
    for (const d of NEAR) near = near || INKED[i + d] >= 0 || WIND_BLOT[i + d] === 1
    if (!near) continue
    const [k, l, v] = [INKED[i], BODY_L[i], BODY_V[i]]
    const strand = HEAD_STRANDS.find(([mid]) => Math.abs(v - mid) < 0.16)
    const laid = reachAt(strand ? l + strand[1] : l + SPLIT + 4 * Math.abs(v))
    WIND_PX.push([i, k, laid, Math.max(laid + 240, goesAt(l, laneOf(v))), START_FADE + 4 * l + 60 * noise(l * 0.3, v * 4, 1, 87)])
  }
  // the wash: wider and paler, set 3-4 px to the lower side, broken in patches with a ragged edge, only where the brush did not go
  const WIND_WASH = new Uint8Array(WW * WH)
  for (const [x, y, nx, ny, l] of STROKE_PTS) {
    const bw = BRUSH(l / STROKE_LONG)
    if (bw < 9) continue
    const [ww, off] = [bw * 1.3 + 1, 0.5 + 0.2 * bw]
    const edge = ww / 2 - 2.5 * noise(l * 0.15, 3, 1, 93)
    for (let a = -ww / 2; a <= edge; a += 0.4) {
      const i = boxAt(x + nx * (a + off), y + ny * (a + off))
      if (i < 0 || WIND_BLOT[i] || BODY_D[i] < Infinity || WIND_WASH[i] || noise(l * 0.1, a * 0.5, 1, 94) < 0.22) continue
      const laid = reachAt(l + SPLIT) + 40
      WIND_WASH[i] = 1
      WIND_PX.push([i, a > edge - 1.5 ? 5 : 4, laid, Math.max(laid + 240, goesAt(l, 7) - 60), START_FADE + 4 * l])
    }
  }
  const PX_N = WIND_PX.length
  const PX_AT = Int32Array.from(WIND_PX, (p) => p[0])
  const PX_STEP = Int8Array.from(WIND_PX, (p) => p[1])
  const PX_LAID = Float32Array.from(WIND_PX, (p) => p[2])
  const PX_GOES = Float32Array.from(WIND_PX, (p) => p[3])
  const PX_START = Float32Array.from(WIND_PX, (p) => p[4])
  // the petals' way: in from the left edge to the brush's start, along the stroke behind its head, then on out past the right edge,
  // as [x, y, px from the start] corners
  const RIDE = [[-14, 30], [40, 33], [100, 38], [132, 42], ...STROKE_PTS.filter((_, k) => k % 16 === 0).map(([x, y]) => [x, y]), [372, 30], [404, 38]]
  RIDE.forEach((p, k) => p.push(k ? RIDE[k - 1][2] + Math.hypot(p[0] - RIDE[k - 1][0], p[1] - RIDE[k - 1][1]) : 0))
  // [x, y, normal x, normal y] l px along the petals' way
  const rideAt = (l) => {
    let k = 1
    while (k < RIDE.length - 1 && RIDE[k][2] < l) k++
    const [[xa, ya, la], [xb, yb, lb]] = [RIDE[k - 1], RIDE[k]]
    const [d, u] = [lb - la, (l - la) / (lb - la)]
    return [xa + (xb - xa) * u, ya + (yb - ya) * u, -(yb - ya) / d, (xb - xa) / d]
  }
  // the petals: [ms after WIND_FROM they come in, px off the way, drawing set, ms into its tumble]; they go px a ms
  const LEAVES = [[0, 6, 1, 80], [70, 10, 1, 40], [140, 5, 1, 200], [210, 9, 1, 140]]
  const RIDE_V = 0.29
  // px along the way where the blot is: the petals swing wide of it there
  const RIDE_BLOT = RIDE[4][2]
  // the bamboo leaves torn off as the gust reaches the bamboo's tips: [x, y, ms after that, ms into its tumble]; they fly right and up,
  // px a ms
  const TORN = [[360, 60, 0, 0], [365, 54, 100, 160], [371, 66, 200, 80], [380, 62, 300, 240]]
  const TORN_AT = passAt(356)
  const TORN_V = [0.06, -0.018]
  // a leaf and a petal, each in four drawings of its tumble, rows of keys
  const LEAF = [[[".Lmm.", "Lmmmq", "..mq."], ["Lm..", "mmm.", ".mmq", "..q."], ["Lmmmq"], ["..Lm", ".mmm", "mmq.", "q..."]],
    [["QfE.", ".EEF"], ["Qf.", ".EE", "..F"], ["QfEF"], [".Qf", "EE.", "F.."]]]
  moving("fx_wind", WIND_BOX, (b, t, a) => {
    let [lo, hi] = [W, 0]
    for (let n = 0; n < PX_N; n++) {
      if (t < PX_LAID[n] || t >= PX_GOES[n]) continue
      const fade = t < PX_START[n] ? 0 : Math.floor((t - PX_START[n]) / START_MS) + 1
      if (fade > 3) continue
      const k = PX_STEP[n] + Math.max(fade, t < PX_GOES[n] - 120 ? 0 : t < PX_GOES[n] - 60 ? 1 : 2)
      if (k > 5) continue
      a[PX_AT[n]] = WIND_INK[k]
      const x = PX_AT[n] % WW
      if (x < lo) lo = x
      if (x >= hi) hi = x + 1
    }
    for (const [enter, off, set, ms] of LEAVES) {
      const l = RIDE_V * (t - WIND_FROM - enter)
      if (l <= 0 || l >= RIDE[RIDE.length - 1][2]) continue
      const [x, y, nx, ny] = rideAt(l)
      const o = off + 3 * Math.sin((t + ms) / 130) + 0.6 * Math.max(0, 40 - Math.abs(l - RIDE_BLOT))
      const rows = LEAF[set][Math.floor((t + ms) / 80) % 4]
      const [lx, ly] = [Math.round(x + nx * o), Math.round(y + ny * o)]
      rows.forEach((row, j) => [...row].forEach((k, i) => { if (k !== ".") b.set(lx + i, ly + j, k) }))
      lo = Math.min(lo, lx)
      hi = Math.max(hi, lx + 5)
    }
    for (const [x0, y0, after, ms] of TORN) {
      const u = t - TORN_AT - after
      if (u < 0) continue
      const lx = Math.round(x0 + TORN_V[0] * u)
      const ly = Math.round(y0 + TORN_V[1] * u + 2 * Math.sin(u / 120))
      if (lx >= WW) continue
      const rows = LEAF[0][Math.floor((t + ms) / 80) % 4]
      rows.forEach((row, j) => [...row].forEach((k, i) => { if (k !== ".") b.set(lx + i, ly + j, k) }))
      lo = Math.min(lo, lx)
      hi = Math.max(hi, lx + 5)
    }
    return [Math.max(0, Math.floor(lo)), Math.min(WW, Math.ceil(hi))]
  }, (t) => (t < WIND_FROM ? 0 : t < WIND_DONE ? t : 1))

  // ---- the oar's splash and rings ----
  // At each catch the blade drops in beside the boat with a small crown and a splash of drops, and rings spread from where it went in
  // and fade; it leaves an eddy along its pull and a ring where it lifts out, and drips fall from it as it swings forward, each with a
  // small ring where it lands. Both parts go round once a stroke.
  // When the oar goes in and comes out in a stroke (ms), the columns where it meets the water then, and where it meets it at u ms
  const entryAt = (u) => bladeAt(u)[2]
  const OAR_IO = (() => {
    let inAt
    let outAt
    for (let u = 0; u < STROKE; u += 40) {
      if (entryAt(u) !== null && entryAt(u - 40 + STROKE) === null) inAt = u
      if (entryAt(u) === null && entryAt(u - 40 + STROKE) !== null) outAt = u
    }
    return { inAt, outAt, in: entryAt(inAt), out: entryAt(outAt - 40) }
  })()
  const SURFACE = OAR_WATER
  // ms since the oar went in, round the stroke
  const sinceIn = (t) => (((t - OAR_IO.inAt) % STROKE) + STROKE) % STROKE
  const OUT_AFTER = (OAR_IO.outAt - OAR_IO.inAt + STROKE) % STROKE
  // the drops it splashes up: [px a ms sideways, px a ms up]; how fast they fall back, px a ms each ms
  const SPLASH = [[-0.05, 0.075], [-0.03, 0.095], [-0.015, 0.06], [0.01, 0.1], [0.03, 0.07], [0.05, 0.085], [-0.065, 0.05], [0.065, 0.055]]
  const FALL_G = 0.0007
  // the drips off the blade as it swings forward, ms after the oar goes in: where each starts, when it lands and where
  const DRIPS = [40, 120, 240, 360].map((d) => {
    const at = OUT_AFTER + d
    const [x, y] = bladeAt(OAR_IO.inAt + at)
    return { x, y, at, land: at + Math.sqrt((2 * Math.max(1, SURFACE - y)) / 0.0008) }
  }).filter((d) => d.y < SURFACE - 1)
  // a flat ring on the water round (cx, cy), rx px across its half: a light crest with a grey trough outside it, its far half a step
  // lighter; broken into dashes if asked
  const ring = (b, cx, cy, rx, k, broken) => {
    const n = Math.max(10, Math.round(rx * 5))
    for (let i = 0; i < n; i++) {
      if (broken && i % 6 >= 4) continue
      const a = (TAU * i) / n
      const far = Math.sin(a) < 0
      b.set(cx + (rx + 1) * Math.cos(a), cy + (rx + 1) * 0.32 * Math.sin(a), far ? lighter(k) : k)
      if (!far || rx > 6) b.set(cx + rx * Math.cos(a), cy + rx * 0.32 * Math.sin(a), "P")
    }
  }
  moving("fx_rings", [158, 186, 84, 20], (b, t) => {
    const tau = sinceIn(t)
    // two rings from the catch
    for (const [delay, life] of [[0, 1300], [200, 1100]]) {
      const v = (tau - delay) / life
      if (v < 0 || v >= 1) continue
      ring(b, OAR_IO.in, SURFACE, 2 + 18 * (1 - (1 - v) ** 2), v < 0.4 ? "u" : v < 0.75 ? "t" : "s", v > 0.5)
    }
    // the eddy along the pull: dashes where the oar has been, fading
    for (let d = 0; d <= Math.min(tau, OUT_AFTER - 40); d += 80) {
      const age = tau - d
      if (age >= 480) continue
      b.rect(entryAt(OAR_IO.inAt + d) - 1, SURFACE + 1, 3, 1, age < 240 ? "u" : "t")
    }
    // a ring where it lifts out, and one where each drip lands
    const v = (tau - OUT_AFTER) / 640
    if (v >= 0 && v < 1) ring(b, OAR_IO.out, SURFACE, 1.5 + 7.5 * Math.sqrt(v), v < 0.5 ? "u" : "t", v > 0.6)
    for (const { x, land } of DRIPS) {
      const w = (tau - land) / 300
      if (w >= 0 && w < 1) ring(b, x, SURFACE, 1 + 3 * w, w < 0.5 ? "u" : "t", false)
    }
  }, null, STROKE)
  moving("fx_splash", [164, 178, 64, 24], (b, t) => {
    const tau = sinceIn(t)
    const ex = OAR_IO.in
    const ey = SURFACE
    // the crown: two short jets either side of the oar, up and down again
    if (tau < 200) {
      const h = Math.round(4 * Math.sin((Math.PI * tau) / 200))
      for (const side of [-1, 1]) for (let r = 1; r <= h; r++) b.set(ex + side * (2 + (r > 2 ? 1 : 0)), ey - r, r === h ? "P" : "u")
    }
    // drops: a light px over a grey one while they rise, grey as they fall
    for (const [vx, vy] of SPLASH) {
      if (tau >= (2 * vy) / FALL_G) continue
      const x = ex + vx * tau
      const y = ey - 1 - (vy * tau - 0.5 * FALL_G * tau * tau)
      const up = vy - FALL_G * tau > 0
      b.set(x, y, up ? "P" : "u")
      if (up) b.set(x, y + 1, "u")
    }
    // drips falling from the blade
    for (const { x, y, at, land } of DRIPS) {
      if (tau < at || tau >= land) continue
      const dy = y + 0.0004 * (tau - at) ** 2
      b.set(x, dy, "u")
      b.set(x, dy - 1, "t")
    }
  }, null, STROKE)

  // ---- light ----
  // The lantern's warm light on the stone round it, the bank, the reeds and the water, breathing with its flame, and a pale moon's glow
  // behind the far peaks that the mist in front of them takes; both are light veils' pictures, round lights cut at LIGHT_MARKS
  const LIGHT_MARKS = [0.08, 0.2, 0.4, 0.66]
  const LIGHT_KEYS = "!?^~"
  // the flame's brightness in each state, and the lantern's light at t ms: the mean of its last three 40 ms steps, so it eases over 80 ms
  const FLAME_POWER = [0.84, 0.94, 1.02, 1.1]
  const lampPower = (t) => Math.round((FLAME_POWER[flameAt(t)] + FLAME_POWER[flameAt(t + LOOP - 40)] + FLAME_POWER[flameAt(t + LOOP - 80)]) * 100) / 300
  // the light's box [x, y, w, h], and where it shines from: the lantern's window
  const LAMP_BOX = [286, 153, 82, 63]
  const LAMP_FROM = [LAMP.window[0] + 2.5 - LAMP_BOX[0], LAMP.window[1] + 2.5 - LAMP_BOX[1]]
  const lampMs = []
  for (let t = 0, last; t < LOOP; t += 40) {
    const now = lampPower(t)
    if (now === last) lampMs[lampMs.length - 1] += 40
    else lampMs.push(40)
    last = now
  }
  fx("fx_lamplight", { w: LAMP_BOX[2], h: LAMP_BOX[3], pivot: [0, 0], loop: true, ms: lampMs }, (c) => {
    c.lights([[LAMP_FROM[0], LAMP_FROM[1], lampPower(c.t), 46]], { keys: LIGHT_KEYS, marks: LIGHT_MARKS, band: 0.12, falloff: 1.4, squash: 1.3 })
  })
  // What the lantern lights on the bank and the stones in it, drawn over the bank under the lantern: each key one step lighter on its
  // own ramp, solid, the lighter faces from further off: { key: [lifted key, the light it needs] }, the light as the lantern's at full power
  const BANK_LIFT = { [code("2")]: [code("1"), 0.12], [code("3")]: [code("2"), 0.2], [code("4")]: [code("3"), 0.34] }
  const BANK_BOX = [286, 190, 82, 26]
  // the bank's px it reaches, [index in the box, lifted code, power it needs], and its picture for each power, worked out when first asked
  let BANK_LIT
  const BANK_AT = {}
  const bankAt = (power) => (BANK_AT[power] ??= (() => {
    const [bx, by, bw, bh] = BANK_BOX
    if (!BANK_LIT) {
      const b = keys(W, H)
      DRAWS.bank(b)
      BANK_LIT = []
      for (let y = by; y < by + bh; y++) {
        for (let x = bx; x < bx + bw; x++) {
          const lift = BANK_LIFT[b.a[y * W + x]]
          const near = 1 - Math.hypot(x + 0.5 - LAMP_BOX[0] - LAMP_FROM[0], (y + 0.5 - LAMP_BOX[1] - LAMP_FROM[1]) * 1.3) / 46
          if (lift && near > 0) BANK_LIT.push((y - by) * bw + x - bx, lift[0], lift[1] / near ** 1.4)
        }
      }
    }
    const a = new Uint8Array(bw * bh).fill(DOT)
    for (let i = 0; i < BANK_LIT.length; i += 3) if (BANK_LIT[i + 2] <= power) a[BANK_LIT[i]] = BANK_LIT[i + 1]
    const rows = []
    for (let y = 0; y < bh; y++) rows.push(String.fromCharCode.apply(null, a.subarray(y * bw, y * bw + bw)))
    return rows.join("\n")
  })())
  fx("fx_lampbank", { w: BANK_BOX[2], h: BANK_BOX[3], pivot: [0, 0], loop: true, ms: lampMs }, (c) => c.grid(0, 0, bankAt(lampPower(c.t))))
  // The moon, still, behind the small far peak between the two tall ones: a round glow from (252, 70) whose outer edges break into
  // level streaks like the mist bands, kept off the far peaks so it stays behind them
  const MOON_BOX = [202, 20, 100, 100]
  const MOON = [252, 70, 0.5, 64]
  // each column's highest far ridge in the box, worked out as the far layer works it out
  const FAR_TOP = Array.from({ length: MOON_BOX[2] }, (_, i) => {
    const x = MOON_BOX[0] + i
    let top = H
    for (const [list, steep] of [[FAR, 1.45], [FAR_NEAR, 1.6]]) {
      for (const [cx, peak, half, seed] of list) {
        if (x < Math.max(0, Math.floor(cx - half)) || x > Math.min(W - 1, Math.ceil(cx + half) - 1)) continue
        const u = clamp((x + 0.5 - cx) / half, -1, 1)
        const r = Math.round(peak + (150 - peak) * Math.abs(u) ** steep + (noise(x, 0, 6, seed) - 0.5) * 6 * (1 - u * u))
        if (r < 150) top = Math.min(top, r)
      }
    }
    return top
  })
  fx("fx_moonlight", { w: MOON_BOX[2], h: MOON_BOX[3], pivot: [0, 0], loop: true, ms: [LOOP] }, (c) => {
    const [bx, by, bw, bh] = MOON_BOX
    const [mx, my, power, reach] = MOON
    const rows = []
    for (let y = by; y < by + bh; y++) {
      let row = ""
      for (let x = bx; x < bx + bw; x++) {
        const d = Math.hypot(x + 0.5 - mx, y + 0.5 - my)
        let v = d < reach && y < FAR_TOP[x - bx] ? power * (1 - d / reach) ** 1.3 : 0
        // past 14 px out the streaks move it by up to 0.07 either way
        if (v > 0 && d > 14) v += Math.min(1, (d - 14) / 16) * 0.14 * (noise(x, y * 4, 16, 81) - 0.5)
        let n = 0
        while (n < 4 && v >= LIGHT_MARKS[n]) n++
        row += n ? LIGHT_KEYS[n - 1] : "."
      }
      rows.push(row)
    }
    c.grid(0, 0, rows.join("\n"))
  })
  // how the keys beneath answer: the paper and the water with no shine, so they warm rather than whiten, the lantern's stone, leaves,
  // straw and wood less, the line barely; the flame and the bank's ink not at all, as fx_lampbank lights the bank
  const LAMP_LIGHT = { light: "#f2a654", steps: { "!": 0.06, "?": 0.13, "^": 0.22, "~": 0.34 }, by: {
    opPstu: { gain: 1.3 }, ABCD: { gain: 0.8 }, "123456": { gain: 0 }, gGhHiyYzZwWx: { gain: 0.8 }, O: { gain: 0.25 }, mLl: { gain: 0 } } }
  // the far peaks stay dark against it; the mist and the paper sky take it
  const MOON_LIGHT = { light: "#ffe7b4", steps: { "!": 0.05, "?": 0.1, "^": 0.17, "~": 0.26 }, by: {
    opP: { gain: 1.3, add: 0.25, from: 0.2 }, abcde: { gain: 0 }, "123456": { gain: 0.3 } } }

  // ---- the scene ----
  // Effect places: the ink peak and its reflection over the low mist, the oar's rings over the ripples and the boat's reflection, its
  // splash over the ferryman, and over everything the wind's brush stroke and the seal
  const FX_INK = [{ ...at("fx_inkpeak"), show: [INK_FROM, MIST_DONE] }]
  const FX_WATER = [at("fx_rings")]
  const FX_SPLASH = [at("fx_splash")]
  const FX_TOP = [{ ...at("fx_wind"), show: [WIND_FROM, WIND_DONE] }, { ...at("fx_seal"), show: [SEAL_PRESS, SEAL_GONE] }]
  const rocking = (y) => (t) => y + rockAt(t)
  anim("ink", { w: W, h: H, loop: true, tracks: [
    placed("paper"),
    placed("far"),
    at("mist_far"),
    { asset: "birds", x: flockX, y: flockY, clip: [0, 0, W, H] },
    { asset: "fx_moonlight", x: MOON_BOX[0], y: MOON_BOX[1], veil: MOON_LIGHT },
    placed("hills"),
    placed("peaks"),
    placed("pavilion"),
    at("mist_low"),
    ...FX_INK,
    placed("water"),
    placed("shore"),
    placed("wall"),
    placed("bridge"),
    at("falls"),
    at("foam"),
    at("ripples"),
    at("wake"),
    ...FX_WATER,
    { asset: "boat", x: BOAT_AT[0], y: rocking(BOAT_AT[1]) },
    { asset: "ferryman", x: FERRY[0], y: rocking(FERRY[1]) },
    ...FX_SPLASH,
    placed("rock"),
    placed("pine"),
    placed("bank"),
    { asset: "fx_lampbank", x: BANK_BOX[0], y: BANK_BOX[1] },
    placed("lantern"),
    at("glow"),
    at("reeds_l"),
    at("reeds_r"),
    at("bamboo"),
    { asset: "fx_lamplight", x: LAMP_BOX[0], y: LAMP_BOX[1], veil: LAMP_LIGHT },
    ...FX_TOP,
  ] })
}
