/* AI Playground – Multiplayer
 * Player drones, HUD helpers and PeerJS multiplayer synchronization.
 * Shared classic-script scope: loaded in order by js/bootstrap.js.
 */
'use strict';

/* ===================== Spielerdrohnen ===================== */
const drones = new Map(); /* peerId -> {group, glow, label, target, color, name} */
const labelLayer = document.getElementById('labels');

function createDrone(id, name, color, x, y, z) {
  const group = new THREE.Group();
  const basic = new THREE.MeshBasicMaterial({ color: color });
  const haloMaterial = new THREE.MeshBasicMaterial({
    color: color, transparent: true, opacity: 0.25, depthWrite: false
  });
  group.add(new THREE.Mesh(sphereG(0.35, 12, 10), basic));
  group.add(new THREE.Mesh(sphereG(0.62, 12, 10), haloMaterial));
  const ring = new THREE.Mesh(geo('ring', () => new THREE.TorusGeometry(0.65, 0.05, 6, 24)), basic);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  group.position.set(x, y, z);
  scene.add(group);
  const label = document.createElement('div');
  label.className = 'nametag';
  label.textContent = name;
  label.style.borderColor = cssColor(color);
  labelLayer.appendChild(label);
  const drone = { group: group, ring: ring, label: label, materials: [basic, haloMaterial],
    target: new THREE.Vector3(x, y, z), color: color, name: name };
  drones.set(id, drone);
  return drone;
}

function upsertDrone(id, name, color, x, y, z) {
  let drone = drones.get(id);
  if (drone && drone.color !== color) {
    removeDrone(id);
    drone = null;
  }
  if (!drone) {
    createDrone(id, name, color, x, y, z);
    renderPlayerList();
    return;
  }
  drone.target.set(x, y, z);
  if (drone.name !== name) {
    drone.name = name;
    drone.label.textContent = name;
    renderPlayerList();
  }
}

function removeDrone(id) {
  const drone = drones.get(id);
  if (!drone) return;
  scene.remove(drone.group);
  drone.materials.forEach(m => m.dispose());
  drone.label.remove();
  drones.delete(id);
  renderPlayerList();
}

function removeAllDrones() {
  Array.from(drones.keys()).forEach(removeDrone);
}

/* ===================== HUD ===================== */
const $ = id => document.getElementById(id);
const ui = {
  name: $('nameInput'), host: $('hostBtn'), hostBox: $('hostBox'), hostId: $('hostIdOut'), copy: $('copyBtn'),
  join: $('joinInput'), joinBtn: $('joinBtn'), leave: $('leaveBtn'), status: $('status'), list: $('playerList'),
  bubble: $('bubble'), bubbleText: $('bubbleText'), bubbleCoins: $('bubbleCoins'), toast: $('toast'),
  aiMode: $('aiMode'), pauseAI: $('pauseAIBtn'), aiStats: $('aiStats'),
  netQuality: $('netQuality'), chatLog: $('chatLog'), chatInput: $('chatInput'), chatForm: $('chatForm')
};

let myName = 'Spieler-' + Math.floor(100 + Math.random() * 900);
try { myName = localStorage.getItem('kiInselName') || myName; } catch (e) { /* Speicher gesperrt */ }
ui.name.value = myName;
let myColor = COLORS[0];

let toastTimer = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let lastChatSentAt = 0;
function toast(message) {
  ui.toast.textContent = message;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2600);
}
function setStatus(text) { ui.status.textContent = text; }

function updateNetworkQuality() {
  if (!ui.netQuality) return;
  if (net.mode === 'hosting') {
    const values = net.connections.map(c => c.ping).filter(v => Number.isFinite(v));
    const avg = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
    ui.netQuality.textContent = net.connections.length + ' Client(s) · ' + (avg === null ? 'Ping wird gemessen' : 'Ø ' + avg + ' ms');
  } else if (net.mode === 'client' || net.mode === 'joining') {
    ui.netQuality.textContent = net.latency === null ? 'Verbindung · Ping wird gemessen' : 'Ping ' + Math.round(net.latency) + ' ms';
  } else {
    ui.netQuality.textContent = 'Einzelspieler · kein Ping';
  }
}

