'use strict';
/* 自动出征/探路避水：水域判定唯一出口 + 目标拒绝 */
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
  await p.evaluate(() => { GAME.newGame({ name: 'Water', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 120; i++) { if (await p.evaluate(() => !!(GAME.sphere && GAME.sphere.cells && GAME.map3d))) break; await sleep(200); }
  await sleep(800);
  const out = await p.evaluate(() => {
    const SP = GAME.sphere, cfg = { target: 'wild', maxLevel: 15 };
    let waterCi = -1, landCi = -1;
    if (SP.waterAt) {
      for (let ci = 0; ci < SP.cells.length; ci++) {
        if (SP.cells[ci] && SP.cells[ci].type === 'city') continue;
        if (SP.waterAt(ci)) { if (waterCi < 0) waterCi = ci; }
        else if (landCi < 0 && SP.cells[ci] && SP.cells[ci].type !== 'lake' && SP.cells[ci].type !== 'ocean') landCi = ci;
        if (waterCi >= 0 && landCi >= 0) break;
      }
    }
    return {
      hasWaterAt: !!(SP && SP.waterAt),
      waterCi, landCi,
      isWaterWater: waterCi >= 0 ? GAME.isWaterCi(waterCi) : null,
      isWaterLand: landCi >= 0 ? GAME.isWaterCi(landCi) : null,
      targetWaterWild: waterCi >= 0 ? GAME.autoMarchTargetAt(cfg, waterCi, 1) : 'n/a',
      targetWaterFort: waterCi >= 0 ? GAME.autoMarchTargetAt({ target: 'fort', maxLevel: 15 }, waterCi, 1) : 'n/a',
      targetLand: landCi >= 0 ? GAME.autoMarchTargetAt(cfg, landCi, 1) : 'n/a'
    };
  });
  console.log(JSON.stringify({ errs, out }, null, 1));
  await b.close();
})();
