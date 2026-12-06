/* P2 城市结构验收：隐藏 buildTowns/scatter，只留 buildCity3D 俯拍。
 * 用法：node .workbuddy/tools/show/shot_city_struct.js
 */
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
    M.SURF_CAM_EL = 1.3; M._surfCamDist = 33; M._surfCamAnchor = null;
    window.__hide = setInterval(function () {
      try { if (M._surfScat && M._surfScat.meshes) M._surfScat.meshes.forEach(function (m) { m.visible = false; }); } catch (e) { }
      try { (M._towns || []).forEach(function (o) { o.visible = false; }); } catch (e) { }
    }, 60);
  });
  await p.waitForTimeout(2400);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-city-struct.png' });
  var st = await p.evaluate(function () {
    var M = GAME.map3d;
    return { el: M.SURF_CAM_EL, sd: M._surfCamDist, towns: (M._towns || []).length, surf: !!M._surf };
  });
  console.log('ST ' + JSON.stringify(st));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
