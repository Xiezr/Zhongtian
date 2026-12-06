'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'PO', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); GAME.map3d.surfaceMode(true); });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, scene = M._globe && M._globe.parent;
    var found = null;
    scene.traverse(function (o) {
      if (found || !o.isMesh || !o.material || o.material.color == null) return;
      var c = o.material.color;
      if (c.r > 0.95 && Math.abs(c.g - 0.48) < 0.04 && c.b < 0.1) found = o;
    });
    if (!found) return { err: 'not found' };
    var chain = [], o = found;
    for (var i = 0; i < 6 && o; i++) { chain.push({ name: o.name || '', type: o.type, isGroup: !!o.isGroup, children: o.children ? o.children.length : 0, pos: o.position && o.position.toArray().map(function (x) { return +x.toFixed(2); }) }); o = o.parent; }
    var g = found.parent, wp = new THREE.Vector3(); g.getWorldPosition(wp);
    var d = wp.clone().normalize();
    var gh = M._groundAtUnit ? (M._groundAtUnit([d.x, d.y, d.z]) || 0) : 0;
    var top = 0; try { top = M.surfTopAt([d.x, d.y, d.z]); } catch (e) { }
    var grid = null; try { grid = M.gridCellOf([d.x, d.y, d.z]); } catch (e2) { }
    var rec = null; try { rec = (GAME.place && GAME.place.at && grid) ? GAME.place.at(grid.i, grid.j) : null; } catch (e3) { }
    return { chain: chain, world: wp.toArray().map(function (x) { return +x.toFixed(2); }), len: +wp.length().toFixed(2),
      groundH: gh, top: top, grid: grid && { i: grid.i, j: grid.j }, rec: rec };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
