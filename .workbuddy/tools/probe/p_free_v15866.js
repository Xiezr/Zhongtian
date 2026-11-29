'use strict';
/* ============================================================
 * v158.66 姿态自由验收探针
 * ------------------------------------------------------------
 * 老板原话：「为什么连飞行器方向自由都做不到」
 * 旧模型是"球面炮塔"：偏航只在切平面、俯仰封顶 48.7°、松手自动回平、
 *   机体 up 硬拉回径向 → 不能垂直爬升、不能俯冲、不能翻滚、不能倒飞。
 * 这里逐条验"自由"：
 *   ① 俯仰不封顶（能压到垂直、能翻过去）；
 *   ② 松手不回正（姿态是玩家的，不是弹簧）；
 *   ③ 翻滚自由（Q/E）—— 能翻到倒飞；
 *   ④ 倒飞照飞（机头为准，不看"上"）；
 *   ⑤ A/D 仍改变方向（自由不等于把转向丢了）；
 *   ⑥ 平飞辅助：机头水平时贴球面，不飞出去；
 *   ⑦ 俯冲自由 + 地形兜底（不穿模）；
 *   ⑧ 机位/视线仍稳。
 *
 * ⚠️ 两个测量陷阱（v1 就栽在这，别再犯）：
 *   · 画布只有 box.height 高，鼠标 ±380 会跑出画布 → mousemove 根本不触发；
 *   · 俯仰/滚转都是"绕圈"，asin/acos 过顶会折返 —— 单点取样会把"翻过头"
 *     误读成"只转了 30°"，必须连采取极值。
 *
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_free_v15866.js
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
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'FREE66', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);
  const box = await (await p.$('#mapCanvas')).boundingBox();
  const CX = Math.round(box.x + box.width / 2), CY = Math.round(box.y + box.height / 2);
  const TOPY = Math.round(box.y + box.height * 0.12);
  const BOTY = Math.round(box.y + box.height * 0.88);

  const placeFlight = (alt) => p.evaluate((a) => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false; M._surfInspect = false;
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const rad = u.clone();
    const gh = (M._groundAtUnit ? M._groundAtUnit([u.x, u.y, u.z]) : 0) || 0;
    const r = M.R + gh + a;
    let fw = new THREE.Vector3(0, 0, -1).addScaledVector(rad, -rad.dot(new THREE.Vector3(0, 0, -1)));
    if (fw.lengthSq() < 1e-6) fw.set(1, 0, 0).addScaledVector(rad, -rad.dot(new THREE.Vector3(1, 0, 0)));
    fw.normalize();
    f.pos = [u.x * r, u.y * r, u.z * r];
    f.head = [fw.x, fw.y, fw.z]; f.up = [u.x, u.y, u.z];
    f.holdR = r; f.v = 0; f.sink = 0; f.altRate = 0; f.lowOn = 0;
    f.aim = null; f.aimPitch = null; f.nx = 0; f.ny = 0;
    f.turnRate = 0; f.rateYaw = 0; f.ratePitch = 0; f.rateRoll = 0;
    f.pitch = 0; f.phase = 'cruise'; f.phaseT = 0; f.active = true;
    f.camTail = [-fw.x, -fw.y, -fw.z];
    M._lastAct = Date.now();
    try { M.paintShip && M.paintShip(); } catch (eP) { }
    return true;
  }, alt);

  const snap = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly, cam = M._cam;
    const r = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const rad = new THREE.Vector3(f.pos[0] / r, f.pos[1] / r, f.pos[2] / r);
    const hd = new THREE.Vector3(f.head[0], f.head[1], f.head[2]).normalize();
    const up = new THREE.Vector3(f.up[0], f.up[1], f.up[2]).normalize();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const sp = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const q = sp.clone().project(cam);
    const gh = (M._groundAtUnit ? M._groundAtUnit([rad.x, rad.y, rad.z]) : 0) || 0;
    return {
      pitch: Math.asin(Math.max(-1, Math.min(1, hd.dot(rad)))) * 180 / Math.PI,
      roll: Math.acos(Math.max(-1, Math.min(1, up.dot(rad)))) * 180 / Math.PI,
      upDot: up.dot(rad),
      alt: r - M.R - gh, r: r, v: f.v,
      phase: f.phase, head: [hd.x, hd.y, hd.z],
      ratePitch: f.ratePitch || 0, rateRoll: f.rateRoll || 0,
      screenY: (1 - q.y) / 2, screenX: (q.x + 1) / 2,
      /* 相机也翻了多少（倒飞时画面必须跟着翻，否则判断不了姿态） */
      camRoll: Math.acos(Math.max(-1, Math.min(1,
        new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion).dot(rad)))) * 180 / Math.PI,
      camDown: Math.acos(Math.max(-1, Math.min(1,
        fwd.dot(cam.position.clone().negate().normalize())))) * 180 / Math.PI
    };
  });
  const watch = async (n, ms) => {
    const out = [];
    for (let i = 0; i < n; i++) { out.push(await snap()); await p.waitForTimeout(ms); }
    return out;
  };

  /* ---------- ① 俯仰不封顶 ---------- */
  await placeFlight(320);
  await p.waitForTimeout(700);
  const s0 = await snap();
  await p.mouse.move(CX, TOPY, { steps: 14 });
  await p.keyboard.down('KeyW');
  const seq1 = await watch(20, 150);
  await p.keyboard.up('KeyW');
  const maxPitch = seq1.reduce((m, x) => Math.max(m, Math.abs(x.pitch)), 0);
  const climbed = Math.max.apply(null, seq1.map((x) => x.r)) - s0.r;
  ok('①俯仰不封顶：压满 3s 最大俯仰 >60°（旧版死卡 48.7°）',
    maxPitch > 60, 'maxPitch=' + maxPitch.toFixed(1) + '°');
  ok('①b 抬头就真的爬升：半径最多增加 >25m（旧版被 holdR 钉在球面上）',
    climbed > 25, '半径 +' + climbed.toFixed(1) + 'm');

  /* ---------- ② 松手不回正 ---------- */
  await p.mouse.move(CX, CY, { steps: 8 });
  await p.waitForTimeout(2000);
  const s2 = await snap();
  ok('②松手不回正：回中 2s 后 |俯仰| 仍 >15° 且角速度 <0.05（旧版弹回 0）',
    Math.abs(s2.pitch) > 15 && Math.abs(s2.ratePitch) < 0.05,
    'pitch=' + s2.pitch.toFixed(1) + '° rate=' + s2.ratePitch.toFixed(3));

  /* ---------- ③ 翻滚自由 ---------- */
  await placeFlight(320);
  await p.waitForTimeout(700);
  const r0 = await snap();
  await p.keyboard.down('KeyQ');
  const seq3 = await watch(18, 150);
  await p.keyboard.up('KeyQ');
  const maxRoll = seq3.reduce((m, x) => Math.max(m, x.roll), 0);
  const minUp = seq3.reduce((m, x) => Math.min(m, x.upDot), 0);
  ok('③翻滚自由：Q 按住 2.7s 滚转 >150°（旧版只会轻微倾斜后自动回正）',
    maxRoll > 150, 'maxRoll=' + maxRoll.toFixed(0) + '°（起始 ' + r0.roll.toFixed(0) + '°）');
  ok('③b 真的能翻到倒飞：机体 up 与径向点积出现过 < −0.5',
    minUp < -0.5, 'minUpDot=' + minUp.toFixed(2));
  /* 倒飞时相机必须跟着翻（旧版 up 恒钉径向 → 机腹朝天但世界正着，没法判断姿态） */
  const camMaxRoll = seq3.reduce((m, x) => Math.max(m, x.camRoll), 0);
  ok('③c 相机跟着翻：滚转过程中相机 up 偏离径向 >60°（画面跟着翻，不是只有模型翻）',
    camMaxRoll > 60, 'camRoll=' + camMaxRoll.toFixed(0) + '°');
  await p.screenshot({ path: SHOTS + 'v15866-A-inverted.png' });

  /* ---------- ④ 倒飞仍能推进 ---------- */
  await placeFlight(320);
  await p.waitForTimeout(500);
  await p.keyboard.down('KeyQ');
  let inv0 = await snap();
  for (let i = 0; i < 16; i++) {
    inv0 = await snap();
    if (inv0.upDot < -0.6) break;
    await p.waitForTimeout(150);
  }
  await p.keyboard.up('KeyQ');
  await p.waitForTimeout(300);
  inv0 = await snap();
  await p.keyboard.down('KeyW');
  await p.waitForTimeout(1200);
  await p.keyboard.up('KeyW');
  const inv1 = await snap();
  ok('④倒飞照飞：倒扣（up·径向 < −0.6）时按 W 速度仍上升、姿态不被打回',
    inv0.upDot < -0.6 && inv1.v > inv0.v + 3 && inv1.upDot < -0.3,
    'up·r ' + inv0.upDot.toFixed(2) + ' → ' + inv1.upDot.toFixed(2)
      + '，v ' + inv0.v.toFixed(1) + ' → ' + inv1.v.toFixed(1));

  /* ---------- ⑤ A/D 仍改变方向 ---------- */
  await placeFlight(320);
  await p.waitForTimeout(700);
  const y0 = await snap();
  await p.keyboard.down('KeyA');
  await p.waitForTimeout(700);
  await p.keyboard.up('KeyA');
  await p.waitForTimeout(300);
  const y1 = await snap();
  const dYaw = Math.acos(Math.max(-1, Math.min(1,
    y0.head[0] * y1.head[0] + y0.head[1] * y1.head[1] + y0.head[2] * y1.head[2]))) * 180 / Math.PI;
  ok('⑤A/D 仍改变飞行器方向：按 A 0.7s 航向偏 >8°，且没有被滚转带走',
    dYaw > 8 && y1.roll < 60,
    'Δ航向=' + dYaw.toFixed(1) + '° roll=' + y1.roll.toFixed(0) + '°');

  /* ---------- ⑥ 平飞辅助 ---------- */
  await placeFlight(320);
  await p.waitForTimeout(800);
  const h0 = await snap();
  await p.waitForTimeout(3000);
  const h1 = await snap();
  ok('⑥平飞辅助：机头水平无输入 3s，半径漂移 <5m（贴球面，不飞出去）',
    Math.abs(h1.r - h0.r) < 5, 'r ' + h0.r.toFixed(1) + ' → ' + h1.r.toFixed(1));

  /* ---------- ⑦ 俯冲自由 + 地形兜底 ---------- */
  await placeFlight(200);
  await p.waitForTimeout(700);
  const d0 = await snap();
  await p.keyboard.down('KeyW');
  await p.mouse.move(CX, BOTY, { steps: 14 });
  let minAgl = 1e9, maxDrop = 0, maxDownPitch = 0;
  for (let i = 0; i < 26; i++) {
    const s = await snap();
    if (s.alt < minAgl) minAgl = s.alt;
    if (d0.r - s.r > maxDrop) maxDrop = d0.r - s.r;
    if (-s.pitch > maxDownPitch) maxDownPitch = -s.pitch;
    await p.waitForTimeout(120);
  }
  await p.keyboard.up('KeyW');
  await p.mouse.move(CX, CY, { steps: 6 });
  await p.waitForTimeout(400);
  ok('⑦俯冲自由：压杆 3s 高度下降 >60m（旧版被 holdR 卡住）',
    maxDrop > 60, '半径下降 ' + maxDrop.toFixed(1) + 'm，最大俯角 ' + maxDownPitch.toFixed(0) + '°');
  ok('⑦b 地形兜底：俯冲到底最小离地 > −0.5m（不穿模）',
    minAgl > -0.5, 'minAGL=' + minAgl.toFixed(2) + 'm');

  /* ---------- ⑧ 机位/视线 ---------- */
  await placeFlight(320);
  await p.waitForTimeout(700);
  const c0 = await snap();
  await p.mouse.move(CX, BOTY, { steps: 14 });
  await p.waitForTimeout(1800);
  const c1 = await snap();
  ok('⑧视线仍跟俯仰：机头压低 >25° 时视线同向下压 >15°，且飞行器仍在 0.60~0.72',
    c1.pitch < -25 && (c0.camDown - c1.camDown) > 15
      && c1.screenY > 0.60 && c1.screenY < 0.72,
    '机头 ' + c1.pitch.toFixed(0) + '° 视线 ' + c0.camDown.toFixed(0) + '°→' + c1.camDown.toFixed(0)
      + '°，screenY=' + c1.screenY.toFixed(3));
  await p.screenshot({ path: SHOTS + 'v15866-B-dive-free.png' });

  ok('⑨整轮零 JS 异常', errs.length === 0, errs.length ? errs.slice(0, 2).join(' | ') : '0');

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_free_v15866.json',
    JSON.stringify({ pass, fail }, null, 2), 'utf8');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
