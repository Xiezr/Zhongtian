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
  await p.evaluate(function () {
    GAME.newGame({ name: 'X', cityName: '灰岗', region: '碎垣', mapSeed: 20260926, portraitSeed: 8 });
    if (!GAME.state.map.grid) GAME.map.generate();
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () { var M = GAME.map3d, c = GAME.state.cities[0]; M.surfaceMode(true); M.teleportTo(c.ci); });
  await p.waitForTimeout(2000);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, c = GAME.state.cities[0], pp = M.playerPose();
    var D = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    var t1 = new THREE.Vector3().crossVectors(D, new THREE.Vector3(0, 1, 0)); if (t1.lengthSq() < 1e-6) t1.set(1, 0, 0); t1.normalize();
    var t2 = new THREE.Vector3().crossVectors(t1, D).normalize();
    var halfX = 17.4, halfZ = 13.4, rows = [];
    for (var gz = -2; gz <= 2; gz++) {
      var line = [];
      for (var gx = -2; gx <= 2; gx++) {
        var d = D.clone().multiplyScalar(300).addScaledVector(t1, halfX * 0.9 * gx / 2).addScaledVector(t2, halfZ * 0.9 * gz / 2).normalize();
        var rr = M.surfTopAt([d.x, d.y, d.z]);
        line.push(+rr.toFixed(2));
      }
      rows.push(line);
    }
    var flat = rows.reduce(function (a, b) { return a.concat(b); }, []);
    return { rows: rows, min: Math.min.apply(null, flat), max: Math.max.apply(null, flat), center: M.surfTopAt(pp.dir) };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
