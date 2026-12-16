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

// ---------- Pittsburgh gray-box candidates (pick one with ?arena=point|incline|furnace) ----------
// Rivers are trenches: a base floor at y = BED with land blocks on top. 2 m deep: jump + double jump
// gets you out even with sloppy timing (3 m needed perfect timing). Mantling (slice 1b) can make them deeper.
const BED = -2;
const walls = (hx, hz, h = 12) => [
  box(-hx - 1, BED, -hz - 1, hx + 1, h, -hz), box(-hx - 1, BED, hz, hx + 1, h, hz + 1),
  box(-hx - 1, BED, -hz, -hx, h, hz), box(hx, BED, -hz, hx + 1, h, hz),
];

// The Point: three rivers meet at a triangle of downtown. Bridges are the chokepoints.
const point = {
  boxes: [
    box(-40, BED - 1, -40, 40, BED, 40), ...walls(40, 40),
    box(-10, BED, -12, 40, 0, 12),  // downtown (the Golden Triangle)
    box(-25, BED, -6, -10, 0, 6),   // ...narrowing to the tip at the confluence
    box(-40, BED, 20, 40, 0, 40),   // North Shore (Allegheny river is z 12..20)
    box(-40, BED, -40, 40, 0, -20), // South Shore (Monongahela river is z -20..-12)
    box(-2, -0.5, 12, 2, 0, 20), box(8, -0.5, 12, 12, 0, 20), box(18, -0.5, 12, 22, 0, 20), // three identical sister bridges
    ...[0, 10, 20].flatMap((x) => [ // a gate-shaped tower mid-span on each: two legs beside the deck and a beam overhead
      box(x - 2.5, BED, 15.5, x - 2, 7, 16.5), box(x + 2, BED, 15.5, x + 2.5, 7, 16.5), box(x - 2.5, 6, 15.5, x + 2.5, 7, 16.5)]),
    box(-18, -0.5, -20, -12, 0, -12), box(-18, 3.5, -20, -12, 4, -12), // double-decker bridge: lower and upper deck
    box(-24, 0, -2, -20, 1.2, 2), box(-22.5, 0, -0.5, -21.5, 9, 0.5), // fountain basin and jet at the tip
    box(24, 0, -8, 32, 14, 0), box(26, 14, -6, 30, 18, -2), // glass castle tower with a spire
    box(4, 0, 2, 10, 6, 8), box(12, 0, -10, 18, 4, -4), box(-6, 0, -9, 0, 3, -4), // downtown blocks
    box(-30, 0, 26, -18, 2, 34), box(10, 0, 26, 30, 1.2, 28), // North Shore plaza and cover
    box(-34, 0, -34, 34, 6, -30),  // South Shore hill shelf
  ],
  ramps: [
    { axis: "z", a0: -30, a1: -20, b0: -18, b1: -12, h0: 6, h1: 4 }, // shelf down to the upper deck
    { axis: "x", a0: -36, a1: -30, b0: 26, b1: 34, h0: 0, h1: 2 },
  ],
  playerSpawn: [28, 0, 6],
  botSpawns: [[-30, 0, 30], [0, 0, 32], [30, 0, 34], [-30, 0, -26], [0, 0, -25], [25, 0, -25], [-15, 4, -16], [-22, 0, 4]],
};

