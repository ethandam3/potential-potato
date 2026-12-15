# potential-potato

A low-gravity, low-poly arena shooter that runs in your browser. Slice 1: graybox feel prototype.

**Play:** https://ethandam3.github.io/potential-potato/ (desktop browser, keyboard and mouse)

| Key | Action |
|---|---|
| WASD | Move |
| Space | Jump, double jump |
| Shift | Slide on the ground, dash in the air |
| Mouse | Aim, hold to fire |
| R | Reload, or restart after dying |
| T | Tuning panel (gravity presets, every feel value) |

Bunny hop: jump again the moment you land to keep your speed. Hold A or D in the air and turn the mouse the same way to build speed.

Pittsburgh gray-box arenas: add `?arena=incline`, `?arena=point` or `?arena=furnace` to the link.

Run locally: `python3 -m http.server 8000`, then open http://localhost:8000. Tests: `npm test`.
