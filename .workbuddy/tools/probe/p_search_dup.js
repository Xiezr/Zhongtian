'use strict';
/* 检索栏合并验证：底栏一个入口，打开后地图筛选搬进同一浮层 */
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload(); await p.waitForFunction('window.GAME && window.GAME.ui');
  await p.evaluate(() => { GAME.newGame({ name: 'S', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 }); GAME.ui.enterGame(); GAME.ui.setView('map'); });
  for (let i = 0; i < 120; i++) { if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break; await sleep(200); }
  await sleep(1000);
  await p.addStyleTag({ content: '#planet-loading{display:none!important}' });

  const before = await p.evaluate(() => {
    const q = (s) => document.querySelectorAll(s).length;
    const adm = document.getElementById('adm-search');
    return {
      admSearch: q('#adm-search'), admToggle: q('#adm-toggle'), assetBtn: q('[data-action="asset-search"]'),
      admVisible: !!(adm && adm.getBoundingClientRect().width),
      admParent: adm && adm.parentNode ? adm.parentNode.id : null
    };
  });

  await p.click('[data-action="asset-search"]');
  await sleep(400);
  const opened = await p.evaluate(() => {
    const box = document.getElementById('asset-pop');
    const adm = document.getElementById('adm-search');
    const sel = (id) => { const e = document.getElementById(id); return e ? e.options.length : -1; };
    return {
      pop: !!box, popVis: !!(box && box.getBoundingClientRect().width),
      admParent: adm && adm.parentNode ? adm.parentNode.id : null,
      admVisible: !!(adm && adm.getBoundingClientRect().width),
      options: { planet: sel('adm-planet'), prov: sel('adm-prov'), market: sel('adm-market'), district: sel('adm-district'), owncity: sel('adm-owncity'), ownwild: sel('adm-ownwild') },
      admCount: document.querySelectorAll('#adm-search').length,
      popText: box ? (box.textContent || '').slice(0, 60) : ''
    };
  });
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/search-merged.png' });

  await p.click('[data-action="asset-search"]');
  await sleep(300);
  const closed = await p.evaluate(() => {
    const adm = document.getElementById('adm-search');
    return {
      pop: !!document.getElementById('asset-pop'),
      admParent: adm && adm.parentNode ? adm.parentNode.id : null,
      admVisible: !!(adm && adm.getBoundingClientRect().width),
      admCount: document.querySelectorAll('#adm-search').length
    };
  });
  console.log(JSON.stringify({ errs, before, opened, closed, shots: ['search-merged.png'] }, null, 1));
  await b.close();
})();
