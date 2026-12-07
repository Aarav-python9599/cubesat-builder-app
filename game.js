// CubeSat Builder 3D: game logic. Requires three.js (r128) loaded before this file.

// ================= Data =================
const PARTS = [
  { id: "solar", name: "Solar panel",         mass: 0.08, power: 0.0, color: "#2c5fb3" },
  { id: "obc",   name: "Computer",            mass: 0.08, power: 0.5, color: "#2e7d32" },
  { id: "eps",   name: "Power system",        mass: 0.15, power: 0.3, color: "#558b2f" },
  { id: "batt",  name: "Battery pack",        mass: 0.35, power: 0.0, color: "#4a4f5c" },
  { id: "adcs",  name: "Reaction wheel",      mass: 0.25, power: 1.2, color: "#9e9e9e" },
  { id: "uhf",   name: "UHF radio",           mass: 0.10, power: 2.0, color: "#263238" },
  { id: "sband", name: "S-band transmitter",  mass: 0.20, power: 6.0, color: "#c9a227" },
  { id: "cam",   name: "Camera",              mass: 0.30, power: 2.5, color: "#111111" },
  { id: "prop",  name: "Cold gas propulsion", mass: 0.40, power: 0.5, color: "#b0bec5" }
];
const P = Object.fromEntries(PARTS.map(p => [p.id, p]));
const REQUIRED = ["obc", "eps", "batt"];
const OPTIONAL = ["adcs", "uhf", "sband", "cam", "prop"];
const INTERNAL = new Set(["obc", "eps", "batt", "adcs"]);   // mounted inside the frame
const FORMS = {
  1: { label: "1U", units: 1, maxMass: 1.33 },
  2: { label: "2U", units: 2, maxMass: 2.66 },
  3: { label: "3U", units: 3, maxMass: 4.00 }
};
const PANEL_POWER = 2.5;
const W = 2.2, HW = 1.1, LEVEL = 2.4;
const OPEN_ANGLE = Math.PI * 0.44;
const TILE = 220;
const HOME = { obc: [-0.55, -0.55], eps: [0.55, -0.55], batt: [-0.55, 0.55] };

const START_LIVES = 3;
const BASE_POINTS = 100;
const SPEED_TARGET = 60;      // seconds; faster builds earn a bonus
const OP_POINTS = 10;         // per required operation
const EXTRA_PENALTY = 10;     // per extra part

const JOBS = {
  photo:    { name: "Earth photo",     needs: ["cam"],          power: 2.5 },
  downlink: { name: "Data downlink",   needs: ["uhf", "sband"], power: 1.5 },
  burn:     { name: "Orbit burn",      needs: ["prop"],         power: 0.5 },
  attitude: { name: "Pointing adjust", needs: ["adcs"],         power: 1.2 },
  ping:     { name: "Beacon ping",     needs: ["uhf"],          power: 2.0 }
};

// Small line drawings that show each procedure
const OP_ICONS = {
  photo: `<svg viewBox="0 0 40 40"><rect x="5" y="12" width="30" height="20" rx="3" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M14 12 L17 8 H23 L26 12" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="20" cy="22" r="6" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>`,
  downlink: `<svg viewBox="0 0 40 40"><path d="M10 16 A14 14 0 0 1 30 16" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M14 22 A8 8 0 0 1 26 22" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="20" cy="24" r="3" fill="currentColor"/><line x1="20" y1="27" x2="20" y2="36" stroke="currentColor" stroke-width="2.5"/></svg>`,
  burn: `<svg viewBox="0 0 40 40"><rect x="12" y="6" width="16" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M14 20 Q20 38 26 20 Z" fill="currentColor"/></svg>`,
  attitude: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="46 10"/><path d="M30 6 L34 13 L27 13 Z" fill="currentColor"/></svg>`,
  ping: `<svg viewBox="0 0 40 40"><line x1="20" y1="18" x2="20" y2="34" stroke="currentColor" stroke-width="2.5"/><circle cx="20" cy="16" r="3" fill="currentColor"/><path d="M11 8 A12 12 0 0 0 11 22" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M29 8 A12 12 0 0 1 29 22" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>`
};

const TEST_LABELS = { electrical: "Electrical", weigh: "Weigh", vacuum: "Vacuum chamber" };

