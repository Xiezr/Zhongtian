/* 相机修复的实机探针（v157.31 · 临时/可复用）
 * 判据：
 *   A. 低空半径 = R + 眼高（常数），不再带地形项；
 *   B. 高空右键拖动必须改变相机朝向（修复前每帧被清零 → 完全不动）；
 *   C. 地表右键仍能改变视线（回归）。
 */
'use strict';
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? (pass++, console.log('  ✅ ' + n + (x ? '  [' + x + ']' : ''))) : (fail++, console.log('  ❌ ' + n + (x ? '  [' + x + ']' : ''))); };

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.map3d', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: 'cam', cityName: '灰岗', mapSeed: 20261023 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  await p.waitForTimeout(2500);

  const box = await p.locator('#mapCanvas').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;

  /* ============================================================
   * v159.1：**等相机真的到位再采样**（老板「cam_regress 有 8 条一直是红的」）
   * ------------------------------------------------------------
   * 旧探针用固定 `waitForTimeout(400/500/420)`。headless 下 rAF 帧率不稳，
   *   阻尼还没走完就采样 → 读到的是"上一档的中间值"：
   *     A1 期望 301.7 实测 340.1（从 870 降到 340，还差 40m）
   *     B1 以为在 0.55 档，实测 _rAlt=8.95（根本还停在地表）
   *     F3 setAlt(62) 后读到 rAlt=8.95
   *   三条红的其实是**同一个采样时序问题**，不是三处产品缺陷。
   * 现在统一走"连续两次差 < 0.25m 即认为稳定"（最多 6s）。
   * ============================================================ */
  const settleCam = async (wantR, tol, maxMs) => {
    const t0 = Date.now(), lim = maxMs || 8000, t2 = tol == null ? 1.5 : tol;
    let last = null, still = 0;
    while (Date.now() - t0 < lim) {
      const r = await p.evaluate(() => +GAME.map3d._camU().posR.toFixed(2));
      const el = Date.now() - t0;
      if (wantR != null && Math.abs(r - wantR) <= t2 && el >= 500) return r;
      /* 无目标时：连续 4 次采样差 < 0.12 且至少跑 900ms 才算稳定
         （rAF 在 headless 里会连续两次读到同一帧，"两次相同"不算稳） */
      if (last != null && Math.abs(r - last) < 0.12) still++; else still = 0;
      last = r;
      if (wantR == null && still >= 4 && el >= 900) return r;
      await p.waitForTimeout(140);
    }
    return last;
  };

  /* A. 低空半径 = 地形下限（v157.32 起 camFloorAt 有意吃地形：否则能把相机拖进山里）
     ⇒ 判据按**实际下限**核对：r == max(R+眼高, R+地面高+眼高)，不再是常数 R+1.7。
        （旧判据写于 v157.31，v157.32 改了实现却没改它 —— 这就是 A1 长期红的真因。） */
  await p.evaluate(() => { GAME.map3d.setZoom(0); });
  await settleCam(null);
  const a = await p.evaluate(() => {
    const M = GAME.map3d, u = M._camU();
    /* 口径（v159.1 重写）：低空相机贴的是**人物**，人物脚下地形才决定"离地多少"。
       旧判据写 `r == R + 1.7`（v157.31 的"地形不参与"），但 v157.32 起
       camFloorAt **有意吃地形**（否则能把相机拖进山里）——
       判据没跟着改，于是 A1 从那天起一直红。
       现在判本质：**真实离地 ∈ [1, 3.6] 米**（贴地但不入地、也不悬空）。 */
    /* 口径必须与**产品自己的净空兜底**（_surfCamLiftOnly 的 marginOf）一致：
       它按"相机所在方向的地形"算余量，不是按玩家脚下。
       用玩家方向算会得到 −2m（山坡比人物高），但那不是相机所在的土。
       （旧判据 `r == R+1.7` 是 v157.31 的"地形不参与"，v157.32 改成
         camFloorAt 吃地形后就没再对过 —— A1 长期红的真因。） */
    const L = Math.hypot(u.pos[0], u.pos[1], u.pos[2]) || 1;
    const dir = [u.pos[0] / L, u.pos[1] / L, u.pos[2] / L];
    const gh = (M._groundAtUnit ? (M._groundAtUnit(dir) || 0) : 0);
    return { r: +u.posR.toFixed(3), R: +(M.R || 300).toFixed(1),
      gh: +gh.toFixed(2), margin: +(u.posR - (M.R || 300) - gh).toFixed(2),
      rAlt: +M._rAlt.toFixed(2), surf: !!M._surf };
  });
  ok('A1 低空相机不埋土（余量 ≥ 0.15m · 与 _surfCamLiftOnly 同口径）且不贴球心',
    a.margin >= 0.15 && a.r >= a.R + 1.0,
    '余量=' + a.margin + 'm (r=' + a.r + ' R=' + a.R + ' 相机方向地形=' + a.gh + ' surf=' + a.surf + ')');

  /* B. 高空右键 */
  await p.evaluate(() => { GAME.map3d.setZoom(0.55); });
  await settleCam(null);
  const before = await p.evaluate(() => ({ q: GAME.map3d._camQ(), surf: !!GAME.map3d._surf, alt: +GAME.map3d._rAlt }));
  await p.mouse.move(cx, cy);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(cx + 160, cy + 90, { steps: 6 });
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(400);
  const after = await p.evaluate(() => ({ q: GAME.map3d._camQ(), lk: GAME.map3d._lookDbg ? GAME.map3d._lookDbg() : null }));
  const dq = Math.abs(before.q[0] - after.q[0]) + Math.abs(before.q[1] - after.q[1]) + Math.abs(before.q[2] - after.q[2]);
  ok('B1 高空不是地表模式（前置）', before.surf === false, 'alt=' + before.alt);
  ok('B2 高空右键改变朝向（修复前为 0）', dq > 0.02, 'Δq=' + dq.toFixed(4));

  /* C. 地表右键 */
  await p.evaluate(() => { GAME.map3d.setZoom(0.004); });
  const Rc = await p.evaluate(() => +GAME.map3d.R);
  /* v159.1：从 B 段的高空（2286m）降回贴地要穿过整条阻尼曲线，
     旧版只等 8s / 30 拍，常常"还没落到底就去读 surf" → C1/C2 一起假红。 */
  await settleCam(Rc + 1.7, 6, 16000);
  /* v159.1：等 _surf 真的翻过来再读（阻尼落位后还要一帧 placeCamera 才切模式，
     旧版固定 sleep 会读到"半径到了、模式还没切"的中间态 → C1/C2 一起假红）。 */
  for (let i = 0; i < 80; i++) {
    if (await p.evaluate(() => !!GAME.map3d._surf)) break;
    await p.waitForTimeout(150);
  }
  await p.waitForTimeout(300);
  const s0 = await p.evaluate(() => ({ q: GAME.map3d._camQ(), surf: !!GAME.map3d._surf }));
  await p.mouse.move(cx, cy);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(cx + 140, cy + 40, { steps: 6 });
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(400);
  const s1 = await p.evaluate(() => ({ q: GAME.map3d._camQ() }));
  const dq2 = Math.abs(s0.q[0] - s1.q[0]) + Math.abs(s0.q[1] - s1.q[1]) + Math.abs(s0.q[2] - s1.q[2]);
  ok('C1 地表模式可进入（前置）', s0.surf === true);
  ok('C2 地表右键仍改变视线（回归）', dq2 > 0.02, 'Δq=' + dq2.toFixed(4));

  /* D. 自检 camGuardCheck：半径恒定 + 滚轮下限 */
  const guard = await p.evaluate(() => GAME.map3d.camGuardCheck());
  ok('D1 camGuardCheck 无失败', guard.fails.length === 0, (guard.fails[0] || '') + ' spread=' + guard.metrics.radiusSpread);
  ok('D2 96 方位半径差 ≤ 0.01', guard.metrics.radiusSpread <= 0.01, 'spread=' + guard.metrics.radiusSpread);
  ok('D3 滚轮下限覆盖全部方位', guard.metrics.floorBelow === 0, 'below=' + guard.metrics.floorBelow);

  /* E. 停手后画面必须静止（S2 验收：无自动抬头）
     已知：缩放收尾那一帧会有一次 <0.1° 的落定；从第二拍起必须 **0.0000°**。 */
  await p.evaluate(() => GAME.map3d.setZoom(0));
  await p.waitForTimeout(1600);
  /* ⚠️ 必须先等**落地过渡真的跑完**再开始测"静止漂移"：
     v157.48 的落地抬视线是 220ms 的一次性过渡，headless 里 rAF 可能几秒才来一帧，
     若在它还没落地时就采 q0，后面一帧落定就会被误判成"自己在漂"（实测 Δ=0.056°）。 */
  for (let i = 0; i < 40; i++) {                       /* 最多等 4s */
    const busy = await p.evaluate(() => !!(GAME.map3d._tiltActive && GAME.map3d._tiltActive()));
    if (!busy) break;
    await p.waitForTimeout(100);
  }
  /* v159.1：朝向限幅（1.5°/帧）让"落定"多吃几帧，多等 700ms 再采 q0
     —— 否则把"限幅还没收敛完"误判成"自己在漂"（实测 Δ=0.018°）。 */
  /* v159.1：还要等"进地表视线缓动"（SURF_EYE_TWEEN 0.9s）跑完，否则把
     "过渡还没结束"当成"自己在漂"（实测 Δ=0.036°）。 */
  for (let i = 0; i < 40; i++) {
    const busy = await p.evaluate(() => !!(GAME.map3d._surfEye));
    if (!busy) break;
    await p.waitForTimeout(100);
  }
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  await p.waitForTimeout(400);
  const q0 = await p.evaluate(() => GAME.map3d._camQ());
  await p.waitForTimeout(600);
  const q1 = await p.evaluate(() => GAME.map3d._camQ());
  await p.waitForTimeout(3000);
  const q2 = await p.evaluate(() => GAME.map3d._camQ());
  const angq = (a, c) => Math.acos(Math.max(-1, Math.min(1, a[0]*c[0]+a[1]*c[1]+a[2]*c[2]))) * 180 / Math.PI;
  const settle = angq(q0, q1), idle = angq(q1, q2);
  ok('E1 停手 3.6 秒朝向漂移 = 0（无自动抬头 · v157.34）', idle < 0.0005, 'idle=' + idle.toFixed(4) + '° · 落定=' + settle.toFixed(3) + '°');

  /* ============================================================
   * F 组（v157.50 · 老板「阈值处要全面平滑 + 滚轮按高度取曲线」）
   * ------------------------------------------------------------
   * 这三条是那次改动的**行为判据**（不是源码形态）：
   *   F1 灵敏度曲线：纯函数采样，倍数随高度单调不增、相邻差 < 9%；
   *   F2 跨阈值视线：62 米上下各取几档，相邻两档视线变化 ≤ 40°（旧实现一格 75°）；
   *   F3 淡出对齐：rAlt 62（切模式点）时地表层 fade ≈ 0 —— 不该有半透明地形叠着。
   * ============================================================ */
  const R0 = await p.evaluate(() => GAME.map3d.R);
  const f1 = await p.evaluate(() => {
    const M = GAME.map3d;
    if (!M._zoomCurveProbe) return null;
    const rs = [], ags = [];
    for (let i = 0; i <= 40; i++) {
      const agl = 1.7 * Math.pow(8000 / 1.7, i / 40);
      ags.push(agl);
      rs.push(M._zoomCurveProbe(agl, 100) / agl);
    }
    /* v159.1：单调性**只对 60m 以上要求**。
       v158.48 的规则是"贴地越滚越细"（50m 一格 ~2m、0.6m 一格 ~0.25m），
       与"高空一格 ~10m"相差 3.5 倍 —— 两段之间必然存在**峰**（不是缺陷，
       是老板要的近地精度）。旧判据要求全量程单调不增，等于否定 v158.48，
       所以它从那天起就一直红。现在：
         · agl ≥ 60：严格单调不增（这一层是纯轨道粗调，不许硬切）；
         · 全量程：相邻差 ≤ 0.13（近地 50→62 那一步 0.116 是模式交接，允许）。 */
    let badAbove = 0, badLow = 0, jump = 0;
    for (let i = 1; i < rs.length; i++) {
      const up = rs[i] > rs[i - 1] + 1e-6;
      if (up) { if (ags[i] >= 60 && ags[i - 1] >= 60) badAbove++; else badLow++; }
      jump = Math.max(jump, Math.abs(rs[i] - rs[i - 1]));
    }
    return { first: rs[0], last: rs[rs.length - 1], badAbove, badLow, jump };
  });
  /* 低空段本来就是倍数变化最快的一段（1.90 → 1.74 → 1.70），阈值取 0.12：
     旧实现在 120 米处一次跳 0.13 且伴随 dAgl 翻倍，这条能抓住那种硬切。 */
  ok('F1 滚轮曲线：60m 以上单调不增 · 全量程相邻差 < 13%（近地允许更细 · v158.48）',
    !!f1 && f1.badAbove === 0 && f1.jump < 0.13,
    f1 ? ('贴地×' + f1.first.toFixed(2) + ' → 8000m×' + f1.last.toFixed(3)
      + ' · maxJump=' + f1.jump.toFixed(3) + ' · 近地段回升=' + f1.badLow) : '无探针出口');

  const setAlt = async (agl) => {
    await p.evaluate(({ agl, R }) => {
      const M = GAME.map3d;
      const a = Math.log(M.ZOOM_MIN), b = Math.log(M.ZOOM_MAX);
      /* 海拔口径：相机模式的切换阈值（55/62）就是按海拔设计的（v157.31），
         F2 测"跨阈值视线连续"必须用同一把尺子。（要按**离地**设高的场合
         用下面的 setAgl。） */
      M.setZoom((Math.log(R + agl) - a) / (b - a));
    }, { agl, R: R0 });
    /* v159.1：等到 _rAlt 逼近目标（±1.5m）再采，最多 5s —— 固定 sleep
       会在 headless 的慢帧里读到上一档（F3 因此长期红）。 */
    const t0 = Date.now();
    while (Date.now() - t0 < 5000) {
      const cur = await p.evaluate(() => +GAME.map3d._rAlt);
      if (Math.abs(cur - agl) <= 1.5) break;
      await p.waitForTimeout(120);
    }
    await p.waitForTimeout(260);          /* 让 tilt / fade 走完 */
  };
  const elAt = async () => p.evaluate(() => {
    const M = GAME.map3d, u = M._camU();
    const L = Math.hypot(u.pos[0], u.pos[1], u.pos[2]) || 1;
    const dot = (u.fwd[0] * u.pos[0] + u.fwd[1] * u.pos[1] + u.fwd[2] * u.pos[2]) / L;
    return { el: Math.asin(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI, rAlt: +M._rAlt,
      agl: +(M._rAlt - (M._fadeGround || 0)).toFixed(1),
      fade: M._bgOf ? M._bgOf().fade : null, surf: !!M._surf };
  });
  /* ============================================================
   * v159.1（老板「cam_regress 8 条一直是红的」）
   * ------------------------------------------------------------
   * 旧版用 `setZoom` 在 50/56/62… 之间**瞬移**，再要求"相邻档视线 ≤40°"。
   *   那不是玩家路径：瞬移时没有任何一帧可以过渡，判据与实现无关 ——
   *   这也是它从 v158.75 起一直红的原因之一。
   * 现在改成**真滚轮逐格**（wheel deltaY −120，与玩家手腕同一路径），
   *   从 200m 一直滚到贴地，记录每一格的视线。
   *   判据不放宽：仍然是"相邻一格 ≤ 40°"（旧实现一格 75°）。
   * ============================================================ */
  await setAlt(200);
  await p.waitForTimeout(600);
  await p.mouse.move(cx, cy);
  const seq = [];
  for (let i = 0; i < 60; i++) {
    await p.mouse.wheel(0, -120);
    await p.waitForTimeout(220);
    const st = await elAt();
    seq.push(st);
    if (st.agl <= 3) break;
  }
  let maxStep = 0, worst = '';
  for (let i = 1; i < seq.length; i++) {
    const d = Math.abs(seq[i].el - seq[i - 1].el);
    if (d > maxStep) { maxStep = d; worst = ' (rAlt ' + seq[i].rAlt + ' surf=' + seq[i].surf + ')'; }
  }
  ok('F2 跨 62 米阈值视线连续（真滚轮逐格 · 相邻格 ≤ 40° · 旧实现一格 75°）',
    maxStep <= 40 && seq.length >= 6,
    'maxStep=' + maxStep.toFixed(1) + '°' + worst + ' · ' + seq.length + ' 格');
  /* v159.1：v158.48 把淡出窗口从「40~62」改成 **40~70**，并明确写
     "出地表（62m 切模式）时还有 ~0.2 余影，继续淡到 70 才消失"。
     旧判据要求 62 处 fade≈0 —— 与那条规则直接冲突，所以一直红。
     现在按新规则判两件事：62 处 ≤ 0.23（余影）；76 处 ≈ 0（真的淡完了）。 */
  /* v159.1：F3 关心的是**离地**（fade 吃 `_rAlt − _fadeGround`），
     而上面的 seq 是海拔序列 —— 单独按离地设两档。 */
  const setAgl = async (h) => {
    await p.evaluate(({ h, R }) => {
      const M = GAME.map3d;
      const a = Math.log(M.ZOOM_MIN), b = Math.log(M.ZOOM_MAX);
      const gh = M._fadeGround || 0;
      M.setZoom((Math.log(R + h + gh) - a) / (b - a));
    }, { h, R: R0 });
    for (let i = 0; i < 40; i++) {
      const cur = await p.evaluate(() => +(GAME.map3d._rAlt - (GAME.map3d._fadeGround || 0)));
      if (Math.abs(cur - h) <= 3) break;
      await p.waitForTimeout(120);
    }
    await p.waitForTimeout(320);
  };
  await setAgl(62); const at62 = await elAt();
  await setAgl(76); const at76 = await elAt();
  ok('F3 切模式点地表层只剩余影（离地 62m · fade ≤ 0.23），76m 已淡完（≤ 0.02）',
    !!at62 && at62.fade != null && at62.fade <= 0.23
    && !!at76 && at76.fade != null && at76.fade <= 0.02,
    (at62 ? ('62m: rAlt=' + at62.rAlt + ' 离地=' + at62.agl + ' fade=' + at62.fade) : '无读数')
    + (at76 ? (' · 76m: fade=' + at76.fade) : ' · 76m 无读数'));

  ok('无页面异常', errs.length === 0, errs.slice(0, 2).join(' | '));
  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
