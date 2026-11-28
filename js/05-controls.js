/* AI Playground – Controls
 * Actions, camera modes, keyboard and pointer input.
 * Shared classic-script scope: loaded in order by js/bootstrap.js.
 */
'use strict';

/* ===================== Aktionen ===================== */
function requestEquipment(value) {
  if (isAuthority()) setEquipment(value);
  else if (net.mode === 'client') safeSend(net.hostConn, { type: 'SET_EQUIPMENT', equipment: value });
}
function requestAIMode(mode) {
  if (isAuthority()) setAIMode(mode);
  else if (net.mode === 'client') safeSend(net.hostConn, { type: 'SET_AI_MODE', mode: mode });
}
function requestAIPause() {
  if (isAuthority()) setAIPaused(!ai.paused);
  else if (net.mode === 'client') safeSend(net.hostConn, { type: 'TOGGLE_AI_PAUSE' });
}
function resetCamera() {
  setCameraMode('free');
  camera.position.set(0, 29, 52);
  yaw = 0;
  pitch = -0.48;
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
}
function requestReset() {
  if (isAuthority()) resetAI();
  else if (net.mode === 'client') safeSend(net.hostConn, { type: 'RESET_AI' });
}
function requestClear() {
  if (isAuthority()) clearMap();
  else if (net.mode === 'client') safeSend(net.hostConn, { type: 'CLEAR_ITEMS' });
}
function requestPlace(type, x, z) {
  if (isAuthority()) {
    const error = hostPlaceItem(type, x, z);
    if (error) toast(error);
  } else if (net.mode === 'client') {
    safeSend(net.hostConn, { type: 'PLACE_ITEM', itemType: type, x: round2(x), z: round2(z) });
  }
}

/* ===================== Kamera und Eingabe ===================== */
let cameraMode = 'free';
let selectedItem = 'coin';
let yaw = 0;
let pitch = -0.52;
camera.rotation.set(pitch, yaw, 0);
const keys = new Set();
const followLook = new THREE.Vector3();
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight'];

function setCameraMode(mode) {
  if (mode === cameraMode) return;
  cameraMode = mode;
  if (mode === 'follow') {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    followLook.copy(camera.position).addScaledVector(dir, 15);
  } else {
    camera.rotation.reorder('YXZ');
    pitch = camera.rotation.x;
    yaw = camera.rotation.y;
    camera.rotation.z = 0;
  }
  markActive('[data-cam]', 'cam', mode);
}

function updateCamera(dt) {
  if (cameraMode === 'follow') {
    const desired = new THREE.Vector3(
      ai.x - Math.sin(ai.rotY) * 9, ai.y + 5.5, ai.z - Math.cos(ai.rotY) * 9);
    /* Während des Sprungs dreht sich die KI; die Kamera behält dann ihre Seite */
    if (ai.air > 0.1) desired.set(camera.position.x, ai.y + 4, camera.position.z);
    camera.position.lerp(desired, 1 - Math.exp(-2.5 * dt));
    followLook.lerp(new THREE.Vector3(ai.x, ai.y + 1.5, ai.z), 1 - Math.exp(-6 * dt));
    camera.lookAt(followLook);
    return;
  }
  const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const up = (keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0);
  const move = new THREE.Vector3(
    -Math.sin(yaw) * forward + Math.cos(yaw) * right, 0,
    -Math.cos(yaw) * forward - Math.sin(yaw) * right);
  if (move.lengthSq() > 1) move.normalize();
  camera.position.addScaledVector(move, 18 * dt);
  camera.position.x = clamp(camera.position.x, -170, 170);
  camera.position.z = clamp(camera.position.z, -170, 170);
  camera.position.y = clamp(camera.position.y + up * 16 * dt, 1.8, 120);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
}

