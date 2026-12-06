'use strict';
/* 游戏内土层侧壁：在出生城广场挖一个 9×9 坑 + 一堆填方，俯视截图 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const OUT = 'E:/Deepseekdb/.workbuddy/shots';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [], cerr = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 240)));
  p.on('console', m => { if (m.type() === 'error') cerr.push(m.text().slice(0, 240)); });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => {
    GAME.newGame({ name: 'Layers', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 160; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.sphere))) break;
    await sleep(250);
  }
  await sleep(1000);
  await p.evaluate(() => { try { GAME.map3d.surfaceMode(true); } catch (e) { } });
  await sleep(1500);

  const prep = await p.evaluate(() => {
    const M = GAME.map3d, T = GAME.terrain, pp = M.playerPose();
    const g = M.gridCellOf(pp.dir);
    /* 坑放在离出生城中心 +10 格，避开城里那栋楼；仍在 40m 地表层内 */
    const gi = g.i + 10, gj = g.j + 10;
    const cut = [], fill = [];
    for (let di = -4; di <= 4; di++) for (let dj = -4; dj <= 4; dj++) {
      const i = gi + di, j = gj + dj;
      const nat = T.naturalLevelAt(i, j);
      if (T.waterAt(i, j)) continue;
      T.paint(i, j, nat - 4);
      T.paint(i, j, nat - 8);
      cut.push([i, j, nat, T.levelAt(i, j)]);
    }
    for (let di = -2; di <= 2; di++) for (let dj = 7; dj <= 11; dj++) {
      const i = gi + di, j = gj + dj;
      const nat = T.naturalLevelAt(i, j);
      if (T.waterAt(i, j)) continue;
      T.paint(i, j, nat + 3);
      fill.push([i, j, nat, T.levelAt(i, j)]);
    }
    M._terraceDirty = true;
    const d = M.gridCellDir(gi, gj);
    const ci = d ? GAME.sphere.nearestCell(d) : pp.ci;
    if (d) M.setPlayerPose({ dir: [d[0], d[1], d[2]], h: M._groundAtUnit(d), yaw: -Math.PI / 2, v: [0, 0, 0], ci: ci });
    M.setFollow(true);
    M.FOLLOW_DIST = 16;
    M.FOLLOW_PITCH = 25;
    try {
      const sc = M._scene();
      sc.children.forEach(function (o) { if (o.name === 'city3d') o.visible = false; });
      if (M._sr && M._sr.scatter) M._sr.scatter.visible = false;
      const L = new THREE.DirectionalLight(0xffe2b8, 0.9);
      L.position.set(0, 120, 340);
      sc.add(L);
    } catch (e) { }
    M.surfaceMode(false); M.surfaceMode(true);
    return { g0: [gi, gj], cut, fill, soil: T.SOIL };
  });
  await sleep(2200);

  await p.screenshot({ path: path.join(OUT, 'terrain-layers.png') });
  const view = await p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose();
    const cam = M._camObj ? M._camObj() : null;
    return {
      cam: cam ? cam.position.toArray().map(function (v) { return +v.toFixed(2); }) : null,
      pose: pp ? { dir: pp.dir.map(function (v) { return +v.toFixed(4); }), h: +pp.h.toFixed(2) } : null,
      surf: !!M._surf, sr: M._sr ? { g0: M._sr.g0, range: M._sr.range, cells: M._sr.cells } : null,
      follow: !!(M.FOLLOW), foDist: M.FOLLOW_DIST, foPitch: M.FOLLOW_PITCH
    };
  });
  const strata = await p.evaluate(() => {
    const T = GAME.terrain;
    return { count: T.count(), sample: T.strataAt(0, 0) };
  });

  console.log(JSON.stringify({
    errs, cerr,
    prep: { g0: prep.g0, cutN: prep.cut.length, fillN: prep.fill.length, soil: prep.soil },
    strata, view,
    shots: ['terrain-layers.png']
  }, null, 1));
  await b.close();
})();