// ================= Helpers =================
const $ = id => document.getElementById(id);
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const count = id => items.filter(i => i.id === id).length;
const hasAny = ids => ids.some(id => count(id) > 0);
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// ================= Materials =================
function solarTexture() {
  const cv = document.createElement("canvas");
  cv.width = 512; cv.height = 512;
  const x = cv.getContext("2d");
  x.fillStyle = "#9aa3ae"; x.fillRect(0, 0, 512, 512);
  const pad = 18, inner = 512 - pad * 2, cols = 6, rows = 8;
  x.fillStyle = "#0a2a6b"; x.fillRect(pad, pad, inner, inner);
  const cw = inner / cols, ch = inner / rows;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const gx = pad + k * cw, gy = pad + r * ch;
    const g = x.createLinearGradient(gx, gy, gx + cw, gy + ch);
    g.addColorStop(0, "#2a5fbf"); g.addColorStop(1, "#11367f");
    x.fillStyle = g;
    x.fillRect(gx + 3, gy + 3, cw - 6, ch - 6);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

const M = {
  alu:   new THREE.MeshStandardMaterial({ color: 0xc5cdd8, metalness: 0.9, roughness: 0.35 }),
  dark:  new THREE.MeshStandardMaterial({ color: 0x1b1f27, metalness: 0.5, roughness: 0.5 }),
  pcb:   new THREE.MeshStandardMaterial({ color: 0x14622e, roughness: 0.55 }),
  chip:  new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.4 }),
  gold:  new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 1.0, roughness: 0.25 }),
  cell:  new THREE.MeshStandardMaterial({ color: 0x2c3a4d, metalness: 0.7, roughness: 0.35 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x3a7bd5, metalness: 0.9, roughness: 0.05 }),
  board: new THREE.MeshStandardMaterial({ color: 0x2a3340, metalness: 0.4, roughness: 0.6 }),
  shell: new THREE.MeshStandardMaterial({ color: 0x9fb3c8, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }),
  solar: new THREE.MeshStandardMaterial({ map: solarTexture(), metalness: 0.35, roughness: 0.3, side: THREE.DoubleSide })
};

// ================= Part models =================
function buildModel(id) {
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m); return m;
  };
  switch (id) {
    case "obc": {
      add(new THREE.BoxGeometry(0.8, 0.03, 0.8), M.pcb, 0, 0.015, 0);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
        add(new THREE.BoxGeometry(0.13, 0.05, 0.13), M.chip, -0.22 + c * 0.22, 0.055, -0.22 + r * 0.22);
      for (let i = 0; i < 8; i++) add(new THREE.BoxGeometry(0.03, 0.04, 0.05), M.gold, -0.35 + i * 0.1, 0.05, 0.36);
      break;
    }
    case "eps": {
      add(new THREE.BoxGeometry(0.8, 0.03, 0.8), M.pcb, 0, 0.015, 0);
      add(new THREE.BoxGeometry(0.6, 0.16, 0.22), M.alu, 0, 0.11, 0.2);
      for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.05, 0.18, 0.2), M.alu, -0.22 + i * 0.14, 0.2, 0.2);
      for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 16), M.gold, -0.2 + i * 0.2, 0.12, -0.2);
      break;
    }
    case "batt": {
      add(new THREE.BoxGeometry(0.8, 0.06, 0.6), M.dark, 0, 0.03, 0);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
        const x = -0.2 + c * 0.4, z = -0.14 + r * 0.28;
        add(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 24), M.cell, x, 0.31, z);
        add(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), M.gold, x, 0.575, z);
      }
      break;
    }
    case "adcs": {
      add(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 40), M.alu, 0, 0.08, 0);
      add(new THREE.TorusGeometry(0.3, 0.03, 10, 40), M.dark, 0, 0.16, 0, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 20), M.dark, 0, 0.1, 0);
      for (let i = 0; i < 3; i++) {
        const a = i * (Math.PI * 2 / 3);
        add(new THREE.CylinderGeometry(0.025, 0.025, 0.46, 10), M.gold, Math.cos(a) * 0.3, 0.08, Math.sin(a) * 0.3, Math.PI / 2, 0, a);
      }
      break;
    }
    case "uhf": {
      add(new THREE.BoxGeometry(0.7, 0.22, 0.55), M.dark, 0, 0.11, 0);
      add(new THREE.BoxGeometry(0.66, 0.02, 0.5), M.alu, 0, 0.23, 0);
      add(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 10), M.dark, 0.22, 0.73, 0);
      for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.08, 0.06, 0.08), M.gold, -0.2 + i * 0.15, 0.05, 0.3);
      break;
    }
    case "sband": {
      add(new THREE.BoxGeometry(0.8, 0.22, 0.7), M.alu, 0, 0.11, 0);
      add(new THREE.BoxGeometry(0.7, 0.03, 0.62), M.gold, 0, 0.235, 0);
      add(new THREE.BoxGeometry(0.22, 0.02, 0.22), M.dark, 0, 0.25, 0);
      break;
    }
    case "cam": {
      add(new THREE.BoxGeometry(0.7, 0.5, 0.5), M.dark, 0, 0, 0);
      add(new THREE.CylinderGeometry(0.17, 0.19, 0.4, 36), M.chip, 0, 0, 0.45, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 36), M.alu, 0, 0, 0.66, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 36), M.glass, 0, 0, 0.67, Math.PI / 2, 0, 0);
      break;
    }
    case "prop": {
      add(new THREE.CylinderGeometry(0.3, 0.3, 1.3, 36), M.alu, 0, 0.65, 0);
      add(new THREE.BoxGeometry(0.4, 0.2, 0.4), M.dark, 0, 1.4, 0);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        add(new THREE.CylinderGeometry(0.08, 0.04, 0.22, 16), M.dark, Math.cos(a) * 0.22, -0.11, Math.sin(a) * 0.22);
      }
      break;
    }
    case "solar": {
      add(new THREE.BoxGeometry(1.9, 0.06, 1.9), M.alu, 0, 0, -0.03);
      add(new THREE.PlaneGeometry(1.8, 1.8), M.solar, 0, 0, 0.005);
      break;
    }
  }
  return g;
}

