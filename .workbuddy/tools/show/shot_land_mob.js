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
  await p.evaluate(function () { GAME.newGame({ name: 'MB', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  var info = await p.evaluate(function () {
    var M = GAME.map3d, st = GAME.state, ml = (GAME.mobs && GAME.mobs.list()) || [];
    var land = ml.filter(function (m) { return m.domain === 'land' || (!m.domain); });
    var m0 = land[0] || ml[0];
    if (!m0) return { err: 'no mob' };
    var d = m0.dir, gh = (M._groundAtUnit ? (M._groundAtUnit(d) || 0) : 0);
    st._avatar = { dir: d.slice(), h: gh, yaw: 0, v: [0, 0, 0] }; st._standCi = GAME.sphere.nearestCell(d);
    M.camO.dir = d.slice(); M.camO.yaw = Math.atan2(d[0], d[2]); M.camO.pitch = Math.asin(d[1]);
    M.camO.dist = M.R + gh + 3; M.camO.quat = null; M.camO._euler = null;
    M.surfaceMode(true); M._surfCamDist = 7; M.SURF_CAM_EL = 0.35;
    return { mob: m0.id, domain: m0.domain, kind: m0.kind, dir: d };
  });
  console.log('INFO ' + JSON.stringify(info));
  await p.waitForTimeout(2000);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/land-mob.png' });
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
