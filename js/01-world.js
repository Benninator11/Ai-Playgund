/* AI Playground – World
 * Renderer setup, scene, lighting, geometry helpers and island environment.
 * Shared classic-script scope: loaded in order by js/bootstrap.js.
 */
'use strict';

/* ===================== Konstanten ===================== */
const ISLAND_R = 150;
const WALK_R = 146.5;
const AI_R = 0.6;
const POND = { x: 13, z: -4, r: 7 };
const BRIDGE = { half: 9, deck: 1.1, height: 1.1 };
const RUIN = { x: -18, z: -14 };
const DETECT_R = 30;
const MAX_ITEMS = 120;
const MAX_CLIENTS = 7;
const NET_MS = 50;
const AI_MAX_HEALTH = 100;
const NEW_ITEM_TYPES = ['batteryPack', 'heartCrystal', 'megaStar', 'goldChest', 'coinMagnet', 'doubleXP', 'jumpBoost', 'repairDrone', 'turboBattery', 'sunShard', 'moonShard', 'luckCharm', 'radarPulse', 'teleportRune', 'frostShield', 'springCoil', 'mysteryBox', 'emerald', 'energyFlower', 'timeCrystal'];
const ITEM_TYPES = ['jumppad', 'campfire', 'crate', 'coin', 'beacon', 'energy', 'medkit', 'star', 'speed', 'shield'].concat(NEW_ITEM_TYPES);
const EQUIPMENT = ['none', 'jetpack', 'boots', 'hat'];
const BLOCK_R = { crate: 0.8, campfire: 0.65 };
const AI_MODES = ['balanced', 'explorer', 'collector', 'curious'];
const COLORS = [0xff5c7a, 0x4cd7ff, 0xffd23f, 0x8cff66, 0xc58bff, 0xff9f43, 0x3dffd0, 0xff7be5];

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function round2(v) { return Math.round(v * 100) / 100; }
function dist2d(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }
function cssColor(c) { return '#' + c.toString(16).padStart(6, '0'); }
function cleanName(n) {
  const s = typeof n === 'string' ? n.trim().slice(0, 16) : '';
  return s || 'Spieler';
}
/* Fester Zufallsgenerator: Jeder Spieler erzeugt exakt dieselbe Insel. */
function makeRng(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const worldRng = makeRng(1337);

/* ===================== Renderer, Szene, Licht ===================== */
const maxPixelRatio = window.matchMedia('(max-width: 700px)').matches ? 1.2 : 1.6;
let activePixelRatio = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
renderer.setPixelRatio(activePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.physicallyCorrectLights = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.insertBefore(renderer.domElement, document.body.firstChild);
const canvas = renderer.domElement;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ed8f5);
scene.fog = new THREE.FogExp2(0x9ed8f5, 0.0028);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 600);
camera.position.set(0, 20, 34);
camera.rotation.order = 'YXZ';

const ambientLight = new THREE.AmbientLight(0xbfd6ff, 0.55);
scene.add(ambientLight);
const hemisphereLight = new THREE.HemisphereLight(0xa6dfff, 0x53613d, 0.55);
scene.add(hemisphereLight);
const sun = new THREE.DirectionalLight(0xffe2b0, 1.05);
sun.position.set(35, 55, 25);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -128;
sun.shadow.camera.right = 128;
sun.shadow.camera.top = 128;
sun.shadow.camera.bottom = -128;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 150;
sun.shadow.bias = -0.0006;
scene.add(sun);

/* ===================== Hilfen für Meshes ===================== */
const materialCache = new Map();
function mat(color, emissive) {
  const key = color + '_' + (emissive || 0);
  if (!materialCache.has(key)) {
    materialCache.set(key, new THREE.MeshStandardMaterial({
      color: color, emissive: emissive || 0x000000, roughness: 0.85, metalness: 0.05, flatShading: true
    }));
  }
  return materialCache.get(key);
}
const geometryCache = new Map();
function geo(key, factory) {
  if (!geometryCache.has(key)) geometryCache.set(key, factory());
  return geometryCache.get(key);
}
function boxG(w, h, d) { return geo('b' + [w, h, d].join(), () => new THREE.BoxGeometry(w, h, d)); }
function cylG(a, b, h, s) { return geo('c' + [a, b, h, s].join(), () => new THREE.CylinderGeometry(a, b, h, s)); }
function coneG(r, h, s) { return geo('k' + [r, h, s].join(), () => new THREE.ConeGeometry(r, h, s)); }
function sphereG(r, w, h) { return geo('s' + [r, w, h].join(), () => new THREE.SphereGeometry(r, w, h)); }
function rockG(r) { return geo('r' + r, () => new THREE.DodecahedronGeometry(r, 0)); }
function mesh(geometry, material, x, y, z, parent) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  (parent || scene).add(m);
  return m;
}

/* ===================== Insel ===================== */
const placeSurfaces = [];

