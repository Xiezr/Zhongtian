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
  await p.evaluate(function () { GAME.newGame({ name: 'S', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase='boarded'; f.active=true; f.pos=[0,M.R+60,0]; f.head=[0,0,1]; f.up=[0,1,0]; M.flyLaunch(); });
  /* 程序锁定：起飞中按 A，机头不应转 */
  await p.waitForTimeout(300);
  var t0 = await p.evaluate(function(){ var f=GAME.map3d._fly; return {phase:f.phase, head:f.head.slice()}; });
  await p.keyboard.down('a'); await p.waitForTimeout(500); await p.keyboard.up('a');
  var t1 = await p.evaluate(function(){ var f=GAME.map3d._fly; return {phase:f.phase, head:f.head.slice()}; });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  await p.waitForTimeout(300);
  await p.evaluate(function(){ GAME._flyKeys={q:true}; }); await p.waitForTimeout(2500); await p.evaluate(function(){ GAME._flyKeys={}; });
  var v1 = await p.evaluate(function(){ return +GAME.map3d._fly.v.toFixed(1); });
  /* 左键停船 */
  await p.mouse.click(640, 400);
  await p.waitForTimeout(1600);
  var v2 = await p.evaluate(function(){ return +GAME.map3d._fly.v.toFixed(1); });
  /* R 降落 */
  await p.keyboard.press('r');
  for (var j = 0; j < 80; j++) { var ph = await p.evaluate(function(){ return GAME.map3d._fly.phase; }); if (ph === 'landed') break; await p.waitForTimeout(100); }
  var land = await p.evaluate(function(){ var f=GAME.map3d._fly; return {phase:f.phase, agl:+(f.agl||0).toFixed(1), active:!!f.active}; });
  /* 再起飞 */
  await p.keyboard.press('r');
  for (var m = 0; m < 60; m++) { if (await p.evaluate(function(){ return GAME.map3d._fly.phase==='cruise'; })) break; await p.waitForTimeout(100); }
  var rel = await p.evaluate(function(){ var f=GAME.map3d._fly; return {phase:f.phase, v:+(f.v||0).toFixed(1), active:!!f.active}; });
  console.log('PROGRAM ' + JSON.stringify({t0:t0,t1:t1}));
  console.log('SPEED ' + JSON.stringify({afterQ:v1, afterClick:v2}));
  console.log('LAND ' + JSON.stringify(land));
  console.log('RELAUNCH ' + JSON.stringify(rel));
  console.log('ERRS ' + JSON.stringify(errs.slice(0,5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
