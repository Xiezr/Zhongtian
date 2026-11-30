const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1180, height: 680 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'V83', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1600);

  /* 相机对准某只怪：把飞行器摆在怪外侧 agl 处、机头朝怪 */
  /* side = 机头绕径向偏转的弧度。为什么需要：相机永远在飞行器正后方，
     怪若在正前方就会被**玩家自己的机体**挡住（实测海怪 90% 被青色菱形盖住，
     看上去"根本没生成"）。偏 17° 后怪落到画面侧方，一眼可见。 */
  const aimAt = (domain, agl, pitch, back, side) => p.evaluate(([dom, a, pt, bk, sd]) => {
    const M = GAME.map3d, MO = GAME.mobs;
    M.buildMobs();
    /* 关键：本例要**贴脸看怪**，临时关掉这颗星的禁飞区（否则被抬到 40m，怪只剩几个像素）。
       这是演示用，不改存档也不改默认值。 */
    /* ⚠️ 关禁飞区要改**存档星球记录**（`state.planets[i]`）—— 那是玩家/关卡唯一会碰的对象。
       v158.83 之前这个通道不被 floorOf 认，改了不生效（于是"贴脸拍怪"永远被抬到 40m）。 */
    try { const pl = GAME.mapPlanetOf(); if (pl) pl.flyFloor = 0; } catch (e) { }
    const m = MO.list().filter(x => x.domain === dom)[0];
    if (!m) return { err: 'no-' + dom };
    const u = new THREE.Vector3(m.dir[0], m.dir[1], m.dir[2]).normalize();
    let tan = new THREE.Vector3(0, 1, 0).cross(u);
    if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    /* 相机位：沿切向退 bk 米（球面弧度换算），抬高 a 米 */
    const back2 = u.clone().addScaledVector(tan, -bk / M.R).normalize();
    const gh = M._groundAtUnit([back2.x, back2.y, back2.z]) || 0;
    const R = M.R + gh + a;
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.setPlayerPose({ dir: [back2.x, back2.y, back2.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    const f = M._fly;
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [back2.x * R, back2.y * R, back2.z * R]; f.holdR = R;
    var _h = tan.clone();
    if (sd) {
      var _q = new THREE.Quaternion().setFromAxisAngle(u, sd);
      _h.applyQuaternion(_q).normalize();
    }
    f.head = [_h.x, _h.y, _h.z]; f.up = [back2.x, back2.y, back2.z];
    f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.cruiseLock = 1; f.lockR = R; f.lockAgl = a; f.approach = 0; f.floorOn = 0;
    f.camPitchOff = pt;
    GAME._flyKeys = {};
    for (let i = 0; i < 20; i++) { GAME._flyKeys = {}; f.cruiseLock = 1; f.lockR = R; M.flyTick(0.05); }
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    return { kind: m.kind, agl: +(f.agl || 0).toFixed(1), floor: M.flyFloor(), n: MO.list().length,
      meshAgl: +((M.mobHeightOf(m)) - M.R).toFixed(1) };
  }, [domain, agl, pitch, back, side || 0]);

  const shots = [];
  /* ① 陆怪贴脸：6m 高、退 9m、俯 22° */
  let r1 = await aimAt('land', 5, -0.42, 7, 0.36);
  await p.waitForTimeout(900);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/v15883-A-mob-land.jpg', type: 'jpeg', quality: 92 });
  shots.push(['land', r1]);

  /* ② 海怪：水面上 5m、退 10m */
  let r2 = await aimAt('sea', 4, -0.40, 7, 0.42);
  await p.waitForTimeout(900);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/v15883-B-mob-sea.jpg', type: 'jpeg', quality: 92 });
  shots.push(['sea', r2]);

  /* ③ 空怪：相机也抬到 60m 附近（怪本身在 55m） */
  let r3 = await aimAt('air', 58, -0.12, 11, 0.34);
  await p.waitForTimeout(900);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/v15883-C-mob-air.jpg', type: 'jpeg', quality: 92 });
  shots.push(['air', r3]);

  /* ④ 禁飞区：恢复默认下限，从 6m 起步看它抬升 + HUD 金色 */
  const r4 = await p.evaluate(() => {
    const M = GAME.map3d;
    try { const pl = GAME.mapPlanetOf(); if (pl) delete pl.flyFloor; } catch (e) { }
    const pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    let tan = new THREE.Vector3(0, 1, 0).cross(u);
    if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    const R = M.R + gh + 6;
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    const f = M._fly;
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
    f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.cruiseLock = 0; f.lockR = null; f.lockAgl = null; f.approach = 0; f.floorOn = 0; f.floorHold = 0;
    f.camPitchOff = -0.30;
    GAME._flyKeys = {};
    /* 只跑 ~0.35s：停在"正在被抬升"的中途，HUD 才会显示金色"已自动抬升" */
    for (let i = 0; i < 7; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
    try { M.render(document.getElementById('mapCanvas')); } catch (e) { }
    return { agl: +(f.agl || 0).toFixed(1), floor: M.flyFloor(), on: !!f.floorOn,
      want: +(f.wantAgl || 0).toFixed(1) };
  });
  await p.waitForTimeout(700);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/v15883-D-floor.jpg', type: 'jpeg', quality: 92 });
  shots.push(['floor', r4]);

  /* ⑤ 跃迁抵达（新版会真落地，落点 90m 高空俯视新星） */
  const r5 = await p.evaluate(() => {
    const M = GAME.map3d, st = GAME.state;
    let p2 = null;
    for (const x of (st.planets || [])) { if (x && x.id !== GAME.mapPlanetOf().id) { p2 = x; break; } }
    if (!p2) p2 = GAME.addPlanet({ seed: (st.map && st.map.seed || 20261129) + 77, params: { surface: 'barren' } });
    const wr = M.warpTo(p2.id);
    if (!wr.ok) return { err: wr.msg };
    const cvEl = document.getElementById('mapCanvas');
    for (let i = 0; i < 300; i++) {
      if (!M.warpState().on) break;
      M._warpTick(0.05);
      try { M.render(cvEl); } catch (e) { }
    }
    const f = M._fly;
    return { pid: GAME.mapPlanetOf().id, name: p2.name, agl: +(f.agl || 0).toFixed(0),
      floor: M.flyFloor(), phase: f.phase };
  });
  await p.waitForTimeout(1000);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/v15883-E-arrive.jpg', type: 'jpeg', quality: 92 });
  shots.push(['arrive', r5]);

  console.log(JSON.stringify(shots, null, 1));
  await b.close();
})();
