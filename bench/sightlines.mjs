// What share of each region can a robot at each spawn see (its eye to your chest)? Slab test against every box.
// node bench/sightlines.mjs [arena=incline] [path/to/arena.js]   (pass an old arena.js to compare layouts)
const name = process.argv[2] ?? "incline";
const file = process.argv[3] ? new URL(process.argv[3], `file://${process.cwd()}/`).href : new URL("../src/arena.js", import.meta.url).href;
const { arenas } = await import(file);
const A = arenas[name], boxes = A.boxes.filter((b) => b.max[0] - b.min[0] < 150); // skip the base floor
const blocked = (p, q) => {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  for (const b of boxes) {
    let t0 = 0, t1 = 1, hit = true;
    for (let k = 0; k < 3 && hit; k++) {
      if (Math.abs(d[k]) < 1e-9) { hit = p[k] >= b.min[k] && p[k] <= b.max[k]; continue; }
      let a = (b.min[k] - p[k]) / d[k], c = (b.max[k] - p[k]) / d[k];
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c); hit = t0 <= t1;
    }
    if (hit && t1 > 1e-3 && t0 < 1 - 1e-3) return true;
  }
  return false;
};
const top = (x, z) => A.boxes.reduce((y, b) => (x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2] ? Math.max(y, b.max[1]) : y), -3);
const regions = name === "incline"
  ? { "cliff top": [15.5, 38], riverfront: [-9, 14], river: [-19, -11], downtown: [-38, -21] }
  : { all: [-38, 38] };
console.log("spawn".padEnd(20) + Object.keys(regions).map((r) => r.padStart(12)).join(""));
for (const s of A.botSpawns) {
  const eye = [s[0], s[1] + 1.6, s[2]];
  const cells = Object.values(regions).map(([z0, z1]) => {
    let v = 0, n = 0;
    for (let x = -38; x <= 38; x += 2) for (let z = z0; z <= z1; z += 2) {
      const y = top(x, z);
      if (y > 1 && z > -10 && z < 15 && name === "incline") continue; // skip rooftops of riverfront buildings: you're on the ground there
      n++;
      if (!blocked(eye, [x, y + 1.1, z])) v++;
    }
    return `${Math.round((100 * v) / n)}%`.padStart(12);
  });
  console.log(`(${s.join(", ")})`.padEnd(20) + cells.join(""));
}