const grass = mesh(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R, 1, 64), mat(0x62bd4a), 0, -0.5, 0);
grass.castShadow = false;
placeSurfaces.push(grass);
mesh(new THREE.CylinderGeometry(ISLAND_R + 0.4, ISLAND_R + 3.5, 1.2, 56), mat(0xe8d08a), 0, -1.45, 0);
mesh(new THREE.CylinderGeometry(ISLAND_R + 3, ISLAND_R - 12, 8, 36), mat(0x8a6a4b), 0, -6, 0);

/* InstancedMesh bündelt tausende Grashalme und Blüten in wenige Draw Calls. */
const instanceTransform = new THREE.Object3D();
function createInstanceBatch(geometry, material, capacity, castsShadows) {
  const batch = new THREE.InstancedMesh(geometry, material, capacity);
  batch.count = 0;
  batch.castShadow = !!castsShadows;
  batch.receiveShadow = !!castsShadows;
  /* Three.js r128 hat noch nicht alle späteren InstancedMesh-Bounds-Hilfen. */
  batch.frustumCulled = false;
  scene.add(batch);
  return batch;
}
function addInstance(batch, x, y, z, sx, sy, sz, rotationY) {
  if (batch.count >= batch.instanceMatrix.count) return;
  instanceTransform.position.set(x, y, z);
  instanceTransform.rotation.set(0, rotationY || 0, 0);
  instanceTransform.scale.set(sx, sy, sz);
  instanceTransform.updateMatrix();
  batch.setMatrixAt(batch.count, instanceTransform.matrix);
  batch.count++;
}
function finishInstanceBatch(batch) {
  batch.instanceMatrix.needsUpdate = true;
  /* Neuere Three.js-Versionen können die Instanz-Bounds selbst berechnen.
     r128 besitzt diese Methode je nach Build noch nicht; dann bleibt Culling
     für diese kleinen Batches deaktiviert, damit nichts verschwindet. */
  if (typeof batch.computeBoundingSphere === 'function') batch.computeBoundingSphere();
}

const grassBatches = [
  createInstanceBatch(coneG(0.12, 0.45, 4), mat(0x4ea83c), 2500, false),
  createInstanceBatch(coneG(0.12, 0.45, 4), mat(0x78cc55), 2500, false)
];
const flowerBatches = [
  createInstanceBatch(sphereG(0.13, 6, 4), mat(0xfff08a), 500, false),
  createInstanceBatch(sphereG(0.13, 6, 4), mat(0xff9ac0), 500, false)
];
for (let i = 0; i < 2500; i++) {
  const a = worldRng() * Math.PI * 2;
  const r = Math.sqrt(worldRng()) * (ISLAND_R - 1.5);
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (dist2d(x, z, POND.x, POND.z) < POND.r + 1.5 || (Math.abs(x - POND.x) < 10.5 && Math.abs(z - POND.z) < 2.5)) continue;
  const grassColor = worldRng() > 0.5 ? 0 : 1;
  addInstance(grassBatches[grassColor], x, 0.2, z, 1, 1, 1, 0);
  if (worldRng() > 0.85) {
    const flowerColor = worldRng() > 0.5 ? 0 : 1;
    addInstance(flowerBatches[flowerColor], x + 0.3, 0.2, z + 0.2, 1, 1, 1, 0);
  }
}
grassBatches.concat(flowerBatches).forEach(finishInstanceBatch);

/* Ozean mit sanften Wellen */
const oceanSegments = window.matchMedia('(max-width: 700px)').matches ? 36 : 56;
const oceanGeometry = new THREE.PlaneGeometry(1500, 1500, oceanSegments, oceanSegments);
oceanGeometry.rotateX(-Math.PI / 2);
const ocean = new THREE.Mesh(oceanGeometry, new THREE.MeshStandardMaterial({
  color: 0x1f7fc4, roughness: 0.45, metalness: 0.15, flatShading: true
}));
ocean.position.y = -1.7;
ocean.receiveShadow = true;
scene.add(ocean);
let lastOceanUpdate = -1;
function updateOcean(t) {
  if (t - lastOceanUpdate < 1 / 24) return;
  lastOceanUpdate = t;
  const p = oceanGeometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setY(i, Math.sin(p.getX(i) * 0.12 + t * 1.3) * 0.22 + Math.cos(p.getZ(i) * 0.15 + t) * 0.18);
  }
  p.needsUpdate = true;
}

/* Teich */
const pondMesh = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 40), new THREE.MeshStandardMaterial({
  color: 0x35a7e8, roughness: 0.2, metalness: 0.2, transparent: true, opacity: 0.92
}));
pondMesh.rotation.x = -Math.PI / 2;
pondMesh.position.set(POND.x, 0.03, POND.z);
pondMesh.receiveShadow = true;
scene.add(pondMesh);
for (let i = 0; i < 46; i++) {
  const a = (i / 46) * Math.PI * 2;
  const x = POND.x + Math.cos(a) * (POND.r + 0.15);
  const z = POND.z + Math.sin(a) * (POND.r + 0.15);
  if (Math.abs(z - POND.z) < 1.9) continue;
  const stone = mesh(rockG(0.45), mat(0x9a9a92), x, 0.08, z);
  stone.scale.y = 0.55;
  stone.rotation.y = worldRng() * 3;
}

