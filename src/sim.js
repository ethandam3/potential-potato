// Game logic only: no DOM and no three.js, so the same code runs in the browser, in tests and in benchmarks.
// step() advances the game by a fixed dt and pushes what happened into g.events for the renderer to show.
import { rampHeight } from "./arena.js";

const EYE = 1.6, SLIDE_EYE = 0.9, CROUCH_EYE = 1.0, PLAYER_R = 0.4, BODY_H = 1.8, CROUCH_H = 1.1, BOT_R = 0.5;
const STEP_UP = 0.6, SNAP_DOWN = 0.35;

export function createGame(cfg, arena) {
  const g = {
    cfg, arena, time: 0, kills: 0, hitstop: 0, events: [],
    player: null, bots: [],
    bullets: Array.from({ length: 256 }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0 })),
  };
  resetRun(g);
  return g;
}

export function resetRun(g) {
  const c = g.cfg, [x, y, z] = g.arena.playerSpawn;
  g.player = {
    x, y, z, vx: 0, vy: 0, vz: 0, r: PLAYER_R, h: BODY_H, grounded: false,
    yaw: 0, pitch: 0, recoil: 0, coyote: 0, jumpBuf: 0, airJumps: c.airJumps,
    dashReady: true, dashT: 0, dashGrace: 0, dashGround: false, dashDir: [0, 0, 0], dashSpeed: 0, dashExit: 0,
    stamina: c.staminaMax, jumpCue: false, sliding: false, slideDecel: 0, slideArmed: false, crouched: false, prevFwd: 0,
    hp: c.maxHp, dead: false, ammo: c.magSize, reloadT: 0, fireCd: 0,
    meleeCd: 0, mantleT: 0, recentSpeed: 0, mantleJumpBuf: 0, wallJumps: 0, wallFatigue: 0,
    bt: false, dodgeReady: true, slideLatch: false, airT: 0, lastAirT: 0, lastRefund: -1e9, lCancelArm: 0, lCancelDone: false, landT: 1e9, landSpeed: 0,
  };
  g.kills = 0;
  g.bots = [];
  // waves (endless): wave 0 is the short calm before wave 1; toSpawn trickles in so a swarm arrives over a few seconds
  Object.assign(g, { wave: 0, waveTotal: 0, waveKilled: 0, toSpawn: 0, spawned: 0, spawnT: 0, breakT: c.firstWaveDelay, style: 0, slowMix: 0 });
  if (!c.waveMode) for (let i = 0; i < c.botCount; i++) g.bots.push(spawnBot(g, {}, "shooter"));
  for (const b of g.bullets) b.on = false;
  g.events.push({ type: "reset" });
}

function stepWaves(g, dt) {
  const c = g.cfg;
  if (g.player.dead) return;
  if (g.toSpawn > 0) {
    g.spawnT -= dt;
    if (g.spawnT > 0 || g.bots.filter((b) => !b.dead).length >= c.swarmMax) return; // the rest wait for room
    g.spawnT = c.spawnInterval;
    g.toSpawn--;
    const every = Math.max(2, c.shooterEvery - Math.floor((g.wave - 1) / c.shooterRampWaves)); // more shooters as waves go on
    const kind = ++g.spawned % every === 0 ? "shooter" : "rusher";
    const free = g.bots.find((b) => b.dead) ?? (g.bots.push({}), g.bots.at(-1)); // reuse dead bots: no garbage mid-fight
    spawnBot(g, free, kind);
    return;
  }
  if (g.waveKilled < g.waveTotal) return;
  g.breakT -= dt;
  if (g.breakT > 0) return;
  g.wave++;
  g.waveTotal = g.toSpawn = c.waveBase + c.waveGrowth * (g.wave - 1); // endless: no last wave
  g.rusherScale = Math.min(c.rusherSpeedMax, 1 + c.rusherSpeedGrowth * (g.wave - 1));
  g.waveKilled = 0;
  g.breakT = g.wave < c.earlyWaves ? c.earlyBreak : c.waveBreak;
  g.events.push({ type: "waveStart", wave: g.wave });
}

export const eyeHeight = (p) => (p.sliding ? SLIDE_EYE : p.crouched ? CROUCH_EYE : EYE);

// input: { fwd, side (−1..1), jumpPressed, slowHeld + slowPressed (Q: bullet time), dashPressed (Shift), crouchHeld + crouchPressed (C: crouch/slide/dodge/L-cancel), fire, reloadPressed, meleePressed, yaw, pitch }
export function step(g, input, dt) {
  g.time += dt;
  g.realDt = dt;
  stepBulletTime(g, input, dt);
  // bullet time: the world runs at btWorld speed and you at btPlayer, so you're faster than everything else
  const c = g.cfg, m = g.slowMix, world = dt * (1 - (1 - c.btWorld) * m), self = dt * (1 - (1 - c.btPlayer) * m);
  if (c.waveMode) stepWaves(g, world);
  stepPlayer(g, input, self);
  for (const b of g.bots) stepBot(g, b, world);
  stepBullets(g, world);
}

// Hold Q in the air: slow motion that burns stamina (1 pip per btDrain real seconds, no regen meanwhile).
// It ends when you let go, land, run dry or die. Real time (dt), not slowed time.
function stepBulletTime(g, inp, dt) {
  const p = g.player, c = g.cfg;
  if (!p.bt && inp.slowPressed && !p.grounded && !p.dead && p.mantleT <= 0) {
    if (p.stamina >= c.btMinStart) { p.bt = true; g.events.push({ type: "btStart" }); }
    else g.events.push({ type: "noStamina" });
  }
  if (p.bt) {
    p.stamina = Math.max(0, p.stamina - dt / c.btDrain);
    if (!inp.slowHeld || p.grounded || p.stamina <= 0 || p.dead) { p.bt = false; g.events.push({ type: "btEnd" }); }
  }
  g.slowMix += ((p.bt ? 1 : 0) - g.slowMix) * Math.min(1, dt / c.btRamp); // ease in and out instead of snapping
}

