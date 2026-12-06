'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'T', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  var r = await p.evaluate(function () {
    var SP = GAME.sphere, cells = SP.cells, R = GAME.map3d.R, HSC = 26;
    var c0 = cells[0]; var keys = Object.keys(c0 || {});
    var byIJ = {};
    for (var i = 0; i < cells.length; i++) { var c = cells[i]; if (c && c.x != null && c.y != null) byIJ[c.x + ',' + c.y] = i; }
    function eOf(i) { var c = cells[i]; return (c && isFinite(c.e)) ? c.e : 0; }
    var out = [];
    for (var k = 32; k < cells.length - 32; k++) {
      var c = cells[k]; if (!c || c.x == null) continue;
      var e = eOf(k);
      var ns = [byIJ[(c.x + 1) + ',' + c.y], byIJ[(c.x - 1) + ',' + c.y], byIJ[c.x + ',' + (c.y + 1)], byIJ[c.x + ',' + (c.y - 1)]];
      var es = ns.filter(function (x) { return x != null; }).map(eOf);
      if (es.length < 3) continue;
      var avg = es.reduce(function (a, b) { return a + b; }, 0) / es.length;
      var d = e - avg;
      if (d > 0.08) out.push({ ci: k, i: c.x, j: c.y, type: c.type, lv: c.level, e: +e.toFixed(3), avg: +avg.toFixed(3), d: +d.toFixed(3), hM: +(e * HSC).toFixed(1) });
    }
    out.sort(function (a, b) { return b.d - a.d; });
    return { keys: keys, maxD: out.length, top: out.slice(0, 10), water: SP.waterStats ? SP.waterStats() : null };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
