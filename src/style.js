// The world's look. ?style= picks a draft (Dec 2026 style test); the default keeps the gray-box.
// The movement language comes from the geometry itself, so it is the same everywhere (affordances below):
// a box top 0.6-6.1 m up is a mantle ledge, an underside 1.1-1.8 m up is a slide gap, a face 6 m+ tall is a
// wall-jump wall. Drafts differ only in how loudly they say it.
import * as THREE from "three";

export const STYLES = {
  grey: { label: "Gray-box (current)" },
  flat: { label: "1 · Flat colour + painted bands", sky: true, bands: true },
  materials: { label: "2 · Pittsburgh materials, shape only", sky: true, textures: true },
  cel: { label: "3 · Materials + bands + cel outline", sky: true, textures: true, bands: true, toon: true },
};

// what a box says to the movement (the thresholds are measured in test/gym.test.js)
export function affordances({ min: [, y0], max: [, y1] }) {
  const slide = y0 >= 1.1 && y0 < 1.8;
  return { slide, mantle: !slide && y1 >= 0.6 && y1 <= 6.1, wall: y1 - Math.max(y0, 0) >= 6 };
}

// a material by shape: thin and tall = yellow bridge steel, tall = brick, low = stone, ground = cobbles
function kind({ min: [x0, y0, z0], max: [x1, y1, z1] }) {
  if (y1 < 0) return "water";
  if (y1 <= 0.01) return "ground";
  if (affordances({ min: [0, y0], max: [0, y1] }).slide) return "beam";
  const h = y1 - Math.max(y0, 0);
  if (Math.min(x1 - x0, z1 - z0) <= 1.5 && Math.max(x1 - x0, z1 - z0) <= 3 && h >= 3) return "steel"; // pillars, not long thin walls
  return h >= 6 ? "brick" : "stone";
}
const FLAT = { ground: 0x8d8a86, water: 0x2f7fb5, beam: 0x3d434c, steel: 0xf2b630, brick: 0xb4533c, stone: 0xb9b2a6, ramp: 0xa9a49b };

