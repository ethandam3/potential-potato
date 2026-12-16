// Browser side: input, the fixed-timestep loop, three.js rendering, HUD and the tuning panel.
// All game rules live in sim.js; this file only feeds it input and draws what it reports.
import * as THREE from "three";
import { config, presets } from "./config.js";
import { arenas } from "./arena.js";
import { createGame, resetRun, step, eyeHeight, speedShare } from "./sim.js";

const params = new URLSearchParams(location.search);
if (params.has("bots")) Object.assign(config, { botCount: +params.get("bots"), waveMode: false }); // ?bots=30: a fixed crowd to measure performance
const testMode = params.has("test"); // automated checks: play without pointer lock
// ?record: log where you go, how fast and with which move, 10 times a second, plus your moves, kills and deaths.
// Nothing leaves the page: the death screen offers the session's runs as a JSON download (heatmaps, routes).
const rec = params.has("record") ? { arena: params.get("arena") ?? "incline", started: new Date().toISOString(), runs: [], cur: null, nextT: 0 } : null;
const SKIP = new Set(["shot", "hit", "botWindup", "botShot", "reset"]); // too frequent or not yours; kills are logged from "hit"
const arena = arenas[params.get("arena")] ?? arenas.incline; // the demo arena; ?arena=graybox|point|furnace for the others
const defaults = { ...config };
const g = createGame(config, arena);
window.__game = g; // for devtools and automated checks

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const canvas = renderer.domElement;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb3c8);
scene.fog = new THREE.Fog(0x9fb3c8, 40, 110);
const camera = new THREE.PerspectiveCamera(config.fov, innerWidth / innerHeight, 0.05, 300);
camera.rotation.order = "YXZ";
scene.add(camera);
scene.add(new THREE.HemisphereLight(0xe4ecf7, 0x4d5866, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(20, 40, 10);
scene.add(sun);

const edgeMat = new THREE.LineBasicMaterial({ color: 0x24303d, transparent: true, opacity: 0.35 });
const shade = (top) => (top < 0 ? new THREE.Color(0x3f6f8f) : new THREE.Color().setHSL(0.58, 0.08, 0.42 + Math.min(top, 8) * 0.035)); // below ground = river
// a line every 2 m on every surface, so your speed is readable wherever you are
const gridTex = (() => {
  const c = Object.assign(document.createElement("canvas"), { width: 64, height: 64 }), ctx = c.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "#c2c9d1";
  ctx.fillRect(0, 0, 64, 2);
  ctx.fillRect(0, 0, 2, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
})();
function addSolid(geo, color, repeatU, repeatV, side = THREE.FrontSide) {
  const map = gridTex.clone();
  map.repeat.set(repeatU / 2, repeatV / 2);
  map.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, map, flatShading: true, side }));
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
  scene.add(mesh);
  return mesh;
}
for (const { min: [x0, y0, z0], max: [x1, y1, z1] } of arena.boxes) {
  addSolid(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), shade(y1), x1 - x0, z1 - z0).position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}
for (const r of arena.ramps) {
  // a unit box whose top face is tilted to the ramp's slope
  const geo = new THREE.BoxGeometry(1, 1, 1), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5, a = r.a0 + (r.a1 - r.a0) * u, b = r.b0 + (r.b1 - r.b0) * (pos.getZ(i) + 0.5);
    const y = pos.getY(i) > 0 ? r.h0 + (r.h1 - r.h0) * u : 0;
    if (r.axis === "x") pos.setXYZ(i, a, y, b); else pos.setXYZ(i, b, y, a);
  }
  geo.computeVertexNormals();
  addSolid(geo, shade(Math.max(r.h0, r.h1)), Math.abs(r.a1 - r.a0), r.b1 - r.b0, THREE.DoubleSide); // the remap can mirror faces
}

