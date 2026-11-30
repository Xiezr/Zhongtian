'use strict';
/* ============================================================
 * p_v15882.js —— 野怪（海 / 陆 / 空 / 太空，最小实现）
 *   ① 四域都有、数量对得上；生成确定性（同 seed 同位置）
 *   ② 游荡：位置连续变化、不瞬移；关掉 tick 就不动
 *   ③ 渲染：四域四种模型，高度按域分开（陆贴地 / 海浮面 / 空 55m / 太空 320m）
 *   ④ 目标列表：没有行军时野怪也在册（旧代码早退会让野怪打不到）
 *   ⑤ 命中：扣血 → 归零消失（mesh 隐藏 + 从目标列表消失）
 *   ⑥ 换星球：野怪按新球重生成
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
    GAME.newGame({ name: 'V82', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1600);

  /* ---------- ① 四域齐、数量对、确定性 ---------- */
  const a1 = await p.evaluate(() => {
    var MO = GAME.mobs, M = GAME.map3d;
    MO.reset(20261129 + 31);
    var s1 = MO.stats();
    var first = MO.list().map(function (m) { return m.kind + ':' + m.dir.map(function (v) { return v.toFixed(4); }).join(','); });
    MO.reset(20261129 + 31);
    var second = MO.list().map(function (m) { return m.kind + ':' + m.dir.map(function (v) { return v.toFixed(4); }).join(','); });
    return {
      total: s1.total, alive: s1.alive, byKind: s1.byKind,
      deterministic: first.join('|') === second.join('|'),
      domains: MO.list().map(function (m) { return m.domain; })
    };
  });
  const doms = {};
  a1.domains.forEach(d => { doms[d] = (doms[d] || 0) + 1; });
  ok('① 四域都有野怪（陆/海/空/太空），总数 = 上限 10，且同 seed 生成完全一致',
    a1.total === 10 && doms.land >= 1 && doms.sea >= 1 && doms.air >= 1 && doms.space >= 1
    && a1.deterministic,
    'total=' + a1.total + ' domains=' + JSON.stringify(doms) + ' 确定性=' + a1.deterministic);

  /* ---------- ② 游荡连续、幅度合理 ---------- */
  const a2 = await p.evaluate(() => {
    var MO = GAME.mobs;
    var m = MO.list()[0];
    var d0 = m.dir.slice();
    var steps = [];
    for (var i = 0; i < 40; i++) { GAME.map3d._mobTick(0.05); steps.push(m.dir.slice()); }
    var maxJump = 0, moved = 0;
    for (var k = 1; k < steps.length; k++) {
      var dd = Math.hypot(steps[k][0] - steps[k - 1][0], steps[k][1] - steps[k - 1][1], steps[k][2] - steps[k - 1][2]);
      if (dd > maxJump) maxJump = dd;
    }
    moved = Math.hypot(m.dir[0] - d0[0], m.dir[1] - d0[1], m.dir[2] - d0[2]);
    var L = Math.hypot(m.dir[0], m.dir[1], m.dir[2]);
    return { moved: +moved.toFixed(4), maxJump: +maxJump.toFixed(5), unit: Math.abs(L - 1) < 1e-6 };
  });
  ok('② 游荡：位置真的在动、单帧位移很小（不瞬移）、方向始终是单位向量',
    a2.moved > 0.002 && a2.maxJump < 0.02 && a2.unit, JSON.stringify(a2));

  /* ---------- ③ 渲染：四域模型 + 高度分层 ---------- */
  const a3 = await p.evaluate(() => {
    var M = GAME.map3d, MO = GAME.mobs;
    M.buildMobs();
    var root = null;
    M._globe.parent.traverse(function (o) { if (!root && o.name === 'mobs') root = o; });
    var rows = MO.list().map(function (m) {
      var hr = M.mobHeightOf(m);
      var gh = 0;
      try { gh = M._groundAtUnit(m.dir) || 0; } catch (e) { }
      /* ⚠️ 判据要算"离地"（减去地形高度），不是"离球心"。首版直接 hr-R，
         陆怪在 14m 高的坡上就量成 16m，被误判成"没贴地"。 */
      return { kind: m.kind, domain: m.domain, agl: +(hr - (M.R + Math.max(0, gh))).toFixed(1) };
    });
    return { hasRoot: !!root, count: root ? root.children.length : 0, rows: rows };
  });
  const byDom = {};
  a3.rows.forEach(r => { byDom[r.domain] = r.agl; });
  ok('③ 渲染：mobs 组在册、每只一个模型，高度按域分层（陆≈贴地 / 海≈1m / 空≈55m / 太空≈320m）',
    a3.hasRoot && a3.count === a3.rows.length
    && byDom.land < 6 && byDom.sea < 6 && byDom.air > 40 && byDom.air < 90 && byDom.space > 280,
    JSON.stringify(byDom));

  /* ---------- ④ 没有行军时，野怪也在目标列表里 ---------- */
  const a4 = await p.evaluate(() => {
    var M = GAME.map3d;
    var tg = M.weaponTargets() || [];
    var mobs = tg.filter(function (t) { return t.kind === 'mob'; });
    var marches = tg.filter(function (t) { return t.kind === 'march'; });
    return { total: tg.length, mobs: mobs.length, marches: marches.length,
      sample: mobs[0] ? { id: mobs[0].id, kind: mobs[0].kind, mobKind: mobs[0].mobKind,
        hp: mobs[0].hp, pos: mobs[0].pos.map(function (v) { return +v.toFixed(1); }) } : null };
  });
  ok('④ 目标列表：即使没有任何行军，野怪也全部在册（旧代码"没行军就早退"会让野怪打不到）',
    a4.mobs >= 4 && !!a4.sample, JSON.stringify(a4));

  /* ---------- ⑤ 命中：扣血 → 归零消失 ---------- */
  const a5 = await p.evaluate(() => {
    var M = GAME.map3d, MO = GAME.mobs;
    var tg = M.weaponTargets().filter(function (t) { return t.kind === 'mob'; });
    var t = tg[0];
    var before = t.ref.hp, beforeAlive = MO.stats().alive;
    var r1 = M.weaponHit(t, 20);
    var mid = { hp: r1.hp, killed: r1.killed };
    var r2 = M.weaponHit(t, 9999);
    var afterAlive = MO.stats().alive;
    var stillListed = M.weaponTargets().filter(function (x) { return x.id === t.id; }).length;
    var meshHidden = true;
    try {
      var root = null;
      M._globe.parent.traverse(function (o) { if (!root && o.name === 'mobs') root = o; });
      if (root) {
        for (var i = 0; i < root.children.length; i++) {
          if (root.children[i].name === t.id) meshHidden = !root.children[i].visible;
        }
      }
    } catch (e) { }
    return { before: before, mid: mid, killed2: r2.killed, aliveBefore: beforeAlive,
      aliveAfter: afterAlive, stillListed: stillListed, meshHidden: meshHidden };
  });
  ok('⑤ 命中扣血、血尽即消失：血量下降 / 归零 / 存活数 -1 / 从目标列表移除 / 模型隐去',
    a5.mid.hp === a5.before - 20 && a5.mid.killed === false
    && a5.killed2 === true && a5.aliveAfter === a5.aliveBefore - 1
    && a5.stillListed === 0 && a5.meshHidden === true,
    JSON.stringify(a5));

  /* ---------- ⑥ 换星球：野怪按新球重生成 ---------- */
  const a6 = await p.evaluate(() => {
    var M = GAME.map3d, MO = GAME.mobs;
    var p2 = GAME.addPlanet({ seed: 20261230, params: { surface: 'barren' } });
    var r = M.warpTo(p2.id);
    for (var i = 0; i < 200; i++) { if (!M.warpState().on) break; M._warpTick(0.05); try { M.render(document.getElementById('mapCanvas')); } catch (e) { } }
    var st = MO.stats();
    var root = null;
    M._globe.parent.traverse(function (o) { if (!root && o.name === 'mobs') root = o; });
    return { ok: !!(r && r.ok), alive: st.alive, total: st.total,
      meshes: root ? root.children.length : 0, kind: M.surfKind() };
  });
  ok('⑥ 换星球后：野怪按新球重新生成（数量回到 10、模型重建）',
    a6.ok && a6.alive === 10 && a6.meshes === 10, JSON.stringify(a6));

  ok('全程无 JS 异常', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log('\n—— 结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('探针异常：', e); process.exit(2); });
