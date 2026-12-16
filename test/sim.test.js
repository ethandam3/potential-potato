// Feel mechanics, checked in plain node: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../src/config.js";
import { arenas } from "../src/arena.js";
import { createGame, step, resetRun, slideDistance, eyeHeight } from "../src/sim.js";

const DT = 1 / 120;
const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const flat = {
  boxes: [box(-50, -1, -50, 50, 0, 50), box(10, 0, -50, 11, 8, 50), box(-20, 0, -5, -15, 2, 5)], // floor, wall at x=10, platform 2 m tall
  ramps: [], playerSpawn: [0, 0, 0], botSpawns: [[0, 0, -4]],
};
const idle = { fwd: 0, side: 0, jumpPressed: false, crouchHeld: false, dashPressed: false, fire: false, reloadPressed: false, meleePressed: false, yaw: 0, pitch: 0 };
const game = (over = {}, ar = flat) => createGame({ ...config, botCount: 0, waveMode: false, ...over }, ar);
function run(g, n, inp = {}) {
  for (let i = 0; i < n; i++) {
    step(g, { ...idle, ...(typeof inp === "function" ? inp(i, g.player) : inp) }, DT);
    g.events.length = 0;
  }
}
const speed = (p) => Math.hypot(p.vx, p.vz);

test("jump height matches jumpVel² / 2g", () => {
  const g = game();
  run(g, 5);
  let top = 0;
  run(g, 200, (i, p) => { top = Math.max(top, p.y); return { jumpPressed: i === 0 }; });
  const want = config.jumpVel ** 2 / (2 * config.gravity);
  assert.ok(Math.abs(top - want) / want < 0.03, `jumped ${top.toFixed(2)} m, want ${want.toFixed(2)}`);
});

test("coyote time: a jump just after running off a ledge is still a ground jump", () => {
  const g = game({}, { ...flat, playerSpawn: [-17, 2, 0] });
  run(g, 5);
  const p = g.player;
  for (let i = 0; i < 300 && p.grounded; i++) run(g, 1, { fwd: 1, yaw: -Math.PI / 2 }); // walk east off the edge
  assert.equal(p.grounded, false);
  run(g, 1, { jumpPressed: true });
  assert.ok(p.vy > config.jumpVel * 0.95, `vy ${p.vy}`);
  assert.equal(p.airJumps, config.airJumps, "should not spend the double jump");
});

test("bunny hop: jumping on landing keeps speed; landing without jumping loses it", () => {
  const hop = game();
  run(hop, 5);
  hop.player.vz = -12; // away from the test wall
  let hops = 0, lastVy = 0;
  run(hop, 300, (i, p) => {
    if (lastVy <= 0 && p.vy > config.jumpVel * 0.9) hops++; // a takeoff since the last tick
    lastVy = p.vy;
    return { jumpPressed: i === 0 || (p.vy < 0 && p.y < 0.3) };
  });
  assert.ok(speed(hop.player) > 11.8, `kept ${speed(hop.player).toFixed(2)} m/s`);
  assert.ok(hops >= 2, `only ${hops} hops`);

  const stop = game();
  run(stop, 5);
  stop.player.vx = 12;
  run(stop, 120);
  assert.ok(speed(stop.player) < 2, `ground friction left ${speed(stop.player).toFixed(2)} m/s`);
});

test("air-strafing builds speed, and the soft cap holds it near softCap", () => {
  const g = game({}, { ...flat, playerSpawn: [0, 200, 0] });
  const p = g.player;
  p.vz = -8;
  let after1s = 0, most = 0;
  run(g, 600, (i) => {
    // aim the strafe key just past perpendicular to your velocity, the way a good strafe does
    const v = speed(p), a = Math.atan2(p.vz, p.vx) + Math.acos(Math.min(1, (0.5 * config.airCap) / v));
    if (i === 120) after1s = v;
    most = Math.max(most, v);
    return { side: 1, yaw: Math.atan2(-Math.sin(a), Math.cos(a)) };
  });
  assert.ok(after1s > 11, `after 1 s: ${after1s.toFixed(2)} m/s`);
  assert.ok(most < config.softCap + 3, `peaked at ${most.toFixed(2)} m/s`);
});

test("double jump works once per airtime", () => {
  const g = game();
  run(g, 5);
  run(g, 20, (i) => ({ jumpPressed: i === 0 }));
  run(g, 1, { jumpPressed: true });
  assert.ok(Math.abs(g.player.vy - (config.doubleJumpVel - config.gravity * DT)) < 1e-6);
  assert.equal(g.player.airJumps, 0);
  run(g, 20);
  const vy = g.player.vy;
  run(g, 1, { jumpPressed: true });
  assert.ok(g.player.vy < vy, "a second double jump fired");
});

test("slide length grows with entry speed, with diminishing returns (all three curves)", () => {
  for (const slideCurve of [0, 1, 2]) {
    const c = { ...config, slideCurve }, d = [0, 2, 4, 8, 12, 18].map((v) => slideDistance(c, v));
    for (let k = 1; k < d.length; k++) assert.ok(d[k] > d[k - 1], `curve ${slideCurve} not increasing`);
    const slope = (a, b) => (slideDistance(c, b) - slideDistance(c, a)) / (b - a);
    assert.ok(slope(8, 18) < slope(0, 8), `curve ${slideCurve}: no diminishing returns`);
  }
});

