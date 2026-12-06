'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'C', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); });
  var r = await p.evaluate(function () {
    var SP = GAME.sphere; SP.ensureWater();
    var cities = (GAME.state.cities || []);
    var out = cities.map(function (c) {
      var cell = SP.cells[c.ci];
      var w = SP.waterAt(c.ci);
      var g = cell && GAME.map3d.gridCellOf(cell.dir);
      var n = 0;
      if (g) for (var di = -2; di <= 2; di++) for (var dj = -2; dj <= 2; dj++) {
        var d = null; try { d = GAME.map3d.gridDirOf ? GAME.map3d.gridDirOf(g.i + di, g.j + dj) : null; } catch (e) { }
        if (!d) continue;
        var ci = SP.nearestCell([d.x, d.y, d.z]); if (ci >= 0 && SP.waterAt(ci)) n++;
      }
      return { name: c.name, ci: c.ci, type: cell && cell.type, e: cell && +cell.e.toFixed(3), water: w && w.kind, padWater: n };
    });
    return { islands: (SP.islands || []).length, stats: SP.waterStats(), cities: out };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
