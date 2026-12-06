'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 800, height: 600 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME');
  await p.evaluate(function () { GAME.newGame({ name: 'T', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); });
  var r = await p.evaluate(function () {
    var SP = GAME.sphere, cnt = {}, e0 = 0;
    for (var i = 0; i < SP.cells.length; i++) { var c = SP.cells[i]; if (!c) continue; cnt[c.type] = (cnt[c.type] || 0) + 1; if (+c.e <= 0.002) e0++; }
    return { cnt: cnt, e0: e0, sea: SP.seaLevel ? SP.seaLevel() : null, wl: GAME.map3d.WATERLEVEL };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
