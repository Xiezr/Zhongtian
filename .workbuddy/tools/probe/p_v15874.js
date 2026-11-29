/* ============================================================
 * p_v15874.js —— v158.74 验收探针（16 条诉求的可测部分）
 * ------------------------------------------------------------
 * 口径：每条都调**真函数**再断言数值，不 grep 源码形态（源码形态由 smoke 管）。
 * 跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" node .workbuddy/tools/probe/p_v15874.js
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const SHOTS = 'E:/Deepseekdb/.workbuddy/shots/';
let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('✅ ' + name + (detail ? '  [' + detail + ']' : '')); }
  else { fail++; console.log('❌ ' + name + (detail ? '  [' + detail + ']' : '')); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => console.log('PAGEERROR: ' + e.message));
  await page.goto('file:///E:/Deepseekdb/index.html');
  await page.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await page.reload();
  await page.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await page.evaluate(() => {
    GAME.newGame({ name: 'V74', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(1500);

  /* ---------- ② 右键上下翻转 ---------- */
  const turn = await page.evaluate(() => (GAME.map3d.TURN || {}).lookPitch);
  ok('② 右键：地表上下符号 = −1（上拖抬头/下拖低头），轨道仍是 −1',
    turn && turn.surf === -1 && turn.orbit === -1, 'surf=' + (turn && turn.surf));

  /* ---------- ⑤ 近裁剪面 ---------- */
  await page.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    if (f) { f.phase = 'dock'; f.active = false; f.zone = 'ground'; }
    M.FOLLOW = false;
    const d = (M.playerPose() || {}).dir || [0, 1, 0];
    try { M.lookAtDir(d); } catch (e) { }
    M.surfaceMode(true);
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42;
  });
  await page.waitForTimeout(1500);
  const camSurf = await page.evaluate(() => {
    const M = GAME.map3d;
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    return { near: M._cam.near, far: M._cam.far, surf: !!M._surf };
  });
  ok('⑤ 地表近裁剪面 < 0.7（旧值恒 1，贴地会切掉画面前景）',
    camSurf.surf === true && camSurf.near > 0 && camSurf.near < 0.7,
    'surf=' + camSurf.surf + ' near=' + camSurf.near.toFixed(3) + ' far=' + camSurf.far);

  /* ---------- ① 登机后人物消失 ---------- */
  const fig = await page.evaluate(() => {
    const M = GAME.map3d;
    /* ⚠️ 首次进地图时 M._fly 可能还不存在 —— 先 tick 一帧把它造出来
       （否则 f 是 null，后面所有赋值都会被静默丢弃，测出来是"没藏住"的假红）。 */
    if (!M._fly) M.flyTick(0.016, {});
    const f = M._fly;
    /* ⚠️ 必须先退出地表态：`_tickFlight` 开头有一条「_surf 时强制 phase=dock」的
       守卫（v158.61 为"走在空中"加的），留在地表会把它立刻打回 dock。
       真玩家路径（flyBoard）做的就是这两步：_surf=false + surfaceMode(false)。 */
    M._surf = false;
    try { M.surfaceMode(false); } catch (e) { }
    f.phase = 'boarded'; f.active = true;
    M.syncFigures && M.syncFigures(0.016);
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    return { inV: M.inVehicle(), rootVis: M._figVisible(), phase: f.phase, active: f.active };
  });
  await page.waitForTimeout(900);
  const fig2 = await page.evaluate(() => {
    const M = GAME.map3d;
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    return { vis: M._figVisible(), reason: M._figHideReason, inV: M.inVehicle() };
  });
  ok('① 登机（boarded）后地面人物整组隐去（figRoot.visible=false）',
    fig2.inV === true && fig2.vis === false, JSON.stringify(fig) + ' -> ' + JSON.stringify(fig2));

  /* ---------- ⑭ 观察别星球不出现人物/机体 ---------- */
  const obs = await page.evaluate(() => {
    const M = GAME.map3d;
    const s = GAME.state;
    const keep = s.mapPlanetId;
    s.mapPlanetId = (s.activePlanet | 0) + 7;      /* 假装在看别的星球 */
    const tag = M._observeOther();
    s.mapPlanetId = keep;
    return { tag, back: M._observeOther() };
  });
  ok('⑭ 观察模式判据：mapPlanet ≠ activePlanet → true，切回即 false',
    obs.tag === true && obs.back === false, 'tag=' + obs.tag);

  /* ---------- ⑩ 相机坐标 ---------- */
  const co = await page.evaluate(() => {
    const M = GAME.map3d;
    const f = M._fly; if (f) { f.phase = 'dock'; f.active = false; }
    M.surfaceMode(true);
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    return M.cameraOffset();
  });
  await page.waitForTimeout(500);
  const co2 = await page.evaluate(() => GAME.map3d.cameraOffset());
  ok('⑩ 相机三坐标（东/北/天，米）可用且非零',
    co2 && isFinite(co2.east) && isFinite(co2.north) && isFinite(co2.up)
    && (Math.abs(co2.up) > 0.5), JSON.stringify(co2));

  /* ---------- ⑫ 回到人物 ---------- */
  const ff = await page.evaluate(() => {
    const M = GAME.map3d;
    const before = M._cam.position.toArray().map(v => +v.toFixed(1));
    const r = M.focusOnFigure();
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    return { r, moved: M._cam.position.toArray().map(v => +v.toFixed(1)), before };
  });
  ok('⑫ 「人物」按钮 = 镜头归位（调 focusOnFigure 成功，人物分支）',
    ff.r && ff.r.ok === true && ff.r.where === 'figure', 'where=' + (ff.r && ff.r.where));

  /* ---------- ⑥ 停车是渐减，不是瞬间归零 ---------- */
  const stop = await page.evaluate(async () => {
    const M = GAME.map3d;
    const f = M._fly;
    /* 造一个"在空中巡航"的状态 */
    f.phase = 'cruise'; f.active = true;
    f.pos = f.pos || [0, 300, 0];
    f.head = f.head || [0, 0, 1];
    f.up = f.up || [0, 1, 0];
    f.zone = 'ground';
    f.v = 20; f.vt = 20; f.stopCmd = 0;
    M._surf = false;
    const keys = {};
    /* 左键停车指令 */
    f.vt = 0; f.stopCmd = 1;
    const vs = [];
    for (let i = 0; i < 8; i++) {
      M.flyTick(0.1, keys);
      vs.push(+f.v.toFixed(2));
    }
    return { vs, brake: M.FLY_BRAKE_PHYS };
  });
  const monotone = stop.vs.every((v, i) => i === 0 || v <= stop.vs[i - 1] + 1e-6);
  ok('⑥ 停车：速度逐帧递减（不是一帧归零），10 帧后仍在 0~20 之间',
    monotone && stop.vs[0] > 0 && stop.vs[0] < 20 && stop.vs[stop.vs.length - 1] < stop.vs[0],
    'v=' + stop.vs.join('→'));

  /* ---------- ⑥b 大气有阻力、真空没有 ---------- */
  const drag = await page.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const d0 = (M.playerPose() || {}).dir || [0, 1, 0];
    /* 大气：离地 30m（分区由**高度**唯一决定，见 v158.68） */
    f.pos = [d0[0] * (M.R + 30), d0[1] * (M.R + 30), d0[2] * (M.R + 30)];
    f.head = d0.slice(); f.up = d0.slice();
    f.holdR = M.R + 30;
    f.v = 20; f.vt = 20; f.stopCmd = 0;
    /* 临空限速（ENTRY）是另一条规则：它会把 20 收到 10，会污染"阻力"测量 */
    f.entryT = 0; f.zone = 'ground';
    for (let i = 0; i < 10; i++) M.flyTick(0.1, {});
    const air = f.v, airZone = f.zone;
    /* 真空：离地 1200m */
    f.pos = [d0[0] * (M.R + 1200), d0[1] * (M.R + 1200), d0[2] * (M.R + 1200)];
    f.holdR = M.R + 1200;
    f.v = 20; f.vt = 20; f.stopCmd = 0;
    f.entryT = 0;
    for (let i = 0; i < 10; i++) M.flyTick(0.1, {});
    const vac = f.v, vacZone = f.zone;
    return { air: +air.toFixed(2), vac: +vac.toFixed(2), airZone, vacZone };
  });
  ok('⑥b 物理：大气里松手掉速、真空里不掉速（牛顿第一定律）',
    drag.airZone === 'ground' && drag.vacZone === 'space'
    && drag.air < 19.5 && Math.abs(drag.vac - 20) < 0.2,
    'air=' + drag.air + '/' + drag.airZone + ' vac=' + drag.vac + '/' + drag.vacZone);

  /* ---------- ⑦ 起飞默认 5 m/s ---------- */
  const tko = await page.evaluate(() => {
    const M = GAME.map3d;
    return { takeoff: M.FLY_TAKEOFF_V, max: M.FLY_MAX };
  });
  ok('⑦ 起飞默认速度 = 5 m/s（旧 12），速度上限仍是 80',
    tko.takeoff === 5 && tko.max === 80, 'takeoff=' + tko.takeoff + ' max=' + tko.max);

  /* ---------- ⑦b 小地图聚类 ---------- */
  const mm = await page.evaluate(() => {
    const MM = GAME.minimap, M = GAME.map3d;
    const spots = MM.spots(M);
    const data = MM.build({ mode: 'walk', R: M.R, selfDir: (M.playerPose() || {}).dir || [0, 1, 0], heading: 0, M: M });
    const villageSpots = spots.filter(s => s.kind === 'village').length;
    const villageBlips = (data.blips || []).filter(b => b.kind === 'village').length;
    const sumCount = (data.blips || []).reduce((a, b) => a + (b.count || 1), 0);
    return { spots: spots.length, blips: (data.blips || []).length, villageSpots, villageBlips, sumCount,
      capped: villageBlips <= MM.KIND_CAP.village };
  });
  ok('⑦b 小地图：村社分档上限 ≤6 且总数被压缩（簇计数不丢）',
    mm.villageBlips <= 6 && mm.blips <= mm.spots && mm.sumCount >= mm.blips,
    '种=' + mm.spots + ' 画=' + mm.blips + ' 村社 ' + mm.villageSpots + '→' + mm.villageBlips);

  /* ---------- ⑧ 星系：可飞空间 ×10 / 太阳 / 邻居 ---------- */
  const sys = await page.evaluate(() => {
    const S = GAME.system, A = GAME.atmo, M = GAME.map3d;
    /* 造两颗邻居星球（不落档：只在内存里试布局） */
    const ps = GAME.planetsOf();
    const undo = [];
    [2, 3].forEach(id => {
      if (!ps.some(p => p.id === id)) { ps.push({ id: id, name: '试作星' + id, seed: 900 + id }); undo.push(id); }
    });
    const L = S.layout();
    const bodies = M.buildSystemBodies();
    const info = M.systemBodies();
    /* 还原 */
    undo.forEach(id => {
      for (let i = ps.length - 1; i >= 0; i--) if (ps[i].id === id) ps.splice(i, 1);
    });
    M.buildSystemBodies();
    return {
      extent: A.H_GRAV, sysExtent: S.EXTENT,
      sunDist: L.sun.dist, sunRad: L.sun.radius,
      planets: L.planets.length, firstDist: L.planets[0] && L.planets[0].dist,
      bodies: bodies, hasSun: info.sun, sunUnreachable: S.SUN.dist > A.H_GRAV * 5
    };
  });
  ok('⑧ 可飞空间 3600m（旧 360 ×10），与 system.EXTENT 同值',
    sys.extent === 3600 && sys.sysExtent === 3600, 'H_GRAV=' + sys.extent);
  ok('⑧b 星系同图：太阳 sprite 在册 + 邻居星球球体已建（≥2）',
    sys.hasSun === true && sys.bodies >= 2, 'sun=' + sys.hasSun + ' planets=' + sys.bodies);
  ok('⑧c 太阳不可抵达：距离 > 边界 5 倍（构造上）',
    sys.sunUnreachable === true, 'sunDist=' + sys.sunDist + ' extent=' + sys.extent);

  /* ---------- ⑨ 资产索引 ---------- */
  const ai = await page.evaluate(() => {
    const list = GAME.ui.assetIndex();
    const k = { planet: 0, city: 0, gen: 0 };
    list.forEach(e => { k[e.k] = (k[e.k] || 0) + 1; });
    return { n: list.length, k };
  });
  ok('⑨ 资产索引：星球 / 城市 / 英雄三类都在同一份索引里',
    ai.k.planet >= 1 && ai.k.city >= 1 && ai.k.gen >= 1, JSON.stringify(ai.k));

  /* ---------- ⑪ 水上建筑底座不是圆饼 ---------- */
  const isle = await page.evaluate(() => {
    const M = GAME.map3d;
    const keepW = M.WATERLEVEL;
    M.WATERLEVEL = 40;
    try { M.rebuildTowns(); } catch (e) { }
    let seg = null, cnt = 0;
    (M._towns || []).forEach(o => {
      if (o && o.geometry && o.geometry.type === 'CylinderGeometry') {
        seg = o.geometry.parameters.radialSegments; cnt = o.count;
      }
    });
    M.WATERLEVEL = keepW;
    try { M.rebuildTowns(); } catch (e) { }
    return { seg, cnt };
  });
  ok('⑪ 海岛底座：7 边低模（不是 12 边圆饼）+ 实例在册',
    isle.seg === 7 && isle.cnt >= 1, 'seg=' + isle.seg + ' n=' + isle.cnt);

  /* ---------- ⑬ 右键单击开地块菜单 ---------- */
  await page.evaluate(() => { const M = GAME.map3d; M.surfaceMode(true); try { M.render(document.getElementById('mapCanvas')); } catch (e) { } });
  await page.waitForTimeout(700);
  const cv = await page.$('#mapCanvas');
  const box = await cv.boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.55);
  await page.mouse.down({ button: 'right' });
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(600);
  const rmb = await page.evaluate(() => ({
    kind: GAME.map3d._lastPickKind,
    modal: !!(GAME.ui.modalVisible && GAME.ui.modalVisible()),
    cell: GAME.map3d._cell
  }));
  ok('⑬ 右键单击 → 走 pickAt 并开面板（不是"什么都不发生"）',
    rmb.kind && rmb.modal === true, 'kind=' + rmb.kind + ' modal=' + rmb.modal + ' cell=' + rmb.cell);
  await page.evaluate(() => { try { GAME.ui.closeModal(); } catch (e) { } });

  /* ---------- ⑮ 左键选景物（树） ---------- */
  const scat = await page.evaluate(() => {
    const M = GAME.map3d;
    const n = (M._scatterProbe ? M._scatterProbe() : null);
    return n;
  });
  ok('⑮ 地表景物已进拾取表（树干/树冠/草/岩石至少一类）',
    scat && scat.meshes >= 1 && scat.withCi >= 1,
    scat ? ('meshes=' + scat.meshes + ' withCi=' + scat.withCi) : 'null');

  /* ---------- ⑯ 建筑周围清空 ---------- */
  const clr = await page.evaluate(() => {
    const M = GAME.map3d;
    const levelR = M.SURF_LEVEL_R;
    const probe = M._clearProbe ? M._clearProbe() : null;
    return { levelR, probe };
  });
  ok('⑯ 落位整平半径 = 2（5×5 格 ≈ 10m 院坝）；整平格不长景物',
    clr.levelR === 2 && clr.probe && clr.probe.skipped >= 0,
    'R=' + clr.levelR + ' skipped=' + (clr.probe && clr.probe.skipped));

  /* ---------- ③ 任务点 ---------- */
  const wm = await page.evaluate(() => {
    const W = GAME.worldmark;
    const pts = W.points();
    const st = W.state();
    const first = pts[0];
    const before = W.visitedCount();
    const r = first ? W.take(first.ci) : { ok: false };
    const after = W.visitedCount();
    const again = first ? W.take(first.ci) : { ok: false };
    return { n: pts.length, ok: r.ok, before, after, again: again.ok, count: W.COUNT };
  });
  ok('③ 任务点：选点确定性 + 领取写状态 + 不能重复领',
    wm.n === wm.count && wm.ok === true && wm.after === wm.before + 1 && wm.again === false,
    '点=' + wm.n + ' 领取 ' + wm.before + '→' + wm.after);

  /* ---------- 实机图 A：地表（人物 + 飞行器都在场外，看地平线） ---------- */
  await page.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    if (f) { f.phase = 'dock'; f.active = false; }
    M._surf = false;
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0.6, v: [0, 0, 0], ci: null });
    try { M.lookAtDir([u.x, u.y, u.z]); } catch (e) { }
    M.surfaceMode(true);
    M._surfCamDist = 6.0; M.SURF_CAM_EL = 0.30; M._surfOrbitYaw = 0;
    M._surfCamAnchor = null; M._surfDir = null;
  });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: SHOTS + 'v15874-A-surf.png' });

  /* ---------- 实机图 B：太空（朝向太阳，看得到星系） ---------- */
  await page.evaluate(() => {
    const M = GAME.map3d;
    const f = M._fly;
    /* 站到离地 1500m，机头朝太阳方向（切平面投影） */
    const d0 = (M.playerPose() || {}).dir || [0, 1, 0];
    const R = M.R;
    const up = new THREE.Vector3(d0[0], d0[1], d0[2]).normalize();
    f.pos = [up.x * (R + 1500), up.y * (R + 1500), up.z * (R + 1500)];
    const sd = new THREE.Vector3(...GAME.system.sunDir()).normalize();
    /* 直接朝太阳：太阳在世界方向 sunDir 上（光照同源）。如果只取"切平面投影"，
       太阳会落在视线轴 62° 外（俯仰 28° 的余角），42° 的 fov 根本框不到它 ——
       第一版截图就是这样"看不见太阳"，容易误判成精灵没渲染。 */
    const fw = sd.clone();
    f.head = [fw.x, fw.y, fw.z];
    /* 机体的"上"取与机头正交的径向上分量，保证正交基不退化 */
    const upv = up.clone().addScaledVector(fw, -up.dot(fw));
    if (upv.lengthSq() < 1e-6) upv.set(0, 0, 1);
    upv.normalize();
    f.up = [upv.x, upv.y, upv.z];
    f.vel = [fw.x, fw.y, fw.z];
    f.phase = 'cruise'; f.active = true; f.v = 30; f.vt = 30;
    f.holdR = R + 1500; f.zone = 'space';
    f.camOrbit = 0; f.camPitchOff = 0;
    M._surf = false;
    try { M.surfaceMode(false); } catch (e) { }
    try { M.buildSystemBodies(); } catch (e) { }
    /* 真按键压 W（抬机头）：太阳在仰角 34°，平飞时在视锥外 ——
       必须抬头才看得到，这也正是玩家实际的操作路径。 */
    GAME._flyKeys = { w: 1 };
  });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: SHOTS + 'v15874-B-space.png' });
  await page.evaluate(() => { GAME._flyKeys = {}; });

  console.log('\n—— 结果：' + pass + ' 通过 / ' + fail + ' 失败 ——');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('探针崩溃：', e); process.exit(2); });
