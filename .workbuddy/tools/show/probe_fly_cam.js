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
  await p.evaluate(function () { GAME.newGame({ name: 'C', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase = 'boarded'; f.active = true; f.pos = [0, M.R + 60, 0]; f.head = [0, 0, 1]; f.up = [0, 1, 0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  await p.waitForTimeout(600);
  var st = function () { return p.evaluate(function () { var R = GAME.map3d.camRig; var f = GAME.map3d._fly; return { free: !!(R && R.free), ret: !!(R && R.returning), retAt: GAME.map3d._camReturnAt || 0, phase: f.phase, v: +(f.v||0).toFixed(1), keys: JSON.stringify(GAME._flyKeys||{}), in: f.intent&&f.intent.kind }; }); };
  var before = await st();
  /* 真实右键拖动：自由相机 */
  await p.mouse.move(640, 420);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(760, 460, { steps: 6 });
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(120);
  var dragged = await st();
  /* 松手 1s 后计时回正 */
  await p.waitForTimeout(1300);
  var timed = await st();
  /* 再自由一次，然后按 A：应立即回正 */
  await p.mouse.move(640, 420);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(730, 445, { steps: 5 });
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(120);
  var dragged2 = await st();
  await p.keyboard.down('a');
  await p.waitForTimeout(150);
  var mid = await p.evaluate(function(){ return {keys: JSON.stringify(GAME._flyKeys||{}), read: GAME.flyctl.read(GAME._flyKeys)}; });
  console.log('MID ' + JSON.stringify(mid));
  var onInput = await st();
  await p.keyboard.up('a');
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/fly-core-cam.png' });
  console.log('BEFORE ' + JSON.stringify(before));
  console.log('DRAGGED ' + JSON.stringify(dragged));
  console.log('TIMED ' + JSON.stringify(timed));
  console.log('DRAGGED2 ' + JSON.stringify(dragged2));
  console.log('ONINPUT ' + JSON.stringify(onInput));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
