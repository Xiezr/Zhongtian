'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'CT', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  var r = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.sphere, st = GAME.state; SP.ensureWater();
    var wm = SP.ensureWater(), lakeCi = -1;
    for (var k in wm) { if (wm[k].kind === 'lake') { lakeCi = +k; break; } }
    var city = st.cities[0]; city.ci = lakeCi; city.self = true;
    var d = SP.cells[lakeCi].dir;
    st._avatar = { dir: [d[0], d[1], d[2]], h: 0, yaw: 0, v: [0, 0, 0], ci: lakeCi }; st._standCi = lakeCi;
    M.camO.dir = [d[0], d[1], d[2]]; M.camO.yaw = Math.atan2(d[0], d[2]); M.camO.pitch = Math.asin(d[1]);
    M.camO.dist = M.R + 14; M.camO.quat = null; M.camO._euler = null;
    M._surf = true; M._surfAnchor = d.slice();
    try { M.rebuildSurf(d); } catch (eR) { }
    try { M.buildCity3D(true); } catch (eB) { }
    var e = 0, top = 0; try { e = M._groundAtUnit([d[0], d[1], d[2]]) || 0; top = M.surfTopAt([d[0], d[1], d[2]]) || 0; } catch (x) { }
    var wl = (wm[lakeCi].lvl || 0) * M.HSC;
    M.surfaceMode(true);
    return { lakeCi: lakeCi, water: +wl.toFixed(2), ground: +e.toFixed(2), topAboveR: +(top - M.R).toFixed(2) };
  });
  console.log('INFO ' + JSON.stringify(r));
  await p.waitForTimeout(2500);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/city-terrain-lake.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
