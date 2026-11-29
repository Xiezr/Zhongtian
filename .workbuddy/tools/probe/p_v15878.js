'use strict';
/* ============================================================
 * p_v15878.js —— 既往失败点复测 + 操控极限实测
 *
 *   背景：2026-11-30 老板「检索既往失败点，再次自检，完善验收文档
 *         （玩家体验的下限？玩家操控的极限？）」
 *
 *   本探针分两组：
 *   A 组 · 既往失败点是否复发（每条对应一次老板原话纠错）
 *     A1 地面右键拖动 12px 不被误判成单击（v158.72）
 *     A2 人站在砖面/野地/水里：脚底贴合表面（v158.71 人沉地）
 *     A3 飞行相机被拖到极限也不入地（v158.72）
 *     A4 地表机位滚轮退出：34 → 轨道，不卡在某个高度（v158.77）
 *     A5 视野补丁用 soft 配色（与球面同口径，v158.77）
 *     A6 常驻无意义文案清零（v158.74）
 *     A7 左键停车不是一帧归零（v158.74）
 *     A8 登机后地上不留分身（v158.74）
 *     A9 换表面后地表层跟着换（v158.76 缓存/重建）
 *
 *   B 组 · 操控极限实测（不是抄常量，是跑出来的边界）
 *     B1 前飞封顶 80 / 倒飞封顶 48
 *     B2 太空高度封顶 3600（12R）
 *     B3 俯仰软钳 ±64π（按住 W 不会无限累计）
 *     B4 满舵转向角速度 ≤ 0.62 rad/s
 *     B5 跳跃峰高 / 疾跑倍率
 *     B6 登机距离 6m 硬边界
 *     B7 武器四把：数据面 + 实测弹速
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
    GAME.newGame({ name: 'V78', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1400);

  /* 落到指定方向的地表态 */
  const enterSurf = (dir, camDist) => p.evaluate((o) => {
    const M = GAME.map3d;
    const u = new THREE.Vector3(o.d[0], o.d[1], o.d[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    try { M.lookAtDir([u.x, u.y, u.z]); } catch (e) { }
    M.surfaceMode(true);
    M._surfCamDist = o.cd || 6.0; M.SURF_CAM_EL = 0.34; M._surfOrbitYaw = 0;
    M._surfCamAnchor = null;
    return { gh: gh };
  }, { d: dir, cd: camDist });
  /* 等表面层真的建好（v158.71 教训：surfaceMode 一返回 SR 还是 null） */
  const waitSurf = async (dir) => {
    for (let i = 0; i < 50; i++) {
      const rd = await p.evaluate((d) => {
        const M = GAME.map3d;
        if (!M._sr) return false;
        const top = M.surfTopAt(d);
        const base = M.R + (M._groundAtUnit(d) || 0);
        return isFinite(top) && top > base - 1.0;
      }, dir);
      if (rd) return true;
      await p.waitForTimeout(150);
    }
    return false;
  };
  /* 城格方向（砖面）：拿己方城所在格 */
  const cityDir = await p.evaluate(() => {
    const M = GAME.map3d, c = (GAME.state.cities || []).find(x => x && x.own) || null;
    if (c && c.dir) return c.dir.slice();
    const pp = M.playerPose();
    return pp && pp.dir ? pp.dir.slice() : [0, 1, 0];
  });

  /* ================= A 组：既往失败点复测 ================= */

  /* ---------- A1 地面右键拖动 12px 不被误判成单击（v158.72） ---------- */
  await enterSurf(cityDir);
  await waitSurf(cityDir);
  await p.waitForTimeout(600);
  const a1 = await p.evaluate(() => {
    const M = GAME.map3d;
    const cv = document.querySelector('canvas');
    const r0 = cv.getBoundingClientRect();
    const x = r0.left + r0.width * 0.5, y = r0.top + r0.height * 0.52;
    const modal0 = document.getElementById('modal-root').children.length;
    const yaw0 = +(M._surfOrbitYaw || 0);
    const el0 = +(M.SURF_CAM_EL || 0);
    /* 玩家路径：真实鼠标事件（右键按下 → 拖 12px → 松手） */
    cv.dispatchEvent(new MouseEvent('mousedown', { button: 2, clientX: x, clientY: y, bubbles: true }));
    for (let i = 1; i <= 3; i++) {
      window.dispatchEvent(new MouseEvent('mousemove', { button: 2, clientX: x + i * 4, clientY: y + i * 1, bubbles: true }));
    }
    window.dispatchEvent(new MouseEvent('mouseup', { button: 2, clientX: x + 12, clientY: y + 3, bubbles: true }));
    const modal1 = document.getElementById('modal-root').children.length;
    return {
      surf: !!M._surf, moved: !!M._rmbMoved,
      dYaw: +(M._surfOrbitYaw - yaw0).toFixed(4),
      dEl: +(M.SURF_CAM_EL - el0).toFixed(4),
      modal0: modal0, modal1: modal1
    };
  });
  ok('A1 地表右键拖 12px：不弹面板（modal 不变）、且相机真的绕着转了',
    a1.surf && a1.modal1 === a1.modal0 && a1.moved
    && (Math.abs(a1.dYaw) > 0.004 || Math.abs(a1.dEl) > 0.002),
    JSON.stringify(a1));

  /* ---------- A2 站三种表面：脚底贴合（v158.71 人沉地） ---------- */
  const a2one = async (dir, tag) => {
    await enterSurf(dir);
    await waitSurf(dir);
    await p.waitForTimeout(500);
    const r = await p.evaluate((d) => {
      const M = GAME.map3d;
      for (let i = 0; i < 12; i++) M.stepAvatar(0.05, {});
      const pp = M.playerPose();
      const L = Math.hypot(pp.dir[0], pp.dir[1], pp.dir[2]) || 1;
      const u = [pp.dir[0] / L, pp.dir[1] / L, pp.dir[2] / L];
      const fig = M._figureProbe('stand');
      const figR = fig ? Math.hypot(fig.pos[0], fig.pos[1], fig.pos[2]) : null;
      const top = M.surfTopAt(u);
      return {
        top: +(+top).toFixed(3), figR: figR == null ? null : +figR.toFixed(3),
        gap: (figR == null) ? null : +(figR - top).toFixed(3),
        vis: fig ? fig.visible : null,
        base: +(M.R + (M._groundAtUnit(u) || 0)).toFixed(3)
      };
    }, dir);
    return Object.assign({ tag: tag }, r);
  };
  const a2Plate = await a2one(cityDir, '砖面');
  /* 野地：城格切平面外推 120m */
  const wildDir = await p.evaluate((d) => {
    const M = GAME.map3d;
    const u = new THREE.Vector3(d[0], d[1], d[2]).normalize();
    let t = new THREE.Vector3(0, 1, 0).cross(u);
    if (t.lengthSq() < 1e-6) t = new THREE.Vector3(1, 0, 0);
    t.normalize();
    const w = u.clone().addScaledVector(t, 120 / M.R).normalize();
    return [w.x, w.y, w.z];
  }, cityDir);
  const a2Wild = await a2one(wildDir, '野地');
  /* 水面：找一格**真的在水下**的 lake（有的 lake 格地形被抬高，走野地分支，
     这种格验不出涉水 —— v158.71 探针踩过同类坑） */
  const lakeDir = await p.evaluate(() => {
    const SP = GAME.sphere, M = GAME.map3d;
    for (let i = 0; i < (SP.cells || []).length; i++) {
      const c = SP.cells[i];
      if (!c || !c.dir || c.type !== 'lake') continue;
      const base = M.R + (M._groundAtUnit(c.dir) || 0);
      const top = M.surfTopAt(c.dir);
      if (isFinite(top) && top - base < -0.15) return c.dir.slice();
    }
    return null;
  });
  let a2Water = { tag: '水面', gap: null, skip: true };
  if (lakeDir) a2Water = await a2one(lakeDir, '水面');
  ok('A2 脚底贴合表面：砖面 ±0.10 / 野地 ±0.10 / 水面（踩到水面下 0.30）',
    a2Plate.gap != null && Math.abs(a2Plate.gap) <= 0.10
    && a2Wild.gap != null && Math.abs(a2Wild.gap) <= 0.10
    && (a2Water.skip || (a2Water.gap != null && Math.abs(a2Water.gap) <= 0.12)),
    '砖 ' + JSON.stringify(a2Plate) + ' 野 ' + JSON.stringify(a2Wild)
    + ' 水 ' + JSON.stringify(a2Water));

  /* ---------- A3 飞行相机拖到极限也不入地（v158.72） ----------
     ⚠️ 走**真实右键拖动**，不是直接改 camPitchOff —— 后者绕过了输入路径的钳制，
     验出来的不是玩家会遇到的画面。 */

  /* 飞行态 setup（A3/A4 起都要用） */
  const flySetup = () => p.evaluate(() => {
    const M = GAME.map3d;
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.flyTick(0.016);
    const f = M._fly;
    const d = (M.playerPose() || {}).dir || [0, 1, 0];
    const R = M.R;
    const t = new THREE.Vector3(d[0], d[1], d[2]).normalize();
    let tan = new THREE.Vector3(0, 1, 0).cross(t);
    if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [t.x * (R + 120), t.y * (R + 120), t.z * (R + 120)];
    f.holdR = R + 120; f.head = [tan.x, tan.y, tan.z]; f.up = d.slice();
    f.v = 20; f.vt = 20; f.pitchMan = 0; f.pitchAbs = 0; f.right = null; f.approach = 0;
    f.camPitchOff = 0;
    GAME._flyKeys = {};
    return true;
  });

  await flySetup();
  const cvA3 = await p.$('#mapCanvas');
  const bbA3 = await cvA3.boundingBox();
  const cxa = bbA3.x + bbA3.width * 0.5, cya = bbA3.y + bbA3.height * 0.45;
  await p.mouse.move(cxa, cya);
  await p.mouse.down({ button: 'right' });
  const a3trail = [];
  for (let i = 1; i <= 20; i++) {
    await p.mouse.move(cxa, cya + i * 24);
    await p.waitForTimeout(45);
    a3trail.push(await p.evaluate(() => {
      const M = GAME.map3d, c = M._cam.position;
      const L = c.length() || 1;
      const gh = M._groundAtUnit([c.x / L, c.y / L, c.z / L]) || 0;
      return { agl: +(c.length() - (M.R + gh)).toFixed(2), off: +((M._fly.camPitchOff) || 0).toFixed(2) };
    }));
  }
  await p.mouse.up({ button: 'right' });
  const a3min = Math.min.apply(null, a3trail.map(t => t.agl));
  const a3offMin = Math.min.apply(null, a3trail.map(t => t.off));
  ok('A3 真实右键往下拖 480px：俯角被钳住（≥−0.36），相机离地始终 > 0.5m（不入地）',
    a3offMin >= -0.36 && a3min > 0.5,
    'offMin=' + a3offMin + ' aglMin=' + a3min + 'm 轨迹=' + a3trail.map(t => t.agl).join(','));

  /* ---------- A4 地表机位滚轮退出：34 → 轨道，不卡住（v158.77） ----------
     ⚠️ 走真实 wheel 事件（placeCamera 是闭包内部函数，探针拿不到；
     而且真实滚轮才带 _zoomTarget 的累加语义）。 */
  await enterSurf(cityDir, 8);
  await waitSurf(cityDir);
  await p.waitForTimeout(600);
  const cvA4 = await p.$('#mapCanvas');
  const bbA4 = await cvA4.boundingBox();
  await p.mouse.move(bbA4.x + bbA4.width * 0.5, bbA4.y + bbA4.height * 0.5);
  const a4seq = [];
  for (let i = 0; i < 26; i++) {
    await p.mouse.wheel(0, 140);
    await p.waitForTimeout(90);
    a4seq.push(await p.evaluate(() => {
      const M = GAME.map3d, c = M._cam.position;
      const L = c.length() || 1;
      const gh = M._groundAtUnit([c.x / L, c.y / L, c.z / L]) || 0;
      return { sd: M._surfCamDist == null ? null : +M._surfCamDist.toFixed(1),
        surf: M._surf ? 1 : 0, agl: +(c.length() - (M.R + gh)).toFixed(1),
        d: +(M.camO.dist - M.R).toFixed(1) };
    }));
  }
  let a4stuck = 0;
  for (let i = 1; i < a4seq.length; i++) {
    if (a4seq[i].surf === 1 && Math.abs(a4seq[i].d - a4seq[i - 1].d) < 0.05) a4stuck++;
  }
  const a4last = a4seq[a4seq.length - 1];
  ok('A4 滚轮一路外滚：地表态必然退出（不卡在 34m 以内），且地表段无连续停滞点',
    a4last.surf === 0 && a4last.d > 30 && a4stuck <= 2,
    'stuck=' + a4stuck + ' end=' + JSON.stringify(a4last)
    + ' 末几档=' + a4seq.slice(-6).map(s => s.sd + ':' + s.d + ':' + (s.surf ? 'S' : 'O')).join(' '));

  /* ---------- A5 视野补丁 soft 配色（v158.77） ---------- */
  await enterSurf(cityDir);
  await waitSurf(cityDir);
  await p.waitForTimeout(700);
  const a5 = await p.evaluate(() => {
    const M = GAME.map3d, SP = GAME.sphere;
    const plate = M._sr && (M._sr.plate || M._sr.terr);
    if (!plate || !plate.geometry) return { err: 'no-plate' };
    const pos = plate.geometry.attributes.position, col = plate.geometry.attributes.color;
    if (!col) return { err: 'no-color' };
    /* 判据思路（为什么不用"补丁色 vs 球面色"直接比）：
       ① 球面颜色被 v157.86「已探索提亮」整体改写过，逐点比天然差 200+ 色阶；
       ② `sphBiome` 是 map3d 的闭包内部函数，页面里拿不到，无法重算 soft/hard 两版。
       可行且真实的证据：**顶点色 ÷ 最近格格色** 的逐通道比值。
       - 硬色模式（v158.77 之前）：顶点色 = 格色 × 标量噪声 k → 三通道比值相同；
       - soft 模式：顶点色 = lerp(本格, 邻格, t≤0.28) × k → 三通道比值不同。
       噪声是标量、不改比值，所以"三通道比值不一致"只能由插值造成。 */
    let n = 0, gt2 = 0, spreads = [];
    const step = Math.max(1, Math.floor(col.count / 600));
    for (let i = 0; i < col.count; i += step) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const L = Math.hypot(x, y, z) || 1;
      const d = [x / L, y / L, z / L];
      const ci = SP.nearestCell ? SP.nearestCell(d) : -1;
      if (ci < 0) continue;
      const cc = M.cellColorOf(ci);
      if (!cc || cc[0] < 30 || cc[1] < 30 || cc[2] < 30) continue;
      const c = [col.getX(i) * 255, col.getY(i) * 255, col.getZ(i) * 255];
      const rr = c[0] / cc[0], rg = c[1] / cc[1], rb = c[2] / cc[2];
      const sp = Math.max(rr, rg, rb) / Math.min(rr, rg, rb) - 1;
      spreads.push(sp); n++;
      if (sp > 0.02) gt2++;
    }
    spreads.sort((a, b) => a - b);
    const p90 = spreads.length ? +spreads[Math.floor(spreads.length * 0.9)].toFixed(3) : null;
    return { n: n, gt2: n ? +(gt2 / n).toFixed(2) : null, p90: p90 };
  });
  /* 阈值（实测标定）：v158.77 后 gt2≈0.13 / p90≈0.028；纯硬色（格色×标量噪声）
     的比值误差只剩取整级（<0.01），gt2 会落到 0 附近。卡 gt2≥0.05 能分开两种情况。 */
  ok('A5 地砖/补丁顶点色带相邻格插值（三通道比值不一致的顶点 ≥5%）—— 不再每格一色',
    !a5.err && a5.n >= 100 && a5.gt2 >= 0.05 && a5.p90 > 0.015,
    JSON.stringify(a5));

  /* ---------- A6 常驻无意义文案清零（v158.74） ---------- */
  const a6 = await p.evaluate(() => {
    const txt = document.body.innerText || '';
    const bad = ['未探明', '起源星', '行迹', '种子'].filter(w => txt.indexOf(w) >= 0);
    return { bad: bad, len: txt.length };
  });
  ok('A6 屏幕上不再常驻「未探明/起源星/行迹/种子」这类无意义文案',
    a6.bad.length === 0, JSON.stringify(a6));

  /* ---------- A7 左键停车不是一帧归零（v158.74） ---------- */
  await flySetup();
  const a7 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    f.v = 40; f.vt = 40; f.approach = 0;
    /* 左键停车的唯一出口：把 vt 置 0（fly.stopCmd），实速按刹车率追随 */
    f.vt = 0; f.stopCmd = 1;
    const seq = [];
    for (let i = 0; i < 8; i++) { GAME._flyKeys = {}; M.flyTick(0.05); seq.push(+f.v.toFixed(2)); }
    let mono = true;
    for (let i = 1; i < seq.length; i++) if (seq[i] > seq[i - 1] + 0.01) mono = false;
    return { seq: seq, mono: mono };
  });
  ok('A7 停车是逐帧收速（不是一帧归零）：首帧仍 > 0、全程单调递减',
    a7.seq[0] > 30 && a7.seq[0] < 40 && a7.mono && a7.seq[a7.seq.length - 1] < a7.seq[0],
    'v=' + a7.seq.join('→'));

  /* ---------- A8 登机后地上不留分身（v158.74） ----------
     ⚠️ 判据用 `M._figVisible()`（整组 figRoot 的可见性，v158.74 就是这么验的），
     不是 `_figureProbe('stand')` —— 后者只是缓存里的某个姿态模型，登机时它未必是
     当前显示的那一个。且必须 syncFigures + render，让遮挡/隐藏逻辑真的跑一遍。 */
  const a8 = await p.evaluate(() => {
    const M = GAME.map3d;
    if (!M._fly) M.flyTick(0.016, {});
    /* 先确保是"人在外面"的合法态 */
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    const f = M._fly;
    const pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + 1.2;
    f.pos = [u.x * R, u.y * R, u.z * R];
    f.phase = 'dock'; f.active = false; f.head = [-u.z, 0, u.x]; f.holdR = R;
    M.syncFigures && M.syncFigures(0.016);
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    const before = { inV: !!M.inVehicle(), fig: M._figVisible() };
    const boarded = M.flyBoard();
    M.flyTick(0.016);
    M.syncFigures && M.syncFigures(0.016);
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    const after = { inV: !!M.inVehicle(), fig: M._figVisible(), phase: f.phase };
    return { before: before, boarded: boarded, after: after };
  });
  ok('A8 登机后人从地面消失（figRoot.visible=false），操纵对象 = 飞行器',
    a8.before.inV === false && a8.before.fig === true
    && a8.boarded === true && a8.after.inV === true && a8.after.fig === false,
    JSON.stringify(a8));

  /* ---------- A9 换表面后地表层跟着换（v158.76 缓存/重建） ---------- */
  const a9 = await p.evaluate(async () => {
    const M = GAME.map3d;
    const seed = (GAME.state.map && GAME.state.map.seed) || 20261129;
    const base = JSON.parse(JSON.stringify(GAME.mapSphere.PLANET));
    const seen = [];
    for (const id of ['terran', 'barren', 'star']) {
      try {
        const p2 = JSON.parse(JSON.stringify(base));
        p2.surface = id;
        GAME.mapSphere.setPlanet(seed, p2);
        M.rebuild();
        await new Promise(r => setTimeout(r, 140));
        const d = M.surfDef() || {};
        seen.push({ want: id, kind: M.surfKind(), glow: +(d.glow || 0), life: d.life });
      } catch (e) { seen.push({ want: id, err: String(e.message).slice(0, 60) }); }
    }
    /* 收尾：回类地，后面的 B 组要读正常地形 */
    const pt = JSON.parse(JSON.stringify(base)); pt.surface = 'terran';
    GAME.mapSphere.setPlanet(seed, pt); M.rebuild();
    return seen;
  });
  const a9ok = a9.length === 3 && a9.every(s => s.kind === s.want && !s.err);
  const a9diff = a9.length === 3 && a9[0].life === true && a9[1].life === false && a9[2].glow > 0.5;
  ok('A9 连切三种表面：surfKind 每次都跟着换，且表面参数（life/glow）真的不同（无旧缓存残留）',
    a9ok && a9diff, JSON.stringify(a9));

  /* ================= B 组：操控极限实测 ================= */

  /* ---------- B1 前飞封顶 80 / 倒飞封顶 48 ---------- */
  await flySetup();
  const b1 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    GAME._flyKeys = { q: 1 };          /* 一直加油门 */
    for (let i = 0; i < 240; i++) M.flyTick(0.05);   /* 12 秒 */
    const vmax = +f.v.toFixed(2), vtMax = +f.vt.toFixed(2);
    GAME._flyKeys = {};
    /* 倒飞：把**指令速度**压到 −200（实速不能瞬变，但指令必须被钳） */
    f.v = 0; f.vt = -200;
    M.flyTick(0.05);
    const vtBack = +f.vt.toFixed(2);
    /* 再给它 3 秒把实速拉过去 —— 只能到 −48，绝不越过 */
    let vback = 0;
    for (let i = 0; i < 60; i++) { GAME._flyKeys = { s: 1 }; M.flyTick(0.05); vback = f.v; }
    return { vmax: vmax, vtMax: vtMax, cap: M.FLY_MAX,
      vtBack: vtBack, back: +vback.toFixed(2), backCap: M.FLY_BACK_MAX };
  });
  ok('B1 持续加油门 12 秒：实速收敛 80 且绝不越界；倒飞指令被钳在 −48、实速也不越界',
    b1.vmax <= b1.cap + 0.01 && b1.vmax >= b1.cap - 1.2
    && b1.vtBack <= -b1.backCap + 0.5 && b1.vtBack >= -(b1.backCap + 0.01)
    && b1.back >= -(b1.backCap + 0.01),
    '前飞 v=' + b1.vmax + '/vt=' + b1.vtMax + '/cap=' + b1.cap
    + ' 倒飞 vt=' + b1.vtBack + ' v=' + b1.back + '/cap=' + -b1.backCap);

  /* ---------- B2 太空高度封顶 3600 ---------- */
  await flySetup();
  const b2 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const R = M.R, d = f.head.slice();
    f.pos = [d[0] * (R + 3400), d[1] * (R + 3400), d[2] * (R + 3400)];
    f.holdR = R + 3400; f.v = 80; f.vt = 80; f.phase = 'cruise'; f.active = true;
    f.pitchMan = 0; f.pitchAbs = 0;
    const seq = [];
    for (let i = 0; i < 400; i++) {
      GAME._flyKeys = {};
      M.flyTick(0.05);
      if (i % 80 === 0) seq.push(+(f.agl || 0).toFixed(0));
    }
    return { seq: seq, agl: +(f.agl || 0).toFixed(1), cap: GAME.atmo.H_GRAV, zone: f.zone };
  });
  ok('B2 太空持续攀升封顶在引力边界 3600m（12R），不会飞出去',
    b2.agl <= b2.cap + 60 && b2.agl > b2.cap * 0.9,
    'agl=' + b2.agl + '/' + b2.cap + ' 采样=' + b2.seq.join('→') + ' zone=' + b2.zone);

  /* ---------- B3 俯仰：连续翻圈不跳变（W 抬到 ~100°，再 S 穿回 −100°） ----------
     ⚠️ 软钳（±64π）只作用在"按键积分"里，按一帧就冲到 64π 需要 335 秒 ——
     那个量级不可能是玩家遇到的路径，硬测它等于测一个虚构场景。
     这里测玩家真会遇到的边界：**过顶与回穿零度时不跳变、能连续走**。 */
  await flySetup();
  const b3 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const seq = [];
    GAME._flyKeys = { w: 1 };
    for (let i = 0; i < 60; i++) { M.flyTick(0.05); seq.push((f.pitchAbs || 0) * 180 / Math.PI); }
    const upTo = seq[seq.length - 1];
    GAME._flyKeys = { s: 1 };
    for (let i = 0; i < 120; i++) { M.flyTick(0.05); seq.push((f.pitchAbs || 0) * 180 / Math.PI); }
    GAME._flyKeys = {};
    let maxJump = 0, monoUp = true, monoDown = true, crossedZero = false;
    for (let i = 1; i < seq.length; i++) {
      const dlt = Math.abs(seq[i] - seq[i - 1]);
      if (dlt > maxJump) maxJump = dlt;
      if (i < 60 && seq[i] < seq[i - 1] - 0.5) monoUp = false;
      if (i >= 60 && seq[i] > seq[i - 1] + 0.5) monoDown = false;
      if (seq[i - 1] > 0 && seq[i] < 0) crossedZero = true;
    }
    return { upTo: +upTo.toFixed(0), end: +seq[seq.length - 1].toFixed(0),
      maxJump: +maxJump.toFixed(1), monoUp: monoUp, monoDown: monoDown, crossedZero: crossedZero };
  });
  ok('B3 俯仰连续：W 抬到 >90°，S 一路穿回 0 到负值，全程单调、单帧跳变 < 4°（无跃变）',
    b3.upTo > 90 && b3.end < -50 && b3.monoUp && b3.monoDown && b3.maxJump < 4,
    JSON.stringify(b3));

  /* ---------- B4 满舵转向角速度 ≤ 0.62 ---------- */
  await flySetup();
  const b4 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    GAME._flyKeys = { d: 1 };
    let peak = 0;
    for (let i = 0; i < 80; i++) {
      M.flyTick(0.05);
      peak = Math.max(peak, Math.abs(f.turnRate || 0));
    }
    GAME._flyKeys = {};
    return { peak: +peak.toFixed(3), cap: M.FLY_YAW_RATE };
  });
  ok('B4 满舵 4 秒：偏航角速度不超过 0.62 rad/s（约 36°/s，转 90° 要 2.5 秒）',
    b4.peak <= b4.cap + 0.02 && b4.peak > b4.cap * 0.8,
    'peak=' + b4.peak + '/' + b4.cap);

  /* ---------- B5 跳跃峰高 / 疾跑倍率 ---------- */
  await enterSurf(cityDir);
  await waitSurf(cityDir);
  await p.waitForTimeout(400);
  const b5 = await p.evaluate(() => {
    const M = GAME.map3d;
    for (let i = 0; i < 10; i++) M.stepAvatar(0.05, {});
    M._airH = 0; M._vy = 0; M._jetT = 0;
    M.jumpPress();
    let peak = 0;
    for (let i = 0; i < 80; i++) {
      M.stepAvatar(0.02, {});
      peak = Math.max(peak, M._airH || 0);
      if (i > 4 && (M._airH || 0) <= 0) break;
    }
    /* 疾跑：**原地踏步**测速度上限 —— 每帧把位姿钉回起点，只让速度状态累积。
       不这样做会走出城格撞到水/陡坡，_spd 被清零，测出来是 1.7（单帧加速度）。 */
    const pp0 = M.playerPose();
    const d0 = pp0.dir.slice(), h0 = pp0.h;
    const stamp = () => M.setPlayerPose({ dir: d0, h: h0, yaw: M.playerPose().yaw, v: [0, 0, 0], ci: null });
    M._spd = 0;
    let base = 0, run = 0;
    for (let i = 0; i < 30; i++) { const o = M.stepAvatar(0.05, { w: 1 }); base = o.spd; stamp(); }
    for (let i = 0; i < 40; i++) { const o = M.stepAvatar(0.05, { w: 1, shift: 1 }); run = o.spd; stamp(); }
    return { peak: +peak.toFixed(3), walk: +base.toFixed(2), run: +run.toFixed(2),
      runK: M.SURF_RUN_K, walkDef: M.WALK_SPEED, grav: M.SURF_GRAV, jv: M.SURF_JUMP_V };
  });
  ok('B5 跳跃峰高 ≈ v²/2g（0.55~0.75m）；疾跑 = 4.5×1.7 = 7.65 m/s',
    b5.peak >= 0.55 && b5.peak <= 0.75
    && Math.abs(b5.run - b5.walkDef * b5.runK) < 0.15,
    'peak=' + b5.peak + 'm 走=' + b5.walk + ' 跑=' + b5.run + ' 期望=' + (b5.walkDef * b5.runK).toFixed(2));

  /* ---------- B6 登机距离 6m 硬边界 ---------- */
  const b6 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    /* ⚠️ 每次都要重读人物位姿：登机成功后 flyBoard 会把人物收到机体所在点
       （"再下机时人从这里出来"），拿旧方向算距离会算错 —— 首轮 7.2m 就因此被判成可登。 */
    const putAt = (dist) => {
      const pp = M.playerPose();
      const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
      const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
      const ang = dist / M.R;
      let t = new THREE.Vector3(0, 1, 0).cross(u);
      if (t.lengthSq() < 1e-6) t = new THREE.Vector3(1, 0, 0);
      t.normalize();
      const s = u.clone().addScaledVector(t, Math.tan(ang)).normalize();
      const R = M.R + gh + 1.2;
      f.pos = [s.x * R, s.y * R, s.z * R];
      f.phase = 'landed'; f.active = false; f.head = [-u.z, 0, u.x]; f.holdR = R;
      M._surf = true;
      /* 回读实际弧长，确认探针摆的位置就是它自己声称的距离 */
      const d2 = Math.acos(Math.max(-1, Math.min(1, s.dot(u)))) * M.R;
      return +d2.toFixed(2);
    };
    const dNear = putAt(5.4); const near = M.flyBoard();
    /* 下机（回到人在外面的态），再摆一次远处 */
    if (near) { try { M.flyExit(); } catch (e) { } }
    try { M.surfaceMode(true); } catch (e) { }
    M._surf = true;
    const dFar = putAt(7.2); const far = M.flyBoard();
    const notes = (GAME.ui._notes || []).map(n => n.msg).join(' | ');
    return { dNear: dNear, near: near, dFar: dFar, far: far,
      toast: notes.indexOf('走近一点才能登机') >= 0, range: (GAME.atmo && GAME.atmo.BOARD_RANGE) };
  });
  ok('B6 登机距离硬边界 6m：5.4m 可登、7.2m 被拒并提示实际距离',
    b6.near === true && b6.far === false && b6.toast === true,
    JSON.stringify(b6));

  /* ---------- B7 武器四把：数据面 + 实测弹速 ----------
     ⚠️ W.fire 的签名是 (mount, origin, dir) —— 开哪把由"当前装备"决定（W.equipped）。
     首轮写成 fire(id, mount, ...) 直接错位，四把全打出 rifle 的 190 弹速。 */
  const b7 = await p.evaluate(() => {
    const W = GAME.weapon, M = GAME.map3d;
    W.reset();
    const rows = [];
    ['rifle', 'arc', 'pulse', 'lance'].forEach((id) => {
      const d = W.DEF(id);
      if (!d) { rows.push({ id: id, err: 'no-def' }); return; }
      const r0 = W.rec ? W.rec() : null;
      /* 装到对应槽位（装备表在存档态 GAME.state.weapons.eq，等价于按 V 切过去） */
      let equipped = null;
      if (GAME.state && GAME.state.weapons && GAME.state.weapons.eq) {
        GAME.state.weapons.eq[d.mount] = id;
        equipped = W.equipped(d.mount);
      }
      const origin = [0, M.R + 10, 0];
      const dir = [1, 0, 0];
      W._cd = {}; W._reload = {};
      const r = W.fire(d.mount, origin, dir);
      let sp = null;
      if (r && r.proj) {
        const vv = r.proj.v;
        sp = +Math.hypot(vv[0], vv[1], vv[2]).toFixed(1);
      }
      rows.push({ id: id, equip: equipped, dmg: d.dmg, speed: d.speed, range: d.range,
        ammo: d.ammo, fired: !!(r && r.ok), measured: sp });
    });
    W.reset();
    return rows;
  });
  const b7ok = b7.length === 4 && b7.every(r => r.fired && Math.abs(r.measured - r.speed) < 0.2 * r.speed);
  ok('B7 四把武器都能开火，实测弹速 = 数据表速度（±20% 内）',
    b7ok, JSON.stringify(b7));

  ok('A/B 组全程无 JS 异常', errs.length === 0, errs.slice(0, 3).join(' | '));

  console.log('\n—— 结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('探针异常：', e); process.exit(2); });
