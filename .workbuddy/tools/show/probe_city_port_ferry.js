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
  await p.evaluate(function () { GAME.newGame({ name: 'CP', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  var pre = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.sphere, st = GAME.state; SP.ensureWater();
    /* 找一块“陆地贴水”的格做沿海城（真正代表沿海城，不是岛格） */
    var coastCi = -1, coastWater = -1;
    for (var ci0 = 0; ci0 < SP.cells.length && coastCi < 0; ci0++) {
      var c0 = SP.cells[ci0]; if (!c0 || !c0.dir) continue;
      if (c0.type === 'lake' && (+c0.e || 0) <= 0.002) continue;
      if ((+c0.e || 0) <= 0.002) continue;
      var an0 = SP.adj[ci0] || [];
      for (var aj0 = 0; aj0 < an0.length; aj0++) {
        var w0 = SP.waterAt(an0[aj0]);
        var cn0 = SP.cells[an0[aj0]];
        var sea0 = cn0 && cn0.type === 'lake' && (+cn0.e || 0) <= 0.002;
        if (w0 || sea0) { coastCi = ci0; coastWater = an0[aj0]; break; }
      }
    }
    if (coastCi < 0) return { err: 'no coast cell' };
    st.cities.push({ id: 'test-port', name: '测试港', ci: coastCi, self: false, level: 3, cells: [] });
    var dd = SP.cells[coastCi].dir;
    M.camO.dir = dd.slice(); M.camO.yaw = Math.atan2(dd[0], dd[2]); M.camO.pitch = Math.asin(dd[1]);
    M.camO.dist = M.R + 3; M.camO.quat = null; M.camO._euler = null;
    M._surf = true; M._surfAnchor = dd.slice();
    try { M.rebuildSurf(dd); } catch (eR) { }
    var cp = M._cityPorts || {};
    var portCi = null;
    for (var k in cp) { if (cp[k] && cp[k].destCi === coastCi) { portCi = cp[k].ci; break; } }
    if (portCi == null) { for (var k2 in cp) { portCi = cp[k2].ci; break; } }
    if (portCi == null) return { err: 'no city port', cp: Object.keys(cp).length };
    var standCi = coastCi;
    var sd = SP.cells[standCi].dir;
    var gh = M._groundAtUnit ? (M._groundAtUnit([sd[0], sd[1], sd[2]]) || 0) : 0;
    st._avatar = { dir: [sd[0], sd[1], sd[2]], h: gh, yaw: 0, v: [0, 0, 0], ci: standCi }; st._standCi = standCi;
    var near = M.nearestInteractable ? M.nearestInteractable() : null;
    return { portCi: portCi, standCi: standCi, near: near && { kind: near.kind, ci: near.ci }, ports: Object.keys(cp).length };
  });
  console.log('PRE ' + JSON.stringify(pre));
  var take = await p.evaluate(function (portCi) { return GAME.map3d.takeFerry(portCi); }, pre.portCi);
  await p.waitForTimeout(1600);
  var post = await p.evaluate(function () { var st = GAME.state; return { stand: st._standCi, h: st._avatar && st._avatar.h, dir: st._avatar && st._avatar.dir }; });
  console.log('TAKE ' + take + ' POST ' + JSON.stringify(post));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
