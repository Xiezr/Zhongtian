'use strict';
/* ============================================================
 * v158.71 三条实测验收
 * ------------------------------------------------------------
 * 老板：
 *   ② 「人沉进地面了，说明表面渲染存在高度差异，区分各情况如何交互」
 *   ③ 「根据星球直径设置第一宇宙速度，平均速度 80m 为第一宇宙速度，
 *       也就是不会飞出星球引力范围」
 *   ④ 「要求飞行时相机以俯视角看……上半屏是黑色背景，不敢纠正是为懒惰」
 *
 * 每条都验"改之前是错的、改之后是多少"，判据带**下限/上限**，不用 0===0。
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_surf_top_v15871.js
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
    GAME.newGame({ name: 'T71', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  /* ============================================================
   * A. 表面分层（第 ② 条）
   * ============================================================ */
  const surf = await p.evaluate(() => {
    const M = GAME.map3d;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false;
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M.surfaceMode(true);
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42; M._surfOrbitYaw = 0; M._surfCamV = null;
    window.__u71 = [u.x, u.y, u.z];
    const rad = u.clone();
    const fwd = new THREE.Vector3(0, 0, -1).addScaledVector(rad, -rad.dot(new THREE.Vector3(0, 0, -1))).normalize();
    const ship = rad.clone().multiplyScalar(M.R + gh).addScaledVector(fwd, 12).normalize();
    const sgh = M._groundAtUnit([ship.x, ship.y, ship.z]) || 0;
    const sr = M.R + sgh + 1.2;
    const f = M._fly;
    f.pos = [ship.x * sr, ship.y * sr, ship.z * sr];
    f.head = [fwd.x, fwd.y, fwd.z]; f.up = [ship.x, ship.y, ship.z];
    f.holdR = sr; f.v = 0; f.phase = 'dock'; f.active = false; f.camTail = [-fwd.x, -fwd.y, -fwd.z];
    M._lastAct = Date.now();
    return { R: M.R, PLIFT: M.SURF_PLIFT, WILD: M.SURF_TOP_WILD };
  });
  /* ⚠️ 必须等地表层**建好**再摆锚点：surfaceMode(true) 一返回时 SR 可能还是 null，
     那一下 surfTopAt 会退回野地口径（+0.03），锚点就低 0.37 —— 探针自己踩过。
     判定用"表面比地形面高出 ≥0.3（砖厚生效）"，而不是 sleep 一个猜测值。 */
  for (let i = 0; i < 40; i++) {
    const ready = await p.evaluate(() => {
      const M = GAME.map3d, u = window.__u71;
      if (!M._sr || !M._sr.g0) return false;
      return (M.surfTopAt(u) - (M.R + (M._groundAtUnit(u) || 0))) > 0.3;
    });
    if (ready) break;
    await p.waitForTimeout(200);
  }
  await p.evaluate(() => {
    const M = GAME.map3d, u = window.__u71;
    M._surfCamAnchor = new THREE.Vector3(u[0], u[1], u[2]).multiplyScalar(M.surfTopAt(u));
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42; M._surfOrbitYaw = 0; M._surfCamV = null;
  });
  await p.waitForTimeout(800);

  const m1 = await p.evaluate(() => {
    const M = GAME.map3d;
    const pp = M.playerPose();
    const L = Math.hypot(pp.dir[0], pp.dir[1], pp.dir[2]);
    const u = [pp.dir[0] / L, pp.dir[1] / L, pp.dir[2] / L];
    const fig = M._figureProbe('stand');
    const fr = fig ? Math.hypot(fig.pos[0], fig.pos[1], fig.pos[2]) : null;
    function hitR(obj) {
      if (!obj) return null;
      const rc = new THREE.Raycaster();
      const from = new THREE.Vector3(u[0], u[1], u[2]).multiplyScalar(M.R + 260);
      rc.set(from, new THREE.Vector3(-u[0], -u[1], -u[2]));
      rc.far = 400;
      const h = rc.intersectObject(obj, false);
      return (h && h.length) ? +h[0].point.length().toFixed(3) : null;
    }
    const plate = hitR(M._sr && M._sr.plate);
    const anchor = M._surfCamAnchor ? +M._surfCamAnchor.length().toFixed(3) : null;
    const base = M.R + (M._groundAtUnit(u) || 0);
    /* 换一个方位（绕世界 Y 转 6°，仍在砖阵列内）再打一次射线 —— 验"坡地格"也对 */
    const off = new THREE.Vector3(u[0], u[1], u[2]).applyAxisAngle(new THREE.Vector3(0, 1, 0), 2 * Math.PI / 180).normalize();
    const offArr = [off.x, off.y, off.z];
    function hitROf(dir) {
      if (!M._sr || !M._sr.plate) return null;
      const rc = new THREE.Raycaster();
      const from = new THREE.Vector3(dir[0], dir[1], dir[2]).multiplyScalar(M.R + 260);
      rc.set(from, new THREE.Vector3(-dir[0], -dir[1], -dir[2]));
      rc.far = 400;
      const h = rc.intersectObject(M._sr.plate, false);
      return (h && h.length) ? +h[0].point.length().toFixed(3) : null;
    }
    const offPlate = hitROf(offArr), offTop = +M.surfTopAt(offArr).toFixed(3);
    const anchorMinusGround = (anchor == null) ? null : +(anchor - base).toFixed(3);
    let anchorTop = null, anchorMinusTop = null;
    if (M._surfCamAnchor) {
      const aL = M._surfCamAnchor.length() || 1;
      anchorTop = +M.surfTopAt([M._surfCamAnchor.x / aL, M._surfCamAnchor.y / aL, M._surfCamAnchor.z / aL]).toFixed(3);
      anchorMinusTop = anchor == null ? null : +(anchor - anchorTop).toFixed(3);
    }
    /* 野地方向：离锚点 60m 外（砖半径 40m 之外） */
    const far = new THREE.Vector3(u[0], u[1], u[2]).addScaledVector(
      new THREE.Vector3(0, 1, 0), 0).normalize();
    const wildDir = [far.x, far.y, far.z];
    void wildDir;
    /* 用锚点切平面外推一个 60m 远的方向当"野地" */
    const t1 = new THREE.Vector3(0, 1, 0).cross(new THREE.Vector3(u[0], u[1], u[2])).normalize();
    const wd = new THREE.Vector3(u[0], u[1], u[2]).addScaledVector(t1, 60 / M.R).normalize();
    const wildTop = M.surfTopAt([wd.x, wd.y, wd.z]);
    const wildBase = M.R + (M._groundAtUnit([wd.x, wd.y, wd.z]) || 0);
    return {
      plate, figR: fr == null ? null : +fr.toFixed(3),
      figMinusPlate: (fr != null && plate != null) ? +(fr - plate).toFixed(3) : null,
      anchor, anchorTop, anchorMinusTop, anchorMinusGround, R: M.R,
      offPlate, offTop,
      anchorMinusPlate: (anchor != null && plate != null) ? +(anchor - plate).toFixed(3) : null,
      surfTop: +M.surfTopAt(u).toFixed(3),
      wildTop: +wildTop.toFixed(3), wildBase: +wildBase.toFixed(3),
      poseH: +pp.h.toFixed(3), gh: +(M._groundAtUnit(u) || 0).toFixed(3),
      PLIFT: M.SURF_PLIFT, WILD: M.SURF_TOP_WILD
    };
  });
  ok('① 人沉进地面已修：脚底与砖顶差 |Δ| < 0.05（改前 −0.278）',
    m1.figMinusPlate != null && Math.abs(m1.figMinusPlate) < 0.05,
    'Δ=' + m1.figMinusPlate + 'm（脚 ' + m1.figR + ' / 砖 ' + m1.plate + '）');
  ok('② 换一个方位（俯仰 6° 外的坡地格）仍准：surfTopAt 与射线砖顶差 < 0.10',
    m1.offPlate != null && m1.offTop != null && Math.abs(m1.offTop - m1.offPlate) < 0.10,
    'Δ=' + (m1.offTop != null && m1.offPlate != null ? (m1.offTop - m1.offPlate).toFixed(3) : 'null')
    + '（表面 ' + m1.offTop + ' / 砖 ' + m1.offPlate + '）');
  ok('③ 砖厚是唯一常量：SURF_PLIFT=0.4 / SURF_TOP_WILD=0.03',
    surf.PLIFT === 0.4 && surf.WILD === 0.03, 'PLIFT=' + surf.PLIFT + ' WILD=' + surf.WILD);
  ok('④ 砖范围内：surfTopAt = 砖面（与射线实测砖顶差 < 0.06）',
    Math.abs(m1.surfTop - m1.plate) < 0.06, 'surfTop=' + m1.surfTop + ' plate=' + m1.plate);
  ok('⑤ 砖范围外（60m 远处）：surfTopAt 退到野地 +0.03，不凭空抬 0.4',
    Math.abs(m1.wildTop - (m1.wildBase + 0.03)) < 0.02,
    'wildTop=' + m1.wildTop + ' base+0.03=' + (m1.wildBase + 0.03).toFixed(3));
  ok('⑥ 位姿 h 仍是**地形基准**（不与砖厚混用）：pose.h = _groundAtUnit',
    Math.abs(m1.poseH - m1.gh) < 0.002, 'pose.h=' + m1.poseH + ' gh=' + m1.gh);
  /* ⑦ 水面是第三层：扫一圈找最低点（湖），人应"半身入水"而不是整个没入 */
  const water = await p.evaluate(() => {
    const M = GAME.map3d;
    const wTop = (M.WATERLEVEL == null ? 0.038 : M.WATERLEVEL) * M.HSC;
    let best = null, bestE = 1e9;
    for (let la = -0.5; la <= 0.5; la += 0.125) {
      for (let lo = 0; lo < Math.PI * 2; lo += Math.PI / 16) {
        const v = new THREE.Vector3(
          Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)).normalize();
        let e = 0;
        try { e = GAME.sphere && GAME.sphere.sphElev ? GAME.sphere.sphElev([v.x, v.y, v.z]) * M.HSC : 0; } catch (x) { e = 0; }
        if (e < bestE) { bestE = e; best = [v.x, v.y, v.z]; }
      }
    }
    const top = best ? M.surfTopAt(best) : null;
    return { wTop: +wTop.toFixed(3), bestE: +bestE.toFixed(2),
      top: top == null ? null : +top.toFixed(3),
      want: +(M.R + wTop - (M.SURF_WADE == null ? 0.30 : M.SURF_WADE)).toFixed(3),
      drop: M.SURF_WATER_DROP, wade: M.SURF_WADE };
  });
  ok('⑥b 水面（第三层）：湖底方向的可站立表面 = 水位下方 0.30（半身入水，不再是整个没入）',
    water.bestE < water.wTop - 0.35 && water.top != null && Math.abs(water.top - water.want) < 0.02,
    '湖底 ' + water.bestE + 'm → 表面 ' + water.top + '（水位 ' + water.wTop + '）');
  await p.screenshot({ path: SHOTS + 'v15871-A-surf.png' });

  /* ============================================================
   * B. 第一宇宙速度（第 ③ 条）
   * ============================================================ */
  const atmo = await p.evaluate(() => {
    const A = GAME.atmo;
    return { esc: A.V_ESCAPE, grav: A.H_GRAV,
      a0: A.altOf(0), a20: A.altOf(20), a30: A.altOf(30), a55: A.altOf(55),
      a80: A.altOf(80), a200: A.altOf(200),
      hasOldK: Object.prototype.hasOwnProperty.call(A, 'H_SPACE_K') };
  });
  ok('⑦ 速度带：V_ESCAPE=80 / H_GRAV=360 在册，旧的"不封顶斜率"已退役',
    atmo.esc === 80 && atmo.grav === 360 && !atmo.hasOldK,
    'esc=' + atmo.esc + ' grav=' + atmo.grav + ' oldK=' + atmo.hasOldK);
  ok('⑧ altOf 单调到顶：30→231、55 在 (231,360)、80 与 200 都是 360',
    Math.abs(atmo.a30 - 231) < 0.01 && atmo.a55 > 231 && atmo.a55 < 360
    && atmo.a80 === 360 && atmo.a200 === 360,
    '231 / ' + atmo.a55.toFixed(1) + ' / ' + atmo.a80 + ' / ' + atmo.a200);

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
    f.capHit = 0;
    M._lastAct = Date.now();
    try { M.paintShip && M.paintShip(); } catch (e) { }
  }, { v, a: alt });

  const geo = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly, cam = M._cam, fc = M._flyCam;
    const ship = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const dirCam = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const camR = cam.position.clone().normalize();
    const camPitch = Math.asin(Math.max(-1, Math.min(1, -dirCam.dot(camR)))) * 180 / Math.PI;
    const pc = ship.clone().project(cam);
    const fr = ship.length();
    const rad = ship.clone().multiplyScalar(1 / fr);
    const gh = M._groundAtUnit([rad.x, rad.y, rad.z]) || 0;
    return {
      v: +f.v.toFixed(2), alt: +(fr - M.R - gh).toFixed(1), zone: f.zone,
      wantAgl: +(f.wantAgl || 0).toFixed(1), capHit: f.capHit || 0,
      pitchDown: +camPitch.toFixed(2),
      shipScreenY: +((1 - pc.y) / 2).toFixed(3),
      fov: cam.fov
    };
  });

  await put(0, 12);
  await p.waitForTimeout(400);
  await p.keyboard.down('KeyQ'); await p.waitForTimeout(6000); await p.keyboard.up('KeyQ');
  await p.waitForTimeout(400);
  const top = await geo();
  ok('⑨ Q 按到底 6s：速度**恰好** 80，不再冲到 120',
    top.v === 80, 'v=' + top.v);
  ok('⑩ 高度目标封顶 360（不飞出引力范围）：wantAgl ≤ 360 且 > 231',
    top.wantAgl > 231 && top.wantAgl <= 360.5, 'wantAgl=' + top.wantAgl + ' alt=' + top.alt);
  ok('⑪ 到顶有留痕（capHit=1）—— 按 Q 没反应是"到顶了"不是键坏了',
    top.capHit === 1, 'capHit=' + top.capHit);
  await p.screenshot({ path: SHOTS + 'v15871-C-escape.png' });

  /* ============================================================
   * C. 俯视相机（第 ④ 条）
   * ============================================================ */
  await put(14, 14);
  await p.waitForTimeout(1800);
  const mid = await geo();
  ok('⑫ 巡航 v=14：视线俯角 > 25°（改前 1.2°，等于平视；上半屏 56% 是太空）',
    mid.pitchDown > 25, 'pitchDown=' + mid.pitchDown + '°');
  ok('⑬ 巡航时机体仍钉在画面下方 2/5（screenY 0.55~0.78）',
    mid.shipScreenY > 0.55 && mid.shipScreenY < 0.78, 'screenY=' + mid.shipScreenY);
  await p.screenshot({ path: SHOTS + 'v15871-B-cruise.png' });

  await put(45, 60);
  await p.waitForTimeout(2200);
  const high = await geo();
  ok('⑭ 中空 v=45：俯角继续加大 > 35°（越高地平线越陡，俯角要跟着走）',
    high.pitchDown > 35, 'pitchDown=' + high.pitchDown + '° alt=' + high.alt);
  ok('⑮ 中空机体仍在画面下半（screenY > 0.55）',
    high.shipScreenY > 0.55, 'screenY=' + high.shipScreenY);
  await p.screenshot({ path: SHOTS + 'v15871-D-high.png' });

  ok('⑯ 整轮零 JS 异常', errs.length === 0, errs.length ? errs.slice(0, 2).join(' | ') : '0');

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_surf_top_v15871.json',
    JSON.stringify({ pass, fail, surf: m1, atmo, top, mid, high }, null, 2), 'utf8');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
