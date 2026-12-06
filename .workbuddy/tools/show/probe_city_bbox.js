'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () {
    GAME.newGame({ name: 'X', cityName: '灰岗', region: '碎垣', mapSeed: 20260926, portraitSeed: 8 });
    if (!GAME.state.map.grid) GAME.map.generate();
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () { var M = GAME.map3d, c = GAME.state.cities[0]; M.surfaceMode(true); M.teleportTo(c.ci); });
  await p.waitForTimeout(1500);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, scene = M._globe.parent, g = scene.getObjectByName('city3d');
    var base = g.children[0];
    var plate = base.getObjectByName('cityPlate');
    base.updateMatrixWorld(true);
    var bb = new THREE.Box3().setFromObject(plate);
    var out = { plateWorld: plate.getWorldPosition(new THREE.Vector3()).toArray().map(function(x){return +x.toFixed(2)}),
      plateScale: plate.getWorldScale(new THREE.Vector3()).toArray().map(function(x){return +x.toFixed(2)}),
      plateQuat: plate.getWorldQuaternion(new THREE.Quaternion()).toArray().map(function(x){return +x.toFixed(3)}),
      bbSize: bb.getSize(new THREE.Vector3()).toArray().map(function(x){return +x.toFixed(2)}),
      baseChildren: base.children.length };
    var big = [];
    base.children.forEach(function (c, i) {
      var b3 = new THREE.Box3().setFromObject(c), sz = b3.getSize(new THREE.Vector3());
      var mx = Math.max(sz.x, sz.y, sz.z);
      if (mx > 4) big.push({ i: i, nm: c.name || c.type, sz: sz.toArray().map(function(x){return +x.toFixed(1)}) });
    });
    out.big = big;
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
