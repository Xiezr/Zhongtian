'use strict';
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1180, height: 700 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => { GAME.newGame({ name: 'Hydro', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); if (GAME.sphere && GAME.sphere.ensure) GAME.sphere.ensure(); });
  const r = await p.evaluate(() => {
    const SP = GAME.sphere; if (!SP || !SP.cells) return { err: 'no sphere' };
    const t0 = performance.now();
    const s1 = SP.waterStats();
    const t1 = performance.now();
    const s2 = SP.waterStats();
    let sea = 0, land = 0;
    SP.cells.forEach(c => { if (!c) return; if (c.type === 'lake' || (c.e || 0) < 0) sea++; else land++; });
    const sample = [];
    let n = 0;
    for (const k in SP.ensureWater()) { if (n++ < 5) sample.push({ ci: +k, w: SP.ensureWater()[k] }); }
    return { stats: s1, again: s2, ms: +(t1 - t0).toFixed(1), sea, land, sample,
      total: SP.cells.length, seed: GAME.state.map.seed };
  });
  console.log(JSON.stringify(r, null, 1));
  console.log('ERRS', JSON.stringify(errs));
  await b.close();
})();
