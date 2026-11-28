import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = p => fs.readFileSync(path.resolve(p), 'utf8');
const paths = [
  'js/01-world.js', 'js/02-entities.js', 'js/03-ai.js',
  'js/04-multiplayer.js', 'js/05-controls.js', 'js/07-social-ai.js', 'js/06-app.js'
];
const source = Object.fromEntries(paths.map(p => [p, read(p)]));
const combined = paths.map(p => source[p]).join('\n');
const htmlForItemTests = read('index.html');
const appCodeForTests = read('js/06-app.js');
const multiplayerCodeForTests = read('js/04-multiplayer.js');

function round(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (error) {
    console.error('FAIL ' + name + ': ' + (error?.stack || error));
    process.exitCode = 1;
  }
}

// Debugrunde 1/4: Parser- und Script-Reihenfolge.
round('1/4 – JavaScript-Syntax und Script-Reihenfolge', () => {
  new Function(combined);
  const html = read('index.html');
  assert.match(html, /js\/bootstrap\.js/);
  const bootstrap = read('js/bootstrap.js');
  const expected = paths.map(p => p.replaceAll('/', '\\/'));
  let last = -1;
  for (const p of expected) {
    const next = bootstrap.indexOf(p.replaceAll('\\/', '/'));
    assert.ok(next > last, 'Falsche Ladereihenfolge bei ' + p);
    last = next;
  }
});

// Debugrunde 2/4: Renderlast und Speicher-/Draw-Call-Struktur.
round('2/4 – Instancing, Wasserlast und adaptive Renderqualität', () => {
  const world = source['js/01-world.js'];
  const app = source['js/06-app.js'];
  assert.match(world, /new THREE\.InstancedMesh/);
  assert.match(world, /grassBatches\.concat\(flowerBatches\)\.forEach\(finishInstanceBatch\)/);
  assert.match(world, /treeTrunks/);
  assert.match(world, /scatteredRockBatches/);
  assert.ok(world.includes("? 36 : 56"), 'Mobile/desktop water mesh quality setting missing');
  assert.match(world, /t - lastOceanUpdate < 1 \/ 24/);
  assert.match(world, /activePixelRatio/);
  assert.match(app, /function adaptRenderQuality/);
  assert.match(app, /fps < 42/);
  assert.match(app, /renderer\.setPixelRatio\(activePixelRatio\)/);
});

