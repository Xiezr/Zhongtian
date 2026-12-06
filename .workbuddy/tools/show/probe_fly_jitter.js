'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'J', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  await p.evaluate(function () {
    var M = GAME.map3d, f = M._fly;
    f.phase = 'boarded'; f.active = true; f.pos = [0, M.R + 30, 0]; f.head = [0, 0, 1]; f.up = [0, 1, 0]; M.flyLaunch();
    M.__rb = 0; var o = M.rebuildSurf; M.rebuildSurf = function () { M.__rb++; return o.apply(this, arguments); };
    try { var RR = M._renderer, _oro = RR.render.bind(RR); window.__slow = []; RR.render = function () { var t0 = performance.now(); var r = _oro.apply(this, arguments); var d = performance.now() - t0; if (d > 30) window.__slow.push({ d: +d.toFixed(1), agl: +(M._fly && M._fly.agl || 0).toFixed(0), v: +(M._fly && M._fly.v || 0).toFixed(0) }); return r; }; } catch (eR) { }
  });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  var trace = await p.evaluate(function () {
    return new Promise(function (resolve) {
      var M = GAME.map3d, f = M._fly;
      GAME._flyKeys = { q: true, w: true };
      var n = 0, last = performance.now(), rows = [];
      function tick(t) {
        var dt = t - last; last = t;
        rows.push({ dt: +dt.toFixed(1), v: +(f.v || 0).toFixed(1), agl: +(f.agl || 0).toFixed(1),
          zone: (M._flyNav && M._flyNav.zone) || f.zone, mem: (performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : 0), surf: !!M._surf, free: !!(M.camRig && M.camRig.free), ret: !!(M.camRig && M.camRig.returning),
          cam: M._flyCam ? M._flyCam.pos.map(function (x) { return +x.toFixed(2); }) : null,
          ship: f.pos ? f.pos.map(function (x) { return +x.toFixed(2); }) : null,
          rb: M.__rb || 0 });
        n++;
        if (n < 420) requestAnimationFrame(tick);
        else { GAME._flyKeys = {}; resolve(rows); }
      }
      requestAnimationFrame(tick);
    });
  });
  var dts = trace.map(function (r) { return r.dt; });
  var max = 0, big = [], camJump = 0, shipJump = 0, surfToggle = 0, reb = 0;
  for (var i2 = 1; i2 < trace.length; i2++) {
    if (trace[i2].dt > max) max = trace[i2].dt;
    if (trace[i2].dt > 25) big.push({ i: i2, dt: trace[i2].dt, v: trace[i2].v, agl: trace[i2].agl, surf: trace[i2].surf, mem: trace[i2].mem, zone: trace[i2].zone });
    if (trace[i2].cam && trace[i2 - 1].cam) { var d = Math.hypot(trace[i2].cam[0]-trace[i2-1].cam[0], trace[i2].cam[1]-trace[i2-1].cam[1], trace[i2].cam[2]-trace[i2-1].cam[2]); if (d > camJump) camJump = d; }
    if (trace[i2].ship && trace[i2 - 1].ship) { var s = Math.hypot(trace[i2].ship[0]-trace[i2-1].ship[0], trace[i2].ship[1]-trace[i2-1].ship[1], trace[i2].ship[2]-trace[i2-1].ship[2]); if (s > shipJump) shipJump = s; }
    if (trace[i2].surf !== trace[i2 - 1].surf) surfToggle++;
    if (trace[i2].rb !== trace[i2 - 1].rb) reb += trace[i2].rb - trace[i2 - 1].rb;
  }
  var avg = dts.reduce(function(a,b){return a+b;},0)/dts.length;
  console.log('SLOW ' + JSON.stringify(await p.evaluate(function(){ return window.__slow || []; })));
  console.log(JSON.stringify({ frames: trace.length, avg: +avg.toFixed(1), max: +max.toFixed(1), big: big.slice(0,8), camJumpMax: +camJump.toFixed(2), shipJumpMax: +shipJump.toFixed(2), surfToggle: surfToggle, rebuilds: reb, end: trace[trace.length-1] }));
  console.log('ERRS ' + JSON.stringify(errs.slice(0,3)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
