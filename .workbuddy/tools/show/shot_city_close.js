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
  await p.evaluate(function () {
    GAME.newGame({ name: 'X', cityName: '灰岗', region: '碎垣', mapSeed: 20260926, portraitSeed: 8 });
    if (!GAME.state.map.grid) GAME.map.generate();
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () {
    var M = GAME.map3d, city = GAME.state.cities[0];
    M.surfaceMode(true); M.teleportTo(city.ci);
    window.__hide = setInterval(function () {
      try { if (M._surfScat && M._surfScat.meshes) M._surfScat.meshes.forEach(function (m) { m.visible = false; }); } catch (e) { }
      try { (M._towns || []).forEach(function (o) { o.visible = false; }); } catch (e) { }
    }, 60);
  });
  await p.waitForTimeout(1500);
  await p.evaluate(function () {
    var M = GAME.map3d, pp = M.playerPose();
    M.AGL_SURF = 0; M.surfaceMode(false);
    M.lookAtDir(pp.dir); M.camO.dist = M.R + 22;
    M._zoomTarget = 22; M._surfExitHold = 1;
  });
  await p.waitForTimeout(1800);
  var st = await p.evaluate(function () { var M = GAME.map3d; return { surf: !!M._surf, dist: +M.camO.dist.toFixed(1), hold: M._surfExitHold }; });
  console.log('ST ' + JSON.stringify(st));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-city-close.png' });
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