// ================= Scene =================
const sceneEl = $("scene");
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
sceneEl.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
scene.add(new THREE.HemisphereLight(0xdfeaff, 0x0a1424, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(5, 9, 6); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -6; sun.shadow.camera.right = 6;
sun.shadow.camera.top = 6; sun.shadow.camera.bottom = -6;
scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(7, 48), new THREE.MeshStandardMaterial({ color: 0x0c1830, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const grid = new THREE.GridHelper(12, 24, 0x1f3a5f, 0x13243d);
scene.add(grid);
const cube = new THREE.Group();
cube.rotation.set(-0.2, 0.6, 0);
scene.add(cube);

function resize() {
  const w = sceneEl.clientWidth, h = sceneEl.clientHeight;
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = w + "px";
  renderer.domElement.style.height = h + "px";
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);

// ================= Parts bench tiles (one shared offscreen renderer) =================
const tileR = new THREE.WebGLRenderer({ antialias: true, alpha: true });
tileR.setPixelRatio(1);
tileR.setSize(TILE, TILE, false);
const tileScene = new THREE.Scene();
tileScene.add(new THREE.HemisphereLight(0xffffff, 0x223344, 1.0));
const tileSun = new THREE.DirectionalLight(0xffffff, 1.2);
tileSun.position.set(3, 5, 4);
tileScene.add(tileSun);
const tileCam = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
tileCam.position.set(0, 0.5, 4.2);
tileCam.lookAt(0, 0, 0);

function fitModel(g) {
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  g.position.sub(c);
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.scale.setScalar(1.6 / Math.max(size.x, size.y, size.z));
  return wrap;
}

const tiles = {};
PARTS.forEach(p => {
  const el = document.createElement("div");
  el.className = "tile";
  const cv = document.createElement("canvas");
  cv.width = TILE; cv.height = TILE;
  const lbl = document.createElement("div");
  lbl.className = "lbl";
  lbl.innerHTML = `${p.name}<small>${p.mass} kg · ${p.power} W</small>`;
  el.appendChild(cv); el.appendChild(lbl);
  $("bench").appendChild(el);
  el.addEventListener("pointerdown", e => startDrag(e, p.id, "part"));
  const holder = new THREE.Group();
  holder.add(fitModel(buildModel(p.id)));
  holder.visible = false;
  tileScene.add(holder);
  tiles[p.id] = { el, ctx: cv.getContext("2d"), holder };
});

function renderTiles() {
  PARTS.forEach(p => {
    const t = tiles[p.id];
    PARTS.forEach(q => tiles[q.id].holder.visible = false);
    t.holder.visible = true;
    t.holder.rotation.y += 0.036;   // rendered every 3rd frame, so step 3x to keep the same speed
    tileR.render(tileScene, tileCam);
    t.ctx.clearRect(0, 0, TILE, TILE);
    t.ctx.drawImage(tileR.domElement, 0, 0, TILE, TILE);
    t.holder.visible = false;
  });
}

// Operations bench: square tiles with a small drawing of each procedure
const opsTiles = {};
Object.keys(JOBS).forEach(jid => {
  const j = JOBS[jid];
  const el = document.createElement("div");
  el.className = "tile op";
  el.innerHTML = `<div class="opicon">${OP_ICONS[jid]}</div>
    <div class="lbl">${j.name}<small>needs ${j.needs.map(id => P[id].name).join(" or ")}</small></div>`;
  el.addEventListener("pointerdown", e => startDrag(e, jid, "job"));
  $("opsBench").appendChild(el);
  opsTiles[jid] = el;
});

// ================= CubeSat structure =================
function buildFrame(H) {
  const g = new THREE.Group();
  const t = 0.07, hh = H / 2;
  const bar = (sx, sy, sz, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), M.alu);
    m.position.set(x, y, z); m.castShadow = true; g.add(m);
  };
  [-1, 1].forEach(a => [-1, 1].forEach(b => bar(t, H, t, a * HW, 0, b * HW)));
  [-1, 1].forEach(sy => {
    [-1, 1].forEach(sz => bar(W, t, t, 0, sy * hh, sz * HW));
    [-1, 1].forEach(sx => bar(t, t, W, sx * HW, sy * hh, 0));
  });
  return g;
}

function placeOnFace(g, face, lateral, hh) {
  const axis = face[1].toLowerCase(), s = face[0] === "+" ? 1 : -1;
  const box = new THREE.Box3().setFromObject(g);
  const ctr = box.getCenter(new THREE.Vector3());
  const target = { x: lateral, y: 0, z: 0 };
  target[axis] = s * (axis === "y" ? hh : HW);
  const shift = { x: target.x - ctr.x, y: target.y - ctr.y, z: target.z - ctr.z };
  if (s > 0) shift[axis] = target[axis] + 0.02 - box.min[axis];
  else shift[axis] = target[axis] - 0.02 - box.max[axis];
  g.position.set(shift.x, shift.y, shift.z);
}

function placeInside(g, x, z, bottomY) {
  const box = new THREE.Box3().setFromObject(g);
  const c = box.getCenter(new THREE.Vector3());
  g.position.set(x - c.x, bottomY - box.min.y, z - c.z);
}

function tag(obj, uid) {
  obj.traverse(c => { c.userData.uid = uid; if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
}

let hinges = [];
function addSolarPanel(side, y, rowH, uid) {
  const n = new THREE.Vector3(side, 0, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const hd = new THREE.Vector3().crossVectors(up, n).normalize();
  const basis = new THREE.Matrix4().makeBasis(hd, up, n);
  const base = new THREE.Group();
  base.quaternion.setFromRotationMatrix(basis);
  const center = n.clone().multiplyScalar(HW + 0.03).add(new THREE.Vector3(0, y, 0));
  base.position.copy(center).addScaledVector(hd, -0.95);
  const hinge = new THREE.Group();
  base.add(hinge);
  hinge.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, rowH - 0.1, 0.06), M.alu));
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.9, rowH - 0.1), M.solar);
  panel.position.set(0.95, 0, 0);
  hinge.add(panel);
  tag(base, uid);
  cube.add(base);
  hinges.push(hinge);
}

