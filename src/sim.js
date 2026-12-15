// Game logic only: no DOM and no three.js, so the same code runs in the browser, in tests and in benchmarks.
// step() advances the game by a fixed dt and pushes what happened into g.events for the renderer to show.
import { rampHeight } from "./arena.js";

const EYE = 1.6, SLIDE_EYE = 0.9, PLAYER_R = 0.4, BODY_H = 1.8, BOT_R = 0.5;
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
    dashReady: true, dashCd: 0, sliding: false, slideCd: 0,
    hp: c.maxHp, dead: false, ammo: c.magSize, reloadT: 0, fireCd: 0,
    meleeCd: 0, mantleT: 0, recentSpeed: 0,
  };
  g.kills = 0;
  g.bots = [];
  // waves: wave 0 is the short calm before wave 1; toSpawn trickles in so a swarm arrives over a few seconds
  Object.assign(g, { wave: 0, waveTotal: 0, waveKilled: 0, toSpawn: 0, spawned: 0, spawnT: 0, breakT: c.firstWaveDelay, won: false });
  if (!c.waveMode) for (let i = 0; i < c.botCount; i++) g.bots.push(spawnBot(g, {}, "shooter"));
  for (const b of g.bullets) b.on = false;
  g.events.push({ type: "reset" });
}

function stepWaves(g, dt) {
  const c = g.cfg;
  if (g.won || g.player.dead) return;
  if (g.toSpawn > 0) {
    g.spawnT -= dt;
    if (g.spawnT > 0) return;
    g.spawnT = c.spawnInterval;
    g.toSpawn--;
    const kind = ++g.spawned % c.shooterEvery === 0 ? "shooter" : "rusher";
    const free = g.bots.find((b) => b.dead) ?? (g.bots.push({}), g.bots.at(-1)); // reuse dead bots: no garbage mid-fight
    spawnBot(g, free, kind);
    return;
  }
  if (g.waveKilled < g.waveTotal) return;
  g.breakT -= dt;
  if (g.breakT > 0) return;
  if (g.wave >= c.waveCount) { g.won = true; g.events.push({ type: "win" }); return; }
  g.wave++;
  g.waveTotal = g.toSpawn = Math.min(c.swarmMax, c.waveBase + c.waveGrowth * (g.wave - 1));
  g.waveKilled = 0;
  g.breakT = c.waveBreak;
  g.events.push({ type: "waveStart", wave: g.wave });
}

export const eyeHeight = (p) => (p.sliding ? SLIDE_EYE : EYE);

// input: { fwd, side (−1..1), jumpPressed, shiftHeld, shiftPressed, fire, reloadPressed, meleePressed, yaw, pitch }
export function step(g, input, dt) {
  g.time += dt;
  if (g.cfg.waveMode) stepWaves(g, dt);
  stepPlayer(g, input, dt);
  for (const b of g.bots) stepBot(g, b, dt);
  stepBullets(g, dt);
}