// stand still, hold C (crouch), tap W with C still held: a slide from 0 m/s
const crouchSlide = (g, yaw = 0) => { run(g, 3, { crouchHeld: true, yaw }); run(g, 1, { crouchHeld: true, fwd: 1, yaw }); };
const slideLength = (g) => {
  const p = g.player, z0 = p.z;
  for (let i = 0; i < 600 && (p.sliding || i === 0); i++) run(g, 1, { crouchHeld: true, fwd: 1 });
  return z0 - p.z;
};

test("crouch: holding C crouches (no dash, no stamina), with a shorter hitbox and lower eyes", () => {
  const g = game(), p = g.player;
  run(g, 5);
  run(g, 3, { crouchHeld: true });
  assert.equal(p.crouched, true);
  assert.ok(p.h < 1.5 && eyeHeight(p) < 1.2, `h ${p.h}`);
  assert.equal(p.stamina, config.staminaMax, "crouching spent stamina");
  assert.ok(speed(p) < 0.01, "crouch dashed");
  run(g, 1);
  assert.ok(!p.crouched && p.h > 1.7, "still crouched after letting go");
});

test("slide: crouch + tap W gives the short slide, a full run the long one", () => {
  const g = game(), p = g.player;
  run(g, 5);
  crouchSlide(g);
  assert.equal(p.sliding, true);
  const short = slideLength(g);
  const g3 = game();
  run(g3, 5);
  run(g3, 180, { fwd: 1 });
  run(g3, 1, { fwd: 1, jumpPressed: true });
  while (!g3.player.grounded) run(g3, 1, { fwd: 1, crouchHeld: true });
  run(g3, 1, { fwd: 1, crouchHeld: true });
  assert.equal(g3.player.sliding, true, "landing fast with C held didn't slide");
  const long = slideLength(g3);
  assert.ok(Math.abs(short - config.slideDistMin) < 0.6, `crouch slide ${short.toFixed(2)} m, want ~${config.slideDistMin}`);
  assert.ok(long > short * 1.8, `run slide ${long.toFixed(2)} m vs crouch slide ${short.toFixed(2)} m`);
});

test("sliding down a ramp is faster than sliding on flat ground", () => {
  const ramp = { ...flat, boxes: [flat.boxes[0]], ramps: [{ axis: "x", a0: 0, a1: 20, b0: -5, b1: 5, h0: 6, h1: 0 }], playerSpawn: [1, 5.7, 0] };
  const slideFrom = (ar) => {
    const g = game({}, ar);
    run(g, 3);
    crouchSlide(g, -Math.PI / 2);
    run(g, 60, { crouchHeld: true, fwd: 1, yaw: -Math.PI / 2 });
    return g.player;
  };
  const down = slideFrom(ramp), level = slideFrom({ ...flat, playerSpawn: [1, 0, 0] });
  assert.ok(down.sliding, "stopped sliding down the ramp");
  assert.ok(speed(down) > speed(level) + 1, `ramp ${speed(down).toFixed(2)} vs flat ${speed(level).toFixed(2)}`);
});

test("dash: a 6 m burst that costs 1 stamina and never slows you down", () => {
  const g = game(), p = g.player;
  run(g, 5);
  const z0 = p.z;
  run(g, 1, { fwd: 1, dashPressed: true });
  run(g, Math.round(config.dashTime * 120) - 1, { fwd: 1 });
  assert.ok(Math.abs(z0 - p.z - config.dashDistance) < 0.3, `dashed ${(z0 - p.z).toFixed(2)} m`);
  assert.ok(Math.abs(p.stamina - (config.staminaMax - 1)) < 0.05, `stamina ${p.stamina}`);
  const fast = game(), q = fast.player;
  run(fast, 5);
  q.vz = -40; q.grounded = true;
  run(fast, 1, { fwd: 1, dashPressed: true });
  assert.ok(speed(q) >= 39, `dash slowed you to ${speed(q).toFixed(1)}`);
});

test("stamina: three dashes, then none until it refills", () => {
  const g = game(), p = g.player;
  run(g, 5);
  for (let k = 0; k < 4; k++) run(g, Math.round(config.dashTime * 120) + 2, (i) => ({ fwd: 1, dashPressed: i === 0 }));
  assert.ok(p.stamina < 1, `stamina ${p.stamina}`);
  run(g, 1, { fwd: 1, dashPressed: true });
  assert.ok(p.dashT <= 0, "dashed with no stamina");
});

