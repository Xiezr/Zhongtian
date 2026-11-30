'use strict';
/* ============================================================
 * p_v15883.js —— 以史为鉴自检（v158.79~82 六处补漏）
 * ------------------------------------------------------------
 * 本轮不改功能，只补"历史六种死法"在这一批改动里留下的坑。
 * 每条都写成**反向守卫**：把旧 bug 的形状当失败条件。
 *
 * A1 跃迁落地：`_warpLand` 必须真被调用（旧版定义了从不调用 → 死代码）
 * A2 keepPose：只换球不搬人（AGL 保持、方向保持）
 * A3 读数一致：禁飞区抬升后 wantAgl / lockAgl / lockR 跟着抬（红-E4）
 * A4 太空带无脏读：fly.floor 必须归零
 * A5 野怪种子含星球：两颗不同 seed 的星球 → 野怪位置不同
 * A6 起飞也被兜：起飞完成切 cruise 后被抬到 floor 以上（老板原话）
 * B1 回归：跃迁三段仍跑完、旧球仍被回收
 * B2 回归：野怪四域仍齐、仍可打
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
    GAME.newGame({ name: 'V83', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1600);

  const cv = 'document.getElementById("mapCanvas")';
  /* 造一颗新星球 + 摆到低空 5m 巡航 */
  const setupPair = () => p.evaluate(() => {
    const M = GAME.map3d;
    if (!M._fly) M.flyTick(0.016, {});
    const st = GAME.state;
    let p2 = null;
    for (const x of (st.planets || [])) { if (x && x.id !== GAME.mapPlanetOf().id) { p2 = x; break; } }
    if (!p2) p2 = GAME.addPlanet({ seed: (st.map && st.map.seed || 20261129) + 77, params: { surface: 'barren' } });
    return { curId: GAME.mapPlanetOf().id, otherId: p2.id, otherSeed: p2.seed };
  });
  const pair = await setupPair();

  /* 把飞行器摆到 AGL=agl 的巡航态 */
  const putAt = (agl) => p.evaluate((a) => {
    const M = GAME.map3d;
    const pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + a;
    let tan = new THREE.Vector3(0, 1, 0).cross(u);
    if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    const f = M._fly;
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
    f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.cruiseLock = 0; f.lockR = null; f.lockAgl = null; f.approach = 0; f.floorOn = 0;
    GAME._flyKeys = {};
    return { u: [u.x, u.y, u.z], agl: a };
  }, agl);
  /* 走完整渲染（rebuild 只在 render 里真正发生） */
  const runWarp = (pid, opt) => p.evaluate(([id, o]) => {
    const M = GAME.map3d;
    const cvEl = document.getElementById('mapCanvas');
    const wr = M.warpTo(id, o || {});
    if (!wr.ok) return { started: false, msg: wr.msg };
    const trace = [];
    let swappedSeen = false;
    for (let i = 0; i < 300; i++) {
      const st = M.warpState();
      if (!st.on) break;
      M._warpTick(0.05);
      try { M.render(cvEl); } catch (e) { }
      if (st.swapped) swappedSeen = true;
      if (i % 6 === 0) trace.push(st.stage + ':' + st.t);
    }
    return { started: true, swappedSeen: swappedSeen, end: M.warpState(), trace: trace,
      landErr: M._w81Err || null };
  }, [pid, opt || {}]);

  /* ---------- A1 跃迁真的落地（旧版 _warpLand 是从不被调用的死代码） ---------- */
  await putAt(5);
  const beforeA1 = await p.evaluate(() => {
    const M = GAME.map3d;
    const pp = M.playerPose();
    return { dir: pp.dir.slice(), floor: M.flyFloor ? M.flyFloor() : 0 };
  });
  const w1 = await runWarp(pair.otherId);
  const a1 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const pp = M.playerPose();
    const gh = M._groundAtUnit(pp.dir) || 0;
    const rad = f.pos ? Math.hypot(f.pos[0], f.pos[1], f.pos[2]) : 0;
    const dirDot = f.pos ? (f.pos[0] * pp.dir[0] + f.pos[1] * pp.dir[1] + f.pos[2] * pp.dir[2]) / (rad || 1) : 0;
    return {
      pid: GAME.mapPlanetOf().id, surf: !!M._surf,
      agl: +(rad - (M.R + Math.max(0, gh))).toFixed(1),
      floor: M.flyFloor ? M.flyFloor() : 0,
      onRadial: +dirDot.toFixed(4), phase: f.phase,
      holdR: f.holdR == null ? null : +(f.holdR - rad).toFixed(2),
      pos: f.pos ? f.pos.map(v => +v.toFixed(1)) : null, pose: pp.dir.map(v => +v.toFixed(4))
    };
  });
  ok('A1 跃迁真的落地：换球后 AGL≈max(90,floor+45)、退出地表态、位姿在径向上（旧版 _warpLand 是死代码）',
    w1.started && a1.pid === pair.otherId && a1.surf === false && a1.phase === 'cruise'
    && Math.abs(a1.onRadial - 1) < 0.01
    && Math.abs(a1.agl - Math.max(90, a1.floor + 45)) <= 3
    && Math.abs(a1.holdR) <= 1.0,
    'pid=' + a1.pid + '/' + pair.otherId + ' agl=' + a1.agl + ' 期望=' + Math.max(90, a1.floor + 45)
    + ' floor=' + a1.floor + ' 径向对齐=' + a1.onRadial + ' holdR-|pos|=' + a1.holdR);

  /* ---------- A2 keepPose：只换球、不搬人 ---------- */
  await putAt(32);
  const beforeA2 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    /* ⚠️ 判据用 **AGL**，不是绝对坐标：keepPose 的语义是"人还在同样的离地高度"，
       换星球地形不同 → 绝对半径必然变（首轮拿绝对位移比，把 32.76m 的地形差
       当成了"人被搬走了"）。这正是"同一个量两套口径"的老毛病。 */
    return { agl: +(f.agl || 0).toFixed(1), pid: GAME.mapPlanetOf().id,
      dir: M.playerPose().dir.map(v => +v.toFixed(3)) };
  });
  const w2 = await runWarp(pair.curId, { keepPose: true });
  const a2 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    return { pid: GAME.mapPlanetOf().id, pos: f.pos.map(v => +v.toFixed(2)),
      agl: +(f.agl || 0).toFixed(1), floor: M.flyFloor ? M.flyFloor() : 0,
      dir: M.playerPose().dir.map(v => +v.toFixed(4)) };
  });
  const dA2 = Math.abs((a2.agl || 0) - beforeA2.agl);
  const dDir = Math.hypot(a2.dir[0] - beforeA2.dir[0], a2.dir[1] - beforeA2.dir[1], a2.dir[2] - beforeA2.dir[2]);
  /* 判据说明：keepPose 只负责"别把人搬走"= 离地高度保持。
     但换到一颗 floor 更高的星球时，禁飞区会照常兜底 —— 这是两条规则叠加，
     不能说成"keepPose 失效"。所以下限取 min(原 AGL, 新星 floor)。 */
  ok('A2 keepPose：只换球面、不搬人（AGL 保持或被新星禁飞区兜住）、方向不动',
    w2.started && a2.pid === pair.curId
    && a2.agl >= Math.min(beforeA2.agl, a2.floor) - 3 && dDir < 0.02,
    'pid ' + beforeA2.pid + '→' + a2.pid + ' AGL ' + beforeA2.agl + '→' + a2.agl
    + ' (floor ' + a2.floor + ') 方向差=' + dDir.toFixed(4));

  /* ---------- A3 禁飞区抬升后读数同步（红-E4） ---------- */
  await putAt(6);
  const a3 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    /* 先跑到"被抬升"的稳态 */
    for (let i = 0; i < 90; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
    const pp = M.playerPose();
    const gh = M._groundAtUnit(pp.dir) || 0;
    const rad = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const realAgl = rad - (M.R + Math.max(0, gh));
    /* HUD 读的三个量。⚠️ "实际高度"取 **f.agl**（代码内部口径 = holdR - terr），
       不要用探针自己算的（pos 与 holdR 之间还有 1.7m 追随滞后、地形还有平滑量），
       两套口径混比就是"同一个量两套来源"。 */
    return {
      real: +realAgl.toFixed(2), agl: +(f.agl || 0).toFixed(2),
      want: +(f.wantAgl || 0).toFixed(2),
      lockAgl: f.lockAgl == null ? null : +f.lockAgl.toFixed(2),
      lockR: f.lockR == null ? null : +(f.lockR - rad).toFixed(2),
      floor: M.flyFloor ? M.flyFloor() : 0, on: !!f.floorOn, hold: !!f.floorHold
    };
  });
  /* HUD 的"目标高度"必须 ≥ 实际高度 - 1m（不能出现"目标 6m 实际 40m"） */
  ok('A3 禁飞区抬升后 wantAgl / lockAgl 跟着抬（HUD 读数 = 实际离地，不踩 红-E4）',
    (a3.on || a3.hold) && a3.agl > a3.floor - 2 && a3.want >= a3.agl - 0.5
    && (a3.lockAgl == null || a3.lockAgl >= a3.agl - 0.5),
    JSON.stringify(a3));

  /* ---------- A4 太空带：floor 必须归零（无脏读） ---------- */
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    /* ⚠️ zone 是 tick 里按 `holdR - terr` 现算的（8788 行），手动设 f.zone 会被覆盖。
       要把飞行器真放到 >FLY_LOW_ZONE(60) 的绝对半径上，同时清掉定高锁
       —— 否则定高锁会把它拉回上一次的 lockR（首轮实测 agl 停在 40）。 */
    /* 分区阈值 = M.FLY_ZONE_H（实测 231m），不是 FLY_LOW_ZONE(60) —— 首轮按 60 设的
       200m 根本没出近地带。 */
    const _hz = (M.FLY_ZONE_H || 231);
    const R = M.R + _hz + 70;
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.cruiseLock = 0; f.lockR = null; f.lockAgl = null; f._vStill = 0;
    f.phase = 'cruise'; f.v = 0; f.vt = 0; f.pitchMan = 0; f.floorOn = 1;
    GAME._flyKeys = {};
    for (let i = 0; i < 8; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
  });
  const a4 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    return { zone: f.zone, floor: f.floor, on: !!f.floorOn, agl: +(f.agl || 0).toFixed(0) };
  });
  ok('A4 进入太空带后 fly.floor 归零（HUD/探针不再读到上一次近地的禁飞区值）',
    a4.zone === 'space' && a4.floor === 0 && a4.on === false,
    JSON.stringify(a4));

  /* ---------- A5 野怪种子含星球维度 ---------- */
  const a5 = await p.evaluate(([otherId, curId]) => {
    const M = GAME.map3d, MO = GAME.mobs;
    const posOf = () => MO.list().map(m => m.dir.map(v => +v.toFixed(3)).join(',')).join('|');
    /* ⚠️ 读布局必须在 rebuild 之后**立即**读，不能先 render ——
       render 内部现在会跑 `_mobTick`（每帧游荡），跑 30 帧后野怪早挪位了，
       会把"确定性"误判成 false（首轮就是这样翻红的）。
       rebuild 里的 `mobs.reset` 是同步的，所以此刻的 dir 就是"刚生成的初始布局"。 */
    M.rebuild();
    const curSeed = M.mobSeed ? M.mobSeed() : null;
    const curPos = posOf();
    /* 切到另一颗（直接 setMapPlanet，绕开跃迁动画，只看种子） */
    GAME.setMapPlanet(otherId);
    M.rebuild();
    const othSeed = M.mobSeed ? M.mobSeed() : null;
    const othPos = posOf();
    /* 切回来，必须与第一次完全一致（确定性） */
    GAME.setMapPlanet(curId);
    M.rebuild();
    const curPos2 = posOf();
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    return { curSeed: curSeed, othSeed: othSeed, sameLayout: curPos === othPos,
      deterministic: curPos === curPos2, n: MO.list().length };
  }, [pair.otherId, pair.curId]);
  ok('A5 野怪种子含星球维度：两颗星球布局不同，切回来仍一致（旧版用 state.map.seed → 每颗球一样）',
    a5.curSeed !== a5.othSeed && a5.sameLayout === false && a5.deterministic === true && a5.n >= 4,
    'curSeed=' + a5.curSeed + ' othSeed=' + a5.othSeed + ' 同布局=' + a5.sameLayout
    + ' 确定性=' + a5.deterministic + ' n=' + a5.n);

  /* ---------- A6 起飞也被兜底（老板「在地面起飞…最低不能低于这个高度」） ---------- */
  await putAt(0);
  const a6 = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    /* 走真实起飞程序：回到 landed 再 flyLaunch */
    f.phase = 'landed'; f.active = false; f.v = 0; f.vt = 0; f.pitchMan = 0;
    let launched = false;
    try { launched = !!M.flyLaunch({ dry: true }); } catch (e) { launched = false; }
    if (!launched) { try { M.flyLaunch(); launched = true; } catch (e2) { } }
    const seq = [];
    for (let i = 0; i < 160; i++) {
      GAME._flyKeys = {};
      M.flyTick(0.05);
      if (i % 20 === 0) seq.push({ ph: f.phase, agl: +(f.agl || 0).toFixed(1) });
    }
    const pp = M.playerPose();
    const gh = M._groundAtUnit(pp.dir) || 0;
    const rad = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    return { launched: launched, phase: f.phase, floor: M.flyFloor ? M.flyFloor() : 0,
      agl: +(rad - (M.R + Math.max(0, gh))).toFixed(1), seq: seq };
  });
  ok('A6 起飞后（切回 cruise）被抬到禁飞区以上 —— 老板「起飞…最低不能低于这个高度」',
    a6.floor > 0 && a6.phase === 'cruise' && a6.agl >= a6.floor - 2,
    'floor=' + a6.floor + ' 末态 agl=' + a6.agl + ' 轨迹=' + JSON.stringify(a6.seq));

  /* ---------- B1 回归：跃迁三段 + 旧球回收 ---------- */
  const b1 = await p.evaluate(([otherId]) => {
    const M = GAME.map3d;
    const g0 = M._globe ? M._globe.geometry : null;
    const cvEl = document.getElementById('mapCanvas');
    const wr = M.warpTo(otherId);
    if (!wr.ok) return { err: wr.msg };
    let swapped = 0;
    for (let i = 0; i < 300; i++) {
      if (!M.warpState().on) break;
      M._warpTick(0.05);
      try { M.render(cvEl); } catch (e) { }
      if (M.warpState().swapped) swapped = 1;
    }
    const g1 = M._globe ? M._globe.geometry : null;
    return { on: M.warpState().on, swapped: swapped, geoChanged: !!(g0 && g1 && g0 !== g1) };
  }, [pair.otherId]);
  ok('B1 回归：跃迁三段跑完、全黑时换球、旧球 geometry 已回收',
    b1.on === 0 && b1.swapped === 1 && b1.geoChanged === true, JSON.stringify(b1));

  /* ---------- B2 回归：野怪四域齐 + 能打 ---------- */
  const b2 = await p.evaluate(() => {
    const MO = GAME.mobs, M = GAME.map3d;
    const dom = {};
    MO.list().forEach(m => { dom[m.domain] = (dom[m.domain] || 0) + 1; });
    const t0 = M.weaponTargets().filter(t => t.kind === 'mob').length;
    const one = MO.list()[0];
    const before = one ? one.hp : 0;
    const r = one ? MO.hit(one, 40) : null;
    return { dom: dom, targets: t0, n: MO.list().length,
      dmgOk: !!(r && r.hp === before - 40) };
  });
  ok('B2 回归：野怪四域齐、无行军也在目标列表、扣血正确',
    b2.n >= 4 && ['land', 'sea', 'air', 'space'].every(k => b2.dom[k] > 0)
    && b2.targets === b2.n && b2.dmgOk,
    JSON.stringify(b2));

  ok('C1 无 JS 异常', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