function addChatMessage(name, message, system) {
  if (!ui.chatLog) return;
  const line = document.createElement('div');
  line.className = 'chat-line' + (system ? ' system' : '');
  const time = document.createElement('span');
  time.className = 'chat-time';
  time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  line.appendChild(time);
  if (!system) {
    const author = document.createElement('strong');
    author.textContent = cleanName(name) + ': ';
    line.appendChild(author);
  }
  line.appendChild(document.createTextNode(String(message).slice(0, 160)));
  ui.chatLog.appendChild(line);
  while (ui.chatLog.children.length > 60) ui.chatLog.removeChild(ui.chatLog.firstChild);
  ui.chatLog.scrollTop = ui.chatLog.scrollHeight;
}

function broadcastChat(name, message, system) {
  const safeText = String(message).slice(0, 160);
  const payload = system ? { type: 'CHAT_SYSTEM', text: safeText } : { type: 'CHAT', name: cleanName(name), text: safeText };
  addChatMessage(name, safeText, !!system);
  net.connections.forEach(entry => safeSend(entry.conn, payload));
}

function sendChatMessage() {
  const message = ui.chatInput.value.trim().slice(0, 160);
  if (!message) return;
  const now = Date.now();
  if (now - lastChatSentAt < 650) {
    toast('Bitte einen Moment zwischen Nachrichten warten.');
    return;
  }
  lastChatSentAt = now;
  ui.chatInput.value = '';
  if (net.mode === 'hosting') broadcastChat(myName, message, false);
  else if (net.mode === 'client') safeSend(net.hostConn, { type: 'CHAT', text: message });
  else if (net.mode === 'local') addChatMessage(myName, message, false);
  else toast('Der Raum wird noch verbunden.');
}

ui.chatForm.addEventListener('submit', event => {
  event.preventDefault();
  sendChatMessage();
});
ui.chatInput.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendChatMessage();
  }
});

function renderPlayerList() {
  ui.list.textContent = '';
  const rows = [{ name: cleanName(myName) + ' (du)', color: myColor }];
  drones.forEach(d => rows.push({ name: d.name, color: d.color }));
  rows.forEach(row => {
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = cssColor(row.color);
    const text = document.createElement('span');
    text.textContent = row.name;
    li.appendChild(dot);
    li.appendChild(text);
    ui.list.appendChild(li);
  });
}

function markActive(selector, key, value) {
  document.querySelectorAll(selector).forEach(b => b.classList.toggle('active', b.dataset[key] === value));
}
function updateEquipButtons() { markActive('[data-equip]', 'equip', ai.equipment); }
function updateAIControls() {
  if (ui.aiMode) ui.aiMode.value = ai.mode;
  if (ui.pauseAI) ui.pauseAI.textContent = ai.paused ? 'KI fortsetzen' : 'KI pausieren';
}

/* ===================== Multiplayer (PeerJS) ===================== */
const net = {
  mode: 'local',       /* local | hosting | joining | client */
  isHost: false,
  peer: null,
  connections: [],     /* Host: [{conn, id, name, color, pos, lastSeen}] */
  hostConn: null,
  session: 0,
  lastSync: 0,
  joinTimeout: null,
  latency: null,
  lastPingAt: 0,
  lastPingSentAt: 0,
  lastHostId: '',
  playerCount: 1
};
function isAuthority() { return net.mode === 'local' || net.mode === 'hosting'; }

function updateNetButtons() {
  const local = net.mode === 'local';
  ui.host.disabled = !local;
  ui.joinBtn.disabled = !local;
  ui.join.disabled = !local;
  ui.leave.disabled = local;
  updateNetworkQuality();
}

