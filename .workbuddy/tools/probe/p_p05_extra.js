'use strict';
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME || 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => { GAME.newGame({ name: 'Nav2', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.map3d._fly))) break; await sleep(250); }
  await sleep(1200);

  /* ① 到达正测：把船放到目标点上，应提示已抵达并清 goto */
  const arr = await p.evaluate(async () => {
    const M = GAME.map3d, c = GAME.currentCity();
    const t = M.navTargetOf(c);
    if (!t) return { err: 'no target' };
    const f = M._fly;
    f.pos = [t.pos3D[0], t.pos3D[1], t.pos3D[2]];
    f.phase = 'cruise'; f.active = true; f.v = 0; f.vt = 0;
    M.flyGotoCity();
    await new Promise(r => setTimeout(r, 600));
    const el = document.getElementById('toast');
    return { goto: f.goto ? 'on' : 'null', nav: !!f.navTarget, toast: el ? el.textContent.slice(-40) : '' };
  });
  console.log('ARRIVE', JSON.stringify(arr));

  /* ② 方向 10s：每 100ms 绕径向转 5°，采样 dir8，统计相邻扇区跳变 */
  const dirstat = await p.evaluate(async () => {
    const M = GAME.map3d, f = M._fly, R = M.R || 300;
    const d = GAME.sphere.cells[GAME.currentCity().ci].dir;
    const r = R + 2000;
    f.pos = [d[0] * r, d[1] * r, d[2] * r];
    f.phase = 'cruise'; f.active = true; f.v = 0; f.vt = 0; f.goto = null; f.navTarget = null;
    const names = ['前', '右前', '右', '右后', '后', '左后', '左', '左前'];
    const up = new THREE.Vector3(d[0], d[1], d[2]).normalize();
    let hd = new THREE.Vector3(0, 1, 0).cross(up); if (hd.lengthSq() < 1e-6) hd.set(1, 0, 0);
    hd.normalize();
    const a0 = Math.atan2(hd.dot(new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), up).normalize()), hd.dot(new THREE.Vector3(0, 1, 0).addScaledVector(up, -up.y).normalize()));
    const seq = [];
    for (let i = 0; i < 100; i++) {
      hd.applyAxisAngle(up, 5 * Math.PI / 180).normalize();
      f.head = [hd.x, hd.y, hd.z]; f.up = [up.x, up.y, up.z];
      const st = M._flyNavState();
      seq.push(st && st.dir8);
      await new Promise(r => setTimeout(r, 100));
    }
    let maxJump = 0, changes = 0, prev = -1;
    for (const s of seq) {
      const ix = names.indexOf(s); if (ix < 0) continue;
      if (prev >= 0) {
        let dlt = Math.abs(ix - prev); if (dlt > 4) dlt = 8 - dlt;
        if (dlt > maxJump) maxJump = dlt;
        if (dlt) changes++;
      }
      prev = ix;
    }
    return { samples: seq.length, changes, maxSectorJump: maxJump, first: seq.slice(0, 5), last: seq.slice(-5) };
  });
  console.log('DIR10S', JSON.stringify(dirstat));

  /* ③ 距太阳钳制：把船放到远大于 50km 处，等一帧 tick，读距太阳 */
  const clamp = await p.evaluate(async () => {
    const M = GAME.map3d, f = M._fly, SYS = GAME.system;
    const sc = SYS.sunCenter();
    f.pos = [sc[0] * 3, sc[1] * 3, sc[2] * 3];
    f.phase = 'cruise'; f.active = true; f.v = 80; f.vt = 80; f.goto = null; f.navTarget = null;
    f.head = [sc[0] / Math.hypot(sc[0], sc[1], sc[2]), sc[1] / Math.hypot(sc[0], sc[1], sc[2]), sc[2] / Math.hypot(sc[0], sc[1], sc[2])];
    f.up = f.head.slice();
    await new Promise(r => setTimeout(r, 500));
    const dx = f.pos[0] - sc[0], dy = f.pos[1] - sc[1], dz = f.pos[2] - sc[2];
    return { SPACE_R: SYS.SPACE_R, distSun: +Math.hypot(dx, dy, dz).toFixed(1) };
  });
  console.log('CLAMP', JSON.stringify(clamp));
  await b.close();
})().catch(e => { console.error(e.stack); process.exit(1); });
