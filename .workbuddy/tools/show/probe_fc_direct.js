'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 900, height: 600 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME');
  await p.evaluate(function () { GAME.newGame({ name: 'D', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); });
  var r = await p.evaluate(function () {
    var FC = GAME.flycore;
    var f = FC.create();
    f.phase = 'cruise'; f.active = true; f.pos = [0, 360, 0]; f.head = [0, 0, 1]; f.up = [0, 1, 0];
    var out = {};
    try {
      var res = FC.step(f, { thr: 0, yaw: 1, pitch: 0 }, { R: 300, atmTop: 231, groundAt: function () { return 0; } }, 0.016);
      out.res = res; out.yawRate = f.yawRate; out.head = f.head; out.v = f.v; out.bank = f.bank;
    } catch (e) { out.err = String(e && (e.stack || e.message)); }
    out.srcYaw = String(FC.step).indexOf('yawWant');
    return out;
  });
  console.log(JSON.stringify(r));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