// Mount Washington: a 12 m cliff with two inclines (sliding down one is a launch ramp), city steps, and the river below.
const incline = {
  boxes: [
    box(-40, BED - 1, -40, 40, BED, 40), ...walls(40, 40, 16),
    box(-40, BED, 15, 40, 12, 40),  // the cliff, Grandview overlook on top
    box(-40, BED, -10, 40, 0, 15),  // South Side riverfront
    box(-40, BED, -40, 40, 0, -20), // downtown across the river (z -20..-10)
    box(-4, -0.5, -20, 4, 0, -10), // bridge across
    box(-12, 0, 5, 2, 5, 9),       // city steps landing
    box(-35, 12, 24, -28, 14, 31), box(28, 12, 20, 34, 15, 26), box(-16, 12, 30, -10, 13.2, 31), // overlook cover, off the view line
    box(8, 0, -6, 14, 3, 0), box(-18, 0, 6, -14, 6, 10), box(20, 0, 2, 22, 7, 4), // riverfront buildings (v2: the -18 one moved back by the steps, out of the pillars' boost lane)
    box(-30, 0, -34, -20, 8, -26), box(16, 0, -36, 28, 5, -28), box(-4, 0, -32, 4, 2, -26), // downtown
    // v2 (Dec 2026): a spot built for each move, and sightlines so cliff-top robots can see the fight
    box(-19, 11, 11, -11, 12, 15), box(11, 11, 11, 19, 12, 15), // Grandview balconies, jutting 4 m off the cliff
    box(-39, 0, 3, -31, 2.4, 15), box(-39, 0, 6, -31, 4.8, 15), box(-39, 0, 9, -31, 7.2, 15), box(-39, 0, 12, -31, 9.6, 15), // the Slopes: hillside houses, a mantle-jump staircase up the cliff
    ...[-28, -20, -12, 10, 28].map((x) => box(x - 0.5, 0, -9, x + 0.5, 6, -8)), // promenade pillars: edge-boost corners along the riverbank; a boost throws you diagonally up the riverfront, so keep that lane clear
    box(6, 0, -38, 10, 8, -33), box(12.5, 0, -38, 15.5, 8, -33), // wall-jump alley: two 8 m towers 2.5 m apart (fatigue caps wall jumps near 6.4 m; a mantle takes you onto the roof)
    box(-29, 0, -25, -19, 2, -21), // landing roof for the west-incline launch
    box(18, -0.5, -20, 24, 0, -10), // second bridge
  ],
  ramps: [
    { axis: "z", a0: -5, a1: 15, b0: -26, b1: -22, h0: 0, h1: 12 }, // west incline
    { axis: "z", a0: -5, a1: 15, b0: 22, b1: 26, h0: 0, h1: 12 },   // east incline
    { axis: "z", a0: -5, a1: 5, b0: -10, b1: -6, h0: 0, h1: 5 },    // city steps, flight 1
    { axis: "z", a0: 9, a1: 15, b0: -2, b1: 2, h0: 5, h1: 12 },     // flight 2
  ],
  playerSpawn: [0, 0, -3],
  botSpawns: [[-15, 12, 12.5], [15, 12, 12.5], [6, 12, 17], [8, 8, -35.5], [-34, 0, -23], [36, 0, -36], [-36, 0, -6], [36, 0, 6]], // balconies, cliff edge, alley roof, downtown, riverfront ends
};

// Carrie Furnaces: two blast-furnace towers, catwalks between them, and an ore-bridge crane spanning the yard.
const furnace = {
  boxes: [
    box(-40, -1, -30, 40, 0, 30), ...walls(40, 30, 20),
    box(-16, 0, -4, -8, 22, 4), box(8, 0, -4, 16, 22, 4), // the two furnaces
    box(-22, 0, 6, -18, 16, 10), box(-22, 0, -10, -18, 16, -6), box(18, 0, 6, 22, 16, 10), box(18, 0, -10, 22, 16, -6), // hot stoves
    box(-8, 6, -1, 8, 6.5, 1),     // catwalk between the furnaces
    box(-20, 12, -12, 20, 12.5, -10), // high catwalk
    box(-35, 0, 18, -33, 15, 22), box(33, 0, 18, 35, 15, 22), box(-35, 15, 18, 35, 16, 22), // ore-bridge crane: legs and beam
    box(-6, 0, -24, 6, 4, -16), box(-32, 0, -6, -26, 3, 6), box(22, 0, -28, 27, 2.5, -22), // sheds and ore piles
  ],
  ramps: [
    { axis: "z", a0: -13, a1: -1, b0: -2, b1: 2, h0: 0, h1: 6.5 }, // stairs up to the catwalk between the furnaces
    { axis: "z", a0: -24, a1: 18, b0: 28, b1: 32, h0: 0, h1: 16 }, // long ramp up to the crane beam
    { axis: "x", a0: 20, a1: 34, b0: -14, b1: -10, h0: 12, h1: 0 }, // from the high catwalk back down
  ],
  playerSpawn: [0, 0, 25],
  botSpawns: [[-30, 0, -25], [30, 0, -25], [0, 6.5, 0], [0, 12.5, -11], [-25, 0, 25], [25, 0, 25], [0, 16, 20], [-36, 0, 0]],
};