// ---------- player ----------
function stepPlayer(g, inp, dt) {
  const p = g.player, c = g.cfg;
  if (p.dead) return;
  p.yaw = inp.yaw;
  p.pitch = inp.pitch;
  p.coyote = p.grounded ? c.coyoteTime : Math.max(0, p.coyote - dt);
  p.jumpBuf = Math.max(0, p.jumpBuf - dt);
  p.meleeCd = Math.max(0, p.meleeCd - dt);
  // speed from just before you hit a wall, so a mantle can hand it back to you
  p.recentSpeed = Math.max(p.dashT > 0 ? p.dashExit : Math.hypot(p.vx, p.vz), p.recentSpeed - c.mantleSpeedDecay * dt); // a dash's burst doesn't count

  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); // forward on the ground plane
  if (inp.meleePressed && p.meleeCd <= 0) melee(g, p, fx, fz);
  if (p.mantleT > 0 || tryMantle(g, p, inp, fx, fz)) {
    stepMantle(g, p, inp, fx, fz, dt);
    return stepGun(g, inp, dt);
  }
  const wasGrounded = p.grounded;
  p.fallSpeed = p.vy;
  let wx = fx * inp.fwd + Math.cos(p.yaw) * inp.side, wz = fz * inp.fwd - Math.sin(p.yaw) * inp.side;
  const wl = Math.hypot(wx, wz);
  if (wl > 0) { wx /= wl; wz /= wl; }
  const fwdTap = inp.fwd > 0 && !(p.prevFwd > 0);
  p.prevFwd = inp.fwd;
  if (p.dashT <= 0 && !p.bt) p.stamina = Math.min(c.staminaMax, p.stamina + dt / c.staminaRegen);
  p.dashGrace = Math.max(0, p.dashGrace - dt);
  const canDashJump = p.dashGround && (p.dashT > 0 || p.dashGrace > 0) && p.stamina >= 1;
  p.wallFatigue = Math.max(0, p.wallFatigue - dt);
  const wall = p.grounded ? null : findWall(g, p, wx, wz, wl, fx, fz);

  // Jump: on the ground (or just off a ledge) it's a ground jump. In the air, a press shortly
  // before landing waits for the landing (that's what makes bunny hops work); otherwise it's the double jump.
  let jumped = false;
  if (inp.jumpPressed && canDashJump) { // dash-jump: jump during a ground dash for a long, fast jump (2 stamina total)
    const s = Math.max(p.dashExit, c.dashJumpSpeed); // your pre-dash speed or more, not the burst itself
    p.stamina -= 1;
    p.vx = p.dashDir[0] * s;
    p.vz = p.dashDir[2] * s;
    p.vy = c.dashJumpVel;
    Object.assign(p, { dashT: 0, dashGrace: 0, dashGround: false, grounded: false, coyote: 0, sliding: false });
    jumped = true;
    g.events.push({ type: "dashJump" });
  } else if (inp.jumpPressed) {
    if (p.grounded || p.coyote > 0) p.jumpBuf = c.jumpBuffer;
    else if (p.vy < 0 && p.y - groundBelow(g, p) <= -p.vy * c.jumpBuffer + 0.05) p.jumpBuf = c.jumpBuffer;
    else if (wall && p.stamina >= (p.wallJumps > 0 ? c.wallJumpCost : 0)) { wallJump(g, p, wall, wx, wz, wl); jumped = true; }
    else if (p.airJumps > 0 && p.stamina >= 1) {
      p.airJumps--;
      p.stamina -= 1;
      if (p.dashT > 0) endDash(g, p); // leave the dash at its exit speed, not the burst
      p.vy = c.doubleJumpVel;
      g.events.push({ type: "doubleJump" });
    } else if (p.airJumps > 0) g.events.push({ type: "noStamina" });
  }
  if (!jumped && p.jumpBuf > 0 && (p.grounded || p.coyote > 0)) {
    if (p.dashT > 0) endDash(g, p);
    p.vy = c.jumpVel;
    Object.assign(p, { grounded: false, coyote: 0, jumpBuf: 0, sliding: false, crouched: false });
    jumped = true;
    g.events.push({ type: "jump" });
  }

  // Shift: dash (1 stamina), where you're steering or else forward. Air dashes follow your aim, so aiming at the floor slams you down.
  let hs = Math.hypot(p.vx, p.vz);
  if (inp.dashPressed && !jumped && p.dashT <= 0 && p.stamina >= 1 && (p.grounded || p.dashReady)) {
    const hx = wl > 0 ? wx : fx, hz = wl > 0 ? wz : fz;
    const dy = p.grounded ? 0 : Math.min(Math.sin(p.pitch), c.dashUpMax), k = Math.sqrt(1 - dy * dy);
    p.stamina -= 1;
    p.dashDir = [hx * k, dy, hz * k];
    p.dashSpeed = Math.max(hs, c.dashDistance / c.dashTime); // a dash never slows you down
    p.dashExit = Math.max(hs, c.dashExitSpeed);
    Object.assign(p, { dashT: c.dashTime, dashGround: p.grounded, sliding: false, crouched: false });
    if (!p.grounded) p.dashReady = false;
    g.events.push({ type: "dash", down: dy < -0.5 });
  } else if (inp.dashPressed && !jumped && p.dashT <= 0 && (p.grounded || p.dashReady)) g.events.push({ type: "noStamina" });
  if (p.dashT > 0) {
    p.dashT -= dt;
    p.vx = p.dashDir[0] * p.dashSpeed;
    p.vz = p.dashDir[2] * p.dashSpeed;
    if (!p.dashGround) p.vy = p.dashDir[1] * p.dashSpeed;
    if (p.dashT <= 0) endDash(g, p);
  }

  // C press. During a ground dash: cancel it into a slide. In the air, high up: a dodge (break the line a
  // shooter is leading). Just before or just after touchdown: an L-cancel (a faster landing slide).
  if (inp.crouchPressed && !jumped) {
    if (p.dashT > 0 && p.dashGround) {
      endDash(g, p);
      startSlide(g, p, Math.hypot(p.vx, p.vz), fx, fz);
      g.events.push({ type: "dashCancel" });
    } else if (!p.grounded) {
      if (timeToLand(g, p) <= c.lCancelBefore) p.lCancelArm = c.lCancelBefore + 2 * dt;
      else if (p.dodgeReady && p.stamina >= c.dodgeCost) airDodge(g, p, wl > 0 ? wx : fx, wl > 0 ? wz : fz);
      else if (p.dodgeReady) g.events.push({ type: "noStamina" });
    } else if (p.landT <= c.lCancelAfter && !p.lCancelDone) lCancel(g, p, fx, fz);
  }
  p.lCancelArm = Math.max(0, p.lCancelArm - dt);

  // Holding C on the ground: slide if you came in fast (out of a dash, a landing) or tapped W while
  // crouched; otherwise crouch. Slide length grows with entry speed, with diminishing returns.
  hs = Math.hypot(p.vx, p.vz);
  if (p.grounded && !jumped && p.dashT <= 0 && inp.crouchHeld && !p.sliding &&
      ((p.slideArmed && hs >= c.slideMinSpeed) || (p.crouched && fwdTap))) startSlide(g, p, hs, fx, fz);
  hs = Math.hypot(p.vx, p.vz);
  if (p.sliding && ((!inp.crouchHeld && !p.slideLatch) || hs < c.slideEndSpeed)) p.sliding = false;
  if (!p.sliding) p.slideLatch = false;
  if (p.grounded) p.slideArmed = false;
  p.crouched = p.grounded && !p.sliding && p.dashT <= 0 && (inp.crouchHeld || (p.h < BODY_H && !headroom(g, { ...p, h: BODY_H }, p.y))); // stay down under a low ceiling
  p.h = p.sliding || p.crouched ? CROUCH_H : BODY_H;

  if (p.dashT > 0) {
    // the dash sets the velocity on its own: no friction or steering
  } else if (p.grounded && !jumped) {
    if (p.sliding) {
      if (!slopeAccel(g, p, dt)) { // downhill a slide keeps building speed (the incline launch); elsewhere it runs out
        const k = Math.max(0, hs - p.slideDecel * dt) / (hs || 1);
        p.vx *= k;
        p.vz *= k;
      }
    } else {
      friction(p, c.friction, c.stopSpeed, dt);
      if (wl > 0) accelerate(p, wx, wz, p.crouched ? c.crouchSpeed : c.runSpeed, c.groundAccel, dt);
    }
  } else if (wl > 0) {
    airAccelerate(p, wx, wz, c.runSpeed, c.airCap, c.airAccel, dt);
  }
  hs = Math.hypot(p.vx, p.vz);
  if (hs > c.softCap && p.dashT <= 0) {
    const s = (hs - (hs - c.softCap) * Math.min(1, c.capDrag * dt)) / hs;
    p.vx *= s;
    p.vz *= s;
  }

  if (p.dashT <= 0 || p.dashGround) p.vy -= c.gravity * (p.dodgeReady ? 1 : c.dodgeFall) * dt; // after a dodge gravity is dodgeFall× (0: a straight line)
  // wall slide: falling while pushing into a wall caps your fall; your speed along the wall is untouched
  if (wall && !jumped && p.vy < -c.wallSlideFall && wl > 0 && wx * wall.nx + wz * wall.nz < -0.3 * Math.hypot(wall.nx, wall.nz)) p.vy = -c.wallSlideFall;
  const dodged = !p.dodgeReady;
  moveBody(g, p, dt);
  const airT = p.airT;
  p.airT = p.grounded ? 0 : p.airT + dt;
  if (p.grounded) { p.airJumps = c.airJumps; p.dashReady = true; p.dodgeReady = true; p.wallJumps = 0; p.wallFatigue = 0; }
  if (p.grounded && !wasGrounded) { // touchdown
    Object.assign(p, { landT: 0, landSpeed: hs, lCancelDone: false, lastAirT: airT });
    g.events.push({ type: "land", hard: Math.min(1, -p.fallSpeed / 15) });
    if (p.lCancelArm > 0) lCancel(g, p, fx, fz);
    else if (dodged && c.dodgeSlide >= 0.5) { startSlide(g, p, hs, fx, fz); p.slideLatch = true; } // a dodge lands you sliding, even after a tap
  } else if (p.grounded) p.landT += dt;
  else { p.sliding = false; p.crouched = false; p.slideArmed = true; p.h = BODY_H; }
  p.jumpCue = p.dashGround && (p.dashT > 0 || p.dashGrace > 0) && p.stamina >= 1;

  stepGun(g, inp, dt);
}

