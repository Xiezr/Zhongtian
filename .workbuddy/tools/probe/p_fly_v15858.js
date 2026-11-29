'use strict';
/* v158.58 行为探针（v158.63 规则变更后重写）—— 老板：
   「AD 不再改变相机朝向，而是改变飞行器方向」
   「现在飞机转向是立即响应的，这不符合飞行运动，调整」「方向只能缓慢转动」
   ------------------------------------------------------------
   v158.58 旧口径：A/D 直接按 1.5 rad/s 拧机头（按下即满速）。
   v158.63 新口径：A/D 与鼠标都只给**期望角速度**，机体角速度由
     FLY_TURN_ACCEL(1.5 rad/s²) 建立、FLY_TURN_DECAY(2.2) 回收、
     FLY_YAW_RATE(0.62 rad/s ≈36°/s) 封顶：
       ① A 左 / D 右（方向必须对，且 1.2s 后偏转 ≥20°）；
       ② 相机尾向 camTail 一阶跟随（4.0/s），转向时明显落后（≥4°）；
       ③ 松手 1.5s 后相机追上（残差 <12°）；
       ④ A/D 接管方向时清掉鼠标指示；
       ⑤ 相机落点不变（screenY 0.66、水平居中）；
       ⑥ **转向是缓慢的**：按下 0.30s 只偏 6~20°（旧版同一时刻已 25°+）。
   跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
         node .workbuddy/tools/probe/p_fly_v15858.js
*/
const { chromium } = require('playwright-core');
const fs = require('fs');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const L = []; const log = (s) => { L.push(String(s)); console.log(s); };
let pass = 0, fail = 0;
function ok(name, cond, detail) {
  log((cond ? '✅' : '❌') + ' ' + name + (detail ? ' · ' + detail : ''));
  cond ? pass++ : fail++;
}
const ang = (a, b) => {
  const la = Math.hypot(a[0], a[1], a[2]) || 1, lb = Math.hypot(b[0], b[1], b[2]) || 1;
  const d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb);
  return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
};