/* Holzbrücke */
function onBridgeDeck(x, z) {
  return Math.abs(x - POND.x) <= BRIDGE.half && Math.abs(z - POND.z) <= BRIDGE.deck;
}
function bridgeHeight(dx) {
  const u = dx / BRIDGE.half;
  return Math.max(0, BRIDGE.height * (1 - u * u)) + 0.12;
}
function groundHeight(x, z) {
  const dx = x - POND.x;
  if (Math.abs(dx) <= BRIDGE.half && Math.abs(z - POND.z) <= 1.6) return bridgeHeight(dx);
  return 0;
}
(function buildBridge() {
  const planks = 24;
  const step = (BRIDGE.half * 2) / planks;
  for (let i = 0; i < planks; i++) {
    const dx = -BRIDGE.half + step * (i + 0.5);
    const plank = mesh(boxG(step * 0.94, 0.16, 3.2), mat(i % 2 ? 0xa8743f : 0x966534),
      POND.x + dx, bridgeHeight(dx) - 0.08, POND.z);
    plank.rotation.z = Math.atan(-2 * BRIDGE.height * dx / (BRIDGE.half * BRIDGE.half));
    placeSurfaces.push(plank);
  }
  [-1.55, 1.55].forEach(side => {
    for (let i = 0; i <= 8; i++) {
      const dx = -BRIDGE.half + 0.4 + i * ((BRIDGE.half * 2 - 0.8) / 8);
      mesh(boxG(0.18, 1, 0.18), mat(0x6e4723), POND.x + dx, bridgeHeight(dx) + 0.4, POND.z + side);
      if (i < 8) {
        const next = dx + (BRIDGE.half * 2 - 0.8) / 8;
        const y1 = bridgeHeight(dx), y2 = bridgeHeight(next);
        const rail = mesh(boxG(Math.hypot(next - dx, y2 - y1), 0.13, 0.13), mat(0x7d5229),
          POND.x + (dx + next) / 2, (y1 + y2) / 2 + 0.9, POND.z + side);
        rail.rotation.z = Math.atan2(y2 - y1, next - dx);
      }
    }
  });
})();

/* Feste Hindernisse als Kreise */
const obstacles = [];
function addObstacle(x, z, r) { obstacles.push({ x: x, z: z, r: r }); }

function addBuildingWallObstacles(x, z, radius, doorHalfAngle, segments, obstacleRadius) {
  const doorAngle = Math.PI / 2; // +X direction
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    let delta = Math.atan2(Math.sin(angle - doorAngle), Math.cos(angle - doorAngle));
    if (Math.abs(delta) < doorHalfAngle + Math.PI / segments) continue;
    addObstacle(x + Math.sin(angle) * radius, z + Math.cos(angle) * radius, obstacleRadius);
  }
}

/* Steinruine */
(function buildRuin() {
  const floor = mesh(cylG(6, 6.2, 0.12, 10), mat(0xa7a595), RUIN.x, 0.04, RUIN.z);
  floor.castShadow = false;
  placeSurfaces.push(floor);
  const pillars = [[-4, -3, 4.2], [0, -4.5, 2.4], [4, -3, 3.6], [-4.5, 2, 1.5], [4.5, 2.2, 4.4]];
  pillars.forEach(p => {
    const x = RUIN.x + p[0], z = RUIN.z + p[1];
    mesh(cylG(0.65, 0.75, p[2], 8), mat(0x8f8d82), x, p[2] / 2, z);
    mesh(boxG(1.6, 0.35, 1.6), mat(0x7d7b72), x, p[2] + 0.15, z);
    addObstacle(x, z, 0.95);
  });
  for (let i = 0; i < 4; i++) {
    const x = RUIN.x - 2.4 + i * 1.6, z = RUIN.z - 1.2;
    const h = [1.9, 1.2, 0.8, 1.5][i];
    mesh(boxG(1.5, h, 0.8), mat(i % 2 ? 0x98968a : 0x86847a), x, h / 2, z);
    addObstacle(x, z, 0.85);
  }
  const fallen = mesh(cylG(0.5, 0.5, 2.6, 8), mat(0x8f8d82), RUIN.x + 1.5, 0.5, RUIN.z + 3.2);
  fallen.rotation.z = Math.PI / 2;
  addObstacle(RUIN.x + 0.7, RUIN.z + 3.2, 0.8);
  addObstacle(RUIN.x + 2.3, RUIN.z + 3.2, 0.8);

  /* Das alte Gemäuer wurde zum begehbaren Ruinenarchiv umgebaut. */
  addBuildingWallObstacles(RUIN.x, RUIN.z, 5.45, 0.62, 36, 0.48);
  mesh(boxG(6.6, 0.18, 0.42), mat(0x766047), RUIN.x - 0.3, 3.45, RUIN.z - 4.3);
  mesh(boxG(0.42, 0.18, 6.6), mat(0x766047), RUIN.x - 4.3, 3.45, RUIN.z + 0.2);
  mesh(boxG(0.42, 0.18, 6.6), mat(0x766047), RUIN.x + 4.3, 3.45, RUIN.z - 0.4);
  const rug = mesh(boxG(3.2, 0.08, 2.2), mat(0x8b6846), RUIN.x - 0.7, 0.14, RUIN.z + 0.6);
  rug.castShadow = false;
  const archiveTable = new THREE.Group();
  archiveTable.position.set(RUIN.x - 0.7, 0, RUIN.z + 0.45);
  scene.add(archiveTable);
  mesh(boxG(2.0, 0.18, 1.1), mat(0x6f4a2d), 0, 0.95, 0, archiveTable);
  [ [-0.78, -0.38], [0.78, -0.38], [-0.78, 0.38], [0.78, 0.38] ].forEach(p =>
    mesh(boxG(0.12, 0.9, 0.12), mat(0x56391f), p[0], 0.45, p[1], archiveTable));
  mesh(boxG(1.5, 1.7, 0.5), mat(0x755339), RUIN.x - 3.7, 0.9, RUIN.z - 1.6);
  mesh(boxG(1.2, 1.45, 0.5), mat(0x62462f), RUIN.x + 3.55, 0.75, RUIN.z + 1.3);
  mesh(sphereG(0.45, 12, 8), mat(0x8bd7ff, 0x3c9de1), RUIN.x - 0.7, 1.35, RUIN.z + 0.45);
  mesh(cylG(0.16, 0.2, 0.75, 8), mat(0x80613c), RUIN.x + 2.7, 0.38, RUIN.z - 2.1);
  const archiveGlow = new THREE.PointLight(0xffc66b, 1.25, 9, 2);
  archiveGlow.position.set(RUIN.x - 0.7, 2.0, RUIN.z + 0.45);
  scene.add(archiveGlow);
})();

