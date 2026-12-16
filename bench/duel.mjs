// Multiplayer slow-motion models, as a scripted 1v1 on our real movement physics (research only).
// Two players, each its own sim on a flat floor 16 m apart, strafing / jumping / dashing at random and
// shooting like a human: aim at what you saw TAU real seconds ago, extrapolated, plus aim wobble.
// A has the ability for the first ABILITY real seconds; B never does. 600 duels per model.
// node bench/duel.mjs
const repo = new URL("..", import.meta.url).href.replace(/\/$/, "");
const { config } = await import(`${repo}/src/config.js`);
const { arenas } = await import(`${repo}/src/arena.js`);
const { createGame, step } = await import(`${repo}/src/sim.js`);
const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const flat = { boxes: [box(-200, -1, -200, 200, 0, 200)], ramps: [], playerSpawn: [0, 0, 0], botSpawns: [[150, 0, 150]] };
const idle = { fwd: 0, side: 0, jumpPressed: false, crouchHeld: false, crouchPressed: false, dashPressed: false, slowHeld: false, slowPressed: false, fire: false, reloadPressed: false, meleePressed: false, yaw: 0, pitch: 0 };
const DT = 1 / 120, TAU = 0.18, SIGMA = 0.012, HIT_R = 0.45, ABILITY = 2.4, DUELS = 600;
let seed = 1; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

// per model: time scale of A and B while the ability is on, and extras
const models = {
  "baseline (no ability)": {},
  "(a) global slow, activator faster (F.E.A.R.)": { sA: 0.5, sB: 0.25 },
  "(b) line of sight (Max Payne 3), cover 3 m away": { sA: 0.5, sB: 0.25, los: 3 },
  "(c) time bubble on the enemy, 5 m": { sA: 1, sB: 0.25, bubble: 5 },
  "(d) perception only (steadier aim)": { aim: 0.5 },
  "(e) self-haste x2": { sA: 2, sB: 1 },
  "(e') self-haste x1.3": { sA: 1.3, sB: 1 },
  // tuned down toward a fair 55-65% edge
  "(b') line of sight, mild: you 1x, them 0.85x": { sA: 1, sB: 0.85, los: 3 },
  "(b'') line of sight, mild: you 1x, them 0.9x": { sA: 1, sB: 0.9, los: 3 },
  "(e'') self-haste x1.1": { sA: 1.1, sB: 1 },
};
if (process.argv[2]) for (const k of Object.keys(models)) if (!k.includes(process.argv[2]) && !k.startsWith("baseline")) delete models[k]; // node bench/duel.mjs "mild"

function duel(m) {
  const P = [0, 1].map((i) => {
    const g = createGame({ ...config, botCount: 0, waveMode: false }, flat);
    for (let k = 0; k < 3; k++) step(g, idle, DT);
    return { g, ox: i ? 8 : -8, hp: 100, fire: 0, plan: 0, side: 1, hist: [], walked: 0, start: null };
  });
  for (let t = 0; t < 8; t += DT) {
    const on = t < ABILITY;
    const pos = P.map((q) => ({ x: q.g.player.x + q.ox, y: q.g.player.y, z: q.g.player.z }));
    let losBroken = false;
    if (on && m.los) { // B runs for cover; once it has covered m.los metres it is out of sight (and out of the slow)
      const p = P[1].g.player;
      P[1].start ??= { x: p.x, z: p.z };
      losBroken = Math.hypot(p.x - P[1].start.x, p.z - P[1].start.z) >= m.los;
    }
    const inBubble = on && m.bubble && (() => { const p = P[1].g.player; P[1].start ??= { x: p.x, z: p.z }; return Math.hypot(p.x - P[1].start.x, p.z - P[1].start.z) < m.bubble; })();
    const scale = [on && m.sA && !(m.los && losBroken) ? m.sA : 1, on && m.sB && !(m.los && losBroken) && (!m.bubble || inBubble) ? m.sB : 1];
    for (const [i, q] of P.entries()) {
      const s = scale[i], other = pos[1 - i], me = pos[i], p = q.g.player;
      q.plan -= DT * s;
      const inp = { ...idle, yaw: Math.atan2(-(other.x - me.x), -(other.z - me.z)) };
      if (q.plan <= 0) { q.plan = 0.3 + rnd() * 0.5; q.side = rnd() < 0.5 ? -1 : 1; if (p.grounded && rnd() < 0.3) inp.jumpPressed = true; if (p.stamina >= 1 && rnd() < 0.35) inp.dashPressed = true; }
      inp.side = q.side;
      if (i === 1 && m.los && on && !losBroken) { inp.side = 0; inp.fwd = -1; } // B runs straight for cover
      step(q.g, inp, DT * s);
      q.g.events.length = 0;
      q.hist.push({ ...pos[i], vx: p.vx, vy: p.vy, vz: p.vz });
      if (q.hist.length > 60) q.hist.shift();
    }
    for (const [i, q] of P.entries()) {
      if (on && m.los && losBroken) continue; // nobody can shoot through the cover
      q.fire += DT * scale[i];
      if (q.fire < 0.1) continue;
      q.fire -= 0.1;
      const tgt = P[1 - i], seen = tgt.hist[Math.max(0, tgt.hist.length - 1 - Math.round(TAU / DT))], now = tgt.hist.at(-1);
      // what you saw TAU real seconds ago, moved on by the velocity you saw (your brain's lead)
      const ax = seen.x + seen.vx * TAU * scale[1 - i], ay = seen.y + seen.vy * TAU * scale[1 - i], az = seen.z + seen.vz * TAU * scale[1 - i];
      const d = Math.hypot(now.x - pos[i].x, now.z - pos[i].z), wob = SIGMA * d * (i === 0 && on && m.aim ? m.aim : 1);
      const ex = ax + gauss() * wob - now.x, ey = ay + gauss() * wob - now.y, ez = az + gauss() * wob - now.z;
      if (Math.hypot(ex, ez) < HIT_R && Math.abs(ey) < 0.9) tgt.hp -= config.damage;
    }
    if (P[0].hp <= 0 || P[1].hp <= 0) return { winner: P[0].hp > 0 ? 0 : P[1].hp > 0 ? 1 : -1, t };
  }
  return { winner: -1, t: 8 };
}
// how far B gets from where it started, within the ability, at 0.25x (the bubble / cover escape time)
console.log("model                                              A wins  B wins  draw  duel length");
for (const [name, m] of Object.entries(models)) {
  seed = 7;
  let a = 0, b = 0, dr = 0, len = 0;
  for (let k = 0; k < DUELS; k++) { const r = duel(m); if (r.winner === 0) a++; else if (r.winner === 1) b++; else dr++; len += r.t; }
  console.log(`${name.padEnd(50)} ${(100 * a / DUELS).toFixed(0).padStart(4)}%  ${(100 * b / DUELS).toFixed(0).padStart(4)}%  ${(100 * dr / DUELS).toFixed(0).padStart(3)}%  ${(len / DUELS).toFixed(2)} s`);
}

