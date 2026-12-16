// The metrics gym (?arena=gym): each piece is cleared by its move and not by the move one step weaker.
import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../src/config.js";
import { gym } from "../src/arena.js";
import { createGame, step } from "../src/sim.js";

const DT = 1 / 120;
const idle = { fwd: 0, side: 0, jumpPressed: false, crouchHeld: false, crouchPressed: false, dashPressed: false, slowHeld: false, slowPressed: false, fire: false, reloadPressed: false, meleePressed: false, yaw: 0, pitch: 0 };
// run a policy until done(p) or the time runs out; returns seconds taken (Infinity if never done)
function play(at, policy, done, seconds = 8, over = {}) {
  const g = createGame({ ...config, botCount: 0, waveMode: false, ...over }, gym), p = g.player;
  Object.assign(p, at);
  const s = {};
  for (let t = 0; t < seconds * 120; t++) {
    const inp = { ...idle, fwd: 1 };
    policy(p, inp, s, t);
    step(g, inp, DT);
    s.events = g.events.map((e) => e.type);
    g.events.length = 0;
    if (done(p)) return t * DT;
  }
  return Infinity;
}
const on = (y) => (p) => p.grounded && Math.abs(p.y - y) < 0.05;

test("gym 1 · mantle: a jump tops the 3.5 m ledge but not the 5.5 m one; a double jump tops 5.5 m", () => {
  const stood = (x, double) => { let top = 0; play({ x, z: -2, vz: -config.runSpeed }, (p, inp, s) => {
    if (p.grounded && p.z < -4.5 && !s.j) inp.jumpPressed = s.j = true;
    else if (double && s.j && !p.grounded && p.vy < 0 && p.airJumps > 0) inp.jumpPressed = true;
    if (p.grounded) top = Math.max(top, p.y); }, () => false, 2.5); return top; };
  assert.equal(stood(-46, false), 3.5, "a jump didn't top the 3.5 m ledge");
  assert.equal(stood(-40, false), 0, "a jump topped the 5.5 m ledge");
  assert.equal(stood(-40, true), 5.5, "a double jump didn't top the 5.5 m ledge");
});

test("gym 2 · staircase: mantle jumps climb 2 → 4.5 → 7 m faster than plain jumps", () => {
  const climb = (mj) => play({ x: -29, z: -2, vz: -config.runSpeed }, (p, inp, s, t) => {
    inp.jumpPressed = mj ? (p.grounded && p.y < 0.1 && p.z < -3.5) || (p.mantleT > 0 && p.jumpCue && p.y < 6) : p.grounded && t % 30 === 0; // no launch off the top step
  }, on(7));
  const fast = climb(true), plain = climb(false);
  assert.ok(fast < plain - 0.2, `mantle jumps ${fast.toFixed(2)} s vs plain ${plain.toFixed(2)} s`);
});

test("gym 3 · slide tunnel: standing can't get under the 1.3 m ceiling; a slide beats crouch-walking through", () => {
  const out = (p) => p.z < -14.5;
  const walk = play({ x: -17, z: 0 }, () => {}, out, 4);
  const crouch = play({ x: -17, z: 0 }, (p, inp) => { inp.crouchHeld = true; }, out, 6);
  const slide = play({ x: -17, z: 0 }, (p, inp, s, t) => {
    if (t === 2) inp.dashPressed = true;
    if (p.z < -4 && !s.c) inp.crouchPressed = s.c = true; // cancel the dash into a slide just before the ceiling
    inp.crouchHeld = !!s.c;
  }, out, 6);
  assert.equal(walk, Infinity, "walked under a 1.3 m ceiling");
  assert.ok(slide < crouch / 2, `slide ${slide.toFixed(2)} s vs crouch-walk ${crouch.toFixed(2)} s`);
});

