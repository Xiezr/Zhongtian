'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'IO', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(800);
  var info = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.sphere; SP.ensureWater();
    var a = (SP.islands || []).filter(function (x) { return x.ocean; })[0];
    M.surfaceMode(false);
    M.camO.dir = a.dir.slice();
    M.camO.yaw = Math.atan2(a.dir[0], a.dir[2]);
    M.camO.pitch = Math.asin(a.dir[1]);
    M.camO.dist = M.R + 180; M.camO.quat = null; M.camO._euler = null;
    try { M._syncZoom && M._syncZoom(); } catch (e) { }
    return { dir: a.dir, cells: a.cells.length, lvl: a.lvl, h: a.h, ground: M._groundAtUnit(a.dir) };
  });
  console.log('INFO ' + JSON.stringify(info));
  await p.waitForTimeout(2500);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/island-orbit.png' });
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
