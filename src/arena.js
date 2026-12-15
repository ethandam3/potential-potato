// The graybox arena: solid boxes and ramps. Units are meters; y is up, the floor top is y = 0.
// A ramp sits on the floor and rises along `axis` from h0 at a0 to h1 at a1, spanning b0..b1 across.
const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });

export const arena = {
  boxes: [
    box(-30, -1, -30, 30, 0, 30), // floor
    box(-31, 0, -31, 31, 8, -30), // walls
    box(-31, 0, 30, 31, 8, 31),
    box(-31, 0, -30, -30, 8, 30),
    box(30, 0, -30, 31, 8, 30),
    box(-5, 0, -5, 5, 2, 5),      // center platform (ramp on its east side)
    box(-22, 0, -22, -14, 4, -14), // tall NW platform (ramp from the south)
    box(14, 0, 14, 22, 3, 22),    // SE platform: reachable with a double jump
    box(-16, 0, 14, -8, 3, 20),   // SW platform (long ramp from the west)
    box(-12, 0, 8, -10, 8, 10),   // pillars
    box(10, 0, -10, 12, 8, -8),
    box(-2, 0, 16, 0, 8, 18),
    box(18, 0, -4, 20, 8, -2),
    box(-20, 0, 4, -12, 1.2, 5),  // low cover walls
    box(8, 0, 6, 9, 1.2, 12),
    box(14, 3.4, -24, 24, 4, -16), // floating slab (dash + double jump from the SE ramp side)
  ],
  ramps: [
    { axis: "x", a0: 5, a1: 13, b0: -3, b1: 3, h0: 2, h1: 0 },
    { axis: "z", a0: -14, a1: -4, b0: -22, b1: -18, h0: 4, h1: 0 },
    { axis: "x", a0: -28, a1: -16, b0: 14, b1: 20, h0: 0, h1: 3 },
  ],
  playerSpawn: [4, 0, 24], // clear run ahead toward the center platform
  botSpawns: [[-25, 0, -25], [25, 0, -25], [0, 2, 0], [-25, 0, 25], [25, 3, 18], [-18, 4, -18], [24, 0, 0], [-24, 0, 0]],
};

// Height of a ramp's surface at (x, z), or null when the point is outside its footprint.
export function rampHeight(r, x, z) {
  const a = r.axis === "x" ? x : z, b = r.axis === "x" ? z : x;
  if (a < Math.min(r.a0, r.a1) || a > Math.max(r.a0, r.a1) || b < r.b0 || b > r.b1) return null;
  return r.h0 + ((r.h1 - r.h0) * (a - r.a0)) / (r.a1 - r.a0);
}
