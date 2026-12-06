/* v160.9 飞行器提示回归：只在地面出现、带八方向、距离随走开变化。
 * 跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *   node .workbuddy/tools/probe/p_v1609_ship_chip.js
 */
'use strict';
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb', OUT = ROOT + '/.workbuddy/shots/';
const EXE = process.env.AUDIT_CHROME || 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } }); await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: '提示', cityName: '灰岗', mapSeed: 20261202 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 200; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break; await p.waitForTimeout(200); }
  for (let i = 0; i < 80; i++) {
    const busy = await p.evaluate(() => { const es = document.querySelectorAll('div'); for (const e of es) if (e.textContent && e.textContent.indexOf('正在构建星球') >= 0) return true; return false; });
    if (!busy) break; await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);

  let pass = 0, fail = 0;
  const ok = (n, c, d) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + n + '  ' + (d == null ? '' : JSON.stringify(d))); };
  const read = () => p.evaluate(() => {
    const M = GAME.map3d, d = M.shipDistanceTo(), el = document.getElementById('ship-chip');
    return { surf: !!M._surf, inVeh: !!(M.inVehicle && M.inVehicle()), line: d && +d.line.toFixed(1),
      arc: d && +d.arc.toFixed(1), dir8: M.shipDir8Of ? M.shipDir8Of() : '',
      display: el ? el.style.display : null, text: el ? (el.innerText || '') : '' };
  });
  const away = (off) => p.evaluate((off) => {
    const M = GAME.map3d, f = M._fly, pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const pv = u.clone().multiplyScalar(M.R + (pp.h || 0));
    const sv = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const a = pv.sub(sv); a.addScaledVector(u, -a.dot(u)); if (a.lengthSq() < 1e-8) a.set(0, 1, 0).cross(u); a.normalize();
    const d2 = u.clone().addScaledVector(a, off / M.R).normalize();
    const h = M._groundAtUnit([d2.x, d2.y, d2.z]) || 0;
    M.setPlayerPose({ dir: [d2.x, d2.y, d2.z], h, yaw: 0, v: [0, 0, 0], ci: null });
  }, off);

  const s0 = await read();
  ok('地面态显示飞行器提示', s0.surf === true && s0.display === 'block', s0);
  ok('提示带方向（前/后/左/右之一）', /前|后|左|右/.test(s0.text) && !!s0.dir8, s0.text);
  ok('提示含“走近 6m 可登机”', s0.text.indexOf('走近 6m 可登机') >= 0, s0.text);
  await p.screenshot({ path: OUT + 'v1609-chip-surface.png' });

  await away(30); await p.waitForTimeout(600);
  const s1 = await read();
  ok('走开 30m 后距离变大', s1.line > s0.line + 20, { before: s0.line, after: s1.line });
  ok('走开后提示仍有方向', !!s1.dir8, s1.dir8);
  await p.screenshot({ path: OUT + 'v1609-chip-away30.png' });

  await p.evaluate(() => { const M = GAME.map3d; M._surf = false; try { M.surfaceMode(false); } catch (e) { } if (M.setZoom) M.setZoom(0.35); });
  await p.waitForTimeout(900);
  const s2 = await read();
  ok('轨道视角隐藏提示（船可能不在画面里）', s2.display === 'none', s2);
  await p.screenshot({ path: OUT + 'v1609-chip-orbit.png' });

  console.log('RESULT ' + pass + ' 通过 / ' + fail + ' 失败');
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(e => { console.error('FATAL ' + e.stack); process.exit(1); });
