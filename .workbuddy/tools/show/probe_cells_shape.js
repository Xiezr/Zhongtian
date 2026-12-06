'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  var r = await p.evaluate(function () {
    var st = GAME.newGame({ name: 'X', cityName: '灰岗', region: '碎垣', mapSeed: 20260926, portraitSeed: 8 });
    var c = st.cities[0];
    return {
      keys: Object.keys(c),
      col: c.col, row: c.row, cells: (c.cells || []).slice(0, 6),
      cellsLen: (c.cells || []).length,
      cellKeys: Object.keys((c.cells || [])[0] || {})
    };
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
