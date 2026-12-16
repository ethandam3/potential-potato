// Air dodge traces: from heights 0.5-12 m and sideways speeds 0-16 m/s, holding W, you press C once (tap) or
// hold it. Per case: descent angle right after the dodge, time and distance to touchdown, speed at touchdown,
// whether you're sliding just after landing, and how far the slide carries. Paths go to bench/out/dodge_<name>.json
// for plotting. node bench/dodge_trace.mjs [preset name ...]   (no names: the current config)
const repo = new URL("..", import.meta.url).href.replace(/\/$/, "");
const { config, presets } = await import(`${repo}/src/config.js`);
const { createGame, step } = await import(`${repo}/src/sim.js`);
const { writeFileSync, mkdirSync } = await import("node:fs");
const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const flat = { boxes: [box(-200, -1, -200, 200, 0, 200)], ramps: [], playerSpawn: [0, 0, 150], botSpawns: [[190, 0, -190]] };
const idle = { fwd: 0, side: 0, jumpPressed: false, crouchHeld: false, crouchPressed: false, dashPressed: false, fire: false, reloadPressed: false, meleePressed: false, yaw: 0, pitch: 0 };
const dt = 1 / 120, HEIGHTS = [0.5, 1, 2, 4, 6, 8, 12], SPEEDS = [0, 6, 10, 16];

export function trace(cfg, h, v, hold) {
  const g = createGame({ ...cfg, botCount: 0, waveMode: false }, flat), p = g.player;
  step(g, idle, dt);
  Object.assign(p, { y: h, vy: 0, vx: 0, vz: -v, grounded: false, coyote: 0, stamina: 3 }); // yaw 0: forward is -z
  const path = [], z0 = p.z;
  let angle = null, land = null, slideEnd = null, dodged = false;
  for (let i = 0; i < 6 * 120; i++) {
    const first = i === 0;
    step(g, { ...idle, fwd: 1, crouchPressed: first, crouchHeld: first || hold }, dt);
    if (first) { dodged = g.events.some((e) => e.type === "airDodge"); angle = Math.atan2(-p.vy, Math.hypot(p.vx, p.vz)) * 180 / Math.PI; }
    g.events.length = 0;
    path.push([+(z0 - p.z).toFixed(3), +p.y.toFixed(3)]);
    if (!land && p.grounded) land = { t: i * dt, d: z0 - p.z, hs: Math.hypot(p.vx, p.vz), i };
    if (land && i === land.i + 12) land.sliding = p.sliding; // 0.1 s after touchdown
    if (land && !slideEnd && i > land.i && !p.sliding) { slideEnd = z0 - p.z; if (i > land.i + 240) break; }
    if (land && i > land.i + 240) break;
  }
  return { h, v, hold, dodged, angle, land, slide: land?.sliding ? slideEnd - land.d : 0, path };
}

if (import.meta.url === `file://${process.argv[1]}`) {
const runs = process.argv.slice(2).length ? process.argv.slice(2) : ["current"];
mkdirSync(new URL("out", import.meta.url), { recursive: true });
for (const name of runs) {
  const cfg = { ...config, ...(presets[name] ?? {}) }, all = [];
  console.log(`\n${name}:   h m | speed | C   | dodged | angle° | lands in s at m | touchdown m/s | sliding | slide m`);
  for (const hold of [false, true]) for (const h of HEIGHTS) for (const v of SPEEDS) {
    const r = trace(cfg, h, v, hold); all.push(r);
    console.log(`${String(h).padStart(14)} | ${String(v).padStart(5)} | ${hold ? "hold" : "tap "} | ${r.dodged ? "yes   " : "NO    "} | ${r.angle.toFixed(0).padStart(6)} | ${r.land.t.toFixed(2)} s ${r.land.d.toFixed(1).padStart(5)} m | ${r.land.hs.toFixed(1).padStart(13)} | ${r.land.sliding ? "yes    " : "no     "} | ${r.slide.toFixed(1)}`);
  }
  const s = all.filter((r) => r.dodged);
  console.log(`  → slides on landing: tap ${s.filter((r) => !r.hold && r.land.sliding).length}/${s.filter((r) => !r.hold).length}, hold ${s.filter((r) => r.hold && r.land.sliding).length}/${s.filter((r) => r.hold).length}`);
  writeFileSync(new URL(`out/dodge_${name.replace(/\W+/g, "_")}.json`, import.meta.url), JSON.stringify(all));
}
}