const botGeo = new THREE.BoxGeometry(1, 1.8, 1), visorGeo = new THREE.BoxGeometry(0.7, 0.25, 0.12);
const botMat = new THREE.MeshLambertMaterial({ color: 0xff7a3d, flatShading: true }), shooterMat = new THREE.MeshLambertMaterial({ color: 0x8a5cf6, flatShading: true }), visorMat = new THREE.MeshBasicMaterial({ color: 0x1b1f26 });
const windMat = new THREE.MeshBasicMaterial({ color: 0xff9cff }); // a shooter about to fire
const botMeshes = [];
function botMesh(i) {
  if (!botMeshes[i]) {
    const m = new THREE.Group(), body = new THREE.Mesh(botGeo, botMat), visor = new THREE.Mesh(visorGeo, visorMat);
    body.position.y = 0.9;
    visor.position.set(0, 1.45, -0.5);
    m.add(body, visor);
    scene.add(m);
    botMeshes[i] = m;
  }
  return botMeshes[i];
}

const bulletMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffe14d }), g.bullets.length);
scene.add(bulletMesh);
const bulletMatrix = new THREE.Matrix4();

const tracers = Array.from({ length: 12 }, () => {
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0 }));
  line.frustumCulled = false;
  scene.add(line);
  return line;
});
let nextTracer = 0;
const muzzle = new THREE.Vector3();

// gun viewmodel, attached to the camera
const gun = new THREE.Group(), gunMat = new THREE.MeshLambertMaterial({ color: 0x2b2f36, flatShading: true });
const part = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gunMat); m.position.set(x, y, z); gun.add(m); };
part(0.09, 0.11, 0.5, 0, 0, 0);
part(0.04, 0.04, 0.25, 0, 0.02, -0.36);
part(0.06, 0.16, 0.08, 0, -0.12, -0.04);
// wall-jump dust: one ring, reused, that grows and fades where you kicked off
const dust = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.45, 20), new THREE.MeshBasicMaterial({ color: 0xc8b28a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
dust.visible = false;
scene.add(dust);
let dustT = 0;
const flash = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
flash.position.set(0, 0.02, -0.52);
gun.add(flash);
camera.add(gun);
const GUN_REST = new THREE.Vector3(0.24, -0.22, -0.5);
gun.position.copy(GUN_REST);
gun.scale.setScalar(0.65);

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const hud = { slowmo: $("slowmo"), cross: $("crosshair"), hurtdir: $("hurtdir"), hp: $("hp"), ammo: $("ammo"), speed: $("speed"), kills: $("kills"), perf: $("perf"), hit: $("hitmarker"), hurt: $("hurt"),
  pulse: $("pulse"), stamina: $("stamina"), pips: [], pipKey: "" };
let streak = 0, lastKillAt = -9, crossFlareT = 0, slowShown = 0, flashPipsT = 0, failPipsT = 0, hurtDirT = 0, hurtDx = 0, hurtDz = 0, crossK = -1;

// Stamina pips as arcs around the crosshair (SVG, radius 18 px). Layouts (config.hudPips): 0 an arc under the
// crosshair, 1 a full ring, 2 brackets on both sides (each side shows every pip). Angles: 0° right, 90° down.
// pipStyle 1 draws every pip from the end nearest pip 1, so a refill grows in the same direction as the bar;
// pipStyle 0 is the first version (each pip drawn clockwise, so some fill backwards), kept to compare.
function buildPips(n, layout, style) {
  const arc = (a0, a1, cls) => {
    const r = 18, rad = (a) => (a * Math.PI) / 180, p0 = [r * Math.cos(rad(a0)), r * Math.sin(rad(a0))], p1 = [r * Math.cos(rad(a1)), r * Math.sin(rad(a1))];
    return `<path class="${cls}" pathLength="1" d="M${p0[0].toFixed(2)} ${p0[1].toFixed(2)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${p1[0].toFixed(2)} ${p1[1].toFixed(2)}"/>`;
  };
  const spans = []; // [start, end] per pip, per side; a pip fills from start to end
  const lay = (center, span, gap, reverse) => {
    const w = (span - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const k = reverse ? n - 1 - i : i, a0 = center - span / 2 + k * (w + gap);
      (spans[i] ??= []).push(reverse && style >= 1 ? [a0 + w, a0] : [a0, a0 + w]);
    }
  };
  if (layout === 1) lay(90, 360 - 10, 10, false); // ring: pip 1 starts at the top and goes round clockwise
  else if (layout === 2) { lay(180, 80, 8, false); lay(0, 80, 8, true); } // brackets: pip 1 at the bottom of each side
  else lay(90, 110, 7, true); // arc under the crosshair, filling left to right
  hud.stamina.innerHTML = spans.map((ss) => ss.map(([a, b]) => arc(a, b, "track") + arc(a, b, "fill")).join("")).join("");
  hud.pips = spans.map((_, i) => [...hud.stamina.querySelectorAll(".fill")].slice(i * spans[0].length, (i + 1) * spans[0].length));
}
const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, String(v)); } catch { return null; } };
const bestWave = () => { try { return +localStorage.getItem("pp-best-wave") || 0; } catch { return 0; } };
const saveBest = (w) => { try { localStorage.setItem("pp-best-wave", String(w)); } catch {} };

