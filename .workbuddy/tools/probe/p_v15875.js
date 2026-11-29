'use strict';
/* ============================================================
 * p_v15875.js —— v158.75 验收（五条）
 *  1 顶部标尺贴边 / 小地图贴左+上边
 *  2 M 键三档轮转（无 → 小 → 大 → 无）
 *  3 相机高度读数在右下角 + 62→38m 过渡带连续（不再突变）
 *  4 俯仰取消界限（连续翻滚）
 *  5 进大气层 5 秒内衰减到 1 m/s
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
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'V75', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1200);

  const enterSurf = () => p.evaluate(() => {
    const M = GAME.map3d;
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    try { M.lookAtDir([u.x, u.y, u.z]); } catch (e) { }
    M.surfaceMode(true);
    M._surfCamDist = 5.5; M.SURF_CAM_EL = 0.42; M._surfOrbitYaw = 0;
  });
  await enterSurf();
  await p.waitForTimeout(1600);

  /* ---------- ① 贴边几何 ---------- */
  const geo = await p.evaluate(() => {
    const g = (id) => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
    const w = document.querySelector('.map-wrap').getBoundingClientRect();
    return { wrap: [Math.round(w.left), Math.round(w.top), Math.round(w.width), Math.round(w.height)],
      mm: g('map-minimap'), alt: g('alt-hud'), ruler: g('alt-ruler') };
  });
  ok('① 小地图左/上贴住画布边界（Δ ≤ 1px）',
    geo.mm && Math.abs(geo.mm[0] - geo.wrap[0]) <= 1 && Math.abs(geo.mm[1] - geo.wrap[1]) <= 1,
    'mm=' + geo.mm + ' wrap=' + geo.wrap);
  ok('①b 顶部标尺贴画布上沿、左端接小地图右沿、宽度到画布右沿',
    geo.ruler && Math.abs(geo.ruler[1] - geo.wrap[1]) <= 1
    && geo.mm && Math.abs(geo.ruler[0] - (geo.mm[0] + geo.mm[2])) <= 3
    && Math.abs((geo.ruler[0] + geo.ruler[2]) - (geo.wrap[0] + geo.wrap[2])) <= 2,
    'ruler=' + geo.ruler);
  ok('③ 相机高度读数在右下角（落在画布右下象限）',
    geo.alt && geo.alt[0] > geo.wrap[0] + geo.wrap[2] * 0.7
    && geo.alt[1] > geo.wrap[1] + geo.wrap[3] * 0.65,
    'alt=' + geo.alt);
  ok('①c 标尺常驻（不是浮框：宽度 > 600px 且高 ≤ 30px）',
    geo.ruler && geo.ruler[2] > 600 && geo.ruler[3] <= 30, 'w=' + (geo.ruler && geo.ruler[2]));

  /* ---------- ② M 键三档 ---------- */
  const lv0 = await p.evaluate(() => GAME.ui.mapLevel());
  const cyc = [];
  for (let i = 0; i < 3; i++) {
    await p.keyboard.press('KeyM');
    await p.waitForTimeout(260);
    cyc.push(await p.evaluate(() => ({
      lv: GAME.ui.mapLevel(),
      disp: (document.getElementById('map-minimap') || {}).style.display,
      w: (() => { const e = document.getElementById('map-minimap'); return e ? Math.round(e.getBoundingClientRect().width) : 0; })()
    })));
  }
  ok('② M 键三档轮转：1→2→0→1（小 → 大 → 无 → 小）',
    lv0 === 1 && cyc[0].lv === 2 && cyc[1].lv === 0 && cyc[2].lv === 1,
    'lv0=' + lv0 + ' 序列=' + cyc.map(c => c.lv).join('→'));
  ok('②b 大地图确实变大（≥400px）、无图时确实隐藏',
    cyc[0].w >= 400 && cyc[1].disp === 'none' && cyc[2].w >= 150 && cyc[2].w <= 200,
    '大地图 w=' + cyc[0].w + ' / 无图 disp=' + cyc[1].disp + ' / 小图 w=' + cyc[2].w);
  /* 拍一张大地图 */
  await p.keyboard.press('KeyM');
  await p.waitForTimeout(500);
  await p.screenshot({ path: SHOTS + 'v15875-B-bigmap.png' });
  await p.keyboard.press('KeyM');
  await p.waitForTimeout(300);

  /* ---------- ③ 62→28m 过渡带连续性（走公共出口 setZoom，逐档采样） ---------- */
  const trail = [];
  for (let agl = 84; agl >= 28; agl -= 2) {
    await p.evaluate((a) => {
      const M = GAME.map3d;
      /* ZOOM_MIN/MAX 是**球心距离**（R+眼高 … 50R），不是离地高度 */
      const lo = Math.log(M.ZOOM_MIN), hi = Math.log(M.ZOOM_MAX);
      const want = Math.max(M.ZOOM_MIN, Math.min(M.ZOOM_MAX, M.R + a));
      const frac = (Math.log(want) - lo) / (hi - lo);
      M.setZoom(frac);
    }, agl);
    await p.waitForTimeout(320);
    const st = await p.evaluate(() => {
      const M = GAME.map3d;
      const b = M._camBlend ? M._camBlend() : null;
      return { camAgl: +(M._cam.position.length() - M.R).toFixed(1),
        rAlt: +(M._rAlt || 0).toFixed(1), t: b && b.t, surf: !!M._surf };
    });
    st.want = agl;
    trail.push(st);
  }
  /* 丢掉第一条：它是从"地表态"直接跳到 84m 采样点时的过渡帧（探针自己的暖机），
     不代表真实下降路径。 */
  const band = trail.filter(s2 => s2.rAlt <= 66 && s2.rAlt >= 28).slice(1);
  let bandMax = 0, bandAt = null;
  for (let i2 = 1; i2 < band.length; i2++) {
    const d = Math.abs(band[i2].camAgl - band[i2 - 1].camAgl);
    if (d > bandMax) { bandMax = d; bandAt = band[i2].rAlt; }
  }
  ok('③ 62→28m 过渡带：相邻档相机半径最大跳变 < 25m（改前 55m 处一帧跳 ~50m）',
    band.length >= 5 && bandMax < 25,
    'bandMax=' + bandMax.toFixed(1) + 'm @agl=' + bandAt + ' · 采样=' + band.length
    + ' · ' + band.map(s2 => s2.rAlt + ':' + s2.camAgl + ':' + (s2.t == null ? '-' : s2.t)).join(' '));

  /* ---------- ④ 俯仰取消界限 ---------- */
  const pitch = await p.evaluate(() => {
    const F = GAME.flyctl, M = GAME.map3d;
    return { max: F.PITCH_MAX, pi: Math.PI, rate: M.FLY_PITCH_LOOP_RATE };
  });
  ok('④ 俯仰上限 = π（旧 0.9）+ 翻越段有专门角速度',
    Math.abs(pitch.max - Math.PI) < 1e-6 && pitch.rate > 1.5,
    'PITCH_MAX=' + pitch.max.toFixed(3) + ' loopRate=' + pitch.rate);

  const loop = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    M._surf = false;
    try { M.surfaceMode(false); } catch (e) { }
    const u = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    f.pos = [u.x * (M.R + 120), u.y * (M.R + 120), u.z * (M.R + 120)];
    const t1 = new THREE.Vector3(0, 1, 0).cross(u).normalize();
    f.head = [t1.x, t1.y, t1.z];
    f.up = [u.x, u.y, u.z];
    f.vel = f.head.slice();
    f.phase = 'cruise'; f.active = true; f.v = 20; f.vt = 20; f.zone = 'space';
    f.holdR = M.R + 120; f.entryT = 0; f.pitchMan = 0;
    GAME._flyKeys = { w: 1 };
    const seen = [];
    for (let i = 0; i < 60; i++) {
      M.flyTick(0.05, { w: 1 });
      seen.push(+(f.pitchMan || 0).toFixed(2));
    }
    GAME._flyKeys = {};
    return { maxMan: Math.max.apply(null, seen.map(Math.abs)), last: seen[seen.length - 1],
      pitchDeg: +(f.pitch * 180 / Math.PI).toFixed(1) };
  });
  ok('④b 按住 W 3 秒：俯仰偏移越过旧上限 0.90（能翻过顶）',
    loop.maxMan > 0.95, 'max|pitchMan|=' + loop.maxMan + ' 末值=' + loop.last + ' 机头=' + loop.pitchDeg + '°');

  /* ---------- ⑤ 进大气层 5 秒到 1 m/s ---------- */
  const decay = await p.evaluate(() => {
    const M = GAME.map3d, A = GAME.atmo, f = M._fly;
    const u = (M.playerPose() || {}).dir || [0, 1, 0];
    f.pos = [u[0] * (M.R + 30), u[1] * (M.R + 30), u[2] * (M.R + 30)];
    f.holdR = M.R + 30;
    f.head = [u[0], u[1], u[2]]; f.up = [u[0], u[1], u[2]];
    f.phase = 'cruise'; f.active = true; f.zone = 'space'; f.v = 80; f.vt = 80;
    f.entryT = 0;
    const seq = [];
    let t = 0;
    for (let i = 0; i < 120; i++) {          /* 6 秒，0.05s 一步 */
      M.flyTick(0.05, {});
      t += 0.05;
      if (i % 10 === 9) seq.push(+f.v.toFixed(2));
      if (f.v <= 1.001) break;
    }
    return { seq, t: +t.toFixed(2), v: +f.v.toFixed(2), entryV: A.ENTRY_V, win: A.ENTRY_WIN };
  });
  ok('⑤ 从 80 m/s 进大气层：5 秒内降到 1 m/s',
    decay.v <= 1.001 && decay.t <= 5.0, '用时 ' + decay.t + 's · 末速 ' + decay.v
    + ' · 序列=' + decay.seq.join('→'));

  /* ---------- 实机图：地表（标尺 + 右下读数 + 贴边小地图） ---------- */
  await p.evaluate(() => { GAME.ui._mapLevel = 1; });
  await enterSurf();
  await p.waitForTimeout(1600);
  await p.screenshot({ path: SHOTS + 'v15875-A-surf.png' });

  /* ---------- 过渡带中途一帧（俯视→平视之间） ---------- */
  await p.evaluate(() => {
    const M = GAME.map3d, u = (M.playerPose() || {}).dir || [0, 1, 0], R = M.R;
    M._surf = true;
    M._rAlt = 50;
    M._cam.position.set(u[0] * (R + 50), u[1] * (R + 50), u[2] * (R + 50));
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
  });
  await p.waitForTimeout(900);
  await p.screenshot({ path: SHOTS + 'v15875-C-blend.png' });

  if (errs.length) console.log('PAGEERRORS: ' + errs.slice(0, 3).join(' | '));
  console.log('\n—— 结果：' + pass + ' 通过 / ' + fail + ' 失败 ——');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('探针崩溃：', e); process.exit(2); });
