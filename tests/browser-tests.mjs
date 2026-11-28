import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4173/';
const browser = await chromium.launch({
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--enable-unsafe-swiftshader'
  ]
});

function collectErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push('console: ' + message.text());
  });
  return errors;
}

try {
  // Vollständiger Browserlauf 1/2: Desktop-Start, Rendering, KI, Gedankenblasen und UI.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = collectErrors(page);
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => {
      try {
        return !!window.renderer && typeof THREE !== 'undefined' &&
          typeof scene !== 'undefined' && typeof ai !== 'undefined' &&
          typeof updateAI === 'function';
      } catch { return false; }
    }, null, { timeout: 45000 });
    await page.waitForTimeout(1800);

    const startup = await page.evaluate(() => ({
      canvas: !!document.querySelector('canvas'),
      sceneObjects: scene.children.length,
      instanceMeshes: scene.children.filter(object => object.isInstancedMesh === true || object.type === 'InstancedMesh').length,
      instanceTypes: scene.children.filter(object => object.type === 'InstancedMesh' || object.isInstancedMesh === true).map(object => object.type),
      drawCalls: renderer.info.render.calls,
      aiStats: document.getElementById('aiStats')?.textContent || '',
      fatal: document.getElementById('fatal')?.textContent || '',
      minimap: (() => { const style = getComputedStyle(document.getElementById('miniMap')); return { left: style.left, right: style.right, bottom: style.bottom }; })(),
      rareScaleMax: Math.max(...Array.from(items.values()).filter(item => item.mesh.userData.rareItem).map(item => item.mesh.userData.rareItem.scale.x))
    }));
    assert.ok(startup.canvas, '3D-Canvas fehlt');
    assert.ok(startup.sceneObjects > 20, 'Szene ist nicht vollständig aufgebaut');
    assert.ok(startup.instanceMeshes >= 10, 'Instanced nature batches fehlen: ' + JSON.stringify({ count: startup.instanceMeshes, types: startup.instanceTypes, sceneObjects: startup.sceneObjects }));
    assert.ok(startup.drawCalls < 360, 'Zu viele Draw Calls trotz Instancing und Social-AI-Bewohnern: ' + startup.drawCalls);
    assert.ok(startup.aiStats.includes('Level'), 'KI-Status wird nicht angezeigt');
    assert.equal(await page.locator('.social-ai-label').count(), 3, 'Es müssen drei zusätzliche KI-Bewohner existieren');
    assert.ok(await page.locator('#socialAIHeading').count(), 'KI-Bewohner-Übersicht fehlt');
    assert.ok(await page.locator('#longPlayRank').count(), 'Langzeit-Fortschritt fehlt');
    assert.ok(await page.locator('#islandEventHud').count(), 'Insel-Event-HUD fehlt');
    assert.notEqual(startup.minimap.left, 'auto', 'Minikarte ist nicht links positioniert');
    assert.ok(parseFloat(startup.minimap.left) < 30, 'Minikarte liegt nicht am linken Rand');
    assert.ok(startup.rareScaleMax <= 0.68, 'Spezial-Items ragen zu groß aus dem Boden');
    assert.equal(await page.locator('#gamePanel [data-item]').count(), 30, 'Es müssen alle 30 Item-Typen auswählbar sein');
    const worldCatalog = await page.evaluate(() => ({
      registered: ITEM_TYPES.length,
      uniqueSpecials: NEW_ITEM_TYPES.length,
      placedSpecials: NEW_ITEM_TYPES.filter(type => Array.from(items.values()).some(item => item.type === type)).length,
      mission: getAIMissionStatus().mission.id
    }));
    assert.ok(await page.evaluate(() => items.size >= 30), 'Die Insel startet nicht mit verteilten Items');
    assert.equal(worldCatalog.registered, 30, 'Item-Registry enthält nicht 30 Typen');
    assert.equal(worldCatalog.uniqueSpecials, 20, '20 Spezialtypen fehlen');
    assert.equal(worldCatalog.placedSpecials, 20, 'Nicht alle neuen Items wurden beim Start gespawnt');
    assert.ok(worldCatalog.mission, 'Expedition-Aufgabe fehlt');
    const eventStart = await page.evaluate(() => {
      islandEventState.nextIn = 0;
      tickIslandEvent(0.01);
      return getIslandEventSnapshot();
    });
    assert.equal(eventStart.state, 'active', 'Insel-Event startet nicht');
    assert.ok(eventStart.title && eventStart.target > 0, 'Event-Ziel wird nicht bereitgestellt');
    const eventResult = await page.evaluate(() => {
      const event = ISLAND_EVENTS[islandEventState.index];
      recordIslandEventProgress(event.objective, event.target);
      return getIslandEventSnapshot();
    });
    assert.equal(eventResult.state, 'success', 'Event-Ziel löst keine Belohnung aus');
    assert.equal(eventResult.completed, 1, 'Event-Abschluss wird nicht gezählt');
    const eventSnapshot = await page.evaluate(() => {
      setRemoteIslandEvent(getIslandEventSnapshot());
      return getIslandEventStatus();
    });
    assert.equal(eventSnapshot.state, 'success', 'Event-Synchronisierung kann Status nicht darstellen');
    const socialResult = await page.evaluate(() => {
      const before = longPlayState.conversations;
      socialMeetings.clear();
      mainSocialMeetingId = '';
      socialAgents.forEach(agent => {
        agent.meetingId = '';
        agent.socialCooldown = 0;
        agent.path = [];
        agent.pathIndex = 0;
        agent.goal = null;
      });
      const a = socialAgents[0], b = socialAgents[1];
      a.x = 0; a.z = 2; b.x = 2; b.z = 2;
      const session = createSocialMeeting(a, b);
      if (!session) return { state: 'not-started', agents: socialAgents.length };
      tickSocialMeetings(0.1);
      const state = session.state;
      if (session.state === 'talk') {
        session.timer = 0.01;
        tickSocialMeetings(0.1);
      }
      return {
        state: state, conversationsBefore: before,
        conversationsAfter: longPlayState.conversations,
        bond: a.bonds ? (a.bonds.get(b.id) || 0) : 0,
        agents: socialAgents.length
      };
    });
    assert.equal(socialResult.state, 'talk', 'Zwei nahe KI-Bewohner beginnen kein Gespräch');
    assert.equal(socialResult.agents, 3, 'Zusätzliche KI-Bewohner fehlen');
    assert.equal(socialResult.conversationsAfter, socialResult.conversationsBefore + 1, 'Gespräch wird nicht als Langzeit-Fortschritt gespeichert');
    assert.ok(socialResult.bond >= 1, 'Die KI-Bewohner bauen keine Beziehung auf');
    const modelChecks = await page.evaluate(() => NEW_ITEM_TYPES.map((type,index) => {
      const item = createItem(9000 + index, type, 80 + (index % 5) * 2.3, -45 + Math.floor(index / 5) * 2.3);
      const valid = !!item.mesh.userData.rareItem && item.mesh.userData.rareItem.children.length > 0;
      removeItem(item.id);
      return { type, valid };
    }));
    assert.ok(modelChecks.every(result => result.valid), 'Mindestens ein Spezial-3D-Modell ist leer');
    assert.equal(startup.fatal, '', 'Spiel meldet einen Startfehler');

    const before = await page.evaluate(() => ({ x: ai.x, z: ai.z }));
    const thoughts = new Set();
    for (let i = 0; i < 13; i++) {
      thoughts.add(await page.evaluate(() => ai.thought));
      await page.waitForTimeout(750);
    }
    const after = await page.evaluate(() => ({ x: ai.x, z: ai.z, mode: ai.mode }));
    assert.ok(Math.hypot(after.x-before.x, after.z-before.z) > 0.05, 'KI hat sich nicht bewegt');
    assert.ok(thoughts.size >= 2, 'Gedankenblasen wechseln nicht situationsabhängig');

    await page.locator('#aiMode').selectOption('explorer');
    await page.waitForFunction(() => ai.mode === 'explorer');
    await page.locator('#pauseAIBtn').click();
    await page.waitForFunction(() => ai.paused === true);
    await page.locator('#pauseAIBtn').click();
    await page.waitForFunction(() => ai.paused === false);

    const placement = await page.evaluate(() => {
      for (let radius = 8; radius < 34; radius += 2) {
        for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
          const x = Math.cos(angle) * radius;
          const z = Math.sin(angle) * radius;
          if (walkableStatic(x,z) && !Array.from(items.values()).some(it => Math.hypot(it.x-x,it.z-z)<2)) {
            const beforeCount = items.size;
            const error = hostPlaceItem('star', x, z);
            return { error, inserted: items.size === beforeCount + 1 };
          }
        }
      }
      return { error: 'Keine freie Position gefunden', inserted: false };
    });
    assert.equal(placement.error, null, 'Item-Platzierung fehlgeschlagen: ' + placement.error);
    assert.ok(placement.inserted, 'Item wurde nicht angelegt');

    const fps = await page.evaluate(async () => {
      let frames = 0;
      const start = performance.now();
      await new Promise(resolve => {
        function sample() {
          frames++;
          if (performance.now() - start >= 1800) resolve();
          else requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
      const elapsedMs = performance.now() - start;
      return { fps: Math.round(frames * 1000 / elapsedMs), frames: frames, elapsedMs: Math.round(elapsedMs) };
    });
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('PASS Browser 1/2 – Desktop: Start, Szene, Draw Calls, KI-Bewegung, Gedankenblasen, Modus, Pause, Item und FPS=' + fps.fps + ' (' + fps.frames + ' Frames / ' + fps.elapsedMs + ' ms)');
    await context.close();
  }

  // Vollständiger Browserlauf 2/2: Smartphone-Layout, Touch-Steuerung und Menüs.
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true
    });
    const page = await context.newPage();
    const errors = collectErrors(page);
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => {
      try { return !!window.renderer && typeof ai !== 'undefined' && typeof camera !== 'undefined'; }
      catch { return false; }
    }, null, { timeout: 45000 });
    await page.waitForTimeout(1000);

    const mobile = await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      viewport: window.innerWidth,
      touchControls: getComputedStyle(document.getElementById('touchControls')).display !== 'none',
      toolbar: getComputedStyle(document.getElementById('mobileToolbar')).display !== 'none',
      minimap: !!document.getElementById('miniMap'),
      minimapLeft: getComputedStyle(document.getElementById('miniMap')).left,
      minimapRight: getComputedStyle(document.getElementById('miniMap')).right,
      pixelRatio: activePixelRatio
    }));
    assert.equal(mobile.width, 390, 'Horizontales Overflow im Smartphone-Layout');
    assert.ok(mobile.touchControls, 'Touch-Steuerung ist nicht sichtbar');
    assert.ok(mobile.toolbar, 'Mobile Menüleiste fehlt');
    assert.ok(mobile.minimap, 'Minikarte fehlt');
    assert.ok(await page.locator('#islandEventHud').count(), 'Event-HUD fehlt auf Mobile');
    assert.equal(await page.locator('.social-ai-label').count(), 3, 'KI-Bewohner fehlen auf Mobile');
    assert.notEqual(mobile.minimapLeft, 'auto', 'Mobile Minikarte ist nicht links positioniert');
    assert.ok(parseFloat(mobile.minimapLeft) < 20, 'Mobile Minikarte liegt nicht am linken Rand');

    const classesBefore = await page.evaluate(() => document.body.className);
    await page.locator('#mobileGameToggle').click();
    const classesOpen = await page.evaluate(() => document.body.className);
    assert.notEqual(classesOpen, classesBefore, 'Mobiles Spielemenü reagiert nicht');
    await page.locator('#mobileGameToggle').click();

    const stick = await page.locator('#moveStick').boundingBox();
    assert.ok(stick, 'Bewegungsstick fehlt');
    const cameraBefore = await page.evaluate(() => ({ x: camera.position.x, z: camera.position.z }));
    const cx = stick.x + stick.width / 2;
    const cy = stick.y + stick.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 28, cy - 18, { steps: 4 });
    await page.waitForTimeout(550);
    await page.mouse.up();
    const cameraAfter = await page.evaluate(() => ({ x: camera.position.x, z: camera.position.z }));
    assert.ok(Math.hypot(cameraAfter.x-cameraBefore.x,cameraAfter.z-cameraBefore.z)>0.02,
      'Virtueller Bewegungsstick bewegt die Kamera nicht');

    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('PASS Browser 2/2 – Mobile: Layout, Touch-Controls, Menü, Kamera-Bewegung und Minikarte');
    await context.close();
  }
} finally {
  await browser.close();
}
console.log('Beide vollständigen Browserläufe abgeschlossen.');
