/* AI Playground – Social AI residents and persistent long-term progression.
 * Loaded after the main AI/control systems and before the render loop.
 */
'use strict';

const SOCIAL_AI_PROFILES = [
  { id: 'nova', name: 'Nova', role: 'Entdeckerin', tint: 0x55dff2, spawn: [-8, 3], accessory: 'jetpack',
    greeting: 'Ich möchte wissen, was hinter dem nächsten Hügel liegt.',
    topics: ['Warst du schon bei der Sternwarte?', 'Ich habe einen spannenden Ort entdeckt!', 'Komm, wir erkunden gemeinsam die Insel.'],
    interests: { beacon: 2.6, star: 2.1, radarPulse: 2.0, megaStar: 2.2, teleportRune: 1.8, energy: 1.0, coin: 0.8 } },
  { id: 'pixel', name: 'Pixel', role: 'Sammler', tint: 0xffb45c, spawn: [8, 4], accessory: 'boots',
    greeting: 'Hast du schon die seltenen Items gesehen?',
    topics: ['Ich habe einen tollen Fund gemacht!', 'Zusammen finden wir bestimmt mehr Schätze.', 'Die Schatzjagd macht richtig Spaß.'],
    interests: { coin: 3.2, goldChest: 3.0, emerald: 2.8, mysteryBox: 2.8, megaStar: 2.0, star: 2.0, beacon: 0.9 } },
  { id: 'kira', name: 'Kira', role: 'Forscherin', tint: 0xb99aff, spawn: [0, 11], accessory: 'hat',
    greeting: 'Hallo! Wollen wir uns die Insel ansehen?',
    topics: ['Wie findest du den Kristallgarten?', 'Ich frage mich, wie die alten Ruinen entstanden sind.', 'Lass uns zum Leuchtturm gehen.'],
    interests: { heartCrystal: 2.4, energyFlower: 2.3, energy: 2.0, shield: 1.8, moonShard: 2.0, sunShard: 1.8, beacon: 1.7 } }
];

const socialAgents = [];
const socialMeetings = new Map();
let socialMeetingSequence = 1;
let socialClock = 0;
let mainSocialCooldown = 0;
let mainSocialMeetingId = '';
let remoteSocialAgents = null;
let remoteLongPlay = null;

const LONGPLAY_STORAGE_KEY = 'aiPlaygroundLongPlayV2';
const LONGPLAY_RANKS = [
  { seconds: 0, title: 'Insel-Neuling' },
  { seconds: 3600, title: 'Inselfreund' },
  { seconds: 10800, title: 'Inselexperte' },
  { seconds: 21600, title: 'Insellegende' },
  { seconds: 43200, title: 'Inselmythos' }
];

function emptyLongPlayState() {
  return { seconds: 0, conversations: 0, events: 0, regions: 0, rareFinds: 0 };
}
function loadLongPlayState() {
  try {
    const saved = JSON.parse(localStorage.getItem(LONGPLAY_STORAGE_KEY) || 'null');
    const base = emptyLongPlayState();
    if (!saved || typeof saved !== 'object') return base;
    Object.keys(base).forEach(key => {
      if (isNum(saved[key])) base[key] = Math.max(0, Math.min(100000000, saved[key]));
    });
    return base;
  } catch (error) {
    return emptyLongPlayState();
  }
}
const longPlayState = loadLongPlayState();
let longPlaySaveTimer = 0;

