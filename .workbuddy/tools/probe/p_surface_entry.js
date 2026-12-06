'use strict';
/* 31m 低空应直接进地表：WASD 走人，右键仍能转相机 */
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
  await p.evaluate(() => { GAME.newGame({ name: 'Entry', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.sphere))) break; await sleep(250); }
  await sleep(1200);
  await p.evaluate(() => {
    const M = GAME.map3d, R = M.R || 300;
    M.setFollow(false); M.surfaceMode(false);
    const a = Math.log(M.ZOOM_MIN), b = Math.log(M.ZOOM_MAX);
    M.setZoom((Math.log(R + 31) - a) / (b - a));
  });
  await sleep(2600);
  const before = await p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose(), cam = M._cam || M._camObj && M._camObj();
    return { surf: !!M._surf, follow: !!M.FOLLOW, dist: +(M.camO.dist || 0).toFixed(2),
      yaw: M.camO ? +M.camO.yaw.toFixed(4) : null,
      orbitYaw: M._surfOrbitYaw == null ? null : +M._surfOrbitYaw.toFixed(4),
      camEl: M.SURF_CAM_EL == null ? null : +M.SURF_CAM_EL.toFixed(4),
      camPos: cam ? cam.position.toArray().map(v => +v.toFixed(2)) : null,
      onShip: M._onShipNow ? !!M._onShipNow() : null,
      agl: M._aglOf ? +M._aglOf().toFixed(2) : null,
      zoomTarget: M._zoomTarget, exitHold: M._surfExitHold, exitAt: M._surfExitAt,
      pose: pp ? { h: +pp.h.toFixed(2), dir: pp.dir.map(v => +v.toFixed(4)) } : null };
  });
  await p.keyboard.down('w'); await sleep(800); await p.keyboard.up('w'); await sleep(300);
  const walked = await p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose();
    return { surf: !!M._surf, dist: +(M.camO.dist || 0).toFixed(2),
      pose: pp ? { h: +pp.h.toFixed(2), dir: pp.dir.map(v => +v.toFixed(4)) } : null };
  });
  /* 右键拖 200px：地表应仍能绕角色转相机 */
  const r = await p.evaluate(() => { const b = document.getElementById('mapCanvas').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  await p.mouse.move(r.x, r.y);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(r.x + 120, r.y + 20, { steps: 8 });
  await p.mouse.up({ button: 'right' });
  await sleep(300);
  const turned = await p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose(), cam = M._cam || M._camObj && M._camObj();
    return { surf: !!M._surf, dist: +(M.camO.dist || 0).toFixed(2),
      yaw: M.camO ? +M.camO.yaw.toFixed(4) : null,
      orbitYaw: M._surfOrbitYaw == null ? null : +M._surfOrbitYaw.toFixed(4),
      camEl: M.SURF_CAM_EL == null ? null : +M.SURF_CAM_EL.toFixed(4),
      camPos: cam ? cam.position.toArray().map(v => +v.toFixed(2)) : null,
      pose: pp ? { h: +pp.h.toFixed(2), dir: pp.dir.map(v => +v.toFixed(4)) } : null };
  });
  /* 高空对照：不在地表 */
  await p.evaluate(() => { const M = GAME.map3d; M.setFollow(false); M.surfaceMode(false); M.setZoom(1); });
  await sleep(1000);
  const high = await p.evaluate(() => ({ surf: !!GAME.map3d._surf, dist: +(GAME.map3d.camO.dist || 0).toFixed(1) }));
  console.log(JSON.stringify({ errs, before, walked, turned, high }, null, 1));
  await b.close();
})();
