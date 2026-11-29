'use strict';
/* ============================================================
 * v158.69 相机行为规范验收
 * ------------------------------------------------------------
 * 老板「编写相机行为规范，列举所有典型情况下对人物的最佳观察点位，
 *   点位之间平滑过渡，自动吸附…让屏幕信息最多，相机与操控无冲突」
 *
 * 本文档（docs/相机行为规范.md）第七节列的 11 项，逐条验。
 * 纯函数部分（表/pick/blend/snap）在页面里直接调 GAME.camrig；
 * 行为部分（过肩/眼位/过渡/冻结）走真实操作。
 *
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_cam_v15869.js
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
    GAME.newGame({ name: 'CAM69', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  /* ============================================================
   * ①~⑥ 纯函数（表 / pick / blend / snap / clamp）
   * ============================================================ */
  const u = await p.evaluate(() => {
    const C = GAME.camrig;
    if (!C) return null;
    const ids = Object.keys(C.RIGS);
    const mid = C.blend('surf', 'fly', 0.5);
    const e0 = C.blend('surf', 'fly', 0);
    const e1 = C.blend('surf', 'fly', 1);
    return {
      n: ids.length, ids: ids,
      allWhy: ids.every((k) => (C.RIGS[k].why || '').length > 10),
      pickDistrict: C.pick({ district: true, flying: true }),
      pickFly: C.pick({ flying: true, inspect: true }),
      pickInspect: C.pick({ inspect: true, eye: true }),
      pickEye: C.pick({ eye: true, surf: true }),
      pickSurf: C.pick({ surf: true }),
      pickNone: C.pick({}),
      midD: mid.d, e0D: e0.d, e1D: e1.d,
      snapSurfInspect: C.snapOk('surf', 'inspect'),
      snapSurfFly: C.snapOk('surf', 'fly'),
      pMin: C.clampPitch(-3), pMax: C.clampPitch(3), pOk: C.clampPitch(0.2),
      tweenT: 0.32
    };
  });

  ok('①机位表在册：6 个典型机位，每个都有 why（没有理由的不许进表）',
    !!u && u.n === 6 && u.allWhy,
    u ? u.ids.join('/') : 'camrig 缺失');

  ok('②pick 优先级：街区 > 飞行 > 检视 > 眼位 > 地表 > 轨道',
    u && u.pickDistrict === 'district' && u.pickFly === 'fly'
      && u.pickInspect === 'inspect' && u.pickEye === 'eye'
      && u.pickSurf === 'surf' && u.pickNone === 'orbit',
    u ? [u.pickDistrict, u.pickFly, u.pickInspect, u.pickEye, u.pickSurf, u.pickNone].join('>') : '');

  /* 几何插值：5.5 与 26 的中点是 sqrt(5.5*26)=11.96，线性会是 15.75 */
  ok('③blend 距离走几何插值：surf(5.5)↔fly(26) 中点 ≈11.96（线性会是 15.75）',
    u && Math.abs(u.midD - Math.sqrt(5.5 * 26)) < 0.05,
    u ? 'mid=' + u.midD.toFixed(2) + '（√(5.5×26)=' + Math.sqrt(5.5 * 26).toFixed(2) + '）' : '');

  ok('④blend 端点严格回到标称值（t=0→5.5、t=1→26）',
    u && Math.abs(u.e0D - 5.5) < 1e-6 && Math.abs(u.e1D - 26) < 1e-6,
    u ? u.e0D.toFixed(2) + ' → ' + u.e1D.toFixed(2) : '');

  ok('⑤吸附判定：surf↔inspect(5.5/13) 不吸附、surf↔fly(5.5/26) 不吸附（差异够大必须过渡）',
    u && u.snapSurfInspect === false && u.snapSurfFly === false,
    u ? 'surf↔inspect=' + u.snapSurfInspect + ' surf↔fly=' + u.snapSurfFly : '');

  ok('⑥clampPitch：−6°~32°，越界被夹回（再仰就看天、再俯就压景物）',
    u && Math.abs(u.pMin - (-0.11)) < 1e-6 && Math.abs(u.pMax - 0.56) < 1e-6
      && Math.abs(u.pOk - 0.2) < 1e-6,
    u ? u.pMin.toFixed(2) + ' / ' + u.pMax.toFixed(2) + ' / ' + u.pOk.toFixed(2) : '');

  /* ============================================================
   * ⑦ 地表过肩：h=5.5 / v≈3.14 / rig 名
   * ============================================================ */
  const land = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false;
    const uu = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([uu.x, uu.y, uu.z]) || 0;
    M.setPlayerPose({ dir: [uu.x, uu.y, uu.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M.surfaceMode(true);
    M._surfCamAnchor = new THREE.Vector3(uu.x, uu.y, uu.z).multiplyScalar(M.R + gh + 0.05);
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42; M._surfOrbitYaw = 0; M._surfCamV = null;
    const rad = uu.clone();
    const fwd = new THREE.Vector3(0, 0, -1).addScaledVector(rad, -rad.dot(new THREE.Vector3(0, 0, -1))).normalize();
    const ship = rad.clone().multiplyScalar(M.R + gh).addScaledVector(fwd, 4).normalize();
    const sgh = M._groundAtUnit([ship.x, ship.y, ship.z]) || 0;
    const sr = M.R + sgh + 1.2;
    f.pos = [ship.x * sr, ship.y * sr, ship.z * sr];
    f.head = [fwd.x, fwd.y, fwd.z]; f.up = [ship.x, ship.y, ship.z];
    f.holdR = sr; f.v = 0; f.phase = 'dock'; f.active = false;
    f.camTail = [-fwd.x, -fwd.y, -fwd.z];
    try { M.paintShip && M.paintShip(); } catch (e) { }
  });
  const camState = () => p.evaluate(() => {
    const M = GAME.map3d;
    return { rig: M._rigName || null, id: M._rigId || null,
      dist: M._surfCamDist, h: M._surfCamSolve ? M._surfCamSolve.h : null,
      v: M._surfCamSolve ? M._surfCamSolve.v : null,
      tween: !!M._camTween, mode: M._camModeName || null,
      camPos: M._cam.position.toArray() };
  });

  await land();
  await p.waitForTimeout(1300);
  const s1 = await camState();
  ok('⑦地表过肩：rig「过肩跟随」、h=5.5、v≈3.14（人物落下方 1/3）',
    s1.rig === '过肩跟随' && Math.abs(s1.h - 5.5) < 0.15 && s1.v > 2.8 && s1.v < 3.6,
    'h=' + (s1.h || 0).toFixed(2) + ' v=' + (s1.v || 0).toFixed(2));

  /* ============================================================
   * ⑧ 滚轮拉近 → 吸附人眼
   * ============================================================ */
  const box = await (await p.$('#mapCanvas')).boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 30; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(50); }
  await p.waitForTimeout(900);
  const s2 = await camState();
  ok('⑧滚轮拉到 <1.2m 自动吸附「人眼视角」：h=0.35、v≈1.74（眼高）',
    s2.rig === '人眼视角' && Math.abs(s2.h - 0.35) < 0.06 && s2.v > 1.5 && s2.v < 2.0,
    'rig=' + s2.rig + ' h=' + (s2.h || 0).toFixed(2) + ' v=' + (s2.v || 0).toFixed(2));
  await p.screenshot({ path: SHOTS + 'v15869-C-eye.png' });

  /* ============================================================
   * ⑨ 眼位时近处机体淡化；离开恢复
   * ============================================================ */
  const fade = await p.evaluate(() => {
    const M = GAME.map3d;
    return M._shipMesh && M._shipMesh.material ? M._shipMesh.material.opacity : null;
  });
  await p.evaluate(() => { GAME.map3d._surfCamDist = 5.5; });
  await p.waitForTimeout(700);
  const fade2 = await p.evaluate(() => {
    const M = GAME.map3d;
    return M._shipMesh && M._shipMesh.material ? M._shipMesh.material.opacity : null;
  });
  ok('⑨眼位时近处机体淡到 0.22（不挡视野）；离开眼位恢复 1',
    fade != null && Math.abs(fade - 0.22) < 0.02 && fade2 === 1,
    '眼位=' + fade + ' 过肩=' + fade2);

  /* ============================================================
   * ⑩ 登机跨机位：过渡存在、位置连续
   * ============================================================ */
  await land();
  await p.waitForTimeout(800);
  const posBefore = (await camState()).camPos;
  await p.keyboard.press('KeyF');
  const trail = [];
  for (let i = 0; i < 12; i++) {
    const st = await p.evaluate(() => {
      const M = GAME.map3d;
      return { pos: M._cam.position.toArray(), tween: !!M._camTween, mode: M._camModeName };
    });
    trail.push(st);
    await p.waitForTimeout(45);
  }
  let maxJump = 0;
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1].pos, c = trail[i].pos;
    const d = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    if (d > maxJump) maxJump = d;
  }
  const sawTween = trail.some((t) => t.tween);
  const wentFly = trail[trail.length - 1].mode === 'fly';
  ok('⑩登机跨机位平滑：出现过渡状态、切到 fly、单帧位移 <8m（不是硬切）',
    sawTween && wentFly && maxJump < 8,
    'tween=' + sawTween + ' mode=' + trail[trail.length - 1].mode
      + ' 单帧最大=' + maxJump.toFixed(2) + 'm');

  /* ============================================================
   * ⑪ 下机反向 + 弹窗冻结
   * ============================================================ */
  await p.evaluate(() => { GAME.map3d._fly.phase = 'landed'; GAME.map3d._fly.active = false; });
  await p.waitForTimeout(500);
  await p.keyboard.press('KeyF');
  const down = [];
  for (let i = 0; i < 10; i++) {
    down.push(await p.evaluate(() => ({
      pos: GAME.map3d._cam.position.toArray(), tween: !!GAME.map3d._camTween
    })));
    await p.waitForTimeout(45);
  }
  let maxJump2 = 0;
  for (let i = 1; i < down.length; i++) {
    const a = down[i - 1].pos, c = down[i].pos;
    const d = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    if (d > maxJump2) maxJump2 = d;
  }
  ok('⑪下机跨机位平滑：出现过渡、单帧位移 <8m',
    down.some((t) => t.tween) && maxJump2 < 8, '单帧最大=' + maxJump2.toFixed(2) + 'm');

  /* ⚠️ setView('settings') 是**换视图**不是弹窗（modalVisible 靠
     #modal-root 里有没有内容判定）—— 首版用它测，modal 恒 false。
     这里直接开一个真弹窗（openModal），再检查 camOrbit 是否被拖动改写。 */
  const frozen = await p.evaluate(() => {
    const M = GAME.map3d;
    if (GAME.ui && GAME.ui.openModal) {
      GAME.ui.openModal('<div class="inner-panel">相机冻结测试</div>', {});
    }
    return { modal: !!(GAME.ui && GAME.ui.modalVisible && GAME.ui.modalVisible()),
      orb0: M._fly ? (M._fly.camOrbit || 0) : 0 };
  });
  const box2 = await (await p.$('#mapCanvas')).boundingBox();
  await p.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(box2.x + box2.width / 2 + 200, box2.y + box2.height / 2, { steps: 8 });
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(300);
  const orbAfter = await p.evaluate(() => (GAME.map3d._fly ? (GAME.map3d._fly.camOrbit || 0) : 0));
  ok('⑪b 弹窗打开时相机输入被冻结：modal 为真、拖动不改 camOrbit',
    frozen.modal === true && Math.abs(orbAfter - frozen.orb0) < 1e-6,
    'modal=' + frozen.modal + ' camOrbit ' + frozen.orb0.toFixed(3) + '→' + orbAfter.toFixed(3));

  ok('⑫整轮零 JS 异常', errs.length === 0, errs.length ? errs.slice(0, 2).join(' | ') : '0');

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_cam_v15869.json',
    JSON.stringify({ pass, fail }, null, 2), 'utf8');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
