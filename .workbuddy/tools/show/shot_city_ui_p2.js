/* 城市实体交互验收：点击建筑/空地 → openBuildModal；在建脚手架/进度条。
 * 用法：node .workbuddy/tools/show/shot_city_ui_p2.js
 */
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
  await p.evaluate(function () {
    GAME.newGame({ name: 'X', cityName: '灰岗', region: '碎垣', mapSeed: 20260926, portraitSeed: 8 });
    if (!GAME.state.map.grid) GAME.map.generate();
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () {
    var M = GAME.map3d, c = GAME.state.cities[0];
    M.surfaceMode(true); M.teleportTo(c.ci);
    window.__bc = [];
    GAME.ui.openBuildModal = function (idx, cid) { window.__bc.push({ idx: idx, cid: cid }); };
  });
  await p.waitForTimeout(2600);

  var picks = await p.evaluate(function () {
    var M = GAME.map3d, cvs = document.getElementById('mapCanvas');
    var r = cvs.getBoundingClientRect(), out = [];
    var pts = [[0.5, 0.62], [0.35, 0.55], [0.62, 0.7], [0.5, 0.5], [0.42, 0.66], [0.58, 0.6]];
    for (var i = 0; i < pts.length; i++) {
      window.__bc = [];
      var x = r.left + r.width * pts[i][0], y = r.top + r.height * pts[i][1];
      try { M.pickAt(cvs, x, y); } catch (e) { out.push({ at: pts[i], err: String(e.message || e) }); continue; }
      out.push({ at: pts[i], kind: M._lastPickKind, calls: window.__bc.slice(0, 2), sel: !!document.querySelector('canvas') });
    }
    return out;
  });
  console.log('PICKS ' + JSON.stringify(picks));

  /* 在建：给一个未建格挂 pending + 队列，重建后应有脚手架/进度条 */
  var q = await p.evaluate(function () {
    var M = GAME.map3d, c = GAME.state.cities[0], cs = c.cells || [];
    var idx = -1;
    for (var i = 0; i < cs.length; i++) { if (cs[i] && !cs[i].build && !cs[i].pending) { idx = i; break; } }
    if (idx < 0) return { err: 'no empty cell' };
    cs[idx].pending = { buildId: 'minfang', targetLevel: 1 };
    GAME.state.queues.build.push({ cityId: c.id, gridIndex: idx, buildId: 'minfang', type: 'build', elapsed: 4e8, totalTime: 1e9 });
    try { M.buildCity3D(true); } catch (e) { return { err: String(e.message || e) }; }
    return { idx: idx, dyn: M._cityDyn() };
  });
  console.log('QUEUE ' + JSON.stringify(q));
  await p.evaluate(function () { try { GAME.ui.closeAllModals(); } catch (e) { } });
  /* 轨道俯视，把脚手架/进度条拍进来 */
  await p.evaluate(function () {
    var M = GAME.map3d, pp = M.playerPose();
    M.surfaceMode(false);
    if (pp && pp.dir) M.lookAtDir(pp.dir);
    M.camO.dist = M.R + 55; M._surfExitHold = 1;
  });
  await p.waitForTimeout(2000);
  var dyn = await p.evaluate(function () { var M = GAME.map3d, c = GAME.state.cities[0]; return { info: M._cityDynInfo ? M._cityDynInfo() : null, pend: !!(c.cells[5] && c.cells[5].pending), qlen: (GAME.state.queues.build || []).length, surf: !!M._surf, sig: M._citySig }; });
  console.log('DYN ' + JSON.stringify(dyn));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-city-build.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
