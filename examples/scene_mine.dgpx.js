// An abandoned mine tunnel in the dark, seen only where three lights reach: a miner's lantern, a flickering wall torch and a crystal
// vein whose cold light breathes. The miner stops at the vein and raises the lantern to it, walks on to the timber set by the side
// drift, lifts the lantern to its cap and the roof, then leaves past a near post that stays black, round a 10 s loop.
format(1)
// rock of the walls and roof, dark to light; a bed of slate
pal({ 0: "#090706", 1: "#1b1513", 2: "#2e2521", 3: "#40342d", 4: "#4e4138", 5: "#66564a", 6: "#81705f", 7: "#a08c77" })
pal({ a: "#191b20", b: "#292c34", c: "#3e434d", d: "#575d69", e: "#777e8a" })
// timber; iron and its rust; packed earth
pal({ A: "#1b1009", B: "#301d10", C: "#4c2f19", D: "#6d4523", E: "#906031", F: "#b4844b" })
pal({ g: "#0f1115", h: "#1f232a", i: "#353b44", j: "#505762", k: "#767e8a", l: "#a6aeb8", m: "#4b2615", n: "#7d3f1d" })
pal({ o: "#16100c", p: "#261d16", q: "#3b2d22", r: "#544130", s: "#6e5841" })
// crystal of the vein; flame; rope; water
pal({ t: "#0b2633", u: "#12536b", v: "#2591a7", w: "#5acdd8", x: "#aff2ef", y: "#effffd" })
pal({ G: "#6d2410", H: "#b8461b", I: "#ee8527", J: "#ffc65a", K: "#fff2b2" })
pal({ L: "#34271a", M: "#5b462a", N: "#876a40", O: "#b09864" })
pal({ P: "#101c23", Q: "#1c323e", R: "#2d4e5e", S: "#497485", T: "#8db8c3" })
// the miner: outline, coat, helmet, skin, hair, trousers, boots, scarf, leather; the near silhouettes
pal({ U: "#0b0a10", V: "#1d2b55", W: "#31508f", X: "#5379c0", "!": "#7e5c17", "@": "#c39a36", "?": "#ecd371", $: "#b4694a", "%": "#efae84", "^": "#2c1b14" })
pal({ "&": "#3c3a2a", "*": "#615d41", "(": "#22160f", ")": "#4a3326", "+": "#7a2228", "=": "#bc3c3b", "{": "#4a2e1b", "[": "#070504", "]": "#1a1411" })
ramps("01234567", "abcde", "ABCDEF", "ghijkl", "mn", "opqrs", "tuvwxy", "GHIJK", "LMNO", "PQRST", "VWX", "!@?", "$%", "&*", "()", "+=", "[]")

