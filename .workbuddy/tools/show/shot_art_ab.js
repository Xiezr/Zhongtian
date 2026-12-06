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
  await p.evaluate(function () { GAME.newGame({ name: 'A', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () {
    var M = GAME.map3d, c = GAME.state.cities[0];
    M.surfaceMode(true); M.teleportTo(c.ci); M._surfCamAnchor = null;
  });
  await p.waitForTimeout(2600);
  async function shot(name) {
    await p.evaluate(function () { var M = GAME.map3d; M._surfCamAnchor = null; });
    await p.waitForTimeout(700);
    await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/' + name });
  }
  /* 地面固定机位：linear / aces 三档曝光 */
  await p.evaluate(function () { GAME.map3d.setArtPipeline('linear'); });
  await shot('p1-ab-ground-linear.png');
  for (var ex of [0.6, 0.8, 1.0]) {
    await p.evaluate(function (e) { GAME.map3d.setArtPipeline('aces', e); }, ex);
    await shot('p1-ab-ground-aces-' + String(ex).replace('.', '') + '.png');
  }
  /* 200m 切片俯视：linear / aces */
  async function orbitShot(name) {
    await p.evaluate(function () {
      var M = GAME.map3d, pp = M.playerPose();
      M.surfaceMode(false);
      if (pp && pp.dir) M.lookAtDir(pp.dir);
      M.camO.dist = M.R + 120; M._surfExitHold = 1;
    });
    await p.waitForTimeout(1800);
    await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/' + name });
  }
  await p.evaluate(function () { GAME.map3d.setArtPipeline('linear'); });
  await orbitShot('p1-slice-linear.png');
  await p.evaluate(function () { GAME.map3d.setArtPipeline('aces', 0.8); });
  await orbitShot('p1-slice-aces.png');
  await p.evaluate(function () { GAME.map3d.setArtPipeline('linear'); });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
