'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'AX', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); GAME.map3d.surfaceMode(true); });
  for (var i = 0; i < 150; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  var surf = await p.evaluate(function () { return { vis: !!(GAME.map3d._axisRoot && GAME.map3d._axisRoot.visible), surf: !!GAME.map3d._surf, rAlt: GAME.map3d._rAlt }; });
  await p.evaluate(function () { var M = GAME.map3d; M.surfaceMode(false); M.camO.dist = M.R + 800; M.camO.quat = null; M.camO._euler = null; });
  await p.waitForTimeout(800);
  var high = await p.evaluate(function () { return { vis: !!(GAME.map3d._axisRoot && GAME.map3d._axisRoot.visible), surf: !!GAME.map3d._surf, rAlt: GAME.map3d._rAlt }; });
  await p.evaluate(function () { var M = GAME.map3d; M.camO.dist = M.R + 4000; M.camO.quat = null; M.camO._euler = null; });
  await p.waitForTimeout(800);
  var deep = await p.evaluate(function () { return { vis: !!(GAME.map3d._axisRoot && GAME.map3d._axisRoot.visible), rAlt: GAME.map3d._rAlt }; });
  console.log('SURF ' + JSON.stringify(surf));
  console.log('HIGH ' + JSON.stringify(high));
  console.log('DEEP ' + JSON.stringify(deep));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
