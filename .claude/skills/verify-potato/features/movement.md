# Dash, crouch, wall jump

## Sub-features
- Shift = dash (1 pip, 6 m burst). C held standing still = crouch. Space in the air beside a wall = wall jump that saves the double jump.
- Not driven yet: slide, dash-jump, mantle, air dodge, L-cancel, edge boost (sim tests cover their numbers).

## How to get to it (user POV)
Start a run, hold W, tap Shift; let go, hold C; jump next to a building and press Space.

## Driving it with potato.py
`drive movement`: real keys for every move. Checks stamina drops ≥0.8 and speed >12 m/s after Shift, `crouched` with no dash after holding C, and `wallJumps ≥ 1`, pushed off the wall (+z), `airJumps` untouched after Space. Shots: `dash.png`, `wall-jump.png`.

## Gotchas
- The wall jump is staged: the player is placed airborne at (11, 0.5, 0.45) beside the riverfront building's face at z = 0 with `coyote: 0`, or coyote time turns Space into a ground jump. If Incline's riverfront building moves, update the staging.