// ---------- player ----------
function stepPlayer(g, inp, dt) {
  const p = g.player, c = g.cfg;
  if (p.dead) return;
  p.yaw = inp.yaw;
  p.pitch = inp.pitch;
  p.coyote = p.grounded ? c.coyoteTime : Math.max(0, p.coyote - dt);
  p.jumpBuf = Math.max(0, p.jumpBuf - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.slideCd = Math.max(0, p.slideCd - dt);
  p.meleeCd = Math.max(0, p.meleeCd - dt);
  // speed from just before you hit a wall, so a mantle can hand it back to you
  p.recentSpeed = Math.max(Math.hypot(p.vx, p.vz), p.recentSpeed - c.mantleSpeedDecay * dt);

  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); // forward on the ground plane
  if (inp.meleePressed && p.meleeCd <= 0) melee(g, p, fx, fz);
  if (p.mantleT > 0 || tryMantle(g, p, inp, fx, fz)) {
    stepMantle(g, p, inp, fx, fz, dt);
    return stepGun(g, inp, dt);
  }
  let wx = fx * inp.fwd + Math.cos(p.yaw) * inp.side, wz = fz * inp.fwd - Math.sin(p.yaw) * inp.side;
  const wl = Math.hypot(wx, wz);
  if (wl > 0) { wx /= wl; wz /= wl; }

  // Jump: on the ground (or just off a ledge) it's a ground jump. In the air, a press shortly
  // before landing waits for the landing (that's what makes bunny hops work); otherwise it's the double jump.
  if (inp.jumpPressed) {
    if (p.grounded || p.coyote > 0) p.jumpBuf = c.jumpBuffer;
    else if (p.vy < 0 && p.y - groundBelow(g, p) <= -p.vy * c.jumpBuffer + 0.05) p.jumpBuf = c.jumpBuffer;
    else if (p.airJumps > 0) {
      p.airJumps--;
      p.vy = c.doubleJumpVel;
      g.events.push({ type: "doubleJump" });
    }
  }
  let jumped = false;
  if (p.jumpBuf > 0 && (p.grounded || p.coyote > 0)) {
    p.vy = c.jumpVel;
    p.grounded = false;
    p.coyote = 0;
    p.jumpBuf = 0;
    p.sliding = false;
    jumped = true;
    g.events.push({ type: "jump" });
  }

  // Shift: dash in the air, slide on the ground
  let hs = Math.hypot(p.vx, p.vz);
  if (inp.shiftPressed && !p.grounded && !jumped && p.dashReady && p.dashCd <= 0) {
    const dx = wl > 0 ? wx : fx, dz = wl > 0 ? wz : fz, s = Math.max(hs, c.dashSpeed);
    p.vx = dx * s;
    p.vz = dz * s;
    p.vy = Math.max(p.vy, c.dashLift);
    p.dashReady = false;
    p.dashCd = c.dashCooldown;
    g.events.push({ type: "dash" });
  }
  if (p.grounded && !jumped && inp.shiftHeld && !p.sliding && hs >= c.slideMinSpeed) {
    p.sliding = true;
    if (p.slideCd <= 0) {
      const s = (hs + c.slideBoost) / hs;
      p.vx *= s;
      p.vz *= s;
      p.slideCd = c.slideCooldown;
    }
    g.events.push({ type: "slide" });
  }
  hs = Math.hypot(p.vx, p.vz);
  if (p.sliding && (!inp.shiftHeld || hs < c.slideEndSpeed)) p.sliding = false;

  if (p.grounded && !jumped) {
    friction(p, p.sliding ? c.slideFriction : c.friction, c.stopSpeed, dt);
    if (p.sliding) slopeAccel(g, p, dt);
    else if (wl > 0) accelerate(p, wx, wz, c.runSpeed, c.groundAccel, dt);
  } else if (wl > 0) {
    airAccelerate(p, wx, wz, c.runSpeed, c.airCap, c.airAccel, dt);
  }
  hs = Math.hypot(p.vx, p.vz);
  if (hs > c.softCap) {
    const s = (hs - (hs - c.softCap) * Math.min(1, c.capDrag * dt)) / hs;
    p.vx *= s;
    p.vz *= s;
  }

  p.vy -= c.gravity * dt;
  moveBody(g, p, dt);
  if (p.grounded) { p.airJumps = c.airJumps; p.dashReady = true; }
  else p.sliding = false;

  stepGun(g, inp, dt);
}

// ---------- mantle ----------
// Moving into a ledge 0.6-2.2 m above your feet pulls you up onto it (automatically while airborne,
// or on a jump press when mantleNeedsJump is 1). You keep your speed; holding Shift as you top out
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
  Object.assign(p, { mantleT: c.mantleTime, mantleFrom: [p.x, p.y, p.z], mantleTo: [tx, top, tz], mantleSpeed: p.recentSpeed, sliding: false });
  g.events.push({ type: "mantle" });
  return true;
}