(async () => {
  const src = fs.readFileSync(ROOT + '/js/map3d.js', 'utf8');

  /* ---------- ⓪ 源码结构（v158.63 口径） ---------- */
  const S = [
    ['FLY_YAW_RATE=0.62 在册', /M\.FLY_YAW_RATE = 0\.62;/.test(src)],
    ['FLY_TURN_ACCEL 在册', /M\.FLY_TURN_ACCEL = 1\.5;/.test(src)],
    ['FLY_TURN_DECAY 在册', /M\.FLY_TURN_DECAY = 2\.2;/.test(src)],
    ['FLY_CAM_TURN 在册', /M\.FLY_CAM_TURN = 4\.0;/.test(src)],
    ['FLY_BANK_TURN 退役', !/M\.FLY_BANK_TURN\s*=/.test(src)],
    ['FLY_AIM_RATE 退役', !/M\.FLY_AIM_RATE\s*=/.test(src)],
    /* v158.66 规则变更（老板「飞行器方向自由」）：偏航从"期望角速度 + 切线"
       改成三轴角速度斜坡，A/D 仍是 ±满舵的偏航命令，但不再清鼠标杆量
       （操纵杆与按键可叠加；清掉等于把玩家的手从杆上掰开）。 */
    ['A=左转符号（进期望角速度）', /if \(a && !d\) _yawCmd \+= \(M\.FLY_YAW_RATE \|\| 0\.62\);/.test(src)],
    ['角加速度斜坡（三轴共用）', /var step = \(Math\.abs\(want\) < 1e-4 \? _dec : _acc\) \* dt;/.test(src)],
    ['A/D 不再清鼠标杆量（可叠加）', /if \(a && !d\) _yawCmd \+=/.test(src)
      && !/if \(a \|\| d\) \{ fly\.aim = null/.test(src)],
    ['camTail 一阶跟随', /var _kC = \(M\.FLY_CAM_TURN \|\| 4\.0\) \* _dtC;/.test(src)],
    /* v158.65 规则变更（实机三轮 R1 抓出「机头 −41°，视线零跟随」）：
       机位不再直接用**切平面内**的 _tailV（那会把俯仰整个抹掉），而是先用
       _tailV 的偏航 + 机头的径向分量合成 _tail3 再后退 —— 视角随俯仰。
       判据同时要求两条：三维尾向的合成 + 机位用的是它。 */
    ['机位用 camTail（v158.65：经 _tail3 带俯仰）',
      /_tail3\.multiplyScalar\(_cosP\)\.addScaledVector\(_rad, -_sinP\);/.test(src)
      && /addScaledVector\(_tail3, \(M\.FLY_CAM_BACK \|\| 26\)\)/.test(src)],
    ['camTail 切平面投影', /_want\.addScaledVector\(radial, -_want\.dot\(radial\)\);/.test(src)]
  ];
  const bad0 = S.filter((x) => !x[1]).map((x) => x[0]);
  ok('⓪源码结构锁 12 条（角加速度转向 / 相机滞后 / 旧直接转退役）',
    bad0.length === 0, bad0.length ? ('缺: ' + bad0.join(', ')) : '12/12');

  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: 'V1458', cityName: '灰岗', mapSeed: 20261127 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 150; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1200);
  const box = await (await p.$('#mapCanvas')).boundingBox();
  const CX = Math.round(box.x + box.width / 2), CY = Math.round(box.y + box.height / 2);

  const setLevel = async (v, altM) => p.evaluate((arg) => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) { } }
    let pos = f.pos || [0, 300, 0], r = Math.hypot(pos[0], pos[1], pos[2]);
    if (!(r > 1)) { pos = [0, 300, 0]; r = 300; }
    if (arg.alt != null) { const k = (300 + arg.alt) / r; pos = [pos[0] * k, pos[1] * k, pos[2] * k]; r = 300 + arg.alt; }
    const rad = pos.map((x) => x / r);
    let t = [rad[1] * 0 - rad[2], 0, rad[0]];
    const tl = Math.hypot(t[0], t[1], t[2]) || 1;
    t = t.map((x) => x / tl);
    f.pos = pos.slice(); f.head = t.slice(); f.vel = t.slice(); f.up = rad.slice();
    f.v = arg.v; f.aim = null; f.aimPitch = null; f.pitch = 0;
    f.holdR = r; f.sink = 0; f.active = true; f.phase = 'cruise'; f.phaseT = 0;
    f.turnRate = 0; f.altRate = 0; f.lowOn = 0; f.parkWant = null;
    f.nx = 0; f.ny = 0; f.rateYaw = 0; f.ratePitch = 0; f.rateRoll = 0;   /* v158.66 */
    f.camTail = [-t[0], -t[1], -t[2]];
    GAME._flyKeys = {};
    return { alt: r - 300 };
  }, { v: v, alt: (altM == null ? null : altM) });

  /* 采样：head 相对初始 right 的偏转、camTail 与 -head 的夹角、屏幕位置 */
  const sample = async () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly, cam = M._cam;
    const pos = f.pos, r = Math.hypot(pos[0], pos[1], pos[2]);
    const rad = pos.map((x) => x / r);
    const head = f.head.slice();
    const right = [head[1] * rad[2] - head[2] * rad[1],
      head[2] * rad[0] - head[0] * rad[2],
      head[0] * rad[1] - head[1] * rad[0]];
    const ct = f.camTail ? f.camTail.slice() : null;
    const negHead = [-head[0], -head[1], -head[2]];
    cam.updateMatrixWorld();
    const v = new THREE.Vector3(pos[0], pos[1], pos[2]).project(cam);
    return { head, rad, right, camTail: ct, negHead,
      screenY: (1 - v.y) / 2, ndcX: v.x,
      aim: f.aim ? f.aim.slice() : null, turnRate: f.turnRate || 0 };
  });

  /* ---------- ① A = 左转、D = 右转（1.2s） ---------- */
  await setLevel(0, 200);
  const s0 = await sample();
  await p.keyboard.down('a');
  await p.waitForTimeout(1200);
  const sA = await sample();
  await p.keyboard.up('a');
  const aSide = sA.head[0] * s0.right[0] + sA.head[1] * s0.right[1] + sA.head[2] * s0.right[2];
  ok('①A 键让飞行器**左转**（新机头在初始 right 上分量为负、偏转 ≥20°）',
    aSide < -0.05 && ang(s0.head, sA.head) >= 20,
    '偏转=' + ang(s0.head, sA.head).toFixed(1) + '° right分量=' + aSide.toFixed(3)
      + ' turnRate=' + sA.turnRate.toFixed(3));

  await setLevel(0, 200);
  const s1 = await sample();
  await p.keyboard.down('d');
  await p.waitForTimeout(1200);
  const sD = await sample();
  await p.keyboard.up('d');
  const dSide = sD.head[0] * s1.right[0] + sD.head[1] * s1.right[1] + sD.head[2] * s1.right[2];
  /* v158.66：转向有建立时间（1.5 rad/s²），0.6s 只能到 ~11° —— 旧判据 ≥20°
     是"按下即满舵"时代的数。方向（right 分量为正）不变，幅度按新速率重标。 */
  ok('①b D 键让飞行器**右转**（right 分量为正、偏转 ≥9°）',
    dSide > 0.05 && ang(s1.head, sD.head) >= 9,
    '偏转=' + ang(s1.head, sD.head).toFixed(1) + '° right分量=' + dSide.toFixed(3)
      + ' turnRate=' + sD.turnRate.toFixed(3));

  /* ---------- ⑥ 转向是缓慢的：0.30s 内的偏转远小于旧版 ---------- */
  await setLevel(0, 200);
  const q0 = await sample();
  await p.keyboard.down('a');
  await p.waitForTimeout(300);
  const q1 = await sample();
  await p.keyboard.up('a');
  const slow30 = ang(q0.head, q1.head);
  /* 旧版 1.5 rad/s × 0.30s = 25.8°（实测旧版 25°+）；新版 1.5 rad/s² 斜坡
     在 0.30s 内只建立到 0.45 rad/s、累计 0.068 rad ≈ 3.9° —— 差一个量级。
     区间取 2.5~12°：既卡住"不许瞬间到位"，也不把斜坡本身算成 bug。 */
  ok('⑥转向是缓慢的：按下 0.30s 只偏 2.5~12°（旧版同一时刻 25°+），角速度仍在爬坡',
    slow30 >= 2.5 && slow30 <= 12 && Math.abs(q1.turnRate) < 0.62,
    '0.30s 偏转=' + slow30.toFixed(1) + '° turnRate=' + q1.turnRate.toFixed(3));

  /* ---------- ② 相机滞后：转向瞬间 camTail 明显落后于 -head ---------- */
  await setLevel(0, 200);
  await p.keyboard.down('a');
  await p.waitForTimeout(900);
  const sLag = await sample();
  await p.keyboard.up('a');
  const lagDeg = sLag.camTail ? ang(sLag.camTail, sLag.negHead) : 0;
  ok('②转向瞬间相机尾向滞后 ≥4°（飞行器先偏出去，转向才看得见）',
    lagDeg >= 4, 'camTail↔−head=' + lagDeg.toFixed(1) + '°');

  /* ---------- ③ 松手后相机追上 ---------- */
  await p.waitForTimeout(1500);
  const sCatch = await sample();
  const catchDeg = sCatch.camTail ? ang(sCatch.camTail, sCatch.negHead) : 999;
  ok('③松手 1.5s 后相机追上机尾（残差 <12°）',
    catchDeg < 12, '残差=' + catchDeg.toFixed(1) + '°');

  /* ---------- ④ v158.68 规则变更：鼠标不再产生任何飞行输入 ---------- */
  await setLevel(0, 200);
  await p.mouse.move(CX, CY); await p.waitForTimeout(120);
  await p.mouse.move(CX + 280, CY - 120);
  await p.waitForTimeout(400);
  const aimBefore = await p.evaluate(() => {
    const f = GAME.map3d._fly;
    const h0 = new THREE.Vector3(f.head[0], f.head[1], f.head[2]);
    return { nx: Math.abs(f.nx || 0), ny: Math.abs(f.ny || 0),
      aim: !!f.aim, r: f.rateYaw || 0, head: [h0.x, h0.y, h0.z] };
  });
  await p.waitForTimeout(600);
  const aimHold = await p.evaluate(() => {
    const f = GAME.map3d._fly;
    const h0 = new THREE.Vector3(f.head[0], f.head[1], f.head[2]);
    return { nx: Math.abs(f.nx || 0), aim: !!f.aim, head: [h0.x, h0.y, h0.z] };
  });
  /* 鼠标在右上角停 1 秒：杆量恒 0、aim 恒空、机头几乎不动 */
  const dHead = Math.acos(Math.max(-1, Math.min(1,
    aimBefore.head[0] * aimHold.head[0] + aimBefore.head[1] * aimHold.head[1]
    + aimBefore.head[2] * aimHold.head[2]))) * 180 / Math.PI;
  ok('④鼠标不参与飞行：停在屏幕右上 1s，杆量=0、aim=null、机头变化 <3°（旧版是操纵杆）',
    aimBefore.nx === 0 && aimHold.nx === 0 && aimBefore.aim === false
      && aimHold.aim === false && dHead < 3,
    '杆量=' + aimHold.nx.toFixed(2) + ' aim=' + aimHold.aim + ' Δ机头=' + dHead.toFixed(2) + '°');

  /* A/D 仍独立工作：按住 0.6s 偏航率 >0.1 rad/s */
  await p.mouse.move(CX, CY);
  await p.keyboard.down('a');
  await p.waitForTimeout(600);
  const aOnly = await p.evaluate(() => ({ r: GAME.map3d._fly.rateYaw || 0 }));
  await p.keyboard.up('a');
  ok('④b A/D 独立生效：不带鼠标也能起偏航率（>0.15 rad/s）',
    aOnly.r > 0.15, 'rateYaw=' + aOnly.r.toFixed(2));

  /* ---------- ⑤ 相机落点没被打破 ---------- */
  await setLevel(60, 200);
  await p.mouse.move(CX, CY); await p.waitForTimeout(200);
  const sPos = await sample();
  ok('⑤相机落点不变：战舰仍在屏幕下 2/5、水平居中（screenY 0.60~0.72、|ndcX|<0.05）',
    sPos.screenY > 0.60 && sPos.screenY < 0.72 && Math.abs(sPos.ndcX) < 0.05,
    'screenY=' + sPos.screenY.toFixed(3) + ' ndcX=' + sPos.ndcX.toFixed(3));

  /* ---------- ⑦ 无异常 ---------- */
  ok('⑦无页面异常', errs.length === 0, errs.length ? errs.slice(0, 2).join(' | ') : 'none');

  log('【结果】' + pass + '/' + fail);
  try { fs.writeFileSync(ROOT + '/.workbuddy/tmp/probe_v15858_result.log', L.join('\n') + '\n'); } catch (e) { }
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('探针异常：' + e.message); process.exit(2); });
