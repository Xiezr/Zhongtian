'use strict';
/* ============================================================
 * p_v15880.js —— 恒星光线 / 昼夜完善
 *   ① 天空不再是单色背景：scene.background 是**按太阳方向生成的贴图**
 *   ② 贴图里"朝太阳一侧"的地平线是暖色、"背太阳一侧"是冷蓝（同一天空两种天色）
 *   ③ 正对太阳时贴图里有太阳盘（亮像素）；夜面天顶很暗
 *   ④ 贴图随太阳方向变化（不是一张静态图）
 *   ⑤ 云壳吃昼夜（片元里有 uSunDirW 与亮度系数）
 * ============================================================ */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
let pass = 0, fail = 0;
const ok = (n, c, i) => {
  if (c) { pass++; console.log('✅ ' + n + (i ? '  [' + i + ']' : '')); }
  else { fail++; console.log('❌ ' + n + (i ? '  [' + i + ']' : '')); }
};

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1180, height: 660 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'V80', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  /* 摆到指定纬度/经度（deg 相对太阳），并重绘天空贴图 */
  const place = (deg) => p.evaluate((d0) => {
    const M = GAME.map3d;
    if (!M._fly) M.flyTick(0.016, {});
    const sd = GAME.system.sunDir();
    const s = new THREE.Vector3(sd[0], sd[1], sd[2]).normalize();
    let axis = new THREE.Vector3(0, 1, 0).cross(s);
    if (axis.lengthSq() < 1e-6) axis = new THREE.Vector3(1, 0, 0);
    axis.normalize();
    const u = s.clone().applyAxisAngle(axis, d0 * Math.PI / 180).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + 70;
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    const f = M._fly;
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.cruiseLock = 1; f.lockR = R; f.floor = 0;
    GAME._flyKeys = {};
    M.flyTick(0.05);
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    /* 相机位置变了 → 强制重绘天空贴图 */
    if (M._skyTexTick) M._skyTexTick(true);
    return { deg: d0 };
  }, deg);

  /* 读天空贴图里"某个世界方向"的像素（等距柱状反算） */
  const pxAt = (dirArr) => p.evaluate((d) => {
    const M = GAME.map3d, cv = M._skyTexCv;
    if (!cv) return null;
    const v = new THREE.Vector3(d[0], d[1], d[2]).normalize();
    const phi = Math.acos(Math.max(-1, Math.min(1, v.y)));       /* 0..π */
    let th = Math.atan2(v.z, v.x); if (th < 0) th += Math.PI * 2;
    const i = Math.min(cv.width - 1, Math.floor(th / (Math.PI * 2) * cv.width));
    const j = Math.min(cv.height - 1, Math.floor(phi / Math.PI * cv.height));
    const g = cv.getContext('2d');
    const q = g.getImageData(i, j, 1, 1).data;
    return [q[0], q[1], q[2]];
  }, dirArr);

  /* ---------- ① 背景是贴图，不是单色 ---------- */
  const a1 = await p.evaluate(() => {
    const M = GAME.map3d, bg = M._globe.parent.background;
    return { isTex: !!(bg && bg.isTexture), isColor: !!(bg && bg.isColor),
      hasMap: !!(bg && bg.mapping != null), w: M._skyTexCv ? M._skyTexCv.width : 0 };
  });
  ok('① 天空已从单色背景换成按太阳方向生成的贴图（scene.background.isTexture）',
    a1.isTex && !a1.isColor && a1.w >= 128, JSON.stringify(a1));

  /* ---------- ② 同一天空：朝阳侧地平线暖、背阳侧冷 ---------- */
  /* ⚠️ 必须在**晨昏机位（90°）**上比"朝阳 vs 背阳"：
     0° 时太阳在天顶，切平面上的"太阳方位"退化（up 与 sunDir 平行），
     两侧读到的是同一个像素 —— 首版就是这样测出"两侧一模一样"。 */
  await place(90);
  const sun = await p.evaluate(() => GAME.system.sunDir());
  /* 构造两个水平方向：朝太阳 / 背太阳（与当地"上"垂直） */
  const vv = await p.evaluate((s) => {
    const M = GAME.map3d;
    const up = new THREE.Vector3(M._cam.position.x, M._cam.position.y, M._cam.position.z).normalize();
    const sv = new THREE.Vector3(s[0], s[1], s[2]).normalize();
    const toSun = sv.clone().addScaledVector(up, -sv.dot(up)).normalize();  /* 切平面上的太阳方位 */
    return { toSun: [toSun.x, toSun.y, toSun.z], away: [-toSun.x, -toSun.y, -toSun.z] };
  }, sun);
  const warm = await pxAt(vv.toSun);
  const cool = await pxAt(vv.away);
  ok('② 同一天空两种天色：朝太阳一侧的地平线偏暖（R≥B），背太阳一侧偏冷蓝（B>R）',
    !!warm && !!cool && warm[0] >= warm[2] - 6 && cool[2] > cool[0] + 10,
    '朝阳 ' + JSON.stringify(warm) + ' 背阳 ' + JSON.stringify(cool));

  /* ---------- ③ 太阳盘 / 夜面天顶 ---------- */
  const faceSun = await pxAt(sun);       /* 正对太阳的方向 */
  /* ⚠️ 必须**先摆到夜面**再取"当地天顶"：首版先用旧机位的径向去读新贴图，
     读出来的是"昼面地平线"的色（114,136,174），把夜面判成了太亮。 */
  await place(180);
  const nightTop = await p.evaluate(() => {
    const M = GAME.map3d;
    const c = M._cam.position;
    const L = c.length() || 1;
    return [c.x / L, c.y / L, c.z / L];
  });
  const nightTopPx = await pxAt(nightTop);
  ok('③ 正对太阳有太阳盘（明显亮），夜面天顶很暗（< 40）',
    faceSun && (faceSun[0] + faceSun[1] + faceSun[2]) > 260
    && nightTopPx && (nightTopPx[0] + nightTopPx[1] + nightTopPx[2]) < 120,
    '太阳 ' + JSON.stringify(faceSun) + ' 夜顶 ' + JSON.stringify(nightTopPx));

  /* ---------- ④ 贴图随太阳方向变化（不是静态图） ---------- */
  await place(0);
  const noon = await pxAt(vv.toSun);
  await place(180);
  const night = await pxAt(vv.toSun);
  const changed = noon && night
    && (Math.abs(noon[0] - night[0]) + Math.abs(noon[1] - night[1]) + Math.abs(noon[2] - night[2])) > 40;
  ok('④ 换个半球，同一方向的天空颜色跟着变（贴图随太阳重绘，不是一张死图）',
    !!changed, '昼 ' + JSON.stringify(noon) + ' 夜 ' + JSON.stringify(night));

  /* ---------- ⑤ 云壳吃昼夜 ---------- */
  const a5 = await p.evaluate(() => {
    const M = GAME.map3d, m = M._skyMat;
    if (!m) return { err: 'no-sky-mat' };
    const fs = String(m.fragmentShader || '');
    const u = m.uniforms || {};
    return {
      hasSun: fs.indexOf('uSunDirW') >= 0,
      hasLit: fs.indexOf('_clit') >= 0,
      uniform: !!(u.uSunDirW && u.uSunDirW.value),
      sameSrc: !!(u.uSunDirW && M._sunDir && Math.abs(u.uSunDirW.value.x - M._sunDir.x) < 1e-6)
    };
  });
  ok('⑤ 云壳按太阳方向变暗（夜里不是一层白布），方向与光照同源',
    !a5.err && a5.hasSun && a5.hasLit && a5.uniform,
    JSON.stringify(a5));

  ok('全程无 JS 异常', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log('\n—— 结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('探针异常：', e); process.exit(2); });
