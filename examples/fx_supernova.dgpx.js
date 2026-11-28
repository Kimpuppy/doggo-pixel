// A supernova. A giant star kindles over the room: a turning globe of hot gas cells with dark lanes, spots and bright patches, arches of flame off its edge. It throbs twice,
// falls in on itself as the room goes dark and shakes, and goes off: white room, rays, fireball, chunks and a lumpy shell of matter tearing past the room's edges behind a shock front.
// What is left glows as a ring of gas round a blinking remnant that sweeps two beams round until all fades. No one is in the room.
format(1)
include("stickman.dgpx.js") // the room
include("fx_kit.dgpx.js")
pal({ N: "#3a0e08", D: "#6a180c", V: "#a42814", E: "#d8461a", Q: "#ff7a24", P: "#ffb85a", W: "#fff2d2" }) // its matter, cool to hot
pal({ g: "#2a2238", h: "#1c1626" }) // the dark's steps, as its picture looks alone
pal({ x: "#6a2a2a", y: "#8a2e26", z: "#a83224" }) // the red gas's steps, as its picture looks alone
pal(LIGHT_KEYS) // the light's steps

// ---- The scene. All it needs is in this block, so that dgpx_list names only what is above it
{
  const C = [80, 34] // the star's middle, over the middle of the room
  const R0 = 28 // its size
// it kindles; it burns; it falls in; it goes off; between falling in and going off it is a point
  const [KINDLE, BURNING, COLLAPSE, BANG] = [280, 840, 1640, 2040]
  const FALL_MS = 320

// A layer where the hotter key wins where two meet: rank 0 to 6, cool to hot; nothing cools past V, which is lighter than the wall, so it thins away
  const RANK = "NDVEQPW"
  function painter() {
    const pen = ranked()
    const put = (x, y, rank) => {
      if (rank >= 2) pen.put(x, y, RANK[Math.min(6, rank)], rank)
    }
    return { put, done: (c) => pen.done(c) }
  }
  // a px left out of a thinning layer, by an ordered dither: more of them as gone goes from 0 to 1
  const thinned = (x, y, gone) => gone > 0 && ditherAt(Math.round(x), Math.round(y)) < gone
  const DIST = Array.from({ length: 160 * 96 }, (_, i) => Math.hypot((i % 160) - C[0], Math.floor(i / 160) - C[1]))
  const DEG = Array.from({ length: 160 * 96 }, (_, i) => (Math.round((Math.atan2(Math.floor(i / 160) - C[1], (i % 160) - C[0]) * 180) / Math.PI) + 360) % 360)

// The star's size: grows as it kindles, throbs twice (the second deeper), falls in faster and faster
  function starR(t) {
    if (t < BURNING) return R0 * out((t - KINDLE) / (BURNING - KINDLE))
    if (t < COLLAPSE) {
      const u = (t - BURNING) / (COLLAPSE - BURNING)
      return R0 * (1 + (0.05 + 0.1 * u) * Math.sin(u * 4 * Math.PI))
    }
    const u = seg01((t - COLLAPSE) / FALL_MS)
    return 1 + (R0 - 1) * (1 - u * u)
  }
// how much hotter than its own face it is: kindling, squeezed in a throb, falling in
  function starHeat(t) {
    if (t < BURNING) return 0.3 * (1 - (t - KINDLE) / (BURNING - KINDLE))
    if (t < COLLAPSE) return Math.max(0, 1.5 * (1 - starR(t) / R0))
    return 0.7 * seg01((t - COLLAPSE) / FALL_MS)
  }

  // Its face as a globe that turns: each px knows where on it it lies. Cells of gas round jittered points with lanes between, each on its own beat; spots; brighter patches near the rim
  const TURN = 0.0004 // radians a ms
  const [ROUND, POLES] = [40, 20] // cells round it, and from pole to pole
  const SEEDS = Array.from({ length: ROUND * POLES }, (_, i) => [hash(i, 51), hash(i, 52), hash(i, 53)])
  let [LANE, BEAT] = [0, 0]
  function cellAt(u, v) {
    const i0 = Math.floor(u)
    const j0 = Math.floor(v)
    let first = 99
    let second = 99
    let beat = 0
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      if (j < 0 || j >= POLES) continue
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        const s = SEEDS[j * ROUND + (((i % ROUND) + ROUND) % ROUND)]
        const du = i + s[0] - u
        const dv = j + s[1] - v
        const d = du * du + dv * dv
        if (d < first) {
          second = first
          first = d
          beat = s[2]
        } else if (d < second) second = d
      }
    }
    LANE = Math.sqrt(second) - Math.sqrt(first)
    BEAT = beat
  }
  const SPOTS = [{ lon: -0.55, lat: 0.28, size: 0.15 }, { lon: -0.3, lat: 0.36, size: 0.08 }, { lon: 0.55, lat: -0.24, size: 0.12 }]

  // The star: its face; arches of flame off its edge; streaks rush in as it falls in; then it waits as a point
  const FLARES = [{ at: 860, deg: -165, wide: 20, high: 7 }, { at: 1240, deg: 20, wide: 18, high: 6 }]
  const FLARE_MS = 400
  fx("star_fx", { ...BOX, ms: times((BANG - KINDLE) / 40, 40), hits: [{ frame: (COLLAPSE - KINDLE) / 40, shake: { amp: 1, ms: 400 } }] }, (c) => {
    const t = KINDLE + c.t
    const { put, done } = painter()
    const R = starR(t)
    if (t >= COLLAPSE + FALL_MS) {
      put(C[0], C[1], 6)
      if (Math.floor(t / 40) % 2 === 0) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(C[0] + dx, C[1] + dy, 4)
      return done(c)
    }
    const heat = starHeat(t)
    const turned = TURN * t
    // each spot as where it faces and how far its middle and ring reach, read by index; they go as it falls in and goes white
    const spots = []
    if (t < COLLAPSE) for (const s of SPOTS) {
      const lon = s.lon + turned
      spots.push(Math.cos(s.lat) * Math.sin(lon), Math.sin(s.lat), Math.cos(s.lat) * Math.cos(lon), Math.cos(s.size * 0.55), Math.cos(s.size))
    }
    const reach = Math.ceil(R + 2)
    const across = 1 / Math.max(1, R)
    for (let y = Math.max(0, C[1] - reach); y <= Math.min(95, C[1] + reach); y++) {
      for (let x = Math.max(0, C[0] - reach); x <= Math.min(159, C[0] + reach); x++) {
        const d = DIST[y * 160 + x]
        if (d > R) {
          if (d <= R + 1.2 && (x + y) % 2 === 0) put(x, y, 3)
          continue
        }
        const nx = (x - C[0]) * across
        const ny = (y - C[1]) * across
        const [around, lat, nz] = ballAt(nx, ny)
        const lon = around + turned
        cellAt((((lon / (2 * Math.PI)) * ROUND) % ROUND + ROUND) % ROUND, (lat / Math.PI + 0.5) * POLES)
        let v = 0.18 + 0.72 * nz ** 0.7 + heat + (ditherAt(Math.round(x), Math.round(y)) - 0.5) * 0.08
        v += LANE < 0.14 ? -0.2 : 0.12 * Math.sin(t / 260 + BEAT * 6.28)
        if (nz < 0.5 && smooth(lon * 5 + 20, lat * 5 + 20, 37) > 0.62) v += 0.16
        let rank = v > 0.98 ? 6 : v > 0.8 ? 5 : v > 0.62 ? 4 : v > 0.44 ? 3 : 2
        for (let k = 0; k < spots.length; k += 5) {
          const facing = nx * spots[k] + ny * spots[k + 1] + nz * spots[k + 2]
          if (facing > spots[k + 3]) rank = 2
          else if (facing > spots[k + 4]) rank = Math.min(rank, 3)
        }
        put(x, y, rank)
      }
    }
    if (t < COLLAPSE) {
      for (const f of FLARES) {
        const age = t - f.at
        if (age < 0 || age >= FLARE_MS) continue
        const high = f.high * Math.sin((Math.PI * age) / FLARE_MS)
        const steps = Math.ceil((f.wide * R) / 30)
        for (let j = 0; j <= steps; j++) {
          const sAt = j / steps
          const a = ((f.deg + (sAt - 0.5) * f.wide) * Math.PI) / 180
          const top = R + high * Math.sin(Math.PI * sAt)
          for (let r = R - 1; r <= top + 1; r += 0.6) {
            const [x, y] = [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]
            if (thinned(x, y, (age - FLARE_MS * 0.7) / (FLARE_MS * 0.3))) continue
            if (r >= top - 1) put(x, y, r >= top ? 4 : 5)
            else if (sAt < 0.15 || sAt > 0.85) put(x, y, 4)
            else if ((Math.round(x) + Math.round(y)) % 2 === 0) put(x, y, 3)
          }
        }
      }
    } else {
      const u = (t - COLLAPSE) / FALL_MS
      for (let k = 0; k < 20; k++) {
        const a = 2 * Math.PI * hash(k, 31)
        const near = R + 3 + 18 * (1 - u) * (0.6 + 0.4 * hash(k, 32))
        for (let s = 0; s < 5; s++) put(C[0] + Math.cos(a) * (near + s), C[1] + Math.sin(a) * (near + s), s < 2 ? 4 : 3)
      }
    }
    done(c)
  })

  // The dark as it falls in: the room dims, and the flash takes it away
  const DIM_AT = COLLAPSE + 80
  fx("dim_fx", { ...BOX, ms: [40, BANG - DIM_AT - 40, 40] }, (c) => {
    if (c.frame < 2) c.rect(0, 0, 160, 96, c.frame === 0 ? "g" : "h")
  })
  const DIM = { mix: "#0b0710", steps: { g: 0.35, h: 0.62 } }

  // The flash: the whole room white, then pale, then breaking up
  fx("flash_fx", { ...BOX, ms: times(5, 40) }, (c) => {
    const pen = canvas()
    const [key, share] = [["W", 1], ["P", 1], ["Q", 0.5], ["E", 0.2], [".", 0]][c.frame]
    for (let y = 0; y < 96; y++) for (let x = 0; x < 160; x++) if (share >= 1 || ditherAt(Math.round(x), Math.round(y)) < share) pen.px(x, y, key)
    pen.done(c)
  })

  // The blast: rays to the room's edges, a fireball hollowing from its middle, chunks on short tails, a thick shell of matter with a fingered front, lumpy through its depth, white cooling as it spreads past the edges;
  // a shock front ahead of it. What is left: strands of gas on the ring the light draws, and a remnant blinking and sweeping two widening beams
  const SHELL_MS = 1600
  const shellR = (dt) => 6 + 170 * (1 - (1 - seg01(dt / 1100)) ** 2)
  const FINGERS = Array.from({ length: 360 }, (_, a) => smooth(Math.cos((a * Math.PI) / 180) * 4 + 30, Math.sin((a * Math.PI) / 180) * 4 + 30, 23))
  const DEPTHS = 48
  const LUMPS = Array.from({ length: 360 * DEPTHS }, (_, i) => {
    const [a, s] = [(Math.floor(i / DEPTHS) * Math.PI) / 180, i % DEPTHS]
    return smooth(Math.cos(a) * (3 + s * 0.2) + 50, Math.sin(a) * (3 + s * 0.2) + 50, 29)
  })
  const BLOBS = Array.from({ length: 160 * 96 }, (_, i) => smooth((i % 160) / 3.5 + 70, Math.floor(i / 160) / 3.5 + 70, 43))
  const RAYS = Array.from({ length: 16 }, (_, i) => ({ deg: (i / 16) * 360 + 18 * (hash(i, 61) - 0.5), wide: 2 + 4 * hash(i, 62), id: i }))
  const CHUNKS = Array.from({ length: 12 }, (_, i) => ({ angle: 2 * Math.PI * hash(i, 71), reach: 70 + 60 * hash(i, 72), life: 480 + 320 * hash(i, 73) }))
  const STRANDS = Array.from({ length: 9 }, (_, i) => ({ from: (i / 9) * 2 * Math.PI + hash(i, 41), span: 0.3 + 0.4 * hash(i, 42), off: (hash(i, 43) - 0.5) * 8, id: i }))
  fx("shell_fx", { ...BOX, ms: times(SHELL_MS / 40, 40), hits: [{ frame: 0, freeze: 120, shake: { amp: 5, ms: 800 } }] }, (c) => {
    const dt = c.t
    const { put, done } = painter()
    // the rays, from the frame after the white one: out to the edges in 80 ms, widening, some out each beat, thinning after 120 ms
    if (dt >= 40 && dt < 280) {
      const long = 40 + 140 * out(dt / 80)
      const gone = seg01((dt - 120) / 160)
      for (const ray of RAYS) {
        if (dt >= 80 && hash(ray.id, Math.floor(dt / 40)) < 0.25) continue
        const wide = ray.wide * (1 - 0.6 * seg01(dt / 280))
        const [ux, uy] = dirOf(ray.deg)
        for (let s = 6; s < long; s += 0.8) {
          const half = wide * (0.3 + (0.7 * s) / 140)
          for (let w = -half; w <= half; w += 0.8) {
            const [x, y] = [C[0] + ux * s - uy * w, C[1] + uy * s + ux * w]
            const middle = Math.abs(w) < half * 0.4
            if (thinned(x, y, gone + (middle ? 0 : 0.3))) continue
            put(x, y, (dt < 80 ? 6 : dt < 160 ? 5 : 4) - (middle ? 0 : 1))
          }
        }
      }
    }
    // the fireball, breaking up into blobs from its middle out
    if (dt < 480) {
      const size = 8 + 40 * out(dt / 240)
      const gone = seg01((dt - 140) / 340)
      const cool = Math.floor(dt / 140)
      const reach = Math.ceil(size * 1.15)
      for (let y = Math.max(0, C[1] - reach); y <= Math.min(95, C[1] + reach); y++) {
        for (let x = Math.max(0, C[0] - reach); x <= Math.min(159, C[0] + reach); x++) {
          const i = y * 160 + x
          const a = DEG[i]
          const k = DIST[i] / (size * (1 + 0.25 * (FINGERS[(a + 90) % 360] - 0.5)))
          if (k > 1 || BLOBS[i] < gone * (1.45 - k)) continue
          const lump = LUMPS[a * DEPTHS + Math.min(DEPTHS - 1, Math.floor(k * DEPTHS))] > 0.55 ? 1 : 0
          put(x, y, (k < 0.35 ? 6 : k < 0.6 ? 5 : k < 0.85 ? 4 : 3) + lump - cool)
        }
      }
    }
    // the chunks: a hot knot on a tail of its last 50 ms of path
    for (const ch of CHUNKS) {
      const share = dt / ch.life
      if (share >= 1) continue
      const [ux, uy] = [Math.cos(ch.angle), Math.sin(ch.angle)]
      const posAt = (ms) => {
        const d = 8 + ch.reach * (1 - Math.exp(-ms / 180))
        return [C[0] + ux * d, C[1] + uy * d]
      }
      const hot = share < 0.2 ? 6 : share < 0.45 ? 5 : share < 0.7 ? 4 : 3
      const gone = seg01((share - 0.6) / 0.4)
      const head = posAt(dt)
      along([posAt(Math.max(0, dt - 50)), head]).forEach(([x, y], i, cells) => thinned(x, y, gone) || put(x, y, i < cells.length / 2 ? hot - 2 : hot - 1))
      const [x, y] = head.map(Math.round)
      if (!thinned(x, y, gone)) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(x + dx, y + dy, hot)
    }
    // the shell
    const front = shellR(dt)
    const back = front - Math.min(front * 0.45, 18)
    const life = 1 - seg(dt, 500, 1000)
    const hot = dt < 120 ? 6 : dt < 300 ? 5 : dt < 520 ? 4 : 3
    if (life > 0) {
      const reach = Math.ceil(front * 1.17)
      for (let y = Math.max(0, C[1] - reach); y <= Math.min(95, C[1] + reach); y++) {
        for (let x = Math.max(0, C[0] - reach); x <= Math.min(159, C[0] + reach); x++) {
          const i = y * 160 + x
          const d = DIST[i]
          if (d < back - 1 || d > reach) continue
          const a = DEG[i]
          const edge = front * (1 + 0.32 * (FINGERS[a] - 0.5))
          const s = (d - back) / (edge - back)
          if (s < 0 || s > 1) continue
          const dense = (s < 0.8 ? (s / 0.8) ** 1.4 : (1 - s) / 0.2) * (0.3 + LUMPS[a * DEPTHS + Math.min(DEPTHS - 1, Math.floor(s * DEPTHS))]) * life - (ditherAt(Math.round(x), Math.round(y)) - 0.5) * 0.14
          if (dense > 0.85) put(x, y, hot)
          else if (dense > 0.6) put(x, y, hot - 1)
          else if (dense > 0.38) put(x, y, hot - 2)
          else if (dense > 0.2) put(x, y, Math.max(2, hot - 3))
        }
      }
    }
    // the shock front
    if (dt < 600) {
      const R = front * 1.1 + 3
      const steps = Math.ceil(2 * Math.PI * R * 1.3)
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * 2 * Math.PI
        const [x, y] = [C[0] + Math.cos(a) * R, C[1] + Math.sin(a) * R]
        if (!thinned(x, y, (dt - 300) / 300)) put(x, y, dt < 200 ? 5 : dt < 400 ? 4 : 3)
      }
    }
    // the strands of gas
    const gas = gasAt(BANG + dt)
    const show = seg(dt, 500, 800) * (1 - seg(dt, 1200, SHELL_MS - 40))
    if (gas && show > 0) {
      for (const st of STRANDS) {
        const steps = Math.ceil(st.span * gas.rho * 1.4)
        for (let j = 0; j <= steps; j++) {
          if (smooth(j * 0.3 + st.id * 11, 5, 17) < 0.3) continue
          const a = st.from + (st.span * j) / steps
          const r = gas.rho + st.off + 2.5 * (smooth(a * 3 + st.id * 7, dt / 400 + st.id, 13) - 0.5) * 2
          const [x, y] = [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]
          if (!thinned(x, y, 1 - show)) put(x, y, Math.sin((Math.PI * j) / steps) > 0.6 ? 3 : 2)
        }
      }
    }
    // the remnant
    if (dt >= 300 && dt < 1500) {
      const grow = soft((dt - 300) / 200) * (1 - seg(dt, 1100, 1500))
      const long = 24 * grow
      const a = ((60 + (dt - 300) * 0.24) * Math.PI) / 180
      const [ux, uy] = [Math.cos(a), Math.sin(a)]
      for (const way of [1, -1]) {
        for (let s = 2; s <= long; s++) {
          const share = s / long
          const half = s * 0.13
          for (let w = -Math.ceil(half); w <= Math.ceil(half); w++) {
            if (Math.abs(w) > half + 0.3) continue
            const [x, y] = [C[0] + way * ux * s - uy * w, C[1] + way * uy * s + ux * w]
            if (!thinned(x, y, Math.max((share - 0.5) / 0.5, w ? 0.4 : 0))) put(x, y, (share < 0.3 ? 5 : share < 0.6 ? 4 : 3) - (w ? 1 : 0))
          }
        }
      }
      if (Math.floor(dt / 40) % 3 !== 2) {
        put(C[0], C[1], 6)
        if (grow > 0.3) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(C[0] + dx, C[1] + dy, 4)
      } else put(C[0], C[1], 4)
    }
    done(c)
  })

  // Red gas let off it: a thin envelope, thickest just off its edge and over its rim, streaming in plumes of their own lengths, drifting outward and thinning, not swelling with the throbs;
  // from almost grown until it hangs thinner as it falls in, gone before it goes off. A veil, so the wall and star show through, reddened
  const GAS_ROUND = 360
  const FLOW_ROOM = 48 // half px its folds can drift out by over the scene
  const GAS_DEEP = 96 + FLOW_ROOM // half px from 10 px inside its base to 38 px out, and room to drift
  const GAS_FLOW = 0.024 // half px a ms it drifts out: 12 px a second
  const gasTable = (from, by, seed) => Array.from({ length: GAS_ROUND * GAS_DEEP }, (_, i) => {
    const [a, r] = [(Math.floor(i / GAS_DEEP) * Math.PI) / 180, i % GAS_DEEP]
    return smooth(Math.cos(a) * (from + r * by) + 60, Math.sin(a) * (from + r * by) + 60, seed)
  })
  const GAS_FOLDS = gasTable(2, 0.14, 47)
  const GAS_FINE = gasTable(5, 0.3, 53)
  const PLUMES = Array.from({ length: GAS_ROUND }, (_, a) => smooth(Math.cos((a * Math.PI) / 180) * 3 + 80, Math.sin((a * Math.PI) / 180) * 3 + 80, 59))
  const GAS_MS = BANG - KINDLE
  fx("gas_fx", { ...BOX, ms: times(GAS_MS / 40, 40) }, (c) => {
    const t = KINDLE + c.t
    const base = R0
    let thick = 1
    if (t < COLLAPSE) thick = soft((t - 600) / 400)
    else if (t < COLLAPSE + FALL_MS) thick = 1 - 0.4 * seg01((t - COLLAPSE) / FALL_MS)
    else thick = t < BANG - 40 ? 0.35 : 0.12
    if (thick <= 0.01) return
    const turn = Math.floor(t * 0.006)
    const flow = Math.floor((t - KINDLE) * GAS_FLOW)
    const pen = canvas()
    const reach = Math.ceil(base + 34)
    for (let y = Math.max(0, C[1] - reach); y <= Math.min(95, C[1] + reach); y++) {
      for (let x = Math.max(0, C[0] - reach); x <= Math.min(159, C[0] + reach); x++) {
        const i = y * 160 + x
        const off = DIST[i] - base
        if (off < -0.3 * base || off > 34) continue
        const far = 4 + 10 * PLUMES[(DEG[i] + Math.floor(turn * 0.5)) % GAS_ROUND]
        const shape = off < 0 ? 0.7 * (1 + off / (0.3 * base)) : off < 2 ? 0.7 + 0.15 * off : Math.exp(-(off - 2) / far)
        const r = Math.min(GAS_DEEP - 1, Math.max(0, Math.floor((off + 10) * 2) + FLOW_ROOM - flow))
        const fold = 0.6 * GAS_FOLDS[((DEG[i] + turn) % GAS_ROUND) * GAS_DEEP + r] + 0.4 * GAS_FINE[((DEG[i] * 2 + 3600 - Math.floor(turn * 0.6)) % GAS_ROUND) * GAS_DEEP + r]
        const v = shape * thick * (fold * 1.6 - 0.35) - (ditherAt(Math.round(x), Math.round(y)) - 0.5) * 0.15
        if (v > 0.62) pen.px(x, y, "z")
        else if (v > 0.38) pen.px(x, y, "y")
        else if (v > 0.18) pen.px(x, y, "x")
      }
    }
    pen.done(c)
  })
  const GAS = { mix: "#b42a18", steps: { x: 0.26, y: 0.46, z: 0.66 } }

  // Light: the star's glow, throbbing as it is squeezed, gone as it falls in; at the blast the room goes white, the shell lights the walls, and the ring of gas glows; all read off its distance from the star
  const FAR = 140 // past the farthest corner
  const END_LIGHT = BANG + 1880
  // 80 ms frames where it changes slowly, 40 ms for the first 600 ms of the blast
  const LIGHT_MS = [...times(Math.floor(BANG / 80), 80), ...(BANG % 80 ? [BANG % 80] : []), ...times(600 / 40, 40), ...times((END_LIGHT - BANG - 600) / 80, 80)]
  const GLOW_LUMPS = Array.from({ length: 160 * 96 }, (_, i) => smooth((i % 160) / 6 + 40, Math.floor(i / 160) / 6 + 40, 9))
  function glowsAt(t) {
    const list = []
    if (t >= KINDLE && t < COLLAPSE + FALL_MS) {
      const fade = t < COLLAPSE ? 1 : (1 - (t - COLLAPSE) / FALL_MS) ** 2
      list.push([Math.min(0.66, 0.4 * out((t - KINDLE) / (BURNING - KINDLE)) + 0.5 * starHeat(t)) * fade, starR(t) + 54])
    }
    if (t >= BANG) {
      const dt = t - BANG
      list.push([dt < 120 ? 1 : (0.8 * Math.exp(-(dt - 120) / 180) + 0.3 * Math.exp(-(dt - 120) / 800)) * (1 - seg(dt, 1200, 1900)), FAR])
    }
    return list.filter(([p]) => p > 0.02)
  }
  // rings round the star, [power, radius, width], drawn lumpy
  function ringsAt(t) {
    const dt = t - BANG
    if (dt < 0) return []
    const rings = [[0.42 * (1 - seg(dt, 400, 1000)), shellR(dt), 10]]
    const gas = gasAt(t)
    if (gas) rings.push([gas.p, gas.rho, gas.w])
    return rings.filter(([p]) => p > 0.01)
  }
  function gasAt(t) {
    const dt = t - BANG
    const p = dt < 300 ? 0 : 0.32 * seg(dt, 400, 800) * (1 - seg(dt, 1200, 1880))
    return p > 0.01 ? { p, rho: 30 + 26 * out((dt - 300) / 1700), w: 6 + 3 * out((dt - 300) / 1700) } : null
  }
  fx("light_fx", { ...BOX, ms: LIGHT_MS }, (c) => {
    const glows = glowsAt(c.t)
    const rings = ringsAt(c.t)
    if (!glows.length && !rings.length) return
    const radial = new Array(FAR * 2 + 2).fill(0)
    const lumpy = new Array(FAR * 2 + 2).fill(0)
    for (let k = 0; k < radial.length; k++) {
      const d = k / 2
      for (let i = 0; i < glows.length; i++) if (d < glows[i][1]) radial[k] = Math.max(radial[k], glows[i][0] * (1 - d / glows[i][1]) ** 2)
      for (let i = 0; i < rings.length; i++) lumpy[k] = Math.max(lumpy[k], rings[i][0] * Math.exp(-(((d - rings[i][1]) / rings[i][2]) ** 2)))
    }
    glowing(c, (x, y) => {
      const i = y * 160 + x
      const k = Math.min(radial.length - 1, Math.round(DIST[i] * 2))
      return Math.max(radial[k], lumpy[k] * (0.25 + 1.1 * GLOW_LUMPS[i]))
    }, 0.14)
  })
  const LIGHT = lightOf("#ff7a30")


  // the room on a frame past the last light, so that the anim ends unlit: with no one in it, nothing else runs past the light
  anim("supernova", { ...STAGE, tracks: [{ asset: "room", until: END_LIGHT + 80 }, { asset: "flash_fx", ...SPOT, at: BANG },
    { asset: "dim_fx", ...SPOT, at: DIM_AT, veil: DIM }, { asset: "light_fx", ...SPOT, veil: LIGHT },
    { asset: "star_fx", ...SPOT, at: KINDLE }, { asset: "gas_fx", ...SPOT, at: KINDLE, veil: GAS }, { asset: "shell_fx", ...SPOT, at: BANG }] })
}
