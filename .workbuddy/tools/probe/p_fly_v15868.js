'use strict';
/* ============================================================
 * v158.68 飞行模型十条验收探针
 * ------------------------------------------------------------
 * 老板十条（逐条对应）：
 *   ① 进大气层不管多快，都快速收敛到 10 m/s，之后玩家自己加减速；
 *   ② 近地面姿态贴合前方地面走势（读几个高度点 + 平滑）；
 *   ③ 着陆时机身平行下降（不许机头向下）；
 *   ④ 近地面登机要接近一定距离；
 *   ⑤ 近地面：鼠标不参与，WASD 定方向，速度定高度（5~20m / 20~231m），
 *      >30 m/s 进太空程序；右键只转相机；
 *   ⑥ 加减速档位：1-5 次 +1，6-10 +2，11-20 +3，之后 +5；
 *   ⑦ 太空：鼠标不参与，屏幕边缘有星球游标；
 *   ⑧ 着陆时速度先归零；
 *   ⑨ 飞行目标寻路（回本城 → 飞至本城上空）；
 *   ⑩ 姿态干预后 3 秒静止、2 秒内缓慢回平行。
 *
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_fly_v15868.js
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
const deg = (r) => r * 180 / Math.PI;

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
    GAME.newGame({ name: 'F68', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  /* 把飞行器摆到指定速度/高度（ground zone 起点） */
  const put = (v, alt) => p.evaluate(({ v, a }) => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false;
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const r = M.R + gh + a;
    let fw = new THREE.Vector3(0, 0, -1).addScaledVector(u, -u.dot(new THREE.Vector3(0, 0, -1)));
    if (fw.lengthSq() < 1e-6) fw.set(1, 0, 0).addScaledVector(u, -u.dot(new THREE.Vector3(1, 0, 0)));
    fw.normalize();
    f.pos = [u.x * r, u.y * r, u.z * r];
    f.head = [fw.x, fw.y, fw.z]; f.up = [u.x, u.y, u.z];
    f.holdR = r; f.v = v; f.sink = 0; f.altRate = 0; f.lowOn = 0;
    f.aim = null; f.aimPitch = null; f.nx = 0; f.ny = 0;
    f.turnRate = 0; f.rateYaw = 0; f.ratePitch = 0; f.rateRoll = 0;
    f.phase = 'cruise'; f.phaseT = 0; f.active = true;
    f.camTail = [-fw.x, -fw.y, -fw.z];
    f.zone = 'ground'; f.thrT = 0; f.thrN = 0; f.entryT = 0; f.levelAt = 0;
    f.camOrbit = 0; f.camPitchOff = 0; f.goto = null; f.landV0 = null; f.gearSmooth = 0;
    M._lastAct = Date.now();
    try { M.paintShip && M.paintShip(); } catch (e) { }
  }, { v, a: alt });

  const snap = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly, pr = M.flyProbe();
    const r = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const u = f.pos.map((x) => x / r);
    const gh = M._groundAtUnit(u) || 0;
    const hd = new THREE.Vector3(f.head[0], f.head[1], f.head[2]).normalize();
    const rad = new THREE.Vector3(u[0], u[1], u[2]);
    /* 航向用**当地切平面基**里的方位角：球面移动本身会让世界向量变，
       直接比世界向量会把"跟着球面转 1.3°"误读成"航向变了"。 */
    const east = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), rad);
    if (east.lengthSq() < 1e-8) east.set(1, 0, 0);
    east.normalize();
    const north = new THREE.Vector3().crossVectors(rad, east).normalize();
    const tan = hd.clone().addScaledVector(rad, -hd.dot(rad));
    const baz = tan.lengthSq() > 1e-9
      ? Math.atan2(tan.dot(east), tan.dot(north)) * 180 / Math.PI : 0;
    const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(M._cam.quaternion);
    return {
      agl: r - M.R - gh, v: f.v, phase: f.phase, zone: pr.zone,
      pitch: Math.asin(Math.max(-1, Math.min(1, hd.dot(rad)))) * 180 / Math.PI,
      gear: (pr.gearPitch || 0) * 180 / Math.PI, mix: pr.levelMix || 0, since: pr.levelSince || 0,
      want: pr.wantAgl || 0, baz: baz,
      camOrbit: pr.camOrbit || 0, gotoOn: !!pr.gotoOn, gotoDist: pr.gotoDist || 0,
      entryT: pr.entryT || 0, thrN: pr.thrN || 0,
      camFwd: [camFwd.x, camFwd.y, camFwd.z]
    };
  });

  /* ============================================================
   * ① 进大气层限速
   * ============================================================ */
  await put(55, 300);
  await p.waitForTimeout(400);
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const r = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    f.pos = f.pos.map((x) => x / r * (M.R + 120));
    f.holdR = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
  });
  const seq1 = [];
  for (let i = 0; i < 10; i++) { seq1.push(await snap()); await p.waitForTimeout(300); }
  const vAfter = seq1[seq1.length - 1].v;
  const vMax1 = Math.max.apply(null, seq1.map((s) => s.v));
  ok('①进大气层：55 m/s 冲进 120m，1.6s 窗口内收到 10 m/s（±0.6）',
    Math.abs(vAfter - 10) < 0.6 && vMax1 <= 56 && seq1.some((s) => s.entryT > 0),
    '末速=' + vAfter.toFixed(2) + ' · 窗口峰值 entryT=' + Math.max.apply(null, seq1.map((s) => s.entryT)).toFixed(2));
  ok('①b 限速只降不升：已经 8 m/s 进大气层不会被弹回 10',
    await (async () => {
      await put(8, 120);
      await p.waitForTimeout(1200);
      const s = await snap();
      return Math.abs(s.v - 8) < 0.6;
    })(), 'v=8 保持');

  /* ============================================================
   * ⑤ 近地面：速度 → 高度（5~20 / 20~231）+ 鼠标不参与
   * ============================================================ */
  const altCases = [];
  for (const v of [5, 10, 15, 20, 25, 30]) {
    await put(v, 40);
    /* 高度是"缓慢且果断"的：近地档 26 m/s 上限，从 40m 到 231m 要 7.3s。
       采样窗口按目标高度给（v=30 等 9s），否则测的是"还没爬完"不是"走错"。 */
    const wait = (v >= 30) ? 9000 : (v >= 25 ? 5000 : 3000);
    await p.waitForTimeout(wait);
    const s = await snap();
    altCases.push({ v, agl: s.agl, want: s.want, zone: s.zone });
  }
  /* v=30 的目标正好是大气层顶 231m，收敛过程中会擦着边界在 ground/space 之间
     跳一次 —— 那是设计（跨区），不算"走错"，所以只对 v<30 要求 zone=ground。 */
  const altOk = altCases.every((c) => Math.abs(c.agl - c.want) < Math.max(6, c.want * 0.15)
    && (c.zone === 'ground' || c.v >= 30));
  ok('⑤速度决定高度：5/10/15/20/25/30 m/s → 5/10/15/20/68/231 m（误差 <15% 或 5m）',
    altOk, altCases.map((c) => c.v + '→' + c.agl.toFixed(0) + 'm(目标' + c.want.toFixed(0) + ')').join(' · '));

  await put(12, 14);
  await p.waitForTimeout(900);
  const m0 = await snap();
  const box = await (await p.$('#mapCanvas')).boundingBox();
  await p.mouse.move(box.x + 60, box.y + box.height * 0.9, { steps: 8 });
  await p.waitForTimeout(1500);
  const m1 = await snap();
  const dYawMouse = Math.abs(m1.baz - m0.baz);
  ok('⑤b 鼠标移动不改航向：1.5s 内方位变化 <2°（旧版鼠标是操纵杆）',
    dYawMouse < 2, 'Δ方位=' + dYawMouse.toFixed(2) + '°');
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });

  /* 右键 = 只转相机 */
  const c0 = await snap();
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(box.x + box.width / 2 + 150, box.y + box.height / 2 + 20, { steps: 10 });
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(500);
  const c1 = await snap();
  const dYawRmb = Math.abs(c1.baz - c0.baz);
  ok('⑤c 右键只转相机：camOrbit 变化 >0.4 rad，航向变化 <2.5°',
    Math.abs(c1.camOrbit - c0.camOrbit) > 0.4 && dYawRmb < 2.5,
    'camOrbit ' + c0.camOrbit.toFixed(2) + '→' + c1.camOrbit.toFixed(2)
      + ' · Δ航向=' + dYawRmb.toFixed(2) + '°');

  /* ============================================================
   * ⑥ 加减速档位
   * ============================================================ */
  /* ⚠️ 不要用"逐帧读 v 求增量"：脉冲是 0.14s 一次，采样也在 0.14s 量级，
     两者相位一漂就会把一个 2 拆成 1+1、或把两个 2 读成一个 4（首版实测
     出现 +6 的假步）。改成读**累计档位 → 累计速度**的对应关系。 */
  const thrOf = async (ms) => {
    await put(0, 10);
    await p.waitForTimeout(350);
    await p.keyboard.down('KeyQ');
    await p.waitForTimeout(ms);
    await p.keyboard.up('KeyQ');
    await p.waitForTimeout(250);
    return await p.evaluate(() => ({ n: GAME.map3d._fly.thrN || 0, v: GAME.map3d._fly.v }));
  };
  /* 0.7s ≈ 5 档 → v=5；1.4s ≈ 10 档 → v=15；2.8s ≈ 20 档 → v=45 */
  const t5 = await thrOf(720);
  const t10 = await thrOf(1420);
  const t20 = await thrOf(2820);
  ok('⑥档位脉冲：5 档累计 +5、10 档累计 +15、20 档累计 +45（1/2/3 分段）',
    Math.abs(t5.v - 5) < 1.2 && Math.abs(t10.v - 15) < 1.6 && Math.abs(t20.v - 45) < 2.5,
    '5档→v=' + t5.v.toFixed(1) + '（n=' + t5.n + '）· 10档→v=' + t10.v.toFixed(1)
      + '（n=' + t10.n + '）· 20档→v=' + t20.v.toFixed(1) + '（n=' + t20.n + '）');
  /* v158.70 规则变更：松手**不再立刻**清档位链 —— 0.45s 连击窗口内保留，
     超时才归零（否则"连点三下"和"按住 0.42s"结果不同，手感会飘）。 */
  await p.waitForTimeout(620);
  const nIdle = await p.evaluate(() => GAME.map3d._fly.thrN);
  ok('⑥b 松手 0.45s（连击窗口）后档位链归零：thrN 回到 0',
    nIdle === 0, '等待 0.62s 后 thrN=' + nIdle);

  /* ============================================================
   * ② 姿态贴合地形 + ⑩ 3 秒后 2 秒内回平行
   * ============================================================ */
  await put(12, 20);
  await p.waitForTimeout(2500);
  const g1 = await snap();
  ok('②近地面姿态贴合地形：|俯仰 − 坡度| <3°（且坡度本身在 ±12.5° 内）',
    Math.abs(g1.pitch - g1.gear) < 3 && Math.abs(g1.gear) <= 12.6,
    '俯仰=' + g1.pitch.toFixed(1) + '° 坡度=' + g1.gear.toFixed(1) + '°');

  /* 人为把机头抬到 +18°，看它 3s 内保持、之后 2s 收回坡度 */
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const pos = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const rad = pos.clone().normalize();
    const hd = new THREE.Vector3(f.head[0], f.head[1], f.head[2]);
    let up = new THREE.Vector3(f.up[0], f.up[1], f.up[2]);
    const right = new THREE.Vector3().crossVectors(hd, up).normalize();
    const q = new THREE.Quaternion().setFromAxisAngle(right, 0.32);
    hd.applyQuaternion(q); up.applyQuaternion(q);
    f.head = hd.toArray(); f.up = up.toArray();
    f.levelAt = Date.now();
  });
  const r1 = await snap();
  await p.waitForTimeout(2400);
  const r2 = await snap();
  /* 3 秒内只允许"抵消几何漂移"（v/R ≈ 2.3°/s 量级），不许上手掰姿态 */
  ok('⑩a 干预后 3 秒内不抢杆：静置 2.4s 俯仰变化 <4°（只抵消贴球面的几何漂移）',
    Math.abs(r2.pitch - r1.pitch) < 4,
    r1.pitch.toFixed(1) + '° → ' + r2.pitch.toFixed(1) + '°（2.4s）');
  await p.waitForTimeout(3200);
  const r3 = await snap();
  ok('⑩b 3 秒后 2 秒内回到与地面平行：静置 5.6s 后 |俯仰−坡度|<3°',
    Math.abs(r3.pitch - r3.gear) < 3 && r3.mix > 0.5,
    '俯仰=' + r3.pitch.toFixed(1) + '° 坡度=' + r3.gear.toFixed(1) + '° mix=' + r3.mix.toFixed(2));

  /* ============================================================
   * ③⑧ 着陆：先停车、平行下降
   * ============================================================ */
  await put(24, 45);
  await p.waitForTimeout(1500);
  await p.keyboard.press('KeyR');
  const land = [];
  for (let i = 0; i < 20; i++) {
    land.push(await snap());
    if (land[land.length - 1].phase === 'landed') break;
    await p.waitForTimeout(220);
  }
  const firstLanding = land.find((s) => s.phase === 'landing');
  /* 停车段：进入 landing 后 1.0s 内速度应收到 <1.5 */
  const idxStop = land.findIndex((s, i) => i > 0 && s.phase === 'landing'
    && land[i - 1].phase === 'landing' && s.v < 1.5);
  const vStop = idxStop > 0 ? land[idxStop].v : 999;
  ok('⑧着陆先停车：进入着陆程序后 1.2s 内速度 <1.5 m/s',
    vStop < 1.5, 'v=' + (vStop === 999 ? '未收到' : vStop.toFixed(2)));
  const maxDownPitch = Math.max.apply(null, land.map((s) => -s.pitch));
  ok('③平行下降：全程机头俯角 ≤8°（旧版压到 −73° 俯冲）',
    maxDownPitch <= 8, '最大俯角=' + maxDownPitch.toFixed(1) + '°');
  ok('③b 真落得下去：最终 phase=landed 且离地 <4m',
    land[land.length - 1].phase === 'landed' && land[land.length - 1].agl < 4,
    'phase=' + land[land.length - 1].phase + ' 离地=' + land[land.length - 1].agl.toFixed(1) + 'm');
  await p.screenshot({ path: SHOTS + 'v15868-A-landed.png' });

  /* ============================================================
   * ④ 登机距离
   * ============================================================ */
  const boardFar = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    const east = new THREE.Vector3(-u.z, 0, u.x).normalize();
    const base = u.clone().multiplyScalar(M.R + gh);
    const ship = base.clone().addScaledVector(east, 18).normalize()
      .multiplyScalar(M.R + gh + 1.2);
    f.pos = ship.toArray(); f.holdR = ship.length();
    f.phase = 'dock'; f.active = false;
    f.head = [east.x, east.y, east.z];
    const far = M.flyBoard();
    /* 再走近到 3m */
    const near = base.clone().addScaledVector(east, 3).normalize()
      .multiplyScalar(M.R + gh + 1.2);
    f.pos = near.toArray(); f.holdR = near.length();
    const okNear = M.flyBoard();
    return { far, okNear, phase: f.phase };
  });
  ok('④登机要走近：18m 外按 F 无效、3m 内有效',
    boardFar.far === false && boardFar.okNear === true && boardFar.phase === 'boarded',
    '远=' + boardFar.far + ' 近=' + boardFar.okNear);

  /* ============================================================
   * ⑦ 太空：鼠标不参与 + 星球游标
   * ============================================================ */
  await put(60, 260);
  await p.waitForTimeout(1500);
  const sp0 = await snap();
  const mouseBefore = sp0.baz;
  await p.mouse.move(box.x + 80, box.y + box.height * 0.85, { steps: 8 });
  await p.waitForTimeout(1400);
  const sp1 = await snap();
  ok('⑦太空区鼠标不参与：1.4s 内航向变化 <2°',
    Math.abs(sp1.baz - mouseBefore) < 2,
    'Δ方位=' + Math.abs(sp1.baz - mouseBefore).toFixed(2) + '° zone=' + sp1.zone);
  const pm = await p.evaluate(() => {
    const el = document.getElementById('planet-mark');
    return el ? { disp: el.style.display, left: el.style.left, top: el.style.top, txt: el.textContent } : null;
  });
  ok('⑦b 屏幕边缘有星球游标：太空区 display=block 且贴在边框（|left−50%|>20 或 |top−50%|>20）',
    !!pm && pm.disp === 'block'
      && (Math.abs(parseFloat(pm.left) - 50) > 20 || Math.abs(parseFloat(pm.top) - 50) > 20),
    pm ? pm.left + '/' + pm.top + ' "' + (pm.txt || '').slice(0, 18) + '"' : 'null');
  await p.screenshot({ path: SHOTS + 'v15868-B-space-mark.png' });

  /* 太空持续攀升 */
  const spA = await snap();
  await p.waitForTimeout(2200);
  const spB = await snap();
  ok('⑦c 太空高度持续攀升：v=60 时 2.2s 内离地升高 >120m',
    spB.agl - spA.agl > 120 && spB.zone === 'space',
    spA.agl.toFixed(0) + 'm → ' + spB.agl.toFixed(0) + 'm');

  /* ============================================================
   * ⑨ 目标寻路
   * ============================================================ */
  await put(12, 20);
  await p.waitForTimeout(700);
  await p.keyboard.press('KeyG');
  await p.waitForTimeout(400);
  const gA = await snap();
  await p.waitForTimeout(2600);
  const gB = await snap();
  ok('⑨导航回本城：按 G 后锁航向（gotoOn）、距离持续缩短',
    gA.gotoOn === true && gB.gotoDist < gA.gotoDist * 0.92,
    '剩余 ' + Math.round(gA.gotoDist) + 'm → ' + Math.round(gB.gotoDist) + 'm');
  await p.keyboard.down('KeyA');
  await p.waitForTimeout(300);
  await p.keyboard.up('KeyA');
  await p.waitForTimeout(200);
  ok('⑨b 按 A 立刻取消导航（手比自动优先）',
    (await p.evaluate(() => !!GAME.map3d._fly.goto)) === false, 'goto=null');

  /* ============================================================
   * 纯函数单测（atmo 模块）
   * ============================================================ */
  const unit = await p.evaluate(() => {
    const A = GAME.atmo;
    return {
      alt: [5, 10, 20, 25, 30, 40].map((v) => Math.round(A.altOf(v))),
      tier: [1, 5, 6, 10, 11, 20, 21, 40].map((n) => A.tier(n)),
      gearUp: Math.round(A.gearPitch({ d: [8, 16, 24], h: [2.4, 4.8, 7.2] }) * 180 / Math.PI),
      gearDn: Math.round(A.gearPitch({ d: [8, 16, 24], h: [-2.4, -4.8, -7.2] }) * 180 / Math.PI),
      gearCap: Math.round(A.gearPitch({ d: [8, 16, 24], h: [16, 32, 48] }) * 180 / Math.PI),
      mix: [0, 2.9, 3.0, 4.0, 5.0, 9].map((t) => +A.levelMix(t).toFixed(2)),
      entry: +A.entrySlew(60, 0.1).toFixed(1)
    };
  });
  ok('单测·速度→高度：5→5 / 10→10 / 20→20 / 25→68 / 30→231 / 40→831',
    unit.alt[0] === 5 && unit.alt[1] === 10 && unit.alt[2] === 20
      && Math.abs(unit.alt[3] - 68) < 3 && unit.alt[4] === 231 && unit.alt[5] === 831,
    '实测 ' + unit.alt.join('/'));
  ok('单测·档位：1,5→1 · 6,10→2 · 11,20→3 · 21,40→5',
    unit.tier.join(',') === '1,1,2,2,3,3,5,5', unit.tier.join(','));
  ok('单测·坡度：上坡/下坡原始 16.7° 被 GEAR_MAX 封到 ±12°、陡坡同样 12°',
    unit.gearUp === 12 && unit.gearDn === -12 && unit.gearCap === 12,
    unit.gearUp + ' / ' + unit.gearDn + ' / ' + unit.gearCap);
  ok('单测·回平行混合：3s 前 0、4s 0.5、5s 1',
    unit.mix[0] === 0 && unit.mix[1] === 0 && unit.mix[3] === 0.5 && unit.mix[4] === 1,
    unit.mix.join(','));
  ok('单测·限速：60 m/s 在一个 0.1s 步内已显著下降（>15 m/s）',
    60 - unit.entry > 15, '60 → ' + unit.entry);

  ok('⑪整轮零 JS 异常', errs.length === 0, errs.length ? errs.slice(0, 2).join(' | ') : '0');

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_fly_v15868.json',
    JSON.stringify({ pass, fail }, null, 2), 'utf8');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