/* Neue Orientierungspunkte: Leuchtturm und Kristallgarten */
const lighthouseBeacon = new THREE.Group();
(function buildLighthouse() {
  const x = 42, z = 20;
  const tower = new THREE.Group();
  tower.position.set(x, 0, z);
  scene.add(tower);
  const foundation = mesh(new THREE.TorusGeometry(2.12, 0.28, 8, 24), mat(0x827c70), 0, 0.26, 0, tower);
  foundation.rotation.x = Math.PI / 2;
  const roomFloor = mesh(new THREE.CircleGeometry(1.78, 32), mat(0x9a7951), 0, 0.06, 0, tower);
  roomFloor.rotation.x = -Math.PI / 2;
  roomFloor.castShadow = false;
  const doorStart = Math.PI * 0.75;
  const doorSweep = Math.PI * 1.5;
  mesh(new THREE.CylinderGeometry(1.45, 1.8, 7.6, 20, 1, true, doorStart, doorSweep),
    mat(0xe8e5d7), 0, 4.0, 0, tower);
  mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.35, 12, 1, true, doorStart, doorSweep),
    mat(0xb94f42), 0, 2.2, 0, tower);
  mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.35, 12, 1, true, doorStart, doorSweep),
    mat(0xb94f42), 0, 6.3, 0, tower);
  for (let i = 0; i < 4; i++) {
    if (i === 1) continue;
    const a = i * Math.PI / 2;
    const windowMesh = mesh(boxG(0.42, 0.9, 0.12), mat(0x31516a, 0x102b3e), Math.sin(a) * 1.48, 4.0, Math.cos(a) * 1.48, tower);
    windowMesh.rotation.y = a;
  }
  mesh(cylG(1.45, 1.45, 0.35, 12), mat(0x303b4b), 0, 8.3, 0, tower);
  mesh(coneG(1.4, 1.6, 12), mat(0xb94f42), 0, 9.2, 0, tower);
  lighthouseBeacon.position.set(x, 8.45, z);
  mesh(boxG(4.2, 0.12, 0.28), mat(0x75edff, 0x37cbe8), 0, 0.35, 0, lighthouseBeacon);
  mesh(sphereG(0.32, 16, 10), mat(0xb8fbff, 0x72eaff), 0, 0.35, 0, lighthouseBeacon);
  const lamp = new THREE.PointLight(0x79eaff, 2.3, 24, 2);
  lamp.position.set(0, 0.35, 0);
  lighthouseBeacon.add(lamp);
  scene.add(lighthouseBeacon);
  addBuildingWallObstacles(x, z, 1.62, 0.66, 24, 0.34);

  /* Persönliche Einrichtung des Leuchtturmwärters */
  mesh(boxG(0.82, 0.82, 0.62), mat(0x704b31), -0.74, 0.48, -0.66, tower);
  mesh(boxG(0.92, 0.12, 0.7), mat(0x95643c), -0.74, 0.92, -0.66, tower);
  mesh(boxG(0.58, 0.42, 0.06), mat(0x25394b, 0x1b8bb8), -0.74, 1.23, -0.91, tower);
  mesh(cylG(0.28, 0.3, 0.45, 10), mat(0x536273), 0.48, 0.22, -0.52, tower);
  mesh(boxG(0.48, 0.1, 0.48), mat(0x7b5636), 0.48, 0.48, -0.52, tower);
  mesh(boxG(0.62, 0.72, 0.48), mat(0x73513a), -0.88, 0.38, 0.78, tower);
  mesh(boxG(0.68, 0.12, 0.52), mat(0xb68b55), -0.88, 0.78, 0.78, tower);
  mesh(cylG(0.11, 0.15, 0.48, 8), mat(0xffbf55, 0xd98228), 0.72, 0.34, 0.74, tower);
  const warmLamp = new THREE.PointLight(0xffc36b, 0.8, 5, 2);
  warmLamp.position.set(0.72, 1.1, 0.74);
  tower.add(warmLamp);
})();

