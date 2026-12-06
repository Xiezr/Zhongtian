/* P2 反馈验收：陡坡整平不再出 10m 土柱 + 散件多样性。
 * 用法：node .workbuddy/tools/show/shot_slope_p2.js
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
    var M = GAME.map3d, SP = GAME.mapSphere;
    function hAt(i, j) {
      var d = M.gridCellDir(i, j); if (!d) return null;
      try { return M.surfTopAt(d); } catch (e) { return null; }
    }
    /* 找一处 5×5 高差最大的坡（模拟落位整平的整地范围） */
    var best = null;
    for (var i2 = -60; i2 <= 60; i2 += 3) {
      for (var j2 = -60; j2 <= 60; j2 += 3) {
        var mn = 1e9, mx = -1e9, ok = true;
        for (var di = -2; di <= 2; di++) for (var dj = -2; dj <= 2; dj++) {
          var h = hAt(i2 + di, j2 + dj);
          if (h == null) { ok = false; break; }
          if (h < mn) mn = h; if (h > mx) mx = h;
        }
        if (!ok) continue;
        var rg = mx - mn;
        if (!best || rg > best.rg) best = { i: i2, j: j2, rg: rg };
      }
    }
    if (!best) return { err: 'no slope' };
    var lv = M.autoLevelAround(best.i, best.j, M.SURF_LEVEL_R || 2);
    var d = M.gridCellDir(best.i, best.j);
    var ci = SP.nearestCell ? SP.nearestCell(d) : -1;
    M.surfaceMode(true);
    if (ci >= 0) M.teleportTo(ci);
    return { slope: best, lv: lv, ci: ci };
  });
  console.log('INFO ' + JSON.stringify(r));
  await p.waitForTimeout(3200);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-slope-level.png' });

  /* 散件多样性：站到山地 */
  await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.mapSphere, ci = -1;
    for (var i = 0; i < SP.cells.length; i += 9) {
      var c = SP.cells[i]; if (c && c.type === 'hill') { ci = i; break; }
    }
    if (ci >= 0) M.teleportTo(ci);
    M._surfCamAnchor = null;
  });
  await p.waitForTimeout(2600);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-hill-scatter.png' });
  var st = await p.evaluate(function () {
    var M = GAME.map3d, out = {};
    (M._surfScat && M._surfScat.meshes || []).forEach(function (im) { out[im.name] = im.count; });
    return out;
  });
  console.log('SCAT ' + JSON.stringify(st));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
