# Start, HUD, first wave

## Sub-features
- Start overlay (`#start`) on load; one click starts the run.
- HUD: `#hp` (100 HP), ammo, speed, kills, 3 stamina pips around the crosshair (`#stamina .fill`).
- First wave of robots arrives ~2 s in (no wave counter anywhere: the despair design).

## How to get to it (user POV)
Open the page, click "click to play".

## Driving it with potato.py
`drive boot`: clicks `#start`, steps 3 s, screenshots `hud.png`. Checks pip count = `cfg.staminaMax`, HP text, at least one live bot, and that no `#wave` element exists.

## Gotchas
- `?test` skips pointer lock; without it a headless click can't lock the mouse and the game waits.
- The fps readout in screenshots shows the fake clock's 20 fps, not real performance.