const crystalGrove = [];
(function buildCrystalGrove() {
  const cx = -38, cz = 33;
  const colors = [0x43d6cf, 0x6da6ff, 0xa77bff, 0x76f2e0];
  const spots = [[0,0],[-2.8,-1.2],[2.5,-1.5],[-1.8,2.6],[2.2,2.4],[-4.1,2.5],[4.0,1.0]];
  spots.forEach((p, i) => {
    const x = cx + p[0], z = cz + p[1];
    const crystal = mesh(coneG(0.72 + (i % 3) * 0.13, 2.8 + (i % 3) * 0.65, 6),
      mat(colors[i % colors.length], colors[i % colors.length]), x, 1.5, z);
    crystal.rotation.z = (i - 3) * 0.055;
    crystal.rotation.y = i * 0.8;
    crystalGrove.push(crystal);
    addObstacle(x, z, 0.72);
    const base = mesh(cylG(0.62, 0.82, 0.22, 7), mat(0x344c61), x, 0.11, z);
    base.castShadow = false;
  });
})();

/* Neue Randregionen: Vulkanplateau und Sternwarte */
const volcanoBeacon = new THREE.Group();
(function buildVolcano() {
  const x = 24, z = 68;
  const mountain = mesh(coneG(12, 16, 10), mat(0x514b4c), x, 7.5, z);
  mountain.rotation.y = 0.2;
  const upper = mesh(coneG(6.8, 5.5, 10), mat(0x82736e), x, 16, z);
  upper.rotation.y = 0.2;
  const crater = mesh(new THREE.TorusGeometry(3.9, 0.75, 8, 24), mat(0x343038), x, 14.8, z);
  crater.rotation.x = Math.PI / 2;
  const lava = new THREE.Mesh(new THREE.CircleGeometry(3.0, 24),
    new THREE.MeshBasicMaterial({ color: 0xff5a18, transparent: true, opacity: 0.9 }));
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(x, 14.65, z);
  scene.add(lava);
  const glow = new THREE.PointLight(0xff5b22, 2.2, 30, 2);
  glow.position.set(0, 1, 0);
  volcanoBeacon.add(glow);
  volcanoBeacon.position.set(x, 16, z);
  mesh(sphereG(0.55, 14, 10), mat(0xffd18a, 0xff5a18), 0, 0, 0, volcanoBeacon);
  scene.add(volcanoBeacon);
  addObstacle(x, z, 10.5);
})();

const AI_HAZARDS = [
  { id: 'volcano', name: 'Vulkanhitze', x: 24, z: 68, radius: 13.2, damage: 20 },
  { id: 'toxicBog', name: 'Giftiger Sumpf', x: -47, z: -17, radius: 7.4, damage: 10 },
  { id: 'electricField', name: 'Elektrofeld', x: 54, z: -40, radius: 7.2, damage: 14 }
];

(function markVolcanoDanger() {
  const ring = mesh(new THREE.TorusGeometry(13.2, 0.24, 8, 64), mat(0xff713b, 0xb82e12), 24, 0.08, 68);
  ring.rotation.x = Math.PI / 2;
})();

