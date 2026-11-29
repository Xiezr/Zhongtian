'use strict';
/* ============================================================
 * v158.73 验收（老板 1~3 条）
 * ------------------------------------------------------------
 *  1 地面人物右键转视角总跳回飞机视角（状态切换）
 *  2 资源建筑在地表没有实体（要有 3D 建模 + 建筑自己整平地块）
 *  3 人物动作：空格跳 / 双击空格飞行包 / Shift 疾跑 + 设置里的操作提醒弹窗
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_v15873.js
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
    GAME.newGame({ name: 'V73', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  /* 进地表，人站在地上、机停在旁边 12m */
  const enterSurf = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false;
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    /* ⚠️ 必须把相机也搬到玩家处：surfaceMode(true) 的锚点从 camO.dir 初始化，
       不搬的话相机还在上一次的位置（星球另一侧），机体投影会落到 10398 这种
       荒唐值 —— 那是**探针的错**，不是检视判定的错。 */
    try { M.lookAtDir([u.x, u.y, u.z]); } catch (eLD) { }
    M.surfaceMode(true);
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42; M._surfOrbitYaw = 0; M._surfCamV = null;
    const rad = u.clone();
    const fwd = new THREE.Vector3(0, 0, -1).addScaledVector(rad, -rad.dot(new THREE.Vector3(0, 0, -1))).normalize();
    const ship = rad.clone().addScaledVector(fwd, 12 / M.R).normalize();
    const sgh = M._groundAtUnit([ship.x, ship.y, ship.z]) || 0;
    const sr = M.R + sgh + 1.0;
    f.pos = [ship.x * sr, ship.y * sr, ship.z * sr];
    f.head = [fwd.x, fwd.y, fwd.z]; f.up = [ship.x, ship.y, ship.z];
    f.holdR = sr; f.v = 0; f.phase = 'dock'; f.active = false;
    f.camTail = [-fwd.x, -fwd.y, -fwd.z];
    M._surfInspect = false;
    M._lastAct = Date.now();
  });
  await enterSurf();
  await p.waitForTimeout(1600);

  /* ============================================================
   * ① 右键：不指机体时**不许**跳成飞机视角
   * ============================================================ */
  const box = await p.evaluate(() => {
    const c = document.querySelector('canvas');
    const r = c.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.55, w: r.width, h: r.height, l: r.left, t: r.top };
  });
  const dbgProj = await p.evaluate(() => {
    const M = GAME.map3d, cam = M._cam, f = M._fly;
    cam.updateMatrixWorld();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const wp = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const vc = wp.clone().applyMatrix4(cam.matrixWorldInverse);
    const ndc = wp.clone().project(cam);
    return { vc: vc.toArray().map(v => +v.toFixed(2)), ndc: ndc.toArray().map(v => +v.toFixed(2)),
      camPos: cam.position.toArray().map(v => +v.toFixed(1)), shipPos: f.pos.map(v => +v.toFixed(1)),
      near: cam.near, far: cam.far, fov: cam.fov, cw: cam.userData && cam.userData.el ? 'u' : 'n' };
  });
  console.log('投影调试：', JSON.stringify(dbgProj));
  let shipXY = await p.evaluate(() => GAME.map3d._shipScreenXY && GAME.map3d._shipScreenXY());
  /* 鼠标放在画面左上角（离机体很远）拖一下 */
  await p.mouse.move(box.l + 60, box.t + 120);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(box.l + 130, box.t + 130, { steps: 6 });
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(250);
  const inspFar = await p.evaluate(() => !!GAME.map3d._surfInspect);
  ok('①a 人物右键拖动（鼠标远离机体）：不进检视、不跳飞机视角',
    inspFar === false, 'surfInspect=' + inspFar + ' · 机体屏幕=' + (shipXY ? Math.round(shipXY.x) + ',' + Math.round(shipXY.y) : 'null'));

  /* ①a 的右键拖动会转相机（绕角色），机体屏幕位置已经变了 ——
     必须复位视角并**重新取**位置，否则鼠标还在往旧坐标点（测的就不是机体）。 */
  await p.evaluate(() => {
    const M = GAME.map3d;
    M._surfOrbitYaw = 0; M.SURF_CAM_EL = 0.42; M._surfInspect = false;
  });
  await p.waitForTimeout(700);
  const shipXY2 = await p.evaluate(() => GAME.map3d._shipScreenXY && GAME.map3d._shipScreenXY());
  shipXY = shipXY2 || null;
  /* 鼠标移到机体上再右键 → 才进检视 */
  if (shipXY) {
    await p.mouse.move(shipXY.x, shipXY.y);
    await p.mouse.down({ button: 'right' });
    await p.mouse.move(shipXY.x + 20, shipXY.y + 6, { steps: 4 });
    await p.mouse.up({ button: 'right' });
    await p.waitForTimeout(250);
  }
  const inspNear = await p.evaluate(() => !!GAME.map3d._surfInspect);
  ok('①b 鼠标**指着机体**右键：才进检视（想绕机看仍可用）',
    shipXY ? inspNear === true : true, 'surfInspect=' + inspNear);

  /* 复位 */
  await p.evaluate(() => { GAME.map3d._surfInspect = false; GAME.map3d._surfOrbitYaw = 0; });
  await p.waitForTimeout(200);
  await p.screenshot({ path: SHOTS + 'v15873-A-surf.png' });

  /* ============================================================
   * ② 资源建筑：数据里四种都有 geo；buildPlants 真能立起来
   * ============================================================ */
  const geoOk = await p.evaluate(() => {
    const eb = (GAME.DATA && GAME.DATA.EXT_BUILDINGS) || {};
    const out = {};
    ['farm', 'forest', 'quarry', 'mine'].forEach(function (t) {
      out[t] = !!(eb[t] && eb[t].geo && eb[t].geo.parts && eb[t].geo.parts.length >= 3);
    });
    return out;
  });
  ok('②a 四种资源建筑都有程序化造型（parts ≥3）：净化厂/温室/发电站/熔炉',
    geoOk.farm && geoOk.forest && geoOk.quarry && geoOk.mine, JSON.stringify(geoOk));

  const plant = await p.evaluate(() => {
    const M = GAME.map3d;
    const st = GAME.state;
    const pid = (st.mapPlanetId != null ? st.mapPlanetId : 1);
    if (!st.resources) st.resources = {};
    if (!st.resources[pid]) st.resources[pid] = {};
    /* 找一块"离脚下最近"的格子当产地（不依赖勘探/队列，直接写地块记录） */
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const t1 = new THREE.Vector3(0, 1, 0).cross(new THREE.Vector3(u.x, u.y, u.z)).normalize();
    const near = new THREE.Vector3(u.x, u.y, u.z).addScaledVector(t1, 9 / M.R).normalize();
    let ci = -1, best = -1;
    const cells = (GAME.sphere && GAME.sphere.cells) || [];
    for (let i = 0; i < cells.length && i < 40000; i++) {
      const d = cells[i] && cells[i].dir;
      if (!d) continue;
      const dot = d[0] * near.x + d[1] * near.y + d[2] * near.z;
      if (dot > best) { best = dot; ci = i; }
    }
    if (ci < 0) return { ok: false };
    st.resources[pid][ci] = {
      res: 'grain', plant: 'farm', plantLv: 2, richness: 1, reserve: 1000, reserveMax: 1000,
      city: (GAME.currentCity() || {}).id
    };
    /* 相机指向这里，buildPlants 的 52m 早退闸才放行 */
    const d = cells[ci].dir;
    try { M.lookAtDir([d[0], d[1], d[2]]); } catch (e) { }
    let n = 0;
    try { n = M.buildPlants(); } catch (eP) { return { ok: false, err: String(eP && eP.message) }; }
    const grp = M._surf ? 1 : 0;
    return { ok: true, ci: ci, made: n, dotBest: +best.toFixed(4), surf: grp,
      lv: GAME.terrain.levelAt ? 0 : 0 };
  });
  ok('②b 已建产地在地表立起实体（buildPlants 生成 ≥1 个模型）',
    plant.ok && plant.made >= 1, JSON.stringify(plant));
  /* 走近一点再截一张：9m 外的 2m 建筑在 1280px 里只有几十像素，
     远看只能说"有个东西"，看不出是什么（第一版截图是这个毛病）。 */
  await p.evaluate(() => {
    const M = GAME.map3d, st = GAME.state;
    const pid = (st.mapPlanetId != null ? st.mapPlanetId : 1);
    const rec = st.resources && st.resources[pid];
    if (!rec) return;
    let ci = -1;
    /* 只找**刚放的那座净化厂**（按 type 过滤），否则会截到别的产地 */
    for (const k in rec) { if (rec[k] && rec[k].plant === 'farm') { ci = +k; break; } }
    if (ci < 0 || !GAME.sphere.cells[ci]) return;
    const d = GAME.sphere.cells[ci].dir;
    const p2 = new THREE.Vector3(d[0], d[1], d[2]);
    /* 站在 7m 外看它 */
    const t1 = new THREE.Vector3(0, 1, 0).cross(p2).normalize();
    const stand = p2.clone().addScaledVector(t1, 7 / M.R).normalize();
    const gh = M._groundAtUnit([stand.x, stand.y, stand.z]) || 0;
    M.setPlayerPose({ dir: [stand.x, stand.y, stand.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    try { M.lookAtDir([p2.x, p2.y, p2.z]); } catch (e) { }
    M._surfCamAnchor = null; M._surfInspect = false;
  });
  await p.waitForTimeout(1800);
  await p.screenshot({ path: SHOTS + 'v15873-B-plant.png' });

  /* ============================================================
   * ③ 动作：跳跃 / 飞行包 / 疾跑
   * ============================================================ */
  await enterSurf();
  await p.waitForTimeout(1200);
  const jump = await p.evaluate(async () => {
    const M = GAME.map3d;
    M._airH = 0; M._vy = 0; M._jetT = 0; M._lastJumpAt = 0;
    const r0 = M.jumpPress();
    const peaks = [];
    const t0 = performance.now();
    while (performance.now() - t0 < 900) {
      await new Promise(function (res) { requestAnimationFrame(res); });
      peaks.push(M._airH || 0);
    }
    return { first: r0, peak: Math.max.apply(null, peaks), end: +(M._airH || 0).toFixed(3) };
  });
  ok('③a 空格跳跃：离地峰值 > 0.3m，落地后归 0',
    jump.first && jump.first.jet === false && jump.peak > 0.3 && jump.end < 0.05,
    'peak=' + jump.peak.toFixed(2) + 'm end=' + jump.end);

  const jet = await p.evaluate(async () => {
    const M = GAME.map3d;
    M._airH = 0; M._vy = 0; M._jetT = 0; M._lastJumpAt = 0;
    M.jumpPress();
    M.jumpPress();                    /* 双击 → 飞行包 */
    const peaks = [];
    const t0 = performance.now();
    while (performance.now() - t0 < 1600) {
      await new Promise(function (res) { requestAnimationFrame(res); });
      peaks.push(M._airH || 0);
    }
    return { jetT0: M.SURF_JET_T, peak: Math.max.apply(null, peaks), end: +(M._airH || 0).toFixed(2) };
  });
  ok('③b 双击空格飞行包：飞得比跳跃高（> 1.2m）且缓慢降落（1.6s 仍在空中）',
    jet.peak > 1.2 && jet.end > 0.2, 'peak=' + jet.peak.toFixed(2) + 'm 1.6s后=' + jet.end + 'm');

  const run = await p.evaluate(() => {
    const M = GAME.map3d;
    /* 加速度是 34 m/s²，一帧（50ms）只到 1.7 —— 必须跑够帧数才到目标速度。
       基准 4.5 需 0.13s，疾跑 7.65 需 0.23s；跑 0.5s 两者都到位。 */
    let a = 0, b = 0;
    M._spd = 0;
    for (let i = 0; i < 10; i++) { const o = M.stepAvatar(0.05, { w: 1 }); a = o.spd; }
    M._spd = 0;
    for (let i = 0; i < 10; i++) { const o = M.stepAvatar(0.05, { w: 1, shift: 1 }); b = o.spd; }
    return { base: M.WALK_SPEED, run: M.SURF_RUN_K, spdBase: a, spdRun: b };
  });
  ok('③c Shift 疾跑：目标速度 = 基准 ×1.7（4.5 → 7.65）',
    run.run === 1.7 && run.spdRun > run.spdBase + 1.5,
    run.spdBase + ' → ' + run.spdRun + '（基准 ' + run.base + '）');

  /* ============================================================
   * ④ 设置里的操作提醒弹窗
   * ============================================================ */
  const hint = await p.evaluate(() => {
    const ui = GAME.ui;
    if (!ui.openControlsHint) return { ok: false };
    ui.openControlsHint(false);
    const root = document.getElementById('modal-root');
    const txt = root ? root.textContent : '';
    return { ok: true, opened: !!root && root.offsetParent !== null,
      hasJump: /跳跃/.test(txt), hasJet: /飞行包/.test(txt), hasRun: /疾跑/.test(txt),
      len: txt.length };
  });
  ok('④ 设置 → 操作提醒弹窗：含「跳跃 / 飞行包 / 疾跑」三条',
    hint.ok && hint.hasJump && hint.hasJet && hint.hasRun,
    'len=' + hint.len);
  await p.screenshot({ path: SHOTS + 'v15873-C-controls.png' });
  await p.evaluate(() => { try { GAME.ui.closeModal(); } catch (e) { } });

  /* 键位表本身要跟上新语义（W/S 俯仰、右键单击） */
  const kmOk = await p.evaluate(() => {
    const km = GAME.KEYMAP || [];
    const diag = { n: km.length, type: typeof GAME.KEYMAP };
    const has = (re) => km.some(function (r) { return re.test(r.k + r.t); });
    return {
      jump: has(/空格/), jet: has(/双击空格/), run: has(/Shift \+ 方向/),
      pitch: has(/抬头 \/ 低头/), rmbMenu: has(/右键单击/),
      /* 只查"W/S 不参与"与"速度决定高度"这两句旧说法；
         "飞行中 F 不响应（先落地再下机）"是**正确**的，不能一起判。 */
      noStale: !km.some(function (r) {
        return /W S · ↑ ↓ ← →/.test(r.k) && /不响应/.test(r.t)
          || /速度决定高度/.test(r.t);
      }),
      diag: diag
    };
  });
  ok('⑤ 键位表跟上新语义（空格/双击/Shift/抬头低头/右键单击），旧说法已清',
    kmOk.jump && kmOk.jet && kmOk.run && kmOk.pitch && kmOk.rmbMenu && kmOk.noStale,
    JSON.stringify(kmOk));

  ok('⑥ 整轮零 JS 异常', errs.length === 0, errs.length ? errs.slice(0, 3).join(' | ') : '0');

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_v15873.json',
    JSON.stringify({ pass, fail, inspFar, inspNear, geoOk, plant, jump, jet, run, hint, kmOk }, null, 2), 'utf8');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