// sounds are synthesized, no files: a low thump when a wave arrives, a whoosh on a mantle jump
let audio = null;
// Every sound is synthesized (no files): a tone that slides from f0 to f1, or filtered noise.
let noiseBuf = null, master = null; // master: a low-pass every sound goes through (bullet time muffles it)
function tone(type, f0, f1, dur, vol, delay = 0) {
  const t = audio.currentTime + delay, o = audio.createOscillator(), gain = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(gain).connect(master); o.start(t); o.stop(t + dur);
}
function noise(filter, f0, f1, dur, vol, q = 1.5) {
  noiseBuf ??= (() => { // half a second of noise, made once and reused
    const b = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  })();
  const t = audio.currentTime, n = audio.createBufferSource(), f = audio.createBiquadFilter(), gain = audio.createGain();
  n.buffer = noiseBuf;
  f.type = filter; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  n.connect(f).connect(gain).connect(master); n.start(t); n.stop(t + dur);
}
// vol: 0..1 extra scale (distance falloff, landing impact)
function sound(kind, vol = 1, pitch = 1) {
  if (!audio || vol <= 0.01) return;
  switch (kind) {
    case "rifle": noise("bandpass", 2200, 900, 0.07, 0.22 * vol, 0.8); tone("sine", 140, 60, 0.06, 0.18 * vol); break;
    case "hit": tone("sine", 1500, 1500, 0.035, 0.12 * vol); break;
    case "kill": tone("triangle", 700 * pitch, 1700 * pitch, 0.1, 0.2 * vol); break;
    case "slowKill": tone("sine", 140, 45, 0.3, 0.35 * vol); break; // a heavy thunk for kills chained in bullet time
    case "hurt": tone("square", 170, 80, 0.16, 0.14 * vol); noise("lowpass", 500, 200, 0.12, 0.2 * vol); break;
    case "botWindup": tone("sine", 260, 900, 0.25, 0.09 * vol); break;
    case "botShot": tone("sawtooth", 1100, 320, 0.12, 0.08 * vol); break;
    case "jump": noise("lowpass", 700, 500, 0.06, 0.08 * vol); break;
    case "land": tone("sine", 95, 50, 0.1, 0.25 * vol); noise("lowpass", 400, 150, 0.08, 0.15 * vol); break;
    case "dash": noise("bandpass", 500, 2200, 0.16, 0.28 * vol); break;
    case "dodge": noise("bandpass", 1600, 300, 0.18, 0.28 * vol); break;
    case "reload": tone("square", 2600, 2600, 0.015, 0.08 * vol); tone("square", 2000, 2000, 0.02, 0.08 * vol, config.reloadTime - 0.1); break;
    case "tick": tone("square", 1800 * pitch, 1800 * pitch, 0.05, 0.12 * vol); break;
    case "thump": tone("sine", 70, 32, 0.9, 0.6 * vol); break;
    case "scuff": noise("lowpass", 900, 900, 0.1, 0.3 * vol); break;
    case "whoosh": noise("bandpass", 400, 2400, 0.3, 0.35 * vol); break;
    case "btStart": tone("sine", 520, 90, 0.4, 0.3 * vol); noise("lowpass", 1200, 200, 0.35, 0.2 * vol); break;
    case "btEnd": tone("sine", 90, 520, 0.25, 0.22 * vol); break;
  }
}
// robots far away are quieter: full volume within 5 m, silent past 45 m
const nearby = (e) => Math.max(0, Math.min(1, 1 - (Math.hypot(e.x - g.player.x, e.z - g.player.z) - 5) / 40));
const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const setStyle = (el, prop, v) => { if (el.style[prop] !== v) el.style[prop] = v; };

