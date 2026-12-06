'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'S', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) {
    var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); });
    if (ready) break; await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1200);
  await p.evaluate(function () { var M = GAME.map3d; M.surfaceMode(true); M._surfCamDist = 13; M.SURF_CAM_EL = 0.55; });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/surface-smooth-13m.png' });
  await p.evaluate(function () { var M = GAME.map3d; M._surfCamDist = 5; });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/surface-smooth-5m.png' });
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
