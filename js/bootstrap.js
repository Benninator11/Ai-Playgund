/*
 * AI Playground – Bootstrap
 * Checks WebGL/Three.js and loads the application scripts.
 * Files are fetched in parallel (async=false preserves execution order).
 */
(function () {
  'use strict';

  function showFatal(message) {
    var box = document.getElementById('fatal');
    if (!box) {
      window.alert(message);
      return;
    }
    box.textContent = message;
    box.style.display = 'flex';
  }

  if (typeof THREE === 'undefined') {
    showFatal('Three.js konnte nicht geladen werden. Prüfe deine Internetverbindung oder deinen Werbeblocker und lade neu.');
    return;
  }

  try {
    var compactGpu = window.matchMedia('(max-width: 700px)').matches || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    window.renderer = new THREE.WebGLRenderer({ antialias: !compactGpu, powerPreference: 'high-performance' });
  } catch (error) {
    showFatal('WebGL ist in diesem Browser nicht verfügbar.');
    return;
  }

  var files = [
    'js/01-world.js',
    'js/02-entities.js',
    'js/03-ai.js',
    'js/04-multiplayer.js',
    'js/05-controls.js',
    'js/07-social-ai.js',
    'js/06-app.js'
  ];

  files.forEach(function (src) {
    var script = document.createElement('script');
    script.src = src;
    script.async = false;
    script.onerror = function () {
      showFatal('Eine Spieldatei konnte nicht geladen werden: ' + src);
    };
    document.head.appendChild(script);
  });
})();
