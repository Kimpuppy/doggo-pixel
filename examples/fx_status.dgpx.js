// Three men, three states that stay on a body: poison, burning and a daze. Each comes on, loops and wears off in assets of its
// own, so that a game can hold its loop as long as it likes; burning is also a bundle of three states in one sheet (burn_catch,
// burn_held, burn_end).
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")
pal(LIGHT_KEYS)
pal({ w: "#ffffff" })
pal({ a: "#1c3a22", c: "#2f7d33", d: "#67c23f", e: "#b7ec57", h: "#ecffab", p: "#d9efb0" }) // poison, dark to light, and skin it has got into
pal({ v: "#3f8a3c", s: "#68b54a" }) // strengths of its fog
pal({ N: "#621710", A: "#a62910", B: "#de4712", F: "#f98320", H: "#ffb938", O: "#ffe88f", T: "#fffbe6" }) // flames, dark to light
pal({ t: "#2a2630", u: "#3a3540" }) // strengths of smoke
pal({ x: "#8a6a14", y: "#e8c030", z: "#fff0a0" }) // stars, dark to light
{
  const LOOP = 960
  const LOOPS = 2
  const LOCAL = { w: 64, h: 76, pivot: [32, 64] }
  const STARTS = { poison: 160, burn: 520, daze: 880 }
  const LOCAL_FEET = { x: LOCAL.pivot[0], y: LOCAL.pivot[1] }
  const turn = (t) => (2 * Math.PI * t) / LOOP
  const GLOWS = "12345678wacdehpvsNABFHOTtuxyz"
  const NOT_THE_ROOM = GLOWS + "kMS"

  // Poison. He is bent over it, a hand on his stomach. Once a loop it takes him: he buckles, and it comes out of him
  const sickHow = (t) => {
    const fit = Math.max(0, -Math.cos(turn(t))) ** 8
    return { down: 2.2 + 0.4 * Math.sin(turn(t)) + 0.7 * fit, chest: 1.4 + 0.6 * fit, lean: 3.6 + 0.5 * Math.sin(turn(t)) + 3.4 * fit, shift: -0.5 - 0.5 * fit, nearHand: [2.5 - 1.2 * fit, 5 - 0.8 * fit], farHand: [3.5 - fit, 9.5], nearFoot: 14 }
  }
  loops("_sick", LOOP, 40, sickHow)
  const SICK_IN = moves("_sick_in", [[0, idleHow(0)], [80, { lean: -2, shift: -0.5, down: 0.5, nearHand: [5, 4], farHand: [-5, 7] }], [160, { lean: -2.5, down: 0.5, nearHand: [4.5, 3], farHand: [-5, 8] }], [300, { lean: 2, down: 1.5, chest: 0.8, nearHand: [3, 5], farHand: [2, 9.5], nearFoot: 14 }], [420, sickHow(0)]])
  const SICK_OUT = moves("_sick_out", [[0, sickHow(0)], [160, { lean: 2.5, down: 1.5, chest: 0.8, nearHand: [3.5, 7], farHand: [2, 10], nearFoot: 14 }], [320, { lean: 0.5, down: 0.4, nearHand: [5, 9.5], nearFoot: 15 }], [440, {}]])
  // bubbles out of him, each on whole turns of the loop, going up and bursting
  const BUBBLES = Array.from({ length: 11 }, (_, i) => ({ turns: i % 3 ? 1 : 2, phase: hash(i, 1), x: (hash(i, 2) - 0.5) * 18, from: 34 + hash(i, 3) * 16, rise: 13 + hash(i, 4) * 15, big: hash(i, 5) < 0.6, sway: 0.8 + hash(i, 6) * 1.6 }))
  const bubble = (c, b, u) => {
    const [x, y] = [Math.round(32 + b.x + b.sway * Math.sin(u * 9 + b.phase * 6)), Math.round(b.from - b.rise * u)]
    if (u > 0.88) {
      const r = 2 + Math.round(((u - 0.88) / 0.12) * 2)
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.px(x + dx * r, y + dy * r, u > 0.94 ? "c" : "d")
      return
    }
    if (b.big) {
      for (const [dx, dy] of [[-1, -2], [0, -2], [1, -2], [-2, -1], [2, -1], [-2, 0], [2, 0], [-2, 1], [2, 1], [-1, 2], [0, 2], [1, 2]]) c.px(x + dx, y + dy, u < 0.6 ? "d" : "c")
      c.px(x - 1, y - 1, "h")
    } else {
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) c.px(x + dx, y + dy, u < 0.6 ? "e" : "d")
    }
  }
  const bubbles = (c, t, share = 1) => BUBBLES.forEach((b, i) => {
    if (hash(i, 9) > share) return
    bubble(c, b, ((t * b.turns) / LOOP + b.phase) % 1)
  })
  const FIT_AT = LOOP / 2 - 60
  const SKULL = [".hhhhh.", "hhhhhhh", "haahaah", "haahaah", "ehhahhe", ".ehhhe.", ".e.e.e."]
  const skull = (c, t) => {
    const u = (t - FIT_AT) / 520
    if (u <= 0 || u >= 1) return
    const [x, y] = [Math.round(28 + 3 * Math.sin(u * 5)), Math.round(26 - 18 * out(u))]
    const fading = u > 0.85 ? { h: "c", e: "c", a: "a" } : u > 0.65 ? { h: "e", e: "d", a: "a" } : null
    SKULL.forEach((row, b) => {
      for (let a = 0; a < row.length; a++) {
        if (row[a] === ".") continue
        c.px(x + a, y + b, fading ? fading[row[a]] : row[a])
      }
    })
  }
  const drops = (c, t) => {
    for (const [off, x] of [[0, 37], [70, 38], [150, 36]]) {
      const u = (t - FIT_AT - off) / 300
      if (u <= 0 || u >= 1) continue
      const y = Math.round(38 + 26 * u * u)
      c.rect(x, y, 1, 3, "e")
      c.px(x, y - 1, "d")
    }
  }
  // what he stands
  const puddle = (c, size, t) => {
    if (size < 0.1) return
    const beat = 1 + 0.06 * Math.sin(turn(t))
    c.ellipse(32, 65, 19 * size * beat, 4.2 * size, "a")
    c.ellipse(32, 65, 15 * size * beat, 3 * size, "c")
    c.ellipse(30, 65, 8 * size * beat, 1.5 * size, "d")
  }
  // higher and thicker than at first, so that it shows round him and on the floor.
  const FOG = (c, t, size) => field(c, [0, 42, 64, 30], (x, y) => size * (1 - Math.abs(y - 63) / 17) * (0.45 + 1.0 * noise(x / 7 + y / 9, (t % LOOP) / LOOP, 8, 5)) * (1 - Math.abs(x - 32) / 32) ** 0.7, [0.36, 0.64], "vs", 0.06)
  const SICK_SPAN = SICK_IN + LOOPS * LOOP + SICK_OUT
  fx("poison_fog", { ...LOCAL, ms: [280, ...times((SICK_SPAN - 120 - 280) / 40, 40)] }, (c) => FOG(c, c.t, seg(c.t, 120, SICK_IN) * (1 - seg(c.t, SICK_SPAN - SICK_OUT, SICK_SPAN - 40))))
  const FOG_VEIL = { mix: "#7fd15a", steps: { v: 0.22, s: 0.4 }, by: { [NOT_THE_ROOM]: { gain: 0 } } }
  // it comes down on him from above and bursts on his head; it goes into him from the top down
  const FALL = 120
  fx("poison_in", { ...LOCAL, ms: times(SICK_IN / 40, 40), next: "poison_loop" },
    behind((c) => puddle(c, seg(c.t, 120, SICK_IN), c.t)),
    (c) => {
      if (c.t < FALL) {
        const y = 4 + (22 * c.t) / FALL
        c.circ(32, y, 3, "c")
        c.circ(32, y, 2, "e")
        c.rect(32, Math.max(0, y - 8), 1, 5, "d")
      }
      c.scan("_sick_in", 32, 64, { keys: "cde", rows: 12, ms: 260, at: FALL, from: "top" })
      bubbles(c, c.t, seg(c.t, 200, SICK_IN))
    },
    burst({ seed: 3, n: 14, at: FALL, from: [32, 20], spread: [1, 2], angle: [-175, -5], speed: [30, 90], gravity: 300, floor: 66, life: [220, 400], draw: "dot", keys: "ehdc", fade: 0.6 }))
  fx("poison_loop", { ...LOCAL, loop: true, ms: times(LOOP / 40, 40) },
    behind((c) => puddle(c, 1, c.t)),
    (c) => {
      bubbles(c, c.t)
      c.scan("_sick", 32, 64, { keys: "cde", rows: 14, ms: 240, at: LOOP / 2 - 120, from: "bottom" })
      skull(c, c.t)
      drops(c, c.t)
    })
  fx("poison_out", { ...LOCAL, ms: times(SICK_OUT / 40 - 1, 40) },
    behind((c) => puddle(c, 1 - seg(c.t, 0, SICK_OUT - 40), c.t)),
    (c) => bubbles(c, c.t, 1 - seg(c.t, 0, SICK_OUT - 80)),
    burst({ seed: 4, n: 12, at: 0, from: [32, 40], spread: [3, 8], angle: [-170, -10], speed: [24, 60], gravity: 40, life: [240, 420], draw: "dot", keys: "hed", fade: 0.6 }))

  // Burning. He stamps from foot to foot and beats at himself
  const burnHow = (t) => {
    const a = 2 * turn(t)
    const blow = (at) => Math.max(0, Math.cos(a - at)) ** 3
    const [near, far] = [blow(Math.PI / 2), blow((3 * Math.PI) / 2)]
    return { down: 0.9 + 0.7 * Math.abs(Math.sin(a)), shift: 0.9 * Math.sin(a), lean: 1 + 1.4 * Math.sin(a), nearHand: [8 - 5.5 * near, -4 + 6.5 * near], farHand: [-7 + 11.5 * far, -3 + 5.5 * far], nearLift: 2.6 * Math.max(0, Math.sin(a)), farLift: 2.6 * Math.max(0, -Math.sin(a)), nearFoot: 15, farFoot: 8 }
  }
  loops("_burn", LOOP, 40, burnHow)
  const BURN_IN = moves("_burn_in", [[0, idleHow(0)], [80, { air: 1.5, lean: -1.5, nearHand: [8, -3], farHand: [-8, -2] }], [160, { lean: -0.5, down: 0.6, nearHand: [8, -2], farHand: [-7, -6] }], [280, burnHow(0)]])
  // going out: the flames gone, he bends to beat out the last of it and straightens; from the pose of his stamp it starts
  const OUT_KEYS = [[120, { lean: 1, down: 1, nearHand: [6, 4], farHand: [-4, 6] }], [280, { lean: 3, down: 2.2, chest: 0.6, nearHand: [4.5, 8.5], farHand: [-2, 9.5] }], [480, { lean: 1.5, down: 1, nearHand: [5, 9.5] }], [600, {}]]
  const BURN_OUT = moves("_burn_out", [[0, burnHow(0)], ...OUT_KEYS])
  const FLAME = "HFBAN"
  const flare = (t) => Math.max(0, -Math.cos(turn(t))) ** 6
  const FIRE = { reach: [3, 12], keys: FLAME, up: 0.65, speed: 70, seed: 3 }
  // small flames on him, each on a joint, in front of him
  const tongue = (c, x, y, tall, seed, t) => {
    const high = tall * (0.7 + 0.6 * noise(seed, (t % LOOP) / LOOP, 10, 7))
    for (let r = 0; r < high; r++) {
      const u = r / high
      const half = Math.round((1 - u) ** 0.8 * (1 + tall * 0.24))
      const bend = Math.round(1.6 * u * Math.sin(u * 3 + turn(t) * 3 + seed))
      for (let d = -half; d <= half; d++) c.px(Math.round(x) + d + bend, Math.round(y) - r, Math.abs(d) === half ? "B" : u < 0.45 ? (d === 0 ? "O" : "H") : "F")
    }
  }
  const licks = (c, t, how, power) => {
    if (power < 0.15) return
    const p = posed(how)
    const at = (q) => inRoomAt(LOCAL_FEET, q)
    tongue(c, ...at(p.hip), 11 * power, 1, t)
    tongue(c, ...at(p.near.knee), 7 * power, 2, t)
    tongue(c, ...at(p.waist), 13 * power, 3, t)
    tongue(c, ...at(p.near.shoulder), 11 * power, 4, t)
    tongue(c, ...at([p.head[0], p.head[1] - 4]), 8 * power, 5, t)
  }
  fx("burn_in", { ...LOCAL, ms: times(BURN_IN / 40, 40), next: "burn_loop" },
    behind((c) => c.aura("_burn_in", 32, 64, { ...FIRE, up: 1 - 0.35 * seg(c.t, 0, BURN_IN), power: 0.7 * seg(c.t, 0, BURN_IN - 40) })),
    (c) => {
      const u = seg(c.t, 0, 200)
      if (u < 1) floorRing(c, 32, 65, 4 + 12 * out(u), 3, "HFBA"[Math.floor(u * 4)], 1.05 - u, 20)
      licks(c, c.t, burnHow(0), seg(c.t, 80, BURN_IN))
    },
    burst({ seed: 5, n: 10, at: 0, from: [32, 62], spread: [8, 1], angle: [-120, -60], speed: [40, 90], drag: 2, life: [200, 420], draw: "dot", keys: "OHFBA", fade: 0.6 }))
  fx("burn_loop", { ...LOCAL, loop: true, ms: times(LOOP / 40, 40) },
    behind((c) => c.aura("_burn", 32, 64, { ...FIRE, power: 0.7 + 0.3 * flare(c.t) })),
    (c) => licks(c, c.t, burnHow(c.t), 1 + 0.4 * flare(c.t)),
    burst({ seed: 9, n: 8, at: LOOP / 2 - 40, from: [32, 38], spread: [6, 10], angle: [-125, -55], speed: [50, 100], drag: 2, life: [160, 320], draw: "streak", keys: "OHFB", fade: 0.5 }),
    emit({ seed: 6, rate: 22, from: [32, 40], spread: [10, 14], angle: [-110, -70], speed: [24, 46], sway: 2, life: [260, 480], draw: "dot", keys: "OHFBA", fade: 0.6 }))
  fx("burn_out", { ...LOCAL, ms: times(7, 40) },
    behind((c) => c.aura("_burn_out", 32, 64, { ...FIRE, up: 0.65 + 0.35 * seg(c.t, 0, 280), power: 0.7 * (1 - seg(c.t, 0, 280)) })),
    (c) => licks(c, c.t, burnHow(0), 1 - seg(c.t, 0, 200)))
  // the light it gives, and the smoke off it
  const BURN_SPAN = BURN_IN + LOOPS * LOOP + BURN_OUT
  const burning = (t) => seg(t, 0, BURN_IN) * (1 - seg(t, BURN_SPAN - BURN_OUT, BURN_SPAN - BURN_OUT + 280))
  // in a box of its own, wider than his, so that it reaches 40 px to each side of its middle and 36 up and down without
  const LIGHT_BOX = { w: 96, h: 92, pivot: [48, 64] }
  const glow = (c, t) => {
    const power = burning(t) * (0.55 + 0.25 * noise(1, (t % LOOP) / LOOP, 12, 8))
    c.lights([[48, 52, power, 40]], { ...FEW_STEPS, falloff: 1.2, squash: 1.1 })
  }
  fx("burn_light", { ...LIGHT_BOX, ms: times((BURN_SPAN - BURN_OUT + 320) / 40, 40) }, (c) => glow(c, c.t))
  // the room's floor and wall answer the burning light strongly, with a shine: here by their keys
  const ROOM_LIT = { gain: 2.4, add: 0.4, from: 0.12 }
  const BURN_LIT = { light: "#ffb070", steps: { 1: 0.08, 2: 0.2, 3: 0.4, 4: 0.66 }, by: { fbl: ROOM_LIT, S: { gain: 0.5 }, M: { gain: 1.6 }, k: { gain: 0.25 }, [GLOWS]: { gain: 0 } }, layer: ROOM_LIT }
  const SMOKE = { mix: "#15121a", steps: { t: 0.22, u: 0.42 }, by: { [GLOWS]: { gain: 0 } } }
  // smoke off him while he burns, and puffs of it as it goes out
  const STEADY = { seed: 7, rate: 11, from: [32, 28], spread: [6, 3], angle: [-100, -80], speed: [20, 36], sway: 2, life: [420, 700], draw: "puff", size: [2, 5], keys: "ut", fade: 0.5 }
  const PUFFS = { seed: 8, rate: 26, from: [32, 34], spread: [8, 8], angle: [-100, -80], speed: [18, 34], sway: 2, life: [420, 720], draw: "puff", size: [2, 6], keys: "ut", fade: 0.5 }
  fx("burn_smoke", { ...LOCAL, ms: [BURN_IN + 40, ...times((BURN_SPAN + 200 - BURN_IN - 40) / 40, 40)] },
    emit({ ...STEADY, at: BURN_IN, until: BURN_SPAN - BURN_OUT }),
    emit({ ...PUFFS, at: BURN_SPAN - BURN_OUT, until: BURN_SPAN - BURN_OUT + 320 }))

  // A daze. A blow on his head snaps it back, his knees go and he sways round, his arms hanging, with stars going round his head
  const dazedHow = (t) => {
    const a = turn(t)
    return { down: 2 + 0.8 * Math.cos(2 * a), chest: 0.6, shift: 2.4 * Math.sin(a), lean: 3.6 * Math.sin(a + 0.6), nearHand: [5 - 3 * Math.sin(a - 0.5), 10.5], farHand: [-5 - 3 * Math.sin(a - 0.5), 10.5], nearFoot: 16, farFoot: 7, nearLift: 1.2 * Math.max(0, Math.sin(a)) ** 3, farLift: 1.2 * Math.max(0, -Math.sin(a)) ** 3 }
  }
  loops("_dazed", LOOP, 40, dazedHow)
  const DAZED_IN = moves("_dazed_in", [[0, idleHow(0)], [40, { lean: -4.5, shift: -1, down: 0.6, nearHand: [7, 5], farHand: [-7, 5] }], [120, { lean: -5.5, shift: -1.5, down: 1, nearHand: [8, 3], farHand: [-8, 4] }], [260, { lean: -1, shift: -0.5, down: 3, nearHand: [6, 9], farHand: [-6, 9], nearFoot: 16, farFoot: 7 }], [440, dazedHow(0)]])
  const DAZED_OUT = moves("_dazed_out", [[0, dazedHow(0)], [100, { lean: 0, down: 1.6, chest: 0.3, nearHand: [5, 10], farHand: [-5, 10], nearFoot: 16, farFoot: 7 }], [180, { lean: 3.5, down: 1.6, nearHand: [5, 10], farHand: [-5, 10], nearFoot: 16, farFoot: 7 }], [260, { lean: -3.5, down: 1.5, nearHand: [5, 10], farHand: [-5, 10], nearFoot: 16, farFoot: 7 }], [360, { lean: -1, down: 1.2, nearHand: [5.5, 10], farHand: [-5.5, 10], nearFoot: 15.5, farFoot: 7.5 }], [460, { lean: 0.6, down: 0.6, nearHand: [6, 10], nearFoot: 15, farFoot: 8 }], [560, {}]])
  // the stars: a cross with a light middle, smaller and darker at the back of their ring; the ring goes with his head
  const STARS = 4
  const star = (c, x, y, big, key, mid) => {
    if (big) {
      c.rect(x - 3, y, 7, 1, key)
      c.rect(x, y - 3, 1, 7, key)
      c.rect(x - 1, y - 1, 3, 3, key)
      c.px(x, y, mid)
    } else {
      c.rect(x - 1, y, 3, 1, key)
      c.rect(x, y - 1, 1, 3, key)
    }
  }
  // a dashed ring for the stars to run
  const track = (c, t, head, back) => {
    for (let deg = 0; deg < 360; deg += 6) {
      const a = (deg * Math.PI) / 180
      if (Math.sin(a) >= 0 === back || (deg + t * 0.3) % 60 > 30) continue
      c.px(Math.round(head[0] + 14 * Math.cos(a)), Math.round(head[1] - 10 + 4 * Math.sin(a)), "x")
    }
  }
  const ring = (c, t, head, back, count = STARS, spin = 0) => {
    for (let i = 0; i < count; i++) {
      const a = turn(t) + spin + (i * 2 * Math.PI) / STARS
      if (Math.sin(a) >= 0 === back) continue
      const [x, y] = [Math.round(head[0] + 14 * Math.cos(a)), Math.round(head[1] - 10 + 4 * Math.sin(a))]
      const shine = (Math.floor(t / 80) + i) % 3 === 0
      star(c, x, y, !back, back ? "x" : "y", shine ? "w" : "z")
    }
  }
  const headOf = (how) => inRoomAt(LOCAL_FEET, posed(how).head)
  // a spark trailing each star round his head, 80 ms behind it
  const trail = (c, t, head) => {
    for (let i = 0; i < STARS; i++) {
      const a = turn(t - 80) + (i * 2 * Math.PI) / STARS
      c.px(Math.round(head[0] + 14 * Math.cos(a)), Math.round(head[1] - 10 + 4 * Math.sin(a)), Math.sin(a) < 0 ? "x" : "y")
    }
  }
  const dazedInPose = motion([[0, idleHow(0)], [40, { lean: -4.5, shift: -1, down: 0.6, nearHand: [7, 5], farHand: [-7, 5] }], [120, { lean: -5.5, shift: -1.5, down: 1, nearHand: [8, 3], farHand: [-8, 4] }], [260, { lean: -1, shift: -0.5, down: 3, nearHand: [6, 9], farHand: [-6, 9], nearFoot: 16, farFoot: 7 }], [440, dazedHow(0)]])
  const bonk = (c, t) => {
    const u = seg(t, 0, 180)
    if (u >= 1) return
    const head = inRoomAt(LOCAL_FEET, dazedInPose(0).head)
    const size = out(u * 3.2) * (1 - seg(u, 0.4, 1))
    for (const [deg, long] of [[-90, 13], [-40, 9], [-140, 10], [-10, 6], [-170, 6]]) spike(c, head[0], head[1] - 5, deg, Math.round(long * size), "wzyx")
    const core = (1 - seg(u, 0, 0.5)) * 4
    if (core > 0.7) c.circ(head[0], head[1] - 5, core, "z")
  }
  const headInAt = (t) => inRoomAt(LOCAL_FEET, dazedInPose(t).head)
  fx("daze_in", { ...LOCAL, ms: times(DAZED_IN / 40, 40), next: "daze_loop" },
    behind((c) => {
      if (c.t >= 200) ring(c, c.t, headInAt(c.t), true, Math.ceil(seg(c.t, 200, DAZED_IN) * STARS))
    }),
    (c) => {
      bonk(c, c.t)
      if (c.t >= 200) ring(c, c.t, headInAt(c.t), false, Math.ceil(seg(c.t, 200, DAZED_IN) * STARS))
    },
    burst({ seed: 11, n: 7, at: 0, from: [32, 22], spread: [1, 2], angle: [-170, -10], speed: [40, 100], drag: 3, life: [120, 260], draw: "streak", keys: "wzyx", fade: 0.5 }))
  fx("daze_loop", { ...LOCAL, loop: true, ms: times(LOOP / 40, 40) },
    behind((c) => {
      track(c, c.t, headOf(dazedHow(c.t)), true)
      ring(c, c.t, headOf(dazedHow(c.t)), true)
    }),
    (c) => {
      track(c, c.t, headOf(dazedHow(c.t)), false)
      trail(c, c.t, headOf(dazedHow(c.t)))
      ring(c, c.t, headOf(dazedHow(c.t)), false)
    })
  // they fly off as he shakes his head
  const flyOff = (c, back) => {
    const u = seg(c.t, 0, 300)
    if (u >= 1) return
    const head = headOf(dazedHow(0))
    for (let i = 0; i < STARS; i++) {
      const a = (i * 2 * Math.PI) / STARS
      if (Math.sin(a) >= 0 === back) continue
      const far = 14 + 8 * out(u)
      const [x, y] = [Math.round(head[0] + far * Math.cos(a)), Math.round(head[1] - 10 + far * 0.4 * Math.sin(a) - 4 * u)]
      if (u < 0.6) star(c, x, y, !back, back ? "x" : "y", "z")
      else star(c, x, y, false, u < 0.8 ? "y" : "x", "x")
    }
  }
  fx("daze_out", { ...LOCAL, ms: times(9, 40) }, behind((c) => flyOff(c, true)), (c) => flyOff(c, false))

  // Each of them: he stands, it comes on, it goes round, it wears off and he stands. Round his body go what lies under him and what is on him
  const PLACES = { poison: { x: 32, y: 84 }, burn: { x: 80, y: 84 }, daze: { x: 128, y: 84 } }
  const lengths = { poison: [SICK_IN, SICK_OUT], burn: [BURN_IN, BURN_OUT], daze: [DAZED_IN, DAZED_OUT] }
  const stages = (name) => {
    const [come, go] = lengths[name]
    const on = STARTS[name] + come
    const off = on + LOOPS * LOOP
    return { at: STARTS[name], on, off, end: off + go }
  }
  const TOTAL = Math.max(...Object.keys(PLACES).map((n) => stages(n).end)) + 160
  const parts = (name, assets, extra = {}) => {
    const s = stages(name)
    const place = PLACES[name]
    return [{ asset: assets[0], ...place, at: s.at, until: s.on, ...extra }, { asset: assets[1], ...place, at: s.on, until: s.off, ...extra }, { asset: assets[2], ...place, at: s.off, until: s.end, ...extra }]
  }
  const body = (name, assets, extra = {}) => {
    const s = stages(name)
    const place = PLACES[name]
    return [{ asset: "_idle", ...place, until: s.at }, ...parts(name, assets, extra), { asset: "_idle", ...place, at: s.end, until: TOTAL }]
  }
  // poison gets into his colours from when it lands, and leaves them when it wears off
  const poisonSkin = (() => {
    const s = stages("poison")
    const tint = { as: "acp" }
    const skin = { as: "kMp" }
    return [{ asset: "_sick_in", ...PLACES.poison, at: s.at, ...skin, show: [s.at + 200, s.at + 280] }, { asset: "_sick_in", ...PLACES.poison, at: s.at, ...tint, show: [s.at + 280, s.on] },
      { asset: "_sick", ...PLACES.poison, at: s.on, until: s.off, ...tint }, { asset: "_sick_out", ...PLACES.poison, at: s.off, ...tint, show: [s.off, s.off + 240] }, { asset: "_sick_out", ...PLACES.poison, at: s.off, ...skin, show: [s.off + 240, s.off + 360] }]
  })()
  // burning turns him dark, all over, so that the flames stand out on him; a dithered step on the way in and two on the way out
  const sootSkin = (() => {
    const s = stages("burn")
    const soot = { as: "kNA", ...PLACES.burn }
    const half = { ...soot, as: "kNS" }
    return [{ asset: "_burn_in", at: s.at, ...half, show: [s.at + 120, s.at + 200] }, { asset: "_burn_in", at: s.at, ...soot, show: [s.at + 200, s.on] }, { asset: "_burn", at: s.on, until: s.off, ...soot }, { asset: "_burn_out", at: s.off, ...soot, show: [s.off, s.off + 200] }, { asset: "_burn_out", at: s.off, ...half, show: [s.off + 200, s.off + 380] }]
  })()
  const onlySide = (tracks, side) => tracks.map((t) => ({ ...t, only: side }))
  const sides = (name, assets) => [onlySide(parts(name, assets), "behind"), onlySide(parts(name, assets), "front")]
  const [poisonBack, poisonFront] = sides("poison", ["poison_in", "poison_loop", "poison_out"])
  const [burnBack, burnFront] = sides("burn", ["burn_in", "burn_loop", "burn_out"])
  const [dazeBack, dazeFront] = sides("daze", ["daze_in", "daze_loop", "daze_out"])
  anim("status", { ...STAGE, tracks: ["room",
    { asset: "poison_fog", ...PLACES.poison, at: STARTS.poison, veil: FOG_VEIL },
    ...poisonBack, ...burnBack, ...dazeBack,
    ...body("poison", ["_sick_in", "_sick", "_sick_out"]), ...poisonSkin,
    ...body("burn", ["_burn_in", "_burn", "_burn_out"]), ...sootSkin,
    ...body("daze", ["_dazed_in", "_dazed", "_dazed_out"]),
    ...poisonFront, ...burnFront, ...dazeFront,
    { asset: "burn_light", ...PLACES.burn, at: STARTS.burn, veil: BURN_LIT, clip: [0, 0, BOX.w, BOX.h] },
    { asset: "burn_smoke", ...PLACES.burn, at: STARTS.burn, veil: SMOKE }] })

  // The burning state as one bundle a game plays by its states' names: catching fire goes straight on into burning (next), which
  // loops until the game puts it out with the last state: the flames are gone in 280 ms
  fx("burn_light_in", { ...LIGHT_BOX, ms: times(BURN_IN / 40, 40), next: "burn_light_loop" }, (c) => glow(c, c.t))
  fx("burn_light_loop", { ...LIGHT_BOX, loop: true, ms: times(LOOP / 40, 40) }, (c) => glow(c, LOOP + c.t))
  fx("burn_light_out", { ...LIGHT_BOX, ms: times(320 / 40, 40) }, (c) => glow(c, BURN_SPAN - BURN_OUT + c.t))
  fx("burn_smoke_loop", { ...LOCAL, loop: true, ms: times(LOOP / 40, 40) }, emit(STEADY))
  fx("burn_smoke_out", { ...LOCAL, ms: times((320 + 720) / 40, 40) }, emit({ ...PUFFS, until: 320 }))
  const FEET = { x: 48, y: 64 }
  // his body, and over it the same body in soot keys for each [keys, from, to] on the state's clock
  const sooted = (asset, until, steps) => [{ asset, ...FEET, until }, ...steps.map(([as, from, to]) => ({ asset, ...FEET, until, as, show: [from, to] }))]
  const aflame = (flames, body) => [{ asset: flames, ...FEET, only: "behind" }, ...body, { asset: flames, ...FEET, only: "front" }]
  anim("burn_catch", { ...LIGHT_BOX, loop: false, next: "burn_held", tracks: [...aflame("burn_in", sooted("_burn_in", BURN_IN, [["kNS", 120, 200], ["kNA", 200, BURN_IN]])),
    { asset: "burn_light_in", ...FEET, veil: BURN_LIT }] })
  anim("burn_held", { ...LIGHT_BOX, loop: true, tracks: [...aflame("burn_loop", sooted("_burn", LOOP, [["kNA", 0, LOOP]])),
    { asset: "burn_light_loop", ...FEET, veil: BURN_LIT }, { asset: "burn_smoke_loop", ...FEET, veil: SMOKE }] })
  anim("burn_end", { ...LIGHT_BOX, loop: false, tracks: [...aflame("burn_out", [...sooted("_burn_out", BURN_OUT, [["kNA", 0, 200], ["kNS", 200, 380]]), { asset: "_idle", ...FEET, at: BURN_OUT, until: 1040 }]),
    { asset: "burn_light_out", ...FEET, veil: BURN_LIT }, { asset: "burn_smoke_out", ...FEET, veil: SMOKE }] })
  for (const from of [120, 240, 360]) {
    moves(`_burn_out_${from}`, [[0, burnHow(from)], ...OUT_KEYS])
    fx(`burn_out_${from}`, { ...LOCAL, ms: times(7, 40) },
      behind((c) => c.aura(`_burn_out_${from}`, 32, 64, { ...FIRE, up: 0.65 + 0.35 * seg(c.t, 0, 280), power: 0.7 * (1 - seg(c.t, 0, 280)) })),
      (c) => licks(c, c.t, burnHow(from), 1 - seg(c.t, 0, 200)))
    anim(`burn_end_${from}`, { ...LIGHT_BOX, loop: false, tracks: [...aflame(`burn_out_${from}`, [...sooted(`_burn_out_${from}`, BURN_OUT, [["kNA", 0, 200], ["kNS", 200, 380]]), { asset: "_idle", ...FEET, at: BURN_OUT, until: 1040 }]),
      { asset: "burn_light_out", ...FEET, veil: BURN_LIT }, { asset: "burn_smoke_out", ...FEET, veil: SMOKE }] })
  }
  sheet("burn", ["burn_catch", "burn_held", "burn_end", "burn_end_120", "burn_end_240", "burn_end_360"], { pad: 1, tracksOnly: true })
}
