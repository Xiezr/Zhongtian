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
  await p.evaluate(function () { GAME.newGame({ name: 'F', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  /* 直接置登机态并起飞，绕过找船 */
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase = 'boarded'; f.active = true; if (!f.pos) { f.pos = [0, M.R + 8, 0]; } f.head = [0, 0, 1]; f.up = [0, 1, 0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  var phase = await p.evaluate(function () { return GAME.map3d._fly.phase; });
  /* Q 加速 4s */
  await p.evaluate(function () { GAME._flyKeys = GAME._flyKeys || {}; GAME._flyKeys.q = true; });
  await p.waitForTimeout(4000);
  var ground = await p.evaluate(function () { var f = GAME.map3d._fly; return { phase: f.phase, v: +(f.v||0).toFixed(1), vt: +(f.vt||0).toFixed(1), zone: f.zone, agl: (f.agl==null?'null':+f.agl.toFixed(1)), active: !!f.active, surf: !!GAME.map3d._surf, follow: !!GAME.map3d.FOLLOW, intent: f.intent && f.intent.kind, core: GAME.map3d.FLY_CORE, hasFC: !!GAME.flycore }; });
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/fly-core-ground.png' });
  /* 松 Q，A 转向 1.2s */
  var h0 = await p.evaluate(function () { var f = GAME.map3d._fly; return f.head.slice(); });
  await p.evaluate(function () { GAME._flyKeys.q = false; GAME._flyKeys.a = true; });
  await p.waitForTimeout(1200);
  var turn = await p.evaluate(function () { var f = GAME.map3d._fly; return { head: f.head.slice(), bank: +(f.bank||0).toFixed(3), yawRate: +(f.yawRate||0).toFixed(2) }; });
  await p.evaluate(function () { GAME._flyKeys.a = false; });
  /* W 抬头 1s */
  var agl0 = await p.evaluate(function () { return GAME.map3d._fly.agl; });
  await p.evaluate(function () { GAME._flyKeys.w = true; });
  await p.waitForTimeout(1000);
  var pitch = await p.evaluate(function () { var f = GAME.map3d._fly; return { pitch: +(f.pitch||0).toFixed(3), agl: +(f.agl||0).toFixed(1) }; });
  await p.evaluate(function () { GAME._flyKeys.w = false; });
  /* 太空上限 160 */
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.pos = [0, M.R + 600, 0]; f.head = [0, 0, 1]; f.up = [0, 1, 0]; f.v = 0; f.vt = 0; f._seeded = true; f.zone = 'space'; GAME._flyKeys.q = true; });
  await p.waitForTimeout(4000);
  var space = await p.evaluate(function () { var f = GAME.map3d._fly; return { v: +(f.v||0).toFixed(1), zone: f.zone, agl: +(f.agl||0).toFixed(0) }; });
  await p.evaluate(function () { GAME._flyKeys.q = false; });
  /* goto 意图 */
  var goto = await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.pos = [0, M.R + 8, 0]; f.zone = 'ground'; f.v = 0; f.vt = 0; var ok = M.flyGotoCity(); return { ok: ok, intent: f.intent && f.intent.kind, target: !!f.navTarget }; });
  await p.waitForTimeout(1500);
  var goto2 = await p.evaluate(function () { var f = GAME.map3d._fly; return { intent: f.intent && f.intent.kind, gotoDist: f.gotoDist && +f.gotoDist.toFixed(0), remain: GAME.flycore.snapshot(f).remain }; });
  console.log('PHASE ' + phase);
  console.log('CORE ' + JSON.stringify(await p.evaluate(function(){var f=GAME.map3d._fly;return {core:GAME.map3d.FLY_CORE,hasFC:!!GAME.flycore,phase:f.phase,active:!!f.active,surf:!!GAME.map3d._surf,follow:!!GAME.map3d.FOLLOW,pos:f.pos&&f.pos.slice(0,3)};})));
  console.log('GROUND ' + JSON.stringify(ground));
  console.log('TURN ' + JSON.stringify({ h0: h0, h1: turn.head, bank: turn.bank, yawRate: turn.yawRate }));
  console.log('PITCH ' + JSON.stringify({ agl0: agl0, pitch: pitch }));
  console.log('SPACE ' + JSON.stringify(space));
  console.log('GOTO ' + JSON.stringify(goto) + ' -> ' + JSON.stringify(goto2));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 6)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
