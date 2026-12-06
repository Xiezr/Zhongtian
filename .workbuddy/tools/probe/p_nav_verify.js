'use strict';
/* 2026-12-05 · 导航/跃迁/空间边界验收
   复现：目标正上方 471m 误报“已抵达”；无目的地高速度是否自动跃迁；空间半径。 */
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
  await p.evaluate(() => { GAME.newGame({ name: 'Nav', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.map3d._fly && GAME.sphere))) break; await sleep(250); }
  await sleep(1000);

  const setup = await p.evaluate(() => {
    const M = GAME.map3d, c = GAME.currentCity(), SP = GAME.sphere;
    const dir = SP.cells[c.ci] && SP.cells[c.ci].dir;
    const R = M.R || 300;
    /* 城市正上方 471m，但水平偏 5m（留一个非零切向，避免 goto 投影为 0） */
    var tx = dir[1] * 0 - dir[2] * 1, ty = dir[2] * 0 - dir[0] * 0, tz = dir[0] * 1 - dir[1] * 0;
    var tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const r = R + 471, off = 5;
    M._fly.pos = [dir[0] * r + tx * off, dir[1] * r + ty * off, dir[2] * r + tz * off];
    /* 机头指向城市（切向 -t），水平角≈0 → 旧逻辑会误判抵达 */
    M._fly.head = [-tx, -ty, -tz];
    M._fly.up = [dir[0], dir[1], dir[2]];
    M._fly.phase = 'cruise'; M._fly.active = true; M._fly.v = 20; M._fly.vt = 20;
    M._fly.vvec = [-tx * 20, -ty * 20, -tz * 20];
    M._fly.goto = null; M._fly.gotoDist = null;
    const ok = M.flyGotoCity ? M.flyGotoCity() : null;
    return { ok: !!ok, dir, R, city: c.name, pos: M._fly.pos };
  });
  await sleep(900);
  const after = await p.evaluate(() => {
    const M = GAME.map3d, c = GAME.currentCity(), SP = GAME.sphere;
    const dir = SP.cells[c.ci].dir, R = M.R || 300;
    const ship = M._fly.pos, ground = [dir[0] * R, dir[1] * R, dir[2] * R];
    const d3 = Math.hypot(ship[0] - ground[0], ship[1] - ground[1], ship[2] - ground[2]);
    const nav = M._flyNavState ? M._flyNavState() : null;
    return { goto: M._fly.goto ? 'on' : 'null', gotoDist: M._fly.gotoDist,
      dist3D: +d3.toFixed(1), agl: M._fly.agl, toast: (document.getElementById('toast') || {}).textContent || '',
      nav: nav, hud: (document.getElementById('fly-hud') || {}).textContent || '',
      sys: (GAME.system ? { EXTENT: GAME.system.EXTENT, SPACE_R: GAME.system.SPACE_R, SUN: GAME.system.SUN && GAME.system.SUN.dist } : null) };
  });
  /* 无目的地高速：按 Q 看是否自动 warp */
  await p.evaluate(() => {
    const M = GAME.map3d, c = GAME.currentCity(), dir = GAME.sphere.cells[c.ci].dir, R = M.R || 300;
    const r = R + 2000;
    M._fly.pos = [dir[0] * r, dir[1] * r, dir[2] * r];
    M._fly.phase = 'cruise'; M._fly.active = true; M._fly.goto = null; M._fly.warp = 0;
    M._fly.v = 80; M._fly.vt = 80;
  });
  await p.keyboard.down('q'); await sleep(900); await p.keyboard.up('q');
  const warp = await p.evaluate(() => ({ warp: GAME.map3d._fly.warp, v: GAME.map3d._fly.v, goto: GAME.map3d._fly.goto ? 'on' : 'null' }));

  console.log('SETUP', JSON.stringify(setup));
  console.log('AFTER_GOTO', JSON.stringify(after));
  console.log('WARP_NO_TARGET', JSON.stringify(warp));
  console.log('ERRS', JSON.stringify(errs));
  await b.close();
})();
