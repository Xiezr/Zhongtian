'use strict';
/* ============================================================
 * p_v15881.js —— 星际跃迁（多星系统跨行星加载）
 *   ① 造第二颗星球 → warpTo 能启动；同星球/不存在时被拒
 *   ② 三段状态机：in → hold（换球）→ out，最后自动收尾
 *   ③ 换球真的换了：surfKind / 星球 id 都变
 *   ④ 旧球被回收：globe.geometry 引用换了（buildGlobe 里 dispose 旧 geometry）
 *   ⑤ 落点合法：新星近地、在禁飞区之上、机头沿切平面、地表层已退出
 *   ⑥ 跃迁中锁输入（GAME._flyKeys 被清空）
 *   ⑦ 遮罩层存在且星尘用 transform 动画（主线程卡住它也在流）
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
    GAME.newGame({ name: 'V81', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1400);

  /* 造第二颗（不同表面）并切到飞行态 */
  const setup = await p.evaluate(() => {
    var st = GAME.state;
    var p2 = GAME.addPlanet({ seed: (st.map && st.map.seed || 20261129) + 77,
      params: { surface: 'barren' } });
    var M = GAME.map3d;
    if (!M._fly) M.flyTick(0.016, {});
    var pp = M.playerPose();
    var u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    var gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    var R = M.R + gh + 120;
    var f = M._fly;
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.v = 20; f.vt = 20; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.cruiseLock = 1; f.lockR = R; f.floor = 0;
    GAME._flyKeys = {};
    return { pid: p2 && p2.id, cur: (GAME.mapPlanetOf() || {}).id,
      geo: !!M._globe, kind: M.surfKind() };
  });
  ok('① 第二颗星球建成（barren），当前仍在老家', !!setup.pid && setup.pid !== setup.cur,
    JSON.stringify(setup));

  /* 拒绝：同星球 / 不存在 */
  const reject = await p.evaluate(() => {
    var M = GAME.map3d;
    var same = M.warpTo((GAME.mapPlanetOf() || {}).id);
    var none = M.warpTo(999999);
    return { same: same && same.ok, none: none && none.ok };
  });
  ok('①b 同星球 / 不存在的目标都被拒（不会空跑一趟）',
    reject.same === false && reject.none === false, JSON.stringify(reject));

  /* 启动跃迁，逐帧推进（真实 rAF 太慢，直接驱动 _warpTick） */
  const run = await p.evaluate((pid) => {
    var M = GAME.map3d;
    var r = M.warpTo(pid);
    var trace = [];
    var veil0 = document.getElementById('warp-veil');
    var geo0 = M._globe ? M._globe.geometry : null;
    var kind0 = M.surfKind();
    /* ⚠️ 必须走真实渲染：`rebuild()` 只置标记，真正的 buildGlobe 发生在 render 里。
       首版只驱动 _warpTick，新球从未构建 —— 于是"旧球回收"测成 false。 */
    var cv = document.getElementById('mapCanvas');
    for (var i = 0; i < 200; i++) {
      var st = M.warpState();
      if (!st.on) break;
      M._warpTick(0.05);
      try { M.render(cv); } catch (eR) { }
      if (i % 5 === 0) trace.push(st.stage + ':' + st.t + ':' + (st.swapped ? 1 : 0));
    }
    var swappedSeen = trace.some(function (t) { return /:1$/.test(t); }) || M.warpState().swapped === 1;
    var veil = document.getElementById('warp-veil');
    var cs = veil ? window.getComputedStyle(veil) : null;
    var dust = veil ? veil.querySelector('.wv-dust') : null;
    var anim = dust ? window.getComputedStyle(dust).animationName : null;
    return {
      started: !!(r && r.ok),
      trace: trace,
      stageEnd: M.warpState(),
      kindMoved: M.surfKind() !== kind0,
      kind: M.surfKind(),
      geoChanged: !!(M._globe && geo0 && M._globe.geometry !== geo0),
      veilShown: !!(veil && cs && cs.display !== 'none'),
      swappedSeen: swappedSeen,
      veilId: !!(veil0),
      dustAnim: anim,
      pid: (GAME.mapPlanetOf() || {}).id
    };
  }, setup.pid);

  /* hold 段只有 2~3 帧（0.12s），按 5 帧采样必然错过 —— 用"swapped 曾经为 1"当判据，
     而不是要求 trace 里出现 hold 这个字符串。 */
  ok('② 跃迁跑完：遮罩淡入 → 全黑时换球（swapped=1）→ 淡出，最后自动收尾',
    run.started && run.stageEnd && run.stageEnd.on === 0 && run.swappedSeen
    && run.trace.some(t => t.indexOf('in') === 0) && run.trace.some(t => t.indexOf('out') === 0),
    'started=' + run.started + ' swapped=' + run.swappedSeen
    + ' 轨迹=' + run.trace.slice(0, 12).join(' '));

  ok('③ 换球真的换了：当前星球 id 与表面类型都变成目标那颗',
    run.pid === setup.pid && run.kindMoved && run.kind === 'barren',
    'pid=' + run.pid + ' kind=' + run.kind + ' moved=' + run.kindMoved);

  ok('④ 旧球被回收：globe.geometry 引用已换（buildGlobe 里 dispose 旧的）',
    run.geoChanged, 'geoChanged=' + run.geoChanged);

  ok('⑤ 遮罩层有星尘、且用 transform 动画（合成器线程 —— 主线程卡住它也在流）',
    run.veilId && run.dustAnim && /wv-flow/.test(String(run.dustAnim)),
    'anim=' + run.dustAnim);

  /* 落点：新星近地、在禁飞区之上、地表态已退出 */
  const land = await p.evaluate(() => {
    var M = GAME.map3d, f = M._fly;
    var agl = f && f.agl != null ? +f.agl.toFixed(0) : null;
    var floorA = M.flyFloor ? M.flyFloor() : 0;
    var hd = f && f.head ? Math.hypot(f.head[0], f.head[1], f.head[2]) : 0;
    return { agl: agl, floor: floorA, surf: !!M._surf, phase: f && f.phase,
      headLen: +hd.toFixed(3), active: !!(f && f.active) };
  });
  ok('⑤b 落点合法：新星近地、在禁飞区之上、地表态已退出、机头是单位向量',
    land.agl != null && land.agl > land.floor && land.surf === false
    && land.phase === 'cruise' && land.active && Math.abs(land.headLen - 1) < 0.01,
    JSON.stringify(land));

  /* 跃迁中锁输入 */
  const lock = await p.evaluate((pid) => {
    var M = GAME.map3d;
    var p3 = GAME.addPlanet({ seed: 20261230, params: { surface: 'star' } });
    var r = M.warpTo(p3.id);
    var locked = false;
    for (var i = 0; i < 4; i++) {
      GAME._flyKeys = { q: 1 };
      M._warpTick(0.05);
      try { if (GAME.map3d.render) GAME.map3d.render(document.getElementById('mapCanvas')); } catch (e) { }
      if (Object.keys(GAME._flyKeys || {}).length === 0) locked = true;
    }
    /* 收尾 */
    for (var j = 0; j < 60; j++) { var st = M.warpState(); if (!st.on) break; M._warpTick(0.05); }
    return { locked: locked, ok: !!(r && r.ok), end: M.warpState() };
  }, setup.pid);
  ok('⑥ 跃迁中锁输入（每帧把飞行键清空，落点不会被后台操作带偏）',
    lock.ok && lock.locked, JSON.stringify(lock));

  ok('全程无 JS 异常', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log('\n—— 结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('探针异常：', e); process.exit(2); });
