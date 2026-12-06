'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () {
    GAME.newGame({ name: 'X', cityName: '灰岗', region: '碎垣', mapSeed: 20260926, portraitSeed: 8 });
    if (!GAME.state.map.grid) GAME.map.generate();
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1000);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, HSC = 26, unit = (GAME.TERRACE_H || 1.0);
    var site = { i: 24, j: 54 };
    if (!M.gridCellDir(site.i, site.j)) { M.surfaceMode(true); }
    var nat = [], out = { unit: unit, nat: nat };
    for (var di = -2; di <= 2; di++) {
      var row = [];
      for (var dj = -2; dj <= 2; dj++) {
        var d = M.gridCellDir(site.i + di, site.j + dj);
        var e = 0;
        try { e = Math.max(0, sphElev(d)) * HSC; } catch (x) { e = 0; }
        row.push(Math.round(e / unit));
      }
      nat.push(row);
    }
    out.call = M.autoLevelAround(site.i, site.j, M.SURF_LEVEL_R || 2);
    var tm = (GAME.state && GAME.state.terrain) || {}, painted = [];
    for (var di2 = -2; di2 <= 2; di2++) {
      var row2 = [];
      for (var dj2 = -2; dj2 <= 2; dj2++) row2.push(tm[(site.i + di2) + ',' + (site.j + dj2)] == null ? null : tm[(site.i + di2) + ',' + (site.j + dj2)]);
      painted.push(row2);
    }
    out.painted = painted;
    return out;
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
