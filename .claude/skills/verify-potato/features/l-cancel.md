# L-cancel (C just before touchdown) and its stamina refund

## Sub-features
- C from 0.1 s before to 0.05 s after touchdown: a landing slide +1.5 m/s with a white pip flash and a tick. A tap is enough; the slide runs out on its own (`slideLatch`).
- After a big fall (more than `lCancelRefundAir` 1.2 s in the air: double jumps, roofs, mantle jumps, not plain hops at 0.99 s) it refunds `lCancelRefund` ½ pip. The flash lasts longer and the tick is higher.
- Presets: Refund none / flat ½ / ½ every 2 s / ½ big falls (default).

## How to get to it (user POV)
Jump off a roof or double jump, and tap C right as you land.

## Driving it with potato.py
`drive l-cancel`: staged 12 m above the cliff top (1.3 s of air) at 1 stamina, holding W. Steps 10 ms frames until 0.15 m above the ground, then taps C (real key). Checks grounded + sliding + stamina up by more than 0.45 (0.03 of it is regen). Shot: `l-cancel.png`.

## Gotchas
- Before the slide latch, a tapped L-cancel stood you up at once (the slide needed C held), which wasted the speed kick. The journey caught it.
- The press is timed by height, not by the game's `timeToLand`. Frames must be 10 ms, or the 0.1 s window can be stepped over.
