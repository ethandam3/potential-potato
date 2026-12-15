// Feel mechanics, checked in plain node: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../src/config.js";
import { createGame, step, resetRun } from "../src/sim.js";

const DT = 1 / 120;
const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const flat = {
  boxes: [box(-50, -1, -50, 50, 0, 50), box(10, 0, -50, 11, 8, 50), box(-20, 0, -5, -15, 2, 5)], // floor, wall at x=10, platform 2 m tall
  ramps: [], playerSpawn: [0, 0, 0], botSpawns: [[0, 0, -4]],
};
const idle = { fwd: 0, side: 0, jumpPressed: false, shiftHeld: false, shiftPressed: false, fire: false, reloadPressed: false, yaw: 0, pitch: 0 };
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

test("slide boosts speed, glides, and the boost has a cooldown", () => {
  const g = game(), p = g.player;
  run(g, 5);
  run(g, 120, { fwd: 1 });
  const run1 = speed(p);
  run(g, 1, { fwd: 1, shiftHeld: true, shiftPressed: true });
  assert.ok(speed(p) > run1 + config.slideBoost * 0.9, `boosted to ${speed(p).toFixed(2)}`);
  run(g, 60, { shiftHeld: true });
  assert.ok(speed(p) > run1, `slid down to ${speed(p).toFixed(2)} after 0.5 s`);
  run(g, 30, { fwd: 1 }); // let go, run, slide again inside the cooldown
  const before = speed(p);
  run(g, 1, { fwd: 1, shiftHeld: true, shiftPressed: true });
  assert.ok(speed(p) <= before + 0.01, "boosted again inside the cooldown");
});

test("sliding down a ramp is faster than sliding on flat ground", () => {
  const ramp = { ...flat, boxes: [flat.boxes[0]], ramps: [{ axis: "x", a0: 0, a1: 20, b0: -5, b1: 5, h0: 6, h1: 0 }], playerSpawn: [1, 5.7, 0] };
  const slideFrom = (ar) => {
    const g = game({}, ar);
    run(g, 3);
    g.player.vx = 7;
    run(g, 60, (i) => ({ shiftHeld: true, shiftPressed: i === 0 }));
    return g.player;
  };
  const down = slideFrom(ramp), level = slideFrom({ ...flat, playerSpawn: [1, 0, 0] });
  assert.ok(down.grounded, "lost the ramp while sliding down it");
  assert.ok(speed(down) > speed(level) + 1, `ramp ${speed(down).toFixed(2)} vs flat ${speed(level).toFixed(2)}`);
});

test("walls stop you even at high speed", () => {
  const g = game({ friction: 0 }); // so you actually reach the wall at 40 m/s
  run(g, 5);
  g.player.vx = 40;
  run(g, 60);
  assert.ok(g.player.x <= 10 - g.player.r && g.player.x > 9, `x = ${g.player.x}`);
});

test("you step up a low lip, but a waist-high wall still blocks you", () => {
  const lip = { ...flat, boxes: [flat.boxes[0], box(-1, 0, -5, 1, 0.4, -4), box(-1, 0, -15, 1, 1.2, -14)] };
  const g = game({}, lip);
  run(g, 5);
  run(g, 120, { fwd: 1 }); // walk -z: over the 0.4 m lip, then into the 1.2 m wall
  assert.ok(g.player.z < -5 && g.player.z > -14, `z = ${g.player.z}`);
});

// a ledge 1.5 m tall and a wall 6 m tall, both 3 m north of the spawn, facing -z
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

test("mantle slide: holding Shift as you top out slides you off fast", () => {
  const g = game({}, ledges(1.5));
  let slid = false;
  run(g, 5);
  run(g, 150, (i, p) => {
    if (p.sliding && p.y > 1.4 && Math.hypot(p.vx, p.vz) >= config.mantleSlideSpeed * 0.95) slid = true;
    return { fwd: 1, jumpPressed: atWall(p), shiftHeld: true };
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
  run(g, 1, { shiftPressed: true });
  assert.ok(speed(p) >= config.dashSpeed * 0.99, `dash speed ${speed(p).toFixed(2)}`);
  const after = speed(p);
  run(g, 5);
  run(g, 1, { shiftPressed: true });
  assert.ok(speed(p) <= after + 0.01, "dashed twice in one jump");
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

test("waves: a swarm trickles in, clearing it starts a bigger one, wave 10 wins", () => {
  const g = game({ waveMode: true, rusherSpeed: 0, rusherDamage: 0, botDamage: 0, waveBreak: 0.1 }); // you can't die, so waves keep coming
  const clear = () => { for (const b of g.bots) if (!b.dead) { b.dead = true; g.waveKilled++; } };
  run(g, Math.ceil((config.firstWaveDelay + 0.1) * 120));
  assert.equal(g.wave, 1);
  assert.ok(g.bots.length < config.waveBase, "the whole wave popped in at once");
  run(g, Math.ceil(config.waveBase * config.spawnInterval * 120) + 2);
  assert.equal(g.bots.filter((b) => !b.dead).length, config.waveBase);
  const sizes = [];
  for (let guard = 0; !g.won && guard < 50; guard++) { // guard: a stuck wave fails the test instead of hanging it
    if (sizes.length < g.wave) sizes.push(g.waveTotal);
    for (let i = 0; g.toSpawn > 0 && i < 10000; i++) run(g, 1); // let the whole wave arrive
    clear();
    run(g, 20);
  }
  assert.equal(g.won, true);
  assert.deepEqual(sizes.slice(0, 3), [6, 10, 14]);
  assert.equal(Math.max(...sizes), config.swarmMax);
  assert.ok(g.bots.length <= config.swarmMax, `bot pool grew to ${g.bots.length}`);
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
