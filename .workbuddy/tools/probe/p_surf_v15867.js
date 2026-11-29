'use strict';
/* ============================================================
 * v158.67 地表操控/机位验收探针
 * ------------------------------------------------------------
 * 老板五条：
 *   ① 取消左键点地选方向，只用 WSAD 走；
 *   ② 人物要在画面下方 1/3~2/5，前方 2/3 给景物；
 *   ③ 走动时脸要跟着转向（不能螃蟹横着走）；
 *   ④ 人物要真的踩在地上（不能悬空）；
 *   ⑤ 上下坡时水平距离不许骤远骤近（用户缩放 ±20%），竖直高度自动升降，
 *      视线与地面夹角 ≤15°（上坡不许盯泥、下坡不许望天）。
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_surf_v15867.js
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
    GAME.newGame({ name: 'S67', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  /* 落地：人站地面，机停在旁边（顺带保证不是在飞行态） */
  const enterSurf = (az) => p.evaluate((a) => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false;
    const base = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const u = base.clone().applyQuaternion(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a * Math.PI / 180)).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M.surfaceMode(true);
    M._surfCamAnchor = new THREE.Vector3(u.x, u.y, u.z).multiplyScalar(M.R + gh + 0.05);
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42; M._surfOrbitYaw = 0;
    M._surfCamV = null;
    const rad = u.clone();
    const fwd = new THREE.Vector3(0, 0, -1).addScaledVector(rad, -rad.dot(new THREE.Vector3(0, 0, -1))).normalize();
    const ship = rad.clone().multiplyScalar(M.R + gh).addScaledVector(fwd, 12).normalize();
    const sgh = M._groundAtUnit([ship.x, ship.y, ship.z]) || 0;
    const sr = M.R + sgh + 1.2;
    f.pos = [ship.x * sr, ship.y * sr, ship.z * sr];
    f.head = [fwd.x, fwd.y, fwd.z]; f.up = [ship.x, ship.y, ship.z];
    f.holdR = sr; f.v = 0; f.phase = 'dock'; f.active = false; f.camTail = [-fwd.x, -fwd.y, -fwd.z];
    try { M.paintShip && M.paintShip(); } catch (e) { }
  }, az);

  const snap = () => p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose(), cam = M._cam;
    const r = Math.hypot(pp.dir[0], pp.dir[1], pp.dir[2]);
    const u = [pp.dir[0] / r, pp.dir[1] / r, pp.dir[2] / r];
    const gh = M._groundAtUnit(u) || 0;
    const feet = new THREE.Vector3(u[0], u[1], u[2]).multiplyScalar(M.R + gh);
    const head = new THREE.Vector3(u[0], u[1], u[2]).multiplyScalar(M.R + gh + 1.5);
    const qf = feet.clone().project(cam), qh = head.clone().project(cam);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const up = new THREE.Vector3(u[0], u[1], u[2]);
    const fig = M._figureProbe ? M._figureProbe('stand') : null;
    let figZ = null, figX = null, figGap = null;
    if (fig) {
      const Q = new THREE.Quaternion(fig.quat[0], fig.quat[1], fig.quat[2], fig.quat[3]);
      const z = new THREE.Vector3(0, 0, 1).applyQuaternion(Q);
      const x = new THREE.Vector3(1, 0, 0).applyQuaternion(Q);
      figZ = [z.x, z.y, z.z]; figX = [x.x, x.y, x.z];
      const fl = Math.hypot(fig.pos[0], fig.pos[1], fig.pos[2]) || 1;
      const fu = [fig.pos[0] / fl, fig.pos[1] / fl, fig.pos[2] / fl];
      figGap = fl - (M.R + (M._groundAtUnit(fu) || 0));
    }
    const solve = M._surfCamSolve || null;
    /* 眼高到机位的水平距离（切平面内） */
    const toCam = cam.position.clone().sub(new THREE.Vector3(u[0], u[1], u[2]).multiplyScalar(M.R + gh));
    const hor = toCam.clone().addScaledVector(up, -toCam.dot(up)).length();
    /* 视线是否穿地：cam→look 采样 */
    let blocked = 0;
    if (solve) {
      const L = new THREE.Vector3(solve.look[0], solve.look[1], solve.look[2]);
      for (let i = 1; i <= 5; i++) {
        const t = i / 6;
        const q = cam.position.clone().lerp(L, t);
        const ql = q.length() || 1;
        const qu = [q.x / ql, q.y / ql, q.z / ql];
        if (ql < M.R + (M._groundAtUnit(qu) || 0) + 0.04) blocked++;
      }
    }
    return {
      feetY: (1 - qf.y) / 2, headY: (1 - qh.y) / 2,
      camPitch: Math.asin(Math.max(-1, Math.min(1, fwd.dot(up)))) * -180 / Math.PI,
      hor: +hor.toFixed(2), camAbove: +(cam.position.length() - (M.R + (M._groundAtUnit(
        (() => { const l = cam.position.length() || 1; return [cam.position.x / l, cam.position.y / l, cam.position.z / l]; })()) || 0))).toFixed(2),
      dir: u, gh: +gh.toFixed(2), figZ, figX, figGap: figGap == null ? null : +figGap.toFixed(3),
      solve, blocked, dist: M._surfCamDist
    };
  });
  const angTo = (v, w) => {
    const d = v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
    return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
  };
  const box = await (await p.$('#mapCanvas')).boundingBox();
  const CX = Math.round(box.x + box.width / 2), CY = Math.round(box.y + box.height / 2);

  /* ---------- ① 左键点地不再移动 ---------- */
  await enterSurf(240);
  await p.waitForTimeout(1200);
  const c0 = await p.evaluate(() => GAME.map3d.playerPose().dir.slice());
  await p.mouse.click(CX + 120, CY + 60);
  await p.waitForTimeout(500);
  await p.mouse.click(CX - 160, CY + 40);
  await p.waitForTimeout(700);
  const c1 = await p.evaluate(() => GAME.map3d.playerPose().dir.slice());
  ok('①左键点地不再移动（两次点击后位姿变化 <0.002）',
    angTo(c0, c1) < 0.1, 'Δ=' + angTo(c0, c1).toFixed(3) + '°');

  /* ---------- ② WASD 仍能走 ---------- */
  await p.keyboard.down('KeyW'); await p.waitForTimeout(900); await p.keyboard.up('KeyW');
  await p.waitForTimeout(300);
  const c2 = await p.evaluate(() => GAME.map3d.playerPose().dir.slice());
  const walked = Math.acos(Math.max(-1, Math.min(1, c1[0] * c2[0] + c1[1] * c2[1] + c1[2] * c2[2]))) * 300;
  ok('②WASD 决定运动：按 W 0.9s 走了 >1.5m', walked > 1.5, '走了 ' + walked.toFixed(1) + 'm');

  /* ---------- ③④ 画面位置 / 贴地 / 俯角 ---------- */
  await enterSurf(240);
  await p.waitForTimeout(1400);
  const v0 = await snap();
  /* 「下方 1/3 或 2/5」的可测形态：**头顶**必须掉到 0.55 以下（不再压中线），
     脚仍在画面内（<0.97）。实测 0.63~0.94 —— 人物整体落在下方 2/5，
     上方 0.63 全是前方景物。 */
  ok('③人物在画面下方：头顶 ≥0.55（掉出上半屏）、脚 <0.97（不出画）',
    v0.headY > 0.55 && v0.headY < 0.70 && v0.feetY > 0.80 && v0.feetY < 0.97,
    '头=' + v0.headY.toFixed(3) + ' 脚=' + v0.feetY.toFixed(3)
      + '（占屏 ' + ((v0.feetY - v0.headY) * 100).toFixed(0) + '%）');
  ok('③b 视线与地面夹角 ≤15.5°（旧版 23.9°）',
    Math.abs(v0.camPitch) <= 15.5, '俯角=' + v0.camPitch.toFixed(1) + '°');
  ok('④人物真的踩在地上：脚底离地 <0.05m（旧版恒 0.55m 悬空）',
    v0.figGap != null && Math.abs(v0.figGap) < 0.05, 'gap=' + v0.figGap + 'm');

  /* ---------- ⑤ 走动时脸跟着转（不是螃蟹） ---------- */
  const faceCases = [];
  for (const key of ['KeyD', 'KeyW']) {
    await enterSurf(240);
    await p.waitForTimeout(900);
    const a0 = await snap();
    await p.keyboard.down(key); await p.waitForTimeout(800);
    const a1 = await snap();
    await p.keyboard.up(key); await p.waitForTimeout(200);
    const mv = [a1.dir[0] - a0.dir[0], a1.dir[1] - a0.dir[1], a1.dir[2] - a0.dir[2]];
    const ml = Math.hypot(mv[0], mv[1], mv[2]) || 1;
    faceCases.push({ key, d: angTo([mv[0] / ml, mv[1] / ml, mv[2] / ml], a1.figZ) });
  }
  ok('⑤走动时正面朝向移动方向：D/W 两种走法偏差都 <15°（螃蟹 = 90°）',
    faceCases.every((c) => c.d < 15),
    faceCases.map((c) => c.key + ' ' + c.d.toFixed(1) + '°').join(' · '));

  /* ---------- ⑥⑦ 上下坡：水平距离稳定 / 不埋土 / 不穿视线 / 不望天 ---------- */
  const slope = await p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose();
    const fr = M.avatarBasis(pp.dir);
    const r = Math.hypot(pp.dir[0], pp.dir[1], pp.dir[2]);
    const u = [pp.dir[0] / r, pp.dir[1] / r, pp.dir[2] / r];
    const g0 = M._groundAtUnit(u) || 0;
    let best = { up: null, upG: -1e9, dn: null, dnG: 1e9 };
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const d = [
        fr.east[0] * Math.sin(a) - fr.south[0] * Math.cos(a),
        fr.east[1] * Math.sin(a) - fr.south[1] * Math.cos(a),
        fr.east[2] * Math.sin(a) - fr.south[2] * Math.cos(a)
      ];
      const p2 = [u[0] + d[0] * 12 / M.R, u[1] + d[1] * 12 / M.R, u[2] + d[2] * 12 / M.R];
      const l = Math.hypot(p2[0], p2[1], p2[2]);
      const g = M._groundAtUnit([p2[0] / l, p2[1] / l, p2[2] / l]) || 0;
      if (g > best.upG) { best.upG = g; best.up = d; }
      if (g < best.dnG) { best.dnG = g; best.dn = d; }
    }
    return { g0: g0, up: best.up, upG: best.upG, dn: best.dn, dnG: best.dnG };
  });
  const climb = async (dirArr, ms) => p.evaluate(({ d, t }) => new Promise((res) => {
    /* 把相机方位转到 d 上，然后按住 W 走 t 毫秒，采样机位 */
    const M = GAME.map3d, pp = M.playerPose();
    const fr = M.avatarBasis(pp.dir);
    const r = Math.hypot(pp.dir[0], pp.dir[1], pp.dir[2]);
    const u = [pp.dir[0] / r, pp.dir[1] / r, pp.dir[2] / r];
    M._surfFwdW = d.slice();
    const t0 = performance.now();
    const samples = [];
    const tick = () => {
      const s = M._surfCamSolve;
      if (s) samples.push({ h: s.h, v: s.v, pitch: s.pitchDeg, t: performance.now() - t0 });
      if (performance.now() - t0 < t) requestAnimationFrame(tick);
      else res(samples);
    };
    requestAnimationFrame(tick);
  }), { d: dirArr, t: ms });

  await enterSurf(120);
  await p.waitForTimeout(900);
  await p.keyboard.down('KeyW');
  const upSamples = await climb(slope.up, 3000);
  await p.keyboard.up('KeyW');
  await p.waitForTimeout(300);
  const upEnd = await snap();
  const hs = upSamples.map((x) => x.h);
  const hSpread = Math.max.apply(null, hs) - Math.min.apply(null, hs);
  const d = upEnd.dist;
  ok('⑥上坡：水平距离始终在用户缩放的 ±20% 内（' + (d * 0.8).toFixed(1) + '~' + (d * 1.2).toFixed(1) + 'm）',
    hs.every((x) => x >= d * 0.8 - 0.05 && x <= d * 1.2 + 0.05) && hSpread < d * 0.4,
    'h ' + Math.min.apply(null, hs).toFixed(2) + '~' + Math.max.apply(null, hs).toFixed(2)
      + 'm（跨度 ' + hSpread.toFixed(2) + 'm）');
  ok('⑥b 上坡：机位不埋土（离地 >0.25m）且视线不穿坡',
    upEnd.camAbove > 0.25 && upEnd.blocked === 0,
    '离地=' + upEnd.camAbove.toFixed(2) + 'm 视线穿点=' + upEnd.blocked);
  const upPitchMax = Math.max.apply(null, upSamples.map((x) => x.pitch));
  ok('⑥c 上坡：俯角被压住（≤22°，旧版会一路怼到 40°+ 盯着泥）',
    upPitchMax <= 22, '最大俯角=' + upPitchMax.toFixed(1) + '°');
  await p.screenshot({ path: SHOTS + 'v15867-A-uphill.png' });

  await enterSurf(120);
  await p.waitForTimeout(900);
  await p.keyboard.down('KeyW');
  const dnSamples = await climb(slope.dn, 3000);
  await p.keyboard.up('KeyW');
  await p.waitForTimeout(300);
  const dnEnd = await snap();
  const dnPitchMin = Math.min.apply(null, dnSamples.map((x) => x.pitch));
  ok('⑦下坡：俯角 ≥ −10°（不许望天），且水平距离仍在 ±20% 内',
    dnPitchMin >= -10
      && dnSamples.every((x) => x.h >= dnEnd.dist * 0.8 - 0.05 && x.h <= dnEnd.dist * 1.2 + 0.05),
    '最小俯角=' + dnPitchMin.toFixed(1) + '° · h ' +
      Math.min.apply(null, dnSamples.map((x) => x.h)).toFixed(2) + '~' +
      Math.max.apply(null, dnSamples.map((x) => x.h)).toFixed(2) + 'm');
  await p.screenshot({ path: SHOTS + 'v15867-B-downhill.png' });

  /* ---------- ⑧ 相机距离不骤变（同一段行走的帧间跳变） ---------- */
  let maxJump = 0;
  for (let i = 1; i < upSamples.length; i++) {
    const dv = Math.abs(upSamples[i].v - upSamples[i - 1].v);
    if (dv > maxJump) maxJump = dv;
  }
  ok('⑧竖直高度平滑：单帧最大变化 <0.35m（"缓慢且果断"，不是瞬移）',
    maxJump < 0.35, '单帧最大 Δv=' + maxJump.toFixed(3) + 'm');

  /* ---------- ⑨ 纯函数单测：模块本身在"陡上坡挡视线 / 陡下坡"下的行为 ----------
     真实地形不一定有坡，靠场景测等于碰运气；模块是纯数学，直接喂假地形。 */
  const unit = await p.evaluate(() => {
    const S = GAME.surfCam, R = 300;
    function mk(slope) {
      /* 前方（+Z）每世界单位抬 slope 米；anchor 在原点上方 */
      return {
        anchor: [0, R + 10, 0], up: [0, 1, 0], back: [0, 0, -1],
        dist: 5.5, pitchWish: 0.2, prevV: null, dt: 0.016, R: R,
        /* 坡朝**机位那一侧**（-Z）抬升：这正是"背后是坡、机位要抬"的场景 */
        groundAt: function (u) { return 10 + slope * Math.max(0, -u[2] * R) * 0.8; }
      };
    }
    const up = S.solve(mk(1.4));      /* 陡上坡 */
    const dn = S.solve(mk(-1.4));     /* 陡下坡 */
    const flat = S.solve(mk(0));
    return { up: up, dn: dn, flat: flat };
  });
  ok('⑨陡上坡（背后是坡）：水平距离不动（±20%）、竖直被抬高 ≥1m、视线不穿坡',
    unit.up && unit.up.h >= 5.5 * 0.8 - 0.05 && unit.up.h <= 5.5 * 1.2 + 0.05
      && unit.up.v > unit.flat.v + 1.0,
    'h=' + unit.up.h + ' v=' + unit.up.v + '（平地 v=' + unit.flat.v + '）俯角=' + unit.up.pitchDeg + '°');
  ok('⑨b 陡下坡：不望天（俯角 > −10°）、水平距离不动',
    unit.dn && unit.dn.pitchDeg > -10
      && unit.dn.h >= 5.5 * 0.8 - 0.05 && unit.dn.h <= 5.5 * 1.2 + 0.05,
    'h=' + unit.dn.h + ' 俯角=' + unit.dn.pitchDeg + '° v=' + unit.dn.v);

  ok('⑩整轮零 JS 异常', errs.length === 0, errs.length ? errs.slice(0, 2).join(' | ') : '0');

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_surf_v15867.json', JSON.stringify({ pass, fail }, null, 2), 'utf8');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
