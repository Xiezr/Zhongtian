'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1100, height: 700 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'WF', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase='boarded'; f.active=true; f.pos=[0,M.R+60,0]; f.head=[0,0,1]; f.up=[0,1,0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  await p.evaluate(function () {
    var M = GAME.map3d, f = M._fly;
    f.pos = [0, M.R + 500, 0]; f.head = [0, 0, 1]; f.up = [0, 1, 0]; f.v = 0; f.vt = 0; f._seeded = true;
    /* 3000m 外的合成目标，同高度 */
    var R = M.R, ang = 3000 / R;
    var dir = [Math.sin(ang), Math.cos(ang), 0];
    var t = { name: '远端', dir: dir, pos3D: [dir[0] * (R + 500), dir[1] * (R + 500), dir[2] * (R + 500)], radius: 30, altBand: 15 };
    GAME.flycore.setIntent(f, 'goto', t); f.navTarget = t;
    GAME._flyKeys = { q: true };
  });
  var trace = [];
  for (var j = 0; j < 30; j++) {
    await p.waitForTimeout(200);
    trace.push(await p.evaluate(function () {
      var f = GAME.map3d._fly, s = GAME.flycore.snapshot(f);
      return { v: s.v, z: s.zone, w: s.warp, i: s.intent, rem: s.remain && Math.round(s.remain.dist3), h: s.remain && Math.round(s.remain.horiz) };
    }));
  }
  console.log('TRACE ' + JSON.stringify(trace));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
