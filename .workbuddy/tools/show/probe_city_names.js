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
  await p.evaluate(function () {
    var M = GAME.map3d, city = GAME.state.cities[0];
    M.surfaceMode(true); M.teleportTo(city.ci);
    window.__hide = setInterval(function () {
      try { if (M._surfScat && M._surfScat.meshes) M._surfScat.meshes.forEach(function (m) { m.visible = false; }); } catch (e) { }
      try { (M._towns || []).forEach(function (o) { o.visible = false; }); } catch (e) { }
    }, 60);
  });
  await p.waitForTimeout(1600);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, scene = M._globe.parent, out = [];
    scene.traverse(function (o) {
      if (!o.isMesh && !o.isInstancedMesh) return;
      var n = o.name || (o.parent && o.parent.name) || o.type;
      if (o.isInstancedMesh) { out.push({ k: 'inst', n: n, count: o.count }); return; }
      out.push({ k: 'mesh', n: n, geo: o.geometry && o.geometry.type, mat: o.material && o.material.type, color: o.material && o.material.color ? o.material.color.getHexString() : null });
    });
    var g = scene.getObjectByName('city3d');
    var base = g && g.children[0];
    var kids = base ? base.children.map(function (c) { return { nm: c.name || c.type, ch: c.children.length, pos: [c.position.x.toFixed(1), c.position.y.toFixed(1), c.position.z.toFixed(1)] }; }) : [];
    return { total: out.length, inst: out.filter(function (x) { return x.k === 'inst'; }), kidsFirst: kids.slice(0, 8), kidsLast: kids.slice(-6) };
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
