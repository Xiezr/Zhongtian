/* P2 城市视觉验收：地表机位俯拍自家城（可通过参数隐藏植被）。
 * 用法：node .workbuddy/tools/show/shot_city_top.js [withTrees]
 */
'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
var WITH_TREES = process.argv[2] === 'trees';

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

  var info = await p.evaluate(function (withTrees) {
    var M = GAME.map3d, city = GAME.state.cities[0];
    M.surfaceMode(true); M.teleportTo(city.ci);
    /* 高仰角 + 远距离：俯看整座城（地表机位上限内） */
    M.SURF_CAM_EL = 1.12;
    M._surfCamDist = 33;
    M._surfCamAnchor = null;
    if (!withTrees && M._surfScat && M._surfScat.meshes) {
      M._surfScat.meshes.forEach(function (m) { m.visible = false; });
    }
    try { M.buildCity3D(true); } catch (e) { }
    var scene = M._globe.parent, g = scene.getObjectByName('city3d');
    var base = g && g.children[0];
    return { kids: base ? base.children.length : -1 };
  }, WITH_TREES);
  console.log('INFO ' + JSON.stringify(info));
  await p.waitForTimeout(2200);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/p2-city-top' + (WITH_TREES ? '-trees' : '') + '.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
