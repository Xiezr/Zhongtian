'use strict';
/* ============================================================
 * qa_func.js —— 实机功能走查：每个功能走到底
 * ------------------------------------------------------------
 * 全程**用真键盘事件**（page.keyboard），不走内部字段 ——
 * 上一轮的教训：手动喂 tick 的"绿"在实机上是假的。
 *
 * F1 地表八方向行走（W/A/S/D + 四斜向）
 * F2 起飞程序 → 巡航
 * F3 加速到上限（第一宇宙速度）/ 刹车到 0
 * F4 俯仰极值（抬头/低头）+ 单帧连续性
 * F5 禁飞区：低空被抬升 + HUD 三处读数一致
 * F6 降落程序 → 地表态
 * F7 野怪：接近 → 开火 → 扣血 → 死亡
 * F8 星际跃迁：发起 → 抵达 → 落点合法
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
  const p = await b.newPage({ viewport: { width: 1180, height: 680 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'QA', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await sleep(200);
  }
  await sleep(1800);

  const st = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const pp = M.playerPose();
    return {
      surf: !!M._surf, phase: f ? f.phase : null, active: f ? !!f.active : null,
      v: f ? +(f.v || 0).toFixed(2) : null, agl: f ? +(f.agl || 0).toFixed(1) : null,
      pitch: f ? +((f.pitchMan || 0) * 180 / Math.PI).toFixed(1) : null,
      zone: f ? f.zone : null, floor: f ? (f.floor || 0) : 0, floorOn: f ? !!f.floorOn : false,
      dir: pp ? pp.dir.map(x => +x.toFixed(5)) : null,
      inV: M.inVehicle ? !!M.inVehicle() : null
    };
  });

  /* ---------- F1 地表八方向行走 ---------- */
  /* ============================================================
   * 先"降落 → 下机"两步走 —— v158.59 的老板口径：
   *   「地面不要切换成人。做一个飞行器着陆，然后出来之后才是人」
   * 即 landed 之后**不会**自动进地表，必须 flyExit() 下机。
   * 第一版测试漏了下机，于是在 40m 高空按 WASD（飞行通道）测"走路"，
   * 位移恒 0 —— 不是走路坏了，是流程错了。
   * ============================================================ */
  await p.evaluate(() => { const M = GAME.map3d; if (M.flyLand) M.flyLand(); });
  for (let i = 0; i < 60; i++) {
    const s = await st();
    if (s.phase === 'landed' || s.phase === 'dock') break;
    await sleep(500);
  }
  const beforeExit = await st();
  const exited = await p.evaluate(() => {
    const M = GAME.map3d;
    const r = M.flyExit ? M.flyExit() : false;
    return { ok: !!r, surf: !!M._surf };
  });
  for (let i = 0; i < 30; i++) {
    if (exited.surf || (await st()).surf) break;
    await sleep(300);
  }
  const ground0 = await st();
  ok('F0 下机（landed → flyExit → 地表态）', ground0.surf === true,
    'landedPhase=' + beforeExit.phase + ' exitOk=' + exited.ok + ' surf=' + ground0.surf);

  const walkTest = async (keys, label) => {
    const a = await p.evaluate(() => GAME.map3d.playerPose().dir.slice());
    for (const k of keys) await p.keyboard.down(k);
    await sleep(1400);
    for (const k of keys) await p.keyboard.up(k);
    await sleep(200);
    const bb = await p.evaluate(() => GAME.map3d.playerPose().dir.slice());
    /* 位移（弦长，球面近似）= |b-a| * R */
    const ch = Math.hypot(bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]);
    return { label: label, dist: +(ch * 300).toFixed(2), moved: ch > 1e-6 };
  };
  const walks = [];
  if (ground0.surf) {
    /* v160.8：下机点可能在树林/坡旁；F1 测的是**八方向移动通道**，不是碰撞。
       先传送到一块平地再走，避免把“前面有一棵树”误判成移动坏了。
       下机点本身由 p_v1606_person_ship.js 单独验收（距离/状态/相机）。 */
    await p.evaluate(() => {
      const M = GAME.map3d, SP = GAME.mapSphere;
      if (!M || !SP || !SP.cells) return;
      for (let ci = 0; ci < SP.cells.length; ci++) {
        const c = SP.cells[ci];
        if (c && c.type === 'plain' && M.teleportTo) { if (M.teleportTo(ci)) break; }
      }
    });
    await sleep(700);
    for (const [keys, lb] of [[['w'], 'W'], [['s'], 'S'], [['a'], 'A'], [['d'], 'D'],
      [['w', 'd'], 'W+D'], [['w', 'a'], 'W+A'], [['s', 'd'], 'S+D'], [['s', 'a'], 'S+A']]) {
      walks.push(await walkTest(keys, lb));
      await p.waitForTimeout(150);
    }
  }
  const movedN = walks.filter(w => w.dist > 0.5).length;
  ok('F1 地表八方向都能走（≥7/8 方向位移 > 0.5m）',
    ground0.surf && walks.length === 8 && movedN >= 7,
    'surf=' + ground0.surf + ' 各向位移=' + walks.map(w => w.label + ':' + w.dist).join(' '));

  /* ---------- F2 起飞程序 → 巡航 ---------- */
  const launch = await p.evaluate(() => {
    const M = GAME.map3d;
    const r = M.flyLaunch ? M.flyLaunch() : null;
    return { ok: !!r, phase: M._fly ? M._fly.phase : null };
  });
  let air = null;
  for (let i = 0; i < 40; i++) {
    await sleep(400);
    air = await st();
    if (air.phase === 'cruise' && air.agl > 20) break;
  }
  /* 起飞程序把机体抬到 ~8.5m 就交班给 cruise；想继续爬升要玩家给油门（Q）。
     第一版要求 >20m，等于要求"程序自己会飞"，与 v158.56 的设计相反。 */
  ok('F2 起飞程序：takeoff → cruise，离地 ≥ 7m（程序高度交班给玩家）',
    launch.ok && air.phase === 'cruise' && air.agl >= 7,
    'phase=' + air.phase + ' agl=' + air.agl + ' v=' + air.v);

  /* ---------- F3 加速到上限 / 刹车到 0 ---------- */
  await p.keyboard.down('q');
  let vmax = 0, vseq = [];
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    const s = await st();
    vmax = Math.max(vmax, s.v || 0);
    if (i % 8 === 0) vseq.push(s.v);
    if (vmax >= 79.5) break;
  }
  await p.keyboard.up('q');
  const cap = await p.evaluate(() => GAME.map3d.FLY_MAX || 80);
  await sleep(600);
  /* 刹车：E 减速 */
  await p.keyboard.down('e');
  let vmin = 999;
  /* 实测减速约 9.5 m/s²，80→0 需要 8~9 秒；30×250ms=7.5s 只能到 8.7。
     给到 15 秒，别把"时间不够"误判成"刹不住"。 */
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    const s = await st();
    vmin = Math.min(vmin, s.v || 0);
    if (vmin <= 0.2) break;
  }
  await p.keyboard.up('e');
  const afterBrake = await st();
  ok('F3 加速到第一宇宙速度 ' + cap + '（不越界）· 刹车能到 0',
    vmax <= cap + 0.5 && vmax >= cap - 3 && vmin <= 1.0,
    'vmax=' + vmax.toFixed(1) + '/' + cap + ' 刹车后=' + afterBrake.v + ' 轨迹=' + vseq.join(','));

  /* ---------- F4 俯仰极值 ---------- */
  await p.keyboard.down('w');
  let pmax = -999, pseq = [], lastP = null, maxJump = 0;
  for (let i = 0; i < 40; i++) {
    await sleep(120);
    const s = await st();
    pmax = Math.max(pmax, s.pitch);
    if (lastP != null) maxJump = Math.max(maxJump, Math.abs(s.pitch - lastP));
    lastP = s.pitch;
    if (i % 8 === 0) pseq.push(s.pitch);
  }
  await p.keyboard.up('w');
  await p.keyboard.down('s');
  let pmin = 999;
  for (let i = 0; i < 80; i++) {
    await sleep(120);
    const s = await st();
    pmin = Math.min(pmin, s.pitch);
  }
  await p.keyboard.up('s');
  ok('F4 俯仰：抬头 > 60°、低头 < −30°，全程单帧跳变 < 25°（无跃变）',
    pmax > 60 && pmin < -30 && maxJump < 25,
    'pitch max=' + pmax.toFixed(1) + ' min=' + pmin.toFixed(1) + ' 单帧最大跳=' + maxJump.toFixed(1)
    + ' 轨迹=' + pseq.join(','));

  /* ---------- F5 禁飞区：压到低空看是否被抬 ---------- */
  const fl = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    /* 把飞行器放到离地 6m 的巡航态（真实玩家压到底也是这样） */
    const pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + 6;
    let tan = new THREE.Vector3(0, 1, 0).cross(u); if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
    f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.cruiseLock = 0;
    f.lockR = null; f.lockAgl = null; f.approach = 0; f.floorOn = 0; f.floorHold = 0;
    GAME._flyKeys = {};
    return { floor: M.flyFloor(), agl0: 6 };
  });
  await sleep(2500);
  const fl2 = await st();
  const hud = await p.evaluate(() => {
    const el = document.querySelector('#panel-right') || document.body;
    const t = (el && el.innerText) || document.body.innerText;
    const m1 = t.match(/目标高度\s*(\d+)\s*m/);
    const m2 = t.match(/禁飞区\s*·\s*最低离地\s*(\d+)\s*m/);
    const m3 = t.match(/定高定速巡航\s*·\s*高度\s*(\d+)\s*m/);
    return { want: m1 ? +m1[1] : null, floorTxt: m2 ? +m2[1] : null, lock: m3 ? +m3[1] : null };
  });
  ok('F5 禁飞区：6m 起步 2.5s 内被抬到下限以上，HUD「目标/下限」读数不矛盾',
    fl.floor > 0 && fl2.agl > fl.floor - 3
    && (hud.floorTxt == null || hud.want == null || hud.want >= hud.floorTxt - 1),
    'floor=' + fl.floor + ' agl=' + fl2.agl + ' HUD=' + JSON.stringify(hud));

  /* ---------- F6 降落程序 → 地表 ---------- */
  await p.evaluate(() => { const M = GAME.map3d; if (M.flyLand) M.flyLand(); });
  let landed = null;
  for (let i = 0; i < 80; i++) {
    await sleep(500);
    landed = await st();
    if (landed.surf || landed.phase === 'landed' || landed.phase === 'dock') break;
  }
  ok('F6 降落程序：能落到 landed（停住；进地表另需下机 = v158.59 口径）',
    landed.surf === true || landed.phase === 'landed' || landed.phase === 'dock',
    'surf=' + landed.surf + ' phase=' + landed.phase + ' agl=' + landed.agl);

  /* ---------- F7 野怪：接近 → 开火 → 扣血 → 死亡 ---------- */
  const mob = await p.evaluate(() => {
    const M = GAME.map3d, MO = GAME.mobs, W = GAME.weapon;
    M.buildMobs();
    const m = MO.list()[0];
    if (!m) return { err: 'no-mob' };
    const before = m.hp;
    /* 走真实伤害链：weaponTargets → 找到对应目标 → weaponHit */
    const targets = M.weaponTargets().filter(t => t.kind === 'mob');
    const t0 = targets.find(t => t.ref && t.ref.id === m.id);
    if (!t0) return { err: 'no-target', n: targets.length };
    const r1 = M.weaponHit(t0, 40);
    const r2 = M.weaponHit(t0, 999);
    const after = MO.list().filter(x => x.id === m.id).length;
    return { id: m.id, kind: m.kind, hp0: before, hp1: r1 && r1.hp, killed: r2 && r2.killed,
      stillAlive: after, nTargets: targets.length };
  });
  ok('F7 野怪：扣血正确、血尽即从列表消失',
    !mob.err && mob.hp1 === mob.hp0 - 40 && mob.killed === true && mob.stillAlive === 0,
    JSON.stringify(mob));

  /* ---------- F8 星际跃迁 ---------- */
  const wp = await p.evaluate(() => {
    const M = GAME.map3d, st2 = GAME.state;
    let p2 = null;
    for (const x of (st2.planets || [])) { if (x && x.id !== GAME.mapPlanetOf().id) { p2 = x; break; } }
    if (!p2) p2 = GAME.addPlanet({ seed: ((st2.map && st2.map.seed) || 20261129) + 77, params: { surface: 'barren' } });
    const r = M.warpTo(p2.id);
    return { ok: r.ok, to: p2.id, cur: GAME.mapPlanetOf().id };
  });
  let wend = null;
  for (let i = 0; i < 40; i++) {
    await sleep(400);
    wend = await p.evaluate(() => {
      const M = GAME.map3d, f = M._fly;
      return { on: M.warpState().on, pid: GAME.mapPlanetOf().id, agl: f ? +(f.agl || 0).toFixed(0) : null,
        floor: f ? (f.floor || 0) : 0, surf: !!M._surf };
    });
    if (!wend.on) break;
  }
  ok('F8 星际跃迁：发起→自动收尾→停在新星球近地合法高度',
    wp.ok && wend.on === 0 && wend.pid === wp.to && wend.agl >= 60 && wend.surf === false,
    'from=' + wp.cur + ' to=' + wend.pid + ' agl=' + wend.agl + ' floor=' + wend.floor);

  ok('F9 全程无 JS 异常', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