// ---------- input ----------
const keys = new Set(), edges = { jump: false, shift: false, crouch: false, slow: false, reload: false, melee: false };
let yaw = 0, pitch = 0, firing = false, started = false;
const locked = () => testMode || document.pointerLockElement === canvas;
const lock = () => { if (!testMode) canvas.requestPointerLock()?.catch?.(() => {}); };

addEventListener("keydown", (e) => {
  if (e.code === "Space") e.preventDefault();
  if (e.repeat) return;
  if (e.code === "KeyT") return togglePanel();
  if (e.code === "KeyR") { if (g.player.dead) return restart(); edges.reload = true; }
  if (e.code === "Space") edges.jump = true;
  if (e.code === "ShiftLeft" || e.code === "ShiftRight") edges.shift = true;
  if (e.code === "KeyC") edges.crouch = true;
  if (e.code === "KeyQ") edges.slow = true;
  keys.add(e.code);
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => { keys.clear(); firing = false; });
addEventListener("mousemove", (e) => {
  if (document.pointerLockElement !== canvas) return;
  yaw -= e.movementX * config.sensitivity;
  pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * config.sensitivity));
});
addEventListener("mousedown", (e) => {
  if (!started || !locked()) return;
  if (e.button === 0) firing = true;
  if (e.button === 2) edges.melee = true;
});
addEventListener("contextmenu", (e) => e.preventDefault()); // right-click is melee, not the browser menu
addEventListener("mouseup", (e) => { if (e.button === 0) firing = false; });
$("start").addEventListener("click", () => {
  started = true;
  $("start").classList.add("hidden");
  if (!audio) { // browsers only allow sound after a click
    audio = new AudioContext();
    master = audio.createBiquadFilter();
    master.type = "lowpass";
    master.frequency.value = 20000;
    master.connect(audio.destination);
  }
  lock();
});
$("pause").addEventListener("click", lock);
$("download").addEventListener("click", (e) => { e.stopPropagation(); downloadRuns(); });
canvas.addEventListener("click", () => { if (started && !locked()) lock(); });
document.addEventListener("pointerlockchange", () => {
  $("pause").classList.toggle("hidden", locked() || !started || g.player.dead);
  if (!locked()) firing = false;
});

const readInput = () => ({
  fwd: (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0),
  side: (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0),
  jumpPressed: edges.jump, dashPressed: edges.shift, crouchHeld: keys.has("KeyC"), crouchPressed: edges.crouch, slowHeld: keys.has("KeyQ"), slowPressed: edges.slow,
  fire: firing, reloadPressed: edges.reload, meleePressed: edges.melee, yaw, pitch,
});

function restart() {
  resetRun(g);
  $("dead").classList.add("hidden");
  $("download").classList.add("hidden");
  lock();
}

// ---------- loop ----------
const STEP = 1 / 120; // fixed simulation rate: the same jump every time, whatever the monitor's refresh rate
let acc = 0, last = performance.now();
const prev = { x: 0, y: 0, z: 0 };
const savePrev = () => {
  prev.x = g.player.x; prev.y = g.player.y; prev.z = g.player.z;
  for (const b of g.bots) { b.px = b.x; b.py = b.y; b.pz = b.z; }
};
savePrev();
let shake = 0, hitT = 0, hurtT = 0, pulseT = 0, dipT = 0, flashT = 0, kick = 0, swing = 0, fovNow = config.fov, eyeNow = 1.6;
const frameMs = [];
let perfT = 0;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  frameMs.push(dt * 1000);
  if (frameMs.length > 240) frameMs.shift();
  if (started && locked() && !g.player.dead) {
    if (g.hitstop > 0) g.hitstop -= dt; // hitstop: the game freezes for a beat on hits; drawing goes on
    else {
      acc += dt;
      while (acc >= STEP) {
        savePrev();
        step(g, readInput(), STEP);
        edges.jump = edges.shift = edges.crouch = edges.slow = edges.reload = edges.melee = false;
        acc -= STEP;
      }
    }
  }
  handleEvents();
  render(acc / STEP, dt);
  requestAnimationFrame(frame);
}

