// An ice spear. Frost motes and small crystals gather in his palm and a spear grows from them; he throws it, it flies leaving mist and glitter, and strikes the other man's chest:
// crystals spike out of him, dark behind and clear in front, with frost and mist on the floor; they crack, flash and shatter, the shards bounce and melt. He rocks back, white for a moment.
format(1)
include("projectile_kit.dgpx.js")
pal({ w: "#ffffff", C: "#d4f2ff", x: "#8ccdf0", y: "#4c8dcc", Y: "#33639e", z: "#1f3d6e" }) // the ice, light to dark
pal(LIGHT_KEYS) // the light's steps

const FLY = 240
// no flash over all of him, as it would hide where it struck; a star at his chest shows it
const { HIT, handAt, flightAt, struckPose, play } = shot(FLY, [null, null])
// SHOT_GATHER and FORMED come from the kit
const GROUND = 85
const SHATTER = 880 // ms after it strikes that its crystals break
const END = HIT + 2280
// where it strikes: two px below where the kit aims
const AT = [flightAt(HIT)[0], flightAt(HIT)[1] + 2]
const LOWER = (t) => 2 * seg01((t - LAUNCH) / FLY)
// His palm (palmPoint, 1 px ahead of his hand) and the flight are the kit's
const grownAt = (t) => soft((t - SHOT_GATHER) / (FORMED - SHOT_GATHER))
const CLEAR = { lit: "w", shade: "y", side: { 1: "x", 2: "C", 3: "w" } }
// the crystals in front of him: bluer so he shows through them
const FRONT = { lit: "w", shade: "Y", side: { 1: "y", 2: "x", 3: "C" } }
// the low ones out of the floor: pale blue lit edges, not white, so their tops don't join into a white line
const LOW = { lit: "C", shade: "Y", side: { 1: "y", 2: "x", 3: "C" } }
const DARK = { lit: "y", shade: "z", side: { 1: "z", 2: "Y", 3: "Y" } }
const FLASH = { lit: "w", shade: "x", side: { 1: "C", 2: "w", 3: "w" } }
// how far through the gathering the cluster in his palm stands, and the spear has grown out of it
const SPAN = FORMED - SHOT_GATHER
const clusterAt = (t) => soft((t - SHOT_GATHER - 60) / (SPAN * 0.5)) * (1 - soft((t - SHOT_GATHER - SPAN * 0.6) / (SPAN * 0.4)))
// grows at an even pace until whole
const spearAt = (t) => seg01((t - SHOT_GATHER - SPAN * 0.5) / (SPAN * 0.5))
// where the spear sits in his hand: its back just ahead of his fist, pointing the way it will fly
const heldAt = (c, t, long) => {
  const hand = c.point("nearHand", t)
  return hand && [hand[0] + 2 + long / 2, hand[1]]
}

// Crystals in one layer: [root x, root y, angle, length, half width], tip pointed; lit where the clear or an earlier crystal is above or left, shaded below or right
function crystalsOn(pen, list, keys) {
  const live = list.filter((k) => k[3] >= 1)
  if (!live.length) return
  let [x0, y0, x1, y1] = [999, 999, -999, -999]
  for (const [rx, ry, deg, long, half] of live) {
    const [ex, ey] = [rx + Math.cos((deg * Math.PI) / 180) * long, ry + Math.sin((deg * Math.PI) / 180) * long]
    x0 = Math.min(x0, rx - half - 2, ex - half - 2)
    x1 = Math.max(x1, rx + half + 2, ex + half + 2)
    y0 = Math.min(y0, ry - half - 2, ey - half - 2)
    y1 = Math.max(y1, ry + half + 2, ey + half + 2)
  }
  ;[x0, y0, x1, y1] = [Math.max(0, Math.floor(x0)), Math.max(0, Math.floor(y0)), Math.min(159, Math.ceil(x1)), Math.min(95, Math.ceil(y1))]
  const W = x1 - x0 + 1
  const H = y1 - y0 + 1
  if (!(W > 0 && H > 0)) return
  const ids = new Array(W * H).fill(0)
  const sides = new Array(W * H).fill(0)
  live.forEach(([rx, ry, deg, long, half], i) => {
    const dx = Math.cos((deg * Math.PI) / 180)
    const dy = Math.sin((deg * Math.PI) / 180)
    const tip = Math.min(long, half * 1.8)
    for (let b = 0; b < H; b++) {
      for (let a = 0; a < W; a++) {
        const px = a + x0 - rx
        const py = b + y0 - ry
        const along = px * dx + py * dy
        if (along > long || along < -1) continue
        const across = -px * dy + py * dx
        const wide = along > long - tip ? ((long - along) / tip) * half : half
        if (Math.abs(across) > wide) continue
        ids[b * W + a] = i + 1
        sides[b * W + a] = across < 0 ? (along > long - tip * 0.7 ? 3 : 2) : 1
      }
    }
  })
  const at = (a, b) => (a < 0 || b < 0 || a >= W || b >= H ? 0 : ids[b * W + a])
  for (let b = 0; b < H; b++) {
    for (let a = 0; a < W; a++) {
      const id = ids[b * W + a]
      if (!id) continue
      const key = at(a, b - 1) < id || at(a - 1, b) < id ? keys.lit : at(a + 1, b) < id || at(a, b + 1) < id ? keys.shade : keys.side[sides[b * W + a]]
      pen.px(a + x0, b + y0, key)
    }
  }
}

