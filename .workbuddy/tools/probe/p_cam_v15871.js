'use strict';
/* v158.71 相机几何实测：屏幕上地平线在哪、机体在哪、视线俯角到底多少 */
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'C71', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  const put = (v, alt) => p.evaluate(({ v, a }) => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false;
    const uu = new THREE.Vector3(-0.565, -0.276, -0.778).normalize();
    const gh = M._groundAtUnit([uu.x, uu.y, uu.z]) || 0;
    const r = M.R + gh + a;
    let fw = new THREE.Vector3(0, 0, -1).addScaledVector(uu, -uu.dot(new THREE.Vector3(0, 0, -1)));
    fw.normalize();
    f.pos = [uu.x * r, uu.y * r, uu.z * r];
    f.head = [fw.x, fw.y, fw.z]; f.up = [uu.x, uu.y, uu.z];
    f.holdR = r; f.v = v; f.sink = 0; f.altRate = 0; f.lowOn = 0;
    f.aim = null; f.nx = 0; f.ny = 0;
    f.turnRate = 0; f.rateYaw = 0; f.ratePitch = 0; f.rateRoll = 0;
    f.phase = 'cruise'; f.phaseT = 0; f.active = true;
    f.camTail = [-fw.x, -fw.y, -fw.z];
    f.zone = 'ground'; f.thrT = 0; f.thrN = 0; f.thrIdle = 0; f.entryT = 0; f.levelAt = 0;
    f.camOrbit = 0; f.camPitchOff = 0; f.goto = null; f.landV0 = null; f.gearSmooth = 0;
    M._lastAct = Date.now();
    try { M.paintShip && M.paintShip(); } catch (e) { }
  }, { v, a: alt });

  const geo = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly, cam = M._cam, fc = M._flyCam;
    const ship = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    /* 相机实际朝向 */
    const dirCam = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const camR = cam.position.clone().normalize();
    const camPitch = Math.asin(Math.max(-1, Math.min(1, -dirCam.dot(camR)))) * 180 / Math.PI;
    /* 屏幕投影：机体 / 相机前方水平 200m 的"地平线参考点" */
    const pc = ship.clone().project(cam);
    /* 地平线参考：从相机沿其水平前向走 400m 的点（球面上方） */
    const fwdH = dirCam.clone().addScaledVector(camR, -dirCam.dot(camR)).normalize();
    const horiz = cam.position.clone().addScaledVector(fwdH, 400);
    const ph = horiz.project(cam);
    return {
      v: +f.v.toFixed(1), fov: cam.fov, aspect: +cam.aspect.toFixed(3),
      camPitch: +camPitch.toFixed(2),
      lookPitch: fc ? +(Math.asin(Math.max(-1, Math.min(1, -new THREE.Vector3(fc.look[0], fc.look[1], fc.look[2]).dot(camR)))) * 180 / Math.PI).toFixed(2) : null,
      shipScreenY: +((1 - pc.y) / 2).toFixed(3),
      horizScreenY: +((1 - ph.y) / 2).toFixed(3),
      camR: +cam.position.length().toFixed(2),
      shipR: +ship.length().toFixed(2)
    };
  });

  await put(14, 14); await p.waitForTimeout(1800);
  console.log('v14 :', JSON.stringify(await geo()));
  await put(45, 60); await p.waitForTimeout(2500);
  console.log('v45 :', JSON.stringify(await geo()));
  await put(0, 12); await p.waitForTimeout(1800);
  console.log('v0  :', JSON.stringify(await geo()));
  await b.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e && e.stack || e); process.exit(2); });
