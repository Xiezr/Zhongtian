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
  await p.evaluate(function () { GAME.newGame({ name: 'BP', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); GAME.map3d.surfaceMode(true); });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, scene = M._globe.parent, out = [];
    scene.traverse(function (o) {
      if (!o.isMesh && !o.isInstancedMesh) return;
      var mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      var col = null;
      for (var i = 0; i < mats.length; i++) if (mats[i] && mats[i].color) { col = mats[i].color; break; }
      if (!col) return;
      var bb = new THREE.Box3().setFromObject(o), sz = new THREE.Vector3(); bb.getSize(sz);
      var blue = (col.b > 0.22 && col.b > col.r * 1.15 && col.b > col.g * 1.05);
      if (!(sz.y > 4 || (blue && sz.y > 2))) return;
      var wp = new THREE.Vector3(); o.getWorldPosition(wp);
      out.push({ name: o.name || '', parent: o.parent && o.parent.name || '', type: o.type,
        color: col.getHexString(), size: [+sz.x.toFixed(1), +sz.y.toFixed(1), +sz.z.toFixed(1)],
        pos: [+wp.x.toFixed(1), +wp.y.toFixed(1), +wp.z.toFixed(1)], inst: !!o.isInstancedMesh, count: o.count || 0 });
    });
    out.sort(function (a, b) { return b.size[1] - a.size[1]; });
    return out.slice(0, 20);
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
