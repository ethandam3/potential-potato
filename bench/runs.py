#!/usr/bin/env python3
"""Draw a ?record file: top-down arena, every run's path coloured by move, kills and deaths, plus a time-in-move
and moves-used summary. python3 bench/runs.py potato-runs-*.json [out.png]  (needs node + matplotlib)"""
import json, subprocess, sys, collections
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

data = json.load(open(sys.argv[1]))
out = sys.argv[2] if len(sys.argv) > 2 else sys.argv[1].rsplit(".", 1)[0] + ".png"
arena = json.loads(subprocess.run(["node", "--input-type=module", "-e",
    f"const {{ arenas }} = await import('{__file__.rsplit('/bench/', 1)[0]}/src/arena.js'); console.log(JSON.stringify(arenas['{data['arena']}']))"],
    capture_output=True, text=True, check=True).stdout)
COL = {"ground": "#9aa4b1", "air": "#3b82f6", "slide": "#f59e0b", "crouch": "#a16207", "dash": "#ef4444", "mantle": "#22c55e", "bulletTime": "#06b6d4", "dead": "#000"}

fig, (ax, side) = plt.subplots(1, 2, figsize=(15, 8), gridspec_kw={"width_ratios": [3, 1]})
for b in arena["boxes"]:  # buildings darker the taller they are
    (x0, y0, z0), (x1, y1, z1) = b["min"], b["max"]
    if y1 > 0.05: ax.add_patch(Rectangle((x0, z0), x1 - x0, z1 - z0, color=str(max(0.35, 0.85 - y1 / 30)), zorder=1))
time_in, events = collections.Counter(), collections.Counter()
for run in data["runs"]:
    S = run["samples"]
    for a, b in zip(S, S[1:]):
        ax.plot([a[1], b[1]], [a[3], b[3]], color=COL.get(a[5], "#888"), lw=1.2, zorder=2)
        time_in[a[5]] += b[0] - a[0]
    for t, x, y, z, kind in run["events"]:
        events[kind] += 1
        if kind == "kill": ax.plot(x, z, "x", color="#16a34a", ms=5, zorder=3)
        if kind == "death": ax.plot(x, z, "X", color="#b91c1c", ms=12, zorder=4)
ax.set_aspect("equal"); ax.autoscale(); ax.invert_yaxis(); ax.set_xlabel("x (m)"); ax.set_ylabel("z (m)")
ax.set_title(f"{data['arena']}: {len(data['runs'])} runs · green x kill, red X death")
for k, c in COL.items(): ax.plot([], [], color=c, lw=3, label=k)
ax.legend(loc="lower left", fontsize=8)
total = sum(time_in.values()) or 1
lines = ["time in each move:"] + [f"  {k:11s} {100 * v / total:5.1f}%" for k, v in time_in.most_common()]
lines += ["", "moves used:"] + [f"  {k:13s} {v}" for k, v in events.most_common() if k not in ("land", "waveStart", "hurt")]
side.axis("off"); side.text(0, 1, "\n".join(lines), va="top", family="monospace", fontsize=10)
fig.tight_layout(); fig.savefig(out, dpi=100)
print(out); print("\n".join(lines))