test("dash-jump: jumping during a ground dash goes farther than a plain jump, for 2 stamina", () => {
  const land = (useDash) => {
    const g = game(), p = g.player;
    run(g, 5);
    run(g, 180, { fwd: 1 });
    const z0 = p.z;
    if (useDash) { run(g, 6, (i) => ({ fwd: 1, dashPressed: i === 0 })); assert.equal(p.jumpCue, true, "no blue cue during the dash"); }
    run(g, 1, { fwd: 1, jumpPressed: true });
    run(g, 2, { fwd: 1 });
    while (!p.grounded) run(g, 1, { fwd: 1 });
    return { d: z0 - p.z, stamina: p.stamina };
  };
  const plain = land(false), dj = land(true);
  assert.ok(dj.d > plain.d * 1.4, `dash-jump ${dj.d.toFixed(1)} m vs jump ${plain.d.toFixed(1)} m`);
  assert.ok(dj.stamina < config.staminaMax - 1.5, `dash-jump cost only ${(config.staminaMax - dj.stamina).toFixed(2)}`);
});

test("down-dash: an air dash aimed at the floor slams you down", () => {
  const g = game(), p = g.player;
  run(g, 5);
  run(g, 30, (i) => ({ jumpPressed: i === 0 }));
  run(g, 1, { dashPressed: true, pitch: -1.2 });
  assert.ok(p.vy < -20, `vy ${p.vy.toFixed(1)}`);
});

const ledges = (h) => ({ ...flat, boxes: [flat.boxes[0], box(-3, 0, -10, 3, h, -3)] });
// run north and jump once, when you're up against the ledge (jump earlier and you just clear it)
const atWall = (p) => p.grounded && p.z < -2.5 && p.z > -2.7;
function jumpInto(g) {
  run(g, 5);
  run(g, 240, (i, p) => ({ fwd: 1, jumpPressed: atWall(p) }));
}

test("mantle: jumping into a ledge pulls you onto it, keeping your speed", () => {
  for (const h of [1.5, 3]) { // 3 m needs the jump's height first
    const g = game({}, ledges(h));
    let entry = 0, mantled = false;
    run(g, 5);
    run(g, 120, (i, p) => {
      if (p.mantleT > 0 && !mantled) { mantled = true; entry = p.mantleSpeed; }
      return { fwd: 1, jumpPressed: atWall(p) };
    });
    assert.ok(mantled, `never mantled a ${h} m ledge`);
    assert.ok(Math.abs(g.player.y - h) < 0.01 && g.player.z < -3, `ended at y ${g.player.y.toFixed(2)}, z ${g.player.z.toFixed(2)}`);
    assert.ok(entry > config.runSpeed * 0.8, `kept only ${entry.toFixed(1)} m/s into the mantle`);
  }
});

test("no mantle onto a wall out of reach", () => {
  const g = game({}, ledges(6));
  jumpInto(g);
  assert.ok(g.player.z > -3, "climbed a 6 m wall");
});

test("mantle slide: holding C as you top out slides you off fast", () => {
  const g = game({}, ledges(1.5));
  let slid = false;
  run(g, 5);
  run(g, 150, (i, p) => {
    if (p.sliding && p.y > 1.4 && Math.hypot(p.vx, p.vz) >= config.mantleSlideSpeed * 0.95) slid = true;
    return { fwd: 1, jumpPressed: atWall(p), crouchHeld: p.mantleT > 0 || p.sliding };
  });
  assert.ok(slid, "never slid off the mantle");
});

test("melee knocks back and staggers what's in front, not what's behind", () => {
  const g = game({ botCount: 2, botSpeed: 0, botFireRate: 0.001 }), p = g.player;
  run(g, 10);
  const [front, back] = g.bots;
  Object.assign(front, { x: 0, y: 0, z: -2, vx: 0, vz: 0 });
  Object.assign(back, { x: 0, y: 0, z: 2, vx: 0, vz: 0 });
  run(g, 1, { meleePressed: true });
  assert.ok(front.vz < -config.meleeKnockback * 0.9 && front.stunT > 0, "front bot not knocked back");
  assert.equal(front.hp, config.botHp - config.meleeDamage);
  assert.equal(back.hp, config.botHp, "hit the bot behind you");
  run(g, 1, { meleePressed: true });
  assert.equal(front.hp, config.botHp - config.meleeDamage, "melee ignored its cooldown");
  assert.ok(p.meleeCd > 0);
});

test("two melees kill a rusher", () => {
  const g = game({ waveMode: true, firstWaveDelay: 0, shooterEvery: 99, rusherSpeed: 0, rusherDamage: 0 });
  run(g, 30);
  const r = g.bots.find((b) => !b.dead);
  Object.assign(r, { x: 0, y: 0, z: -1.5 });
  run(g, 1, { meleePressed: true });
  Object.assign(r, { x: 0, y: 0, z: -1.5, vx: 0, vy: 0, vz: 0 });
  run(g, Math.ceil(config.meleeCooldown * 120) + 1);
  run(g, 1, { meleePressed: true });
  assert.equal(r.dead, true);
});

test("air-dash once per airtime", () => {
  const g = game(), p = g.player;
  run(g, 5);
  run(g, 10, (i) => ({ jumpPressed: i === 0 }));
  run(g, 1, { dashPressed: true });
  assert.ok(p.dashT > 0, "no air dash");
  run(g, Math.round(config.dashTime * 120) + 2);
  run(g, 1, { dashPressed: true });
  assert.ok(p.dashT <= 0, "dashed twice in one jump");
});