// ================= Game state =================
let items = [];              // { id, uid }
let uidSeq = 1;
let order = null;            // { form, ids, panels, ops }
let lives = START_LIVES, score = 0, built = 0;
let running = false, shiftStart = 0, buildStart = 0;
let zoom = 1, openT = 0, openTarget = 0;
let buildVer = 0;            // changes with every build change, so late test results are ignored
let tests = { electrical: "idle", weigh: "idle", vacuum: "idle" };
let reqQueue = [];           // job id per required slot
let drag = null, press = null;
let tutIdx = 0, tutTimer = null;

// ================= Orders =================
function opsFor(ids) {
  const usable = Object.keys(JOBS).filter(j => JOBS[j].needs.some(id => ids.includes(id)));
  return shuffle(usable).slice(0, 2 + (Math.random() < 0.5 ? 1 : 0));
}

function randomOrder() {
  for (let t = 0; t < 300; t++) {
    const form = [1, 2, 3][Math.floor(Math.random() * 3)];
    const extras = shuffle(OPTIONAL).slice(0, 1 + Math.floor(Math.random() * OPTIONAL.length));
    const ids = [...REQUIRED, ...extras];
    const power = ids.reduce((a, id) => a + P[id].power, 0);
    const panels = Math.max(1, Math.ceil(power / PANEL_POWER));
    const mass = ids.reduce((a, id) => a + P[id].mass, 0) + panels * P.solar.mass;
    if (mass <= FORMS[form].maxMass) return { form, ids, panels, ops: opsFor(ids) };
  }
  return { form: 3, ids: [...REQUIRED, "uhf"], panels: 1, ops: ["ping"] };
}

// ================= Build changes =================
function invalidate() {
  buildVer++;
  tests = { electrical: "idle", weigh: "idle", vacuum: "idle" };
  reqQueue = reqQueue.map(j => (j && !hasAny(JOBS[j].needs)) ? null : j);
}

function rebuild() {
  invalidate();
  while (cube.children.length) {
    const ch = cube.children.pop();
    ch.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  hinges = [];
  const form = order ? order.form : 1;
  const units = FORMS[form].units;
  const H = units * LEVEL, hh = H / 2;

  cube.add(buildFrame(H));
  cube.add(new THREE.Mesh(new THREE.BoxGeometry(W, H, W), M.shell));
  for (let l = 0; l < units; l++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(W - 0.25, 0.04, W - 0.25), M.board);
    b.position.y = -hh + l * LEVEL + 0.3;
    b.receiveShadow = true;
    cube.add(b);
  }
  const boardTop = -hh + 0.32;

  const seenInternal = {};
  items.filter(i => INTERNAL.has(i.id)).forEach(it => {
    const k = seenInternal[it.id] || 0;
    seenInternal[it.id] = k + 1;
    const g = buildModel(it.id);
    if (it.id === "adcs") {
      const wheelBottom = boardTop + 0.55 + k * 0.55;
      placeInside(g, 0, 0, wheelBottom);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, wheelBottom - boardTop, 10), M.alu);
      post.position.set(0, (wheelBottom + boardTop) / 2, 0);
      cube.add(post);
    } else {
      const [hx, hz] = HOME[it.id];
      placeInside(g, hx, hz, boardTop + k * 0.85);
    }
    tag(g, it.uid);
    cube.add(g);
  });

  const ext = { cam: "+Z", sband: "-Z", uhf: "+Y", prop: "-Y" };
  Object.keys(ext).forEach(type => {
    const same = items.filter(i => i.id === type);
    same.forEach((it, idx) => {
      const lateral = (idx - (same.length - 1) / 2) * 0.9;
      const g = buildModel(type);
      placeOnFace(g, ext[type], lateral, hh);
      tag(g, it.uid);
      cube.add(g);
    });
  });

  const solars = items.filter(i => i.id === "solar");
  const perSide = [Math.ceil(solars.length / 2), Math.floor(solars.length / 2)];
  const used = [0, 0];
  solars.forEach((it, i) => {
    const sIdx = i % 2;
    const side = sIdx === 0 ? 1 : -1;
    const rowIdx = used[sIdx]++;
    const rowH = H / perSide[sIdx];
    const y = -hh + (rowIdx + 0.5) * rowH;
    addSolarPanel(side, y, rowH, it.uid);
  });

  floor.position.y = -hh - 0.05;
  grid.position.y = -hh - 0.04;
  camera.userData.base = 6 + units * 1.2;
}

function totals() {
  return {
    mass: items.reduce((a, i) => a + P[i.id].mass, 0),
    power: items.reduce((a, i) => a + P[i.id].power, 0),
    gen: count("solar") * PANEL_POWER
  };
}

