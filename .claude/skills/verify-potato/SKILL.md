---
name: verify-potato
description: Drive potential-potato (the browser three.js roguelite shooter in this repo) in headless Chromium the way a player does — click start, hold keys, fire — and save screenshots plus pass/fail JSON as proof. Use after any feature or tuning change, before a commit Ethan will share, or whenever "does it actually work in the browser" is the question.
---

# verify-potato

The game is static files (index.html, src/*.js, vendor/three.min.js) with no build step. `npm test` proves the rules in src/sim.js. This skill proves the **page**: input → HUD → rendering → sound wiring → death screen, in a real Chromium.

Everything goes through one executable helper:

```
python3 -I .claude/skills/verify-potato/scripts/potato.py doctor               # is the build servable and complete?
python3 -I .claude/skills/verify-potato/scripts/potato.py drive <journey>      # boot | movement | air-dodge | l-cancel | pips | bullet-time | death | record | all
python3 -I .claude/skills/verify-potato/scripts/potato.py serve --port 8000    # optional, a server for a human to play
python3 -I .claude/skills/verify-potato/scripts/potato.py cleanup              # stops only the server `serve` started
```

Needs Python 3 with `pip install playwright && python3 -m playwright install chromium` (Pillow optional: makes the pips filmstrip).

## Launch
`drive` and `doctor` start their own `python3 -m http.server` on a free port bound to 127.0.0.1, wait until `index.html` answers, and stop it when done. Two runs never share an instance, and Ethan's own `npm run serve` on :8000 is never touched. Chromium runs with `--use-angle=swiftshader --enable-unsafe-swiftshader` (no GPU here; real-GPU frame time is Ethan's to measure with `?bots=N`).

Each journey opens `/?test` (plays without pointer lock) with a fake clock injected before the page loads: `performance.now` and `requestAnimationFrame` are replaced and `__advance(ms)` steps the game, so every run is deterministic and SwiftShader's slowness doesn't matter. Ready = `window.__game` exists; the journey then clicks `#start` like a player.

## Doctor
`doctor` checks that index.html (with its import map), src/main.js, src/sim.js and vendor/three.min.js are served, and prints the git commit. Run it first, and again whenever a drive fails strangely.

## Drive
Real input only for the thing being proved: `page.keyboard` (KeyW, ShiftLeft, KeyC, Space, KeyQ, KeyR), `page.mouse.down()` to fire, `page.click("#start")`. Writing to `__game.player` is allowed only as **staging** (put the player beside a wall, set 1 HP) and is commented as staging in the helper; the proof is always the key press after it. Read state from `window.__game` (`player`, `bots`, `cfg`, `slowMix`, `wave`) and the DOM (`#stamina`, `#hp`, `#dead`, `#hurtdir`, canvas `style.filter`).

What each journey proves is in [features/](features/README.md). To add one: write `j_<name>(r)` in `scripts/potato.py` using `r.start()`, `r.step(ms)`, `r.state(js)`, `r.shot(name)`, `r.check(what, passed, detail)`, register it in `JOURNEYS`, and add a feature file.

## Evidence
Each journey writes `verify-evidence/<journey>-<timestamp>/` (git-ignored): screenshots of the action and its result, and `result.json` with every check, pass/fail and measured detail. Every journey also fails on any page error or console error. Exit code 0 means all checks passed. Show Ethan the screenshots, not just "PASS".

Proof standard: the real user path (keys, clicks), the action and the resulting state (e.g. stamina before and after a dash), and side effects where they exist (best wave in localStorage). Never loosen a check to make it pass; if the game is wrong, fix the game, if the journey is wrong, say why in the feature's Gotchas.

## Cleanup
`drive`/`doctor` kill only the server process they started, in a `finally`. `cleanup` kills only the pid in `.verify/server.pid` written by `serve`. Never `pkill python` or kill by port: Ethan may be playing. Evidence in `verify-evidence/` is never deleted by cleanup.
