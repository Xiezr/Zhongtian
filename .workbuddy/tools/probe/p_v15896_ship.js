/* v158.96 飞行态相机跟随验收（老板「我的屏幕上没有出现飞行器」）
 * 判据：接管时相机离机数百米 → 收敛后距离 ≤ 档位距离×1.9，且机体 NDC 落在屏幕内。
 * 跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *   node .workbuddy/tools/probe/p_v15896_ship.js > .workbuddy/tmp/p_v15896.log 2>&1
 */
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: 'S', cityName: '灰岗', mapSeed: 20260101 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 240; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);

  const setup = await p.evaluate(() => {
    const M = GAME.map3d;
    const c = (GAME.state.cities || [])[0];
    const u = new THREE.Vector3(...GAME.sphere.cells[c.ci].dir).normalize();
    let tan = new THREE.Vector3(0, 1, 0).cross(u); if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    const f = M._fly;
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + 500;                    /* 像老板那样：离地 500m */
    M._surf = false;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: c.ci });
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
    f.v = 66; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.cruiseLock = 1; f.lockR = R; f.lockAgl = 500; f.approach = 0; f.floorOn = 0;
    /* 模拟"从地面起飞"的接管：相机此刻在人物位置附近（低空） */
    M._cam.position.copy(new THREE.Vector3(u.x * (M.R * 2.9), u.y * (M.R * 2.9), u.z * (M.R * 2.9)));
    if (M.camRig) { M.camRig.free = true; M.camRig.offset = null; M.camRig.q = null; }
    for (let i = 0; i < 12; i++) { GAME._flyKeys = {}; M.flyTick(0.05); M.render(document.getElementById('mapCanvas')); }
    return { agl: +(f.agl || 0).toFixed(0), camAgl: M._rAlt == null ? null : +M._rAlt.toFixed(0) };
  });
  console.log('setup', JSON.stringify(setup));
  const rows = [];
  for (let i = 0; i < 10; i++) {
    await p.waitForTimeout(200);
    rows.push(await p.evaluate(() => {
      const M = GAME.map3d, f = M._fly, cp = M._cam.position;
      const sp = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
      const proj = sp.clone().project(M._cam);
      const d = cp.distanceTo(sp);
      return { agl: +(f.agl || 0).toFixed(0), d: +d.toFixed(1),
        free: !!(M.camRig && M.camRig.free), off: M.camRig && M.camRig.offset ? +M.camRig.offset.length().toFixed(1) : null,
        ndc: [+proj.x.toFixed(2), +proj.y.toFixed(2)] };
    }));
  }
  rows.forEach((r, i) => console.log(i, JSON.stringify(r)));
  var last = rows[rows.length - 1];
  var okD = last.d <= 26 * 1.9 + 2;
  var okN = Math.abs(last.ndc[0]) <= 1 && Math.abs(last.ndc[1]) <= 1;
  console.log('A1 相机收敛到档位距离内: ' + (okD ? 'PASS' : 'FAIL') + ' d=' + last.d);
  console.log('A2 机体在屏幕内(NDC): ' + (okN ? 'PASS' : 'FAIL') + ' ndc=' + JSON.stringify(last.ndc));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/v15896-ship.png' });
  await b.close();
})();