// ================= Testing station =================
function runTest(kind) {
  if (!running) return;
  if (tests[kind] === "running" || tests[kind] === "pass") return;
  if (kind === "vacuum") {
    if (tests.electrical !== "pass" || tests.weigh !== "pass") {
      feedback("Pass the electrical and weigh tests before the vacuum chamber.", false);
      return;
    }
    if (openTarget !== 1 || openT < 0.9) {
      feedback("Open the solar panels before the vacuum chamber test.", false);
      return;
    }
  }
  const ver = buildVer;
  tests[kind] = "running";
  feedback(`${TEST_LABELS[kind]} test running...`, null);
  renderAll();
  setTimeout(() => finishTest(kind, ver), 1200);
}

function finishTest(kind, ver) {
  if (ver !== buildVer || !running) return;
  const { mass, power, gen } = totals();
  const cap = FORMS[order.form].maxMass;
  let ok = true, msg = "";
  if (kind === "electrical") {
    const missing = REQUIRED.filter(id => !count(id)).map(id => P[id].name);
    if (missing.length) { ok = false; msg = "Missing: " + missing.join(", ") + "."; }
    else if (gen <= 0) { ok = false; msg = "No solar generation. Add panels."; }
    else if (power > gen) { ok = false; msg = `Load ${power.toFixed(1)} W is more than ${gen.toFixed(1)} W generated.`; }
    else msg = "Required parts present and the power bus balances.";
  } else if (kind === "weigh") {
    if (mass > cap) { ok = false; msg = `${mass.toFixed(2)} kg is over the ${cap.toFixed(2)} kg limit.`; }
    else msg = `${mass.toFixed(2)} kg, within the ${cap.toFixed(2)} kg limit.`;
  } else {
    if (!count("obc")) { ok = false; msg = "No on-board computer to run the chamber cycle."; }
    else msg = "Panels deployed and the thermal cycle held.";
  }
  tests[kind] = ok ? "pass" : "fail";
  feedback(`${TEST_LABELS[kind]} test ${ok ? "PASSED" : "FAILED"}. ${msg}`, ok);
  renderAll();
}

function renderTests() {
  const prereq = tests.electrical === "pass" && tests.weigh === "pass" && openTarget === 1 && openT >= 0.9;
  ["electrical", "weigh", "vacuum"].forEach(k => {
    const el = $("st-" + k), st = tests[k];
    el.className = "station " + st + (k === "vacuum" && st === "idle" && !prereq ? " locked" : "");
    const text = { idle: "Not run", running: "Running...", pass: "Passed", fail: "Failed. Click to retry." }[st];
    $("sts-" + k).textContent = (st === "idle" && k === "vacuum" && !prereq)
      ? "Needs tests 1 and 2 and open panels" : text;
  });
}

// ================= Mission operations queue =================
function placeJobInReq(i, jid) {
  if (!running) return;
  if (jid !== order.ops[i]) {
    feedback(`Requirement ${i + 1} calls for ${JOBS[order.ops[i]].name}. Try another operation.`, false);
    return;
  }
  if (!hasAny(JOBS[jid].needs)) {
    feedback(`${JOBS[jid].name} needs ${JOBS[jid].needs.map(id => P[id].name).join(" or ")} installed first.`, false);
    return;
  }
  reqQueue[i] = jid;
  feedback(`${JOBS[jid].name} matches requirement ${i + 1}.`, true);
}

function renderReqQueue() {
  const el = $("reqSlots");
  el.innerHTML = "";
  if (!order) { $("reqMsg").textContent = ""; return; }
  order.ops.forEach((jid, i) => {
    const filled = reqQueue[i];
    const d = document.createElement("div");
    d.className = "rslot" + (filled ? " filled" : "");
    d.dataset.req = i;
    d.innerHTML = `<div class="sn">Requirement ${i + 1}</div>` +
      (filled
        ? `<div class="jn">${JOBS[filled].name}</div><div class="ld">matched</div>`
        : `<div class="jn">${JOBS[jid].name}</div><div class="ld">drop here</div>`);
    d.addEventListener("click", () => {
      if (!running || !reqQueue[i]) return;
      reqQueue[i] = null;
      feedback(`Requirement ${i + 1} cleared.`, null);
      renderAll();
    });
    el.appendChild(d);
  });
  const done = reqQueue.filter(Boolean).length;
  $("reqMsg").textContent = `${done} / ${order.ops.length} requirements matched.`;
}

// ================= UI =================
function renderBlueprint() {
  if (!order) { $("blueprint").textContent = "Press Start to receive your first order."; return; }
  const counts = {}; items.forEach(i => counts[i.id] = (counts[i.id] || 0) + 1);
  const panels = counts.solar || 0;
  const solarChip = `<span class="chip ${panels >= order.panels ? "done" : ""}">Solar panels (${panels}/${order.panels})</span>`;
  const chips = solarChip + order.ids.map(id => `<span class="chip ${counts[id] ? "done" : ""}">${P[id].name}</span>`).join("");
  $("blueprint").innerHTML = `
    <div class="big">${FORMS[order.form].label} CubeSat</div>
    Max mass: <b>${FORMS[order.form].maxMass.toFixed(2)} kg</b><br>
    Solar panels: <b>${panels} / ${order.panels} needed</b><br><br>
    Required parts:<br>${chips}
    <br><br><span style="color:var(--muted);font-size:12px">Green means installed. Extra parts cost points.</span>`;
}

