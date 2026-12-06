'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1200, height: 800 } });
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
  var r = await p.evaluate(function () {
    var M = GAME.map3d, city = (GAME.state.cities || [])[0];
    var scene = M._globe && M._globe.parent;
    var out = { scene: !!scene, camDir: M.camO && M.camO.dir };
    M._surf = true; try { M.surfaceMode(true); } catch (e) { }
    M.teleportTo(city.ci);
    var base = M._tileCells && M._tileCells[city.ci];
    if (base) { var cd = M.camO.dir; out.dot = cd[0] * base.dir[0] + cd[1] * base.dir[1] + cd[2] * base.dir[2]; }
    try { M.buildCity3D(true); out.build = 'ok'; } catch (e) { out.build = 'ERR ' + (e && (e.message || e)); }
    var g = scene && scene.getObjectByName('city3d');
    out.city3d = g ? g.children.length : -1;
    if (g) {
      out.kids = g.children.map(function (c) {
        var plate = c.getObjectByName('cityPlate');
        return { name: c.name, n: c.children.length, hasPlate: !!plate, y: +c.position.y.toFixed(2) };
      });
    }
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
