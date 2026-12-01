const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true,
    args: ['--allow-file-access-from-files','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1180, height: 680 } });
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { GAME.newGame({ name:'V03', cityName:'灰岗', mapSeed:20261201 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i=0;i<200;i++){ if (await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe))) break; await p.waitForTimeout(200); }
  await p.waitForTimeout(2500);
  await p.evaluate(() => { const M=GAME.map3d; try{M.setZoom&&M.setZoom(0.12);}catch(e){} try{M.surfaceMode(true);}catch(e){} });
  await p.waitForTimeout(2000);
  const r = await p.evaluate(() => {
    const M = GAME.map3d, scene = M._globe.parent;
    const groups = [];
    scene.traverse(o => { if (o.type==='Group' && o.children && o.children.some(c=>c.userData&&c.userData.legs)) groups.push(o); });
    const out = [];
    groups[0] && groups[0].children.forEach(g => {
      if (!g.userData || !g.userData.legs) return;
      const v = new THREE.Vector3(); g.getWorldPosition(v);
      const u = v.clone().normalize();
      const top = M.surfTopAt([u.x,u.y,u.z]);
      out.push({ ci: g.userData.ci, worldR:+v.length().toFixed(3), surfTopR: top==null?null:+top.toFixed(3),
        delta: top==null?null:+(v.length()-top).toFixed(3) });
    });
    return out;
  });
  console.log('FIG GEO', JSON.stringify(r));
  await p.screenshot({ path:'E:/Deepseekdb/.workbuddy/tmp/v1603/N_after_fix.png' });
  await b.close();
})().catch(e=>{ console.error('FATAL', e); process.exit(1); });
