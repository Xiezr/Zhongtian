'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1100, height: 720 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'B', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 300; i++) { if (await p.evaluate(function () { return !!GAME.map3d._globe && !document.querySelector('.boot-loading:not([style*="display: none"])'); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(2500);
  async function at(dist) {
    return p.evaluate(function (dist) {
      var M = GAME.map3d, f = M._fly; if (!f || !f.pos) return { err: 'no ship' };
      var u = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]).normalize();
      var t = new THREE.Vector3(0, 1, 0).cross(u); if (t.lengthSq() < 1e-6) t.set(1, 0, 0); t.normalize();
      var d = u.clone().addScaledVector(t, dist / M.R).normalize();
      var gh = M._groundAtUnit ? (M._groundAtUnit([d.x, d.y, d.z]) || 0) : 0;
      M.setPlayerPose({ dir: [d.x, d.y, d.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
      f.phase = 'dock'; f.active = false;
      return { dist: dist, ready: M.boardReadinessOf(), ship: f.pos.slice(0, 3) };
    }, dist);
  }
  var out = [];
  for (var d of [3, 8, 20]) {
    var pre = await at(d);
    await p.waitForTimeout(300);
    await p.keyboard.press('f');
    await p.waitForTimeout(1800);
    var post = await p.evaluate(function () { var f = GAME.map3d._fly; return { phase: f.phase, active: !!f.active, dist: GAME.map3d.shipDistanceTo() }; });
    out.push({ d: d, pre: pre.ready, post: post });
    if (post.phase === 'boarded') { await p.evaluate(function () { GAME.map3d._fly.phase = 'dock'; GAME.map3d._fly.active = false; }); }
  }
  console.log(JSON.stringify(out));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
