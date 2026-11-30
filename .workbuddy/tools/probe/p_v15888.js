'use strict';
/* ============================================================
 * p_v15888.js —— 星系星体可视化 + 飞行器独立 + 相机位置/朝向分离
 * ------------------------------------------------------------
 * E1 邻居星球贴图：不同 surface 生成的图案/平均色明显不同（不是纯白球）
 * E2 备注框：正对星体时出现，内容是「名称 + km」
 * E3 飞行器独立：下机后走开，飞行器位置**不变**、仍可见、距离单调增
 * E4 相机自由向量：只转朝向，位置**不动**（<1.0m），且能转到任意方向
 * E5 无 JS 异常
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
    GAME.newGame({ name: 'V88', cityName: '灰岗', mapSeed: 20261129 });
    GAME.addPlanet({ seed: 90001, params: { surface: 'barren' } });
    GAME.addPlanet({ seed: 90002, params: { surface: 'ocean' } });
    GAME.addPlanet({ seed: 90003, params: { surface: 'star' } });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 240; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await sleep(200);
  }
  await sleep(4500);

  /* ---------- E1：贴图差异 ---------- */
  const texInfo = await p.evaluate(() => {
    const M = GAME.map3d;
    if (!M.sysPlanetTex) return { err: 'no-fn' };
    const out = {};
    ['barren', 'ocean', 'star'].forEach(function (sf, i) {
      const t = M.sysPlanetTex({ id: 90 + i, seed: 7000 + i, surface: sf });
      if (!t || !t.image) { out[sf] = null; return; }
      const cv = t.image, g = cv.getContext('2d');
      const d = g.getImageData(0, 0, cv.width, cv.height).data;
      let r = 0, gg = 0, bb = 0, n = 0;
      for (let k = 0; k < d.length; k += 4) { r += d[k]; gg += d[k + 1]; bb += d[k + 2]; n++; }
      out[sf] = { w: cv.width, h: cv.height, avg: [Math.round(r / n), Math.round(gg / n), Math.round(bb / n)] };
    });
    /* 场景里的材质是否真的挂了贴图 */
    let root = null; M._globe.parent.traverse(o => { if (!root && o.name === 'systemBodies') root = o; });
    const mats = [];
    if (root) root.children.forEach(o => {
      if (o.userData && o.userData.sysPlanetId != null) {
        mats.push({ id: o.userData.sysPlanetId, hasMap: !!(o.material && o.material.map) });
      }
    });
    return { out, mats };
  });
  const dif = (a, c) => a && c ? Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) + Math.abs(a[2] - c[2]) : 0;
  const A = texInfo.out || {};
  const dAB = dif(A.barren && A.barren.avg, A.ocean && A.ocean.avg);
  const dBC = dif(A.ocean && A.ocean.avg, A.star && A.star.avg);
  const allMapped = (texInfo.mats || []).length >= 3 && (texInfo.mats || []).every(x => x.hasMap);
  ok('E1 邻居星球有程序化表面贴图，且不同 surface 观感色明显不同',
    !!A.barren && !!A.ocean && !!A.star && dAB > 40 && dBC > 40 && allMapped,
    'barren=' + (A.barren && A.barren.avg) + ' ocean=' + (A.ocean && A.ocean.avg)
    + ' star=' + (A.star && A.star.avg) + ' Δ=' + dAB + '/' + dBC + ' 全部有贴图=' + allMapped);

  /* ---------- E2：备注框 ---------- */
  const aimRes = await p.evaluate(() => {
    const M = GAME.map3d, S = GAME.system, cam = M._cam;
    const L = S.layout(); const t = L.planets[1] || L.planets[0];
    if (!t) return { err: 'no-planet' };
    const wp = new THREE.Vector3(t.dir[0] * t.dist, t.dir[1] * t.dist, t.dir[2] * t.dist);
    const look = wp.clone().sub(cam.position).normalize();
    M.camRig.q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), look);
    M.camRig.free = true; M.camRig.returning = false;
    return { id: t.id, name: t.name, surf: t.surface };
  });
  await sleep(1400);
  const labels = await p.evaluate(() => {
    const el = document.getElementById('sys-labels');
    if (!el) return { exists: false, texts: [] };
    return {
      exists: true, disp: getComputedStyle(el).display,
      texts: Array.from(el.children).filter(c => c.style.display !== 'none')
        .map(c => c.innerText.replace(/\n/g, ' '))
    };
  });
  const hasLabel = labels.exists && labels.texts.length >= 1
    && labels.texts.some(t => /km/.test(t)) && labels.texts.some(t => (aimRes.name || '') && t.indexOf(aimRes.name) >= 0);
  ok('E2 正对星体时显示备注框（名称 + 距离 km）', hasLabel,
    JSON.stringify(labels.texts));

  /* ---------- E3：飞行器独立 ---------- */
  await p.evaluate(() => { const M = GAME.map3d; if (M.flyLand) M.flyLand(); });
  for (let i = 0; i < 60; i++) {
    const ph = await p.evaluate(() => GAME.map3d._fly.phase);
    if (ph === 'landed' || ph === 'dock') break;
    await sleep(400);
  }
  await p.evaluate(() => { const M = GAME.map3d; if (M.flyExit) M.flyExit(); });
  await sleep(1800);
  const readShip = () => p.evaluate(() => {
    const M = GAME.map3d;
    const ss = M.shipState(), sd = M.shipDistanceTo();
    return { exists: ss.exists, active: ss.active, visible: ss.visible, phase: ss.phase,
      pos: ss.pos, line: sd ? +sd.line.toFixed(1) : null, arc: sd ? +sd.arc.toFixed(1) : null };
  });
  const ship0 = await readShip();
  await p.keyboard.down('w'); await sleep(2600); await p.keyboard.up('w');
  await sleep(500);
  const ship1 = await readShip();
  await p.keyboard.down('w'); await sleep(2600); await p.keyboard.up('w');
  await sleep(500);
  const ship2 = await readShip();
  const dPos = Math.hypot(ship2.pos[0] - ship0.pos[0], ship2.pos[1] - ship0.pos[1], ship2.pos[2] - ship0.pos[2]);
  ok('E3 飞行器独立：人走开 ~50m 后它原地不动（Δ<0.5m）、仍可见、距离单调增',
    ship0.exists && ship0.visible && ship2.visible
    && dPos < 0.5 && ship1.line > ship0.line && ship2.line > ship1.line && ship2.line > 20,
    'Δpos=' + dPos.toFixed(2) + 'm 距离 ' + ship0.line + ' → ' + ship1.line + ' → ' + ship2.line
    + ' 可见=' + ship2.visible);

  /* ---------- E4：相机位置与朝向分离 ---------- */
  await p.evaluate(() => {
    const M = GAME.map3d;
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    const pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + 120;
    let tan = new THREE.Vector3(0, 1, 0).cross(u); if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    const f = M._fly;
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
    f.v = 0; f.vt = 0; f.cruiseLock = 1; f.lockR = R; f.lockAgl = 120;
    M._flyKeys = {};
    M.camRig.free = false; M.camRig.returning = false; M.camRig.offset = null;
    M._rigPrevDir = null;
  });
  await sleep(1800);
  const camPos0 = await p.evaluate(() => GAME.map3d._cam.position.toArray().map(v => +v.toFixed(2)));
  const yaw0 = await p.evaluate(() => {
    const f = new THREE.Vector3(); GAME.map3d._cam.getWorldDirection(f);
    return f.toArray().map(v => +v.toFixed(3));
  });
  /* 只转朝向：直接改 q 90° */
  await p.evaluate(() => {
    const M = GAME.map3d, R = M.camRig;
    if (!R.free) { M.camTakeOver(M._cam); }
    M.camSpin(300, 0, 0.0042);
  });
  await sleep(900);
  const camPos1 = await p.evaluate(() => GAME.map3d._cam.position.toArray().map(v => +v.toFixed(2)));
  const yaw1 = await p.evaluate(() => {
    const f = new THREE.Vector3(); GAME.map3d._cam.getWorldDirection(f);
    return f.toArray().map(v => +v.toFixed(3));
  });
  const dMove = Math.hypot(camPos1[0] - camPos0[0], camPos1[1] - camPos0[1], camPos1[2] - camPos0[2]);
  const dotYaw = yaw0[0] * yaw1[0] + yaw0[1] * yaw1[1] + yaw0[2] * yaw1[2];
  const angYaw = Math.acos(Math.max(-1, Math.min(1, dotYaw))) * 180 / Math.PI;
  ok('E4 相机是自由向量：转朝向时位置不动（<1m），转向 >30°',
    dMove < 1 && angYaw > 30,
    '位移=' + dMove.toFixed(2) + 'm 转向=' + angYaw.toFixed(1) + '°');

  /* ---------- E5 ---------- */
  ok('E5 全程无 JS 异常', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n' + pass + '/' + fail);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