const observatory = new THREE.Group();
(function buildObservatory() {
  const x = -61, z = -50;
  const base = mesh(cylG(5.2, 6.4, 0.18, 24), mat(0x667887), x, 0.09, z);
  base.castShadow = true;
  const roomFloor = mesh(new THREE.CircleGeometry(3.95, 40), mat(0x41586c), x, 0.2, z);
  roomFloor.rotation.x = -Math.PI / 2;
  roomFloor.castShadow = false;
  mesh(new THREE.CylinderGeometry(3.7, 4.4, 6.0, 24, 1, true,
    Math.PI * 0.75, Math.PI * 1.5), mat(0x526576), x, 3.1, z);
  mesh(new THREE.SphereGeometry(4.1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    mat(0x829eb2, 0x203c50), x, 6.2, z);
  const ring = mesh(new THREE.TorusGeometry(4.25, 0.22, 8, 32), mat(0x8beaff, 0x42c8ee), x, 6.25, z);
  ring.rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    if (i === 0) continue; // Eingang auf der +X-Seite freihalten
    const a = i * Math.PI / 2;
    mesh(cylG(0.35, 0.45, 3.8, 8), mat(0x9caab5),
      x + Math.cos(a) * 4.7, 1.9, z + Math.sin(a) * 4.7);
  }
  observatory.position.set(x, 8, z);
  const star = mesh(sphereG(0.5, 14, 10), mat(0x9eeaff, 0x54d8ff), 0, 0, 0, observatory);
  star.userData.baseY = 0;
  scene.add(observatory);
  addBuildingWallObstacles(x, z, 4.02, 0.66, 36, 0.52);

  /* Sternwarte: Planetentisch, Teleskop, Kartenpult und Instrumentenregale */
  const planetTable = new THREE.Group();
  planetTable.position.set(x - 0.75, 0, z - 0.85);
  scene.add(planetTable);
  mesh(cylG(0.72, 0.82, 0.22, 16), mat(0x35485d), 0, 0.92, 0, planetTable);
  mesh(cylG(0.18, 0.28, 0.88, 10), mat(0x71879b), 0, 0.46, 0, planetTable);
  mesh(sphereG(0.42, 16, 12), mat(0x8fdfff, 0x2d9ed7), 0, 1.35, 0, planetTable);
  const planetRing = mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 24), mat(0xffd77d, 0x95651e), 0, 1.35, 0, planetTable);
  planetRing.rotation.x = Math.PI / 2.8;
  mesh(boxG(1.5, 0.16, 0.8), mat(0x6a523e), x + 2.1, 0.88, z - 1.8);
  mesh(boxG(1.25, 1.4, 0.48), mat(0x53697b), x - 2.65, 0.76, z + 1.45);
  mesh(boxG(1.2, 1.65, 0.45), mat(0x43596d), x + 2.65, 0.88, z + 1.35);
  const telescope = new THREE.Group();
  telescope.position.set(x + 1.25, 0.2, z + 1.35);
  telescope.rotation.z = -0.28;
  scene.add(telescope);
  mesh(cylG(0.18, 0.24, 1.7, 12), mat(0x8597a8), 0, 1.1, 0, telescope);
  mesh(cylG(0.13, 0.18, 1.45, 10), mat(0x263e58), 0, 2.0, 0, telescope).rotation.z = 0.95;
  mesh(sphereG(0.12, 10, 8), mat(0x8de8ff, 0x3bbae8), 0, 2.55, 0.62, telescope);
  const observatoryLight = new THREE.PointLight(0x72d9ff, 0.8, 10, 2);
  observatoryLight.position.set(x, 2.3, z);
  scene.add(observatoryLight);
})();

/* Neue Gefahrenzonen: giftiger Sumpf und elektrisches Feld */
(function buildToxicBog() {
  const h = AI_HAZARDS.find(zone => zone.id === 'toxicBog');
  const pool = new THREE.Mesh(new THREE.CircleGeometry(h.radius - 0.45, 40),
    new THREE.MeshStandardMaterial({ color: 0x597c38, emissive: 0x263e12, roughness: 0.28,
      metalness: 0.12, transparent: true, opacity: 0.88 }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(h.x, 0.045, h.z);
  scene.add(pool);
  const rim = mesh(new THREE.TorusGeometry(h.radius, 0.3, 8, 48), mat(0x617b39, 0x253a11), h.x, 0.13, h.z);
  rim.rotation.x = Math.PI / 2;
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7;
    const bubble = mesh(sphereG(0.27 + (i % 3) * 0.07, 10, 8), mat(0x9bd45b, 0x456b18),
      h.x + Math.cos(a) * (2.1 + (i % 2)), 0.3, h.z + Math.sin(a) * (2.1 + (i % 2)));
    bubble.scale.y = 0.65;
  }
  const mist = new THREE.PointLight(0x9acb42, 1.4, 17, 2);
  mist.position.set(h.x, 2.4, h.z);
  scene.add(mist);
})();

(function buildElectricField() {
  const h = AI_HAZARDS.find(zone => zone.id === 'electricField');
  const ring = mesh(new THREE.TorusGeometry(h.radius, 0.14, 8, 48), mat(0x6daeff, 0x286bce), h.x, 0.12, h.z);
  ring.rotation.x = Math.PI / 2;
  const inner = mesh(new THREE.TorusGeometry(3.1, 0.075, 8, 36), mat(0xb1d5ff, 0x4e8df0), h.x, 0.18, h.z);
  inner.rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 - Math.PI / 2;
    const px = h.x + Math.cos(a) * 5.4;
    const pz = h.z + Math.sin(a) * 5.4;
    mesh(cylG(0.17, 0.25, 2.4, 8), mat(0x344d71, 0x152f58), px, 1.2, pz);
    mesh(sphereG(0.38, 12, 8), mat(0x9bd0ff, 0x4e9fff), px, 2.55, pz);
    const light = new THREE.PointLight(0x579cff, 1.25, 10, 2);
    light.position.set(px, 2.5, pz);
    scene.add(light);
  }
  const centerLight = new THREE.PointLight(0x4d8fff, 1.1, 15, 2);
  centerLight.position.set(h.x, 1.2, h.z);
  scene.add(centerLight);
})();

