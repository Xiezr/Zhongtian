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
  await p.evaluate(function () { GAME.newGame({ name: 'S', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () {
    var M = GAME.map3d, c = GAME.state.cities[0];
    M.surfaceMode(true); M.teleportTo(c.ci); M._surfCamAnchor = null;
  });
  await p.waitForTimeout(2800);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p1-slice-street.png' });
  async function orbit(dist, name) {
    await p.evaluate(function (dd) {
      var M = GAME.map3d, pp = M.playerPose();
      M.surfaceMode(false);
      if (pp && pp.dir) M.lookAtDir(pp.dir);
      M.camO.dist = M.R + dd; M._surfExitHold = 1;
    }, dist);
    await p.waitForTimeout(1800);
    await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/' + name });
  }
  await orbit(35, 'p1-slice-200m.png');
  await orbit(400, 'p1-slice-high.png');
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
