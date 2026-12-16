# potential-potato

Browser 3D low-poly roguelite arena shooter set in an over-the-top, exaggerated Pittsburgh: first-person, single-player vs rogue robots, low gravity, fast movement (bunny hop, slide, double jump, air-dash). Inspired by Deadlock's movement and Risk of Rain's roguelite loop. Feels like a good .io game: instant to start, smooth to play, "one more run".

## Skill routine (follow without being asked)
- New feature or vague idea: suggest /sharpen, then /grill-me
- Feel decisions (movement, gun, camera): prototype 2-3 variants with tuning values and let me pick by playing
- Build in thin slices; one test per slice for deterministic logic (movement, damage, waves); no tests for visuals
- After any feature: run the project's verify-* skill once it exists and show evidence (make it with /create-verification-skill when slice 2 is playable)
- Before a commit I'll share: /deslop, then /review (skip deslop on throwaway prototype code)
- Stuck on a bug: find the root cause first, don't retry blindly
- After a playtest: /grill-me on my notes

## Decisions (from /grill-me, Dec 2026)
- First-person. Single-player only, no multiplayer plans. Desktop keyboard + mouse only (pointer lock).
- Moves: run, jump, double jump, air-dash, slide, Quake-style bunny hop (air-strafing builds speed, soft speed cap).
- Controls: WASD, Space jump / double jump / **wall jump** (in the air next to a wall it wall-jumps first and saves the double jump), **Shift = dash only** (6 m burst, ground and air; with no direction held it goes forward; air dashes follow your aim, so aiming down slams you), **C = crouch / slide / dodge / L-cancel** (hold: crouch standing still; slide out of a dash or a fast landing; C + tap W slides; one C press during a ground dash cancels it into a slide; in the air, a press well above the ground is an **air dodge** and a press just as you land is an **L-cancel**). Never Ctrl (Ctrl+W closes the tab). Mouse aim + left-click fire, right-click melee, R reload/restart, T tuning panel.
- One auto rifle (hitscan). Bots fire visible projectiles you can dodge.
- One medium graybox arena with ramps, platforms, pillars. Art style and palette only after movement feels right.
- 100 HP, no regen, instant restart.
- Hosted on GitHub Pages from this repo (main branch, root).

