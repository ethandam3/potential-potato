#!/usr/bin/env python3
"""verify-potato helper: drive potential-potato in a real (headless) Chromium like a player and save evidence.

  python3 -I .claude/skills/verify-potato/scripts/potato.py doctor [--url URL]
  python3 -I .claude/skills/verify-potato/scripts/potato.py drive JOURNEY [--out DIR]   # boot | movement | air-dodge | l-cancel | pips | bullet-time | death | record | all
  python3 -I .claude/skills/verify-potato/scripts/potato.py serve [--port N]            # optional: a server for a human; pid in .verify/server.pid
  python3 -I .claude/skills/verify-potato/scripts/potato.py cleanup                     # stops only the server `serve` started

`drive` starts its own static server on a free port and stops it when done, so runs never share an instance.
Evidence goes to verify-evidence/<journey>-<timestamp>/ (git-ignored) and survives cleanup.
Needs: pip install playwright && python3 -m playwright install chromium (Pillow optional, for contact sheets).
"""
import json, os, signal, socket, subprocess, sys, time, urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
EVIDENCE = REPO / "verify-evidence"
PIDFILE = REPO / ".verify" / "server.pid"
# The game's loop runs on requestAnimationFrame + performance.now. Replace both so a journey steps game time exactly.
CLOCK = """window.__now = 0; performance.now = () => window.__now; let __cbs = [];
window.requestAnimationFrame = (cb) => { __cbs.push(cb); return __cbs.length; };
window.__advance = (ms) => { window.__now += ms; const c = __cbs; __cbs = []; c.forEach((f) => f(window.__now)); };"""


def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


def start_server(port):
    proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=REPO,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):  # ready = index.html answers
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/index.html", timeout=0.5); return proc
        except Exception:
            time.sleep(0.1)
    proc.terminate(); raise SystemExit("server never became ready")


