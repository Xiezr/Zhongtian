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
  await p.evaluate(function () { GAME.newGame({ name: 'F', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  var r = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.sphere, st = GAME.state; SP.ensureWater();
    var isl = SP.islands || [];
    var a = isl.filter(function (x) { return x.ocean; })[0] || isl[0];
    var ci = (a.ci != null) ? (a.ci | 0) : (a.cells[0] | 0);
    var dd = SP.cells[ci].dir;
    var gh = M._groundAtUnit ? (M._groundAtUnit([dd[0], dd[1], dd[2]]) || 0) : 0;
    st._avatar = { dir: [dd[0], dd[1], dd[2]], h: gh, yaw: 0, v: [0, 0, 0], ci: ci };
    st._standCi = ci;
    M.camO.dir = [dd[0], dd[1], dd[2]]; M.camO.yaw = Math.atan2(dd[0], dd[2]); M.camO.pitch = Math.asin(dd[1]);
    M.camO.dist = M.R + gh + 3; M.camO.quat = null; M.camO._euler = null;
    M.surfaceMode(true);
    var near = M.nearestInteractable ? M.nearestInteractable() : null;
    var ok = M.takeFerry(ci);
    return { ci: ci, near: near && { kind: near.kind, ci: near.ci }, take: ok, islands: isl.length };
  });
  console.log('PRE ' + JSON.stringify(r));
  await p.waitForTimeout(1400);
  var post = await p.evaluate(function () { var st = GAME.state; return { pose: st._avatar && st._avatar.dir, h: st._avatar && st._avatar.h, stand: st._standCi, surf: GAME.map3d._surf }; });
  console.log('POST ' + JSON.stringify(post));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/ferry-arrive.png' });
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
