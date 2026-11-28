/* AI Playground – Entities
 * AI state, placeable objects, particles and robot visuals.
 * Shared classic-script scope: loaded in order by js/bootstrap.js.
 */
'use strict';

/* ===================== Spielzustand ===================== */
const items = new Map();     /* id -> {id, type, x, z, mesh, shake} */
let nextItemId = 1;

const ai = {
  x: 0, y: 0, z: 0, rotY: 0, air: 0, vy: 0, hover: 0,
  equipment: 'none', coins: 0, thought: 'Erkunde die Insel...', moving: false,
  thoughtUntil: 0, nextAmbientThoughtAt: 7, lastAmbientThought: '',
  coinMagnetUntil: 0, xpBoostUntil: 0, jumpBoostUntil: 0, luckCharmUntil: 0,
  radarUntil: 0, slowTimeUntil: 0,
  missionIndex: 0, missionProgress: 0, missionCompleted: 0,
  state: 'idle', timer: 1, path: [], pathIndex: 0, targetId: null, goal: null,
  cooldowns: new Map(), memory: new Map(), visitedZones: new Map(), lastZone: '',
  preferences: { coin: 0, beacon: 0, campfire: 0, energy: 0, jumppad: 0, crate: 0, medkit: 0, star: 0, speed: 0, shield: 0 },
  mode: 'balanced', paused: false, xp: 0, energy: 100, health: AI_MAX_HEALTH,
  shieldUntil: 0, shieldActive: false, speedBoostUntil: 0, heatNoticeTimer: 0,
  currentHazard: '', hazardEscapeTimer: 0,
  buildingVisits: new Map(), currentBuildingId: '',
  zoneCount: 0, decisions: 0, simTime: 0, scanTimer: 0, stuckTimer: 0, stuckX: 0, stuckZ: 0,
  noticeTimer: 0
};

