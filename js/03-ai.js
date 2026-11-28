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
const GRID_HALF = 38;
const GRID_N = GRID_HALF * 2 + 1;
const staticGrid = new Uint8Array(GRID_N * GRID_N);
for (let gz = 0; gz < GRID_N; gz++) {
  for (let gx = 0; gx < GRID_N; gx++) {
    staticGrid[gz * GRID_N + gx] = walkableStatic(gx - GRID_HALF, gz - GRID_HALF) ? 1 : 0;
  }
}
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
function think(text) { ai.thought = text; }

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
function startExplore() {
  for (let tries = 0; tries < 25; tries++) {
    let x, z, text = 'Erkunde die Insel...';
    if (Math.random() < 0.15) {
      x = POND.x + (ai.x < POND.x ? 11 : -11);
      z = POND.z;
      text = 'Ich spaziere über die Brücke!';
    } else if (Math.random() < 0.12) {
      x = RUIN.x + 1;
      z = RUIN.z + 1.2;
      text = 'Was verbirgt die alte Ruine?';
    } else {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * (WALK_R - 2);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }
    if (dist2d(x, z, ai.x, ai.z) < 6 || !walkable(x, z, null)) continue;
    if (setPath(x, z, null)) {
      ai.state = 'explore';
      ai.targetId = null;
      think(text);
      return;
    }
  }
  startIdle(1, 'Hmm, wohin nur?');
}

const SEEK_TEXT = {
  coin: 'Oh, eine Goldmünze!',
  jumppad: 'Ein Sprungpad! Das probiere ich aus.',
  campfire: 'Ein Lagerfeuer! Da gehe ich hin.',
  crate: 'Was ist das für eine Kiste?'
};

function scanForItems() {
  const candidates = [];
  for (const it of items.values()) {
    if ((ai.cooldowns.get(it.id) || 0) > ai.simTime) continue;
    const d = dist2d(ai.x, ai.z, it.x, it.z);
    if (d <= DETECT_R) candidates.push({ item: it, d: d });
  }
  candidates.sort((a, b) => a.d - b.d);
  for (const c of candidates) {
    const it = c.item;
    if (setPath(it.x, it.z, it.id)) {
      ai.state = 'seek';
      ai.targetId = it.id;
      think(SEEK_TEXT[it.type]);
      return true;
    }
    ai.cooldowns.set(it.id, ai.simTime + 10);
  }
  return false;
}

function collectCoin(item) {
  ai.coins++;
  for (let i = 0; i < 16; i++) spawnParticle(item.x, ai.y + 1, item.z, 0xffd23f, 1 + Math.random() * 2, 0.8);
  removeItem(item.id);
  startIdle(1.2, 'Münze eingesammelt! Jetzt habe ich ' + ai.coins + '.');
}

/* Löst die Interaktion aus, sobald die KI nah genug ist. */
function tryInteract(item) {
  const d = dist2d(ai.x, ai.z, item.x, item.z);
  const ready = (ai.cooldowns.get(item.id) || 0) <= ai.simTime;
  const targeted = ai.targetId === item.id;
  if (item.type === 'coin' && d < 1) {
    collectCoin(item);
    return true;
  }
  if (!ready) return false;
  if (item.type === 'jumppad' && d < 1) {
    ai.cooldowns.set(item.id, ai.simTime + 20);
    startIdle(1, 'Nutze Sprungpad! Juhuuu!');
    ai.state = 'jump';
    ai.vy = 16;
    item.shake = 0.6;
    return true;
  }
  if (item.type === 'campfire' && targeted && d < 2) {
    ai.cooldowns.set(item.id, ai.simTime + 30);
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

function followPath(dt) {
  const speed = 3.6 * (ai.equipment === 'boots' ? 2 : 1);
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
    remaining -= step;
  }
  ai.stuckTimer += dt;
  if (ai.stuckTimer > 2.5) {
    if (dist2d(ai.x, ai.z, ai.stuckX, ai.stuckZ) < 0.5) {
      if (ai.targetId !== null) ai.cooldowns.set(ai.targetId, ai.simTime + 15);
      startIdle(0.6, 'Hier komme ich nicht weiter...');
      return;
    }
    ai.stuckTimer = 0;
    ai.stuckX = ai.x;
    ai.stuckZ = ai.z;
  }
}

function updateAI(dt) {
  ai.simTime += dt;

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
  } else {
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
    else if (ai.timer <= 0) startIdle(0.8, 'Schön warm! Weiter geht\'s.');
  } else if (ai.state === 'wonder') {
    ai.timer -= dt;
    if (ai.timer <= 0) walkAroundCrate(items.get(ai.targetId));
  } else if (ai.state === 'explore' || ai.state === 'seek' || ai.state === 'detour') {
    if (ai.state === 'seek' && !items.has(ai.targetId)) {
      startIdle(0.8, 'Nanu, weg ist es!');
    } else {
      ai.scanTimer -= dt;
      let found = false;
      if (ai.state === 'explore' && ai.scanTimer <= 0) {
        ai.scanTimer = 0.4;
        found = scanForItems();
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
}

function bubbleThought() {
  if (ai.equipment === 'jetpack' && (ai.state === 'explore' || ai.state === 'detour')) {
    return 'Fliege mit dem Jetpack!';
  }
  return ai.thought;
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
  startIdle(1.5, 'Zurück in der Inselmitte!');
}

function clearMap() {
  clearItems();
  ai.cooldowns.clear();
  if (ai.state !== 'jump') startIdle(1, 'Alles aufgeräumt!');
}