function leaveSession(statusText, reconnecting) {
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  if (!reconnecting) reconnectAttempts = 0;
  if (!reconnecting && net.mode === 'client' && net.hostConn && net.hostConn.open) safeSend(net.hostConn, { type: 'LEAVE' });
  net.session++; /* Alte Callbacks werden ab jetzt ignoriert */
  clearTimeout(net.joinTimeout);
  const peer = net.peer;
  const wasClient = net.mode === 'client';
  net.peer = null;
  net.hostConn = null;
  net.connections = [];
  net.latency = null;
  net.playerCount = 1;
  net.mode = 'local';
  net.isHost = false;
  if (peer) peer.destroy();
  setRemoteIslandEvent(null);
  setRemoteSocialAIS(null);
  setRemoteLongPlay(null);
  removeAllDrones();
  myColor = COLORS[0];
  ui.hostBox.style.display = 'none';
  ui.hostId.value = '';
  if (wasClient) {
    /* Die zuletzt empfangene Welt läuft lokal weiter */
    ai.air = 0;
    ai.vy = 0;
    ai.cooldowns.clear();
    for (const id of items.keys()) nextItemId = Math.max(nextItemId, id + 1);
    startIdle(1, 'Erkunde die Insel...');
  }
  setStatus(statusText || 'Lokal');
  updateNetButtons();
  updateNetworkQuality();
  renderPlayerList();
}

function peerAvailable() {
  if (typeof Peer !== 'undefined') return true;
  toast('PeerJS konnte nicht geladen werden. Einzelspieler funktioniert weiterhin.');
  return false;
}

function safeSend(conn, data) {
  if (!conn || !conn.open) return;
  /* Bei Rückstau keine veralteten Positionsdaten stapeln */
  const channel = conn.dataChannel;
  const volatile = data.type === 'STATE_SYNC' || data.type === 'PLAYER_MOVE';
  if (volatile && channel && channel.bufferedAmount > 65536) return;
  try {
    conn.send(data);
  } catch (err) {
    console.warn('Senden fehlgeschlagen', err);
  }
}

function describePeerError(err) {
  const type = err && err.type;
  if (type === 'peer-unavailable') return 'Raum nicht gefunden. Ist die Host-ID richtig?';
  if (type === 'network' || type === 'server-error' || type === 'socket-error') return 'Vermittlungsserver nicht erreichbar.';
  if (type === 'browser-incompatible') return 'Dieser Browser unterstützt kein WebRTC.';
  return 'Verbindungsfehler: ' + (type || 'unbekannt');
}

function updateHostStatus() {
  const n = net.connections.length;
  net.playerCount = n + 1;
  setStatus('Host · ' + net.playerCount + '/' + (MAX_CLIENTS + 1) + ' Spieler');
  updateNetworkQuality();
}

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

function formatRoomCode(code) {
  return /^[A-Z0-9]{6}$/.test(code) ? code.slice(0, 3) + '-' + code.slice(3) : code;
}

function normalizeRoomCode(value) {
  const raw = String(value || '').trim();
  const compact = raw.replace(/[\s-]/g, '');
  /* Keep older, automatically generated PeerJS IDs working as well. */
  if (/^[A-Za-z0-9]{6}$/.test(compact) && /^[A-Za-z0-9]{3}\s*-?\s*[A-Za-z0-9]{3}$/.test(raw)) {
    return compact.toUpperCase();
  }
  return raw;
}

function createHostPeer(session, attempt) {
  if (session !== net.session) return;
  const code = makeRoomCode();
  let peer;
  try {
    peer = new Peer(code);
  } catch (err) {
    toast('Host konnte nicht erstellt werden.');
    leaveSession('Verbindung getrennt');
    return;
  }
  net.peer = peer;
  let opened = false;

  peer.on('open', id => {
    if (session !== net.session) return;
    opened = true;
    ui.hostId.value = formatRoomCode(id);
    ui.hostBox.style.display = 'block';
    updateHostStatus();
  });
  peer.on('connection', conn => {
    if (session !== net.session) return;
    handleIncoming(conn, session);
  });
  peer.on('disconnected', () => {
    if (session !== net.session || peer.destroyed) return;
    /* Nur die Vermittlung ist weg; bestehende Verbindungen laufen weiter */
    setTimeout(() => {
      if (session === net.session && !peer.destroyed && peer.disconnected) peer.reconnect();
    }, 2000);
  });
  peer.on('error', err => {
    if (session !== net.session) return;
    if (err && err.type === 'unavailable-id' && !opened) {
      peer.destroy();
      if (attempt < 9) {
        createHostPeer(session, attempt + 1);
      } else {
        toast('Kein freier Kurzcode gefunden. Bitte erneut versuchen.');
        leaveSession('Verbindung getrennt');
      }
      return;
    }
    toast(describePeerError(err));
    if (!opened || peer.destroyed) leaveSession('Verbindung getrennt');
  });
}