function isTyping() {
  return document.activeElement && document.activeElement.tagName === 'INPUT';
}
window.addEventListener('keydown', e => {
  if (isTyping() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (MOVE_KEYS.includes(e.code)) {
    e.preventDefault();
    keys.add(e.code);
  } else if (e.code === 'KeyH' && !e.repeat) {
    document.body.classList.toggle('nohud');
  } else if (e.code === 'KeyR' && !e.repeat) {
    resetCamera();
  }
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

let looking = null;  /* {id, x, y} */
let clickStart = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function pickGround(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  camera.updateMatrixWorld();
  raycaster.setFromCamera(pointer, camera);
  scene.updateMatrixWorld();
  const hits = raycaster.intersectObjects(placeSurfaces, false);
  /* Nur Treffer von oben zählen, nicht die Seitenwand der Insel */
  if (!hits.length || hits[0].point.y < -0.05) return null;
  return hits[0].point;
}

canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (isTyping()) document.activeElement.blur();
  if (e.button === 2) {
    looking = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  } else if (e.button === 0) {
    clickStart = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
});
canvas.addEventListener('pointermove', e => {
  if (!looking || looking.id !== e.pointerId) return;
  if (!(e.buttons & 2)) { looking = null; return; }
  const dx = e.clientX - looking.x, dy = e.clientY - looking.y;
  looking.x = e.clientX;
  looking.y = e.clientY;
  if (cameraMode !== 'free') return;
  yaw -= dx * 0.004;
  pitch = clamp(pitch - dy * 0.004, -1.5, 1.5);
});
canvas.addEventListener('pointerup', e => {
  if (e.button === 2) {
    looking = null;
    return;
  }
  if (e.button !== 0 || !clickStart || clickStart.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - clickStart.x, e.clientY - clickStart.y);
  clickStart = null;
  if (moved > 6 || !selectedItem) return;
  /* Sicherheitsnetz: Liegt unter dem Zeiger ein UI-Element, wird nichts platziert */
  if (document.elementFromPoint(e.clientX, e.clientY) !== canvas) return;
  const point = pickGround(e.clientX, e.clientY);
  if (point) requestPlace(selectedItem, point.x, point.z);
});
canvas.addEventListener('pointercancel', () => {
  looking = null;
  clickStart = null;
});

document.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => setCameraMode(b.dataset.cam)));
document.querySelectorAll('[data-equip]').forEach(b => b.addEventListener('click', () => requestEquipment(b.dataset.equip)));
document.querySelectorAll('[data-item]').forEach(b => b.addEventListener('click', () => {
  selectedItem = selectedItem === b.dataset.item ? null : b.dataset.item;
  markActive('[data-item]', 'item', selectedItem);
}));
$('resetBtn').addEventListener('click', requestReset);
$('clearBtn').addEventListener('click', requestClear);
$('aiMode').addEventListener('change', () => requestAIMode(ui.aiMode.value));
$('pauseAIBtn').addEventListener('click', requestAIPause);
$('cameraResetBtn').addEventListener('click', resetCamera);
$('hudToggle').addEventListener('click', () => document.body.classList.toggle('nohud'));
/* Fokus nach Klick lösen, damit die Leertaste keinen Button erneut auslöst */
document.querySelectorAll('button').forEach(b => b.addEventListener('click', () => b.blur()));

ui.name.addEventListener('input', () => {
  myName = ui.name.value;
  try { localStorage.setItem('kiInselName', myName); } catch (e) { /* Speicher gesperrt */ }
  renderPlayerList();
});
ui.name.addEventListener('keydown', e => { if (e.key === 'Enter') ui.name.blur(); });
ui.host.addEventListener('click', hostRoom);
ui.joinBtn.addEventListener('click', joinRoom);
ui.join.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    ui.join.blur();
    joinRoom();
  }
});
ui.leave.addEventListener('click', () => leaveSession('Verbindung getrennt'));
ui.copy.addEventListener('click', () => {
  const fallback = () => {
    ui.hostId.focus();
    ui.hostId.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    if (ok) ui.hostId.blur();
    toast(ok ? 'Host-ID kopiert!' : 'Bitte mit Strg+C kopieren.');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(ui.hostId.value).then(() => toast('Host-ID kopiert!'), fallback);
  } else {
    fallback();
  }
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
window.addEventListener('pagehide', () => {
  if (net.mode !== 'local') leaveSession('Verbindung getrennt');
});

