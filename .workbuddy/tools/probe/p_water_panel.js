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
  await p.evaluate(() => { GAME.newGame({ name: 'WaterPanel', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); });
  const r = await p.evaluate(() => {
    const SP = GAME.sphere, w = SP.ensureWater();
    const keys = Object.keys(w);
    var waterCi = -1, landCi = -1;
    for (var i = 0; i < keys.length; i++) { var ci = +keys[i]; if (SP.cells[ci] && SP.cells[ci].type !== 'city') { waterCi = ci; break; } }
    for (var j = 0; j < SP.cells.length; j++) { if (SP.cells[j] && SP.cells[j].type !== 'lake' && !SP.waterAt(j)) { landCi = j; break; } }
    GAME.ui.openLandModalCi(waterCi);
    var mw = (document.getElementById('modal-root') || {}).textContent || '';
    GAME.ui.closeAllModals();
    GAME.ui.openLandModalCi(landCi);
    var ml = (document.getElementById('modal-root') || {}).textContent || '';
    GAME.ui.closeAllModals();
    return { waterCi, landCi, waterText: mw.slice(0, 120), landText: ml.slice(0, 80),
      waterOk: /内陆水域/.test(mw) && /不可占领|不可建造/.test(mw),
      landOk: !/内陆水域/.test(ml) };
  });
  console.log(JSON.stringify(r));
  console.log('ERRS', JSON.stringify(errs));
  await b.close();
})();