/* Vier neue Randregionen erweitern die Erkundung auf der großen Insel. */
const OUTER_LANDMARKS = [
  { id: 'frostCove', name: 'Frostbucht', x: -102, z: -88, color: '#91efff' },
  { id: 'windCliffs', name: 'Windklippen', x: 104, z: -89, color: '#c4d2df' },
  { id: 'shipwreck', name: 'Schiffswrack', x: 112, z: 70, color: '#d8a36e' },
  { id: 'sandDunes', name: 'Dünenfeld', x: -32, z: 125, color: '#edcf8b' }
];

(function buildOuterRegions() {
  const frost = OUTER_LANDMARKS[0];
  const iceLake = new THREE.Mesh(new THREE.CircleGeometry(8.2, 40),
    new THREE.MeshStandardMaterial({ color: 0x66cce9, emissive: 0x123f59, roughness: 0.22, metalness: 0.16 }));
  iceLake.rotation.x = -Math.PI / 2;
  iceLake.position.set(frost.x, 0.045, frost.z);
  scene.add(iceLake);
  const iceRim = mesh(new THREE.TorusGeometry(8.45, 0.38, 8, 48),
    mat(0x9deeff, 0x3c9fc5), frost.x, 0.12, frost.z);
  iceRim.rotation.x = Math.PI / 2;
  [[-5,-2,3.2],[1,-5,4.2],[5,1,3.3],[-2,5,2.8]].forEach((p, i) => {
    const crystal = mesh(coneG(0.9, p[2], 6), mat(i % 2 ? 0x8beaff : 0xb5f5ff, 0x3aa9d0),
      frost.x + p[0], p[2] / 2, frost.z + p[1]);
    crystal.rotation.z = (i - 1.5) * 0.08;
    addObstacle(frost.x + p[0], frost.z + p[1], 0.95);
  });

  const cliffs = OUTER_LANDMARKS[1];
  [[-5,-2],[0,-4],[5,1],[2,5],[-5,5]].forEach((p, i) => {
    const rock = mesh(rockG(2.1 + (i % 3) * 0.45), mat(i % 2 ? 0x737d87 : 0x929aa2),
      cliffs.x + p[0], 1.25, cliffs.z + p[1]);
    rock.scale.y = 1.35 + (i % 2) * 0.3;
    rock.rotation.y = i * 0.72;
    addObstacle(cliffs.x + p[0], cliffs.z + p[1], 1.9);
  });

  const wreck = OUTER_LANDMARKS[2];
  const ship = new THREE.Group();
  ship.position.set(wreck.x, 0, wreck.z);
  ship.rotation.y = -0.42;
  scene.add(ship);
  mesh(boxG(13, 0.55, 3.5), mat(0x68462e), 0, 0.52, 0, ship);
  mesh(boxG(10, 0.45, 0.42), mat(0x98633d), 0, 1.05, -1.72, ship);
  mesh(boxG(10, 0.45, 0.42), mat(0x98633d), 0, 1.05, 1.72, ship);
  mesh(boxG(0.45, 6.2, 0.45), mat(0x75502f), -1.8, 3.2, 0, ship);
  const sail = mesh(boxG(0.12, 3.2, 2.4), mat(0xc9b58e), -1.72, 4.0, 0, ship);
  sail.rotation.y = Math.PI / 2;
  addObstacle(wreck.x, wreck.z, 6.2);
  addObstacle(wreck.x - 4.4, wreck.z + 1.8, 1.1);
  addObstacle(wreck.x + 4.4, wreck.z - 1.8, 1.1);

  const dunes = OUTER_LANDMARKS[3];
  [[-7,-3,8],[3,-5,10],[7,5,7]].forEach((p, i) => {
    const dune = mesh(coneG(p[2], 3.2 + (i % 2) * 0.8, 9),
      mat(i % 2 ? 0xd7bd7d : 0xe7d49b), dunes.x + p[0], 1.35, dunes.z + p[1]);
    dune.rotation.y = i * 0.9;
    addObstacle(dunes.x + p[0], dunes.z + p[1], p[2] * 0.42);
  });
})();

