'use strict';
/* v158.62 验收探针：
   ① 飞行器在地面保持存在（下机后 _shipMesh.visible 仍为 true）
   ② F 登机：phase=landed→boarded、active=true、操纵对象切换到飞行器（_surf=false）
   ③ F 下机：boarded→dock、active=false、人物出现
   ④ 空格：boarded→takeoff（登机后才起飞）
   ⑤ 罗盘 rel 符号：飞行器在右侧 rel>0、左侧 rel<0、正前 ≈0
   ⑥ 标尺 DOM：游标位置随 rel 变化、超视野贴端且不越界
   ⑦ 退化：飞行器在正下方时标 degenerate（游标不乱跳）
   跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
         node .workbuddy/tools/probe/p_fly_v15862.js
   ⚠️ v158.63：起降键从空格改 R（空格退役）；setSpin 已退役。 */
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const SHOTS = ROOT + '/.workbuddy/shots/';

let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) { pass++; console.log('✅ ' + n + (i ? ' · ' + i : '')); } else { fail++; console.log('❌ ' + n + (i ? ' · ' + i : '')); } };

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: 'V62', cityName: '灰岗', mapSeed: 20261127 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 200; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);

  const box = await (await p.$('#mapCanvas')).boundingBox();
  const CX = Math.round(box.x + box.width / 2), CY = Math.round(box.y + box.height / 2);

  /* ---------- 预备：落地 + 下机 ---------- */
  const landAndExit = async () => p.evaluate(() => {
    const M = GAME.map3d;
    const d = [-0.565, -0.276, -0.778];
    const l = Math.hypot(d[0], d[1], d[2]); const u = d.map((x) => x / l);
    M.FOLLOW = false;
    M._fly.phase = 'dock'; M._fly.active = false;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) {} }
    const gh = M._groundAtUnit(u) || 0;
    M.setPlayerPose({ dir: u, h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M.surfaceMode(true);
    M._surfCamAnchor = new THREE.Vector3(u[0], u[1], u[2])
      .multiplyScalar(M.R + gh + 0.05);
    M._surfDir = new THREE.Vector3(u[0], u[1], u[2]);
    M._surfRight = new THREE.Vector3().crossVectors(M._surfDir, new THREE.Vector3(0, 1, 0)).normalize();
    if (!isFinite(M._surfRight.x)) M._surfRight.set(1, 0, 0);
    M._surfCamE1 = null; M._surfTilt = null;
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42; M._surfOrbitYaw = 0;
    /* 造一个"停在旁边"的飞行器（离玩家 **4m**，正前方）
       v158.68：登机有 6m 距离限制（老板第 4 条），摆 14m 会被 flyBoard 正确拒绝 */
    const fwd = M._surfFwdW ? new THREE.Vector3(M._surfFwdW[0], M._surfFwdW[1], M._surfFwdW[2])
      : new THREE.Vector3(u[0], u[1], u[2]);
    const rad = new THREE.Vector3(u[0], u[1], u[2]);
    const fw = fwd.clone().addScaledVector(rad, -fwd.dot(rad));
    if (fw.lengthSq() < 1e-8) fw.set(1, 0, 0);
    fw.normalize();
    const ship = new THREE.Vector3(u[0], u[1], u[2]).multiplyScalar(M.R + gh)
      .addScaledVector(fw, 4).normalize();
    const sgh = M._groundAtUnit([ship.x, ship.y, ship.z]) || 0;
    const sr = M.R + sgh + 1.2;
    M._fly.pos = [ship.x * sr, ship.y * sr, ship.z * sr];
    M._fly.head = [fw.x, fw.y, fw.z];
    M._fly.up = [ship.x, ship.y, ship.z];
    M._fly.holdR = sr; M._fly.v = 0; M._fly.sink = 0;
    M._fly.aim = null; M._fly.aimPitch = null;
    M._fly.phase = 'landed'; M._fly.active = false;
    M._fly.camTail = [-fw.x, -fw.y, -fw.z];
    M._lastAct = Date.now();
    M.paintShip && M.paintShip();
    return { phase: M._fly.phase, active: M._fly.active, shipVisible: M._shipMesh ? M._shipMesh.visible : null };
  });

  const st0 = await landAndExit();
  await p.waitForTimeout(900);

  /* ---------- ① 飞行器在地面保持存在 ---------- */
  const st1 = await p.evaluate(() => {
    const M = GAME.map3d;
    return { phase: M._fly.phase, active: M._fly.active,
      shipVisible: M._shipMesh ? M._shipMesh.visible : null,
      surf: M._surf, hasPos: !!M._fly.pos };
  });
  /* phase 归一成 dock 是 _tickFlight 的既有行为（v15859），不是缺陷 */
  ok('①下机后飞行器仍在地面可见（不再随 active 消失）',
    st1.shipVisible === true && st1.hasPos && st1.active === false
      && (st1.phase === 'landed' || st1.phase === 'dock'),
    'visible=' + st1.shipVisible + ' phase=' + st1.phase + ' active=' + st1.active + ' surf=' + st1.surf);
  await p.screenshot({ path: SHOTS + 'v15862-A-ship-parked.png' });

  /* ---------- ⑤ 罗盘 rel 符号（先验，因为登机后就换视角了） ---------- */
  const cmp = await p.evaluate(() => {
    const M = GAME.map3d;
    const out = {};
    const read = () => {
      const st = M.compassState();
      return st ? { rel: +st.rel.toFixed(1), dist: st.dist, deg: st.degenerate } : null;
    };
    out.front = read();
    /* 把飞行器挪到右侧 25m */
    const pd = M.playerPose().dir;
    const rad = new THREE.Vector3(pd[0], pd[1], pd[2]).normalize();
    const fwd = new THREE.Vector3(M._surfFwdW[0], M._surfFwdW[1], M._surfFwdW[2]);
    const fw = fwd.clone().addScaledVector(rad, -fwd.dot(rad)).normalize();
    const rt = new THREE.Vector3().crossVectors(fw, rad).normalize();
    const put = (v, dist) => {
      const q = new THREE.Vector3(pd[0], pd[1], pd[2]).multiplyScalar(M.R)
        .addScaledVector(v, dist).normalize();
      const gh = M._groundAtUnit([q.x, q.y, q.z]) || 0;
      const r = M.R + gh + 1.2;
      M._fly.pos = [q.x * r, q.y * r, q.z * r];
      M._fly.head = [fw.x, fw.y, fw.z];
      M._fly.up = [q.x, q.y, q.z];
    };
    put(rt, 25); out.right = read();
    put(rt.clone().negate(), 25); out.left = read();
    /* 正下方（投影退化）：必须严格落在**相机**的径向线上 —— 用玩家方向
       会因相机看锚点的偏斜而带上切向分量（仰角只有 70°，不构成退化）。 */
    const camDir = M._cam.position.clone().normalize();
    const below = camDir.multiplyScalar(M.R);
    M._fly.pos = [below.x, below.y, below.z];
    out.below = read();
    /* 恢复正前方 */
    put(fw, 14);
    return out;
  });
  ok('⑤罗盘 rel 符号：右侧 >0、左侧 <0、正前 ≈0、正下方标退化',
    cmp.right && cmp.left && cmp.front
    && cmp.right.rel > 60 && cmp.left.rel < -60
    && Math.abs(cmp.front.rel) < 12      /* _surfFwdW 与相机水平朝向有 8° 级差（相机看锚点） */
    && cmp.below && cmp.below.deg === true,
    'right=' + (cmp.right && cmp.right.rel) + '° left=' + (cmp.left && cmp.left.rel)
      + '° front=' + (cmp.front && cmp.front.rel) + '° below.deg=' + (cmp.below && cmp.below.deg));

  /* ---------- ⑥ 标尺 DOM ---------- */
  const ui1 = await p.evaluate(() => {
    const M = GAME.map3d;
    if (GAME.ui && GAME.ui.renderCompass) {
      const st = M.compassState();
      if (st) { st.half = M.COMPASS_HALF; st.onShip = (M._fly.phase === 'boarded'); }
      GAME.ui.renderCompass(st);
    }
    const el = document.getElementById('ship-compass');
    if (!el) return null;
    const mark = el.querySelector('div[style*="border-top"]');
    const leftPct = mark ? parseFloat(mark.style.left) : null;
    return { exists: true, display: el.style.display, leftPct: +leftPct, html: el.innerHTML.length };
  });
  ok('⑥标尺在册且已显示、游标位置在标尺内（4%~96%）',
    !!ui1 && ui1.exists && ui1.display === 'block'
    && ui1.leftPct != null && ui1.leftPct >= 4 && ui1.leftPct <= 96,
    ui1 ? ('left=' + ui1.leftPct + '% display=' + ui1.display) : 'null');

  /* 把飞行器放到极右 80°（超视野）→ 游标必须贴端但不越界 */
  const ui2 = await p.evaluate(() => {
    const M = GAME.map3d;
    const pd = M.playerPose().dir;
    const rad = new THREE.Vector3(pd[0], pd[1], pd[2]).normalize();
    const fwd = new THREE.Vector3(M._surfFwdW[0], M._surfFwdW[1], M._surfFwdW[2]);
    const fw = fwd.clone().addScaledVector(rad, -fwd.dot(rad)).normalize();
    const rt = new THREE.Vector3().crossVectors(fw, rad).normalize();
    /* 侧后方 40m：角差接近 90° */
    const dir = rt.clone().multiplyScalar(0.94).addScaledVector(fw, -0.34).normalize();
    const q = new THREE.Vector3(pd[0], pd[1], pd[2]).multiplyScalar(M.R).addScaledVector(dir, 40).normalize();
    const gh = M._groundAtUnit([q.x, q.y, q.z]) || 0;
    const r = M.R + gh + 1.2;
    M._fly.pos = [q.x * r, q.y * r, q.z * r];
    M._fly.head = [fw.x, fw.y, fw.z];
    const st = M.compassState();
    if (GAME.ui && GAME.ui.renderCompass) { st.half = M.COMPASS_HALF; GAME.ui.renderCompass(st); }
    const el = document.getElementById('ship-compass');
    const mark = el && el.querySelector('div[style*="border-top"]');
    return { rel: +st.rel.toFixed(1), leftPct: mark ? +parseFloat(mark.style.left) : null,
      hasSide: el ? /右侧|左侧/.test(el.textContent || '') : false };
  });
  ok('⑥b 超视野时游标贴端（≤96%）且标注在左/右，不越界',
    ui2.rel > 60 && ui2.leftPct != null && ui2.leftPct <= 96.01 && ui2.leftPct >= 50 && ui2.hasSide,
    'rel=' + ui2.rel + '° left=' + ui2.leftPct + '% 侧标=' + ui2.hasSide);
  await p.screenshot({ path: SHOTS + 'v15862-B-compass.png' });

  /* ---------- ② F 登机 ---------- */
  await landAndExit();
  await p.waitForTimeout(700);
  await p.mouse.move(CX, CY);
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(700);
  const st2 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const pd = M.playerPose().dir;
    return { phase: f.phase, active: f.active, surf: M._surf,
      shipVisible: M._shipMesh ? M._shipMesh.visible : null,
      poseNearShip: f.pos ? +Math.abs(Math.hypot(pd[0], pd[1], pd[2]) - 1).toFixed(4) : null,
      hudTxt: (document.getElementById('fly-hud') || {}).textContent || '' };
  });
  ok('②F 登机：landed→boarded、操纵对象切换（active=true、_surf=false）',
    st2.phase === 'boarded' && st2.active === true && st2.surf === false && st2.shipVisible === true,
    'phase=' + st2.phase + ' active=' + st2.active + ' surf=' + st2.surf);

  /* ---------- ④ R：boarded → takeoff（v158.63 起 R 是起降键，空格退役） ---------- */
  await p.keyboard.press('KeyR');
  await p.waitForTimeout(600);
  const st3 = await p.evaluate(() => ({ phase: GAME.map3d._fly.phase, active: GAME.map3d._fly.active }));
  ok('④已登机按 R → 起飞程序（boarded→takeoff）',
    st3.phase === 'takeoff' && st3.active === true,
    'phase=' + st3.phase + ' active=' + st3.active);

  /* ---------- ③ F 登机 → F 下机（完整真实链路） ---------- */
  await landAndExit();
  await p.waitForTimeout(800);
  await p.mouse.move(CX, CY);
  await p.keyboard.press('KeyF');            /* 登机 */
  await p.waitForTimeout(600);
  const st3a = await p.evaluate(() => ({ phase: GAME.map3d._fly.phase, active: GAME.map3d._fly.active }));
  await p.mouse.move(CX, CY);
  await p.keyboard.press('KeyF');            /* 下机 */
  await p.waitForTimeout(800);
  const st4 = await p.evaluate(() => {
    const M = GAME.map3d;
    return { phase: M._fly.phase, active: M._fly.active, surf: M._surf,
      shipVisible: M._shipMesh ? M._shipMesh.visible : null };
  });
  ok('③F 下机（boarded→dock）：人物回地表、飞行器仍留在原地',
    st3a.phase === 'boarded' && st3a.active === true
    && st4.active === false && st4.surf === true && st4.shipVisible === true,
    '登机后=' + st3a.phase + '/' + st3a.active
      + ' → 下机后=' + st4.phase + '/' + st4.active + ' surf=' + st4.surf + ' ship=' + st4.shipVisible);

  /* ---------- 实时：走动时游标跟着变 ---------- */
  const move = await p.evaluate(() => {
    const M = GAME.map3d;
    const before = M.compassState();
    const pd = M.playerPose().dir;
    const rad = new THREE.Vector3(pd[0], pd[1], pd[2]).normalize();
    const fwd = new THREE.Vector3(M._surfFwdW[0], M._surfFwdW[1], M._surfFwdW[2]);
    const fw = fwd.clone().addScaledVector(rad, -fwd.dot(rad)).normalize();
    const rt = new THREE.Vector3().crossVectors(fw, rad).normalize();
    /* 玩家沿右侧走 6m → 飞行器的相对方位应向左移 */
    const nd = new THREE.Vector3(pd[0], pd[1], pd[2]).multiplyScalar(M.R).addScaledVector(rt, 6).normalize();
    const gh = M._groundAtUnit([nd.x, nd.y, nd.z]) || 0;
    M.setPlayerPose({ dir: [nd.x, nd.y, nd.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M._surfCamAnchor = new THREE.Vector3(nd.x, nd.y, nd.z).multiplyScalar(M.R + gh + 0.05);
    M._surfDir = new THREE.Vector3(nd.x, nd.y, nd.z);
    M._surfCamE1 = null;
    M._surfAvatarCam && M._surfAvatarCam();
    const after = M.compassState();
    return { before: before ? +before.rel.toFixed(1) : null,
      after: after ? +after.rel.toFixed(1) : null };
  });
  ok('⑥c 玩家横移后飞行器的相对方位实时变化（游标跟着动）',
    move.before != null && move.after != null && Math.abs(move.after - move.before) > 3,
    move.before + '° → ' + move.after + '°');

  ok('⑦无 JS 异常', errs.length === 0, 'errs=' + errs.length + (errs.length ? ' ' + errs[0] : ''));

  console.log('\n【结果】' + pass + '/' + fail);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
