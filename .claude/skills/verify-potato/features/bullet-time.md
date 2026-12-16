# Bullet time (hold Q in the air)

## Sub-features
- Hold Q airborne: world 0.25×, you 0.5×, drains stamina; colour drains (canvas `style.filter`), blue vignette, view narrows, audio muffles.
- Rifle keeps full fire rate in slow-mo (`btFullFire: 1`, preset "Rifle slows in slow-mo" sets 0).
- Ends on release, landing or empty stamina; the look eases out over ~0.3 s.

## How to get to it (user POV)
Jump, hold Q, hold left mouse.

## Driving it with potato.py
`drive bullet-time`: Space, hold Q 0.3 s, fire 0.5 s, release. Checks `player.bt` and `slowMix > 0.9`, a `saturate` filter on the canvas, shots fired (≥4 with btFullFire, ≤3 without), then `bt` false and the filter cleared 0.5 s after release. Shot: `bullet-time.png`.

## Gotchas
- Checking the filter only 0.2 s after release fails: the ease-out (`btRamp` 0.08 per real step) still rounds to a visible tint. 0.5 s is the honest wait, not a loosened check.
- Audio isn't asserted (headless has no ears); the low-pass is wired in main.js `tone`/`noise`.
