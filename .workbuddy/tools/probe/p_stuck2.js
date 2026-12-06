'use strict';
/* 卡死排查 2：街区八方向 / 出生点连通域 / 全建城连通性 */
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => { GAME.newGame({ name: 'Stuck', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.sphere))) break; await sleep(250); }
  await sleep(1200);

  const dpos = () => p.evaluate(() => {
    const D = GAME.district;
    return D && D.active ? { x: +D.pos.x.toFixed(3), z: +D.pos.z.toFixed(3), yaw: +D.yaw.toFixed(3) } : null;
  });
  const walk = async (key, ms) => { await p.keyboard.down(key); await sleep(ms); await p.keyboard.up(key); await sleep(250); };
  const dist = (a, b2) => a && b2 ? +Math.hypot(b2.x - a.x, b2.z - a.z).toFixed(3) : null;

  /* 进入街区 */
  const dEnter = await p.evaluate(() => {
    try {
      const M = GAME.map3d, D = GAME.district, c = GAME.currentCity(), SP = GAME.sphere;
      const dir = SP.cells[c.ci].dir;
      M.setFollow(true);
      M.setPlayerPose({ dir: [dir[0], dir[1], dir[2]], h: M._groundAtUnit(dir) || 0, yaw: 0, v: [0, 0, 0], ci: c.ci });
      const r = D.enter(c.ci, c);
      return { ok: r && r.ok !== false, active: !!D.active, ci: D.ci, cityId: D.cityId };
    } catch (e) { return { err: String(e && e.message) }; }
  });
  await sleep(900);

  /* 八方向（每次回到出生点） */
  const home = await dpos();
  const dirs = {};
  for (const k of ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    await p.evaluate(() => { const D = GAME.district; if (D && D.plan) { D.pos.x = D.plan.spawn.x; D.pos.z = D.plan.spawn.z; D.yaw = 0; } });
    await sleep(120);
    const a0 = await dpos();
    await walk(k, 900);
    const a1 = await dpos();
    dirs[k] = { move: dist(a0, a1), yaw: a0 && a1 ? +(a1.yaw - a0.yaw).toFixed(3) : null, pos: a1 };
  }

  /* 出生点/当前点是否在实体内 + 最近实体间隙 + 连通域（0.25m 栅格，胶囊 r=0.3） */
  const geo = await p.evaluate(() => {
    const D = GAME.district, plan = D.plan;
    if (!plan) return { err: 'no plan' };
    const r = (GAME.map3d && GAME.map3d.CAPSULE_R) || 0.3;
    const inside = (x, z) => !!(D.hitSolid && D.hitSolid(plan, x, z, r));
    const near = (x, z) => {
      let best = Infinity, which = null;
      (plan.solids || []).forEach((s, i) => {
        const cx = Math.max(s.x0, Math.min(s.x1, x)), cz = Math.max(s.z0, Math.min(s.z1, z));
        const d = Math.hypot(x - cx, z - cz) - r;
        if (d < best) { best = d; which = i; }
      });
      return { gap: +best.toFixed(3), idx: which };
    };
    const b = plan.bounds, step = 0.25;
    const key = (ix, iz) => ix + ',' + iz;
    const seen = new Set(), q = [];
    const start = { x: plan.spawn.x, z: plan.spawn.z };
    const si = Math.round(start.x / step), sj = Math.round(start.z / step);
    const ok = (ix, iz) => {
      const x = ix * step, z = iz * step;
      return x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && !inside(x, z);
    };
    if (!ok(si, sj)) return { spawnBlocked: true, r, spawn: start, insideSpawn: inside(start.x, start.z), near: near(start.x, start.z), solids: (plan.solids || []).length };
    q.push([si, sj]); seen.add(key(si, sj));
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    while (q.length) {
      const [ix, iz] = q.pop();
      const x = ix * step, z = iz * step;
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (z < minz) minz = z; if (z > maxz) maxz = z;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = ix + dx, nz = iz + dz, kk = key(nx, nz);
        if (seen.has(kk) || !ok(nx, nz)) continue;
        seen.add(kk); q.push([nx, nz]);
      }
    }
    const total = Math.round((b.x1 - b.x0) / step) * Math.round((b.z1 - b.z0) / step);
    return {
      r, spawn: start, solids: (plan.solids || []).length,
      spawnInside: inside(start.x, start.z), spawnNear: near(start.x, start.z),
      cur: { x: +D.pos.x.toFixed(3), z: +D.pos.z.toFixed(3) },
      curInside: inside(D.pos.x, D.pos.z), curNear: near(D.pos.x, D.pos.z),
      reachCells: seen.size, totalCells: total, reachPct: +(seen.size / Math.max(1, total) * 100).toFixed(1),
      reachBox: { minx: +minx.toFixed(2), maxx: +maxx.toFixed(2), minz: +minz.toFixed(2), maxz: +maxz.toFixed(2) },
      gateReach: seen.has(key(Math.round(0 / step), Math.round((b.z1 - 1) / step))),
      bounds: b, wall: !!plan.wall
    };
  });

  /* 全建城：每格楼 + 围墙，看街道是否仍连通 */
  const full = await p.evaluate(() => {
    try {
      const S = GAME.scene3d, D = GAME.district;
      const cols = 8, rows = 6, cells = [];
      for (let i = 0; i < cols * rows; i++) cells.push({ build: { id: 'house', lvl: 1 } });
      const c = { col: cols, row: rows, cells, wall: { build: { lvl: 1 } }, gov: null };
      const plan = S.cityPlan(c);
      const r = (GAME.map3d && GAME.map3d.CAPSULE_R) || 0.3;
      const inside = (x, z) => !!(D.hitSolid && D.hitSolid(plan, x, z, r));
      const b = plan.bounds, step = 0.25, key = (ix, iz) => ix + ',' + iz;
      const ok = (ix, iz) => { const x = ix * step, z = iz * step; return x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && !inside(x, z); };
      const si = Math.round(plan.spawn.x / step), sj = Math.round(plan.spawn.z / step);
      if (!ok(si, sj)) return { spawnBlocked: true, solids: plan.solids.length };
      const seen = new Set([key(si, sj)]), q = [[si, sj]];
      while (q.length) {
        const [ix, iz] = q.pop();
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = ix + dx, nz = iz + dz, kk = key(nx, nz);
          if (seen.has(kk) || !ok(nx, nz)) continue;
          seen.add(kk); q.push([nx, nz]);
        }
      }
      return { solids: plan.solids.length, reachCells: seen.size, gateReach: seen.has(key(0, Math.round((b.z1 - 1) / step))), spawn: plan.spawn, bounds: b };
    } catch (e) { return { err: String(e && e.message) }; }
  });

  console.log(JSON.stringify({ dEnter, home, dirs, geo, full, errs }, null, 1));
  await b.close();
})();
