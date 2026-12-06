'use strict';
module.paths.unshift('C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules');
var pw = require('playwright-core');
(async function () {
  var b = await pw.chromium.launch({ executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
  var p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(function () { GAME.newGame({ name: 'M', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 200; i++) { if (await p.evaluate(function () { return !!(GAME.map3d && GAME.map3d._globe); })) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);
  var r = await p.evaluate(function () {
    var G = GAME, out = {};
    var c = (G.state.cities || [])[0];
    var a = G.sphere && G.sphere.cells && G.sphere.cells[c.ci] && G.sphere.cells[c.ci].dir;
    var b2 = G.mapSphere && G.mapSphere.cells && G.mapSphere.cells[c.ci] && G.mapSphere.cells[c.ci].dir;
    out.cityCi = c.ci;
    out.sphereSame = G.sphere === G.mapSphere;
    out.dirSphere = a && a.map(function (x) { return +x.toFixed(4); });
    out.dirMap = b2 && b2.map(function (x) { return +x.toFixed(4); });
    if (a && b2) out.dot = +(a[0] * b2[0] + a[1] * b2[1] + a[2] * b2[2]).toFixed(6);
    out.sphereLen = G.sphere && G.sphere.cells ? G.sphere.cells.length : null;
    out.mapLen = G.mapSphere && G.mapSphere.cells ? G.mapSphere.cells.length : null;
    out.villages = Object.keys((G.state.villages) || {}).slice(0, 5);
    out.camps = G.camp && G.camp.found ? Object.keys(G.camp.found() || {}).slice(0, 5) : null;
    out.plants = (G.resource && G.resource.plantsOf) ? (G.resource.plantsOf(null, G.state.mapPlanetId != null ? G.state.mapPlanetId : null) || []).slice(0, 5).map(function (e) { return { ci: e.ci, type: e.type }; }) : null;
    out.marks = (G.worldmark && G.worldmark.openPoints) ? (G.worldmark.openPoints() || []).slice(0, 5).map(function (e) { return { ci: e.ci, dir: !!e.dir }; }) : null;
    var up = (G.map3d.playerPose ? G.map3d.playerPose().dir : [0,1,0]);
    var mb = G.minimap.basisOf(up);
    var ab = (G.map3d.avatarBasis ? G.map3d.avatarBasis(up) : null);
    out.basis = ab ? {
      eastDot: +(mb.east[0]*ab.east[0]+mb.east[1]*ab.east[1]+mb.east[2]*ab.east[2]).toFixed(4),
      northDot: +(mb.north[0]*(-ab.south[0])+mb.north[1]*(-ab.south[1])+mb.north[2]*(-ab.south[2])).toFixed(4),
      mmEast: mb.east.map(function(x){return +x.toFixed(3)}), abEast: ab.east.map(function(x){return +x.toFixed(3)}),
      mmNorth: mb.north.map(function(x){return +x.toFixed(3)}), abNorth: [-ab.south[0],-ab.south[1],-ab.south[2]].map(function(x){return +x.toFixed(3)})
    } : 'no avatarBasis';
    var mm = G.minimap.spots(G.map3d);
    out.spots = mm.slice(0, 12).map(function (s) { return { kind: s.kind, label: s.label, ci: s.ci }; });
    return out;
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