function hostRoom() {
  if (net.mode !== 'local' || !peerAvailable()) return;
  const session = ++net.session;
  net.mode = 'hosting';
  net.isHost = true;
  setStatus('Erstelle Kurzcode...');
  updateNetButtons();
  createHostPeer(session, 0);
}

function nextColor() {
  const used = net.connections.map(c => c.color);
  return COLORS.slice(1).find(c => !used.includes(c)) || COLORS[1];
}

function handleIncoming(conn, session) {
  let entry = null;
  conn.on('open', () => {
    if (session !== net.session) return;
    if (net.connections.length >= MAX_CLIENTS) {
      safeSend(conn, { type: 'ROOM_FULL' });
      setTimeout(() => conn.close(), 500);
      return;
    }
    entry = { conn: conn, id: conn.peer, name: 'Spieler', color: nextColor(), pos: null,
      lastSeen: performance.now(), lastPingAt: 0, pingSentAt: 0, ping: null, lastChatAt: 0 };
    net.connections.push(entry);
    safeSend(conn, { type: 'WELCOME', protocol: 2, host: cleanName(myName), maxClients: MAX_CLIENTS });
    updateHostStatus();
  });
  conn.on('data', data => {
    if (session !== net.session || !entry || !net.connections.includes(entry)) return;
    handleClientMessage(entry, data);
  });
  const drop = () => {
    if (session === net.session && entry) dropClient(entry);
  };
  conn.on('close', drop);
  conn.on('error', drop);
}

function dropClient(entry) {
  const index = net.connections.indexOf(entry);
  if (index < 0) return;
  net.connections.splice(index, 1);
  toast(entry.name + ' hat den Raum verlassen.');
  removeDrone(entry.id);
  entry.conn.close();
  updateHostStatus();
  broadcastChat('System', entry.name + ' hat den Raum verlassen.', true);
}

function handleClientMessage(entry, data) {
  if (!data || typeof data !== 'object') return;
  entry.lastSeen = performance.now();
  if (data.type === 'HELLO') {
    entry.name = cleanName(data.name);
    safeSend(entry.conn, { type: 'WELCOME', protocol: 2, host: cleanName(myName), maxClients: MAX_CLIENTS });
  } else if (data.type === 'PING') {
    if (Number.isFinite(data.sentAt)) safeSend(entry.conn, { type: 'PONG', sentAt: data.sentAt });
  } else if (data.type === 'PONG') {
    if (Number.isFinite(data.sentAt) && data.sentAt === entry.pingSentAt) {
      entry.ping = Math.max(0, Math.min(9999, Date.now() - data.sentAt));
      updateHostStatus();
    }
  } else if (data.type === 'CHAT') {
    const message = typeof data.text === 'string' ? data.text.trim().slice(0, 160) : '';
    const now = Date.now();
    if (message && now - entry.lastChatAt >= 600) {
      entry.lastChatAt = now;
      broadcastChat(entry.name, message, false);
    }
  } else if (data.type === 'LEAVE') {
    dropClient(entry);
  } else if (data.type === 'PLAYER_MOVE') {
    if (!isNum(data.x) || !isNum(data.y) || !isNum(data.z)) return;
    const first = !entry.pos;
    entry.name = cleanName(data.name);
    entry.pos = { x: clamp(data.x, -150, 150), y: clamp(data.y, -5, 120), z: clamp(data.z, -150, 150) };
    upsertDrone(entry.id, entry.name, entry.color, entry.pos.x, entry.pos.y, entry.pos.z);
    if (first) {
      toast(entry.name + ' ist beigetreten.');
      broadcastChat('System', entry.name + ' ist beigetreten.', true);
    }
  } else if (data.type === 'PLACE_ITEM') {
    const error = hostPlaceItem(data.itemType, data.x, data.z);
    if (error) safeSend(entry.conn, { type: 'NOTICE', text: error });
  } else if (data.type === 'SET_EQUIPMENT') {
    setEquipment(data.equipment);
  } else if (data.type === 'RESET_AI') {
    resetAI();
  } else if (data.type === 'CLEAR_ITEMS') {
    clearMap();
  } else if (data.type === 'REFILL_ITEMS') {
    repopulateWorldItems();
  } else if (data.type === 'SET_AI_MODE') {
    setAIMode(data.mode);
  } else if (data.type === 'TOGGLE_AI_PAUSE') {
    setAIPaused(!ai.paused);
  }
}

