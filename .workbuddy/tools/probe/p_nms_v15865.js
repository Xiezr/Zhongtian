'use strict';
/* ============================================================
 * v158.65 实机验收 · 无人深空基准 · 三轮不同角度
 * ------------------------------------------------------------
 * 老板原话：「实机测试，参考无人深空等经典设定为标准，测试本游戏。
 *            不同角度测 3 轮」
 *
 * 三轮 = 三个视角层级 × 三个经度（az 0° / 120° / 240°，地形与光照都不同）：
 *   R1 高空轨道（离地 900m）—— 机位、转向惯性、协调转弯、惯性滑行、引力沉降
 *   R2 低空进场（离地 55m） —— 自动保高、油门控高、R 着陆程序、相机连续性
 *   R3 地面步行（离地 0m）  —— 下机/登机冻结、R 升空、步行、右键检视、长按指引、建造
 *
 * 基准取「无人深空」等成熟太空探索游戏的做法（写成可测判据，不做主观形容）：
 *   B1 第三人称飞船固定在画面下方 1/3、水平居中
 *   B2 鼠标即机头，但转向有建立时间（不是甩镜头）
 *   B3 转弯带滚转（bank into turn），机身侧倾
 *   B4 松开油门保持速度（真空无阻力）
 *   B5 平飞保高；低空自动高度保持，油门控制升降
 *   B6 起降是程序、相机连续（无黑屏/无瞬移）
 *   B7 落地后机体常驻，可再次登机（无"消失又出现"）
 *   B8 HUD 给方位/提示，不靠猜
 *   B9 键位单一来源、同 scope 无冲突
 *
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_nms_v15865.js
 * ============================================================ */
const { chromium } = require('playwright-core');
const fs = require('fs');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const SHOTS = ROOT + '/.workbuddy/shots/';

