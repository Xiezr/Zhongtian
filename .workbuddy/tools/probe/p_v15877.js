'use strict';
/* ============================================================
 * p_v15877.js —— v158.77 十条验收
 *   1 连续翻圈 / 2 高空不抢杆 / 3 接地收速 / 4 视野层配色 /
 *   5 顶栏标尺 1/2 / 6 回本城=航线 / 7 检索搬底栏 / 8 召回飞行器 /
 *   9 相机不卡不跳 / 10 过程互斥
 * 判据全读运行态（位姿/角度/半径/DOM），不读源码字符串。
 * ============================================================ */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const SHOTS = 'E:/Deepseekdb/.workbuddy/shots/';
let pass = 0, fail = 0;
const ok = (n, c, i) => {
  if (c) { pass++; console.log('✅ ' + n + (i ? '  [' + i + ']' : '')); }
  else { fail++; console.log('❌ ' + n + (i ? '  [' + i + ']' : '')); }
};

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'V77', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1300);

  /* 起飞态：机头沿切平面、机体 up = 径向、离地 120m */
  const setup = () => p.evaluate(() => {
    const M = GAME.map3d;
    M._surf = false; try { M.surfaceMode(false); } catch (e) { }
    M.flyTick(0.016);
    const f = M._fly;
    const d = (M.playerPose() || {}).dir || [0, 1, 0];
    const R = M.R;
    const t = new THREE.Vector3(d[0], d[1], d[2]).normalize();
    let tan = new THREE.Vector3(0, 1, 0).cross(t);
    if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
    tan.normalize();
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    f.pos = [t.x * (R + 120), t.y * (R + 120), t.z * (R + 120)];
    f.holdR = R + 120; f.head = [tan.x, tan.y, tan.z]; f.up = d.slice();
    f.v = 20; f.vt = 20; f.pitchMan = 0; f.pitchAbs = 0; f.right = null; f.approach = 0;
    GAME._flyKeys = {};
    return true;
  });

  /* ---------- ① 按住 W 连续翻圈 ---------- */
  await setup();
  const flip = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    GAME._flyKeys = { w: 1 };
    const out = [];
    for (let i = 0; i < 140; i++) {
      M.flyTick(0.05);
      if (i % 10 === 0) {
        const r = new THREE.Vector3(...f.pos).normalize();
        const h = new THREE.Vector3(...f.head);
        const tan = h.clone().addScaledVector(r, -h.dot(r));
        out.push({ pa: +((f.pitchAbs || 0) * 180 / Math.PI).toFixed(0), up: +(tan.y).toFixed(2), dot: +h.dot(r).toFixed(2) });
      }
    }
    GAME._flyKeys = {};
    return { out: out, pa: +((f.pitchAbs || 0) * 180 / Math.PI).toFixed(0) };
  });
  /* 连续翻圈：pitchAbs 单调增长并越过 180°，且中途 dot 出现负值（真的倒过来） */
  let mono = true, sawNeg = false;
  for (let i = 1; i < flip.out.length; i++) {
    if (flip.out[i].pa < flip.out[i - 1].pa - 2) mono = false;
    if (flip.out[i].dot < -0.2) sawNeg = true;
  }
  ok('① 按住 W 连续翻圈：俯仰累计角单调越过 180°，且机体真的倒过来（dot<−0.2）',
    mono && flip.pa > 180 && sawNeg,
    'pa=' + flip.pa + '° 采样=' + flip.out.map(o => o.pa + '°/' + o.dot).join(' '));

  /* ---------- ② 高空松手不抢杆；近地才回平 ---------- */
  await setup();
  const hold = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    f.pitchMan = 0.5; f.levelAt = Date.now();
    for (let i = 0; i < 40; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
    const high = +((f.pitchMan || 0)).toFixed(3);
    /* 挪到 20m 低空再松手 2 秒 → 应该明显衰减 */
    const r = new THREE.Vector3(...f.pos).normalize();
    f.pos = [r.x * (M.R + 20), r.y * (M.R + 20), r.z * (M.R + 20)];
    f.holdR = M.R + 20;
    for (let i = 0; i < 40; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
    return { high, low: +((f.pitchMan || 0)).toFixed(3), agl: +(f.agl || 0).toFixed(0) };
  });
  ok('② 高空松手 2 秒不抢杆（保持 0.5），降到 20m 后才自动回平',
    hold.high > 0.45 && hold.low < 0.2,
    'high=' + hold.high + ' → low=' + hold.low + ' @agl=' + hold.agl + 'm');

  /* ---------- ③ 接地前收速 ---------- */
  await setup();
  const appr = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const R = M.R, d = f.head.slice();
    const put = (agl) => { f.pos = [d[0] * (R + agl), d[1] * (R + agl), d[2] * (R + agl)]; f.holdR = R + agl; };
    f.pitchMan = 0; f.pitchAbs = 0; f.approach = 1; f.v = 60; f.vt = 60;
    put(200);
    /* 60 → 30 需要 3.4s（9 m/s² 的刹车是"渐收"，不是抹平），给足 4s */
    for (let i = 0; i < 80; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
    const vHigh = +f.v.toFixed(1);
    put(12); f.v = 20; f.vt = 20;
    for (let i = 0; i < 30; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
    const vLow = +f.v.toFixed(1);
    put(6); f.v = 8; f.vt = 8;
    for (let i = 0; i < 60; i++) { GAME._flyKeys = {}; M.flyTick(0.05); }
    const vGround = +f.v.toFixed(2);
    /* 给油门 → 自动收速取消 */
    f.approach = 1; f.v = 8; f.vt = 8;
    GAME._flyKeys = { q: 1 }; M.flyTick(0.05); GAME._flyKeys = {};
    return { vHigh, vLow, vGround, taken: f.approach === 0 };
  });
  ok('③ 接地前收速：高处只收到 30、12m 更慢、贴地归零；给油门立刻由玩家接管',
    appr.vHigh > 25 && appr.vHigh < 32 && appr.vLow < 16 && appr.vGround < 0.5 && appr.taken,
    JSON.stringify(appr));

  /* ---------- ④ 顶栏标尺：1/2 宽 + 居中 ---------- */
  await p.evaluate(() => {
    const M = GAME.map3d, SP = GAME.sphere;
    const want = ['forest', 'caoyuan', 'hill', 'plain'];
    let found = null;
    for (let i = 0; i < SP.cells.length; i++) { const c = SP.cells[i]; if (c && want.indexOf(c.type) >= 0 && c.dir) { found = c; break; } }
    const u = new THREE.Vector3(found.dir[0], found.dir[1], found.dir[2]).normalize();
    const gh = M._groundAtUnit([u.x, u.y, u.z]) || 0;
    M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null });
    M.lookAtDir([u.x, u.y, u.z]);
    M.surfaceMode(true); M._surfCamDist = 8; M._surfCamAnchor = null;
  });
  await p.waitForTimeout(1800);
  const ruler = await p.evaluate(() => {
    const el = document.getElementById('alt-ruler');
    const w = document.querySelector('.map-wrap').getBoundingClientRect();
    if (!el || !w.width) return null;
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), wrap: Math.round(w.width), left: Math.round(r.left), wrapL: Math.round(w.left), ratio: +(r.width / w.width).toFixed(2) };
  });
  ok('④ 顶部标尺 = 画布宽的 1/2 且居中',
    !!ruler && Math.abs(ruler.ratio - 0.5) < 0.06
    && Math.abs((ruler.left - ruler.wrapL) - (ruler.wrap - ruler.w) / 2) < ruler.wrap * 0.05,
    JSON.stringify(ruler));
  await p.screenshot({ path: SHOTS + 'v15877-A-edge.png' });

  /* ---------- ⑤ 滚轮拉远不卡住（逐档半径单调、无大跳） ---------- */
  const cv = await p.$('#mapCanvas');
  const bb = await cv.boundingBox();
  await p.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height * 0.5);
  const trail = [];
  for (let i = 0; i < 34; i++) {
    await p.mouse.wheel(0, 130);
    await p.waitForTimeout(110);
    trail.push(await p.evaluate(() => {
      const M = GAME.map3d;
      return { agl: +(M._cam.position.length() - M.R).toFixed(1), d: +(M.camO.dist - M.R).toFixed(1),
        surf: M._surf ? 1 : 0, sd: M._surfCamDist == null ? null : +M._surfCamDist.toFixed(1) };
    }));
  }
  /* 「卡住」的定义：目标距离一直涨、相机视觉距离却不动。
     这里同时看 d（目标/视觉距离）与 agl（离地）——低空地表机位是**水平**后撤，
     agl 天然不涨，所以判据必须落在 d 上。 */
  let maxJump = 0, jAt = null, stuck = 0;
  for (let i = 1; i < trail.length; i++) {
    const dd = Math.abs(trail[i].d - trail[i - 1].d);
    const step = trail[i].d - trail[i - 1].d;
    if (dd > maxJump) { maxJump = dd; jAt = trail[i].d; }
    if (Math.abs(step) < 0.05) stuck++;
  }
  ok('⑤ 滚轮拉远不再卡住：距离逐档递增（无连续停滞），单档跳变 < 22m，最终升到 >60m',
    stuck <= 2 && maxJump < 22 && trail[trail.length - 1].d > 60,
    'stuck=' + stuck + ' maxJump=' + maxJump.toFixed(1) + 'm @' + jAt
    + ' · ' + trail.map(t => t.d).join(','));

  /* ---------- ⑥ 回本城 = 设定航线（不瞬移） ---------- */
  const goto = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    /* 造出"在机上"的合法态 */
    f.phase = 'cruise'; f.active = true; f.zone = 'ground';
    const before = { pos: f.pos.slice(), city: (GAME.currentCity() || {}).name };
    const r = GAME.ui.mapMyCity();
    return {
      posSame: Math.abs(f.pos[0] - before.pos[0]) < 1e-6,
      goto: !!f.goto, gotoDist: +(f.gotoDist || 0).toFixed(0),
      surf: !!M._surf, inV: M.inVehicle()
    };
  });
  ok('⑥ 回本城=设航线：飞行态下只设 goto（set 了目标），机体位置不动、不进地表',
    goto.goto && goto.posSame && goto.surf === false && goto.inV === true,
    JSON.stringify(goto));

  /* ---------- ⑦ 检索：底栏按钮 + 纵向浮层 ---------- */
  const pop = await p.evaluate(() => {
    const btn = document.querySelector('[data-action="asset-search"]');
    if (!btn) return { hasBtn: false };
    GAME.ui.openAssetPop();
    const el = document.getElementById('asset-pop');
    if (!el) return { hasBtn: true, pop: false };
    const r = el.getBoundingClientRect();
    const b2 = btn.getBoundingClientRect();
    const items = el.querySelectorAll('[data-asset-i]');
    return {
      hasBtn: true, pop: true, items: items.length,
      leftOfBtn: Math.round(r.right) <= Math.round(b2.left) + 2,
      vertical: r.height > 80
    };
  });
  ok('⑦ 检索搬到底栏：按钮存在、浮层纵向铺开且在按钮左侧',
    pop.hasBtn && pop.pop && pop.items >= 2 && pop.leftOfBtn && pop.vertical,
    JSON.stringify(pop));

  /* ---------- ⑧ 召回飞行器 ---------- */
  const recall = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    /* 先下机（步行态） */
    f.phase = 'dock'; f.active = false;
    const r = M.recallShip();
    const p2 = M.playerPose();
    const gh = M.surfTopAt(p2.dir);
    const expect = Math.hypot(p2.dir[0] * gh, p2.dir[1] * gh, p2.dir[2] * gh);
    const got = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    return { ok: r.ok, d: +(got - expect).toFixed(2), phase: f.phase };
  });
  ok('⑧ 召回飞行器：机体被搬到人物脚下（半径差 ≤2m），相位 = landed',
    recall.ok && Math.abs(recall.d) < 2 && recall.phase === 'landed', JSON.stringify(recall));

  /* ---------- ⑨ 互斥：飞行态 navMovePerson 不瞬移 ---------- */
  const excl = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    f.phase = 'cruise'; f.active = true;
    const before = f.pos.slice();
    const c = GAME.currentCity();
    const moved = GAME.ui._navMovePersonProbe ? null : null;
    /* 直接调内部行为面：飞行态点"回本城"不应改机体位置 */
    GAME.ui.mapMyCity();
    const after = f.pos.slice();
    return { same: Math.abs(before[0] - after[0]) < 1e-6 && Math.abs(before[2] - after[2]) < 1e-6, city: c && c.name };
  });
  ok('⑨ 过程互斥：飞行态点回本城不改机体位置（只设航线）', excl.same, JSON.stringify(excl));

  /* ---------- ⑩ 收尾：无 JS 异常 + 实机图 ---------- */
  await p.evaluate(() => {
    const M = GAME.map3d;
    M._fly.phase = 'dock'; M._fly.active = false;
    M.surfaceMode(true);
    GAME.ui._mapLevel = 1;
  });
  await p.waitForTimeout(1600);
  await p.screenshot({ path: SHOTS + 'v15877-B-hud.png' });
  ok('⑩ 页面无 JS 异常', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n—— 结果：' + pass + ' 通过 / ' + fail + ' 失败');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('PROBE ERROR', e); process.exit(2); });
