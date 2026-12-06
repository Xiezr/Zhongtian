'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1200, height: 760 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'SP', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  var r = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.sphere, st = GAME.state; SP.ensureWater();
    /* 临时海滨城：放在一座岛上 */
    var a = (SP.islands || [])[0];
    var ci = a.ci | 0;
    st.cities.push({ id: 'test-port', name: '测试港', ci: ci, self: false, level: 3, cells: [] });
    var dd = SP.cells[ci].dir;
    var gh = M._groundAtUnit ? (M._groundAtUnit([dd[0], dd[1], dd[2]]) || 0) : 0;
    st._avatar = { dir: [dd[0], dd[1], dd[2]], h: gh, yaw: 0, v: [0, 0, 0], ci: ci }; st._standCi = ci;
    M.camO.dir = [dd[0], dd[1], dd[2]]; M.camO.yaw = Math.atan2(dd[0], dd[2]); M.camO.pitch = Math.asin(dd[1]);
    M.camO.dist = M.R + gh + 3; M.camO.quat = null; M.camO._euler = null;
    M._surf = true; M._surfAnchor = dd.slice();
    try { M.rebuildSurf(dd); } catch (eR) { }
    var root = M._sr && M._sr.root;
    var ports = root ? root.getObjectByName('cityPorts') : null;
    var islPorts = root ? root.getObjectByName('surfPorts') : null;
    var fig = M._figureProbe ? M._figureProbe('stand') : null;
    return {
      human: (GAME.DATA && GAME.DATA.HUMAN_SCALE), figScale: fig && fig.scale,
      eye: M.SURF_EYE, camDist: M.SURF_CAM_DIST, camEl: M.SURF_CAM_EL, walk: M.WALK_SPEED,
      portGroup: !!ports, portChildren: ports ? ports.children.length : 0,
      islandPorts: !!islPorts, islandChildren: islPorts ? islPorts.children.length : 0,
      cityCount: st.cities.length
    };
  });
  console.log(JSON.stringify(r));
  await p.waitForTimeout(800);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/scale-port-check.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