function record() {
  const p = g.player;
  if (!rec.cur && p.dead) return; // the death screen isn't a new run
  if (!rec.cur) { rec.cur = { config: Object.fromEntries(Object.entries(config).filter(([k, v]) => v !== defaults[k])), samples: [], events: [] }; rec.runs.push(rec.cur); rec.nextT = g.time; }
  const r2 = (v) => Math.round(v * 100) / 100, at = () => [r2(g.time), r2(p.x), r2(p.y), r2(p.z)];
  for (const e of g.events) {
    if (e.type === "hit" && e.kill) rec.cur.events.push([...at(), "kill"]);
    else if (!SKIP.has(e.type)) rec.cur.events.push([...at(), e.type]);
  }
  if (g.time < rec.nextT) return;
  rec.nextT += 0.1; // a fixed schedule: frame timing jitter doesn't thin the samples
  const move = p.dead ? "dead" : p.mantleT > 0 ? "mantle" : p.dashT > 0 ? "dash" : p.sliding ? "slide" : p.crouched ? "crouch" : !p.grounded ? (p.bt ? "bulletTime" : "air") : "ground";
  rec.cur.samples.push([...at(), r2(Math.hypot(p.vx, p.vz)), move, Math.round(p.hp)]); // t, x, y, z, speed, move, hp
}

function downloadRuns() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...rec, cur: undefined, columns: "samples: t x y z speed move hp · events: t x y z type" })], { type: "application/json" }));
  a.download = `potato-runs-${rec.arena}-${rec.started.slice(0, 16).replace(/[:T]/g, "-")}.json`;
  a.click();
}