/* ===================== Items ===================== */
function buildRareItemVisual(root, type) {
  const group = new THREE.Group();
  root.add(group);
  const palette = {
    batteryPack: 0x54e5ae, heartCrystal: 0xff5478, megaStar: 0xffe26b, goldChest: 0xe4aa37,
    coinMagnet: 0xf05a62, doubleXP: 0xc58bff, jumpBoost: 0xb58aff, repairDrone: 0x71e9d1,
    turboBattery: 0x5de5ff, sunShard: 0xffc94f, moonShard: 0x9ab8ff, luckCharm: 0x75d65b,
    radarPulse: 0x67e9ff, teleportRune: 0x9f9bff, frostShield: 0x9beaff, springCoil: 0x66e8a4,
    mysteryBox: 0x9b75ef, emerald: 0x42d98e, energyFlower: 0x88efa8, timeCrystal: 0xb897ff
  };
  const color = palette[type] || 0xffffff;
  const glow = mat(color, color);
  const metal = mat(0x29384b);
  const ring = mesh(new THREE.TorusGeometry(0.72, 0.055, 7, 24), glow, 0, 0.9, 0, group);
  ring.rotation.x = Math.PI / 2;

  if (type === 'batteryPack') {
    mesh(boxG(0.92, 1.12, 0.68), mat(0x287a61), 0, 0.86, 0, group);
    mesh(boxG(0.58, 0.16, 0.72), glow, 0, 1.28, 0, group);
    mesh(boxG(0.2, 0.18, 0.14), mat(0xe4f8e9), 0, 1.52, 0, group);
  } else if (type === 'heartCrystal') {
    mesh(sphereG(0.34, 12, 8), glow, -0.22, 1.16, 0, group);
    mesh(sphereG(0.34, 12, 8), glow, 0.22, 1.16, 0, group);
    const point = mesh(coneG(0.46, 0.72, 4), glow, 0, 0.82, 0, group);
    point.rotation.z = Math.PI;
  } else if (type === 'megaStar') {
    const star = mesh(new THREE.OctahedronGeometry(0.78, 0), glow, 0, 1.12, 0, group);
    star.rotation.y = Math.PI / 4;
    mesh(new THREE.TorusGeometry(0.98, 0.045, 6, 28), mat(0xfff4b0), 0, 1.12, 0, group).rotation.x = Math.PI / 2;
  } else if (type === 'goldChest' || type === 'mysteryBox') {
    const boxMat = type === 'goldChest' ? mat(0x9c5d22) : mat(0x533a9b);
    const bandMat = type === 'goldChest' ? glow : mat(0xffe6a1);
    mesh(boxG(1.08, 0.74, 0.86), boxMat, 0, 0.76, 0, group);
    mesh(boxG(1.16, 0.18, 0.94), bandMat, 0, 1.2, 0, group);
    mesh(boxG(0.2, 0.34, 0.08), mat(0xffefb5), 0, 0.98, 0.48, group);
    if (type === 'mysteryBox') mesh(sphereG(0.16, 10, 8), mat(0xfff2a1), 0.18, 1.48, 0, group);
  } else if (type === 'coinMagnet') {
    const u = mesh(new THREE.TorusGeometry(0.42, 0.16, 10, 22, Math.PI * 1.5), mat(0xf05a62), 0, 1.05, 0, group);
    u.rotation.z = Math.PI / 4;
    mesh(boxG(0.24, 0.34, 0.28), mat(0x68d8ff), -0.42, 0.78, 0, group);
    mesh(boxG(0.24, 0.34, 0.28), mat(0x68d8ff), 0.42, 0.78, 0, group);
  } else if (type === 'doubleXP') {
    mesh(new THREE.OctahedronGeometry(0.52, 0), mat(0xb77cff, 0x8c43db), -0.3, 1.12, 0, group);
    mesh(new THREE.OctahedronGeometry(0.52, 0), mat(0x65eaff, 0x238bbd), 0.3, 1.12, 0, group);
    mesh(boxG(0.13, 0.5, 0.13), mat(0xffffff), 0, 1.12, 0.44, group);
  } else if (type === 'jumpBoost' || type === 'springCoil') {
    for (let i = 0; i < (type === 'springCoil' ? 5 : 3); i++) {
      const coil = mesh(new THREE.TorusGeometry(0.36 + i * 0.04, 0.075, 7, 20),
        glow, 0, 0.58 + i * 0.22, 0, group);
      coil.rotation.x = Math.PI / 2;
    }
    mesh(coneG(0.28, 0.62, 5), mat(0xffffff), 0, 1.72, 0, group);
  } else if (type === 'repairDrone') {
    mesh(boxG(0.64, 0.52, 0.58), mat(0xdce9f2), 0, 1.02, 0, group);
    mesh(sphereG(0.13, 10, 8), glow, 0, 1.08, 0.32, group);
    [-0.62, 0.62].forEach(x => {
      mesh(boxG(0.46, 0.12, 0.14), mat(0x6da9c5), x, 1.02, 0, group);
      mesh(sphereG(0.13, 8, 6), glow, x * 1.5, 1.02, 0, group);
    });
    mesh(cylG(0.08, 0.08, 0.48, 7), metal, 0, 1.48, 0, group);
  } else if (type === 'turboBattery') {
    mesh(cylG(0.46, 0.46, 1.08, 12), mat(0x237fa9), 0, 0.96, 0, group);
    mesh(cylG(0.52, 0.52, 0.15, 12), mat(0xe3f6ff), 0, 1.52, 0, group);
    mesh(coneG(0.23, 0.52, 4), mat(0xfff59b), 0, 1.02, 0.48, group);
  } else if (type === 'sunShard') {
    mesh(new THREE.OctahedronGeometry(0.46, 0), glow, 0, 1.1, 0, group);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const ray = mesh(coneG(0.1, 0.38, 5), mat(0xffef9c), Math.cos(a) * 0.72, 1.1, Math.sin(a) * 0.72, group);
      ray.rotation.z = -a;
    }
  } else if (type === 'moonShard') {
    const crescent = mesh(new THREE.TorusGeometry(0.52, 0.19, 10, 24, Math.PI * 1.55), glow, 0, 1.08, 0, group);
    crescent.rotation.z = -0.55;
    mesh(sphereG(0.13, 8, 6), mat(0xf7fbff), 0.2, 1.42, 0, group);
  } else if (type === 'luckCharm') {
    mesh(cylG(0.07, 0.09, 0.62, 7), mat(0x6c9e39), 0, 0.78, 0, group);
    [[-0.18,1.24],[0.18,1.24],[-0.18,1.52],[0.18,1.52]].forEach(p =>
      mesh(sphereG(0.22, 10, 7), glow, p[0], p[1], 0, group));
  } else if (type === 'radarPulse') {
    mesh(cylG(0.12, 0.12, 0.78, 8), metal, 0, 0.76, 0, group);
    mesh(sphereG(0.2, 12, 8), glow, 0, 1.26, 0, group);
    for (let i = 0; i < 3; i++) {
      const scan = mesh(new THREE.TorusGeometry(0.38 + i * 0.2, 0.035, 6, 24), glow, 0, 0.8 + i * 0.14, 0, group);
      scan.rotation.x = Math.PI / 2;
    }
  } else if (type === 'teleportRune') {
    mesh(new THREE.OctahedronGeometry(0.42, 0), mat(0x718cff, 0x4353d2), 0, 1.08, 0, group);
    const portal = mesh(new THREE.TorusGeometry(0.82, 0.09, 8, 26), glow, 0, 1.08, 0, group);
    portal.rotation.x = Math.PI / 2;
    portal.rotation.y = Math.PI / 4;
  } else if (type === 'frostShield') {
    mesh(new THREE.OctahedronGeometry(0.58, 1), glow, 0, 1.1, 0, group);
    const frostRing = mesh(new THREE.TorusGeometry(0.9, 0.055, 6, 28), mat(0xd4f8ff), 0, 1.1, 0, group);
    frostRing.rotation.x = Math.PI / 2;
  } else if (type === 'emerald') {
    mesh(new THREE.DodecahedronGeometry(0.64, 0), glow, 0, 1.1, 0, group);
  } else if (type === 'energyFlower') {
    mesh(cylG(0.07, 0.1, 0.85, 7), mat(0x3e9b55), 0, 0.52, 0, group);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      mesh(sphereG(0.23, 10, 7), glow, Math.cos(a) * 0.39, 1.14, Math.sin(a) * 0.39, group);
    }
    mesh(sphereG(0.2, 12, 8), mat(0xffe77a), 0, 1.14, 0, group);
  } else if (type === 'timeCrystal') {
    mesh(new THREE.OctahedronGeometry(0.6, 0), glow, 0, 1.08, 0, group);
    const clockRing = mesh(new THREE.TorusGeometry(0.82, 0.055, 7, 28), mat(0xffe4a6), 0, 1.08, 0, group);
    clockRing.rotation.y = Math.PI / 2;
  }
  group.scale.setScalar(0.64);
  group.position.y = -0.15;
  return group;
}

