/* P2 地形/植被废土化验收：站在野地平地拍近景（不遮树草）。
 * 用法：node .workbuddy/tools/show/shot_terrain_p2.js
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
  var r = await p.evaluate(function () {
    var M = GAME.map3d;
    M.surfaceMode(true);
    var cells = M._collider && M._collider.cells, ci = -1;
    for (var i = 0; i < (cells || []).length; i += 3) {
      var c = cells[i];
      if (c && c.type === 'plain' && M.teleportTo(i)) { ci = i; break; }
    }
    return { ci: ci, kind: M.surfKind && M.surfKind() };
  });
  console.log('INFO ' + JSON.stringify(r));
  await p.waitForTimeout(2600);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-terrain.png' });
  /* 再看一眼城（同一套地形色下的城郊） */
  await p.evaluate(function () { var M = GAME.map3d, c = GAME.state.cities[0]; if (c) { M.teleportTo(c.ci); M._surfCamAnchor = null; } });
  await p.waitForTimeout(2200);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-city-after-terrain.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
