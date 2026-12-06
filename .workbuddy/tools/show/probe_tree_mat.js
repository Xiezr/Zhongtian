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
  await p.evaluate(function () { GAME.newGame({ name: 'T', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  await p.evaluate(function () { var M = GAME.map3d, c = GAME.state.cities[0]; M.surfaceMode(true); M.teleportTo(c.ci); M._surfCamAnchor = null; });
  await p.waitForTimeout(2600);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, scene = M._globe.parent, out = {};
    ['surfScatter_glbTree_0','surfScatter_glbTree_1','surfScatter_glbGrass_0'].forEach(function (nm) {
      var o = scene.getObjectByName(nm); if (!o) { out[nm] = 'missing'; return; }
      var m = o.material, ms = Array.isArray(m) ? m : [m];
      out[nm] = { pbr: !!(o.userData && o.userData._pbr),
        cur: ms.map(function (mm) { return { type: mm && mm.type, map: !!(mm && mm.map), color: mm && mm.color ? mm.color.getHexString() : null, vc: !!(mm && mm.vertexColors), alphaTest: mm && mm.alphaTest, transparent: mm && mm.transparent }; }),
        orig: (function () { var om = o.userData && o.userData._linMat; var os = Array.isArray(om) ? om : [om]; return os.map(function (mm) { return mm ? { type: mm.type, map: !!(mm.map), color: mm.color ? mm.color.getHexString() : null, vc: !!mm.vertexColors, obc: typeof mm.onBeforeCompile } : null; }); })(),
        geoColor: !!(o.geometry && o.geometry.attributes && o.geometry.attributes.color),
        instColor: !!o.instanceColor };
    });
    var o = scene.getObjectByName('surfScatter_glbTree_0');
    var om = o && o.userData && o.userData._linMat;
    var t = om && om.map;
    var lm = new THREE.MeshLambertMaterial({ map: t });
    out.test = { origMap: !!t, newMap: !!lm.map, img: t && t.image ? (t.image.width + 'x' + t.image.height) : null,
      curMapProp: o && o.material ? !!o.material.map : null, curIsArray: Array.isArray(o && o.material) };
    return out;
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
