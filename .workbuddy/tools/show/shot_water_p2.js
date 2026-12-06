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
  await p.evaluate(function () { GAME.newGame({ name: 'W', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.mapSphere;
    var st = SP.waterStats ? SP.waterStats() : null;
    var w = SP.ensureWater ? SP.ensureWater() : {};
    var lake = -1, river = -1, k;
    /* BFS 找最大湖簇；河取第一条 */
    var seen = {}, best = [];
    for (k in w) {
      if (w[k].kind !== 'lake' || seen[k]) continue;
      var q = [+k], head = 0; seen[k] = 1;
      while (head < q.length) {
        var c0 = q[head++], an = SP.adj[c0] || [];
        for (var ai = 0; ai < an.length; ai++) {
          var nb = an[ai];
          if (!seen[nb] && w[nb] && w[nb].kind === 'lake') { seen[nb] = 1; q.push(nb); }
        }
      }
      if (q.length > best.length) best = q;
    }
    if (best.length) lake = best[0];
    for (k in w) { if (w[k].kind === 'river') { river = +k; break; } }
    var ci = lake >= 0 ? lake : river;
    if (ci >= 0) { M.surfaceMode(true); M.teleportTo(ci); M._surfCamAnchor = null; }
    return { stats: st, lake: lake, river: river, ci: ci, lakeCells: best.length };    return { stats: st, lake: lake, river: river, ci: ci };
  });
  console.log('INFO ' + JSON.stringify(r));
  await p.evaluate(function () { var M = GAME.map3d; M._surfCamAnchor = null; });
  await p.waitForTimeout(3200);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-lake.png' });
  /* 轨道俯视看湖面范围 */
  await p.evaluate(function (ci) {
    var M = GAME.map3d, d = GAME.mapSphere.cells[ci].dir;
    M.surfaceMode(false); M.lookAtDir(d); M.camO.dist = M.R + 45; M._surfExitHold = 1;
  }, r.lake);
  await p.waitForTimeout(2200);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-lake-orbit.png' });
  await p.evaluate(function (ci) { var M = GAME.map3d; M.surfaceMode(true); M.teleportTo(ci); M._surfCamAnchor = null; }, r.lake);
  if (r.river >= 0) {
    await p.evaluate(function (ci) { var M = GAME.map3d; M.surfaceMode(true); M.teleportTo(ci); M._surfCamAnchor = null; }, r.river);
    await p.waitForTimeout(2400);
    await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-river.png' });
  }
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