function buildItemMesh(type) {
  const g = new THREE.Group();
  if (type === 'coin') {
    const spin = new THREE.Group();
    spin.position.y = 0.5;
    g.add(spin);
    const disc = mesh(cylG(0.5, 0.5, 0.12, 18), mat(0xffcc22, 0x6b4a00), 0, 0, 0, spin);
    disc.rotation.x = Math.PI / 2;
    mesh(boxG(0.14, 0.5, 0.18), mat(0xfff1a0, 0x806000), 0, 0, 0, spin);
    g.userData.spin = spin;
  } else if (type === 'jumppad') {
    mesh(cylG(1, 1.15, 0.22, 16), mat(0x343a4a), 0, 0.12, 0, g);
    const top = mesh(cylG(0.75, 0.75, 0.14, 16), mat(0xb04dff, 0x4b1180), 0, 0.28, 0, g);
    const arrow = mesh(coneG(0.35, 0.5, 4), mat(0xffffff, 0x8855cc), 0, 0.62, 0, g);
    g.userData.top = top;
    g.userData.arrow = arrow;
  } else if (type === 'campfire') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      mesh(rockG(0.22), mat(0x74777d), Math.cos(a) * 0.65, 0.12, Math.sin(a) * 0.65, g);
    }
    for (let i = 0; i < 3; i++) {
      const log = mesh(cylG(0.11, 0.11, 1, 6), mat(0x6b4020), 0, 0.2, 0, g);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i / 3) * Math.PI;
    }
    const flames = new THREE.Group();
    flames.position.y = 0.2;
    g.add(flames);
    mesh(coneG(0.35, 1, 6), mat(0xff6a00, 0xc23b00), 0, 0.5, 0, flames).castShadow = false;
    mesh(coneG(0.2, 0.7, 5), mat(0xffd000, 0xcc8800), 0.12, 0.38, 0.1, flames).castShadow = false;
    mesh(coneG(0.18, 0.6, 5), mat(0xff9a00, 0xaa5500), -0.17, 0.33, -0.08, flames).castShadow = false;
    g.userData.flames = flames;
  } else if (type === 'beacon') {
    mesh(cylG(0.7, 0.9, 0.24, 12), mat(0x283c55), 0, 0.12, 0, g);
    mesh(cylG(0.12, 0.16, 0.95, 8), mat(0x6b8297), 0, 0.62, 0, g);
    const orb = mesh(sphereG(0.36, 16, 12), mat(0x66f2ff, 0x3bddeb), 0, 1.2, 0, g);
    const ring = mesh(new THREE.TorusGeometry(0.68, 0.07, 8, 24), mat(0x9bfbff, 0x4bdcea), 0, 0.96, 0, g);
    ring.rotation.x = Math.PI / 2;
    const light = new THREE.PointLight(0x45dff5, 1.8, 13, 2);
    light.position.set(0, 1.24, 0);
    g.add(light);
    g.userData.beacon = { orb: orb, ring: ring, light: light };
  } else if (type === 'energy') {
    const orb = mesh(sphereG(0.46, 16, 12), mat(0x78f5be, 0x2fe99a), 0, 0.62, 0, g);
    const ring = mesh(new THREE.TorusGeometry(0.72, 0.075, 8, 28), mat(0xb7ffe0, 0x55efb4), 0, 0.62, 0, g);
    ring.rotation.x = Math.PI / 2;
    const light = new THREE.PointLight(0x59ffbd, 1.7, 12, 2);
    light.position.set(0, 1, 0);
    g.add(light);
    g.userData.energy = { orb: orb, ring: ring, light: light };
  } else if (type === 'medkit') {
    const caseGroup = new THREE.Group();
    g.add(caseGroup);
    mesh(boxG(1.05, 0.62, 0.82), mat(0xe9f3f8), 0, 0.55, 0, caseGroup);
    mesh(boxG(1.12, 0.12, 0.88), mat(0xb9d1de), 0, 0.88, 0, caseGroup);
    mesh(boxG(0.22, 0.58, 0.09), mat(0xff536c, 0x7d142a), 0, 0.58, 0.45, caseGroup);
    mesh(boxG(0.58, 0.22, 0.09), mat(0xff536c, 0x7d142a), 0, 0.58, 0.45, caseGroup);
    const glow = new THREE.PointLight(0xff6078, 1.1, 7, 2);
    glow.position.set(0, 0.72, 0);
    g.add(glow);
    g.userData.medkit = { caseGroup: caseGroup, glow: glow };
  } else if (type === 'star') {
    const crystal = mesh(new THREE.OctahedronGeometry(0.58, 0), mat(0xffdf62, 0x8b5c08), 0, 0.64, 0, g);
    const ring = mesh(new THREE.TorusGeometry(0.78, 0.055, 7, 28), mat(0xfff0a2, 0x99701b), 0, 0.64, 0, g);
    ring.rotation.x = Math.PI / 2;
    const glow = new THREE.PointLight(0xffd75e, 1.35, 9, 2);
    glow.position.set(0, 0.72, 0);
    g.add(glow);
    g.userData.star = { crystal: crystal, ring: ring, glow: glow };
  } else if (type === 'speed') {
    const orb = mesh(sphereG(0.43, 16, 12), mat(0x5de5ff, 0x1b8baa), 0, 0.62, 0, g);
    const ring = mesh(new THREE.TorusGeometry(0.7, 0.07, 8, 28), mat(0xb6f8ff, 0x45cce8), 0, 0.62, 0, g);
    ring.rotation.x = Math.PI / 2;
    const bolt = mesh(coneG(0.25, 0.7, 4), mat(0xffffff, 0x7beeff), 0, 0.66, 0, g);
    bolt.rotation.z = Math.PI;
    const glow = new THREE.PointLight(0x55ddff, 1.4, 10, 2);
    glow.position.set(0, 1, 0);
    g.add(glow);
    g.userData.speed = { orb: orb, ring: ring, bolt: bolt, glow: glow };
  } else if (type === 'shield') {
    const orb = mesh(sphereG(0.56, 14, 10), mat(0x659bff, 0x254fba), 0, 0.62, 0, g);
    const ring = mesh(new THREE.TorusGeometry(0.82, 0.065, 8, 28), mat(0xc0d8ff, 0x4f80e8), 0, 0.62, 0, g);
    ring.rotation.x = Math.PI / 2;
    const ring2 = mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 24), mat(0x8cbaff, 0x3f68c5), 0, 0.62, 0, g);
    ring2.rotation.y = Math.PI / 2;
    const glow = new THREE.PointLight(0x679cff, 1.5, 11, 2);
    glow.position.set(0, 1, 0);
    g.add(glow);
    g.userData.shield = { orb: orb, ring: ring, ring2: ring2, glow: glow };
  } else if (NEW_ITEM_TYPES.includes(type)) {
    g.userData.rareItem = buildRareItemVisual(g, type);
  } else {
    const box = new THREE.Group();
    g.add(box);
    mesh(boxG(1.2, 1.2, 1.2), mat(0xb9823f), 0, 0.6, 0, box);
    [0.05, 1.15].forEach(y => {
      mesh(boxG(1.28, 0.14, 1.28), mat(0x76501f), 0, y, 0, box);
    });
    [[-0.58, -0.58], [0.58, -0.58], [-0.58, 0.58], [0.58, 0.58]].forEach(c => {
      mesh(boxG(0.14, 1.22, 0.14), mat(0x76501f), c[0], 0.6, c[1], box);
    });
    g.userData.box = box;
  }
  return g;
}

