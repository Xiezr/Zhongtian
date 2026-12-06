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
  await p.evaluate(function () { GAME.newGame({ name: 'P', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase = 'boarded'; f.active = true; f.pos = [0, M.R + 30, 0]; f.head = [0, 0, 1]; f.up = [0, 1, 0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  var cdp = await p.context().newCDPSession(p);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  await p.evaluate(function () { GAME._flyKeys = { q: true, w: true }; });
  await p.waitForTimeout(3500);
  await p.evaluate(function () { GAME._flyKeys = {}; });
  var prof = (await cdp.send('Profiler.stop')).profile;
  var nodes = {}; prof.nodes.forEach(function (n) { nodes[n.id] = n; });
  var self = {};
  for (var s = 0; s < prof.samples.length; s++) {
    var id = prof.samples[s], n = nodes[id]; if (!n) continue;
    var fn = n.callFrame.functionName || '(anon)', url = (n.callFrame.url || '').split('/').pop();
    var k2 = fn + ' @ ' + url + ':' + (n.callFrame.lineNumber + 1);
    self[k2] = (self[k2] || 0) + 1;
  }
  var top = Object.keys(self).sort(function (a, b) { return self[b] - self[a]; }).slice(0, 25).map(function (k) { return self[k] + ' ' + k; });
  console.log(top.join('\n'));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