// The loop and the miner's beats, in ms: walk in, stop at the vein and settle, raise the lantern, hold it up, lower it, walk on
const LOOP = 10000
const STOP = 2000
const RAISE = 2300
const RAISED = 2700
const LOWER = 3500
const GO = 3900
// stop at the timber set two strides on, lift the lantern high, hold, lower, walk out behind the near post; from DIM his light
// goes on along the side drift, shrinking away
const STOP2 = 5320
const RAISE2 = 5500
const RAISED2 = 5900
const LOWER2 = 6700
const GO2 = 7100
const DIM = 8400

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

  // A key buffer drawn in plain JS and put on a canvas as one grid; a key may be a function (x, y) => key or null.
  // Shapes take px edges: a px (x, y) is drawn when its centre (x + 0.5, y + 0.5) is inside.
  function keys(w, h) {
    const a = new Array(w * h).fill(".")
    const b = {
      w, h, a,
      get: (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? a[y * w + x] : "."),
      // the box of what set() drew: [x0, y0, x1, y1]
      box: [w, h, -1, -1],
      set(x, y, k) {
        if (x < 0 || y < 0 || x >= w || y >= h) return
        const v = typeof k === "function" ? k(x, y) : k
        if (!v) return
        a[y * w + x] = v
        const bb = b.box
        if (x < bb[0]) bb[0] = x
        if (y < bb[1]) bb[1] = y
        if (x > bb[2]) bb[2] = x
        if (y > bb[3]) bb[3] = y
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
      // a band r px to each side of the segment (ax, ay)-(bx, by); k may be (x, y, along, side) => key, side < 0 on its left
      line(ax, ay, bx, by, r, k) {
        const lx = bx - ax
        const ly = by - ay
        const l2 = lx * lx + ly * ly || 1
        const ll = Math.sqrt(l2)
        for (let y = Math.floor(Math.min(ay, by) - r); y < Math.ceil(Math.max(ay, by) + r); y++) {
          for (let x = Math.floor(Math.min(ax, bx) - r); x < Math.ceil(Math.max(ax, bx) + r); x++) {
            const px = x + 0.5 - ax
            const py = y + 0.5 - ay
            const u = clamp((px * lx + py * ly) / l2, 0, 1)
            if (Math.hypot(px - u * lx, py - u * ly) >= r) continue
            b.set(x, y, typeof k === "function" ? k(x, y, u, (px * ly - py * lx) / ll) : k)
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
  // ---- the dark: each lit key at each level of light ----
  // each material's keys from black up to its lit colours; a key goes down the chain it first appears in
  const CHAINS = ["01234567", "01abcde", "0ABCDEF", "0ghijkl", "0Amn", "0opqrs", "0ALMNO", "0PQRST", "tuvwxy"]
  // levels of light, 0 dark to LEVELS as drawn
  const LEVELS = 5
  // DOWN[level][key]: the key a lit key shows at that level, LEVELS - level steps down its chain; crystals glow, so they sink 2 at most
  const DOWN = Array.from({ length: LEVELS + 1 }, () => ({}))
  for (const chain of CHAINS) {
    for (let i = 0; i < chain.length; i++) {
      if (chain[i] in DOWN[0]) continue
      for (let l = 0; l <= LEVELS; l++) DOWN[l][chain[i]] = chain[Math.max(0, i - (chain === "tuvwxy" ? Math.min(2, LEVELS - l) : LEVELS - l))]
    }
  }
  // a string with each key put through map by native replaces; a group of keys going to one key goes first to a stand-in outside
  // the palette, so no key moves twice
  function translate(str, map) {
    const by = {}
    for (const k in map) if (map[k] !== k) (by[map[k]] ??= []).push(k)
    const to = Object.keys(by)
    to.forEach((j, i) => { str = str.replace(new RegExp(`[${by[j].join("")}]`, "g"), String.fromCharCode(256 + i)) })
    to.forEach((j, i) => { str = str.replaceAll(String.fromCharCode(256 + i), j) })
    return str
  }
  const darken = (rows) => translate(rows, DOWN[0])
  // The warm lights' two inner rings show warm keys: these lit keys with the lights' colour in them, each a key of its own past the
  // palette's characters
  const WARMS = "234567bcdeBCDEFijklmnqrsMNO"
  const WARM_HEX = ["#392617", "#4e3521", "#5f432a", "#7b5838", "#9b7349", "#c08f5c", "#332d27", "#4c453b", "#6a5f51", "#8f816b", "#3b1e0a", "#5d3011", "#844719", "#ad6224", "#d88739", "#413c33", "#61594b", "#8e816b", "#c7b290", "#5b270e", "#974114", "#482e18", "#664323", "#855a31", "#6e481f", "#a26c30", "#d39b4d"]
  const WARM_OF = {}
  pal(Object.fromEntries([...WARMS].map((k, n) => [(WARM_OF[k] = String.fromCharCode(192 + n)), WARM_HEX[n]])))
  // SHOWN[level][key]: the key a lit key shows at that level in a warm light
  const SHOWN = DOWN.map((map, l) => (l < LEVELS - 1 ? map : Object.fromEntries(Object.entries(map).map(([k, d]) => [k, WARM_OF[d] ?? d]))))
  // how light each key is along its chain, 0 to 1, a warm key as its own
  const BRIGHT = {}
  for (const chain of CHAINS) for (let i = 0; i < chain.length; i++) BRIGHT[chain[i]] ??= i / (chain.length - 1)
  for (const k in WARM_OF) BRIGHT[WARM_OF[k]] = BRIGHT[k]

  // A layer drawn as a key buffer in scene px, shared with the lights that answer it, and its box [x, y, w, h] in the sprite
  const LAYER_KEYS = {}
  const LAYER_BOXES = {}
  const layerKeys = (name) => LAYER_KEYS[name]
  function layer(name, box, draw) {
    const b = keys(W, H)
    draw(b)
    LAYER_KEYS[name] = b
    LAYER_BOXES[name] = box
  }
  // A still sprite of layers, the first named on top, cut to its box [x, y, w, h] (its height trimmed to the last drawn row) and
  // drawn in scene px, in their dark keys, with no outline of its own; its pivot is the first drawn px of its lowest row
  const BOXES = {}
  const PIVOTS = {}
  function still(name, names, box) {
    const a = new Array(W * H).fill(".")
    for (const n of names.slice().reverse()) {
      const [lx, ly, lw, lh] = LAYER_BOXES[n]
      const b = LAYER_KEYS[n].a
      for (let y = ly; y < ly + lh; y++) for (let i = y * W + lx; i < y * W + lx + lw; i++) if (b[i] !== ".") a[i] = b[i]
    }
    const [x0, y0, w] = box
    let h = box[3]
    while (h > 1 && !a.slice((y0 + h - 1) * W + x0, (y0 + h - 1) * W + x0 + w).some((k) => k !== ".")) h--
    box = [x0, y0, w, h]
    let pivot = [0, h - 1]
    for (let x = x0; x < x0 + w; x++) {
      if (a[(y0 + h - 1) * W + x] !== ".") {
        pivot = [x - x0, h - 1]
        break
      }
    }
    BOXES[name] = box
    PIVOTS[name] = pivot
    const rows = []
    for (let y = y0; y < y0 + h; y++) rows.push(a.slice(y * W + x0, y * W + x0 + w).join(""))
    sprite(name, { w, h, pivot, edge: "none" }, (c) => c.grid(0, 0, darken(rows.join("\n"))))
  }
  const placed = (name) => ({ asset: name, x: BOXES[name][0] + PIVOTS[name][0], y: BOXES[name][1] + PIVOTS[name][1] })
  // the ms of each run of equal values in a list of 40 ms steps, so an fx draws a run once
  const runs = (list) => list.reduce((ms, v, i) => (i && v === list[i - 1] ? (ms[ms.length - 1] += 40) : ms.push(40), ms), [])

  // ---- the miner's path, which places the side drift he leaves by ----
  // a full walk cycle in px, top pace in px a ms, and where his feet stand at 0 ms (off the left edge)
  const STRIDE = 20
  const SPEED = 0.042
  const FIG_X0 = -16
  // px walked when he stops: the near foot halfway through its swing, 1 px behind him, so it only has to come down
  const STOP_S = STRIDE * (3.5 + Math.acos(0.2) / TAU)
  // ms to slow from top pace to the stop, and to reach it again when he goes
  const EASE_MS = 2 * (STOP - STOP_S / SPEED)
  // px walked on to the second stop, two strides so the same foot comes down; px walked when he is behind the near post
  const ON_S = 2 * STRIDE
  const END_S = 151
  // px walked u ms after he goes, easing to top pace
  const onward = (u) => (u < EASE_MS ? (SPEED / (2 * EASE_MS)) * u * u : SPEED * (u - EASE_MS / 2))
  // ms the walk on takes, easing out and in; when the walk out reaches the near post
  const ON_MS = ON_S / SPEED + EASE_MS
  const END_T = GO2 + (END_S - STOP_S - ON_S) / SPEED + EASE_MS / 2
  // px walked at t ms
  const walked = (t) => {
    if (t < STOP - EASE_MS) return SPEED * t
    if (t < STOP) return STOP_S - (SPEED / (2 * EASE_MS)) * (STOP - t) ** 2
    if (t < GO) return STOP_S
    if (t < GO + ON_MS - EASE_MS) return STOP_S + onward(t - GO)
    if (t < GO + ON_MS) return STOP_S + ON_S - onward(GO + ON_MS - t)
    if (t < GO2) return STOP_S + ON_S
    return Math.min(END_S, STOP_S + ON_S + onward(t - GO2))
  }
  // his feet's column in the scene every 40 ms
  const FIG_X = Array.from({ length: LOOP / 40 }, (_, i) => Math.round(FIG_X0 + walked(i * 40)))
  const figX = (t) => FIG_X[Math.floor((((t % LOOP) + LOOP) % LOOP) / 40)]
  // the row under his soles
  const FIG_Y = 208
  // the near post he goes behind at the end, 22 px wide round where he stands then
  const NEAR_X = FIG_X[FIG_X.length - 1] - 9

  // ---- tunnel shape ----
  // the roof's lowest row at each column, the wall's foot, and the timber
  const ROOF = Array.from({ length: W }, (_, x) => Math.round(35 + 4 * Math.sin(x / 29 + 0.5) + 2.5 * Math.sin(x / 11) + (hash(Math.floor(x / 7), 3) - 0.5) * 3))
  const BASE = Array.from({ length: W }, (_, x) => Math.round(175 + 1.4 * Math.sin(x / 19 + 1) + (hash(Math.floor(x / 6), 21) - 0.5) * 2))
  const roofAt = (x) => ROOF[clamp(x, 0, W - 1)]
  const baseAt = (x) => BASE[clamp(x, 0, W - 1)]
  // the beam along the roof: its top row
  const BEAM_Y = 47
  // timber posts: [centre x, lean of the top in px]
  const POSTS = [[3, 0], [230, 0], [316, 2]]
  // the side drift's portal, behind the near post
  const MOUTH = { x0: NEAR_X - 21, x1: NEAR_X + 47, top: 100 }
  // the air pipe's top row
  const PIPE_Y = 64
  const FAR_RAIL = 182
  const NEAR_RAIL = 193

  // ---- rock ----
  // Rock in beds: wavy lines that dip to the right, pinch and swell; each bed broken into blocks by slanting joints, a lit lip
  // along its top, a shaded underside opening into a crack in places, and grain along the bedding
  // the beds' top rows at each column, from the top
  const BED_TOPS = []
  // each bed's material: 0 plain rock, 1 slate, 2 a dark seam, 3 a pale bed; and its joints' columns and slant
  const BED_KIND = []
  const BED_JOINTS = []
  {
    let y = -44
    for (let k = 0; y < 200; k++) {
      const amp = 1.5 + hash(k, 72) * 2.5
      const lam = 16 + hash(k, 73) * 30
      const ph = hash(k, 74) * 6
      const prev = BED_TOPS[k - 1]
      BED_TOPS.push(Array.from({ length: W }, (_, x) => Math.max(prev ? prev[x] + 2 : -99, Math.round(y + 0.08 * x + amp * Math.sin(x / lam + ph) + 1.1 * Math.sin(x / 6.5 + k)))))
      const thick = 6 + Math.floor(hash(k, 71) * 10)
      const m = hash(k, 75)
      BED_KIND.push(thick < 9 && m < 0.14 ? 2 : m < 0.25 ? 1 : m < 0.38 ? 3 : 0)
      const joints = []
      for (let x = -20 + hash(k, 76) * 20; x < W + 20; x += 18 + hash(k, x | 0) * 44) joints.push(Math.round(x))
      BED_JOINTS.push([joints, (hash(k, 77) - 0.5) * 0.9])
      y += thick
    }
  }
  // each material's keys from the crack up: crack, shade, three bodies, lit, top lip
  const BEDS = [["1", "2", "3", "4", "5", "6", "7"], ["a", "a", "b", "c", "d", "e", "e"], ["0", "1", "1", "2", "2", "3", "4"], ["2", "3", "4", "5", "6", "7", "7"]]
  // fills each column x from row from(x) to row to(x) with rock, dark steps darker
  function rock(b, dark, from, to) {
    for (let x = 0; x < W; x++) {
      let k = 0
      const y1 = to(x)
      for (let y = from(x); y < y1; y++) {
        while (k + 1 < BED_TOPS.length && BED_TOPS[k + 1][x] <= y) k++
        const top = BED_TOPS[k][x]
        const bottom = (BED_TOPS[k + 1] ? BED_TOPS[k + 1][x] : 999) - 1
        const ramp = BEDS[BED_KIND[k]]
        const [joints, slant] = BED_JOINTS[k]
        // the joint left of this px, where it crosses this row, and the next one
        let j = 0
        const lean = Math.round((y - top) * slant)
        const jx = (n) => joints[n] + lean + ((k * 31 + n * 7 + y * 13) % 5 === 0 ? 1 : 0)
        while (j + 1 < joints.length && jx(j + 1) <= x) j++
        const lum = 0.5 + (hash(k * 97 + j, 5) - 0.5) * 0.7 + 0.12 * Math.sin(x / 41 + y / 29)
        let i = clamp(2 + Math.floor(lum * 3), 2, 4) - dark
        const thin = bottom - top < 3
        if (x === jx(j) && !thin) i = 0
        else if (x === jx(j) + 1 && !thin) i += 1
        else if (j + 1 < joints.length && x === jx(j + 1) - 1 && !thin) i -= 1
        else if (y === top) i += hash(k, Math.floor(x / 11)) < 0.6 ? 2 : 1
        else if (y === top + 1 && !thin) i += 1
        else if (y === bottom) i = hash(k * 3, Math.floor(x / 9)) < 0.55 ? 0 : i - 1
        else if ((y - top) % 3 === 2 && hash(Math.floor((x + k * 5) / 5), y) < 0.35) i -= 1
        b.a[y * W + x] = ramp[clamp(i, 0, 6)]
      }
    }
  }
  // a key a step lighter, for the lit side of a crack
  const LIGHTER = { 0: "1", 1: "2", 2: "4", 3: "5", 4: "6", 5: "6", 6: "7", 7: "7", a: "b", b: "c", c: "d", d: "e", e: "e" }
  // a crack wandering down from (x, y): a dark line with its right side lit, forking once
  function crack(b, x, y, long, seed) {
    let cx = x
    for (let j = 0; j < long; j++) {
      cx += hash(j, seed) < 0.3 ? -1 : hash(j, seed) > 0.7 ? 1 : 0
      b.set(cx, y + j, "1")
      b.set(cx + 1, y + j, (xx, yy) => LIGHTER[b.get(xx, yy)] ?? null)
      if (j === Math.floor(long / 2)) crack(b, cx + 1, y + j + 1, Math.floor(long / 3), seed + 7)
    }
  }
  const CRACKS = [[40, 70, 22, 1], [176, 62, 18, 2], [262, 120, 26, 3], [356, 66, 20, 4], [90, 58, 12, 5], [204, 132, 16, 6]]
  layer("rock", [0, 0, W, 180], (b) => {
    rock(b, 0, roofAt, () => 180)
    rock(b, 1, () => 0, roofAt)
    // the roof's underside in shade, the wall under it a little darker
    for (let x = 0; x < W; x++) {
      const r = roofAt(x)
      b.set(x, r - 1, "1")
      b.set(x, r - 2, (k) => (k === "0" ? k : "2"))
      b.set(x, r, (xx, yy) => (b.get(xx, yy) === "7" ? "5" : null))
    }
    for (const [x, y, long, seed] of CRACKS) crack(b, x, y, long, seed)
    // the side drift: its walls going in, a timber set inside and the dark beyond
    const { x0, x1, top } = MOUTH
    for (let y = top; y < 180; y++) {
      for (let x = x0; x < x1; x++) {
        const inset = Math.min(x - x0, x1 - 1 - x, y - top)
        let k
        if (inset < 5) k = b.get(x, y) === "0" ? "0" : (x + y * 2) % 9 < 2 ? "1" : "2"
        else if (inset < 8) k = inset === 5 ? "C" : "B"
        else if (inset < 12) k = "1"
        else k = "0"
        if (y >= 173 && inset >= 5) k = y >= 177 ? "p" : "o"
        b.set(x, y, k)
      }
    }
  })

  // ---- the crystal vein ----
  // a crystal from its foot (x, y) at ang degrees: a pointed prism lit on its upper side, a pale ridge and a bright tip
  function crystal(b, x, y, ang, long, wide) {
    const dx = Math.cos((ang * Math.PI) / 180)
    const dy = Math.sin((ang * Math.PI) / 180)
    const litSide = dy - dx > 0 ? 1 : -1
    const R = long + wide
    for (let py = Math.floor(y - R); py <= Math.ceil(y + R); py++) {
      for (let px = Math.floor(x - R); px <= Math.ceil(x + R); px++) {
        const rx = px + 0.5 - x
        const ry = py + 0.5 - y
        const along = rx * dx + ry * dy
        const side = -rx * dy + ry * dx
        if (along < 0 || along > long) continue
        const tip = long - along
        const half = (wide / 2) * Math.min(1, tip / (wide * 0.9))
        if (Math.abs(side) > half) continue
        let k
        if (tip < 1.6) k = "y"
        else if (Math.abs(side) < 0.55) k = "x"
        else if (side * litSide > 0) k = Math.abs(side) > half - 0.8 ? "w" : "w"
        else k = Math.abs(side) > half - 0.8 ? "u" : "v"
        if (along < 1.2) k = "u"
        b.set(px, py, k)
      }
    }
  }
  // the crack the vein runs along
  const VEIN = [[44, 168], [50, 162], [57, 156], [62, 149], [70, 143], [76, 136], [81, 128], [89, 122], [95, 114], [101, 109], [106, 102]]
  // a place along the crack at u in [0, 1]
  const veinAt = (u) => {
    const f = u * (VEIN.length - 1)
    const i = Math.min(VEIN.length - 2, Math.floor(f))
    const v = f - i
    return [VEIN[i][0] + (VEIN[i + 1][0] - VEIN[i][0]) * v, VEIN[i][1] + (VEIN[i + 1][1] - VEIN[i][1]) * v]
  }
  // pockets of crystals along it: [u along the crack, pocket size, crystals, their longest]
  const POCKETS = [[0.08, 2, 4, 6], [0.27, 4, 7, 13], [0.45, 2, 4, 7], [0.63, 4.5, 8, 15], [0.8, 3, 5, 10], [0.95, 2, 3, 6]]
  // the crystals of each pocket radiating from its middle: [x, y, degrees, long, wide], the small ones first
  const VEIN_CRYSTALS = []
  POCKETS.forEach(([u, size, n, longest], p) => {
    const [cx, cy] = veinAt(u)
    for (let i = 0; i < n; i++) {
      const ang = -180 + ((i + 0.5) / n) * 180 + (hash(p * 13 + i, 91) - 0.5) * 24
      const long = Math.max(3, Math.round(longest * (0.45 + 0.55 * Math.sin((Math.PI * (i + 0.5)) / n)) * (0.8 + 0.4 * hash(p * 13 + i, 92))))
      const a = (ang * Math.PI) / 180
      VEIN_CRYSTALS.push([cx + Math.cos(a) * size * 0.6, cy + Math.sin(a) * size * 0.4, ang, long, long > 9 ? 5 : long > 5 ? 4 : 3])
    }
    for (let i = 0; i < 2; i++) VEIN_CRYSTALS.push([cx - size + i * 2 * size, cy + 1, 120 - i * 60, 3, 2])
  })
  VEIN_CRYSTALS.sort((p, q) => p[3] - q[3])
  layer("vein", [30, 76, 90, 100], (b) => {
    for (let i = 0; i + 1 < VEIN.length; i++) b.line(VEIN[i][0], VEIN[i][1], VEIN[i + 1][0], VEIN[i + 1][1], 1.1, (x, y, u, side) => (side > 0.3 ? "t" : "0"))
    for (const [u, size] of POCKETS) {
      const [cx, cy] = veinAt(u)
      b.oval(cx, cy, size + 2, size * 0.7 + 1.4, (x, y) => (y + 0.5 > cy + size * 0.3 ? "6" : "2"))
      b.oval(cx, cy, size + 1, size * 0.7 + 0.6, "t")
    }
    for (const [x, y, ang, long, wide] of VEIN_CRYSTALS) crystal(b, x, y, ang, long, wide)
  })

  // ---- timber ----
  // wood keys across a beam from its lit side: [lit, light, body, body, shade, dark]
  const WOOD = ["F", "E", "D", "D", "C", "B"]
  // a post from top to bottom, cx its centre at the foot, leaning lean px at the top: lit left edge, grain, knots and a split
  function post(b, cx, top, bottom, lean, seed, split) {
    for (let y = top; y <= bottom; y++) {
      const off = Math.round((lean * (bottom - y)) / (bottom - top))
      for (let i = 0; i < 8; i++) {
        let k = ["F", "E", "D", "D", "D", "C", "C", "B"][i]
        if (i > 1 && i < 6 && hash(i * 7 + seed, Math.floor((y + hash(i, seed) * 20) / 9)) < 0.28) k = "C"
        b.set(cx - 4 + off + i, y, k)
      }
    }
    for (let n = 0; n < 2; n++) {
      const ky = top + 20 + Math.floor(hash(n, seed + 1) * (bottom - top - 40))
      const kx = cx - 1 + Math.round((lean * (bottom - ky)) / (bottom - top)) + (n ? 1 : 0)
      b.oval(kx + 0.5, ky + 1.5, 1.6, 2.2, "C")
      b.rect(kx, ky + 1, 1, 1, "B")
    }
    if (split) {
      for (let y = split[0]; y < split[1]; y++) {
        const off = Math.round((lean * (bottom - y)) / (bottom - top))
        b.set(cx + off + Math.round((y - split[0]) / 9), y, "A")
      }
    }
    // the foot block
    b.rect(cx - 6, bottom - 2, 12, 3, (x, y) => (y === bottom - 2 ? "E" : x === cx + 5 ? "B" : "C"))
  }
  // a cap's end on a post: end grain in rings round the pith
  function capEnd(b, cx, y) {
    const cy = y + 5
    for (let py = y; py < y + 10; py++) {
      for (let px = cx - 6; px < cx + 6; px++) {
        const dx = (px + 0.5 - cx) / 6
        const dy = (py + 0.5 - cy) / 5
        const d = Math.hypot(dx, dy)
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (Math.abs(dx) > 0.84 && Math.abs(dy) > 0.8)) continue
        let k = d < 0.22 ? "C" : Math.abs(d - 0.55) < 0.1 ? "C" : dx + dy < 0 ? "E" : "D"
        if (Math.abs(dx) > 0.84 || Math.abs(dy) > 0.8) k = dx + dy < 0 ? "F" : "B"
        b.set(px, py, k)
      }
    }
  }
  // a beam along x from x0 to x1 at row y, sagging sag px at its middle, lit along its top
  function beam(b, x0, x1, y, rows, sag, seed) {
    for (let x = x0; x < x1; x++) {
      const u = (x - x0) / (x1 - x0)
      const off = Math.round(sag * Math.sin(Math.PI * u))
      for (let j = 0; j < rows; j++) {
        let k = j === 0 ? "F" : j === 1 ? "E" : j === rows - 1 ? "B" : j === rows - 2 ? "C" : "D"
        if (j > 1 && j < rows - 2 && hash(Math.floor((x + hash(j, seed) * 30) / 11), j + seed) < 0.3) k = "C"
        b.set(x, y + j + off, k)
      }
    }
  }
  // boards against the rock: rows of planks rows tall, their ends staggered, gaps dark, a nail at each end
  function boards(b, x0, x1, y0, y1, rows, seed, skip) {
    let n = 0
    for (let y = y1 - rows; y >= y0 - rows + 1; y -= rows + 1, n++) {
      const cut = x0 + 10 + Math.floor(hash(n, seed) * (x1 - x0 - 20))
      for (let x = x0; x < x1; x++) {
        if (skip && skip(x, n)) continue
        for (let j = 0; j < rows; j++) {
          if (y + j < y0) continue
          let k = j === 0 ? "E" : j === rows - 1 ? "C" : "D"
          if (x === cut) k = "B"
          else if (x === cut + 1 || x === x0) k = j === rows - 1 ? "C" : "E"
          b.set(x, y + j, k)
        }
        b.set(x, y + rows, y + rows >= y0 ? "A" : null)
      }
      for (const nx of [x0 + 2, cut - 2, cut + 3, x1 - 3]) if (y + 1 >= y0) b.set(nx, y + 1, "k")
    }
  }
  // a brace from (ax, ay) to (bx, by), 3 px thick, lit on its upper side
  const brace = (b, ax, ay, bx, by) => b.line(ax, ay, bx, by, 1.6, (x, y, u, side) => (side < -0.6 ? "E" : side > 0.6 ? "C" : "D"))
  layer("timber", [0, 26, W, 156], (b) => {
    // boards on the roof between the beam and the rock in two bays, and on the wall behind the cart, one broken
    const roofBoards = (x0, x1, seed) => {
      for (let x = x0; x < x1; x++) for (let y = roofAt(x); y < BEAM_Y; y++) b.set(x, y, "A")
      boards(b, x0, x1, 0, BEAM_Y - 1, 4, seed)
      for (let x = x0; x < x1; x++) for (let y = 0; y < roofAt(x); y++) b.a[y * W + x] = "."
    }
    roofBoards(9, 100, 1)
    roofBoards(236, 310, 2)
    boards(b, 8, 56, 132, 174, 5, 3, (x, n) => n === 2 && x > 24 && x < 39 - (x % 3))
    b.rect(52, 128, 3, 48, (x) => (x === 52 ? "E" : x === 53 ? "D" : "B"))
    // the beam under the roof, sagging between the two right posts, a check where it sags
    beam(b, 0, POSTS[1][0], BEAM_Y, 6, 0, 1)
    beam(b, POSTS[1][0], POSTS[2][0] + 2, BEAM_Y, 6, 3, 2)
    beam(b, POSTS[2][0] + 2, W, BEAM_Y, 6, 0, 3)
    for (let x = 262; x < 286; x++) b.set(x, BEAM_Y + 3 + Math.round(3 * Math.sin((Math.PI * (x - 230)) / 88)) + (x % 7 < 3 ? 0 : 1), "A")
    // posts, caps and wedges; the right post leans and is split
    for (const [cx, lean] of POSTS) {
      post(b, cx, BEAM_Y + 6, baseAt(cx) + 2, lean, cx, cx === POSTS[2][0] ? [70, 118] : null)
      capEnd(b, cx + lean, BEAM_Y - 2)
      // blocking from the cap up to the rock: short blocks stacked, each lit along its top
      for (let y = BEAM_Y - 5, n = 0; y >= roofAt(cx + lean) - 1; y -= 3, n++) {
        const x0 = cx + lean - 5 + (n % 2 ? 1 : -1)
        b.rect(x0, y, 10, 3, (px, py) => (py === y ? "E" : py === y + 2 ? "B" : px === x0 || px === x0 + 9 ? "C" : "D"))
      }
    }
    brace(b, 9, 82, 24, BEAM_Y + 6)
    brace(b, 226, 84, 211, BEAM_Y + 6)
    brace(b, 235, 84, 250, BEAM_Y + 6)
    // the portal of the side drift: two posts and a cap
    const { x0, x1, top } = MOUTH
    for (const px of [x0, x1 - 6]) {
      for (let y = top; y <= baseAt(px) + 1; y++) for (let i = 0; i < 6; i++) b.set(px + i, y, ["F", "E", "D", "D", "C", "B"][i])
    }
    beam(b, x0 - 4, x1 + 4, top - 6, 6, 0, 4)
    // an air pipe along the wall on clamps at the posts, flanged every 48 px, one length broken and sagging
    for (let x = 0; x < W; x++) {
      const sag = x > 344 && x < 384 ? Math.round(((x - 344) * (x - 344)) / 260) : 0
      if (x >= 341 && x < 344) continue
      ;["i", "l", "k", "j", "i", "h"].forEach((k, j) => b.set(x, PIPE_Y + j + sag, k))
      if (x % 48 === 20 || x % 48 === 21) for (let j = -1; j < 7; j++) b.set(x, PIPE_Y + j + sag, j < 1 ? "l" : j > 4 ? "h" : "k")
    }
    for (const [cx, lean] of POSTS) {
      const px = cx + Math.round(lean * 0.8)
      b.rect(px - 5, PIPE_Y - 1, 10, 1, "k")
      b.rect(px - 5, PIPE_Y + 6, 10, 1, "h")
      b.set(px - 3, PIPE_Y - 1, "l")
      b.set(px + 2, PIPE_Y - 1, "l")
    }
  })

  // ---- floor: earth, rubble, sleepers, rails, a puddle ----
  // a stone lit from the upper left: [lit, light, body, shade] keys
  function stone(b, cx, cy, rx, ry, ks = ["6", "5", "4", "3"]) {
    b.oval(cx, cy, rx, ry, (x, y) => {
      const l = -(x + 0.5 - cx) / rx - (y + 0.5 - cy) / ry
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
      if (d > 0.78 && l < 0) return ks[3]
      return l > 0.9 ? ks[0] : l > 0 ? ks[1] : ks[2]
    })
  }
  const PUDDLE = [346, 207, 14, 3.2]
  layer("floor", [0, 166, W, 50], (b) => {
    for (let x = 0; x < W; x++) {
      const top = baseAt(x)
      for (let y = top; y < H; y++) {
        const lum = 0.42 + 0.14 * Math.sin(x / 13 + y / 5) + 0.14 * Math.sin(x / 29 - y / 3 + 1) + (y - 186) / 110
        let k = lum < 0.3 ? "q" : lum < 0.62 ? "r" : "s"
        if (y - top < 2) k = y === top ? "o" : "p"
        b.a[y * W + x] = k
      }
    }
    // worn streaks along the way
    for (let n = 0; n < 40; n++) {
      const x = Math.floor(hash(n, 31) * W)
      const y = 201 + Math.floor(hash(n, 32) * 13)
      b.rect(x, y, 4 + Math.floor(hash(n, 33) * 12), 1, (xx, yy) => (b.get(xx, yy) === "s" ? "r" : "q"))
    }
    // rubble along the wall's foot
    for (let n = 0; n < 34; n++) {
      const x = Math.floor(hash(n, 41) * W)
      const r = 1.6 + hash(n, 42) * 3.2
      stone(b, x, baseAt(x) + 1, r, r * 0.6)
    }
    // sleepers going in under the rails
    for (let sx = 3; sx < W; sx += 15) {
      b.poly([sx + 2, FAR_RAIL - 2, sx + 8, FAR_RAIL - 2, sx + 6, NEAR_RAIL + 6, sx, NEAR_RAIL + 6], (x, y) => {
        const ex = x - sx - 2 + Math.round((y - FAR_RAIL + 2) / 9)
        if (y >= NEAR_RAIL + 4) return "B"
        return ex <= 0 ? "E" : ex >= 4 ? "C" : hash(sx, y >> 2) < 0.25 ? "C" : "D"
      })
    }
    // ballast between the rails
    for (let n = 0; n < 90; n++) {
      const x = Math.floor(hash(n, 51) * W)
      const y = FAR_RAIL + 2 + Math.floor(hash(n, 52) * 10)
      if (b.get(x, y) >= "A" && b.get(x, y) <= "F") continue
      stone(b, x + 0.5, y + 0.5, 1.6, 1.1, ["5", "5", "4", "3"])
    }
    // rails: a lit top, the web, the foot and a shade on what is under them; rusty in patches, a fishplate every 64 px
    for (const [ry, rows] of [[FAR_RAIL, ["l", "k", "i", "h"]], [NEAR_RAIL, ["l", "k", "j", "i", "h"]]]) {
      for (let x = 0; x < W; x++) {
        const rust = hash(Math.floor(x / 7), ry) < 0.3
        rows.forEach((k, j) => b.set(x, ry + j, rust && j > 0 && j < rows.length - 1 ? (j === 1 ? "n" : "m") : k))
        b.set(x, ry + rows.length, (xx, yy) => (b.get(xx, yy) >= "A" && b.get(xx, yy) <= "F" ? "B" : "p"))
      }
      for (let x = 20 + (ry % 7); x < W; x += 64) {
        b.rect(x, ry + 1, 6, rows.length - 2, "j")
        b.set(x + 1, ry + 2, "l")
        b.set(x + 4, ry + 2, "l")
      }
    }
    // a plank dropped by the way, chips of wood and ore
    beam(b, 224, 252, 209, 3, 0, 9)
    for (let n = 0; n < 26; n++) {
      const x = Math.floor(hash(n, 35) * W)
      const y = 200 + Math.floor(hash(n, 36) * 14)
      const kind = hash(n, 37)
      b.rect(x, y, 2, 1, kind < 0.3 ? "E" : kind < 0.45 ? "w" : "5")
      b.rect(x, y + 1, 2, 1, kind < 0.3 ? "C" : kind < 0.45 ? "u" : "3")
    }
    // the puddle: a dark rim, the water and two streaks of what it mirrors
    const [px, py, prx, pry] = PUDDLE
    b.oval(px, py, prx, pry, (x, y) => (Math.hypot((x + 0.5 - px) / prx, (y + 0.5 - py) / pry) > 0.8 ? "Q" : "R"))
    b.rect(px - 7, py - 1, 5, 1, "S")
    b.rect(px + 2, py + 1, 7, 1, "S")
    b.rect(px - 5, py - 1, 2, 1, "T")
  })

  // ---- props: the ore cart, tools, a crate and rope, a sign, a ladder, sleepers, a bucket, the torch ----
  const CART = { x: 8, top: 166, bottom: 186, w: 40 }
  const WHEELS = [17, 39]
  function cart(b) {
    const { x, top, bottom, w } = CART
    // ore heaped over the rim: lumps of rock, rust rock and a crystal or two
    const lumps = []
    for (let n = 0; n < 26; n++) {
      const lx = x + 4 + hash(n, 61) * (w - 8)
      const u = (lx - x - w / 2) / (w / 2)
      const ly = top - 1 - hash(n, 62) * 9 * (1 - u * u)
      lumps.push([lx, ly, 1.8 + hash(n, 63) * 2, n])
    }
    lumps.sort((p, q) => p[1] - q[1])
    for (const [lx, ly, r, n] of lumps) {
      const kind = hash(n, 64)
      stone(b, lx, ly, r, r * 0.8, kind < 0.3 ? ["e", "d", "c", "b"] : kind < 0.4 ? ["x", "w", "v", "u"] : ["6", "5", "4", "3"])
    }
    // the box: plates between seams, rivets, a band, rust running from the rivets
    b.poly([x, top, x + w, top, x + w - 3, bottom, x + 3, bottom], (px, py) => {
      const u = (px - x) / w
      return u < 0.3 ? "k" : u < 0.75 ? "j" : "i"
    })
    for (const sx of [x + 10, x + 20, x + 30]) {
      for (let y = top + 2; y < bottom; y++) b.set(sx, y, "h")
      for (const ry of [top + 4, top + 11, top + 17]) {
        b.set(sx + 1, ry, "l")
        b.set(sx + 1, ry + 1, "h")
        if (hash(sx, ry) < 0.6) b.rect(sx + 1, ry + 2, 1, 2 + Math.floor(hash(sx, ry + 1) * 3), "n")
      }
    }
    b.rect(x + 1, top + 9, w - 2, 1, "h")
    b.rect(x + 1, top + 10, w - 2, 1, "l")
    b.rect(x - 1, top - 2, w + 2, 1, "l")
    b.rect(x - 1, top - 1, w + 2, 1, "k")
    b.rect(x, top, w, 1, "h")
    b.rect(x + 3, bottom, w - 6, 2, (px, py) => (py === bottom ? "h" : "g"))
    // couplers at the ends
    for (const cx of [x - 4, x + w + 1]) {
      b.rect(cx, top + 12, 3, 3, "i")
      b.rect(cx, top + 12, 3, 1, "k")
    }
    // wheels on the near rail: a dark web with four spokes, a lit tyre and a bright hub
    for (const wx of WHEELS) {
      const cy = NEAR_RAIL - 4.5
      b.oval(wx + 0.5, cy, 4.5, 4.5, (px, py) => {
        const dx = px + 0.5 - wx - 0.5
        const dy = py + 0.5 - cy
        const d = Math.hypot(dx, dy)
        if (d < 1.2) return "l"
        if (d > 3.4) return dx + dy < 0 ? "k" : "i"
        return Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6 ? "j" : "h"
      })
      b.rect(wx - 1, bottom - 1, 3, 2, "i")
    }
  }
  // a pick leaning on the wall: a handle and a curved head with two points
  function pick(b) {
    b.line(97, 177, 90, 141, 1.3, (x, y, u, side) => (side < 0 ? "E" : "C"))
    for (let i = -8; i <= 8; i++) {
      const y = 140 + Math.round((i * i) / 18) - Math.round(i / 6)
      b.set(90 + i, y, Math.abs(i) > 6 ? "k" : "j")
      b.set(90 + i, y + 1, Math.abs(i) > 6 ? null : "h")
    }
    b.rect(89, 138, 3, 4, (x, y) => (y === 138 ? "l" : "i"))
  }
  // a crate of planks in a frame with a brace, a coil of rope on it and its end hanging down the front
  const CRATE = [238, 150, 28, 26]
  function crate(b) {
    const [x, y, w, h] = CRATE
    b.rect(x, y, w, h, (px, py) => ((py - y) % 6 === 5 ? "B" : (py - y) % 6 === 0 ? "E" : "D"))
    b.line(x + 3, y + h - 3, x + w - 3, y + 3, 1.5, (px, py, u, side) => (side < -0.5 ? "E" : side > 0.5 ? "C" : "D"))
    for (let i = 0; i < w; i++) {
      for (const [py, k] of [[y, "F"], [y + 1, "E"], [y + 2, "C"], [y + h - 3, "E"], [y + h - 2, "D"], [y + h - 1, "B"]]) b.set(x + i, py, k)
    }
    for (let j = 0; j < h; j++) {
      for (const [px, k] of [[x, "F"], [x + 1, "E"], [x + 2, "C"], [x + w - 3, "E"], [x + w - 2, "C"], [x + w - 1, "B"]]) b.set(px, y + j, k)
    }
    for (const [px, py] of [[x + 1, y + 1], [x + w - 2, y + 1], [x + 1, y + h - 2], [x + w - 2, y + h - 2]]) b.set(px, py, "k")
    // the coil: turns of rope as rings, twisted, lit along the top
    const [cx, cy] = [x + 13, y - 2]
    for (let py = cy - 5; py < cy + 5; py++) {
      for (let px = cx - 11; px < cx + 11; px++) {
        const d = Math.hypot((px + 0.5 - cx) / 10, (py + 0.5 - cy) / 3.6)
        if (d > 1 || d < 0.42) continue
        const f = (d - 0.42) / 0.193
        const ring = Math.floor(f)
        const twist = (px + ring * 2) % 4 === 0
        b.set(px, py, f - ring > 0.72 ? "L" : twist ? "M" : py < cy ? "O" : "N")
      }
    }
    b.oval(cx, cy - 0.5, 3.6, 1.2, "B")
    for (let j = 0; j < 14; j++) b.rect(x + 22 + Math.round(Math.sin(j / 2.5)), y + 1 + j, 2, 1, (px) => (px === x + 22 + Math.round(Math.sin(j / 2.5)) ? "N" : "M"))
  }
  // a shovel leaning on the crate: a D grip, the shaft and the blade on the floor
  function shovel(b) {
    b.line(276, 168, 268, 132, 1.3, (x, y, u, side) => (side < 0 ? "E" : "C"))
    b.rect(266, 128, 5, 1, "D")
    b.rect(266, 131, 5, 1, "C")
    b.rect(266, 128, 1, 4, "D")
    b.rect(270, 128, 1, 4, "C")
    b.poly([273, 166, 281, 166, 282, 174, 277, 178, 272, 174], (x, y) => (x < 275 ? "k" : x === 277 && y < 175 ? "l" : x > 279 ? "i" : "j"))
  }
  // a sign nailed to the post: a plank with a scratched arrow to the side drift and a few marks
  function sign(b) {
    const [x, y] = [218, 104]
    b.rect(x, y, 25, 9, (px, py) => (py === y ? "E" : py === y + 8 ? "B" : py === y + 7 ? "C" : "D"))
    b.set(x + 1, y + 1, "k")
    b.set(x + 23, y + 1, "k")
    for (let i = 3; i < 14; i++) {
      b.set(x + i, y + 4, "B")
      b.set(x + i, y + 5, "E")
    }
    for (const [dx, dy] of [[4, 3], [5, 2], [4, 5], [5, 6]]) b.set(x + dx, y + dy, "B")
    for (const mx of [17, 19, 21]) {
      b.rect(x + mx, y + 2, 1, 4, "B")
      b.set(x + mx + 1, y + 5, "E")
    }
  }
  // a broken ladder leaning on the wall: one side snapped with its top lying below, a rung gone, one hanging
  function ladder(b) {
    const rail = (ax, ay, bx, by) => b.line(ax, ay, bx, by, 1.5, (x, y, u, side) => (side < 0 ? "E" : "C"))
    rail(188, 177, 200, 104)
    rail(202, 177, 210, 132)
    b.set(210, 131, "A")
    b.set(211, 132, "A")
    for (let n = 0; n < 8; n++) {
      if (n === 3) continue
      const y = 170 - n * 9
      const lx = Math.round(188 + ((177 - y) * 12) / 73)
      const rx = Math.round(202 + ((177 - y) * 8) / 45)
      if (y < 132) {
        if (n === 6) b.line(lx + 1, y, lx + 8, y + 6, 0.6, "D")
        continue
      }
      b.rect(lx + 1, y, rx - lx - 1, 1, "D")
      b.rect(lx + 1, y + 1, rx - lx - 1, 1, "B")
    }
    b.line(205, 176, 226, 172, 1.5, (x, y, u, side) => (side < 0 ? "E" : "C"))
  }
  // spare timbers stacked by the wall: long beams lit along the top, their near ends in end grain
  function stack(b) {
    for (const [x, y, long] of [[326, 171, 44], [330, 165, 38], [324, 159, 30]]) {
      beam(b, x, x + long, y, 6, 0, x)
      b.rect(x + long, y, 4, 6, (px, py) => (py === y ? "F" : (px + py) % 3 === 0 ? "C" : px === x + long + 3 ? "B" : "E"))
      b.set(x + long + 1, y + 3, "C")
    }
  }
  // a tin bucket with two bands and a wire handle
  function bucket(b) {
    const [x, y] = [366, 196]
    b.poly([x, y, x + 13, y, x + 11, y + 12, x + 2, y + 12], (px, py) => (px < x + 4 ? "k" : px > x + 9 ? "i" : "j"))
    b.rect(x - 1, y - 1, 15, 1, "l")
    b.rect(x, y, 13, 1, "h")
    for (const by of [y + 4, y + 9]) b.rect(x + 1, by, 12, 1, "i")
    for (let i = 0; i <= 12; i++) b.set(x + i, y - 2 - Math.round(3 * Math.sin((Math.PI * i) / 12)), "i")
  }
  // the torch on its iron bracket: a plate with two bolts, an arm, a ring, the stick and its wrapped head
  const TORCH = [296, 88]
  function torch(b) {
    b.rect(282, 95, 4, 11, (x, y) => (x === 282 ? "k" : x === 285 ? "h" : "j"))
    b.set(283, 97, "l")
    b.set(283, 103, "l")
    b.rect(286, 99, 7, 2, (x, y) => (y === 99 ? "k" : "i"))
    b.line(292.5, 114, 296.5, 91, 1.5, (x, y, u, side) => (side < -0.5 ? "E" : side > 0.5 ? "B" : "D"))
    b.rect(292, 98, 4, 1, "l")
    b.rect(292, 99, 1, 3, "j")
    b.rect(295, 99, 1, 3, "i")
    b.rect(292, 101, 4, 1, "h")
    for (let y = 88; y < 94; y++) b.rect(293, y, 7, 1, (x) => (y === 88 ? "A" : x === 293 ? "M" : x === 299 ? "L" : (x + y) % 3 === 0 ? "M" : "N"))
  }
  // loose rocks on the floor: [x, y, rx]
  const ROCKS = [[118, 211, 3], [126, 213, 1.8], [252, 210, 2.6], [288, 212, 3.4], [212, 205, 2.2], [320, 211, 2], [64, 213, 2.4], [178, 210, 1.8]]
  layer("props", [0, 92, W, 124], (b) => {
    cart(b)
    pick(b)
    crate(b)
    shovel(b)
    sign(b)
    ladder(b)
    stack(b)
    bucket(b)
    torch(b)
    for (const [x, y, r] of ROCKS) stone(b, x, y, r, r * 0.65)
  })
  // everything behind the miner as one picture
  still("tunnel", ["props", "timber", "floor", "vein", "rock"], [0, 0, W, H])

  // ---- the torch's flame: three drawings held a beat each, on an uneven round that fits the loop ----
  // its tongues' heights for columns -3 to 3, and the beats: [drawing, ms] ...
  const FLAMES = [[3, 6, 10, 13, 9, 5, 2], [2, 7, 11, 11, 12, 6, 3], [4, 8, 12, 10, 7, 4, 2]]
  const FLAME_BEATS = [[0, 120], [1, 80], [2, 120], [1, 80], [0, 160], [2, 80], [1, 120], [0, 80], [2, 160], [1, 120], [0, 80], [2, 120],
    [0, 160], [1, 80], [2, 120], [0, 80], [2, 40], [1, 200]]
  const FLAME_ROUND = FLAME_BEATS.reduce((s, [, ms]) => s + ms, 0)
  // which drawing the flame shows at t ms, for what it lights
  const flameAt = (t) => {
    let u = ((t % FLAME_ROUND) + FLAME_ROUND) % FLAME_ROUND
    for (const [f, ms] of FLAME_BEATS) {
      if (u < ms) return f
      u -= ms
    }
    return 0
  }
  // a frame for each beat of the flame
  const TORCH_MS = Array(LOOP / FLAME_ROUND).fill(FLAME_BEATS.map(([, ms]) => ms)).flat()
  fx("torch_flame", { w: 9, h: 14, pivot: [4, 13], loop: true, ms: TORCH_MS }, (c) => {
    const tall = FLAMES[flameAt(c.t)]
    for (let i = 0; i < 7; i++) {
      for (let j = 0; j < tall[i]; j++) {
        const top = tall[i] - j
        const k = top <= 1 ? (tall[i] > 9 ? "G" : "H") : top <= 3 || i === 0 || i === 6 ? "H" : top <= 5 || i === 1 || i === 5 ? "I" : j < 4 && i > 1 && i < 5 ? "K" : "J"
        c.px(i + 1, 13 - j, k)
      }
    }
  })

  // ---- water dripping off the beam into the puddle, five times a loop ----
  const DRIP_X = 346
  const DRIP_ROUND = 2000
  const DRIP_BOX = [DRIP_X - 14, BEAM_Y + 4, 29, PUDDLE[1] + 4 - BEAM_Y - 4]
  // the drop's px at t ms in its box, [x, y, key]: it swells for 760 ms, falls 160 px in 440 ms, splashes and rings out to 1800 ms
  function dripPx(t) {
    const out = []
    // a drop shows only where light reaches it, in its keys at that level
    const drop = (x, y, k) => {
      const l = levelAt(x + DRIP_BOX[0], y + DRIP_BOX[1], t)
      if (l) out.push([x, y, DOWN[l][k]])
    }
    const u = t % DRIP_ROUND
    const x = DRIP_X - DRIP_BOX[0]
    const top = BEAM_Y + 6 - DRIP_BOX[1]
    const floor = PUDDLE[1] - DRIP_BOX[1]
    if (u < 760) {
      const g = Math.floor(u / 190)
      drop(x, top, "S")
      if (g >= 1) drop(x, top + 1, g >= 2 ? "S" : "R")
      if (g >= 3) drop(x, top + 2, "T")
    } else if (u < 1200) {
      const f = (u - 760) / 440
      const y = top + 2 + Math.round((floor - top - 2) * f * f)
      drop(x, y, "T")
      drop(x, y - 1, "S")
      if (f > 0.5) drop(x, y - 2, "R")
    } else if (u < 1800) {
      const a = (u - 1200) / 600
      if (a < 0.25) {
        drop(x - 1, floor - 2, "T")
        drop(x + 1, floor - 3, "S")
      }
      // rings on the water only, growing and fading
      const [px, py, prx, pry] = PUDDLE
      for (const [r0, k] of [[1 + a * 11, a < 0.6 ? "T" : "S"], [a * 6, "S"]]) {
        if (r0 < 1.5) continue
        for (let i = 0; i < 48; i++) {
          const ang = (i / 48) * TAU
          const rx = Math.round(DRIP_X + r0 * Math.cos(ang))
          const ry = Math.round(py + r0 * 0.24 * Math.sin(ang))
          if (Math.hypot((rx + 0.5 - px) / prx, (ry + 0.5 - py) / pry) > 0.78) continue
          drop(rx - DRIP_BOX[0], ry - DRIP_BOX[1], k)
        }
      }
    }
    return out
  }

  // ---- dust drifting on closed paths, seen in the light, each going round a whole number of times: [x, y, reach x, reach y, rounds x, rounds y, phase] ----
  const DUST = [[262, 96, 14, 8, 2, 3, 0.4], [300, 120, 10, 12, 3, 2, 2.1], [318, 76, 16, 6, 2, 2, 4.0], [70, 120, 12, 9, 2, 3, 1.3],
    [110, 150, 14, 7, 3, 2, 5.2], [196, 98, 18, 10, 2, 2, 3.3], [40, 96, 10, 8, 3, 5, 0.9], [244, 140, 12, 6, 2, 3, 2.7]]
  // a mote's px at t ms in the scene, [x, y, key], or nothing where it is out of the light
  function motePx([x, y, rx, ry, kx, ky, ph], t) {
    const a = (TAU * t) / LOOP
    const mx = Math.round(x + rx * Math.sin(kx * a + ph))
    const my = Math.round(y + ry * Math.sin(ky * a + ph * 1.7))
    // a mote shows only in the light, in its key at that level
    const l = levelAt(mx, my, t)
    return l >= 2 ? [mx, my, SHOWN[l]["7"]] : ""
  }

  // ---- the miner ----
  // His canvas, with the foot column and the row under his soles
  const FIG = { w: 32, h: 40, fx: 14, fy: 37 }
  // the near arm's angle with the lantern up, in degrees (0 forward, 90 down)
  const ARM_UP = -35
  const ARM_HANG = 46
  const FAR_HANG = 84
  // a foot's place from his middle and its lift, in px, a distance s into the walk: planted, then swung ahead
  const gait = (s, far) => {
    const c = s / STRIDE + (far ? 0.5 : 0)
    const ph = c - Math.floor(c)
    if (ph < 0.5) return [5 - STRIDE * ph, 0]
    const u = (ph - 0.5) * 2
    return [-5 + 5 * (1 - Math.cos(Math.PI * u)), 2.6 * Math.sin(Math.PI * u)]
  }
  // his two looks, the same raise at each: [stop, raise, raised, lower, go] in ms
  const LOOKS = [[STOP, RAISE, RAISED, LOWER, GO], [STOP2, RAISE2, RAISED2, LOWER2, GO2]]
  // his pose at t ms: feet [x, lift], hip drop, breath (up is -1), the arms' angles, the lantern's swing at its foot (px),
  // look (head up at the wall), hem and scarf stir
  function poseAt(t) {
    const s = walked(t)
    const bx = FIG_X0 + s
    const x = Math.round(bx)
    const n = LOOKS.findIndex(([a, , , , b]) => t >= a && t < b)
    const walking = n < 0
    // the beats of the look he is in
    const [STOP, RAISE, RAISED, LOWER, GO] = LOOKS[Math.max(0, n)]
    const feet = [false, true].map((far) => {
      const [rel, lift] = gait(s, far)
      return [Math.round(bx + rel) - x, lift]
    })
    if (!walking) feet[0][1] *= 1 - span(t, STOP, STOP + 120) + span(t, GO - 120, GO)
    const c = s / STRIDE
    const ph = c - Math.floor(c)
    const q = ph % 0.5
    const walkNear = ARM_HANG + 6 * Math.cos(TAU * ph)
    const walkFar = 90 - 24 * Math.cos(TAU * ph)
    const walkSway = 1.2 * Math.sin(TAU * ph - 1.2)
    let drop = q < 0.12 || q >= 0.38 ? 1 : 0
    let breath = 0
    let arm = walkNear
    let farArm = walkFar
    let sway = walkSway
    let look = 0
    let hem = q < 0.25 ? -1 : 0
    if (!walking) {
      drop = t >= STOP + 80 && t < STOP + 200 ? 1 : 0
      breath = t >= RAISED + 200 && t < LOWER - 200 ? -1 : 0
      const stand = easeIO(span(t, STOP, STOP + 240))
      const go = easeIO(span(t, GO - 200, GO))
      const up = easeIO(span(t, RAISE, RAISED)) - easeIO(span(t, LOWER, GO))
      arm = walkNear + (ARM_HANG - walkNear) * stand
      arm += (ARM_UP - arm) * up
      farArm = walkFar + (FAR_HANG - walkFar) * stand * (1 - go)
      // the lantern swings on after the stop and dies away; it lags the raise and the lowering and is still while held
      sway = walkSway * Math.cos((TAU * (t - STOP)) / 400) * Math.max(0, 1 - (t - STOP) / 360)
      if (t >= RAISE + 80 && t < RAISE + 280) sway = -1
      else if (t >= RAISED - 40 && t < RAISED + 80) sway = 1
      else if (t >= LOWER + 80 && t < LOWER + 280) sway = 1
      else if (t >= GO - 40) sway = -1
      look = t >= RAISE + 200 && t < LOWER + 200 ? 1 : 0
      hem = t < STOP + 160 || (t >= RAISED + 360 && t < RAISED + 520) ? 1 : 0
    }
    return {
      near: [feet[0][0], Math.round(feet[0][1])], far: [feet[1][0], Math.round(feet[1][1])], drop, breath,
      arm: walking ? 3 * Math.round(arm / 3) : Math.round(arm), farArm: 3 * Math.round(farArm / 3), sway: Math.round(sway), look, hem,
    }
  }
  // He faces right: far arm, legs, coat, satchel, head and helmet, scarf, near arm, lantern and mitten, each lined in black where
  // it crosses him
  function drawMiner(p) {
    const b = keys(FIG.w, FIG.h)
    const owner = new Array(FIG.w * FIG.h).fill(0)
    const X = (x) => FIG.fx + x
    const Y = (y) => FIG.fy - 1 + y
    // draws one part: with line, a black ring first where it lies over parts already drawn; only its own box is read
    const part = (id, line, draw) => {
      const q = keys(FIG.w, FIG.h)
      draw(q)
      const [x0, y0, x1, y1] = q.box
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (q.a[y * FIG.w + x] !== ".") b.set(x, y, q.a[y * FIG.w + x])
      if (line) {
        for (let y = y0 - 1; y <= y1 + 1; y++) {
          for (let x = x0 - 1; x <= x1 + 1; x++) {
            if (q.get(x, y) !== "." || owner[y * FIG.w + x] === 0 || owner[y * FIG.w + x] === id) continue
            if (q.get(x - 1, y) !== "." || q.get(x + 1, y) !== "." || q.get(x, y - 1) !== "." || q.get(x, y + 1) !== ".") b.set(x, y, "U")
          }
        }
      }
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (q.a[y * FIG.w + x] !== ".") owner[y * FIG.w + x] = id
    }
    const hipY = -13 + p.drop
    const up = p.drop + p.breath
    const L = 5.6
    // a leg from the hip to the ankle over a knee bent forward, and its boot
    const leg = (q, hx, [fx, lift], far) => {
      const ax = fx
      const ay = -2 - lift
      const dx = ax - hx
      const dy = ay - hipY
      const d = Math.hypot(dx, dy)
      let kx = (hx + ax) / 2
      let ky = (hipY + ay) / 2
      if (d < 2 * L) {
        const h = Math.sqrt(L * L - (d / 2) ** 2)
        kx += (dy / d) * h
        ky += (-dx / d) * h
      }
      const key = (x, y, u, side) => (far ? "&" : side > 0.7 ? "&" : "*")
      q.line(X(hx) + 0.5, Y(hipY) + 0.5, X(kx) + 0.5, Y(ky) + 0.5, 1.5, key)
      q.line(X(kx) + 0.5, Y(ky) + 0.5, X(ax) + 0.5, Y(ay) + 0.5, 1.5, key)
      const sole = -lift
      q.rect(X(ax - 1), Y(sole - 2), 3, 2, far ? "(" : ")")
      q.rect(X(ax - 1), Y(sole), 5, 1, "(")
      q.rect(X(ax + 2), Y(sole - 1), 1, 1, far ? "(" : ")")
    }
    // an arm from the shoulder at deg degrees, 8.5 px to the hand
    const armAt = (sx, sy, deg) => {
      const a = (deg * Math.PI) / 180
      return [sx + 8.5 * Math.cos(a), sy + 8.5 * Math.sin(a), Math.cos(a), Math.sin(a)]
    }
    // the far arm, behind him, its hand a shade darker
    part(1, false, (q) => {
      const [hx, hy] = armAt(-1, -21 + up, p.farArm)
      q.line(X(-1) + 0.5, Y(-21 + up) + 0.5, X(hx) + 0.5, Y(hy) + 0.5, 1.5, "V")
      q.rect(X(Math.round(hx) - 1), Y(Math.round(hy) - 1), 3, 3, "$")
    })
    part(2, true, (q) => leg(q, -1, p.far, true))
    part(3, true, (q) => leg(q, 0, p.near, false))
    // the coat: shoulders to a hem over the thighs, a placket, a belt with a buckle
    part(4, true, (q) => {
      const h = p.hem
      q.poly([X(-3.5), Y(-22 + up), X(3), Y(-22 + up), X(4.5), Y(-18 + up), X(5 + h), Y(-8), X(-5.5 + h), Y(-8), X(-4.5), Y(-17 + up)], (x, y) => {
        const rx = x - FIG.fx
        const ry = y - (FIG.fy - 1)
        if (ry === -14 + up) return rx === 2 ? "?" : "{"
        if (ry === -9) return "V"
        if (rx <= -3 || (rx === -2 && ry > -12)) return "V"
        if (rx === 3 && ry > -20 + up) return "V"
        if (ry <= -21 + up && rx < 2) return "X"
        return rx >= 4 ? "X" : "W"
      })
    })
    // the satchel at his back hip on its strap across the chest
    part(5, true, (q) => {
      q.rect(X(-7), Y(-15 + up), 4, 4, (x, y) => (y === Y(-15 + up) ? "*" : "{"))
      for (let i = 0; i < 6; i++) q.set(X(2 - i), Y(-21 + up + Math.round(i * 1.1)), "{")
    })
    // the head in profile: skin, hair at the back, an ear and an eye under the brim
    part(6, false, (q) => {
      q.rect(X(-1), Y(-27 + up), 5, 5, "%")
      q.rect(X(-1), Y(-23 + up), 2, 1, "$")
      q.rect(X(-3), Y(-27 + up), 2, 4, "^")
      q.set(X(-1), Y(-25 + up), "$")
      q.set(X(4), Y(-25 + up), "%")
      q.set(X(2), Y(-26 - p.look + up), "U")
    })
    // the helmet: a dome with a ridge and a brim, its front lifted when he looks up
    part(7, false, (q) => {
      q.rect(X(-2), Y(-32 + up), 5, 1, "?")
      q.rect(X(-3), Y(-31 + up), 7, 1, (x) => (x < X(0) ? "?" : "@"))
      q.rect(X(-3), Y(-30 + up), 8, 2, (x, y) => (x === X(0) ? "?" : x >= X(4) || y === Y(-29 + up) ? "!" : "@"))
      for (let i = -4; i <= 5; i++) q.set(X(i), Y(-28 + up - (p.look && i >= 3 ? 1 : 0)), i === 5 ? "@" : "!")
    })
    // the scarf round his neck, its tail behind him
    part(8, false, (q) => {
      q.rect(X(-2), Y(-22 + up), 5, 1, "=")
      q.rect(X(-2), Y(-21 + up), 4, 1, "+")
      q.set(X(-3), Y(-21 + up), "+")
      q.set(X(-4), Y(-20 + up + (p.hem < 0 ? -1 : 0)), "+")
    })
    // the near arm, the lantern hanging from its hand (its body moved toward its swing, the bail halfway) and the mitten over it
    const [hx, hy] = armAt(1, -21 + up, p.arm)
    const hX = Math.round(hx)
    const hY = Math.round(hy)
    part(9, true, (q) => {
      q.line(X(1) + 0.5, Y(-21 + up) + 0.5, X(hx) + 0.5, Y(hy) + 0.5, 1.5, (x, y, u, side) => (u > 0.86 ? "V" : side < -0.6 ? "X" : "W"))
    })
    const LANTERN = [".hhh.", ".h.h.", ".iki.", "ijkji", "iJKJi", "iJKJi", "iIJIi", ".hih."]
    part(10, true, (q) => {
      LANTERN.forEach((row, j) => {
        const off = j === 0 ? 0 : j === 1 ? Math.round(p.sway / 2) : p.sway
        ;[...row].forEach((k, i) => { if (k !== ".") q.set(X(hX - 2 + i + off), Y(hY + j), k) })
      })
    })
    part(11, true, (q) => {
      q.rect(X(hX - 1), Y(hY - 1), 3, 3, "%")
      q.set(X(hX - 1), Y(hY + 1), "$")
    })
    // the outer line all round, then line px with no colour round them go and clear px shut inside him are lined; all within
    // 2 px of his box
    const bx0 = Math.max(0, b.box[0] - 2)
    const by0 = Math.max(0, b.box[1] - 2)
    const bx1 = Math.min(FIG.w - 1, b.box[2] + 2)
    const by1 = Math.min(FIG.h - 1, b.box[3] + 2)
    const out = b.a.slice()
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        if (b.get(x, y) !== ".") continue
        if (b.get(x - 1, y) !== "." || b.get(x + 1, y) !== "." || b.get(x, y - 1) !== "." || b.get(x, y + 1) !== ".") out[y * FIG.w + x] = "U"
      }
    }
    b.a.splice(0, b.a.length, ...out)
    const colour = (x, y) => b.get(x, y) !== "." && b.get(x, y) !== "U"
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        if (b.get(x, y) !== "U") continue
        let any = false
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) any = any || colour(x + i, y + j)
        if (!any) b.a[y * FIG.w + x] = "."
      }
    }
    const outside = new Uint8Array(FIG.w * FIG.h).fill(1)
    const stack = []
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        outside[y * FIG.w + x] = 0
        if (x === bx0 || x === bx1 || y === by0 || y === by1) stack.push(x, y)
      }
    }
    while (stack.length) {
      const y = stack.pop()
      const x = stack.pop()
      if (x < bx0 || y < by0 || x > bx1 || y > by1 || outside[y * FIG.w + x] || b.get(x, y) !== ".") continue
      outside[y * FIG.w + x] = 1
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1)
    }
    for (let i = 0; i < b.a.length; i++) if (b.a[i] === "." && !outside[i]) b.a[i] = "U"
    return { rows: b.rows(), lantern: [X(hX + p.sway), Y(hY + 5)] }
  }
  // his frames: a drawing every 40 ms, a run of the same drawing joined into one frame
  const MINER_FRAMES = []
  {
    const drawn = {}
    for (let t = 0; t < LOOP; t += 40) {
      const pose = poseAt(t)
      const key = JSON.stringify(pose)
      const f = (drawn[key] ??= drawMiner(pose))
      const last = MINER_FRAMES[MINER_FRAMES.length - 1]
      if (last && last.rows === f.rows) last.ms += 40
      else MINER_FRAMES.push({ ...f, ms: 40, at: t })
    }
  }
  anim("miner", { w: FIG.w, h: FIG.h, pivot: [FIG.fx, FIG.fy], figure: true, points: { lantern: MINER_FRAMES.map((f) => f.lantern) } },
    ...MINER_FRAMES.map((f) => frame({ ms: f.ms }, grid(0, 0, f.rows))))
  // the lantern's glass in the scene at t ms
  const lanternAt = (t) => {
    const u = ((t % LOOP) + LOOP) % LOOP
    const f = MINER_FRAMES.findLast((g) => g.at <= u)
    return [figX(u) - FIG.fx + f.lantern[0], FIG_Y - FIG.fy + f.lantern[1]]
  }

  // ---- the near silhouettes: a post he goes behind, its cap, a brace and rubble, and a chain that sways ----
  layer("front", [NEAR_X - 14, 0, 70, H], (b) => {
    const x = NEAR_X
    b.rect(x, 0, 22, H, (px) => (px === x + 1 || px === x + 14 ? "]" : "["))
    b.rect(x - 6, 0, 34, 12, (px, py) => (py === 11 ? "]" : "["))
    b.line(x + 21, 46, x + 48, 0, 3, "[")
    for (const [cx, cy, r] of [[x - 6, 214, 9], [x + 30, 215, 8], [x + 12, 216, 12]]) b.oval(cx, cy, r, r * 0.7, (px, py) => (py < cy - r * 0.5 ? "]" : "["))
  })
  still("front", ["front"], [NEAR_X - 14, 0, 70, H])
  // the chain from the roof to a hook, its links alternately face on and edge on, swinging 2 px at the hook five times a loop
  // (its phase puts a step of the hook on the loop's first frame)
  const CHAIN = [306, 104]
  // its column at row y, swung at t ms
  const chainAt = (t, y) => 8 + Math.round((2.2 * Math.sin((TAU * 5 * t) / LOOP + 0.235) * y) / CHAIN[1])
  // a frame for each run of steps where no link moves
  const CHAIN_MS = runs(Array.from({ length: LOOP / 40 }, (_, i) => Array.from({ length: CHAIN[1] + 1 }, (_, y) => chainAt(i * 40, y)).join()))
  // the chain's rows as offsets from its column with their keys: a link's eight rows, face on then edge on, and the hook's five; each
  // row made once at every column
  const LINK_ROWS = [[[-1, "["], [0, "]"], [1, "["]], [[-1, "["], [1, "["]], [[-1, "["], [1, "["]], [[-1, "["], [0, "]"], [1, "["]], [[0, "["]], [[0, "]"]], [[0, "["]], [[0, "["]]]
  const HOOK_ROWS = [[[0, "["]], [[-1, "["], [0, "["], [1, "["]], [[0, "["], [3, "["]], [[0, "["], [3, "["]], [[1, "]"], [2, "]"]]]
  const rowsAt = (list) => list.map((cells) => Array.from({ length: 16 }, (_, x) => {
    const row = Array(16).fill(".")
    for (const [dx, k] of cells) if (x + dx >= 0 && x + dx < 16) row[x + dx] = k
    return row.join("")
  }))
  const LINK_AT = rowsAt(LINK_ROWS)
  const HOOK_AT = rowsAt(HOOK_ROWS)
  fx("chain", { w: 16, h: CHAIN[1] + 8, pivot: [0, 0], loop: true, ms: CHAIN_MS }, (c) => {
    const rows = []
    for (let y = 0; y < CHAIN[1]; y++) rows.push(LINK_AT[y % 8][chainAt(c.t, y)])
    for (const row of HOOK_AT) rows.push(row[chainAt(c.t, CHAIN[1])])
    while (rows.length < CHAIN[1] + 8) rows.push(".".repeat(16))
    c.grid(0, 0, rows.join("\n"))
  })

  // ---- the lights: the lantern, the vein and the torch ----
  // A warm light is [x, y, power, reach, falloff, squash]: at d px, its rows counted squash times, it gives
  // power * (1 - d / reach) ** falloff, which sets the level of what it reaches. The vein lights the wall round it at still levels,
  // and its colour breathes in a veil
  // the level marks, weakest first
  const MARKS = [0.06, 0.15, 0.28, 0.45, 0.68]
  const levelOf = (v) => {
    let n = 0
    while (n < LEVELS && v > MARKS[n]) n++
    return n
  }
  // the radius inside which a light passes each mark, squared
  const rings = ([, , p, r, f]) => MARKS.map((m) => (m < p ? (r * (1 - (m / p) ** (1 / f))) ** 2 : 0))
  // how far the lantern is held up at the vein, and lifted high at the timber set, at t ms, 0 to 1
  const raisedAt = (t) => easeIO(span(t, RAISE, RAISED)) - easeIO(span(t, LOWER, GO))
  const highAt = (t) => easeIO(span(t, RAISE2, RAISED2)) - easeIO(span(t, LOWER2, GO2))
  // how near he is to the side drift at t ms, 0 to 1
  const exitAt = (t) => easeIO(span(t, GO2, GO2 + 400))
  // the lantern's light, round on the lantern: the scene's main light, the brightest held up, reaching up the wall to the vein; lifted
  // high it reaches taller, up the timber set to the roof; a little wider as he nears the side drift; its reach flickers a px or two
  // every 80 ms; it comes in from the dark at the loop's start, and at its end, hidden behind the near post, he carries it on along
  // the side drift at his pace while it shrinks and fades
  const lanternLightAt = (t) => {
    const [x, y] = lanternAt(t)
    const up = raisedAt(t)
    const high = highAt(t)
    const away = span(t, DIM, LOOP - 40)
    const on = span(t, 0, 440) * (1 - away)
    const flick = Math.round((hash(Math.floor(t / 80), 9) - 0.5) * 3)
    const reach = (78 + 32 * up + 21 * high + 6 * exitAt(t) + flick) * (1 - 0.5 * away)
    return [x + Math.round(SPEED * Math.max(0, t - END_T)), y, (1.15 + 0.15 * up + 0.3 * high) * on, reach, 1 + 0.1 * up - 0.2 * high, 1 - 0.2 * up - 0.25 * high]
  }
  // the lantern's light every 40 ms, worked out once for the light and for what shows in it
  const LANTERN_LIGHTS = Array.from({ length: LOOP / 40 }, (_, i) => lanternLightAt(i * 40))
  const lanternLight = (t) => LANTERN_LIGHTS[Math.floor((((t % LOOP) + LOOP) % LOOP) / 40)]
  // the vein's cold light, one at each pocket, breathing three times a loop, brightest while the lantern is held up at the vein
  const veinLights = (t) => {
    const b = 0.5 + 0.5 * Math.cos((TAU * 3 * (t - (RAISED + LOWER) / 2)) / LOOP)
    return POCKETS.map(([u, size]) => [...veinAt(u), 0.3 + 0.06 * size + 0.14 * b, 9 + 2.5 * size + 5 * b])
  }
  // the torch's light for each of its flame's drawings: it jumps with the flame
  const TORCH_AT = [TORCH[0], TORCH[1] - 7]
  const TORCH_LIGHTS = [[...TORCH_AT, 0.62, 64, 1.3], [...TORCH_AT, 0.66, 66, 1.3], [...TORCH_AT, 0.58, 62, 1.3]]
  const torchLight = (t) => TORCH_LIGHTS[flameAt(t)]
  // The near post hides the lantern's light from the wall right of it, the dark side drift, until the lantern goes behind it: there
  // its power is taken by this share of the lantern's way past the post
  const POST_RIGHT = NEAR_X + 22
  const pastPost = (light) => span(light[0], NEAR_X - 8, NEAR_X + 8)
  // the level of the warm lights at a scene px at t ms
  const levelAt = (x, y, t) => {
    let v = 0
    const lantern = lanternLight(t)
    ;[lantern, torchLight(t)].forEach(([lx, ly, p, r, f, sq = 1], i) => {
      const d = Math.hypot(x - lx, (y - ly) * sq)
      const share = i === 0 && x >= POST_RIGHT ? pastPost(lantern) : 1
      if (d < r) v = Math.max(v, p * share * (1 - d / r) ** f)
    })
    return levelOf(v)
  }
  // the boxes the warm lights reach, [x, y, w, h]: the lantern's along its way and over the vein, the torch's round it
  const LANTERN_BOX = [0, 28, 244, 188]
  const TORCH_BOX = [237, 22, 119, 119]
  // The vein's own light on the wall round it, held still (its veil breathes): a level at each px of its box, from a light at each
  // pocket [x, y, power, reach]
  const VEIN_BOX = [10, 76, 132, 124]
  const VEIN_LEVEL = new Uint8Array(VEIN_BOX[2] * VEIN_BOX[3])
  for (const [u, size] of POCKETS) {
    const [cx, cy] = veinAt(u)
    const [p, r] = [0.2 + 0.04 * size, 10 + 2.5 * size]
    for (let y = Math.max(VEIN_BOX[1], Math.floor(cy - r)); y < Math.min(VEIN_BOX[1] + VEIN_BOX[3], Math.ceil(cy + r)); y++) {
      for (let x = Math.max(VEIN_BOX[0], Math.floor(cx - r)); x < Math.min(VEIN_BOX[0] + VEIN_BOX[2], Math.ceil(cx + r)); x++) {
        const d = Math.hypot(x - cx, y - cy)
        const i = (y - VEIN_BOX[1]) * VEIN_BOX[2] + x - VEIN_BOX[0]
        if (d < r) VEIN_LEVEL[i] = Math.max(VEIN_LEVEL[i], levelOf(p * (1 - d / r)))
      }
    }
  }
  // the scene px the vein lights above the first level: [y, x, level]
  const VEIN_LIT = []
  VEIN_LEVEL.forEach((v, i) => { if (v > 1) VEIN_LIT.push([VEIN_BOX[1] + Math.floor(i / VEIN_BOX[2]), VEIN_BOX[0] + (i % VEIN_BOX[2]), v]) })
  // a box's still layers at each level, as rows of keys: the topmost layer's key at each px; where the vein's light is stronger,
  // its level stands
  function litRows([bx, by, bw, bh]) {
    const ls = ["props", "timber", "floor", "vein", "rock"].map((name) => layerKeys(name).a)
    const rows = []
    for (let y = by; y < by + bh; y++) {
      let row = ""
      for (let i = y * W + bx; i < y * W + bx + bw; i++) {
        let k = "."
        for (let n = 0; n < 5 && k === "."; n++) k = ls[n][i]
        row += k
      }
      rows.push(row)
    }
    const lit = rows.join("\n")
    const levels = SHOWN.map((map, l) => (l ? translate(lit, map).split("\n") : []))
    for (const [y, x, v] of VEIN_LIT) {
      if (y < by || y >= by + bh || x < bx || x >= bx + bw) continue
      for (let l = 1; l < v; l++) {
        const row = levels[l][y - by]
        levels[l][y - by] = row.slice(0, x - bx) + levels[v][y - by][x - bx] + row.slice(x - bx + 1)
      }
    }
    return levels
  }
  // the still layers in a box where a warm light reaches them, as rows from the box's left edge, each ring of the light a level,
  // put together a row at a time from the levels' rows; [first row, rows]
  function litBy(light, box, levels) {
    const r2 = rings(light)
    const [bx, by, bw, bh] = box
    const [lx, ly, , , , sq = 1] = light
    const reach = Math.ceil(Math.sqrt(r2[0]))
    const x0 = bx
    const y0 = Math.max(by, ly - Math.ceil(reach / sq))
    const y1 = Math.min(by + bh - 1, ly + Math.ceil(reach / sq))
    const cut = (x) => clamp(x, x0, bx + bw) - bx
    const rows = []
    if (!r2[0]) return [y0, rows]
    for (let y = y0; y <= y1; y++) {
      // each ring's half width on this row: a px is in it when its distance squared is below the ring's
      const dy2 = (y - ly) * (y - ly) * sq * sq
      const half = []
      for (let m = 0; m < LEVELS && r2[m] > dy2; m++) half.push(Math.ceil(Math.sqrt(r2[m] - dy2)) - 1)
      if (!half.length) {
        rows.push("")
        continue
      }
      // from the outer ring's left edge in to the inner ring and out again
      const at = (m) => levels[m + 1][y - by]
      const last = half.length - 1
      let row = ".".repeat(cut(lx - half[0]) + bx - x0)
      for (let m = 0; m < last; m++) row += at(m).slice(cut(lx - half[m]), cut(lx - half[m + 1]))
      row += at(last).slice(cut(lx - half[last]), cut(lx + half[last] + 1))
      for (let m = last - 1; m >= 0; m--) row += at(m).slice(cut(lx + half[m + 1] + 1), cut(lx + half[m] + 1))
      rows.push(row)
    }
    return [y0, rows]
  }
  // a warm light over the dark layers as [first row, rows]; with right: [column, share], from that column on at that share of its power
  function relight(light, box, levels, right) {
    const [y0, rows] = litBy(light, box, levels)
    if (rows.length && right && right[1] < 1) {
      const xc = right[0] - box[0]
      const [y1, more] = right[1] > 0 ? litBy([light[0], light[1], light[2] * right[1], ...light.slice(3)], box, levels) : [y0, []]
      for (let i = 0; i < rows.length; i++) rows[i] = rows[i].slice(0, xc) + (more[i + y0 - y1] ?? "").slice(xc)
    }
    return [y0, rows]
  }
  const LANTERN_LEVELS = litRows(LANTERN_BOX)
  const TORCH_LEVELS = litRows(TORCH_BOX)
  // the vein's still light as a sprite over the dark layers, cut to what it lights; its pivot is the first lit px of its lowest row
  const VEIN_ROWS = []
  for (let y = 0; y < VEIN_BOX[3]; y++) {
    let row = ""
    for (let x = 0; x < VEIN_BOX[2]; x++) {
      const v = VEIN_LEVEL[y * VEIN_BOX[2] + x]
      row += v ? LANTERN_LEVELS[v][y + VEIN_BOX[1] - LANTERN_BOX[1]][x + VEIN_BOX[0] - LANTERN_BOX[0]] : "."
    }
    VEIN_ROWS.push(row)
  }
  while (!/[^.]/.test(VEIN_ROWS[VEIN_ROWS.length - 1])) VEIN_ROWS.pop()
  const VEIN_PIVOT = [VEIN_ROWS[VEIN_ROWS.length - 1].search(/[^.]/), VEIN_ROWS.length - 1]
  sprite("light_vein", { w: VEIN_BOX[2], h: VEIN_ROWS.length, pivot: VEIN_PIVOT, edge: "none" }, (c) => c.grid(0, 0, VEIN_ROWS.join("\n")))
  const EVERY_STEP = Array(LOOP / 40).fill(40)
  // The lantern's light in two fx: the rows the walking light reaches, and the rows above them, which only the held light reaches and
  // which show only while it does; each step's picture is worked out once for both, a frame for each run of steps where it holds
  const LANTERN_PICTURES = []
  const lanternPicture = (t) => (LANTERN_PICTURES[t / 40] ??= relight(lanternLight(t), LANTERN_BOX, LANTERN_LEVELS, [POST_RIGHT, pastPost(lanternLight(t))]))
  // the light's top row at each step, and the highest the walking light reaches
  const LANTERN_TOPS = LANTERN_LIGHTS.map((l) => Math.max(LANTERN_BOX[1], l[1] - Math.ceil(Math.sqrt(rings(l)[0]) / l[5])))
  const SPLIT = Math.min(...LANTERN_TOPS.filter((_, i) => !raisedAt(i * 40) && !highAt(i * 40)))
  const SPLIT_H = SPLIT - LANTERN_BOX[1]
  // a picture's rows from row y0 to y1, drawn on a canvas whose top is row top; a grid starts at its first row with a px
  const rowsIn = (c, [ry, rows], y0, y1, top) => {
    let from = Math.max(y0, ry)
    const to = Math.min(y1, ry + rows.length)
    while (from < to && !rows[from - ry]) from++
    if (to > from) c.grid(0, from - top, rows.slice(from - ry, to - ry).join("\n"))
  }
  fx("light_lantern", { w: LANTERN_BOX[2], h: LANTERN_BOX[3] - SPLIT_H, pivot: [0, 0], loop: true, ms: runs(LANTERN_LIGHTS.map((l) => l.join())) }, (c) =>
    rowsIn(c, lanternPicture(c.t), SPLIT, H, SPLIT))
  const UP = LANTERN_TOPS.map((top, i) => (top < SPLIT ? LANTERN_LIGHTS[i].join() : ""))
  fx("light_lantern_up", { w: LANTERN_BOX[2], h: SPLIT_H, pivot: [0, 0], loop: true, ms: runs(UP) }, (c) =>
    rowsIn(c, lanternPicture(c.t), 0, SPLIT, LANTERN_BOX[1]))
  // the stretches of the loop where the held light reaches above the walking light's rows, [from, to] in ms
  const UP_SHOWN = []
  UP.forEach((u, i) => {
    if (!u) return
    const last = UP_SHOWN[UP_SHOWN.length - 1]
    if (last && last[1] === i * 40) last[1] += 40
    else UP_SHOWN.push([i * 40, i * 40 + 40])
  })
  // The torch's picture for each drawing of its flame: its two outer rings reach further on lighter keys and less far on darker ones,
  // so its edge breaks along the rock's blocks and lips instead of drawing a circle
  const TORCH_ROWS = TORCH_LIGHTS.map(([lx, ly, p, r, f]) => {
    const [bx, by, bw, bh] = TORCH_BOX
    const lit = TORCH_LEVELS[LEVELS]
    const rows = []
    for (let y = by; y < by + bh; y++) {
      let row = ""
      for (let x = bx; x < bx + bw; x++) {
        const d = Math.hypot(x - lx, y - ly)
        let v = d < r ? p * (1 - d / r) ** f : 0
        if (v < MARKS[2]) v *= 0.75 + 0.5 * (BRIGHT[lit[y - by][x - bx]] ?? 0.5)
        const l = levelOf(v)
        row += l ? TORCH_LEVELS[l][y - by][x - bx] : "."
      }
      rows.push(row)
    }
    return rows.join("\n")
  })
  fx("light_torch", { w: TORCH_BOX[2], h: TORCH_BOX[3], pivot: [0, 0], loop: true, ms: TORCH_MS }, (c) => c.grid(0, 0, TORCH_ROWS[flameAt(c.t)]))
  // The vein's colour as a veil over its still light, in rings that breathe: it tints the keys beneath with a little glow, the warm
  // keys alike, and leaves the black between them black, so the rock's grain shows through; the crystals brighten with it
  const COLD = { light: "#5ad8e8", steps: { u: 0.08, v: 0.18, w: 0.32 }, by: { GHIJK: { gain: 0 }, tuvwxy: { gain: 1, add: 0.3 },
    ["1234567abcdeABCDEFghijklmnopqrsLMNOPQRST" + Object.values(WARM_OF).join("")]: { gain: 5, add: 0.15 } } }
  fx("glow_vein", { w: VEIN_BOX[2], h: VEIN_BOX[3], pivot: [0, 0], loop: true, ms: EVERY_STEP }, (c) =>
    c.lights(veinLights(c.t).map(([x, y, p, r]) => [x - VEIN_BOX[0], y - VEIN_BOX[1], p, r]), { keys: "uvw", marks: [0.14, 0.28, 0.45] }))

  // The drips and the dust, which show only in the light: their px worked out once per 40 ms step, a frame for each run of equal
  // steps; the motes in small boxes, those by the torch together, so no box shows the same picture either side of the loop's seam
  const DRIP_PX = Array.from({ length: LOOP / 40 }, (_, i) => dripPx(i * 40))
  fx("drips", { w: DRIP_BOX[2], h: DRIP_BOX[3], pivot: [0, 0], loop: true, ms: runs(DRIP_PX.map((p) => p.join())) }, (c) => {
    for (const [x, y, k] of DRIP_PX[c.t / 40]) c.px(x, y, k)
  })
  const MOTES = [[0, 1, 2, 7], [3], [4], [5], [6]].map((group, n) => {
    const ms = group.map((m) => DUST[m])
    const [x0, y0] = [Math.min(...ms.map(([x, , rx]) => x - rx)), Math.min(...ms.map(([, y, , ry]) => y - ry))]
    const [x1, y1] = [Math.max(...ms.map(([x, , rx]) => x + rx)), Math.max(...ms.map(([, y, , ry]) => y + ry))]
    const at = Array.from({ length: LOOP / 40 }, (_, i) => ms.map((mote) => motePx(mote, i * 40)).filter(Boolean))
    fx(`dust${n}`, { w: x1 - x0 + 1, h: y1 - y0 + 1, pivot: [0, 0], loop: true, ms: runs(at.map(String)) }, (c) => {
      for (const [x, y, k] of at[c.t / 40]) c.px(x - x0, y - y0, k)
    })
    return { asset: `dust${n}`, x: x0, y: y0 }
  })

  // ---- the scene ----
  anim("mine", { w: W, h: H, loop: true, tracks: [
    placed("tunnel"),
    { asset: "light_vein", x: VEIN_BOX[0] + VEIN_PIVOT[0], y: VEIN_BOX[1] + VEIN_PIVOT[1] },
    { asset: "light_lantern", x: LANTERN_BOX[0], y: SPLIT },
    ...UP_SHOWN.map((show) => ({ asset: "light_lantern_up", x: LANTERN_BOX[0], y: LANTERN_BOX[1], show })),
    { asset: "light_torch", x: TORCH_BOX[0], y: TORCH_BOX[1] },
    { asset: "glow_vein", x: VEIN_BOX[0], y: VEIN_BOX[1], veil: COLD },
    { asset: "torch_flame", x: TORCH[0], y: TORCH[1] },
    { asset: "drips", x: DRIP_BOX[0], y: DRIP_BOX[1] },
    { asset: "miner", x: figX, y: FIG_Y, clip: [0, 0, W, H] },
    ...MOTES,
    placed("front"),
    { asset: "chain", x: CHAIN[0] - 8, y: 0 },
  ] })
}
