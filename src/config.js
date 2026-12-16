// Every value that shapes how the game feels. Units: meters, seconds, radians.
// The tuning panel (T in game) edits this object live; "Copy values" exports your changes.
export const config = {
  // gravity and jumps
  gravity: 14,
  jumpVel: 7,            // ground jump: height = jumpVel² / (2·gravity)
  doubleJumpVel: 6.5,
  airJumps: 1,
  coyoteTime: 0.1,       // can still ground-jump this long after running off a ledge
  jumpBuffer: 0.12,      // a jump pressed this long before landing still fires on landing

  // ground movement
  runSpeed: 8,
  groundAccel: 10,
  friction: 6,
  stopSpeed: 2,

  // air movement (Quake-style: turning while strafing in the air builds speed)
  airAccel: 12,
  airCap: 1,             // max speed you can add along your wish direction in the air
  softCap: 18,           // above this horizontal speed, drag pulls you back
  capDrag: 1.5,

  // stamina: dash, air-dash and double jump cost 1 pip, a dash-jump 2; slides and mantles are free
  staminaMax: 3,
  staminaRegen: 3,       // seconds per pip (Deadlock: about 4.5)

  // Shift tap: dash. Fixed distance, so it reads the same at any speed; it never slows you down.
  dashDistance: 6,
  dashTime: 0.2,
  dashExitSpeed: 10,     // speed you keep when the dash ends
  dashUpMax: 0.35,       // air dashes follow your aim, but only this much upward (sin of the angle)
  dashJumpSpeed: 14,     // dash-jump: jump during a ground dash (blue stamina) for a long jump
  dashJumpVel: 6,
  dashJumpGrace: 0.12,   // the dash-jump window stays open this long after the dash ends

  // Shift hold: crouch, or slide when you come in fast (out of a dash or a landing) or tap W while crouched
  crouchSpeed: 3.5,
  slideCurve: 1,         // slide length vs entry speed: 0 sqrt, 1 log, 2 1-exp
  slideDistMin: 3,       // meters from a standstill (crouch + tap W)
  slideDistRun: 8,       // meters from a full run (runSpeed)
  slideStartSpeed: 7,    // a slide never starts slower than this
  slideMinSpeed: 5,      // a landing or dash needs this much speed to turn into a slide
  slideEndSpeed: 3,

  // bullet time (hold Q in the air): the world slows to btWorld, you to btPlayer, burning stamina
  btWorld: 0.25,
  btPlayer: 0.5,
  btDrain: 0.8,          // real seconds per pip (3 pips: 2.4 s of slow motion)
  btMinStart: 0.5,       // pips needed to start
  btRamp: 0.08,          // seconds to ease in and out
  btFullFire: 1,         // 1: your rifle keeps its full real-time fire rate in bullet time; 0: it slows with you

  // C in the air: a press well above the ground dodges, one just as you land L-cancels
  dodgeCost: 0.5,        // stamina, once per airtime (Deadlock's down dash: ½ bar)
  dodgeBrake: 0,         // share of your sideways speed the dodge removes... (default: the Dive preset)
  dodgeSlam: 5,          // ...and how fast it sends you down (m/s)
  dodgeMinSpeed: 9,      // ...but never leaves you slower than this sideways (m/s), toward your keys
  dodgeFall: 1,          // gravity after the dodge, × normal (0: a straight line down at the dodge's angle)
  dodgeSlide: 1,         // 1: landing after a dodge always slides, even if you only tapped C
  lCancelBefore: 0.1,    // the L-cancel window: this long before touchdown...
  lCancelAfter: 0.05,    // ...to this long after
  lCancelBoost: 1.5,     // extra speed on the landing slide
  lCancelRefund: 0.5,    // stamina pips an L-cancel gives back...
  lCancelRefundCd: 0,    // ...at most once per this many seconds...
  lCancelRefundAir: 1.2, // ...and only after at least this long in the air (s): a plain hop is 0.99 s, so only double jumps, roofs and mantle jumps pay

  // walls: Space next to a wall in the air wall-jumps (before your double jump); falling into a wall slides down it
  wallDetect: 2,         // how the push direction is found: 0 ray along velocity, 1 summed ray fan, 2 closest point (Deadlock)
  wallReach: 0.35,       // how far off a wall still counts
  wallJumpUpMax: 8,      // holding toward the wall: high...
  wallJumpOutMin: 3,     // ...and a little out
  wallJumpUpMin: 4.5,    // holding away: lower...
  wallJumpOutMax: 9,     // ...and far out. Added to your speed, so a push tilted your way (an edge) speeds you up
  wallJumpCost: 0.5,     // stamina for each wall jump after the first before you land
  wallFatigue: 1.25,     // another wall jump within this many seconds...
  wallFatigueScale: 0.5, // ...is this much weaker (and restarts the timer)
  wallSlideFall: 3,      // max fall speed while pushing into a wall

  // gun (auto rifle, hitscan)
  fireRate: 10,
  magSize: 30,
  reloadTime: 1.5,
  damage: 20,
  speedDamageBonus: 0.5, // up to +50% damage at the soft cap (none at run speed or slower): speed pays
  spread: 0.008,
  recoilKick: 0.012,
  recoilRecover: 0.25,

  // player
  maxHp: 100,

  // bots
  botCount: 3,
  botHp: 60,
  botSpeed: 5,
  botRange: 14,          // distance they try to keep from you
  botFireRate: 1.2,
  botBulletSpeed: 22,
  botDamage: 8,
  botSpread: 0.05,
  botWindup: 0.25,       // a shooter glows and charges this long before each shot
  botLead: 0.6,          // shooters aim this much of the way to where you'll be (0 at you, 1 a perfect lead)
  botJumpRate: 0.3,      // random hops per second
  botRespawn: 2,

  // waves (demo: endless on one arena, at most 40 dummies alive at once)
  waveMode: true,        // false: a fixed botCount of shooters that respawn (tests, benchmarks)
  waveBase: 10,          // dummies in wave 1 (it was 6: the first ~30 s had no shots at all)
  waveGrowth: 4,         // more per wave, forever
  swarmMax: 40,          // most alive at once; the rest of a wave waits for room
  spawnInterval: 0.25,   // a swarm trickles in instead of popping in all at once
  firstWaveDelay: 2,
  waveBreak: 4,          // breather between waves...
  earlyBreak: 2.5,       // ...but shorter before the first few, so the opening isn't dead
  earlyWaves: 3,
  shooterEvery: 4,       // every 4th dummy is a shooter, the rest are rushers...
  shooterRampWaves: 4,   // ...and one step more shooters every 4 waves (down to every 2nd)
  rusherSpeedGrowth: 0.04, // rushers get 4% faster each wave...
  rusherSpeedMax: 1.6,   // ...up to 60% faster
  rusherHp: 40,
  rusherSpeed: 7,
  rusherDamage: 10,
  rusherReach: 1.3,
  rusherHitCooldown: 0.8,

  // mantle: pull up onto ledges 0.6-2.2 m above your feet
  mantleReach: 2.2,
  mantleTime: 0.3,
  mantleSlideSpeed: 11,  // holding Shift as you top out slides you off at least this fast
  mantleSpeedDecay: 8,   // how fast the remembered pre-wall speed fades (m/s per s)
  mantleNeedsJump: 0,    // 0: automatic when airborne and moving into a ledge, 1: press jump at the ledge
  mantleJumpWindow: 0.4, // jump in the last 40% of a mantle to launch off the top
  mantleJumpVel: 7,
  mantleJumpSpeed: 4,    // added to your carried speed (mantleJumpKeep 1) or a floor for it (0)
  mantleJumpKeep: 1,

  // melee (right-click): knockback and stagger for crowd control, light damage
  meleeDamage: 20,
  meleeRange: 2.6,
  meleeCone: 0.5,        // cosine of the half-angle: 0.5 = 60° each side
  meleeKnockback: 14,
  meleeLift: 4,
  meleeStun: 0.6,
  meleeLunge: 4,
  meleeCooldown: 0.45,

  // feel and camera
  hitstopHit: 0.015,
  hitstopKill: 0.06,
  shakeHurt: 0.25,
  shakeKill: 0.08,
  fov: 100,
  fovKick: 12,           // extra field of view at top speed
  sensitivity: 0.0022,
  hudPips: 0,            // stamina pips around the crosshair: 0 arc under it, 1 full ring, 2 side brackets
  pipStyle: 1,           // 0 first version, 1 refill grows the bar's way, charging pip thin + dim, pop when usable
  pipFailBlink: 1,       // pips shake red when a move fails for lack of stamina
  juiceDip: 1,           // mantle jump feel, each switchable (0 off): camera dip + kick, FOV punch, whoosh
  juiceFov: 1,
  juiceSound: 1,
};

