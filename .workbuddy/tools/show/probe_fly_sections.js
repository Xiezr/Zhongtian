'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'S', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  await p.evaluate(function () {
    var M = GAME.map3d, ui = GAME.ui; window.__sec = [];
    function wrap(obj, key, name) {
      var o = obj[key]; if (typeof o !== 'function') return;
      obj[key] = function () { var t = performance.now(); var r = o.apply(this, arguments); var d = performance.now() - t; if (d > 20) window.__sec.push({ n: name, d: +d.toFixed(0) }); return r; };
    }
    wrap(ui, 'renderMapCanvas', 'renderMapCanvas');
    wrap(ui, 'renderFlyHud', 'renderFlyHud');
    wrap(ui, 'renderMinimap', 'renderMinimap');
    wrap(ui, 'syncWonderArrow', 'syncWonderArrow');
    wrap(M, 'render', 'M.render');
    if (M._renderer) wrap(M._renderer, 'render', 'R3.render');
    M._skyTexTick && (M._skyTexTick = (function (o) { return function () { var t = performance.now(); var r = o.apply(this, arguments); var d = performance.now() - t; if (d > 20) window.__sec.push({ n: 'skyTex', d: +d.toFixed(0) }); return r; }; })(M._skyTexTick));
    var f = M._fly; f.phase = 'boarded'; f.active = true; f.pos = [0, M.R + 30, 0]; f.head = [0, 0, 1]; f.up = [0, 1, 0]; M.flyLaunch();
  });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  await p.evaluate(function () { GAME._flyKeys = { q: true, w: true }; });
  await p.waitForTimeout(4000);
  var sec = await p.evaluate(function () { GAME._flyKeys = {}; return window.__sec; });
  sec.sort(function (a, b) { return b.d - a.d; });
  console.log(JSON.stringify(sec.slice(0, 14)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
