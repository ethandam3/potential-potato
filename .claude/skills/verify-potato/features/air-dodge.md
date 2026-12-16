# Air dodge (C high in the air) into a landing slide

## Sub-features
- Tap C well above the ground: ½ pip, once per airtime. You dive the way your movement keys point (forward with none). The default "Dive" preset keeps your speed with at least 9 m/s sideways and 5 m/s down, at 18–30° below horizontal.
- Landing after a dodge always slides, even after a tap (`dodgeSlide`); the slide runs out by itself or on a jump.
- Presets to compare in the T panel: Dodge angle 30° / 45° / 60° (straight lines), Dodge dive (default), Dodge ease, and the old Dodge both / brake / slam.
- C pressed just before touchdown is still the L-cancel, not a dodge.

## How to get to it (user POV)
Run, jump, tap C near the top of the jump.

## Driving it with potato.py
`drive air-dodge`: staged on the open cliff top. Real keys: hold W, Space, tap C 0.25 s later. Checks the dodge fired at 10–50° below horizontal and ≥8 m/s sideways, then that you're sliding 0.1 s after touchdown with C released. Shots: `air-dodge.png`, `dodge-slide.png`.

## Gotchas
- The angle is read 50 ms after the tap, so gravity has already steepened it a little (32° measured vs 29° at the moment of the dodge).
- Trajectory plots for every preset: `node bench/dodge_trace.mjs "<preset>"`, then bench/out/dodge_traces.png.
