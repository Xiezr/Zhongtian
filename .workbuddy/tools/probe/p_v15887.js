'use strict';
/* ============================================================
 * p_v15887.js —— 相机基从球面基剥离（老板：「把相机基从球面基里剥离出来，
 *   我难道不是一直这么要求的吗」）
 * ------------------------------------------------------------
 * D1 相机有独立姿态：拖动只改 camRig.q，**机头一个字节都不动**
 * D2 球面基解耦：视线·径向能从 −1 连续变到 +1（能正对球心，也能背对球心看太空）
 *    —— 若相机仍挂在径向/尾向上，这个点积永远被锁在某个窄区间
 * D3 位置由朝向推出：|cam − 机体| = camRig.dist（±1.5m），换方向不换距离
 * D4 接管无跳变：第一次拖动后 0.6s 内最大单步位移 < 6m（不是一帧瞬移）
 * D5 Z 回正：free=false，2.5s 内 returning 收敛，朝向回到跟随态
 * D6 闪变凭据：飞行态不许污染 `M._camJumps`，自由相机自己的 `M._rigJumps` 也为 0
 * D7 无 JS 异常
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
    GAME.newGame({ name: 'V87', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 220; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await sleep(200);
  }
  await sleep(3800);

  /* 摆到 120m 巡航（关掉禁飞区，避免 floor 把高度抬起来干扰读数） */
  const put = (agl) => p.evaluate((a) => {
    const M = GAME.map3d, f = M._fly;
    try { const pl = GAME.mapPlanetOf(); if (pl) pl.flyFloor = 0; } catch (e) { }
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
    GAME._flyKeys = {};
    M._camJumps = []; M._rigJumps = []; M._rigPrevDir = null; M._camPrevDir = null;
    M.camRig.free = false; M.camRig.returning = false; M.camRig.blendFrom = null; M.camRig.blendT = null;
  }, agl);

  const st = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly, cam = M._cam, R = M.camRig;
    const ship = new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]);
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    return {
      free: !!R.free, ret: !!R.returning,
      dot: +fwd.dot(ship.clone().normalize()).toFixed(3),
      camDist: +cam.position.distanceTo(ship).toFixed(1),
      rigDist: +(R.dist || 0).toFixed(1),
      pos: cam.position.toArray().map(v => +v.toFixed(2)),
      head: f.head.map(v => +v.toFixed(4)),
      jumps: (M._camJumps || []).length,
      rj: (M._rigJumps || []).length,
      agl: +(f.agl || 0).toFixed(0)
    };
  });

  const drag = async (dx, dy) => {
    const cx = 590, cy = 340;
    await p.mouse.move(cx, cy);
    await p.mouse.down({ button: 'right' });
    for (let i = 1; i <= 10; i++) await p.mouse.move(cx + dx * i / 10, cy + dy * i / 10);
    await p.mouse.up({ button: 'right' });
    await sleep(300);
  };

  await put(120);
  await sleep(2000);
  const s0 = await st();

  /* ---------- D1：拖动只改相机，机头不动 ---------- */
  await p.mouse.move(590, 340); await p.mouse.down({ button: 'right' });
  await p.mouse.move(593, 340); await p.mouse.up({ button: 'right' });
  await sleep(700);
  const sTake = await st();
  const dHead = Math.hypot(sTake.head[0] - s0.head[0], sTake.head[1] - s0.head[1], sTake.head[2] - s0.head[2]);
  ok('D1 拖动只转相机：camRig.free=true 且机头完全没动（Δ<0.001）',
    sTake.free === true && dHead < 0.001,
    'free=' + sTake.free + ' Δhead=' + dHead.toFixed(5));

  /* ---------- D2：球面基解耦，能到任意方向 ---------- */
  const dots = [sTake.dot];
  for (let k = 0; k < 5; k++) { await drag(400, 0); dots.push((await st()).dot); }
  const dMax = Math.max.apply(null, dots), dMin = Math.min.apply(null, dots);
  /* 再用连续上拖补一个"看太空"的方向 */
  for (let k = 0; k < 4; k++) { await drag(0, -420); dots.push((await st()).dot); }
  const dMax2 = Math.max.apply(null, dots), dMin2 = Math.min.apply(null, dots);
  ok('D2 相机与球面基解耦：视线·径向跨过 0（既能朝球心也能背对球心）',
    dMin2 < -0.6 && dMax2 > 0.6,
    'dot 范围 ' + dMin2 + ' … ' + dMax2 + '（' + dots.length + ' 个采样）');

  /* ---------- D3：位置由朝向推出，距离恒定 ---------- */
  const sPos = await st();
  const dDist = Math.abs(sPos.camDist - sPos.rigDist);
  ok('D3 位置 = 锚点 + 视线反向 × 退距（换方向不换距离）',
    sPos.rigDist > 1 && dDist < 1.5,
    'camDist=' + sPos.camDist + ' rigDist=' + sPos.rigDist + ' Δ=' + dDist.toFixed(2));

  /* ---------- D4：接管过渡无瞬移 ---------- */
  await put(120);
  await sleep(1800);
  const traj = [];
  await p.mouse.move(590, 340); await p.mouse.down({ button: 'right' });
  await p.mouse.move(594, 340);
  for (let i = 0; i < 12; i++) { await sleep(60); traj.push((await st()).pos); }
  await p.mouse.up({ button: 'right' });
  let maxStep = 0;
  for (let i = 1; i < traj.length; i++) {
    const d = Math.hypot(traj[i][0] - traj[i - 1][0], traj[i][1] - traj[i - 1][1], traj[i][2] - traj[i - 1][2]);
    if (d > maxStep) maxStep = d;
  }
  ok('D4 接管无瞬移：第一下拖动 0.72s 内最大单步位移 < 6m（60ms 采样）',
    maxStep > 0 && maxStep < 6,
    '最大单步 ' + maxStep.toFixed(2) + 'm');

  /* ---------- D5：Z 回正 ---------- */
  await p.keyboard.press('z');
  await sleep(200);
  const sR0 = await st();
  await sleep(2600);
  const sR1 = await st();
  ok('D5 Z 回正：交还自动跟随并收敛到跟随姿态（free=false → returning 收敛）',
    sR0.free === false && sR1.free === false && sR1.ret === false
    && Math.abs(sR1.dot - s0.dot) < 0.08,
    'free=' + sR0.free + ' ret 0.2s=' + sR0.ret + ' → 2.8s=' + sR1.ret
    + ' dot ' + s0.dot + '→' + sR1.dot
    + '（起点接近跟随姿态时秒收敛，属正确）');

  /* ---------- D6：闪变凭据 ---------- */
  const sJ = await st();
  ok('D6 闪变凭据：飞行态不污染 _camJumps，自由相机 _rigJumps 为 0',
    sJ.jumps === 0 && sJ.rj === 0,
    'camJumps=' + sJ.jumps + ' rigJumps=' + sJ.rj);

  /* ---------- D7 ---------- */
  ok('D7 全程无 JS 异常', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n' + pass + '/' + fail);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
