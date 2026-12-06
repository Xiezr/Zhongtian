'use strict';
/* 2026-12-05 · 登机闭环复现：落地→下机→再登机 / 召回→登机
   记录 phase、玩家-机体距离、F 是否生效、toast 原因。
   用法：NODE_PATH=<node_modules> node .workbuddy/tools/probe/p_board_cycle.js */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'Board', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 160; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.map3d._fly))) break;
    await sleep(250);
  }
  await sleep(1200);

  const st = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly || {};
    const near = M._parkedShipNear ? M._parkedShipNear(99999) : null;
    const toast = (document.getElementById('toast') || {}).textContent || '';
    return { phase: f.phase, active: !!f.active, on: !!(M._onShipNow && M._onShipNow()),
      dist: near ? +near.dist.toFixed(2) : null, toast: toast.slice(0, 60) };
  });
  const nearShip = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const L = Math.hypot(f.pos[0], f.pos[1], f.pos[2]) || 1;
    const d = [f.pos[0] / L, f.pos[1] / L, f.pos[2] / L];
    M.setPlayerPose({ dir: d, h: M._groundAtUnit(d) || 0, yaw: 0, v: [0, 0, 0], ci: null });
  });
  const away = () => p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose();
    const d = [pp.dir[0], pp.dir[1], pp.dir[2]];
    /* 沿切平面挪一点 */
    const up = d.slice();
    const t = new THREE.Vector3(0, 1, 0).cross(new THREE.Vector3(up[0], up[1], up[2])).normalize();
    const d2 = new THREE.Vector3(up[0], up[1], up[2]).addScaledVector(t, 0.06).normalize();
    M.setPlayerPose({ dir: [d2.x, d2.y, d2.z], h: M._groundAtUnit([d2.x, d2.y, d2.z]) || 0, yaw: 0, v: [0, 0, 0], ci: null });
  });
  const waitPhase = async (want, ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const s = await st();
      if (want.indexOf(s.phase) >= 0) return s;
      await sleep(200);
    }
    return await st();
  };

  const out = {};
  await nearShip();
  await p.keyboard.press('f'); await sleep(400);
  out.board1 = await st();
  await p.keyboard.press('r');
  out.cruise = await waitPhase(['cruise'], 40000);
  await p.keyboard.press('r');
  out.landed = await waitPhase(['landed', 'dock'], 40000);
  await p.keyboard.press('f'); await sleep(600);
  out.exit1 = await st();

  /* 下机后立刻再登机（不走近） */
  await p.keyboard.press('f'); await sleep(500);
  out.board2 = await st();

  /* 走近再登机 */
  await nearShip();
  await p.keyboard.press('f'); await sleep(500);
  out.board3 = await st();
  if (out.board3.phase === 'boarded') { await p.keyboard.press('f'); await sleep(500); }

  /* 挪远 → 召回 → 登机 */
  await away(); await sleep(400);
  out.beforeRecall = await st();
  await p.evaluate(() => { try { GAME.map3d.recallShip(); } catch (e) { } });
  await sleep(2600);
  out.afterRecall = await st();
  await p.keyboard.press('f'); await sleep(500);
  out.board4 = await st();

  console.log(JSON.stringify(out, null, 1));
  console.log('ERRS', JSON.stringify(errs));
  await b.close();
})();