function renderMeters() {
  const { mass, power, gen } = totals();
  const cap = order ? FORMS[order.form].maxMass : 1;
  $("massText").textContent = `${mass.toFixed(2)} / ${cap.toFixed(2)} kg`;
  $("powerText").textContent = `${power.toFixed(1)} / ${gen.toFixed(1)} W`;
  $("massBar").style.width = Math.min(mass / cap, 1) * 100 + "%";
  $("massBar").style.background = mass > cap ? "var(--bad)" : "var(--ok)";
  $("powerBar").style.width = (gen > 0 ? Math.min(power / gen, 1) : (power > 0 ? 1 : 0)) * 100 + "%";
  $("powerBar").style.background = power > gen ? "var(--bad)" : "var(--ok)";
}

function renderBench() {
  PARTS.forEach(p => tiles[p.id].el.classList.toggle("disabled", !running));
  Object.keys(JOBS).forEach(jid => opsTiles[jid].classList.toggle("disabled", !running));
}

function renderHud() {
  $("lives").textContent = "♥".repeat(lives) + "♡".repeat(Math.max(0, START_LIVES - lives));
  $("score").textContent = score;
  $("built").textContent = built;
}

function renderAll() {
  renderBlueprint();
  renderBench();
  renderReqQueue();
  renderMeters();
  renderTests();
  renderHud();
  const hasItems = items.length > 0;
  $("launchBtn").disabled = !running || !hasItems;
  $("clearBtn").disabled = !running || !hasItems;
  const hasPanel = items.some(i => i.id === "solar");
  $("panelBtn").disabled = !running || !hasPanel;
  $("removePanelBtn").disabled = !running || !hasPanel;
}

function feedback(msg, ok) {
  const el = $("feedback");
  el.textContent = msg;
  el.className = ok === null ? "" : (ok ? "ok" : "bad");
}

function showRank(text) {
  const box = $("rankBox");
  box.textContent = text;
  box.hidden = false;
}

function updateBuildTimer() {
  $("buildTime").textContent = running ? fmt((Date.now() - buildStart) / 1000) : "0:00";
}

// ================= Drag and drop =================
function startDrag(e, id, type) {
  if (!running) return;
  e.preventDefault();
  drag = { id, type };
  const gh = $("ghost");
  gh.textContent = type === "job" ? JOBS[id].name : P[id].name;
  gh.style.display = "block";
  gh.style.left = e.clientX + "px";
  gh.style.top = e.clientY + "px";
}

window.addEventListener("pointermove", e => {
  if (!drag) return;
  const gh = $("ghost");
  gh.style.left = e.clientX + "px";
  gh.style.top = e.clientY + "px";
});

window.addEventListener("pointerup", e => {
  if (!drag) return;
  const r = renderer.domElement.getBoundingClientRect();
  const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  if (drag.type === "job") {
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const rs = under && under.closest(".rslot");
    if (rs) placeJobInReq(+rs.dataset.req, drag.id);
    else feedback("Drop the operation onto a mission queue slot.", false);
  } else if (inside) {
    items.push({ id: drag.id, uid: uidSeq++ });
    feedback(`${P[drag.id].name} installed.`, null);
    rebuild();
  } else {
    feedback("Drop the part onto the CubeSat.", false);
  }
  drag = null;
  $("ghost").style.display = "none";
  renderAll();
});

// ================= Interact with the CubeSat =================
const dom = renderer.domElement;
const ray = new THREE.Raycaster();
const mouse = new THREE.Vector2();

function pickUid(e) {
  const r = dom.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  ray.setFromCamera(mouse, camera);
  const hits = ray.intersectObjects(cube.children, true);
  for (const h of hits) if (h.object.userData.uid !== undefined) return h.object.userData.uid;
  return null;
}

dom.addEventListener("pointerdown", e => {
  dom.setPointerCapture(e.pointerId);
  press = { x: e.clientX, y: e.clientY, moved: 0, uid: pickUid(e) };
});
dom.addEventListener("pointermove", e => {
  if (!press) return;
  const dx = e.clientX - press.x, dy = e.clientY - press.y;
  press.moved += Math.abs(dx) + Math.abs(dy);
  press.x = e.clientX; press.y = e.clientY;
  if (press.moved > 4) {
    cube.rotation.y += dx * 0.01;
    cube.rotation.x = Math.max(-1.2, Math.min(1.2, cube.rotation.x + dy * 0.01));
  }
});
dom.addEventListener("pointerup", () => {
  if (press && press.moved <= 4 && press.uid !== null && running) {
    const item = items.find(i => i.uid === press.uid);
    if (item && item.id === "solar") {
      openTarget = openTarget ? 0 : 1;
      feedback(openTarget ? "Solar panels opening." : "Solar panels closing.", null);
    } else if (item) {
      items = items.filter(i => i.uid !== press.uid);
      feedback("Part removed.", null);
      rebuild();
    }
    renderAll();
  }
  press = null;
});
dom.addEventListener("wheel", e => {
  e.preventDefault();
  zoom = Math.max(0.5, Math.min(1.8, zoom + e.deltaY * 0.001));
}, { passive: false });

