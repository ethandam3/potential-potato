// Air dodge vs a perfect-lead shooter. You jump and air-dash sideways; the shooter sees the dash, leads it
// (it runs our physics forward: where you will be when the shot arrives if you press nothing new) and fires once the dash burst ends. You react at a
// random moment while the bullet is in flight. Hit rate over 1000 trials per response, plus how far each
// response puts you from where the shooter predicted, 0.2 / 0.3 / 0.5 s later. node bench/airdodge.mjs
const repo = new URL("..", import.meta.url).href.replace(/\/$/, "");
const { config, presets } = await import(`${repo}/src/config.js`);
const { createGame, step } = await import(`${repo}/src/sim.js`);
const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const flat = { boxes: [box(-100, -1, -100, 100, 0, 100)], ramps: [], playerSpawn: [15, 0, 0], botSpawns: [[90, 0, 90]] };
const idle = { fwd: 0, side: 0, jumpPressed: false, crouchHeld: false, crouchPressed: false, dashPressed: false, fire: false, reloadPressed: false, meleePressed: false, yaw: 0, pitch: 0 };
const dt = 1 / 120, G = config.gravity, BS = config.botBulletSpeed;
let seed = 11; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

// where a body will be after t seconds if it keeps doing what it's doing (no new inputs; stops at the floor)
const predict = (p, t) => ({ x: p.x + p.vx * t, y: Math.max(0, p.y + p.vy * t - 0.5 * G * t * t), z: p.z + p.vz * t });

// the perfect lead: run our own physics forward from now, with you holding the same keys and pressing nothing new
function simAhead(g, inp, t) {
  const h = structuredClone(g);
  for (let i = 0; i < Math.round(t / dt); i++) { step(h, inp, dt); h.events.length = 0; }
  return { x: h.player.x, y: h.player.y, z: h.player.z };
}

// each response: what you press at the reaction moment (press) and what you hold from then on (hold)
const responses = {
  "nothing": { press: {}, hold: {} },
  "let go of the key (free)": { press: {}, hold: { fwd: 0 } },
  "double jump (1 pip)": { press: { jumpPressed: true }, hold: {} },
  "dodge brake (½ pip)": { press: { crouchPressed: true }, hold: { fwd: 0 }, cfg: { dodgeBrake: 0.7, dodgeSlam: 0 } },
  "dodge slam (½ pip)": { press: { crouchPressed: true, crouchHeld: true }, hold: { crouchHeld: true }, cfg: { dodgeBrake: 0, dodgeSlam: 16 } },
  "dodge both (½ pip)": { press: { crouchPressed: true, crouchHeld: true }, hold: { crouchHeld: true }, cfg: { dodgeBrake: 0.4, dodgeSlam: 10 } },
  "dodge stop (½ pip)": { press: { crouchPressed: true }, hold: { fwd: 0 }, cfg: { dodgeBrake: 1, dodgeSlam: 0 } },
  "dodge stop+drop (½ pip)": { press: { crouchPressed: true, crouchHeld: true }, hold: { fwd: 0, crouchHeld: true }, cfg: { dodgeBrake: 1, dodgeSlam: 6 } },
};
// the angled dodges (they follow your keys): keep holding the way you dashed, or flip to the other key as you press C
for (const n of ["Dodge angle 30°", "Dodge angle 45°", "Dodge angle 60°", "Dodge dive", "Dodge ease"]) {
  responses[`${n} · same key`] = { press: { crouchPressed: true }, hold: {}, cfg: presets[n] };
  responses[`${n} · flip key`] = { press: { crouchPressed: true }, hold: { flip: true }, cfg: presets[n] };
}
const only = process.argv[2]; // node bench/airdodge.mjs "Dodge" runs only responses whose name has that text
for (const [scenario, startY] of [["a hop off the ground", 0], ["falling off a 6 m rooftop", 6]]) {
console.log(`\n${scenario}:`);
console.log("response                  hit rate (all · reacting in the 1st half of the flight)   off the predicted spot after 0.2 / 0.3 / 0.5 s (mean m)");
for (const [name, r] of Object.entries(responses)) {
  if (only && !name.includes(only)) continue;
  seed = 11; // same 1000 situations for every response
  let hits = 0, trials = 0, earlyHits = 0, early = 0;
  const off = [0, 0, 0];
  for (let k = 0; k < 1000; k++) {
    const D = 10 + rnd() * 10, side = rnd() < 0.5 ? 1 : -1, dashAt = 0.1 + rnd() * 0.2, react = 0.05 + rnd() * 0.1, u = rnd();
    const g = createGame({ ...config, ...(r.cfg ?? {}), botCount: 0, waveMode: false, botDamage: 1 }, flat), p = g.player;
    Object.assign(p, { x: D, z: 0 });
    for (let i = 0; i < 3; i++) step(g, idle, dt);
    const hp0 = p.hp;
    let t = 0, fired = null, respondAt = null, responded = false, snap = null;
    if (startY) Object.assign(p, { y: startY, vy: 0, grounded: false, coyote: 0 });
    else step(g, { ...idle, jumpPressed: true }, dt);
    for (; t < 3; t += dt) {
      const inp = { ...idle, fwd: side };
      if (Math.abs(t - dashAt) < dt / 2) inp.dashPressed = true;
      if (fired === null && t >= dashAt + config.dashTime + react) { // the shooter fires once the dash settles, leading you
        let tf = Math.hypot(p.x, p.y + 1.1 - 1.6, p.z) / BS, aim;
        for (let i = 0; i < 4; i++) { aim = simAhead(g, { ...idle, fwd: side }, tf); tf = Math.hypot(aim.x, aim.y + 1.1 - 1.6, aim.z) / BS; }
        const ax = aim.x, ay = aim.y + 1.1 - 1.6, az = aim.z, al = Math.hypot(ax, ay, az);
        g.bullets.push({ on: true, x: 0, y: 1.6, z: 0, vx: (ax / al) * BS, vy: (ay / al) * BS, vz: (az / al) * BS, life: 3 });
        fired = t;
        respondAt = t + u * tf;
      }
      if (responded) Object.assign(inp, r.hold);
      else if (respondAt !== null && t >= respondAt) { Object.assign(inp, r.hold, r.press); responded = true; snap = { ...p, t }; }
      if (responded && r.hold.flip) { inp.fwd = -side; delete inp.flip; }
      step(g, inp, dt);
      g.events.length = 0;
      if (snap) [0.2, 0.3, 0.5].forEach((dtp, i) => {
        if (Math.abs(t + dt - snap.t - dtp) < dt / 2) { const q = predict(snap, dtp); off[i] += Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z); }
      });
      if (fired !== null && t > fired + 1.5) break;
    }
    trials++;
    if (p.hp < hp0) hits++;
    if (u < 0.5) { early++; if (p.hp < hp0) earlyHits++; }
  }
  console.log(`${name.padEnd(25)} ${(100 * hits / trials).toFixed(1).padStart(5)}% · ${(100 * earlyHits / early).toFixed(1).padStart(5)}%${" ".repeat(36)}${off.map((o) => (o / trials).toFixed(2)).join(" / ")}`);
}
}
