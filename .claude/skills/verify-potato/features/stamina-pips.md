# Stamina pips around the crosshair

## Sub-features
- Pips drain per dash; the dash-jump window turns them blue; a move without stamina shakes the tracks red (`#stamina.fail`); refills grow each pip from the pip-1 end, thin and dim until usable, then pop.

## How to get to it (user POV)
Hold W and dash three times, then try a fourth.

## Driving it with potato.py
`drive pips`: three Shift presses, a fourth with no stamina, then 7 s of refill, one 90×90 crop around the crosshair every 0.1 s. Checks the red fail class appears and stamina climbs ≥1.5 pips. `pips-filmstrip.png` (every 3rd frame, labelled time + stamina) is the thing to look at: fill direction and the charging look can only be judged by eye.

## Gotchas
- Staged on the cliff top at y 12 (open ground). Staging at y 0 under the cliff traps the player in the cliff box and the run never moves.
