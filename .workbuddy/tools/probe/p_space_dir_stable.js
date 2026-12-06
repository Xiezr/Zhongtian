'use strict';
/* P0.5 太空方向稳定：同一机头、不同位置，太阳系固定参考 bearing 应不变 */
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
  await p.evaluate(() => { GAME.newGame({ name: 'Dir', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.map3d._fly && GAME.sphere))) break; await sleep(250); }
  await sleep(1000);
  const out = await p.evaluate(() => {
    const M = GAME.map3d, SP = GAME.sphere, R = M.R || 300;
    const c = GAME.currentCity(), dir = SP.cells[c.ci].dir;
    /* 世界北向（固定机头）：用 dir 的切向构造一个固定 head */
    let tx = -dir[2], ty = 0, tz = dir[0];
    let tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const head = [tx, ty, tz], up = [dir[0], dir[1], dir[2]];
    const samples = [];
    /* 同一机头、沿轨道不同经度/高度的 6 个位置 */
    for (let k = 0; k < 6; k++) {
      const a = k * 0.7;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ux = dir[0] * ca + tx * sa, uy = dir[1] * ca + ty * sa, uz = dir[2] * ca + tz * sa;
      const r = R + 900 + k * 300;
      M._fly.pos = [ux * r, uy * r, uz * r];
      M._fly.head = head.slice();
      M._fly.up = up.slice();
      M._fly.phase = 'cruise'; M._fly.active = true;
      const n = M._flyNavState ? M._flyNavState() : null;
      samples.push(n ? { bearing: +n.bearing.toFixed(2), bearingPlanet: +n.bearingPlanet.toFixed(2), dir8: n.dir8, alt: +n.alt.toFixed(1) } : null);
    }
    const bearings = samples.map(s => s && s.bearing).filter(v => typeof v === 'number');
    const spread = bearings.length ? +(Math.max(...bearings) - Math.min(...bearings)).toFixed(3) : null;
    return { samples, spread };
  });
  console.log(JSON.stringify({ errs, out }, null, 1));
  await b.close();
})();