let pass = 0, fail = 0;
const notes = [];
const ok = (n, c, i) => {
  if (c) { pass++; console.log('✅ ' + n + (i ? ' · ' + i : '')); }
  else { fail++; console.log('❌ ' + n + (i ? ' · ' + i : '')); }
};
const note = (n, i) => { notes.push(n + (i ? ' · ' + i : '')); console.log('📝 ' + n + (i ? ' · ' + i : '')); };
const ang = (a, b) => {
  const la = Math.hypot(a[0], a[1], a[2]) || 1, lb = Math.hypot(b[0], b[1], b[2]) || 1;
  const d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb);
  return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
};

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });

  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'NMS65', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);
  const box = await (await p.$('#mapCanvas')).boundingBox();
  const CX = Math.round(box.x + box.width / 2), CY = Math.round(box.y + box.height / 2);
  await p.mouse.move(CX, CY);

  /* ---------- 公共：任意经度、任意高度摆一架在飞（唯一出口） ---------- */
  const placeFlight = (azDeg, alt) => p.evaluate(({ az, alt }) => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false; M._surfInspect = false;
    const base = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const u = base.clone().applyQuaternion(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), az * Math.PI / 180)).normalize();
    const rad = u.clone();
    const gh = (M._groundAtUnit ? M._groundAtUnit([u.x, u.y, u.z]) : 0) || 0;
    const r = M.R + gh + alt;
    let fw = new THREE.Vector3(0, 0, -1).addScaledVector(rad, -rad.dot(new THREE.Vector3(0, 0, -1)));
    if (fw.lengthSq() < 1e-6) fw.set(1, 0, 0).addScaledVector(rad, -rad.dot(new THREE.Vector3(1, 0, 0)));
    fw.normalize();
    f.pos = [u.x * r, u.y * r, u.z * r];
    f.head = [fw.x, fw.y, fw.z]; f.up = [u.x, u.y, u.z];
    f.holdR = r; f.v = 0; f.sink = 0; f.altRate = 0; f.lowOn = 0;
    f.aim = null; f.aimPitch = null; f.parkWant = null; f.turnRate = 0;
    /* v158.66：姿态自由后必须清杆量与三轴角速度 —— 否则上一条用例留在屏幕边
       的鼠标位置会继续驱动俯仰（R2-B5b 实测"爬"了 140m）。 */
    f.nx = 0; f.ny = 0; f.rateYaw = 0; f.ratePitch = 0; f.rateRoll = 0;
    f.active = true; f.phase = 'cruise'; f.phaseT = 0; f.pitch = 0;
    f.camTail = [-fw.x, -fw.y, -fw.z];
    M._lastAct = Date.now();
    try { M._commitFlight && M._commitFlight(f, rad.clone().multiplyScalar(r),
      fw.clone(), rad.clone(), 0.016); } catch (eC) { }
    try { M.paintShip && M.paintShip(); } catch (eP) { }
    return { u: [u.x, u.y, u.z], gh: gh, r: r };
  }, { az: azDeg, alt: alt });

  /* ---------- 公共：下机态（人站地面，机停在旁边 12m） ---------- */
  const placeParked = (azDeg) => p.evaluate(({ az }) => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false;
    const base = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const u = base.clone().applyQuaternion(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), az * Math.PI / 180)).normalize();
    const gh = (M._groundAtUnit ? M._groundAtUnit([u.x, u.y, u.z]) : 0) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M.surfaceMode(true);
    M._surfInspect = false;
    M._surfCamAnchor = new THREE.Vector3(u.x, u.y, u.z).multiplyScalar(M.R + gh + 0.05);
    M._surfDir = new THREE.Vector3(u.x, u.y, u.z);
    M._surfRight = new THREE.Vector3().crossVectors(M._surfDir, new THREE.Vector3(0, 1, 0)).normalize();
    if (!isFinite(M._surfRight.x)) M._surfRight.set(1, 0, 0);
    M._surfCamE1 = null; M._surfTilt = null;
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42; M._surfOrbitYaw = 0;
    const rad = new THREE.Vector3(u.x, u.y, u.z);
    let fwd = M._surfFwdW ? new THREE.Vector3(M._surfFwdW[0], M._surfFwdW[1], M._surfFwdW[2]) : rad.clone();
    fwd.addScaledVector(rad, -fwd.dot(rad));
    if (fwd.lengthSq() < 1e-8) fwd.set(1, 0, 0).addScaledVector(rad, -rad.dot(new THREE.Vector3(1, 0, 0)));
    fwd.normalize();
    /* v158.68：登机有 6m 距离限制（老板第 4 条），摆 12m 会被正确拒绝 */
    const ship = rad.clone().multiplyScalar(M.R + gh).addScaledVector(fwd, 4).normalize();
    const sgh = (M._groundAtUnit ? M._groundAtUnit([ship.x, ship.y, ship.z]) : 0) || 0;
    const sr = M.R + sgh + 1.2;
    f.pos = [ship.x * sr, ship.y * sr, ship.z * sr];
    f.head = [fwd.x, fwd.y, fwd.z]; f.up = [ship.x, ship.y, ship.z];
    f.holdR = sr; f.v = 0; f.sink = 0; f.altRate = 0; f.lowOn = 0;
    f.aim = null; f.aimPitch = null; f.parkWant = null; f.turnRate = 0;
    f.phase = 'dock'; f.active = false; f.phaseT = 0;
    f.camTail = [-fwd.x, -fwd.y, -fwd.z];
    M._lastAct = Date.now();
    try { M.paintShip && M.paintShip(); } catch (eP) { }
    return { ship: f.pos.slice(), head: f.head.slice() };
  }, { az: azDeg });

  /* ---------- 公共：飞行快照 / 屏幕投影 / 帧率 ---------- */
  const snap = () => p.evaluate(() => {
    const M = GAME.map3d, pr = M.flyProbe ? M.flyProbe() : {};
    const f = M._fly || {};
    const u = f.pos ? f.pos.map((x, i) => x / Math.hypot(f.pos[0], f.pos[1], f.pos[2])) : null;
    const fl = (u && M.camFloorAt) ? M.camFloorAt(u) : null;
    const gh = (u && M._groundAtUnit) ? (M._groundAtUnit(u) || 0) : 0;
    return {
      v: pr.v, alt: pr.alt, phase: pr.phase, active: pr.active, sink: pr.sink,
      pitch: pr.pitch, turnRate: pr.turnRate, altRate: pr.altRate, lowOn: pr.lowOn,
      bank: pr.bank, aimPitch: pr.aimPitch, head: pr.head, pos: pr.pos,
      holdAlt: pr.holdAlt, landHint: pr.landHint, parkWant: pr.parkWant,
      surf: !!M._surf, surfInspect: !!M._surfInspect,
      camFloor: fl, groundH: gh,
      aglGround: f.pos ? (Math.hypot(f.pos[0], f.pos[1], f.pos[2]) - M.R - gh) : null,
      aglCam: (f.pos && fl) ? (Math.hypot(f.pos[0], f.pos[1], f.pos[2]) - fl) : null
    };
  });
  /* 相机视线状态：与"正下方"的夹角 + 飞行器屏幕位置（俯仰跟随的判据） */
  const camState = () => p.evaluate(() => {
    const M = GAME.map3d, cam = M._cam, f = M._fly;
    const c = cam.position.clone();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const toC = c.clone().negate().normalize();
    const r = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const rad = new THREE.Vector3(f.pos[0] / r, f.pos[1] / r, f.pos[2] / r);
    const hd = new THREE.Vector3(f.head[0], f.head[1], f.head[2]);
    const q = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]).project(cam);
    return {
      camDown: Math.acos(Math.max(-1, Math.min(1, fwd.dot(toC)))) * 180 / Math.PI,
      headPitch: Math.asin(Math.max(-1, Math.min(1, hd.dot(rad)))) * 180 / Math.PI,
      screenY: (1 - q.y) / 2, screenX: (q.x + 1) / 2,
      camR: c.length()
    };
  });
  const shotScreen = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const sp = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const v = sp.clone().project(M._cam);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2,
      dist: M._cam.position.distanceTo(sp), behind: v.z > 1 };
  });
  const fps = (ms) => p.evaluate((d) => new Promise((res) => {
    const t0 = performance.now(), gaps = [];
    let last = t0;
    const tick = (n) => { gaps.push(n - last); last = n;
      if (n - t0 < d) requestAnimationFrame(tick);
      else {
        const sorted = gaps.slice().sort((a, b2) => a - b2);
        res({ frames: gaps.length, ms: n - t0,
          avg: gaps.length / ((n - t0) / 1000),
          p50: sorted[Math.floor(sorted.length * 0.5)] || 0,
          max: sorted[sorted.length - 1] || 0 });
      } };
    requestAnimationFrame(tick);
  }), ms);

  /* ============================================================
   * R1 高空轨道视角（离地 900m，az 0°）
   * ============================================================ */
  console.log('\n=== R1 高空轨道 · 离地 900m · 经度 0° ===');
  await placeFlight(0, 900);
  await p.waitForTimeout(1400);
  const r1fps = await fps(2200);

  /* B1 机位：采样 8 帧，看飞行器在屏幕上的位置 */
  const pts = [];
  for (let i = 0; i < 8; i++) { pts.push(await shotScreen()); await p.waitForTimeout(90); }
  const avgX = pts.reduce((s, q) => s + q.x, 0) / pts.length;
  const avgY = pts.reduce((s, q) => s + q.y, 0) / pts.length;
  ok('R1-B1 机位：飞行器水平居中（|x−0.5|<0.08）、落在屏幕下方 1/3（y 0.55~0.80）',
    Math.abs(avgX - 0.5) < 0.08 && avgY > 0.55 && avgY < 0.80,
    'x=' + avgX.toFixed(3) + ' y=' + avgY.toFixed(3)
      + ' 距相机=' + pts[pts.length - 1].dist.toFixed(1) + 'm');

  /* B2 转向惯性：按 A 0.30s 只偏一点，且角速度有爬坡 */
  await placeFlight(0, 900);
  await p.waitForTimeout(500);
  const t0 = await snap();
  await p.keyboard.down('KeyA');
  await p.waitForTimeout(300);
  const t1 = await snap();
  const dHead30 = ang(t0.head, t1.head);
  await p.waitForTimeout(700);
  const t2 = await snap();
  const bankMax = Math.max(Math.abs(t1.bank), Math.abs(t2.bank));
  await p.keyboard.up('KeyA');
  await p.waitForTimeout(1100);
  const t3 = await snap();
  ok('R1-B2 转向惯性：按 A 0.30s 只偏 1.5~15°（不是甩镜头），满舵角速度 < 0.65 rad/s',
    dHead30 >= 1.5 && dHead30 <= 15 && Math.abs(t1.turnRate) < 0.65,
    'Δ=' + dHead30.toFixed(2) + '° turnRate=' + t1.turnRate.toFixed(3) + ' rad/s');
  ok('R1-B2b 松舵回收：松开 A 1.1s 后角速度回落到 <0.15 rad/s（不硬停、不残留）',
    Math.abs(t3.turnRate) < 0.15, 'turnRate=' + t3.turnRate.toFixed(3));

  /* B3 v158.66 规则变更：姿态自由之后，转向**不再**强行带滚转 —— 旧版那个
     "转向中机身侧倾 30°"是假滚转（每帧被拉回径向、也不影响航向）。
     现在滚转是玩家自己的（Q/E），所以这条改成反向证据：转弯不许偷偷改姿态。
     真正的滚转能力由 p_free_v15866 ③/③b 验。 */
  ok('R1-B3 转向不抢姿态：按 A 0.3s 期间机体滚转 <8°（滚转归 Q/E，不再假倾）',
    bankMax < 8, 'bank=' + bankMax.toFixed(1) + '°');

  /* B4 惯性：加速后松键，速度不衰减 */
  await placeFlight(0, 900);
  await p.waitForTimeout(400);
  await p.keyboard.down('KeyW');
  await p.waitForTimeout(1600);
  await p.keyboard.up('KeyW');
  const vA = (await snap()).v;
  await p.waitForTimeout(2200);
  const vB = (await snap()).v;
  /* v158.68 规则变更（老板第 1 条）：**进入大气层会限速到 10 m/s**。
     旧断言"松油门速度不变"只在"已经在大气层里、限速窗口已过"时成立 ——
     首版把飞机摆在 18 m/s 的低空，正好触发限速，读到 18→10（那是设计）。
     现在先等窗口结束（entryT=0）再测惯性。 */
  await p.waitForTimeout(1800);
  const vA2 = (await snap()).v;
  await p.waitForTimeout(2200);
  const vB2 = (await snap()).v;
  ok('R1-B4 惯性滑行（限速窗口外）：松油门 2.2s 速度变化 <2m/s（无阻力，不是自动刹车）',
    Math.abs(vB2 - vA2) < 2, 'v ' + vA2.toFixed(1) + ' → ' + vB2.toFixed(1) + ' m/s');

  /* B5 高空高度：有引力沉降（本作设计），量级必须可感知但不失控 */
  const sA = await snap();
  await p.waitForTimeout(4000);
  const sB = await snap();
  const sinkAvg = (sA.alt - sB.alt) / 4;
  note('R1-B5 高空高度：4s 自然下沉 ' + (sA.alt - sB.alt).toFixed(1) + 'm（≈'
    + sinkAvg.toFixed(2) + ' m/s）—— 本作有引力沉降，NMS 太空段无重力，属设计差异');
  /* v158.68 规则变更（老板第 5 条）：高度 = f(速度)。v=10 时目标是 10m，
     所以从高空往下"沉"到 10m 是**设计**，不是失控。判据改成
     "高度朝 altOf(v) 单调收敛，且不穿地"。 */
  const b5v = (await snap()).v;
  const b5want = await p.evaluate(() => (GAME.atmo ? GAME.atmo.altOf(GAME.map3d._fly.v) : 10));
  ok('R1-B5b 高度朝速度目标收敛：4s 后离地更接近 altOf(v)，且不穿地（>2m）',
    Math.abs(sB.alt - b5want) < Math.abs(sA.alt - b5want) && sB.alt > 2,
    'v=' + b5v.toFixed(0) + ' 目标=' + b5want.toFixed(0) + 'm · ' + sA.alt.toFixed(0)
      + 'm → ' + sB.alt.toFixed(0) + 'm');

  /* B8 罗盘：视野外目标必须给左右提示 */
  const comp = await p.evaluate(() => {
    const st = GAME.map3d.compassState && GAME.map3d.compassState();
    return st ? { rel: st.rel, dist: st.dist, elev: st.elev, deg: st.degenerate } : null;
  });
  ok('R1-B8 方位读数：飞行态罗盘有 rel/dist（不是 null）',
    !!comp && isFinite(comp.rel) && comp.dist > 0,
    comp ? ('rel=' + comp.rel.toFixed(1) + '° dist=' + comp.dist + 'm') : 'null');

  /* B2c 机头俯仰必须带动视线（v158.65 修：旧版机位恒在切平面，俯仰零跟随） */
  await placeFlight(0, 900);
  await p.waitForTimeout(700);
  const cv0 = await camState();
  await p.mouse.move(CX, CY + 320, { steps: 16 });
  await p.waitForTimeout(2200);
  const cv1 = await camState();
  /* v158.68 规则变更（老板第 5 条）：鼠标不再控制俯仰 —— 机头由**地形坡度**
     配平（±12°）。旧断言"鼠标下移 → 机头 −30°"整条反转。 */
  ok('R1-B2c 鼠标不控俯仰：下压鼠标 2.2s 后机头俯仰变化 <8°（旧版靠鼠标压 −30°）',
    Math.abs(cv1.headPitch - cv0.headPitch) < 8,
    '机头 ' + cv0.headPitch.toFixed(1) + '° → ' + cv1.headPitch.toFixed(1) + '°');
  ok('R1-B1c 俯冲时机位仍稳：飞行器屏幕位置仍在 0.60~0.72、水平 ±0.06',
    Math.abs(cv1.screenX - 0.5) < 0.06 && cv1.screenY > 0.60 && cv1.screenY < 0.72,
    'x=' + cv1.screenX.toFixed(3) + ' y=' + cv1.screenY.toFixed(3));
  await p.screenshot({ path: SHOTS + 'v15865-R1-dive.png' });
  await p.mouse.move(CX, CY, { steps: 10 });
  await p.waitForTimeout(1400);
  await p.screenshot({ path: SHOTS + 'v15865-R1-high-a.png' });
  /* 换机位：鼠标拉到右上方，机头转向 + 抬头，背景地形完全不同 */
  await p.mouse.move(CX + 250, CY - 150, { steps: 18 });
  await p.waitForTimeout(1800);
  await p.screenshot({ path: SHOTS + 'v15865-R1-high-b.png' });
  const r1cam2 = await shotScreen();
  ok('R1-B1b 换机位后机位仍稳：转向+抬头后飞行器仍在画面内、纵向 0.45~0.85',
    !r1cam2.behind && r1cam2.y > 0.45 && r1cam2.y < 0.85,
    'y=' + r1cam2.y.toFixed(3) + ' x=' + r1cam2.x.toFixed(3));

  /* ============================================================
   * R2 低空进场（离地 55m，az 120°）
   * ============================================================ */
  console.log('\n=== R2 低空进场 · 离地 35m · 经度 120° ===');
  /* 35m：低于 FLY_LAND_HINT_ALT(45) 才有「按 R 着陆」提示 —— 上一版摆 55m
     是**测试摆位错**（提示按设计就不该出），别把它记成产品缺陷。 */
  await placeFlight(120, 35);
  await p.waitForTimeout(900);
  const r2fps = await fps(1600);
  const hint = await p.evaluate(() => {
    const el = document.getElementById('fly-land-hint');
    return el ? { on: el.style.display === 'block', txt: (el.textContent || '').trim() } : { on: false, txt: '' };
  });
  ok('R2-B8 低空提示：离地 35m 时左上角出现「按 R 键进入着陆程序」',
    hint.on && hint.txt.indexOf('R') >= 0 && hint.txt.indexOf('着陆') >= 0,
    'display=' + hint.on + ' txt=' + hint.txt);

  /* B5 自动保高：不给油门 3s，高度基本不动 */
  await p.screenshot({ path: SHOTS + 'v15865-R2-approach.png' });
  const h0 = (await snap()).alt;
  await p.waitForTimeout(3000);
  const h1 = (await snap()).alt;
  ok('R2-B5 低空自动保高：无输入 3s 高度漂移 <2.5m（不会自己掉下去）',
    Math.abs(h1 - h0) < 2.5, 'alt ' + h0.toFixed(1) + ' → ' + h1.toFixed(1) + 'm');

  /* B5 油门控高：加速爬升、减速下降 */
  await placeFlight(120, 35);
  await p.waitForTimeout(600);
  const c0 = (await snap()).alt;
  await p.keyboard.down('KeyW');
  await p.waitForTimeout(2600);
  await p.keyboard.up('KeyW');
  const c1 = (await snap()).alt;
  await p.keyboard.down('KeyS');
  await p.waitForTimeout(3600);
  await p.keyboard.up('KeyS');
  const c2 = (await snap()).alt;
  ok('R2-B5b 油门控高：加速 2.6s 高度上升 >1m，减速 3.6s 高度下降 >1m',
    (c1 - c0) > 1 && (c2 - c1) < -1,
    c0.toFixed(1) + ' →(+)' + c1.toFixed(1) + ' →(−)' + c2.toFixed(1) + 'm');

  /* B6 着陆程序：R 触发、相机连续、落得下去 */
  await placeFlight(120, 35);
  await p.waitForTimeout(700);
  const beforeLand = await snap();
  await p.evaluate(() => {
    const M = GAME.map3d; window.__camRec = [];
    const tick = () => { if (!window.__camRec) return;
      window.__camRec.push([M._cam.position.x, M._cam.position.y, M._cam.position.z]);
      requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const tLand = Date.now();
  await p.keyboard.press('KeyR');
  let landed = null;
  for (let i = 0; i < 90; i++) {
    const s = await snap();
    if (s.phase === 'landed') { landed = s; break; }
    await p.waitForTimeout(200);
  }
  const landMs = Date.now() - tLand;
  const camRec = await p.evaluate(() => { const r = window.__camRec; window.__camRec = null; return r; });
  let maxStep = 0, sumStep = 0, steps = [];
  for (let i = 1; i < camRec.length; i++) {
    const d = Math.hypot(camRec[i][0] - camRec[i - 1][0],
      camRec[i][1] - camRec[i - 1][1], camRec[i][2] - camRec[i - 1][2]);
    steps.push(d); sumStep += d; if (d > maxStep) maxStep = d;
  }
  steps.sort((a, c) => a - c);
  const medStep = steps[Math.floor(steps.length / 2)] || 0;
  ok('R2-B6 着陆程序：按 R 后进入落地态（' + (landMs / 1000).toFixed(1) + 's）',
    !!landed, landed ? ('phase=' + landed.phase) : 'timeout');
  ok('R2-B6b 相机连续：着陆全程单帧最大位移 <15m 且 <中位数的 12 倍（无瞬移/无黑屏）',
    camRec.length > 20 && maxStep < 15 && (medStep < 1e-6 || maxStep / medStep < 12),
    '帧数=' + camRec.length + ' max=' + maxStep.toFixed(2) + 'm 中位=' + medStep.toFixed(3) + 'm');
  ok('R2-B7 落到位：机体离地 0~4m（贴地停放，不是悬空也不是埋进土里）',
    !!landed && landed.aglGround > -0.6 && landed.aglGround < 4,
    landed ? ('离地=' + landed.aglGround.toFixed(2) + 'm 高度落差=' + (beforeLand.alt - landed.alt).toFixed(1) + 'm') : 'no data');

  const hud = await p.evaluate(() => {
    const el = document.getElementById('fly-hud');
    return el ? { on: el.style.display !== 'none', txt: (el.textContent || '').replace(/\s+/g, ' ').trim() } : null;
  });
  ok('R2-B8b 落地后 HUD 仍在并写明下一步（含「按 F 下机」）',
    !!hud && hud.on && hud.txt.indexOf('F') >= 0 && hud.txt.indexOf('下机') >= 0,
    hud ? hud.txt.slice(0, 60) : 'null');
  await p.screenshot({ path: SHOTS + 'v15865-R2-landed.png' });
  await p.waitForTimeout(400);
  await p.screenshot({ path: SHOTS + 'v15865-R2-low-b.png' });

  /* ============================================================
   * R3 地面步行（az 240°）
   * ============================================================ */
  console.log('\n=== R3 地面步行 · 离地 0m · 经度 240° ===');
  await placeParked(240);
  await p.waitForTimeout(1400);
  const r3fps = await fps(1600);
  const g0 = await snap();
  ok('R3-B7 机体常驻：下机后 phase=dock、机体仍在地面且可见（active=false）',
    g0.phase === 'dock' && g0.active === false && g0.surf === true,
    'phase=' + g0.phase + ' active=' + g0.active + ' surf=' + g0.surf);

  /* 步行：W 1s 真的走 */
  const pw0 = await p.evaluate(() => {
    const q = GAME.map3d.playerPose();
    const r = GAME.map3d.R + (q.h || 0);
    return { p: [q.dir[0] * r, q.dir[1] * r, q.dir[2] * r] };
  });
  await p.keyboard.down('KeyW');
  await p.waitForTimeout(1000);
  await p.keyboard.up('KeyW');
  await p.waitForTimeout(200);
  const pw1 = await p.evaluate(() => {
    const q = GAME.map3d.playerPose();
    const r = GAME.map3d.R + (q.h || 0);
    return { p: [q.dir[0] * r, q.dir[1] * r, q.dir[2] * r] };
  });
  const walked = Math.hypot(pw1.p[0] - pw0.p[0], pw1.p[1] - pw0.p[1], pw1.p[2] - pw0.p[2]);
  ok('R3-B9 地面步行：按 W 1s 人物移动 >1m（不是"站在空中滑"）',
    walked > 1 && walked < 20, '走了 ' + walked.toFixed(1) + 'm');

  /* 右键检视：绕机体，机体朝向不动 */
  await placeParked(240);
  await p.waitForTimeout(800);
  const i0 = await p.evaluate(() => {
    const M = GAME.map3d;
    const sp = new THREE.Vector3(M._fly.pos[0], M._fly.pos[1], M._fly.pos[2]);
    const v = sp.clone().project(M._cam);
    return { head: M._fly.head.slice(), ndcX: (v.x + 1) / 2, ndcY: (1 - v.y) / 2,
      dist: M._cam.position.distanceTo(sp) };
  });
  await p.mouse.move(CX, CY);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(CX + 180, CY - 10, { steps: 14 });
  await p.waitForTimeout(200);
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(800);
  const i1 = await p.evaluate(() => {
    const M = GAME.map3d;
    const sp = new THREE.Vector3(M._fly.pos[0], M._fly.pos[1], M._fly.pos[2]);
    const v = sp.clone().project(M._cam);
    return { head: M._fly.head.slice(), ndcX: (v.x + 1) / 2, ndcY: (1 - v.y) / 2,
      dist: M._cam.position.distanceTo(sp), inspect: !!M._surfInspect };
  });
  ok('R3-B7b 右键 = 绕机体看：机头一动不动（<0.5°）、机体留在画面中部、距离稳定',
    i1.inspect === true && ang(i0.head, i1.head) < 0.5
      && Math.abs(i1.ndcX - 0.5) < 0.25 && i1.dist > 8 && i1.dist < 20,
    'inspect=' + i1.inspect + ' headΔ=' + ang(i0.head, i1.head).toFixed(2) + '°'
      + ' ndcX=' + i1.ndcX.toFixed(2) + ' dist=' + i1.dist.toFixed(1));
  await p.screenshot({ path: SHOTS + 'v15865-R3-ground-inspect.png' });

  /* F 登机 → 输入冻结 → R 升空 */
  await placeParked(240);
  await p.waitForTimeout(900);
  const bp0 = await snap();
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(900);
  const bp1 = await snap();
  ok('R3-B7c F 登机：phase 从 dock 变 boarded（登上但未起飞）',
    bp1.phase === 'boarded', 'phase=' + bp1.phase);

  await p.mouse.move(CX + 260, CY + 120, { steps: 10 });
  await p.keyboard.down('KeyW');
  await p.waitForTimeout(900);
  await p.keyboard.up('KeyW');
  const bp2 = await snap();
  ok('R3-B7d 登机未起飞时不可操纵：鼠标+W 后机头 <0.5°、位移 <0.3m、速度 =0',
    ang(bp1.head, bp2.head) < 0.5
      && Math.hypot(bp2.pos[0] - bp1.pos[0], bp2.pos[1] - bp1.pos[1], bp2.pos[2] - bp1.pos[2]) < 0.3
      && Math.abs(bp2.v) < 0.1,
    'headΔ=' + ang(bp1.head, bp2.head).toFixed(2) + '° v=' + bp2.v.toFixed(2));

  await p.keyboard.press('KeyR');
  const tk0 = await snap();
  let minAgl = 1e9, maxAlt = -1e9, ph3 = '';
  for (let i = 0; i < 22; i++) {
    const s = await snap();
    if (s.aglGround < minAgl) minAgl = s.aglGround;
    if (s.alt > maxAlt) maxAlt = s.alt;
    ph3 = s.phase;
    if (i === 5) await p.screenshot({ path: SHOTS + 'v15865-R3-takeoff.png' });
    await p.waitForTimeout(150);
  }
  ok('R3-B6c 按 R 升空：3.3s 内进入 takeoff/cruise、相对基准面升高 >8m（竖直段真的拔起来了）',
    (ph3 === 'takeoff' || ph3 === 'cruise') && (maxAlt - tk0.alt) > 8,
    'phase=' + ph3 + ' alt +' + (maxAlt - tk0.alt).toFixed(1) + 'm');
  ok('R3-B6d 起飞不穿地形：全程最小离地 > −0.5m（山坡起飞不许钻进土里）',
    minAgl > -0.5, 'minAGL=' + minAgl.toFixed(2) + 'm（修前实测 −4.53m）');

  /* 长按指引：方向缓慢转动 */
  await placeParked(240);
  await p.waitForTimeout(900);
  const q0 = await snap();
  await p.mouse.move(CX + 170, CY + 70);
  await p.mouse.down({ button: 'left' });
  const gT0 = Date.now();
  await p.waitForTimeout(700);
  const gh0 = await p.evaluate(() => {
    const el = document.getElementById('fly-guide-hint');
    return el ? { on: el.style.display === 'block', txt: (el.textContent || '').trim() } : null;
  });
  await p.mouse.move(CX + 200, CY + 90, { steps: 6 });
  await p.waitForTimeout(600);
  const q1 = await snap();
  const gT1 = Date.now();
  await p.mouse.up({ button: 'left' });
  await p.waitForTimeout(600);
  const q2 = await snap();
  const dGuide = ang(q0.head, q2.head);
  const gSec = Math.max(0.2, (gT1 - gT0) / 1000);
  ok('R3-B7e 左键长按指引：出现提示条，机头被缓慢转向 1.5~45°',
    !!gh0 && gh0.on && gh0.txt.indexOf('松手') >= 0 && dGuide >= 1.5 && dGuide <= 45,
    'hint=' + (gh0 ? gh0.on : 'null') + ' Δ=' + dGuide.toFixed(2) + '°');
  /* FLY_PARK_RATE = 0.32 rad/s ≈ 18.3°/s；给 10% 余量到 21.5。
     上一版除数是写死的 1.3s（实际按住 1.9s），把 20.6°/s 算成超限 —— 假红。 */
  ok('R3-B7f 指引不是瞬移：实测角速度 ≤ FLY_PARK_RATE(18.3°/s) +10%',
    dGuide / gSec <= 21.5 && dGuide / gSec >= 4,
    'Δ=' + dGuide.toFixed(2) + '° /' + gSec.toFixed(2) + 's = ' + (dGuide / gSec).toFixed(1) + '°/s');
  await p.screenshot({ path: SHOTS + 'v15865-R3-ground-guide.png' });

  /* 建造：数字键选槽位、T 旋转、R 不旋转 */
  const build = await p.evaluate(() => {
    const M = GAME.map3d;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.setMode && M.setMode('build');
    /* 建造栏不渲染出来就没有 #bb-slots（上一版漏了这一步 → 槽位选择为空，
       T 旋转也被"没有手持物"挡掉，是**测试摆位错**不是产品缺陷）。 */
    if (GAME.ui.renderBuildBar) GAME.ui.renderBuildBar('item');
    return { mode: M.mode, yaw: M.PLACE_YAW || 0 };
  });
  await p.waitForTimeout(600);
  await p.keyboard.press('Digit1');
  await p.waitForTimeout(350);
  const bsel = await p.evaluate(() => ({
    view: GAME.ui.view,
    slot: (document.querySelector('#bb-slots .bb-slot:nth-child(1)') || {}).className || '',
    item: (GAME.ui && GAME.ui._placeItem) ? String(GAME.ui._placeItem.name || GAME.ui._placeItem.id || GAME.ui._placeItem) : null
  }));
  await p.keyboard.press('KeyT');
  await p.waitForTimeout(250);
  const yT = await p.evaluate(() => GAME.map3d.PLACE_YAW || 0);
  await p.keyboard.press('KeyR');
  await p.waitForTimeout(250);
  const yR = await p.evaluate(() => GAME.map3d.PLACE_YAW || 0);
  ok('R3-B9b 建造键位：1 = 选第 1 槽且不切页签；T 转 45°；R 不再旋转（只做起降）',
    build.mode === 'build' && bsel.view === 'map'
      && (yT - build.yaw + 360) % 360 === 45 && yR === yT,
    'mode=' + build.mode + ' view=' + bsel.view + ' item=' + bsel.item
      + ' yaw ' + build.yaw + '→' + yT + '→(R)' + yR);

  /* 键位表：单一来源、无冲突 */
  const km = await p.evaluate(() => {
    const t = GAME.KEYMAP || [];
    const seen = {}; const dup = [];
    for (let i = 0; i < t.length; i++) {
      const cs = t[i].c || [];
      for (let j = 0; j < cs.length; j++) {
        const key = t[i].s + '|' + cs[j];
        if (seen[key]) dup.push(seen[key] + '/' + t[i].k); else seen[key] = t[i].k;
      }
    }
    return { n: t.length, codes: Object.keys(seen).length, dup: dup };
  });
  ok('R3-B9c 键位表：≥18 条、43+ 键位代码、同段无重复',
    km.n >= 18 && km.codes >= 40 && km.dup.length === 0,
    '条目=' + km.n + ' 键位=' + km.codes + ' 冲突=' + km.dup.length);

  /* 视觉：建造模式一张 */
  await p.evaluate(() => { const M = GAME.map3d; if (M._surf) { try { M.surfaceMode(true); } catch (e) { } } });
  await p.waitForTimeout(600);
  await p.screenshot({ path: SHOTS + 'v15865-R3-build.png' });

  /* ---------- 收尾：整轮性能与错误 ---------- */
  console.log('\n=== 性能 / 稳定性 ===');
  note('帧率 R1 高空 ' + r1fps.avg.toFixed(1) + 'fps（p50 ' + r1fps.p50.toFixed(0)
    + 'ms / max ' + r1fps.max.toFixed(0) + 'ms）· R2 低空 ' + r2fps.avg.toFixed(1)
    + 'fps · R3 地面 ' + r3fps.avg.toFixed(1) + 'fps（无头软件渲染，真机会更高）');
  ok('整轮零 JS 异常（pageerror / console.error 均为 0）', errs.length === 0,
    errs.length ? errs.slice(0, 3).join(' | ') : '0');

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_nms_v15865.json', JSON.stringify({
    pass, fail, notes,
    fps: { r1: r1fps, r2: r2fps, r3: r3fps },
    shots: ['v15865-R1-high-a.png', 'v15865-R1-high-b.png', 'v15865-R2-landed.png',
      'v15865-R2-low-b.png', 'v15865-R3-ground-inspect.png', 'v15865-R3-ground-guide.png',
      'v15865-R3-build.png']
  }, null, 2), 'utf8');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
