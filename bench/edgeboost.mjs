// Wall jump off a wall that ends at x = 0, for each wall-detection method: speed gained and jump height,
// over approach angle (0° = running along the wall, 90° = straight into it) × where you jump
// (negative x = along the wall's face, 0 = its edge, positive = past the corner).
// Writes bench/out/edgeboost.json; node bench/edgeboost.mjs [--plot] (the plot needs python + matplotlib).
import fs from "node:fs";
const repo = new URL("..", import.meta.url).href.replace(/\/$/, "");
const { config } = await import(`${repo}/src/config.js`);
const { createGame, step } = await import(`${repo}/src/sim.js`);
const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const arena = { boxes: [box(-10, 0, -4, 0, 10, 0)], ramps: [], playerSpawn: [5, 2, 5], botSpawns: [[20, 0, 20]] };
const idle = { fwd: 0, side: 0, jumpPressed: false, crouchHeld: false, dashPressed: false, fire: false, reloadPressed: false, meleePressed: false, yaw: 0, pitch: 0 };
const SPEED = 10, xs = [], angles = [];
for (let x = -3; x <= 0.91; x += 0.1) xs.push(+x.toFixed(2));
for (let a = 0; a <= 90; a += 5) angles.push(a);
function once(cfg, x, deg, jump) {
  const g = createGame({ ...config, ...cfg, botCount: 0, waveMode: false, airJumps: 0 }, arena), p = g.player;
  const th = (deg * Math.PI) / 180, dx = Math.cos(th), dz = -Math.sin(th);
  Object.assign(p, { x, y: 2, z: p.r + 0.05, vx: dx * SPEED, vz: dz * SPEED, vy: 0, grounded: false });
  step(g, { ...idle, fwd: 1, yaw: Math.atan2(-dx, -dz), jumpPressed: jump }, 1 / 120);
  return { hs: Math.hypot(p.vx, p.vz), vy: p.vy, walled: g.events.some((e) => e.type === "wallJump") };
}
const out = { xs, angles, methods: {} };
for (const [name, wallDetect] of [["ray", 0], ["fan", 1], ["closest", 2]]) {
  const speed = [], height = [];
  for (const deg of angles) {
    const sRow = [], hRow = [];
    for (const x of xs) {
      const j = once({ wallDetect }, x, deg, true), n = once({ wallDetect }, x, deg, false);
      sRow.push(j.walled ? +(j.hs - n.hs).toFixed(2) : null);
      hRow.push(j.walled ? +((j.vy * j.vy) / (2 * config.gravity)).toFixed(2) : null);
    }
    speed.push(sRow); height.push(hRow);
  }
  out.methods[name] = { speed, height };
  // summary: running along the wall (0°): flat face (x = -2) vs best spot at or past the edge
  const row = speed[0], flat = row[xs.indexOf(-2)], edgeCells = row.map((v, i) => (xs[i] >= -0.05 ? v : null)).filter((v) => v !== null);
  const all = speed.flat().filter((v) => v !== null);
  console.log(`${name.padEnd(8)} along the wall: flat face +${flat} m/s, best at/past the edge ${edgeCells.length ? "+" + Math.max(...edgeCells) : "no wall found"} m/s · worst anywhere ${Math.min(...all)} · best anywhere +${Math.max(...all)} · wall found in ${all.length}/${xs.length * angles.length} cells`);
}
fs.mkdirSync(new URL("out/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("out/edgeboost.json", import.meta.url), JSON.stringify(out));

// Incline: run east along the riverfront building (x 8..14, face at z = 0), jump, then wall-jump just past its corner.
// How far from the corner are you 0.45 s after passing it (before the next building)? The push is diagonal, so distance, not x.
const { arenas } = await import(`${repo}/src/arena.js`);
for (const [label, boostAt] of [["no edge boost", null], ["edge boost at the corner", 14.35]]) {
  const g = createGame({ ...config, botCount: 0, waveMode: false }, arenas.incline), p = g.player;
  Object.assign(p, { x: 2, y: 0, z: 0.45 });
  let jumped = false, boosted = false, passedT = null, top = 0;
  for (let t = 0; t < 600; t++) {
    const inp = { ...idle, fwd: 1, yaw: -Math.PI / 2 };
    if (!jumped && p.x > 9) { inp.jumpPressed = true; jumped = true; }
    else if (boostAt !== null && !boosted && !p.grounded && p.x > boostAt) { inp.jumpPressed = true; boosted = true; }
    step(g, inp, 1 / 120); g.events.length = 0;
    top = Math.max(top, Math.hypot(p.vx, p.vz));
    if (passedT === null && p.x > 14) passedT = t;
    if (passedT !== null && t - passedT === 54) {
      console.log(`Incline, riverfront building corner: ${label.padEnd(26)} 0.45 s past the corner you're ${Math.hypot(p.x - 14, p.z).toFixed(1)} m from it, top speed ${top.toFixed(1)} m/s`);
      break;
    }
  }
}
