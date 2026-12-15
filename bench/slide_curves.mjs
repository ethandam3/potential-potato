// Slide length vs entry speed for the three curves, measured in the sim (CSV to stdout).
const repo = new URL("..", import.meta.url).href.replace(/\/$/, ""); // run from anywhere: node bench/slide_curves.mjs
const { config } = await import(`${repo}/src/config.js`);
const { arenas } = await import(`${repo}/src/arena.js`);
const { createGame, step, slideDistance } = await import(`${repo}/src/sim.js`);
const idle = { fwd: 0, side: 0, jumpPressed: false, shiftHeld: false, shiftPressed: false, fire: false, reloadPressed: false, meleePressed: false, yaw: 0, pitch: 0 };
const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const flat = { boxes: [box(-80, -1, -80, 80, 0, 80)], ramps: [], playerSpawn: [0, 0, 60], botSpawns: [[0, 0, -60]] };
const speeds = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18];
const names = ["sqrt", "log", "1-exp"], rows = ["entry," + names.join(",")];
const measured = {};
for (const v of speeds) {
  const row = [v];
  for (const curve of [0, 1, 2]) {
    const g = createGame({ ...config, slideCurve: curve, botCount: 0, waveMode: false }, flat), p = g.player;
    for (let i = 0; i < 5; i++) step(g, idle, 1 / 120);
    for (let i = 0; i < 3; i++) step(g, { ...idle, shiftHeld: true }, 1 / 120); // crouch, then enter the slide at speed v
    p.vz = -v;
    step(g, { ...idle, shiftHeld: true, fwd: 1 }, 1 / 120);
    const z0 = p.z;
    for (let i = 0; i < 2000 && p.sliding; i++) { step(g, { ...idle, shiftHeld: true, fwd: 1 }, 1 / 120); g.events.length = 0; }
    row.push((z0 - p.z).toFixed(2));
    (measured[curve] ??= []).push([v, slideDistance({ ...config, slideCurve: curve }, v)]);
  }
  rows.push(row.join(","));
}

console.log(rows.join("\n"));
