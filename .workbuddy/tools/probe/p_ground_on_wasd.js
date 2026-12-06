'use strict';
/* 低空轨道按 WASD：应从飞行通道切到地面并真的走 */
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
  await p.evaluate(() => { GAME.newGame({ name: 'Ground', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.sphere))) break; await sleep(250); }
  await sleep(1200);
  await p.evaluate(() => {
    const M = GAME.map3d, R = M.R || 300;
    M.setFollow(false); M.surfaceMode(false);
    /* 用 setZoom 把**目标**离地设到 31m（直接写 camO.dist 会被下一帧覆盖） */
    const a = Math.log(M.ZOOM_MIN), b = Math.log(M.ZOOM_MAX);
    const frac = (Math.log(R + 31) - a) / (b - a);
    M.setZoom(frac);
  });
  await sleep(800);
  const before = await p.evaluate(() => {
    const M = GAME.map3d;
    const pp = M.playerPose();
    return { surf: !!M._surf, follow: !!M.FOLLOW, dist: +(M.camO.dist || 0).toFixed(2), zoomTarget: M._zoomTarget,
      h: pp ? +pp.h.toFixed(2) : null, dir: pp ? pp.dir.map(v => +v.toFixed(4)) : null };
  });
  await p.keyboard.down('w'); await sleep(800); await p.keyboard.up('w'); await sleep(300);
  const after = await p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose();
    return { surf: !!M._surf, follow: !!M.FOLLOW, dist: +(M.camO.dist || 0).toFixed(2),
      h: pp ? +pp.h.toFixed(2) : null, dir: pp ? pp.dir.map(v => +v.toFixed(4)) : null,
      toast: (document.getElementById('toast') || {}).textContent || '' };
  });
  /* 高空不能误触地面接管：W 仍走飞行/轨道通道 */
  await p.evaluate(() => {
    const M = GAME.map3d;
    M.setFollow(false); M.surfaceMode(false); M.setZoom(1);
  });
  await sleep(800);
  await p.keyboard.down('w'); await sleep(600); await p.keyboard.up('w'); await sleep(300);
  const high = await p.evaluate(() => {
    const M = GAME.map3d;
    return { surf: !!M._surf, follow: !!M.FOLLOW, dist: +(M.camO.dist || 0).toFixed(1) };
  });
  console.log(JSON.stringify({ errs, before, after, high }, null, 1));
  await b.close();
})();
