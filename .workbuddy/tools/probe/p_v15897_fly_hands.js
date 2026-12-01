/* v158.97 真键盘操控飞行器（老板「你实际操控飞机看看」）
 * 全程只走玩家入口：传送玩家到机旁 → 按 F 登机 → 按 W 推进 → A/D 转向 → Shift/E 变速。
 * 输出：逐段读数 + 截图。跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *   node .workbuddy/tools/probe/p_v15897_fly_hands.js > .workbuddy/tmp/p_v15897.log 2>&1
 */
'use strict';
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1.25 });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGE ' + e.message.slice(0, 160)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: 'H', cityName: '灰岗', mapSeed: 20260101 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 240; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break; await p.waitForTimeout(200); }
  for (let i = 0; i < 60; i++) {
    const busy = await p.evaluate(() => {
      const els = document.querySelectorAll('div');
      for (const e of els) if (e.textContent && e.textContent.indexOf('正在构建星球') >= 0) return true;
      return false;
    });
    if (!busy) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1200);

  /* ① 把玩家挪到机旁 3 米（只是为了满足"6m 内才能登机"，登机本身走 F 键） */
  const near = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const fp = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const u = fp.clone().normalize();
    var tan = new THREE.Vector3(0, 1, 0).cross(u); if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    const d2 = u.clone().addScaledVector(tan, 3 / M.R).normalize();
    const gh = M._groundAtUnit([d2.x, d2.y, d2.z]) || 0;
    M.setPlayerPose({ dir: [d2.x, d2.y, d2.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M._surfInspect = false;
    return { phase: f.phase, agl: +(f.agl || 0).toFixed(1) };
  });
  console.log('near ' + JSON.stringify(near));
  await p.waitForTimeout(500);
  await p.click('#mapCanvas', { position: { x: 640, y: 420 } }).catch(() => { });

  /* ② 按 F 登机 */
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(700);
  const boarded = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    return { phase: f.phase, active: f.active, inVeh: M.inVehicle(), agl: +(f.agl || 0).toFixed(1) };
  });
  console.log('boarded ' + JSON.stringify(boarded));
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15897-A-boarded.png' });

  /* ②b 按 R 升空（v158.63 口径：R = 起降程序键，登机后必须按 R 才离地） */
  await p.keyboard.press('KeyR');
  await p.waitForTimeout(2500);
  const launched = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly, cp = M._cam.position;
    const sp = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    return { phase: f.phase, active: f.active, agl: +(f.agl || 0).toFixed(0),
      v: +(f.v || 0).toFixed(0), d: +cp.distanceTo(sp).toFixed(0), camAgl: M._rAlt == null ? null : +M._rAlt.toFixed(0) };
  });
  console.log('launched ' + JSON.stringify(launched));
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15897-A2-launch.png' });

  const probe = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly, cp = M._cam.position;
    const sp = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const proj = sp.clone().project(M._cam);
    return {
      ph: f.phase, agl: +(f.agl || 0).toFixed(0), v: +(f.v || 0).toFixed(0),
      d: +cp.distanceTo(sp).toFixed(0),
      ndc: [+proj.x.toFixed(2), +proj.y.toFixed(2)],
      camAgl: M._rAlt == null ? null : +M._rAlt.toFixed(0),
      shipVis: M._shipMesh ? M._shipMesh.visible : null
    };
  });

  /* ③ 按住 W 起飞（真键盘，4 秒） */
  await p.keyboard.down('KeyQ');            /* Q = 油门 +（v158.90 复位后的键位） */
  const climb = [];
  const p0 = await p.evaluate(() => { const f = GAME.map3d._fly; return [f.pos[0], f.pos[1], f.pos[2]]; });
  for (let i = 0; i < 10; i++) {
    await p.waitForTimeout(400);
    const r = await probe();
    r.moved = await p.evaluate((a) => {
      const f = GAME.map3d._fly;
      return +Math.hypot(f.pos[0] - a[0], f.pos[1] - a[1], f.pos[2] - a[2]).toFixed(1);
    }, p0);
    climb.push(r);
  }
  await p.keyboard.up('KeyQ');
  console.log('--- Q 4s（油门）---');
  climb.forEach((r, i) => console.log(i, JSON.stringify(r)));
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15897-B-climb.png' });

  /* ④ 按住 W 继续巡航 + A 转向 */
  await p.keyboard.down('KeyQ');
  await p.waitForTimeout(1200);
  const beforeA = await probe();
  await p.keyboard.down('KeyA');
  await p.waitForTimeout(1600);
  const turning = await probe();
  await p.keyboard.up('KeyA');
  await p.waitForTimeout(600);
  const afterA = await probe();
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15897-C-turn.png' });

  /* ⑤ Shift 加速 / E 减速 */
  await p.keyboard.down('ShiftLeft');
  await p.waitForTimeout(1200);
  const fast = await probe();
  await p.keyboard.up('ShiftLeft');
  await p.keyboard.down('KeyE');
  await p.waitForTimeout(1200);
  const slow = await probe();
  await p.keyboard.up('KeyE');
  await p.keyboard.up('KeyQ');
  await p.waitForTimeout(600);
  const coast = await probe();
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15897-D-cruise.png' });

  console.log('beforeA ' + JSON.stringify(beforeA));
  console.log('turning ' + JSON.stringify(turning));
  console.log('afterA  ' + JSON.stringify(afterA));
  console.log('shift   ' + JSON.stringify(fast));
  console.log('E-slow  ' + JSON.stringify(slow));
  console.log('coast   ' + JSON.stringify(coast));

  /* ⑥ fps（rAF 计数 2 秒） */
  const fps = await p.evaluate(() => new Promise(res => {
    let n = 0; const t0 = performance.now();
    const tick = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(+(n / 2).toFixed(0)); };
    requestAnimationFrame(tick);
  }));
  console.log('fps ' + fps);
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  await b.close();
})();
