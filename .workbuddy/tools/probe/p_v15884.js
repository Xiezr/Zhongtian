'use strict';
/* ============================================================
 * p_v15884.js —— 实机测评抓到的三处真 bug（回归守卫）
 * ------------------------------------------------------------
 * B1 极轴：近地飞行时 `M._axisRoot` 必须隐藏（否则是一根贯穿天空的光柱）
 * B2 配色缓存：`_cellColorSoft` 必须走版本检查（否则换星球后仍是上一颗的颜色）
 * B3 表面驱动生成：`surface` 必须改变海陆比（否则五颗星长得一模一样）
 * B4 悬浮群岛：float 表面必须真的生成岛屿（否则"浮岛"只是个 floor 数字）
 * ============================================================ */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
let pass = 0, fail = 0;
const ok = (n, c, i) => {
  if (c) { pass++; console.log('✅ ' + n + (i ? '  [' + i + ']' : '')); }
  else { fail++; console.log('❌ ' + n + (i ? '  [' + i + ']' : '')); }
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 620 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'V84', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await sleep(200);
  }
  await sleep(1800);

  /* ---------- B1 极轴：近地隐藏 / 高空显示 ---------- */
  const axisAt = (agl) => p.evaluate((a) => {
    const M = GAME.map3d, f = M._fly;
    const pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + a;
    let tan = new THREE.Vector3(0, 1, 0).cross(u);
    if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
    f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.cruiseLock = 1; f.lockR = R; f.lockAgl = a; f.approach = 0; f.floorOn = 0; f.floorHold = 0;
    GAME._flyKeys = {};
    return { agl: a };
  }, agl);
  await axisAt(80);
  await sleep(900);
  const near = await p.evaluate(() => ({
    agl: +(GAME.map3d._fly.agl || 0).toFixed(0),
    vis: !!(GAME.map3d._axisRoot && GAME.map3d._axisRoot.visible)
  }));
  await axisAt(900);
  await sleep(900);
  const far = await p.evaluate(() => ({
    agl: +(GAME.map3d._fly.agl || 0).toFixed(0),
    vis: !!(GAME.map3d._axisRoot && GAME.map3d._axisRoot.visible)
  }));
  ok('B1 极轴：近地 80m 隐藏（不再是贯穿天空的光柱）· 900m 显示',
    near.vis === false && far.vis === true,
    '近地 ' + near.agl + 'm vis=' + near.vis + ' · 高空 ' + far.agl + 'm vis=' + far.vis);

  /* ---------- B2 + B3 换表面：海陆比 / 图集颜色都要变 ---------- */
  const switchTo = (sf) => p.evaluate((s) => {
    GAME.mapSphere.setPlanet((GAME.state.map && GAME.state.map.seed) || 20261129, { surface: s });
    GAME.map3d.rebuild();
  }, sf);
  const snap = () => p.evaluate(() => {
    const M = GAME.map3d, MP = GAME.mapSphere;
    let lake = 0, tot = 0;
    for (let i = 0; i < MP.cells.length; i += 7) { const c = MP.cells[i]; if (!c) continue; tot++; if (c.type === 'lake') lake++; }
    /* 图集平均色（非透明像素） */
    let avg = null;
    const t = M._colTex;
    if (t && t.image && t.image.getContext) {
      const cv = t.image, cx = cv.getContext('2d');
      const all = cx.getImageData(0, 0, cv.width, cv.height).data;
      let r = 0, g = 0, bb = 0, n = 0;
      for (let i = 0; i < all.length; i += 4) { if (all[i + 3] > 40) { r += all[i]; g += all[i + 1]; bb += all[i + 2]; n++; } }
      if (n) avg = [Math.round(r / n), Math.round(g / n), Math.round(bb / n)];
    }
    return { surf: M.surfKind(), seaFrac: MP.PLANET.seaFrac,
      lakePct: tot ? +(lake / tot * 100).toFixed(1) : null, atlas: avg, key: M._colAtlasKey };
  });

  const rows = [];
  for (const sf of ['terran', 'ocean', 'barren', 'star']) {
    await switchTo(sf);
    await sleep(2400);
    rows.push(await snap());
  }
  const byName = {};
  rows.forEach(r => { byName[r.surf] = r; });
  /* 海陆比必须跟着 surface 走：类地 ~45%、水世界 >70%、荒漠/红巨星 ≈0 */
  const seaOk = byName.terran && byName.ocean && byName.barren && byName.star
    && byName.terran.lakePct > 25 && byName.ocean.lakePct > 65
    && byName.barren.lakePct < 6 && byName.star.lakePct < 6;
  ok('B3 surface 驱动地形生成：类地 45% · 水世界 >65% · 荒漠/红巨星 ≈0 的海',
    seaOk, rows.map(r => r.surf + ':' + r.lakePct + '%(sf=' + r.seaFrac + ')').join(' '));

  /* 图集颜色必须每颗星球不同（B2 的核心：读路径不许用旧缓存） */
  const dER = (a, c) => a && c ? Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) + Math.abs(a[2] - c[2]) : -1;
  const dTerBar = dER(byName.terran && byName.terran.atlas, byName.barren && byName.barren.atlas);
  const dTerStar = dER(byName.terran && byName.terran.atlas, byName.star && byName.star.atlas);
  ok('B2 颜色图集按星球重烘（类地 vs 荒漠 / 红巨星 平均色差 > 20）—— 不许吃旧缓存',
    dTerBar > 20 && dTerStar > 20,
    'Δ(类地,荒漠)=' + dTerBar + ' Δ(类地,红巨星)=' + dTerStar
    + ' 图集=' + rows.map(r => r.surf + ':' + (r.atlas || []).join(',')).join(' | '));

  /* ---------- B4 悬浮群岛：float 表面必须真的生成岛 ---------- */
  await switchTo('float');
  await sleep(2600);
  const isles = await p.evaluate(() => {
    const M = GAME.map3d;
    let root = null;
    M._globe.parent.traverse(o => { if (!root && o.name === 'floatIsles') root = o; });
    return {
      surf: M.surfKind(),
      hasRoot: !!root,
      children: root ? root.children.length : 0,
      visible: root ? root.visible : null,
      /* ⚠️ 浮岛是 **InstancedMesh**（26 个实例共用一份几何）——
         顶点数只有 92（两份几何），不是 26 份之和。判据必须看实例数，
         否则"功能正常"会被误判成"没生成"（第一版就是这么错的）。 */
      inst: root ? (function () {
        const out = [];
        root.traverse(o => { if (o.isInstancedMesh) out.push({ n: o.count, name: o.name || '' }); });
        return out;
      })() : []
    };
  });
  const instN = (isles.inst || []).reduce((a, x) => a + (x.n || 0), 0);
  ok('B4 悬浮群岛：float 表面确实生成了岛屿（InstancedMesh 26 实例 · 岩体+草皮）',
    isles.hasRoot && (isles.inst || []).length >= 2 && instN >= 26,
    JSON.stringify(isles));

  ok('B5 全程无 JS 异常', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
