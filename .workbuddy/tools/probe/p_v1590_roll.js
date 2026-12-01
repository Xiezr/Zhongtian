/* v159.0 翻滚验收：长按 ↑ 应该能连续翻（机头与径向的点积 +1→0→-1→0→+1）
 * 同时验证：姿态不再被径向"掰回去"、↑↓不互换。
 */
'use strict';
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: 'RL', cityName: '灰岗', mapSeed: 20260101 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 240; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1800);

  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const u = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]).normalize();
    let tan = new THREE.Vector3(0, 1, 0).cross(u); if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    const d2 = u.clone().addScaledVector(tan, 3 / M.R).normalize();
    const gh = M._groundAtUnit([d2.x, d2.y, d2.z]) || 0;
    M.setPlayerPose({ dir: [d2.x, d2.y, d2.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
  });
  await p.waitForTimeout(400);
  await p.click('#mapCanvas', { position: { x: 640, y: 420 } }).catch(() => { });
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(700);
  await p.keyboard.press('KeyR');
  await p.waitForTimeout(2600);

  const st = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const h = new THREE.Vector3(f.head[0], f.head[1], f.head[2]).normalize();
    const r = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]).normalize();
    const up = f.up ? new THREE.Vector3(f.up[0], f.up[1], f.up[2]).normalize() : null;
    return {
      dotHR: +h.dot(r).toFixed(3),          /* +1 正飞 / 0 平飞 / −1 倒飞 */
      pitchDeg: +((f.pitch || 0) * 180 / Math.PI).toFixed(1),
      agl: +(f.agl || 0).toFixed(0), v: +(f.v || 0).toFixed(0),
      upDotR: up ? +up.dot(r).toFixed(3) : null,
      ratePitch: +(f.ratePitch || 0).toFixed(2)
    };
  });

  /* 长按 W（抬头）6 秒，看 dot 是否走完 +1 → −1 */
  await p.keyboard.down('KeyW');
  const rows = [];
  for (let i = 0; i < 15; i++) { await p.waitForTimeout(400); rows.push(await st()); }
  await p.keyboard.up('KeyW');
  rows.forEach((r, i) => console.log(i, JSON.stringify(r)));
  const dots = rows.map(r => r.dotHR);
  const maxD = Math.max(...dots), minD = Math.min(...dots);
  console.log('A1 连续抬头：dot 从 ' + dots[0] + ' 到 ' + dots[dots.length - 1]
    + '（min=' + minD + ' max=' + maxD + '）→ ' + (minD < -0.5 ? 'PASS 能翻到倒飞' : 'FAIL 翻不过去'));

  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v1590-C-roll.png' });

  /* 再长按 S 回来 */
  await p.keyboard.down('KeyS');
  const back = [];
  for (let i = 0; i < 10; i++) { await p.waitForTimeout(400); back.push(await st()); }
  await p.keyboard.up('KeyS');
  console.log('S 回位末态 ' + JSON.stringify(back[back.length - 1]));
  await b.close();
})();
