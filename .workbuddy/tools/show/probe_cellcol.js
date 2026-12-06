'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1000, height: 700 } });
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
    var M = GAME.map3d, SP = GAME.mapSphere, out = { byType: {}, samples: [] };
    var seen = {};
    for (var i = 0; i < SP.cells.length && out.samples.length < 40; i += 7) {
      var c = SP.cells[i]; if (!c || !c.type) continue;
      var col = M.cellColorOf(i); if (!col) continue;
      (out.byType[c.type] || (out.byType[c.type] = [])).push(col.map(function (x) { return Math.round(x); }));
    }
    Object.keys(out.byType).forEach(function (k) {
      var a = out.byType[k];
      out.byType[k] = a.slice(0, 4);
    });
    return out;
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
