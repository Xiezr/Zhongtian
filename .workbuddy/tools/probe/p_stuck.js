'use strict';
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => { GAME.newGame({ name: 'Stuck', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.sphere))) break; await sleep(250); }
  await sleep(1200);
  const pose = () => p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose ? M.playerPose() : null, D = GAME.district;
    return { dir: pp ? pp.dir.map(x => +x.toFixed(5)) : null,
      surf: !!M._surf, follow: !!M.FOLLOW,
      dActive: !!(D && D.active), dpos: (D && D.pos) ? [+D.pos.x.toFixed(3), +D.pos.z.toFixed(3)] : null,
      keys: Object.keys(GAME._keys || {}).slice(0, 8), view: GAME.ui.view };
  });
  const arc = (a, b) => {
    if (!a || !b) return null;
    var d = a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; d = Math.max(-1, Math.min(1, d));
    return +(Math.acos(d) * 300).toFixed(2);
  };
  const walk = async (key, ms) => { await p.keyboard.down(key); await sleep(ms); await p.keyboard.up(key); await sleep(300); };

  /* 1) 地表 */
  await p.evaluate(() => { try { GAME.map3d.surfaceMode(true); } catch (e) { } });
  await sleep(1800);
  const s0 = await pose();
  await walk('w', 900);
  const s1 = await pose();
  /* 2) 街区 */
  const dEnter = await p.evaluate(() => {
    try {
      const M = GAME.map3d, D = GAME.district, c = GAME.currentCity(), SP = GAME.sphere;
      const dir = SP.cells[c.ci].dir;
      M.setFollow(true);
      M.setPlayerPose({ dir: [dir[0],dir[1],dir[2]], h: M._groundAtUnit(dir) || 0, yaw: 0, v: [0,0,0], ci: c.ci });
      return { ok: !!(D && D.enter && (D.enter(c.ci, c) || {}).ok !== false), active: !!D.active };
    } catch (e) { return { err: String(e && e.message) }; }
  });
  await sleep(1200);
  const d0 = await pose();
  await walk('w', 900);
  const d1 = await pose();
  await walk('ArrowUp', 900);
  const d2 = await pose();
  console.log(JSON.stringify({ s0, s1, surfArc: arc(s0.dir, s1.dir),
    dEnter, d0, d1, d2, districtMove: d0.dpos && d1.dpos ? +Math.hypot(d1.dpos[0]-d0.dpos[0], d1.dpos[1]-d0.dpos[1]).toFixed(3) : null,
    districtMoveArrow: d1.dpos && d2.dpos ? +Math.hypot(d2.dpos[0]-d1.dpos[0], d2.dpos[1]-d1.dpos[1]).toFixed(3) : null,
    errs }, null, 1));
  await b.close();
})();
