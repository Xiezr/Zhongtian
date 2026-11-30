const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const OUT = 'E:/Deepseekdb/.workbuddy/shots/qa/';
const fs = require('fs');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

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
    GAME.newGame({ name: 'QA', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1800);

  const report = { camera: [], daynight: [], surface: [], errs: [] };

  /* ============================================================
   * G2 相机环视：近地巡航，机头分别朝 8 个方位
   * 检查：地平线是否在画面上半 / 天空占比 / 有没有黑边或穿模
   * ============================================================ */
  const placeAt = (deg, pitchOff, agl) => p.evaluate(([d0, pt, a]) => {
    const M = GAME.map3d;
    if (!M._fly) M.flyTick(0.016);
    const pp = M.playerPose();
    const up = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    /* 以当地"北"为 0°，绕径向旋转 d0 得到机头方向 */
    let n = new THREE.Vector3(0, 1, 0).cross(up);
    if (n.lengthSq() < 1e-6) n = new THREE.Vector3(1, 0, 0);
    n.normalize();
    const head = n.clone().applyAxisAngle(up, d0 * Math.PI / 180).normalize();
    const gh = M._groundAtUnit([up.x, up.y, up.z]) || 0;
    const R = M.R + gh + a;
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.setPlayerPose({ dir: [up.x, up.y, up.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    const f = M._fly;
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [up.x * R, up.y * R, up.z * R]; f.holdR = R;
    f.head = [head.x, head.y, head.z]; f.up = [up.x, up.y, up.z];
    f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.cruiseLock = 1; f.lockR = R; f.lockAgl = a; f.approach = 0;
    f.camPitchOff = pt; f.floorOn = 0; f.floorHold = 0;
    GAME._flyKeys = {};
    return { deg: d0, agl: a };
  }, [deg, pitchOff, agl]);

  for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
    /* 关掉禁飞区，才能稳定停在 60m 做环视（否则被抬到 40+ 也不影响，但高度会漂） */
    await p.evaluate(() => { try { const pl = GAME.mapPlanetOf(); if (pl) pl.flyFloor = 0; } catch (e) { } });
    await placeAt(deg, -0.22, 65);
    await p.waitForTimeout(750);
    const r = await p.evaluate(() => {
      const M = GAME.map3d, f = M._fly;
      return { deg: null, agl: +(f.agl || 0).toFixed(0), pitch: +((f.pitchMan || 0) * 180 / Math.PI).toFixed(1) };
    });
    await p.screenshot({ path: OUT + 'cam-' + String(deg).padStart(3, '0') + '.jpg', type: 'jpeg', quality: 88 });
    report.camera.push({ deg: deg, agl: r.agl });
  }

  /* G2 结束：把临时关掉的禁飞区恢复 —— 否则后面 G4 量到的 floor 全是 0
     （第一版就是这样，五张表面图的 floor 全是 0，等于没测）。 */
  await p.evaluate(() => { try { const pl = GAME.mapPlanetOf(); if (pl) delete pl.flyFloor; } catch (e) { } });

  /* ============================================================
   * G3 昼夜：绕太阳方向 8 个经度（0=正对太阳，180=正背面）
   * ============================================================ */
  for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
    await p.evaluate((d0) => {
      const M = GAME.map3d;
      const sd = GAME.system.sunDir();
      const s = new THREE.Vector3(sd[0], sd[1], sd[2]).normalize();
      let ax = new THREE.Vector3(0, 1, 0).cross(s);
      if (ax.lengthSq() < 1e-6) ax = new THREE.Vector3(1, 0, 0);
      ax.normalize();
      const u = s.clone().applyAxisAngle(ax, d0 * Math.PI / 180).normalize();
      const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
      const R = M.R + gh + 80;
      /* 机头朝太阳切向，能同时看到天与地 */
      const sv = s.clone();
      const tanS = sv.addScaledVector(u, -sv.dot(u));
      if (tanS.lengthSq() < 1e-6) tanS.set(1, 0, 0);
      tanS.normalize();
      M._surf = false; try { M.surfaceMode(false); } catch (e) { }
      M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
      const f = M._fly;
      f.phase = 'cruise'; f.active = true; f.zone = 'ground';
      f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
      f.head = [tanS.x, tanS.y, tanS.z]; f.up = [u.x, u.y, u.z];
      f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
      f.cruiseLock = 1; f.lockR = R; f.lockAgl = 80; f.camPitchOff = -0.12;
      f.approach = 0; f.floorOn = 0; f.floorHold = 0;
      GAME._flyKeys = {};
      if (M._skyTexTick) M._skyTexTick(true);
    }, deg);
    await p.waitForTimeout(750);
    await p.screenshot({ path: OUT + 'dn-' + String(deg).padStart(3, '0') + '.jpg', type: 'jpeg', quality: 88 });
    report.daynight.push({ deg: deg });
  }

  /* ============================================================
   * G4 五种表面：切 surface，各拍一张 + 记录 floor / 天色
   * ============================================================ */
  for (const surf of ['terran', 'ocean', 'barren', 'star', 'float']) {
    const r = await p.evaluate((sf) => {
      const M = GAME.map3d;
      try {
        if (GAME.mapSphere && GAME.mapSphere.setPlanet) {
          GAME.mapSphere.setPlanet((GAME.state.map && GAME.state.map.seed) || 20261129,
            { surface: sf });
        }
        M.rebuild();
      } catch (e) { return { err: String(e.message).slice(0, 80) }; }
      return { surf: sf, floor: M.flyFloor(), kind: (GAME.surface && GAME.surface.currentKind) ? GAME.surface.currentKind() : null };
    }, surf);
    await p.waitForTimeout(2200);
    await p.evaluate(() => {
      const M = GAME.map3d, f = M._fly;
      const pp = M.playerPose();
      const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
      const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
      const R = M.R + gh + 70;
      let tan = new THREE.Vector3(0, 1, 0).cross(u);
      if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
      tan.normalize();
      M._surf = false; try { M.surfaceMode(false); } catch (e) { }
      M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
      f.phase = 'cruise'; f.active = true; f.zone = 'ground';
      f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
      f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
      f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
      f.cruiseLock = 1; f.lockR = R; f.lockAgl = 70; f.camPitchOff = -0.24;
      f.approach = 0; f.floorOn = 0; f.floorHold = 0;
      GAME._flyKeys = {};
      if (M._skyTexTick) M._skyTexTick(true);
    });
    await p.waitForTimeout(900);
    await p.screenshot({ path: OUT + 'surf-' + surf + '.jpg', type: 'jpeg', quality: 88 });
    report.surface.push(r);
  }

  report.errs = errs.slice(0, 5);
  console.log(JSON.stringify(report, null, 1));
  await b.close();
})();
