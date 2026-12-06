'use strict';
/* 近地巡航定高：不按 W/S 时高度不变；W/S 才接管 */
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
  await p.evaluate(() => { GAME.newGame({ name: 'Hold', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.map3d._fly && GAME.sphere))) break; await sleep(250); }
  await sleep(1000);
  const setup = await p.evaluate(() => {
    const M = GAME.map3d, c = GAME.currentCity(), SP = GAME.sphere, R = M.R || 300;
    const dir = SP.cells[c.ci].dir;
    let tx = -dir[2], ty = 0, tz = dir[0]; let tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const r = R + 30;
    M._fly.pos = [dir[0] * r, dir[1] * r, dir[2] * r];
    M._fly.head = [tx, ty, tz];
    M._fly.up = [dir[0], dir[1], dir[2]];
    M._fly.phase = 'cruise'; M._fly.active = true; M._fly.v = 20; M._fly.vt = 20;
    M._fly.vvec = [tx * 20, ty * 20, tz * 20];
    M._fly.goto = null; M._fly.altLock = null; M._fly.cruiseLock = 0; M._fly._groundOn = 0;
    try { M.surfaceMode(false); } catch (eS) { }
    M.FOLLOW = false;
    return { dir, R, r };
  });
  await sleep(1400);
  const a0 = await p.evaluate(() => { const n = GAME.map3d._flyNavState(); const M = GAME.map3d; return { alt: n && +n.alt.toFixed(2), hold: M._fly.holdR, v: M._fly.v, phase: M._fly.phase, active: !!M._fly.active, surf: !!M._surf, follow: !!M.FOLLOW, onShip: M._onShipNow ? !!M._onShipNow() : null }; });
  /* Q 加速，不碰 W/S：高度应不变 */
  await p.keyboard.down('q'); await sleep(1000); await p.keyboard.up('q'); await sleep(500);
  const a1 = await p.evaluate(() => { const n = GAME.map3d._flyNavState(); return { alt: n && +n.alt.toFixed(2), hold: GAME.map3d._fly.holdR, v: GAME.map3d._fly.v, lock: GAME.map3d._fly.cruiseLock, altLock: GAME.map3d._fly.altLock }; });
  /* W 抬头：高度应变化 */
  await p.keyboard.down('w'); await sleep(700); await p.keyboard.up('w'); await sleep(2600);
  const a2 = await p.evaluate(() => { const n = GAME.map3d._flyNavState(); return { alt: n && +n.alt.toFixed(2), hold: GAME.map3d._fly.holdR, v: GAME.map3d._fly.v, pitchMan: +((GAME.map3d._fly.pitchMan || 0)).toFixed(3) }; });
  await sleep(900);
  const a3 = await p.evaluate(() => { const n = GAME.map3d._flyNavState(); return { alt: n && +n.alt.toFixed(2), hold: GAME.map3d._fly.holdR, lock: GAME.map3d._fly.cruiseLock, altLock: GAME.map3d._fly.altLock }; });
  console.log(JSON.stringify({ errs, setup, a0, a1, a2, a3,
    stableNoWS: a0.alt != null && a1.alt != null && Math.abs(a1.alt - a0.alt) < 2,
    wsChanged: a2.alt != null && a1.alt != null && Math.abs(a2.alt - a1.alt) > 0.2,
    stableAfterWS: a2.alt != null && a3.alt != null && Math.abs(a3.alt - a2.alt) < 2 }, null, 1));
  await b.close();
})();
