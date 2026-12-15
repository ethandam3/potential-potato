// Dash distance variants and mantle-jump variants, measured in the sim.
const repo = new URL("..", import.meta.url).href.replace(/\/$/, ""); // run from anywhere: node bench/variants.mjs
const { config } = await import(`${repo}/src/config.js`);
const { createGame, step } = await import(`${repo}/src/sim.js`);
const idle = { fwd: 0, side: 0, jumpPressed: false, shiftHeld: false, shiftPressed: false, fire: false, reloadPressed: false, meleePressed: false, yaw: 0, pitch: 0 };
const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const flat = { boxes: [box(-80, -1, -80, 80, 0, 80)], ramps: [], playerSpawn: [0, 0, 60], botSpawns: [[0, 0, -60]] };
const tick = (g, inp) => { step(g, { ...idle, ...inp }, 1 / 120); g.events.length = 0; };

console.log("DASH (from a full run): ground dash length, dash-jump length, time to cross a 10 m river with dash + dash-jump");
for (const dashDistance of [5, 6, 8]) {
  const g = createGame({ ...config, dashDistance, botCount: 0, waveMode: false }, flat), p = g.player;
  for (let i = 0; i < 180; i++) tick(g, { fwd: 1 });
  const z0 = p.z;
  tick(g, { fwd: 1, shiftPressed: true });
  while (p.dashT > 0) tick(g, { fwd: 1 });
  const dash = z0 - p.z;
  const g2 = createGame({ ...config, dashDistance, botCount: 0, waveMode: false }, flat), q = g2.player;
  for (let i = 0; i < 180; i++) tick(g2, { fwd: 1 });
  const z1 = q.z;
  tick(g2, { fwd: 1, shiftPressed: true });
  for (let i = 0; i < 12; i++) tick(g2, { fwd: 1 });
  tick(g2, { fwd: 1, jumpPressed: true }); tick(g2, { fwd: 1 });
  while (!q.grounded) tick(g2, { fwd: 1 });
  console.log(`  ${dashDistance} m: dash ${dash.toFixed(1)} m in ${(config.dashTime * 1000).toFixed(0)} ms (${(dashDistance / config.dashTime).toFixed(0)} m/s), dash + dash-jump ${(z1 - q.z).toFixed(1)} m`);
}

console.log("\nMANTLE JUMP (run at a 2 m ledge, jump, mantle, jump at the top): apex above the ledge, distance past the edge when back at ledge height");
const ledge = { boxes: [box(-80, -1, -80, 80, 0, 80), box(-10, 0, -60, 10, 2, -3)], ramps: [], playerSpawn: [0, 0, 20], botSpawns: [[0, 0, -60]] };
const variants = { Pop: { mantleJumpVel: 9, mantleJumpSpeed: 8, mantleJumpKeep: 0 }, Launch: { mantleJumpVel: 6, mantleJumpSpeed: 13, mantleJumpKeep: 0 }, Carry: { mantleJumpVel: 7, mantleJumpSpeed: 4, mantleJumpKeep: 1 } };
for (const [name, v] of Object.entries(variants)) {
  const g = createGame({ ...config, ...v, botCount: 0, waveMode: false }, ledge), p = g.player;
  let apex = 0, landZ = null, fired = false;
  for (let t = 0; t < 900 && landZ === null; t++) {
    const inp = { fwd: 1, jumpPressed: (p.grounded && p.z < -0.4 && p.z > -1.2 && !fired) || (p.mantleT > 0 && p.jumpCue && !fired) };
    tick(g, inp);
    if (g.player.vy >= v.mantleJumpVel * 0.95 && p.y > 1.9) fired = true;
    if (fired) { apex = Math.max(apex, p.y - 2); if (p.grounded && p.y > 1.9) landZ = p.z; }
  }
  console.log(`  ${name.padEnd(6)} ${fired ? `apex +${apex.toFixed(1)} m, lands ${(-3 - landZ).toFixed(1)} m past the edge` : "never fired"}`);
}

console.log("\nLEDGE CHAIN (2 m, 4.5 m, 7 m ledges, 5 m deep each): how high you get with mantle + mantle jump only");
const stairs = { boxes: [box(-80, -1, -80, 80, 0, 80), box(-10, 0, -60, 10, 2, -3), box(-10, 0, -60, 10, 4.5, -8), box(-10, 0, -60, 10, 7, -13)], ramps: [], playerSpawn: [0, 0, 20], botSpawns: [[0, 0, -60]] };
for (const [name, v] of Object.entries(variants)) {
  const g = createGame({ ...config, ...v, botCount: 0, waveMode: false }, stairs), p = g.player;
  let top = 0, jumpedOnce = false;
  for (let t = 0; t < 1200; t++) {
    const first = p.grounded && p.y < 0.1 && p.z < -0.4 && !jumpedOnce;
    if (first) jumpedOnce = true;
    tick(g, { fwd: 1, jumpPressed: first || (p.mantleT > 0 && p.jumpCue) });
    if (p.grounded) top = Math.max(top, p.y);
  }
  console.log(`  ${name.padEnd(6)} reached the ${top} m ledge`);
}