## Direction (from /grill-me, Dec 2026)
- Hook: **bullet time**, slow motion on demand while airborne.
- Setting: an over-the-top, larger-than-life Pittsburgh. Real geography, exaggerated scale, parody names (never real team logos or brands).
- Run: **endless, with a bit of despair** (Dec 2026): waves never stop, get bigger and harder, and nothing tells you how far in you are while you play: no wave counter or bar, just a red edge pulse and a low thump when the next horde comes. The **death screen** is the only place progress shows: wave reached, a bar for how close you were to clearing it, best wave (saved locally). (Earlier plan, shelved: 10 waves, bosses at 5 and 10, endless after a win.)
- Between runs: **light unlocks only** (new starting guns, new upgrade types to find), never raw stat boosts.
- Score: style score (kills × speed multiplier, bonus for air and slide kills), best runs saved locally; online leaderboard later.
- **Progress bars** only after death (see Run).
- Movement, Deadlock-style (researched Dec 2026 from the Deadlock wiki and guides; their numbers: dash 10 m ground / 8 m air, most heroes 3 stamina, ~4.5 s per bar, dash-jump = jump while the stamina bar is blue, 2 stamina; slides, mantles and wall jumps free). Ours: 3 pips at 3 s each; dash, air-dash, double jump 1 pip; dash-jump 2; slides, mantles, mantle jumps free; **generous windows** with the blue stamina cue. In: dash, dash-jump, dash-slide, slide-hop, down-dash, crouch, mantle, mantle slide, mantle jump, wall jump, wall slide, edge boost. Skipped: heavy-melee cancel, ziplines. Wall jumps copy Deadlock: first one before landing free, then 0.5 pip each; 1.25 s fatigue makes a repeat half as strong; holding toward the wall goes up, away goes out. **Air C** (Dec 2026, Ethan's call: one C, no double-tap; Deadlock uses a crouch double-tap for its ½-bar down dash because a single press would clash with slide storage, and our timing split solves the same clash): the **air dodge** costs ½ pip, once per airtime, cuts 40% of your sideways speed and drops you at 10 m/s; the **L-cancel** (from Melee) is C pressed 0.1 s before to 0.05 s after touchdown and gives a landing slide +1.5 m/s with a white pip flash and a tick. Holding C through a jump never dodges, so slide-hops are safe. Purple shooters lead you 60% (`botLead`), so straight-line dashing gets punished. **Air melee speed boost is a feature** (each melee lunge adds speed in the air, where there's no friction): found by Ethan, kept on purpose, pinned by a test. Each character gets a **unique stamina bar**; build **one character** first.
- **Edge boost emerges, it isn't scripted** (Dec 2026). Deadlock's comes from its wall detection: the wall jump pushes along the normal from the closest point on the wall to your capsule, so jumping late past a vertical edge swings that normal toward where you're heading, and the push is added to your speed. Ours does the same (`findWall` closest point, `wallJump` adds the push); there is no corner rule anywhere. It's hidden tech: the same dust puff and scuff as any wall jump.
- **Demo first, gameplay first.** We're building a playable demo, not the full game: one arena (Incline), endless swarm waves, Deadlock-style movement, bullet time, wall jump. No bosses, upgrades, unlocks, score or art until the demo plays well.
- Someday idea, **not the plan**: a 3D metroidvania where you unlock movement abilities. Don't let it steer the demo.
- Art (after the demo): bright anime look like Ethan's reference, an anime open-world city: cel-shaded characters, detailed buildings, saturated blue sky, bloom. Low/High quality presets. Sharpened plan: WebGPU renderer (WebGL 2 fallback), toon ramp + outlines + rim + bloom + grade as T-panel toggles with frame cost; prototype screen-space GI vs voxel GI vs cheap fake (AO + sky/ground bounce) with 40 dummies, then recommend.
- Platform: **browser first** to prove the fun, then decide on a Roblox port (a rewrite in Luau; only the design transfers). If Roblox: monetize with cosmetics and game passes only, no pay-to-win or gambling-style paid random items (check Roblox's current rules first).

## Pittsburgh setting (research, Dec 2026)
- Geography: the Allegheny and Monongahela meet at the Point to form the Ohio; hills, 2 working inclines (17+ historically), 700-800 public staircases (most of any US city), hundreds of bridges incl. the three identical yellow "Three Sisters", the Fort Pitt Tunnel opening straight onto a skyline view, Carrie Blast Furnaces ruins (Rankin).
- Robots: "Robotics Row" (Strip District to Lawrenceville, CMU's NREC), and a Pittsburgh company landing robots on the Moon. Story hook: a lunar-robotics lab's moon-gravity core overloads, the city drops to moon gravity and every robot on Robotics Row goes rogue.
- Flavor for parody: Pittsburghese (yinz, n'at, dahntahn), fries-in-the-sandwich, pierogies (a "mascot race" boss), official city colors black and gold (art palette lead: black/gold + rust + steel blue).
- Gray-box arenas (`?arena=`): **incline** (Mount Washington: 12 m cliff, two incline launch ramps, city steps, river below), **point** (rivers as 2 m trenches, Three Sisters gate bridges, double-decker bridge, fountain, glass-castle tower), **furnace** (two 22 m furnaces, catwalks, a crane beam runway). Measured: sliding down an incline hits 16 m/s and the jump at the bottom clears the river (lands 20 m out); all ramps and catwalks reachable; rivers climbable with jump + double jump.

## Measurements behind the tech choices (slice 1)
- Custom kinematic controller over Rapier: Rapier 0.21 adds 1.66 MB gzipped (three.js is 190 KB, game code 11 KB), and its character controller would still need our own bhop/air-strafe code. Revisit only for physics props (crates, ragdolls).
- Game logic cost (npm run bench): 0.06 ms per frame at 3 bots, 0.39 ms at 80, 0.75 ms at 160, against a 16.7 ms budget. Rendering is the limit: measure on a real GPU with ?bots=N and the p95 readout (top left).
- Hitscan vs projectile: both cheap (one ray ≈ 1.2 µs). Player hitscan for responsiveness; bot projectiles so movement can dodge them. Confirm by feel.

## How it's built
- `index.html`: HUD and overlays; import map points `three` at `vendor/three.min.js` (three r187, bundled locally: no CDN, no build step).
- `src/config.js`: every feel value + gravity presets (Moon / Floaty / Snappy). The T panel edits it live; "Copy values" exports changes to paste back here.
- `src/arena.js`: boxes and ramps (meters, y up, floor top at y = 0).
- `src/sim.js`: all game rules, no DOM or three.js. Fixed 120 Hz steps. Emits `g.events` for the renderer.
- `src/main.js`: input, fixed-timestep loop with interpolation, rendering, hit feedback, HUD, tuning panel.
- `test/sim.test.js`: movement and combat mechanics (`npm test`). `bench/bench.js`: logic cost vs bot count (`npm run bench`).
- Waves (`waveMode`, on by default): `stepWaves` in sim.js trickles each wave in from the farthest spawns; endless waves of 6, 10, 14…, at most `swarmMax` 40 alive (the rest wait for room). Rushers get 4% faster per wave (up to +60%), and shooters go from every 4th dummy toward every 2nd. Dummies: **rushers** (orange, run at you, contact damage, `stepRusher`) and **shooters** (purple, strafe and fire dodgeable bullets). Dead bots are reused for the next spawn.
- Movement (sim.js `stepPlayer`): stamina pips, dash (`dashT`, `endDash`), dash-jump window (`jumpCue`, also the mantle-jump window; the HUD turns the pips blue), slide length from entry speed (`slideDistance`, `startSlide`: a per-slide deceleration so it stops at that distance on flat ground; downhill it keeps accelerating), crouch (`CROUCH_H` hitbox), mantle jump (`stepMantle`). A dash's burst speed never carries into a mantle, double jump or dash-jump; only its exit speed does.
- Presets in the T panel compare variants: dash 5/6/8 m, slide curve sqrt/log/1-exp, mantle jump Pop/Launch/Carry. Measure with `node bench/variants.mjs` and `node bench/slide_curves.mjs`.
- URL flags: `?bots=N` turns waves off and spawns a fixed N shooters (performance measuring); the default arena is Incline; `?arena=point|incline|furnace` picks a Pittsburgh gray-box; `?test` plays without pointer lock (automated checks); `window.__game` exposes state.
- Collision: boxes and ramps; bodies step up lips up to 0.6 m (ramp tops onto platforms). Keep ramp tops level with the platform they lead to. Axes resolve x then z; when you clip a box corner in one tick, the face you touched last is the one you hit (`enteredLater`). Before that fix 0.6% of corner hits resolved on the wrong face. Kept on purpose, our own engine accident: falling onto a lip ≤ 0.6 m below your feet catches you on top of it (like Source's edgebug).
- `node bench/pressure.mjs`: wave pressure (alive, shots/s per wave) and time-to-death standing still.
- Air C (sim.js `timeToLand`, `airDodge`, `lCancel`; touchdown bookkeeping after `moveBody` in `stepPlayer`). T-panel presets Dodge brake / slam / both, L-cancel +1 / +1.5 / +3. Measure with `node bench/airdodge.mjs`.
- HUD stamina pips: an SVG of arcs around the crosshair (`buildPips` in main.js), `hudPips` 0 arc under it / 1 ring / 2 side brackets (presets Pips arc / ring / brackets). `pipStyle` 1 (default): each pip fills from the end nearest pip 1, so a refill grows the bar's way; the refilling pip is thin and dim until usable, then pops (0.25 s glow). `pipFailBlink`: the tracks shake red when a move fails for lack of stamina (sim event `noStamina`). Presets Pips classic / charge / charge + blink. The blue cue and the L-cancel flash change thickness and brightness, not just colour. Steady state writes nothing to the DOM. (Filmstrip check, Dec 2026: the first version filled backwards on the arc and right bracket, and a charging pip looked usable.)
- Walls (sim.js `findWall`, `wallJump`, wall slide in `stepPlayer`): `wallDetect` 0 ray along velocity, 1 summed ray fan, 2 closest point (default). T-panel presets Wall ray / fan / closest. Measure with `node bench/edgeboost.mjs` (heatmap data in bench/out/).

## Run
`python3 -m http.server 8000` then http://localhost:8000 (or `npm run serve`). Tests: `npm test` (Node 20+).

## Demo plan (current)
1. Swarm waves + wave progress bar + win screen on Incline: done (Dec 2026).
2. Melee + mantle + mantle slide: done (Dec 2026). Melee = lunge + cone swipe, knockback + stagger + 20 dmg (2 hits kill a rusher). Mantle is automatic (airborne + holding W into a ledge 0.6-2.2 m up); hold Shift as you top out to mantle-slide at 11+ m/s. Chosen over press-jump-to-mantle after a scripted run over Incline ledges: same times on 1.2-3 m ledges, but press-jump failed the 5 m block (double jump then mantle) because the jump was already spent. `mantleNeedsJump: 1` in the T panel to try it anyway.
3. Movement rework + endless waves: done (Dec 2026). Measured choices: **dash 6 m** in 0.2 s (5/6/8 m all clear the 10 m river with a dash-jump: 14.6/15.2/16.2 m; 8 m at 40 m/s reads as a teleport); **slide curve log** (crouch slide 3 m, full run 8 m, bhop speed 9.5 m vs 10.3 sqrt: least runaway at speed, strongest short-run slide); **mantle jump Carry** (keeps your speed +4, 7 m/s up: lands 12 m past a 2 m ledge and chains a 2 → 4.5 → 7 m ledge staircase; Pop stalls at 4.5 m). Scripted Incline route spawn → 2 m downtown block: 3.08 s before, 1.74 s after. Incline launch still clears the river (17.6 m/s).
4. Wall jump, wall slide, edge boost: done (Dec 2026). Measured at 10 m/s running along a wall (bench/edgeboost.mjs): closest point gives +1.7 m/s off a flat wall and up to +7 m/s jumping 0.5 m past an edge, the later the better (a ~0.5 m, ~6-tick window; Deadlock's is 1-2 ticks). The fan's √2 corner push only appears in one 10 cm strip (a coin flip) and pushes against you at some angles (−3 m/s). The ray never finds a wall you run alongside. So **closest point** is the default. Incline riverfront building corner: 6.3 m from it 0.45 s later with an edge boost vs 3.7 m without. Wall-jumping up a 60 m wall tops out under 8 m (fatigue + stamina). Wall slide caps the fall at 3 m/s.
5. Air C + crosshair pips: done (Dec 2026). bench/airdodge.mjs: you air-dash sideways, a perfect-lead shooter (it runs our physics forward, so doing nothing gets hit 100%) fires once the dash ends, and you react at a random moment in the bullet's flight; 1000 trials each. Falling off a 6 m roof: let go of the key 73% hit, double jump (1 pip) 22%, dodge brake 27%, **dodge both 25.5%** (every reaction in the first half of the flight escapes), slam 80%. A short hop: let go 28% (ground friction does it), brake 28%, both 34%, slam 47%. Pure slam is worst: dropping doesn't clear a shot aimed at your chest. **Both** is the default: best in the air and the only one that still slides you out on landing.
6. Design audit (Dec 2026, `node bench/pressure.mjs`): waves 1-3 are flat (~28 s, 1-2.5 robots alive, 0 shots/s); a player who never moves survives ~73 s (median of 20 runs, dies on wave 6-7), so movement only matters from wave 6; by wave 14 it's 30 robots and 8.5 shots/s. Feedback gaps: no sound on the rifle, hits, getting hurt, jumps, dashes or dodges; robots fire with no wind-up, flash or sound (`botShot` is unhandled); no damage direction. Nothing rewards speed yet. Glossary: Ethan's Game Design Dictionary doc.
7. Bullet time (spends the same stamina bar?).

## Slices (full game, after the demo)
1. Graybox feel prototype: done (Dec 2026), waiting for playtest and tuning. Pittsburgh gray-box arenas added for comparison.
1b. Movement tech + stamina + bullet time: wall jump, mantle, mantle slide, edge boost; one character's stamina bar.
2. Bots: patrol / chase / strafe-and-shoot state machine with line-of-sight (bullets are already pooled); robot types themed to Robotics Row.
3. Roguelite loop: 10 seeded waves, bosses at 5 and 10, pick 1 of 3 upgrades between waves, progress bars, style score, death resets the run, endless after a win.
4. Pittsburgh art pass on the chosen arenas (black/gold/rust palette), parody signage.
Later: more characters, light unlocks, Roblox decision.
