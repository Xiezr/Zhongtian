'use strict';
/* P1 尺度验收：HUMAN_SCALE 单源、主角/NPC 实际高度、相机眼高/速度 */
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 240)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => { GAME.newGame({ name: 'Scale', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 160; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.sphere))) break; await sleep(250); }
  await sleep(1200);
  const consts = await p.evaluate(() => {
    const M = GAME.map3d, D = GAME.district;
    return {
      humanScale: (GAME.DATA || window.DATA || {}).HUMAN_SCALE,
      surfEye: M.SURF_EYE, walkSpeed: M.WALK_SPEED, flyCamBack: M.FLY_CAM_BACK,
      surfCamDist: M.SURF_CAM_DIST, surfCamMin: M.SURF_CAM_MIN_DIST,
      avatarScale: D.AVATAR_SCALE
    };
  });
  /* 地表小人：实际 baseScale 必须吃 HUMAN_SCALE（1.2×base=0.344m） */
  await p.evaluate(() => { try { GAME.map3d.surfaceMode(true); } catch (e) { } });
  await sleep(1200);
  const fig = await p.evaluate(() => {
    const M = GAME.map3d;
    const pr = M.figScaleProbe ? M.figScaleProbe() : null;
    return pr ? { base: pr.base, stand: pr.stand, city: pr.city, scale: pr.scale, dist: pr.dist } : null;
  });
  /* 进街区，量主角/NPC 世界包围盒 */
  const enter = await p.evaluate(() => {
    const M = GAME.map3d, D = GAME.district, c = GAME.currentCity(), SP = GAME.sphere;
    const dir = SP.cells[c.ci].dir;
    M.setFollow(true);
    M.setPlayerPose({ dir: [dir[0], dir[1], dir[2]], h: M._groundAtUnit(dir) || 0, yaw: 0, v: [0, 0, 0], ci: c.ci });
    return { ok: !!(D.enter && D.enter(c.ci, c) || {}).ok, active: !!D.active };
  });
  await sleep(1200);
  const boxes = await p.evaluate(() => {
    const D = GAME.district, N = GAME.npc, THREE = window.THREE;
    const up = (D.frame && D.frame.up) ? D.frame.up : [0, 1, 0];
    function boxOf(obj) {
      if (!obj || !THREE || !THREE.Box3) return null;
      try {
        const b = new THREE.Box3().setFromObject(obj);
        const pts = [];
        for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) {
          pts.push([x ? b.max.x : b.min.x, y ? b.max.y : b.min.y, z ? b.max.z : b.min.z]);
        }
        let lo = Infinity, hi = -Infinity;
        pts.forEach(function (p) { const d = p[0] * up[0] + p[1] * up[1] + p[2] * up[2]; if (d < lo) lo = d; if (d > hi) hi = d; });
        return { hUp: +(hi - lo).toFixed(3), hWorldY: +(b.max.y - b.min.y).toFixed(3), minY: +b.min.y.toFixed(3), maxY: +b.max.y.toFixed(3) };
      } catch (e) { return { err: String(e && e.message).slice(0, 80) }; }
    }
    const av = D.avatar ? (D.avatar.grp || D.avatar) : null;
    const meshes = N._meshes || [];
    const npcs = meshes.slice(0, 3).map(function (m) { return boxOf(m && m.grp ? m.grp : m); });
    return { avatar: boxOf(av), avatarScale: D.AVATAR_SCALE, npc: npcs, npcCount: (N.list || []).length, meshCount: meshes.length };
  });
  console.log(JSON.stringify({ errs, consts, enter, boxes }, null, 1));
  await b.close();
})();
