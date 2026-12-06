'use strict';
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 300)));
  p.on('console', m => { if (m.type() === 'error') errs.push('C:' + m.text().slice(0, 200)); });
  await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/city-slots.html');
  await sleep(1500);
  await p.evaluate(() => { const d = window.__stageDemo; d.setStage(9); d.fit(); });
  await sleep(600);
  for (const style of ['waste', 'modern', 'future']) {
    await p.evaluate((s) => { const d = window.__stageDemo; d.applyStyle(s); d.rebuild(); d.fit(); d.ui(); }, style);
    await sleep(500);
    await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/city-style-' + style + '.png' });
  }
  console.log(JSON.stringify({ errs, shots: ['city-style-waste.png','city-style-modern.png','city-style-future.png'] }, null, 1));
  await b.close();
})();
