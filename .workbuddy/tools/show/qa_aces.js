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
  await p.evaluate(function () { GAME.newGame({ name: 'Q', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(2200);
  /* ① 轨道/太空视角 */
  await p.evaluate(function () { var M = GAME.map3d; try { M.surfaceMode(false); } catch (e) { } M.camO.dist = M.R * 2.2; M._surfExitHold = 1; });
  await p.waitForTimeout(1600);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/qa-aces-space.png' });
  /* ② 地表视角 */
  await p.evaluate(function () { var M = GAME.map3d, c = GAME.state.cities[0]; M.surfaceMode(true); M.teleportTo(c.ci); M._surfCamAnchor = null; });
  await p.waitForTimeout(2600);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/qa-aces-surface.png' });
  /* ③ 帧时间 + 渲染统计（2s） */
  var perf = await p.evaluate(function () {
    return new Promise(function (resolve) {
      var M = GAME.map3d, n = 0, t0 = performance.now(), worst = 0, last = t0;
      function tick(t) {
        n++; var dt = t - last; last = t; if (dt > worst) worst = dt;
        if (t - t0 < 2000) requestAnimationFrame(tick);
        else {
          var info = M._renderer ? M._renderer.info : null;
          resolve({ frames: n, avgMs: +(2000 / n).toFixed(1), worstMs: +worst.toFixed(1),
            calls: info ? info.render.calls : null, tris: info ? info.render.triangles : null,
            pipe: M.ART_PIPELINE, shadow: !!(M._renderer && M._renderer.shadowMap.enabled) });
        }
      }
      requestAnimationFrame(tick);
    });
  });
  /* ④ 回退 linear：截图 + 状态 */
  await p.evaluate(function () { GAME.map3d.setArtPipeline('linear'); });
  await p.waitForTimeout(900);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/qa-linear-surface.png' });
  var lin = await p.evaluate(function () { var M = GAME.map3d; return { pipe: M.ART_PIPELINE, shadow: !!(M._renderer && M._renderer.shadowMap.enabled) }; });
  await p.evaluate(function () { GAME.map3d.setArtPipeline('aces'); });
  console.log('PERF ' + JSON.stringify(perf));
  console.log('LINEAR ' + JSON.stringify(lin));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 6)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