function endDash(g, p) {
  const s = p.dashExit, c = g.cfg;
  p.vx = p.dashDir[0] * s;
  p.vz = p.dashDir[2] * s;
  if (!p.dashGround) p.vy = p.dashDir[1] * s;
  p.dashT = 0;
  if (p.dashGround) { p.dashGrace = c.dashJumpGrace; p.slideArmed = true; } // hold C through a ground dash: dash-slide
}

// How far a slide goes from a given entry speed: a short run still gives a useful slide, a full run the longest one.
export function slideDistance(c, v) {
  const r = c.runSpeed, curve = [
    Math.sqrt(v / r),                              // 0: sqrt
    Math.log1p(v) / Math.log1p(r),                 // 1: log
    (1 - Math.exp(-v / r)) / (1 - Math.exp(-1)),   // 2: 1 - exp
  ][Math.round(c.slideCurve)] ?? 1;
  return c.slideDistMin + (c.slideDistRun - c.slideDistMin) * curve;
}

function startSlide(g, p, entry, fx, fz) {
  const c = g.cfg, v0 = Math.max(entry, c.slideStartSpeed), hs = Math.hypot(p.vx, p.vz);
  const dx = hs > 0.5 ? p.vx / hs : fx, dz = hs > 0.5 ? p.vz / hs : fz;
  p.vx = dx * v0;
  p.vz = dz * v0;
  p.slideDecel = (v0 * v0 - c.slideEndSpeed ** 2) / (2 * slideDistance(c, entry)); // stops right at slideDistance on flat ground
  Object.assign(p, { sliding: true, crouched: false, slideArmed: false });
  g.events.push({ type: "slide" });
}

