'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  var errs = []; p.on('pageerror', function (e) { errs.push(String(e && (e.message || e))); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'HC', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(3500);
  var st = await p.evaluate(function () { var M = GAME.map3d, SR = M._sr, scene = M._globe && M._globe.parent; var lay = scene && scene.getObjectByName('surfaceLayer'); var pl = null; if (SR && SR.root) SR.root.traverse(function(o){ if(o.name==='surfPlate') pl=o; }); return { surf: !!M._surf, phase: M._fly.phase, agl: M._fly.agl, camDist: M.camO.dist, sr: !!SR, srRoot: !!(SR&&SR.root), srVis: SR&&SR.root&&SR.root.visible, layer: !!lay, layerN: lay&&lay.children.length, plate: !!pl, plateVis: pl&&pl.visible, plateOp: pl&&pl.material&&pl.material.opacity, plateTrans: pl&&pl.material&&pl.material.transparent, plateCol: pl&&pl.material&&pl.material.color&&pl.material.color.getHexString() }; });
  console.log('STATE ' + JSON.stringify(st));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/home-city.png' });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
