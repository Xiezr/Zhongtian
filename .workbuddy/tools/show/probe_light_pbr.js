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
  await p.evaluate(function () { GAME.newGame({ name: 'L', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1000);
  await p.evaluate(function () { var M = GAME.map3d, c = GAME.state.cities[0]; M.surfaceMode(true); M.teleportTo(c.ci); M._surfCamAnchor = null; });
  await p.waitForTimeout(2200);
  await p.evaluate(function () { GAME.map3d.setArtPipeline('aces', 0.8); });
  await p.waitForTimeout(800);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, L = M.LIGHT || {};
    var pp = M.playerPose();
    var sd = M._sunDir || { x: 0, y: 1, z: 0 };
    var dot = sd.x * pp.dir[0] + sd.y * pp.dir[1] + sd.z * pp.dir[2];
    var sun = M._sunLight;
    return { pipeline: M.ART_PIPELINE, sunDir: [sd.x, sd.y, sd.z].map(function(x){return +x.toFixed(3)}),
      dotPlayer: +dot.toFixed(3), sunInt: sun ? sun.intensity : null,
      sunPos: sun ? sun.position.toArray().map(function(x){return +x.toFixed(1)}) : null,
      target: sun && sun.target ? sun.target.position.toArray().map(function(x){return +x.toFixed(1)}) : null,
      amb: M._amb ? M._amb.intensity : null, hemi: M._hemi ? M._hemi.intensity : null,
      shadows: !!(M._renderer && M._renderer.shadowMap && M._renderer.shadowMap.enabled),
      pbrObjs: (function(){var n=0; M._globe.parent.traverse(function(o){if(o.userData&&o.userData._pbr)n++;}); return n;})(),
      exposure: M._renderer ? M._renderer.toneMappingExposure : null,
      L: L };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
