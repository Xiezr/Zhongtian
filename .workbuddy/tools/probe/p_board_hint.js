'use strict';
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME || 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => { GAME.newGame({ name: 'H', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.map3d._fly))) break; await sleep(250); }
  await sleep(1200);
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const L = Math.hypot(f.pos[0], f.pos[1], f.pos[2]) || 1;
    const d = [f.pos[0] / L, f.pos[1] / L, f.pos[2] / L];
    M.setPlayerPose({ dir: d, h: M._groundAtUnit(d) || 0, yaw: 0, v: [0, 0, 0], ci: null });
  });
  await sleep(900);
  const r = await p.evaluate(() => {
    const el = document.getElementById('interact-hint');
    const M = GAME.map3d;
    return { text: el ? el.textContent : null, display: el ? el.style.display : null, ready: M.boardReadinessOf() };
  });
  console.log(JSON.stringify(r));
  await b.close();
})().catch(e => { console.error(e.stack); process.exit(1); });