// Seconds until your feet reach the ground below, falling under gravity from your current vertical speed.
function timeToLand(g, p) {
  const h = p.y - groundBelow(g, p), G = g.cfg.gravity;
  return h <= 0 ? 0 : (p.vy + Math.sqrt(p.vy * p.vy + 2 * G * h)) / G;
}

// Air dodge (½ pip, once per airtime): turn toward your keys (forward with none), cut or floor your sideways
// speed and send you down, so a shot led along your path misses. (dx, dz): unit direction.
function airDodge(g, p, dx, dz) {
  const c = g.cfg;
  if (p.dashT > 0) endDash(g, p);
  const hs = Math.max(Math.hypot(p.vx, p.vz) * (1 - c.dodgeBrake), c.dodgeMinSpeed);
  p.vx = dx * hs;
  p.vz = dz * hs;
  p.vy = Math.min(p.vy, -c.dodgeSlam);
  p.stamina -= c.dodgeCost;
  p.dodgeReady = false;
  g.events.push({ type: "airDodge" });
}

// L-cancel: C pressed in the window around touchdown turns the landing into a slide with a speed kick.
function lCancel(g, p, fx, fz) {
  const hs = Math.max(Math.hypot(p.vx, p.vz), p.landSpeed);
  const c = g.cfg;
  startSlide(g, p, hs + c.lCancelBoost, fx, fz); // sets your speed to entry + kick, in the direction you're moving
  // stamina refund, gated so perfect hops can't farm it (bench/stamina.mjs)
  const refund = c.lCancelRefund > 0 && g.time - p.lastRefund >= c.lCancelRefundCd && p.lastAirT >= c.lCancelRefundAir;
  if (refund) { p.stamina = Math.min(c.staminaMax, p.stamina + c.lCancelRefund); p.lastRefund = g.time; }
  Object.assign(p, { lCancelDone: true, lCancelArm: 0, slideLatch: true }); // a tap is enough: the slide runs out on its own
  g.events.push({ type: "lCancel", refund });
}

// ---------- walls ----------
// Which way a wall pushes you, from one of three detection methods (wallDetect). None of them special-cases
// corners: what happens at an edge falls out of the method, the way Deadlock's edge boost falls out of its
// closest-point wall detection (jump late past an edge and the normal swings toward where you're heading).
//   0: one ray along your velocity: the face it hits (corners behave like flat walls)
//   1: a fan of 8 rays, the distinct face normals summed without normalizing (a corner pushes up to √2 harder, diagonally)
//   2: closest point on the box to you (Deadlock's way: past an edge the normal points diagonally out of the corner)
function findWall(g, p, wx, wz, wl, fx, fz) {
  const c = g.cfg, reach = p.r + c.wallReach, method = Math.round(c.wallDetect);
  const tall = (box) => box.max[1] > p.y + 0.3 && box.min[1] < p.y + p.h; // a wall beside you, not the floor or a lip
  if (method === 2) {
    let best = null, bd = reach;
    for (const box of g.arena.boxes) {
      if (!tall(box)) continue;
      const cx = Math.min(Math.max(p.x, box.min[0]), box.max[0]), cz = Math.min(Math.max(p.z, box.min[2]), box.max[2]);
      const d = Math.hypot(p.x - cx, p.z - cz);
      if (d > 0 && d < bd) { bd = d; best = { nx: (p.x - cx) / d, nz: (p.z - cz) / d, x: cx, z: cz }; }
    }
    return best;
  }
  const hs = Math.hypot(p.vx, p.vz);
  const dirs = method === 0
    ? [hs > 1 ? [p.vx / hs, p.vz / hs] : wl > 0 ? [wx, wz] : [fx, fz]]
    : Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
  let nx = 0, nz = 0, hx = 0, hz = 0, hits = 0, bestT = reach;
  const seen = new Set();
  g.arena.boxes.forEach((box, bi) => {
    if (!tall(box)) return;
    for (const [dx, dz] of dirs) {
      const h = ray2(p.x, p.z, dx, dz, box);
      if (!h || h.t > reach) continue;
      if (method === 0) {
        if (h.t < bestT) { bestT = h.t; nx = h.nx; nz = h.nz; hx = p.x + dx * h.t; hz = p.z + dz * h.t; hits = 1; }
        continue;
      }
      const key = `${bi}:${h.nx}:${h.nz}`;
      if (seen.has(key)) continue;
      seen.add(key);
      nx += h.nx; nz += h.nz; hx += p.x + dx * h.t; hz += p.z + dz * h.t; hits++;
    }
  });
  if (!hits) return null;
  return method === 0 ? { nx, nz, x: hx, z: hz } : { nx, nz, x: hx / hits, z: hz / hits };
}

// 2D ray vs box footprint: distance and the outward normal of the face entered, or null.
function ray2(ox, oz, dx, dz, box) {
  let tmin = -Infinity, tmax = Infinity, nx = 0, nz = 0;
  for (const [o, d, lo, hi, axis] of [[ox, dx, box.min[0], box.max[0], 0], [oz, dz, box.min[2], box.max[2], 2]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; continue; }
    const t1 = (lo - o) / d, t2 = (hi - o) / d, tn = Math.min(t1, t2);
    if (tn > tmin) { tmin = tn; nx = axis === 0 ? -Math.sign(d) : 0; nz = axis === 2 ? -Math.sign(d) : 0; }
    tmax = Math.min(tmax, Math.max(t1, t2));
  }
  return tmax < tmin || tmin < 0 ? null : { t: tmin, nx, nz };
}