// escape windows: real seconds until a slowed B (0.25x) is 3 m (cover) / 5 m (bubble edge) from where it stood, strafing flat out
for (const dist of [3, 5]) {
  const g = createGame({ ...config, botCount: 0, waveMode: false }, flat), p = g.player;
  for (let k = 0; k < 3; k++) step(g, idle, DT);
  let t = 0;
  for (; t < 10 && Math.hypot(p.x, p.z) < dist; t += DT) { step(g, { ...idle, fwd: 1 }, DT * 0.25); g.events.length = 0; }
  console.log(`escape: a 0.25x-slowed player needs ${t.toFixed(2)} real s to get ${dist} m away`);
}

// disruption: in an 8-player match on Incline, how many of the other 6 bystanders does each model touch?
const boxes = arenas.incline.boxes.filter((b) => b.max[1] - b.min[1] < 60 && b.max[0] - b.min[0] < 150);
const free = (x, z) => !boxes.some((b) => x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2] && b.max[1] > 0.5);
const sight = (p, q) => { // eye to eye, slab test against every box
  const dx = q.x - p.x, dy = 0, dz = q.z - p.z;
  for (const b of boxes) {
    let t0 = 0, t1 = 1, ok = true;
    for (const [o, d, lo, hi] of [[p.x, dx, b.min[0], b.max[0]], [1.6 + p.y, dy, b.min[1], b.max[1]], [p.z, dz, b.min[2], b.max[2]]]) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
      let a = (lo - o) / d, c = (hi - o) / d; if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) { ok = false; break; }
    }
    if (ok) return false;
  }
  return true;
};
seed = 3;
let losHits = 0, bubbleHits = 0, n = 0;
for (let k = 0; k < 4000; k++) {
  const pts = [];
  while (pts.length < 8) { const x = -38 + rnd() * 76, z = -38 + rnd() * 76; if (free(x, z)) pts.push({ x, z, y: 0 }); }
  const [act, foe, ...others] = pts;
  // line of sight chains: anyone who sees an affected player is affected too
  const hit = new Set([0]); let grew = true;
  const all = [act, ...others];
  while (grew) { grew = false; for (let i = 1; i < all.length; i++) if (!hit.has(i) && [...hit].some((j) => sight(all[i], all[j]))) { hit.add(i); grew = true; } }
  losHits += hit.size - 1;
  bubbleHits += others.filter((o) => Math.hypot(o.x - foe.x, o.z - foe.z) < 5).length;
  n += others.length;
}
console.log(`disruption in an 8-player Incline match (share of the 6 bystanders affected): global 100%, line of sight (chained) ${(100 * losHits / n).toFixed(0)}%, bubble ${(100 * bubbleHits / n).toFixed(0)}%, perception / haste 0%`);