function handleEvents() {
  if (rec && started) record();
  for (const e of g.events) {
    if (e.type === "shot") {
      const t = tracers[nextTracer++ % tracers.length], from = flash.getWorldPosition(muzzle);
      t.geometry.attributes.position.setXYZ(0, from.x, from.y, from.z);
      t.geometry.attributes.position.setXYZ(1, ...e.to);
      t.geometry.attributes.position.needsUpdate = true;
      t.material.opacity = 0.9;
      flashT = 0.04;
      kick = 1;
      sound("rifle");
    } else if (e.type === "hit") {
      hitT = 0.15;
      hud.hit.classList.toggle("kill", e.kill);
      if (e.kill) shake += config.shakeKill;
      if (e.kill) {
        // kill streak: kills within 1.5 s of each other climb in pitch and flare the crosshair (no numbers)
        const now = performance.now() / 1000;
        streak = now - lastKillAt < 1.5 ? streak + 1 : 1;
        lastKillAt = now;
        sound("kill", 1, 2 ** (Math.min(streak - 1, 7) / 12 * 2)); // up a whole tone per kill, capped
        if (streak > 1) crossFlareT = 0.2;
        if (streak > 1 && g.slowMix > 0.5) sound("slowKill");
      } else sound("hit");
    } else if (e.type === "hurt") {
      hurtT = 0.5;
      shake += config.shakeHurt;
      hurtDirT = 0.9; hurtDx = e.dx; hurtDz = e.dz; // the red arc points at whatever hit you
      sound("hurt");
    } else if (e.type === "death") {
      // the only place the run's progress shows: how far you got, and how close you were to clearing that wave
      const best = Math.max(bestWave(), g.wave);
      saveBest(best);
      $("deadStats").textContent = `Wave ${g.wave} · Kills: ${g.kills}`;
      $("deadFill").style.width = `${g.waveTotal ? Math.round((100 * g.waveKilled) / g.waveTotal) : 0}%`;
      const bestStyle = Math.max(+(store("pp-best-style") ?? 0), g.style);
      store("pp-best-style", bestStyle);
      $("deadBest").textContent = `${g.waveTotal - g.waveKilled} left in that wave · Best: wave ${best}`;
      $("deadStyle").textContent = `Style ${g.style.toLocaleString()} · Best ${bestStyle.toLocaleString()}`;
      $("dead").classList.remove("hidden");
      firing = false;
      if (rec) { rec.cur = null; $("download").classList.remove("hidden"); document.exitPointerLock?.(); } // free the mouse so you can click Download
    } else if (e.type === "waveStart") { pulseT = 1; sound("thump"); } // no number: you just feel the next one coming
    else if (e.type === "dash") { fovNow += 8; if (e.down) shake += 0.05; sound("dash"); }
    else if (e.type === "botWindup") sound("botWindup", nearby(e));
    else if (e.type === "btStart") sound("btStart");
    else if (e.type === "btEnd") sound("btEnd");
    else if (e.type === "botShot") sound("botShot", nearby(e));
    else if (e.type === "jump" || e.type === "doubleJump") sound("jump");
    else if (e.type === "land") sound("land", e.hard);
    else if (e.type === "reload") sound("reload");
    else if (e.type === "dashJump") fovNow += 6;
    else if (e.type === "lCancel") { flashPipsT = e.refund ? 0.3 : 0.15; sound("tick", 1, e.refund ? 1.5 : 1); } // a refund flashes longer and ticks higher
    else if (e.type === "noStamina") failPipsT = 0.35;
    else if (e.type === "airDodge") { dipT = Math.max(dipT, 0.12); fovNow -= 4; sound("dodge"); }
    else if (e.type === "wallJump") { dust.position.set(e.x, e.y, e.z); dust.lookAt(camera.position); dustT = 0.35; sound("scuff"); }
    else if (e.type === "mantleJump") {
      if (config.juiceDip) dipT = 0.25;
      if (config.juiceFov) fovNow += 12;
      if (config.juiceSound) sound("whoosh");
    }
    else if (e.type === "melee") { swing = 1; if (e.hits) shake += 0.06; }
    else if (e.type === "mantleSlide") fovNow += 5;
    else if (e.type === "reset") savePrev();
  }
  g.events.length = 0;
}

