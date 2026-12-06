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
  await p.evaluate(function () { GAME.newGame({ name: 'FK', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  var pre = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.sphere, st = GAME.state; SP.ensureWater();
    var a = (SP.islands || []).filter(function (x) { return x.ocean; })[0];
    var ci = a.ci | 0; var dd = SP.cells[ci].dir;
    var gh = M._groundAtUnit ? (M._groundAtUnit([dd[0], dd[1], dd[2]]) || 0) : 0;
    st._avatar = { dir: [dd[0], dd[1], dd[2]], h: gh, yaw: 0, v: [0, 0, 0], ci: ci }; st._standCi = ci;
    M.camO.dir = [dd[0], dd[1], dd[2]]; M.camO.yaw = Math.atan2(dd[0], dd[2]); M.camO.pitch = Math.asin(dd[1]);
    M.camO.dist = M.R + gh + 3; M.camO.quat = null; M.camO._euler = null; M.surfaceMode(true);
    return { ci: ci };
  });
  await p.waitForTimeout(900);
  var hint = await p.evaluate(function () { var e = document.getElementById('interact-hint'); return e ? { text: e.textContent, display: getComputedStyle(e).display } : null; });
  var before = await p.evaluate(function () { return GAME.state._standCi; });
  await p.keyboard.press('e');
  await p.waitForTimeout(1400);
  var after = await p.evaluate(function () { var st = GAME.state; return { stand: st._standCi, h: st._avatar && st._avatar.h, dir: st._avatar && st._avatar.dir }; });
  console.log('PRE ' + JSON.stringify(pre));
  console.log('HINT ' + JSON.stringify(hint));
  console.log('STAND ' + before + ' -> ' + JSON.stringify(after));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
