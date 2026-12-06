'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  async function run(label, patch) {
    var p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    await p.goto('file:///E:/Deepseekdb/index.html');
    await p.waitForFunction('window.GAME && window.GAME.ui');
    await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
    await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
    await p.evaluate(function () { GAME.newGame({ name: 'M', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
    for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
    await p.waitForTimeout(1500);
    await p.evaluate(function (patch) {
      try { new Function(patch).call(null); } catch (e) { }
      var M = GAME.map3d, f = M._fly; f.phase = 'boarded'; f.active = true; f.pos = [0, M.R + 30, 0]; f.head = [0, 0, 1]; f.up = [0, 1, 0]; M.flyLaunch();
    }, patch);
    for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
    var res = await p.evaluate(function () {
      return new Promise(function (resolve) {
        var M = GAME.map3d; GAME._flyKeys = { q: true, w: true };
        var n = 0, last = performance.now(), max = 0, big = [];
        function tick(t) {
          var dt = t - last; last = t;
          if (dt > max) max = dt;
          if (dt > 40) big.push(+dt.toFixed(0));
          n++;
          if (n < 240) requestAnimationFrame(tick); else { GAME._flyKeys = {}; resolve({ max: +max.toFixed(0), big: big.slice(0, 6) }); }
        }
        requestAnimationFrame(tick);
      });
    });
    await p.close();
    return label + ' ' + JSON.stringify(res);
  }
  var out = [];
  out.push(await run('base', '0'));
  out.push(await run('noflyhud', 'GAME.ui.renderFlyHud=function(){};'));
  out.push(await run('nominimap', 'GAME.ui.renderMinimap=function(){};'));
  out.push(await run('nomapcanvas', 'GAME.ui.renderMapCanvas=function(){};'));
  out.push(await run('noalt', 'GAME.ui.renderAltHud=function(){};GAME.ui.renderAltRuler=function(){};'));
  console.log(out.join('\n'));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
