'use strict';
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => {
    GAME.newGame({ name: 'Map2D', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 });
    GAME.ui.enterGame();
    if (GAME.map3d) GAME.map3d.enabled = false;   /* 强制 2D 兜底 */
    GAME.ui.setView('map');
    try { GAME.ui.renderMapCanvas(); } catch (e) { }
  });
  /* 等首次 3D 预构建结束，再强制 2D 渲染 */
  for (let i = 0; i < 60; i++) {
    const busy = await p.evaluate(() => {
      const r = document.querySelector('#modal-root');
      return !!(r && r.innerHTML && /正在构建星球/.test(r.innerHTML));
    });
    if (!busy) break;
    await sleep(300);
  }
  await p.evaluate(() => {
    try { GAME.ui.closeAllModals(); } catch (e) { }
    var bl = document.getElementById('boot-layer');
    if (bl) bl.style.display = 'none';
    var bl2 = document.getElementById('boot-title');
    if (bl2 && bl2.parentNode) bl2.parentNode.style.display = 'none';
    if (GAME.map3d) GAME.map3d.enabled = false;
    GAME.ui.renderMapCanvas();
  });
  await sleep(1200);
  const info = await p.evaluate(() => {
    const SP = GAME.sphere, s = SP.waterStats ? SP.waterStats() : null;
    return { water: s, cam: !!GAME.map3d && !!GAME.map3d.enabled };
  });
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/map2d-water.png' });
  console.log(JSON.stringify({ info, errs }));
  await b.close();
})();