function createItem(id, type, x, z) {
  const m = buildItemMesh(type);
  m.position.set(x, groundHeight(x, z), z);
  scene.add(m);
  const item = { id: id, type: type, x: x, z: z, mesh: m, shake: 0 };
  items.set(id, item);
  return item;
}

function removeItem(id) {
  const item = items.get(id);
  if (!item) return;
  scene.remove(item.mesh);
  items.delete(id);
}

function clearItems() {
  Array.from(items.keys()).forEach(removeItem);
}

/* Prüft eine Position. Rückgabe: Fehlermeldung oder null. */
function placementError(type, x, z) {
  if (items.size >= MAX_ITEMS) return 'Maximale Anzahl an Items erreicht.';
  if (Math.hypot(x, z) > WALK_R) return 'Zu nah am Inselrand.';
  const bridge = onBridgeDeck(x, z);
  if (!bridge && dist2d(x, z, POND.x, POND.z) < POND.r + 0.6) return 'Nicht in den Teich!';
  if (!bridge && !walkableStatic(x, z)) return 'Dort ist kein Platz.';
  if (bridge && (type === 'crate' || type === 'campfire')) return 'Das würde die Brücke blockieren.';
  if (BLOCK_R[type] && dist2d(x, z, ai.x, ai.z) < BLOCK_R[type] + AI_R + 0.3) return 'Zu nah an der KI.';
  for (const it of items.values()) {
    if (dist2d(x, z, it.x, it.z) < 1.4) return 'Dort liegt schon etwas.';
  }
  return null;
}

