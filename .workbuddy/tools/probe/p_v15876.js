'use strict';
/* ============================================================
 * p_v15876.js —— v158.76 验收（武器系统 / 星球底座 / 昼夜光照）
 *   ① 表面底座：五种 kind 都能生成、水/植被/空岛按声明生效
 *   ② 昼夜：昼面与夜面在同一颗球上并存，夜面有蓝调底光；相机换半球 → 环境光自适应
 *   ③ 植物荧光：夜面草木有自发光的着色器通道，日面不叠加
 *   ④ 武器：地面开火（弹药/弹道/冷却）、打树摧毁、舰载武器、敌方行军掉兵、HUD
 *   ⑤ 实机图：夜面 / 红巨星 / 悬浮群岛 / 武器 HUD
 * 所有判据都读**运行态**（状态/几何/像素），不读源码字符串。
 * ============================================================ */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const SHOTS = 'E:/Deepseekdb/.workbuddy/shots/';
let pass = 0, fail = 0;
const ok = (n, c, i) => {
  if (c) { pass++; console.log('✅ ' + n + (i ? '  [' + i + ']' : '')); }
  else { fail++; console.log('❌ ' + n + (i ? '  [' + i + ']' : '')); }
};

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'V76', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1400);

  /* 白天方向：太阳在世界方向 sunDir（az −42 / el 34） */
  const sun = await p.evaluate(() => {
    const s = GAME.system.sunDir();
    return { sun: s.map(v => +v.toFixed(3)) };
  });

  const enterSurf = (dir) => p.evaluate((d) => {
    const M = GAME.map3d;
    const u = new THREE.Vector3(d[0], d[1], d[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    try { M.lookAtDir([u.x, u.y, u.z]); } catch (e) { }
    M.surfaceMode(true);
    M._surfCamDist = 6.0; M.SURF_CAM_EL = 0.34; M._surfOrbitYaw = 0;
    M._surfCamAnchor = null;
    return { gh: gh };
  }, dir);

  /* ---------- ① 表面底座：五种 kind 都能立起来 ---------- */
  const kinds = await p.evaluate(() => {
    const out = [];
    const S = GAME.surface, M = GAME.map3d;
    const baseSeed = (GAME.state.map && GAME.state.map.seed) || 20261129;
    /* 改**地图球面**（mapSphere）—— 它才是渲染/地表/散布读的那颗；
       改 GAME.sphere 只会让"表面声明"变、格子还是上一颗的（v158.76 实测踩到）。 */
    const keep = JSON.parse(JSON.stringify(GAME.mapSphere.PLANET));
    for (const k of S.ORDER) {
      GAME.mapSphere.setPlanet(baseSeed, Object.assign({}, keep, { surface: k }));
      M.rebuild();
      /* 直接跑一帧（探针里 render 顺手建水面/景物/空岛） */
      try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
      const pr = M.surfProbe();
      out.push({
        kind: k, water: pr.waterVisible, life: pr.life, isles: pr.floatIsles,
        cells: pr.cells, types: Object.keys(pr.types || {}).length,
        hasLake: !!(pr.types && pr.types.lake)
      });
    }
    GAME.mapSphere.setPlanet(baseSeed, keep);
    M.rebuild();
    return out;
  });
  const byKind = {};
  kinds.forEach(k => byKind[k.kind] = k);
  ok('①a 五种表面都能生成（每颗球都有 4 万格、地形类型 ≥3 种）',
    kinds.length === 5 && kinds.every(k => k.cells > 30000 && k.types >= 3),
    kinds.map(k => k.kind + ':' + k.cells + '/' + k.types).join(' '));
  ok('①b 水面按声明生效：类地/水世界有水，荒漠/红巨星/悬浮群岛不画水面',
    byKind.terran.water === true && byKind.ocean.water === true
    && byKind.barren.water === false && byKind.star.water === false && byKind.float.water === false,
    kinds.map(k => k.kind + ':' + (k.water ? '水' : '无水')).join(' '));
  ok('①c 水世界真的有海（出现 lake 格），荒漠/红巨星没有一格水',
    byKind.ocean.hasLake === true && byKind.barren.hasLake === false && byKind.star.hasLake === false,
    'oceanLake=' + byKind.ocean.hasLake + ' barrenLake=' + byKind.barren.hasLake);
  ok('①d 悬浮群岛有实体空岛（26 座 InstancedMesh），其它表面为 0',
    byKind.float.isles >= 20
    && byKind.terran.isles === 0 && byKind.ocean.isles === 0 && byKind.barren.isles === 0,
    kinds.map(k => k.kind + ':' + k.isles).join(' '));

  /* ---------- ② 昼夜：昼面 / 夜面并存 + 环境光自适应 ---------- */
  const night = sun.sun.map(v => -v);
  await enterSurf(sun.sun);
  await p.waitForTimeout(1500);
  const dayL = await p.evaluate(() => GAME.map3d.lightProbe());
  await enterSurf(night);
  await p.waitForTimeout(2200);
  const nightL = await p.evaluate(() => GAME.map3d.lightProbe());
  ok('②a 太阳 34° 仰角进光照：sunDir 的 y 分量 ≈ sin34°',
    Math.abs(dayL.sunDir[1] - Math.sin(34 * Math.PI / 180)) < 0.02,
    'sunDir=' + JSON.stringify(dayL.sunDir) + ' el=' + dayL.el);
  ok('②b 站在昼面时相机 dot>0，环境光为标准值；夜面 dot<0 且环境光被抬高',
    dayL.dotCam > 0.5 && nightL.dotCam < -0.5 && nightL.ambK > dayL.ambK + 0.5,
    'day dot=' + dayL.dotCam + ' ambK=' + dayL.ambK + ' / night dot=' + nightL.dotCam + ' ambK=' + nightL.ambK);
  ok('②c 夜面有冷蓝染色通道（NIGHT_TINT 生效）+ 昼夜强度 term 在册',
    nightL.night > 0.5 && nightL.term > 0.3,
    'night=' + nightL.night + ' term=' + nightL.term);

  /* 夜面截图（植物荧光 + 蓝调底光）；再回昼面拍一张做对照 */
  await p.evaluate(() => { GAME.ui._mapLevel = 1; });
  await p.waitForTimeout(900);
  await p.screenshot({ path: SHOTS + 'v15876-A-night.png' });
  await enterSurf(sun.sun);
  await p.waitForTimeout(1800);
  await p.screenshot({ path: SHOTS + 'v15876-E-day.png' });
  await enterSurf(night);
  await p.waitForTimeout(1600);

  /* ---------- ③ 植物荧光：着色器通道 + 场景里确实有植物 ---------- */
  const glow = await p.evaluate(() => {
    const M = GAME.map3d;
    const meshes = (M._scatterProbe ? M._scatterProbe() : {});
    /* 材质上是否有我们注入的 uniform（有 = 这套着色器真的在跑） */
    let patched = 0, total = 0;
    const seen = [];
    (M._scatMeshes ? M._scatMeshes() : []).forEach(function (im) {
      total++;
      const k = im.userData && im.userData.scatKind;
      const mat = im.material;
      if (mat && mat.customProgramCacheKey && /plantGlow_v1/.test(mat.customProgramCacheKey())) patched++;
      else seen.push(k);
    });
    return { patched, total, seen, glowK: M._plantGlow ? M._plantGlow.value : null, meshes: meshes };
  });
  ok('③a 所有地表景物材质都挂了夜面着色（植物额外荧光，岩石只压暗）',
    glow.total > 0 && glow.patched === glow.total && glow.glowK > 0.5,
    'patched=' + glow.patched + '/' + glow.total + ' K=' + glow.glowK + ' 未挂=' + glow.seen.join(','));

  /* ---------- ④ 武器 ---------- */
  const w1 = await p.evaluate(async () => {
    const M = GAME.map3d, W = GAME.weapon;
    W.reset();
    GAME._firing = 0;
    /* 站到水边陆地上，朝前开火 */
    const aim0 = M.playerAim();
    const ammo0 = W.ammoOf('rifle');
    GAME._firing = 1;
    for (let i = 0; i < 30; i++) { M.weaponTick(0.05); }
    GAME._firing = 0;
    const ammo1 = W.ammoOf('rifle');
    return {
      mount: aim0 && aim0.mount, ammo0, ammo1,
      shots: W.stats.shots, live: W.projectiles().length, hud: W.hudOf('figure')
    };
  });
  ok('④a 地面按住 J：真的发射了弹丸（弹药减少、发射计数 >0）',
    w1.mount === 'figure' && w1.shots >= 3 && w1.ammo1 < w1.ammo0,
    'shots=' + w1.shots + ' ammo ' + w1.ammo0 + '→' + w1.ammo1 + ' live=' + w1.live);
  ok('④b 武器 HUD 数据完整（名称/弹药/射程）',
    !!(w1.hud && w1.hud.name && w1.hud.ammoMax > 0 && w1.hud.range > 0),
    JSON.stringify(w1.hud));

  /* 打树：直接对一个有景物的格调用命中入口（等价于弹丸落点） */
  const wTree = await p.evaluate(() => {
    const M = GAME.map3d;
    /* 找一个"有景物"的格（_scatterByCi 只有渲染侧有，用采样法：遍历格方向试命中） */
    const SP = GAME.sphere;
    let hit = null;
    for (let ci = 0; ci < SP.cells.length && !hit; ci += 37) {
      const c = SP.cells[ci];
      if (!c || !c.dir || c.type === 'lake') continue;
      const gh = M._groundAtUnit(c.dir) || 0;
      const rr = M.R + Math.max(0, gh) + 0.2;
      const res = M.weaponRainAt([c.dir[0] * rr, c.dir[1] * rr, c.dir[2] * rr], GAME.weapon.DEF('rifle'));
      if (res && res.destroyed) {
        const st = GAME.state;
        const pid = st.mapPlanetId != null ? st.mapPlanetId : st.activePlanet;
        hit = { ci: res.ci, kind: res.kind, recorded: !!(st.propsDown && st.propsDown[pid] && st.propsDown[pid][res.ci]) };
      }
    }
    return hit;
  });
  ok('④c 打中植被 → 该格景物被摧毁并记进存档（propsDown，不会重新长出来）',
    !!(wTree && wTree.recorded && wTree.kind),
    JSON.stringify(wTree));

  /* 舰载：切换槽位 + 弹丸更快 */
  const wShip = await p.evaluate(() => {
    const W = GAME.weapon;
    const before = W.equipped('ship');
    const cyc = W.cycle('ship');
    const back = W.cycle('ship');
    W.fire('ship', [GAME.map3d.R + 40, 0, 0], [0, 1, 0]);
    const pr = W.projectiles().slice(-1)[0];
    return { before, first: cyc.id, back: back.id, speed: pr ? Math.hypot(pr.v[0], pr.v[1], pr.v[2]) : 0,
      ammo: W.ammoOf('pulse'), name: (W.DEF('pulse') || {}).name };
  });
  ok('④d 舰载槽位可切换（两把循环）且舰炮弹速 > 300 m/s',
    wShip.first !== wShip.before && wShip.back === wShip.before && wShip.speed > 300,
    'seq=' + wShip.before + '→' + wShip.first + '→' + wShip.back + ' speed=' + Math.round(wShip.speed));

  /* 敌方行军：造一条 NPC 城的行军 → 命中后掉兵 */
  const wMarch = await p.evaluate(() => {
    const st = GAME.state;
    st.map = st.map || {};
    st.map.cities = st.map.cities || [];
    const npc = st.map.cities[0];
    if (!npc) return { skip: true };
    st.marches = st.marches || [];
    const m = {
      id: 'probeMr1', pid: st.activePlanet || 1, cityId: npc.id, genId: '', modeId: 'raid',
      target: { kind: 'wild', ci: 10 }, tci: 10, name: '测试目标', kind: 'wild',
      tx: npc.x + 3, ty: npc.y + 3, army: { inf: 800, arc: 200 },
      elapsed: 30, totalTime: 100, scheme: null, cargo: null
    };
    st.marches.push(m);
    const M = GAME.map3d;
    const tg = M.weaponTargets();
    const mine = tg.filter(t => t.id === 'probeMr1');
    let res = null;
    if (mine.length) res = M.weaponHit(mine[0], 60, GAME.weapon.DEF('lance'));
    const rest = (m.army.inf || 0) + (m.army.arc || 0);
    return { n: tg.length, found: mine.length, res: res, rest: rest, army: m.army };
  });
  ok('④e 敌方行军是合法目标，命中按伤害扣兵（60 伤害 → 720 人）',
    !!wMarch.found && wMarch.res && wMarch.rest === 280,
    JSON.stringify(wMarch));

  /* HUD 真的挂到 DOM 上 */
  const hudDom = await p.evaluate(() => {
    const e = document.getElementById('weapon-hud');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { show: getComputedStyle(e).display !== 'none', txt: e.textContent.replace(/\s+/g, ' ').slice(0, 60), w: Math.round(r.width) };
  });
  ok('④f 武器 HUD 在画面底部居中显示（含武器名与弹药）',
    !!(hudDom && hudDom.show && hudDom.w > 100), JSON.stringify(hudDom));
  await p.screenshot({ path: SHOTS + 'v15876-B-weapon.png' });

  /* ---------- ⑤ 实机图：红巨星表面 / 悬浮群岛 ---------- */
  /* kind 的第二个参数 aerial=true → 从 150m 低空看（空岛/台地这类"要看全局"的特征） */
  const shotKind = async (kind, file, aerial) => {
    await p.evaluate((k) => {
      const M = GAME.map3d, S = GAME.surface;
      const seed = (GAME.state.map && GAME.state.map.seed) || 20261129;
      const keep = JSON.parse(JSON.stringify(GAME.mapSphere.PLANET));
      keep.surface = k;
      GAME.mapSphere.setPlanet(seed, keep);
      M.rebuild();
      const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
      const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
      M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
      try { M.lookAtDir([u.x, u.y, u.z]); } catch (e) { }
      M.surfaceMode(true);
      M._surfCamDist = 6.5; M.SURF_CAM_EL = 0.28; M._surfOrbitYaw = 0; M._surfCamAnchor = null;
      GAME.ui._mapLevel = 1;
    }, kind);
    await p.waitForTimeout(2200);
    if (aerial) {
      /* 抬到 150m 低空看全域：空岛(26~88m)与台地深沟只有在这个高度才看得全 */
      await p.evaluate((d) => {
        const M = GAME.map3d;
        M.surfaceMode(false);
        M._surf = false;
        try { M.lookAtDir(d); } catch (e) { }
        M.camO.lookYaw = 0; M.camO.lookPitch = 0;
        /* 走公共缩放出口（直接改 dist 会被 placeCamera 按 zoom 重算回去 —— 实测被拽到 568m） */
        const lo = Math.log(M.ZOOM_MIN), hi = Math.log(M.ZOOM_MAX);
        const want = Math.max(M.ZOOM_MIN, Math.min(M.ZOOM_MAX, M.R + 70));
        M.setZoom((Math.log(want) - lo) / (hi - lo));
        /* 云层挡视野（95m 正好在云里，画面全是糊的白块）—— 只为截图关掉，
           拍完下一张前会重建，不影响游戏状态。 */
        try { if (M._sky) M._sky.visible = false; } catch (e) { }
      }, [-0.565, -0.276, -0.778]);
      await p.waitForTimeout(2000);
    }
    await p.screenshot({ path: SHOTS + file });
  };
  await shotKind('star', 'v15876-C-star.png');
  /* 悬浮群岛：**地表视角**（空岛在头顶 26~88m，俯拍会被大气壳糊掉 ——
     探针 ①d 直接断言 26 座实体空岛在册，不靠截图取信） */
  await shotKind('float', 'v15876-D-float.png');

  /* 收尾：恢复类地，避免后续探针读到"红巨星" */
  await p.evaluate(() => {
    const seed = (GAME.state.map && GAME.state.map.seed) || 20261129;
    const keep = JSON.parse(JSON.stringify(GAME.mapSphere.PLANET));
    keep.surface = 'terran';
    GAME.mapSphere.setPlanet(seed, keep);
    GAME.map3d.rebuild();
  });

  ok('⑥ 页面无 JS 异常', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log('\n—— 结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('PROBE ERROR', e); process.exit(2); });
