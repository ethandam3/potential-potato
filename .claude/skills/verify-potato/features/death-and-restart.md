# Death screen and restart

## Sub-features
- At 0 HP the `#dead` screen shows wave reached, a bar for how close you were to clearing it, best wave, style score. Best wave is saved in localStorage (`pp-best-wave`).
- R restarts instantly.

## How to get to it (user POV)
Get killed, read the screen, press R.

## Driving it with potato.py
`drive death`: staged 1 HP and a rusher at your side, then steps until the rusher's contact damage kills you. Checks the screen text (Wave, Best, Style), the localStorage key, then R gives a live player on wave 0. Shot: `death.png`.

## Gotchas
- The death is staged (1 HP); the kill itself is the game's own rusher contact damage, not a setter.