function saveLongPlayState() {
  try { localStorage.setItem(LONGPLAY_STORAGE_KEY, JSON.stringify(longPlayState)); }
  catch (error) { /* Privater Modus oder voller Speicher: Sitzung läuft trotzdem weiter. */ }
}
function recordLongPlayProgress(key, amount) {
  if (!isAuthority() || !Object.prototype.hasOwnProperty.call(longPlayState, key)) return;
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return;
  longPlayState[key] = Math.min(100000000, longPlayState[key] + value);
  saveLongPlayState();
}
function tickLongPlay(dt) {
  if (!isAuthority()) return;
  longPlayState.seconds += Math.max(0, Math.min(1, dt));
  longPlaySaveTimer += dt;
  if (longPlaySaveTimer >= 15) {
    longPlaySaveTimer = 0;
    saveLongPlayState();
  }
}
function getLongPlayStatus() {
  const state = remoteLongPlay || longPlayState;
  let rank = LONGPLAY_RANKS[0];
  let nextRank = null;
  for (let i = 0; i < LONGPLAY_RANKS.length; i++) {
    if (state.seconds >= LONGPLAY_RANKS[i].seconds) rank = LONGPLAY_RANKS[i];
    else { nextRank = LONGPLAY_RANKS[i]; break; }
  }
  const totalMinutes = Math.floor(state.seconds / 60);
  const timeText = Math.floor(totalMinutes / 60) + ' h ' + (totalMinutes % 60) + ' min';
  const nextText = nextRank
    ? 'Nächster Rang: ' + nextRank.title + ' · noch ' + Math.ceil((nextRank.seconds - state.seconds) / 60) + ' min'
    : 'Höchster Rang erreicht – deine Inselgeschichte geht weiter.';
  return {
    rank: rank.title, timeText: timeText, seconds: state.seconds,
    conversations: Math.floor(state.conversations), events: Math.floor(state.events),
    regions: Math.floor(state.regions), rareFinds: Math.floor(state.rareFinds),
    nextText: nextText
  };
}
function getLongPlaySnapshot() {
  return {
    seconds: longPlayState.seconds, conversations: longPlayState.conversations,
    events: longPlayState.events, regions: longPlayState.regions,
    rareFinds: longPlayState.rareFinds
  };
}
function setRemoteLongPlay(data) {
  if (!data || typeof data !== 'object') { remoteLongPlay = null; return; }
  const safe = emptyLongPlayState();
  Object.keys(safe).forEach(key => {
    if (isNum(data[key])) safe[key] = Math.max(0, Math.min(100000000, data[key]));
  });
  remoteLongPlay = safe;
}

function createSocialLabel(profile) {
  const shell = document.createElement('div');
  shell.className = 'social-ai-label';
  const name = document.createElement('strong');
  name.textContent = profile.name + ' · ' + profile.role;
  const speech = document.createElement('span');
  speech.className = 'social-ai-speech';
  speech.hidden = true;
  shell.appendChild(name);
  shell.appendChild(speech);
  document.getElementById('labels').appendChild(shell);
  return { shell: shell, speech: speech };
}
function tintSocialRobot(model, tint) {
  const color = new THREE.Color(tint);
  model.root.traverse(node => {
    if (!node.isMesh || !node.material || !node.material.color) return;
    node.material = node.material.clone();
    node.material.color.lerp(color, 0.16);
  });
}
function createSocialAgent(profile) {
  const model = buildRobot();
  model.root.scale.setScalar(0.82);
  tintSocialRobot(model, profile.tint);
  model.jetpack.visible = false;
  model.hat.visible = profile.accessory === 'hat';
  model.boots.forEach(boot => { boot.visible = profile.accessory === 'boots'; });
  model.antenna.visible = profile.accessory !== 'hat';
  const x = profile.spawn[0], z = profile.spawn[1];
  model.root.position.set(x, groundHeight(x, z), z);
  const label = createSocialLabel(profile);
  return {
    id: profile.id, name: profile.name, role: profile.role, profile: profile,
    model: model, label: label.shell, speechLabel: label.speech,
    x: x, z: z, rotY: Math.random() * Math.PI * 2,
    moving: false, path: [], pathIndex: 0, goal: null, targetKind: '',
    targetItemId: null, nextThink: 2 + Math.random() * 4,
    scanTimer: 1 + Math.random() * 2, socialCooldown: 0,
    meetingId: '', meetingPathTimer: 0, speech: profile.greeting,
    speechUntil: 0, finds: 0, coins: 0, energy: 80, health: 100,
    visitedLandmarks: new Set(), followMainUntil: 0,
    sharedGroup: '', sharedGroupUntil: 0, walkPhase: Math.random() * 6,
    bonds: new Map()
  };
}
SOCIAL_AI_PROFILES.forEach(profile => socialAgents.push(createSocialAgent(profile)));

