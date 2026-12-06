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
  await p.evaluate(function () { GAME.newGame({ name: 'EX', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  /* 登机 → 起飞 → 降落 → 下机 */
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase='boarded'; f.active=true; f.pos=[0,M.R+40,0]; f.head=[0,0,1]; f.up=[0,1,0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  await p.keyboard.press('r');
  for (var j = 0; j < 90; j++) { var ph = await p.evaluate(function () { return GAME.map3d._fly.phase; }); if (ph === 'landed') break; await p.waitForTimeout(100); }
  await p.keyboard.press('f');
  await p.waitForTimeout(700);
  var st = function () { return p.evaluate(function () {
    var M = GAME.map3d, f = M._fly, stt = GAME.state, pp = M.playerPose && M.playerPose();
    var A = M._surfCamAnchor;
    var cam = M._lastCamPos || null;
    var ship = f.pos ? new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]) : null;
    var pdir = pp && pp.dir;
    var pd = pdir ? new THREE.Vector3(pdir[0], pdir[1], pdir[2]) : null;
    var ang = (A && pd) ? A.clone().normalize().dot(pd.clone().normalize()) : null;
    return { phase: f.phase, active: !!f.active, surf: !!M._surf, camDir: M.camO.dir, playerDir: pdir,
      anchorDotPlayer: ang == null ? null : +ang.toFixed(4),
      anchorLen: A ? +A.length().toFixed(1) : null };
  }); };
  var afterExit = await st();
  /* 模拟走路 1.5s */
  await p.evaluate(function () { GAME._keys = { w: true }; });
  await p.waitForTimeout(1500);
  await p.evaluate(function () { GAME._keys = {}; });
  var afterWalk = await st();
  console.log('EXIT ' + JSON.stringify(afterExit));
  console.log('WALK ' + JSON.stringify(afterWalk));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/exit-cam.png' });
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