// Holding toward the wall: mostly up. Holding away: mostly out. The push is added to your velocity, not set,
// so a normal tilted toward where you're already going (an edge, jumped late) speeds you up: the edge boost.
function wallJump(g, p, wall, wx, wz, wl) {
  const c = g.cfg, n = Math.hypot(wall.nx, wall.nz);
  if (p.dashT > 0) endDash(g, p);
  const away = wl > 0 ? (wx * wall.nx + wz * wall.nz) / n : 0, k = (away + 1) / 2;
  const f = p.wallFatigue > 0 ? c.wallFatigueScale : 1; // jumping again within the fatigue window is weaker
  const out = (c.wallJumpOutMin + (c.wallJumpOutMax - c.wallJumpOutMin) * k) * f;
  p.vx += wall.nx * out;
  p.vz += wall.nz * out;
  p.vy = (c.wallJumpUpMax + (c.wallJumpUpMin - c.wallJumpUpMax) * k) * f;
  if (p.wallJumps > 0) p.stamina -= c.wallJumpCost; // the first one before landing is free
  p.wallJumps++;
  p.wallFatigue = c.wallFatigue;
  p.sliding = false;
  g.events.push({ type: "wallJump", x: wall.x, y: p.y + 1, z: wall.z });
}

// ---------- mantle ----------
// Moving into a ledge 0.6-2.2 m above your feet pulls you up onto it (automatically while airborne,
// or on a jump press when mantleNeedsJump is 1). You keep your speed; holding C as you top out
// drops you straight into a slide (mantle slide).
function tryMantle(g, p, inp, fx, fz) {
  const c = g.cfg;
  const wants = c.mantleNeedsJump >= 0.5 ? inp.jumpPressed : !p.grounded;
  if (!wants || inp.fwd <= 0) return false;
  const reach = p.r + 0.5, tx = p.x + fx * reach, tz = p.z + fz * reach;
  const top = groundBelow(g, { x: tx, z: tz, r: 0.05, y: p.y + c.mantleReach });
  const lift = top - p.y;
  if (lift <= STEP_UP || lift > c.mantleReach) return false;
  if (!headroom(g, { x: tx, z: tz, r: p.r, h: p.h, y: 0 }, top)) return false;
  Object.assign(p, { mantleT: c.mantleTime, mantleFrom: [p.x, p.y, p.z], mantleTo: [tx, top, tz], mantleSpeed: p.recentSpeed, sliding: false, crouched: false, dashT: 0, h: BODY_H });
  g.events.push({ type: "mantle" });
  return true;
}

function stepMantle(g, p, inp, fx, fz, dt) {
  const c = g.cfg, [x0, y0, z0] = p.mantleFrom, [x1, y1, z1] = p.mantleTo;
  p.mantleT -= dt;
  const left = Math.max(0, p.mantleT) / c.mantleTime, t = 1 - left, up = 1 - (1 - t) ** 2, over = t * t; // up first, then over the edge
  p.x = x0 + (x1 - x0) * over;
  p.y = y0 + (y1 - y0) * up;
  p.z = z0 + (z1 - z0) * over;
  p.vx = p.vz = p.vy = 0;
  p.grounded = false;
  // mantle jump: jump in the last part of the mantle (a press just before the window still counts) to launch off the top
  const open = left <= c.mantleJumpWindow;
  p.mantleJumpBuf = inp.jumpPressed && left <= c.mantleJumpWindow + c.jumpBuffer / c.mantleTime ? c.jumpBuffer : Math.max(0, p.mantleJumpBuf - dt);
  p.jumpCue = open;
  if (open && p.mantleJumpBuf > 0) {
    const s = c.mantleJumpKeep >= 0.5 ? p.mantleSpeed + c.mantleJumpSpeed : Math.max(p.mantleSpeed, c.mantleJumpSpeed);
    Object.assign(p, { x: x1, y: y1, z: z1, vx: fx * s, vz: fz * s, vy: c.mantleJumpVel, mantleT: 0, mantleJumpBuf: 0, jumpCue: false });
    Object.assign(p, { airJumps: c.airJumps, dashReady: true, slideArmed: true });
    g.events.push({ type: "mantleJump" });
    return;
  }
  if (p.mantleT > 0) return;
  p.vx = fx * p.mantleSpeed;
  p.vz = fz * p.mantleSpeed;
  Object.assign(p, { grounded: true, airJumps: c.airJumps, dashReady: true, jumpCue: false });
  if (inp.crouchHeld) {
    startSlide(g, p, Math.max(p.mantleSpeed, c.mantleSlideSpeed), fx, fz);
    g.events.push({ type: "mantleSlide" });
  }
}

// ---------- melee (right-click) ----------
// A short lunge and a wide swipe: knocks back, staggers and chips everything in front of you. Made for swarms.
function melee(g, p, fx, fz) {
  const c = g.cfg, eye = p.y + eyeHeight(p);
  p.meleeCd = c.meleeCooldown;
  p.vx += fx * c.meleeLunge;
  p.vz += fz * c.meleeLunge;
  let hits = 0;
  for (const b of g.bots) {
    if (b.dead) continue;
    const dx = b.x - p.x, dz = b.z - p.z, flat = Math.hypot(dx, dz) || 1, dy = b.y + BODY_H / 2 - eye;
    if (Math.hypot(flat, dy) > c.meleeRange || Math.abs(dy) > BODY_H || (dx * fx + dz * fz) / flat < c.meleeCone) continue;
    hits++;
    Object.assign(b, { vx: (dx / flat) * c.meleeKnockback, vz: (dz / flat) * c.meleeKnockback, vy: c.meleeLift, grounded: false, stunT: c.meleeStun });
    damageBot(g, b, c.meleeDamage);
  }
  g.events.push({ type: "melee", hits });
}

// 0 at run speed or slower, 1 at the soft cap: how much of the speed bonus you've earned
export function speedShare(g) {
  const c = g.cfg, p = g.player;
  return Math.min(1, Math.max(0, (Math.hypot(p.vx, p.vz) - c.runSpeed) / (c.softCap - c.runSpeed)));
}

