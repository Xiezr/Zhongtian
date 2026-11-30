/* v158.93 验收截图：近地飞行（夜/日）+ 地表（确认雾不在脚下）
 * 跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *   node .workbuddy/tools/probe/p_v15893_accept.js > .workbuddy/tmp/p_v15893_accept.log 2>&1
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
    GAME.newGame({ name: 'ACC', cityName: '灰岗', mapSeed: 20261201 });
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
  await p.waitForTimeout(1500);

  const fly = async (agl, tag) => {
    const info = await p.evaluate((a) => {
      const M = GAME.map3d, C = GAME.sphere.cells;
      try { const pl = GAME.mapPlanetOf(); if (pl) pl.flyFloor = 0; } catch (e) { }
      /* 用**城市所在格**（有建筑与植被，最接近老板实机看到的画面） */
      const c = (GAME.state.cities || [])[0];
      const ci = (c && c.ci != null) ? c.ci : 0;
      const u = new THREE.Vector3(C[ci].dir[0], C[ci].dir[1], C[ci].dir[2]).normalize();
      let tan = new THREE.Vector3(0, 1, 0).cross(u);
      if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
      tan.normalize();
      const f = M._fly;
      const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
      const R = M.R + gh + a;
      M._surf = false; try { M.surfaceMode(false); } catch (e) { }
      M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: ci });
      f.phase = 'cruise'; f.active = true; f.zone = 'ground';
      f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
      f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
      f.v = 22; f.vt = 0; f.pitchMan = -0.05; f.pitchAbs = -0.05; f.right = null;
      f.cruiseLock = 1; f.lockR = R; f.lockAgl = a; f.approach = 0; f.floorOn = 0;
      f.camPitchOff = -0.04;
      for (let i = 0; i < 20; i++) { GAME._flyKeys = {}; f.cruiseLock = 1; f.lockR = R; f.lockAgl = a; M.flyTick(0.05); }
      /* 注意：雾的强度有 0.25s 一阶平滑，同一帧里连调 render 的 dt≈0 → k 不会涨。
         所以这里只渲一帧，剩下的真实时间由外层 await 推进。 */
      const cv = document.getElementById('mapCanvas');
      return { agl: +((f.agl != null) ? f.agl : -1).toFixed(1), ss: +M.ssaaOf(cv.width, cv.height),
        css: cv.clientWidth + 'x' + cv.clientHeight, hz: M._hz ? { n: +M._hz.near.value.toFixed(1), f: +M._hz.far.value.toFixed(1), k: +M._hz.k.value.toFixed(2),
          col: [+M._hz.col.value.x.toFixed(3), +M._hz.col.value.y.toFixed(3), +M._hz.col.value.z.toFixed(3)] } : null };
    }, agl);
    for (let i = 0; i < 40; i++) {
      await p.evaluate(() => { try { GAME.map3d.render(document.getElementById('mapCanvas')); } catch (e) { } });
      await p.waitForTimeout(40);
    }
    await p.waitForTimeout(300);
    const hz2 = await p.evaluate(() => ({ k: +GAME.map3d._hz.k.value.toFixed(3) }));
    await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15893-ACC-' + tag + '.png' });
    info.k2 = hz2.k;
    console.log('[' + tag + '] ' + JSON.stringify(info));
  };

  await fly(24, 'fly-low');
  await fly(80, 'fly-mid');

  /* 地表：确认雾 k=0（脚下不糊） */
  const gnd = await p.evaluate(() => {
    const M = GAME.map3d;
    try { M.surfaceMode(true); } catch (e) { }
    M._surf = true;
    return { surf: !!M._surf };
  });
  for (let i = 0; i < 40; i++) {
    await p.evaluate(() => { try { GAME.map3d.render(document.getElementById('mapCanvas')); } catch (e) { } });
    await p.waitForTimeout(40);
  }
  gnd.k = await p.evaluate(() => +GAME.map3d._hz.k.value.toFixed(3));
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v15893-ACC-ground.png' });
  console.log('[ground] ' + JSON.stringify(gnd));
  await b.close();
  console.log('DONE');
})();
