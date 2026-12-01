/* v158.98 分离实验：转向本身改不改高度？（老板「转向为什么会改变高度」）
 * 三阶段：
 *   S1 只按 A（不踩油门）—— 若 agl 不动，说明转向本身不改高度
 *   S2 同时按 Q + A     —— 若 agl 涨，说明是「速度定高度」在起作用
 *   S3 只按 Q（不转向） —— 对照：加速会不会同样抬高
 * 跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *   node .workbuddy/tools/probe/p_v15898_turn_alt.js > .workbuddy/tmp/p_v15898.log 2>&1
 */
'use strict';
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: 'T', cityName: '灰岗', mapSeed: 20260101 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 240; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);

  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const u = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]).normalize();
    var tan = new THREE.Vector3(0, 1, 0).cross(u); if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    const d2 = u.clone().addScaledVector(tan, 3 / M.R).normalize();
    const gh = M._groundAtUnit([d2.x, d2.y, d2.z]) || 0;
    M.setPlayerPose({ dir: [d2.x, d2.y, d2.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
  });
  await p.waitForTimeout(400);
  await p.click('#mapCanvas', { position: { x: 640, y: 420 } }).catch(() => { });
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(600);
  await p.keyboard.press('KeyR');
  await p.waitForTimeout(2600);

  const snap = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    return {
      ph: f.phase, agl: +(f.agl || 0).toFixed(1), v: +(f.v || 0).toFixed(1),
      altRate: +(f.altRate || 0).toFixed(3), lock: f.cruiseLock ? 1 : 0,
      holdR: +(M._fly.pos ? Math.hypot(f.pos[0], f.pos[1], f.pos[2]) : 0).toFixed(1),
      terr: +((function () { const n = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]).normalize(); return M.camFloorAt ? (M.camFloorAt([n.x, n.y, n.z]) || 0) : 0; })()).toFixed(1),
      altLock: f.altLock == null ? null : +f.altLock.toFixed(1),
      yaw: +(M._flyNavState && M._flyNavState() ? (M._flyNavState().heading || 0) : 0).toFixed(1),
      turnRate: +(f.turnRate || 0).toFixed(3)
    };
  });

  /* 加速到 ~40 然后松开，**等高度真正稳定**再开始实验
     （否则"加速爬升还没结束"会被误读成"转向把高度抬了"） */
  await p.keyboard.down('KeyQ');
  await p.waitForTimeout(3000);
  await p.keyboard.up('KeyQ');
  let stable = 0, prevAgl = null;
  for (let i = 0; i < 60 && stable < 6; i++) {
    await p.waitForTimeout(250);
    const r = await snap();
    if (prevAgl != null && Math.abs(r.agl - prevAgl) < 0.35) stable++; else stable = 0;
    prevAgl = r.agl;
  }
  const base = await snap();
  console.log('BASE   ' + JSON.stringify(base));

  /* S1：只按 A 2.5 秒 */
  await p.keyboard.down('KeyA');
  const s1 = [];
  for (let i = 0; i < 6; i++) { await p.waitForTimeout(400); s1.push(await snap()); }
  await p.keyboard.up('KeyA');
  await p.waitForTimeout(800);
  const s1end = await snap();
  console.log('--- S1 只按 A ---');
  s1.forEach((r, i) => console.log('  ' + i + ' ' + JSON.stringify(r)));
  console.log('  end ' + JSON.stringify(s1end));

  /* S2：Q + A 同时 2.5 秒 */
  await p.keyboard.down('KeyQ');
  await p.keyboard.down('KeyA');
  const s2 = [];
  for (let i = 0; i < 6; i++) { await p.waitForTimeout(400); s2.push(await snap()); }
  await p.keyboard.up('KeyA');
  await p.keyboard.up('KeyQ');
  await p.waitForTimeout(600);
  const s2end = await snap();
  console.log('--- S2 Q+A ---');
  s2.forEach((r, i) => console.log('  ' + i + ' ' + JSON.stringify(r)));
  console.log('  end ' + JSON.stringify(s2end));

  /* S3：只按 Q 2 秒（对照） */
  await p.keyboard.down('KeyQ');
  const s3 = [];
  for (let i = 0; i < 5; i++) { await p.waitForTimeout(400); s3.push(await snap()); }
  await p.keyboard.up('KeyQ');
  console.log('--- S3 只按 Q ---');
  s3.forEach((r, i) => console.log('  ' + i + ' ' + JSON.stringify(r)));

  const dAglS1 = +(s1end.agl - base.agl).toFixed(1);
  const dAglS2 = +(s2end.agl - base.agl).toFixed(1);
  console.log('Δagl S1(纯转向)=' + dAglS1 + '  Δagl S2(Q+A)=' + dAglS2);
  await b.close();
})();