function joinRoom(isReconnect) {
  if (net.mode !== 'local' || !peerAvailable()) return;
  if (!isReconnect) reconnectAttempts = 0;
  const hostId = normalizeRoomCode(ui.join.value);
  net.lastHostId = hostId;
  if (!hostId) {
    toast('Bitte zuerst einen Raumcode eingeben.');
    return;
  }
  const session = ++net.session;
  net.mode = 'joining';
  net.isHost = false;
  setStatus('Verbinde...');
  updateNetButtons();
  const peer = new Peer();
  net.peer = peer;
  let connectionOpened = false;
  const fail = message => {
    if (session !== net.session) return;
    if (message) toast(message);
    if (isReconnect && reconnectAttempts < 3) scheduleReconnect(hostId, message);
    else leaveSession('Verbindung getrennt');
  };
  net.joinTimeout = setTimeout(() => fail('Zeitüberschreitung. Eventuell blockiert eine Firewall die Verbindung.'), 15000);

  let started = false;
  peer.on('open', () => {
    if (session !== net.session || started) return;
    started = true;
    const conn = peer.connect(hostId, { reliable: true, serialization: 'json' });
    net.hostConn = conn;
    conn.on('open', () => {
      if (session !== net.session) return;
      connectionOpened = true;
      net.lastSync = performance.now();
      safeSend(conn, { type: 'HELLO', protocol: 2, name: cleanName(myName) });
      sendPlayerMove();
      setStatus('Verbunden · Spielwelt wird synchronisiert …');
      updateNetworkQuality();
    });
    conn.on('data', data => {
      if (session !== net.session) return;
      handleHostMessage(data);
    });
    conn.on('close', () => {
      if (session !== net.session) return;
      if (connectionOpened) scheduleReconnect(hostId, 'Die Verbindung zum Host wurde beendet.');
      else fail('Die Verbindung zum Host wurde beendet.');
    });
    conn.on('error', () => {
      if (session !== net.session) return;
      if (connectionOpened) scheduleReconnect(hostId, 'Fehler in der Verbindung zum Host.');
      else fail('Fehler in der Verbindung zum Host.');
    });
  });
  peer.on('error', err => {
    if (session !== net.session) return;
    const type = err && err.type;
    /* Ein Ausfall der Vermittlung trennt eine bestehende Direktverbindung nicht. */
    if (connectionOpened && (type === 'network' || type === 'server-error' || type === 'socket-error')) return;
    if (connectionOpened) scheduleReconnect(hostId, describePeerError(err));
    else fail(describePeerError(err));
  });
}

function scheduleReconnect(hostId, reason) {
  if (net.mode !== 'client' && net.mode !== 'joining') return;
  if (reconnectAttempts >= 3) {
    toast((reason || 'Verbindung verloren.') + ' Automatische Neuverbindung fehlgeschlagen.');
    leaveSession('Verbindung getrennt');
    return;
  }
  reconnectAttempts++;
  const attempt = reconnectAttempts;
  leaveSession('Verbindung verloren · Versuch ' + attempt + '/3', true);
  toast('Verbindung verloren. Neuer Versuch ' + attempt + '/3 …');
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (net.mode === 'local') {
      ui.join.value = hostId;
      joinRoom(true);
    }
  }, 1400 * attempt);
}

function handleHostMessage(data) {
  if (!data || typeof data !== 'object') return;
  if (data.type === 'STATE_SYNC') applySync(data);
  else if (data.type === 'WELCOME') {
    if (data.protocol !== 2) toast('Hinweis: unterschiedliche Spielversionen.');
    setStatus('Raum von ' + cleanName(data.host) + ' · verbinde …');
  } else if (data.type === 'PING') {
    if (Number.isFinite(data.sentAt)) safeSend(net.hostConn, { type: 'PONG', sentAt: data.sentAt });
  } else if (data.type === 'PONG') {
    if (Number.isFinite(data.sentAt) && data.sentAt === net.lastPingSentAt) {
      net.latency = Math.max(0, Math.min(9999, Date.now() - data.sentAt));
      updateNetworkQuality();
    }
  } else if (data.type === 'CHAT') addChatMessage(cleanName(data.name), String(data.text || '').slice(0, 160), false);
  else if (data.type === 'CHAT_SYSTEM') addChatMessage('System', String(data.text || '').slice(0, 160), true);
  else if (data.type === 'NOTICE') toast(String(data.text).slice(0, 100));
  else if (data.type === 'ROOM_FULL') {
    toast('Der Raum ist voll.');
    leaveSession('Verbindung getrennt');
  }
}

