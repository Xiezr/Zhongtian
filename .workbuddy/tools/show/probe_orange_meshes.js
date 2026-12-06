'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'OR', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); GAME.map3d.surfaceMode(true); });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, scene = M._globe && M._globe.parent;
    if (!scene) return { err: 'no scene' };
    var out = [], seen = {};
    scene.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      for (var mi = 0; mi < mats.length; mi++) {
        var c = mats[mi] && mats[mi].color; if (!c) continue;
        var r0 = c.r, g0 = c.g, b0 = c.b;
        if (!(r0 > 0.45 && r0 > g0 * 1.35 && b0 < 0.35)) continue;
        var wp = new THREE.Vector3(); o.getWorldPosition(wp);
        var ci = -1; try { ci = GAME.sphere.nearestCell([wp.x, wp.y, wp.z]); } catch (e) { }
        var key = (o.name || o.type) + ':' + (o.parent && o.parent.name || '') + ':' + (mats[mi].type || '');
        if (seen[key]) continue; seen[key] = 1;
        out.push({ name: o.name, parent: o.parent && o.parent.name, mat: mats[mi].type,
          color: [ +r0.toFixed(2), +g0.toFixed(2), +b0.toFixed(2) ],
          pos: [ +wp.x.toFixed(1), +wp.y.toFixed(1), +wp.z.toFixed(1) ], ci: ci,
          water: !!(GAME.sphere.waterAt && GAME.sphere.waterAt(ci)) });
      }
    });
    return { count: out.length, items: out.slice(0, 20) };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
