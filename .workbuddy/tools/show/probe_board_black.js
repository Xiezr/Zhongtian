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
  await p.evaluate(function () { GAME.newGame({ name: 'BB', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); GAME.map3d.surfaceMode(true); });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1600);
  var st = function () { return p.evaluate(function () {
    var M = GAME.map3d, f = M._fly, SR = M._sr;
    var sun = M._sun || null;
    return { surf: !!M._surf, phase: f.phase, active: !!f.active, agl: f.agl, sr: !!SR, srVis: SR && SR.root && SR.root.visible,
      rootInScene: !!(SR && SR.root && SR.root.parent), sunElev: (M._sunDir ? +M._sunDir.y.toFixed(2) : null) };
  }); };
  var before = await st();
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/board-before.png' });
  /* 走到船边并登机 */
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; var d = M.playerPose().dir; f.pos = [d[0]*(M.R+6), d[1]*(M.R+6), d[2]*(M.R+6)]; f.phase='dock'; f.active=false; });
  await p.waitForTimeout(500);
  await p.keyboard.press('f');
  await p.waitForTimeout(800);
  var after = await st();
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/board-after.png' });
  await p.keyboard.press('r');
  for (var kk = 0; kk < 60; kk++) { if (await p.evaluate(function(){ return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  await p.waitForTimeout(400);
  var fly = await st();
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/board-takeoff.png' });
  console.log('FLY ' + JSON.stringify(fly));
  console.log('BEFORE ' + JSON.stringify(before));
  console.log('AFTER ' + JSON.stringify(after));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