function render(alpha, dt) {
  const p = g.player, hs = Math.hypot(p.vx, p.vz);
  eyeNow += (eyeHeight(p) - eyeNow) * Math.min(1, 14 * dt);
  shake *= Math.exp(-10 * dt);
  camera.position.set(
    prev.x + (p.x - prev.x) * alpha + (Math.random() - 0.5) * shake,
    prev.y + (p.y - prev.y) * alpha + eyeNow - dipT * 0.7 + (Math.random() - 0.5) * shake, // mantle jump: dip, then...
    prev.z + (p.z - prev.z) * alpha);
  camera.rotation.set(pitch + p.recoil + dipT * 0.25, yaw, p.sliding ? -0.06 : 0); // ...kick up
  dipT = Math.max(0, dipT - dt);
  const fovGoal = config.fov + config.fovKick * Math.min(1, hs / config.softCap) - 8 * g.slowMix; // bullet time narrows the view
  fovNow += (fovGoal - fovNow) * Math.min(1, 8 * dt);
  if (Math.abs(camera.fov - fovNow) > 0.01 || camera.aspect !== innerWidth / innerHeight) {
    camera.fov = fovNow;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }

  kick *= Math.exp(-18 * dt);
  swing = Math.max(0, swing - dt * 5); // melee: the rifle swipes across the screen
  gun.position.set(GUN_REST.x - Math.sin(swing * Math.PI) * 0.25, GUN_REST.y, GUN_REST.z + kick * 0.06);
  gun.rotation.set(p.reloadT > 0 ? -0.9 : kick * 0.08, Math.sin(swing * Math.PI) * 0.9, 0);
  flashT -= dt;
  flash.visible = flashT > 0;
  dustT -= dt;
  dust.visible = dustT > 0;
  if (dust.visible) { dust.material.opacity = dustT / 0.35; dust.scale.setScalar(1 + (0.35 - dustT) * 6); }

  g.bots.forEach((b, i) => {
    const m = botMesh(i);
    if (!m.visible && !b.dead) { b.px = b.x; b.py = b.y; b.pz = b.z; } // just spawned: don't slide in from where it died
    m.visible = !b.dead;
    m.children[0].material = b.kind !== "shooter" ? botMat : b.wind > 0 ? windMat : shooterMat; // pooled bots can change kind; glows while winding up
    m.position.set(b.px + (b.x - b.px) * alpha, b.py + (b.y - b.py) * alpha, b.pz + (b.z - b.pz) * alpha);
    m.rotation.y = Math.atan2(-(p.x - b.x), -(p.z - b.z)); // face you
  });
  for (let i = g.bots.length; i < botMeshes.length; i++) botMeshes[i].visible = false;

  let n = 0;
  for (const u of g.bullets) if (u.on) bulletMesh.setMatrixAt(n++, bulletMatrix.makeTranslation(u.x, u.y, u.z));
  bulletMesh.count = n;
  bulletMesh.instanceMatrix.needsUpdate = true;
  for (const t of tracers) {
    t.material.opacity = Math.max(0, t.material.opacity - dt * 12);
    t.visible = t.material.opacity > 0;
  }

  hitT -= dt;
  hurtT -= dt;
  setStyle(hud.hit, "opacity", String(Math.max(0, hitT / 0.15).toFixed(2)));
  setStyle(hud.hurt, "opacity", String(Math.max(0, hurtT).toFixed(2)));
  setText(hud.hp, `${Math.ceil(p.hp)} HP`);
  setText(hud.ammo, p.reloadT > 0 ? "reloading…" : `${p.ammo} / ${config.magSize}`);
  setText(hud.speed, `${hs.toFixed(1)} m/s`);
  setStyle(hud.speed, "color", hs > config.runSpeed + 0.5 ? "rgb(255, 216, 77)" : "rgb(255, 255, 255)");
  setText(hud.kills, `Kills ${g.kills}`);
  // damage direction: turn with the camera, so it keeps pointing at the source as you look around
  hurtDirT = Math.max(0, hurtDirT - dt);
  setStyle(hud.hurtdir, "opacity", Math.min(1, hurtDirT / 0.4).toFixed(2));
  if (hurtDirT > 0) {
    const ang = Math.atan2(hurtDx * Math.cos(yaw) - hurtDz * Math.sin(yaw), -hurtDx * Math.sin(yaw) - hurtDz * Math.cos(yaw));
    setStyle(hud.hurtdir, "transform", `rotate(${Math.round((ang * 180) / Math.PI)}deg)`);
  }
  // the crosshair warms from white to orange as you earn the speed damage bonus
  crossFlareT = Math.max(0, crossFlareT - dt);
  setStyle(hud.cross, "transform", crossFlareT > 0 ? `scale(${(1 + 8 * crossFlareT).toFixed(1)})` : "");
  const k = Math.round(speedShare(g) * 10) / 10;
  if (k !== crossK) { crossK = k; hud.cross.style.background = `rgb(255, ${Math.round(255 - 90 * k)}, ${Math.round(255 - 200 * k)})`; hud.cross.style.boxShadow = k > 0 ? `0 0 ${4 + 6 * k}px rgba(255, 150, 40, ${k})` : ""; }
  // bullet time look: colour drains, a cold vignette closes in, the view narrows, the world goes muffled
  const sm = Math.round(g.slowMix * 20) / 20;
  if (sm !== slowShown) {
    slowShown = sm;
    canvas.style.filter = sm > 0 ? `saturate(${(1 - 0.65 * sm).toFixed(2)}) contrast(${(1 + 0.12 * sm).toFixed(2)})` : "";
    hud.slowmo.style.opacity = sm.toFixed(2);
    if (master) master.frequency.setTargetAtTime(sm > 0 ? 20000 - 19000 * sm : 20000, audio.currentTime, 0.03);
  }
  pulseT = Math.max(0, pulseT - dt * 0.8);
  setStyle(hud.pulse, "opacity", pulseT.toFixed(2));
  const style = Math.round(config.pipStyle), pipKey = `${config.staminaMax}:${config.hudPips}:${style}`;
  if (hud.pipKey !== pipKey) { buildPips(config.staminaMax, Math.round(config.hudPips), style); hud.pipKey = pipKey; hud.full = []; hud.pop = []; }
  flashPipsT -= dt;
  failPipsT -= dt;
  hud.stamina.classList.toggle("cue", p.jumpCue); // blue + thicker: a dash-jump or mantle jump is open right now
  hud.stamina.classList.toggle("flash", flashPipsT > 0); // white + thick: L-cancel landed
  hud.stamina.classList.toggle("fail", failPipsT > 0 && config.pipFailBlink >= 0.5); // red shake: not enough stamina
  hud.pips.forEach((els, i) => {
    const f = Math.min(1, Math.max(0, p.stamina - i)), dash = `${f.toFixed(2)} 1`, full = f >= 1;
    if (full && hud.full[i] === false) hud.pop[i] = 0.25; // a pip just became usable
    hud.full[i] = full;
    hud.pop[i] = Math.max(0, (hud.pop[i] ?? 0) - dt);
    for (const el of els) {
      if (el.dataset.d !== dash) { el.dataset.d = dash; el.setAttribute("stroke-dasharray", dash); }
      if (style >= 1) { el.classList.toggle("charging", !full); el.classList.toggle("pop", hud.pop[i] > 0); }
    }
  });
  perfT -= dt;
  if (perfT <= 0) {
    perfT = 0.25;
    const sorted = [...frameMs].sort((a, b) => a - b), avg = sorted.reduce((s, v) => s + v, 0) / sorted.length;
    setText(hud.perf, `${(1000 / avg).toFixed(0)} fps · p95 ${sorted[Math.floor(sorted.length * 0.95)].toFixed(1)} ms · ${g.bots.length} bots`);
  }
  renderer.render(scene, camera);
}

