/* v158.93 取证：近地飞行时「探明/视野范围」明暗分界是否呈锯齿
 * 做法：找 fog>0 与 fog==0 相邻的边界格 → 飞行器架在那里俯视 → 截图
 * 跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *   node .workbuddy/tools/probe/p_v15893_fog.js > .workbuddy/tmp/p_v15893_fog.log 2>&1
 */
'use strict';
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true,
    args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: 1.5 });
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'FOG', cityName: '灰岗', mapSeed: 20261201 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 240; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  const info = await p.evaluate(() => {
    const M = GAME.map3d, C = GAME.sphere.cells, F = GAME.fog;
    /* 统计 fog 分布 */
    let n0 = 0, n1 = 0, n2 = 0;
    for (let i = 0; i < C.length; i++) { const v = F.get(i); if (v === 0) n0++; else if (v === 1) n1++; else n2++; }
    /* 找边界格：自身 >0 且 6 邻里有 0 */
    const cand = [];
    for (let i = 0; i < C.length && cand.length < 40; i++) {
      if (F.get(i) <= 0) continue;
      const nb = GAME.sphere.adj[i] || [];
      for (let k = 0; k < nb.length; k++) {
        if (F.get(nb[k]) === 0) { cand.push(i); break; }
      }
    }
    if (!cand.length) return { n0: n0, n1: n1, n2: n2, cand: 0, err: 'no-edge' };
    const bi = cand[Math.floor(cand.length / 2)];
    const u = new THREE.Vector3(C[bi].dir[0], C[bi].dir[1], C[bi].dir[2]).normalize();
    let tan = new THREE.Vector3(0, 1, 0).cross(u);
    if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    /* 机头朝"未探明"那一侧飞，这样边界横在画面前方 */
    let toDark = null;
    const nb = GAME.sphere.adj[bi] || [];
    for (let k = 0; k < nb.length; k++) {
      if (F.get(nb[k]) === 0) {
        const d2 = C[nb[k]].dir;
        toDark = new THREE.Vector3(d2[0], d2[1], d2[2]).normalize();
        break;
      }
    }
    const head = toDark ? toDark.clone().sub(u.clone().multiplyScalar(toDark.dot(u))).normalize() : tan;
    const f = M._fly;
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const A = 28, R = M.R + gh + A;
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: bi });
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.head = [head.x, head.y, head.z]; f.up = [u.x, u.y, u.z];
    f.v = 25; f.vt = 0; f.pitchMan = -0.55; f.pitchAbs = -0.55; f.right = null;
    f.cruiseLock = 1; f.lockR = R; f.lockAgl = A; f.approach = 0; f.floorOn = 0;
    f.camPitchOff = -0.42;
    for (let i = 0; i < 18; i++) { GAME._flyKeys = {}; f.cruiseLock = 1; f.lockR = R; f.lockAgl = A; M.flyTick(0.05); }
    M.render(document.getElementById('mapCanvas'));
    return { n0: n0, n1: n1, n2: n2, cand: cand.length, bi: bi,
      agl: +((f.agl != null) ? f.agl : -1).toFixed(1),
      lit: M._globeExploreLit, LIT: M.EXPLORE_LIT, DIM: M.EXPLORE_DIM };
  });
  console.log(JSON.stringify(info));
  await p.waitForTimeout(800);
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15893-fogedge.png' });
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15893-fogedge-crop.png',
    clip: { x: 300, y: 150, width: 460, height: 320 } });
  await b.close();
  console.log('DONE');
})();
