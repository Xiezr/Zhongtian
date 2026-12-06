'use strict';
/* 2026-12-05 · 地表覆盖诊断（基底层暴露）
   只读：检查 surfPlate/surfTerrain 的 uv/贴图/顶点色，并采样屏幕拾取顶面网格。
   用法：NODE_PATH=<node_modules> node .workbuddy/tools/probe/p_terrain_coverage.js */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'Coverage', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 160; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.map3d._cam))) break;
    await sleep(250);
  }
  await sleep(1000);
  /* 进入地表，等 surfaceLayer 建好 */
  await p.evaluate(() => { try { GAME.map3d.surfaceMode(true); } catch (e) { } });
  await sleep(1600);

  const info = await p.evaluate(() => {
    const M = GAME.map3d, cam = M._cam, scene = M._globe && M._globe.parent;
    if (!scene) return { err: 'no scene' };
    const root = scene.getObjectByName('surfaceLayer');
    if (!root) return { err: 'no surfaceLayer' };
    function desc(o) {
      if (!o) return null;
      const g = o.geometry, m = o.material;
      let uv = null;
      try {
        const a = g && g.attributes && g.attributes.uv;
        if (a) {
          let mn = 1e9, mx = -1e9;
          for (let i = 0; i < Math.min(a.count * 2, 4000); i++) { const v = a.array[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
          uv = { n: a.count, min: +mn.toFixed(3), max: +mx.toFixed(3) };
        }
      } catch (e) { }
      let map = null;
      try {
        if (m && m.map) {
          const im = m.map.image;
          map = { w: im && im.width, h: im && im.height, repeat: m.map.repeat ? [m.map.repeat.x, m.map.repeat.y] : null };
        }
      } catch (e) { }
      return { name: o.name, visible: o.visible, uv: uv, map: map, vcol: !!(m && m.vertexColors), transparent: !!(m && m.transparent) };
    }
    const plate = root.getObjectByName('surfPlate');
    const terr = root.getObjectByName('surfTerrain');
    /* 屏幕采样：从相机经 NDC 网格拾取，第一条命中网格名 */
    let hits = {};
    try {
      const ray = new THREE.Raycaster();
      for (let sx = -0.9; sx <= 0.9; sx += 0.2) {
        for (let sy = -0.9; sy <= 0.9; sy += 0.2) {
          ray.setFromCamera({ x: sx, y: sy }, cam);
          const hs = ray.intersectObjects(root.children, true);
          let nm = 'none';
          if (hs.length) {
            let o = hs[0].object; while (o && !o.name && o.parent) o = o.parent;
            nm = (o && o.name) || 'unnamed';
          }
          hits[nm] = (hits[nm] || 0) + 1;
        }
      }
    } catch (e) { hits = { err: String(e && e.message) }; }
    return { plate: desc(plate), terrain: desc(terr), hits: hits,
      layers: root.children.map(function (o) { return o.name || 'unnamed'; }) };
  });
  console.log(JSON.stringify(info, null, 1));
  console.log('ERRS', JSON.stringify(errs));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/terrain-coverage.png' });
  await b.close();
})();
