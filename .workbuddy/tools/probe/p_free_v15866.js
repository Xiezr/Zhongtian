'use strict';
/* ============================================================
 * v158.68 姿态约束验收（替代 v158.66 的"姿态自由"）
 * ------------------------------------------------------------
 * ⚠️ 规则变更（老板 v158.68 第 5 条「高度由速度决定」）：
 *   v158.66 这里验收的是"俯仰不封顶 / 翻滚 177° / 倒飞 / 俯冲自由"。
 *   现在**高度要由代码设定**，机身就必须贴在球面上（半径唯一），
 *   于是姿态自由让位：
 *     · 俯仰被地形坡度约束（±12°），不再能翻筋斗；
 *     · 翻滚可输入，但会被"机体 up 回径向"配平掉，不能持续倒飞。
 *   这不是回退，是换目标（可控性优先）。本文件按新规则验收，
 *   断言**没有删除**，全部改成新口径 + 反向守卫。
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
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'FR68', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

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
    const up = new THREE.Vector3(f.up[0], f.up[1], f.up[2]).normalize();
    const rad = new THREE.Vector3(u[0], u[1], u[2]);
    return {
      agl: r - M.R - gh, v: f.v, phase: f.phase, zone: pr.zone,
      pitch: Math.asin(Math.max(-1, Math.min(1, hd.dot(rad)))) * 180 / Math.PI,
      gear: (pr.gearPitch || 0) * 180 / Math.PI,
      roll: Math.acos(Math.max(-1, Math.min(1, up.dot(rad)))) * 180 / Math.PI,
      upDot: up.dot(rad), mix: pr.levelMix || 0
    };
  });

  /* ---------- ① 俯仰受地形坡度约束（不再是自由姿态） ---------- */
  await put(12, 25);
  await p.waitForTimeout(1800);
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const hd = new THREE.Vector3(f.head[0], f.head[1], f.head[2]);
    let up = new THREE.Vector3(f.up[0], f.up[1], f.up[2]);
    const right = new THREE.Vector3().crossVectors(hd, up).normalize();
    const q = new THREE.Quaternion().setFromAxisAngle(right, -0.87);
    hd.applyQuaternion(q); up.applyQuaternion(q);
    f.head = hd.toArray(); f.up = up.toArray();
    f.levelAt = Date.now() - 4000;    /* 已过 3 秒静置期 → 配平全速 */
  });
  const d0 = await snap();
  await p.waitForTimeout(2500);
  const d1 = await snap();
  ok('①俯仰被坡度配平：人为压到 −50° 后 2.5s 内收到 |俯仰−坡度| <5°（旧版可自由保持）',
    Math.abs(d1.pitch - d1.gear) < 5 && d0.pitch < -25,
    d0.pitch.toFixed(0) + '° → ' + d1.pitch.toFixed(0) + '°（坡度 ' + d1.gear.toFixed(0) + '°）');

  /* ---------- ② 翻滚被回正：不能持续倒飞 ---------- */
  await put(12, 25);
  await p.waitForTimeout(1500);
  await p.keyboard.down('KeyQ');
  let maxRoll = 0;
  for (let i = 0; i < 8; i++) {
    const s = await snap();
    if (s.roll > maxRoll) maxRoll = s.roll;
    await p.waitForTimeout(150);
  }
  await p.keyboard.up('KeyQ');
  /* ⚠️ 窗口按第 10 条：**3 秒静置**之后才开始回平（2 秒内走完）。
     首版只等 2.2s，正处在"不抢杆"区间里读到 124°（惯性还在转）——
     那是规则要求的行为，不是 bug。等 5.6s = 3 + 2.6 才判"回平到位"。 */
  await p.waitForTimeout(5600);
  const r1 = await snap();
  ok('②翻滚不持久：按住 Q 期间滚转 >20°，松手 5.6s（3s 静置 + 2.6s 回平）后 <14°',
    maxRoll > 20 && r1.roll < 14,
    '峰值=' + maxRoll.toFixed(0) + '° → 5.6s 后=' + r1.roll.toFixed(0) + '°（mix=' + r1.mix.toFixed(2) + '）');

  /* ---------- ③ 俯冲不会穿地（高度通道接管） ---------- */
  await put(18, 30);
  await p.waitForTimeout(800);
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const hd = new THREE.Vector3(f.head[0], f.head[1], f.head[2]);
    let up = new THREE.Vector3(f.up[0], f.up[1], f.up[2]);
    const right = new THREE.Vector3().crossVectors(hd, up).normalize();
    const q = new THREE.Quaternion().setFromAxisAngle(right, -0.9);
    hd.applyQuaternion(q); up.applyQuaternion(q);
    f.head = hd.toArray(); f.up = up.toArray();
  });
  let minAgl = 1e9;
  for (let i = 0; i < 16; i++) {
    const s = await snap();
    if (s.agl < minAgl) minAgl = s.agl;
    await p.waitForTimeout(150);
  }
  ok('③压机头也不穿地：全程最小离地 >2m（高度由速度定，机头决定不了半径）',
    minAgl > 2, 'minAGL=' + minAgl.toFixed(2) + 'm');
  await p.screenshot({ path: SHOTS + 'v15868-C-constrained.png' });

  /* ---------- ④ 速度→高度模型在册 ---------- */
  const guard = await p.evaluate(() => ({ hasAtmo: !!(GAME.atmo && GAME.atmo.altOf) }));
  ok('④速度→高度模型在册（姿态通道的唯一来源）', guard.hasAtmo === true, 'GAME.atmo.altOf');

  ok('⑤整轮零 JS 异常', errs.length === 0, errs.length ? errs.slice(0, 2).join(' | ') : '0');

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_free_v15866.json',
    JSON.stringify({ pass, fail }, null, 2), 'utf8');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