/* Bäume und Felsen */
function spotIsFree(x, z, r) {
  if (Math.hypot(x, z) < 7) return false;
  if (Math.hypot(x, z) > ISLAND_R - 3) return false;
  if (dist2d(x, z, POND.x, POND.z) < POND.r + 2.5) return false;
  if (Math.abs(x - POND.x) < BRIDGE.half + 3.5 && Math.abs(z - POND.z) < 4) return false;
  if (dist2d(x, z, RUIN.x, RUIN.z) < 8) return false;
  if (AI_HAZARDS.some(h => dist2d(x, z, h.x, h.z) < h.radius + r + 1.5)) return false;
  return obstacles.every(o => dist2d(x, z, o.x, o.z) > o.r + r + 2.2);
}
/* Bäume und Felsen werden ebenfalls instanziert: deutlich weniger einzelne Mesh-Aufrufe. */
const treeTrunks = createInstanceBatch(cylG(0.25, 0.4, 1.8, 6), mat(0x7a4e2a), 210, true);
const treeCanopy = [
  createInstanceBatch(coneG(1.5, 2, 7), mat(0x2f8f46), 210, false),
  createInstanceBatch(coneG(1.15, 1.7, 7), mat(0x38a552), 210, false),
  createInstanceBatch(coneG(0.75, 1.3, 7), mat(0x48bb60), 210, false)
];
const treeRockLeaves = [
  createInstanceBatch(rockG(1.35), mat(0x55ad3d), 210, false),
  createInstanceBatch(rockG(0.9), mat(0x68c04a), 210, false)
];
let treeCount = 0;
for (let tries = 0; tries < 1500 && treeCount < 210; tries++) {
  const x = (worldRng() * 2 - 1) * ISLAND_R;
  const z = (worldRng() * 2 - 1) * ISLAND_R;
  if (!spotIsFree(x, z, 0.7)) continue;
  const s = 0.8 + worldRng() * 0.6;
  const rotation = worldRng() * Math.PI;
  addInstance(treeTrunks, x, 0.9 * s, z, s, s, s, rotation);
  if (worldRng() > 0.4) {
    addInstance(treeCanopy[0], x, 2.4 * s, z, s, s, s, rotation);
    addInstance(treeCanopy[1], x, 3.4 * s, z, s, s, s, rotation);
    addInstance(treeCanopy[2], x, 4.3 * s, z, s, s, s, rotation);
  } else {
    addInstance(treeRockLeaves[0], x, 2.7 * s, z, s, s, s, rotation);
    const ox = (0.6 * Math.cos(rotation) + 0.2 * Math.sin(rotation)) * s;
    const oz = (-0.6 * Math.sin(rotation) + 0.2 * Math.cos(rotation)) * s;
    addInstance(treeRockLeaves[1], x + ox, 3.6 * s, z + oz, s, s, s, rotation);
  }
  addObstacle(x, z, 0.7);
  treeCount++;
}
const scatteredRockBatches = [
  createInstanceBatch(rockG(1.1), mat(0x8c9096), 105, false),
  createInstanceBatch(rockG(1.1), mat(0x777d85), 105, false)
];
let rockCount = 0;
for (let tries = 0; tries < 1500 && rockCount < 105; tries++) {
  const x = (worldRng() * 2 - 1) * ISLAND_R;
  const z = (worldRng() * 2 - 1) * ISLAND_R;
  if (!spotIsFree(x, z, 1.1)) continue;
  const color = worldRng() > 0.5 ? 0 : 1;
  const sx = 0.8 + worldRng() * 0.25;
  const sy = 0.6 + worldRng() * 0.4;
  const sz = 0.8 + worldRng() * 0.25;
  const rotation = worldRng() * 3;
  addInstance(scatteredRockBatches[color], x, 0.45, z, sx, sy, sz, rotation);
  addObstacle(x, z, 1.1);
  rockCount++;
}
[treeTrunks].concat(treeCanopy, treeRockLeaves, scatteredRockBatches).forEach(finishInstanceBatch);

/* Wolken */
const clouds = [];
for (let i = 0; i < 20; i++) {
  const cloud = new THREE.Group();
  for (let j = 0; j < 4; j++) {
    const puff = mesh(rockG(2.2), mat(0xffffff, 0x555555), j * 2.4 - 3.6, worldRng(), worldRng() * 2, cloud);
    puff.castShadow = false;
    puff.scale.setScalar(0.7 + worldRng() * 0.6);
  }
  cloud.position.set(worldRng() * 420 - 210, 40 + worldRng() * 15, worldRng() * 420 - 210);
  scene.add(cloud);
  clouds.push(cloud);
}

const AI_BUILDINGS = [
  {
    id: 'lighthouse', name: 'Leuchtturm', insideX: 42, insideZ: 20,
    exitX: 45.2, exitZ: 20, visitSeconds: 5.5,
    enterText: 'Ich bin im Leuchtturm! Hier gibt es ein kleines Wärterzimmer.',
    exitText: 'Zeit, den Leuchtturm wieder zu verlassen.'
  },
  {
    id: 'observatory', name: 'Sternwarte', insideX: -60.5, insideZ: -50,
    exitX: -55.4, exitZ: -50, visitSeconds: 6.5,
    enterText: 'Willkommen in der Sternwarte! Der Planetentisch ist faszinierend.',
    exitText: 'Ich habe die Sternwarte erkundet. Weiter geht es!'
  },
  {
    id: 'ruinArchive', name: 'Ruinenarchiv', insideX: -20.2, insideZ: -12.2,
    exitX: -10.5, exitZ: -14, visitSeconds: 6,
    enterText: 'Ich habe das Ruinenarchiv gefunden! Überall liegen alte Aufzeichnungen.',
    exitText: 'Das Archiv ist spannend. Ich erkunde draußen weiter.'
  }
];

