'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1200, height: 760 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'W', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase='boarded'; f.active=true; f.pos=[0,M.R+60,0]; f.head=[0,0,1]; f.up=[0,1,0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  /* 高空 + 目的地 + 全油门 */
  await p.evaluate(function () {
    var M = GAME.map3d, f = M._fly;
    var t = M.navTargetOf();
    f.pos = [t.dir[0] * (M.R + 800), t.dir[1] * (M.R + 800), t.dir[2] * (M.R + 800)];
    f.head = [0, 0, 1]; f.up = [0, 1, 0]; f.v = 0; f.vt = 0; f._seeded = true; f.zone = 'space';
    M.flyGotoCity(); GAME._flyKeys = { q: true };
  });
  var trace = [];
  for (var j = 0; j < 24; j++) {
    await p.waitForTimeout(250);
    trace.push(await p.evaluate(function () {
      var f = GAME.map3d._fly, s = GAME.flycore.snapshot(f);
      return { v: s.v, z: s.zone, w: s.warp, i: s.intent, rem: s.remain && Math.round(s.remain.dist3), agl: Math.round(s.agl) };
    }));
  }
  await p.evaluate(function () { GAME._flyKeys = {}; });
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/fly-core-warp.png' });
  console.log('TRACE ' + JSON.stringify(trace));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
