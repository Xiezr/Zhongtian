/* P2 城市视觉验收：用 camTakeOver 固定 3/4 俯视机位拍自家城。
 * 用法：node .workbuddy/tools/show/shot_city_free.js [outSuffix]
 */
'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
var SUF = process.argv[2] || 'a';

(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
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

  var info = await p.evaluate(function () {
    var M = GAME.map3d, city = GAME.state.cities[0];
    M.surfaceMode(true); M.teleportTo(city.ci);
    var pp = M.playerPose(), dir = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    var hR = M.R + (M._groundAtUnit(pp.dir) || 0) + 0.4;
    var center = dir.clone().multiplyScalar(hR);
    /* 切向基 */
    var t1 = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
    if (t1.lengthSq() < 1e-6) t1.set(1, 0, 0);
    t1.normalize();
    var t2 = new THREE.Vector3().crossVectors(dir, t1).normalize();
    /* 3/4 俯视：沿 -t1 后退 42m、沿 t2 后退 10m、抬高 30m */
    M.camTakeOver = function (cam) {
      cam.position.copy(center).addScaledVector(t1, -42).addScaledVector(t2, -10).addScaledVector(dir, 30);
      cam.up.copy(dir);
      cam.lookAt(center.addScaledVector(t1, -2));
      cam.updateMatrixWorld();
    };
    try { M.buildCity3D(true); } catch (e) { }
    var scene = M._globe.parent, g = scene.getObjectByName('city3d');
    var base = g && g.children[0];
    var names = {};
    if (base) base.traverse(function (o) { names[o.name || o.type] = (names[o.name || o.type] || 0) + 1; });
    return { city: city.name, col: city.col, row: city.row, kids: base ? base.children.length : -1, names: names };
  });
  console.log('INFO ' + JSON.stringify(info));
  await p.waitForTimeout(1200);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-city-free-' + SUF + '.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
