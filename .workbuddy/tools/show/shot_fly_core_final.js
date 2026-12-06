'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'F', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; var pp = M.playerPose(); f.phase='boarded'; f.active=true; if (pp && pp.dir) f.pos = [pp.dir[0]*(M.R+6), pp.dir[1]*(M.R+6), pp.dir[2]*(M.R+6)]; f.head=[0,0,1]; f.up=[0,1,0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  await p.evaluate(function(){ GAME._flyKeys={q:true}; });
  await p.waitForTimeout(2600);
  await p.evaluate(function(){ GAME._flyKeys={q:true,a:true}; });
  await p.waitForTimeout(700);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/fly-core-final-turn.png' });
  await p.evaluate(function(){ GAME._flyKeys={}; });
  await p.waitForTimeout(900);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/fly-core-final-straight.png' });
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
