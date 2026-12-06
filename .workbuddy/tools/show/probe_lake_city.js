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
  await p.evaluate(function () { GAME.newGame({ name: 'LC', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (var i = 0; i < 150; i++) { var ready = await p.evaluate(function () { var e = document.querySelector('.boot-loading'); return !!GAME.map3d._globe && (!e || getComputedStyle(e).display === 'none' || e.offsetParent === null); }); if (ready) break; await p.waitForTimeout(200); }
  var r = await p.evaluate(function () {
    var M = GAME.map3d, SP = GAME.sphere, st = GAME.state; SP.ensureWater();
    var wm = SP.ensureWater(), lakeCi = -1;
    for (var k in wm) { if (wm[k].kind === 'lake') { lakeCi = +k; break; } }
    var city = st.cities[0];
    city.ci = lakeCi;                     /* 把现有城移到湖里，复现"湖上城" */
    city.self = true;
    var d = SP.cells[lakeCi].dir;
    st._avatar = { dir: [d[0], d[1], d[2]], h: 0, yaw: 0, v: [0, 0, 0], ci: lakeCi }; st._standCi = lakeCi;
    M.camO.dir = [d[0], d[1], d[2]]; M.camO.yaw = Math.atan2(d[0], d[2]); M.camO.pitch = Math.asin(d[1]);
    M.camO.dist = M.R + 30; M.camO.quat = null; M.camO._euler = null;
    try { M.buildCity3D(true); } catch (eB) { }
    M.surfaceMode(false);
    return { lakeCi: lakeCi, lvl: wm[lakeCi].lvl };
  });
  await p.waitForTimeout(1500);
  var scan = await p.evaluate(function () {
    var M = GAME.map3d, scene = M._globe.parent, out = { waterMax: 0, cityTop: null, blue: [] };
    var plate = null, root = scene.getObjectByName('city3d');
    if (root) root.traverse(function (o) { if (o.name === 'cityPlate') plate = o; });
    if (plate) { var bb = new THREE.Box3().setFromObject(plate); out.cityTop = +bb.max.y.toFixed(2); }
    scene.traverse(function (o) {
      if (o.name === 'surfWater' && o.geometry) {
        var pos = o.geometry.attributes.position.array;
        for (var i = 0; i < pos.length; i += 3) { var L = Math.hypot(pos[i], pos[i+1], pos[i+2]); if (L - M.R > out.waterMax) out.waterMax = L - M.R; }
      }
      if (!o.isMesh || !o.material || !o.material.color) return;
      var c = o.material.color;
      if (!(c.b > 0.22 && c.b > c.r * 1.15 && c.b > c.g * 1.05)) return;
      var bb2 = new THREE.Box3().setFromObject(o), sz = new THREE.Vector3(); bb2.getSize(sz);
      if (sz.y > 3) out.blue.push({ name: o.name, parent: o.parent && o.parent.name, size: [+sz.x.toFixed(1), +sz.y.toFixed(1), +sz.z.toFixed(1)] });
    });
    return out;
  });
  console.log('INFO ' + JSON.stringify(r));
  console.log('SCAN ' + JSON.stringify(scan));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 4)));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/lake-city.png' });
  await b.close();
})().catch(function (e) { console.error('ERR', e && (e.stack || e.message)); process.exit(1); });
