'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () {
    GAME.newGame({ name: 'X', cityName: '灰岗', region: '碎垣', mapSeed: 20260926, portraitSeed: 8 });
    if (!GAME.state.map.grid) GAME.map.generate();
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1000);
  await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.mapSphere;
    var d = M.gridCellDir(24, 54);
    M.surfaceMode(true);
    var ci = SP.nearestCell ? SP.nearestCell(d) : -1;
    if (ci >= 0) M.teleportTo(ci);
  });
  await p.waitForTimeout(2500);
  await p.mouse.move(10, 880);
  await p.waitForTimeout(300);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-slope-nohover.png' });
  var r = await p.evaluate(function () {
    var M = GAME.map3d, cam = M._cam, scene = M._globe.parent;
    var rc = new THREE.Raycaster();
    var out = [];
    [[0.39, -0.24], [0.25, -0.18], [0.45, -0.3], [0.1, -0.35]].forEach(function (nd) {
      rc.setFromCamera(new THREE.Vector2(nd[0], nd[1]), cam);
      var all = rc.intersectObjects(scene.children, true);
      var hits = all.filter(function (h) { return h.object.isMesh || h.object.isInstancedMesh; }).slice(0, 5).map(function (h) {
        var o = h.object, chain = [];
        for (var q = o; q && chain.length < 5; q = q.parent) chain.push(q.name || q.type);
        return { obj: o.name || o.type, chain: chain.join('<'), mat: o.material && o.material.type, color: o.material && o.material.color ? o.material.color.getHexString() : null, d: +h.distance.toFixed(1) };
      });
      out.push({ nd: nd, hits: hits });
    });
    return out;
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
