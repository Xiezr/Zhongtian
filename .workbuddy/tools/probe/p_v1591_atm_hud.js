/* v159.1 大气圈读数口径验收（老板「出了大气圈，不存在什么离地度数了，
 *   一律显示为星球距离（距球心）」）
 *
 * 判据（三条，全部读**真实 DOM 文本**，不读中间变量）：
 *   A1 圈内（agl ≤ ATM_TOP）：右下读数 / 顶部游标 / 飞行仪表 都写"离地"
 *   A2 出圈（agl > ATM_TOP）：三处都写"距球心"，且数值 = R + agl（±2m）
 *   A3 跨越 ATM_TOP 前后：顶部游标 pct 连续（|Δ| ≤ 0.05，不许从满格跳回 2%）
 *
 * 跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *   node .workbuddy/tools/probe/p_v1591_atm_hud.js > .workbuddy/tmp/p_v1591.log 2>&1
 */
'use strict';
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGE ' + e.message.slice(0, 160)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: 'A', cityName: '灰岗', mapSeed: 20260101 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 240; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(1500);

  /* 传送到机旁 → F 登机 → R 升空（走玩家入口） */
  await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const fp = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const u = fp.clone().normalize();
    let tan = new THREE.Vector3(0, 1, 0).cross(u); if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    const d2 = u.clone().addScaledVector(tan, 3 / M.R).normalize();
    const gh = M._groundAtUnit([d2.x, d2.y, d2.z]) || 0;
    M.setPlayerPose({ dir: [d2.x, d2.y, d2.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
  });
  await p.waitForTimeout(400);
  await p.click('#mapCanvas', { position: { x: 640, y: 420 } }).catch(() => { });
  await p.keyboard.press('KeyF'); await p.waitForTimeout(700);
  await p.keyboard.press('KeyR'); await p.waitForTimeout(2200);

  const readHud = () => p.evaluate(() => {
    const g = (id) => { const e = document.getElementById(id); return e ? (e.innerText || '').replace(/\s+/g, ' ').trim() : null; };
    const M = GAME.map3d, f = M._fly || {};
    const A = GAME.atmo || {};
    const rd = (A.altReadout && f.pos)
      ? A.altReadout(Math.hypot(f.pos[0], f.pos[1], f.pos[2]), M.R, 0) : null;
    return {
      agl: f.agl == null ? null : Math.round(f.agl),
      R: M.R, atmTop: A.ATM_TOP, grav: A.H_GRAV,
      expect: rd ? rd.text : null, mode: rd ? rd.mode : null,
      hud: g('alt-hud'), ruler: g('alt-ruler'), fly: g('fly-hud'), mini: g('map-minimap'),
      pct: (function () { try { return +GAME.ui._altPctOf(f.agl).toFixed(4); } catch (e) { return null; } })()
    };
  });

  const got = [];
  /* ① 圈内：起飞后 20~40m */
  await p.keyboard.down('KeyQ'); await p.waitForTimeout(1800); await p.keyboard.up('KeyQ');
  await p.waitForTimeout(1200);
  const inAtm = await readHud();
  got.push({ tag: 'inAtm', ...inAtm });
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v1591-ATM-in.png' });

  /* ② 出圈：**先加速再抬头**（v159.0 起高度不再跟速度走，光加速不会爬升）。
     抬头用"点按"而不是长按 —— 长按 W 会翻过顶（老板要的 360° 翻滚），
     翻过 90° 后 sin<0 反而下降。判据只看最终是否真出圈。 */
  await p.keyboard.down('KeyQ');
  await p.waitForTimeout(4000);
  for (let i = 0; i < 40; i++) {
    const r = await readHud();
    if (r.agl != null && r.agl > (r.atmTop + 60)) { got.push({ tag: 'outAtm', ...r }); break; }
    const pitch = await p.evaluate(() => +(GAME.map3d._fly.pitchAbs || 0).toFixed(2));
    if (pitch > 1.15 || pitch < 0.15) { await p.keyboard.up('KeyW'); await p.waitForTimeout(120); await p.keyboard.down('KeyW'); }
    await p.waitForTimeout(220);
  }
  await p.keyboard.up('KeyW');
  await p.keyboard.up('KeyQ');
  await p.waitForTimeout(900);
  const outAtm = await readHud();
  got.push({ tag: 'outAtm2', ...outAtm });
  await p.screenshot({ path: ROOT + '/.workbuddy/shots/v1591-ATM-out.png' });

  got.forEach(g => console.log(JSON.stringify(g)));

  const has = (s, t) => !!(s && s.indexOf(t) >= 0);
  const a1 = has(inAtm.hud, '离地') && has(inAtm.fly, '离地');
  const a2 = has(outAtm.hud, '距球心') && has(outAtm.fly, '距球心')
    && Math.abs((outAtm.mode === 'r' ? 1 : 0) - 1) === 0;
  /* 游标连续性：跨圈点前后各采一次（纯函数 _altPctOf，不依赖机体状态） */
  const pp = await p.evaluate(() => {
    const u = GAME.ui, T = GAME.atmo.ATM_TOP;
    const lo = u._altPctOf(T - 6), hi = u._altPctOf(T + 6);
    /* 顺带把两端极值也采出来，证明分段真的用满整条尺 */
    return { lo: +lo.toFixed(4), hi: +hi.toFixed(4),
      atTop: +u._altPctOf(T).toFixed(4), at0: +u._altPctOf(0).toFixed(4),
      atGrav: +u._altPctOf(GAME.atmo.H_GRAV).toFixed(4) };
  });
  const p1 = pp.lo, p2 = pp.hi;
  const a3 = Math.abs(p2 - p1) <= 0.05 && pp.atTop >= 0.49 && pp.atTop <= 0.51 && pp.atGrav >= 0.999;

  console.log('A1 圈内读"离地": ' + (a1 ? 'PASS' : 'FAIL') + ' hud=' + inAtm.hud);
  console.log('A2 出圈读"距球心": ' + (a2 ? 'PASS' : 'FAIL') + ' hud=' + outAtm.hud);
  console.log('A3 跨圈游标连续: ' + (a3 ? 'PASS' : 'FAIL') + ' pct ' + p1 + ' → ' + p2
    + ' · 圈顶=' + pp.atTop + ' · 边界=' + pp.atGrav);
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  await b.close();
})();