function hostPlaceItem(type, x, z) {
  if (!ITEM_TYPES.includes(type) || !isNum(x) || !isNum(z)) return 'Ungültiges Item.';
  const error = placementError(type, x, z);
  if (error) return error;
  createItem(nextItemId++, type, round2(x), round2(z));
  if (BLOCK_R[type] && ai.path.length) replan();
  return null;
}

/* Fester Pool an Feuerlichtern (vermeidet ständiges Neukompilieren der Shader). */
const fireLights = [];
for (let i = 0; i < 4; i++) {
  const light = new THREE.PointLight(0xff8a2a, 0, 11, 2);
  scene.add(light);
  fireLights.push(light);
}

function animateItems(t, dt) {
  let fire = 0;
  for (const item of items.values()) {
    const u = item.mesh.userData;
    if (item.type === 'coin') {
      u.spin.rotation.y = t * 2.5 + item.id;
      u.spin.position.y = 0.5 + Math.sin(t * 3 + item.id) * 0.06;
    } else if (item.type === 'jumppad') {
      u.arrow.position.y = 0.62 + Math.sin(t * 4 + item.id) * 0.07;
      u.arrow.rotation.y = t * 2;
      item.shake = Math.max(0, item.shake - dt);
      u.top.position.y = 0.28 + Math.sin(item.shake * 30) * item.shake * 0.4;
    } else if (item.type === 'campfire') {
      u.flames.scale.set(1 + Math.sin(t * 13 + item.id) * 0.12, 1 + Math.sin(t * 17 + item.id * 2) * 0.22, 1);
      u.flames.rotation.y = t * 1.7;
      if (fire < fireLights.length) {
        fireLights[fire].position.set(item.x, 1.4, item.z);
        fireLights[fire].intensity = 1.3 + Math.sin(t * 19 + item.id) * 0.25;
        fire++;
      }
      if (Math.random() < dt * 5) spawnParticle(item.x, 1.1, item.z, 0xff9a2a, 1.6, 0.9);
    } else if (item.type === 'beacon') {
      const pulse = 1 + Math.sin(t * 3.2 + item.id) * 0.12;
      u.beacon.orb.scale.setScalar(pulse);
      u.beacon.ring.rotation.z = t * 0.9 + item.id;
      u.beacon.light.intensity = 1.4 + Math.sin(t * 4 + item.id) * 0.5;
    } else if (item.type === 'energy') {
      const pulse = 1 + Math.sin(t * 4 + item.id) * 0.16;
      u.energy.orb.scale.setScalar(pulse);
      u.energy.ring.rotation.z = -t * 1.15 + item.id;
      u.energy.light.intensity = 1.3 + Math.sin(t * 5 + item.id) * 0.4;
    } else if (item.type === 'medkit') {
      u.medkit.caseGroup.position.y = Math.sin(t * 2.4 + item.id) * 0.03;
      u.medkit.caseGroup.rotation.y = Math.sin(t * 1.2 + item.id) * 0.12;
      u.medkit.glow.intensity = 0.9 + Math.sin(t * 4 + item.id) * 0.3;
    } else if (item.type === 'star') {
      u.star.crystal.rotation.y = t * 1.25 + item.id;
      u.star.crystal.rotation.x = Math.sin(t * 2 + item.id) * 0.16;
      u.star.crystal.position.y = 0.64 + Math.sin(t * 3 + item.id) * 0.06;
      u.star.ring.rotation.z = -t * 0.9;
      u.star.glow.intensity = 1.1 + Math.sin(t * 4 + item.id) * 0.35;
    } else if (item.type === 'speed') {
      const pulse = 1 + Math.sin(t * 5 + item.id) * 0.13;
      u.speed.orb.scale.setScalar(pulse);
      u.speed.ring.rotation.z = t * 1.45 + item.id;
      u.speed.bolt.rotation.y = t * 2.2;
      u.speed.glow.intensity = 1.1 + Math.sin(t * 6 + item.id) * 0.35;
    } else if (item.type === 'shield') {
      const pulse = 1 + Math.sin(t * 3.5 + item.id) * 0.1;
      u.shield.orb.scale.setScalar(pulse);
      u.shield.ring.rotation.z = t * 1.15 + item.id;
      u.shield.ring2.rotation.x = -t * 1.35;
      u.shield.glow.intensity = 1.15 + Math.sin(t * 4.5 + item.id) * 0.35;
    } else if (u.rareItem) {
      u.rareItem.position.y = -0.15 + Math.sin(t * 2.6 + item.id) * 0.035;
      u.rareItem.rotation.y = t * 0.52 + item.id * 0.31;
      const pulse = 1 + Math.sin(t * 3.4 + item.id) * 0.035;
      u.rareItem.scale.setScalar(0.64 * pulse);
    } else {
      item.shake = Math.max(0, item.shake - dt);
      u.box.rotation.z = Math.sin(item.shake * 35) * item.shake * 0.18;
    }
  }
  for (; fire < fireLights.length; fire++) fireLights[fire].intensity = 0;
}

