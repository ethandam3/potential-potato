# potential-potato

Browser 3D low-poly roguelite arena shooter: first-person, single-player vs bots, low gravity, fast movement (bunny hop, slide, double jump, air-dash). Feels like a good .io game: instant to start, smooth to play.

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
- Controls: WASD, Space jump/double jump, Shift = slide on the ground / dash in the air (never Ctrl: Ctrl+W closes the tab), mouse aim + fire, R reload/restart, T tuning panel.
- One auto rifle (hitscan). Bots fire visible projectiles you can dodge.
- One medium graybox arena with ramps, platforms, pillars. Art style and palette only after movement feels right.
- 100 HP, no regen, instant restart.
- Hosted on GitHub Pages from this repo (main branch, root).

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
- URL flags: `?bots=N` sets bot count; `?test` plays without pointer lock (automated checks); `window.__game` exposes state.

## Run
`python3 -m http.server 8000` then http://localhost:8000 (or `npm run serve`). Tests: `npm test` (Node 20+).

## Slices
1. Graybox feel prototype: done (Dec 2026), waiting for playtest and tuning.
2. Bots: patrol / chase / strafe-and-shoot state machine with line-of-sight (bullets are already pooled).
3. Roguelite loop: seeded waves, pick 1 of 3 upgrades between waves, death resets the run.