test("mantle jump: fires only in the last part of the mantle", () => {
  const tryAt = (frac) => { // press jump once the mantle is this far along
    const g = game({}, ledges(1.5));
    let fired = false, pressed = false;
    run(g, 5);
    run(g, 150, (i, p) => {
      const along = p.mantleT > 0 ? 1 - p.mantleT / config.mantleTime : 0;
      const press = !pressed && p.mantleT > 0 && along >= frac;
      if (press) pressed = true;
      if (p.vy >= config.mantleJumpVel * 0.9 && p.y > 1.4) fired = true;
      return { fwd: 1, jumpPressed: atWall(p) || press };
    });
    return fired;
  };
  assert.equal(tryAt(0.05), false, "fired at the start of the mantle");
  assert.equal(tryAt(0.8), true, "didn't fire inside the window");
});

test("hitscan rifle kills a bot in three hits", () => {
  const g = game({ botCount: 1, botSpeed: 0, botJumpRate: 0, botFireRate: 0.001 });
  run(g, 10);
  Object.assign(g.bots[0], { x: 0, z: -4 }); // undo the spawn spread so it sits on the aim line
  const shots = Math.ceil(config.botHp / config.damage);
  run(g, Math.ceil((shots * 120) / config.fireRate), { fire: true, pitch: Math.atan2(-0.7, 4) });
  assert.equal(g.kills, 1);
  assert.equal(g.player.ammo, config.magSize - shots);
});

test("waves: a swarm trickles in, each wave is bigger, and they never end", () => {
  const g = game({ waveMode: true, rusherSpeed: 0, rusherDamage: 0, botDamage: 0, waveBreak: 0.1 }); // you can't die, so waves keep coming
  const clear = () => { for (const b of g.bots) if (!b.dead) { b.dead = true; g.waveKilled++; } };
  run(g, Math.ceil((config.firstWaveDelay + 0.1) * 120));
  assert.equal(g.wave, 1);
  assert.ok(g.bots.length < config.waveBase, "the whole wave popped in at once");
  run(g, Math.ceil(config.waveBase * config.spawnInterval * 120) + 2);
  assert.equal(g.bots.filter((b) => !b.dead).length, config.waveBase);
  const sizes = [];
  for (let guard = 0; g.wave <= 14 && guard < 50; guard++) { // guard: a stuck wave fails the test instead of hanging it
    if (sizes.length < g.wave) sizes.push(g.waveTotal);
    for (let i = 0; g.toSpawn > 0 && i < 10000; i++) { run(g, 1); if (g.bots.filter((b) => !b.dead).length >= config.swarmMax) clear(); }
    clear();
    run(g, 20);
  }
  assert.ok(g.wave > 14, `stuck at wave ${g.wave}`);
  assert.deepEqual(sizes.slice(0, 3), [config.waveBase, config.waveBase + config.waveGrowth, config.waveBase + 2 * config.waveGrowth]);
  assert.ok(sizes[13] > config.swarmMax, "waves stopped growing");
  assert.ok(g.bots.length <= config.swarmMax, `bot pool grew to ${g.bots.length}`);
  assert.ok(g.rusherScale > 1.4, "rushers didn't speed up");
});

test("rushers run you down and hit on contact", () => {
  const g = game({ waveMode: true, firstWaveDelay: 0, shooterEvery: 99 }), p = g.player;
  run(g, 5 * 120);
  assert.ok(p.hp < config.maxHp, "the swarm never reached you");
});

test("bot bullets hurt, death stops the run, restart resets it", () => {
  const g = game(), p = g.player;
  run(g, 5);
  p.hp = 5;
  Object.assign(g.bullets[0], { on: true, x: 0, y: 1, z: -3, vx: 0, vy: 0, vz: 20, life: 2 });
  run(g, 30);
  assert.equal(p.dead, true);
  resetRun(g);
  assert.equal(g.player.hp, config.maxHp);
  assert.equal(g.player.dead, false);
});

test("a dash's burst speed doesn't leak into a mantle (or a mantle jump)", () => {
  const g = game({}, ledges(1.5)), p = g.player;
  run(g, 5);
  let entry = null;
  run(g, 240, (i, q) => {
    if (q.mantleT > 0 && entry === null) entry = q.mantleSpeed;
    return { fwd: 1, dashPressed: i === 20, jumpPressed: atWall(q) };
  });
  assert.ok(entry !== null && entry <= config.dashExitSpeed + 0.5, `mantled at ${entry} m/s`);
});

test("double-jumping out of an air dash leaves at exit speed, not the burst", () => {
  const g = game(), p = g.player;
  run(g, 5);
  run(g, 10, (i) => ({ jumpPressed: i === 0 }));
  run(g, 3, (i) => ({ dashPressed: i === 0 }));
  run(g, 1, { jumpPressed: true });
  assert.ok(speed(p) <= config.dashExitSpeed + 0.5, `kept ${speed(p).toFixed(1)} m/s`);
});

