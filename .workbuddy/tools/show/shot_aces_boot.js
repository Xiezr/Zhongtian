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
  await p.evaluate(function () { GAME.newGame({ name: 'B', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1600);
  var st = await p.evaluate(function () { var M = GAME.map3d; return { pipe: M.ART_PIPELINE, shadow: !!(M._renderer && M._renderer.shadowMap.enabled), exp: M._renderer ? M._renderer.toneMappingExposure : null }; });
  console.log('STATE ' + JSON.stringify(st));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p1-aces-boot-map.png' });
  await p.evaluate(function () { var M = GAME.map3d, c = GAME.state.cities[0]; M.surfaceMode(true); M.teleportTo(c.ci); M._surfCamAnchor = null; });
  await p.waitForTimeout(2600);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p1-aces-boot-surface.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
