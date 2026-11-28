// What the projectile examples share: he gathers a ball at his near hand, draws it in and throws it across the room to the other man,
// who is struck, rocks back and comes back. A scene adds the effect's own layers. It includes stickman and fx_kit so it loads alone.
format(1)
include("stickman.dgpx.js")
include("fx_kit.dgpx.js")

const SHOT_STEP = 40
const SHOOTER_X = 34
const TARGET_X = 128
// Both breathe until SHOT_LEAD; his hand is up by RAISED. It gathers from SHOT_GATHER, is whole at FORMED, held until COCK,
// drawn in by COCKED and leaves his hand at LAUNCH.
const SHOT_LEAD = 240
const RAISED = SHOT_LEAD + 240
const SHOT_GATHER = SHOT_LEAD + 80
// Formed over 520 ms
const FORMED = SHOT_GATHER + 520
// Held long enough to be seen whole, and drawn in over five frames and held two
const COCK = FORMED + 280
const COCKED = COCK + 200
const LAUNCH = COCKED + 200
// Near hand up before his chest, elbow down, knees a little bent, far hand low; as it gathers he sinks and settles back slowly
const SHOT_RAISE = { down: 1, lean: -0.5, nearHand: [8, 3], farHand: [5, 8] }
const SETTLED = { ...SHOT_RAISE, down: 2.2, lean: -1 }
// He draws it in toward his chest and sinks back on his heels a beat before the throw
const PULLED = { shift: -1.5, lean: -2, down: 2, nearHand: [3.5, 5], farHand: [4, 9] }
// He thrusts out and steps in, arm all but straight at shoulder height as it lets go; his hands come LAG ms after his hips
const SHOT_THRUST = { shift: 2.5, lean: 3, down: 2, nearHand: [11.9, -0.6], farHand: [4, 6], nearFoot: 20 }
const SHOOT_KEYS = [...idleLead(), [SHOT_LEAD, idleHow(SHOT_LEAD)], [RAISED, SHOT_RAISE], [FORMED, SETTLED], [COCK, SETTLED], [COCKED, PULLED], [COCKED + 80, PULLED],
  [LAUNCH - LAG - 40, { shift: 0.5, lean: 0.5, down: 2, nearHand: [7.5, 4], farHand: [5, 7], nearFoot: 18, nearLift: 2 }], [LAUNCH - LAG, SHOT_THRUST],
  [LAUNCH + 160, { ...SHOT_THRUST, nearHand: [11.7, 0] }], [LAUNCH + 360, { shift: 1, lean: 1, down: 1, nearHand: [8, 6], farHand: [5, 8], nearFoot: 18, nearLift: 2 }],
  [LAUNCH + 520, { nearFoot: 15, nearHand: [6, 9] }], [LAUNCH + 660, {}]]
const shootPose = motion(SHOOT_KEYS)
// struck in the chest: chest snaps back, then knees give as it comes forward again; far hand flies up, elbow inside him
const struckKeys = (hit) => [...idleLead(), [hit - 40, idleHow(hit - 40)], [hit, idleHow(hit)],
  [hit + 40, { lean: -6, shift: -1.5, down: 1, nearHand: [7, 3], farHand: [6, 0] }],
  [hit + 140, { lean: -5, shift: -2.5, down: 3, nearHand: [8, 3], farHand: [7, -2], farFoot: 6.5, farLift: 2 }],
  [hit + 340, { lean: -2.5, shift: -2.5, down: 3.8, nearHand: [7, 6], farHand: [5, 9], farFoot: 5 }],
  [hit + 560, { lean: -1, shift: -1.5, down: 2, nearHand: [6, 8], farHand: [3, 10], farFoot: 5 }],
  [hit + 760, { lean: 0.5, down: 0.5, farFoot: 7, farLift: 1.5 }], [hit + 920, {}]]

// His palm: dx px ahead of his near hand as the scene draws it (c.point) and 1 px up, none when the fx is drawn alone
const palmPoint = (c, t, dx = 1.5) => {
  const hand = c.point("nearHand", t)
  return hand && [hand[0] + dx, hand[1] - 1]
}

// One throw that flies for `fly` ms: its times, where it leaves and strikes, and the scene (the target flashing `flash` keys, 60 ms each)
function shot(fly, flash) {
  const HIT = LAUNCH + fly
  const SHOOT_DONE = moves("_shoot", SHOOT_KEYS)
  const STRUCK_DONE = moves("_struck", struckKeys(HIT), { face: -1, chestFirst: true })
  const struckPose = motion(struckKeys(HIT), { face: -1, chestFirst: true })
  const TOTAL = Math.max(SHOOT_DONE, STRUCK_DONE) + 400
  const handAt = (t) => inRoomAt({ x: SHOOTER_X, y: 84 }, shootPose(t).near.hand)
  const from = [handAt(LAUNCH)[0] + 7, handAt(LAUNCH)[1]]
  const chest = posed(idleHow(HIT), -1)
  const to = inRoomAt({ x: TARGET_X, y: 84 }, [(chest.neck[0] + chest.waist[0]) / 2, (chest.neck[1] + chest.waist[1]) / 2])
  const flightAt = (t) => {
    const s = seg01((t - LAUNCH) / fly)
    return [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s]
  }
  // the scene: what goes under the two men, the two of them, and the effect over them; they stand until `end` if it lasts longer
  const play = (name, tracks, { under = [], end = 0 } = {}) => {
    const until = Math.max(TOTAL, end)
    anim(name, { ...STAGE, tracks: ["room", ...under,
      { asset: "_struck", x: TARGET_X, y: 84, until: STRUCK_DONE }, { asset: "_idle_left", x: TARGET_X, y: 84, at: STRUCK_DONE, until },
      ...[flash[0], flash[1]].map((key, i) => key && { asset: "_struck", x: TARGET_X, y: 84, as: key, show: [HIT + 60 * i, HIT + 60 * (i + 1)] }).filter(Boolean),
      { asset: "_shoot", x: SHOOTER_X, y: 84, until: SHOOT_DONE }, { asset: "_idle", x: SHOOTER_X, y: 84, at: SHOOT_DONE, until }, ...tracks] })
  }
  return { HIT, TOTAL, from, to, handAt, flightAt, struckPose, play }
}
