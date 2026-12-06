'use strict';
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e.message).slice(0, 1200)));
  p.on('console', m => { if (m.type() === 'error') errs.push('C:' + m.text().slice(0, 200)); });
  await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/city-slots.html');
  await sleep(1600);
  const shots = [];
  for (let n = 0; n < 10; n++) {
    await p.evaluate((n) => { const d = window.__stageDemo; d.setStage(n); d.fit(); }, n);
    await sleep(500);
    const f = 'city-growth-' + String(n + 1).padStart(2, '0') + '.png';
    await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/' + f });
    shots.push(f);
  }
  console.log(JSON.stringify({ errs, shots }, null, 1));
  await b.close();
})();
