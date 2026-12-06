'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1100, height: 700 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  var pre = await p.evaluate(function () {
    GAME.newGame({ name: 'SV', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
    var c = GAME.state.cities[0];
    var ok = GAME.saveGame();
    var keys = Object.keys(localStorage);
    return { ok: ok, keys: keys, city: { name: c.name, ci: c.ci, cells: (c.cells || []).length }, gold: GAME.state.gold,
      avatar: GAME.state._avatar, ver: GAME.state.version };
  });
  await p.waitForTimeout(1200);
  /* 重载并读档 */
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  var post = await p.evaluate(function () {
    var st = GAME.loadGame();
    if (!st) return { load: false };
    GAME.ui.enterGame(); GAME.ui.setView('map');
    var c = st.cities[0];
    return { load: true, ver: st.version, city: { name: c.name, ci: c.ci, cells: (c.cells || []).length }, gold: st.gold,
      avatar: st._avatar, islandBumps: (GAME.sphere && GAME.sphere.islands || []).length };
  });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  var world = await p.evaluate(function () {
    var M = GAME.map3d, scene = M._globe && M._globe.parent;
    var cityRoot = scene && scene.getObjectByName('city3d');
    var plate = null; if (cityRoot) cityRoot.traverse(function (o) { if (o.name === 'cityPlate') plate = o; });
    return { globe: !!M._globe, city3d: !!cityRoot, cityPlate: !!plate,
      water: GAME.sphere.waterStats ? GAME.sphere.waterStats() : null,
      islands: (GAME.sphere.islands || []).length, surf: !!M._surf,
      mm: M._mmData && M._mmData.range, errs: M._renderer ? null : 'no renderer' };
  });
  console.log('PRE ' + JSON.stringify(pre));
  console.log('POST ' + JSON.stringify(post));
  console.log('WORLD ' + JSON.stringify(world));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