// the 2 m runway: gaps 7 m (edge z -10), 10 m (edge -30), 20 m (edge -55)
function lands(edge, land, how) {
  let landedOn = null, mantled = false;
  play({ x: -3, y: 2, z: edge + 11, vz: -config.runSpeed }, (p, inp, s) => {
    if (how.dash && !s.d && p.z < edge + 6.5) inp.dashPressed = s.d = true;
    if (how.jump !== false && !s.j && p.grounded && p.z < edge + 0.4) inp.jumpPressed = s.j = true;
    else if (how.double && s.j && !s.dj && !p.grounded && p.vy < 0) inp.jumpPressed = s.dj = true;
    if (s.events?.includes("mantle")) mantled = true;
  }, (p) => { if (p.grounded && p.z < edge - 0.5) { landedOn = p.y > 1.9 ? "platform" : "floor"; return true; } return false; }, 6);
  return landedOn === "platform" && mantled ? "mantle save" : landedOn; // near misses get caught by the auto-mantle (generous windows)
}

test("gym 4 · gaps: jump clears 7 m, dash-jump 10 m, dash-jump + double 20 m; the move below falls short (or needs a mantle save)", () => {
  const short = (r) => r === "floor" || r === "mantle save";
  assert.ok(short(lands(-10, -17, { jump: false })), "ran across 7 m");
  assert.equal(lands(-10, -17, {}), "platform", "jump didn't clear 7 m");
  assert.ok(short(lands(-30, -40, {})), "plain jump cleared 10 m clean");
  assert.equal(lands(-30, -40, { dash: true }), "platform", "dash-jump didn't clear 10 m");
  assert.ok(short(lands(-55, -75, { dash: true })), "dash-jump cleared 20 m clean");
  assert.ok(short(lands(-55, -75, { double: true })), "jump + double cleared 20 m clean");
  assert.equal(lands(-55, -75, { dash: true, double: true }), "platform", "dash-jump + double didn't clear 20 m");
});

test("gym 5 · wall-jump shaft: alternating wall jumps reach the 8 m roof; jump + double jump doesn't", () => {
  const climb = (wallJumps) => {
    let face = 1;
    return play({ x: 11.25, z: -13.5 }, (p, inp, s, t) => {
      if (s.events?.includes("wallJump")) face = -face;
      inp.yaw = face > 0 ? -Math.PI / 2 : Math.PI / 2;
      if (t === 5) inp.jumpPressed = true;
      else if (wallJumps && !p.grounded && p.vy < 1.5 && p.mantleT <= 0) inp.jumpPressed = true;
      else if (!wallJumps && !p.grounded && p.vy < 0 && p.airJumps > 0) inp.jumpPressed = true;
    }, (p) => p.grounded && p.y > 7.5, 8, wallJumps ? {} : { wallJumpUpMax: 0, wallJumpUpMin: 0, wallJumpOutMin: 0, wallJumpOutMax: 0 });
  };
  assert.ok(climb(true) < 8, "wall jumps didn't reach the roof");
  assert.equal(climb(false), Infinity, "jump + double jump reached the roof");
});

test("gym 6 · edge-boost pillar: a wall jump just past its corner throws you faster than one off its face", () => {
  const boost = (z) => { const g = createGame({ ...config, botCount: 0, waveMode: false }, gym), p = g.player;
    Object.assign(p, { x: 24.5 + p.r + 0.05, y: 1.5, z, vx: 0, vy: 0, vz: -10, grounded: false, coyote: 0 });
    step(g, { ...idle, fwd: 1, jumpPressed: true }, DT); return Math.hypot(p.vx, p.vz); };
  const edge = boost(-10.5 - 0.4), face = boost(-10);
  assert.ok(edge > face + 3, `edge ${edge.toFixed(1)} vs face ${face.toFixed(1)} m/s`);
});

test("gym 7 · drop tower: running off the 14 m top is a big fall (>1.2 s in the air, so an L-cancel refunds)", () => {
  let air = 0;
  play({ x: 44, z: 20 }, (p) => { if (p.grounded) air = 0; if (!p.grounded) air += DT; }, (p) => p.grounded && p.z < -30.5, 16);
  assert.ok(air > config.lCancelRefundAir, `${air.toFixed(2)} s in the air`);
});
