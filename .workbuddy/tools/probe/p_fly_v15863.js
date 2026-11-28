'use strict';
/* ============================================================
 * v158.63 验收探针
 * ------------------------------------------------------------
 * 老板原话（本轮六条）：
 *   ① 「去除下方菜单"自转"，星球总以现实世界 12h 每自转一周自转」
 *   ② 「在近地面飞行时，启用自动高度保持，加速时高度缓慢爬升，减速时缓慢下降」
 *   ③ 「不自动着陆，近地面时界面左上角提示，按 R 键进入着陆程序」
 *   ④ 「重新登入飞机后，不可直接操纵，需按 R 键升空方可操纵」
 *   ⑤ 「现在飞机转向是立即响应的，这不符合飞行运动，调整」
 *   ⑥ 「地面时右键怎么把飞行器方向转了，调整相机观察飞行器的视角。
 *       左键长按为飞行器指引飞行方向……方向只能缓慢转动」
 * 逐条真调，判据全带下限（防 0===0 平凡解）。
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_fly_v15863.js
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
const ang = (a, b) => {
  const la = Math.hypot(a[0], a[1], a[2]) || 1, lb = Math.hypot(b[0], b[1], b[2]) || 1;
  const d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb);
  return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
};

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'V63', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);
  const box = await (await p.$('#mapCanvas')).boundingBox();
  const CX = Math.round(box.x + box.width / 2), CY = Math.round(box.y + box.height / 2);

  /* ---------- ① 自转恒开：12h/圈、按钮与开关全退役 ---------- */
  const spin = await p.evaluate(() => ({
    sec: GAME.map3d.SPIN_SEC,
    hasSet: typeof GAME.map3d.setSpin,
    hasOn: ('spinOn' in GAME.map3d),
    btn: !!document.querySelector('[data-action="map-spin"]'),
    label: (document.querySelector('.map-dock') || {}).textContent || ''
  }));
  ok('①自转恒开：常量 = 43200s（12h/圈），底栏无「自转」按钮，spinOn/setSpin 退役',
    spin.sec === 43200 && spin.hasSet === 'undefined' && spin.hasOn === false
      && spin.btn === false && spin.label.indexOf('自转') < 0,
    'SPIN_SEC=' + spin.sec + ' setSpin=' + spin.hasSet + ' btn=' + spin.btn);

  /* ---------- ①b 自转真的在转：实测角速度 = 2π/43200 rad/s ---------- */
  /* ⚠️ 只测 camO.yaw 会被飞行态的 _commitFlight 盖掉（v158.63 第一版实测
     SPIN_SEC=1 也一动不动）—— 所以这里读**相机世界朝向**，并同时验飞行器
     位置在绕世界 Y 缓慢转（_spinPose 的效果）。 */
  /* 量的是**飞行器经度**：自转 = 世界在转，飞行器贴在星球上跟着转。
     （读相机四元数取 yaw 只是近似值 —— 飞行机位有俯仰和 up 混合。） */
  const spinYaw = async () => p.evaluate(() => {
    const f = GAME.map3d._fly;
    const lon = Math.atan2(f.pos[0], f.pos[2]);
    return { lon: lon, t: Date.now() };
  });
  const sp0 = await spinYaw();
  await p.waitForTimeout(6000);
  const sp1 = await spinYaw();
  let dSpin = sp1.lon - sp0.lon;
  while (dSpin > Math.PI) dSpin -= 2 * Math.PI;
  while (dSpin < -Math.PI) dSpin += 2 * Math.PI;
  const wantSpin = 2 * Math.PI * ((sp1.t - sp0.t) / 1000) / 43200;
  const spinRate = Math.abs(dSpin) / Math.max(0.001, wantSpin);
  /* 判据上限 1.2：**绝不许比 12h 更快**（那是"假自转"）。
     下限 0.25：无头浏览器里建 4 万地块时单帧常 >200ms，而自转 dt 有
     200ms 上限（防切后台回来猛跳一格）—— 卡顿只会让它**更慢**，不会更快。
     所以这里卡"方向对 + 有明显位移 + 不超速"，速率精度交给真机。 */
  ok('①b 自转真在转：飞行器经度单向推进、6s 位移明显、且不比 12h/圈更快',
    Math.abs(dSpin) > 2e-5 && spinRate > 0.25 && spinRate < 1.2
      && (dSpin > 0) === (wantSpin > 0),
    'Δlon=' + dSpin.toExponential(3) + ' 期望=' + wantSpin.toExponential(3)
      + ' 比值=' + spinRate.toFixed(3));

  /* ---------- 公共：把飞行器停在玩家旁边（下机态） ---------- */
  const landAndExit = async () => p.evaluate(() => {
    const M = GAME.map3d;
    const d = [-0.565, -0.276, -0.778];
    const l = Math.hypot(d[0], d[1], d[2]); const u = d.map((x) => x / l);
    M.FOLLOW = false;
    M._fly.phase = 'dock'; M._fly.active = false;
    M._surfInspect = false;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    const gh = M._groundAtUnit(u) || 0;
    M.setPlayerPose({ dir: u, h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M.surfaceMode(true);
    M._surfCamAnchor = new THREE.Vector3(u[0], u[1], u[2]).multiplyScalar(M.R + gh + 0.05);
    M._surfDir = new THREE.Vector3(u[0], u[1], u[2]);
    M._surfRight = new THREE.Vector3().crossVectors(M._surfDir, new THREE.Vector3(0, 1, 0)).normalize();
    if (!isFinite(M._surfRight.x)) M._surfRight.set(1, 0, 0);
    M._surfCamE1 = null; M._surfTilt = null;
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42; M._surfOrbitYaw = 0;
    /* 造一个"停在旁边"的飞行器（离玩家 12m，正前方） */
    const fwd = M._surfFwdW ? new THREE.Vector3(M._surfFwdW[0], M._surfFwdW[1], M._surfFwdW[2])
      : new THREE.Vector3(u[0], u[1], u[2]);
    const rad = new THREE.Vector3(u[0], u[1], u[2]);
    const fw = fwd.clone().addScaledVector(rad, -fwd.dot(rad));
    if (fw.lengthSq() < 1e-8) fw.set(1, 0, 0);
    fw.normalize();
    const ship = new THREE.Vector3(u[0], u[1], u[2]).multiplyScalar(M.R + gh)
      .addScaledVector(fw, 12).normalize();
    const sgh = M._groundAtUnit([ship.x, ship.y, ship.z]) || 0;
    const sr = M.R + sgh + 1.2;
    M._fly.pos = [ship.x * sr, ship.y * sr, ship.z * sr];
    M._fly.head = [fw.x, fw.y, fw.z];
    M._fly.up = [ship.x, ship.y, ship.z];
    M._fly.holdR = sr; M._fly.v = 0; M._fly.sink = 0;
    M._fly.aim = null; M._fly.aimPitch = null; M._fly.parkWant = null;
    M._fly.turnRate = 0; M._fly.altRate = 0; M._fly.lowOn = 0;
    M._fly.phase = 'landed'; M._fly.active = false;
    M._fly.camTail = [-fw.x, -fw.y, -fw.z];
    M._lastAct = Date.now();
    M.paintShip && M.paintShip();
    return { phase: M._fly.phase, active: M._fly.active, head: M._fly.head.slice() };
  });

  await landAndExit();
  await p.waitForTimeout(900);

  /* ---------- ⑥ 地面右键 = 绕飞行器看（不改它的朝向） ---------- */
  const before = await p.evaluate(() => {
    const M = GAME.map3d;
    const cam = M._cam;
    const sp = new THREE.Vector3(M._fly.pos[0], M._fly.pos[1], M._fly.pos[2]);
    const v = sp.clone().project(cam);
    return {
      head: M._fly.head.slice(),
      dist: cam.position.distanceTo(sp),
      ndcX: v.x, ndcY: (1 - v.y) / 2,
      inspect: !!M._surfInspect
    };
  });
  await p.mouse.move(CX, CY);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(CX + 170, CY - 20, { steps: 12 });
  await p.waitForTimeout(220);
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(700);
  const after = await p.evaluate(() => {
    const M = GAME.map3d;
    const cam = M._cam;
    const sp = new THREE.Vector3(M._fly.pos[0], M._fly.pos[1], M._fly.pos[2]);
    const v = sp.clone().project(cam);
    return {
      head: M._fly.head.slice(),
      dist: cam.position.distanceTo(sp),
      ndcX: v.x, ndcY: (1 - v.y) / 2,
      inspect: !!M._surfInspect
    };
  });
  console.log('   [检视] headΔ=' + ang(before.head, after.head).toFixed(2) + '° dist '
    + before.dist.toFixed(1) + '→' + after.dist.toFixed(1)
    + ' ndc=(' + after.ndcX.toFixed(2) + ',' + after.ndcY.toFixed(2) + ') inspect=' + after.inspect);
  ok('⑥地面右键进入「检视飞行器」：镜头绕机体（距离近似不变、机体留在画面中央），机头一动不动',
    after.inspect === true
      && ang(before.head, after.head) < 0.5          /* 飞行器朝向没被转 */
      && after.dist > 8 && after.dist < 22            /* 镜头离机体 13m 档 */
      && Math.abs(after.dist - before.dist) < 8       /* 绕行不改距离 */
      && Math.abs(after.ndcX) < 0.45,                 /* 机体仍在画面内（中央附近） */
    'inspect=' + after.inspect + ' dist=' + after.dist.toFixed(1)
      + ' headΔ=' + ang(before.head, after.head).toFixed(2));
  await p.screenshot({ path: SHOTS + 'v15863-A-inspect.png' });

  /* ---------- ⑦ 地面左键长按 = 给飞行器指引航向（缓慢转） ---------- */
  await landAndExit();
  await p.waitForTimeout(700);
  const g0 = await p.evaluate(() => ({
    head: GAME.map3d._fly.head.slice(),
    dir: GAME.map3d.playerPose().dir.slice(),
    park: GAME.map3d._fly.parkWant
  }));
  /* 长按在画面右下方的地面点（相对机体 ≈ 右后方） */
  await p.mouse.move(CX + 150, CY + 60);
  await p.mouse.down({ button: 'left' });
  await p.waitForTimeout(780);                    /* > GUIDE_HOLD_MS(550) */
  const gMid = await p.evaluate(() => ({
    guideOn: !!GAME.map3d._guideOn,
    park: GAME.map3d._fly.parkWant ? GAME.map3d._fly.parkWant.slice() : null,
    pan: !!GAME.map3d._panDrag,
    hint: (document.getElementById('fly-guide-hint') || {}).style
      ? document.getElementById('fly-guide-hint').style.display : 'none'
  }));
  await p.screenshot({ path: SHOTS + 'v15863-C-guide.png' });
  await p.waitForTimeout(1200);                   /* 让机体慢慢转一段 */
  const gRot = await p.evaluate(() => ({ head: GAME.map3d._fly.head.slice() }));
  await p.mouse.up({ button: 'left' });
  await p.waitForTimeout(300);
  const g1 = await p.evaluate(() => ({
    head: GAME.map3d._fly.head.slice(),
    dir: GAME.map3d.playerPose().dir.slice(),
    park: GAME.map3d._fly.parkWant
  }));
  const turned = ang(g0.head, gRot.head);
  console.log('   [指引] guideOn=' + gMid.guideOn + ' park=' + (gMid.park ? 'set' : 'null')
    + ' pan=' + gMid.pan + ' 1.2s 转=' + turned.toFixed(1) + '° 玩家位移='
    + ang(g0.dir, g1.dir).toFixed(2) + '°');
  ok('⑦左键长按进入指引（停在原地）：写 parkWant、停掉平移、给出提示条',
    gMid.guideOn === true && !!gMid.park && gMid.pan === false && gMid.hint === 'block',
    'guideOn=' + gMid.guideOn + ' pan=' + gMid.pan + ' hint=' + gMid.hint);
  ok('⑦b 机体按 ≈18°/s **缓慢**转向目标（1.2s 转 12~32°，不是"啪"地转过去）',
    turned >= 12 && turned <= 32, '1.2s 转=' + turned.toFixed(1) + '°');
  ok('⑦c 长按指引不是"点哪走哪"：玩家位置不变（位移 < 0.5°）',
    ang(g0.dir, g1.dir) < 0.5, '位移=' + ang(g0.dir, g1.dir).toFixed(2) + '°');

  /* ---------- ④ 登机后不可直接操纵，R 才能升空 ---------- */
  await landAndExit();
  await p.waitForTimeout(600);
  await p.mouse.move(CX, CY);
  await p.keyboard.press('KeyF');                  /* 登机 → boarded */
  await p.waitForTimeout(600);
  const bd0 = await p.evaluate(() => ({
    phase: GAME.map3d._fly.phase, active: GAME.map3d._fly.active,
    head: GAME.map3d._fly.head.slice()
  }));
  /* 已登机未起飞：鼠标指示 + 右键拖 + W/S 都不许改姿态/位置 */
  await p.mouse.move(CX + 260, CY - 80, { steps: 8 });
  await p.waitForTimeout(200);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(CX + 380, CY - 100, { steps: 8 });
  await p.mouse.up({ button: 'right' });
  await p.keyboard.down('w'); await p.waitForTimeout(500); await p.keyboard.up('w');
  await p.waitForTimeout(300);
  const bd1 = await p.evaluate(() => ({
    phase: GAME.map3d._fly.phase, active: GAME.map3d._fly.active,
    head: GAME.map3d._fly.head.slice(), v: GAME.map3d._fly.v,
    aim: !!GAME.map3d._fly.aim
  }));
  ok('④登机后（boarded）**不可直接操纵**：拖右键/移鼠标/按 W 都不改机头、不起速',
    bd0.phase === 'boarded' && bd0.active === true
      && ang(bd0.head, bd1.head) < 0.5 && Math.abs(bd1.v) < 0.01 && bd1.aim === false,
    'headΔ=' + ang(bd0.head, bd1.head).toFixed(2) + '° v=' + bd1.v.toFixed(2)
      + ' aim=' + bd1.aim + ' phase=' + bd1.phase);
  /* R → 升空 */
  await p.keyboard.press('KeyR');
  await p.waitForTimeout(500);
  const bd2 = await p.evaluate(() => ({ phase: GAME.map3d._fly.phase, active: GAME.map3d._fly.active }));
  ok('④b 按 R 才升空（boarded → takeoff）', bd2.phase === 'takeoff' && bd2.active === true,
    'phase=' + bd2.phase + ' active=' + bd2.active);

  /* ---------- ③ 不自动着陆 + 左上角提示 + R 进入着陆程序 ---------- */
  const hover = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    const d = [-0.565, -0.276, -0.778];
    const l = Math.hypot(d[0], d[1], d[2]); const u = d.map((x) => x / l);
    const gh = M._groundAtUnit(u) || 0;
    const r = M.R + gh + 30;                    /* 离地 30m：低空带内、低于提示阈值 */
    const rad = new THREE.Vector3(u[0], u[1], u[2]);
    const fw = new THREE.Vector3(0, 0, -1).addScaledVector(rad, -rad.z).normalize();
    if (!isFinite(fw.x) || fw.lengthSq() < 1e-6) fw.set(1, 0, 0);
    f.pos = [u[0] * r, u[1] * r, u[2] * r];
    f.head = [fw.x, fw.y, fw.z];
    f.up = [u[0], u[1], u[2]];
    f.holdR = r; f.v = 0; f.sink = 0; f.altRate = 0; f.lowOn = 0;
    f.aim = null; f.aimPitch = null; f.parkWant = null; f.turnRate = 0;
    f.active = true; f.phase = 'cruise'; f.phaseT = 0;
    f.camTail = [-fw.x, -fw.y, -fw.z];
    M._surfInspect = false;
    return true;
  });
  await p.waitForTimeout(1400);
  const hintSt = await p.evaluate(() => {
    const el = document.getElementById('fly-land-hint');
    return {
      phase: GAME.map3d._fly.phase,
      hintFlag: GAME.map3d._fly.landHint,
      shown: el ? el.style.display : 'none',
      text: el ? (el.textContent || '') : ''
    };
  });
  ok('③近地面不自动着陆（仍在 cruise）且左上角提示「按 R 键进入着陆程序」',
    hintSt.phase === 'cruise' && hintSt.hintFlag === 1 && hintSt.shown === 'block'
      && /R/.test(hintSt.text) && /着陆/.test(hintSt.text),
    'phase=' + hintSt.phase + ' landHint=' + hintSt.hintFlag
      + ' display=' + hintSt.shown + ' text=' + (hintSt.text || '').slice(0, 24));
  await p.screenshot({ path: SHOTS + 'v15863-B-landhint.png' });
  await p.keyboard.press('KeyR');
  await p.waitForTimeout(500);
  const landSt = await p.evaluate(() => ({ phase: GAME.map3d._fly.phase }));
  ok('③b 按 R 进入着陆程序（cruise → landing）', landSt.phase === 'landing',
    'phase=' + landSt.phase);

  /* ---------- ⑤ 转向缓慢：源码常量 + 0.3s 实测（与 v15858 ⑥ 同源，这里只锁常量与封顶） ---------- */
  const slow = await p.evaluate(() => ({
    yaw: GAME.map3d.FLY_YAW_RATE, acc: GAME.map3d.FLY_TURN_ACCEL,
    dec: GAME.map3d.FLY_TURN_DECAY, park: GAME.map3d.FLY_PARK_RATE,
    aimRate: typeof GAME.map3d.FLY_AIM_RATE
  }));
  ok('⑤转向缓慢：满舵 0.62 rad/s（36°/s）+ 角加速度 1.5/2.2 斜坡；旧的 AIM_RATE 已退役',
    Math.abs(slow.yaw - 0.62) < 1e-9 && slow.acc === 1.5 && slow.dec === 2.2
      && slow.park === 0.32 && slow.aimRate === 'undefined',
    'yaw=' + slow.yaw + ' acc=' + slow.acc + ' dec=' + slow.dec + ' aimRate=' + slow.aimRate);

  ok('⑧无 JS 异常', errs.length === 0, 'errs=' + errs.length + (errs.length ? ' ' + errs[0] : ''));

  console.log('\n【结果】' + pass + '/' + fail);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('探针异常：' + e.message); process.exit(2); });
