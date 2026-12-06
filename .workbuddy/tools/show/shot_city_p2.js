/* P2 废土城市视觉定位：俯拍自家城（城基/路砖/城墙/建筑比例）。
 * 用法：node .workbuddy/tools/show/shot_city_p2.js
 */
'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');

(async function () {
  var exe = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
  var b = await pw.chromium.launch({ executablePath: exe, headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  var errs = [];
  p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () {
    GAME.newGame({ name: 'X', cityName: '灰岗', region: '碎垣', mapSeed: 20260926, portraitSeed: 8 });
    if (!GAME.state.map.grid) GAME.map.generate();
    GAME.ui.enterGame();
    GAME.ui.setView('map');
  });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);

  var info = await p.evaluate(function () {
    var M = GAME.map3d, st = GAME.state;
    var city = (st.cities || [])[0];
    if (!city) return { err: 'no city' };
    M._surf = true; try { M.surfaceMode(true); } catch (e) { }
    M.teleportTo(city.ci);
    return {
      city: { id: city.id, name: city.name, ci: city.ci, col: city.col, row: city.row, def: city.def, level: city.level, cells: (city.cells || []).length },
      builds: (city.cells || []).map(function (c) { return c && c.build && c.build.id; }),
      plateHalfX: (((city.col || 8) * 2 * 2) / 2 + 1.4).toFixed(2),
      plateHalfZ: (((city.row || 6) * 2 * 2) / 2 + 1.4).toFixed(2),
      cityRoot: !!(M._cityRoot) || !!(GAME.map3d.scene && GAME.map3d.scene.getObjectByName('city3d')),
      children: (function () { var r = GAME.map3d.scene && GAME.map3d.scene.getObjectByName('city3d'); return r ? r.children.length : -1; })()
    };
  });
  console.log('INFO ' + JSON.stringify(info));
  await p.waitForTimeout(2500);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-city-near.png' });

  /* 拉远到地表上限，看城基/街道全貌 */
  await p.evaluate(function () {
    var M = GAME.map3d;
    M.camO.dist = M.R + 46;           /* 地表混合带内，仍走地表机位 */
    try { M._syncZoom && M._syncZoom(); } catch (e) { }
  });
  await p.waitForTimeout(2200);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-city-wide.png' });

  /* 手动高空俯拍：暂停渲染循环会损坏状态，改用轨道机位对准城 */
  await p.evaluate(function () {
    var M = GAME.map3d, st = GAME.state, city = (st.cities || [])[0];
    var d = M.gridCellDir(city.x != null ? city.y : 0, city.x != null ? city.x : 0);
    try { M.surfaceMode(false); } catch (e) { }
    if (city.ci != null && M._tileCells && M._tileCells[city.ci]) {
      var dd = M._tileCells[city.ci].dir;
      M.camO.dir = [dd[0], dd[1], dd[2]];
    }
    M.camO.dist = M.R + 80;
    try { M._syncZoom && M._syncZoom(); } catch (e) { }
  });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-city-orbit.png' });

  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  console.log('SHOT-DONE');
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