// The metrics gym (?arena=gym): one lane per move, every piece sized from measured thresholds (test/gym.test.js):
// jump + mantle tops 3.9 m ledges, double jump + mantle 6.1 m; a running jump covers 7.9 m, a dash-jump 11.8 m,
// jump + double 14.2 m, dash-jump + double 23.8 m; standing is 1.8 m tall, crouching and sliding 1.1 m; a plain hop is
// 0.99 s in the air (the L-cancel refund needs 1.2 s). Spawn faces -z.
// Later it becomes the tech range (a sign per move).
export const gym = {
  boxes: [
    box(-60, -1, -110, 60, 0, 40), box(-61, 0, -111, 61, 12, -110), box(-61, 0, 40, 61, 12, 41), box(-61, 0, -110, -60, 12, 40), box(60, 0, -110, 61, 12, 40),
    // 1 mantle: 3.5 m (jump + mantle) and 5.5 m (needs the double jump)
    box(-48, 0, -16, -44, 3.5, -8), box(-42, 0, -16, -38, 5.5, -8),
    // 2 mantle-jump staircase: 2 -> 4.5 -> 7 m
    box(-32, 0, -16, -26, 2, -6), box(-32, 0, -28, -26, 4.5, -16), box(-32, 0, -46, -26, 7, -28), // deep steps: a mantle jump carries ~12 m
    // 3 slide tunnel: a 1.3 m ceiling for 6 m (standing can't, crouch-walking is slow, a slide shoots through)
    box(-20, 0, -14, -19, 3, -8), box(-15, 0, -14, -14, 3, -8), box(-19, 1.3, -14, -15, 3, -8),
    // 4 gap runway at 2 m: gaps of 7 (jump), 11 (dash-jump) and 20 m (dash-jump + double)
    box(-6, 0, -10, 0, 2, 10), box(-6, 0, -30, 0, 2, -17), box(-6, 0, -55, 0, 2, -40), box(-6, 0, -95, 0, 2, -75), // 13-15 m runways: room for a dash
    // 5 wall-jump shaft: two 8 m towers 2.5 m apart (the Incline alley's proven size; fatigue caps a climb near 6.4 m, the rest is a mantle)
    box(6, 0, -16, 10, 8, -11), box(12.5, 0, -16, 15.5, 8, -11),
    // 6 edge-boost pillar, the lane past it kept clear
    box(23.5, 0, -10.5, 24.5, 6, -9.5),
    // 7 drop tower: 14 m (1.4 s of air: dodge dive, L-cancel refund); a ramp up its back
    box(40, 0, -30, 48, 14, -22),
  ],
  ramps: [
    { axis: "z", a0: 13, a1: -22, b0: 40, b1: 48, h0: 0, h1: 14 },
  ],
  playerSpawn: [0, 0, 30],
  botSpawns: [[0, 0, -100]],
};

export const arenas = { graybox: arena, point, incline, furnace, gym };

// Height of a ramp's surface at (x, z), or null when the point is outside its footprint.
export function rampHeight(r, x, z) {
  const a = r.axis === "x" ? x : z, b = r.axis === "x" ? z : x;
  if (a < Math.min(r.a0, r.a1) || a > Math.max(r.a0, r.a1) || b < r.b0 || b > r.b1) return null;
  return r.h0 + ((r.h1 - r.h0) * (a - r.a0)) / (r.a1 - r.a0);
}
