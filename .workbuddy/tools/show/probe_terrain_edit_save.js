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
  await p.evaluate(function () { GAME.newGame({ name: 'TE', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); GAME.map3d.surfaceMode(true); });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  var pre = await p.evaluate(function () {
    var M = GAME.map3d, pp = M.playerPose(), g = M.gridCellOf(pp.dir);
    var lv = 5;
    GAME.terrain.paint(g.i, g.j, lv);
    try { M.rebuildSurf(pp.dir); } catch (e) { }
    var eNat = (M.elevNatAt ? (M.elevNatAt(pp.dir) || 0) : 0) * M.HSC;
    var top = 0; try { top = M.surfTopAt(pp.dir); } catch (e2) { }
    GAME.saveGame();
    return { ij: [g.i, g.j], lvSet: lv, levelNow: GAME.terrain.levelAt(g.i, g.j), eNat: +eNat.toFixed(2), top: +top.toFixed(2), topAboveR: +(top - M.R).toFixed(2) };
  });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  var post = await p.evaluate(function () {
    var st = GAME.loadGame(); if (!st) return { load: false };
    GAME.ui.enterGame(); GAME.ui.setView('map');
    var M = GAME.map3d, pp = M.playerPose(), g = M.gridCellOf(pp.dir);
    return { load: true, ij: [g.i, g.j], levelAfter: GAME.terrain.levelAt(g.i, g.j) };
  });
  for (var k = 0; k < 150; k++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  var top2 = await p.evaluate(function () {
    var M = GAME.map3d, pp = M.playerPose(); var t = 0; try { t = M.surfTopAt(pp.dir); } catch (e) { }
    return { top: +t.toFixed(2), aboveR: +(t - M.R).toFixed(2), lv: GAME.terrain.levelAt(M.gridCellOf(pp.dir).i, M.gridCellOf(pp.dir).j) };
  });
  console.log('PRE ' + JSON.stringify(pre));
  console.log('POST ' + JSON.stringify(post));
  console.log('TOP2 ' + JSON.stringify(top2));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/terrain-edit-save.png' });
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
