'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'MM', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); GAME.map3d.surfaceMode(true); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  var r = await p.evaluate(function () {
    var el = document.getElementById('map-minimap');
    var texts = el ? Array.prototype.map.call(el.querySelectorAll('text'), function (t) { return t.textContent; }) : [];
    return { range: GAME.map3d._mmData && GAME.map3d._mmData.range, blips: (GAME.map3d._mmData && GAME.map3d._mmData.blips || []).length,
      texts: texts, display: el && getComputedStyle(el).display };
  });
  console.log(JSON.stringify(r));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/minimap-labels.png', clip: { x: 0, y: 30, width: 320, height: 260 } });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
