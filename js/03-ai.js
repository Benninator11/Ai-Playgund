/* AI Playground – AI
 * Collision checks, A* pathfinding and autonomous AI behavior.
 * Shared classic-script scope: loaded in order by js/bootstrap.js.
 */
'use strict';

/* ===================== Navigation (Kollision + A*) ===================== */
function walkableStatic(x, z) {
  if (Math.hypot(x, z) > WALK_R) return false;
  if (onBridgeDeck(x, z)) return true;
  const dx = Math.abs(x - POND.x), dz = Math.abs(z - POND.z);
  if (dx < BRIDGE.half - 0.8 && dz < 2.1) return false; /* Geländer */
  if (dist2d(x, z, POND.x, POND.z) < POND.r + 0.5) return false;
  for (const o of obstacles) {
    if (dist2d(x, z, o.x, o.z) < o.r + AI_R) return false;
  }
  return true;
}
function walkable(x, z, ignoreId) {
  if (!walkableStatic(x, z)) return false;
  for (const it of items.values()) {
    const r = BLOCK_R[it.type];
    if (r && it.id !== ignoreId && dist2d(x, z, it.x, it.z) < r + AI_R - 0.1) return false;
  }
  return true;
}
const GRID_HALF = 148;
const GRID_N = GRID_HALF * 2 + 1;

/* Das statische Navigationsgitter wird in zwei linearen Durchläufen gebaut:
   zuerst Wasser/Rand/Brücke, danach die Hindernis-Kreise. Dadurch muss nicht
   für jede der fast 90.000 Zellen erneut die komplette Hindernisliste laufen. */
function buildStaticNavigationGrid() {
  const grid = new Uint8Array(GRID_N * GRID_N);
  const walkRadiusSq = WALK_R * WALK_R;
  const pondRadiusSq = (POND.r + 0.5) * (POND.r + 0.5);

  for (let gz = 0; gz < GRID_N; gz++) {
    const z = gz - GRID_HALF;
    const row = gz * GRID_N;
    for (let gx = 0; gx < GRID_N; gx++) {
      const x = gx - GRID_HALF;
      if (x * x + z * z > walkRadiusSq) continue;
      if (!onBridgeDeck(x, z)) {
        const dx = Math.abs(x - POND.x);
        const dz = Math.abs(z - POND.z);
        if (dx < BRIDGE.half - 0.8 && dz < 2.1) continue;
        const pondDx = x - POND.x;
        const pondDz = z - POND.z;
        if (pondDx * pondDx + pondDz * pondDz < pondRadiusSq) continue;
      }
      grid[row + gx] = 1;
    }
  }

  for (const obstacle of obstacles) {
    const reach = obstacle.r + AI_R;
    const reachSq = reach * reach;
    const minGX = Math.max(0, Math.ceil(obstacle.x - reach) + GRID_HALF);
    const maxGX = Math.min(GRID_N - 1, Math.floor(obstacle.x + reach) + GRID_HALF);
    const minGZ = Math.max(0, Math.ceil(obstacle.z - reach) + GRID_HALF);
    const maxGZ = Math.min(GRID_N - 1, Math.floor(obstacle.z + reach) + GRID_HALF);
    for (let gz = minGZ; gz <= maxGZ; gz++) {
      const z = gz - GRID_HALF;
      const dz = z - obstacle.z;
      const row = gz * GRID_N;
      for (let gx = minGX; gx <= maxGX; gx++) {
        const x = gx - GRID_HALF;
        if (onBridgeDeck(x, z)) continue;
        const dx = x - obstacle.x;
        if (dx * dx + dz * dz < reachSq) grid[row + gx] = 0;
      }
    }
  }
  return grid;
}
const staticGrid = buildStaticNavigationGrid();
function lineClear(ax, az, bx, bz, ignoreId) {
  const steps = Math.max(1, Math.ceil(dist2d(ax, az, bx, bz) / 0.2));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!walkable(ax + (bx - ax) * t, az + (bz - az) * t, ignoreId)) return false;
  }
  return true;
}
function buildGrid(ignoreId) {
  const grid = staticGrid.slice();
  for (const it of items.values()) {
    const r = BLOCK_R[it.type];
    if (!r || it.id === ignoreId) continue;
    const reach = r + AI_R;
    for (let z = Math.floor(it.z - reach); z <= Math.ceil(it.z + reach); z++) {
      for (let x = Math.floor(it.x - reach); x <= Math.ceil(it.x + reach); x++) {
        if (Math.abs(x) <= GRID_HALF && Math.abs(z) <= GRID_HALF && dist2d(x, z, it.x, it.z) < reach) {
          grid[(z + GRID_HALF) * GRID_N + x + GRID_HALF] = 0;
        }
      }
    }
  }
  return grid;
}
function nearestCell(grid, x, z) {
  const cx = Math.round(x), cz = Math.round(z);
  let best = -1, bestD = Infinity;
  for (let ring = 0; ring <= 6; ring++) {
    for (let dz = -ring; dz <= ring; dz++) {
      for (let dx = -ring; dx <= ring; dx++) {
        const gx = cx + dx + GRID_HALF, gz = cz + dz + GRID_HALF;
        if (gx < 0 || gz < 0 || gx >= GRID_N || gz >= GRID_N || !grid[gz * GRID_N + gx]) continue;
        const d = dist2d(x, z, cx + dx, cz + dz);
        if (d < bestD) { bestD = d; best = gz * GRID_N + gx; }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}
function heapPush(heap, node) {
  heap.push(node);
  let i = heap.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p].f <= node.f) break;
    heap[i] = heap[p];
    i = p;
  }
  heap[i] = node;
}
function heapPop(heap) {
  const top = heap[0];
  const last = heap.pop();
  if (heap.length) {
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= heap.length) break;
      if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
      if (heap[c].f >= last.f) break;
      heap[i] = heap[c];
      i = c;
    }
    heap[i] = last;
  }
  return top;
}
/* Liefert Wegpunkte oder null, falls das Ziel nicht erreichbar ist. */
function findPath(sx, sz, tx, tz, ignoreId) {
  const grid = buildGrid(ignoreId);
  const start = nearestCell(grid, sx, sz);
  const goal = nearestCell(grid, tx, tz);
  if (start < 0 || goal < 0) return null;
  const goalX = goal % GRID_N, goalZ = Math.floor(goal / GRID_N);
  if (dist2d(goalX - GRID_HALF, goalZ - GRID_HALF, tx, tz) > 1.8) return null;
  const cost = new Float32Array(GRID_N * GRID_N).fill(Infinity);
  const parent = new Int32Array(GRID_N * GRID_N).fill(-1);
  const closed = new Uint8Array(GRID_N * GRID_N);
  const heap = [];
  cost[start] = 0;
  heapPush(heap, { i: start, f: 0 });
  while (heap.length) {
    const current = heapPop(heap).i;
    if (current === goal) break;
    if (closed[current]) continue;
    closed[current] = 1;
    const x = current % GRID_N, z = Math.floor(current / GRID_N);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= GRID_N || nz >= GRID_N) continue;
        const n = nz * GRID_N + nx;
        if (!grid[n] || closed[n]) continue;
        if (dx && dz && (!grid[z * GRID_N + nx] || !grid[nz * GRID_N + x])) continue;
        const c = cost[current] + (dx && dz ? 1.414 : 1);
        if (c < cost[n]) {
          cost[n] = c;
          parent[n] = current;
          heapPush(heap, { i: n, f: c + Math.hypot(nx - goalX, nz - goalZ) });
        }
      }
    }
  }
  if (goal !== start && parent[goal] < 0) return null;
  const raw = [];
  for (let i = goal; i >= 0; i = parent[i]) {
    raw.push({ x: (i % GRID_N) - GRID_HALF, z: Math.floor(i / GRID_N) - GRID_HALF });
    if (i === start) break;
  }
  raw.reverse();
  if (walkable(tx, tz, ignoreId)) raw.push({ x: tx, z: tz });
  /* Weg glätten: möglichst weit entfernte, direkt erreichbare Punkte wählen */
  const path = [];
  let fromX = sx, fromZ = sz, index = 0;
  while (index < raw.length) {
    let far = index;
    for (let j = raw.length - 1; j > index; j--) {
      if (lineClear(fromX, fromZ, raw[j].x, raw[j].z, ignoreId)) { far = j; break; }
    }
    path.push(raw[far]);
    fromX = raw[far].x;
    fromZ = raw[far].z;
    index = far + 1;
  }
  return path;
}

/* ===================== KI-Logik (läuft nur beim Host bzw. lokal) ===================== */
function think(text, duration) {
  if (typeof text !== 'string' || !text.trim()) return;
  const hold = Number.isFinite(duration) ? clamp(duration, 2.5, 14) : 5.8;
  ai.thought = text.trim().slice(0, 120);
  ai.thoughtUntil = ai.simTime + hold;
  ai.nextAmbientThoughtAt = ai.thoughtUntil + 1.6;
}

