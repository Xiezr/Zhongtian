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
    var M = GAME.map3d, out = { meshes: [] };
    (M._surfScat && M._surfScat.meshes || []).forEach(function (im) {
      var o = { name: im.name, count: im.count, vc: !!(im.material && im.material.vertexColors), mat: im.material && im.material.color ? im.material.color.getHexString() : null };
      if (im.instanceColor) {
        var c = [];
        for (var i = 0; i < Math.min(3, im.count); i++) c.push([+im.instanceColor.getX(i).toFixed(2), +im.instanceColor.getY(i).toFixed(2), +im.instanceColor.getZ(i).toFixed(2)]);
        o.instColor = c;
      }
      out.meshes.push(o);
    });
    return out;
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
