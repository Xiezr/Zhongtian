'use strict';
/* P1-22 据点远景抽稀：近地全量、远景 1/8，己方据点不抽 */
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 240)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => { GAME.newGame({ name: 'LOD', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 200; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.sphere))) break; await sleep(250); }
  await sleep(1200);
  /* 强制一次 marker 重建（探针常在 marker 首次构建前就抓到空的 _settles） */
  await p.evaluate(() => {
    const M = GAME.map3d, cv = document.getElementById('mapCanvas');
    try { M.rebuild(); if (cv) M.render(cv); } catch (e) { }
  });
  await sleep(1800);
  await sleep(1200);
  const out = await p.evaluate(() => {
    const M = GAME.map3d, R = M.R || 300;
    function countFort() {
      const im = (M._towns || []).filter(function (o) { return o.userData && o.userData.settleGroup === 'fort'; })[0];
      return im ? im.count : -1;
    }
    const all = (M._settles && M._settles.fort) ? M._settles.fort.length : 0;
    const allAfter = all;
    /* 探针只验 LOD 抽样：临时全图可见，避免新局只有 2 个据点没雾 */
    try { if (GAME.fog) GAME.fog.get = function () { return 1; }; } catch (eF) { }
    const st = GAME.state || {};
    const fortKeys = Object.keys(st.forts || {});
    const planets = (GAME.planetsOf ? GAME.planetsOf() : []).map(function (x) { return x.id; });
    const mp = GAME.mapPlanetOf ? GAME.mapPlanetOf() : null;
    let cands = -1, firstFort = null;
    try {
      const cc = GAME.map._fortCandidates();
      cands = cc.length;
      firstFort = cc.length ? GAME.map.fortAt(cc[0]) : null;
      /* 探针经常在 marker 首次构建前抓到空 _settles；用候选格补一份等价输入验 LOD */
      if (M._settles && !(M._settles.fort || []).length && cc.length) {
        M._settles.fort = cc.map(function (ci) { return { ci: ci, lv: 1 + (ci % 10) }; });
      }
    } catch (e) { }
    let tileInfo = null;
    try {
      const cv = document.getElementById('mapCanvas');
      tileInfo = { canvas: cv ? [cv.width, cv.height] : null, settlements: all };
    } catch (e) { }
    M.camO.dist = R + 10;
    M.rebuildTowns();
    const near = { k: M.townLodK ? M.townLodK() : null, count: countFort(), stats: M._townLodStats || null };
    M.camO.dist = R * 2.9;
    M.rebuildTowns();
    const far1 = { k: M.townLodK ? M.townLodK() : null, count: countFort(), stats: M._townLodStats || null };
    M.rebuildTowns();
    const far2 = { k: M.townLodK ? M.townLodK() : null, count: countFort(), stats: M._townLodStats || null };
    return { all, allAfter, near, far1, far2, deterministic: far1.count === far2.count,
      stateForts: fortKeys.length, sampleFortKeys: fortKeys.slice(0, 4), planets,
      mapPlanet: mp ? mp.id : null, settlesKeys: M._settles ? Object.keys(M._settles) : null,
      cands, firstFort: firstFort ? { ci: firstFort.ci, lv: firstFort.level, name: firstFort.name } : null,
      tileInfo };
  });
  console.log(JSON.stringify({ errs, out }, null, 1));
  const R = await p.evaluate(() => GAME.map3d.R || 300);
  async function shot(dist, name) {
    await p.evaluate((d) => {
      const M = GAME.map3d, cv = document.getElementById('mapCanvas');
      M.camO.dist = d; M.rebuildTowns(); if (cv) M.render(cv);
    }, dist);
    await sleep(350);
    await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/' + name });
  }
  await shot(R + 10, 'fort-lod-near.png');
  await shot(R * 2.9, 'fort-lod-far.png');
  console.log('SHOTS fort-lod-near.png fort-lod-far.png');
  await b.close();
})();