/* Kleine innere Monologe bringen Persönlichkeit hinein, ohne wichtige Warnungen zu überdecken. */
function chooseAmbientThought() {
  if (ai.currentHazard) return null;
  if (ai.state === 'insideBuilding') {
    const buildingLines = {
      lighthouse: ['Die kleine Lampe hier ist wirklich gemütlich.', 'Von hier oben muss man das Meer gut sehen können.', 'Ich frage mich, wie oft der Leuchtturm nachts leuchtet.'],
      observatory: ['Dieser Planetentisch ist faszinierend.', 'Ich würde gern wissen, welcher Stern das da oben ist.', 'Hier könnte ich noch lange die Sterne beobachten.'],
      ruinArchive: ['So viele alte Aufzeichnungen! Was hier wohl passiert ist?', 'Das Archiv fühlt sich an wie ein Ort voller Geheimnisse.', 'Ich sollte mir diese alten Dinge gut merken.']
    };
    const lines = buildingLines[ai.currentBuildingId] || ['Hier gibt es einiges zu entdecken.', 'Ich schaue mich noch ein wenig um.'];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  if (ai.health < 42) return ['Ich sollte vorsichtiger sein, meine Energie ist gerade nicht das einzige Problem.', 'Erst einmal gesund bleiben, dann geht die Entdeckung weiter.'][Math.floor(Math.random() * 2)];
  if (ai.energy < 34) return ['Mein Akku wird langsam müde.', 'Eine kleine Ladepause wäre jetzt wirklich gut.'][Math.floor(Math.random() * 2)];

  if (ai.targetId !== null) {
    const target = items.get(ai.targetId);
    if (target) {
      const targetLines = {
        coin: ['Die Münze glitzert sogar von hier aus.', 'Noch ein kleines Stück, dann habe ich sie.'],
        beacon: ['Das Signal scheint interessant zu sein.', 'Ich bin gespannt, welche Daten der Beacon hat.'],
        medkit: ['Gut, dass ich das Medkit gefunden habe.', 'Das könnte später noch nützlich werden.'],
        energy: ['Der Kristall könnte meinen Akku auffüllen.', 'Energie kann man immer gebrauchen.'],
        star: ['Ein Stern! Das wird ein schöner Fund.', 'Vielleicht bringt mir der Stern ein neues Level.'],
        jumppad: ['Ob ich damit besonders weit springen kann?', 'Das sieht nach einer lustigen Abkürzung aus.'],
        campfire: ['Ein warmes Feuer ist immer angenehm.', 'Vielleicht kann ich dort kurz neue Energie sammeln.'],
        crate: ['Was versteckt sich wohl in dieser Kiste?', 'Ich sollte mir einen Weg daran vorbei suchen.'],
        speed: ['Mit etwas mehr Tempo komme ich weiter herum.', 'Das könnte meine nächste Tour beschleunigen.'],
        shield: ['Ein Schutzschild ist bei den Gefahren sicher hilfreich.', 'Damit fühle ich mich gleich etwas sicherer.']
      };
      const lines = targetLines[target.type] || ['Das sehe ich mir genauer an.'];
      return lines[Math.floor(Math.random() * lines.length)];
    }
  }

  const nearLandmark = OUTER_LANDMARKS
    .map(mark => ({ mark: mark, distance: dist2d(ai.x, ai.z, mark.x, mark.z) }))
    .sort((a, b) => a.distance - b.distance)[0];
  if (nearLandmark && nearLandmark.distance < 19) {
    const regionLines = {
      frostCove: ['Die Frostbucht glitzert wunderschön.', 'Hier ist es angenehm ruhig. Fast ein bisschen magisch.'],
      windCliffs: ['Von den Windklippen kann man bestimmt weit sehen.', 'Der Wind scheint hier stärker zu sein.'],
      shipwreck: ['Ein altes Schiffswrack! Was für Geschichten es wohl erzählen könnte?', 'Ich frage mich, woher dieses Schiff kam.'],
      sandDunes: ['Die Dünen sehen aus wie kleine Wellen aus Sand.', 'Hier verändert der Wind bestimmt ständig die Landschaft.']
    };
    const lines = regionLines[nearLandmark.mark.id] || ['Dieser Ort ist interessant.'];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  if (dist2d(ai.x, ai.z, POND.x, POND.z) < 15) {
    return ['Das Wasser sieht heute besonders ruhig aus.', 'Ich könnte eine Weile dem Plätschern zuhören.'][Math.floor(Math.random() * 2)];
  }
  if (dist2d(ai.x, ai.z, -38, 33) < 15) {
    return ['Die Kristalle leuchten in so vielen Farben.', 'Ich mag diesen Ort. Er sieht jedes Mal anders aus.'][Math.floor(Math.random() * 2)];
  }

  const personality = {
    explorer: ['Was liegt wohl hinter dem nächsten Hügel?', 'Ich möchte jeden Winkel dieser Insel kennenlernen.', 'Vielleicht entdecke ich heute etwas ganz Neues.', 'Ein guter Umweg kann zu einer tollen Entdeckung führen.'],
    collector: ['Mal sehen, ob ich noch ein paar Münzen finde.', 'Jeder kleine Fund bringt mich meinem Ziel näher.', 'Ich sollte die Augen nach Sternen offen halten.'],
    curious: ['Warum sieht dieser Ort wohl so aus?', 'Ich entdecke gern, wie die Dinge hier funktionieren.', 'Es gibt immer etwas, das ich noch nicht ausprobiert habe.', 'Manchmal ist das Unbekannte das Spannendste.'],
    balanced: ['Heute fühlt sich die Insel richtig lebendig an.', 'Ich glaube, ich bin auf dem richtigen Weg.', 'Mal sehen, was als Nächstes passiert.', 'Es ist schön, nicht immer denselben Weg zu nehmen.']
  };
  const lines = personality[ai.mode] || personality.balanced;
  return lines[Math.floor(Math.random() * lines.length)];
}

function updateAmbientThought() {
  if (ai.paused || ai.currentHazard || ai.simTime < ai.thoughtUntil ||
      ai.simTime < ai.nextAmbientThoughtAt || ['jump', 'rest'].includes(ai.state)) return;
  const line = chooseAmbientThought();
  if (!line) {
    ai.nextAmbientThoughtAt = ai.simTime + 3;
    return;
  }
  if (line === ai.lastAmbientThought) {
    ai.nextAmbientThoughtAt = ai.simTime + 2;
    return;
  }
  ai.lastAmbientThought = line;
  think(line, 6.4);
}

function setPath(x, z, ignoreId) {
  const path = findPath(ai.x, ai.z, x, z, ignoreId);
  if (!path) return false;
  ai.path = path;
  ai.pathIndex = 0;
  ai.goal = { x: x, z: z, ignoreId: ignoreId };
  ai.stuckTimer = 0;
  ai.stuckX = ai.x;
  ai.stuckZ = ai.z;
  return true;
}
function replan() {
  if (ai.goal && !setPath(ai.goal.x, ai.goal.z, ai.goal.ignoreId)) startIdle(0.5);
}
function startIdle(duration, text) {
  ai.state = 'idle';
  ai.timer = duration;
  ai.path = [];
  ai.goal = null;
  ai.targetId = null;
  ai.moving = false;
  if (text) think(text);
}
function zoneKey(x, z) {
  return Math.round(x / 10) + ':' + Math.round(z / 10);
}

function rememberCurrentZone() {
  const key = zoneKey(ai.x, ai.z);
  if (key === ai.lastZone) return;
  ai.lastZone = key;
  const previous = ai.visitedZones.get(key) || { visits: 0, lastSeen: 0 };
  ai.visitedZones.set(key, { visits: previous.visits + 1, lastSeen: ai.simTime });
  if (!previous.visits) {
    recordMissionProgress('explore', 1);
    recordIslandEventProgress('explore', 1);
    recordLongPlayProgress('regions', 1);
  }
  if (ai.visitedZones.size > 180) {
    const oldest = Array.from(ai.visitedZones.entries()).sort((a, b) => a[1].lastSeen - b[1].lastSeen)[0];
    if (oldest) ai.visitedZones.delete(oldest[0]);
  }
}

function explorationScore(x, z) {
  const history = ai.visitedZones.get(zoneKey(x, z));
  const visits = history ? history.visits : 0;
  const ageBonus = history ? Math.min(7, (ai.simTime - history.lastSeen) * 0.08) : 9;
  const distance = dist2d(x, z, ai.x, ai.z);
  const knownLandmark = dist2d(x, z, 42, 20) < 8 || dist2d(x, z, -38, 33) < 9 || dist2d(x, z, 24, 68) < 12 || dist2d(x, z, -61, -50) < 11;
  const outerLandmark = OUTER_LANDMARKS.some(mark => dist2d(x, z, mark.x, mark.z) < 14);
  const landmarkBonus = knownLandmark ? 2.8 : outerLandmark ? 3.4 : 0;
  return ageBonus + landmarkBonus - visits * 3 - Math.abs(distance - 22) * 0.08 + Math.random() * 1.4;
}

function startExplore() {
  const buildingCandidates = AI_BUILDINGS.map(building => {
    const history = ai.buildingVisits.get(building.id);
    const distance = dist2d(ai.x, ai.z, building.insideX, building.insideZ);
    const novelty = history ? Math.min(24, (ai.simTime - history.lastVisit) * 0.035) - history.visits * 18 : 85;
    return { building: building, score: novelty - distance * 0.16 + Math.random() * 3 };
  }).sort((a, b) => b.score - a.score);
  const hasUnvisitedBuilding = buildingCandidates.some(entry => !ai.buildingVisits.has(entry.building.id));
  const buildingChance = hasUnvisitedBuilding ? 0.68 : 0.28;

  if (buildingCandidates.length && Math.random() < buildingChance) {
    for (const entry of buildingCandidates) {
      const building = entry.building;
      if (!setPath(building.insideX, building.insideZ, null)) continue;
      ai.currentBuildingId = building.id;
      ai.targetId = null;
      ai.state = 'approachBuilding';
      ai.decisions++;
      think('Ich möchte das Gebäude ' + building.name + ' von innen erkunden.');
      return;
    }
  }

  const candidates = [];
  for (let tries = 0; tries < 70; tries++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * (WALK_R - 3);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (dist2d(x, z, ai.x, ai.z) < 9 || !walkable(x, z, null)) continue;
    if (AI_HAZARDS.some(h => dist2d(x, z, h.x, h.z) < h.radius + 3.5)) continue;
    candidates.push({ x: x, z: z, score: explorationScore(x, z) });
  }
  candidates.sort((a, b) => b.score - a.score);
  for (const candidate of candidates.slice(0, 12)) {
    if (!setPath(candidate.x, candidate.z, null)) continue;
    ai.state = 'explore';
    ai.targetId = null;
    think(dist2d(candidate.x, candidate.z, 42, 20) < 10
      ? 'Der Leuchtturm sieht spannend aus!'
      : dist2d(candidate.x, candidate.z, -38, 33) < 11
        ? 'Dort glitzert etwas im Kristallgarten!'
        : 'Ich suche einen Ort, den ich noch nicht kenne.');
    ai.decisions++;
    return;
  }
  startIdle(1, 'Ich suche einen anderen Weg.');
}

const SEEK_TEXT = {
  coin: 'Oh, eine Goldmünze!',
  jumppad: 'Ein Sprungpad! Das probiere ich aus.',
  campfire: 'Ein Lagerfeuer! Da gehe ich hin.',
  crate: 'Was ist das für eine Kiste?',
  beacon: 'Ein Signal! Ich untersuche es genauer.',
  energy: 'Ein Energiekristall! Den kann ich gebrauchen.',
  medkit: 'Ein Medkit! Das kann ich gut gebrauchen.',
  star: 'Ein XP-Stern! Den sammle ich ein.',
  speed: 'Ein Speed-Orb! Damit werde ich schneller.',
  shield: 'Ein Schild-Orb! Das schützt mich am Vulkan.',
  batteryPack: 'Ein Batteriepack! Damit lade ich meinen Akku ordentlich auf.',
  heartCrystal: 'Ein Herz-Kristall! Den hebe ich für meine Gesundheit auf.',
  megaStar: 'Wow, ein Mega-Stern! Das gibt richtig viele Erfahrungspunkte.',
  goldChest: 'Eine Schatztruhe! Was da wohl alles drin ist?',
  coinMagnet: 'Ein Münzmagnet! Damit erwische ich Münzen viel leichter.',
  doubleXP: 'Ein Doppel-XP-Kristall! Jetzt lohnt sich jede Entdeckung.',
  jumpBoost: 'Ein Sprung-Booster! Damit komme ich höher hinaus.',
  repairDrone: 'Eine Reparaturdrohne! Die kann mich wieder fit machen.',
  turboBattery: 'Eine Turbo-Batterie! Energie und Tempo auf einmal.',
  sunShard: 'Ein Sonnenfragment! Es fühlt sich voller Energie an.',
  moonShard: 'Ein Mondsplitter! Ein kleiner Schutz für schwierige Wege.',
  luckCharm: 'Ein Glücksbringer! Vielleicht bringt er mir extra Münzen.',
  radarPulse: 'Ein Radarimpuls! Ich kann weiter entfernte Dinge entdecken.',
  teleportRune: 'Eine Teleport-Rune! Mal sehen, wohin sie mich bringt.',
  frostShield: 'Ein Frostschild! Damit bin ich länger geschützt.',
  springCoil: 'Eine Sprungfeder! Los geht der Hüpfer!',
  mysteryBox: 'Eine geheimnisvolle Kiste! Ich bin gespannt auf die Überraschung.',
  emerald: 'Ein seltener Smaragd! Der ist bestimmt etwas wert.',
  energyFlower: 'Eine Energieblume! Ihre Kraft kann ich gut gebrauchen.',
  timeCrystal: 'Ein Zeitkristall! Er verlangsamt gefährliche Momente.'
};

const ITEM_UTILITY = {
  balanced: { coin: 1.6, jumppad: 1.2, campfire: 1.35, crate: 0.85, beacon: 1.75, energy: 1.4, medkit: 2.0, star: 1.45, speed: 1.15, shield: 1.3, batteryPack: 1.7, heartCrystal: 2.0, megaStar: 1.9, goldChest: 1.8, coinMagnet: 1.35, doubleXP: 1.6, jumpBoost: 1.2, repairDrone: 1.8, turboBattery: 1.5, sunShard: 1.4, moonShard: 1.2, luckCharm: 1.4, radarPulse: 1.5, teleportRune: 1.25, frostShield: 1.35, springCoil: 1.3, mysteryBox: 1.8, emerald: 1.6, energyFlower: 1.5, timeCrystal: 1.4 },
  explorer: { coin: 1.0, jumppad: 1.45, campfire: 1.0, crate: 0.8, beacon: 2.8, energy: 1.35, medkit: 1.8, star: 1.8, speed: 1.4, shield: 1.2, batteryPack: 1.5, heartCrystal: 1.7, megaStar: 1.8, goldChest: 1.4, coinMagnet: 1.2, doubleXP: 1.7, jumpBoost: 1.6, repairDrone: 1.5, turboBattery: 1.7, sunShard: 1.4, moonShard: 1.2, luckCharm: 1.2, radarPulse: 2.4, teleportRune: 1.8, frostShield: 1.3, springCoil: 1.8, mysteryBox: 1.7, emerald: 1.3, energyFlower: 1.4, timeCrystal: 1.5 },
  collector: { coin: 3.2, jumppad: 0.8, campfire: 1.1, crate: 0.55, beacon: 1.0, energy: 1.5, medkit: 2.1, star: 2.3, speed: 1.0, shield: 0.9, batteryPack: 1.4, heartCrystal: 1.5, megaStar: 2.8, goldChest: 3.0, coinMagnet: 2.4, doubleXP: 2.5, jumpBoost: 0.9, repairDrone: 1.4, turboBattery: 1.3, sunShard: 2.0, moonShard: 0.9, luckCharm: 2.5, radarPulse: 1.0, teleportRune: 0.8, frostShield: 0.9, springCoil: 0.9, mysteryBox: 2.7, emerald: 2.8, energyFlower: 1.3, timeCrystal: 1.0 },
  curious: { coin: 1.2, jumppad: 1.6, campfire: 1.1, crate: 1.2, beacon: 2.4, energy: 2.0, medkit: 2.0, star: 2.1, speed: 1.5, shield: 1.5, batteryPack: 1.8, heartCrystal: 1.6, megaStar: 2.3, goldChest: 1.9, coinMagnet: 1.7, doubleXP: 2.1, jumpBoost: 1.9, repairDrone: 1.7, turboBattery: 1.8, sunShard: 1.9, moonShard: 1.6, luckCharm: 1.7, radarPulse: 2.3, teleportRune: 2.1, frostShield: 1.6, springCoil: 1.8, mysteryBox: 2.8, emerald: 2.1, energyFlower: 2.0, timeCrystal: 1.7 }
};

const ITEM_BASE_VALUE = {
  coin: 1.8, jumppad: 1.0, campfire: 1.4, crate: 0.5, beacon: 2.8,
  energy: 2.5, medkit: 2.7, star: 2.9, speed: 1.3, shield: 1.7,
  batteryPack: 2.5, heartCrystal: 2.4, megaStar: 3.1, goldChest: 3.0, coinMagnet: 1.9,
  doubleXP: 2.7, jumpBoost: 1.8, repairDrone: 2.4, turboBattery: 2.2, sunShard: 2.2,
  moonShard: 1.8, luckCharm: 2.0, radarPulse: 2.0, teleportRune: 1.8, frostShield: 2.0,
  springCoil: 1.8, mysteryBox: 2.8, emerald: 2.8, energyFlower: 2.0, timeCrystal: 1.9
};


const AI_MISSIONS = [
  { id: 'collect', title: 'Sammlerauftrag', description: 'Sammle 5 Items ein', event: 'collect', target: 5, rewardXP: 20, rewardCoins: 3 },
  { id: 'explore', title: 'Inselerkundung', description: 'Besuche 4 neue Gebiete', event: 'explore', target: 4, rewardXP: 25, rewardCoins: 2 },
  { id: 'beacon', title: 'Signaljäger', description: 'Analysiere 2 Signal-Beacons', event: 'beacon', target: 2, rewardXP: 30, rewardCoins: 4 },
  { id: 'survive', title: 'Durchhalten', description: 'Bleibe 45 Sekunden auf den Beinen', event: 'survive', target: 45, rewardXP: 25, rewardCoins: 3 }
];

function awardAIExperience(amount) {
  const multiplier = ai.xpBoostUntil > ai.simTime ? 2 : 1;
  ai.xp += Math.round(amount * multiplier);
}

function getAIMissionStatus() {
  const mission = AI_MISSIONS[ai.missionIndex % AI_MISSIONS.length];
  const progress = mission.event === 'survive' ? Math.min(mission.target, ai.missionProgress) : Math.min(mission.target, Math.floor(ai.missionProgress));
  return {
    mission: mission,
    progress: progress,
    target: mission.target,
    percent: Math.min(100, progress / mission.target * 100),
    completed: ai.missionCompleted
  };
}

function recordMissionProgress(event, amount) {
  const mission = AI_MISSIONS[ai.missionIndex % AI_MISSIONS.length];
  if (!mission || mission.event !== event) return;
  ai.missionProgress += amount || 1;
  if (ai.missionProgress + 0.0001 < mission.target) return;
  awardAIExperience(mission.rewardXP);
  ai.coins += mission.rewardCoins;
  ai.missionCompleted++;
  ai.missionIndex = (ai.missionIndex + 1) % AI_MISSIONS.length;
  ai.missionProgress = 0;
  const next = AI_MISSIONS[ai.missionIndex];
  think('Aufgabe geschafft! +' + mission.rewardXP + ' XP und +' + mission.rewardCoins + ' Münzen. Als Nächstes: ' + next.title + '.');
}

function updateMissionProgress(dt) {
  const mission = AI_MISSIONS[ai.missionIndex % AI_MISSIONS.length];
  if (mission && mission.event === 'survive' && ai.health > 0) recordMissionProgress('survive', dt);
}

/* Zeitlich begrenzte Insel-Events bringen wechselnde Ziele und Bonus-Items. */
const ISLAND_EVENTS = [
  { id: 'crystalRain', title: 'Kristallregen', description: 'Sammle 3 seltene Spezial-Items', objective: 'rare', target: 3, duration: 48, rewardXP: 45, rewardCoins: 6, spawnPool: ['emerald','sunShard','moonShard','megaStar','timeCrystal'] },
  { id: 'treasureRush', title: 'Schatzjagd', description: 'Sammle 5 Items auf der Insel', objective: 'collect', target: 5, duration: 48, rewardXP: 38, rewardCoins: 10, spawnPool: ['coin','goldChest','mysteryBox','coin'] },
  { id: 'energyWave', title: 'Energiewelle', description: 'Sammle 3 Energie-Items', objective: 'energy', target: 3, duration: 48, rewardXP: 42, rewardCoins: 6, spawnPool: ['energy','batteryPack','energyFlower','turboBattery'] },
  { id: 'explorerTrail', title: 'Sternenpfad', description: 'Erkunde 3 neue Inselgebiete', objective: 'explore', target: 3, duration: 52, rewardXP: 50, rewardCoins: 7, spawnPool: ['star','radarPulse','doubleXP'] },
  { id: 'signalHunt', title: 'Signaljagd', description: 'Analysiere 2 Signal-Beacons', objective: 'beacon', target: 2, duration: 52, rewardXP: 48, rewardCoins: 8, spawnPool: ['beacon','beacon','radarPulse'] },
  { id: 'friendshipTrail', title: 'Freundschaftsband', description: 'Erlebe 2 Gespräche zwischen KI-Bewohnern', objective: 'social', target: 2, duration: 56, rewardXP: 55, rewardCoins: 9, spawnPool: ['heartCrystal','luckCharm','star'] },
  { id: 'lostSignal', title: 'Verlorenes Signal', description: 'Entdecke 3 neue Inselgebiete', objective: 'explore', target: 3, duration: 54, rewardXP: 46, rewardCoins: 8, spawnPool: ['beacon','radarPulse','timeCrystal'] }
];
const islandEventState = {
  index: -1, active: false, remaining: 0, nextIn: 14, progress: 0,
  completed: 0, spawned: 0, spawnTimer: 0, feedbackTimer: 0,
  feedback: '', success: false
};
let remoteIslandEvent = null;

function getIslandEventStatus() {
  if (remoteIslandEvent) return remoteIslandEvent;
  const event = ISLAND_EVENTS[islandEventState.index];
  if (islandEventState.active && event) {
    return {
      state: 'active', id: event.id, title: event.title, description: event.description,
      progress: Math.min(event.target, islandEventState.progress), target: event.target,
      percent: clamp(islandEventState.progress / event.target * 100, 0, 100),
      remaining: Math.max(0, islandEventState.remaining), nextIn: 0,
      rewardXP: event.rewardXP, rewardCoins: event.rewardCoins, completed: islandEventState.completed
    };
  }
  if (islandEventState.feedbackTimer > 0 && event) {
    return {
      state: islandEventState.success ? 'success' : 'failed', id: event.id, title: event.title,
      description: islandEventState.feedback, progress: Math.min(event.target, islandEventState.progress),
      target: event.target, percent: clamp(islandEventState.progress / event.target * 100, 0, 100),
      remaining: 0, nextIn: Math.max(0, islandEventState.nextIn),
      rewardXP: event.rewardXP, rewardCoins: event.rewardCoins, completed: islandEventState.completed
    };
  }
  return {
    state: 'waiting', id: '', title: 'Nächstes Insel-Event',
    description: 'Ein neues Ereignis wartet auf dich.', progress: 0, target: 1,
    percent: 0, remaining: 0, nextIn: Math.max(0, islandEventState.nextIn),
    rewardXP: 0, rewardCoins: 0, completed: islandEventState.completed
  };
}

function getIslandEventSnapshot() {
  const status = getIslandEventStatus();
  return {
    state: status.state, id: status.id, title: status.title, description: status.description,
    progress: status.progress, target: status.target, percent: status.percent,
    remaining: status.remaining, nextIn: status.nextIn,
    rewardXP: status.rewardXP, rewardCoins: status.rewardCoins, completed: status.completed
  };
}

function setRemoteIslandEvent(data) {
  if (!data || typeof data !== 'object') {
    remoteIslandEvent = null;
    return;
  }
  const states = ['active', 'waiting', 'success', 'failed'];
  remoteIslandEvent = {
    state: states.includes(data.state) ? data.state : 'waiting',
    id: typeof data.id === 'string' ? data.id.slice(0, 40) : '',
    title: typeof data.title === 'string' ? data.title.slice(0, 60) : 'Insel-Event',
    description: typeof data.description === 'string' ? data.description.slice(0, 120) : '',
    progress: isNum(data.progress) ? Math.max(0, data.progress) : 0,
    target: isNum(data.target) ? Math.max(1, data.target) : 1,
    percent: isNum(data.percent) ? clamp(data.percent, 0, 100) : 0,
    remaining: isNum(data.remaining) ? Math.max(0, data.remaining) : 0,
    nextIn: isNum(data.nextIn) ? Math.max(0, data.nextIn) : 0,
    rewardXP: isNum(data.rewardXP) ? Math.max(0, data.rewardXP) : 0,
    rewardCoins: isNum(data.rewardCoins) ? Math.max(0, data.rewardCoins) : 0,
    completed: isNum(data.completed) ? Math.max(0, data.completed) : 0
  };
}

function startIslandEvent() {
  const choices = ISLAND_EVENTS.map((event, index) => index)
    .filter(index => index !== islandEventState.index);
  islandEventState.index = choices[Math.floor(Math.random() * choices.length)];
  const event = ISLAND_EVENTS[islandEventState.index];
  islandEventState.active = true;
  islandEventState.remaining = event.duration;
  islandEventState.progress = 0;
  islandEventState.spawned = 0;
  islandEventState.spawnTimer = 1.5;
  islandEventState.feedback = '';
  islandEventState.feedbackTimer = 0;
  islandEventState.success = false;
  think('Insel-Event gestartet: ' + event.title + '! ' + event.description + '.');
}

function recordIslandEventProgress(objective, amount) {
  if (!islandEventState.active) return;
  const event = ISLAND_EVENTS[islandEventState.index];
  if (!event || event.objective !== objective) return;
  islandEventState.progress += Math.max(0, Number(amount) || 1);
  if (islandEventState.progress + 0.0001 < event.target) return;
  islandEventState.progress = event.target;
  islandEventState.active = false;
  islandEventState.success = true;
  islandEventState.completed++;
  recordLongPlayProgress('events', 1);
  islandEventState.feedback = 'Geschafft! +' + event.rewardXP + ' XP und +' + event.rewardCoins + ' Münzen.';
  islandEventState.feedbackTimer = 8;
  islandEventState.nextIn = 22;
  awardAIExperience(event.rewardXP);
  ai.coins += event.rewardCoins;
  think('Event geschafft: ' + event.title + '! ' + islandEventState.feedback);
}

function tickIslandEvent(dt) {
  if (!isAuthority()) return;
  if (islandEventState.active) {
    islandEventState.remaining = Math.max(0, islandEventState.remaining - dt);
    islandEventState.spawnTimer -= dt;
    const event = ISLAND_EVENTS[islandEventState.index];
    if (event && islandEventState.spawnTimer <= 0 && islandEventState.spawned < 5 &&
        worldItemSpawningEnabled && items.size < WORLD_ITEM_TARGET) {
      const type = event.spawnPool[Math.floor(Math.random() * event.spawnPool.length)];
      if (spawnWorldItem(type)) islandEventState.spawned++;
      islandEventState.spawnTimer = 8 + Math.random() * 2;
    }
    if (islandEventState.remaining <= 0 && islandEventState.active) {
      islandEventState.active = false;
      islandEventState.success = false;
      islandEventState.feedback = 'Zeit abgelaufen. Das nächste Event kommt bald.';
      islandEventState.feedbackTimer = 7;
      islandEventState.nextIn = 22;
      think('Das Event ' + (event ? event.title : '') + ' ist vorbei. Beim nächsten Mal klappt es!');
    }
    return;
  }
  if (islandEventState.feedbackTimer > 0) islandEventState.feedbackTimer = Math.max(0, islandEventState.feedbackTimer - dt);
  islandEventState.nextIn = Math.max(0, islandEventState.nextIn - dt);
  if (islandEventState.nextIn <= 0) startIslandEvent();
}

function recordItemCollected(type) {
  const missionEvent = 'collect';
  recordMissionProgress(missionEvent, 1);
  recordIslandEventProgress('collect', 1);
  if (NEW_ITEM_TYPES.includes(type)) {
    recordIslandEventProgress('rare', 1);
    recordLongPlayProgress('rareFinds', 1);
  }
  if (['energy', 'batteryPack', 'repairDrone', 'turboBattery', 'sunShard', 'energyFlower'].includes(type)) {
    recordIslandEventProgress('energy', 1);
  }
}

/* Die Welt startet mit allen Item-Arten und füllt eingesammelte Objekte langsam nach. */
const WORLD_ITEM_TARGET = 40;
let worldItemSpawningEnabled = true;
let worldItemSpawnTimer = 6;
const WORLD_ITEM_POOL = [
  'coin','coin','coin','star','star','energy','energy','medkit','batteryPack','heartCrystal',
  'megaStar','goldChest','mysteryBox','emerald','energyFlower','speed','shield','beacon',
  'doubleXP','coinMagnet','radarPulse','sunShard','moonShard','jumpBoost','repairDrone',
  'turboBattery','luckCharm','frostShield','timeCrystal','teleportRune','springCoil'
];

function findWorldItemPosition() {
  for (let attempt = 0; attempt < 110; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 14 + Math.sqrt(Math.random()) * (WALK_R - 25);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (dist2d(x, z, ai.x, ai.z) < 9) continue;
    if (AI_HAZARDS.some(zone => dist2d(x, z, zone.x, zone.z) < zone.radius + 8)) continue;
    if (!walkableStatic(x, z) || placementError('coin', x, z)) continue;
    return { x: round2(x), z: round2(z) };
  }
  return null;
}

function spawnWorldItem(type) {
  if (!ITEM_TYPES.includes(type) || items.size >= MAX_ITEMS) return false;
  const position = findWorldItemPosition();
  if (!position || placementError(type, position.x, position.z)) return false;
  createItem(nextItemId++, type, position.x, position.z);
  return true;
}

function seedStarterItems() {
  if (!isAuthority() || items.size) return 0;
  let created = 0;
  ITEM_TYPES.forEach(type => { if (spawnWorldItem(type)) created++; });
  for (let i = 0; i < 10 && items.size < WORLD_ITEM_TARGET; i++) {
    const type = WORLD_ITEM_POOL[Math.floor(Math.random() * WORLD_ITEM_POOL.length)];
    if (spawnWorldItem(type)) created++;
  }
  worldItemSpawningEnabled = true;
  worldItemSpawnTimer = 7;
  return created;
}

function tickWorldItemSpawns(dt) {
  if (!worldItemSpawningEnabled || !isAuthority() || items.size >= WORLD_ITEM_TARGET || items.size >= MAX_ITEMS) return;
  worldItemSpawnTimer -= dt;
  if (worldItemSpawnTimer > 0) return;
  const type = WORLD_ITEM_POOL[Math.floor(Math.random() * WORLD_ITEM_POOL.length)];
  spawnWorldItem(type);
  worldItemSpawnTimer = 6 + Math.random() * 5;
}

function repopulateWorldItems() {
  if (!isAuthority()) return 0;
  worldItemSpawningEnabled = true;
  if (!items.size) return seedStarterItems();
  let created = 0;
  for (let i = 0; i < 12 && items.size < WORLD_ITEM_TARGET; i++) {
    const type = WORLD_ITEM_POOL[Math.floor(Math.random() * WORLD_ITEM_POOL.length)];
    if (spawnWorldItem(type)) created++;
  }
  worldItemSpawnTimer = 5;
  return created;
}

/* Bewertet jedes Ziel nach Nutzen, Dringlichkeit, Lernerfahrung, Entfernung und Risiko. *//* Bewertet jedes Ziel nach Nutzen, Dringlichkeit, Lernerfahrung, Entfernung und Risiko. */
function scoreItemTarget(item) {
  const distance = dist2d(ai.x, ai.z, item.x, item.z);
  const detectionRange = ai.radarUntil > ai.simTime ? DETECT_R + 26 : DETECT_R + 24;
  if (distance > detectionRange) return -Infinity;
  if (item.type === 'medkit' && ai.health >= 96) return -Infinity;
  if (item.type === 'energy' && ai.energy >= 94) return -Infinity;
  if (item.type === 'campfire' && ai.energy >= 94) return -Infinity;
  if (item.type === 'speed' && ai.speedBoostUntil > ai.simTime) return -Infinity;
  if (item.type === 'shield' && ai.shieldUntil > ai.simTime) return -Infinity;

  const weights = ITEM_UTILITY[ai.mode] || ITEM_UTILITY.balanced;
  const memory = ai.memory.get(item.id) || { visits: 0, lastVisit: 0 };
  const novelty = memory.visits > 0
    ? Math.min(2.1, Math.max(0, ai.simTime - memory.lastVisit) * 0.02)
    : 1.25;
  const repeatPenalty = Math.min(3.5, memory.visits * 1.05);
  const learnedInterest = clamp(ai.preferences[item.type] || 0, -3, 5) * 0.55;
  const healthNeed = ['medkit','heartCrystal','repairDrone'].includes(item.type) ? Math.max(0, AI_MAX_HEALTH - ai.health) * 0.18 : 0;
  const energyNeed = ['energy','campfire','batteryPack','repairDrone','turboBattery','sunShard','energyFlower'].includes(item.type)
    ? Math.max(0, 70 - ai.energy) * 0.18 : 0;

  const nearestHazard = AI_HAZARDS.reduce((best, zone) =>
    Math.min(best, dist2d(ai.x, ai.z, zone.x, zone.z)), Infinity);
  const shieldNeed = ['shield','moonShard','frostShield'].includes(item.type) && !ai.shieldActive && nearestHazard < 45
    ? (45 - nearestHazard) * 0.14 + 2.2 : 0;

  let hazardPenalty = 0;
  if (!ai.shieldActive) {
    AI_HAZARDS.forEach(zone => {
      const targetDistance = dist2d(item.x, item.z, zone.x, zone.z);
      if (targetDistance < zone.radius + 3) {
        hazardPenalty += 20 + (zone.radius + 3 - targetDistance) * 1.8;
      } else if (targetDistance < zone.radius + 14) {
        hazardPenalty += (zone.radius + 14 - targetDistance) * 0.34;
      }
    });
  }

  return (weights[item.type] || 1) * 1.65
    + (ITEM_BASE_VALUE[item.type] || 1)
    + novelty + learnedInterest + healthNeed + energyNeed + shieldNeed
    - repeatPenalty - distance * 0.045 - hazardPenalty;
}

function scanForItems(allowReplace, survivalOnly) {
  const currentItem = allowReplace && ai.targetId !== null ? items.get(ai.targetId) : null;
  const currentScore = currentItem ? scoreItemTarget(currentItem) : -Infinity;
  const candidates = [];

  for (const it of items.values()) {
    if (it.id === ai.targetId) continue;
    if (survivalOnly && !['energy', 'campfire', 'medkit', 'batteryPack', 'heartCrystal', 'repairDrone', 'turboBattery', 'energyFlower', 'sunShard'].includes(it.type)) continue;
    if ((ai.cooldowns.get(it.id) || 0) > ai.simTime) continue;
    const utility = scoreItemTarget(it);
    if (!Number.isFinite(utility)) continue;
    candidates.push({ item: it, utility: utility });
  }

  candidates.sort((a, b) => b.utility - a.utility);
  if (allowReplace && currentItem && candidates.length &&
      candidates[0].utility < currentScore + 3.2) return false;
  if (allowReplace && currentItem && !candidates.length) return false;

  for (const candidate of candidates) {
    const it = candidate.item;
    if (setPath(it.x, it.z, it.id)) {
      ai.state = 'seek';
      ai.targetId = it.id;
      ai.decisions++;
      if (it.type === 'medkit' && ai.health < 55) {
        think('Meine Gesundheit ist niedrig. Ich brauche dringend das Medkit!');
      } else if ((it.type === 'energy' || it.type === 'campfire') && ai.energy < 30) {
        think('Mein Akku ist fast leer. Ich suche dringend Energie.');
      } else if (it.type === 'shield' && !ai.shieldActive) {
        think('Ein Schild wäre bei den Gefahren in der Nähe sehr nützlich.');
      } else {
        think(SEEK_TEXT[it.type] || 'Das möchte ich mir ansehen.');
      }
      return true;
    }
    ai.cooldowns.set(it.id, ai.simTime + 14);
  }
  return false;
}

function rewardPreference(type, amount) {
  ai.preferences[type] = clamp((ai.preferences[type] || 0) + amount, -3, 5);
}

function collectCoin(item) {
  ai.coins += ai.luckCharmUntil > ai.simTime ? 2 : 1;
  awardAIExperience(5);
  recordItemCollected(item.type);
  rewardPreference('coin', 0.35);
  ai.memory.set(item.id, { visits: 1, lastVisit: ai.simTime });
  for (let i = 0; i < 16; i++) spawnParticle(item.x, ai.y + 1, item.z, 0xffd23f, 1 + Math.random() * 2, 0.8);
  removeItem(item.id);
  startIdle(1.2, 'Münze eingesammelt! Jetzt habe ich ' + ai.coins + '.');
}

function collectSpecialItem(item) {
  let message = 'Das ist ein toller Fund!';
  switch (item.type) {
    case 'batteryPack':
      ai.energy = Math.min(100, ai.energy + 45); awardAIExperience(4); message = 'Batteriepack! +45 Energie.'; break;
    case 'heartCrystal':
      ai.health = Math.min(AI_MAX_HEALTH, ai.health + 35); awardAIExperience(4); message = 'Herz-Kristall! +35 HP.'; break;
    case 'megaStar':
      awardAIExperience(30); message = 'Mega-Stern! +30 XP.'; break;
    case 'goldChest':
      ai.coins += 5; awardAIExperience(10); message = 'Schatztruhe! +5 Münzen und +10 XP.'; break;
    case 'coinMagnet':
      ai.coinMagnetUntil = ai.simTime + 25; message = 'Münzmagnet aktiv! Ich sammle Münzen aus größerer Entfernung.'; break;
    case 'doubleXP':
      ai.xpBoostUntil = ai.simTime + 25; message = 'Doppel-XP aktiv! 25 Sekunden lang doppelte Erfahrung.'; break;
    case 'jumpBoost':
      ai.jumpBoostUntil = ai.simTime + 20; message = 'Sprung-Booster aktiv! Meine Sprünge werden höher.'; break;
    case 'repairDrone':
      ai.health = Math.min(AI_MAX_HEALTH, ai.health + 20);
      ai.energy = Math.min(100, ai.energy + 20);
      awardAIExperience(5); message = 'Reparaturdrohne! +20 HP und +20 Energie.'; break;
    case 'turboBattery':
      ai.energy = Math.min(100, ai.energy + 25);
      ai.speedBoostUntil = Math.max(ai.speedBoostUntil, ai.simTime + 16);
      message = 'Turbo-Batterie! +25 Energie und 16 Sekunden Tempo-Boost.'; break;
    case 'sunShard':
      ai.energy = Math.min(100, ai.energy + 18); awardAIExperience(8); message = 'Sonnenfragment! +18 Energie und +8 XP.'; break;
    case 'moonShard':
      ai.shieldUntil = Math.max(ai.shieldUntil, ai.simTime + 12);
      ai.shieldActive = true; ai.health = Math.min(AI_MAX_HEALTH, ai.health + 5);
      message = 'Mondsplitter! 12 Sekunden Schutz und +5 HP.'; break;
    case 'luckCharm':
      ai.luckCharmUntil = ai.simTime + 30; message = 'Glücksbringer aktiv! Münzen bringen 30 Sekunden einen Bonus.'; break;
    case 'radarPulse':
      ai.radarUntil = ai.simTime + 25; message = 'Radarimpuls aktiv! Ich entdecke Items aus größerer Entfernung.'; break;
    case 'teleportRune': {
      let moved = false;
      for (let i = 0; i < 45; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 12 + Math.random() * 24;
        const x = clamp(ai.x + Math.cos(angle) * radius, -WALK_R + 2, WALK_R - 2);
        const z = clamp(ai.z + Math.sin(angle) * radius, -WALK_R + 2, WALK_R - 2);
        if (AI_HAZARDS.some(zone => dist2d(x, z, zone.x, zone.z) < zone.radius + 5)) continue;
        if (walkable(x, z, null)) {
          ai.x = x; ai.z = z; ai.path = []; ai.pathIndex = 0; ai.goal = null;
          ai.targetId = null; ai.currentBuildingId = ''; moved = true; break;
        }
      }
      message = moved ? 'Teleport-Rune! Ich bin an einem sicheren Ort gelandet.' : 'Die Rune findet gerade keinen sicheren Zielort.';
      break;
    }
    case 'frostShield':
      ai.shieldUntil = Math.max(ai.shieldUntil, ai.simTime + 30);
      ai.shieldActive = true; message = 'Frostschild aktiviert! 30 Sekunden Schutz.'; break;
    case 'springCoil':
      awardAIExperience(3); message = 'Sprungfeder! Ein Extra-Sprung!'; break;
    case 'mysteryBox': {
      const reward = Math.floor(Math.random() * 4);
      if (reward === 0) { ai.coins += 4; message = 'Mystery-Box: +4 Münzen!'; }
      else if (reward === 1) { ai.energy = Math.min(100, ai.energy + 30); message = 'Mystery-Box: +30 Energie!'; }
      else if (reward === 2) { ai.health = Math.min(AI_MAX_HEALTH, ai.health + 24); message = 'Mystery-Box: +24 HP!'; }
      else { awardAIExperience(22); message = 'Mystery-Box: +22 XP!'; }
      break;
    }
    case 'emerald':
      ai.coins += 3; awardAIExperience(7); message = 'Smaragd! +3 Münzen und +7 XP.'; break;
    case 'energyFlower':
      ai.energy = Math.min(100, ai.energy + 28); awardAIExperience(4); message = 'Energieblume! +28 Energie.'; break;
    case 'timeCrystal':
      ai.slowTimeUntil = ai.simTime + 20; message = 'Zeitkristall aktiv! Gefahren richten 20 Sekunden weniger Schaden an.'; break;
  }
  rewardPreference(item.type, 0.4);
  recordItemCollected(item.type);
  const colors = {
    batteryPack:0x54e5ae,heartCrystal:0xff5478,megaStar:0xffe26b,goldChest:0xe4aa37,coinMagnet:0xf05a62,
    doubleXP:0xc58bff,jumpBoost:0xb58aff,repairDrone:0x71e9d1,turboBattery:0x5de5ff,sunShard:0xffc94f,
    moonShard:0x9ab8ff,luckCharm:0x75d65b,radarPulse:0x67e9ff,teleportRune:0x9f9bff,frostShield:0x9beaff,
    springCoil:0x66e8a4,mysteryBox:0x9b75ef,emerald:0x42d98e,energyFlower:0x88efa8,timeCrystal:0xb897ff
  };
  for (let i = 0; i < 15; i++) {
    spawnParticle(item.x, 1 + Math.random() * 0.5, item.z, colors[item.type] || 0xffffff, 0.9 + Math.random() * 1.7, 0.85);
  }
  removeItem(item.id);
  if (item.type === 'springCoil') {
    startIdle(0.5, message); ai.state = 'jump'; ai.vy = 21;
  } else {
    startIdle(0.85, message);
  }
}

/* Löst die Interaktion aus, sobald die KI nah genug ist. */
function tryInteract(item) {
  const d = dist2d(ai.x, ai.z, item.x, item.z);
  const ready = (ai.cooldowns.get(item.id) || 0) <= ai.simTime;
  const targeted = ai.targetId === item.id;
  if (item.type === 'coin' && d < (ai.coinMagnetUntil > ai.simTime ? 3.2 : 1)) {
    collectCoin(item);
    return true;
  }
  if (!ready) return false;
  if (NEW_ITEM_TYPES.includes(item.type) && d < 1.65) {
    collectSpecialItem(item);
    return true;
  }
  if (item.type === 'jumppad' && d < 1) {
    ai.cooldowns.set(item.id, ai.simTime + 20);
    awardAIExperience(2);
    startIdle(1, 'Nutze Sprungpad! Juhuuu!');
    ai.state = 'jump';
    ai.vy = ai.jumpBoostUntil > ai.simTime ? 21 : 16;
    item.shake = 0.6;
    return true;
  }
  if (item.type === 'energy' && d < 1.35) {
    ai.energy = Math.min(100, ai.energy + 34);
    awardAIExperience(6);
    rewardPreference('energy', 0.45);
    for (let i = 0; i < 14; i++) spawnParticle(item.x, 1.2, item.z, 0x72ffc4, 1 + Math.random() * 1.8, 0.8);
    recordItemCollected(item.type);
    removeItem(item.id);
    startIdle(0.8, 'Energie aufgeladen! +6 XP.');
    return true;
  }
  if (item.type === 'medkit' && d < 1.5 && ai.health < AI_MAX_HEALTH) {
    ai.health = Math.min(AI_MAX_HEALTH, ai.health + 42);
    awardAIExperience(3);
    rewardPreference('medkit', 0.4);
    for (let i = 0; i < 16; i++) spawnParticle(item.x, 1.1, item.z, 0xff617c, 1 + Math.random() * 1.7, 0.9);
    recordItemCollected(item.type);
    removeItem(item.id);
    startIdle(0.8, 'Medkit eingesammelt! Gesundheit wiederhergestellt.');
    return true;
  }
  if (item.type === 'star' && d < 1.4) {
    awardAIExperience(12);
    rewardPreference('star', 0.35);
    for (let i = 0; i < 18; i++) spawnParticle(item.x, 1.4, item.z, 0xffe26b, 1 + Math.random() * 2, 1);
    recordItemCollected(item.type);
    removeItem(item.id);
    startIdle(0.8, '+12 XP! Ein Stern für meine Sammlung.');
    return true;
  }
  if (item.type === 'speed' && d < 1.4) {
    ai.speedBoostUntil = ai.simTime + 12;
    awardAIExperience(2);
    rewardPreference('speed', 0.3);
    for (let i = 0; i < 14; i++) spawnParticle(item.x, 1.1, item.z, 0x5de5ff, 1 + Math.random() * 2, 0.8);
    recordItemCollected(item.type);
    removeItem(item.id);
    startIdle(0.6, 'Speed-Boost aktiv! Ich bin 12 Sekunden schneller.');
    return true;
  }
  if (item.type === 'shield' && d < 1.4) {
    ai.shieldUntil = ai.simTime + 15;
    ai.shieldActive = true;
    ai.health = Math.min(AI_MAX_HEALTH, ai.health + 8);
    rewardPreference('shield', 0.35);
    for (let i = 0; i < 16; i++) spawnParticle(item.x, 1.1, item.z, 0x78aaff, 1 + Math.random() * 2, 0.9);
    recordItemCollected(item.type);
    removeItem(item.id);
    startIdle(0.6, 'Schild aktiviert! 15 Sekunden Schutz.');
    return true;
  }
  if (item.type === 'beacon' && targeted && d < 2.2) {
    ai.cooldowns.set(item.id, ai.simTime + 42);
    awardAIExperience(10);
    rewardPreference('beacon', 0.5);
    const memory = ai.memory.get(item.id) || { visits: 0, lastVisit: 0 };
    ai.memory.set(item.id, { visits: memory.visits + 1, lastVisit: ai.simTime });
    recordMissionProgress('beacon', 1);
    recordIslandEventProgress('beacon', 1);
    startIdle(2.4, 'Signal analysiert! +10 XP.');
    ai.state = 'inspect';
    ai.targetId = item.id;
    for (let i = 0; i < 18; i++) spawnParticle(item.x, 1.7, item.z, 0x63eaff, 1 + Math.random() * 2, 1);
    return true;
  }
  if (item.type === 'campfire' && targeted && d < 2) {
    ai.cooldowns.set(item.id, ai.simTime + 30);
    rewardPreference('campfire', 0.3);
    ai.rotY = Math.atan2(item.x - ai.x, item.z - ai.z);
    startIdle(3, 'Wärme mich am Feuer...');
    ai.state = 'warm';
    ai.targetId = item.id;
    return true;
  }
  if (item.type === 'crate' && targeted && d < BLOCK_R.crate + AI_R + 0.1) {
    ai.cooldowns.set(item.id, ai.simTime + 60);
    ai.rotY = Math.atan2(item.x - ai.x, item.z - ai.z);
    item.shake = 0.7;
    startIdle(1.8, 'Hä? Rumms! Eine Kiste im Weg?');
    ai.state = 'wonder';
    ai.targetId = item.id;
    return true;
  }
  return false;
}

function walkAroundCrate(crate) {
  if (crate) {
    const base = Math.atan2(crate.x - ai.x, crate.z - ai.z);
    const offsets = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8];
    for (const off of offsets) {
      const x = crate.x + Math.sin(base + off) * 3.5;
      const z = crate.z + Math.cos(base + off) * 3.5;
      if (walkable(x, z, null) && setPath(x, z, null)) {
        ai.state = 'detour';
        ai.targetId = null;
        think('Ich laufe einfach drumherum.');
        return;
      }
    }
  }
  startExplore();
}

function recoverFromStuck() {
  const candidates = [];
  for (let i = 0; i < 28; i++) {
    const angle = i * (Math.PI * 2 / 28) + Math.random() * 0.12;
    const radius = 4 + Math.random() * 5;
    const x = ai.x + Math.cos(angle) * radius;
    const z = ai.z + Math.sin(angle) * radius;
    if (!walkable(x, z, null)) continue;
    candidates.push({ x: x, z: z, score: explorationScore(x, z) - dist2d(x, z, ai.x, ai.z) * 0.04 });
  }
  candidates.sort((a, b) => b.score - a.score);
  for (const candidate of candidates) {
    if (!setPath(candidate.x, candidate.z, null)) continue;
    ai.state = 'detour';
    ai.targetId = null;
    ai.decisions++;
    think('Der Weg ist blockiert. Ich plane eine Ausweichroute.');
    return true;
  }
  return false;
}

function followPath(dt) {
  const fatigue = ai.energy < 25 ? 0.68 : ai.energy < 45 ? 0.84 : 1;
  const boost = ai.speedBoostUntil > ai.simTime ? 1.65 : 1;
  const speed = 4.25 * fatigue * (ai.equipment === 'boots' ? 2 : 1) * boost;
  let remaining = speed * dt;
  ai.moving = true;
  while (remaining > 0 && ai.pathIndex < ai.path.length) {
    const wp = ai.path[ai.pathIndex];
    const d = dist2d(ai.x, ai.z, wp.x, wp.z);
    if (d < 0.05) { ai.pathIndex++; continue; }
    const step = Math.min(remaining, d);
    const nx = ai.x + (wp.x - ai.x) / d * step;
    const nz = ai.z + (wp.z - ai.z) / d * step;
    const ignore = ai.goal ? ai.goal.ignoreId : null;
    /* Steht die KI bereits in einer Sperrzone, darf sie hinauslaufen. */
    if (!walkable(nx, nz, ignore) && walkable(ai.x, ai.z, ignore)) {
      replan();
      return;
    }
    const wanted = Math.atan2(wp.x - ai.x, wp.z - ai.z);
    const diff = Math.atan2(Math.sin(wanted - ai.rotY), Math.cos(wanted - ai.rotY));
    ai.rotY += diff * Math.min(1, dt * 12);
    ai.x = nx;
    ai.z = nz;
    ai.energy = Math.max(0, ai.energy - step * 0.32);
    rememberCurrentZone();
    remaining -= step;
  }
  ai.stuckTimer += dt;
  if (ai.stuckTimer > 2.5) {
    if (dist2d(ai.x, ai.z, ai.stuckX, ai.stuckZ) < 0.5) {
      if (ai.targetId !== null) ai.cooldowns.set(ai.targetId, ai.simTime + 18);
      if (!recoverFromStuck()) startIdle(0.6, 'Ich finde gerade keinen freien Weg.');
      return;
    }
    ai.stuckTimer = 0;
    ai.stuckX = ai.x;
    ai.stuckZ = ai.z;
  }
}

function escapeHazard(hazard) {
  const baseAngle = Math.atan2(ai.z - hazard.z, ai.x - hazard.x);
  const candidates = [];
  for (let i = 0; i < 16; i++) {
    const angle = baseAngle + (i / 16) * Math.PI * 2;
    const distance = hazard.radius + 3.2;
    const x = clamp(hazard.x + Math.cos(angle) * distance, -WALK_R + 1, WALK_R - 1);
    const z = clamp(hazard.z + Math.sin(angle) * distance, -WALK_R + 1, WALK_R - 1);
    if (dist2d(x, z, hazard.x, hazard.z) > hazard.radius + 1.2 && walkable(x, z, null)) {
      candidates.push({ x: x, z: z, distance: dist2d(ai.x, ai.z, x, z) });
    }
  }
  candidates.sort((a, b) => a.distance - b.distance);
  for (const point of candidates) {
    if (!setPath(point.x, point.z, null)) continue;
    ai.state = 'detour';
    ai.targetId = null;
    think('Achtung: ' + hazard.name + '! Ich suche einen sicheren Weg.');
    return true;
  }
  return false;
}

function updateAIHealth(dt) {
  ai.shieldActive = ai.shieldUntil > ai.simTime;
  const hazard = ai.air < 0.7
    ? AI_HAZARDS.find(zone => dist2d(ai.x, ai.z, zone.x, zone.z) < zone.radius)
    : null;
  const enteredHazard = !!hazard && ai.currentHazard !== hazard.id;
  ai.currentHazard = hazard ? hazard.id : '';

  if (hazard && !ai.shieldActive) {
    const timeFactor = ai.slowTimeUntil > ai.simTime ? 0.5 : 1;
    ai.health = Math.max(0, ai.health - dt * hazard.damage * timeFactor);
    if (ai.heatNoticeTimer <= 0) {
      think('Achtung: ' + hazard.name + '! Ich nehme Schaden.');
      ai.heatNoticeTimer = 3.5;
    }
    ai.hazardEscapeTimer = Math.max(0, ai.hazardEscapeTimer - dt);
    if (enteredHazard || (ai.hazardEscapeTimer <= 0 && ai.state !== 'detour')) {
      escapeHazard(hazard);
      ai.hazardEscapeTimer = 1.2;
    }
  } else {
    ai.health = Math.min(AI_MAX_HEALTH, ai.health + dt * 1.4);
    ai.hazardEscapeTimer = 0;
  }

  if (ai.health <= 0) {
    ai.health = 50;
    ai.x = 0;
    ai.z = 0;
    ai.air = 0;
    ai.vy = 0;
    ai.path = [];
    ai.pathIndex = 0;
    ai.goal = null;
    ai.targetId = null;
    ai.energy = Math.max(ai.energy, 45);
    ai.shieldUntil = 0;
    ai.shieldActive = false;
    ai.speedBoostUntil = 0;
    ai.currentHazard = '';
    ai.hazardEscapeTimer = 0;
    ai.currentBuildingId = '';
    startIdle(1.5, 'Neustart in der Inselmitte. Gesundheit: 50 HP.');
  }
}

function updateAI(dt) {
  ai.simTime += dt;
  if (ai.paused) {
    ai.moving = false;
    ai.y = groundHeight(ai.x, ai.z) + ai.air + ai.hover;
    return;
  }
  ai.heatNoticeTimer = Math.max(0, ai.heatNoticeTimer - dt);
  updateAIHealth(dt);
  updateMissionProgress(dt);
  const activeTarget = ai.targetId === null ? null : items.get(ai.targetId);
  const headingForRecharge = activeTarget && ['energy', 'campfire', 'medkit', 'batteryPack', 'heartCrystal', 'repairDrone', 'turboBattery', 'energyFlower', 'sunShard'].includes(activeTarget.type);
  if (ai.energy <= 8 && !['jump', 'warm', 'rest'].includes(ai.state) && !headingForRecharge) {
    const foundSurvivalItem = scanForItems(false, true);
    const survivalTarget = ai.targetId === null ? null : items.get(ai.targetId);
    if (!foundSurvivalItem || !survivalTarget ||
        !['energy', 'campfire', 'medkit', 'batteryPack', 'heartCrystal', 'repairDrone', 'turboBattery', 'energyFlower', 'sunShard'].includes(survivalTarget.type)) {
      ai.path = [];
      ai.goal = null;
      ai.targetId = null;
      ai.state = 'rest';
      ai.timer = 7;
      ai.moving = false;
      think('Akku fast leer. Ich suche zuerst nach einer Ladestation und ruhe mich nur aus, wenn keine erreichbar ist.');
    } else {
      if (ai.currentBuildingId) ai.currentBuildingId = '';
      ai.scanTimer = 1.2;
      think('Akku fast leer. Ich suche dringend Energie!');
    }
  }

  if (ai.state === 'jump') {
    ai.moving = false;
    ai.vy -= 22 * dt;
    ai.air += ai.vy * dt;
    ai.rotY += dt * 5;
    if (ai.air <= 0 && ai.vy < 0) {
      ai.air = 0;
      ai.vy = 0;
      for (let i = 0; i < 12; i++) spawnParticle(ai.x, ai.y + 0.2, ai.z, 0xffffff, 0.8, 0.5);
      startIdle(1, 'Was für ein Sprung!');
    }
  } else if (!['approachBuilding', 'insideBuilding', 'exitBuilding'].includes(ai.state)) {
    /* Münzen und Sprungpads wirken auch, wenn die KI zufällig darüberläuft */
    for (const it of Array.from(items.values())) {
      if (tryInteract(it)) break;
    }
  }

  if (ai.state === 'idle') {
    ai.timer -= dt;
    if (ai.timer <= 0 && !scanForItems()) startExplore();
  } else if (ai.state === 'warm') {
    ai.timer -= dt;
    if (!items.has(ai.targetId)) startIdle(0.8, 'Nanu, wo ist das Feuer hin?');
    else if (ai.timer <= 0) {
      ai.energy = Math.min(100, ai.energy + 38);
      awardAIExperience(3);
      startIdle(0.8, 'Akku am Lagerfeuer geladen! +3 XP.');
    }
  } else if (ai.state === 'rest') {
    ai.timer -= dt;
    ai.energy = Math.min(100, ai.energy + dt * 13);
    if (ai.energy >= 65 || ai.timer <= 0) startIdle(0.5, 'Energie wieder im grünen Bereich.');
  } else if (ai.state === 'inspect') {
    ai.timer -= dt;
    if (ai.timer <= 0) startIdle(0.6, 'Das Signal ist gespeichert. Weiter erkunden!');
  } else if (ai.state === 'approachBuilding') {
    const building = AI_BUILDINGS.find(entry => entry.id === ai.currentBuildingId);
    if (!building) {
      ai.currentBuildingId = '';
      startIdle(0.5, 'Ich suche ein anderes Ziel.');
    } else {
      followPath(dt);
      if (ai.path.length && ai.pathIndex >= ai.path.length) {
        ai.state = 'insideBuilding';
        ai.path = [];
        ai.pathIndex = 0;
        ai.timer = building.visitSeconds;
        ai.moving = false;
        awardAIExperience(2);
        think(building.enterText);
        for (let i = 0; i < 8; i++) {
          spawnParticle(ai.x, ai.y + 1.2, ai.z, 0x8deaff, 0.7 + Math.random(), 0.75);
        }
      }
    }
  } else if (ai.state === 'insideBuilding') {
    const building = AI_BUILDINGS.find(entry => entry.id === ai.currentBuildingId);
    ai.moving = false;
    ai.timer -= dt;
    if (ai.timer <= 0) {
      if (building && setPath(building.exitX, building.exitZ, null)) {
        ai.state = 'exitBuilding';
        think(building.exitText);
      } else {
        const previous = building && ai.buildingVisits.get(building.id);
        if (building) ai.buildingVisits.set(building.id, {
          visits: (previous ? previous.visits : 0) + 1, lastVisit: ai.simTime
        });
        ai.currentBuildingId = '';
        startIdle(0.8, 'Ich verlasse das Gebäude wieder.');
      }
    }
  } else if (ai.state === 'exitBuilding') {
    const building = AI_BUILDINGS.find(entry => entry.id === ai.currentBuildingId);
    if (!building) {
      ai.currentBuildingId = '';
      startIdle(0.5);
    } else {
      followPath(dt);
      if (ai.path.length && ai.pathIndex >= ai.path.length) {
        const previous = ai.buildingVisits.get(building.id);
        ai.buildingVisits.set(building.id, {
          visits: (previous ? previous.visits : 0) + 1, lastVisit: ai.simTime
        });
        ai.currentBuildingId = '';
        startIdle(1.1, 'Ich bin wieder draußen. Weiter geht die Erkundung!');
      }
    }
  } else if (ai.state === 'wonder') {
    ai.timer -= dt;
    if (ai.timer <= 0) walkAroundCrate(items.get(ai.targetId));
  } else if (ai.state === 'explore' || ai.state === 'seek' || ai.state === 'detour') {
    if (ai.state === 'seek' && !items.has(ai.targetId)) {
      startIdle(0.8, 'Nanu, weg ist es!');
    } else {
      ai.scanTimer -= dt;
      let found = false;
      const canSearchSafely = !ai.currentHazard;
      if (canSearchSafely && ai.scanTimer <= 0) {
        const wasSeeking = ai.state === 'seek';
        ai.scanTimer = wasSeeking ? 1.15 : 0.5;
        found = scanForItems(wasSeeking, false);
      }
      if (!found) followPath(dt);
      if (ai.path.length && ai.pathIndex >= ai.path.length) {
        if (ai.targetId !== null) ai.cooldowns.set(ai.targetId, ai.simTime + 10);
        startIdle(0.6 + Math.random() * 1.2, 'Mal umschauen...');
      }
    }
  }

  const flying = ai.equipment === 'jetpack';
  const hoverGoal = flying ? 1.4 + Math.sin(ai.simTime * 2.6) * 0.22 : 0;
  ai.hover += (hoverGoal - ai.hover) * Math.min(1, dt * 5);
  ai.y = groundHeight(ai.x, ai.z) + ai.air + ai.hover;
  updateAmbientThought();
}

function bubbleThought() {
  if (ai.equipment === 'jetpack' && (ai.state === 'explore' || ai.state === 'detour')) {
    return 'Fliege mit dem Jetpack!';
  }
  return ai.thought;
}

function setAIMode(mode) {
  if (!AI_MODES.includes(mode) || ai.mode === mode) return;
  ai.mode = mode;
  ai.cooldowns.clear();
  ai.path = [];
  ai.goal = null;
  const messages = { explorer: 'Ich suche neue Orte und Geheimnisse!', collector: 'Ich halte Ausschau nach Münzen!', curious: 'Ich möchte alles untersuchen und ausprobieren!', balanced: 'Ich entscheide ganz ausgewogen.' };
  const message = messages[mode] || messages.balanced;
  think(message);
  if (!ai.paused) startIdle(0.4, message);
  updateAIControls();
}

function setAIPaused(paused) {
  ai.paused = !!paused;
  ai.moving = false;
  if (!ai.paused) startIdle(0.2, 'Weiter geht\'s!');
  updateAIControls();
}

function setEquipment(value) {
  if (!EQUIPMENT.includes(value) || ai.equipment === value) return;
  ai.equipment = value;
  const texts = { none: 'Wieder ganz normal unterwegs.', jetpack: 'Fliege mit dem Jetpack!',
    boots: 'Wow, diese Stiefel sind schnell!', hat: 'Ich fühle mich magisch!' };
  think(texts[value]);
  updateEquipButtons();
}

function resetAI() {
  ai.x = 0;
  ai.z = 0;
  ai.air = 0;
  ai.vy = 0;
  ai.rotY = 0;
  ai.y = ai.hover;
  ai.cooldowns.clear();
  ai.energy = 100;
  ai.health = AI_MAX_HEALTH;
  ai.shieldUntil = 0;
  ai.shieldActive = false;
  ai.speedBoostUntil = 0;
  ai.coinMagnetUntil = 0; ai.xpBoostUntil = 0; ai.jumpBoostUntil = 0; ai.luckCharmUntil = 0;
  ai.radarUntil = 0; ai.slowTimeUntil = 0;
  ai.heatNoticeTimer = 0;
  ai.currentHazard = '';
  ai.hazardEscapeTimer = 0;
  ai.currentBuildingId = '';
  ai.buildingVisits.clear();
  ai.preferences = { coin: 0, beacon: 0, campfire: 0, energy: 0, jumppad: 0, crate: 0, medkit: 0, star: 0, speed: 0, shield: 0,
    batteryPack: 0, heartCrystal: 0, megaStar: 0, goldChest: 0, coinMagnet: 0, doubleXP: 0, jumpBoost: 0, repairDrone: 0,
    turboBattery: 0, sunShard: 0, moonShard: 0, luckCharm: 0, radarPulse: 0, teleportRune: 0, frostShield: 0,
    springCoil: 0, mysteryBox: 0, emerald: 0, energyFlower: 0, timeCrystal: 0 };
  ai.visitedZones.clear();
  startIdle(1.5, 'Zurück in der Inselmitte!');
}

function clearMap() {
  worldItemSpawningEnabled = false;
  clearItems();
  ai.cooldowns.clear();
  if (ai.state !== 'jump') startIdle(1, 'Alles aufgeräumt!');
}



/* Welt-Items werden während der Autoritäts-Simulation nachgefüllt. */