$("panelBtn").addEventListener("click", () => {
  openTarget = openTarget ? 0 : 1;
  feedback(openTarget ? "Solar panels opening." : "Solar panels closing.", null);
  renderAll();
});
$("removePanelBtn").addEventListener("click", () => {
  const solars = items.filter(i => i.id === "solar");
  if (!solars.length) return;
  const last = solars[solars.length - 1];
  items = items.filter(i => i.uid !== last.uid);
  feedback("Last solar panel removed.", null);
  rebuild(); renderAll();
});
$("clearBtn").addEventListener("click", () => {
  if (!running) return;
  items = []; openTarget = 0; rebuild();
  feedback("Assembly cleared.", null);
  renderAll();
});
["electrical", "weigh", "vacuum"].forEach(k => {
  $("st-" + k).addEventListener("click", () => runTest(k));
});

// ================= Shift and launch rules =================
function newOrder() {
  order = randomOrder();
  items = [];
  openTarget = 0;
  reqQueue = new Array(order.ops.length).fill(null);
  buildStart = Date.now();
  $("rankBox").hidden = true;
  rebuild();
  feedback("New blueprint received. Build it, test it, run its operations, and launch.", null);
}

// A rejected launch costs one life. Running out of lives ends the shift.
function rejectLaunch(msg) {
  lives--;
  feedback(`${msg} Life lost. ${lives} left.`, false);
  if (lives <= 0) {
    endShift();
    return;
  }
  renderAll();
}

function launch() {
  if (!running) return;
  const notPassed = Object.keys(tests).filter(k => tests[k] !== "pass");
  if (notPassed.length) {
    rejectLaunch("Launch rejected: pass the testing station first (" + notPassed.map(k => TEST_LABELS[k]).join(", ") + " not passed).");
    return;
  }
  if (!order.ops.every((jid, i) => reqQueue[i] === jid)) {
    rejectLaunch("Launch rejected: the mission operations queue does not match the requirements.");
    return;
  }

  const counts = {}; items.forEach(i => counts[i.id] = (counts[i.id] || 0) + 1);
  const { mass, power, gen } = totals();
  const cap = FORMS[order.form].maxMass;
  const problems = [];
  const missing = order.ids.filter(id => !counts[id]).map(id => P[id].name);
  if (missing.length) problems.push("missing " + missing.join(", "));
  const panels = counts.solar || 0;
  if (panels < order.panels) problems.push(`need ${order.panels - panels} more solar panel(s)`);
  if (mass > cap) problems.push(`over mass by ${(mass - cap).toFixed(2)} kg`);
  if (power > gen) problems.push(`power short by ${(power - gen).toFixed(1)} W`);
  if (problems.length) {
    rejectLaunch("Launch rejected: " + problems.join("; ") + ".");
    return;
  }

  // Accepted
  let extra = 0;
  Object.keys(counts).forEach(id => {
    if (id === "solar") return;
    extra += order.ids.includes(id) ? counts[id] - 1 : counts[id];
  });
  const elapsed = (Date.now() - buildStart) / 1000;
  const speedBonus = Math.max(0, Math.round(SPEED_TARGET - elapsed));
  const gain = Math.max(10, BASE_POINTS + speedBonus + order.ops.length * OP_POINTS - extra * EXTRA_PENALTY);
  score += gain;
  built++;
  feedback(`Launch accepted! +${gain} points (built in ${fmt(elapsed)}).`, true);
  submitScore(score, built, true);
  newOrder();
  renderAll();
}

function startShift() {
  const name = getName();
  localStorage.setItem("cubesat-engineer", name);
  lives = START_LIVES; score = 0; built = 0;
  running = true;
  shiftStart = Date.now();
  openTarget = 0; openT = 0;
  newOrder();
  renderAll();
}

async function endShift() {
  running = false;
  renderAll();
  const avg = built ? (Date.now() - shiftStart) / 1000 / built : 0;
  const result = await postScore(score, built, avg);
  $("endBuilt").textContent = built;
  $("endScore").textContent = score;
  $("endRank").textContent = result
    ? `Your best place: #${result.rank} of ${result.total} engineers.`
    : "Leaderboard unavailable right now.";
  $("endOverlay").classList.add("show");
}

// Leaderboard is stored in this browser (localStorage). No server is needed.
const LB_KEY = "cubesat-leaderboard";

function loadBoard() {
  try { return JSON.parse(localStorage.getItem(LB_KEY)) || {}; } catch (err) { return {}; }
}

function saveBoard(board) {
  try { localStorage.setItem(LB_KEY, JSON.stringify(board)); } catch (err) { /* storage full or blocked */ }
}

// Highest score first. Ties go to the faster average build time.
function rankedBoard(board) {
  return Object.values(board).sort((a, b) =>
    b.score - a.score || a.avgBuildSeconds - b.avgBuildSeconds
  );
}

async function postScore(sc, bt, avg) {
  try {
    const name = getName();
    const board = loadBoard();
    const previous = board[name];
    if (!previous || sc > previous.score) {
      board[name] = {
        name,
        score: Math.max(0, Math.min(100000, Math.floor(sc))),
        built: Math.max(0, Math.min(10000, Math.floor(bt))),
        avgBuildSeconds: Math.max(0, Math.min(100000, Number(avg) || 0)),
        updated: Date.now()
      };
      saveBoard(board);
    }
    const list = rankedBoard(board);
    const rank = list.findIndex(e => e.name === name) + 1;
    return { rank, total: list.length, top: list.slice(0, 10) };
  } catch (err) {
    return null;
  }
}

