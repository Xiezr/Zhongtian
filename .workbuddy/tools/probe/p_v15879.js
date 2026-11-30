'use strict';
/* ============================================================
 * p_v15879.js —— v158.79 验收
 *   ① 禁飞区（每星球最低巡航离地）：五种表面取值 / 低空自动抬升 /
 *      航线只升不降 / 压杆豁免 / 起降豁免 / HUD 明说
 *   ② 视野"一圈暗影"：8bit 色阶带（banding）→ 水面片元加抖动
 * 判据读运行态（AGL / 球心距 / HUD 文本 / 材质源码里编译后的字符串）。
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
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'V79', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1400);

  /* 低空巡航态（离地 5m，速度 0）：这是"贴着地形飞"最容易触发下限的姿态 */
  const setup = (agl) => p.evaluate((a) => {
    const M = GAME.map3d;
    if (!M._fly) M.flyTick(0.016, {});
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    const f = M._fly;
    const pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + a;
    let tan = new THREE.Vector3(0, 1, 0).cross(u);
    if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R];
    f.holdR = R; f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
    f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.cruiseLock = 0; f.approach = 0; f.floorOn = 0;
    GAME._flyKeys = {};
    M.flyTick(0.016);
    return { R: M.R, agl: +(f.agl || 0).toFixed(1), floor: M.flyFloor() };
  }, agl);

  /* ---------- A 组：禁飞区 ---------- */

  /* A1 五种表面的 floor 取值（经验值域 25~60，且互不相同） */
  const a1 = await p.evaluate(() => {
    const S = GAME.surface;
    const out = {};
    ['terran', 'ocean', 'barren', 'star', 'float'].forEach((k) => {
      out[k] = (S.of(k) || {}).floor;
    });
    const vals = Object.keys(out).map(k => out[k]);
    return { vals: out, allNum: vals.every(v => typeof v === 'number' && v >= 25 && v <= 60),
      uniq: new Set(vals).size };
  });
  ok('A1 五种表面各自有禁飞下限（25~60m 经验值域内，且不是同一个数）',
    a1.allNum && a1.uniq >= 4, JSON.stringify(a1.vals));

  /* A2 低空 5m 巡航 → 3 秒内被抬到本星球 floor（±2m） */
  const s2 = await setup(5);
  const a2 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const seq = [];
    for (let i = 0; i < 60; i++) {
      GAME._flyKeys = {};
      M.flyTick(0.05);
      if (i % 10 === 0) seq.push(+(f.agl || 0).toFixed(1));
    }
    return { floor: M.flyFloor(), end: +(f.agl || 0).toFixed(1), seq: seq, floorOn: !!f.floorOn };
  });
  ok('A2 贴着地面巡航（5m）会被平滑抬到禁飞下限（3 秒内到位，不是瞬跳）',
    Math.abs(a2.end - a2.floor) <= 2 && a2.seq[0] < a2.floor - 5,
    'floor=' + a2.floor + ' 5m→' + a2.seq.join('→') + '→' + a2.end);

  /* A3 航线只升不降：把地形抬高 25m（不动机体半径），绝对半径不许往下掉 */
  const a3 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const r0 = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    /* 造一段"前方是高坡"：直接改 camFloorAt 的读数（地形高度来源之一） */
    const orig = M.camFloorAt;
    let out = null;
    try {
      M.camFloorAt = function () { return (orig ? (orig.apply(M, arguments) || 0) : 0) + 25; };
      for (let i = 0; i < 40; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
      const r1 = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
      out = { r0: +r0.toFixed(2), r1: +r1.toFixed(2), drop: +(r0 - r1).toFixed(2), agl: +(f.agl || 0).toFixed(1) };
    } finally { M.camFloorAt = orig; }
    return out;
  });
  ok('A3 地形抬高 25m 后机体半径不下降（只升不降 → 航线不被山坡带得起起落落）',
    a3.drop <= 0.5, JSON.stringify(a3));

  /* A4 玩家压杆可以降到下限以下（以玩家操作为主）
     ⚠️ 必须先把 floor 抬升跑稳定：A3 改过 camFloorAt（地形 +25m），恢复后
     AGL 会凭空多出 25m —— 首轮就是这样把"压杆"测成了"升高 25m"。 */
  await setup(5);
  await p.evaluate(() => {
    const M = GAME.map3d;
    for (let i = 0; i < 60; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
  });
  const a4 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const before = +(f.agl || 0).toFixed(1);
    /* ⚠️ 必须先有速度：近地高度按 `|v|·sin(俯仰)` 积分，v=0 时压杆不改高度
       （首轮就是这样把"压杆"测成了"纹丝不动"）。真玩家也是先飞起来再低头。 */
    f.v = 20; f.vt = 20;
    f.pitchMan = -0.6;                     /* 玩家低头 */
    for (let i = 0; i < 40; i++) { GAME._flyKeys = { s: 1 }; M.flyTick(0.05); }
    const after = +(f.agl || 0).toFixed(1);
    f.pitchMan = 0;
    return { before: before, after: after, floor: M.flyFloor() };
  });
  ok('A4 巡航中玩家主动压杆（低头）可以降到禁飞下限以下（豁免，不抢杆）',
    a4.after < a4.before - 3, JSON.stringify(a4));

  /* A5 降落相位不受限（老板「不影响降落的下限」）
     ⚠️ 先重新摆到 5m 再切 landing —— 否则测的是上一段的残余高度。 */
  await setup(5);
  const a5 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + 5;
    f.pos = [u.x * R, u.y * R, u.z * R];
    f.holdR = R; f.phase = 'landing'; f.v = 0; f.vt = 0;
    f.pitchMan = 0; f.cruiseLock = 0; f.floorOn = 0;
    for (let i = 0; i < 30; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
    return { agl: +(f.agl || 0).toFixed(1), floor: M.flyFloor(), floorOn: !!f.floorOn };
  });
  ok('A5 降落（phase=landing）时禁飞区不生效 —— 能贴到 0 落下来',
    a5.agl < 10 && !a5.floorOn, JSON.stringify(a5));

  /* A6 HUD 明说禁飞区（红-E4：读数不骗人） */
  const a6 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    f.phase = 'cruise'; f.floorOn = 0;
    const el = document.getElementById('fly-hud') || document.querySelector('#fly-hud');
    const txt = (el && el.innerText) || '';
    /* 面板可能没渲染，直接调一次渲染出口 */
    let t2 = txt;
    if (!t2) {
      try {
        if (GAME.ui && GAME.ui.renderFlyHud) { GAME.ui.renderFlyHud(); }
        const e2 = document.getElementById('fly-hud');
        t2 = (e2 && e2.innerText) || '';
      } catch (e) { }
    }
    return { txt: t2.slice(0, 200), has: /禁飞区/.test(t2), floor: M.flyFloor() };
  });
  ok('A6 飞行面板写明「禁飞区 · 最低离地 xx m」（玩家知道自己为什么压不下去）',
    a6.has && a6.txt.indexOf(String(Math.round(a6.floor))) >= 0, a6.txt.replace(/\n/g, ' / '));

  /* ---------- B 组：一圈暗影（8bit 色阶带） ---------- */
  const b1 = await p.evaluate(() => {
    const M = GAME.map3d;
    const mat = M._waterMat;
    if (!mat) return { err: 'no-water-mat' };
    const fs = String(mat.fragmentShader || '');
    /* 抖动是"量化前打散色阶"的唯一手段；这里认两处：哈希 + 1/255 量级偏移 */
    return {
      hasHash: fs.indexOf('43758.5453') >= 0 && fs.indexOf('24634.6345') >= 0,
      hasScale: fs.indexOf('/ 255.0') >= 0,
      len: fs.length
    };
  });
  ok('B1 水面片元在量化前加抖动（两路哈希 + 1/255 偏移）—— 8bit 色阶带被打散',
    !b1.err && b1.hasHash && b1.hasScale, JSON.stringify(b1));

  ok('全程无 JS 异常', errs.length === 0, errs.slice(0, 3).join(' | '));

  console.log('\n—— 结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('探针异常：', e); process.exit(2); });
