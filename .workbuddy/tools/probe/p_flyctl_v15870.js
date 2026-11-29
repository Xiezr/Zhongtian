'use strict';
/* ============================================================
 * v158.70 飞行控制规范验收
 * ------------------------------------------------------------
 * 老板「将加减速和 WS 区分开，飞行器 Q 加速、E 减速；完成一套飞行控制行为规范。
 *   与相机行为匹配。首要任务是顺畅，基座要稳。」
 *
 * 规范：docs/飞行控制规范.md（第九节列的 12 项，逐条验）。
 * 纯函数（通道表/read/tier/step）在页面里直接调 GAME.flyctl；
 * 行为（Q/E 油门、W/S 无效、A/D 转向、boarded 冻结）走真实按键。
 *
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_flyctl_v15870.js
 * ============================================================ */
const { chromium } = require('playwright-core');
const fs = require('fs');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const SHOTS = ROOT + '/.workbuddy/shots/';

let pass = 0, fail = 0;
const ok = (n, c, i) => {
  if (c) { pass++; console.log('✅ ' + n + (i ? ' · ' + i : '')); }
  else { fail++; console.log('❌ ' + n + (i ? ' · ' + i : '')); }
};

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'FC70', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  /* ============================================================
   * ①~⑥ 纯函数
   * ============================================================ */
  const u = await p.evaluate(() => {
    const F = GAME.flyctl;
    if (!F) return null;
    return {
      keys: F.KEYS,
      dup: F.overlaps(),
      chans: Object.keys(F.CHANNELS),
      idle: F.IDLE_KEYS,
      rQ: F.read({ q: true }), rE: F.read({ e: true }), rQE: F.read({ q: true, e: true }),
      rA: F.read({ a: true }), rD: F.read({ d: true }), rAD: F.read({ a: true, d: true }),
      tiers: [1, 2, 5, 6, 10, 11, 20, 21, 40].map((n) => F.tier(n)),
      s07: F.step({}, 1, 0.7),
      s14: F.step({}, 1, 1.4),
      s28: F.step({}, 1, 2.8),
      sOff: F.step({ t: 0.1, n: 3 }, 0, 0.5),
      tick: F.THR_TICK, combo: F.COMBO_HOLD
    };
  });

  ok('①通道表：油门 Q/E、方向 A/D，两通道零重叠；W/S/方向键明确列在不参与名单',
    !!u && u.keys.accel === 'KeyQ' && u.keys.brake === 'KeyE'
      && u.keys.left === 'KeyA' && u.keys.right === 'KeyD'
      && u.dup.length === 0 && u.chans.length === 2
      && u.idle.indexOf('KeyW') >= 0 && u.idle.indexOf('KeyS') >= 0
      && u.idle.indexOf('ArrowUp') >= 0 && u.idle.indexOf('ArrowLeft') >= 0,
    u ? '重复=' + (u.dup.length ? u.dup.join(',') : '0') + ' 不参与=' + u.idle.length + ' 键' : 'flyctl 缺失');

  ok('②read 油门：Q→+1、E→−1、Q+E→0（相反键归零，不是"谁后按谁赢"）',
    u && u.rQ.thr === 1 && u.rE.thr === -1 && u.rQE.thr === 0
      && u.rQ.yaw === 0,
    u ? u.rQ.thr + ' / ' + u.rE.thr + ' / ' + u.rQE.thr : '');

  ok('③read 方向：A→+1、D→−1、A+D→0',
    u && u.rA.yaw === 1 && u.rD.yaw === -1 && u.rAD.yaw === 0
      && u.rA.thr === 0,
    u ? u.rA.yaw + ' / ' + u.rD.yaw + ' / ' + u.rAD.yaw : '');

  ok('④档位表：1-5→1、6-10→2、11-20→3、21+→5',
    u && u.tiers.join(',') === '1,1,1,2,2,3,3,5,5', u ? u.tiers.join(',') : '');

  ok('⑤step 累计：0.7s→+5、1.4s→+15、2.8s→+45（脉冲 + 档位）',
    u && u.s07.dv === 5 && u.s14.dv === 15 && u.s28.dv === 45,
    u ? u.s07.dv + ' / ' + u.s14.dv + ' / ' + u.s28.dv : '');

  ok('⑥step 松手：返回全零（调用方据此清档位链）',
    u && u.sOff.dv === 0 && u.sOff.ticks === 0 && u.sOff.n === 0,
    u ? 'dv=' + u.sOff.dv + ' n=' + u.sOff.n : '');

  /* ============================================================
   * ⑦~⑫ 行为
   * ============================================================ */
  const put = (v, alt) => p.evaluate(({ v, a }) => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false;
    const uu = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([uu.x, uu.y, uu.z]) || 0;
    const r = M.R + gh + a;
    let fw = new THREE.Vector3(0, 0, -1).addScaledVector(uu, -uu.dot(new THREE.Vector3(0, 0, -1)));
    fw.normalize();
    f.pos = [uu.x * r, uu.y * r, uu.z * r];
    f.head = [fw.x, fw.y, fw.z]; f.up = [uu.x, uu.y, uu.z];
    f.holdR = r; f.v = v; f.sink = 0; f.altRate = 0; f.lowOn = 0;
    f.aim = null; f.nx = 0; f.ny = 0;
    f.turnRate = 0; f.rateYaw = 0; f.ratePitch = 0; f.rateRoll = 0;
    f.phase = 'cruise'; f.phaseT = 0; f.active = true;
    f.camTail = [-fw.x, -fw.y, -fw.z];
    f.zone = 'ground'; f.thrT = 0; f.thrN = 0; f.thrIdle = 0; f.entryT = 0; f.levelAt = 0;
    f.camOrbit = 0; f.camPitchOff = 0; f.goto = null; f.landV0 = null; f.gearSmooth = 0;
    M._lastAct = Date.now();
    try { M.paintShip && M.paintShip(); } catch (e) { }
  }, { v, a: alt });
  const snap = () => p.evaluate(() => ({
    v: GAME.map3d._fly.v, n: GAME.map3d._fly.thrN,
    head: GAME.map3d._fly.head.slice(), phase: GAME.map3d._fly.phase
  }));

  await put(0, 12);
  await p.waitForTimeout(500);
  await p.keyboard.down('KeyQ'); await p.waitForTimeout(740); await p.keyboard.up('KeyQ');
  await p.waitForTimeout(220);
  const q1 = await snap();
  await p.keyboard.down('KeyQ'); await p.waitForTimeout(740); await p.keyboard.up('KeyQ');
  await p.waitForTimeout(220);
  const q2 = await snap();
  ok('⑦Q 加速：单按 0.74s → v=5；连击再 0.74s → v=15（档位链继续累计）',
    Math.abs(q1.v - 5) < 1 && Math.abs(q2.v - 15) < 1.5,
    q1.v.toFixed(1) + ' → ' + q2.v.toFixed(1) + '（n=' + q2.n + '）');

  await p.keyboard.down('KeyE'); await p.waitForTimeout(740); await p.keyboard.up('KeyE');
  await p.waitForTimeout(220);
  const e1 = await snap();
  ok('⑧E 减速：0.74s 后 v 下降 ≥13（同一档位链，11-20 档每档 +3）',
    q2.v - e1.v >= 13, q2.v.toFixed(1) + ' → ' + e1.v.toFixed(1));

  const vBefore = (await snap()).v;
  await p.keyboard.down('KeyW'); await p.waitForTimeout(900); await p.keyboard.up('KeyW');
  await p.waitForTimeout(150);
  const vW = (await snap()).v;
  await p.keyboard.down('KeyS'); await p.waitForTimeout(900); await p.keyboard.up('KeyS');
  await p.waitForTimeout(150);
  const vS = (await snap()).v;
  await p.keyboard.down('ArrowUp'); await p.waitForTimeout(700); await p.keyboard.up('ArrowUp');
  await p.waitForTimeout(150);
  const vUp = (await snap()).v;
  ok('⑨W/S/↑ 在飞行态完全无效：三点速度变化都是 0.00（老板「和 WS 区分开」）',
    Math.abs(vW - vBefore) < 0.01 && Math.abs(vS - vBefore) < 0.01
      && Math.abs(vUp - vBefore) < 0.01,
    vBefore.toFixed(2) + ' → W ' + vW.toFixed(2) + ' → S ' + vS.toFixed(2)
      + ' → ↑ ' + vUp.toFixed(2));

  const h0 = (await snap()).head;
  const vA0 = (await snap()).v;
  await p.keyboard.down('KeyA'); await p.waitForTimeout(700); await p.keyboard.up('KeyA');
  await p.waitForTimeout(200);
  const afterA = await snap();
  const dAng = Math.acos(Math.max(-1, Math.min(1,
    h0[0] * afterA.head[0] + h0[1] * afterA.head[1] + h0[2] * afterA.head[2]))) * 180 / Math.PI;
  ok('⑩A 转向：0.7s 航向偏 >15°，且不产生速度变化（方向与油门互不串）',
    dAng > 15 && Math.abs(afterA.v - vA0) < 0.01,
    'Δ航向=' + dAng.toFixed(1) + '° Δv=' + (afterA.v - vA0).toFixed(2));

  /* boarded 冻结：登机后按 Q 不该加速 */
  const boarded = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    f.phase = 'boarded'; f.active = true; f.v = 0;
    return { phase: f.phase };
  });
  await p.keyboard.down('KeyQ'); await p.waitForTimeout(700); await p.keyboard.up('KeyQ');
  await p.waitForTimeout(200);
  const bd = await snap();
  ok('⑪已登机未起飞（boarded）冻结算数：按 Q 0.7s 速度仍为 0（必须先按 R）',
    boarded.phase === 'boarded' && Math.abs(bd.v) < 0.05,
    'phase=' + bd.phase + ' v=' + bd.v.toFixed(2));

  await p.evaluate(() => { const f = GAME.map3d._fly; f.phase = 'cruise'; f.active = true; });
  await put(14, 14);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: SHOTS + 'v15870-A-throttle.png' });

  ok('⑫整轮零 JS 异常', errs.length === 0, errs.length ? errs.slice(0, 2).join(' | ') : '0');

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_flyctl_v15870.json',
    JSON.stringify({ pass, fail }, null, 2), 'utf8');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