// The spear, pointing the way it flies: a long point, back cut on the slant, light rim on top and dark below, blunt back; a two px glint runs along it from its point back
const SPEAR = 20
{
  function spearOn(pen, x, y, long, glint) {
    const back = Math.round(x - long / 2)
    const yy = Math.round(y)
    const point = Math.round(long * 0.4)
    const gx = long - 3 - Math.floor(glint * (long - 4))
    for (let i = 0; i < long; i++) {
      const front = long - 1 - i
      const half = Math.min(3, Math.round((3 * (front + 0.5)) / point))
      if (half <= 0) {
        pen.px(back + i, yy, "w")
        continue
      }
      for (let j = -half; j <= half; j++) {
        if (i === 0 && Math.abs(j) === 3) continue
        const band = Math.floor((i + (j + 3) * 1.5) / 4) % 2
        let key = j === -half ? "w" : j === half ? "z" : j < 0 ? (band ? "C" : "x") : j === 0 ? "C" : band ? "x" : "y"
        if (i === 0 && j !== -half) key = "y"
        if (j === -half + 1 && (i === gx || i === gx + 1)) key = "w"
        pen.px(back + i, yy + j, key)
      }
    }
  }

  const DRAWN_IN = Array.from({ length: 18 }, (_, i) => ({ a: 2 * Math.PI * hash(i, 60) + 0.4 * hash(i, 61), born: SHOT_GATHER + 20 + (FORMED - SHOT_GATHER - 220) * ((i + 0.6 * hash(i, 62)) / 18), far: 9 + 5 * hash(i, 63), turn: (hash(i, 64) < 0.5 ? -1 : 1) * (0.5 + 0.5 * hash(i, 65)) }))
  // The cluster in his palm grows in the first half of the gathering; in the second half the spear grows out of it and the cluster goes into it
  const CLUSTER = [[-90, 7], [-35, 6], [25, 6], [80, 5], [145, 6], [-145, 6]]
  // Glitter along its flight, and a short-lived mist trail that sinks
  const GLITTER = Array.from({ length: 16 }, (_, i) => ({ born: LAUNCH + FLY * ((i + hash(i, 70)) / 16), dx: -10 + 6 * hash(i, 71), dy: -3 + 6 * hash(i, 72), life: 120 + 120 * hash(i, 73) }))

  // What gathers and flies
  fx("ice_fx", { ...BOX, ms: times((HIT + 440) / SHOT_STEP, SHOT_STEP) }, (c) => {
    const t = c.t
    const pen = canvas()
    if (t >= SHOT_GATHER && t < LAUNCH && palmPoint(c, t, 1)) {
      const [px, py] = palmPoint(c, t, 1)
      for (const s of DRAWN_IN) {
        const u = (t - s.born) / 180
        if (u < 0 || u >= 1) continue
        const at = (v) => [px + Math.cos(s.a + s.turn * v) * s.far * (1 - v) ** 1.3, py + Math.sin(s.a + s.turn * v) * s.far * (1 - v) ** 1.3 * 0.85]
        const cells = along([at(Math.max(0, u - 0.18)), at(u)])
        cells.forEach(([x, y], k) => pen.px(x, y, k === cells.length - 1 ? "w" : "x"))
      }
      const g = clusterAt(t)
      if (g > 0.02) crystalsOn(pen, CLUSTER.map(([deg, long], i) => [px, py, deg + 8 * Math.sin(t / 90 + i), long * g, 1.2 + 0.8 * g]), CLEAR)
      if (g > 0.2) pen.px(Math.round(px), Math.round(py), "w")
      // the spear growing and held: its glint at its point while it grows, along it when whole
      const sg = spearAt(t)
      const since = t - FORMED
      if (sg > 0) {
        const long = Math.round(4 + (SPEAR - 4) * sg) + (since >= 0 && since < 40 ? 2 : since >= 40 && since < 80 ? 1 : 0)
        const [x, y] = heldAt(c, t, long)
        spearOn(pen, x, y, long, since < 0 ? 0 : (since % 360) / 360)
        // frost dust falling off it while he holds it, blinking
        if (since >= 80) {
          for (let k = 0; k < 5; k++) {
            const age = (since + 97 * k) % 300
            pen.px(Math.round(x - long / 2 + 3 + (long - 6) * hash(k, Math.floor((since + 97 * k) / 300) + 160)), Math.round(y + 4 + age * 0.03), age < 150 ? "C" : "x")
          }
        }
        // whole: a star flashes at its point and frost bursts off it, two frames
        if (since >= 0 && since < 80) {
          const u = since / 80
          const tip = [Math.round(x + long / 2), Math.round(y)]
          const arm = since < 40 ? 4 : 2
          for (let k = 1; k <= arm; k++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pen.px(tip[0] + dx * k, tip[1] + dy * k, k === 1 ? "w" : "C")
          pen.px(tip[0], tip[1], "w")
          for (let k = 0; k < 7; k++) {
            const ang = (hash(k, 153) < 0.5 ? -1 : 1) * (0.5 + 2.1 * hash(k, 154))
            const far = 3 + 3 * hash(k, 152) + 5 * u
            pen.px(Math.round(x - long / 2 + long * hash(k, 151) + Math.cos(ang) * far), Math.round(y + Math.sin(ang) * far * 0.8), u < 0.5 ? "w" : "C")
          }
        }
      }
    }
    for (const s of GLITTER) {
      const age = t - s.born
      if (age < 0 || age >= s.life) continue
      const [x0, y0] = flightAt(s.born)
      pen.px(Math.round(x0 + s.dx), Math.round(y0 + LOWER(s.born) + s.dy + age * 0.03), Math.floor(age / 80) % 2 ? "C" : "w")
    }
    // in flight: the spear whole from the frame it leaves, with a thinning streak of frost behind
    if (t >= LAUNCH && t < HIT) {
      const share = seg01((t - LAUNCH) / FLY)
      const [fx0, fy0] = flightAt(t)
      const [x, y] = [fx0 + 5 * (1 - share), fy0 + LOWER(t)]
      const room = Math.max(0, x - SPEAR / 2 - handAt(LAUNCH)[0] - 2)
      for (let i = 1; i < Math.min(20, room); i++) {
        const tx = Math.round(x - SPEAR / 2 - i)
        const ty = Math.round(y)
        pen.px(tx, ty, i < 7 ? "C" : i < 13 ? "x" : (i + t / 40) % 2 < 1 ? "y" : ".")
        if (i < 13) pen.px(tx, ty + 1, i < 7 ? "x" : "y")
        if (i < 7) pen.px(tx, ty - 1, "x")
      }
      spearOn(pen, x, y, SPEAR, ((t - LAUNCH) / 140) % 1)
    }
    pen.done(c)
  })
  // Frost bursting off his hand as it leaves
  const LEAVE = handAt(LAUNCH)
  fx("ice_leave", { ...BOX, ms: times(240 / SHOT_STEP, SHOT_STEP) },
    burst({ seed: 81, n: 12, from: [LEAVE[0] + 4, LEAVE[1]], spread: [2, 3], angle: [-80, 80], speed: [40, 110], drag: 2, gravity: 160, life: [100, 190], draw: "dot", keys: "wCx" }))
}

{
  // The crystals: [root x and y from where it struck, angle, length, half width, behind him]; they rise from his chest down to his feet and out of the floor's frost,
  // those behind first, over 160 ms, then crack, flash and shatter
  const FLOOR_DY = GROUND + 2
  const SPIKES = [[-6, 8, -112, 28, 5, true], [4, 5, -78, 34, 7, true], [13, 12, -52, 26, 6, true], [-12, 17, -138, 16, 4, true],
    // none in front of his chest and head, so he shows through
    [17, 11, -34, 18, 4, false], [-7, 12, -124, 14, 4, false], [5, 18, -84, 17, 5, false],
    [-15, 21, -152, 9, 3, false], [21, 21, -24, 13, 3, false],
    [-19, "floor", -106, 8, 3, false], [24, "floor", -72, 11, 3, false], [-27, "floor", -146, 5, 2, false], [30, "floor", -38, 7, 2, false], [12, "floor", -95, 6, 2, false],
    // low ones round his legs and feet so the cluster's foot is not hollow
    [-3, "floor", -96, 17, 5, false], [6, "floor", -80, 13, 4, false], [-11, "floor", -128, 9, 3, false],
    // wide at the foot either side, leaning out, so the wall doesn't show through the foot
    [-14, "floor", -120, 23, 5, false], [16, "floor", -58, 13, 6, false]]
  const spikesAt = (age, behind, share = 1) => SPIKES.filter((s) => s[5] === behind).map(([dx, dy, deg, long, half], i) => {
    const [rx, ry] = [AT[0] + dx, dy === "floor" ? FLOOR_DY + ((Math.abs(dx) * 7) % 5) - 2 : Math.min(FLOOR_DY, AT[1] + dy)]
    const [ux, uy] = dirOf(deg)
    const most = Math.min(long, ux > 0 ? (157 - rx) / ux : 99, uy < 0 ? (ry - 2) / -uy : 99)
    // those out of the floor come first, as the frost reaches them; then those behind him, then those in front
    const grow = out(seg01((age - (dy === "floor" ? 2 * Math.abs(dx) : (behind ? 60 : 100) + 8 * i)) / 160))
    return [rx, ry, deg, most * grow * share, half, dy === "floor"]
  })
  // cracks along the big crystals from near their roots to their tips: [which crystal, by its place in SPIKES]
  const CRACKED = [0, 1, 2, 4, 9]
  const CRACKS = CRACKED.map((k, i) => {
    const [dx, dy, deg, long] = SPIKES[k]
    const [rx, ry] = [AT[0] + dx, dy === "floor" ? FLOOR_DY : Math.min(FLOOR_DY, AT[1] + dy)]
    const [ux, uy] = dirOf(deg)
    return jag([rx + ux * long * 0.25 - uy, ry + uy * long * 0.25 + ux], [rx + ux * long * 0.85 - uy, ry + uy * long * 0.85 + ux], 90 + i, 0.3, 3)
  })
  const GLINTS = [0, 1, 2]
  // where it struck: a star of white and the spear's pieces thrown back, two frames
  const STAR = Array.from({ length: 8 }, (_, i) => ({ a: (i / 8) * 2 * Math.PI + 0.3 * hash(i, 101), long: 4 + 4 * hash(i, 102) }))
  // the dark ones behind him go into shards as they break
  fx("ice_back", { ...BOX, ms: times(SHATTER / SHOT_STEP + 1, SHOT_STEP) }, (c) => {
    if (c.t >= SHATTER) return
    const pen = canvas()
    const back = spikesAt(c.t, true)
    crystalsOn(pen, back, c.t >= SHATTER - 40 ? FLASH : DARK)
    // a paler band sweeping up the two biggest in turn while they stand
    if (c.t >= 200 && c.t < SHATTER - 40) {
      const big = [...back].sort((p, q) => q[3] - p[3]).slice(0, 2)
      big.forEach(([rx, ry, deg, long, half], n) => {
        const u = ((c.t - 200 + n * 160) % 320) / 320
        const [dx, dy] = dirOf(deg)
        const across = Math.max(1, half * (1 - u))
        for (let w = -across; w <= across; w += 0.5) pen.px(Math.round(rx + dx * long * u - dy * w), Math.round(ry + dy * long * u + dx * w), Math.abs(w) < across * 0.6 ? "x" : "y")
      })
    }
    pen.done(c)
  })
  fx("ice_front", { ...BOX, ms: times((SHATTER + 80) / SHOT_STEP + 1, SHOT_STEP), hits: [{ frame: 0, freeze: 40, shake: { amp: 2, ms: 180 } }] }, (c) => {
    if (c.t >= SHATTER + 80) return
    const pen = canvas()
    // the low ones stand two frames more as stumps and crumble
    if (c.t >= SHATTER) {
      crystalsOn(pen, spikesAt(c.t, false, 0.5 - (c.t - SHATTER) / 320).filter((k) => k[5]), LOW)
      return pen.done(c)
    }
    const all = spikesAt(c.t, false)
    const front = all.filter((k) => !k[5])
    const flashing = c.t >= SHATTER - 40
    crystalsOn(pen, front, flashing ? FLASH : FRONT)
    crystalsOn(pen, all.filter((k) => k[5]), flashing ? FLASH : LOW)
    if (c.t >= 200 && c.t < SHATTER - 40) {
      GLINTS.forEach((k, n) => {
        const [rx, ry, deg, long] = front[k]
        const u = ((c.t - 200 + n * 90) % 280) / 280
        // a band of light across the crystal, white in its middle and pale at its sides, sweeping from its root to its point, with a pale band behind it
        const [dx, dy] = dirOf(deg)
        for (let j = 0; j < 2; j++) {
          const v = u - 0.1 * j
          if (v < 0) continue
          const across = Math.max(1, front[k][4] * (1 - v))
          for (let w = -across; w <= across; w += 0.5) pen.px(Math.round(rx + dx * long * v - dy * w), Math.round(ry + dy * long * v + dx * w), j === 0 && Math.abs(w) < across * 0.6 ? "w" : "C")
        }
      })
    }
    if (c.t < 120) {
      const u = Math.min(1, c.t / 80)
      const size = c.t < 40 ? 1.3 : c.t < 80 ? 0.9 : 0.5
      for (const r of STAR) {
        for (let k = 1; k < r.long * size; k++) {
          const [x, y] = [Math.round(AT[0] + Math.cos(r.a) * k), Math.round(AT[1] + Math.sin(r.a) * k * 0.8)]
          pen.px(x + 1, y + 1, "Y")
          pen.px(x, y, k < 3 ? "w" : "x")
        }
      }
      if (c.t < 80) for (let k = 0; k < 6; k++) pen.px(Math.round(AT[0] - 4 - (8 + 6 * hash(k, 103)) * (u + 0.3)), Math.round(AT[1] + (hash(k, 104) - 0.5) * 10 * (u + 0.3)), k % 2 ? "C" : "x")
    }
    // cracks run out from where it struck before they break: dark and two px, so they aren't taken for glints
    const head = inRoomAt({ x: TARGET_X, y: 84 }, struckPose(HIT + c.t).head)
    CRACKS.forEach((pts, i) => {
      const grown = seg01((c.t - SHATTER + 320 - 40 * i) / 160)
      if (grown <= 0) return
      const cells = along(pts).filter(([x, y]) => (x - head[0]) ** 2 + (y - head[1]) ** 2 > 56)
      const n = Math.round(cells.length * grown)
      for (let k = 0; k < n; k++) {
        pen.px(cells[k][0], cells[k][1], "z")
        pen.px(cells[k][0] + 1, cells[k][1], "Y")
      }
      if (n > 0 && n < cells.length) pen.px(cells[n - 1][0], cells[n - 1][1] - 1, "w")
    })
    pen.done(c)
  })

  // He is caught in it: drawn again in the ice's keys while the crystals stand, a step paler for a moment after they shatter
  const COLDKEYS = { k: "z", M: "Y", S: "x" }
  const PALER = { k: "z", M: "y", S: "C" }
  fx("ice_frozen", { ...BOX, ms: times((SHATTER + 120) / SHOT_STEP + 1, SHOT_STEP) }, (c) => {
    if (c.t < 40 || c.t >= SHATTER + 120) return
    const pose = struckPose(HIT + c.t)
    const [ox, oy] = [TARGET_X - MAN_BOX.pivot[0], 84 - MAN_BOX.pivot[1]]
    // a step paler from the frame after it strikes, so his own colour never shows between the hit's white and the ice's blue; paler again for three frames after they shatter
    const keys = c.t < 80 || c.t >= SHATTER ? PALER : COLDKEYS
    man({ rect: (x, y, w, h, k) => c.rect(x + ox, y + oy, w, h, keys[k]), circ: (x, y, r, k) => c.circ(x + ox, y + oy, r, keys[k]) }, pose)
  })

  // The shards: from where the crystals were, out and up, turning, falling, bouncing, lying and melting away, little lifted so they fall soon
  // big chunks first, one from the middle of each big crystal, heavy, falling fast and bouncing; the engine's shards, each its crystal's outline, lit on top and rimmed; FLUNG: how fast each goes for its speed
  const FLUNG = [1, 1.25, 1, 1, 0.35, 0.3]
  const CHUNKS = [0, 1, 2, 4, 5, 6].map((k, i) => {
    const [dx, dy, deg, long, half] = SPIKES[k]
    const [rx, ry] = [AT[0] + dx, Math.min(FLOOR_DY, AT[1] + dy)]
    const [ux, uy] = dirOf(deg)
    const [x, y] = [rx + ux * long * 0.55, ry + uy * long * 0.55]
    const [ox, oy] = [x - AT[0], y - AT[1]]
    const n = Math.hypot(ox, oy) || 1
    const speed = (70 + 40 * hash(i, 143)) * FLUNG[i]
    const [vx, vy] = [(ox / n) * speed, (oy / n) * speed * 0.5 - 10]
    const [l, w] = [Math.min(13, long * 0.5), Math.min(4, half * 0.7)]
    const point = Math.min(l, w * 1.8)
    // 0.4 px in from its edges all round, as the engine draws px that far past a shard's edges
    const [back, front, side] = [-l / 2 - 0.2, l / 2 - 0.4, w - 0.4]
    const corners = [[back, -side], [front - point, -side], [front, 0], [front - point, side], [back, side], [back - 0.8, 0]].map(([a, b]) => [a / w, b / w])
    return { seed: 160 + i, n: 1, from: [x, y], angle: (Math.atan2(vy, vx) * 180) / Math.PI, speed: Math.hypot(vx, vy), gravity: 900, drag: 2.8, floor: [84, 90], bounce: 0.36, life: 460 + 50 * l + 80 * hash(i, 148), fade: 0.6, draw: "shard", corners, size: [w, 1.5], deg, spin: (hash(i, 147) - 0.5) * 400, lie: true, keys: "x", lit: "C", rim: "wy" }
  })
  // the small shards, the engine's: out and up, short, turning, falling, bouncing, lying and melting, lit on top
  const SPLINTERS = { seed: 151, n: 18, from: AT, ring: [4, 20], angle: [-193, 13], speed: [30, 80], gravity: 900, floor: [82, 91], bounce: 0.36, life: [380, 560], fade: 0.75, draw: "shard", corners: 4, stretch: [1.6, 2.4], size: [[1.4, 1.9], 1], spin: [-450, 450], keys: "C", lit: "w" }
  // of two chunks that lie together the nearer is drawn last, so the small one's point isn't hidden
  const NEAR_LAST = [4, 0, 1, 2, 3, 5]
  fx("ice_shards", { ...BOX, ms: times(1240 / SHOT_STEP, SHOT_STEP), hits: [{ frame: 0, shake: { amp: 1, ms: 120 } }] }, burst(SPLINTERS), ...NEAR_LAST.map((i) => burst(CHUNKS[i])))

  // The floor under him: frost with bright dashes, lying a while and going at a place of its own in each px; cold mist rolling along it
  const DASHES = Array.from({ length: 10 }, (_, i) => [-16 + 32 * hash(i, 121), 1 + 4 * hash(i, 122), 2 + Math.floor(2 * hash(i, 123))])
  const FROST_MS = 2240
  fx("ice_floor", { ...BOX, ms: times(FROST_MS / SHOT_STEP, SHOT_STEP) }, (c) => {
    const pen = canvas()
    // wide, melting in from its ragged edge and darkening, gone before its last frame
    const melt = seg01((c.t - 1100) / (FROST_MS - 1180))
    if (melt >= 1) return pen.done(c)
    const rx = (8 + 22 * out(c.t / 260)) * (1 - 0.9 * melt)
    for (let y = GROUND - 3; y <= GROUND + 5; y++) {
      for (let x = Math.floor(AT[0] - rx); x <= AT[0] + rx; x++) {
        const [ex, ey] = [(x - AT[0]) / rx, (y - GROUND - 1) / (rx * 0.25)]
        const spike = Math.max(0, Math.sin(Math.atan2(ey, ex) * 7 + 2)) ** 3 * 0.35
        const d = Math.hypot(ex, ey) - spike + (smooth(x * 0.4, y * 0.6, 125) - 0.5) * 0.45
        if (d > 1) continue
        const step = (d < 0.45 ? 0 : d < 0.75 ? 1 : 2) + Math.floor(melt * 2.5)
        pen.px(x, y, ["C", "x", "y", "Y", "Y"][Math.min(4, step)])
      }
    }
    for (const [dx, dy, long] of DASHES) {
      if (Math.abs(dx) > rx * 0.8 || melt > 0.4) continue
      for (let k = 0; k < long; k++) pen.px(Math.round(AT[0] + dx) + k, GROUND + Math.round(dy), "w")
    }
    pen.done(c)
  })
  // Light: a cold glow in his palm as it gathers and with the spear, a cold flash where it strikes fading as the crystals stand, and another as they shatter
  fx("ice_light", { ...BOX, ms: times(END / SHOT_STEP, SHOT_STEP) }, (c) => {
    const t = c.t
    let light = null
    if (t >= SHOT_GATHER && t < LAUNCH && palmPoint(c, t, 1)) {
      const sg = spearAt(t)
      const [px, py] = palmPoint(c, t, 1)
      const [hx, hy] = heldAt(c, t, SPEAR)
      light = [px + (hx - px) * sg, py + (hy - py) * sg, 0.06 + 0.24 * grownAt(t) + (t >= FORMED ? 0.25 * Math.exp(-(t - FORMED) / 70) : 0), 18 + 14 * grownAt(t)]
    }
    else if (t >= LAUNCH && t < HIT) light = [flightAt(t)[0], flightAt(t)[1] + LOWER(t), 0.3, 32]
    else if (t >= HIT) {
      const a = t - HIT
      const power = 0.55 * Math.exp(-a / 160) + 0.2 * (1 - seg01((a - SHATTER + 300) / 300)) + (a >= SHATTER ? 0.6 * Math.exp(-(a - SHATTER) / 120) : 0)
      if (power > 0.02) light = [AT[0], AT[1], power, 70]
    }
    if (!light) return
    c.lights([light], { ...LIGHT_STEPS, band: 0.14, falloff: 1.4, squash: 1.1 })
  })
  const ICE = "wCxyYz"
  // little of it on him, as it turned him white where the star was to show
  const LIGHT = { ...lightOf("#bfe4ff"), by: { fbl: { gain: 2.2, add: 0.4, from: 0.12 }, S: { gain: 0.25 }, M: { gain: 1.2, add: 0.2, from: 0.3 }, k: { gain: 0.2 }, [ICE]: { gain: 0 } } }

  play("ice_spear", [{ asset: "ice_light", ...SPOT, veil: LIGHT }, { asset: "ice_fx", ...SPOT }, { asset: "ice_leave", ...SPOT, at: LAUNCH },
    { asset: "ice_frozen", ...SPOT, at: HIT }, { asset: "ice_front", ...SPOT, at: HIT }, { asset: "ice_shards", ...SPOT, at: HIT + SHATTER, avoid: { head: 7 } }],
    { under: [{ asset: "ice_floor", ...SPOT, at: HIT }, { asset: "ice_back", ...SPOT, at: HIT }], end: END })
}