const SOCIAL_LANDMARKS = AI_BUILDINGS.map(building => ({
  id: 'building-' + building.id, name: building.name,
  x: isNum(building.exitX) ? building.exitX : building.insideX,
  z: isNum(building.exitZ) ? building.exitZ : building.insideZ
})).concat(OUTER_LANDMARKS.map(mark => ({
  id: mark.id, name: mark.name, x: mark.x, z: mark.z
}))).concat([
  { id: 'ruin-archive', name: 'Ruinenarchiv', x: RUIN.x - 7, z: RUIN.z + 1 },
  { id: 'crystal-grove', name: 'Kristallgarten', x: -38, z: 41 },
  { id: 'pond-bridge', name: 'Teichbrücke', x: 8, z: -4 }
]);

function socialPointSafe(x, z) {
  if (Math.hypot(x, z) > WALK_R - 2 || !walkable(x, z, null)) return false;
  return !AI_HAZARDS.some(hazard => dist2d(x, z, hazard.x, hazard.z) < hazard.radius + 3);
}
function socialLandmarkPoint(mark, agent) {
  const baseAngle = Math.atan2(agent.x - mark.x, agent.z - mark.z);
  for (let i = 0; i < 16; i++) {
    const angle = baseAngle + i * Math.PI / 8;
    const radius = 4.5 + (i % 3) * 1.2;
    const x = mark.x + Math.sin(angle) * radius;
    const z = mark.z + Math.cos(angle) * radius;
    if (socialPointSafe(x, z)) return { x: x, z: z };
  }
  return null;
}
function socialItemReserved(itemId, exceptId) {
  return socialAgents.some(agent => agent.id !== exceptId &&
    agent.targetItemId === itemId && !agent.meetingId);
}
function setSocialAgentGoal(agent, x, z, kind, itemId, landmarkId) {
  const path = findPath(agent.x, agent.z, x, z, null);
  if (!path || !path.length && dist2d(agent.x, agent.z, x, z) > 1.5) return false;
  agent.path = path;
  agent.pathIndex = 0;
  agent.goal = { x: x, z: z };
  agent.targetKind = kind || 'wander';
  agent.targetItemId = itemId === undefined ? null : itemId;
  agent.targetLandmarkId = landmarkId || '';
  agent.moving = path.length > 0;
  agent.nextThink = path.length ? 0 : 1.2;
  agent.stuckTimer = 0;
  return true;
}
function chooseSocialAgentGoal(agent) {
  const candidates = [];
  for (const item of items.values()) {
    if (['beacon', 'campfire', 'crate', 'jumppad'].includes(item.type) ||
        socialItemReserved(item.id, agent.id)) continue;
    const distance = dist2d(agent.x, agent.z, item.x, item.z);
    if (distance > 35 || !socialPointSafe(item.x, item.z)) continue;
    const interest = agent.profile.interests[item.type] || 0.6;
    candidates.push({ item: item, score: interest + Math.random() * 0.8 - distance * 0.055 });
  }
  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length && candidates[0].score > 0.2 && Math.random() < 0.8) {
    const item = candidates[0].item;
    if (setSocialAgentGoal(agent, item.x, item.z, 'item', item.id)) return true;
  }

  const landmarks = SOCIAL_LANDMARKS
    .filter(mark => !agent.visitedLandmarks.has(mark.id))
    .map(mark => {
      const point = socialLandmarkPoint(mark, agent);
      if (!point) return null;
      const distance = dist2d(agent.x, agent.z, point.x, point.z);
      const old = agent.visitedLandmarks.has(mark.id) ? -20 : 6;
      return { mark: mark, point: point, score: old - distance * 0.08 + Math.random() * 2 };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
  if (landmarks.length) {
    const choice = landmarks[0];
    if (setSocialAgentGoal(agent, choice.point.x, choice.point.z, 'landmark', null, choice.mark.id)) return true;
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 12 + Math.random() * 72;
    const x = agent.x + Math.cos(angle) * radius;
    const z = agent.z + Math.sin(angle) * radius;
    if (socialPointSafe(x, z) && setSocialAgentGoal(agent, x, z, 'wander')) return true;
  }
  agent.nextThink = 3;
  return false;
}
function socialAgentDestinationSafe(x, z) {
  return socialPointSafe(x, z);
}
function stepSocialAgent(agent, dt) {
  if (!agent.path.length || agent.pathIndex >= agent.path.length) {
    agent.moving = false;
    return;
  }
  let remaining = 3.15 * dt;
  agent.moving = true;
  while (remaining > 0 && agent.pathIndex < agent.path.length) {
    const wp = agent.path[agent.pathIndex];
    const distance = dist2d(agent.x, agent.z, wp.x, wp.z);
    if (distance < 0.07) { agent.pathIndex++; continue; }
    const step = Math.min(remaining, distance);
    let nx = agent.x + (wp.x - agent.x) / distance * step;
    let nz = agent.z + (wp.z - agent.z) / distance * step;
    if (!socialAgentDestinationSafe(nx, nz)) {
      agent.path = [];
      agent.pathIndex = 0;
      agent.goal = null;
      agent.moving = false;
      agent.nextThink = 1.2;
      return;
    }
    for (const other of socialAgents) {
      if (other === agent || other.meetingId) continue;
      const separation = dist2d(nx, nz, other.x, other.z);
      if (separation > 0 && separation < 1.35) {
        nx += (nx - other.x) / separation * 0.12;
        nz += (nz - other.z) / separation * 0.12;
      }
    }
    const wanted = Math.atan2(wp.x - agent.x, wp.z - agent.z);
    const delta = Math.atan2(Math.sin(wanted - agent.rotY), Math.cos(wanted - agent.rotY));
    agent.rotY += delta * Math.min(1, dt * 8);
    agent.x = nx;
    agent.z = nz;
    remaining -= step;
  }
  if (agent.pathIndex >= agent.path.length) {
    agent.moving = false;
    agent.path = [];
    agent.pathIndex = 0;
    if (agent.targetKind === 'item') {
      const item = items.get(agent.targetItemId);
      if (item && dist2d(agent.x, agent.z, item.x, item.z) < 1.9) collectSocialAgentItem(agent, item);
    } else if (agent.targetKind === 'landmark' && agent.targetLandmarkId &&
        !agent.visitedLandmarks.has(agent.targetLandmarkId)) {
      agent.visitedLandmarks.add(agent.targetLandmarkId);
      recordLongPlayProgress('regions', 1);
      agent.speech = 'Ich habe ' + agent.targetLandmarkId.replace(/-/g, ' ') + ' entdeckt!';
      agent.speechUntil = socialClock + 3.2;
    }
    agent.targetItemId = null;
    agent.goal = null;
    agent.nextThink = 2.5 + Math.random() * 4.5;
  }
}
function collectSocialAgentItem(agent, item) {
  if (!item || !items.has(item.id)) return;
  agent.finds++;
  if (item.type === 'coin') {
    agent.coins++;
    ai.coins += 1;
    agent.speech = 'Eine Münze! Die nehme ich mit.';
  } else if (item.type === 'star' || NEW_ITEM_TYPES.includes(item.type)) {
    awardAIExperience(item.type === 'star' ? 5 : 3);
    agent.speech = 'Ein toller Fund für unser Team!';
  } else {
    agent.speech = 'Das können wir gut gebrauchen!';
  }
  if (item.type === 'energy' || item.type === 'batteryPack' || item.type === 'energyFlower') {
    agent.energy = Math.min(100, agent.energy + 25);
  }
  if (item.type === 'medkit' || item.type === 'heartCrystal' || item.type === 'repairDrone') {
    agent.health = Math.min(100, agent.health + 20);
  }
  agent.speechUntil = socialClock + 3;
  recordItemCollected(item.type);
  spawnParticle(item.x, groundHeight(item.x, item.z) + 0.55, item.z,
    item.type === 'coin' ? 0xffd34f : 0x83e8ff, 1.1, 0.8);
  removeItem(item.id);
}

function getSocialActor(actorId) {
  if (actorId === 'main') return { id: 'main', name: 'KI-Player', x: ai.x, z: ai.z, rotY: ai.rotY };
  return socialAgents.find(agent => agent.id === actorId) || null;
}
function getSocialAgent(agentId) {
  return socialAgents.find(agent => agent.id === agentId) || null;
}
function createSocialMeeting(agent, partner) {
  if (!agent || agent.meetingId || agent.socialCooldown > 0) return null;
  const partnerId = typeof partner === 'string' ? partner : partner && partner.id;
  if (!partnerId || partnerId === agent.id) return null;
  if (partnerId === 'main') {
    if (mainSocialCooldown > 0 || mainSocialMeetingId) return null;
  } else {
    const other = getSocialAgent(partnerId);
    if (!other || other.meetingId || other.socialCooldown > 0) return null;
  }
  const id = 'meet-' + socialMeetingSequence++;
  const session = {
    id: id, aId: agent.id, bId: partnerId, state: 'approach',
    timer: 0, elapsed: 0, lineTimer: 0, lineIndex: 0, meetingPathTimer: 0
  };
  socialMeetings.set(id, session);
  agent.meetingId = id;
  agent.moving = false;
  agent.path = [];
  const other = getSocialAgent(partnerId);
  if (other) {
    other.meetingId = id;
    other.moving = false;
    other.path = [];
  }
  if (partnerId === 'main') mainSocialMeetingId = id;
  return session;
}
function findVisibleSocialPartner(agent) {
  const options = [];
  if (mainSocialCooldown <= 0 && !mainSocialMeetingId) {
    const distance = dist2d(agent.x, agent.z, ai.x, ai.z);
    if (distance > 1.7 && distance < 18 && lineClear(agent.x, agent.z, ai.x, ai.z, null)) {
      options.push({ id: 'main', distance: distance });
    }
  }
  socialAgents.forEach(other => {
    if (other === agent || other.meetingId || other.socialCooldown > 0) return;
    const distance = dist2d(agent.x, agent.z, other.x, other.z);
    if (distance > 1.7 && distance < 18 && lineClear(agent.x, agent.z, other.x, other.z, null)) {
      options.push({ id: other.id, distance: distance });
    }
  });
  options.sort((a, b) => a.distance - b.distance);
  return options.length ? options[0].id : null;
}
function setMeetingApproachGoal(agent, x, z, dt) {
  agent.meetingPathTimer -= dt;
  if (agent.meetingPathTimer > 0 && agent.goal &&
      dist2d(agent.goal.x, agent.goal.z, x, z) < 1.15) return;
  agent.meetingPathTimer = 0.75;
  setSocialAgentGoal(agent, x, z, 'meeting');
}
function beginSocialConversation(session) {
  session.state = 'talk';
  session.timer = 5.2 + Math.random() * 2.3;
  session.lineTimer = 0;
  session.lineIndex = 0;
  const a = getSocialAgent(session.aId);
  const b = getSocialActor(session.bId);
  if (!a || !b) return;
  a.speech = 'Hallo ' + b.name + '! Schön, dich zu sehen.';
  a.speechUntil = socialClock + session.timer + 1;
  if (session.bId === 'main') {
    think(a.name + ' kommt zu mir. Wir unterhalten uns kurz über die Insel.');
  } else {
    const other = getSocialAgent(session.bId);
    if (other) {
      other.speech = 'Hallo ' + a.name + '! Was hast du entdeckt?';
      other.speechUntil = socialClock + session.timer + 1;
    }
  }
}
function updateSocialConversation(session, dt) {
  const a = getSocialAgent(session.aId);
  const b = getSocialActor(session.bId);
  if (!a || !b) return;
  const angleAB = Math.atan2(b.x - a.x, b.z - a.z);
  a.rotY += Math.atan2(Math.sin(angleAB - a.rotY), Math.cos(angleAB - a.rotY)) * Math.min(1, dt * 5);
  a.moving = false;
  if (session.bId === 'main') {
    const angle = Math.atan2(a.x - ai.x, a.z - ai.z);
    ai.rotY += Math.atan2(Math.sin(angle - ai.rotY), Math.cos(angle - ai.rotY)) * Math.min(1, dt * 3);
  } else {
    const other = getSocialAgent(session.bId);
    if (other) {
      other.rotY = Math.atan2(a.x - other.x, a.z - other.z);
      other.moving = false;
    }
  }
  session.timer -= dt;
  session.lineTimer -= dt;
  if (session.lineTimer <= 0) {
    session.lineTimer = 2.2;
    session.lineIndex++;
    if (session.lineIndex > 0) {
      const line = a.profile.topics[session.lineIndex % a.profile.topics.length];
      a.speech = line;
      a.speechUntil = socialClock + 2.5;
      if (session.bId === 'main') think(a.name + ': ' + line);
      else {
        const other = getSocialAgent(session.bId);
        if (other) {
          other.speech = session.lineIndex % 2 ? 'Das klingt spannend!' : 'Lass uns das zusammen ansehen.';
          other.speechUntil = socialClock + 2.5;
        }
      }
    }
  }
  if (session.timer <= 0) finishSocialMeeting(session);
}
function chooseSocialGroupDestination(a, b) {
  const midpointX = (a.x + b.x) / 2;
  const midpointZ = (a.z + b.z) / 2;
  const choices = SOCIAL_LANDMARKS.map(mark => {
    const point = socialLandmarkPoint(mark, a);
    return point ? { mark: mark, point: point, distance: dist2d(midpointX, midpointZ, point.x, point.z) } : null;
  }).filter(Boolean).sort((x, y) => Math.abs(x.distance - 28) - Math.abs(y.distance - 28));
  return choices[0] || null;
}
function finishSocialMeeting(session) {
  const a = getSocialAgent(session.aId);
  const other = session.bId === 'main' ? null : getSocialAgent(session.bId);
  if (a) {
    a.meetingId = '';
    a.socialCooldown = 18 + Math.random() * 12;
    a.speech = 'Das war nett! Bis später.';
    a.speechUntil = socialClock + 3;
  }
  if (other) {
    other.meetingId = '';
    other.socialCooldown = 18 + Math.random() * 12;
    other.speech = 'Wir sollten öfter zusammen losziehen.';
    other.speechUntil = socialClock + 3;
  }
  if (session.bId === 'main') {
    mainSocialCooldown = 12;
    mainSocialMeetingId = '';
  }
  if (a && other) {
    const bondA = (a.bonds && a.bonds.get(other.id)) || 0;
    const bondB = (other.bonds && other.bonds.get(a.id)) || 0;
    if (!a.bonds) a.bonds = new Map();
    if (!other.bonds) other.bonds = new Map();
    a.bonds.set(other.id, bondA + 1);
    other.bonds.set(a.id, bondB + 1);
    const destination = chooseSocialGroupDestination(a, other);
    if (destination) {
      const angle = Math.atan2(other.x - a.x, other.z - a.z) + Math.PI / 2;
      const offsetX = Math.cos(angle) * 1.4;
      const offsetZ = Math.sin(angle) * 1.4;
      a.sharedGroup = other.id;
      other.sharedGroup = a.id;
      a.sharedGroupUntil = socialClock + 22;
      other.sharedGroupUntil = socialClock + 22;
      setSocialAgentGoal(a, destination.point.x - offsetX, destination.point.z - offsetZ,
        'landmark', null, destination.mark.id);
      setSocialAgentGoal(other, destination.point.x + offsetX, destination.point.z + offsetZ,
        'landmark', null, destination.mark.id);
      a.speech = 'Komm, wir besuchen ' + destination.mark.name + '!';
    }
  } else if (a) {
    a.followMainUntil = socialClock + 12;
    a.nextThink = 0.5;
  }
  if (a) a.meetingId = '';
  recordLongPlayProgress('conversations', 1);
  recordIslandEventProgress('social', 1);
  awardAIExperience(2);
  socialMeetings.delete(session.id);
}
function tickSocialMeetings(dt) {
  socialMeetings.forEach(session => {
    const a = getSocialAgent(session.aId);
    const b = getSocialActor(session.bId);
    if (!a || !b) { socialMeetings.delete(session.id); return; }
    if (session.state === 'talk') {
      updateSocialConversation(session, dt);
      return;
    }
    session.elapsed += dt;
    session.meetingPathTimer -= dt;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 3.8) {
      beginSocialConversation(session);
      return;
    }
    if (session.elapsed > 20) {
      a.meetingId = '';
      a.socialCooldown = 7;
      a.nextThink = 1;
      const other = getSocialAgent(session.bId);
      if (other) { other.meetingId = ''; other.socialCooldown = 7; other.nextThink = 1; }
      if (session.bId === 'main') mainSocialMeetingId = '';
      socialMeetings.delete(session.id);
      return;
    }
    if (session.meetingPathTimer <= 0) {
      session.meetingPathTimer = 0.7;
      if (session.bId === 'main') {
        const angle = Math.atan2(a.x - b.x, a.z - b.z);
        setMeetingApproachGoal(a, b.x + Math.sin(angle) * 2.2, b.z + Math.cos(angle) * 2.2, dt);
      } else {
        const midX = (a.x + b.x) / 2;
        const midZ = (a.z + b.z) / 2;
        const angle = Math.atan2(dz, dx);
        setMeetingApproachGoal(a, midX - Math.cos(angle) * 1.35, midZ - Math.sin(angle) * 1.35, dt);
        const other = getSocialAgent(session.bId);
        if (other) setMeetingApproachGoal(other, midX + Math.cos(angle) * 1.35, midZ + Math.sin(angle) * 1.35, dt);
      }
    }
    stepSocialAgent(a, dt);
    if (session.bId !== 'main') {
      const other = getSocialAgent(session.bId);
      if (other) stepSocialAgent(other, dt);
    }
  });
}
function tickSocialAIs(dt) {
  if (!isAuthority()) return;
  socialClock += dt;
  mainSocialCooldown = Math.max(0, mainSocialCooldown - dt);
  tickLongPlay(dt);
  tickSocialMeetings(dt);
  socialAgents.forEach(agent => {
    agent.socialCooldown = Math.max(0, agent.socialCooldown - dt);
    if (agent.speechUntil <= socialClock && !agent.meetingId) agent.speech = '';
    if (agent.meetingId) return;

    agent.scanTimer -= dt;
    if (agent.scanTimer <= 0 && agent.socialCooldown <= 0) {
      agent.scanTimer = 2.5 + Math.random() * 1.5;
      const partnerId = findVisibleSocialPartner(agent);
      if (partnerId) {
        const partner = partnerId === 'main' ? 'main' : getSocialAgent(partnerId);
        if (createSocialMeeting(agent, partner)) return;
      }
    }

    if (agent.followMainUntil > socialClock) {
      agent.nextThink -= dt;
      if (agent.nextThink <= 0) {
        const angle = Math.atan2(agent.x - ai.x, agent.z - ai.z);
        const x = ai.x + Math.sin(angle) * 3.5;
        const z = ai.z + Math.cos(angle) * 3.5;
        setSocialAgentGoal(agent, x, z, 'follow');
        agent.nextThink = 1.3;
      }
    }
    if (agent.path.length) {
      stepSocialAgent(agent, dt);
      if (agent.targetItemId !== null) {
        const item = items.get(agent.targetItemId);
        if (item && dist2d(agent.x, agent.z, item.x, item.z) < 1.65) collectSocialAgentItem(agent, item);
      }
    } else {
      agent.nextThink -= dt;
      if (agent.nextThink <= 0) chooseSocialAgentGoal(agent);
    }
  });
}
function animateSocialAIs(t, dt) {
  const remote = net.mode === 'client' && Array.isArray(remoteSocialAgents);
  const blend = 1 - Math.exp(-13 * dt);
  socialAgents.forEach(agent => {
    if (remote) {
      agent.x += ((agent.remoteX === undefined ? agent.x : agent.remoteX) - agent.x) * blend;
      agent.z += ((agent.remoteZ === undefined ? agent.z : agent.remoteZ) - agent.z) * blend;
      const targetRot = agent.remoteRotY === undefined ? agent.rotY : agent.remoteRotY;
      agent.rotY += Math.atan2(Math.sin(targetRot - agent.rotY), Math.cos(targetRot - agent.rotY)) * blend;
      agent.moving = !!agent.remoteMoving;
    }
    const y = groundHeight(agent.x, agent.z);
    agent.model.root.position.set(agent.x, y, agent.z);
    agent.model.root.rotation.y = agent.rotY;
    if (agent.moving) agent.walkPhase += dt * 10;
    const swing = agent.moving ? Math.sin(agent.walkPhase) * 0.62 : 0;
    agent.model.legL.rotation.x = swing;
    agent.model.legR.rotation.x = -swing;
    agent.model.armL.rotation.x = agent.speech ? -0.5 + Math.sin(t * 5) * 0.18 : -swing * 0.6;
    agent.model.armR.rotation.x = agent.speech ? -0.5 - Math.sin(t * 5) * 0.18 : swing * 0.6;
    agent.model.head.rotation.z = agent.speech ? Math.sin(t * 3.2) * 0.07 : 0;
    agent.model.body.position.y = agent.moving ? Math.abs(Math.sin(agent.walkPhase)) * 0.055 : Math.sin(t * 2 + socialAgents.indexOf(agent)) * 0.025;
  });
}
function updateSocialAIOverlays() {
  if (typeof placeOverlay !== 'function') return;
  socialAgents.forEach(agent => {
    const text = agent.speech || '';
    if (agent.speechLabel.textContent !== text) agent.speechLabel.textContent = text;
    agent.speechLabel.hidden = !text;
    placeOverlay(agent.label, agent.x, groundHeight(agent.x, agent.z) + 3.05, agent.z);
  });
}
function drawSocialAIMap(ctx, point, size) {
  socialAgents.forEach(agent => {
    const p = point(agent.x, agent.z);
    ctx.beginPath();
    ctx.arc(p.x, p.y, size * 0.018, 0, Math.PI * 2);
    ctx.fillStyle = '#' + agent.profile.tint.toString(16).padStart(6, '0');
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, size * 0.006);
    ctx.fill();
    ctx.stroke();
  });
}
function getSocialAIHudStatus() {
  let active = Array.from(socialMeetings.values());
  if (net.mode === 'client' && !active.length) {
    const speaking = socialAgents.filter(agent => !!agent.speech).length;
    active = new Array(Math.floor(speaking / 2)).fill(null);
  }
  const current = active.length ? (net.mode === 'client'
    ? 'Die KI-Bewohner unterhalten sich gerade.'
    : active.map(meeting => {
      const a = getSocialAgent(meeting.aId);
      const b = meeting.bId === 'main' ? { name: 'KI-Player' } : getSocialAgent(meeting.bId);
      return a && b ? a.name + ' ↔ ' + b.name : '';
    }).filter(Boolean).join(' · '))
    : 'Sie erkunden die Insel und suchen nach interessanten Dingen.';
  return {
    count: socialAgents.length + 1, active: active.length,
    text: current, names: socialAgents.map(agent => agent.name + ' · ' + agent.role).join(' · ')
  };
}
function getSocialAISnapshot() {
  return socialAgents.map(agent => ({
    id: agent.id, x: round2(agent.x), z: round2(agent.z), rotY: round2(agent.rotY),
    moving: !!agent.moving, speech: String(agent.speech || '').slice(0, 100),
    finds: agent.finds, coins: agent.coins
  }));
}
function setRemoteSocialAIS(data) {
  if (!Array.isArray(data)) { remoteSocialAgents = null; return; }
  remoteSocialAgents = [];
  data.slice(0, SOCIAL_AI_PROFILES.length).forEach(entry => {
    if (!entry || typeof entry.id !== 'string' || !isNum(entry.x) || !isNum(entry.z)) return;
    const agent = getSocialAgent(entry.id);
    if (!agent) return;
    agent.remoteX = clamp(entry.x, -WALK_R, WALK_R);
    agent.remoteZ = clamp(entry.z, -WALK_R, WALK_R);
    agent.remoteRotY = isNum(entry.rotY) ? entry.rotY : agent.rotY;
    agent.remoteMoving = !!entry.moving;
    agent.speech = typeof entry.speech === 'string' ? entry.speech.slice(0, 100) : '';
    remoteSocialAgents.push(agent.id);
  });
}
