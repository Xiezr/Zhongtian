'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME');
  await p.evaluate(function () { GAME.newGame({ name: 'WE', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  var r = await p.evaluate(function () {
    var SP = GAME.sphere, st = GAME.state; SP.ensureWater();
    function isWater(ci) {
      var c = SP.cells[ci]; if (!c) return false;
      var w = SP.waterAt(ci);
      var sea = c.type === 'lake' && (+c.e || 0) <= 0.002;
      return !!(w || sea);
    }
    function scan(name, list) {
      var hit = [];
      for (var i = 0; i < list.length; i++) { var ci = list[i]; if (ci == null) continue; if (isWater(ci | 0)) hit.push(ci | 0); }
      return { name: name, water: hit.length, sample: hit.slice(0, 8) };
    }
    var cities = (st.cities || []).map(function (c) { return c.ci; });
    var villages = Object.keys(st.villages || {}).map(function (k) { return +k; });
    var camps = GAME.camp && GAME.camp.found ? Object.keys(GAME.camp.found() || {}).map(function (k) { return +k; }) : [];
    var plants = (GAME.resource && GAME.resource.plantsOf) ? (GAME.resource.plantsOf(null, st.mapPlanetId) || []).map(function (e) { return e.ci; }) : [];
    var marks = (GAME.worldmark && GAME.worldmark.openPoints) ? (GAME.worldmark.openPoints() || []).map(function (e) { return e.ci; }) : [];
    return { cities: scan('cities', cities), villages: scan('villages', villages), camps: scan('camps', camps),
      plants: scan('plants', plants), marks: scan('marks', marks), water: SP.waterStats() };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
