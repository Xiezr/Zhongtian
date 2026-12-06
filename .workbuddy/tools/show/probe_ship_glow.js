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
  await p.evaluate(function () { GAME.newGame({ name: 'SG', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  var dock = await p.evaluate(function () { var M = GAME.map3d, f = M._fly; return { phase: f.phase, active: !!f.active, mesh: M._shipMesh && M._shipMesh.visible, eng: M._shipEngine && M._shipEngine.visible }; });
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase='boarded'; f.active=true; f.pos=[0,M.R+60,0]; f.head=[0,0,1]; f.up=[0,1,0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  var fly = await p.evaluate(function () { var M = GAME.map3d; return { phase: M._fly.phase, active: !!M._fly.active, mesh: M._shipMesh && M._shipMesh.visible, eng: M._shipEngine && M._shipEngine.visible }; });
  /* 找一处水边，把船重停到水面 */
  var water = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.sphere, st = GAME.state; SP.ensureWater();
    var ciW = null; for (var k in (SP.ensureWater() || {})) { ciW = +k; break; }
    var d = SP.cells[ciW].dir;
    st._avatar = { dir: [d[0], d[1], d[2]], h: 0, yaw: 0, v: [0, 0, 0], ci: ciW }; st._standCi = ciW;
    M._fly.phase = 'dock'; M._fly.active = false; M._fly.pos = null;
    M.surfaceMode(true);
    return { ciW: ciW };
  });
  await p.waitForTimeout(1200);
  var park = await p.evaluate(function () {
    var M = GAME.map3d, f = M._fly; if (!f.pos) return { pos: null };
    var L = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    var d = [f.pos[0]/L, f.pos[1]/L, f.pos[2]/L];
    var ci = GAME.sphere.nearestCell(d); var w = GAME.sphere.waterAt(ci); var c = GAME.sphere.cells[ci];
    var wl = w ? (+w.lvl||0)*M.HSC : ((c && c.type==='lake' && (+c.e||0)<=0.002) ? (M.WATERLEVEL||0.038)*M.HSC : 0);
    return { r: +L.toFixed(1), waterH: +wl.toFixed(1), ground: +(M._groundAtUnit(d)||0).toFixed(1), eng: M._shipEngine && M._shipEngine.visible, water: !!w };
  });
  console.log('DOCK ' + JSON.stringify(dock));
  console.log('FLY ' + JSON.stringify(fly));
  console.log('PARK ' + JSON.stringify(park));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