// a wall along z = 0 (its face looks +z) that ends at x = 0; you run along it toward +x
const wallEnd = { ...flat, boxes: [flat.boxes[0], box(-20, 0, -4, 0, 12, 0)], playerSpawn: [-6, 0, 2] };
function wallJumpAt(x, over = {}, inp = {}) {
  const g = game({ airJumps: 0, ...over }, wallEnd), p = g.player;
  Object.assign(p, { x, y: 3, z: p.r + 0.05, vx: 10, vz: 0, vy: 0, grounded: false });
  run(g, 1, { fwd: 1, yaw: -Math.PI / 2, jumpPressed: true, ...inp });
  return p;
}

test("wall jump off a flat wall: pushes you out and up, added to your speed", () => {
  const p = wallJumpAt(-3);
  const out = (config.wallJumpOutMin + config.wallJumpOutMax) / 2, up = (config.wallJumpUpMin + config.wallJumpUpMax) / 2; // holding along the wall: halfway
  assert.ok(Math.abs(p.vz - out) < 0.05, `out ${p.vz.toFixed(2)}`);
  assert.ok(Math.abs(p.vy - up) < 0.2, `up ${p.vy.toFixed(2)}`);
  assert.ok(Math.abs(p.vx - 10) < 0.1, "lost speed along the wall");
});

test("edge boost emerges from closest-point detection: jumping late past the edge beats a flat wall", () => {
  const flatGain = speed(wallJumpAt(-3)) - 10, edgeGain = speed(wallJumpAt(0.4)) - 10;
  assert.ok(edgeGain > flatGain + 3, `edge +${edgeGain.toFixed(2)} vs flat +${flatGain.toFixed(2)} m/s`);
  const ray = speed(wallJumpAt(0.4, { wallDetect: 0 }));
  assert.ok(ray < 10.01, "the ray method shouldn't edge boost");
});

test("toward the wall jumps high, away jumps far", () => {
  const toward = wallJumpAt(-3, {}, { fwd: 1, yaw: 0 }), away = wallJumpAt(-3, {}, { fwd: 1, yaw: Math.PI }); // yaw 0 faces -z, into the wall
  assert.ok(toward.vy > away.vy + 2 && away.vz > toward.vz + 4, `toward vy ${toward.vy} vz ${toward.vz}, away vy ${away.vy} vz ${away.vz}`);
});

test("wall jump: Space by a wall saves the double jump; the 2nd is weaker (fatigue) and costs stamina", () => {
  const g = game({}, wallEnd), p = g.player;
  Object.assign(p, { x: -6, y: 3, z: p.r + 0.05, grounded: false });
  run(g, 1, { jumpPressed: true });
  assert.equal(p.airJumps, config.airJumps, "spent the double jump");
  const first = p.vy, st = p.stamina;
  run(g, 20);
  p.z = p.r + 0.05;
  run(g, 1, { jumpPressed: true });
  assert.ok(p.vy < first * 0.6, `2nd wall jump vy ${p.vy} vs 1st ${first}`);
  assert.ok(st - p.stamina > config.wallJumpCost * 0.8, "2nd wall jump was free");
});

test("no infinite climb: wall-jumping up a 60 m wall tops out low", () => {
  const tall = { ...flat, boxes: [flat.boxes[0], box(-10, 0, -14, 10, 60, -10)], playerSpawn: [0, 0, -8] };
  for (const every of [10, 30, 60]) {
    const g = game({}, tall), p = g.player;
    let top = 0;
    run(g, 120 * 20, (t) => { top = Math.max(top, p.y); return { fwd: 1, jumpPressed: t === 10 || (t > 10 && t % every === 0) }; });
    assert.ok(top < 8, `climbed ${top.toFixed(1)} m jumping every ${every} ticks`);
  }
});

test("edge boosts can't hold you over the soft cap", () => {
  const g = game({ airJumps: 0 }, wallEnd), p = g.player;
  Object.assign(p, { x: 0.4, y: 6, z: p.r + 0.05, vx: config.softCap, vz: 0, vy: 0, grounded: false });
  run(g, 1, { fwd: 1, yaw: -Math.PI / 2, jumpPressed: true });
  assert.ok(speed(p) > config.softCap + 3, "no boost to test with");
  run(g, 240, { fwd: 1, yaw: -Math.PI / 2 });
  assert.ok(speed(p) < config.softCap + 1, `still at ${speed(p).toFixed(1)} m/s after 2 s`);
});

test("wall slide: pushing into a wall caps your fall, letting go doesn't", () => {
  const fall = (push) => {
    const g = game({}, wallEnd), p = g.player;
    Object.assign(p, { x: -6, y: 6, z: p.r + 0.05, grounded: false }); // well below the top, or holding W would mantle
    run(g, 60, { fwd: push ? 1 : 0 }); // yaw 0 faces -z: into the wall
    return p.vy;
  };
  assert.ok(Math.abs(fall(true) + config.wallSlideFall) < 0.01, `sliding vy ${fall(true)}`);
  assert.ok(fall(false) < -config.wallSlideFall * 2, "fell slowly without pushing");
});

