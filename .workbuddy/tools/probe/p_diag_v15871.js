'use strict';
/* ============================================================
 * v158.71 取证：三条老板反馈的**现状实测**
 * ------------------------------------------------------------
 * ①「人沉进地面」—— 人物脚底半径 vs 渲染表面（地砖/地形网格）真实交点
 * ②「第一宇宙速度 80」—— 当前加速上限与高度上限实际值
 * ③「飞行相机看不到俯视」—— 视线俯角 / 机体屏幕位 / 上半屏是否天空
 *
 * 纯只读，不改任何状态；只用来定性"改之前是多少"。
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_diag_v15871.js
 * ============================================================ */
const { chromium } = require('playwright-core');
const fs = require('fs');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const SHOTS = ROOT + '/.workbuddy/shots/';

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
    GAME.newGame({ name: 'D71', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  /* ---------- ① 人 vs 渲染表面 ---------- */
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false;
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M.surfaceMode(true);
    M._surfCamAnchor = new THREE.Vector3(u.x, u.y, u.z).multiplyScalar(M.R + gh + 0.05);
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42; M._surfOrbitYaw = 0; M._surfCamV = null;
    const rad = u.clone();
    const fwd = new THREE.Vector3(0, 0, -1).addScaledVector(rad, -rad.dot(new THREE.Vector3(0, 0, -1))).normalize();
    const ship = rad.clone().multiplyScalar(M.R + gh).addScaledVector(fwd, 12).normalize();
    const sgh = M._groundAtUnit([ship.x, ship.y, ship.z]) || 0;
    const sr = M.R + sgh + 1.2;
    f.pos = [ship.x * sr, ship.y * sr, ship.z * sr];
    f.head = [fwd.x, fwd.y, fwd.z]; f.up = [ship.x, ship.y, ship.z];
    f.holdR = sr; f.v = 0; f.phase = 'dock'; f.active = false; f.camTail = [-fwd.x, -fwd.y, -fwd.z];
    M._lastAct = Date.now();
  });
  await p.waitForTimeout(1200);

  const surf = await p.evaluate(() => {
    const M = GAME.map3d;
    const pp = M.playerPose();
    const L = Math.hypot(pp.dir[0], pp.dir[1], pp.dir[2]);
    const u = [pp.dir[0] / L, pp.dir[1] / L, pp.dir[2] / L];
    const gh = M._groundAtUnit(u) || 0;
    const fig = M._figureProbe('stand');
    const fr = fig ? Math.hypot(fig.pos[0], fig.pos[1], fig.pos[2]) : null;
    /* 渲染表面真值：从外向内打射线，取地砖 / 地形层交点半径 */
    function hitR(obj) {
      if (!obj) return null;
      const rc = new THREE.Raycaster();
      const from = new THREE.Vector3(u[0], u[1], u[2]).multiplyScalar(M.R + 260);
      rc.set(from, new THREE.Vector3(-u[0], -u[1], -u[2]));
      rc.far = 400;
      const h = rc.intersectObject(obj, false);
      return (h && h.length) ? +h[0].point.length().toFixed(3) : null;
    }
    return {
      R: M.R, HSC: M.HSC,
      plateR: hitR(M._sr && M._sr.plate),
      terrR: hitR(M._sr && M._sr.terr),
      groundUnitR: +(M.R + gh).toFixed(3),
      figR: fr == null ? null : +fr.toFixed(3),
      figMinusPlate: (fr != null && hitR(M._sr && M._sr.plate) != null)
        ? +(fr - hitR(M._sr && M._sr.plate)).toFixed(3) : null,
      PLIFT: M.SURF_PLIFT,
      gh: +gh.toFixed(3)
    };
  });
  console.log('【① 人 vs 渲染表面】', JSON.stringify(surf));

  /* ---------- ② 速度/高度上限 ---------- */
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

  const flySnap = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const fr = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const rad = new THREE.Vector3(f.pos[0] / fr, f.pos[1] / fr, f.pos[2] / fr);
    const gh = M._groundAtUnit([rad.x, rad.y, rad.z]) || 0;
    const alt = fr - M.R - gh;
    const fc = M._flyCam;
    let pitchDown = null, screenY = null;
    if (fc && fc.look) {
      const lk = new THREE.Vector3(fc.look[0], fc.look[1], fc.look[2]);
      pitchDown = +(Math.asin(Math.max(-1, Math.min(1, -lk.dot(rad)))) * 180 / Math.PI).toFixed(2);
      screenY = fc.screenY;
    }
    return { v: +f.v.toFixed(2), alt: +alt.toFixed(1), zone: f.zone, phase: f.phase,
      pitchDown, screenY, camUp: M.FLY_CAM_UP, camBack: M.FLY_CAM_BACK, maxV: M.FLY_MAX };
  });

  await put(0, 12);
  await p.waitForTimeout(400);
  await p.keyboard.down('KeyQ'); await p.waitForTimeout(7000); await p.keyboard.up('KeyQ');
  await p.waitForTimeout(600);
  const top = await flySnap();
  console.log('【② 长按 Q 7s】', JSON.stringify(top));
  await p.screenshot({ path: SHOTS + 'v15871-before-space.png' });

  /* 中速巡航（v=14）看相机 */
  await put(14, 14);
  await p.waitForTimeout(1800);
  const mid = await flySnap();
  console.log('【③ 巡航 v=14】', JSON.stringify(mid));
  await p.screenshot({ path: SHOTS + 'v15871-before-cruise.png' });

  /* 高空（模拟太空区） */
  await put(45, 12);
  await p.waitForTimeout(2500);
  const high = await flySnap();
  console.log('【③ 高速 v=45】', JSON.stringify(high));
  await p.screenshot({ path: SHOTS + 'v15871-before-high.png' });

  console.log('JS 异常：' + (errs.length ? errs.slice(0, 3).join(' | ') : '0'));
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_diag_v15871.json',
    JSON.stringify({ surf, top, mid, high, errs }, null, 2), 'utf8');
  await b.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
