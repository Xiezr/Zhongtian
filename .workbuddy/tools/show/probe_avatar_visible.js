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
  await p.evaluate(function () { GAME.newGame({ name: 'A', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); GAME.map3d.surfaceMode(true); GAME.map3d._surfCamDist = 5; GAME.map3d.SURF_CAM_EL = 0.55; });
  await p.waitForTimeout(1800);
  var r = await p.evaluate(function () {
    var M = GAME.map3d, f = M._figureProbe('stand');
    var st = GAME.state._avatar;
    var proj = null;
    try { if (f) { var v = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]).project(M._camera || M.camera || null); proj = { x: +v.x.toFixed(3), y: +v.y.toFixed(3), z: +v.z.toFixed(3) }; } } catch (e) { proj = String(e); }
    return { fig: f, avatar: st && { dir: st.dir, h: st.h }, dist: M._surfCamDist, el: M.SURF_CAM_EL, proj: proj };
  });
  console.log(JSON.stringify(r));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/avatar-visible.png' });
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
