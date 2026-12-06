'use strict';
/* 自动寻路遇玩家输入必须立刻让位 */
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
  await p.evaluate(() => { GAME.newGame({ name: 'NavCancel', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.map3d._fly && GAME.sphere))) break; await sleep(250); }
  await sleep(1000);
  /* 飞行：设置自动导航，按 Q 接管 */
  const fSet = await p.evaluate(() => {
    const M = GAME.map3d, c = GAME.currentCity(), SP = GAME.sphere, R = M.R || 300;
    const dir = SP.cells[c.ci].dir;
    let tx = -dir[2], ty = 0, tz = dir[0]; let tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const r = R + 30;
    M._fly.pos = [dir[0] * r, dir[1] * r, dir[2] * r];
    M._fly.head = [tx, ty, tz]; M._fly.up = [dir[0], dir[1], dir[2]];
    M._fly.phase = 'cruise'; M._fly.active = true; M._fly.v = 20; M._fly.vt = 20;
    M._fly.vvec = [tx * 20, ty * 20, tz * 20];
    M._fly.goto = [tx, ty, tz]; M._fly.navTarget = { name: '测试城', radius: 20, altBand: 15 };
    M._fly.altLock = null; M._fly.cruiseLock = 0; M._fly._groundOn = 0;
    try { M.surfaceMode(false); } catch (e) { }
    M.FOLLOW = false;
    return { goto: !!M._fly.goto, nav: !!M._fly.navTarget };
  });
  await sleep(300);
  await p.keyboard.down('q'); await sleep(300); await p.keyboard.up('q'); await sleep(300);
  const fAfter = await p.evaluate(() => ({ goto: !!GAME.map3d._fly.goto, nav: !!GAME.map3d._fly.navTarget, v: +GAME.map3d._fly.v.toFixed(1) }));

  /* 地表：设置 walkTo，按 W 接管 */
  await p.evaluate(() => { GAME.map3d.surfaceMode(true); });
  await sleep(1200);
  const wSet = await p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose(), ci = M.playerCi ? M.playerCi() : 0;
    const to = (ci + 20) % (GAME.sphere.cells.length - 1);
    const r = M.walkTo ? M.walkTo(to) : false;
    return { ok: !!r, walkTo: M._walkTo, hasPath: !!(M._walkPath && M._walkPath.length) };
  });
  await sleep(300);
  await p.keyboard.down('w'); await sleep(400); await p.keyboard.up('w'); await sleep(300);
  const wAfter = await p.evaluate(() => ({ walkTo: GAME.map3d._walkTo, hasPath: !!(GAME.map3d._walkPath && GAME.map3d._walkPath.length) }));

  console.log(JSON.stringify({ errs, fSet, fAfter, wSet, wAfter }, null, 1));
  await b.close();
})();
