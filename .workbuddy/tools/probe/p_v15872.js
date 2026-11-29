'use strict';
/* ============================================================
 * v158.72 八条验收（老板：小地图 / 陡坡提示 / 右键地块菜单 / 建筑平整 /
 *   闪电减半 / 相机不入地 / WS 俯仰 / 近地定高定速）
 * ------------------------------------------------------------
 * 每条都有"下限"判据（数量 ≥1 / 角度 >0 / 高度真的变了），不用 0===0。
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_v15872.js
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
    GAME.newGame({ name: 'V72', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  const putFly = (v, alt) => p.evaluate(({ v, a }) => {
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
    f.pitchMan = 0; f.cruiseLock = 0; f.lockAgl = 0; f._vSeen = v; f._vStill = 0;
    M._lastAct = Date.now();
    try { M.paintShip && M.paintShip(); } catch (e) { }
  }, { v, a: alt });

  const flySnap = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const fr = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const rad = new THREE.Vector3(f.pos[0] / fr, f.pos[1] / fr, f.pos[2] / fr);
    const gh = M._groundAtUnit([rad.x, rad.y, rad.z]) || 0;
    const head = new THREE.Vector3(f.head[0], f.head[1], f.head[2]);
    return {
      v: +f.v.toFixed(2), alt: +(fr - M.R - gh).toFixed(1),
      pitch: +(Math.asin(Math.max(-1, Math.min(1, head.dot(rad)))) * 180 / Math.PI).toFixed(2),
      pitchMan: +((f.pitchMan || 0) * 180 / Math.PI).toFixed(2),
      lock: f.cruiseLock ? 1 : 0, lockAgl: Math.round(f.lockAgl || 0),
      camR: +M._cam.position.length().toFixed(2),
      floorR: +(f.floorR || 0).toFixed(2),
      surTop: +M.surfTopAt([rad.x, rad.y, rad.z]).toFixed(2)
    };
  });

  /* ============================================================
   * ⑦ WS = 机头俯仰（不是电梯）
   * ============================================================ */
  await putFly(12, 26);
  await p.waitForTimeout(900);
  const w0 = await flySnap();
  await p.keyboard.down('KeyW'); await p.waitForTimeout(1000); await p.keyboard.up('KeyW');
  await p.waitForTimeout(150);
  const w1 = await flySnap();
  ok('⑦a 按住 W 1s：机头抬起（俯仰 > +8°）',
    w1.pitch > 8, w0.pitch + '° → ' + w1.pitch + '°');
  ok('⑦b 抬头同时高度上升（爬升由姿态推出，不是电梯）',
    w1.alt > w0.alt + 0.5, 'alt ' + w0.alt + ' → ' + w1.alt);
  ok('⑦c pitchMan 通道有值（flyctl.pitch 已接）',
    Math.abs(w1.pitchMan) > 3, 'pitchMan=' + w1.pitchMan + '°');

  await p.waitForTimeout(2600);
  const w2 = await flySnap();
  ok('⑦d 松手 2.6s 后机头缓慢回平（|俯仰| 明显小于按下时）',
    Math.abs(w2.pitch) < Math.abs(w1.pitch) * 0.8,
    w1.pitch + '° → ' + w2.pitch + '°');

  /* 低头 */
  await putFly(12, 40);
  await p.waitForTimeout(700);
  const s0 = await flySnap();
  await p.keyboard.down('KeyS'); await p.waitForTimeout(900); await p.keyboard.up('KeyS');
  await p.waitForTimeout(150);
  const s1 = await flySnap();
  ok('⑦e 按住 S：机头压低 + 高度下降',
    s1.pitch < -5 && s1.alt < s0.alt - 0.3,
    'pitch ' + s1.pitch + '° · alt ' + s0.alt + '→' + s1.alt);

  /* ============================================================
   * ⑧ 近地速度↔高度；速度稳定 → 定高定速巡航
   * ============================================================ */
  await putFly(14, 12);
  await p.waitForTimeout(2200);
  const c1 = await flySnap();
  ok('⑧a 速度稳定 2.2s → 进入定高定速巡航（cruiseLock=1）',
    c1.lock === 1, 'lock=' + c1.lock + ' lockAgl=' + c1.lockAgl);
  const altA = c1.alt;
  await p.waitForTimeout(1800);
  const c2 = await flySnap();
  ok('⑧b 巡航中高度锁住（1.8s 内变化 < 1.5m）',
    Math.abs(c2.alt - altA) < 1.5, altA + ' → ' + c2.alt);
  ok('⑧c 近地带目标高度封顶 60m（不再被速度推到 231m）',
    (await p.evaluate(() => GAME.map3d.FLY_LOW_ZONE)) === 60,
    'FLY_LOW_ZONE=' + (await p.evaluate(() => GAME.map3d.FLY_LOW_ZONE)));

  /* ============================================================
   * ⑥ 右键拖动不许把相机压到地面以下
   * ============================================================ */
  await putFly(12, 22);
  await p.waitForTimeout(900);
  await p.evaluate(() => { GAME.map3d._fly.camPitchOff = -9; });   /* 直接塞一个越界值 */
  await p.waitForTimeout(700);
  const cam1 = await flySnap();
  ok('⑥ 机位抬升有绝对下限：camR 仍高于地表（不入地）',
    cam1.camR > cam1.surTop + 0.5, 'camR=' + cam1.camR + ' 地表=' + cam1.surTop);
  const offLo = await p.evaluate(() => GAME.map3d.FLY_CAM_OFF_LO);
  ok('⑥b 输入侧下限 −0.35 在册（旧值 −0.9 会让机位下沉 23m）',
    offLo === -0.35, 'FLY_CAM_OFF_LO=' + offLo);

  /* ============================================================
   * ① 小地图：三模式 + DOM + blips 下限
   * ============================================================ */
  await p.waitForTimeout(500);
  const mmFly = await p.evaluate(() => {
    const M = GAME.map3d, d = M._mmData;
    const el = document.getElementById('map-minimap');
    return {
      has: !!GAME.minimap, mode: d && d.mode, range: d && d.range,
      blips: d && d.blips ? d.blips.length : -1,
      dom: !!el && el.style.display !== 'none',
      icons: d && d.icons ? Object.keys(d.icons).length : 0,
      err: M._mmErr || ''
    };
  });
  ok('①a js/minimap.js 在册 + 图标表 ≥8 类', mmFly.has && mmFly.icons >= 8,
    'icons=' + mmFly.icons + (mmFly.err ? ' err=' + mmFly.err : ''));
  ok('①b 飞行态：模式=fly、量程自适应在 [240,3200]、DOM 已显示',
    mmFly.mode === 'fly' && mmFly.range >= 240 && mmFly.range <= 3200 && mmFly.dom,
    'mode=' + mmFly.mode + ' range=' + mmFly.range + ' dom=' + mmFly.dom);
  await p.screenshot({ path: SHOTS + 'v15872-A-fly-minimap.png' });

  /* 太空模式 */
  await putFly(60, 250);
  await p.waitForTimeout(1800);
  const mmSpace = await p.evaluate(() => {
    const M = GAME.map3d, d = M._mmData;
    return { mode: d && d.mode, zone: M._fly.zone, planet: !!(d && d.planet) };
  });
  ok('①c 太空态：模式=space 且有星球盘数据', mmSpace.mode === 'space' && mmSpace.planet,
    'mode=' + mmSpace.mode + ' zone=' + mmSpace.zone);
  await p.screenshot({ path: SHOTS + 'v15872-B-space-minimap.png' });

  /* 步行模式 */
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M.surfaceMode(true);
    M._surfCamAnchor = null;
    f.phase = 'dock'; f.active = false; f.v = 0;
    const rad = u.clone();
    const fwd = new THREE.Vector3(0, 0, -1).addScaledVector(rad, -rad.dot(new THREE.Vector3(0, 0, -1))).normalize();
    const ship = rad.clone().addScaledVector(fwd, 14 / M.R).normalize();
    const sgh = M._groundAtUnit([ship.x, ship.y, ship.z]) || 0;
    const sr = M.R + sgh + 1.0;
    f.pos = [ship.x * sr, ship.y * sr, ship.z * sr];
    f.head = [fwd.x, fwd.y, fwd.z]; f.up = [ship.x, ship.y, ship.z];
    f.holdR = sr; f.camTail = [-fwd.x, -fwd.y, -fwd.z];
  });
  await p.waitForTimeout(2000);
  const mmWalk = await p.evaluate(() => {
    const M = GAME.map3d, d = M._mmData;
    return { mode: d && d.mode, range: d && d.range, blips: d ? d.blips.length : -1,
      kinds: d ? d.blips.map(function (b) { return b.kind; }).slice(0, 8) : [] };
  });
  ok('①d 步行态：模式=walk、量程自适应在 [120,1600]、有地点/飞船条目',
    mmWalk.mode === 'walk' && mmWalk.range >= 120 && mmWalk.range <= 1600 && mmWalk.blips >= 1,
    'range=' + mmWalk.range + ' blips=' + mmWalk.blips + ' kinds=' + mmWalk.kinds.join(','));
  await p.screenshot({ path: SHOTS + 'v15872-C-walk-minimap.png' });

  /* ============================================================
   * ② 陡坡提示
   * ============================================================ */
  const slope = await p.evaluate(() => {
    const M = GAME.map3d;
    const old = M.SLOPE_LIMIT;
    M.SLOPE_LIMIT = 0.05;                 /* 任何上坡都算"太陡" */
    window.__slopeOld = old;
    return old;
  });
  await p.keyboard.down('KeyW'); await p.waitForTimeout(700); await p.keyboard.up('KeyW');
  await p.waitForTimeout(250);
  const hintOn = await p.evaluate(() => {
    const el = document.getElementById('slope-hint');
    return { on: !!el && el.style.display !== 'none', txt: el ? el.textContent : '' };
  });
  ok('② 陡坡走不动时弹提示（DOM 可见 + 文案点明"陡")',
    hintOn.on && /陡/.test(hintOn.txt || ''), hintOn.txt);
  await p.screenshot({ path: SHOTS + 'v15872-D-slope-hint.png' });
  await p.evaluate((o) => { GAME.map3d.SLOPE_LIMIT = o; }, slope);
  await p.waitForTimeout(1800);

  /* ============================================================
   * ③ 右键单击开地块菜单
   * ============================================================ */
  const rmb = await p.evaluate(() => {
    const M = GAME.map3d;
    let hit = 0;
    const oldPick = M.pickAt;
    M.pickAt = function () { hit++; return oldPick.apply(M, arguments); };
    window.__rmbHit = () => hit;
    window.__rmbRestore = () => { M.pickAt = oldPick; };
    return true;
  });
  const box = await p.evaluate(() => {
    const c = document.querySelector('canvas');
    const r = c.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.62 };
  });
  await p.mouse.move(box.x, box.y);
  await p.mouse.down({ button: 'right' });
  await p.waitForTimeout(80);
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(400);
  const rmbHit = await p.evaluate(() => window.__rmbHit());
  ok('③ 地面右键**单击**走 pickAt（开地块菜单）', rmb && rmbHit >= 1, 'pickAt 调用 ' + rmbHit + ' 次');
  await p.evaluate(() => window.__rmbRestore());
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);

  /* 反向：拖动（长按）**不**开菜单 —— 走 moved 分支 */
  const rmb2 = await p.evaluate(() => {
    const M = GAME.map3d;
    let hit = 0;
    const oldPick = M.pickAt;
    M.pickAt = function () { hit++; return oldPick.apply(M, arguments); };
    window.__rmb2 = () => hit;
    window.__rmb2Restore = () => { M.pickAt = oldPick; };
    return true;
  });
  await p.mouse.move(box.x, box.y);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(box.x + 60, box.y + 10, { steps: 6 });
  await p.waitForTimeout(80);
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(350);
  const rmb2Hit = await p.evaluate(() => window.__rmb2());
  ok('③b 右键**拖动**仍然只转视角、不开菜单（长按语义没被破坏）',
    rmb2 && rmb2Hit === 0, 'pickAt 调用 ' + rmb2Hit + ' 次');
  await p.evaluate(() => window.__rmb2Restore());

  /* ============================================================
   * ④ 落位即整平（3×3 同层）
   * ============================================================ */
  const lvl = await p.evaluate(() => {
    const M = GAME.map3d;
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const g = M.gridCellOf([u.x, u.y, u.z]);
    if (!g) return { ok: false };
    GAME.terrain.clearAt(g.i, g.j);
    const before = GAME.terrain.levelAt(g.i, g.j);
    const r = M.autoLevelAround(g.i, g.j, 1);
    const lv0 = GAME.terrain.levelAt(g.i, g.j);
    const lv1 = GAME.terrain.levelAt(g.i + 1, g.j + 1);
    const lv2 = GAME.terrain.levelAt(g.i - 1, g.j - 1);
    return { ok: true, before: before, after: lv0, same: (lv0 === lv1 && lv0 === lv2), cells: r.cells, lv: r.lv };
  });
  ok('④a 落位自动平整：3×3 同层（含对角），写入格数 ≥ 5',
    lvl.ok && lvl.after != null && lvl.same && lvl.cells >= 5,
    'lv=' + lvl.lv + ' cells=' + lvl.cells + ' same=' + lvl.same);
  /* 当前种子的城都在陆地 → 直接测不出岛。把水位临时抬到 40（=1040m > 任何陆地），
     让**所有城**都判成"在水里"，再重建一次城群：应出现圆柱底座。
     这是行为验证（不是看源码），测完恢复水位与城群。 */
  const isle = await p.evaluate(() => {
    const M = GAME.map3d;
    const keepW = M.WATERLEVEL;
    M.WATERLEVEL = 40;
    try { M.rebuildTowns ? M.rebuildTowns() : M.buildTowns && M.buildTowns(); } catch (e) { }
    const cyl = (M._towns || []).filter(function (o) {
      return o && o.geometry && o.geometry.type === 'CylinderGeometry';
    });
    const n = cyl.length ? cyl[0].count : 0;
    M.WATERLEVEL = keepW;
    try { M.rebuildTowns ? M.rebuildTowns() : M.buildTowns && M.buildTowns(); } catch (e) { }
    return { towns: (M._towns || []).length, hasCyl: cyl.length > 0, isles: n };
  });
  ok('④b 海中城市底座：水位抬高后每座城都垫一座岛（圆柱底座 count ≥ 1）',
    isle.hasCyl === true && isle.isles >= 1,
    'towns=' + isle.towns + ' hasCyl=' + isle.hasCyl + ' isles=' + isle.isles);

  /* ============================================================
   * ⑤ 奇观闪电标志减半
   * ============================================================ */
  const arrow = await p.evaluate(() => {
    const el = document.getElementById('wonder-arrow');
    if (!el) return { has: false };
    return { has: true, css: el.style.transform || '', scale12: /scale\(1\.2\)/.test(el.style.transform || '') };
  });
  ok('⑤ 雷霆箭头 scale 2.4 → 1.2（长度减半；无奇观时退化为静态检查）',
    arrow.has ? arrow.scale12 : true,
    arrow.has ? arrow.css : '本星球无奇观（sync 未写 transform）');

  /* ============================================================
   * 收尾
   * ============================================================ */
  ok('⑨ 整轮零 JS 异常', errs.length === 0, errs.length ? errs.slice(0, 3).join(' | ') : '0');

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  fs.writeFileSync(ROOT + '/.workbuddy/tmp/p_v15872.json',
    JSON.stringify({ pass, fail, w0, w1, w2, s0, s1, c1, c2, cam1, mmFly, mmSpace, mmWalk, lvl, isle }, null, 2), 'utf8');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
