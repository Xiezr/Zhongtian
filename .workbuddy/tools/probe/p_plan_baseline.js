'use strict';
/* 2026-12-05 · P1/P2/P3 验收基线（只读，不改产品）
   量：人物/相机/速度、内陆水系数量、城市覆盖率。
   用法：NODE_PATH=<node_modules> node .workbuddy/tools/probe/p_plan_baseline.js */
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
    GAME.newGame({ name: 'Baseline', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 160; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await sleep(250);
  }
  await sleep(1000);

  const out = await p.evaluate(() => {
    const M = GAME.map3d, SP = GAME.sphere, c = GAME.currentCity();
    const surf = {
      eye: M.SURF_EYE, camDist: M.SURF_CAM_DIST, camMin: M.SURF_CAM_MIN_DIST,
      walk: M.WALK_SPEED, flyCam: M.FLY_CAM_BACK, flyScreen: M.FLY_SCREEN_Y
    };
    const cells = (SP && SP.cells) || [];
    let sea = 0, inlandLake = 0, river = 0, lakeType = 0;
    cells.forEach(function (x) {
      if (!x) return;
      if (x.type === 'lake') { lakeType++; if ((x.e || 0) < 0) sea++; else inlandLake++; }
      if (x.type === 'river') river++;
    });
    const hyd = { total: cells.length, lakeType, sea, inlandLake, river,
      waterField: SP && SP.water ? Object.keys(SP.water).length : null };
    const n = (c.cells || []).length, built = (c.cells || []).filter(function (x) { return x && x.build; }).length;
    const city = { cells: n, built: built, coverage: +(built / Math.max(1, n)).toFixed(3) };
    return { surf: surf, hyd: hyd, city: city };
  });

  /* 街区人物（若可进） */
  const dist = await p.evaluate(() => {
    try {
      const c = GAME.currentCity();
      if (!GAME.district || !GAME.district.enter || c == null) return { err: 'no district' };
      const r = GAME.district.enter(c.ci, c);
      return { enter: !!(r && r.ok !== false) };
    } catch (e) { return { err: String(e && e.message) }; }
  });
  await sleep(900);
  const avatar = await p.evaluate(() => {
    try {
      const D = GAME.district;
      if (!D || !D.avatar || !D.avatar.grp) return null;
      var box = new THREE.Box3().setFromObject(D.avatar.grp);
      return { scale: D.AVATAR_SCALE, h: +(box.max.y - box.min.y).toFixed(3) };
    } catch (e) { return null; }
  });
  out.district = dist;
  out.avatar = avatar;
  out.errors = errs.length;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