/* ===================== Partikel ===================== */
const particles = [];
const particleGeometry = new THREE.OctahedronGeometry(0.12, 0);
const particleMaterials = new Map();
let particleCursor = 0;
for (let i = 0; i < 220; i++) {
  const m = new THREE.Mesh(particleGeometry, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  m.visible = false;
  scene.add(m);
  particles.push({ mesh: m, life: 0, max: 1, vx: 0, vy: 0, vz: 0 });
}
function particleMaterial(color) {
  if (!particleMaterials.has(color)) particleMaterials.set(color, new THREE.MeshBasicMaterial({ color: color }));
  return particleMaterials.get(color);
}
function spawnParticle(x, y, z, color, vy, life) {
  const p = particles[particleCursor];
  particleCursor = (particleCursor + 1) % particles.length;
  p.mesh.material = particleMaterial(color);
  p.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
  p.mesh.visible = true;
  p.vx = (Math.random() - 0.5) * 0.8;
  p.vz = (Math.random() - 0.5) * 0.8;
  p.vy = vy;
  p.life = life;
  p.max = life;
}
function updateParticles(dt) {
  for (const p of particles) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.mesh.visible = false; continue; }
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.mesh.rotation.y += dt * 6;
    p.mesh.scale.setScalar(p.life / p.max);
  }
}

