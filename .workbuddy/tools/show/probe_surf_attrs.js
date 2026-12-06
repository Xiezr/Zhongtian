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
  await p.evaluate(function () { var M = GAME.map3d; M.surfaceMode(true); var c = GAME.state.cities[0]; M.teleportTo(c.ci); });
  await p.waitForTimeout(1500);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, scene = M._globe.parent, out = {};
    var def = M.surfDef && M.surfDef(); out.tint = def && def.tint;
    function sample(objName) {
      var o = scene.getObjectByName(objName); if (!o) return null;
      var ca = o.geometry && o.geometry.attributes && o.geometry.attributes.color;
      if (!ca) return 'no-color';
      var n = ca.count, idx = [0, (n / 3) | 0, (2 * n / 3) | 0, n - 1], arr = [];
      idx.forEach(function (i) { arr.push([+ca.getX(i).toFixed(3), +ca.getY(i).toFixed(3), +ca.getZ(i).toFixed(3)]); });
      var m = o.material; out[objName + '_mat'] = { color: m.color && m.color.getHexString(), map: !!m.map, vc: !!m.vertexColors };
      return arr;
    }
    out.terrain = sample('surfTerrain');
    out.plate = sample('surfPlate');
    var sr = M._sr || null;
    out.sr = sr ? Object.keys(sr) : null;
    return out;
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
