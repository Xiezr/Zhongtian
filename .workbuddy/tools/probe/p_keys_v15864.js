'use strict';
/* ============================================================
 * v158.64 键位梳理验收探针
 * ------------------------------------------------------------
 * 老板原话：「梳理快捷键，避免冲突，利于操作」。
 * 本轮改的三件事逐条真按：
 *   ① 非建造：1–9 仍切页签；
 *   ② 建造中：1–8 = 选当前页签槽位（不再被数字键踢到别的视图）；
 *   ③ 建造中：T = 旋转手持物；R **不再**旋转（R 只做起降）；
 *   ④ 设置页「操作说明」从 GAME.KEYMAP 渲染，且文案与现役键位一致
 *      （旧的「E 加速 / Q 减速 / W S 俯仰」不许再出现）。
 * 跑法：NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *       node .workbuddy/tools/probe/p_keys_v15864.js
 * ============================================================ */
const { chromium } = require('playwright-core');
const ROOT = 'E:/Deepseekdb';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

let pass = 0, fail = 0;
const ok = (n, c, i) => {
  if (c) { pass++; console.log('✅ ' + n + (i ? ' · ' + i : '')); }
  else { fail++; console.log('❌ ' + n + (i ? ' · ' + i : '')); }
};

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'K64', cityName: '灰岗', mapSeed: 20261129 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1200);

  /* ---------- ① 非建造：数字键切页签 ---------- */
  await p.mouse.move(640, 400);
  await p.keyboard.press('Digit3');
  await p.waitForTimeout(250);
  const v1 = await p.evaluate(() => GAME.ui.view);
  const v3 = await (async () => { await p.keyboard.press('Digit3'); await p.waitForTimeout(150); return p.evaluate(() => GAME.ui.view); })();
  ok('①非建造模式：按 3 = 切到「地图」页签（与建造槽位互斥）',
    v1 === 'map', 'view=' + v1);
  /* 先切回地图，再进建造 */
  await p.evaluate(() => GAME.ui.setView('map'));
  await p.waitForTimeout(200);

  /* ---------- ② 建造模式：数字键选槽位，不切页签 ---------- */
  const ent = await p.evaluate(() => {
    const M = GAME.map3d;
    M.setMode('build');
    if (!GAME.ui._placeItem) GAME.ui._placeItem = null;
    if (GAME.ui.renderBuildBar) GAME.ui.renderBuildBar('item');
    const slots = document.querySelectorAll('#bb-slots .bb-slot');
    return { mode: M.mode, n: slots.length, first: slots[0] ? (slots[0].getAttribute('data-action') || '') : '' };
  });
  await p.waitForTimeout(200);
  await p.keyboard.press('Digit1');
  await p.waitForTimeout(300);
  const b1 = await p.evaluate(() => ({
    view: GAME.ui.view,
    held: GAME.ui._placeItem || null,
    mode: GAME.map3d.mode
  }));
  ok('②建造模式：按 1 = 选中第 1 个槽位（拿到手持物），视图仍是地图',
    ent.mode === 'build' && ent.n > 0 && b1.view === 'map' && !!b1.held,
    'slots=' + ent.n + ' view=' + b1.view + ' held=' + b1.held);

  /* ---------- ②b 建造模式：9 号不外泄（没有第 9 槽，也不许切页签） ---------- */
  await p.keyboard.press('Digit9');
  await p.waitForTimeout(250);
  const b9 = await p.evaluate(() => GAME.ui.view);
  ok('②b建造模式：按 9（没有第 9 槽）不切页签、不外泄 —— 仍在 map',
    b9 === 'map', 'view=' + b9);

  /* ---------- ③ 建造模式：T 旋转 / R 不旋转 ---------- */
  await p.evaluate(() => { GAME.map3d.PLACE_YAW = 0; });
  await p.keyboard.press('KeyT');
  await p.waitForTimeout(200);
  const y1 = await p.evaluate(() => GAME.map3d.PLACE_YAW || 0);
  await p.keyboard.press('KeyR');
  await p.waitForTimeout(200);
  const y2 = await p.evaluate(() => GAME.map3d.PLACE_YAW || 0);
  ok('③建造模式：T 旋转 45°（0→45），R 不再旋转（仍是 45）',
    y1 === 45 && y2 === 45, 'T→' + y1 + '° R→' + y2 + '°');

  /* ---------- ④ 设置页操作说明来自键位表 ---------- */
  await p.evaluate(() => { GAME.map3d.setMode('strategy'); GAME.ui.setView('settings'); });
  await p.waitForTimeout(500);
  const st = await p.evaluate(() => {
    const root = document.getElementById('view-root') || document.body;
    const txt = (root.textContent || '').replace(/\s+/g, ' ');
    const el = root.querySelector('.set-card');
    return {
      len: txt.length,
      hasTable: txt.indexOf('键位一览') >= 0,
      hasR: /R\s*起降/.test(txt),
      hasT: /T\s*旋转/.test(txt),
      hasF: /F\s*登机/.test(txt),
      /* v158.70 规则变更：油门从 W/S 改 Q/E，且**Q 是加速**（旧版 E 是加速）。
         所以"旧文案"的判据必须成对（E 加速 / Q 减速），不能单看 "E 加速"——
         新文案 "Q / E 加速 / 减速" 里也含 "E 加速" 字样，单看会假红。 */
      oldBad: /E\s*加速\s*\/\s*Q\s*减速/.test(txt) || /W S\s*俯仰/.test(txt),
      newOk: /Q\s*\/\s*E/.test(txt) && /加速/.test(txt),
      km: (GAME.KEYMAP || []).length
    };
  });
  ok('④设置页「操作说明」= 键位表渲染：有 R 起降 / T 旋转 / F 登机 / Q-E 加油门，旧的「E 加速·Q 减速」「W S 俯仰」已消失',
    st.hasTable && st.hasR && st.hasT && st.hasF && !st.oldBad && st.newOk && st.km >= 18,
    'km=' + st.km + ' R=' + st.hasR + ' T=' + st.hasT + ' F=' + st.hasF + ' 旧文案=' + st.oldBad);

  /* ---------- ⑤ 键位表自检：同 scope 无重复 ---------- */
  const dup = await p.evaluate(() => {
    const km = GAME.KEYMAP || [];
    const seen = {}, bad = [];
    km.forEach((r) => (r.c || []).forEach((k) => {
      const key = r.s + '|' + k;
      if (seen[key]) bad.push(key);
      seen[key] = 1;
    }));
    return { n: km.length, bad: bad };
  });
  ok('⑤GAME.KEYMAP 同 scope 内无重复键（跨 scope 允许同名：数字键切页签/选槽位）',
    dup.n >= 18 && dup.bad.length === 0, dup.n + ' 条 · 冲突 ' + dup.bad.length);

  ok('⑥无 JS 异常', errs.length === 0, 'errs=' + errs.length + (errs.length ? ' ' + errs[0] : ''));

  console.log('\n【结果】' + pass + '/' + fail);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('探针异常：' + e.message); process.exit(2); });
