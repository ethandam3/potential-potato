// Stamina economy with perfect L-cancels. Expert loops on flat ground for 30 s, starting at full stamina; each
// spends stamina whenever it can. Reports how often each loop can spend (dashes, dodges, slow-mo) and the
// stamina left, per L-cancel refund preset. A loop is "infinite" if it spends far more than regen alone allows
// and ends near full. node bench/stamina.mjs
const repo = new URL("..", import.meta.url).href.replace(/\/$/, "");
const { config, presets } = await import(`${repo}/src/config.js`);
const { createGame, step } = await import(`${repo}/src/sim.js`);
const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const flat = { boxes: [box(-2000, -1, -2000, 2000, 0, 2000)], ramps: [], playerSpawn: [0, 0, 1500], botSpawns: [[1900, 0, -1900]] };
const idle = { fwd: 0, side: 0, jumpPressed: false, crouchHeld: false, crouchPressed: false, dashPressed: false, slowHeld: false, slowPressed: false, fire: false, reloadPressed: false, meleePressed: false, yaw: 0, pitch: 0 };
const dt = 1 / 120, T = 30;

// perfect L-cancel: press C when touchdown is ~0.05 s away (flat ground at y = 0)
const landingSoon = (p, G) => !p.grounded && p.vy < 0 && (p.vy + Math.sqrt(p.vy * p.vy + 2 * G * p.y)) / G < 0.05;

const loops = {
  "bunny hop (no spending)": (p, inp) => { inp.jumpPressed = p.grounded; },
  "hop + dash whenever ≥1 pip": (p, inp) => { inp.jumpPressed = p.grounded; inp.dashPressed = !p.grounded && p.vy < 0 && p.stamina >= 1 && p.dashReady; },
  "hop + dodge every jump": (p, inp, g) => { inp.jumpPressed = p.grounded; if (!p.grounded && p.vy < 0 && p.y > 0.6 && p.dodgeReady) inp.crouchPressed = inp.crouchHeld = true; },
  "hop + double jump + dodge": (p, inp) => { inp.jumpPressed = p.grounded || (!p.grounded && p.vy < 1 && p.airJumps > 0 && p.stamina >= 1); if (!p.grounded && p.airJumps === 0 && p.vy < -2 && p.y > 1 && p.dodgeReady) inp.crouchPressed = inp.crouchHeld = true; },
  "hop + slow-mo every jump": (p, inp) => { inp.jumpPressed = p.grounded; inp.slowPressed = inp.slowHeld = !p.grounded && p.y > 0.3; },
};

console.log(`regen alone: ${(1 / config.staminaRegen).toFixed(2)} pips/s\n`);
console.log("loop".padEnd(30) + "preset".padEnd(22) + "L-cancels  refunds  spends/10 s   slow-mo s/10 s   stamina at end");
for (const [name, policy] of Object.entries(loops)) {
  for (const pre of ["Refund none", "Refund flat ½", "Refund ½ every 2 s", "Refund ½ big falls"]) {
    const g = createGame({ ...config, ...presets[pre], botCount: 0, waveMode: false }, flat), p = g.player;
    step(g, idle, dt);
    p.vz = -config.runSpeed;
    let lc = 0, refunds = 0, spends = 0, slow = 0;
    for (let t = 0; t < T; t += dt) {
      const inp = { ...idle, fwd: 1 };
      policy(p, inp, g);
      if (landingSoon(p, config.gravity)) inp.crouchPressed = true;
      step(g, inp, dt);
      for (const e of g.events) {
        if (e.type === "lCancel") { lc++; if (e.refund) refunds++; }
        if (e.type === "dash" || e.type === "airDodge" || e.type === "doubleJump") spends++;
      }
      if (p.bt) slow += dt;
      g.events.length = 0;
    }
    console.log(name.padEnd(30) + pre.padEnd(22) + `${String(lc).padStart(9)}  ${String(refunds).padStart(7)}  ${(spends / 3).toFixed(1).padStart(11)}   ${(slow / 3).toFixed(1).padStart(14)}   ${p.stamina.toFixed(2).padStart(14)}`);
  }
  console.log("");
}
