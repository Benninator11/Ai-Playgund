/* AI Playground – App Loop
 * HTML overlays, simulation ticker and render loop.
 * Shared classic-script scope: loaded in order by js/bootstrap.js.
 */
'use strict';

/* ===================== HTML-Overlays ===================== */
const projected = new THREE.Vector3();
function placeOverlay(element, x, y, z) {
  projected.set(x, y, z).project(camera);
  if (projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 1.1 || Math.abs(projected.y) > 1.1) {
    element.style.display = 'none';
    return;
  }
  const px = (projected.x * 0.5 + 0.5) * window.innerWidth;
  const py = (-projected.y * 0.5 + 0.5) * window.innerHeight;
  element.style.display = 'block';
  element.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px) translate(-50%,-100%)';
}

function updateOverlays() {
  camera.updateMatrixWorld();
  const text = isAuthority() ? bubbleThought() : ai.thought;
  if (ui.bubbleText.textContent !== text) ui.bubbleText.textContent = text;
  const coinText = '🪙 Münzen: ' + ai.coins;
  if (ui.bubbleCoins.textContent !== coinText) ui.bubbleCoins.textContent = coinText;
  const extra = ai.equipment === 'hat' ? 3.9 : 3.1;
  placeOverlay(ui.bubble, ai.x, ai.y + extra, ai.z);
  drones.forEach(d => {
    if (!d.group.visible) {
      d.label.style.display = 'none';
      return;
    }
    placeOverlay(d.label, d.group.position.x, d.group.position.y + 0.85, d.group.position.z);
  });
  updateSocialAIOverlays();
}

function updateDrones(t, dt) {
  const k = 1 - Math.exp(-14 * dt);
  drones.forEach(d => {
    d.group.position.lerp(d.target, k);
    d.ring.rotation.z = t * 2;
    /* Sehr nahe Drohnen ausblenden, damit sie die Sicht nicht verdecken */
    d.group.visible = d.group.position.distanceTo(camera.position) > 1.6;
  });
}

function interpolateClientAI(dt) {
  const k = 1 - Math.exp(-15 * dt);
  const jump = Math.hypot(netTarget.x - ai.x, netTarget.z - ai.z) > 8;
  const f = jump ? 1 : k;
  ai.x += (netTarget.x - ai.x) * f;
  ai.y += (netTarget.y - ai.y) * f;
  ai.z += (netTarget.z - ai.z) * f;
  ai.air += (netTarget.air - ai.air) * f;
  ai.rotY += Math.atan2(Math.sin(netTarget.rotY - ai.rotY), Math.cos(netTarget.rotY - ai.rotY)) * f;
}

/* ===================== Weltbeleuchtung ===================== */
const daySky = new THREE.Color(0x9ed8f5);
const nightSky = new THREE.Color(0x111b35);
const currentSky = new THREE.Color();
const daySunColor = new THREE.Color(0xffe2b0);
const nightSunColor = new THREE.Color(0x7288c7);
function updateDayNight(time) {
  const phase = ((time / 240) + 0.12) % 1;
  const angle = phase * Math.PI * 2;
  const height = Math.sin(angle);
  const daylight = clamp((height + 0.12) / 0.72, 0, 1);
  sun.position.set(Math.cos(angle) * 78, Math.max(-8, height * 86), Math.sin(angle) * 78);
  sun.intensity = 0.08 + daylight * 1.08;
  ambientLight.intensity = 0.2 + daylight * 0.42;
  hemisphereLight.intensity = 0.12 + daylight * 0.48;
  currentSky.lerpColors(nightSky, daySky, daylight);
  scene.background.copy(currentSky);
  scene.fog.color.copy(currentSky);
  sun.color.lerpColors(nightSunColor, daySunColor, daylight);
  lighthouseBeacon.rotation.y = time * 0.75;
  volcanoBeacon.rotation.y = time * 0.32;
  observatory.rotation.y = -time * 0.22;
  observatory.children.forEach(child => { if (child.userData.baseY !== undefined) child.position.y = child.userData.baseY + Math.sin(time * 2.4) * 0.25; });
}

