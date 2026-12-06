/* v160.6 人物 / 飞行器独立控制 —— 实机走到底
 * 跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *   node .workbuddy/tools/probe/p_v1606_person_ship.js
 */
'use strict';
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const OUT = ROOT + '/.workbuddy/shots/';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 180)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: '船人', cityName: '灰岗', mapSeed: 20261202 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 240; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break; await p.waitForTimeout(200); }
  for (let i = 0; i < 80; i++) {
    const busy = await p.evaluate(() => {
      const els = document.querySelectorAll('div');
      for (const e of els) if (e.textContent && e.textContent.indexOf('正在构建星球') >= 0) return true;
      return false;
    });
    if (!busy) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1800);

  const R = { pass: 0, fail: 0, rows: [] };
  const ok = (name, cond, detail) => { if (cond) R.pass++; else R.fail++; R.rows.push({ name, ok: !!cond, detail }); console.log((cond ? '✅ ' : '❌ ') + name + '  ' + (detail == null ? '' : JSON.stringify(detail))); };
  const st = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly || {}, ss = M.shipState ? M.shipState() : null, d = M.shipDistanceTo ? M.shipDistanceTo() : null;
    return { ship: ss, dist: d, phase: f.phase, active: !!f.active, inVeh: !!(M.inVehicle && M.inVehicle()),
      fig: M._figVisible ? M._figVisible() : null, figReason: M._figHideReason || '',
      ndc: (function () {
        if (!M._shipMesh || !M._cam) return null;
        var v = new THREE.Vector3(); M._shipMesh.getWorldPosition(v); v.project(M._cam);
        return [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
      })(),
      player: (M.playerPose ? M.playerPose() : null) };
  });
  const movePlayer = (offsetM, sideM) => p.evaluate(([off, side]) => {
    const M = GAME.map3d, pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    let t = new THREE.Vector3(0, 1, 0).cross(u); if (t.lengthSq() < 1e-6) t.set(1, 0, 0); t.normalize();
    let s = new THREE.Vector3().crossVectors(u, t).normalize();
    const d2 = u.clone().addScaledVector(t, off / M.R).addScaledVector(s, side / M.R).normalize();
    const h = M._groundAtUnit([d2.x, d2.y, d2.z]) || 0;
    M.setPlayerPose({ dir: [d2.x, d2.y, d2.z], h, yaw: 0, v: [0, 0, 0], ci: null });
    return { dir: [d2.x, d2.y, d2.z], h };
  }, [offsetM, sideM]);
  /* 沿“从飞机指向玩家”的方向走开 —— 否则随机切向可能刚好路过飞机，
     距离读数会先变小，测到的就不是“走开” */
  const moveAway = (off) => p.evaluate((off) => {
    const M = GAME.map3d, f = M._fly, pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const pv = u.clone().multiplyScalar(M.R + (pp.h || 0));
    const sv = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const away = pv.sub(sv);
    away.addScaledVector(u, -away.dot(u));
    if (away.lengthSq() < 1e-8) away.set(0, 1, 0).cross(u);
    away.normalize();
    const d2 = u.clone().addScaledVector(away, off / M.R).normalize();
    const h = M._groundAtUnit([d2.x, d2.y, d2.z]) || 0;
    M.setPlayerPose({ dir: [d2.x, d2.y, d2.z], h, yaw: 0, v: [0, 0, 0], ci: null });
    return { dir: [d2.x, d2.y, d2.z], h };
  }, off);
  const samePos = (a, b, eps) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= (eps || 0.05);

  const s0 = await st();
  await p.screenshot({ path: OUT + 'v1606-A-dock.png' });
  ok('开局 phase=dock', s0.phase === 'dock', s0.phase);
  ok('开局飞行器存在且可见', s0.ship && s0.ship.exists && s0.ship.visible, s0.ship && { phase: s0.ship.phase, visible: s0.ship.visible });
  ok('开局飞机不在人物脚下（弧距 > 8m）', s0.dist && s0.dist.arc > 8, s0.dist);
  ok('开局飞机在画面内（NDC ±1）', s0.ndc && Math.abs(s0.ndc[0]) <= 1 && Math.abs(s0.ndc[1]) <= 1 && s0.ndc[2] < 1, s0.ndc);
  ok('开局人物可见（未登机）', s0.fig === true, { fig: s0.fig, reason: s0.figReason });

  const ship0 = s0.ship.pos;
  await moveAway(24);
  await p.waitForTimeout(500);
  const s1 = await st();
  ok('走开 24m 后飞机位置不变', samePos(ship0, s1.ship.pos, 0.05), { before: ship0, after: s1.ship.pos });
  ok('走开 24m 后距离真的变大', s1.dist && s1.dist.arc > s0.dist.arc + 15, { before: s0.dist.arc, after: s1.dist.arc });
  await p.screenshot({ path: OUT + 'v1606-B-away.png' });

  /* 走回机旁：以飞机方向为基准，切向偏 4m */
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const u = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]).normalize();
    let t = new THREE.Vector3(0, 1, 0).cross(u); if (t.lengthSq() < 1e-6) t.set(1, 0, 0); t.normalize();
    const d2 = u.clone().addScaledVector(t, 4 / M.R).normalize();
    const h = M._groundAtUnit([d2.x, d2.y, d2.z]) || 0;
    M.setPlayerPose({ dir: [d2.x, d2.y, d2.z], h, yaw: 0, v: [0, 0, 0], ci: null });
  });
  await p.waitForTimeout(400);
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(700);
  const s2 = await st();
  ok('走近按 F：phase=boarded', s2.phase === 'boarded', s2.phase);
  ok('登机后人物隐藏（只显示飞行器）', s2.fig === false, { fig: s2.fig, reason: s2.figReason });
  await p.screenshot({ path: OUT + 'v1606-C-boarded.png' });

  await p.keyboard.press('KeyR');
  await p.waitForTimeout(2600);
  const s3 = await st();
  ok('按 R 升空：进入飞行态', s3.active === true && (s3.phase === 'cruise' || s3.phase === 'takeoff'), { phase: s3.phase, active: s3.active });
  ok('飞行时人物隐藏', s3.fig === false, { fig: s3.fig, reason: s3.figReason });
  await p.screenshot({ path: OUT + 'v1606-D-flying.png' });

  await p.keyboard.press('KeyR');
  let landed = null;
  for (let i = 0; i < 40; i++) { await p.waitForTimeout(300); landed = await st(); if (landed.phase === 'landed' || landed.phase === 'dock') break; }
  ok('按 R 降落：phase=landed（人还在机上）', landed && landed.phase === 'landed', landed && landed.phase);
  ok('落地未下机：人物仍隐藏', landed && landed.fig === false, landed && { fig: landed.fig, reason: landed.figReason });
  const landShip = landed && landed.ship ? landed.ship.pos : null;
  await p.screenshot({ path: OUT + 'v1606-E-landed.png' });

  await p.keyboard.press('KeyF');
  await p.waitForTimeout(900);
  const s4 = await st();
  ok('下机：phase=dock', s4.phase === 'dock', s4.phase);
  ok('下机：人物出现', s4.fig === true, { fig: s4.fig, reason: s4.figReason });
  ok('下机：飞机留在原地', samePos(landShip, s4.ship.pos, 0.05), { land: landShip, after: s4.ship.pos });
  ok('下机：人物在机侧（弧距 8~14m）', s4.dist && s4.dist.arc > 8 && s4.dist.arc < 14, s4.dist);
  await p.screenshot({ path: OUT + 'v1606-F-exit.png' });

  const shipAfterExit = s4.ship.pos;
  await moveAway(20);
  await p.waitForTimeout(500);
  const s5 = await st();
  ok('下机后再走开 20m：飞机仍不动', samePos(shipAfterExit, s5.ship.pos, 0.05), { before: shipAfterExit, after: s5.ship.pos });
  ok('下机后再走开：距离再次变大', s5.dist && s5.dist.arc > s4.dist.arc + 12, { before: s4.dist.arc, after: s5.dist.arc });
  await p.screenshot({ path: OUT + 'v1606-G-away2.png' });

  console.log('RESULT ' + R.pass + ' 通过 / ' + R.fail + ' 失败');
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 8)));
  await b.close();
})().catch(e => { console.error('FATAL ' + e.stack); process.exit(1); });
