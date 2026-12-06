'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'I', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  var info = await p.evaluate(function () {
    var SP = GAME.sphere; SP.ensureWater();
    return { islands: (SP.islands || []).length, water: SP.waterStats(), sample: (SP.islands || []).slice(0, 3).map(function (a) { return { dir: a.dir, ang: a.ang, lvl: a.lvl, h: a.h, n: (a.cells || []).length }; }) };
  });
  console.log('INFO ' + JSON.stringify(info));
  await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.sphere; SP.ensureWater();
    var a = (SP.islands || [])[0];
    if (!a) return;
    var d = a.dir.slice();
    var gh = M._groundAtUnit ? (M._groundAtUnit(d) || 0) : 0;
    M.setPlayerPose({ dir: d, h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M.surfaceMode(true); M._surfCamDist = 13; M.SURF_CAM_EL = 0.5;
  });
  await p.waitForTimeout(2800);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/island-1.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