// Debugrunde 3/4: Gedankenblasen, Persönlichkeit und Schutz wichtiger Meldungen.
round('3/4 – Gedankenblasen und Priorität von Warnmeldungen', () => {
  const entities = source['js/02-entities.js'];
  const aiCode = source['js/03-ai.js'];
  const css = read('css/style.css');
  assert.match(entities, /thoughtUntil/);
  assert.match(entities, /nextAmbientThoughtAt/);
  assert.match(aiCode, /function chooseAmbientThought/);
  assert.match(aiCode, /function updateAmbientThought/);
  assert.match(aiCode, /if \(ai\.currentHazard\) return null/);
  assert.match(aiCode, /if \(ai\.paused \|\| ai\.currentHazard/);
  assert.match(aiCode, /Frostbucht/);
  assert.match(aiCode, /Schiffswrack/);
  assert.match(css, /max-width: min\(290px/);

  const start = aiCode.indexOf('function think(');
  const end = aiCode.indexOf('\nfunction setPath', start);
  assert.ok(start >= 0 && end > start);
  const block = aiCode.slice(start, end);
  const ai = {
    thought: 'Warnung bleibt sichtbar', thoughtUntil: 0, nextAmbientThoughtAt: 0,
    lastAmbientThought: '', simTime: 50, currentHazard: 'volcano', paused: false,
    currentBuildingId: 'observatory', state: 'insideBuilding', health: 100,
    energy: 100, targetId: null, mode: 'balanced', x: -61, z: -50
  };
  const makeManager = new Function('ai','items','OUTER_LANDMARKS','AI_BUILDINGS','POND','dist2d','clamp',
    block + '\nreturn { think, chooseAmbientThought, updateAmbientThought };');
  const manager = makeManager(ai, new Map(), [], [
    { id: 'observatory' }
  ], { x: 13, z: -4 }, (a,b,c,d) => Math.hypot(a-c,b-d),
  (v,a,b) => Math.max(a, Math.min(b,v)));
  manager.updateAmbientThought();
  assert.equal(ai.thought, 'Warnung bleibt sichtbar', 'Gefahrenmeldung wurde überschrieben');
  ai.currentHazard = '';
  manager.updateAmbientThought();
  assert.match(ai.thought, /Planetentisch|Stern|Sternwarte/);
  assert.ok(ai.thoughtUntil > ai.simTime);
});

// Debugrunde 4/4: KI-Entscheidungen und Kartengrenzen.
round('4/4 – Zielprioritäten und Kartengrenzen', () => {
  const aiCode = source['js/03-ai.js'];
  const world = source['js/01-world.js'];
  const entities = source['js/02-entities.js'];
  assert.equal((aiCode.match(/function scanForItems\(/g) || []).length, 1);
  assert.match(aiCode, /function scoreItemTarget/);
  assert.match(aiCode, /hazardPenalty/);
  assert.match(aiCode, /scanForItems\(false, true\)/);
  assert.match(aiCode, /found = scanForItems\(wasSeeking, false\)/);
  assert.match(world, /const ISLAND_R = 150/);
  assert.match(world, /const WALK_R = 146\.5/);
  assert.match(aiCode, /const GRID_HALF = 148/);
  assert.match(aiCode, /function buildStaticNavigationGrid\(\)/);
  assert.match(aiCode, /for \(const obstacle of obstacles\)/);
  assert.match(entities, /const items = new Map/);
  const itemTypes = ['batteryPack','heartCrystal','megaStar','goldChest','coinMagnet','doubleXP','jumpBoost','repairDrone','turboBattery','sunShard','moonShard','luckCharm','radarPulse','teleportRune','frostShield','springCoil','mysteryBox','emerald','energyFlower','timeCrystal'];
  assert.match(world, /const NEW_ITEM_TYPES = \[/);
  assert.match(world, /\.concat\(NEW_ITEM_TYPES\)/);
  assert.equal((htmlForItemTests.match(/data-item=/g) || []).length, 30, 'Die Oberfläche muss 30 Items anbieten');
  for (const type of itemTypes) {
    assert.ok(world.includes("'" + type + "'"), 'Item-Registry fehlt: ' + type);
    assert.ok(entities.includes("type === '" + type + "'"), '3D-Modell fehlt: ' + type);
    assert.ok(aiCode.includes("case '" + type + "'"), 'KI-Effekt fehlt: ' + type);
    assert.ok(htmlForItemTests.includes('data-item="' + type + '"'), 'UI-Button fehlt: ' + type);
  }
  assert.match(aiCode, /const AI_MISSIONS = \[/);
  assert.match(aiCode, /function seedStarterItems/);
  assert.match(aiCode, /function tickWorldItemSpawns/);
  assert.match(aiCode, /function repopulateWorldItems/);
  assert.match(aiCode, /const ISLAND_EVENTS = \[/);
  assert.match(aiCode, /function tickIslandEvent\(dt\)/);
  assert.match(aiCode, /function recordIslandEventProgress/);
  assert.match(aiCode, /function recordItemCollected/);
  assert.match(aiCode, /objective: 'social'/);
  assert.match(aiCode, /recordLongPlayProgress\('events', 1\)/);
  assert.match(aiCode, /recordLongPlayProgress\('rareFinds', 1\)/);
  assert.match(appCodeForTests, /tickIslandEvent\(step\)/);
  assert.match(appCodeForTests, /islandEventHud/);
  assert.match(multiplayerCodeForTests, /islandEvent: getIslandEventSnapshot\(\)/);
  assert.match(multiplayerCodeForTests, /setRemoteIslandEvent\(data\.islandEvent\)/);
  const social = source['js/07-social-ai.js'];
  assert.match(social, /const SOCIAL_AI_PROFILES = \[/);
  assert.match(social, /function tickSocialAIs\(dt\)/);
  assert.match(social, /function createSocialMeeting\(/);
  assert.match(social, /function finishSocialMeeting\(/);
  assert.match(social, /function recordLongPlayProgress\(/);
  assert.match(social, /function getSocialAISnapshot\(/);
  assert.match(social, /function setRemoteSocialAIS\(/);
  assert.match(social, /function getLongPlayStatus\(/);
  assert.match(multiplayerCodeForTests, /socialAIs: getSocialAISnapshot\(\)/);
  assert.match(multiplayerCodeForTests, /setRemoteSocialAIS\(data\.socialAIs\)/);
  assert.match(appCodeForTests, /animateSocialAIs\(elapsedTime, dt\)/);
  assert.match(appCodeForTests, /tickSocialAIs\(step\)/);
  assert.match(htmlForItemTests, /id="socialAIHeading"/);
  assert.match(htmlForItemTests, /id="longPlayRank"/);
  assert.match(htmlForItemTests, /id="islandEventHud"/);
  assert.match(appCodeForTests, /seedStarterItems\(\)/);
  assert.match(appCodeForTests, /tickWorldItemSpawns\(step\)/);
  assert.match(multiplayerCodeForTests, /missionIndex: ai\.missionIndex/);
  assert.match(multiplayerCodeForTests, /data\.type === 'REFILL_ITEMS'/);

  const start = aiCode.indexOf('const ITEM_UTILITY =');
  const end = aiCode.indexOf('\nfunction scanForItems', start);
  const scorerSource = aiCode.slice(start, end);
  const score = new Function('ai','AI_HAZARDS','AI_MAX_HEALTH','DETECT_R','dist2d','clamp',
    scorerSource + '\nreturn scoreItemTarget;');
  const hazards = [
    { id:'volcano', x:24, z:68, radius:13.2 },
    { id:'toxicBog', x:-47, z:-17, radius:7.4 },
    { id:'electricField', x:54, z:-40, radius:7.2 }
  ];
  const base = {
    x:0,z:0,health:100,energy:100,simTime:1000,mode:'balanced',
    memory:new Map(),preferences:{},speedBoostUntil:0,shieldUntil:0,shieldActive:false
  };
  const dist = (a,b,c,d) => Math.hypot(a-c,b-d);
  const clampFn = (v,a,b) => Math.max(a,Math.min(b,v));
  const evaluate = (state,type,x=8,z=0) =>
    score(state,hazards,100,30,dist,clampFn)({id:9,type,x,z});
  assert.ok(evaluate({...base,health:18},'medkit') > evaluate({...base,health:18},'star'));
  assert.ok(evaluate({...base,energy:10},'energy') > evaluate({...base,energy:10},'coin'));
  assert.ok(evaluate(base,'coin',24,68) < evaluate(base,'coin',24,48));
  for (const [x,z] of [[-102,-88],[104,-89],[112,70],[-32,125]]) {
    assert.ok(Math.hypot(x,z) < 146.5, 'Außenregion liegt außerhalb der Insel');
  }
});

if (process.exitCode) process.exit(process.exitCode);
console.log('Alle vier Debugrunden abgeschlossen.');