const netTarget = { x: 0, y: 0, z: 0, rotY: 0, air: 0 };

function applySync(data) {
  const k = data.ai;
  if (!k || !isNum(k.x) || !isNum(k.y) || !isNum(k.z) || !isNum(k.rotY) || !Array.isArray(data.items)) return;
  const first = net.mode !== 'client';
  if (first) {
    net.mode = 'client';
    reconnectAttempts = 0;
    clearTimeout(net.joinTimeout);
    clearItems();
    ai.path = [];
    ai.goal = null;
    ai.x = k.x;
    ai.y = k.y;
    ai.z = k.z;
    ai.rotY = k.rotY;
    setStatus('Verbunden als Client');
    updateNetButtons();
    toast('Du bist dem Raum beigetreten!');
  }
  net.lastSync = performance.now();
  net.playerCount = Number.isFinite(data.playerCount) ? data.playerCount : net.playerCount;
  setStatus('Verbunden als Client · ' + net.playerCount + ' Spieler');
  netTarget.x = k.x;
  netTarget.y = k.y;
  netTarget.z = k.z;
  netTarget.rotY = k.rotY;
  netTarget.air = isNum(k.air) ? k.air : 0;
  ai.thought = String(data.thought).slice(0, 120);
  ai.coins = isNum(data.coins) ? data.coins : 0;
  ai.moving = !!k.moving;
  if (AI_MODES.includes(k.mode)) ai.mode = k.mode;
  if (typeof k.paused === 'boolean') ai.paused = k.paused;
  if (isNum(k.xp)) ai.xp = k.xp;
  if (isNum(k.energy)) ai.energy = clamp(k.energy, 0, 100);
  if (isNum(k.health)) ai.health = clamp(k.health, 0, AI_MAX_HEALTH);
  if (typeof k.shieldActive === 'boolean') ai.shieldActive = k.shieldActive;
  if (typeof k.currentHazard === 'string') ai.currentHazard = k.currentHazard;
  if (typeof k.currentBuildingId === 'string') ai.currentBuildingId = k.currentBuildingId;
  if (['idle', 'explore', 'seek', 'detour', 'approachBuilding', 'insideBuilding', 'exitBuilding', 'jump', 'warm', 'rest', 'inspect', 'wonder'].includes(k.state)) ai.state = k.state;
  if (isNum(k.zoneCount)) ai.zoneCount = k.zoneCount;
  if (isNum(k.missionIndex)) ai.missionIndex = clamp(Math.floor(k.missionIndex), 0, AI_MISSIONS.length - 1);
  if (isNum(k.missionProgress)) ai.missionProgress = Math.max(0, k.missionProgress);
  if (isNum(k.missionCompleted)) ai.missionCompleted = Math.max(0, k.missionCompleted);
  updateAIControls();
  if (EQUIPMENT.includes(data.equipment) && ai.equipment !== data.equipment) {
    ai.equipment = data.equipment;
    updateEquipButtons();
  }
  const seen = new Set();
  data.items.slice(0, MAX_ITEMS).forEach(it => {
    if (!it || !ITEM_TYPES.includes(it.type) || !isNum(it.id) || !isNum(it.x) || !isNum(it.z)) return;
    seen.add(it.id);
    const existing = items.get(it.id);
    if (existing && (existing.type !== it.type || existing.x !== it.x || existing.z !== it.z)) removeItem(it.id);
    if (!items.has(it.id)) createItem(it.id, it.type, it.x, it.z);
  });
  for (const item of Array.from(items.values())) {
    if (seen.has(item.id)) continue;
    if (item.type === 'coin' && dist2d(item.x, item.z, k.x, k.z) < 1.5) {
      for (let i = 0; i < 16; i++) spawnParticle(item.x, k.y + 1, item.z, 0xffd23f, 1 + Math.random() * 2, 0.8);
    }
    removeItem(item.id);
  }
  if (isNum(data.yourColor) && data.yourColor !== myColor) {
    myColor = data.yourColor;
    renderPlayerList();
  }
  setRemoteIslandEvent(data.islandEvent);
  setRemoteSocialAIS(data.socialAIs);
  setRemoteLongPlay(data.longPlay);
  const players = data.players && typeof data.players === 'object' ? data.players : {};
  const ids = Object.keys(players);
  ids.forEach(id => {
    const p = players[id];
    if (!p || !isNum(p.x) || !isNum(p.y) || !isNum(p.z) || !isNum(p.color)) return;
    upsertDrone(id, cleanName(p.name), p.color, p.x, p.y, p.z);
  });
  Array.from(drones.keys()).forEach(id => {
    if (!ids.includes(id)) removeDrone(id);
  });
}

