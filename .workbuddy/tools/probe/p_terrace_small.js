'use strict';
/* 小高差单格台地：验证“裸露层”在生成层被斜接掉（不是改色）。
   用法：node .workbuddy/tools/probe/p_terrace_small.js */
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () {
    GAME.newGame({ name: 'Terrace', cityName: '灰岗', region: '碎垣', mapSeed: 20260926, portraitSeed: 8 });
    if (!GAME.state.map.grid) GAME.map.generate();
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);

  var found = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.mapSphere;
    function hAt(i, j) {
      var d = M.gridCellDir(i, j); if (!d) return null;
      try { return M.surfTopAt(d); } catch (e) { return null; }
    }
    /* 找一块“缓坡单格”：中心与四邻最大高差 0.25~0.8m */
    var best = null;
    for (var i2 = -80; i2 <= 80; i2 += 2) {
      for (var j2 = -80; j2 <= 80; j2 += 2) {
        var h0 = hAt(i2, j2); if (h0 == null) continue;
        var mx = 0;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (q) {
          var h = hAt(i2 + q[0], j2 + q[1]); if (h != null) mx = Math.max(mx, Math.abs(h - h0));
        });
        if (mx >= 0.25 && mx <= 0.8 && (!best || mx > best.d)) best = { i: i2, j: j2, d: mx, h: h0 };
      }
    }
    if (!best) return { err: 'no gentle slope' };
    var d = M.gridCellDir(best.i, best.j);
    var ci = SP.nearestCell ? SP.nearestCell(d) : -1;
    M.surfaceMode(true);
    if (ci >= 0) M.teleportTo(ci);
    return { cell: best, ci: ci };
  });
  console.log('INFO ' + JSON.stringify(found));
  await p.waitForTimeout(1800);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/terrace-small-before.png' });

  var painted = await p.evaluate(function (c) {
    var M = GAME.map3d;
    var r = M.autoLevelAround(c.i, c.j, 0);   /* radius 0 = 只整平这一格 */
    M._terraceDirty = true;
    return r;
  }, found.cell);
  console.log('PAINT ' + JSON.stringify(painted));
  await p.waitForTimeout(2600);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/terrace-small-after.png' });
  console.log('ERRS ' + JSON.stringify(errs));
  await b.close();
})();