/* ===================== Roboter ===================== */
function buildRobot() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  mesh(boxG(0.9, 0.9, 0.65), mat(0xf2a33a), 0, 1.15, 0, body);
  mesh(boxG(0.5, 0.35, 0.06), mat(0x2b3547), 0, 1.2, 0.35, body);
  mesh(sphereG(0.08, 8, 6), mat(0x66ff99, 0x22aa55), 0, 1.2, 0.4, body);

  const head = new THREE.Group();
  head.position.y = 1.98;
  body.add(head);
  mesh(boxG(0.86, 0.66, 0.72), mat(0xdfe7ef), 0, 0, 0, head);
  mesh(boxG(0.68, 0.34, 0.06), mat(0x182333), 0, 0.02, 0.38, head);
  [-0.17, 0.17].forEach(x => {
    mesh(sphereG(0.09, 8, 6), mat(0x5ff4ff, 0x30d8ee), x, 0.03, 0.42, head);
  });
  const antenna = new THREE.Group();
  head.add(antenna);
  mesh(cylG(0.03, 0.03, 0.35, 5), mat(0x555e6c), 0, 0.5, 0, antenna);
  mesh(sphereG(0.09, 8, 6), mat(0xff5566, 0xaa1122), 0, 0.72, 0, antenna);

  function limb(x, y, length, color) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    body.add(pivot);
    mesh(boxG(0.24, length, 0.26), mat(color), 0, -length / 2, 0, pivot);
    return pivot;
  }
  const armL = limb(-0.6, 1.5, 0.7, 0xc77f25);
  const armR = limb(0.6, 1.5, 0.7, 0xc77f25);
  const legL = limb(-0.24, 0.72, 0.65, 0x4b586c);
  const legR = limb(0.24, 0.72, 0.65, 0x4b586c);
  [legL, legR].forEach(leg => {
    mesh(boxG(0.3, 0.14, 0.4), mat(0x2b3547), 0, -0.65, 0.06, leg);
  });

  const jetpack = new THREE.Group();
  body.add(jetpack);
  mesh(boxG(0.5, 0.55, 0.15), mat(0x3a4456), 0, 1.2, -0.4, jetpack);
  [-0.25, 0.25].forEach(x => {
    mesh(cylG(0.18, 0.18, 0.8, 10), mat(0xd9453b), x, 1.2, -0.57, jetpack);
    mesh(coneG(0.18, 0.25, 10), mat(0xdfe7ef), x, 1.72, -0.57, jetpack);
    mesh(cylG(0.1, 0.15, 0.16, 8), mat(0x242a35), x, 0.74, -0.57, jetpack);
  });

  const boots = [legL, legR].map(leg => {
    const boot = new THREE.Group();
    leg.add(boot);
    mesh(boxG(0.4, 0.28, 0.54), mat(0xff3b30, 0x440800), 0, -0.6, 0.08, boot);
    mesh(boxG(0.44, 0.08, 0.58), mat(0xffffff), 0, -0.74, 0.08, boot);
    [-0.23, 0.23].forEach(x => {
      mesh(boxG(0.05, 0.14, 0.34), mat(0xffd23f, 0x806000), x, -0.52, -0.04, boot);
    });
    return boot;
  });

  const hat = new THREE.Group();
  hat.position.y = 0.34;
  head.add(hat);
  mesh(cylG(0.72, 0.72, 0.08, 14), mat(0x4a2c9d), 0, 0.03, 0, hat);
  mesh(coneG(0.47, 1.1, 12), mat(0x5b38c0), 0, 0.6, 0, hat);
  mesh(cylG(0.43, 0.46, 0.14, 12), mat(0xffd23f, 0x604800), 0, 0.15, 0, hat);
  mesh(rockG(0.12), mat(0xfff27a, 0xaa9020), 0, 1.2, 0, hat);

  scene.add(root);
  return { root: root, body: body, head: head, antenna: antenna, armL: armL, armR: armR,
    legL: legL, legR: legR, jetpack: jetpack, boots: boots, hat: hat };
}
const robot = buildRobot();
let walkPhase = 0;
let emitTimer = 0;

