'use strict';
/* 2026-12-05 · 起飞后定住/全黑 复现探针
   用法：NODE_PATH=<node_modules> node .workbuddy/tools/probe/p_fly_freeze.js */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = [], cons = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 300)));
  p.on('console', m => { if (m.type() === 'error') cons.push(String(m.text()).slice(0, 300)); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'FlyFreeze', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 });
    GAME.ui.enterGame();
    GAME.ui.setView('map');
  });
  for (let i = 0; i < 160; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await sleep(250);
  }
  await sleep(1500);

  const st = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly || {};
    const d = M._debug ? M._debug() : null;
    return {
      phase: f.phase, active: !!f.active, v: f.v, vt: f.vt, agl: f.agl,
      vvec: f.vvec ? f.vvec.map(x => +x.toFixed(3)) : null,
      pos: f.pos ? f.pos.map(x => +x.toFixed(3)) : null,
      hidden: document.hidden, vis: document.visibilityState,
      flErr: M._flErr1 || null, model: M.FLY_MODEL,
      ndc: M._shipNdc ? M._shipNdc() : null,
      cam: d ? d.cam : null, player: d ? d.player : null,
      surf: !!M._surf, on: !!(M._onShipNow && M._onShipNow())
    };
  });
  const nearShip = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const L = Math.hypot(f.pos[0], f.pos[1], f.pos[2]) || 1;
    const d = [f.pos[0] / L, f.pos[1] / L, f.pos[2] / L];
    M.setPlayerPose({ dir: d, h: M._groundAtUnit(d) || 0, yaw: 0, v: [0, 0, 0], ci: null });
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

  await nearShip();
  await p.keyboard.press('f');
  await sleep(400);
  console.log('BOARD ', JSON.stringify(await st()));

  await p.keyboard.press('r');
  const s1 = await waitPhase(['cruise'], 40000);
  console.log('CRUISE ', JSON.stringify(s1));

  /* 先测 Q（真实前进油门）3 秒，再测 W（俯仰）2 秒 */
  await p.keyboard.down('q');
  const qSamples = [];
  for (let i = 0; i < 6; i++) {
    await sleep(500);
    qSamples.push(await st());
  }
  await p.keyboard.up('q');
  await p.keyboard.down('w');
  const wSamples = [];
  for (let i = 0; i < 4; i++) {
    await sleep(500);
    wSamples.push(await st());
  }
  await p.keyboard.up('w');
  const samples = qSamples.concat(wSamples);
  console.log('Q_SAMPLES', JSON.stringify(qSamples));
  console.log('W_SAMPLES', JSON.stringify(wSamples));
  const last = samples[samples.length - 1];
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const qMove = dist(qSamples[0].pos, qSamples[qSamples.length - 1].pos);
  const wMove = dist(wSamples[0].pos, wSamples[wSamples.length - 1].pos);
  console.log('ERR', JSON.stringify(errs.slice(0, 5)));
  console.log('CONS', JSON.stringify(cons.slice(0, 5)));

  /* 再按 R：若仍能降落，说明渲染/输入没死；若 phase 不变，记录 */
  await p.keyboard.press('r');
  await sleep(1200);
  console.log('AFTER_R', JSON.stringify(await st()));

  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/fly-freeze.png' });
  await b.close();
  console.log('RESULT', JSON.stringify({
    phase: last.phase, qMove: +qMove.toFixed(2), wMove: +wMove.toFixed(2),
    vQ: qSamples[qSamples.length - 1].v, aglQ: qSamples[qSamples.length - 1].agl,
    aglW: wSamples[wSamples.length - 1].agl,
    visibility: last.vis, hidden: last.hidden,
    errors: errs.length, consoleErrors: cons.length
  }));
  process.exit(errs.length ? 1 : 0);
})();
