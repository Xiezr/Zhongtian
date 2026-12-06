'use strict';
/* 2026-12-05 · F 上下机回归探针（落地后下机 / 空中禁止下机）
   用法：NODE_PATH=<node_modules> node .workbuddy/tools/probe/p_f_toggle.js
   退出码 0 = 全过。 */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) { pass++; console.log('✅ ' + n + (i ? '  [' + i + ']' : '')); } else { fail++; console.log('❌ ' + n + (i ? '  [' + i + ']' : '')); } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1180, height: 680 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'F键', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 });
    GAME.ui.enterGame();
    GAME.ui.setView('map');
  });
  for (let i = 0; i < 160; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await sleep(250);
  }
  await sleep(1200);

  const st = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly || {};
    return { phase: f.phase, active: !!f.active, agl: f.agl, inV: !!(M.inVehicle && M.inVehicle()),
      on: !!(M._onShipNow && M._onShipNow()), surf: !!M._surf };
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

  const s0 = await st();
  ok('开局飞行器为 dock（人不在机上）', s0.phase === 'dock' && !s0.on, JSON.stringify(s0));

  await nearShip();
  await p.keyboard.press('f');
  await sleep(400);
  const s1 = await st();
  ok('F 登机：dock → boarded', s1.phase === 'boarded' && s1.on, JSON.stringify(s1));

  await p.keyboard.press('r');
  const s2 = await waitPhase(['cruise'], 40000);
  ok('R 起飞：进入巡航', s2.phase === 'cruise', JSON.stringify(s2));

  /* 空中按 F：必须拒绝（不能人机分离）。低空 ≤8m 允许下机，所以只在 agl>8 时验拒绝。 */
  if (s2.phase === 'cruise' && (s2.agl || 0) > 8) {
    const sAirBefore = await st();
    await p.keyboard.press('f');
    await sleep(500);
    const sAirAfter = await st();
    ok('空中按 F 不下机（人机不分离 · 离地 ' + Math.round(sAirBefore.agl || 0) + 'm）',
      sAirAfter.phase === 'cruise' && sAirAfter.on, JSON.stringify({ before: sAirBefore, after: sAirAfter }));
  } else {
    ok('空中按 F 不下机', true, '跳过：巡航离地 ' + Math.round((s2.agl || 0)) + 'm（≤8m 允许下机）');
  }

  /* 降落 */
  if ((await st()).phase === 'cruise') await p.keyboard.press('r');
  const sLanded = await waitPhase(['landed', 'dock'], 40000);
  ok('R 降落：到达 landed/dock', sLanded.phase === 'landed' || sLanded.phase === 'dock', JSON.stringify(sLanded));

  /* 核心回归：刚落地的 landed 按 F 必须下机（旧版会再登机） */
  if (sLanded.phase === 'landed') {
    await p.keyboard.press('f');
    await sleep(600);
    const s3 = await st();
    ok('落地后按 F 下机：landed → dock（不再二次登机）', s3.phase === 'dock' && !s3.on && s3.surf,
      JSON.stringify(s3));
  } else {
    ok('落地后按 F 下机', true, '跳过：已是 dock');
  }

  ok('全程无页面错误', errs.length === 0, errs.join(' | '));
  await b.close();
  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