// Called after each accepted CubeSat: shows the player's position right away
async function submitScore(sc, bt, justLaunched) {
  const avg = (Date.now() - shiftStart) / 1000 / Math.max(bt, 1);
  const result = await postScore(sc, bt, avg);
  if (!result) { showRank("Leaderboard unavailable right now."); return; }
  showRank(`Your position: #${result.rank} of ${result.total} engineers. Best score kept on the board.`);
}

function getName() {
  const typed = ($("playerName").value || "").trim();
  const raw = typed || localStorage.getItem("cubesat-engineer") || "Engineer";
  return raw.replace(/[^A-Za-z0-9 _.-]/g, "").trim().slice(0, 20) || "Engineer";
}

// ================= Leaderboard =================
async function openLeaderboard() {
  $("lbOverlay").classList.add("show");
  $("lbList").innerHTML = `<tr><td colspan="5">Loading...</td></tr>`;
  try {
    const list = rankedBoard(loadBoard());
    const d = { top: list.slice(0, 10), total: list.length };
    if (!d.top.length) {
      $("lbList").innerHTML = `<tr><td colspan="5">No scores yet. Be the first!</td></tr>`;
      return;
    }
    $("lbList").innerHTML = d.top.map((e, i) =>
      `<tr><td>${i + 1}</td><td>${escapeHtml(e.name)}</td><td>${e.score}</td><td>${e.built}</td><td>${e.avgBuildSeconds ? fmt(e.avgBuildSeconds) : "-"}</td></tr>`
    ).join("");
  } catch (err) {
    $("lbList").innerHTML = `<tr><td colspan="5">Leaderboard unavailable right now.</td></tr>`;
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ================= Tutorial (runs automatically on open) =================
const TUT = [
  { sel: "#bench", text: "Drag parts from the bench onto the CubeSat. Each tile shows a spinning model of the part." },
  { sel: "#scene", text: "Drag the CubeSat to turn it. Click a solar panel to open or close it. Click another part to remove it." },
  { sel: "#st-electrical", text: "Test the CubeSat in order at the testing station: electrical, then weigh, then vacuum chamber." },
  { sel: "#opsBench", text: "The operations bench lists every procedure. Drag each one the blueprint asks for." },
  { sel: "#reqSlots", text: "The mission operations queue shows what the blueprint requires. Drop the matching operations into its slots, in order." },
  { sel: "#lives", text: "You have three lives. Each rejected launch costs one. When they run out, the shift ends and you can restart." },
  { sel: "#launchBtn", text: "When the tests pass and the queue matches, launch. Your position on the leaderboard appears after each CubeSat." }
];

function runTutorial() {
  tutIdx = 0;
  $("tutorial").classList.add("show");
  showTutStep();
}

function showTutStep() {
  document.querySelectorAll(".tut-hl").forEach(e => e.classList.remove("tut-hl"));
  clearTimeout(tutTimer);
  if (tutIdx >= TUT.length) { endTutorial(); return; }
  const s = TUT[tutIdx];
  const target = document.querySelector(s.sel);
  if (target) {
    target.classList.add("tut-hl");
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  $("tutStep").textContent = `Step ${tutIdx + 1} of ${TUT.length}`;
  $("tutText").textContent = s.text;
  tutTimer = setTimeout(() => { tutIdx++; showTutStep(); }, 6000);
}

function endTutorial() {
  clearTimeout(tutTimer);
  document.querySelectorAll(".tut-hl").forEach(e => e.classList.remove("tut-hl"));
  $("tutorial").classList.remove("show");
  if (!running) $("startOverlay").classList.add("show");
}

// ================= Wiring =================
$("tutNext").addEventListener("click", () => { tutIdx++; showTutStep(); });
$("tutSkip").addEventListener("click", endTutorial);
$("tutBtn").addEventListener("click", () => {
  if (running) return;
  $("startOverlay").classList.remove("show");
  runTutorial();
});
$("startBtn").addEventListener("click", () => {
  $("startOverlay").classList.remove("show");
  startShift();
});
$("restartBtn").addEventListener("click", () => {
  $("endOverlay").classList.remove("show");
  startShift();
});
$("lbBtn").addEventListener("click", openLeaderboard);
$("endLbBtn").addEventListener("click", openLeaderboard);
$("lbClose").addEventListener("click", () => $("lbOverlay").classList.remove("show"));
$("launchBtn").addEventListener("click", launch);

// ================= Animation loop =================
let tileFrame = 0;
function loop() {
  openT += (openTarget - openT) * 0.08;
  hinges.forEach(h => h.rotation.y = -OPEN_ANGLE * openT);
  const base = camera.userData.base || 9;
  camera.position.set(0, 1.2, base * zoom);
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  if (++tileFrame % 3 === 0) renderTiles();   // bench previews don't need 60 fps
  requestAnimationFrame(loop);
}

// ================= Start =================
$("playerName").value = localStorage.getItem("cubesat-engineer") || "";
resize();
rebuild();
renderAll();
loop();
setInterval(updateBuildTimer, 500);
runTutorial();