test("feature, keep it: a melee in the air adds the lunge to your speed", () => {
  const g = game(), p = g.player;
  run(g, 5);
  run(g, 10, (i) => ({ jumpPressed: i === 0 }));
  const before = speed(p);
  run(g, 1, { meleePressed: true });
  assert.ok(speed(p) >= before + config.meleeLunge * 0.95, `air melee: ${before.toFixed(1)} → ${speed(p).toFixed(1)} m/s`);
});

test("air dodge: C high in the air cuts sideways speed and drops you, for ½ pip, once per airtime", () => {
  const g = game(), p = g.player;
  run(g, 5);
  Object.assign(p, { y: 8, vx: 10, vz: 0, vy: 0, grounded: false, coyote: 0 });
  const st = p.stamina;
  run(g, 1, { side: 1, crouchPressed: true, crouchHeld: true }); // holding D: the dodge keeps going +x
  assert.ok(Math.abs(p.vx - Math.max(10 * (1 - config.dodgeBrake), config.dodgeMinSpeed)) < 0.2, `vx ${p.vx}`);
  assert.ok(p.vy <= -config.dodgeSlam + 0.1, `vy ${p.vy}`);
  assert.ok(Math.abs(st - p.stamina - config.dodgeCost) < 0.02, "wrong cost");
  const vx = p.vx;
  run(g, 1, { side: 1, crouchPressed: true });
  assert.ok(Math.abs(p.vx - vx) < 0.05, "dodged twice in one airtime");
});

test("L-cancel: C just before touchdown gives a faster landing slide; too early is a dodge instead", () => {
  const land = (pressAtHeight) => {
    const g = game(), p = g.player;
    run(g, 5);
    Object.assign(p, { y: 3, vx: 9, vz: 0, vy: 0, grounded: false, coyote: 0 });
    let pressed = false, lc = false, dodged = false;
    for (let i = 0; i < 240 && !(p.grounded && i > 2 && pressed); i++) {
      const press = !pressed && p.y <= pressAtHeight;
      if (press) pressed = true;
      step(g, { ...idle, fwd: 0, crouchPressed: press, crouchHeld: pressed }, 1 / 120);
      lc ||= g.events.some((e) => e.type === "lCancel");
      dodged ||= g.events.some((e) => e.type === "airDodge");
      g.events.length = 0;
    }
    return { lc, dodged, speed: speed(p), sliding: p.sliding };
  };
  const late = land(0.15), early = land(2.5);
  assert.ok(late.lc && !late.dodged && late.sliding, `late press: ${JSON.stringify(late)}`);
  assert.ok(late.speed > 9 + config.lCancelBoost * 0.8, `L-cancel slide at ${late.speed.toFixed(2)} m/s`);
  assert.ok(early.dodged && !early.lc, `early press: ${JSON.stringify(early)}`);
});

test("L-cancel also counts a C press just after touchdown, not a late one", () => {
  const after = (ticks) => {
    const g = game(), p = g.player;
    run(g, 5);
    Object.assign(p, { y: 0.3, vx: 9, vz: 0, vy: -3, grounded: false, coyote: 0 });
    while (!p.grounded) run(g, 1);
    run(g, ticks);
    step(g, { ...idle, crouchPressed: true, crouchHeld: true }, 1 / 120);
    return g.events.some((e) => e.type === "lCancel");
  };
  assert.equal(after(2), true, "a press 2 ticks after landing should count");
  assert.equal(after(Math.ceil(config.lCancelAfter * 120) + 4), false, "a late press counted");
});

test("C during a ground dash cancels it into a slide", () => {
  const g = game(), p = g.player;
  run(g, 5);
  run(g, 1, { fwd: 1, dashPressed: true });
  run(g, 5, { fwd: 1 });
  run(g, 1, { fwd: 1, crouchPressed: true, crouchHeld: true });
  assert.ok(p.dashT <= 0 && p.sliding, `dashT ${p.dashT}, sliding ${p.sliding}`);
  assert.ok(speed(p) < config.dashDistance / config.dashTime - 5, "still at burst speed");
});

test("slide-hops: holding C through jumps never fires a dodge", () => {
  const g = game(), p = g.player;
  run(g, 5);
  run(g, 180, { fwd: 1 });
  run(g, 1, { fwd: 1, jumpPressed: true, crouchPressed: true, crouchHeld: true });
  const st = p.stamina;
  run(g, 360, (i, q) => ({ fwd: 1, crouchHeld: true, jumpPressed: q.sliding && i % 40 === 0 }));
  assert.ok(p.stamina >= st - 1e-9, "a held C cost stamina");
});

test("shooters lead you: with botLead 1 the shot aims ahead of where you're moving", () => {
  const aimAhead = (botLead) => {
    const g = game({ botCount: 1, botLead, botSpread: 0, botFireRate: 50 }), p = g.player, b = g.bots[0];
    run(g, 5);
    Object.assign(b, { x: 0, z: -15, vx: 0, vz: 0, fireCd: 0.05 }); // its first shot normally waits 0.5-1.5 s
    Object.assign(p, { x: 0, z: 0, vx: 8, vz: 0 });
    for (let i = 0; i < 120; i++) {
      step(g, { ...idle, side: 1, yaw: 0 }, 1 / 120);
      const u = g.bullets.find((u) => u.on);
      if (u) return u.vx / Math.hypot(u.vx, u.vz) - (p.x - u.x) / Math.hypot(p.x - u.x, p.z - u.z);
    }
    return null;
  };
  const led = aimAhead(1), plain = aimAhead(0);
  assert.ok(led !== null && plain !== null, "no shot fired");
  assert.ok(led > plain + 0.1, `led ${led?.toFixed(3)} vs plain ${plain?.toFixed(3)}`);
});