function animateRobot(t, dt) {
  const eq = ai.equipment;
  robot.jetpack.visible = eq === 'jetpack';
  robot.hat.visible = eq === 'hat';
  robot.boots.forEach(b => { b.visible = eq === 'boots'; });
  robot.antenna.visible = eq !== 'hat';

  robot.root.position.set(ai.x, ai.y, ai.z);
  robot.root.rotation.y = ai.rotY;

  const walking = ai.moving && eq !== 'jetpack' && ai.air < 0.05;
  if (walking) walkPhase += dt * (eq === 'boots' ? 17 : 10);
  const swing = walking ? Math.sin(walkPhase) * 0.7 : 0;
  robot.legL.rotation.x = eq === 'jetpack' ? 0.25 : swing;
  robot.legR.rotation.x = eq === 'jetpack' ? 0.25 : -swing;

  const airborne = ai.air > 0.15;
  const warming = ai.thought.indexOf('Wärme') === 0;
  if (airborne) {
    robot.armL.rotation.set(0, 0, -2.4);
    robot.armR.rotation.set(0, 0, 2.4);
  } else if (warming) {
    robot.armL.rotation.set(-1.4 + Math.sin(t * 5) * 0.1, 0, 0);
    robot.armR.rotation.set(-1.4 - Math.sin(t * 5) * 0.1, 0, 0);
  } else {
    robot.armL.rotation.set(-swing, 0, 0);
    robot.armR.rotation.set(swing, 0, 0);
  }
  robot.head.rotation.z = ai.thought.indexOf('Hä?') === 0 ? Math.sin(t * 5) * 0.25 : 0;

  let bob = walking ? Math.abs(Math.sin(walkPhase)) * 0.07 : Math.sin(t * 2) * 0.02;
  if (eq === 'hat') bob = Math.abs(Math.sin(t * 5)) * 0.28;
  robot.body.position.y = bob;

  emitTimer -= dt;
  if (emitTimer <= 0) {
    if (eq === 'jetpack') {
      emitTimer = 0.04;
      const bx = ai.x - Math.sin(ai.rotY) * 0.57;
      const bz = ai.z - Math.cos(ai.rotY) * 0.57;
      spawnParticle(bx, ai.y + 0.65, bz, Math.random() > 0.5 ? 0xff7a1a : 0xffd23f, -2.2, 0.35);
    } else if (eq === 'hat') {
      emitTimer = 0.07;
      const colors = [0xfff27a, 0xc58bff, 0x7ff0ff];
      spawnParticle(ai.x, ai.y + 2.2 + Math.random(), ai.z, colors[Math.floor(Math.random() * 3)], -0.9, 1.1);
    } else if (eq === 'boots' && ai.moving) {
      emitTimer = 0.09;
      spawnParticle(ai.x, ai.y + 0.15, ai.z, 0xffffff, 0.5, 0.4);
    }
  }
}

