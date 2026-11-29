'use strict';
/* v158.57 行为探针 —— 老板：
     「高空飞行在不改变海拔时，不应该相对固定高度吗？然后由于引力逐步下降。
      设计着陆程序」
   ------------------------------------------------------------
   旧行为（诊断 `.workbuddy/tmp/diag_v15857_alt.js` 实测）：
     · 水平切向 v=80 飞 6s → 高度 **+124.6m**（沿切线飞离星球，无高度概念）；
     · 鼠标纯水平右移 4s → 机头抬头 **37.7°**（绕机体 up 转 yaw 带出径向分量）。
   新行为：
     ② 平飞贴球面 → 高度只按引力下沉（6s 约 −6m），不再自己往上飞；
     ③ 水平转向不掉高（俯仰 < 3°）；
     ④ 鼠标上 = 抬头爬升；⑤ 鼠标下 = 俯冲；
     ⑥ 低空下沉 → 自动进入着陆程序；⑦ 程序时长随高度（不再固定 2.6s）。
   跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
         node .workbuddy/tools/probe/p_fly_v15857.js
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
const RAD = (d) => d * Math.PI / 180;

(async () => {
  const src = fs.readFileSync(ROOT + '/js/map3d.js', 'utf8');
  const um = fs.readFileSync(ROOT + '/js/ui-mapui.js', 'utf8');

  /* ---------- ① 源码结构（逐条独立便于定位） ---------- */
  const S = [
    ['GRAV_SINK 常量', /M\.FLY_GRAV_SINK = 1\.0;/.test(src)],
    ['PITCH_RATE 常量', /M\.FLY_PITCH_RATE = 0\.9;/.test(src)],
    ['TRIM 常量', /M\.FLY_TRIM = 0;/.test(src)],
    ['FLY_LOW_ALT 常量', /M\.FLY_LOW_ALT = 90;/.test(src)],
    ['LAND_SINK 常量', /M\.FLY_LAND_SINK = 26;/.test(src)],
    ['贴回球面 setLength(holdR)', /pos\.setLength\(_holdR\);/.test(src)],
    /* v158.66 规则变更（老板「为什么连飞行器方向自由都做不到」）：
       旧模型把机头拆成"切向 + 俯仰角"再重建（pitch 封顶、松手回正），
       现在 head/up 是自由姿态，俯仰就是绕 right 轴转出来的。判据改成
       新模型的三条真身：三轴角速度斜坡 / 姿态施加 / 平飞辅助沿球面。 */
    ['三轴角速度斜坡（偏航/俯仰/翻滚）', /fly\.rateYaw = _ramp\(fly\.rateYaw, _yawCmd\);/.test(src)
      && /fly\.ratePitch = _ramp\(fly\.ratePitch, _pitCmd\);/.test(src)
      && /fly\.rateRoll = _ramp\(fly\.rateRoll, _rolCmd\);/.test(src)],
    ['姿态施加：俯仰绕 right、翻滚绕机头', /_qA\.setFromAxisAngle\(_right, fly\.ratePitch \* dt\);/.test(src)
      && /_qA\.setFromAxisAngle\(head, fly\.rateRoll \* dt\);/.test(src)],
    ['平飞辅助退役（反向）', !/var _follow = \(Math\.max\(0, fly\.v\) \* dt\)/.test(src)],
    ['aimPitch 锁定退役（反向）', !/f\.aimPitch = pit;/.test(src)],
    /* v158.68：偏航轴按区分 —— 近地绕径向、太空绕机体 up（见 _yawAx） */
    ['偏航轴按区分', /var _yawAx = \(fly\.zone === 'space'\) \? _bank : radial;/.test(src)],
    /* ============================================================
     * v158.68 规则变更（老板十条）：低空的"高度保持 + 油门换高度"整条退役，
     *   改成 **速度 → 高度**（atmo.altOf + altSlew）+ 地形配平。
     *   反向守卫：_thrAlt（油门换高度）/ 自动着陆 / 着陆时长 三样都不许复活。
     * ============================================================ */
    ['速度→高度（atmo.altOf）', /var _wantAgl = _AT \? _AT\.altOf\(fly\.v\) : 20;/.test(src)],
    ['分区（height 唯一事实）', /var _zone = \(\(_holdR - _terr\) > _zoneHz\) \? 'space' : 'ground';/.test(src)],
    ['地形配平（gearPitch）', /_gearRaw = _AT \? _AT\.gearPitch\(\{ d: _ds68, h: _hs68 \}\) : 0;/.test(src)],
    ['进大气层限速', /_AT\.entrySlew\(fly\.v, dt\)/.test(src)],
    ['自动着陆退役', !/M\.FLY_LAND_AUTO_ALT\s*=/.test(src)],
    ['油门换高度退役', !/var _thrAlt = /.test(src)],
    ['着陆先停车', /M\.FLY_LAND_STOP_T \|\| 1\.0/.test(src)],
    ['HUD 下沉/仰角', um.indexOf('下沉') >= 0 && um.indexOf('仰角') >= 0],
    ['飞控旧形态退役', !/var _climb = u \? \(M\.FLY_CLIMB/.test(src)]
  ];
  const bad0 = S.filter((x) => !x[1]).map((x) => x[0]);
  ok('①源码结构锁（v158.68 口径：速度定高度 / 分区 / 地形配平 / 限速 / 停车）',
    bad0.length === 0, bad0.length ? ('缺: ' + bad0.join(', ')) : (S.length + '/' + S.length));

  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name: 'V1457', cityName: '灰岗', mapSeed: 20261127 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 150; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1200);
  const box = await (await p.$('#mapCanvas')).boundingBox();
  const CX = Math.round(box.x + box.width / 2), CY = Math.round(box.y + box.height / 2);
  /* 上下偏移必须夹在画布 rect 内：超出 rect 的 mousemove 会被 _flyAimAt 的
     命中判定挡掉（探针⑤首轮 CY+250 落到画布外 → aim 仍是上一次的"抬头"）。 */
  const PAD = 120;
  const UP_Y = Math.max(Math.round(box.y) + PAD, CY - 250);
  const DN_Y = Math.min(Math.round(box.y + box.height) - PAD, CY + 250);

  /* 把飞行器摆成「当地水平切向 v=80」，清 aim，作为平飞基准 */
  /* 把飞行器摆成「指定高度 + 当地水平切向 + 速度 v」的健康巡航态。
     altM 省略 = 保持当前高度。forceCruise 用，保证每次测量不接上一段的残留。 */
  const setLevel = async (v, altM) => p.evaluate((arg) => {
    const M = GAME.map3d, f = M._fly;
    if (M._surf) { try { M.surfaceMode(false); } catch (e) {} }
    let pos = f.pos || [0, 300, 0];
    let r = Math.hypot(pos[0], pos[1], pos[2]);
    if (!(r > 1)) { pos = [0, 300, 0]; r = 300; }
    if (arg.alt != null) {
      const k = (300 + arg.alt) / r;
      pos = [pos[0] * k, pos[1] * k, pos[2] * k];
      r = 300 + arg.alt;
    }
    const rad = pos.map((x) => x / r);
    let t = [rad[1] * 0 - rad[2] * 1, rad[2] * 0 - rad[0] * 0, rad[0] * 1 - rad[1] * 0];
    const tl = Math.hypot(t[0], t[1], t[2]) || 1;
    t = t.map((x) => x / tl);
    f.pos = pos.slice();
    f.head = t.slice(); f.vel = t.slice(); f.up = rad.slice();
    f.v = arg.v; f.aim = null; f.aimPitch = null; f.pitch = 0;
    f.holdR = r; f.sink = 0;
    f.turnRate = 0; f.altRate = 0; f.lowOn = 0; f.parkWant = null;
    /* v158.66：姿态自由之后，杆量与三轴角速度也必须归零 —— 否则上一条用例
       留在屏幕边的鼠标位置会继续驱动俯仰（实测 2.2s 里"爬"了 140m）。 */
    f.nx = 0; f.ny = 0; f.rateYaw = 0; f.ratePitch = 0; f.rateRoll = 0;
    f.active = true; f.phase = 'cruise'; f.phaseT = 0;
    GAME._flyKeys = {};
    return { alt: r - 300, r };
  }, { v: v, alt: (altM == null ? null : altM) });

  /* ============================================================
   * ②~⑤ v158.68 规则变更：鼠标**不再参与飞行**
   * ------------------------------------------------------------
   * 旧版这里验收的是"鼠标移动 = 指示航向 / 上下 = 俯仰"（v158.53~57）。
   * 老板 v158.68 第 5/7 条明确「取消鼠标指向，飞行方向完全由 wsad 决定」，
   * 所以四条判据整条反转：鼠标怎么动，机头与高度都不许跟着变。
   * ============================================================ */
  await setLevel(12, 30);
  await p.waitForTimeout(900);
  const m0 = await p.evaluate(() => {
    const f = GAME.map3d._fly, M = GAME.map3d;
    const r = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const u = f.pos.map((x) => x / r);
    const hd = new THREE.Vector3(f.head[0], f.head[1], f.head[2]).normalize();
    const rad = new THREE.Vector3(u[0], u[1], u[2]);
    return { head: [hd.x, hd.y, hd.z],
      pitch: Math.asin(Math.max(-1, Math.min(1, hd.dot(rad)))) * 180 / Math.PI,
      alt: r - M.R - (M._groundAtUnit(u) || 0) };
  });
  /* CX/CY 已在上面（盒模型）声明过，这里只补上下边界 */
  const bbox = box;
  const TOPY = Math.round(bbox.y + bbox.height * 0.12);
  const BOTY = Math.round(bbox.y + bbox.height * 0.88);
  await p.mouse.move(CX, TOPY, { steps: 10 });
  await p.waitForTimeout(1600);
  const mUp = await p.evaluate(() => {
    const f = GAME.map3d._fly, M = GAME.map3d;
    const r = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const u = f.pos.map((x) => x / r);
    const hd = new THREE.Vector3(f.head[0], f.head[1], f.head[2]).normalize();
    const rad = new THREE.Vector3(u[0], u[1], u[2]);
    return { pitch: Math.asin(Math.max(-1, Math.min(1, hd.dot(rad)))) * 180 / Math.PI,
      alt: r - M.R - (M._groundAtUnit(u) || 0) };
  });
  await p.mouse.move(CX, BOTY, { steps: 10 });
  await p.waitForTimeout(1600);
  const mDn = await p.evaluate(() => {
    const f = GAME.map3d._fly, M = GAME.map3d;
    const r = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const u = f.pos.map((x) => x / r);
    const hd = new THREE.Vector3(f.head[0], f.head[1], f.head[2]).normalize();
    const rad = new THREE.Vector3(u[0], u[1], u[2]);
    return { pitch: Math.asin(Math.max(-1, Math.min(1, hd.dot(rad)))) * 180 / Math.PI,
      alt: r - M.R - (M._groundAtUnit(u) || 0) };
  });
  await p.mouse.move(CX, CY, { steps: 8 });
  const dAng = (a, c) => Math.acos(Math.max(-1, Math.min(1,
    a[0] * c[0] + a[1] * c[1] + a[2] * c[2]))) * 180 / Math.PI;
  const mEnd = await p.evaluate(() => {
    const f = GAME.map3d._fly;
    const hd = new THREE.Vector3(f.head[0], f.head[1], f.head[2]).normalize();
    return { head: [hd.x, hd.y, hd.z] };
  });
  ok('②鼠标上移不理：俯仰变化 <4°（旧版"抬头爬升"已退役）',
    Math.abs(mUp.pitch - m0.pitch) < 4,
    m0.pitch.toFixed(1) + '° → ' + mUp.pitch.toFixed(1) + '°');
  ok('③鼠标下移不理：俯仰变化 <4°（旧版"俯冲"已退役）',
    Math.abs(mDn.pitch - m0.pitch) < 4,
    m0.pitch.toFixed(1) + '° → ' + mDn.pitch.toFixed(1) + '°');
  /* 世界向量比较会被"跟着球面走 1.6s 转 3.6°"污染，改用**当地切平面方位角**。 */
  const bazOf = (hd, pos) => {
    const r = Math.hypot(pos[0], pos[1], pos[2]);
    const rad = pos.map((x) => x / r);
    const east = [ -rad[2], 0, rad[0] ];
    const el = Math.hypot(east[0], east[1], east[2]) || 1;
    const e = east.map((x) => x / el);
    const n = [rad[1]*e[2]-rad[2]*e[1], rad[2]*e[0]-rad[0]*e[2], rad[0]*e[1]-rad[1]*e[0]];
    const dot = hd[0]*rad[0]+hd[1]*rad[1]+hd[2]*rad[2];
    const t = [hd[0]-rad[0]*dot, hd[1]-rad[1]*dot, hd[2]-rad[2]*dot];
    const tl = Math.hypot(t[0], t[1], t[2]) || 1;
    const tn = t.map((x) => x / tl);
    return Math.atan2(
      tn[0]*e[0]+tn[1]*e[1]+tn[2]*e[2],
      tn[0]*n[0]+tn[1]*n[1]+tn[2]*n[2]) * 180 / Math.PI;
  };
  const posEnd = await p.evaluate(() => GAME.map3d._fly.pos.slice());
  const dYawMouse = Math.abs(bazOf(mEnd.head, posEnd) - bazOf(m0.head, posEnd));
  ok('④鼠标水平移动不改航向：切平面方位变化 <3°（旧版"指示航向"已退役）',
    dYawMouse < 3, 'Δ方位=' + dYawMouse.toFixed(2) + '°');
  ok('⑤高度只由速度决定：鼠标怎么动，高度变化 <10m',
    Math.abs(mUp.alt - m0.alt) < 10 && Math.abs(mDn.alt - m0.alt) < 10,
    m0.alt.toFixed(1) + ' → ' + mUp.alt.toFixed(1) + ' → ' + mDn.alt.toFixed(1) + 'm');

  /* ---------- ⑥ 低空：高度保持 + 不自动着陆 + 着陆提示 ---------- */
  /* v158.63（老板「在近地面飞行时，启用自动高度保持……不自动着陆」）：
     旧版这里测的是"低空下沉 → 自动进入 landing"；规则变更后：
       · 不给油门 → 高度保持（Δalt 应 ≈ 0，而不是一路沉）；
       · 依然 cruise（不抢操纵）；
       · landHint=1（UI 据此在左上角提示「按 R 进入着陆程序」）。 */
  /* v158.68：低空不再"自动保持"，而是**锁在速度对应的高度**（v=0 → 5m）。
     这不是"高度不变"，是"高度跟着速度走"——判据改成后者。 */
  await setLevel(0, 40);
  await p.waitForTimeout(4200);
  const au = await p.evaluate(() => {
    const M = GAME.map3d, f = M._fly;
    const r = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const u = f.pos.map((x) => x / r);
    return {
      phase: f.phase,
      agl: r - M.R - (M._groundAtUnit(u) || 0),
      want: f.wantAgl, hint: f.landHint, lowOn: f.lowOn,
      hasAuto: ('autoLand' in f)
    };
  });
  /* ⚠️ 必须用 **AGL**：flyProbe().alt 是"球心距 − R"（相对基准球面），
     站在 20m 高的山上会读成 40m，跟 want=5 对不上 —— 首版就栽在这里。 */
  ok('⑥低速高度锁：v=0 时 4.2s 内离地收敛到 H_FLOOR(5m)（AGL 5~9m）且在巡航',
    au.agl >= 4.5 && au.agl <= 9 && au.phase === 'cruise' && au.hasAuto === false,
    'AGL=' + au.agl.toFixed(1) + 'm want=' + ((au.want || 0)).toFixed(1) + ' phase=' + au.phase);
  ok('⑥b 低空给出着陆提示（landHint=1）且低空带标记在册',
    au.hint === 1 && au.lowOn === 1, 'landHint=' + au.hint + ' lowOn=' + au.lowOn);

  /* ---------- ⑥c v158.68：加速 = 速度涨 = 高度涨；减速 = 反过来 ---------- */
  await setLevel(0, 12);
  await p.waitForTimeout(400);
  const t0 = await p.evaluate(() => ({ alt: GAME.map3d.flyProbe().alt, v: GAME.map3d._fly.v }));
  await p.keyboard.down('w');
  await p.waitForTimeout(2400);
  await p.keyboard.up('w');
  await p.waitForTimeout(600);
  const t1 = await p.evaluate(() => ({ alt: GAME.map3d.flyProbe().alt, v: GAME.map3d._fly.v }));
  await p.keyboard.down('s');
  await p.waitForTimeout(3000);
  await p.keyboard.up('s');
  await p.waitForTimeout(900);
  const t2 = await p.evaluate(() => ({ alt: GAME.map3d.flyProbe().alt, v: GAME.map3d._fly.v }));
  ok('⑥c 速度换高度：加速（v 升）→ 高度上升 ≥3m；减速（v 落）→ 高度回落 ≥2m',
    (t1.alt - t0.alt) >= 3 && (t2.alt - t1.alt) <= -2 && t1.v > t0.v && t2.v < t1.v,
    'v ' + t0.v.toFixed(0) + '→' + t1.v.toFixed(0) + '→' + t2.v.toFixed(0)
      + ' · alt ' + t0.alt.toFixed(1) + '→' + t1.alt.toFixed(1) + '→' + t2.alt.toFixed(1) + 'm');

  /* ---------- ⑦ 着陆时长随高度（不再固定 2.6s） ---------- */
  const landAt = async (altM) => {
    await setLevel(60, altM);      /* 摆到目标高度、健康巡航态 */
    const started = await p.evaluate(() => GAME.map3d.flyLand());
    if (!started) return -1;
    const t0 = Date.now();
    for (let i = 0; i < 120; i++) {
      /* v158.59：落地态改为 'landed'（停在跑道上、人还没下来），
         旧判据等 'dock' 永远等不到。两个都算落地完成。 */
      const st = await p.evaluate(() => GAME.map3d._fly.phase);
      if (st === 'landed' || st === 'dock') return Date.now() - t0;
      await p.waitForTimeout(100);
    }
    return -1;
  };
  const tHigh = await landAt(320);
  const tLow = await landAt(60);
  /* v158.68：着陆改成"先停车 1s + 一阶垂直下降"，不再按高度线性计时。
     320m 实测 ~3.2s、60m ~2.2s —— 判据改成区间（高处不许 1 秒砸地、
     低处不许拖过 6 秒），并保留"高处比低处久"的方向性。 */
  ok('⑦着陆时长：320m 用 2.5~6s、60m 用 1.2~4s，且高处不比低处快（旧固定 2.6s 从高处等于砸地）',
    tHigh >= 2500 && tHigh <= 6000 && tLow >= 1200 && tLow <= 4000 && tHigh > tLow,
    '320m→' + (tHigh / 1000).toFixed(2) + 's · 60m→' + (tLow / 1000).toFixed(2) + 's');

  /* ---------- ⑧ 无异常 ---------- */
  ok('⑧无页面异常', errs.length === 0, errs.length ? errs.slice(0, 2).join(' | ') : 'none');

  log('【结果】' + pass + '/' + fail);
  try { fs.writeFileSync(ROOT + '/.workbuddy/tmp/probe_v15857_result.log', L.join('\n') + '\n'); } catch (e) { }
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('探针异常：' + e.message); process.exit(2); });