// Presets to compare by playing (buttons in the tuning panel). Measured with bench/variants.mjs and bench/slide_curves.mjs.
export const presets = {
  Moon: { gravity: 9, jumpVel: 6, doubleJumpVel: 5.5 },     // 2.0 m jump, 1.33 s airtime
  Floaty: { gravity: 14, jumpVel: 7, doubleJumpVel: 6.5 },  // 1.75 m jump, 1.0 s airtime (default)
  Snappy: { gravity: 20, jumpVel: 8.5, doubleJumpVel: 7.5 }, // 1.8 m jump, 0.85 s airtime
  // dash length (all take 0.2 s; dash + dash-jump from a run: 14.6 / 15.2 / 16.2 m)
  "Dash 5 m": { dashDistance: 5 }, "Dash 6 m": { dashDistance: 6 }, "Dash 8 m": { dashDistance: 8 },
  // slide length vs entry speed (0 / 4 / 8 / 18 m/s in: sqrt 3 / 6.5 / 8 / 10.3 m, log 3 / 6.6 / 8 / 9.5 m, 1-exp 3 / 6.1 / 8 / 9.9 m)
  "Slide sqrt": { slideCurve: 0 }, "Slide log": { slideCurve: 1 }, "Slide 1-exp": { slideCurve: 2 },
  // mantle jump off a 2 m ledge: apex / landing past the edge / 2→4.5→7 m ledge chain
  "Mantle Pop": { mantleJumpVel: 9, mantleJumpSpeed: 8, mantleJumpKeep: 0 },    // +2.9 m / 10.2 m / stalls at 4.5 m
  "Mantle Launch": { mantleJumpVel: 6, mantleJumpSpeed: 13, mantleJumpKeep: 0 }, // +1.3 m / 11.0 m / clears all
  "Mantle Carry": { mantleJumpVel: 7, mantleJumpSpeed: 4, mantleJumpKeep: 1 },   // +1.7 m / 12.0 m / clears all (default)
  // wall detection (what edges do emerges from each; see bench/edgeboost.mjs)
  "Wall ray": { wallDetect: 0 }, "Wall fan": { wallDetect: 1 }, "Wall closest": { wallDetect: 2 },
  // air dodge (C high up in the air); see bench/airdodge.mjs
  "Dodge brake": { dodgeBrake: 0.7, dodgeSlam: 0, dodgeMinSpeed: 0, dodgeFall: 1, dodgeSlide: 0 }, "Dodge slam": { dodgeBrake: 0, dodgeSlam: 16, dodgeMinSpeed: 0, dodgeFall: 1, dodgeSlide: 0 }, "Dodge both": { dodgeBrake: 0.4, dodgeSlam: 10, dodgeMinSpeed: 0, dodgeFall: 1, dodgeSlide: 0 },
  // angled dodges into a landing slide (wavedash): a straight line at a fixed angle, 14 m/s along it...
  "Dodge angle 30°": { dodgeBrake: 1, dodgeMinSpeed: 12.1, dodgeSlam: 7, dodgeFall: 0, dodgeSlide: 1 },
  "Dodge angle 45°": { dodgeBrake: 1, dodgeMinSpeed: 9.9, dodgeSlam: 9.9, dodgeFall: 0, dodgeSlide: 1 },
  "Dodge angle 60°": { dodgeBrake: 1, dodgeMinSpeed: 7, dodgeSlam: 12.1, dodgeFall: 0, dodgeSlide: 1 },
  // ...a dive that keeps your speed and arcs down, and an eased one where gravity pulls harder instead of a snap
  "Dodge dive": { dodgeBrake: 0, dodgeMinSpeed: 9, dodgeSlam: 5, dodgeFall: 1, dodgeSlide: 1 },
  "Dodge ease": { dodgeBrake: 0.2, dodgeMinSpeed: 8, dodgeSlam: 0, dodgeFall: 2.2, dodgeSlide: 1 },
  // L-cancel speed kick
  // L-cancel stamina refund (bench/stamina.mjs)
  "Refund none": { lCancelRefund: 0 }, "Refund flat ½": { lCancelRefund: 0.5, lCancelRefundCd: 0, lCancelRefundAir: 0 },
  "Refund ½ every 2 s": { lCancelRefund: 0.5, lCancelRefundCd: 2, lCancelRefundAir: 0 }, "Refund ½ big falls": { lCancelRefund: 0.5, lCancelRefundCd: 0, lCancelRefundAir: 1.2 },
  "L-cancel +1": { lCancelBoost: 1 }, "L-cancel +1.5": { lCancelBoost: 1.5 }, "L-cancel +3": { lCancelBoost: 3 },
  // rifle fire rate in bullet time
  "Rifle full-speed in slow-mo": { btFullFire: 1 }, "Rifle slows in slow-mo": { btFullFire: 0 },
  // stamina pips around the crosshair
  "Pips arc": { hudPips: 0 }, "Pips ring": { hudPips: 1 }, "Pips brackets": { hudPips: 2 },
  "Pips classic": { pipStyle: 0, pipFailBlink: 0 }, "Pips charge": { pipStyle: 1, pipFailBlink: 0 }, "Pips charge + blink": { pipStyle: 1, pipFailBlink: 1 },
};