function damageBot(g, b, dmg) {
  const c = g.cfg;
  b.hp -= dmg;
  const kill = b.hp <= 0;
  if (kill) {
    const p = g.player;
    b.dead = true;
    b.respawnT = c.botRespawn;
    g.kills++;
    // style: 100 a kill, up to ×2 at top speed, ×1.5 in the air, ×1.25 sliding (shown only on the death screen)
    g.style += Math.round(100 * (1 + speedShare(g)) * (p.grounded ? 1 : 1.5) * (p.sliding ? 1.25 : 1));
    if (c.waveMode && ++g.waveKilled === g.waveTotal) g.events.push({ type: "waveClear", wave: g.wave });
  }
  g.hitstop = Math.max(g.hitstop, kill ? c.hitstopKill : c.hitstopHit);
  g.events.push({ type: "hit", kill });
}

function friction(p, f, stopSpeed, dt) {
  const s = Math.hypot(p.vx, p.vz);
  if (s < 1e-4) return;
  const k = Math.max(0, s - Math.max(s, stopSpeed) * f * dt) / s;
  p.vx *= k;
  p.vz *= k;
}

function accelerate(p, wx, wz, wishSpeed, accel, dt) {
  const add = wishSpeed - (p.vx * wx + p.vz * wz);
  if (add <= 0) return;
  const a = Math.min(accel * wishSpeed * dt, add);
  p.vx += a * wx;
  p.vz += a * wz;
}

// Quake/Source air acceleration: the speed you may add along your wish direction is capped at airCap,
// but the cap is measured along that direction only, so turning while strafing keeps adding speed.
function airAccelerate(p, wx, wz, wishSpeed, airCap, accel, dt) {
  const add = Math.min(wishSpeed, airCap) - (p.vx * wx + p.vz * wz);
  if (add <= 0) return;
  const a = Math.min(accel * wishSpeed * dt, add);
  p.vx += a * wx;
  p.vz += a * wz;
}

// Sliding down a ramp speeds you up: gravity along the slope. Returns true when you're moving downhill.
function slopeAccel(g, p, dt) {
  for (const r of g.arena.ramps) {
    const h = rampHeight(r, p.x, p.z);
    if (h === null || Math.abs(h - p.y) > 0.05) continue;
    const k = (r.h1 - r.h0) / (r.a1 - r.a0), a = (g.cfg.gravity * Math.abs(k)) / Math.hypot(1, k);
    const dir = -Math.sign(k); // downhill along the ramp axis
    if (r.axis === "x") p.vx += dir * a * dt;
    else p.vz += dir * a * dt;
    return dir * (r.axis === "x" ? p.vx : p.vz) > 0; // moving downhill
  }
  return false;
}

// ---------- gun (hitscan) ----------
function stepGun(g, inp, dt) {
  const p = g.player, c = g.cfg;
  if (c.btFullFire >= 0.5) dt = g.realDt; // bullet time slows you, not your trigger finger (Max Payne)
  p.fireCd -= dt;
  p.recoil = Math.max(0, p.recoil - c.recoilRecover * dt);
  if (p.reloadT > 0) {
    p.reloadT -= dt;
    if (p.reloadT <= 0) p.ammo = c.magSize;
    return;
  }
  if ((inp.reloadPressed && p.ammo < c.magSize) || (inp.fire && p.ammo <= 0)) {
    p.reloadT = c.reloadTime;
    g.events.push({ type: "reload" });
    return;
  }
  if (!inp.fire || p.fireCd > 0) return;
  p.fireCd = 1 / c.fireRate;
  p.ammo--;
  const pitch = p.pitch + p.recoil + (Math.random() - 0.5) * 2 * c.spread;
  const yaw = p.yaw + (Math.random() - 0.5) * 2 * c.spread;
  const dx = -Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = -Math.cos(yaw) * Math.cos(pitch);
  const ox = p.x, oy = p.y + eyeHeight(p), oz = p.z;
  let t = rayWorld(g, ox, oy, oz, dx, dy, dz, 200), hitBot = null;
  for (const b of g.bots) {
    if (b.dead) continue;
    const bt = rayBox(ox, oy, oz, dx, dy, dz, b.x - BOT_R, b.y, b.z - BOT_R, b.x + BOT_R, b.y + BODY_H, b.z + BOT_R);
    if (bt < t) { t = bt; hitBot = b; }
  }
  p.recoil += c.recoilKick;
  const to = t === Infinity ? 200 : t;
  g.events.push({ type: "shot", to: [ox + dx * to, oy + dy * to, oz + dz * to], hit: hitBot ? "bot" : t < Infinity ? "world" : null });
  if (hitBot) damageBot(g, hitBot, c.damage * (1 + c.speedDamageBonus * speedShare(g)));
}

// ---------- bots ----------
function spawnBot(g, b, kind) {
  const p = g.player, c = g.cfg;
  // one of the three spawn points farthest from the player
  const far = [...g.arena.botSpawns].sort((s, t) => Math.hypot(t[0] - p.x, t[2] - p.z) - Math.hypot(s[0] - p.x, s[2] - p.z)).slice(0, 3);
  const [x, y, z] = far[Math.floor(Math.random() * far.length)], jitter = () => (Math.random() - 0.5) * 3; // a swarm shouldn't stack on one spot
  return Object.assign(b, {
    x: x + jitter(), y, z: z + jitter(), vx: 0, vy: 0, vz: 0, r: BOT_R, h: BODY_H, grounded: false, kind, hitCd: 0, stunT: 0,
    hp: kind === "rusher" ? c.rusherHp : c.botHp, dead: false, respawnT: 0, fireCd: 0.5 + Math.random(),
    strafe: Math.random() < 0.5 ? -1 : 1, strafeT: 1, blocked: false, wind: -1,
  });
}

