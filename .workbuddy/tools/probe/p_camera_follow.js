'use strict';
/* 相机跟随复核：地表 / 飞行 / 街区 三种态，相机与人物/机体相对偏移是否保持 */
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
  await p.evaluate(() => { GAME.newGame({ name: 'Cam', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.sphere))) break; await sleep(250); }
  await sleep(1200);
  const pose = () => p.evaluate(() => {
    const M = GAME.map3d, R = M.R || 300, pp = M.playerPose(), cam = M._cam;
    const pw = pp ? [pp.dir[0] * (R + pp.h), pp.dir[1] * (R + pp.h), pp.dir[2] * (R + pp.h)] : null;
    const ship = M._fly && M._fly.pos;
    return { surf: !!M._surf, follow: !!M.FOLLOW, onShip: M._onShipNow ? !!M._onShipNow() : null,
      cam: cam ? cam.position.toArray().map(v => +v.toFixed(2)) : null, player: pw && pw.map(v => +v.toFixed(2)),
      ship: ship ? ship.map(v => +v.toFixed(2)) : null, dist: +(M.camO.dist || 0).toFixed(2) };
  });
  const vec = (a, b) => (a && b) ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : null;

  /* 1) 地表：W 走 0.8s，相机应保持相对偏移 */
  await p.evaluate(() => { try { GAME.map3d.surfaceMode(true); } catch (e) { } });
  await sleep(1400);
  const s0 = await pose();
  await p.keyboard.down('w'); await sleep(800); await p.keyboard.up('w'); await sleep(400);
  const s1 = await pose();
  const sFollow = s0.cam && s1.cam && s0.player && s1.player
    ? { camMove: +vec(s0.cam, s1.cam).toFixed(2), playerMove: +vec(s0.player, s1.player).toFixed(2),
        offset0: +vec(s0.cam, s0.player).toFixed(2), offset1: +vec(s1.cam, s1.player).toFixed(2) } : null;

  /* 2) 飞行：Q 加速，机体前进，相机应跟住机体 */
  const f0 = await p.evaluate(() => {
    const M = GAME.map3d, c = GAME.currentCity(), SP = GAME.sphere, R = M.R || 300;
    const dir = SP.cells[c.ci].dir;
    let tx = -dir[2], ty = 0, tz = dir[0]; let tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const r = R + 30;
    M._fly.pos = [dir[0] * r, dir[1] * r, dir[2] * r];
    M._fly.head = [tx, ty, tz]; M._fly.up = [dir[0], dir[1], dir[2]];
    M._fly.phase = 'cruise'; M._fly.active = true; M._fly.v = 20; M._fly.vt = 20;
    M._fly.vvec = [tx * 20, ty * 20, tz * 20];
    M._fly.goto = null; M._fly.altLock = null; M._fly.cruiseLock = 0; M._fly._groundOn = 0;
    try { M.surfaceMode(false); } catch (e) { }
    M.FOLLOW = false;
    return true;
  });
  await sleep(900);
  const p0 = await pose();
  await p.keyboard.down('q'); await sleep(900); await p.keyboard.up('q'); await sleep(500);
  const p1 = await pose();
  const flyFollow = (p0.cam && p1.cam && p0.ship && p1.ship) ? {
    camMove: +vec(p0.cam, p1.cam).toFixed(2), shipMove: +vec(p0.ship, p1.ship).toFixed(2),
    offset0: +vec(p0.cam, p0.ship).toFixed(2), offset1: +vec(p1.cam, p1.ship).toFixed(2)
  } : null;

  /* 3) 街区：W 走 0.8s，相机跟人 */
  const enter = await p.evaluate(() => {
    const M = GAME.map3d, D = GAME.district, c = GAME.currentCity(), SP = GAME.sphere;
    const dir = SP.cells[c.ci].dir;
    M.setPlayerPose({ dir: [dir[0], dir[1], dir[2]], h: M._groundAtUnit(dir) || 0, yaw: 0, v: [0, 0, 0], ci: c.ci });
    return { ok: !!(D.enter && D.enter(c.ci, c) || {}).ok, active: !!D.active };
  });
  await sleep(1200);
  const d0 = await pose();
  await p.keyboard.down('w'); await sleep(800); await p.keyboard.up('w'); await sleep(400);
  const d1 = await pose();
  const dFollow = (d0.cam && d1.cam) ? { camMove: +vec(d0.cam, d1.cam).toFixed(2) } : null;

  console.log(JSON.stringify({ errs, s0, s1, sFollow, p0, p1, flyFollow, enter, d0, d1, dFollow }, null, 1));
  await b.close();
})();
