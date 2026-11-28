'use strict';
/* v158.63 实机截图：着陆态 HUD + 下机后的地面（机体常驻） */
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const SHOTS = ROOT + '/.workbuddy/shots/';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'V63S', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1400);

  /* 起飞 → 低空巡航（离地 35m） */
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const d = [-0.565, -0.276, -0.778];
    const l = Math.hypot(d[0], d[1], d[2]); const u = d.map((x) => x / l);
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    M.FOLLOW = false;
    const gh = M._groundAtUnit(u) || 0;
    const r = M.R + gh + 35;
    const rad = new THREE.Vector3(u[0], u[1], u[2]);
    const fw = new THREE.Vector3(0, 0, -1).addScaledVector(rad, -rad.z).normalize();
    if (!isFinite(fw.x) || fw.lengthSq() < 1e-6) fw.set(1, 0, 0);
    f.pos = [u[0] * r, u[1] * r, u[2] * r];
    f.head = [fw.x, fw.y, fw.z];
    f.up = [u[0], u[1], u[2]];
    f.holdR = r; f.v = 0; f.sink = 0; f.altRate = 0; f.lowOn = 0;
    f.aim = null; f.aimPitch = null; f.parkWant = null; f.turnRate = 0;
    f.active = true; f.phase = 'cruise'; f.phaseT = 0;
    f.camTail = [-fw.x, -fw.y, -fw.z];
    M._surfInspect = false;
  });
  await p.waitForTimeout(1200);
  /* R → 着陆程序 */
  await p.keyboard.press('KeyR');
  for (let i = 0; i < 90; i++) {
    if (await p.evaluate(() => GAME.map3d._fly.phase === 'landed')) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(900);
  const st = await p.evaluate(() => ({
    phase: GAME.map3d._fly.phase, active: GAME.map3d._fly.active, surf: GAME.map3d._surf,
    hud: (document.getElementById('fly-hud') || {}).textContent || '',
    hudShow: (document.getElementById('fly-hud') || {}).style
      ? document.getElementById('fly-hud').style.display : 'none'
  }));
  console.log('landed:', JSON.stringify(st));
  await p.screenshot({ path: SHOTS + 'v15863-D-landed-hud.png' });

  /* F → 下机（机体留在原地） */
  await p.mouse.move(640, 400);
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(900);
  const st2 = await p.evaluate(() => ({
    phase: GAME.map3d._fly.phase, active: GAME.map3d._fly.active, surf: GAME.map3d._surf,
    ship: !!(GAME.map3d._shipMesh && GAME.map3d._shipMesh.visible)
  }));
  console.log('exit:', JSON.stringify(st2));
  /* 右键拖 → 检视飞行器（把机体拉进画面） */
  await p.mouse.move(640, 400);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(500, 470, { steps: 14 });
  await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(900);
  await p.screenshot({ path: SHOTS + 'v15863-E-inspect-after-exit.png' });
  console.log('inspect:', await p.evaluate(() => !!GAME.map3d._surfInspect));
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