// procedural textures, drawn once (no files to load)
function canvasTex(size, draw) {
  const c = Object.assign(document.createElement("canvas"), { width: size, height: size }), ctx = c.getContext("2d");
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  draw(ctx, rnd, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const shadeHex = (hex, k) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
const TEX = {
  brick: [2, (ctx, rnd, s) => { // 2 m: 8 courses of brick
    ctx.fillStyle = "#cfc6b8"; ctx.fillRect(0, 0, s, s);
    const rows = 8, h = s / rows, w = s / 4;
    for (let r = 0; r < rows; r++) for (let i = -1; i < 5; i++) {
      ctx.fillStyle = shadeHex(FLAT.brick, 0.8 + rnd() * 0.35);
      ctx.fillRect(i * w + (r % 2) * w / 2 + 2, r * h + 2, w - 4, h - 4);
    }
  }],
  stone: [3, (ctx, rnd, s) => { // retaining-wall blocks
    ctx.fillStyle = "#8f887d"; ctx.fillRect(0, 0, s, s);
    for (let r = 0; r < 4; r++) for (let i = -1; i < 4; i++) {
      ctx.fillStyle = shadeHex(FLAT.stone, 0.82 + rnd() * 0.25);
      ctx.fillRect(i * s / 3 + (r % 2) * s / 6 + 3, r * s / 4 + 3, s / 3 - 6, s / 4 - 6);
    }
  }],
  ground: [2, (ctx, rnd, s) => { // cobbles
    ctx.fillStyle = "#77736e"; ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      ctx.fillStyle = shadeHex(FLAT.ground, 0.9 + rnd() * 0.15);
      ctx.beginPath(); ctx.ellipse((x + 0.5 + (y % 2) * 0.5) * s / 8, (y + 0.5) * s / 8, s / 18, s / 20, 0, 0, 7); ctx.fill();
    }
  }],
  steel: [1.5, (ctx, rnd, s) => { // painted bridge steel plates with rivets
    ctx.fillStyle = shadeHex(FLAT.steel, 0.95); ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = shadeHex(FLAT.steel, 0.7); ctx.fillRect(0, s / 2 - 2, s, 4); ctx.fillRect(s / 2 - 2, 0, 4, s);
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc((i + 0.5) * s / 8, s / 2 - 10, 3, 0, 7); ctx.arc((i + 0.5) * s / 8, s / 2 + 10, 3, 0, 7); ctx.fill(); }
  }],
  beam: [1, (ctx, rnd, s) => { ctx.fillStyle = shadeHex(FLAT.beam, 1); ctx.fillRect(0, 0, s, s); for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(150,70,30,${rnd() * 0.5})`; ctx.fillRect(rnd() * s, rnd() * s, 6 + rnd() * 14, 4 + rnd() * 8); } }], // rusty
  ramp: [2, (ctx, rnd, s) => { ctx.fillStyle = shadeHex(FLAT.ramp, 1); ctx.fillRect(0, 0, s, s); for (let i = 0; i < 300; i++) { ctx.fillStyle = `rgba(0,0,0,${rnd() * 0.08})`; ctx.fillRect(rnd() * s, rnd() * s, 2, 2); } }],
  water: [4, (ctx, rnd, s) => { ctx.fillStyle = shadeHex(FLAT.water, 1); ctx.fillRect(0, 0, s, s); ctx.fillStyle = "rgba(255,255,255,.15)"; for (let i = 0; i < 30; i++) ctx.fillRect(rnd() * s, rnd() * s, 20, 2); }],
};

// Material with world-space (triplanar) texturing and the painted movement bands, injected into three's shader.
function worldMaterial(st, k, box) {
  const toon = st.toon, base = { color: st.textures ? 0xffffff : FLAT[k], flatShading: !toon };
  const tex = st.textures ? (TEX[k].tex ??= canvasTex(256, TEX[k][1])) : null;
  const m = toon ? new THREE.MeshToonMaterial({ ...base, gradientMap: toonRamp(), map: tex }) : new THREE.MeshLambertMaterial({ ...base, map: tex });
  const a = box ? affordances(box) : { mantle: false, slide: false, wall: false };
  const top = box ? box.max[1] : 0, bot = box ? box.min[1] : 0;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uScale: { value: tex ? 1 / TEX[k][0] : 1 }, uTop: { value: top }, uBot: { value: bot }, uGrid: { value: st.textures ? 0 : 1 },
      uFlags: { value: new THREE.Vector3(+(st.bands && a.mantle), +(st.bands && a.slide), +(st.bands && a.wall)) } });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNrm = normalize(mat3(modelMatrix) * normal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm; uniform float uScale, uTop, uBot, uGrid; uniform vec3 uFlags;")
      .replace("#include <map_fragment>", `
#ifdef USE_MAP
  vec3 tw = abs(normalize(vWNrm)); tw /= tw.x + tw.y + tw.z;
  diffuseColor *= texture2D(map, vWPos.zy * uScale) * tw.x + texture2D(map, vWPos.xz * uScale) * tw.y + texture2D(map, vWPos.xy * uScale) * tw.z;
#endif
  bool side = abs(vWNrm.y) < 0.5;
  if (uFlags.x > 0.5 && side && vWPos.y > uTop - 0.16) diffuseColor.rgb = vec3(1.0, 0.93, 0.62);          // mantle lip: a cream band on the top edge
  if (uFlags.y > 0.5 && vWPos.y < uBot + 0.3 && (side || vWNrm.y < -0.5))                                   // slide gap: hazard stripes on the low lip
    diffuseColor.rgb = fract((vWPos.x + vWPos.z + vWPos.y) * 2.0) < 0.5 ? vec3(1.0, 0.8, 0.1) : vec3(0.08);
  if (uFlags.z > 0.5 && side && vWPos.y > 1.2 && vWPos.y < 5.5) {                                           // wall-jump wall: boot scuffs
    vec2 cell = floor(vec2(vWPos.x + vWPos.z, vWPos.y) * vec2(2.5, 3.0));
    float r = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
    vec2 f = fract(vec2(vWPos.x + vWPos.z, vWPos.y) * vec2(2.5, 3.0));
    if (r > 0.82 && f.x > 0.3 && f.x < 0.7 && f.y > 0.35 && f.y < 0.55) diffuseColor.rgb *= 0.4;          // small dark boot marks
  }
  if (uGrid > 0.5 && !side) {                                                                             // untextured floors keep a line every 2 m, so speed reads
    vec2 gl = fract(vWPos.xz * 0.5);
    if (min(gl.x, gl.y) < 0.012) diffuseColor.rgb *= 0.8;
  }`);
  };
  m.customProgramCacheKey = () => `${k}|${st.textures}|${st.toon}`; // uniforms differ per box, the program doesn't
  return m;
}
let ramp;
const toonRamp = () => (ramp ??= Object.assign(new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat), { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, needsUpdate: true }));

// the always-visible landmark: the moon-gravity core's beam, far outside every arena
function moonCore(scene) {
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 600, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xbff4ff, fog: false, transparent: true, opacity: 0.85 }));
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 600, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x5fd8ff, fog: false, transparent: true, opacity: 0.18, depthWrite: false }));
  const core = new THREE.Mesh(new THREE.SphereGeometry(12, 20, 12), new THREE.MeshBasicMaterial({ color: 0xe9fbff, fog: false }));
  const g = new THREE.Group();
  g.add(beam, glow, core);
  core.position.y = 20;
  g.position.set(-110, 0, -230);
  scene.add(g);
}

// a bright anime sky: deep blue overhead fading to a pale horizon
function sky(scene) {
  const geo = new THREE.SphereGeometry(280, 64, 32), col = [], top = new THREE.Color(0x2f7be0), hor = new THREE.Color(0xd8ecff);
  for (let i = 0; i < geo.attributes.position.count; i++) { const t = Math.max(0, geo.attributes.position.getY(i) / 280); col.push(...hor.clone().lerp(top, Math.pow(t, 0.6)).toArray()); }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  scene.background = hor;
  scene.fog = new THREE.Fog(hor, 60, 200);
}

// Automated readability test: which cells of a cols×rows screen grid really show a mantle lip, a slide gap or a
// wall-jump wall (projected from the geometry, hidden points dropped by a ray against the world).
export function affordanceCells(camera, meshes, arena, cols, rows) {
  const ray = new THREE.Raycaster(), out = { mantle: new Set(), slide: new Set(), wall: new Set() }, v = new THREE.Vector3();
  const look = (kind, x, y, z) => {
    v.set(x, y, z);
    const d = v.distanceTo(camera.position), ndc = v.clone().project(camera);
    if (ndc.z > 1 || Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) return;
    ray.set(camera.position, v.clone().sub(camera.position).normalize());
    ray.far = d + 1;
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit && hit.distance < d - 0.15) return; // something is in front of it
    out[kind].add(`${"ABCDEFGH"[Math.floor((ndc.x + 1) / 2 * cols)]}${Math.floor((1 - ndc.y) / 2 * rows) + 1}`);
  };
  for (const b of arena.boxes) {
    const a = affordances(b), [x0, y0, z0] = b.min, [x1, y1, z1] = b.max, e = 0.03;
    const rim = (kind, y) => { // walk the four side faces at height y, just outside the box
      for (let x = x0; x <= x1; x += 0.5) { look(kind, x, y, z0 - e); look(kind, x, y, z1 + e); }
      for (let z = z0; z <= z1; z += 0.5) { look(kind, x0 - e, y, z); look(kind, x1 + e, y, z); }
    };
    if (a.mantle) rim("mantle", y1 - 0.05);
    if (a.slide) rim("slide", y0 + 0.05);
    if (a.wall) for (let y = 1.5; y <= Math.min(5.5, y1); y += 1) rim("wall", y);
  }
  return Object.fromEntries(Object.entries(out).map(([k, s]) => [k, [...s].sort()]));
}

export function buildWorld(scene, arena, styleName) {
  const st = STYLES[styleName] ?? STYLES.grey;
  if (st.sky) {
    sky(scene);
    scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x6a5a48, 1.5));
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.8);
    sun.position.set(30, 50, 20);
    scene.add(sun);
    moonCore(scene);
  } else {
    scene.background = new THREE.Color(0x9fb3c8);
    scene.fog = new THREE.Fog(0x9fb3c8, 40, 110);
    scene.add(new THREE.HemisphereLight(0xe4ecf7, 0x4d5866, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(20, 40, 10);
    scene.add(sun);
  }
  const meshes = [];
  const edgeMat = new THREE.LineBasicMaterial({ color: st.sky ? 0x1a1d24 : 0x24303d, transparent: true, opacity: st.toon ? 0.9 : st.sky ? 0.5 : 0.35 });
  const add = (geo, mat, box) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
    if (st.toon && box) { // cel outline: the same box a little bigger, back faces only, in black
      const [x0, y0, z0] = box.min, [x1, y1, z1] = box.max, o = 0.05;
      const hull = new THREE.Mesh(geo, outlineMat);
      hull.scale.set((x1 - x0 + o) / (x1 - x0), (y1 - y0 + o) / (y1 - y0), (z1 - z0 + o) / (z1 - z0));
      mesh.add(hull);
    }
    scene.add(mesh);
    meshes.push(mesh);
    return mesh;
  };
  for (const b of arena.boxes) {
    const { min: [x0, y0, z0], max: [x1, y1, z1] } = b, geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    const mat = styleName in STYLES && styleName !== "grey" ? worldMaterial(st, kind(b), b) : greyMaterial(y1, x1 - x0, z1 - z0);
    add(geo, mat, b).position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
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
    const mat = st.sky ? worldMaterial(st, "ramp", null) : greyMaterial(Math.max(r.h0, r.h1), Math.abs(r.a1 - r.a0), r.b1 - r.b0);
    mat.side = THREE.DoubleSide; // the remap can mirror faces
    add(geo, mat, null);
  }
  return meshes;
}
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x14161c, side: THREE.BackSide });

// the gray-box: a line every 2 m on every surface so your speed reads anywhere, lighter the higher the top
let gridTex;
function greyMaterial(top, repeatU, repeatV) {
  gridTex ??= canvasTex(64, (ctx) => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 64, 64); ctx.fillStyle = "#c2c9d1"; ctx.fillRect(0, 0, 64, 2); ctx.fillRect(0, 0, 2, 64); });
  const map = gridTex.clone();
  map.repeat.set(repeatU / 2, repeatV / 2);
  map.needsUpdate = true;
  const color = top < 0 ? new THREE.Color(0x3f6f8f) : new THREE.Color().setHSL(0.58, 0.08, 0.42 + Math.min(top, 8) * 0.035); // below ground = river
  return new THREE.MeshLambertMaterial({ color, map, flatShading: true });
}