/* ===================== Minikarte ===================== */
const miniMap = document.getElementById('miniMap');
const miniCtx = miniMap ? miniMap.getContext('2d') : null;
let miniMapElapsed = 0;
function drawMiniMap(dt) {
  if (!miniCtx || !miniMap) return;
  miniMapElapsed += dt;
  if (miniMapElapsed < 0.12) return;
  miniMapElapsed = 0;
  const ctx = miniCtx;
  const size = miniMap.width;
  const center = size / 2;
  const scale = size * 0.43 / WALK_R;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(center, center, size * 0.47, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#17658b';
  ctx.fillRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(center, center, WALK_R * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#579b50';
  ctx.fill();
  ctx.strokeStyle = '#d8d1a2';
  ctx.lineWidth = Math.max(2, size * 0.018);
  ctx.stroke();
  const point = (x, z) => ({ x: center + x * scale, y: center + z * scale });
  const pond = point(POND.x, POND.z);
  ctx.beginPath();
  ctx.arc(pond.x, pond.y, POND.r * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#43bde7';
  ctx.fill();
  const mapLandmarks = [[42,20,'#f4e3b0'],[-38,33,'#79efff'],[RUIN.x,RUIN.z,'#c6c1b2'],[24,68,'#ff8150'],[-61,-50,'#b4dff5']];
  OUTER_LANDMARKS.forEach(mark => mapLandmarks.push([mark.x, mark.z, mark.color]));
  mapLandmarks.forEach(([x,z,color]) => {
    const p = point(x,z);
    ctx.beginPath(); ctx.arc(p.x,p.y,Math.max(2,size*.018),0,Math.PI*2);
    ctx.fillStyle=color; ctx.fill();
  });
  AI_HAZARDS.forEach(hazard => {
    const p = point(hazard.x, hazard.z);
    ctx.beginPath();
    ctx.arc(p.x, p.y, hazard.radius * scale, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 75, 67, .10)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 105, 88, .78)';
    ctx.lineWidth = Math.max(1.5, size * .008);
    ctx.setLineDash([size * .012, size * .009]);
    ctx.stroke();
    ctx.setLineDash([]);
  });
  items.forEach(item => {
    const p = point(item.x,item.z);
    ctx.beginPath();
    ctx.arc(p.x,p.y,item.type === 'beacon' ? size*.024 : size*.014,0,Math.PI*2);
    ctx.fillStyle = item.type === 'coin' ? '#ffd34f' :
      item.type === 'beacon' ? '#78f5ff' :
      item.type === 'energy' ? '#73ffc5' :
      item.type === 'medkit' ? '#ff6b85' :
      item.type === 'star' ? '#ffe16b' :
      item.type === 'speed' ? '#5de5ff' :
      item.type === 'shield' ? '#83aaff' : '#f5a66b';
    ctx.fill();
  });
  if (ai.path && ai.path.length) {
    ctx.beginPath();
    const start = point(ai.x,ai.z);
    ctx.moveTo(start.x,start.y);
    for(let i=ai.pathIndex;i<ai.path.length;i++){
      const p=point(ai.path[i].x,ai.path[i].z);
      ctx.lineTo(p.x,p.y);
    }
    ctx.strokeStyle='rgba(255,255,255,.78)';
    ctx.lineWidth=Math.max(1.5,size*.009);
    ctx.stroke();
  }
  const bot = point(ai.x,ai.z);
  ctx.save();
  ctx.translate(bot.x,bot.y);
  ctx.rotate(ai.rotY);
  ctx.beginPath();
  ctx.moveTo(0,-size*.035);
  ctx.lineTo(size*.023,size*.025);
  ctx.lineTo(-size*.023,size*.025);
  ctx.closePath();
  ctx.fillStyle='#ff5a47';
  ctx.strokeStyle='#fff';
  ctx.lineWidth=1.5;
  ctx.fill(); ctx.stroke();
  ctx.restore();
  if (Math.hypot(camera.position.x,camera.position.z) < WALK_R) {
    const player = point(camera.position.x,camera.position.z);
    ctx.beginPath(); ctx.arc(player.x,player.y,size*.014,0,Math.PI*2);
    ctx.fillStyle='#ffffff'; ctx.fill();
  }
  drawSocialAIMap(ctx, point, size);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(center,center,size*.47,0,Math.PI*2);
  ctx.strokeStyle='rgba(255,255,255,.65)';
  ctx.lineWidth=2;
  ctx.stroke();
}

/* ===================== KI-Status ===================== */
function updateAIStats() {
  if (!ui.aiStats) return;
  const health = clamp(ai.health, 0, AI_MAX_HEALTH);
  const healthPercent = Math.round((health / AI_MAX_HEALTH) * 100);
  const healthFill = document.getElementById('aiHealthFill');
  const healthText = document.getElementById('aiHealthText');
  const shieldStatus = document.getElementById('aiShieldStatus');
  if (healthFill) {
    healthFill.style.width = healthPercent + '%';
    healthFill.classList.toggle('is-warning', healthPercent <= 60 && healthPercent > 30);
    healthFill.classList.toggle('is-critical', healthPercent <= 30);
    healthFill.setAttribute('aria-valuenow', String(Math.round(health)));
  }
  if (healthText) healthText.textContent = Math.round(health) + ' / ' + AI_MAX_HEALTH + ' HP';
  if (shieldStatus) {
    const activeHazard = AI_HAZARDS.find(zone => zone.id === ai.currentHazard);
    shieldStatus.textContent = ai.shieldActive ? '🛡 Schild aktiv' :
      activeHazard ? '⚠ ' + activeHazard.name : '';
    shieldStatus.classList.toggle('is-danger', !!activeHazard && !ai.shieldActive);
  }
  const level = Math.floor(ai.xp / 25) + 1;
  const names = { balanced: 'Ausgeglichen', explorer: 'Entdecker', collector: 'Sammler', curious: 'Neugierig' };
  const currentBuilding = AI_BUILDINGS.find(building => building.id === ai.currentBuildingId);
  const isTouringBuilding = ['approachBuilding', 'insideBuilding', 'exitBuilding'].includes(ai.state);
  const state = ai.paused ? 'Pausiert' :
    isTouringBuilding && currentBuilding ? (ai.state === 'insideBuilding' ? 'In ' : 'Besucht ') + currentBuilding.name :
    ai.state === 'rest' ? 'Lädt auf' : ai.moving ? 'Unterwegs' : 'Beobachtet';
  const zones = net.mode === 'client' ? ai.zoneCount : ai.visitedZones.size;
  const value = 'Level ' + level + ' · ' + ai.xp + ' XP · ' + ai.coins + ' Münzen\n' +
    (names[ai.mode] || names.balanced) + ' · ' + state + ' · Akku ' + Math.round(ai.energy) + '% · ' + zones + ' Gebiete';
  if (ui.aiStats.textContent !== value) ui.aiStats.textContent = value;

  const itemCount = document.getElementById('worldItemCount');
  if (itemCount) itemCount.textContent = 'Items auf der Insel: ' + items.size + ' / ' + MAX_ITEMS;
  const missionStatus = getAIMissionStatus();
  const missionTitle = document.getElementById('missionTitle');
  const missionText = document.getElementById('missionText');
  const missionFill = document.getElementById('missionFill');
  const missionProgress = document.getElementById('missionProgress');
  const missionCompleted = document.getElementById('missionCompleted');
  if (missionTitle) missionTitle.textContent = missionStatus.mission.title;
  if (missionText) missionText.textContent = missionStatus.mission.description + ' · Belohnung: +' + missionStatus.mission.rewardXP + ' XP, +' + missionStatus.mission.rewardCoins + ' Münzen';
  if (missionFill) missionFill.style.width = missionStatus.percent + '%';
  if (missionProgress) missionProgress.textContent = missionStatus.progress + ' / ' + missionStatus.target;
  if (missionCompleted) missionCompleted.textContent = ai.missionCompleted + ' erledigt';

  const eventStatus = getIslandEventStatus();
  const eventCard = document.getElementById('islandEventHud');
  const eventStateLabel = document.getElementById('islandEventState');
  const eventTimer = document.getElementById('islandEventTimer');
  const eventTitle = document.getElementById('islandEventTitle');
  const eventDescription = document.getElementById('islandEventDescription');
  const eventFill = document.getElementById('islandEventFill');
  const eventProgress = document.getElementById('islandEventProgress');
  if (eventCard) {
    eventCard.dataset.state = eventStatus.state;
    if (eventStateLabel) eventStateLabel.textContent =
      eventStatus.state === 'active' ? 'EVENT AKTIV' :
      eventStatus.state === 'success' ? 'GESCHAFFT' :
      eventStatus.state === 'failed' ? 'BEENDET' : 'NÄCHSTES EVENT';
    if (eventTimer) eventTimer.textContent = eventStatus.state === 'active'
      ? Math.ceil(eventStatus.remaining) + ' s'
      : Math.ceil(eventStatus.nextIn) + ' s';
    if (eventTitle) eventTitle.textContent = eventStatus.title;
    if (eventDescription) eventDescription.textContent = eventStatus.description +
      (eventStatus.state === 'active'
        ? ' · Belohnung: +' + eventStatus.rewardXP + ' XP, +' + eventStatus.rewardCoins + ' Münzen'
        : eventStatus.state === 'success' ? ' · Belohnung erhalten' : '');
    if (eventFill) eventFill.style.width = eventStatus.percent + '%';
    if (eventProgress) eventProgress.textContent = eventStatus.state === 'active'
      ? eventStatus.progress + ' / ' + eventStatus.target
      : eventStatus.state === 'success' ? eventStatus.completed + ' Events geschafft' : '';
  }

  const socialStatus = getSocialAIHudStatus();
  const socialHeading = document.getElementById('socialAIHeading');
  const socialText = document.getElementById('socialAIStatus');
  const socialNames = document.getElementById('socialAIList');
  if (socialHeading) socialHeading.textContent = socialStatus.count + ' KI-Bewohner · ' + socialStatus.active + ' Gespräche';
  if (socialText) socialText.textContent = socialStatus.text;
  if (socialNames) socialNames.textContent = socialStatus.names;

  const longStatus = getLongPlayStatus();
  const longRank = document.getElementById('longPlayRank');
  const longTime = document.getElementById('longPlayTime');
  const longStats = document.getElementById('longPlayStats');
  const longGoal = document.getElementById('longPlayGoal');
  if (longRank) longRank.textContent = longStatus.rank;
  if (longTime) longTime.textContent = longStatus.timeText;
  if (longStats) longStats.textContent =
    'Gespräche ' + longStatus.conversations + ' · Events ' + longStatus.events +
    ' · Gebiete ' + longStatus.regions + ' · seltene Funde ' + longStatus.rareFinds;
  if (longGoal) longGoal.textContent = longStatus.nextText;
}

/* ===================== Hauptschleifen ===================== */
let lastSim = performance.now();
function advanceSimulation() {
  const now = performance.now();
  let elapsed = Math.min((now - lastSim) / 1000, 1);
  lastSim = now;
  if (!isAuthority()) return;
  while (elapsed > 0.0001) {
    const step = Math.min(elapsed, 1 / 30);
    updateAI(step);
    tickWorldItemSpawns(step);
    tickIslandEvent(step);
    tickSocialAIs(step);
    elapsed -= step;
  }
}

/* Ein Web Worker taktet auch dann weiter, wenn der Tab im Hintergrund ist. */
function backgroundTick() {
  advanceSimulation();
  netTick();
}
function startTicker() {
  let fallbackStarted = false;
  const fallback = () => {
    if (fallbackStarted) return;
    fallbackStarted = true;
    setInterval(backgroundTick, NET_MS);
  };
  try {
    const source = 'setInterval(function(){postMessage(0)},' + NET_MS + ');';
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const worker = new Worker(url);
    worker.onmessage = backgroundTick;
    worker.onerror = () => {
      worker.terminate();
      fallback();
    };
  } catch (err) {
    fallback();
  }
}

const renderQuality = {
  lastSample: performance.now(),
  frames: 0,
  lowSamples: 0,
  highSamples: 0
};
function adaptRenderQuality(now) {
  renderQuality.frames++;
  const elapsed = now - renderQuality.lastSample;
  if (elapsed < 3000) return;
  const fps = renderQuality.frames * 1000 / elapsed;
  let changed = false;
  if (fps < 42) {
    renderQuality.lowSamples++;
    renderQuality.highSamples = 0;
    if (renderQuality.lowSamples >= 2 && activePixelRatio > 0.95) {
      activePixelRatio = Math.max(0.95, activePixelRatio - 0.15);
      changed = true;
      renderQuality.lowSamples = 0;
    }
  } else if (fps > 58) {
    renderQuality.highSamples++;
    renderQuality.lowSamples = 0;
    if (renderQuality.highSamples >= 3 && activePixelRatio < maxPixelRatio) {
      activePixelRatio = Math.min(maxPixelRatio, activePixelRatio + 0.05);
      changed = true;
      renderQuality.highSamples = 0;
    }
  } else {
    renderQuality.lowSamples = 0;
    renderQuality.highSamples = 0;
  }
  renderQuality.frames = 0;
  renderQuality.lastSample = now;
  if (changed) {
    renderer.setPixelRatio(activePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
}

let lastFrame = performance.now();
let elapsedTime = 0;
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  elapsedTime += dt;
  adaptRenderQuality(now);
  advanceSimulation();
  if (net.mode === 'client') interpolateClientAI(dt);
  animateRobot(elapsedTime, dt);
  animateSocialAIs(elapsedTime, dt);
  animateItems(elapsedTime, dt);
  updateParticles(dt);
  updateOcean(elapsedTime);
  pondMesh.position.y = 0.03 + Math.sin(elapsedTime * 1.5) * 0.008;
  clouds.forEach(c => {
    c.position.x += dt * 0.8;
    if (c.position.x > 170) c.position.x = -170;
  });
  updateDayNight(elapsedTime);
  drawMiniMap(dt);
  updateAIStats();
  updateAIControls();
  updateCamera(dt);
  updateDrones(elapsedTime, dt);
  updateOverlays();
  renderer.render(scene, camera);
}

if (isAuthority()) seedStarterItems();
renderPlayerList();
updateNetButtons();
startTicker();
requestAnimationFrame(frame);