/* v158.93 近地飞行锯齿取证 v2：日照面 + 等构建完成 + 多高度
 * 跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *   node .workbuddy/tools/probe/p_v15893_alias.js > .workbuddy/tmp/p_v15893.log 2>&1
 */
'use strict';
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

async function run(dsf, tag) {
  const b = await chromium.launch({ executablePath: EXE, headless: true,
    args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: dsf });
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'ALIAS', cityName: '灰岗', mapSeed: 20261201 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 240; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  for (let i = 0; i < 100; i++) {
    const busy = await p.evaluate(() => {
      const els = document.querySelectorAll('div');
      for (const e of els) if (e.textContent && e.textContent.indexOf('正在构建星球') >= 0) return true;
      return false;
    });
    if (!busy) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1200);
  if (process.env.HAZE) await p.evaluate(() => { window.__HZT = 1; });

  const place = async (agl, pitch, tag2, ss) => {
    await p.evaluate((v) => { window.__SS = v; window.__HZT = !!window.__HZT; }, ss == null ? null : ss);
    const info = await p.evaluate(([a, pt]) => {
      const M = GAME.map3d, C = GAME.sphere.cells;
      try { const pl = GAME.mapPlanetOf(); if (pl) pl.flyFloor = 0; } catch (e) { }
      const sd = M._sunDir || new THREE.Vector3(0, 1, 0);
      let bi = 0, bd = -9;
      for (let i = 0; i < C.length; i++) {
        const d = C[i].dir, k = d[0] * sd.x + d[1] * sd.y + d[2] * sd.z;
        if (k > bd) { bd = k; bi = i; }
      }
      const u = new THREE.Vector3(C[bi].dir[0], C[bi].dir[1], C[bi].dir[2]).normalize();
      let tan = new THREE.Vector3(0, 1, 0).cross(u);
      if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
      tan.normalize();
      const f = M._fly;
      const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
      const R = M.R + gh + a;
      if (window.__SS != null) M.SS = window.__SS;
      if (window.__HZT) M.HAZE_TEST = 1;
      M._surf = false; try { M.surfaceMode(false); } catch (e) { }
      M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: bi });
      f.phase = 'cruise'; f.active = true; f.zone = 'ground';
      f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
      f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
      f.v = 30; f.vt = 0; f.pitchMan = pt; f.pitchAbs = pt; f.right = null;
      f.cruiseLock = 1; f.lockR = R; f.lockAgl = a; f.approach = 0; f.floorOn = 0;
      f.camPitchOff = pt * 0.5;
      for (let i = 0; i < 18; i++) { GAME._flyKeys = {}; f.cruiseLock = 1; f.lockR = R; f.lockAgl = a; M.flyTick(0.05); }
      M.render(document.getElementById('mapCanvas'));
      const cv = document.getElementById('mapCanvas');
      return { dpr: window.devicePixelRatio, cssW: cv.clientWidth, cssH: cv.clientHeight,
        bufW: cv.width, bufH: cv.height, ss: (M.ssaaOf ? M.ssaaOf(cv.width, cv.height) : null), near: +M._cam.near.toFixed(3), far: +M._cam.far.toFixed(0),
        agl: +((f.agl != null) ? f.agl : -1).toFixed(1), cell: bi, dot: +bd.toFixed(2),
        aa: (function () { try { return M._r3ctx ? null : null; } catch (e) { return null; } })() };
    }, [agl, pitch]);
    await p.waitForTimeout(700);
    await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15893-' + tag + '-' + tag2 + '.png' });
    await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15893-' + tag + '-' + tag2 + '-crop.png',
      clip: { x: 300, y: 180, width: 420, height: 280 } });
    console.log('[' + tag + '/' + tag2 + '] ' + JSON.stringify(info));
  };

  const SSV = process.env.SSV ? +process.env.SSV : null;
  await place(12, -0.06, 'agl12', SSV);
  await place(30, -0.20, 'agl30', SSV);
  /* 极低空平飞：地平线在画面中，观察山脊/岸线 */
  await place(6, -0.02, 'agl6', SSV);

  const fps = await p.evaluate(() => {
    const M = GAME.map3d, cv = document.getElementById('mapCanvas');
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) M.render(cv);
    return +(20000 / (performance.now() - t0)).toFixed(1);
  });
  console.log('[' + tag + '] render fps(sw)=' + fps);
  await b.close();
}

(async () => {
  const only = process.env.ONLY || '';
  if (!only || only === 'dpr1') await run(1, 'dpr1');
  if (!only || only === 'dpr15') await run(1.5, 'dpr15');
  console.log('DONE');
})();
