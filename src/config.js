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

  // Shift on the ground: slide
  slideMinSpeed: 5,
  slideBoost: 4,
  slideFriction: 0.6,
  slideEndSpeed: 3,
  slideCooldown: 1,      // between boosts; you can still slide without one

  // Shift in the air: dash
  dashSpeed: 16,
  dashLift: 1.5,
  dashCooldown: 0.9,

  // gun (auto rifle, hitscan)
  fireRate: 10,
  magSize: 30,
  reloadTime: 1.5,
  damage: 20,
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
  botJumpRate: 0.3,      // random hops per second
  botRespawn: 2,

  // waves (demo: 10 waves on one arena, growing to a 40-dummy swarm)
  waveMode: true,        // false: a fixed botCount of shooters that respawn (tests, benchmarks)
  waveCount: 10,
  waveBase: 6,           // dummies in wave 1
  waveGrowth: 4,         // more per wave
  swarmMax: 40,
  spawnInterval: 0.25,   // a swarm trickles in instead of popping in all at once
  firstWaveDelay: 2,
  waveBreak: 4,          // breather between waves
  shooterEvery: 4,       // every 4th dummy is a shooter, the rest are rushers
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
};

// Gravity and jump presets to compare (buttons in the tuning panel).
export const presets = {
  Moon: { gravity: 9, jumpVel: 6, doubleJumpVel: 5.5 },     // 2.0 m jump, 1.33 s airtime
  Floaty: { gravity: 14, jumpVel: 7, doubleJumpVel: 6.5 },  // 1.75 m jump, 1.0 s airtime (default)
  Snappy: { gravity: 20, jumpVel: 8.5, doubleJumpVel: 7.5 }, // 1.8 m jump, 0.85 s airtime
};
