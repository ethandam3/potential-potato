# ?record (playtest telemetry)

## Sub-features
- `?record` in the URL logs every 0.1 s of game time: t, x, y, z, speed, move (ground/air/slide/crouch/dash/mantle/bulletTime/dead), hp. It also logs your events (jumps, wall jumps, dodges, L-cancels, mantle jumps, slides, bullet time, hurt, death, wave starts) and kills. Bot shots and your own shots are left out.
- Every run in the session goes in one file, each with the tuning values that differ from the defaults (so we know which presets you played).
- The death screen frees the mouse and shows **Download run** (JSON). R restarts and hides it. Nothing is sent anywhere.
- `python3 bench/runs.py <file> [out.png]` draws it: top-down map, paths coloured by move, kills and deaths, time-in-move and moves-used summary.

## How to get to it (user POV)
Open `…/potential-potato/?record`, play, die, click Download run.

## Driving it with potato.py
`drive record` (opens `?test&record`): runs and jumps with real keys, staged 1 HP, dies to the first robot, checks the button, clicks it with a real download, and parses the file (one run, ~10 samples/s, jump + death logged). R then hides the button. Shot: `death-with-download.png`; the downloaded file sits next to it.

## Gotchas
- Sampling is on a fixed schedule (`nextT += 0.1`). `g.time + 0.1` thinned samples to every 0.15 s with 50 ms frames.
- Download only exists in recording mode, so the normal death screen is unchanged.
