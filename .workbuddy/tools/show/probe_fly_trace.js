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
  await p.evaluate(function () { GAME.newGame({ name: 'TR', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  await p.evaluate(function () { var M = GAME.map3d, f = M._fly; f.phase = 'boarded'; f.active = true; f.pos = [0, M.R + 30, 0]; f.head = [0, 0, 1]; f.up = [0, 1, 0]; M.flyLaunch(); });
  for (var k = 0; k < 60; k++) { if (await p.evaluate(function () { return GAME.map3d._fly.phase === 'cruise'; })) break; await p.waitForTimeout(100); }
  var cdp = await p.context().newCDPSession(p);
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,blink,gpu,benchmark', transferMode: 'ReturnAsStream' });
  await p.evaluate(function () { GAME._flyKeys = { q: true, w: true }; });
  await p.waitForTimeout(4000);
  await p.evaluate(function () { GAME._flyKeys = {}; });
  var complete = new Promise(function (res) { cdp.on('Tracing.tracingComplete', res); });
  await cdp.send('Tracing.end');
  var done = await complete;
  var stream = done.stream;
  var chunks = [];
  for (;;) { var r = await cdp.send('IO.read', { handle: stream }); chunks.push(r.data); if (r.eof) break; }
  var json = JSON.parse(chunks.join(''));
  var ev = json.traceEvents || json;
  var slow = ev.filter(function (e) { return e.ph === 'X' && e.dur > 30000; });
  slow.sort(function (a, b) { return b.dur - a.dur; });
  console.log(slow.slice(0, 20).map(function (e) {
    var d = e.args && e.args.data || {};
    return (e.dur / 1000).toFixed(0) + 'ms ' + e.name + ' ' + (d.type || '') + ' ' + (d.functionName || '') + ' ' + (d.url || '').split('/').pop();
  }).join('\n'));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