def doctor(url):
    ok = True
    for path, must in [("index.html", "importmap"), ("src/main.js", "createGame"), ("src/sim.js", "export function step"), ("vendor/three.min.js", None)]:
        try:
            body = urllib.request.urlopen(f"{url}/{path}", timeout=3).read().decode("utf-8", "ignore")
            good = must is None or must in body
            print(f"{'ok ' if good else 'BAD'} {path} ({len(body)} bytes)"); ok &= good
        except Exception as e:
            print(f"BAD {path}: {e}"); ok = False
    sha = subprocess.run(["git", "-C", str(REPO), "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
    print(f"build: git {sha or '?'}; url: {url}")
    return ok


class Run:
    """One journey: a fresh browser page on a fresh server, with a stepped clock and an error log."""

    def __init__(self, pw, port, out, query=""):
        self.out, self.errors, self.result = out, [], {}
        self.browser = pw.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
        self.pg = self.browser.new_page(viewport={"width": 1280, "height": 720})
        self.pg.add_init_script(CLOCK)
        self.pg.on("pageerror", lambda e: self.errors.append(str(e)))
        self.pg.on("console", lambda m: m.type == "error" and self.errors.append(m.text))
        self.pg.goto(f"http://127.0.0.1:{port}/?test{query}")  # ?test: no pointer lock needed
        self.pg.wait_for_function("window.__game")

    def start(self):  # the player clicks the start overlay, like a real first visit
        self.check("start overlay visible", self.pg.is_visible("#start"))
        self.pg.click("#start")
        self.step(300)

    def step(self, ms, frame=50):  # advance game time in frames of `frame` ms
        for _ in range(int(ms // frame)): self.pg.evaluate(f"__advance({frame})")

    def state(self, js): return self.pg.evaluate(js)

    def shot(self, name, clip=None):
        self.pg.screenshot(path=str(self.out / f"{name}.png"), clip=clip)

    def check(self, what, passed, detail=None):
        self.result[what] = {"pass": bool(passed), **({"detail": detail} if detail is not None else {})}

    def finish(self):
        self.check("no console errors", not self.errors, self.errors[:5])
        self.browser.close()
        (self.out / "result.json").write_text(json.dumps(self.result, indent=1))
        return all(v["pass"] for v in self.result.values())


P = "__game.player"


def j_boot(r):
    r.start(); r.step(3000)  # the first wave arrives ~2 s in
    r.shot("hud")
    r.check("3 stamina pips around the crosshair", r.state("document.querySelectorAll('#stamina .fill').length") == r.state("__game.cfg.staminaMax"))
    r.check("HP shows 100", "100" in r.pg.inner_text("#hp"))
    r.check("first wave spawned robots", r.state("__game.bots.some((b) => !b.dead)"))
    r.check("no wave counter on screen (despair design)", r.state("!document.getElementById('wave')"))


def j_movement(r):
    r.start()
    r.pg.keyboard.down("KeyW"); r.step(300)
    before = r.state(f"{P}.stamina")
    r.pg.keyboard.press("ShiftLeft"); r.step(50)
    r.check("Shift dashes: 1 stamina spent, speed bursts", r.state(f"{P}.stamina") < before - 0.8 and r.state(f"Math.hypot({P}.vx, {P}.vz)") > 12,
            {"stamina_before": before, "speed": r.state(f"+Math.hypot({P}.vx, {P}.vz).toFixed(1)")})
    r.shot("dash")
    r.pg.keyboard.up("KeyW"); r.step(800)
    r.pg.keyboard.down("KeyC"); r.step(200)
    r.check("holding C standing still crouches (no dash)", r.state(f"{P}.crouched && {P}.dashT <= 0"))
    r.pg.keyboard.up("KeyC"); r.step(200)
    # staging, not proof: put the player in the air beside the riverfront building's face (z = 0); the proof is the Space press
    r.state(f"Object.assign({P}, {{ x: 11, y: 0.5, z: 0.45, vx: 0, vy: 6, vz: 0, grounded: false, coyote: 0 }})")
    r.pg.keyboard.press("Space"); r.step(50)
    r.check("Space beside a wall wall-jumps and keeps the double jump", r.state(f"{P}.wallJumps") >= 1 and r.state(f"{P}.vz") > 2 and r.state(f"{P}.airJumps === __game.cfg.airJumps"))
    r.shot("wall-jump")


def j_pips(r):
    r.start()
    r.state(f"Object.assign({P}, {{ x: 0, y: 12, z: 30, vx: 0, vz: 0, stamina: 3 }})")  # staging: standing on the open cliff top (y 12)
    r.pg.keyboard.down("KeyW")
    frames, failed = [], False
    for k in range(70):
        if k in (2, 5, 8): r.pg.keyboard.press("ShiftLeft")  # three dashes
        if k == 11: r.pg.keyboard.press("ShiftLeft")         # a fourth with no stamina: should fail visibly
        r.step(100, 100)
        failed |= r.state("document.getElementById('stamina').classList.contains('fail')")
        p = r.out / f"pips-{k:02d}.png"
        r.pg.screenshot(path=str(p), clip={"x": 595, "y": 315, "width": 90, "height": 90})
        frames.append((k / 10, r.state(f"+{P}.stamina.toFixed(2)"), p))
    r.pg.keyboard.up("KeyW")
    r.check("pips shake red on a dash without stamina", failed)
    r.check("stamina refills over time", frames[-1][1] > frames[12][1] + 1.5, {"at_1.2s": frames[12][1], "at_end": frames[-1][1]})
    try:
        from PIL import Image, ImageDraw
        pick = frames[::3]; W = 90
        sheet = Image.new("RGB", (W * len(pick), W + 16), (20, 20, 24)); d = ImageDraw.Draw(sheet)
        for j, (t, st, p) in enumerate(pick):
            sheet.paste(Image.open(p).convert("RGB"), (j * W, 0)); d.text((j * W + 4, W + 2), f"{t:.1f}s {st:.2f}", fill=(255, 220, 0))
        sheet.save(r.out / "pips-filmstrip.png")
    except ImportError:
        pass


def j_air_dodge(r):
    r.start()
    r.state(f"Object.assign({P}, {{ x: 0, y: 12, z: 30, vx: 0, vz: 0, stamina: 3 }})")  # staging: open cliff top
    r.pg.keyboard.down("KeyW"); r.step(600)
    r.pg.keyboard.press("Space"); r.step(250)
    r.pg.keyboard.press("KeyC"); r.step(50)  # one tap, high in the air
    d = r.state(f"({{ dodged: !{P}.dodgeReady, angle: +(Math.atan2(-{P}.vy, Math.hypot({P}.vx, {P}.vz)) * 180 / Math.PI).toFixed(0), speed: +Math.hypot({P}.vx, {P}.vz).toFixed(1) }})")
    r.check("tapping C in the air dodges at an angle, not straight down", d["dodged"] and 10 < d["angle"] < 50 and d["speed"] >= 8, d)
    r.shot("air-dodge")
    for _ in range(40):
        if r.state(f"{P}.grounded"): break
        r.step(50)
    r.step(100)
    r.check("the dodge lands you sliding without holding C", r.state(f"{P}.sliding"))
    r.shot("dodge-slide")
    r.pg.keyboard.up("KeyW")


def j_l_cancel(r):
    r.start()
    # staging: 12 m above the cliff top (1.3 s of air, a "big fall"); the proof is the C press timed by eye-height
    r.state(f"Object.assign({P}, {{ x: 0, y: 24, z: 30, vx: 0, vz: -9, vy: 0, grounded: false, coyote: 0, airT: 0, stamina: 1 }})")
    r.pg.keyboard.down("KeyW")
    for _ in range(300):
        r.step(10, 10)
        if r.state(f"{P}.y") < 12.15: break
    before = r.state(f"{P}.stamina")
    r.pg.keyboard.press("KeyC"); r.step(100, 10)
    after = r.state(f"({{ stamina: {P}.stamina, sliding: {P}.sliding, grounded: {P}.grounded }})")
    r.check("C just before landing from a big fall L-cancels into a slide and refunds ½ pip", after["grounded"] and after["sliding"] and after["stamina"] - before > 0.45, {"before": round(before, 2), **after})
    r.shot("l-cancel")
    r.pg.keyboard.up("KeyW")


def j_bullet_time(r):
    r.start()
    r.pg.keyboard.press("Space"); r.step(50)
    r.pg.keyboard.down("KeyQ"); r.step(300)
    on = r.state(f"({{ bt: {P}.bt, mix: +__game.slowMix.toFixed(2), stamina: +{P}.stamina.toFixed(2) }})")
    r.check("holding Q in the air starts bullet time", on["bt"] and on["mix"] > 0.9, on)
    r.check("the screen drains colour", "saturate" in r.state("document.querySelector('canvas').style.filter"))
    r.pg.mouse.down(); start_ammo = r.state(f"{P}.ammo"); r.step(500); r.pg.mouse.up()
    fired = start_ammo - r.state(f"{P}.ammo")
    r.check("rifle keeps full fire rate in slow-mo (btFullFire)", fired >= 4 if r.state("__game.cfg.btFullFire") else fired <= 3, {"shots_in_0.5s": fired})
    r.shot("bullet-time")
    r.pg.keyboard.up("KeyQ"); r.step(500)  # the look eases out over ~0.3 s
    off = r.state(f"({{ bt: {P}.bt, filter: document.querySelector('canvas').style.filter }})")
    r.check("letting go ends it and clears the look", not off["bt"] and off["filter"] == "", off)


def j_death(r):
    r.start(); r.step(2500)
    # staging: 1 HP and a rusher at your side; the proof is the death screen and restart
    r.state(f"""(() => {{ {P}.hp = 1; const b = __game.bots.find((b) => !b.dead);
      Object.assign(b, {{ kind: 'rusher', x: {P}.x + 0.8, y: {P}.y, z: {P}.z, vx: 0, vz: 0, hitCd: 0 }}); }})()""")
    for _ in range(40):
        r.step(50)
        if r.state(f"{P}.dead"): break
    text = r.pg.inner_text("#dead") if r.pg.is_visible("#dead") else ""
    r.check("death screen shows wave, bar and best", "Wave" in text and "Best" in text and "Style" in text, text)
    r.check("best wave saved locally", r.state("localStorage.getItem('pp-best-wave')") is not None)
    r.shot("death")
    r.pg.keyboard.press("KeyR"); r.step(200)
    r.check("R restarts", not r.state(f"{P}.dead") and r.state("__game.wave") == 0)


def j_record(r):  # opened with ?test&record
    r.start()
    r.pg.keyboard.down("KeyW"); r.step(1500); r.pg.keyboard.press("Space"); r.step(600); r.pg.keyboard.up("KeyW")
    r.state(f"{P}.hp = 1")  # staging: die to the first robot that touches or shoots you
    for _ in range(600):
        r.step(50)
        if r.state(f"{P}.dead"): break
    r.check("download button on the death screen", r.pg.is_visible("#download"))
    r.shot("death-with-download")
    with r.pg.expect_download() as d:
        r.pg.click("#download")
    path = r.out / d.value.suggested_filename
    d.value.save_as(path)
    data = json.loads(path.read_text())
    run = data["runs"][0]
    moves = sorted({s[5] for s in run["samples"]})
    r.check("the file holds one run with ~10 samples a second", len(data["runs"]) == 1 and len(run["samples"]) >= 10 * (run["samples"][-1][0] - run["samples"][0][0]) - 2,
            {"samples": len(run["samples"]), "seconds": run["samples"][-1][0], "moves": moves})
    r.check("it logged the jump and the death", {"jump", "death"} <= {e[4] for e in run["events"]}, sorted({e[4] for e in run["events"]}))
    r.pg.keyboard.press("KeyR"); r.step(300)
    r.check("restart hides the button", not r.pg.is_visible("#download"))


JOURNEYS = {"boot": j_boot, "movement": j_movement, "air-dodge": j_air_dodge, "l-cancel": j_l_cancel, "pips": j_pips, "bullet-time": j_bullet_time, "death": j_death, "record": j_record}


def drive(names, out_root):
    from playwright.sync_api import sync_playwright
    port, ok = free_port(), True
    server = start_server(port)
    try:
        with sync_playwright() as pw:
            for name in names:
                out = (out_root or EVIDENCE) / f"{name}-{time.strftime('%Y%m%d-%H%M%S')}"
                out.mkdir(parents=True, exist_ok=True)
                r = Run(pw, port, out, "&record" if name == "record" else "")
                try:
                    JOURNEYS[name](r)
                except Exception as e:
                    r.check("journey ran to the end", False, repr(e))
                passed = r.finish(); ok &= passed
                print(f"{'PASS' if passed else 'FAIL'} {name} -> {out}")
                for k, v in r.result.items():
                    if not v["pass"]: print(f"   x {k}: {v.get('detail')}")
    finally:
        server.terminate(); server.wait(timeout=5)  # kill only what we started
    return ok


if __name__ == "__main__":
    a = sys.argv[1:]
    cmd = a[0] if a else "help"
    if cmd == "doctor":
        url = a[a.index("--url") + 1] if "--url" in a else None
        if url: sys.exit(0 if doctor(url) else 1)
        port = free_port(); s = start_server(port)
        try: sys.exit(0 if doctor(f"http://127.0.0.1:{port}") else 1)
        finally: s.terminate()
    elif cmd == "drive":
        names = list(JOURNEYS) if a[1] == "all" else [a[1]]
        out = Path(a[a.index("--out") + 1]) if "--out" in a else None
        sys.exit(0 if drive(names, out) else 1)
    elif cmd == "serve":
        port = int(a[a.index("--port") + 1]) if "--port" in a else 8000
        PIDFILE.parent.mkdir(exist_ok=True)
        s = start_server(port); PIDFILE.write_text(str(s.pid)); print(f"serving http://127.0.0.1:{port}/ (pid {s.pid})")
    elif cmd == "cleanup":
        if PIDFILE.exists():
            pid = int(PIDFILE.read_text()); PIDFILE.unlink()
            try: os.kill(pid, signal.SIGTERM); print(f"stopped server pid {pid}")
            except ProcessLookupError: print("server already gone")
        else: print("no server from `serve` to stop")
    else:
        print(__doc__)