function stepBot(g, b, dt) {
  const c = g.cfg, p = g.player;
  if (b.dead) {
    if (c.waveMode) return; // waves bring the next ones
    b.respawnT -= dt;
    if (b.respawnT <= 0) spawnBot(g, b, b.kind);
    return;
  }
  if (b.stunT > 0) { // knocked back by a melee: fly, land, skid, do nothing else
    b.stunT -= dt;
    if (b.grounded) { b.vx *= 1 - Math.min(1, 6 * dt); b.vz *= 1 - Math.min(1, 6 * dt); }
    b.vy -= c.gravity * dt;
    return moveBody(g, b, dt);
  }
  const dx = p.x - b.x, dz = p.z - b.z, dist = Math.hypot(dx, dz) || 1, tx = dx / dist, tz = dz / dist;
  if (b.kind === "rusher") return stepRusher(g, b, tx, tz, dist, dt);
  let mx = -tz * b.strafe * 0.8, mz = tx * b.strafe * 0.8; // strafe around you
  if (dist > c.botRange + 3) { mx += tx; mz += tz; }
  else if (dist < c.botRange - 3) { mx -= tx; mz -= tz; }
  const ml = Math.hypot(mx, mz) || 1, control = b.grounded ? 8 : 1;
  b.vx += ((mx / ml) * c.botSpeed - b.vx) * Math.min(1, control * dt);
  b.vz += ((mz / ml) * c.botSpeed - b.vz) * Math.min(1, control * dt);
  b.strafeT -= dt;
  if (b.strafeT <= 0) { b.strafe = -b.strafe; b.strafeT = 0.6 + Math.random(); }
  if (b.grounded && (b.blocked || Math.random() < c.botJumpRate * dt)) b.vy = c.jumpVel * 0.9;
  b.vy -= c.gravity * dt;
  moveBody(g, b, dt);

  b.fireCd -= dt;
  if (b.fireCd > 0 || p.dead) return;
  const ox = b.x, oy = b.y + EYE, oz = b.z;
  let ax = p.x - ox, ay = p.y + 1.1 - oy, az = p.z - oz;
  const d = Math.hypot(ax, ay, az);
  if (rayWorld(g, ox, oy, oz, ax / d, ay / d, az / d, d) < d) { b.wind = -1; return; } // no line of sight: hold fire
  // wind-up: the shooter glows and charges for botWindup seconds before it fires, so you can see it coming
  if (b.wind < 0) { b.wind = c.botWindup; g.events.push({ type: "botWindup", x: b.x, z: b.z }); return; }
  b.wind -= dt;
  if (b.wind > 0) return;
  b.wind = -1;
  b.fireCd = (0.8 + Math.random() * 0.4) / c.botFireRate;
  const s = c.botSpread, lead = (c.botLead * d) / c.botBulletSpeed; // aim partly where you'll be when the shot arrives
  ax += p.vx * lead; ay += p.vy * lead; az += p.vz * lead;
  const ad = Math.hypot(ax, ay, az);
  ax = ax / ad + (Math.random() - 0.5) * 2 * s;
  ay = ay / ad + (Math.random() - 0.5) * 2 * s;
  az = az / ad + (Math.random() - 0.5) * 2 * s;
  const al = Math.hypot(ax, ay, az), bullet = g.bullets.find((u) => !u.on);
  if (!bullet) return;
  Object.assign(bullet, {
    on: true, x: ox, y: oy, z: oz, life: 4,
    vx: (ax / al) * c.botBulletSpeed, vy: (ay / al) * c.botBulletSpeed, vz: (az / al) * c.botBulletSpeed,
  });
  g.events.push({ type: "botShot", x: b.x, z: b.z });
}

// Rushers: the swarm. Run straight at you, hop over things (and up to you), hit on contact.
function stepRusher(g, b, tx, tz, dist, dt) {
  const c = g.cfg, p = g.player, control = b.grounded ? 8 : 1.5;
  const v = c.rusherSpeed * (g.rusherScale ?? 1);
  b.vx += (tx * v - b.vx) * Math.min(1, control * dt);
  b.vz += (tz * v - b.vz) * Math.min(1, control * dt);
  if (b.grounded && (b.blocked || (p.y - b.y > 1.5 && dist < 8))) b.vy = c.jumpVel;
  b.vy -= c.gravity * dt;
  moveBody(g, b, dt);
  b.hitCd -= dt;
  if (b.hitCd <= 0 && !p.dead && Math.hypot(p.x - b.x, p.z - b.z) < c.rusherReach && Math.abs(p.y - b.y) < 1.6) {
    b.hitCd = c.rusherHitCooldown;
    hurt(g, c.rusherDamage, b.x, b.z);
  }
}

// sx, sz: where the hit came from, so the HUD can point at it
function hurt(g, dmg, sx, sz) {
  const p = g.player, d = Math.hypot(sx - p.x, sz - p.z) || 1;
  p.hp -= dmg;
  g.events.push({ type: "hurt", dx: (sx - p.x) / d, dz: (sz - p.z) / d });
  if (p.hp <= 0) { p.hp = 0; p.dead = true; g.events.push({ type: "death" }); }
}

// ---------- bot bullets (projectiles you can dodge) ----------
function stepBullets(g, dt) {
  const p = g.player, c = g.cfg;
  for (const u of g.bullets) {
    if (!u.on) continue;
    u.life -= dt;
    const len = Math.hypot(u.vx, u.vy, u.vz) * dt, dx = (u.vx * dt) / len, dy = (u.vy * dt) / len, dz = (u.vz * dt) / len;
    const pt = p.dead ? Infinity : rayBox(u.x, u.y, u.z, dx, dy, dz, p.x - p.r - 0.15, p.y, p.z - p.r - 0.15, p.x + p.r + 0.15, p.y + p.h, p.z + p.r + 0.15);
    const wt = rayWorld(g, u.x, u.y, u.z, dx, dy, dz, len);
    if (pt <= len && pt <= wt) {
      u.on = false;
      hurt(g, c.botDamage, p.x - u.vx, p.z - u.vz); // it came from the way the bullet was flying from
    } else if (wt <= len || u.life <= 0) u.on = false;
    else { u.x += u.vx * dt; u.y += u.vy * dt; u.z += u.vz * dt; }
  }
}

