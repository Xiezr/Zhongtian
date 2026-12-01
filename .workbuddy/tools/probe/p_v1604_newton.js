/* v160.4 探针：牛顿三轴操纵模型
   验证 ①三轴推力（前后/左右/上下）②姿态跟随航迹 ③真空松手不掉速 ④不穿地 */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';

(async () => {
  const b = await chromium.launch({
    executablePath: EXE, headless: true,
    args: ['--allow-file-access-from-files', '--use-gl=angle', '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader']
  });
  const p = await b.newPage({ viewport: { width: 1180, height: 680 } });
  p.on('console', m => { if (m.type() === 'error') console.log('[page-err]', m.text()); });
  p.on('pageerror', e => console.log('[pageerror]', e.message));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'N4', cityName: '灰岗', mapSeed: 20261202 });
    GAME.ui.enterGame(); GAME.ui.setView('map');
  });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(2000);

  /* 登机（F）→ 等起飞程序结束，进了 cruise 再测 */
  await p.evaluate(() => {
    const M = GAME.map3d;
    M._fly.phase = 'landed';
    M._fly.active = true;
    try { M.flyLaunch(); } catch (e) { console.log('launch-err', e && e.message); }
  });
  for (let i = 0; i < 60; i++) {
    const ok = await p.evaluate(() => (GAME.map3d._fly || {}).phase === 'cruise');
    if (ok) break;
    await p.waitForTimeout(250);
  }
  const st0 = await p.evaluate(() => {
    const f = GAME.map3d._fly;
    return { phase: f.phase, v: +f.v.toFixed(2), model: GAME.map3d.FLY_MODEL,
      agl: f.agl == null ? null : +f.agl.toFixed(1), zone: f.zone,
      head: (f.head || []).map(x => +x.toFixed(3)), vdir: (f.vdir || []).map(x => +x.toFixed(3)) };
  });
  console.log('ST0', JSON.stringify(st0));

  const step = (keys, secs) => p.evaluate(([ks, sec]) => {
    const M = GAME.map3d, f = M._fly;
    const snap = () => ({
      v: +f.v.toFixed(2),
      agl: f.agl == null ? null : +f.agl.toFixed(1),
      head: f.head.map(x => +x.toFixed(3)),
      vdir: (f.vdir || []).map(x => +x.toFixed(3)),
      pos: f.pos.map(x => +x.toFixed(1)),
      ang: (function () {
        if (!f.vdir || !f.head) return null;
        const d = f.head[0] * f.vdir[0] + f.head[1] * f.vdir[1] + f.head[2] * f.vdir[2];
        return +(Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI).toFixed(1);
      })()
    });
    const before = snap();
    GAME._flyKeys = {};
    ks.forEach(k => GAME._flyKeys[k] = 1);
    /* 用固定步长手动跑 flyTick，避免真实时间抖动 */
    const n = Math.round(sec / 0.05);
    for (let i = 0; i < n; i++) { M.flyTick(0.05); }
    GAME._flyKeys = {};
    const after = snap();
    return { before, after };
  }, [keys, secs]);

  const dot = (a, b) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);

  console.log('--- ① W 前推 2s ---');
  let r = await step(['w'], 2);
  console.log(JSON.stringify(r));
  console.log('   Δv =', (r.after.v - r.before.v).toFixed(2),
    '| vdir·head =', dot(r.after.vdir, r.after.head).toFixed(3));

  console.log('--- ② A 左推 2s（航迹应左偏，机头随后跟上）---');
  const beforeA = r.after;
  r = await step(['a'], 2);
  console.log(JSON.stringify(r));
  console.log('   航迹转角 =', (Math.acos(Math.max(-1, Math.min(1, dot(beforeA.vdir, r.after.vdir)))) * 180 / Math.PI).toFixed(1),
    '° | 机头-航迹夹角 =', r.after.ang, '°');

  console.log('--- ③ 松手 3s（真空不掉速 / 大气慢衰减）---');
  const beforeIdle = r.after;
  r = await step([], 3);
  console.log('   v:', beforeIdle.v, '→', r.after.v, '| zone =', st0.zone);

  console.log('--- ④ Q 上推 2s（应爬升）---');
  const beforeQ = r.after;
  r = await step(['q'], 2);
  console.log('   agl:', beforeQ.agl, '→', r.after.agl);

  console.log('--- ⑤ 姿态跟随收敛（W+A 同时 4s，看 ang 是否收敛到 0）---');
  const trail = [];
  for (let i = 0; i < 8; i++) {
    const rr = await step(['w', 'a'], 0.5);
    trail.push(rr.after.ang);
  }
  console.log('   ang 序列 =', JSON.stringify(trail));

  console.log('--- ⑥ 贴地压制：E 下推 6s，agl 不许 < 1.9 ---');
  const rr2 = await step(['e'], 6);
  console.log('   agl =', rr2.after.agl, '(下限 2.0)');

  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/tmp/v1603/Q_newton.png' });
  await b.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
