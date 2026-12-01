/* v159.0 诊断：飞行器到底在不在场景里（老板「仍然没有看到飞行器，不是相机的问题」）
 * 输出：mesh 是否存在/可见/位置/缩放/父节点/几何量 · 观察判据 · 星球 id · 视锥内? · drawcall
 */
'use strict';
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const logs = [];
  p.on('pageerror', e => logs.push('PAGE ' + e.message.slice(0, 200)));
  p.on('console', m => { const t = m.text(); if (/ship|glb|GLB|加载|error/i.test(t)) logs.push(t.slice(0, 160)); });
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: 'SHIP', cityName: '灰岗', mapSeed: 20260101 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 240; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(2500);

  const dump = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const sm = M._shipMesh, sc = M._scene ? M._scene() : null;
    let inScene = false, verts = 0, matType = null, parentName = null, worldY = null;
    if (sm) {
      inScene = !!(sc && sm.parent === sc);
      parentName = sm.parent ? (sm.parent.name || sm.parent.type) : null;
      if (sm.geometry && sm.geometry.attributes && sm.geometry.attributes.position) {
        verts = sm.geometry.attributes.position.count;
      }
      matType = sm.material ? (sm.material.type + (sm.material.visible === false ? '(hidden)' : '')) : 'null';
      const wp = new THREE.Vector3(); sm.getWorldPosition(wp); worldY = +wp.length().toFixed(1);
    }
    /* 视锥判定 */
    let inFrustum = null, ndc = null;
    try {
      if (sm && M._cam) {
        const fr = new THREE.Frustum();
        fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(M._cam.projectionMatrix, M._cam.matrixWorldInverse));
        inFrustum = fr.intersectsObject(sm);
        const wp = new THREE.Vector3(); sm.getWorldPosition(wp);
        const v = wp.project(M._cam);
        ndc = [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
      }
    } catch (e) { }
    return {
      phase: f.phase, active: f.active,
      flyPos: f.pos ? f.pos.map(n => +n.toFixed(1)) : null,
      ship: sm ? {
        visible: sm.visible, pos: [+sm.position.x.toFixed(1), +sm.position.y.toFixed(1), +sm.position.z.toFixed(1)],
        scale: [+sm.scale.x.toFixed(2), +sm.scale.y.toFixed(2), +sm.scale.z.toFixed(2)],
        inScene, parentName, verts, matType, worldR: worldY,
        frustumCulled: sm.frustumCulled
      } : null,
      glb: M._shipGlb ? { state: M._shipGlb.state, err: M._shipGlb.err || null, verts: M._shipGlb.verts || null } : null,
      observeOther: M._observeOther ? M._observeOther() : null,
      mapPlanetId: (GAME.state || {}).mapPlanetId, activePlanet: (GAME.state || {}).activePlanet,
      camPos: M._cam ? [+M._cam.position.x.toFixed(0), +M._cam.position.y.toFixed(0), +M._cam.position.z.toFixed(0)] : null,
      camR: M._cam ? +M._cam.position.length().toFixed(0) : null,
      inFrustum, ndc,
      calls: M._renderer && M._renderer.info ? M._renderer.info.render.calls : null
    };
  });

  console.log('DOCK ' + JSON.stringify(await dump(), null, 0));
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v1590-A-dock.png' });

  /* 上机 + 升空 */
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const u = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]).normalize();
    let tan = new THREE.Vector3(0, 1, 0).cross(u); if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    const d2 = u.clone().addScaledVector(tan, 3 / M.R).normalize();
    const gh = M._groundAtUnit([d2.x, d2.y, d2.z]) || 0;
    M.setPlayerPose({ dir: [d2.x, d2.y, d2.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
  });
  await p.waitForTimeout(400);
  await p.click('#mapCanvas', { position: { x: 640, y: 420 } }).catch(() => { });
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(700);
  await p.keyboard.press('KeyR');
  await p.waitForTimeout(2600);
  console.log('FLY  ' + JSON.stringify(await dump(), null, 0));
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v1590-B-fly.png' });

  console.log('LOGS ' + JSON.stringify(logs.slice(0, 6)));
  await b.close();
})();