// ---------- collision ----------
// Moves a body (feet at x,y,z; radius r; height h) one axis at a time and pushes it out of boxes.
// Ramps hold it up from below; a ramp edge higher than STEP_UP blocks it like a wall.
function moveBody(g, b, dt) {
  const wasGrounded = b.grounded;
  b.grounded = false;
  b.blocked = false;
  const x0 = b.x;
  for (const axis of [0, 2]) {
    const v = axis === 0 ? b.vx : b.vz;
    if (v === 0) continue;
    const before = axis === 0 ? b.x : b.z;
    if (axis === 0) b.x += v * dt; else b.z += v * dt;
    for (const box of g.arena.boxes) {
      if (!overlaps(b, box)) continue;
      const lift = box.max[1] - b.y;
      if (lift > 0 && lift <= STEP_UP && headroom(g, b, box.max[1])) { b.y = box.max[1]; continue; } // step up a low lip (ramp top, curb)
      // Clipping a corner: x moved first, so a z overlap may really be the x face. The face you touched last is the one you hit.
      const res = axis === 2 && b.vx !== 0 && enteredLater(x0, b.vx, box, b.r, before, v) ? 0 : axis;
      const vr = res === 0 ? b.vx : v;
      const edge = vr > 0 ? box.min[res] - b.r - 1e-4 : box.max[res] + b.r + 1e-4;
      if (res === 0) { b.x = edge; b.vx = 0; } else { b.z = edge; b.vz = 0; }
      b.blocked = true;
    }
    for (const r of g.arena.ramps) {
      const h = rampHeight(r, b.x, b.z);
      if (h !== null && h - b.y > STEP_UP) {
        if (axis === 0) { b.x = before; b.vx = 0; } else { b.z = before; b.vz = 0; }
        b.blocked = true;
      }
    }
  }
  b.y += b.vy * dt;
  for (const box of g.arena.boxes) {
    if (!overlaps(b, box)) continue;
    if (b.vy <= 0) { b.y = box.max[1]; b.grounded = true; }
    else b.y = box.min[1] - b.h - 1e-4;
    b.vy = 0;
  }
  for (const r of g.arena.ramps) {
    const h = rampHeight(r, b.x, b.z);
    if (h !== null && b.y < h && h - b.y <= STEP_UP) {
      b.y = h;
      b.vy = Math.max(0, b.vy);
      b.grounded = true;
    }
  }
  // Stay on the ground walking down a ramp instead of skipping down it in tiny falls.
  if (!b.grounded && wasGrounded && b.vy <= 0) {
    const gy = groundBelow(g, b);
    if (b.y - gy <= SNAP_DOWN) { b.y = gy; b.vy = 0; b.grounded = true; }
  }
}

// Did the body start overlapping the box along x later in this tick than along z? (x0, z0: positions at the tick's start)
function enteredLater(x0, vx, box, r, z0, vz) {
  const gap = (p, v, lo, hi) => (v > 0 ? lo - r - (p) : (p) - (hi + r)) / Math.abs(v || 1e-9); // time until that axis starts overlapping
  const tx = gap(x0, vx, box.min[0], box.max[0]), tz = gap(z0, vz, box.min[2], box.max[2]);
  return tx > 0 && tx > tz;
}

function headroom(g, b, y) {
  const was = b.y;
  b.y = y;
  const clear = g.arena.boxes.every((box) => !overlaps(b, box));
  b.y = was;
  return clear;
}

const overlaps = (b, box) =>
  b.x + b.r > box.min[0] && b.x - b.r < box.max[0] &&
  b.y + b.h > box.min[1] && b.y < box.max[1] &&
  b.z + b.r > box.min[2] && b.z - b.r < box.max[2];

// Highest surface under the body's footprint that is not above its feet.
function groundBelow(g, b) {
  let best = -Infinity;
  for (const box of g.arena.boxes) {
    const top = box.max[1];
    if (top <= b.y + 0.01 && top > best &&
        b.x + b.r > box.min[0] && b.x - b.r < box.max[0] && b.z + b.r > box.min[2] && b.z - b.r < box.max[2]) best = top;
  }
  for (const r of g.arena.ramps) {
    const h = rampHeight(r, b.x, b.z);
    if (h !== null && h <= b.y + 0.01 && h > best) best = h;
  }
  return best;
}

// ---------- rays ----------
// Distance along a unit ray to the first box or ramp surface, or Infinity if none within maxT.
export function rayWorld(g, ox, oy, oz, dx, dy, dz, maxT) {
  let best = Infinity;
  for (const b of g.arena.boxes) {
    const t = rayBox(ox, oy, oz, dx, dy, dz, b.min[0], b.min[1], b.min[2], b.max[0], b.max[1], b.max[2]);
    if (t < best) best = t;
  }
  for (const r of g.arena.ramps) {
    // the slope is a plane y = h0 + k·(a − a0); solve for where the ray crosses it
    const k = (r.h1 - r.h0) / (r.a1 - r.a0), oa = r.axis === "x" ? ox : oz, da = r.axis === "x" ? dx : dz;
    const den = dy - k * da;
    if (Math.abs(den) < 1e-9) continue;
    const t = (r.h0 + k * (oa - r.a0) - oy) / den;
    if (t >= 0 && t < best && rampHeight(r, ox + dx * t, oz + dz * t) !== null) best = t;
  }
  return best <= maxT ? best : Infinity;
}

export function rayBox(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let tmin = 0, tmax = Infinity;
  for (const [o, d, lo, hi] of [[ox, dx, x0, x1], [oy, dy, y0, y1], [oz, dz, z0, z1]]) {
    if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) return Infinity; continue; }
    let t1 = (lo - o) / d, t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}
