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
  await p.evaluate(function () { GAME.newGame({ name: 'O2', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  var info = await p.evaluate(function () {
    var SP = GAME.sphere, M = GAME.map3d; SP.ensureWater();
    var a = (SP.islands || []).filter(function (x) { return x.ocean; })[0];
    var ci = a.cells[0];
    M.setPlayerPose({ dir: a.dir.slice(), h: 0, yaw: 0, v: [0,0,0], ci: ci });
    M._surf = true; M._surfAnchor = a.dir.slice();
    try { M.rebuildSurf(a.dir); } catch (eR) { }
    M.surfaceMode(true); M._surfCamDist = 20; M.SURF_CAM_EL = 0.5;
    return { ci: ci, cells: a.cells.length, dir: a.dir, pp: M.playerPose && M.playerPose().dir, anchor: M._surfAnchor };
  });
  console.log('INFO ' + JSON.stringify(info));
  await p.waitForTimeout(3500);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/ocean-island-2.png' });
  /* 高空看岛 */
  await p.evaluate(function () { var M = GAME.map3d; M.surfaceMode(false); M.camO.dist = M.R + 120; });
  await p.waitForTimeout(1600);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/ocean-island-high.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
