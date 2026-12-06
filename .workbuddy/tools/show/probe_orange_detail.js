'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'OD', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); GAME.map3d.surfaceMode(true); });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, scene = M._globe.parent, found = null;
    scene.traverse(function (o) { if (found || !o.isMesh || !o.material || !o.material.color) return; var c = o.material.color; if (c.r > 0.95 && Math.abs(c.g - 0.48) < 0.04 && c.b < 0.1) found = o; });
    if (!found) return { err: 'not found' };
    var mat = found.material, g = found.geometry;
    var kids = scene.children.map(function (o) { return { name: o.name, type: o.type, n: o.children ? o.children.length : 0, pos: o.position.toArray().map(function (x) { return +x.toFixed(1); }) }; });
    return { pos: found.position.toArray(), visible: found.visible, renderOrder: found.renderOrder,
      mat: { type: mat.type, color: mat.color.getHexString(), transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite, side: mat.side, emissive: mat.emissive && mat.emissive.getHexString() },
      geo: { type: g && g.type, params: g && g.parameters }, userData: found.userData,
      sceneKids: kids.slice(0, 40) };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