test("a move without the stamina for it says so (noStamina), and doesn't happen", () => {
  const g = game(), p = g.player;
  run(g, 5);
  p.stamina = 0.3;
  step(g, { ...idle, fwd: 1, dashPressed: true }, DT);
  assert.ok(g.events.some((e) => e.type === "noStamina") && p.dashT <= 0, "dash with 0.3 stamina");
  g.events.length = 0;
  Object.assign(p, { y: 8, grounded: false, coyote: 0, stamina: 0.2 });
  step(g, { ...idle, crouchPressed: true }, DT);
  assert.ok(g.events.some((e) => e.type === "noStamina"), "dodge with 0.2 stamina");
});

test("shooters wind up (glow + botWindup event) and only fire botWindup seconds later", () => {
  const g = game({ botCount: 1, botSpread: 0 }), b = g.bots[0];
  run(g, 5);
  Object.assign(b, { x: 0, z: -15, vx: 0, vz: 0, fireCd: 0 });
  let windAt = null, shotAt = null;
  for (let i = 0; i < 120 && shotAt === null; i++) {
    step(g, idle, DT);
    if (windAt === null && g.events.some((e) => e.type === "botWindup")) windAt = i;
    if (g.events.some((e) => e.type === "botShot")) shotAt = i;
    g.events.length = 0;
  }
  assert.ok(windAt !== null && shotAt !== null, "no wind-up or no shot");
  assert.ok(Math.abs((shotAt - windAt) * DT - config.botWindup) < 0.02, `fired ${((shotAt - windAt) * DT).toFixed(3)} s after winding up`);
});

test("getting hurt says where it came from", () => {
  const g = game({ botCount: 1, waveMode: false }), p = g.player, b = g.bots[0];
  run(g, 5);
  Object.assign(b, { kind: "rusher", x: p.x + 1, z: p.z, vx: 0, vz: 0, hitCd: 0, y: p.y });
  let hurt = null;
  for (let i = 0; i < 30 && !hurt; i++) { step(g, idle, DT); hurt = g.events.find((e) => e.type === "hurt"); g.events.length = 0; }
  assert.ok(hurt && hurt.dx > 0.9, `hurt ${JSON.stringify(hurt)}`); // the rusher is on +x
});

test("speed pays: a shot at the soft cap does +50%, and an air kill at top speed scores triple style", () => {
  const g = game({ botCount: 1, spread: 0 }), p = g.player, b = g.bots[0];
  run(g, 5);
  Object.assign(b, { x: 0, z: -6, vx: 0, vz: 0, fireCd: 9, hp: config.botHp, y: 0 });
  Object.assign(p, { vx: config.softCap, vz: 0 });
  step(g, { ...idle, fire: true }, DT);
  assert.ok(config.botHp - b.hp > config.damage * (1 + config.speedDamageBonus * 0.85), `took ${config.botHp - b.hp}`); // friction trims a little speed in the same tick
  Object.assign(b, { hp: 1, dead: false, x: 0, z: -6, y: 3 }); // level with you, since you shoot from 3 m up
  Object.assign(p, { vx: config.softCap, vz: 0, y: 3, grounded: false, fireCd: 0 });
  const before = g.style;
  step(g, { ...idle, fire: true }, DT);
  assert.equal(g.style - before, 300, `style +${g.style - before}`);
});

test("bullet time: Q in the air slows the world to a quarter and you to half, burns stamina, ends on landing", () => {
  const g = game({ botCount: 1 }), p = g.player;
  run(g, 5);
  run(g, 1, { slowPressed: true, slowHeld: true });
  assert.equal(p.bt, false, "started on the ground");
  run(g, 1, { jumpPressed: true });
  run(g, 1, { slowPressed: true, slowHeld: true });
  assert.equal(p.bt, true, "didn't start in the air");
  run(g, 30, { slowHeld: true }); // let the ease-in finish
  const u = g.bullets[0];
  Object.assign(u, { on: true, x: 50, y: 50, z: 50, vx: 20, vy: 0, vz: 0, life: 9 });
  const st = p.stamina, vy0 = p.vy;
  run(g, 12, { slowHeld: true }); // 0.1 s of real time
  assert.ok(Math.abs(u.x - 50 - 20 * 0.1 * config.btWorld) < 0.05, `bullet moved ${(u.x - 50).toFixed(3)} m`);
  assert.ok(Math.abs(vy0 - p.vy - config.gravity * 0.1 * config.btPlayer) < 0.05, `you fell at the wrong rate`);
  assert.ok(Math.abs(st - p.stamina - 0.1 / config.btDrain) < 0.01, `drained ${(st - p.stamina).toFixed(3)}`);
  run(g, 1200, { slowHeld: true });
  assert.equal(p.bt, false, "still slow after landing or running dry");
});

