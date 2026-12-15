// Game-logic cost per frame as bot count grows: npm run bench
// This measures the simulation only (CPU). Drawing cost depends on your GPU: measure that in the
// browser with ?bots=N and read the p95 number in the top-left corner.
import { config } from "../src/config.js";
import { arena } from "../src/arena.js";
import { createGame, step, rayWorld } from "../src/sim.js";

const DT = 1 / 120, TICKS = 1200;
const input = (i) => ({ fwd: 1, side: i % 240 < 120 ? 1 : -1, jumpPressed: i % 90 === 0, shiftHeld: false, shiftPressed: false, fire: true, reloadPressed: false, yaw: i * 0.01, pitch: 0 });

console.log("bots | sim ms per 60 fps frame (2 ticks) | active bullets");
for (const n of [3, 10, 20, 40, 80, 160]) {
  const g = createGame({ ...config, botCount: n, botDamage: 0, waveMode: false }, arena); // the player can't die, so the load stays up
  for (let i = 0; i < 240; i++) { step(g, input(i), DT); g.events.length = 0; } // warm up
  const t0 = performance.now();
  for (let i = 0; i < TICKS; i++) { step(g, input(i), DT); g.events.length = 0; }
  const perTick = (performance.now() - t0) / TICKS;
  console.log(`${String(n).padStart(4)} | ${(perTick * 2).toFixed(3).padStart(8)} ms | ${g.bullets.filter((b) => b.on).length}`);
}

// One hitscan shot is one ray; one projectile costs one ray per tick for its whole flight.
const g = createGame({ ...config, botCount: 0, waveMode: false }, arena);
const N = 100000;
let t0 = performance.now();
for (let i = 0; i < N; i++) rayWorld(g, 0, 1.6, 20, Math.sin(i), 0.1, -Math.cos(i), 200);
const rayUs = ((performance.now() - t0) / N) * 1000;
console.log(`\nray cast: ${rayUs.toFixed(2)} µs · hitscan shot ≈ 1 ray · a projectile flying 1 s ≈ 120 rays (${(rayUs * 120).toFixed(0)} µs)`);
