'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'IF', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  var info = await p.evaluate(function () {
    var SP = GAME.sphere, M = GAME.map3d; SP.ensureWater();
    var a = (SP.islands || []).filter(function (x) { return x.ocean; })[0];
    var st = GAME.state;
    var gH = (M._groundAtUnit ? (M._groundAtUnit(a.dir) || 0) : 0);
    st._avatar = { dir: a.dir.slice(), h: gH, yaw: 0, v: [0, 0, 0], ci: a.cells[0] };
    M._surf = false; M._surfAnchor = null;
    M.camO.dir = a.dir.slice();
    M.camO.yaw = Math.atan2(a.dir[0], a.dir[2]);
    M.camO.pitch = Math.asin(a.dir[1]);
    M.camO.dist = M.R + gH + 3;
    M.camO.quat = null; M.camO._euler = null;
    M.surfaceMode(true);
    try { if (M.homeView) M.homeView(); } catch (eHV) { }
    M._surfCamDist = 20; M.SURF_CAM_EL = 0.5;
    return { dir: a.dir, cells: a.cells.length, avatar: st._avatar.dir, surf: M._surf };
  });
  console.log('INFO ' + JSON.stringify(info));
  await p.waitForTimeout(4200);
  var post = await p.evaluate(function () { var M = GAME.map3d; return { surf: M._surf, anchor: M._surfAnchor, pp: M.playerPose().dir, ports: M._surfPorts }; });
  console.log('POST ' + JSON.stringify(post));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/island-fresh.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
