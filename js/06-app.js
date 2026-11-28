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

let lastFrame = performance.now();
let elapsedTime = 0;
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  elapsedTime += dt;
  advanceSimulation();
  if (net.mode === 'client') interpolateClientAI(dt);
  animateRobot(elapsedTime, dt);
  animateItems(elapsedTime, dt);
  updateParticles(dt);
  updateOcean(elapsedTime);
  pondMesh.position.y = 0.03 + Math.sin(elapsedTime * 1.5) * 0.008;
  clouds.forEach(c => {
    c.position.x += dt * 0.8;
    if (c.position.x > 120) c.position.x = -120;
  });
  updateCamera(dt);
  updateDrones(elapsedTime, dt);
  updateOverlays();
  renderer.render(scene, camera);
}

renderPlayerList();
updateNetButtons();
startTicker();
requestAnimationFrame(frame);