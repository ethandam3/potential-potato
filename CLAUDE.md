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
- Controls: WASD, Space jump/double jump, Shift = slide on the ground / dash in the air (never Ctrl: Ctrl+W closes the tab), mouse aim + left-click fire, right-click melee, R reload/restart, T tuning panel.
- One auto rifle (hitscan). Bots fire visible projectiles you can dodge.
- One medium graybox arena with ramps, platforms, pillars. Art style and palette only after movement feels right.
- 100 HP, no regen, instant restart.
- Hosted on GitHub Pages from this repo (main branch, root).

## Direction (from /grill-me, Dec 2026)
- Hook: **bullet time**, slow motion on demand while airborne.
- Setting: an over-the-top, larger-than-life Pittsburgh. Real geography, exaggerated scale, parody names (never real team logos or brands).
- Run: **10 waves, bosses at wave 5 and wave 10**; beating wave 10 unlocks **endless mode**.
- Between runs: **light unlocks only** (new starting guns, new upgrade types to find), never raw stat boosts.
- Score: style score (kills × speed multiplier, bonus for air and slide kills), best runs saved locally; online leaderboard later.
- **Progress bars** for every wave and boss so players see how close they got.
- Movement tech to add: wall jump, mantle, mantle slide, edge boost. Each character gets a **unique stamina bar**; build **one character** first, add more once runs are fun.
- **Demo first, gameplay first.** We're building a playable demo, not the full game: one arena (Incline), swarm waves, bullet time, wall jump + mantle. No bosses, upgrades, unlocks, score or art until the demo plays well.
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
- Waves (`waveMode`, on by default): `stepWaves` in sim.js trickles each wave in from the farthest spawns; 10 waves of 6, 10, 14… up to `swarmMax` 40. Dummies: **rushers** (orange, run at you, contact damage, `stepRusher`) and every 4th a **shooter** (purple, strafes and fires dodgeable bullets). Dead bots are reused for the next spawn.
- URL flags: `?bots=N` turns waves off and spawns a fixed N shooters (performance measuring); the default arena is Incline; `?arena=point|incline|furnace` picks a Pittsburgh gray-box; `?test` plays without pointer lock (automated checks); `window.__game` exposes state.
- Collision: boxes and ramps; bodies step up lips up to 0.6 m (ramp tops onto platforms). Keep ramp tops level with the platform they lead to.

## Run
`python3 -m http.server 8000` then http://localhost:8000 (or `npm run serve`). Tests: `npm test` (Node 20+).

## Demo plan (current)
1. Swarm waves + wave progress bar + win screen on Incline: done (Dec 2026).
2. Melee + mantle + mantle slide: done (Dec 2026). Melee = lunge + cone swipe, knockback + stagger + 20 dmg (2 hits kill a rusher). Mantle is automatic (airborne + holding W into a ledge 0.6-2.2 m up); hold Shift as you top out to mantle-slide at 11+ m/s. Chosen over press-jump-to-mantle after a scripted run over Incline ledges: same times on 1.2-3 m ledges, but press-jump failed the 5 m block (double jump then mantle) because the jump was already spent. `mantleNeedsJump: 1` in the T panel to try it anyway.
3. Bullet time + stamina bar.
4. Wall jump.

## Slices (full game, after the demo)
1. Graybox feel prototype: done (Dec 2026), waiting for playtest and tuning. Pittsburgh gray-box arenas added for comparison.
1b. Movement tech + stamina + bullet time: wall jump, mantle, mantle slide, edge boost; one character's stamina bar.
2. Bots: patrol / chase / strafe-and-shoot state machine with line-of-sight (bullets are already pooled); robot types themed to Robotics Row.
3. Roguelite loop: 10 seeded waves, bosses at 5 and 10, pick 1 of 3 upgrades between waves, progress bars, style score, death resets the run, endless after a win.
4. Pittsburgh art pass on the chosen arenas (black/gold/rust palette), parody signage.
Later: more characters, light unlocks, Roblox decision.