test("Incline v2: mantle jumps climb the Slopes to the cliff top, faster than plain jumps", () => {
  const climb = (mantleJumps) => {
    const g = createGame({ ...config, botCount: 0, waveMode: false }, arenas.incline), p = g.player;
    Object.assign(p, { x: -35, y: 0, z: -4 });
    for (let t = 0; t < 120 * 8; t++) {
      const press = mantleJumps ? (p.grounded && p.z > -0.5 && p.y < 0.1) || (p.mantleT > 0 && p.jumpCue) : p.grounded && t % 30 === 0;
      step(g, { ...idle, fwd: 1, yaw: Math.PI, jumpPressed: press }, DT); // yaw π faces +z, up the hill
      g.events.length = 0;
      if (p.grounded && p.y >= 12) return t * DT;
    }
    return Infinity;
  };
  const fast = climb(true), plain = climb(false);
  assert.ok(fast < 4, `mantle-jump climb took ${fast.toFixed(2)} s`);
  assert.ok(fast < plain, `mantle jumps ${fast.toFixed(2)} s vs plain ${plain.toFixed(2)} s`);
});

test("Incline v2: alternating wall jumps get you onto the alley roof; jumping alone doesn't", () => {
  const roof = (wallJumps) => {
    const g = createGame({ ...config, botCount: 0, waveMode: false }, arenas.incline), p = g.player;
    Object.assign(p, { x: 11.25, y: 0, z: -35.5 }); // in the 2.5 m gap
    let face = 1;
    for (let t = 0; t < 120 * 8; t++) {
      const inp = { ...idle, fwd: 1, yaw: face > 0 ? -Math.PI / 2 : Math.PI / 2 };
      if (t === 5) inp.jumpPressed = true;
      else if (wallJumps && !p.grounded && p.vy < 1.5 && p.mantleT <= 0) inp.jumpPressed = true;
      step(g, inp, DT);
      if (g.events.some((e) => e.type === "wallJump")) face = -face;
      g.events.length = 0;
      if (p.grounded && p.y > 7.5) return true;
    }
    return false;
  };
  assert.equal(roof(true), true, "wall jumps didn't reach the roof");
  assert.equal(roof(false), false, "a plain jump reached the roof");
});

test("bullet time: the rifle keeps its real-time fire rate (btFullFire), or slows with you when it's off", () => {
  const shots = (btFullFire) => {
    const g = game({ btFullFire }), p = g.player;
    run(g, 5);
    run(g, 1, { jumpPressed: true });
    run(g, 20, { slowPressed: true, slowHeld: true });
    let n = 0;
    for (let i = 0; i < 60; i++) { step(g, { ...idle, slowHeld: true, fire: true }, DT); n += g.events.filter((e) => e.type === "shot").length; g.events.length = 0; }
    return n; // over 0.5 real seconds
  };
  const full = shots(1), slowed = shots(0);
  assert.ok(full >= 4 && full <= 6, `full-speed: ${full} shots in 0.5 s`);
  assert.ok(slowed <= full / 2 + 1, `slowed: ${slowed} vs ${full}`);
});

test("air dodge lands you sliding from any height, even after a tap of C (wavedash)", () => {
  for (const h of [2, 8]) {
    const g = game(), p = g.player;
    run(g, 5);
    Object.assign(p, { y: h, vx: 0, vz: -8, vy: 0, grounded: false, coyote: 0 });
    run(g, 1, { fwd: 1, crouchPressed: true, crouchHeld: true }); // a single tap
    let t = 0;
    while (!p.grounded && t++ < 400) run(g, 1, { fwd: 1 });
    run(g, 6, { fwd: 1 });
    assert.ok(p.sliding, `not sliding after a dodge from ${h} m`);
  }
});

test("L-cancel refunds ½ pip after a big fall (>1.2 s in the air), never after a plain hop", () => {
  const stamina = (y, lcancel) => {
    const g = game(), p = g.player;
    run(g, 5);
    Object.assign(p, { y, vx: 9, vz: 0, vy: 0, grounded: false, coyote: 0, airT: 0, stamina: 1 });
    let pressed = false;
    for (let i = 0; i < 400 && !p.grounded; i++) { const press = lcancel && !pressed && p.y < 0.15; if (press) pressed = true; step(g, { ...idle, crouchPressed: press, crouchHeld: pressed }, 1 / 120); g.events.length = 0; }
    run(g, 2, { crouchHeld: true });
    return p.stamina;
  };
  const big = stamina(12, true) - stamina(12, false), small = stamina(3, true) - stamina(3, false); // 12 m: 1.3 s in the air; 3 m: 0.65 s
  assert.ok(Math.abs(big - 0.5) < 0.02, `big fall refunded ${big.toFixed(2)}`);
  assert.ok(Math.abs(small) < 0.02, `small drop refunded ${small.toFixed(2)}`);
});
