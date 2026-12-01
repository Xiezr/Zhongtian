/* v160.4 探针 2：真空无阻尼 + 三轴位移 + 姿态跟随（逐步）
   ① 加速到太空区（agl > 231）后松手 3s → 速度应保持（阻力 0）
   ② 大气内松手 3s → 速度应下降（阻力 0.05/s）
   ③ 低速悬停按 Q → agl 上升；按 E → agl 下降（上下轴是当地径向）
   ④ W+A 组合 → 航迹转角与机头-航迹夹角随时间收敛 */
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
  p.on('pageerror', e => console.log('[pageerror]', e.message));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { localStorage.clear(); });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name:'N5', cityName:'灰岗', mapSeed:20261202 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 200; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1800);
  await p.evaluate(() => { const M = GAME.map3d; M._fly.phase = 'landed'; M._fly.active = true; M.flyLaunch(); });
  for (let i = 0; i < 40; i++) { if (await p.evaluate(() => GAME.map3d._fly.phase === 'cruise')) break; await p.waitForTimeout(250); }

  const run = (keys, secs) => p.evaluate(([ks, sec]) => {
    const M = GAME.map3d, f = M._fly;
    const r0 = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    const v0 = f.v, agl0 = f.agl, z0 = f.zone;
    GAME._flyKeys = {};
    ks.forEach(k => GAME._flyKeys[k] = 1);
    const n = Math.round(sec / 0.05);
    const angs = [];
    for (let i = 0; i < n; i++) {
      M.flyTick(0.05);
      if (f.vdir && f.head) {
        const d = f.head[0] * f.vdir[0] + f.head[1] * f.vdir[1] + f.head[2] * f.vdir[2];
        angs.push(+(Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI).toFixed(1));
      }
    }
    GAME._flyKeys = {};
    const r1 = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    return { keys: ks.join('+'), v0: +v0.toFixed(2), v1: +f.v.toFixed(2),
      agl0: agl0 == null ? null : +agl0.toFixed(1), agl1: f.agl == null ? null : +f.agl.toFixed(1),
      dR: +(r1 - r0).toFixed(1), zone0: z0, zone1: f.zone,
      angFirst: angs.slice(0, 3), angLast: angs.slice(-3) };
  }, [keys, secs]);

  console.log('--- 升到太空区（W 4s + Q 6s）---');
  console.log(JSON.stringify(await run(['w'], 4)));
  console.log(JSON.stringify(await run(['q'], 6)));
  const st = await p.evaluate(() => ({ zone: GAME.map3d._fly.zone, agl: +GAME.map3d._fly.agl.toFixed(1), v: +GAME.map3d._fly.v.toFixed(2) }));
  console.log('STATE', JSON.stringify(st));

  if (st.zone === 'space') {
    console.log('--- ① 真空松手 3s（v 应几乎不变）---');
    console.log(JSON.stringify(await run([], 3)));
  } else {
    console.log('⚠️ 没进太空区，跳过真空测试（agl=' + st.agl + '）');
  }

  console.log('--- ② 大气内松手 3s（应掉速）---');
  console.log(JSON.stringify(await run([], 3)));

  console.log('--- ③ Q 上推 2s / E 下推 2s ---');
  console.log(JSON.stringify(await run(['q'], 2)));
  console.log(JSON.stringify(await run(['e'], 2)));

  console.log('--- ④ W+A 3s：姿态-航迹夹角应收敛 ---');
  console.log(JSON.stringify(await run(['w', 'a'], 3)));

  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/tmp/v1603/R_newton2.png' });
  await b.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