function stepMantle(g, p, inp, fx, fz, dt) {
  const c = g.cfg, [x0, y0, z0] = p.mantleFrom, [x1, y1, z1] = p.mantleTo;
  p.mantleT -= dt;
  const t = 1 - Math.max(0, p.mantleT) / c.mantleTime, up = 1 - (1 - t) ** 2, over = t * t; // up first, then over the edge
  p.x = x0 + (x1 - x0) * over;
  p.y = y0 + (y1 - y0) * up;
  p.z = z0 + (z1 - z0) * over;
  p.vx = p.vz = p.vy = 0;
  p.grounded = false;
  if (p.mantleT > 0) return;
  let s = p.mantleSpeed;
  if (inp.shiftHeld) {
    s = Math.max(s, c.mantleSlideSpeed);
    p.sliding = true;
    g.events.push({ type: "mantleSlide" });
  }
  p.vx = fx * s;
  p.vz = fz * s;
  p.grounded = true;
  p.airJumps = c.airJumps;
  p.dashReady = true;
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

function damageBot(g, b, dmg) {
  const c = g.cfg;
  b.hp -= dmg;
  const kill = b.hp <= 0;
  if (kill) {
    b.dead = true;
    b.respawnT = c.botRespawn;
    g.kills++;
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

// Sliding down a ramp speeds you up: gravity along the slope.
function slopeAccel(g, p, dt) {
  for (const r of g.arena.ramps) {
    const h = rampHeight(r, p.x, p.z);
    if (h === null || Math.abs(h - p.y) > 0.05) continue;
    const k = (r.h1 - r.h0) / (r.a1 - r.a0), a = (g.cfg.gravity * Math.abs(k)) / Math.hypot(1, k);
    const dir = -Math.sign(k); // downhill along the ramp axis
    if (r.axis === "x") p.vx += dir * a * dt;
    else p.vz += dir * a * dt;
    return;
  }
}

// ---------- gun (hitscan) ----------
function stepGun(g, inp, dt) {
  const p = g.player, c = g.cfg;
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
  if (hitBot) damageBot(g, hitBot, c.damage);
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
    strafe: Math.random() < 0.5 ? -1 : 1, strafeT: 1, blocked: false,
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
  if (rayWorld(g, ox, oy, oz, ax / d, ay / d, az / d, d) < d) return; // no line of sight: hold fire
  b.fireCd = (0.8 + Math.random() * 0.4) / c.botFireRate;
  const s = c.botSpread;
  ax = ax / d + (Math.random() - 0.5) * 2 * s;
  ay = ay / d + (Math.random() - 0.5) * 2 * s;
  az = az / d + (Math.random() - 0.5) * 2 * s;
  const al = Math.hypot(ax, ay, az), bullet = g.bullets.find((u) => !u.on);
  if (!bullet) return;
  Object.assign(bullet, {
    on: true, x: ox, y: oy, z: oz, life: 4,
    vx: (ax / al) * c.botBulletSpeed, vy: (ay / al) * c.botBulletSpeed, vz: (az / al) * c.botBulletSpeed,
  });
  g.events.push({ type: "botShot" });
}

// Rushers: the swarm. Run straight at you, hop over things (and up to you), hit on contact.
function stepRusher(g, b, tx, tz, dist, dt) {
  const c = g.cfg, p = g.player, control = b.grounded ? 8 : 1.5;
  b.vx += (tx * c.rusherSpeed - b.vx) * Math.min(1, control * dt);
  b.vz += (tz * c.rusherSpeed - b.vz) * Math.min(1, control * dt);
  if (b.grounded && (b.blocked || (p.y - b.y > 1.5 && dist < 8))) b.vy = c.jumpVel;
  b.vy -= c.gravity * dt;
  moveBody(g, b, dt);
  b.hitCd -= dt;
  if (b.hitCd <= 0 && !p.dead && Math.hypot(p.x - b.x, p.z - b.z) < c.rusherReach && Math.abs(p.y - b.y) < 1.6) {
    b.hitCd = c.rusherHitCooldown;
    hurt(g, c.rusherDamage);
  }
}

function hurt(g, dmg) {
  const p = g.player;
  p.hp -= dmg;
  g.events.push({ type: "hurt" });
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
      hurt(g, c.botDamage);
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
  for (const axis of [0, 2]) {
    const v = axis === 0 ? b.vx : b.vz;
    if (v === 0) continue;
    const before = axis === 0 ? b.x : b.z;
    if (axis === 0) b.x += v * dt; else b.z += v * dt;
    for (const box of g.arena.boxes) {
      if (!overlaps(b, box)) continue;
      const lift = box.max[1] - b.y;
      if (lift > 0 && lift <= STEP_UP && headroom(g, b, box.max[1])) { b.y = box.max[1]; continue; } // step up a low lip (ramp top, curb)
      const edge = v > 0 ? box.min[axis] - b.r - 1e-4 : box.max[axis] + b.r + 1e-4;
      if (axis === 0) { b.x = edge; b.vx = 0; } else { b.z = edge; b.vz = 0; }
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
