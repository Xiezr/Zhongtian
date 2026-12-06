'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'W', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () { var M = GAME.map3d; M.surfaceMode(true); M.teleportTo(92); });
  await p.waitForTimeout(2500);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.mapSphere, scene = M._globe.parent, root = scene.getObjectByName('surfaceLayer');
    var names = root ? root.children.map(function (o) { return o.name + (o.geometry && o.geometry.attributes.position ? ':' + o.geometry.attributes.position.count : ''); }) : null;
    var wm = root && root.getObjectByName('surfWater');
    var w = SP.waterAt ? SP.waterAt(92) : null;
    var col = M.cellColorOf ? M.cellColorOf(92) : null;
    var inList = null;
    if (M._surfScat) { }
    var wminfo = null;
    if (wm) {
      wm.geometry.computeBoundingBox();
      var bb = wm.geometry.boundingBox;
      var cc = bb.getCenter(new THREE.Vector3());
      var cam = M._cam;
      wminfo = { n: wm.geometry.attributes.position.count, vis: wm.visible,
        center: cc.toArray().map(function (x) { return +x.toFixed(1); }),
        size: bb.getSize(new THREE.Vector3()).toArray().map(function (x) { return +x.toFixed(2); }),
        camDist: cam ? +cam.position.distanceTo(cc).toFixed(1) : null,
        playerDir: M.playerPose() ? M.playerPose().dir.map(function (x) { return +x.toFixed(3); }) : null,
        cell92: SP.cells[92] ? { dir: SP.cells[92].dir.map(function (x) { return +x.toFixed(3); }), rimN: SP.cells[92].rim ? SP.cells[92].rim.length : 0 } : null };
    }
    return { stats: SP.waterStats ? SP.waterStats() : null, w92: w, col92: col, waterMesh: wminfo, layers: names };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