function sendPlayerMove() {
  safeSend(net.hostConn, {
    type: 'PLAYER_MOVE', name: cleanName(myName),
    x: round2(camera.position.x), y: round2(camera.position.y), z: round2(camera.position.z)
  });
}

function broadcastState() {
  if (!net.connections.length || !net.peer) return;
  const list = Array.from(items.values(), it => ({ id: it.id, type: it.type, x: it.x, z: it.z }));
  const everyone = [{
    id: net.peer.id || 'host', name: cleanName(myName), color: COLORS[0],
    x: round2(camera.position.x), y: round2(camera.position.y), z: round2(camera.position.z)
  }];
  net.connections.forEach(c => {
    if (c.pos) {
      everyone.push({ id: c.id, name: c.name, color: c.color,
        x: round2(c.pos.x), y: round2(c.pos.y), z: round2(c.pos.z) });
    }
  });
  const aiState = { x: round2(ai.x), y: round2(ai.y), z: round2(ai.z), rotY: round2(ai.rotY),
    air: round2(ai.air), moving: ai.moving, mode: ai.mode, paused: ai.paused, xp: ai.xp,
    energy: ai.energy, health: ai.health, shieldActive: ai.shieldActive,
    currentHazard: ai.currentHazard, currentBuildingId: ai.currentBuildingId,
    state: ai.state, zoneCount: ai.visitedZones.size,
    missionIndex: ai.missionIndex, missionProgress: ai.missionProgress, missionCompleted: ai.missionCompleted };
  net.connections.forEach(c => {
    const players = {};
    everyone.forEach(p => {
      if (p.id !== c.id) players[p.id] = { name: p.name, x: p.x, y: p.y, z: p.z, color: p.color };
    });
    safeSend(c.conn, {
      type: 'STATE_SYNC', ai: aiState, rotY: aiState.rotY, thought: bubbleThought(), equipment: ai.equipment,
      coins: ai.coins, items: list, players: players, playerCount: everyone.length,
      yourColor: c.color, islandEvent: getIslandEventSnapshot(),
      socialAIs: getSocialAISnapshot(), longPlay: getLongPlaySnapshot()
    });
  });
}

function netTick() {
  const now = performance.now();
  if (net.mode === 'hosting') {
    net.connections.slice().forEach(c => {
      if (now - c.lastSeen > 12000) {
        dropClient(c);
        return;
      }
      if (now - c.lastPingAt > 2200) {
        c.lastPingAt = now;
        c.pingSentAt = Date.now();
        safeSend(c.conn, { type: 'PING', sentAt: c.pingSentAt });
      }
    });
    broadcastState();
  } else if (net.mode === 'joining') {
    if (net.hostConn) sendPlayerMove();
  } else if (net.mode === 'client') {
    if (now - net.lastPingAt > 2200 && net.hostConn) {
      net.lastPingAt = now;
      net.lastPingSentAt = Date.now();
      safeSend(net.hostConn, { type: 'PING', sentAt: net.lastPingSentAt });
    }
    if (now - net.lastSync > 12000) {
      scheduleReconnect(net.lastHostId, 'Keine Daten mehr vom Host.');
    } else {
      sendPlayerMove();
    }
  }
}

