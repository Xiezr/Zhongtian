'use strict';
/* 2026-12-05 · 地表相机独立性：右拖旋转相机不得重建/改变地形
   监视 M.rebuildSurf 调用数与 surfaceLayer 顶点校验和。 */
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => { GAME.newGame({ name: 'SurfCam', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.map3d._cam))) break; await sleep(250); }
  await sleep(900);
  await p.evaluate(() => {
    const M = GAME.map3d;
    try { M.surfaceMode(true); } catch (e) { }
    M._surfCamTest = { n: 0 };
    if (M.rebuildSurf && !M._origRebuildSurf) {
      M._origRebuildSurf = M.rebuildSurf;
      M.rebuildSurf = function () { M._surfCamTest.n++; return M._origRebuildSurf.apply(this, arguments); };
    }
  });
  await sleep(1500);
  const before = await p.evaluate(() => {
    const M = GAME.map3d, scene = M._globe && M._globe.parent;
    const root = scene && scene.getObjectByName('surfaceLayer');
    function sumOf(name) {
      if (!root) return null;
      const o = root.getObjectByName(name); if (!o || !o.geometry || !o.geometry.attributes.position) return null;
      const a = o.geometry.attributes.position.array;
      let s = 0;
      for (let i = 0; i < a.length; i += 7) s += a[i];
      return { n: a.length, s: +s.toFixed(3) };
    }
    return { terr: sumOf('surfTerrain'), plate: sumOf('surfPlate'),
      camQ: M._cam ? M._cam.quaternion.toArray().map(x => +x.toFixed(4)) : null,
      rebuilds: M._surfCamTest.n };
  });
  /* 右拖绕一圈 */
  const cx = 640, cy = 380;
  await p.mouse.move(cx, cy);
  await p.mouse.down({ button: 'right' });
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2;
    await p.mouse.move(cx + Math.cos(a) * 220, cy + Math.sin(a) * 120);
    await sleep(40);
  }
  await p.mouse.up({ button: 'right' });
  await sleep(600);
  const after = await p.evaluate(() => {
    const M = GAME.map3d, scene = M._globe && M._globe.parent;
    const root = scene && scene.getObjectByName('surfaceLayer');
    function sumOf(name) {
      if (!root) return null;
      const o = root.getObjectByName(name); if (!o || !o.geometry || !o.geometry.attributes.position) return null;
      const a = o.geometry.attributes.position.array;
      let s = 0;
      for (let i = 0; i < a.length; i += 7) s += a[i];
      return { n: a.length, s: +s.toFixed(3) };
    }
    return { terr: sumOf('surfTerrain'), plate: sumOf('surfPlate'),
      camQ: M._cam ? M._cam.quaternion.toArray().map(x => +x.toFixed(4)) : null,
      rebuilds: M._surfCamTest.n, surf: !!M._surf };
  });
  const qChanged = JSON.stringify(before.camQ) !== JSON.stringify(after.camQ);
  const terrSame = JSON.stringify(before.terr) === JSON.stringify(after.terr);
  const plateSame = JSON.stringify(before.plate) === JSON.stringify(after.plate);
  console.log(JSON.stringify({ before, after, qChanged, terrSame, plateSame,
    rebuildDelta: after.rebuilds - before.rebuilds, errs }, null, 1));
  await b.close();
})();
