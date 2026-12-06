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
  await p.evaluate(function () { GAME.newGame({ name: 'I', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase = 'boarded'; f.active = true; f.pos = [0, M.R + 60, 0]; f.head = [0, 0, 1]; f.up = [0, 1, 0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  await p.evaluate(function(){ var o=GAME.flycore.step; GAME.flycore.step=function(f,inp,env,dt){ var b=f.head&&f.head.slice(); var r=o.apply(this,arguments); GAME.__last={inp:inp,before:b,after:f.head&&f.head.slice(),yaw:f.yawRate,same:f===GAME.map3d._fly,dt:dt}; GAME.__steps=(GAME.__steps||0)+1; return r; }; GAME._flyKeys = { a: true }; });
  var samples = [];
  for (var j = 0; j < 8; j++) {
    await p.waitForTimeout(200);
    samples.push(await p.evaluate(function () {
      var f = GAME.map3d._fly;
      return { steps: GAME.__steps||0, v: +(f.v||0).toFixed(1), last: GAME.__last, keys: JSON.stringify(GAME._flyKeys), read: GAME.flyctl.read(GAME._flyKeys), yawRate: +(f.yawRate||0).toFixed(3), head: f.head && f.head.map(function(x){return +x.toFixed(3);}), intent: f.intent&&f.intent.kind, phase: f.phase };
    }));
  }
  console.log(JSON.stringify(samples, null, 0));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
