// Wave pressure over time on Incline: a scripted player stands at spawn and kills the nearest robot every
// KILL_EVERY seconds (0.2 s TTK + aiming at the next one). Run 1, god mode: robots alive and shots fired per
// second, wave by wave. Run 2, real damage, 20 seeds: when and on which wave a player who doesn't move dies.
// node bench/pressure.mjs  (writes bench/out/pressure.json)
import fs from "node:fs";
const repo = new URL("..", import.meta.url).href.replace(/\/$/, "");
const { config } = await import(`${repo}/src/config.js`);
const { arenas } = await import(`${repo}/src/arena.js`);
const { createGame, step } = await import(`${repo}/src/sim.js`);
const idle = { fwd: 0, side: 0, jumpPressed: false, crouchHeld: false, crouchPressed: false, dashPressed: false, fire: false, reloadPressed: false, meleePressed: false, yaw: 0, pitch: 0 };
const dt = 1 / 120, KILL_EVERY = 0.55;
function play(over, until) {
  const g = createGame({ ...config, ...over }, arenas.incline), p = g.player, series = [];
  let t = 0, next = KILL_EVERY, shots = 0, sec = 0;
  for (; t < until && !p.dead; t += dt) {
    step(g, idle, dt);
    shots += g.events.filter((e) => e.type === "botShot").length;
    g.events.length = 0;
    if (t >= next) {
      next += KILL_EVERY;
      let best = null, bd = Infinity;
      for (const b of g.bots) if (!b.dead) { const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < bd) { bd = d; best = b; } }
      if (best) { best.dead = true; g.waveKilled++; g.kills++; }
    }
    if (t >= sec + 1) { series.push({ t: sec + 1, wave: g.wave, alive: g.bots.filter((b) => !b.dead).length, shots }); shots = 0; sec++; }
  }
  return { series, diedAt: p.dead ? t : null, wave: g.wave };
}
const god = play({ botDamage: 0, rusherDamage: 0 }, 300);
const deaths = [];
for (let s = 0; s < 20; s++) { const r = play({}, 300); deaths.push({ t: +(r.diedAt ?? 300).toFixed(1), wave: r.wave }); }
fs.mkdirSync(new URL("out/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("out/pressure.json", import.meta.url), JSON.stringify({ god: god.series, deaths }));
const byWave = {};
for (const r of god.series) { const w = (byWave[r.wave] ??= { secs: 0, alive: 0, shots: 0, peak: 0 }); w.secs++; w.alive += r.alive; w.shots += r.shots; w.peak = Math.max(w.peak, r.alive); }
console.log("wave | seconds | mean alive | peak alive | shots/s");
for (const [w, v] of Object.entries(byWave)) console.log(`${w.padStart(4)} | ${String(v.secs).padStart(7)} | ${(v.alive / v.secs).toFixed(1).padStart(10)} | ${String(v.peak).padStart(10)} | ${(v.shots / v.secs).toFixed(1)}`);
const ds = deaths.map((d) => d.t).sort((a, b) => a - b);
console.log(`standing still, real damage: died after ${ds[0]}–${ds[ds.length - 1]} s (median ${ds[10]} s), on waves ${[...new Set(deaths.map((d) => d.wave))].sort((a, b) => a - b).join(", ")}`);
