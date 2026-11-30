'use strict';
/* shot_daynight.js —— 昼夜三机位实拍（昼面正对太阳 / 晨昏线 / 夜面） */
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const OUT = 'E:/Deepseekdb/.workbuddy/shots/dn-';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1180, height: 660 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'DN', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  /* place(k)：沿太阳方向旋转 k 度（0=正对太阳=正午；90=晨昏线；180=夜面正中）
     低空 70m、相机略抬头（看得到天空与地平线） */
  const place = (k) => p.evaluate((deg) => {
    const M = GAME.map3d;
    if (!M._fly) M.flyTick(0.016, {});
    const sd = GAME.system.sunDir();
    const s = new THREE.Vector3(sd[0], sd[1], sd[2]).normalize();
    /* 找一个与太阳垂直的轴来旋转 */
    let axis = new THREE.Vector3(0, 1, 0).cross(s);
    if (axis.lengthSq() < 1e-6) axis = new THREE.Vector3(1, 0, 0);
    axis.normalize();
    const u = s.clone().applyAxisAngle(axis, deg * Math.PI / 180).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + 70;
    let tan = new THREE.Vector3(0, 1, 0).cross(u);
    if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    const f = M._fly;
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R];
    f.holdR = R; f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
    f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.camPitchOff = 0.12; f.cruiseLock = 1; f.lockR = R; f.floor = 0;
    GAME._flyKeys = {};
    for (let i2 = 0; i2 < 12; i2++) M.flyTick(0.05);
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    const lp = M.lightProbe ? M.lightProbe() : {};
    return { deg: deg, dotCam: lp.dotCam, term: lp.term, night: lp.night, agl: +(f.agl || 0).toFixed(0) };
  }, k);

  for (const [deg, tag] of [[0, 'A-noon'], [62, 'B-dusk'], [95, 'C-terminator'], [180, 'D-night']]) {
    const info = await place(deg);
    await p.waitForTimeout(1100);
    await p.screenshot({ path: OUT + tag + '.jpg', type: 'jpeg', quality: 92 });
    console.log(tag, JSON.stringify(info));
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(2); });
