'use strict';
/* ============================================================
 * p_v15885.js —— 相机两件事（老板：多套距离模式 / 高空能自由上下转）
 * ------------------------------------------------------------
 * C1 C 键三档距离真生效（近/中/远，机体在画面里大小明显不同）
 * C2 俯仰能到 ±91°：视线与径向点积 → −1.000（正对球心）/ +1.000（仰视）
 * C3 俯仰**连续**：0 → 0.75 → 1.45 单调逼近 −1（不是"到某值就跳/卡"）
 * C4 低空不穿地：近地 20m 拉到最低，相机离地仍 > 1m
 * C5 高空可仰视：500m 拉到最低，视线背离球心
 * ============================================================ */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
let pass = 0, fail = 0;
const ok = (n, c, i) => {
  if (c) { pass++; console.log('✅ ' + n + (i ? '  [' + i + ']' : '')); }
  else { fail++; console.log('❌ ' + n + (i ? '  [' + i + ']' : '')); }
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1180, height: 680 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'V85', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await sleep(200);
  }
  await sleep(1700);
  await p.evaluate(() => { try { const pl = GAME.mapPlanetOf(); if (pl) pl.flyFloor = 0; } catch (e) { } });

  /* 摆到指定离地高度的巡航态 */
  const put = (agl, pitch) => p.evaluate(([a, pt]) => {
    const M = GAME.map3d, f = M._fly;
    const pp = M.playerPose();
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    const R = M.R + gh + a;
    let tan = new THREE.Vector3(0, 1, 0).cross(u);
    if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [u.x * R, u.y * R, u.z * R]; f.holdR = R;
    f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
    f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = 0; f.right = null;
    f.cruiseLock = 1; f.lockR = R; f.lockAgl = a;
    f.camOrbit = 0; f.camPitchOff = pt; f.approach = 0; f.floorOn = 0; f.floorHold = 0;
    GAME._flyKeys = {};
    for (let i = 0; i < 8; i++) { GAME._flyKeys = {}; f.cruiseLock = 1; f.lockR = R; M.flyTick(0.05); }
  }, [agl, pitch]);

  const read = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly, cam = M._cam;
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    const rad = cam.position.clone().normalize();
    const ship = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    return {
      camBack: +(f.camBack || 0).toFixed(1), step: f.camStep,
      pitch: +(f.camPitchOff || 0).toFixed(2),
      dot: +fwd.dot(rad).toFixed(3),
      camAgl: +(cam.position.length() - M.R).toFixed(1),
      distShip: +cam.position.distanceTo(ship).toFixed(1)
    };
  });

  /* ---------- C1 三档距离 ---------- */
  await put(120, 0);
  await sleep(500);
  const d0 = await read();
  const steps = [];
  for (const i of [0, 1, 2]) {
    await p.evaluate((k) => { GAME.map3d.setCamDist(k); }, i);
    await sleep(450);
    steps.push(await read());
  }
  /* 近 < 中 < 远，且差距 > 8m（肉眼看得出） */
  const nearD = steps[0].distShip, midD = steps[1].distShip, farD = steps[2].distShip;
  ok('C1 相机三档：近 < 中 < 远，相邻档差 > 8m（画面里机体大小明显不同）',
    nearD < midD - 8 && midD < farD - 8,
    '近=' + nearD + ' 中=' + midD + ' 远=' + farD
    + ' (camBack ' + steps.map(s => s.camBack).join('/') + ')');

  /* ---------- C1b 真键盘 C 键循环 ---------- */
  await p.evaluate(() => { GAME.map3d.setCamDist(1); });
  await sleep(350);
  const before = await read();
  await p.keyboard.press('c');
  await sleep(450);
  const afterKey = await read();
  await p.keyboard.press('c');
  await sleep(450);
  const afterKey2 = await read();
  ok('C1b 真键盘 C：档位循环切换（中 → 远 → 近）',
    before.step === 1 && afterKey.step === 2 && afterKey2.step === 0,
    'step ' + before.step + '→' + afterKey.step + '→' + afterKey2.step);

  /* ---------- C2 俯仰能到正对球心 / 仰视 ---------- */
  await p.evaluate(() => { GAME.map3d.setCamDist(1); });
  await put(120, 0);
  await sleep(400);
  const p0 = await read();
  await put(120, 1.45);
  await sleep(400);
  const pHi = await read();
  await put(120, -1.45);
  await sleep(400);
  const pLo = await read();
  ok('C2 俯仰拉满：视线正对球心（dot ≤ −0.995）· 拉到另一头仰视（dot ≥ +0.95）',
    pHi.dot <= -0.995 && pLo.dot >= 0.95,
    '默认 dot=' + p0.dot + ' · 最上 dot=' + pHi.dot + ' · 最下 dot=' + pLo.dot);

  /* ---------- C3 俯仰连续（不是"到某值就卡"） ---------- */
  const seq = [];
  for (const v of [0, 0.35, 0.7, 1.05, 1.45]) {
    await put(120, v);
    await sleep(320);
    seq.push((await read()).dot);
  }
  let mono = true;
  for (let i = 1; i < seq.length; i++) if (seq[i] > seq[i - 1] + 0.02) mono = false;
  const spread = seq[seq.length - 1] - seq[0];
  ok('C3 俯仰连续单调（0→1.45 一路逼近 −1，无跳档/卡死）',
    mono && spread < -0.15,
    'dot 序列=' + seq.join(' → '));

  /* ---------- C4 低空不穿地 ---------- */
  await put(20, 0);
  await sleep(400);
  await p.evaluate(() => { GAME.map3d._fly.camPitchOff = -1.45; });
  await sleep(600);
  const low = await read();
  ok('C4 近地 20m 拉到最低：相机仍在球面之上（离地 > 1m，不穿地）',
    low.camAgl > 1.0,
    'pitch=' + low.pitch + ' 相机离地=' + low.camAgl + 'm dot=' + low.dot);

  /* ---------- C5 高空能仰视 ---------- */
  await put(500, -1.45);
  await sleep(500);
  const high = await read();
  ok('C5 高空 500m 拉到最低：能仰视（视线背离球心 dot > 0.9）',
    high.dot > 0.9,
    'dot=' + high.dot + ' 相机离地=' + high.camAgl + 'm');

  ok('C6 无 JS 异常', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
