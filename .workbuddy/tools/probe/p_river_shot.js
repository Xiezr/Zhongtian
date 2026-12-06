'use strict';
/* 河流 ribbon 视觉抽查：站到河道格，截近景 */
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => { GAME.newGame({ name: 'River', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.sphere))) break; await sleep(250); }
  await sleep(1200);
  const pick = await p.evaluate(() => {
    const SP = GAME.sphere, w = SP.ensureWater ? SP.ensureWater() : {};
    let best = -1, bestN = 0;
    for (const k in w) {
      const ci = +k;
      if (!w[ci] || w[ci].kind !== 'river') continue;
      const nb = (SP.adj && SP.adj[ci]) || [];
      let n = 0;
      for (const x of nb) if (w[x] && w[x].kind === 'river') n++;
      if (n > bestN) { bestN = n; best = ci; }
      if (n >= 2) break;
    }
    return { ci: best, riverNeighbors: bestN };
  });
  if (pick.ci < 0) { console.log(JSON.stringify({ errs, pick })); await b.close(); return; }
  await p.evaluate((ci) => {
    const M = GAME.map3d, SP = GAME.sphere, c = SP.cells[ci];
    M.setFollow(true);
    M.setPlayerPose({ dir: [c.dir[0], c.dir[1], c.dir[2]], h: M._groundAtUnit(c.dir) || 0, yaw: 0, v: [0, 0, 0], ci: ci });
    try { M.surfaceMode(true); } catch (e) { }
  }, pick.ci);
  await sleep(1800);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/river-ribbon.png' });
  const stat = await p.evaluate(() => {
    const M = GAME.map3d;
    const objs = [];
    try {
      M._sr.root.traverse(function (o) {
        if (!o.isMesh && !o.isLineSegments) return;
        objs.push({ name: o.name || o.type, verts: o.geometry && o.geometry.attributes && o.geometry.attributes.position ? o.geometry.attributes.position.count : 0,
          color: o.material && o.material.color ? o.material.color.getHexString() : null,
          opacity: o.material ? o.material.opacity : null });
      });
    } catch (e) { }
    return { surf: !!M._surf, sr: !!M._sr, waterMesh: !!(M._sr && M._sr.root), objs: objs.slice(0, 30) };
  });
  console.log(JSON.stringify({ errs, pick, stat, shot: 'river-ribbon.png' }, null, 1));
  await b.close();
})();