addEventListener("resize", () => renderer.setSize(innerWidth, innerHeight));

// ---------- tuning panel (T) ----------
const panel = $("panel");
function togglePanel() {
  const show = panel.classList.toggle("hidden") === false;
  if (show) { document.exitPointerLock?.(); buildPanel(); }
}
function buildPanel() {
  panel.innerHTML = `<div><b>Tuning</b> · T to close · click the game to resume</div><p>Presets: </p>`;
  const row = panel.querySelector("p");
  for (const [name, values] of Object.entries(presets)) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => { Object.assign(config, values); buildPanel(); };
    row.append(b);
  }
  const copy = document.createElement("button");
  copy.textContent = "Copy values";
  copy.onclick = () => {
    const changed = Object.fromEntries(Object.entries(config).filter(([k, v]) => v !== defaults[k]));
    const text = JSON.stringify(changed, null, 2);
    navigator.clipboard?.writeText(text).then(() => (copy.textContent = "Copied!"), () => prompt("Copy these values:", text));
  };
  const again = document.createElement("button");
  again.textContent = "Restart run";
  again.onclick = () => restart(); // bot count changes apply on restart
  panel.append(copy, again);
  for (const key of Object.keys(config)) {
    if (typeof config[key] !== "number") continue;
    const v = config[key], max = Math.max(1, defaults[key] * 3), label = document.createElement("label");
    const whole = ["airJumps", "magSize", "botCount", "waveBase", "waveGrowth", "swarmMax", "shooterEvery", "shooterRampWaves",
      "staminaMax", "btFullFire", "dodgeSlide", "hudPips", "pipStyle", "pipFailBlink", "slideCurve", "wallDetect", "mantleNeedsJump", "mantleJumpKeep", "juiceDip", "juiceFov", "juiceSound"];
    const step = whole.includes(key) ? 1 : max / 300; // counts and switches stay whole
    label.innerHTML = `<span>${key}</span><input type="range" min="0" max="${max}" step="${step}" value="${v}"><output>${+v.toFixed(3)}</output>`;
    const input = label.querySelector("input"), out = label.querySelector("output");
    input.oninput = () => { config[key] = +input.value; out.textContent = +(+input.value).toFixed(3); };
    panel.append(label);
  }
}

requestAnimationFrame(frame);
