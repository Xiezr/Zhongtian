'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1100, height: 720 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'N', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase='boarded'; f.active=true; f.pos=[0,M.R+60,0]; f.head=[0,0,1]; f.up=[0,1,0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  await p.mouse.move(550, 360); await p.mouse.down({ button: 'right' }); await p.mouse.move(660, 400, { steps: 5 }); await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(100);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, R = M.camRig, f = M._fly;
    var o = { hasNote: typeof M.camNoteActivity, free0: !!(R&&R.free), surf: !!M._surf, active: !!f.active, phase: f.phase, district: !!(GAME.district&&GAME.district.active), returning: !!(R&&R.returning) };
    try { o.noteRet = M.camNoteActivity ? M.camNoteActivity() : 'none'; } catch (e) { o.noteErr = String(e); }
    o.free1 = !!(R&&R.free); o.returning1 = !!(R&&R.returning);
    try { M.camRecenter(); o.free2 = !!(R&&R.free); o.returning2 = !!(R&&R.returning); } catch (e2) { o.recErr = String(e2); }
    return o;
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
